"""tools/toss_pack.py — 3종 묶음이 빠짐없고 밖으로 나가지 않는지 확인합니다."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools"))
import toss_pack  # noqa: E402


class TossPackTest(unittest.TestCase):
    def test_packages_are_complete_and_stay_inside(self):
        for key, game in toss_pack.GAMES.items():
            with self.subTest(key):
                self.assertEqual(toss_pack.check(toss_pack.build(game)), [])

    def test_every_app_file_is_listed(self):
        for key, game in toss_pack.GAMES.items():
            with self.subTest(key):
                folder = ROOT / "apps" / game["dir"]
                on_disk = {p.name for p in folder.iterdir() if p.is_file() and not p.name.startswith(".")}
                self.assertEqual(on_disk, set(game["app"]))

    def test_no_tracking_ads_or_cross_promo_in_pages(self):
        for key, game in toss_pack.GAMES.items():
            for name, raw in toss_pack.build(game).items():
                if not name.endswith(".html"):
                    continue
                with self.subTest("%s/%s" % (key, name)):
                    text = raw.decode("utf-8")
                    words = ("googletagmanager", "googlesyndication", "data-mm-cross", "mm-cross.js",
                             'class="more-card"', 'rel="canonical"', 'href="../', 'src="../')
                    self.assertEqual([w for w in words if w in text], [])
                    self.assertTrue("</html>" in text)

    def test_check_catches_missing_file_and_offsite_link(self):
        files = {"index.html": b'<script src="gone.js"></script><a href="https://example.com/">x</a>'}
        self.assertEqual(len(toss_pack.check(files)), 2)


if __name__ == "__main__":
    unittest.main()
