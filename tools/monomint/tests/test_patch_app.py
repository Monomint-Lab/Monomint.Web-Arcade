"""패치 개선(find/replace) 테스트 — 모델·실제 저장소 파일을 건드리지 않는다.

    python3 -m unittest tools.monomint.tests.test_patch_app -v
"""

from __future__ import annotations

import shutil
import tempfile
import unittest
from pathlib import Path

from tools.monomint import agent, router

SHELL = """<!doctype html>
<html lang="ko"><head>
<meta name="google-adsense-account" content="ca-pub-1">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-SLP33NQ8TS"></script>
</head><body>
<header><span class="mm-pill">v1.0.0</span></header>
<main class="mm-main" id="app">
<p class="lead">5초 감각을 맞혀 보세요.</p>
<button class="btn" id="go">시작</button>
</main>
<footer>MonoMint</footer>
</body></html>
"""

GUIDE = """<!doctype html>
<html lang="ko"><head>
<meta name="google-adsense-account" content="ca-pub-1">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-SLP33NQ8TS"></script>
</head><body><main class="mm-main"><h1>가이드</h1></main></body></html>
"""

CSS = ".lead { color: var(--mm-soft); }\n"
JS = "document.addEventListener('DOMContentLoaded', () => {});\n"


class PatchTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="patch-"))
        self._old_apps = agent.APPS
        agent.APPS = self.tmp
        self.slug = "09-demo"
        d = self.tmp / self.slug
        d.mkdir(parents=True)
        (d / "index.html").write_text(SHELL, encoding="utf-8")
        (d / "guide.html").write_text(GUIDE, encoding="utf-8")
        (d / "style.css").write_text(CSS, encoding="utf-8")
        (d / "app.js").write_text(JS, encoding="utf-8")
        self._ask = router.ask
        self._bump = agent._bump_version
        agent._bump_version = lambda slug: "v1.0.1"     # 실제 qa.py·sitemap은 건드리지 않는다

    def tearDown(self):
        agent.APPS = self._old_apps
        router.ask = self._ask
        agent._bump_version = self._bump
        shutil.rmtree(self.tmp, ignore_errors=True)

    def text(self, name: str) -> str:
        return (self.tmp / self.slug / name).read_text(encoding="utf-8")

    # --- apply_patches -----------------------------------------------------

    def test_unique_find_is_applied(self):
        applied, skipped = agent.apply_patches(
            self.slug, [{"file": "index.html", "find": "5초 감각을 맞혀 보세요.",
                         "replace": "5초 안에 멈춰 보세요."}])
        self.assertEqual(applied, ["index.html"])
        self.assertEqual(skipped, [])
        self.assertIn("5초 안에 멈춰 보세요.", self.text("index.html"))

    def test_repeated_find_is_skipped(self):
        applied, skipped = agent.apply_patches(
            self.slug, [{"file": "index.html", "find": "class=", "replace": "data-x class="}])
        self.assertEqual(applied, [])
        self.assertTrue(any("번" in s for s in skipped))

    def test_missing_find_is_skipped(self):
        applied, skipped = agent.apply_patches(
            self.slug, [{"file": "index.html", "find": "없는 문장", "replace": "x"}])
        self.assertEqual(applied, [])
        self.assertTrue(skipped)

    def test_path_outside_is_rejected(self):
        applied, skipped = agent.apply_patches(
            self.slug, [{"file": "../secret.html", "find": "a", "replace": "b"},
                        {"file": "README.md", "find": "a", "replace": "b"}])
        self.assertEqual(applied, [])
        self.assertEqual(len(skipped), 2)

    def test_shell_removal_is_rejected(self):
        applied, skipped = agent.apply_patches(
            self.slug, [{"file": "index.html",
                         "find": '<meta name="google-adsense-account" content="ca-pub-1">',
                         "replace": ""}])
        self.assertEqual(applied, [])
        self.assertIn("AdSense", skipped[0])
        self.assertIn("google-adsense-account", self.text("index.html"))

    def test_edit_limit_is_respected(self):
        edits = [{"file": "style.css", "find": ".lead", "replace": ".leads"}]
        applied, _ = agent.apply_patches(self.slug, edits * 3)
        self.assertEqual(len(applied), 1)      # 같은 파일은 한 번만 보고된다

    def test_non_dict_edit_is_skipped(self):
        applied, skipped = agent.apply_patches(self.slug, ["nope"])
        self.assertEqual(applied, [])
        self.assertTrue(skipped)

    # --- patch_app ---------------------------------------------------------

    def test_patch_app_applies_and_bumps_version(self):
        router.ask = lambda *a, **kw: ("groq", '{"edits":[{"file":"style.css","find":".lead",'
                                               '"replace":".lead{font-weight:700}"}],'
                                               '"note":"리드 강조"}')
        res = agent.patch_app(self.slug, "리드 문구를 강조해라")
        self.assertEqual(res["changed"], ["style.css"])
        self.assertEqual(res["version"], "v1.0.1")
        self.assertEqual(res["note"], "리드 강조")
        self.assertIn("font-weight:700", self.text("style.css"))

    def test_patch_app_without_edits_restores_files(self):
        router.ask = lambda *a, **kw: ("groq", '{"edits":[],"note":"할 일 없음"}')
        res = agent.patch_app(self.slug, "아무거나")
        self.assertEqual(res["changed"], [])
        self.assertEqual(self.text("index.html"), SHELL)

    def test_patch_app_garbage_reply_restores_files(self):
        router.ask = lambda *a, **kw: ("groq", "설명만 하고 JSON이 없다")
        res = agent.patch_app(self.slug, "아무거나")
        self.assertEqual(res["changed"], [])
        self.assertIn("패치", res["note"] + " 패치")
        self.assertEqual(self.text("index.html"), SHELL)

    def test_patch_app_unknown_app_raises(self):
        with self.assertRaises(RuntimeError):
            agent.patch_app("없는-앱", "지시")

    def test_patch_app_empty_instruction_raises(self):
        with self.assertRaises(RuntimeError):
            agent.patch_app(self.slug, "   ")

    def test_snapshot_is_used_for_restore(self):
        snap = agent.snapshot_app(self.slug)
        router.ask = lambda *a, **kw: ("groq", '{"edits":[]}')
        agent.patch_app(self.slug, "아무거나", snap)
        self.assertEqual(self.text("app.js"), snap["app.js"])


class PatchPickTest(unittest.TestCase):
    """지시에 맞는 파일만 프롬프트에 넣는지(토큰 절약)."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="patchpick-"))
        self._old_apps = agent.APPS
        agent.APPS = self.tmp
        d = self.tmp / "09-demo"
        d.mkdir(parents=True)
        for name, text in (("index.html", SHELL), ("style.css", CSS), ("app.js", JS), ("guide.html", GUIDE)):
            (d / name).write_text(text, encoding="utf-8")

    def tearDown(self):
        agent.APPS = self._old_apps
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_default_includes_index_and_style(self):
        files = agent._patch_files("09-demo", "결과 카드에 한 줄 요약을 넣어라")
        self.assertIn("index.html", files)

    def test_guide_instruction_picks_guide(self):
        files = agent._patch_files("09-demo", "가이드 페이지에 FAQ를 더해라")
        self.assertIn("guide.html", files)

    def test_style_instruction_picks_css(self):
        files = agent._patch_files("09-demo", "글자 대비를 높이고 버튼을 키워라")
        self.assertIn("style.css", files)

    def test_js_instruction_picks_app_js(self):
        files = agent._patch_files("09-demo", "공유 버튼 동작을 고쳐라")
        self.assertIn("app.js", files)

    def test_total_size_is_capped(self):
        big = "/* " + "x" * 40000 + " */"
        (self.tmp / "09-demo" / "style.css").write_text(big, encoding="utf-8")
        files = agent._patch_files("09-demo", "여백을 넓혀라")
        self.assertLessEqual(sum(len(v) for v in files.values()), agent.PATCH_TOTAL + len(files) * 100)


if __name__ == "__main__":
    unittest.main()
