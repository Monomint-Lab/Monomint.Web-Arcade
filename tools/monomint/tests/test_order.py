import json
import os
import tempfile
import threading
import time
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

from tools.monomint import autoloop, order, tg_bot

NOW = datetime(2026, 12, 27, 21, 5, tzinfo=order.KST)


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.root = self.home / "data"
        self.root.mkdir()
        self.box = self.root / "jjokko" / "outbox"
        self.calls = []
        order._last_restart = 0.0
        for p in (mock.patch.object(order, "PAUSE", self.home / "pause"),
                  mock.patch.object(order, "RELAY_LOG", self.home / "relay.log"),
                  mock.patch.object(order, "RELAY_ENV", self.home / "relay.env"),
                  mock.patch.object(order, "_launchctl", side_effect=lambda *a: self.calls.append(a) or True),
                  mock.patch.dict(os.environ, {"MONOMINT_DATA_ROOT": str(self.root)})):
            p.start()
            self.addCleanup(p.stop)

    def jobs(self):
        return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(self.box.glob("*.json"))]


class Route(Base):
    def test_target_and_repo_by_rules(self):
        for text, target, repo, by in (
            ("/지시 01 별수없다 시작 버튼 키워줘", "hamzzi", "Monomint.Web-Arcade", "owner-auto"),
            ("/지시\n허브 첫 화면 고쳐줘", "hamzzi", "monomint-lab.github.io", "owner-auto"),
            ("/지시 퍼즐 게임 시장 조사해줘", "browser_cdp", "Monomint.Web-Arcade", "owner-auto"),
            ("/지시 스레드 초안 3개", "jjokko", "", "owner-auto"),
            ("/지시 19 킹받는 퀸 다음 업데이트 설계", "queen1", "Monomint.Web-Arcade", "owner-auto"),
            ("/지시 https://github.com/a/13b 검토해서 스킬표에 추가해줘", "queen1", "Monomint.Skills", "owner-auto"),
            ("햄찌야, 스레드 버튼 색 바꿔", "hamzzi", "", "owner"),
            ("부엉이 노션 템플릿 가격 알아봐", "browser_cdp", "", "owner"),
            ("/지시 여왕: 12/31 일정 봐줘 24시간 안에", "queen1", "", "owner"),
        ):
            job = order.plan(text, NOW)
            self.assertEqual((job["target"], job["repo"], job["created_by"]), (target, repo, by), text)
            self.assertEqual((job["priority"], job["grade"]), ("P0", "A"))

    def test_guides_instead_of_guessing(self):
        self.assertEqual(order.plan("/지시", NOW), order.USAGE)
        self.assertIn("넘습니다", order.plan("/지시 " + "가" * 3001, NOW))
        self.assertIn("소피", order.plan("/지시 삼국 대행진 고쳐", NOW))
        self.assertEqual(order.plan("햄찌 삼국 대행진 고쳐", NOW)["target"], "hamzzi")

    def test_wants(self):
        for text in ("/지시 일", "/진행", "/멈춰", "/다시", "/명령", "햄찌 버튼 고쳐", "점박아 소개글"):
            self.assertTrue(order.wants(text), text)
        for text in ("안녕", "햄찌", "햄찌가 뭐야", "/status", "오늘 햄찌 어때"):
            self.assertFalse(order.wants(text), text)


class Register(Base):
    def test_writes_one_complete_file_and_wakes(self):
        out = order.register("/지시 01 버튼 키워줘", NOW)
        job, = self.jobs()
        self.assertIn(job["id"], out)
        self.assertIn("햄찌", out)
        self.assertEqual(job["title"], "01 버튼 키워줘")
        self.assertTrue(job["prompt"].startswith("01 버튼 키워줘"))
        self.assertEqual(list(self.box.glob(".tmp-*")), [])
        self.assertEqual(self.calls[0][0], "kickstart")
        self.assertNotIn("-k", self.calls[0])  # 돌고 있는 작업을 끊지 않는다
        self.assertIn("이미", order.register("/지시 01 버튼 키워줘", NOW))
        self.assertEqual(len(self.jobs()), 1)

    def test_root_from_relay_env_or_clear_failure(self):
        with mock.patch.dict(os.environ, {"MONOMINT_DATA_ROOT": ""}):
            self.assertIn("[실패]", order.register("/지시 일", NOW))
            (self.home / "relay.env").write_text('TOKEN="x"\nMONOMINT_DATA_ROOT="%s"\n' % self.root, encoding="utf-8")
            self.assertIn("접수", order.register("/지시 일", NOW))

    def test_pause_and_resume(self):
        order.handle("/멈춰")
        self.assertTrue(order.PAUSE.exists())
        self.assertIn("/다시", order.register("/지시 일", NOW))
        self.assertIn("멈춤 상태", order.handle("/진행"))
        order.handle("/다시")
        self.assertFalse(order.PAUSE.exists())


class Engine(Base):
    def test_watchdog_restarts_once_when_silent(self):
        self.assertEqual(order.watchdog(), "")  # 로그가 없으면 판단하지 않는다
        order.RELAY_LOG.write_text("x")
        self.assertEqual(order.watchdog(), "")
        old = time.time() - 11 * 60
        os.utime(order.RELAY_LOG, (old, old))
        self.assertIn("다시 켰습니다", order.watchdog())
        self.assertIn("-k", self.calls[-1])
        self.assertEqual(order.watchdog(), "")

    def test_missing_disk_is_reported(self):
        order.RELAY_ENV.write_text("MONOMINT_DATA_ROOT=/없음\n", encoding="utf-8")
        with mock.patch.dict(os.environ, {"MONOMINT_DATA_ROOT": ""}):
            self.assertIn("외장하드", order.watchdog())
            self.assertEqual(order.watchdog(), "")

    def test_progress_shows_state(self):
        state = self.root / "Monomint.Skills" / "relay" / "STATE.md"
        state.parent.mkdir(parents=True)
        state.write_text("# Relay STATE\n\n## 지금 하는 일\n- 햄찌: 버튼\n", encoding="utf-8")
        with mock.patch.object(order.Path, "home", return_value=self.home):
            self.assertIn("지금 하는 일\n- 햄찌: 버튼", order.progress())


class Usage(Base):
    def put(self, rel, data):
        path = self.root / "Monomint.Skills" / "relay" / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding="utf-8")

    def test_real_numbers_and_limits(self):
        now = datetime.now(order.KST).replace(hour=21, minute=0)
        used = {"input_tokens": 30000, "output_tokens": 4000, "cache_read_tokens": 999999}
        self.put("results/a.json", {"target": "hamzzi", "finished_at": now.isoformat(), "usage": used})
        self.put("results/b.json", {"target": "hamzzi", "finished_at": now.isoformat()})
        self.put("results/c.json", {"target": "hamzzi", "usage": used,
                                    "finished_at": (now - order.timedelta(days=1)).isoformat()})
        self.put("state/TOKEN_BOARD.json", {"agents": {"queen1": {
            "cooldown_until": (now + order.timedelta(hours=2)).isoformat()}}})
        with mock.patch.object(order.Path, "home", return_value=self.home):
            text = order.usage(now)
        self.assertIn("햄찌: 사용 가능 · 오늘 2건 · 3.4만 토큰 (어제 3.4만)", text)
        self.assertIn(f"여왕: 한도로 쉬는 중, {now:%m-%d} 23:00에 풀림 · 오늘 0건 · 토큰 기록 아직 없음", text)

    def test_quota_shows_only_confirmed_numbers(self):
        now = datetime.now(order.KST)
        self.put("results/a.json", {})
        self.put("state/quota/hamzzi.json", {"checked_at": now.timestamp(), "windows": {
            "five_hour": {"used": 45, "resets_at": now.timestamp() + 60}, "seven_day": {"used": 90, "resets_at": 1}}})
        self.put("state/TOKEN_BOARD.json", {"agents": {"tori": {"quota_note": "Gemini Weekly 95% remaining"},
                                                       "queen1": {"quota_note": "2x limit active"}}})
        with mock.patch.object(order.Path, "home", return_value=self.home):
            rows = {r.split(":")[0]: r for r in order.usage(now).splitlines()}
        self.assertIn("5시간 45% 사용(", rows["햄찌"])
        self.assertNotIn("90%", rows["햄찌"])  # 이미 초기화된 창의 옛 숫자는 빼고
        self.assertIn("95% 남음", rows["토리"])
        self.assertNotIn("%", rows["여왕"])

    def test_missing_records_are_not_invented(self):
        with mock.patch.object(order.Path, "home", return_value=self.home):
            self.assertIn("볼 수 없습니다", order.handle("/토큰"))


class Mirror(Base):
    REPLY = "접수했습니다.\n담당: 햄찌 (바쁘면 다른 담당)\n내용: 버튼\n번호: 1227-2105-owner-ab12\n끝"

    def run_it(self, reply, **guard):
        calls = []
        with mock.patch.object(order, "_api", side_effect=lambda m, p, b=None: calls.append((m, b)) or {
                "results": [{"id": "TOP"}]}), mock.patch.object(order, "_problems", **guard):
            return order.mirror(reply, NOW), calls

    def test_one_line_without_assigning_again(self):
        ok, calls = self.run_it(self.REPLY, return_value=[])
        self.assertTrue(ok)
        line = calls[1][1]["children"][0]["bulleted_list_item"]["rich_text"][0]["text"]["content"]
        self.assertEqual(line, "[접수→햄찌] 12-27 21:05 · 대표님 · 버튼 · 1227-2105-owner-ab12")

    def test_private_or_unchecked_text_never_reaches_notion(self):
        for guard in ({"return_value": ["휴대전화 번호"]}, {"side_effect": OSError()}):
            ok, calls = self.run_it(self.REPLY, **guard)
            self.assertEqual((ok, calls), (False, []))
        self.assertEqual(self.run_it("다시 시작했습니다.", return_value=[]), (False, []))


class Bot(Base):
    def update(self, chat, user, text="/지시 일"):
        return {"update_id": 1, "message": {"chat": chat, "from": {"id": user}, "text": text}}

    def test_only_owner_private_chat(self):
        for chat, user, ok in (({"id": 7, "type": "private"}, 7, True), ({"id": -100, "type": "supergroup"}, 7, False),
                               ({"id": 8, "type": "private"}, 8, False)):
            with mock.patch.object(order, "handle", return_value="ok") as handle, \
                    mock.patch.object(tg_bot, "_send"), mock.patch.object(tg_bot, "_respond", return_value=("", None)):
                tg_bot._handle_update("t", self.update(chat, user), ["7", "-100"], "bot")
            self.assertEqual(handle.called, ok, chat)
        with mock.patch.object(order, "handle") as handle:
            self.assertIn("개인 대화", tg_bot.dispatch("/멈춰"))
            handle.assert_not_called()

    def test_order_is_answered_while_slow_work_is_running(self):
        slow, sent, polls = threading.Event(), [], []

        def api(tok, method, params=None, timeout=35):
            polls.append(1)
            return {"result": [self.update({"id": 7, "type": "private"}, 7)] if len(polls) == 1 else []}

        env = {"TELEGRAM_BOT_TOKEN": "1:T", "TELEGRAM_CHAT_ID": "7"}
        with mock.patch.object(tg_bot.router, "load_env", return_value=env), \
                mock.patch.object(tg_bot, "_me", return_value="b"), mock.patch.object(tg_bot, "_tell"), \
                mock.patch.object(tg_bot, "_api", side_effect=api), \
                mock.patch.object(tg_bot, "_process_inbox", side_effect=lambda: slow.wait(5)), \
                mock.patch.object(tg_bot, "_sitecheck_tick"), mock.patch.object(tg_bot.muse, "tick"), \
                mock.patch.object(autoloop, "tick"), \
                mock.patch.object(autoloop, "revive_legacy_errors", return_value=[]), \
                mock.patch.object(order, "mirror") as mirror, \
                mock.patch.object(tg_bot, "_send", side_effect=lambda *a: sent.append((slow.is_set(), a[1]))), \
                mock.patch.object(tg_bot.cli, "is_stopped", side_effect=lambda: len(polls) >= 2 and not slow.set()):
            tg_bot.run()
        self.assertEqual(len(sent), 1)
        self.assertFalse(sent[0][0])  # 느린 일이 끝나기 전에 답했다
        self.assertIn("접수", sent[0][1])
        self.assertEqual(len(self.jobs()), 1)
        mirror.assert_called_once()


if __name__ == "__main__":
    unittest.main()
