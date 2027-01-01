"""B2 04 1초 결정기 — 설정 파일(presets.js)과 프리셋 랜딩 3장.

- presets.js is the one config: the generated landings are up to date with it
  and with the tool page (tools/build_qd_landings.py --check).
- every landing is reachable: guide link, qa.py PAGES, and hidden from sitemap (2027-01-01 숨김).
- every landing page points at its own URL and starts its own preset.
- the tool's chip labels match the config labels; versions agree (QA.md §4).
"""
import importlib.util
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
APP = ROOT / "apps" / "04-quick-decision"
BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade/apps/04-quick-decision/"


def _builder():
    spec = importlib.util.spec_from_file_location("build_qd_landings", ROOT / "tools" / "build_qd_landings.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


B = _builder()
CFG = B.load_config()


class PresetConfigTest(unittest.TestCase):
    def test_landings_are_two_or_three(self):
        self.assertTrue(2 <= len(CFG["landings"]) <= 3)
        for L in CFG["landings"]:
            B.check_landing(CFG, L)
            self.assertEqual(len(L["tips"]), 3, L["slug"])

    def test_generated_pages_up_to_date(self):
        self.assertEqual(B.build(check=True), [])

    def test_chip_labels_match_config(self):
        html = (APP / "index.html").read_text(encoding="utf-8")
        for key, val in CFG["roulette"].items():
            self.assertIn('data-preset="%s">%s<' % (key, val["label"]), html)
        for key, val in CFG["coin"].items():
            self.assertIn('data-coin-preset="%s">%s<' % (key, val["label"]), html)

    def test_versions_agree(self):
        v = CFG["version"]
        for page in [APP / "index.html", APP / "guide.html"] + [APP / L["slug"] / "index.html" for L in CFG["landings"]]:
            html = page.read_text(encoding="utf-8")
            with self.subTest(page=str(page.relative_to(ROOT))):
                self.assertIn('<span class="mm-pill">v%s</span>' % v, html)
                self.assertIn('"softwareVersion": "%s"' % v, html)
                if page.name == "index.html":
                    for f in ("style.css", "presets.js", "app.js"):
                        self.assertRegex(html, r'%s\?v=%s"' % (re.escape(f), re.escape(v)))
                    self.assertLess(html.index("presets.js?v="), html.index("app.js?v="))

    def test_each_landing(self):
        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        guide = (APP / "guide.html").read_text(encoding="utf-8")
        qa = (ROOT / "tools" / "qa.py").read_text(encoding="utf-8")
        for L in CFG["landings"]:
            url = BASE + L["slug"] + "/"
            html = (APP / L["slug"] / "index.html").read_text(encoding="utf-8")
            with self.subTest(slug=L["slug"]):
                self.assertIn('<link rel="canonical" href="%s">' % url, html)
                self.assertIn('<body data-qd-landing="%s">' % L["slug"], html)
                self.assertIn(B.MARK, html)
                self.assertNotIn("<loc>%s</loc>" % url, sitemap)  # 2027-01-01 숨김: 사이트맵에서 뺐다
                self.assertIn('href="%s/"' % L["slug"], guide)
                self.assertIn('"path": "apps/04-quick-decision/%s/"' % L["slug"], qa)
                for ref in re.findall(r'(?:href|src)="(\.\./[^"#?]*)', html):
                    target = (APP / L["slug"] / ref).resolve()
                    if ref.endswith("/"):
                        target = target / "index.html"
                    self.assertTrue(target.exists(), ref)

    def test_app_reads_config_and_landing(self):
        js = (APP / "app.js").read_text(encoding="utf-8")
        self.assertIn("window.QD_CONFIG", js)
        self.assertIn("data-qd-landing", js)
        self.assertIn("if (LANDING) { return; }", js)  # landings never write storage


if __name__ == "__main__":
    unittest.main()
