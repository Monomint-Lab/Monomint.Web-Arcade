"""반복 루프 가드 테스트 — 실제 네트워크·키 없이 판정과 폴백만 본다.

    python3 -m unittest discover -s tools/monomint/tests -p 'test_*.py' -q
    python3 -m unittest tools.monomint.tests.test_router_repetition -q

무한루프 응답(같은 줄·구절이 4번 이상 연속)은 캐시에 남기지 않고 다음 제공자로
넘어간다. Ollama 호출에는 repeat_penalty가 기본으로 실린다.
"""

from __future__ import annotations

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools.monomint import router

NORMAL = (
    "민트 도구함은 설치 없이 바로 쓰는 웹 도구 모음입니다. 월급 실수령 비교기와 "
    "프롬프트 조립기가 있고, 모두 브라우저 안에서만 계산합니다. 서버도 로그인도 없습니다. "
    "결과는 링크로 공유할 수 있고, 입력값은 기기 안에만 남습니다."
)
LOOP_LINE = "다음 단계를 다시 확인하겠습니다."
LOOP_PHRASE = "같은 내용을 반복해서 다시 확인하겠습니다. "


class RepetitionDetectTest(unittest.TestCase):
    def test_normal_and_short_repeats_are_not_loops(self):
        self.assertFalse(router._has_repetition_loop(NORMAL))
        self.assertFalse(router._has_repetition_loop("네. 네. 네. 확인했습니다."))
        self.assertFalse(router._has_repetition_loop(""))

    def test_repeated_line_and_phrase_are_loops(self):
        self.assertTrue(router._has_repetition_loop("\n".join([LOOP_LINE] * 5)))
        self.assertTrue(router._has_repetition_loop(LOOP_PHRASE * 6))
        # 줄바꿈으로 나뉘어 있어도 같은 구절이 이어지면 잡는다.
        self.assertTrue(router._has_repetition_loop("\n".join([LOOP_PHRASE.strip()] * 4)))


class AskFallbackTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="rep-"))
        self._old_state, self._old_cache = router.STATE_FILE, router.CACHE_DIR
        router.STATE_FILE = self.tmp / "state.json"
        router.CACHE_DIR = self.tmp / "cache"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        self._env = {k: os.environ.get(k) for k in ("GROQ_API_KEY", "ZAI_API_KEY")}
        os.environ["GROQ_API_KEY"] = "test-groq"
        os.environ["ZAI_API_KEY"] = "test-zai"
        self._load_env = router.load_env
        router.load_env = lambda: {"GROQ_API_KEY": "test-groq", "ZAI_API_KEY": "test-zai"}
        self._chain = mock.patch.object(
            router, "_tier_chain",
            return_value=[("groq", router.OSS_LARGE), ("zai", router.ZAI_FLASH)],
        )
        self._chain.start()

    def tearDown(self):
        self._chain.stop()
        router.load_env = self._load_env
        router.STATE_FILE, router.CACHE_DIR = self._old_state, self._old_cache
        for k, v in self._env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def test_loop_response_falls_back_to_next_provider(self):
        def fake_call(provider, model, *_args, **_kwargs):
            return LOOP_PHRASE * 8 if provider == "groq" else "정상 응답입니다."

        with mock.patch.object(router, "_call_model", side_effect=fake_call):
            provider, text = router.ask("테스트", max_tokens=512, use_cache=False, tier="light")

        self.assertEqual(provider, "zai:" + router.ZAI_FLASH)
        self.assertEqual(text, "정상 응답입니다.")
        # 루프를 낸 (제공자, 모델)은 잠시 쉬고, 캐시에는 정상 응답만 남는다.
        self.assertTrue(router.is_cooling("groq", router.OSS_LARGE))
        cached = list((router.CACHE_DIR).glob("*.json"))
        self.assertTrue(all("정상 응답" in p.read_text(encoding="utf-8") for p in cached))


class OllamaOptionsTest(unittest.TestCase):
    def test_ollama_call_sends_repeat_penalty(self):
        captured = {}

        def fake_post(url, payload, headers, timeout=60):
            captured.update(payload)
            return {"message": {"content": "확인했습니다."}}

        with mock.patch.object(router, "_post_json", side_effect=fake_post), \
                mock.patch.object(router, "_env", return_value=""):
            text = router._call_model(router.OLLAMA_ID, "qwen2.5:7b", "", "안녕", 256, 0.3)

        self.assertEqual(text, "확인했습니다.")
        self.assertEqual(captured["options"]["repeat_penalty"], 1.15)
        self.assertEqual(captured["options"]["repeat_last_n"], 256)


if __name__ == "__main__":
    unittest.main()
