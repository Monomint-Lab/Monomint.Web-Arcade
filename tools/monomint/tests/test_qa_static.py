"""A1 qa.py 0-token checks — head meta (description + OG) and placeholder text.

Every page qa.py lists must pass as it is on disk, and a deliberately broken
sample must be caught.
"""
import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location("qa", ROOT / "tools" / "qa.py")
qa = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(qa)

GOOD_HEAD = """<head>
<meta name="description" content="한 줄 설명">
<meta property="og:title" content="제목">
<meta property="og:description" content="설명">
<meta property="og:url" content="https://example.invalid/">
<meta content="https://example.invalid/i.png" property="og:image">
</head>"""


class StaticChecksTest(unittest.TestCase):
    def test_every_page_on_disk_passes(self):
        for p in qa.PAGES:
            path = ROOT / p["path"]
            if not p["path"] or p["path"].endswith("/"):
                path = path / "index.html"
            with self.subTest(page=p["label"]):
                self.assertEqual(qa.static_problems(path.read_text(encoding="utf-8")), [])

    def test_good_sample_passes_and_ignores_script_todo(self):
        html = GOOD_HEAD + "<body><p>본문</p><script>// TODO later</script><!-- TBD --></body>"
        self.assertEqual(qa.static_problems(html), [])

    def test_broken_sample_is_caught(self):
        html = """<head>
<meta name="description" content="">
<meta property="og:title" content="제목">
</head><body><p>Lorem ipsum dolor</p><p>가격 TBD</p></body>"""
        probs = qa.static_problems(html)
        self.assertIn("meta description is empty", probs)
        for key in ("og:description", "og:url", "og:image"):
            self.assertIn("meta %s missing" % key, probs)
        self.assertTrue(any(p.startswith("placeholder text left:") and "TBD" in p for p in probs))


if __name__ == "__main__":
    unittest.main()
