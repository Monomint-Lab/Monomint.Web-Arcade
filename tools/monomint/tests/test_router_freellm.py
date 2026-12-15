"""router의 FreeLLMAPI(로컬 게이트웨이) 예비 경로 — 네트워크 없이 확인한다."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools.monomint import router


class FreeLLMTest(unittest.TestCase):
    def setUp(self):
        d = Path(tempfile.mkdtemp())
        for name, val in (("CACHE_DIR", d / "cache"), ("STATE_FILE", d / "state.json"), ("MODELS_FILE", d / "models.json")):
            p = mock.patch.object(router, name, val)
            p.start()
            self.addCleanup(p.stop)
        p = mock.patch.dict("os.environ", {}, clear=True)
        p.start()
        self.addCleanup(p.stop)

    def test_off_by_default(self):
        self.assertFalse(any(pid == "freellm" for pid, _ in router._tier_chain("light", "hi", 10, True)))

    def test_without_key_is_skipped(self):
        router.MODELS_FILE.write_text(json.dumps({"fallback": ["freellm/auto:monomint"]}))
        with mock.patch.object(router, "load_env", return_value={}), mock.patch.object(router, "_post_json") as post:
            with self.assertRaises(RuntimeError):
                router.ask("hi", cloud_only=True)
        post.assert_not_called()

    def test_used_as_fallback(self):
        router.MODELS_FILE.write_text(json.dumps({"fallback": ["freellm/auto:monomint"]}))
        reply = {"choices": [{"message": {"content": "pong"}}]}
        with mock.patch.object(router, "load_env", return_value={"FREELLM_API_KEY": "test"}), \
                mock.patch.object(router, "_post_json", return_value=reply) as post:
            self.assertEqual(router.ask("hi", cloud_only=True), ("freellm:freellm/auto:monomint", "pong"))
        url, body = post.call_args[0][:2]
        self.assertEqual(url, "http://127.0.0.1:3001/v1/chat/completions")
        self.assertEqual(body["model"], "auto:monomint")


if __name__ == "__main__":
    unittest.main()
