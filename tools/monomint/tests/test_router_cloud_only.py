"""수박이 클라우드 전담(cloud_only) 테스트 — 실제 키·네트워크·올라마 없이 판정만 본다.

    python3 -m unittest tools.monomint.tests.test_router_cloud_only -v

- `ask(cloud_only=True)`와 `MONOMINT_CLOUD_ONLY=1`은 클라우드 무료 제공자만 쓴다
  (Ollama·Gemini CLI가 체인에 한 줄도 없다).
- `autoloop`은 기본이 클라우드 전담이고 `AUTOLOOP_ALLOW_LOCAL=1`일 때만 로컬까지 허용한다.
"""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools.monomint import autoloop, router

ENV_KEYS = (
    "MONOMINT_CLOUD_ONLY",
    "AUTOLOOP_ALLOW_LOCAL",
    "AUTONOMOUS_IDEA",
    "GROQ_API_KEY",
    "GEMINI_CLI_BIN",
    "GEMINI_CLI_ENABLE",
    "GEMINI_CLI_PRIORITY",
    "OLLAMA_PRIORITY",
    "OLLAMA_MODEL",
)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="cloudonly-"))
        self._old_state, self._old_cache = router.STATE_FILE, router.CACHE_DIR
        router.STATE_FILE = self.tmp / "state.json"
        router.CACHE_DIR = self.tmp / "cache"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        self._old_load_env = router.load_env
        router.load_env = lambda: {}
        self._env = {k: os.environ.pop(k, None) for k in ENV_KEYS}

    def tearDown(self):
        router.STATE_FILE, router.CACHE_DIR = self._old_state, self._old_cache
        router.load_env = self._old_load_env
        for k, v in self._env.items():
            os.environ.pop(k, None)          # 테스트가 남긴 값은 지운다(다른 테스트로 새지 않게)
            if v is not None:
                os.environ[k] = v
        shutil.rmtree(self.tmp, ignore_errors=True)


class DefaultTest(Base):
    def test_default_is_off_and_chain_keeps_local(self):
        self.assertFalse(router.cloud_only_default())
        ids = [pid for pid, _ in router._tier_chain("light", "질문", 200)]
        self.assertIn(router.OLLAMA_ID, ids)
        self.assertIn(router.GEMINI_CLI_ID, ids)

    def test_env_turns_it_on(self):
        for val in ("1", "true", "ON", "yes"):
            os.environ[router.CLOUD_ONLY_ENV] = val
            self.assertTrue(router.cloud_only_default(), val)
        for val in ("0", "off", "", "nope"):
            os.environ[router.CLOUD_ONLY_ENV] = val
            self.assertFalse(router.cloud_only_default(), val)


class ChainTest(Base):
    def test_cloud_only_chain_has_no_local_provider(self):
        ids = [pid for pid, _ in router._tier_chain("light", "질문", 200, cloud_only=True)]
        self.assertNotIn(router.OLLAMA_ID, ids)
        self.assertNotIn(router.GEMINI_CLI_ID, ids)
        self.assertIn("groq", ids)
        self.assertIn("zai", ids)

    def test_cloud_only_ignores_priority_first(self):
        os.environ["OLLAMA_PRIORITY"] = "first"
        os.environ["GEMINI_CLI_PRIORITY"] = "first"
        ids = [pid for pid, _ in router._tier_chain("hard", "질문", 2000, cloud_only=True)]
        self.assertEqual(ids[0], "groq")
        self.assertNotIn(router.OLLAMA_ID, ids)
        self.assertNotIn(router.GEMINI_CLI_ID, ids)


class AskTest(Base):
    def test_cloud_only_never_calls_local(self):
        os.environ["GROQ_API_KEY"] = "test-groq"
        seen = []

        def fake(pid, model, *_a, **_kw):
            seen.append(pid)
            return "클라우드 답"

        with mock.patch.object(router, "ollama_model", return_value="qwen2.5:7b"), \
                mock.patch.object(router, "_call_model", side_effect=fake):
            prov, text = router.ask("질문", use_cache=False, tier="light", cloud_only=True)
        self.assertTrue(prov.startswith("groq:"), prov)
        self.assertEqual(text, "클라우드 답")
        self.assertNotIn(router.OLLAMA_ID, seen)
        self.assertNotIn(router.GEMINI_CLI_ID, seen)

    def test_env_cloud_only_applies_when_argument_omitted(self):
        os.environ[router.CLOUD_ONLY_ENV] = "1"
        os.environ["GROQ_API_KEY"] = "test-groq"
        seen = []

        def fake(pid, model, *_a, **_kw):
            seen.append(pid)
            return "클라우드 답"

        with mock.patch.object(router, "ollama_model", return_value="qwen2.5:7b"), \
                mock.patch.object(router, "_call_model", side_effect=fake):
            prov, _ = router.ask("질문", use_cache=False, tier="light")
        self.assertTrue(prov.startswith("groq:"), prov)
        self.assertNotIn(router.OLLAMA_ID, seen)

    def test_explicit_false_still_reaches_local(self):
        os.environ[router.CLOUD_ONLY_ENV] = "1"          # 환경변수보다 인자가 이긴다
        with mock.patch.object(router, "ollama_model", return_value="qwen2.5:7b"), \
                mock.patch.object(router, "_call_model", return_value="로컬 답"):
            prov, text = router.ask("질문", use_cache=False, tier="light", cloud_only=False)
        self.assertEqual(prov, "ollama:qwen2.5:7b")
        self.assertEqual(text, "로컬 답")

    def test_cache_is_not_shared_between_modes(self):
        os.environ["GROQ_API_KEY"] = "test-groq"
        calls = []

        def fake(pid, model, *_a, **_kw):
            calls.append(pid)
            return "답 %d" % len(calls)

        with mock.patch.object(router, "_call_model", side_effect=fake):
            router.ask("같은 질문", use_cache=True, tier="light", cloud_only=True)
            router.ask("같은 질문", use_cache=True, tier="light", cloud_only=True)
            self.assertEqual(len(calls), 1)              # 같은 모드는 캐시를 쓴다
            router.ask("같은 질문", use_cache=True, tier="light", cloud_only=False)
            self.assertEqual(len(calls), 2)              # 모드가 다르면 다시 부른다


class AutoloopTest(Base):
    def setUp(self):
        super().setUp()
        self._paths = {k: getattr(autoloop, k) for k in ("INBOX", "LOCK", "INBOX_LOCK", "STOP_FILE")}
        autoloop.INBOX = self.tmp / "inbox.json"
        autoloop.INBOX.write_text("[]\n", encoding="utf-8")
        autoloop.LOCK = self.tmp / ".autoloop.lock"
        autoloop.INBOX_LOCK = self.tmp / ".inbox.lock"
        autoloop.STOP_FILE = self.tmp / "STOP"

    def tearDown(self):
        for k, v in self._paths.items():
            setattr(autoloop, k, v)
        super().tearDown()

    def test_allow_local_default_off(self):
        self.assertFalse(autoloop.allow_local())
        os.environ[autoloop.ALLOW_LOCAL_ENV] = "1"
        self.assertTrue(autoloop.allow_local())
        os.environ[autoloop.ALLOW_LOCAL_ENV] = "off"
        self.assertFalse(autoloop.allow_local())

    def test_ask_cloud_passes_cloud_only_by_default(self):
        with mock.patch.object(router, "ask", return_value=("groq:x", "답")) as ask:
            self.assertEqual(autoloop.ask_cloud("질문", 200, 0.6, False), ("groq:x", "답"))
        self.assertIs(ask.call_args[1]["cloud_only"], True)
        self.assertEqual(ask.call_args[1]["tier"], "light")

    def test_ask_cloud_allows_local_when_env_set(self):
        os.environ[autoloop.ALLOW_LOCAL_ENV] = "1"
        with mock.patch.object(router, "ask", return_value=("ollama:q", "답")) as ask:
            autoloop.ask_cloud("질문", 200, 0.6, False)
        self.assertIs(ask.call_args[1]["cloud_only"], False)

    def test_make_task_wraps_model_call_cloud_only(self):
        tgt = autoloop.TARGETS[0]
        with mock.patch.object(router, "ask", return_value=("groq:x", "공유 버튼을 한 줄로 더 분명하게")) as ask:
            idea, prov = autoloop.make_task(tgt)
        self.assertEqual(prov, "groq:x")
        self.assertTrue(idea)
        self.assertIs(ask.call_args[1]["cloud_only"], True)

    def test_make_idea_wraps_model_call_cloud_only(self):
        os.environ["AUTONOMOUS_IDEA"] = "1"
        raw = "IDEA: 결과 화면에 공유 버튼 추가\nCMD: /improve 01-orbit-merge 결과 화면에 공유 버튼 추가"
        with mock.patch.object(router, "ask", return_value=("groq:x", raw)) as ask:
            idea, cmd, prov = autoloop.make_idea(["01-orbit-merge"])
        self.assertEqual(prov, "groq:x")
        self.assertIn("공유", idea)
        self.assertIs(ask.call_args[1]["cloud_only"], True)


class CliFlagTest(Base):
    def test_allow_local_flag_sets_env(self):
        from typer.testing import CliRunner
        from tools.monomint import cli

        runner = CliRunner()
        os.environ.pop(autoloop.ALLOW_LOCAL_ENV, None)
        with mock.patch.object(autoloop, "status_text", return_value="상태"):
            res = runner.invoke(cli.app, ["auto-loop", "--allow-local"])
        self.assertEqual(res.exit_code, 0, res.output)
        self.assertEqual(os.environ.get(autoloop.ALLOW_LOCAL_ENV), "1")

    def test_flag_absent_keeps_local_off(self):
        from typer.testing import CliRunner
        from tools.monomint import cli

        runner = CliRunner()
        os.environ.pop(autoloop.ALLOW_LOCAL_ENV, None)
        with mock.patch.object(autoloop, "status_text", return_value="상태"):
            res = runner.invoke(cli.app, ["auto-loop"])
        self.assertEqual(res.exit_code, 0, res.output)
        self.assertNotIn(autoloop.ALLOW_LOCAL_ENV, os.environ)


if __name__ == "__main__":
    unittest.main()
