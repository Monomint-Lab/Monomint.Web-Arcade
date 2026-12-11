"""Gemini CLI(gemini_cli) 제공자 mock 테스트 — 실제 `gemini`·네트워크 없이 판정만 본다.

    python3 -m unittest discover -s tools/monomint/tests -v
    python3 -m unittest tools.monomint.tests.test_router_gemini_cli -v

맥미니에서는 진짜 CLI가, 클라우드·CI에서는 아무것도 없어도 통과해야 한다.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

from tools.monomint import cli, router

ENV_KEYS = (
    "GEMINI_CLI_ENABLE",
    "GEMINI_CLI_BIN",
    "GEMINI_CLI_MODEL",
    "GEMINI_CLI_PRIORITY",
    "GEMINI_CLI_TIMEOUT",
    "OLLAMA_PRIORITY",
    "OLLAMA_MODEL",
    "GROQ_API_KEY",
    "GEMINI_API_KEY_1",
    "OPENROUTER_API_KEY",
    "CLOUDFLARE_API_TOKEN",
)


class FakeProc:
    def __init__(self, stdout="", stderr="", returncode=0):
        self.stdout = stdout
        self.stderr = stderr
        self.returncode = returncode


class Base(unittest.TestCase):
    """state·cache를 임시 폴더로 돌리고 GEMINI_CLI_* 환경변수를 격리한다."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="gemini-cli-"))
        self._old_state, self._old_cache = router.STATE_FILE, router.CACHE_DIR
        router.STATE_FILE = self.tmp / "state.json"
        router.CACHE_DIR = self.tmp / "cache"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        self._env = {k: os.environ.pop(k, None) for k in ENV_KEYS}
        self._old_load_env = router.load_env
        router.load_env = lambda: {}          # ~/.config/monomint/.env를 읽지 않는다
        self.bin = self.tmp / "gemini"
        self.bin.write_text("#!/bin/sh\necho ok\n", encoding="utf-8")
        self.bin.chmod(0o755)

    def tearDown(self):
        router.STATE_FILE, router.CACHE_DIR = self._old_state, self._old_cache
        router.load_env = self._old_load_env
        for k, v in self._env.items():
            if v is not None:
                os.environ[k] = v
        shutil.rmtree(self.tmp, ignore_errors=True)

    def use_bin(self):
        os.environ["GEMINI_CLI_BIN"] = str(self.bin)

    def cooldowns(self):
        return router.load_state().get("cooldowns") or {}


# ---------------------------------------------------------------------------
# 설치 감지 · /status 문구
# ---------------------------------------------------------------------------

class DetectTest(Base):
    def test_bin_env_path(self):
        self.use_bin()
        self.assertEqual(router.gemini_cli_bin(), str(self.bin))
        self.assertTrue(router.provider_ready(router.GEMINI_CLI_ID))
        self.assertEqual(router.gemini_cli_priority(), "fallback")

    def test_bin_from_which(self):
        with mock.patch("tools.monomint.router.shutil.which", return_value="/opt/homebrew/bin/gemini"):
            self.assertEqual(router.gemini_cli_bin(), "/opt/homebrew/bin/gemini")

    def test_missing_bin_is_skipped(self):
        os.environ["GEMINI_CLI_BIN"] = str(self.tmp / "nope" / "gemini")
        with mock.patch("tools.monomint.router.shutil.which", return_value=None):
            self.assertEqual(router.gemini_cli_bin(), "")
        self.assertFalse(router.provider_ready(router.GEMINI_CLI_ID))
        self.assertIn("미설치", router.gemini_cli_summary())
        with self.assertRaises(RuntimeError):
            router.call_provider(router.GEMINI_CLI_ID, "hi")

    def test_enable_zero_turns_off(self):
        self.use_bin()
        os.environ["GEMINI_CLI_ENABLE"] = "0"
        self.assertEqual(router.gemini_cli_bin(), "")
        self.assertIn("끔", router.gemini_cli_summary())

    def test_summary_installed_shows_model_and_path(self):
        self.use_bin()
        os.environ["GEMINI_CLI_MODEL"] = "gemini-3-pro"
        os.environ["GEMINI_CLI_PRIORITY"] = "first"
        text = router.gemini_cli_summary()
        self.assertIn("gemini-3-pro", text)
        self.assertIn("first", text)
        self.assertIn(str(self.bin), text)

    def test_status_command_shows_not_installed(self):
        os.environ["GEMINI_CLI_BIN"] = str(self.tmp / "nope" / "gemini")
        with mock.patch("tools.monomint.router.shutil.which", return_value=None):
            buf = io.StringIO()
            with redirect_stdout(buf):
                cli.status()
        out = buf.getvalue()
        self.assertIn(f"- {router.GEMINI_CLI_LABEL}: 미설치", out)
        self.assertIn("gemini_cli 0", out)          # 사용량 줄에도 잡힌다

    def test_status_command_shows_installed(self):
        self.use_bin()
        os.environ["GEMINI_CLI_MODEL"] = "gemini-3-pro"
        buf = io.StringIO()
        with redirect_stdout(buf):
            cli.status()
        self.assertIn(f"- {router.GEMINI_CLI_LABEL}: gemini-3-pro", buf.getvalue())


# ---------------------------------------------------------------------------
# 호출
# ---------------------------------------------------------------------------

class CallTest(Base):
    def setUp(self):
        super().setUp()
        self.use_bin()

    def run_with(self, **kwargs):
        proc = FakeProc(**kwargs)
        with mock.patch("tools.monomint.router.subprocess.run", return_value=proc) as run:
            return router._call_gemini_cli("질문"), run, proc

    def test_command_shape(self):
        text, run, _ = self.run_with(stdout="OK\n")
        self.assertEqual(text, "OK")
        args = run.call_args[0][0]
        self.assertEqual(args[0], str(self.bin))
        self.assertEqual(args[1:3], ["-p", "질문"])
        _, kwargs = run.call_args
        self.assertTrue(kwargs["capture_output"])
        self.assertTrue(kwargs["text"])
        self.assertEqual(kwargs["timeout"], 120)
        self.assertEqual(kwargs["stdin"], subprocess.DEVNULL)

    def test_model_flag_only_when_set(self):
        os.environ["GEMINI_CLI_MODEL"] = "gemini-3-pro"
        _, run, _ = self.run_with(stdout="OK")
        args = run.call_args[0][0]
        self.assertEqual(args[1:5], ["-m", "gemini-3-pro", "-p", "질문"])

    def test_timeout_env(self):
        os.environ["GEMINI_CLI_TIMEOUT"] = "7"
        _, run, _ = self.run_with(stdout="OK")
        self.assertEqual(run.call_args[1]["timeout"], 7)

    def test_json_mode_hint_and_fence(self):
        proc = FakeProc(stdout='```json\n{"a": 1}\n```\n')
        with mock.patch("tools.monomint.router.subprocess.run", return_value=proc) as run:
            text = router._call_gemini_cli("질문", want_json=True)
        self.assertEqual(text, '{"a": 1}')
        self.assertIn("JSON", run.call_args[0][0][-1])

    def test_timeout_error_maps_to_soft_cooldown(self):
        with mock.patch("tools.monomint.router.subprocess.run",
                        side_effect=subprocess.TimeoutExpired(cmd="gemini", timeout=120)):
            with self.assertRaises(RuntimeError) as ctx:
                router._call_gemini_cli("질문")
        self.assertEqual(router.cooldown_seconds(ctx.exception), router.COOLDOWN_SOFT)

    def test_quota_error_maps_to_soft_cooldown(self):
        with mock.patch("tools.monomint.router.subprocess.run",
                        return_value=FakeProc(stderr="429 Too Many Requests: quota exceeded", returncode=1)):
            with self.assertRaises(RuntimeError) as ctx:
                router._call_gemini_cli("질문")
        self.assertIn("429", str(ctx.exception))
        self.assertEqual(router.cooldown_seconds(ctx.exception), router.COOLDOWN_SOFT)

    def test_empty_output_with_quota_stderr_is_error(self):
        with mock.patch("tools.monomint.router.subprocess.run",
                        return_value=FakeProc(stderr="Resource exhausted: quota", returncode=0)):
            with self.assertRaises(RuntimeError):
                router._call_gemini_cli("질문")

    def test_other_failure_has_no_cooldown_of_its_own(self):
        with mock.patch("tools.monomint.router.subprocess.run",
                        return_value=FakeProc(stderr="Please set an Auth method", returncode=1)):
            with self.assertRaises(RuntimeError) as ctx:
                router._call_gemini_cli("질문")
        self.assertEqual(router.cooldown_seconds(ctx.exception), 0)


# ---------------------------------------------------------------------------
# 체인 위치 · 자동 폴백
# ---------------------------------------------------------------------------

class ChainTest(Base):
    def ids(self, tier="light"):
        return [pid for pid, _ in router._tier_chain(tier, "질문", 200)]

    def test_default_sits_after_cloud_before_ollama(self):
        self.use_bin()
        ids = self.ids()
        self.assertLess(ids.index(router.GEMINI_CLI_ID), ids.index(router.OLLAMA_ID))
        self.assertEqual(ids[-1], router.OLLAMA_ID)
        for cloud in ("ai_studio_1", "groq", "openrouter", "cloudflare"):
            self.assertLess(ids.index(cloud), ids.index(router.GEMINI_CLI_ID))

    def test_hard_tier_includes_it_too(self):
        self.use_bin()
        self.assertIn(router.GEMINI_CLI_ID, self.ids("hard"))

    def test_priority_first(self):
        os.environ["GEMINI_CLI_PRIORITY"] = "first"
        self.assertEqual(self.ids()[0], router.GEMINI_CLI_ID)

    def test_priority_last(self):
        os.environ["GEMINI_CLI_PRIORITY"] = "last"
        self.assertEqual(self.ids()[-1], router.GEMINI_CLI_ID)


class FallbackTest(Base):
    def use_ollama(self):
        p = mock.patch("tools.monomint.router.ollama_model", return_value="qwen2.5:7b")
        p.start()
        self.addCleanup(p.stop)

    def test_quota_falls_back_to_next_provider_and_cools_down(self):
        self.use_bin()
        self.use_ollama()

        def fake(pid, model, *a, **kw):
            if pid == router.GEMINI_CLI_ID:
                raise RuntimeError("Gemini CLI 오류(1): 429 quota exceeded")
            return "로컬 답"

        with mock.patch("tools.monomint.router._call_model", side_effect=fake):
            prov, text = router.ask("질문", use_cache=False, tier="light", want_json=True)
        self.assertEqual(prov, "ollama:qwen2.5:7b")
        self.assertEqual(text, "로컬 답")
        key = router.cooldown_key(router.GEMINI_CLI_ID, router.GEMINI_CLI_DEFAULT_MODEL)
        self.assertGreater(self.cooldowns().get(key, 0), 0)
        self.assertTrue(router.is_cooling(router.GEMINI_CLI_ID, router.GEMINI_CLI_DEFAULT_MODEL))

    def test_empty_response_falls_back_and_cools_down(self):
        self.use_bin()
        self.use_ollama()
        self.use_ollama()

        def fake(pid, model, *a, **kw):
            return "" if pid == router.GEMINI_CLI_ID else "로컬 답"

        with mock.patch("tools.monomint.router._call_model", side_effect=fake):
            prov, _ = router.ask("질문", use_cache=False, tier="light")
        self.assertEqual(prov, "ollama:qwen2.5:7b")
        key = router.cooldown_key(router.GEMINI_CLI_ID, router.GEMINI_CLI_DEFAULT_MODEL)
        self.assertGreater(self.cooldowns().get(key, 0), 0)

    def test_env_model_becomes_cooldown_key(self):
        self.use_bin()
        os.environ["GEMINI_CLI_MODEL"] = "gemini-3-pro"

        def fake(pid, model, *a, **kw):
            raise RuntimeError("Gemini CLI timeout (120s)")

        with mock.patch("tools.monomint.router.ollama_model", return_value="qwen2.5:7b"), \
                mock.patch("tools.monomint.router._call_model", side_effect=fake):
            with self.assertRaises(RuntimeError):
                router.ask("질문", use_cache=False, tier="light")
        self.assertIn(router.cooldown_key(router.GEMINI_CLI_ID, "gemini-3-pro"), self.cooldowns())

    def test_installed_gemini_is_used_when_no_cloud_key(self):
        self.use_bin()
        calls = []

        def fake(pid, model, *a, **kw):
            calls.append(pid)
            return "Gemini 답"

        with mock.patch("tools.monomint.router.ollama_model", return_value=""), \
                mock.patch("tools.monomint.router._call_model", side_effect=fake):
            prov, text = router.ask("질문", use_cache=False, tier="light")
        self.assertEqual(prov, f"{router.GEMINI_CLI_ID}:{router.GEMINI_CLI_DEFAULT_MODEL}")
        self.assertEqual(text, "Gemini 답")
        self.assertEqual(calls, [router.GEMINI_CLI_ID])
        self.assertEqual(router.load_state()["daily_counts"].get(router.GEMINI_CLI_ID), 1)

    def test_not_installed_is_silently_skipped(self):
        os.environ["GEMINI_CLI_BIN"] = str(self.tmp / "nope" / "gemini")
        os.environ["GROQ_API_KEY"] = "test-key"

        def fake(pid, model, *a, **kw):
            return "클라우드 답"

        with mock.patch("tools.monomint.router.shutil.which", return_value=None), \
                mock.patch("tools.monomint.router._call_model", side_effect=fake) as run:
            prov, text = router.ask("질문", use_cache=False, tier="light")
        self.assertEqual(prov, f"groq:{router.OSS_SMALL}")
        self.assertEqual(text, "클라우드 답")
        self.assertNotIn(router.GEMINI_CLI_ID, [c[0][0] for c in run.call_args_list])


if __name__ == "__main__":
    unittest.main()
