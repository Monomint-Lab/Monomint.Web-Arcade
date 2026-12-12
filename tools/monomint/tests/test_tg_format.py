"""텔레그램 문구 — 🍉만 남기기·글씨 안 자르기 검증.

수박이가 보내는 글은 모두 `tgfmt`(이모지 정리·안전한 분할)를 지난다. 여기서는

    - 🍉 말고 이모지가 남지 않는지(상태·보고·도움말·모델 응답)
    - 4096자 상한을 넘어도 중간에서 끊기지 않고 줄 경계에서 나뉘어 전부 도착하는지
    - 버튼(reply_markup)이 마지막 통에만 실리는지
    - parse_mode를 쓰지 않아 마크업 파싱으로 뒷부분이 날아갈 일이 없는지

를 네트워크 없이 확인한다.

    python3 -m unittest tools.monomint.tests.test_tg_format -v
"""

from __future__ import annotations

import json
import types
import unittest
import urllib.request as real_urllib

from tools.monomint import autoloop, muse, notify, tg_bot, tgfmt

PERSONAL = "1248692946"
GROUP = "-1001234567890"


def long_text(lines: int = 120, per_line: int = 60) -> str:
    """줄 경계가 뚜렷한 긴 글(문단 사이에 빈 줄)."""
    body = []
    for i in range(lines):
        body.append("%03d번째 줄 — " % i + "가" * per_line)
        if i % 5 == 4:
            body.append("")
    return "\n".join(body)


# ---------------------------------------------------------------------------
# 이모지 정리
# ---------------------------------------------------------------------------

class CleanTest(unittest.TestCase):
    def test_melon_is_kept(self):
        self.assertEqual(tgfmt.clean("🍉 수박이 online"), "🍉 수박이 online")

    def test_status_emoji_gone(self):
        self.assertEqual(tgfmt.clean("🍉 ✅ app:x v1.0.1"), "🍉 app:x v1.0.1")
        self.assertEqual(tgfmt.clean("❌ 재시도 초과"), "재시도 초과")
        self.assertEqual(tgfmt.clean("📊 MonoMint 상태"), "MonoMint 상태")

    def test_mid_line_mark_leaves_one_space(self):
        self.assertEqual(tgfmt.clean("QA ✅ PASS · 11페이지"), "QA PASS · 11페이지")

    def test_no_emoji_left_anywhere(self):
        raw = "🤖 🚀 📥 🧲 💡 📋 📝 ⛔ 🔄 ⏳ ⌛ ♻️ 🚨 🗂 ↪️ ✔ ✓ ✗ ⚠️ 1️⃣"
        out = tgfmt.clean(raw)
        self.assertFalse(tgfmt.has_emoji(out), out)
        self.assertTrue(tgfmt.has_emoji("😀 모델이 쓴 답"), "탐지기는 남은 이모지를 잡는다")
        self.assertEqual(tgfmt.clean("😀 모델이 쓴 답"), "모델이 쓴 답")

    def test_indent_of_bullets_is_kept(self):
        self.assertEqual(tgfmt.clean("  · 항목"), "  · 항목")

    def test_no_trailing_space(self):
        self.assertEqual(tgfmt.clean("끝 ⚠️"), "끝")

    def test_emoji_only_line_becomes_empty(self):
        self.assertEqual(tgfmt.clean("A\n✅\nB"), "A\n\nB")

    def test_arrow_and_dash_stay(self):
        self.assertEqual(tgfmt.clean("01 → 02 · 끝 — 다음"), "01 → 02 · 끝 — 다음")


# ---------------------------------------------------------------------------
# 실제 보고 문구에 이모지가 없는지
# ---------------------------------------------------------------------------

def _auto_report() -> dict:
    return {"id": "2026-12-11T08:00", "at": "2026-12-11T08:00:05", "trigger": "schedule",
            "slot": "08:00", "live": True, "ok": False,
            "repo": "Monomint-Lab/Monomint.Web-Arcade",
            "pull": {"ok": True, "detail": "최신", "action": "pull"},
            "qa": {"ok": False, "pages": 11, "duration": 63.4,
                   "fails": ["apps/01-orbit-merge 콘솔 에러"], "warns": []},
            "trends": {"summary": "트렌드 수집: Show HN 8건"},
            "idea": "연봉 비교 화면", "cmd": "/improve 02-salary-2027 비교 토글",
            "provider": "ollama:qwen2.5", "elapsed": 78.2}


def _muse_entries():
    return [{"date": "2026-12-11", "title": "공유 시스템 만들기", "detail": "inbox.json을 만들었다",
             "status": "done", "link": "", "type": ""},
            {"date": "2026-12-11", "title": "초안", "detail": "", "status": "draft", "link": "", "type": ""},
            {"date": "2026-12-11", "title": "실패한 일", "detail": "", "status": "error", "link": "", "type": ""}]


class ReportTextTest(unittest.TestCase):
    def test_autoloop_report_has_no_emoji(self):
        raw = autoloop.format_report(_auto_report())
        self.assertIn("🍉", raw)
        self.assertFalse(tgfmt.has_emoji(tgfmt.clean(raw)), tgfmt.clean(raw))

    def test_autoloop_alert_has_no_emoji(self):
        raw = autoloop.alert_text(_auto_report())
        self.assertFalse(tgfmt.has_emoji(tgfmt.clean(raw)), tgfmt.clean(raw))

    def test_cycle_messages_have_no_emoji(self):
        ok = autoloop._cycle_message({"label": "01-orbit-merge"}, {"ok": True, "ver": "v1.0.1"}, {})
        bad = autoloop._cycle_message({"label": "01-orbit-merge"}, {"ok": False, "note": "QA 실패"},
                                      {"fails": 2})
        for text in (ok, bad):
            self.assertIn("🍉", text)
            self.assertFalse(tgfmt.has_emoji(tgfmt.clean(text)), text)

    def test_help_has_no_emoji(self):
        self.assertIn("🍉 수박이", tg_bot.HELP)
        self.assertFalse(tgfmt.has_emoji(tgfmt.clean(tg_bot.HELP)), tgfmt.clean(tg_bot.HELP))

    def test_confirm_card_has_no_emoji(self):
        text, kb = tg_bot._confirm({"intent": "improve", "args": "x", "summary": "x"})
        self.assertFalse(tgfmt.has_emoji(tgfmt.clean(text)), tgfmt.clean(text))
        for row in kb["inline_keyboard"]:
            for btn in row:
                self.assertFalse(tgfmt.has_emoji(btn["text"]), btn["text"])

    def test_muse_report_has_no_emoji(self):
        raw = muse.format_new(_muse_entries(), total=3, updated_at="2026-12-11T09:31:00+09:00")
        self.assertIn("[완료]", raw)
        self.assertIn("[초안]", raw)
        self.assertIn("[실패]", raw)
        self.assertFalse(tgfmt.has_emoji(tgfmt.clean(raw)), tgfmt.clean(raw))


# ---------------------------------------------------------------------------
# 분할 — 글씨가 중간에서 끊기지 않는지
# ---------------------------------------------------------------------------

class SplitTest(unittest.TestCase):
    def test_short_text_is_one_part(self):
        self.assertEqual(tgfmt.split_text("짧은 글"), ["짧은 글"])

    def test_empty(self):
        self.assertEqual(tgfmt.split_text(""), [])
        self.assertEqual(tgfmt.split_text("  \n "), [])

    def test_limit_is_telegram_safe(self):
        self.assertLess(tgfmt.LIMIT, 4096)

    def test_every_part_fits(self):
        for part in tgfmt.split_text(long_text(), 500):
            self.assertLessEqual(len(part), 500)

    def test_nothing_is_lost(self):
        src = long_text()
        parts = tgfmt.split_text(src, 500)
        self.assertGreater(len(parts), 1)
        joined = "\n".join(parts)
        self.assertEqual(joined.replace("\n", ""), src.replace("\n", ""))
        for part in parts:
            self.assertIn(part, src)

    def test_splits_on_line_boundary(self):
        src = long_text()
        whole = src.splitlines()
        for part in tgfmt.split_text(src, 500)[:-1]:
            # 잘린 조각은 온전한 줄로 끝난다(문장 중간에서 끊기지 않는다).
            self.assertIn(part.splitlines()[-1], whole)

    def test_long_single_line_is_wrapped_without_loss(self):
        src = "가" * 9000
        parts = tgfmt.split_text(src, 1000)
        self.assertEqual("".join(parts), src)
        for part in parts:
            self.assertLessEqual(len(part), 1000)

    def test_fit_marks_the_cut(self):
        text = "가" * 100 + "\n" + "나" * 100
        out = tgfmt.fit(text, 120)
        self.assertLessEqual(len(out), 120)
        self.assertTrue(out.endswith("…"))


# ---------------------------------------------------------------------------
# 전송 — 긴 글도 전부 도착하고 버튼은 마지막 통에
# ---------------------------------------------------------------------------

class _Resp:
    def __init__(self, ok=True):
        self.body = json.dumps({"ok": ok}).encode()

    def read(self):
        return self.body

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class NotifySplitTest(unittest.TestCase):
    def setUp(self):
        self.sent = []
        self._env = notify.router.load_env
        self._urllib = notify.urllib
        notify.router.load_env = lambda: {"TELEGRAM_BOT_TOKEN": "T",
                                          "TELEGRAM_CHAT_ID": "%s, %s" % (PERSONAL, GROUP)}
        notify.urllib = types.SimpleNamespace(
            request=types.SimpleNamespace(Request=real_urllib.Request, urlopen=self.opener))

    def tearDown(self):
        notify.router.load_env = self._env
        notify.urllib = self._urllib

    def opener(self, req, timeout=None):
        body = json.loads(req.data.decode("utf-8"))
        self.sent.append((body["chat_id"], body["text"], body.get("reply_markup")))
        return _Resp()

    def test_long_text_arrives_in_full(self):
        src = long_text()
        self.assertTrue(notify.send(src))
        mine = [t for cid, t, _ in self.sent if cid == PERSONAL]
        self.assertGreater(len(mine), 1)
        self.assertEqual("".join(mine).replace("\n", ""), src.replace("\n", ""))
        for text in mine:
            self.assertLessEqual(len(text), tgfmt.LIMIT)
        # 방 두 곳 모두 같은 조각 수를 받는다.
        self.assertEqual(len(self.sent), 2 * len(mine))

    def test_keyboard_only_on_last_part(self):
        kb = {"inline_keyboard": [[{"text": "x", "callback_data": "act:1"}]]}
        notify.send(long_text(), kb, chat=PERSONAL)
        self.assertGreater(len(self.sent), 1)
        for _cid, _t, markup in self.sent[:-1]:
            self.assertIsNone(markup)
        self.assertEqual(self.sent[-1][2], kb)

    def test_emoji_cleaned_on_the_wire(self):
        notify.send("📊 상태 ✅ 정상", chat=PERSONAL)
        self.assertEqual(self.sent[0][1], "상태 정상")

    def test_plain_text_has_no_parse_mode(self):
        notify.send("_밑줄_ *별* [대괄호] <태그>", chat=PERSONAL)
        self.assertEqual(self.sent[0][1], "_밑줄_ *별* [대괄호] <태그>")
        self.assertNotIn("parse_mode", self.sent[0])


class TgBotSendTest(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self._api = tg_bot._api
        self._tell = tg_bot.notify.send
        tg_bot._api = self.fake_api

    def tearDown(self):
        tg_bot._api = self._api
        tg_bot.notify.send = self._tell

    def fake_api(self, tok, method, payload=None, timeout=35):
        self.calls.append((method, dict(payload or {})))
        return {"ok": True}

    def test_short_message_one_call(self):
        self.assertTrue(tg_bot._send("T", "🍉 짧은 보고", chat=PERSONAL))
        self.assertEqual([m for m, _ in self.calls], ["sendMessage"])
        self.assertEqual(self.calls[0][1]["text"], "🍉 짧은 보고")

    def test_long_message_is_split_not_cut(self):
        src = long_text()
        self.assertTrue(tg_bot._send("T", src, chat=PERSONAL))
        texts = [p["text"] for m, p in self.calls if m == "sendMessage"]
        self.assertGreater(len(texts), 1)
        self.assertEqual("".join(texts).replace("\n", ""), src.replace("\n", ""))
        for text in texts:
            self.assertLessEqual(len(text), tg_bot.TG_LIMIT)

    def test_no_parse_mode_on_any_message(self):
        tg_bot._send("T", "* _ [x] <b> " + long_text(), chat=PERSONAL)
        for method, payload in self.calls:
            self.assertNotIn("parse_mode", payload)

    def test_keyboard_on_last_part(self):
        kb = {"inline_keyboard": [[{"text": "[큐에 넣기]", "callback_data": "autoq:1"}]]}
        tg_bot._send("T", long_text(), kb, chat=PERSONAL)
        payloads = [p for m, p in self.calls if m == "sendMessage"]
        self.assertGreater(len(payloads), 1)
        for payload in payloads[:-1]:
            self.assertNotIn("reply_markup", payload)
        self.assertEqual(payloads[-1]["reply_markup"], kb)

    def test_tell_does_not_truncate(self):
        seen = []
        tg_bot.notify.send = lambda text, markup=None: seen.append(text)
        src = long_text()
        tg_bot._tell(src)
        self.assertEqual(seen, [src])          # 잘라 보내지 않고 그대로 넘긴다

    def test_edit_fits_telegram_limit(self):
        tg_bot._edit("T", PERSONAL, 1, "가" * 8000)
        method, payload = self.calls[-1]
        self.assertEqual(method, "editMessageText")
        self.assertLessEqual(len(payload["text"]), 4096)

    def test_short_callback_text_is_bounded(self):
        tg_bot._answer("T", "cq", "⏳ " + "가" * 500)
        method, payload = self.calls[-1]
        self.assertEqual(method, "answerCallbackQuery")
        self.assertLessEqual(len(payload["text"]), 200)


if __name__ == "__main__":
    unittest.main()
