"""B1 교차 유입 배너 — the four game result screens load assets/mm-cross.js.

Checks the wiring only (the renderer itself is covered by mm_cross.test.js):
the mount point is in each page, the script comes after the game script with
the same ?v= as the file's VERSION, and each page's pill matches its own app
file ?v= (QA.md §4).
"""
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
KIT = ROOT / "assets" / "mm-cross.js"
GAMES = ["01-orbit-merge", "03-five-sec", "07-sequence-memory", "08-dodge-rush", "09-mint-runner", "10-perfect-circle", "11-chosung-speed", "12-odd-color", "13-perfect-tower", "14-perfect-moment", "15-samguk-march", "16-card-album", "18-signal-auction"]


def kit_version():
    m = re.search(r"var VERSION = '([0-9.]+)'", KIT.read_text(encoding="utf-8"))
    return m.group(1)


class CrossBannerWiringTest(unittest.TestCase):
    def test_header_matches_version(self):
        head = KIT.read_text(encoding="utf-8").splitlines()[0]
        self.assertIn("v" + kit_version(), head)

    def test_each_game_mounts_and_loads(self):
        v = kit_version()
        for app in GAMES:
            html = (ROOT / "apps" / app / "index.html").read_text(encoding="utf-8")
            with self.subTest(app=app):
                self.assertIn("data-mm-cross", html)
                tag = f'<script src="../../assets/mm-cross.js?v={v}" defer></script>'
                self.assertEqual(html.count(tag), 1)
                self.assertGreater(html.index(tag), html.index('src="game.js?v='))

    def test_pill_matches_app_files(self):
        for app in GAMES:
            for page in ("index.html", "guide.html"):
                html = (ROOT / "apps" / app / page).read_text(encoding="utf-8")
                pill = re.search(r'class="[^"]*(?:mm-pill|st-ver)[^"]*">v([0-9.]+)<', html)
                with self.subTest(app=app, page=page):
                    self.assertIsNotNone(pill)
                    if page == "index.html":
                        for f in ("style.css", "game.js", "audio.js"):
                            m = re.search(re.escape(f) + r'\?v=([0-9.]+)', html)
                            self.assertEqual(m.group(1), pill.group(1), f)

    def test_watch_target_exists(self):
        html = (ROOT / "apps" / "08-dodge-rush" / "index.html").read_text(encoding="utf-8")
        m = re.search(r'data-mm-cross-watch="([^"]+)"', html)
        self.assertIsNotNone(m)
        self.assertIn(f'id="{m.group(1)}"', html)

    def test_no_network_or_storage(self):
        src = KIT.read_text(encoding="utf-8")
        for bad in ("fetch(", "XMLHttpRequest", "localStorage", "import("):
            self.assertNotIn(bad, src)

    @unittest.skipUnless(shutil.which("node"), "node not on PATH")
    def test_node_suite(self):
        subprocess.run(["node", "--check", str(KIT)], check=True)
        r = subprocess.run(["node", "--test", str(Path(__file__).with_name("mm_cross.test.js"))],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
