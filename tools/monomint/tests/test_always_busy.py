"""상시 회전(always-busy) mock 테스트 — 네트워크·git·QA·모델 없이 판정만 검증한다.

    python3 -m unittest tools.monomint.tests.test_always_busy -v
"""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path

from tools.monomint import autoloop, router

ENV_KEYS = ("AUTOLOOP_ALWAYS_ON", "AUTOLOOP_IDLE_MIN", "AUTOLOOP_FAIL_LIMIT",
            "AUTOLOOP_COOLDOWN_MIN", "AUTONOMOUS_LOOP", "AUTONOMOUS_IDEA")


class TempState(unittest.TestCase):
    """state.json·inbox·락을 임시 폴더로 돌려 실제 저장소·상태를 건드리지 않는다."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="alwaysbusy-"))
        self._old_state = router.STATE_FILE
        router.STATE_FILE = self.tmp / "state.json"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        self._paths = {k: getattr(autoloop, k) for k in ("INBOX", "LOCK", "INBOX_LOCK", "STOP_FILE")}
        autoloop.INBOX = self.tmp / "inbox.json"
        autoloop.INBOX.write_text("[]\n", encoding="utf-8")
        autoloop.LOCK = self.tmp / ".autoloop.lock"
        autoloop.INBOX_LOCK = self.tmp / ".inbox.lock"
        autoloop.STOP_FILE = self.tmp / "STOP"
        self._env = {k: os.environ.pop(k, None) for k in ENV_KEYS}
        os.environ["AUTOLOOP_ALWAYS_ON"] = "1"   # 기본은 꺼짐 — 여기서는 켰을 때의 동작을 본다

    def tearDown(self):
        router.STATE_FILE = self._old_state
        for k, v in self._paths.items():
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


class ConfigTest(TempState):
    def test_always_on_default_false(self):
        os.environ.pop("AUTOLOOP_ALWAYS_ON")
        self.assertFalse(autoloop.always_on())

    def test_env_can_turn_it_off(self):
        os.environ["AUTOLOOP_ALWAYS_ON"] = "off"
        self.assertFalse(autoloop.always_on())

    def test_state_switch_beats_env(self):
        autoloop.set_always_on(False)
        os.environ["AUTOLOOP_ALWAYS_ON"] = "1"
        self.assertFalse(autoloop.always_on())
        autoloop.set_always_on(True)
        self.assertTrue(autoloop.always_on())
        os.environ["AUTOLOOP_ALWAYS_ON"] = "0"
        self.assertTrue(autoloop.always_on())   # state가 이긴다

    def test_numeric_settings_defaults_and_env(self):
        self.assertEqual(autoloop.idle_min(), 5)
        self.assertEqual(autoloop.fail_limit(), 2)
        self.assertEqual(autoloop.cooldown_min(), 120)
        os.environ["AUTOLOOP_IDLE_MIN"] = "15"
        os.environ["AUTOLOOP_FAIL_LIMIT"] = "3"
        os.environ["AUTOLOOP_COOLDOWN_MIN"] = "40"
        self.assertEqual(autoloop.idle_min(), 15)
        self.assertEqual(autoloop.fail_limit(), 3)
        self.assertEqual(autoloop.cooldown_min(), 40)

    def test_numeric_settings_ignore_garbage(self):
        os.environ["AUTOLOOP_IDLE_MIN"] = "abc"
        self.assertEqual(autoloop.idle_min(), 5)


class TargetTest(TempState):
    def test_targets_cover_apps_and_repos(self):
        keys = [t["key"] for t in autoloop.targets()]
        for slug in ("01-orbit-merge", "03-five-sec", "04-quick-decision"):
            self.assertIn("app:" + slug, keys)
        self.assertNotIn("app:02-salary-2027", keys)
        for name in ("Monomint.Tools", "Monomint.ClipBrief", "Monomint.Services"):
            self.assertIn("repo:" + name, keys)
        self.assertNotIn("repo:monomint-lab.github.io", keys)
        self.assertNotIn("repo:Monomint.ReviewReply", keys)  # 법률 문구라 자동 순환 제외
        self.assertGreaterEqual(len(keys), 6)

    def test_every_target_has_fallback_ideas(self):
        for t in autoloop.targets():
            self.assertTrue(t.get("ideas"), t["key"])
            self.assertTrue(t.get("label"))
            if t["kind"] == "repo":
                self.assertIn("/", t["repo"])

    def test_rotation_follows_list_order(self):
        lst = autoloop.targets()
        st = self.state()
        st["auto_loop"] = {"cursor": 0}
        tgt, idx = autoloop.next_target(datetime(2026, 12, 11, 12, 0), st)
        self.assertEqual(tgt["key"], lst[0]["key"])
        autoloop._advance_cursor(lst[0]["key"])
        tgt2, _ = autoloop.next_target(datetime(2026, 12, 11, 12, 0), self.state())
        self.assertEqual(tgt2["key"], lst[1]["key"])

    def test_cursor_wraps_around(self):
        lst = autoloop.targets()
        autoloop._advance_cursor(lst[-1]["key"])
        tgt, _ = autoloop.next_target(datetime(2026, 12, 11, 12, 0), self.state())
        self.assertEqual(tgt["key"], lst[0]["key"])

    def test_cooling_target_is_skipped(self):
        lst = autoloop.targets()
        now = datetime(2026, 12, 11, 12, 0)
        st = {"auto_loop": {"cursor": 0, "cooling": {lst[0]["key"]: (now + timedelta(minutes=30)).isoformat()}}}
        tgt, idx = autoloop.next_target(now, st)
        self.assertEqual(tgt["key"], lst[1]["key"])
        self.assertEqual(idx, 1)

    def test_expired_cooling_is_ignored(self):
        lst = autoloop.targets()
        now = datetime(2026, 12, 11, 12, 0)
        st = {"auto_loop": {"cursor": 0, "cooling": {lst[0]["key"]: (now - timedelta(minutes=1)).isoformat()}}}
        tgt, _ = autoloop.next_target(now, st)
        self.assertEqual(tgt["key"], lst[0]["key"])

    def test_all_cooling_returns_none(self):
        now = datetime(2026, 12, 11, 12, 0)
        st = {"auto_loop": {"cooling": {t["key"]: (now + timedelta(minutes=10)).isoformat()
                                       for t in autoloop.targets()}}}
        tgt, _ = autoloop.next_target(now, st)
        self.assertIsNone(tgt)

    def test_target_by_key(self):
        self.assertEqual(autoloop._target_by_key("app:03-five-sec")["slug"], "03-five-sec")
        self.assertIsNone(autoloop._target_by_key("app:nope"))


class IdleTest(TempState):
    def test_idle_due_when_no_history(self):
        self.assertTrue(autoloop.idle_due(datetime(2026, 12, 11, 12, 0)))

    def test_recent_cycle_blocks(self):
        now = datetime(2026, 12, 11, 12, 0)
        self.write_state({"auto_loop": {"last_cycle_at": (now - timedelta(minutes=2)).isoformat()}})
        self.assertFalse(autoloop.idle_due(now))

    def test_old_cycle_allows(self):
        now = datetime(2026, 12, 11, 12, 0)
        self.write_state({"auto_loop": {"last_cycle_at": (now - timedelta(minutes=6)).isoformat()}})
        self.assertTrue(autoloop.idle_due(now))

    def test_recent_scheduled_run_blocks(self):
        now = datetime(2026, 12, 11, 12, 0)
        self.write_state({"last_auto_run": {"date": "2026-12-11", "slot": "08:00",
                                            "at": (now - timedelta(minutes=3)).isoformat()}})
        self.assertFalse(autoloop.idle_due(now))

    def test_pending_inbox_blocks(self):
        autoloop.INBOX.write_text(json.dumps([{"id": "a", "cmd": "/qa", "status": "pending"}]),
                                  encoding="utf-8")
        self.assertFalse(autoloop.idle_due(datetime(2026, 12, 11, 12, 0)))

    def test_stop_file_blocks(self):
        autoloop.STOP_FILE.write_text("", encoding="utf-8")
        self.assertFalse(autoloop.idle_due(datetime(2026, 12, 11, 12, 0)))

    def test_disabled_blocks(self):
        autoloop.set_enabled(False)
        self.assertFalse(autoloop.idle_due(datetime(2026, 12, 11, 12, 0)))

    def test_always_off_blocks(self):
        autoloop.set_always_on(False)
        self.assertFalse(autoloop.idle_due(datetime(2026, 12, 11, 12, 0)))


class MarkCycleTest(TempState):
    def test_success_clears_fail_and_cooling(self):
        key = autoloop.targets()[0]["key"]
        self.write_state({"auto_loop": {"fails": {key: 1}, "cooling": {key: "2000-01-01T00:00:00"}}})
        mark = autoloop._mark_cycle(key, True, "ok", datetime(2026, 12, 11, 12, 0), "v1.0.1", "지시")
        self.assertFalse(mark["entered_cooldown"])
        al = self.state()["auto_loop"]
        self.assertNotIn(key, al["fails"])
        self.assertNotIn(key, al["cooling"])
        self.assertEqual(al["cycle_history"][-1]["target"], key)

    def test_two_failures_enter_cooldown(self):
        key = autoloop.targets()[0]["key"]
        now = datetime(2026, 12, 11, 12, 0)
        first = autoloop._mark_cycle(key, False, "실패", now)
        self.assertFalse(first["entered_cooldown"])
        self.assertEqual(first["fails"], 1)
        second = autoloop._mark_cycle(key, False, "실패", now + timedelta(minutes=5))
        self.assertTrue(second["entered_cooldown"])
        until = self.state()["auto_loop"]["cooling"][key]
        self.assertTrue(until)
        self.assertTrue(autoloop._cooling(self.state(), key, now + timedelta(minutes=6)))

    def test_history_is_capped(self):
        key = autoloop.targets()[0]["key"]
        now = datetime(2026, 12, 11, 12, 0)
        for i in range(autoloop.CYCLE_HISTORY + 5):
            autoloop._mark_cycle(key, True, "ok%d" % i, now + timedelta(minutes=i))
        self.assertEqual(len(self.state()["auto_loop"]["cycle_history"]), autoloop.CYCLE_HISTORY)


class TaskTest(TempState):
    def test_fallback_idea_when_ai_fails(self):
        old = router.ask
        router.ask = lambda *a, **kw: (_ for _ in ()).throw(RuntimeError("no provider"))
        try:
            idea, prov = autoloop.make_task(autoloop.targets()[0])
        finally:
            router.ask = old
        self.assertTrue(idea)
        self.assertEqual(prov, "고정")

    def test_ai_idea_is_used(self):
        old = router.ask
        router.ask = lambda *a, **kw: ("groq:oss", "결과 화면에 공유 버튼을 넣어라")
        try:
            idea, prov = autoloop.make_task(autoloop.targets()[0])
        finally:
            router.ask = old
        self.assertEqual(idea, "결과 화면에 공유 버튼을 넣어라")
        self.assertEqual(prov, "groq:oss")

    def test_garbage_ai_line_falls_back(self):
        old = router.ask
        router.ask = lambda *a, **kw: ("groq:oss", "짧")
        try:
            idea, prov = autoloop.make_task(autoloop.targets()[0])
        finally:
            router.ask = old
        self.assertEqual(prov, "고정")
        self.assertGreaterEqual(len(idea), 8)

    def test_clean_task_strips_decoration(self):
        self.assertEqual(autoloop._clean_task('**지시: "공유 버튼을 넣어라"**'), "공유 버튼을 넣어라")

    def test_task_prompt_forbids_duplicate_features(self):
        """이미 있는 버튼·기능을 중복 추가하지 말라는 규칙이 모델 프롬프트에 실린다."""
        seen = {}
        old = router.ask

        def fake_ask(prompt, *a, **kw):
            seen["prompt"] = prompt
            return "groq:oss", "결과 화면의 안내 문구를 한 줄 다듬어라"

        router.ask = fake_ask
        try:
            idea, prov = autoloop.make_task(autoloop.targets()[0])
        finally:
            router.ask = old
        self.assertEqual(idea, "결과 화면의 안내 문구를 한 줄 다듬어라")
        self.assertEqual(prov, "groq:oss")
        self.assertIn(autoloop.NO_DUP_RULE, seen["prompt"])
        self.assertIn("중복", autoloop.NO_DUP_RULE)
        self.assertIn("이미 있는 버튼", autoloop.NO_DUP_RULE)


class ReportTest(TempState):
    def test_success_line_is_short(self):
        tgt = autoloop.targets()[0]
        text = autoloop._cycle_message(tgt, {"ok": True, "ver": "v1.0.1", "note": "공유 버튼"}, {})
        self.assertIn("[완료]", text)
        self.assertIn("v1.0.1", text)
        self.assertLess(len(text), 120)

    def test_failure_line_mentions_cooldown(self):
        tgt = autoloop.targets()[0]
        text = autoloop._cycle_message(tgt, {"ok": False, "note": "QA 실패"},
                                       {"fails": 2, "entered_cooldown": True})
        self.assertIn("[주의]", text)
        self.assertIn("건너뜁니다", text)

    def test_tg_budget_caps_per_hour(self):
        now = datetime(2026, 12, 11, 12, 0)
        allowed = sum(1 for _ in range(autoloop.TG_PER_HOUR + 3) if autoloop._tg_budget(now))
        self.assertEqual(allowed, autoloop.TG_PER_HOUR)
        self.assertTrue(autoloop._tg_budget(now + timedelta(hours=2)))


class CycleTest(TempState):
    def setUp(self):
        super().setUp()
        self.sent = []
        self._patched = {}
        for name, value in (
            ("pull_repo", lambda repo=None: {"ok": True, "detail": "최신", "action": "pull"}),
            ("_baseline_ok", lambda tgt: (True, "[완료] PASS")),
            ("make_task", lambda tgt, state=None: ("공유 버튼을 넣어라", "groq")),
            ("_execute", lambda tgt, instr: {"ok": True, "ver": "v1.0.1", "note": "공유 버튼", "changed": ["index.html"]}),
            ("_apps", lambda: ["01-orbit-merge"]),
        ):
            self._patched[name] = getattr(autoloop, name)
            setattr(autoloop, name, value)

    def tearDown(self):
        for name, value in self._patched.items():
            setattr(autoloop, name, value)
        super().tearDown()

    def test_success_sends_one_line_and_moves_cursor(self):
        now = datetime(2026, 12, 11, 12, 0)
        rep = autoloop.cycle_once(send=self.sent.append, now=now)
        self.assertTrue(rep["ok"])
        self.assertEqual(rep["target"], autoloop.targets()[0]["key"])
        self.assertEqual(len(self.sent), 1)
        self.assertLess(len(self.sent[0]), 120)
        self.assertEqual(self.state()["auto_loop"]["cursor"], 1)

    def test_failure_is_silent_until_cooldown(self):
        autoloop._execute = lambda tgt, instr: {"ok": False, "ver": "", "note": "QA 실패", "changed": []}
        now = datetime(2026, 12, 11, 12, 0)
        tgt = autoloop.targets()[0]
        rep = autoloop.cycle_once(send=self.sent.append, now=now, target=tgt)
        self.assertFalse(rep["ok"])
        self.assertEqual(self.sent, [])                       # 1회 실패는 조용히
        rep2 = autoloop.cycle_once(send=self.sent.append, now=now + timedelta(minutes=5), target=tgt)
        self.assertFalse(rep2["ok"])
        self.assertEqual(len(self.sent), 1)                   # 2회째 = 쿨다운 진입, 한 통만
        self.assertIn("건너뜁니다", self.sent[0])

    def test_baseline_failure_skips_without_model_work(self):
        autoloop._baseline_ok = lambda tgt: (False, "[실패] FAIL 2건")
        calls = []
        autoloop._execute = lambda tgt, instr: calls.append(instr) or {"ok": True}
        rep = autoloop.cycle_once(now=datetime(2026, 12, 11, 12, 0))
        self.assertFalse(rep["ok"])
        self.assertIn("기준선", rep["note"])
        self.assertEqual(calls, [])

    def test_busy_inbox_skips(self):
        autoloop.INBOX.write_text(json.dumps([{"id": "x", "cmd": "/qa", "status": "pending"}]),
                                  encoding="utf-8")
        rep = autoloop.cycle_once(now=datetime(2026, 12, 11, 12, 0))
        self.assertIn("인박스", rep["skipped"])

    def test_stop_file_skips(self):
        autoloop.STOP_FILE.write_text("", encoding="utf-8")
        rep = autoloop.cycle_once(now=datetime(2026, 12, 11, 12, 0))
        self.assertIn("STOP", rep["skipped"])

    def test_instruction_override(self):
        rep = autoloop.cycle_once(now=datetime(2026, 12, 11, 12, 0), instruction="직접 지시")
        self.assertEqual(rep["instruction"], "직접 지시")

    def test_all_cooling_skips(self):
        now = datetime(2026, 12, 11, 12, 0)
        self.write_state({"auto_loop": {"cooling": {t["key"]: (now + timedelta(minutes=9)).isoformat()
                                                   for t in autoloop.targets()}}})
        rep = autoloop.cycle_once(now=now)
        self.assertIn("쿨다운", rep["skipped"])

    def test_exception_is_caught(self):
        autoloop._execute = lambda tgt, instr: (_ for _ in ()).throw(RuntimeError("boom"))
        rep = autoloop.cycle_once(now=datetime(2026, 12, 11, 12, 0))
        self.assertFalse(rep["ok"])
        self.assertIn("boom", rep["note"])

    def test_exception_sets_idle_gap(self):
        """오류로 끝난 회차도 유휴 시간을 새로 잡아 30초마나 재시도하지 않는다."""
        autoloop._execute = lambda tgt, instr: (_ for _ in ()).throw(RuntimeError("boom"))
        now = datetime(2026, 12, 11, 12, 0)
        autoloop.cycle_once(now=now)
        self.assertFalse(autoloop.idle_due(now + timedelta(seconds=30)))
        self.assertTrue(autoloop.idle_due(now + timedelta(minutes=6)))

    def test_tick_runs_cycle_when_idle(self):
        now = datetime(2026, 12, 11, 9, 30)
        self.write_state({"last_auto_run": {"date": "2026-12-11", "slot": "08:00",
                                            "at": "2026-12-11T08:00:00"}})
        rep = autoloop.tick(send=lambda text, markup=None: self.sent.append(text), now=now)
        self.assertIsNotNone(rep)
        self.assertTrue(rep.get("ok"))

    def test_tick_does_not_cycle_when_recent(self):
        now = datetime(2026, 12, 11, 9, 30)
        self.write_state({"last_auto_run": {"date": "2026-12-11", "slot": "08:00",
                                            "at": "2026-12-11T08:00:00"},
                          "auto_loop": {"last_cycle_at": (now - timedelta(minutes=1)).isoformat()}})
        self.assertIsNone(autoloop.tick(send=lambda text, markup=None: self.sent.append(text), now=now))


class ExecuteTest(TempState):
    def setUp(self):
        super().setUp()
        self._saved = {}

    def patch_agent(self, **kw):
        from tools.monomint import pr_gate
        self._saved.setdefault((pr_gate, "blocked"), pr_gate.blocked)
        pr_gate.blocked = lambda root: ""
        from tools.monomint import agent as ag
        for name, value in kw.items():
            self._saved[(ag, name)] = getattr(ag, name)
            setattr(ag, name, value)
        return ag

    def tearDown(self):
        for (mod, name), value in self._saved.items():
            setattr(mod, name, value)
        super().tearDown()

    def test_repo_success(self):
        from tools.monomint import repo_agent
        self._saved[(repo_agent, "improve")] = repo_agent.improve
        repo_agent.improve = lambda repo, instr: "[완료] %s 개선 완료 · index.html" % repo
        res = autoloop._execute({"kind": "repo", "repo": "Monomint-Lab/X", "key": "repo:X"}, "지시")
        self.assertTrue(res["ok"])
        self.assertIn("개선 완료", res["note"])

    def test_repo_failure(self):
        from tools.monomint import repo_agent
        self._saved[(repo_agent, "improve")] = repo_agent.improve
        repo_agent.improve = lambda repo, instr: "[실패] 개선 취소 — 파일 밖 경로"
        res = autoloop._execute({"kind": "repo", "repo": "Monomint-Lab/X", "key": "repo:X"}, "지시")
        self.assertFalse(res["ok"])

    def test_app_success_commits(self):
        committed = []
        ag = self.patch_agent(
            snapshot_app=lambda slug: {"index.html": "x"},
            _read_parts=lambda slug: None,
            patch_app=lambda slug, instr, snap: {"changed": ["index.html"], "version": "v1.0.1",
                                                 "note": "리드 강조"},
            verify_and_heal=lambda slug: True,
            revert_app=lambda slug, new_app, snap=None: ["index.html 복구"],
        )
        from tools.monomint import tg_bot
        self._saved[(tg_bot, "_commit_paths")] = tg_bot._commit_paths
        tg_bot._commit_paths = lambda msg, *paths: committed.append((msg, paths)) or (True, "pushed")
        res = autoloop._execute({"kind": "app", "slug": "02-salary-2027", "key": "app:02-salary-2027"}, "지시")
        self.assertTrue(res["ok"])
        self.assertEqual(res["ver"], "v1.0.1")
        self.assertEqual(len(committed), 1)
        self.assertIn("apps/02-salary-2027", committed[0][1])
        self.assertIn("tools/qa.py", committed[0][1])

    def test_app_qa_fail_reverts(self):
        reverted = []
        self.patch_agent(
            snapshot_app=lambda slug: {"index.html": "x"},
            _read_parts=lambda slug: None,
            patch_app=lambda slug, instr, snap: {"changed": ["index.html"], "version": "v1.0.1", "note": ""},
            verify_and_heal=lambda slug: False,
            revert_app=lambda slug, new_app, snap=None: reverted.append(slug) or ["index.html 복구"],
        )
        res = autoloop._execute({"kind": "app", "slug": "03-five-sec", "key": "app:03-five-sec"}, "지시")
        self.assertFalse(res["ok"])
        self.assertEqual(reverted, ["03-five-sec"])
        self.assertIn("되돌림", res["note"])

    def test_app_no_change_is_failure(self):
        self.patch_agent(
            snapshot_app=lambda slug: {"index.html": "x"},
            _read_parts=lambda slug: None,
            patch_app=lambda slug, instr, snap: {"changed": [], "version": None, "note": "",
                                                 "skipped": ["find가 0번 나온다"]},
            verify_and_heal=lambda slug: True,
            revert_app=lambda slug, new_app, snap=None: [],
        )
        res = autoloop._execute({"kind": "app", "slug": "01-orbit-merge", "key": "app:01"}, "지시")
        self.assertFalse(res["ok"])
        self.assertIn("적용된 변경 없음", res["note"])

    def test_app_model_error_is_caught_and_reverted(self):
        reverted = []
        self.patch_agent(
            snapshot_app=lambda slug: {"index.html": "x"},
            _read_parts=lambda slug: None,
            patch_app=lambda slug, instr, snap: (_ for _ in ()).throw(RuntimeError("model down")),
            verify_and_heal=lambda slug: True,
            revert_app=lambda slug, new_app, snap=None: reverted.append(slug) or [],
        )
        res = autoloop._execute({"kind": "app", "slug": "02-salary-2027", "key": "app:02"}, "지시")
        self.assertFalse(res["ok"])
        self.assertIn("model down", res["note"])
        self.assertEqual(reverted, ["02-salary-2027"])


class StaleRunningTest(TempState):
    def test_stale_running_does_not_block(self):
        old = (datetime(2026, 12, 11, 12, 0) - timedelta(minutes=60)).isoformat()
        autoloop.INBOX.write_text(json.dumps([{"id": "x", "cmd": "/qa", "status": "running",
                                               "started_at": old}]), encoding="utf-8")
        self.assertEqual(autoloop.busy(), "")
        self.assertTrue(autoloop.idle_due(datetime(2026, 12, 11, 12, 0)))

    def test_fresh_running_blocks(self):
        recent = (datetime.now() - timedelta(minutes=2)).isoformat()
        autoloop.INBOX.write_text(json.dumps([{"id": "x", "cmd": "/qa", "status": "running",
                                               "started_at": recent}]), encoding="utf-8")
        self.assertIn("실행 중", autoloop.busy())

    def test_stale_predicate(self):
        now = datetime(2026, 12, 11, 12, 0)
        self.assertTrue(autoloop._stale_running(
            {"status": "running", "started_at": (now - timedelta(minutes=50)).isoformat()}, now))
        self.assertFalse(autoloop._stale_running(
            {"status": "running", "started_at": (now - timedelta(minutes=10)).isoformat()}, now))
        self.assertFalse(autoloop._stale_running({"status": "pending"}, now))

    def test_recover_requeues_once_then_errors(self):
        from tools.monomint import tg_bot
        old = (datetime.now() - timedelta(minutes=60)).isoformat(timespec="seconds")
        items = [{"id": "x", "cmd": "/qa", "status": "running", "started_at": old}]
        self.assertTrue(tg_bot._recover_stale_running(items))
        self.assertEqual(items[0]["status"], "pending")
        self.assertTrue(items[0]["retried"])
        items[0]["status"] = "running"
        self.assertTrue(tg_bot._recover_stale_running(items))
        self.assertEqual(items[0]["status"], "error")
        self.assertFalse(tg_bot._recover_stale_running(items))


class ReviveTest(TempState):
    def write_inbox(self, items):
        autoloop.INBOX.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")

    def test_revives_legacy_improve_error(self):
        self.write_inbox([
            {"id": "a", "cmd": "/improve 02-salary-2027 지시", "status": "error",
             "result": "RuntimeError: apps/02-salary-2027/ 에는 템플릿 마커가 없어 자동 개선할 수 없다(손으로 만든 앱)"},
            {"id": "b", "cmd": "/qa", "status": "error", "result": "템플릿 마커가 없어 자동 개선할 수 없다"},
            {"id": "c", "cmd": "/improve 03-five-sec 지시", "status": "done", "result": ""},
        ])
        revived = autoloop.revive_legacy_errors()
        self.assertEqual(revived, ["a"])
        items = {i["id"]: i for i in autoloop._load_inbox()}
        self.assertEqual(items["a"]["status"], "pending")
        self.assertIsNone(items["a"]["result"])
        self.assertEqual(items["b"]["status"], "error")     # /improve가 아니다
        self.assertEqual(items["c"]["status"], "done")

    def test_revives_repo_done_failure_too(self):
        self.write_inbox([{"id": "a", "cmd": "/improve repo:tools 첫 화면에 카드를", "status": "done",
                          "result": "apps/repo:tools/ 를 찾지 못했다"}])
        self.assertEqual(autoloop.revive_legacy_errors(), ["a"])
        self.assertEqual(autoloop._load_inbox()[0]["status"], "pending")

    def test_skips_when_same_command_is_already_pending(self):
        self.write_inbox([
            {"id": "a", "cmd": "/improve 02-salary-2027 지시", "status": "error",
             "result": "apps/02-salary-2027/ 에는 템플릿 마커가 없어 자동 개선할 수 없다"},
            {"id": "b", "cmd": "/improve 02-salary-2027 지시", "status": "pending"},
        ])
        self.assertEqual(autoloop.revive_legacy_errors(), [])

    def test_runs_only_once(self):
        self.write_inbox([{"id": "a", "cmd": "/improve 02-salary-2027 지시", "status": "error",
                          "result": "apps/repo:tools/ 를 찾지 못했다"}])
        self.assertEqual(autoloop.revive_legacy_errors(), ["a"])
        # 다시 error가 되어도 두 번째부터는 살리지 않는다
        self.write_inbox([{"id": "a", "cmd": "/improve 02-salary-2027 지시", "status": "error",
                          "result": "apps/repo:tools/ 를 찾지 못했다"}])
        self.assertEqual(autoloop.revive_legacy_errors(), [])

    def test_other_errors_are_left_alone(self):
        self.write_inbox([{"id": "a", "cmd": "/improve 01-orbit-merge 지시", "status": "error",
                          "result": "RuntimeError: model down"}])
        self.assertEqual(autoloop.revive_legacy_errors(), [])


class CommandTest(TempState):
    def test_always_switch(self):
        self.assertIn("껐습니다", autoloop.command("always off"))
        self.assertFalse(autoloop.always_on())
        self.assertIn("켰습니다", autoloop.command("always on"))
        self.assertTrue(autoloop.always_on())

    def test_always_status_line(self):
        text = autoloop.command("always")
        self.assertIn("상시 회전", text)
        self.assertIn("다음", text)

    def test_status_mentions_always_on(self):
        self.assertIn("상시 회전", autoloop.command("status"))

    def test_cycle_command_runs_once(self):
        old = autoloop.cycle_once
        autoloop.cycle_once = lambda **kw: {"ok": True, "target": "app:x", "note": "ok",
                                            "instruction": "지시", "ver": "v1.0.1", "skipped": ""}
        try:
            text = autoloop.command("cycle")
        finally:
            autoloop.cycle_once = old
        self.assertIn("상시 회전 1회", text)
        self.assertIn("[완료]", text)


if __name__ == "__main__":
    unittest.main()
