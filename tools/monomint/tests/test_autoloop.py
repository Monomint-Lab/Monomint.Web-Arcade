"""자율 루프 mock 테스트 — 네트워크·git·QA·모델 없이 판정 로직만 검증한다.

    python3 -m unittest discover -s tools/monomint/tests -v
    python3 -m unittest tools.monomint.tests.test_autoloop -v
"""

from __future__ import annotations

import ast
import json
import os
import shutil
import tempfile
import time
import unittest
from datetime import datetime, timedelta
from pathlib import Path

from tools.monomint import autoloop, router

MODULE_DIR = Path(autoloop.__file__).resolve().parent


class TempState(unittest.TestCase):
    """state.json·inbox·락을 임시 폴더로 돌려 실제 저장소를 건드리지 않는다."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="autoloop-"))
        self._old_state = router.STATE_FILE
        router.STATE_FILE = self.tmp / "state.json"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        self._old = {k: getattr(autoloop, k) for k in ("INBOX", "LOCK", "INBOX_LOCK")}
        autoloop.INBOX = self.tmp / "inbox.json"
        autoloop.INBOX.write_text("[]\n", encoding="utf-8")
        autoloop.LOCK = self.tmp / ".autoloop.lock"
        autoloop.INBOX_LOCK = self.tmp / ".inbox.lock"
        self._env = {k: os.environ.pop(k, None) for k in
                     ("AUTONOMOUS_LOOP", "AUTONOMOUS_HOURS", "AUTONOMOUS_QA_LIVE",
                      "AUTONOMOUS_IDEA", "AUTONOMOUS_GRACE_MIN")}

    def tearDown(self):
        router.STATE_FILE = self._old_state
        for k, v in self._old.items():
            setattr(autoloop, k, v)
        for k, v in self._env.items():
            os.environ.pop(k, None)              # 테스트가 새로 넣은 값이 다음 테스트로 새지 않게
            if v is not None:
                os.environ[k] = v
        shutil.rmtree(self.tmp, ignore_errors=True)

    def state(self):
        return router.load_state()

    def write_state(self, data):
        router.STATE_FILE.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------------------
# 슬롯 파싱 · 설정
# ---------------------------------------------------------------------------

class SlotsTest(TempState):
    def test_default_two_slots(self):
        self.assertEqual(autoloop.slots(), ["08:00", "20:00"])

    def test_custom_unsorted_dedup(self):
        self.assertEqual(autoloop.slots("20:00, 08:00,08:00, 12:30"), ["08:00", "12:30", "20:00"])

    def test_short_and_dot_forms(self):
        self.assertEqual(autoloop.slots("8:00,9.05"), ["08:00", "09:05"])

    def test_invalid_entries_ignored_and_fallback(self):
        self.assertEqual(autoloop.slots("25:00, 09:70, abc"), ["08:00", "20:00"])

    def test_env_value_used_when_no_argument(self):
        os.environ["AUTONOMOUS_HOURS"] = "07:15"
        self.assertEqual(autoloop.slots(), ["07:15"])

    def test_enabled_default_true_and_off_values(self):
        self.assertTrue(autoloop.enabled())
        for off in ("0", "off", "FALSE", "no", "꺼짐"):
            os.environ["AUTONOMOUS_LOOP"] = off
            self.assertFalse(autoloop.enabled(), off)
        os.environ["AUTONOMOUS_LOOP"] = "1"
        self.assertTrue(autoloop.enabled())

    def test_state_switch_beats_env(self):
        os.environ["AUTONOMOUS_LOOP"] = "1"
        autoloop.set_enabled(False)
        self.assertFalse(autoloop.enabled())
        self.assertTrue(autoloop.enabled({"auto_loop": {"enabled": True}}))

    def test_qa_and_idea_flags(self):
        self.assertTrue(autoloop.qa_live())
        os.environ["AUTONOMOUS_QA_LIVE"] = "0"
        os.environ["AUTONOMOUS_IDEA"] = "0"
        self.assertFalse(autoloop.qa_live())
        self.assertFalse(autoloop.idea_on())


# ---------------------------------------------------------------------------
# 스케줄 판정 = 중복 실행 방지
# ---------------------------------------------------------------------------

class DueSlotTest(TempState):
    D = datetime(2026, 12, 11, 0, 0)   # 금요일

    def at(self, h, m=0, d=0):
        return self.D.replace(day=11 + d, hour=h, minute=m)

    def test_before_first_slot_is_none(self):
        self.assertIsNone(autoloop.due_slot(self.at(7, 59), {}))

    def test_at_slot_is_due(self):
        self.assertEqual(autoloop.due_slot(self.at(8, 0), {}), "08:00")
        self.assertEqual(autoloop.due_slot(self.at(8, 1), {}), "08:00")

    def test_already_ran_today_is_not_due(self):
        st = {"last_auto_run": {"date": "2026-12-11", "slot": "08:00"}}
        self.assertIsNone(autoloop.due_slot(self.at(9, 30), st))

    def test_second_slot_after_first(self):
        st = {"last_auto_run": {"date": "2026-12-11", "slot": "08:00"}}
        self.assertEqual(autoloop.due_slot(self.at(20, 5), st), "20:00")

    def test_after_second_slot_none(self):
        st = {"last_auto_run": {"date": "2026-12-11", "slot": "20:00"}}
        self.assertIsNone(autoloop.due_slot(self.at(22, 0), st))

    def test_next_day_first_slot_again(self):
        st = {"last_auto_run": {"date": "2026-12-11", "slot": "20:00"}}
        self.assertEqual(autoloop.due_slot(self.at(8, 10, d=1), {}), "08:00")
        self.assertEqual(autoloop.due_slot(self.at(8, 10, d=1), st), "08:00")

    def test_missed_slot_caught_up_within_grace(self):
        self.assertEqual(autoloop.due_slot(self.at(13, 0), {}), "08:00")

    def test_missed_slot_outside_grace_skipped(self):
        # 21시, grace 10시간 → 08:00은 놓쳤고 20:00만 유효하다
        self.assertEqual(autoloop.due_slot(self.at(21, 0), {}, grace=600), "20:00")
        self.assertIsNone(autoloop.due_slot(self.at(21, 0), {"last_auto_run": {"date": "2026-12-11", "slot": "20:00"}}))
        # 20:10에 grace 60분이면 20:00은 아직 유효하고 08:00은 아니다
        self.assertEqual(autoloop.due_slot(self.at(20, 10), {}, grace=60), "20:00")
        # grace 0이면 정각 이후엔 아무것도 돌지 않는다
        self.assertIsNone(autoloop.due_slot(self.at(20, 5), {}, grace=0))

    def test_disabled_loop_never_due(self):
        os.environ["AUTONOMOUS_LOOP"] = "0"
        self.assertIsNone(autoloop.due_slot(self.at(8, 30), {}))

    def test_unknown_last_slot_does_not_block(self):
        st = {"last_auto_run": {"date": "2026-12-11", "slot": "03:00"}}
        self.assertEqual(autoloop.due_slot(self.at(8, 30), st), "08:00")

    def test_next_slot_labels(self):
        self.assertEqual(autoloop.next_slot(self.at(7, 0), {}), "12-11 08:00")
        self.assertEqual(autoloop.next_slot(self.at(9, 0), {"last_auto_run": {"date": "2026-12-11", "slot": "08:00"}}),
                         "12-11 20:00")
        self.assertEqual(autoloop.next_slot(self.at(22, 0), {}), "12-12 08:00")
        os.environ["AUTONOMOUS_LOOP"] = "0"
        self.assertEqual(autoloop.next_slot(self.at(22, 0), {}), "꺼짐")


# ---------------------------------------------------------------------------
# 인박스가 우선 · 락
# ---------------------------------------------------------------------------

class BusyTest(TempState):
    def test_empty_inbox_is_idle(self):
        self.assertEqual(autoloop.busy(), "")

    def test_pending_blocks(self):
        autoloop._save_inbox([{"id": "a", "status": "pending", "cmd": "/qa"}])
        self.assertIn("a", autoloop.busy())

    def test_running_blocks(self):
        autoloop._save_inbox([{"id": "b", "status": "running", "cmd": "/qa"}])
        self.assertIn("b", autoloop.busy())

    def test_done_and_error_do_not_block(self):
        autoloop._save_inbox([{"id": "c", "status": "done"}, {"id": "d", "status": "error"}])
        self.assertEqual(autoloop.busy(), "")

    def test_inbox_lock_blocks_but_stale_is_ignored(self):
        autoloop.INBOX_LOCK.write_text("1")
        self.assertEqual(autoloop.busy(), "인박스 처리 중")
        old = time.time() - autoloop.LOCK_STALE - 10
        os.utime(autoloop.INBOX_LOCK, (old, old))
        self.assertEqual(autoloop.busy(), "")

    def test_lock_is_exclusive_and_stale_recoverable(self):
        self.assertTrue(autoloop._acquire())
        self.assertFalse(autoloop._acquire())
        autoloop._release()
        self.assertTrue(autoloop._acquire())
        old = time.time() - autoloop.LOCK_STALE - 10
        os.utime(autoloop.LOCK, (old, old))
        autoloop._release()
        autoloop.LOCK.write_text("999")          # 죽은 프로세스가 남긴 락
        os.utime(autoloop.LOCK, (old, old))
        self.assertTrue(autoloop._acquire())
        autoloop._release()


# ---------------------------------------------------------------------------
# 아이디어 파싱 · 명령 검증
# ---------------------------------------------------------------------------

class IdeaParseTest(unittest.TestCase):
    APPS = ["01-orbit-merge", "02-salary-2027", "03-five-sec", "04-quick-decision"]

    def test_two_line_reply(self):
        idea, cmd = autoloop.parse_idea(
            "IDEA: 연봉 실수령액을 바로 비교하는 화면\nCMD: /improve 02-salary-2027 상단에 2026/2027 비교 토글 추가",
            self.APPS)
        self.assertEqual(idea, "연봉 실수령액을 바로 비교하는 화면")
        self.assertEqual(cmd, "/improve 02-salary-2027 상단에 2026/2027 비교 토글 추가")

    def test_markdown_and_bullets_are_stripped(self):
        idea, cmd = autoloop.parse_idea("**IDEA:** **소리로 즐기는 반응속도 테스트**\n**CMD:** `/improve 03-five-sec 음소거 상태에서도 진동`", self.APPS)
        self.assertIn("반응속도", idea)
        self.assertTrue(cmd.startswith("/improve 03-five-sec"))

    def test_unknown_slug_rejected(self):
        _, cmd = autoloop.parse_idea("IDEA: x\nCMD: /improve 99-nope 뭔가", self.APPS)
        self.assertEqual(cmd, "")

    def test_other_command_rejected(self):
        _, cmd = autoloop.parse_idea("IDEA: x\nCMD: /measure", self.APPS)
        self.assertEqual(cmd, "")

    def test_build_command(self):
        _, cmd = autoloop.parse_idea("IDEA: x\nCMD: /build 대출 이자 계산기", self.APPS)
        self.assertEqual(cmd, "/build 대출 이자 계산기")

    def test_build_too_short_rejected(self):
        _, cmd = autoloop.parse_idea("IDEA: x\nCMD: /build ㅋ", self.APPS)
        self.assertEqual(cmd, "")

    def test_missing_idea_falls_back_to_first_line(self):
        idea, cmd = autoloop.parse_idea("연말정산 환급액 미리보기\n/improve 02-salary-2027 환급액 카드", self.APPS)
        self.assertEqual(idea, "연말정산 환급액 미리보기")
        self.assertEqual(cmd, "")

    def test_garbage_reply(self):
        idea, cmd = autoloop.parse_idea("", self.APPS)
        self.assertEqual((idea, cmd), ("", ""))
        idea, cmd = autoloop.parse_idea("모르겠습니다.", self.APPS)
        self.assertEqual(cmd, "")

    def test_long_idea_is_cut(self):
        idea, _ = autoloop.parse_idea("IDEA: " + "가" * 400, self.APPS)
        self.assertLessEqual(len(idea), 120)


# ---------------------------------------------------------------------------
# 보고 문구
# ---------------------------------------------------------------------------

class ReportTest(TempState):
    def base(self, **kw):
        rep = {"id": "2026-12-11T08:00", "at": "2026-12-11T08:00:05", "trigger": "schedule",
               "slot": "08:00", "live": True, "ok": True,
               "repo": "Monomint-Lab/Monomint.Web-Arcade",
               "pull": {"ok": True, "detail": "최신", "action": "pull"},
               "qa": {"ok": True, "pages": 11, "duration": 63.4, "fails": [], "warns": []},
               "trends": {"summary": "트렌드 수집: Show HN 8건 · Reddit 6건", "titles": ["a", "b"]},
               "idea": "연봉 비교 화면", "cmd": "/improve 02-salary-2027 비교 토글",
               "provider": "gemini_cli:x", "elapsed": 78.2}
        rep.update(kw)
        return rep

    def test_pass_report_lines(self):
        text = autoloop.format_report(self.base())
        self.assertIn("자율 점검", text)
        self.assertIn("08:00", text)
        self.assertIn("PASS", text)
        self.assertIn("Show HN 8", text)
        self.assertIn("아이디어: 연봉 비교 화면", text)
        self.assertIn("명령: /improve 02-salary-2027", text)
        self.assertIn("정기", text)

    def test_fail_report_lists_fails(self):
        rep = self.base(ok=False, qa={"ok": False, "pages": 11, "duration": 40,
                                      "fails": ["apps/01-orbit-merge 콘솔 에러"], "warns": []})
        text = autoloop.format_report(rep)
        self.assertIn("FAIL", text)
        self.assertIn("apps/01-orbit-merge", text)

    def test_observation_failure_uses_text(self):
        rep = self.base(ok=False, qa={"ok": False, "kind": "observe",
                                      "text": "QA 관측 실패: playwright", "fails": []})
        text = autoloop.format_report(rep)
        self.assertIn("playwright", text)
        self.assertIn("[주의]", text)
        self.assertNotIn("FAIL", text)

    def test_missing_idea_note(self):
        rep = self.base(idea="", cmd="", idea_error="무료 AI 응답 없음")
        self.assertIn("아이디어 없음", autoloop.format_report(rep))

    def test_skipped_report(self):
        rep = self.base(skipped="인박스 대기(20261211-000001-1)")
        text = autoloop.format_report(rep)
        self.assertIn("건너뜀", text)
        self.assertIn("20261211-000001-1", text)
        self.assertNotIn("PASS", text)

    def test_alert_text(self):
        rep = self.base(ok=False, qa={"ok": False, "fails": ["x 콘솔 에러"]})
        text = autoloop.alert_text(rep)
        self.assertIn("자율 점검 실패", text)
        self.assertIn("x 콘솔 에러", text)

    def test_keyboard_only_with_cmd(self):
        self.assertIsNotNone(autoloop.keyboard(self.base()))
        self.assertIsNone(autoloop.keyboard(self.base(cmd="")))

    def test_callback_data_within_64_bytes(self):
        kb = autoloop.keyboard(self.base())
        for row in kb["inline_keyboard"]:
            for btn in row:
                self.assertLessEqual(len(btn["callback_data"].encode()), 64)

    def test_report_is_capped(self):
        rep = self.base(idea="가" * 500, cmd="/improve 02-salary-2027 " + "나" * 800)
        self.assertLessEqual(len(autoloop.format_report(rep)), 3800)


# ---------------------------------------------------------------------------
# 한 회차 (단계는 모두 mock)
# ---------------------------------------------------------------------------

class RunOnceTest(TempState):
    def setUp(self):
        super().setUp()
        self.sent = []
        self._patched = {}
        for name, value in (
            ("pull_repo", lambda repo=None: {"ok": True, "detail": "최신", "action": "pull"}),
            ("run_qa", lambda repo=None, live=None: {"ok": True, "pages": 11, "duration": 12.5,
                                                     "fails": [], "warns": [], "text": ""}),
            ("collect_trends", lambda: {"ok": True, "summary": "트렌드 수집: Show HN 4건", "titles": ["a", "b"]}),
            ("make_idea", lambda apps=None, trend_titles=None: ("연봉 비교 화면", "/improve 02-salary-2027 토글", "gemini_cli:x")),
            ("_apps", lambda: ["01-orbit-merge", "02-salary-2027"]),
            ("_record", lambda rec, scheduled: self.recorded.append((rec, scheduled))),
        ):
            self._patched[name] = getattr(autoloop, name)
            setattr(autoloop, name, value)
        self.recorded = []

    def tearDown(self):
        for name, value in self._patched.items():
            setattr(autoloop, name, value)
        super().tearDown()

    def test_pass_run(self):
        rep = autoloop.run_once(trigger="manual", live=True, now=datetime(2026, 12, 11, 8, 0))
        self.assertTrue(rep["ok"])
        self.assertEqual(rep["idea"], "연봉 비교 화면")
        self.assertIn("명령:", rep["text"])
        self.assertIsNotNone(autoloop.keyboard(rep))
        self.assertEqual(self.recorded[-1][1], False)   # 수동은 슬롯을 소비하지 않는다

    def test_schedule_consumes_slot(self):
        autoloop.run_once(trigger="schedule", slot="08:00", now=datetime(2026, 12, 11, 8, 0))
        self.assertTrue(self.recorded)
        self.assertTrue(self.recorded[0][1] is True)

    def test_qa_fail_sends_alert_first(self):
        autoloop.run_qa = lambda repo=None, live=None: {"ok": False, "fails": ["x 콘솔 에러"], "text": ""}
        rep = autoloop.run_once(trigger="manual", live=True, send=self.sent.append)
        self.assertFalse(rep["ok"])
        self.assertTrue(self.sent)
        self.assertIn("자율 점검 실패", self.sent[0])
        autoloop.run_qa = self._patched["run_qa"]

    def test_pull_fail_marks_not_ok(self):
        autoloop.pull_repo = lambda repo=None: {"ok": False, "detail": "403", "action": "pull"}
        rep = autoloop.run_once(trigger="manual", live=True)
        self.assertFalse(rep["ok"])
        self.assertIn("pull 실패", rep["text"])
        autoloop.pull_repo = self._patched["pull_repo"]

    def test_no_idea_still_reports(self):
        autoloop.make_idea = lambda apps=None, trend_titles=None: ("", "", "")
        rep = autoloop.run_once(trigger="manual", live=True)
        self.assertIn("아이디어 없음", rep["text"])
        self.assertIsNone(autoloop.keyboard(rep))
        autoloop.make_idea = self._patched["make_idea"]

    def test_observation_failure_does_not_alert(self):
        # 브라우저·playwright가 없는 것은 사이트 결함이 아니므로 🚨를 보내지 않는다
        autoloop.run_qa = lambda repo=None, live=None: {"ok": False, "kind": "observe",
                                                         "fails": [], "text": "playwright 없음"}
        rep = autoloop.run_once(trigger="manual", live=True, send=self.sent.append)
        self.assertTrue(rep["ok"])          # 사이트 결함은 아니다
        self.assertEqual(self.sent, [])      # 바로 경보는 보내지 않는다
        self.assertIn("playwright", rep["text"])
        autoloop.run_qa = self._patched["run_qa"]

    def test_busy_inbox_skips(self):
        autoloop._save_inbox([{"id": "q1", "status": "pending", "cmd": "/qa"}])
        rep = autoloop.run_once(trigger="schedule", slot="08:00")
        self.assertTrue(rep["skipped"])
        self.assertIn("q1", rep["skipped"])
        self.assertFalse(self.recorded)              # 슬롯을 소비하지 않는다(나중에 다시 시도)

    def test_stop_file_skips(self):
        self._patched["STOP_FILE"] = autoloop.STOP_FILE
        autoloop.STOP_FILE = self.tmp / "STOP"
        autoloop.STOP_FILE.write_text("stop")
        rep = autoloop.run_once(trigger="manual")
        self.assertIn("STOP", rep["skipped"])
        autoloop.STOP_FILE = self._patched["STOP_FILE"]

    def test_lock_held_skips(self):
        os.utime(autoloop.LOCK, None) if autoloop.LOCK.exists() else autoloop.LOCK.write_text("999")
        rep = autoloop.run_once(trigger="manual")
        self.assertTrue(rep["skipped"])
        self.assertIn("실행 중", rep["skipped"])
        autoloop._release()

    def test_exception_is_caught(self):
        def boom(repo=None, live=None):
            raise RuntimeError("qa 폭발")
        autoloop.run_qa = boom
        rep = autoloop.run_once(trigger="schedule", slot="08:00")
        self.assertFalse(rep["ok"])
        self.assertIn("실행 오류", rep["skipped"])
        self.assertFalse(autoloop.LOCK.exists())      # 락은 풀린다
        autoloop.run_qa = self._patched["run_qa"]

    def test_tick_runs_only_when_due(self):
        # 정기 슬롯만 본다 — 상시 회전(always-busy)은 슬롯 밖에서도 돌므로 끈다.
        # 끄지 않으면 07:00에 상시 회전이 돌아 실제 git·gh를 부른다(test_always_busy가 따로 검사).
        autoloop.set_always_on(False)
        sent = []
        self.assertIsNone(autoloop.tick(send=lambda t, m=None: sent.append(t),
                                        now=datetime(2026, 12, 11, 7, 0)))
        rep = autoloop.tick(send=lambda t, m=None: sent.append(t), now=datetime(2026, 12, 11, 8, 0))
        self.assertIsNotNone(rep)
        self.assertTrue(sent)

    def test_recorded_slot_is_not_due_again(self):
        autoloop._record = self._patched["_record"]
        autoloop._record({"id": "x", "date": "2026-12-11", "slot": "08:00",
                          "at": "2026-12-11T08:00:00", "trigger": "schedule", "ok": True,
                          "qa": "PASS", "idea": "", "cmd": ""}, True)
        st = self.state()
        self.assertEqual(st["last_auto_run"]["slot"], "08:00")
        self.assertIsNone(autoloop.due_slot(datetime(2026, 12, 11, 9, 0), st))
        self.assertEqual(autoloop.due_slot(datetime(2026, 12, 11, 20, 1), st), "20:00")


# ---------------------------------------------------------------------------
# 상태 기록 · 버튼
# ---------------------------------------------------------------------------

class CrashSafetyTest(TempState):
    """회차가 중간에 죽어도 같은 슬롯을 30초마다 다시 돌지 않아야 한다."""

    def test_pre_run_record_consumes_slot_with_date(self):
        def boom(*a, **k):
            raise RuntimeError("중간에 죽음")
        old_qa, old_trends, old_idea = autoloop.run_qa, autoloop.collect_trends, autoloop.make_idea
        autoloop.run_qa = boom
        autoloop.collect_trends = lambda: {"ok": False, "summary": "", "titles": []}
        autoloop.make_idea = lambda apps=None, trend_titles=None: ("", "", "")
        try:
            rep = autoloop.run_once(trigger="schedule", slot="08:00", now=datetime(2026, 12, 11, 8, 0))
        finally:
            autoloop.run_qa, autoloop.collect_trends, autoloop.make_idea = old_qa, old_trends, old_idea
        self.assertFalse(rep["ok"])
        st = self.state()
        self.assertEqual(st["last_auto_run"]["date"], "2026-12-11")
        self.assertEqual(st["last_auto_run"]["slot"], "08:00")
        # 같은 슬롯은 다시 돌지 않고, 다음 슬롯(20:00)은 정상으로 돌아온다
        self.assertIsNone(autoloop.due_slot(datetime(2026, 12, 11, 8, 30), st))
        self.assertEqual(autoloop.due_slot(datetime(2026, 12, 11, 20, 5), st), "20:00")

    def test_history_has_one_entry_per_failed_run(self):
        def boom(*a, **k):
            raise RuntimeError("중간에 죽음")
        old_qa = autoloop.run_qa
        autoloop.run_qa = boom
        try:
            for _ in range(3):
                autoloop.run_once(trigger="manual", now=datetime(2026, 12, 11, 9, 0))
        finally:
            autoloop.run_qa = old_qa
        hist = self.state()["auto_history"]
        self.assertEqual(len(hist), 3)
        self.assertTrue(all(h["ok"] is False for h in hist))


class StatePressTest(TempState):
    def test_record_keeps_last_auto_run_and_caps_history(self):
        for i in range(14):
            autoloop._record({"id": "2026-12-%02dT08:00" % (i + 1), "date": "2026-12-%02d" % (i + 1),
                              "slot": "08:00", "at": "2026-12-%02dT08:00:00" % (i + 1),
                              "trigger": "schedule", "ok": True, "qa": "PASS", "idea": "", "cmd": ""}, True)
        st = self.state()
        self.assertEqual(len(st["auto_history"]), autoloop.HISTORY_MAX)
        self.assertEqual(st["last_auto_run"]["date"], "2026-12-14")

    def test_manual_record_does_not_touch_last_auto_run(self):
        autoloop._record({"id": "m", "at": "2026-12-11T09:00:00", "trigger": "manual"}, False)
        st = self.state()
        self.assertNotIn("last_auto_run", st)
        self.assertEqual(len(st["auto_history"]), 1)

    def test_press_enqueues_once(self):
        # at은 지금 기준 1시간 전 — 고정 날짜는 PRESS_TTL_HOURS(72시간)가 지나면 만료돼 실패한다
        recent = (datetime.now() - timedelta(hours=1)).isoformat(timespec="seconds")
        autoloop._record({"id": "2026-12-11T08:00", "date": "2026-12-11", "slot": "08:00",
                          "at": recent, "trigger": "schedule", "ok": True,
                          "qa": "PASS", "idea": "연봉 비교", "cmd": "/improve 02-salary-2027 토글"}, True)
        calls = []
        old = autoloop.enqueue
        autoloop.enqueue = lambda cmd: (calls.append(cmd) or (True, "20261211-000001-1", "pushed"))
        try:
            ok, text = autoloop.press("2026-12-11T08:00")
            self.assertTrue(ok)
            self.assertIn("20261211-000001-1", text)
            self.assertEqual(calls, ["/improve 02-salary-2027 토글"])
            ok2, text2 = autoloop.press("2026-12-11T08:00", accept=False)
            self.assertTrue(ok2)
            self.assertIn("건너뛰", text2)
            ok3, _ = autoloop.press("nope")
            self.assertFalse(ok3)
        finally:
            autoloop.enqueue = old

    def test_press_rejects_bad_cmd(self):
        recent = (datetime.now() - timedelta(hours=1)).isoformat(timespec="seconds")
        autoloop._record({"id": "z", "at": recent, "trigger": "manual",
                          "cmd": "/measure"}, False)
        ok, text = autoloop.press("z")
        self.assertFalse(ok)
        self.assertIn("명령이 없습니다", text)

    def test_press_expires_old_report(self):
        old_at = (datetime.now() - timedelta(hours=autoloop.PRESS_TTL_HOURS + 1)).isoformat(timespec="seconds")
        autoloop._record({"id": "old", "at": old_at, "trigger": "manual",
                          "cmd": "/improve 02-salary-2027 x"}, False)
        ok, text = autoloop.press("old")
        self.assertFalse(ok)
        self.assertIn("지난", text)

    def test_enqueue_writes_pending_item_and_dedupes(self):
        from tools.monomint import tg_bot
        old = tg_bot._commit_inbox
        tg_bot._commit_inbox = lambda msg: (True, "pushed")
        try:
            ok, item_id, _ = autoloop.enqueue("/improve 02-salary-2027 토글")
            self.assertTrue(ok)
            items = json.loads(autoloop.INBOX.read_text(encoding="utf-8"))
            self.assertEqual(items[0]["status"], "pending")
            self.assertEqual(items[0]["by"], "autoloop")
            ok2, item_id2, why = autoloop.enqueue("/improve 02-salary-2027 토글")
            self.assertTrue(ok2)
            self.assertEqual(item_id2, item_id)
            self.assertIn("이미", why)
            self.assertEqual(len(json.loads(autoloop.INBOX.read_text(encoding="utf-8"))), 1)
        finally:
            tg_bot._commit_inbox = old

    def test_command_switches(self):
        self.assertIn("껐습니다", autoloop.command("off"))
        self.assertFalse(autoloop.enabled())
        self.assertIn("켰습니다", autoloop.command("on"))
        self.assertTrue(autoloop.enabled())
        self.assertIn("자율 점검 상태", autoloop.command("status"))
        self.assertIn("형식", autoloop.command("이상한값"))

    def test_command_run_calls_run_once(self):
        old = autoloop.run_once
        autoloop.run_once = lambda **kw: {"text": "보고서", "id": "x", "ok": True}
        try:
            self.assertEqual(autoloop.command(""), "보고서")
            self.assertEqual(autoloop.command("run"), "보고서")
        finally:
            autoloop.run_once = old


# ---------------------------------------------------------------------------
# Python 3.9 호환 (문법 + PEP 604)
# ---------------------------------------------------------------------------

class Python39Test(unittest.TestCase):
    def files(self):
        return sorted(p for p in MODULE_DIR.glob("*.py"))

    def test_modules_parse_under_python39(self):
        for path in self.files():
            src = path.read_text(encoding="utf-8-sig")
            try:
                ast.parse(src, filename=str(path), feature_version=(3, 9))
            except SyntaxError as e:
                self.fail("%s는 Python 3.9 문법이 아니다: %s" % (path.name, e))

    def test_pep604_annotations_need_future_import(self):
        """`dict | None`은 3.10부터다. 3.9에서 import되려면 future import가 있어야 한다."""
        for path in self.files():
            src = path.read_text(encoding="utf-8-sig")
            tree = ast.parse(src)
            future = any(isinstance(n, ast.ImportFrom) and n.module == "__future__"
                         and any(a.name == "annotations" for a in n.names) for n in tree.body)
            if future:
                continue
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    anns = [a.annotation for a in list(node.args.args) + list(node.args.kwonlyargs)]
                    if node.returns is not None:
                        anns.append(node.returns)
                    for ann in anns:
                        if ann is not None and any(
                                isinstance(b, ast.BinOp) and isinstance(b.op, ast.BitOr)
                                for b in ast.walk(ann)):
                            self.fail("%s:%d 는 PEP 604 타입인데 future import가 없다"
                                      % (path.name, node.lineno))

    def test_new_modules_have_future_import(self):
        for name in ("autoloop.py", "tg_bot.py"):
            src = (MODULE_DIR / name).read_text(encoding="utf-8-sig")
            self.assertIn("from __future__ import annotations", src, name)

    def test_no_walrus_free_style_constants_used(self):
        """3.10에서만 되는 문법(match 문)이 없는지 — ast 3.9 파싱으로 이미 걸러지지만 명시한다."""
        match_node = getattr(ast, "Match", None)
        for path in self.files():
            tree = ast.parse(path.read_text(encoding="utf-8-sig"))
            if match_node is not None:
                self.assertFalse(any(isinstance(n, match_node) for n in ast.walk(tree)), path.name)


if __name__ == "__main__":
    unittest.main()
