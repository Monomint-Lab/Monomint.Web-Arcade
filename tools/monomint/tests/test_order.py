import io
import unittest
import urllib.error
from datetime import datetime
from unittest import mock

from tools.monomint import order, tg_bot

NOW = datetime(2026, 12, 16, 9, 5)


def top(text):
    return {"results": [{"id": "TOP", "type": "bulleted_list_item",
                         "bulleted_list_item": {"rich_text": [{"plain_text": text}]}}]}


class Register(unittest.TestCase):
    def run_it(self, text, head="[재개→전원]", bad=(), patch_error=None):
        calls = []

        def api(method, path, body=None):
            calls.append((method, body))
            if method == "PATCH" and patch_error:
                raise patch_error
            return top(head)
        with mock.patch.object(order, "_api", api), mock.patch.object(order, "_problems", return_value=list(bad)):
            return order.register(text, NOW), calls

    def test_inserts_one_line_below_top(self):
        out, calls = self.run_it("/지시 배너\n고쳐줘")
        body = calls[1][1]
        self.assertEqual(body["after"], "TOP")
        self.assertEqual(len(body["children"]), 1)
        self.assertEqual(body["children"][0]["bulleted_list_item"]["rich_text"][0]["text"]["content"],
                         "[지시→쪼꼬] 12-16 09:05 · 대표님 · 배너 고쳐줘")
        self.assertNotIn("전원 중단", out)

    def test_pause_note(self):
        self.assertIn("전원 중단", self.run_it("/지시 일", head="[긴급중단→전원] 중단")[0])

    def test_blocked_text_never_reaches_notion(self):
        out, calls = self.run_it("/지시 비밀", bad=["휴대전화 번호"])
        self.assertTrue(out.startswith("[실패]"))
        self.assertEqual(calls, [])

    def test_missing_guard_fails_closed(self):
        with mock.patch.object(order, "GUARD", order.Path("/없음/guard.py")), mock.patch.object(order, "_api") as api:
            self.assertTrue(order.register("/지시 일").startswith("[실패]"))
            api.assert_not_called()

    def test_empty_long_and_no_permission(self):
        self.assertEqual(self.run_it("/지시")[0], order.USAGE)
        self.assertIn("넘습니다", self.run_it("/지시 " + "가" * 501)[0])
        err = urllib.error.HTTPError("u", 403, "x", {}, io.BytesIO())
        self.assertIn("쓰기 권한", self.run_it("/지시 일", patch_error=err)[0])


class Routing(unittest.TestCase):
    def send(self, chat, user, text="/지시 일"):
        u = {"message": {"chat": chat, "from": {"id": user}, "text": text}}
        with mock.patch.object(order, "register", return_value="ok") as reg, \
                mock.patch.object(tg_bot, "_send"), mock.patch.object(tg_bot, "_respond", return_value=("", None)):
            tg_bot._handle_update("t", u, ["7", "-100"], "bot")
        return reg.called

    def test_only_allowed_private_chat(self):
        self.assertTrue(self.send({"id": 7, "type": "private"}, 7))
        self.assertFalse(self.send({"id": -100, "type": "supergroup"}, 7))
        self.assertFalse(self.send({"id": 8, "type": "private"}, 8))

    def test_dispatch_never_registers(self):
        with mock.patch.object(order, "register") as reg:
            self.assertIn("개인 대화", tg_bot.dispatch("/지시 일"))
            reg.assert_not_called()


if __name__ == "__main__":
    unittest.main()
