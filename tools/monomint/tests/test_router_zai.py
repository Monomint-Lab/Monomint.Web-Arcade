"""Z.ai GLM(zai) 제공자 mock 테스트 — 실제 네트워크·키 없이 판정만 본다.

    python3 -m unittest discover -s tools/monomint/tests -p 'test_*.py' -q
    python3 -m unittest tools.monomint.tests.test_router_zai -q

무료 Flash 모델(`glm-4.7-flash`)은 ZAI_API_KEY가 없으면 조용히 건너뛰고,
429는 10분 쿨다운 뒤 다음 제공자(로컬 포함)로 넘어간다.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import tempfile
import unittest
import urllib.error
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

from tools.monomint import cli, router

ENV_KEYS = (
    "ZAI_API_KEY",
    "GROQ_API_KEY",
    "GEMINI_API_KEY_1",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
    "OPENROUTER_API_KEY",
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID",
    "GEMINI_CLI_BIN",
    "OLLAMA_PRIORITY",
    "OLLAMA_MODEL",
)

ZAI_URL = "https://api.z.ai/api/paas/v4/chat/completions"


def http_error(code: int) -> urllib.error.HTTPError:
    return urllib.error.HTTPError(ZAI_URL, code, f"HTTP {code}", {}, None)


class Base(unittest.TestCase):
    """state·cache를 임시 폴더로 돌리고 ZAI를 포함한 환경변수를 격리한다."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="zai-"))
        self._old_state, self._old_cache = router.STATE_FILE, router.CACHE_DIR
        router.STATE_FILE = self.tmp / "state.json"
        router.CACHE_DIR = self.tmp / "cache"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        self._env = {k: os.environ.pop(k, None) for k in ENV_KEYS}
        self._old_load_env = router.load_env
        router.load_env = lambda: {}          # ~/.config/monomint/.env를 읽지 않는다
        # 다른 테스트의 부작용(설치된 gemini) 없이: CLI 없음, Ollama 서버 없음
        self._which = mock.patch("tools.monomint.router.shutil.which", return_value=None)
        self._which.start()
        self.addCleanup(self._which.stop)

    def tearDown(self):
        router.STATE_FILE, router.CACHE_DIR = self._old_state, self._old_cache
        router.load_env = self._old_load_env
        for k, v in self._env.items():
            if v is not None:
                os.environ[k] = v
        shutil.rmtree(self.tmp, ignore_errors=True)

    def cooldowns(self):
        return router.load_state().get("cooldowns") or {}


# ---------------------------------------------------------------------------
# 등록 · 모델 이름 · 체인 위치
# ---------------------------------------------------------------------------

class RegistryTest(Base):
    def test_provider_row(self):
        ids = [pid for pid, _, _ in router.PROVIDERS]
        self.assertIn("zai", ids)
        self.assertEqual(ids[-1], "zai")                       # 클라우드의 마지막 줄
        row = [r for r in router.PROVIDERS if r[0] == "zai"][0]
        self.assertEqual(row[1], "ZAI_API_KEY")
        self.assertEqual(row[2], "Z.ai GLM")

    def test_free_models_are_candidates(self):
        self.assertEqual(router.MODEL_CANDIDATES["zai"][0], "glm-4.7-flash")
        self.assertIn("glm-4.5-flash", router.MODEL_CANDIDATES["zai"])

    def test_providers_for(self):
        self.assertEqual(router.providers_for("glm-4.7-flash"), ["zai"])
        self.assertEqual(router.providers_for("glm-4.5-flash"), ["zai"])
        self.assertEqual(router.providers_for("zai/glm-4.7-flash"), ["zai"])
        self.assertEqual(router.providers_for("openai/gpt-oss-20b"), ["groq"])   # 기존 매핑 유지

    def ids(self, tier="light"):
        return [pid for pid, _ in router._tier_chain(tier, "질문", 200)]

    def test_chain_sits_after_cloud_before_ollama(self):
        ids = self.ids()
        self.assertIn("zai", ids)
        self.assertGreater(ids.index("zai"), ids.index("cloudflare"))
        self.assertEqual(ids[-1], router.OLLAMA_ID)
        self.assertLess(ids.index("zai"), ids.index(router.OLLAMA_ID))

    def test_chain_hard_tier_too(self):
        self.assertIn("zai", self.ids("hard"))


# ---------------------------------------------------------------------------
# 호출
# ---------------------------------------------------------------------------

class CallTest(Base):
    def setUp(self):
        super().setUp()
        os.environ["ZAI_API_KEY"] = "zai-test-key"

    def test_request_shape_and_count(self):
        reply = {"choices": [{"message": {"content": " 답 \n"}}]}
        with mock.patch("tools.monomint.router._post_json", return_value=reply) as post:
            text = router.call_provider("zai", "질문", 256, 0.2)
        self.assertEqual(text, "답")
        url, payload, headers = post.call_args[0]
        self.assertEqual(url, ZAI_URL)
        self.assertEqual(payload["model"], "glm-4.7-flash")
        self.assertEqual(payload["messages"], [{"role": "user", "content": "질문"}])
        self.assertEqual(payload["max_tokens"], 256)
        self.assertEqual(payload["temperature"], 0.2)
        self.assertFalse(payload["stream"])
        self.assertEqual(headers["Authorization"], "Bearer zai-test-key")
        self.assertEqual(router.load_state()["daily_counts"].get("zai"), 1)

    def test_zai_prefix_is_stripped(self):
        with mock.patch("tools.monomint.router._post_json",
                        return_value={"choices": [{"message": {"content": "ok"}}]}) as post:
            router._call_model("zai", "zai/glm-4.5-flash", "k", "질문", 64, 0.0)
        self.assertEqual(post.call_args[0][1]["model"], "glm-4.5-flash")

    def test_reasoning_only_reply_is_not_empty(self):
        reply = {"choices": [{"message": {"content": "", "reasoning_content": "생각 끝"}}]}
        with mock.patch("tools.monomint.router._post_json", return_value=reply):
            self.assertEqual(router.call_provider("zai", "질문", 64, 0.0), "생각 끝")

    def test_missing_key_raises(self):
        os.environ.pop("ZAI_API_KEY", None)
        with self.assertRaises(RuntimeError) as ctx:
            router.call_provider("zai", "질문")
        self.assertIn("Missing API key", str(ctx.exception))

    def test_404_goes_to_next_model_and_cools_down(self):
        def fake(url, payload, headers, **kw):
            if payload["model"] == "glm-4.7-flash":
                raise http_error(404)
            return {"choices": [{"message": {"content": "두 번째"}}]}

        with mock.patch("tools.monomint.router._post_json", side_effect=fake):
            text = router.call_provider("zai", "질문", 64, 0.0)
        self.assertEqual(text, "두 번째")
        key = router.cooldown_key("zai", "glm-4.7-flash")
        self.assertGreater(self.cooldowns().get(key, 0), 0)
        self.assertEqual(router.cooldown_seconds(http_error(404)), router.COOLDOWN_404)

    def test_429_maps_to_soft_cooldown(self):
        self.assertEqual(router.cooldown_seconds(http_error(429)), router.COOLDOWN_SOFT)
        self.assertEqual(router.cooldown_seconds(http_error(503)), router.COOLDOWN_SOFT)


# ---------------------------------------------------------------------------
# ask() 폴백 · 건너뛰기 · /status
# ---------------------------------------------------------------------------

class AskTest(Base):
    def test_no_key_is_silently_skipped(self):
        os.environ["GROQ_API_KEY"] = "groq-key"
        calls = []

        def fake(pid, model, *a, **kw):
            calls.append(pid)
            return "클라우드 답"

        with mock.patch("tools.monomint.router._call_model", side_effect=fake), \
                mock.patch("tools.monomint.router.ollama_model", return_value=""):
            prov, text = router.ask("질문", use_cache=False, tier="light")
        self.assertEqual(prov, f"groq:{router.OSS_SMALL}")
        self.assertEqual(text, "클라우드 답")
        self.assertNotIn("zai", calls)

    def test_reached_when_cloud_keys_are_gone(self):
        os.environ["ZAI_API_KEY"] = "zai-test-key"
        calls = []

        def fake(pid, model, *a, **kw):
            calls.append(pid)
            return "GLM 답"

        with mock.patch("tools.monomint.router._call_model", side_effect=fake), \
                mock.patch("tools.monomint.router.ollama_model", return_value=""):
            prov, text = router.ask("질문", use_cache=False, tier="light")
        self.assertEqual(prov, f"zai:{router.ZAI_FLASH}")
        self.assertEqual(text, "GLM 답")
        self.assertEqual(calls, ["zai"])

    def test_429_falls_back_to_ollama_and_cools_down(self):
        os.environ["ZAI_API_KEY"] = "zai-test-key"

        def fake(pid, model, *a, **kw):
            if pid == "zai":
                raise http_error(429)
            return "로컬 답"

        with mock.patch("tools.monomint.router._call_model", side_effect=fake), \
                mock.patch("tools.monomint.router.ollama_model", return_value="qwen2.5:7b"):
            prov, text = router.ask("질문", use_cache=False, tier="light")
        self.assertEqual(prov, "ollama:qwen2.5:7b")
        self.assertEqual(text, "로컬 답")
        self.assertTrue(router.is_cooling("zai", router.ZAI_FLASH))


class StatusTest(Base):
    def test_status_shows_registered_and_usage(self):
        os.environ["ZAI_API_KEY"] = "zai-test-key"
        buf = io.StringIO()
        with redirect_stdout(buf):
            cli.status()
        out = buf.getvalue()
        self.assertIn("- Z.ai GLM: 등록됨", out)
        self.assertIn("zai 0", out)

    def test_status_shows_missing(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            cli.status()
        self.assertIn("- Z.ai GLM: 미등록", buf.getvalue())


if __name__ == "__main__":
    unittest.main()
