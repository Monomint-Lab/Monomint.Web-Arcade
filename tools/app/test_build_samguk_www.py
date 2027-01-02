#!/usr/bin/env python3
"""tools/app/build_samguk_www.py 검증 — 광고·통계 0, 다른 게임/허브 링크 0,
상대 경로 참조 깨짐 0, 390x844 Playwright 첫 화면, 출력 폴더 안전 검증.

    python3 -m unittest tools.app.test_build_samguk_www -v
    python3 tools/app/test_build_samguk_www.py
"""
import contextlib
import importlib.util
import io
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "build_samguk_www.py"
REPO = HERE.parents[1]

_spec = importlib.util.spec_from_file_location("build_samguk_www", SCRIPT)
build = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build)

AD_TOKENS = (
    "adsbygoogle", "pagead2.googlesyndication", "googlesyndication",
    "googletagmanager", "google-analytics", "google-adsense-account",
    "ca-pub-", "data-ad-client", "data-ad-slot", "g-slp33nq8ts",
)
TEXT_EXT = (".html", ".css", ".js", ".json", ".webmanifest")


def run_main(argv):
    """Calls the CLI in-process; returns (code, stdout, stderr)."""
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = build.main(argv)
    return code, out.getvalue(), err.getvalue()


class BuildOutputTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="samguk-www-test-"))
        cls.out = cls.tmp / "www"
        res = subprocess.run([sys.executable, str(SCRIPT), "--out", str(cls.out)],
                             capture_output=True, text=True)
        assert res.returncode == 0, res.stderr + res.stdout
        cls.stdout = res.stdout
        cls.entries = build.read_dir(str(cls.out))
        cls.files = dict(cls.entries)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def text_files(self):
        for name, raw in self.entries:
            if name.endswith(TEXT_EXT):
                yield name, raw.decode("utf-8")

    def test_help_and_cli_output(self):
        res = subprocess.run([sys.executable, str(SCRIPT), "--help"],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0)
        self.assertIn("--out", res.stdout)
        self.assertIn("--verify", res.stdout)
        self.assertTrue(self.stdout.startswith("OK "))
        self.assertIn("checked", self.stdout)

    def test_required_files_and_no_dev_docs(self):
        names = set(self.files)
        for want in ("index.html", "guide.html", "style.css", "game.js", "engine.js",
                     "audio.js", "units.js", "toon.js", "i18n.js", "monomint-opening.js",
                     "manifest.webmanifest", "assets/brand.css", "assets/i18n.js",
                     "assets/icon.svg", "assets/icon-192.png", "assets/icon-512.png",
                     "assets/icon-maskable-512.png"):
            self.assertIn(want, names)
        for name in names:
            base = os.path.basename(name).upper()
            self.assertFalse(name.lower().endswith(".md"), name)
            self.assertFalse(base.startswith("CHANGELOG"), name)
            self.assertFalse(base.startswith("HANDOFF"), name)
            self.assertNotIn("mm-cross", name)
        self.assertFalse(any("CHANGELOG" in n or "HANDOFF" in n for n in names))

    def test_binary_mp4_is_shipped_intact_and_not_decoded(self):
        # v1.37.0 opening.mp4 (4.1MB video) is a binary asset: it must ship with
        # the exact source bytes and must not trip the UTF-8 check.
        self.assertIn("opening.mp4", self.files)
        src = (REPO / "apps" / "15-samguk-march" / "opening.mp4").read_bytes()
        self.assertEqual(self.files["opening.mp4"], src)
        self.assertEqual(self.files["opening.mp4"][4:8], b"ftyp")
        self.assertEqual([b for b in build.verify_entries(self.entries)
                          if "opening.mp4" in b], [])
        # the exemption is by extension: another binary file still fails
        bad = build.verify_entries(list(self.entries)
                                   + [("assets/mystery.bin", b"\x00\xff\xfe\x80")])
        self.assertTrue(any(b == "assets/mystery.bin: not UTF-8" for b in bad), bad)

    def test_no_ads_or_tracking_strings(self):
        for name, text in self.text_files():
            low = text.lower()
            for token in AD_TOKENS:
                self.assertNotIn(token, low, "%s has %r" % (name, token))
            self.assertIsNone(re.search(r"\bgtag\b", text), name)
        # every editable page/script is in the scan above
        scanned = {n for n, _ in self.text_files()}
        self.assertTrue({"index.html", "guide.html", "assets/i18n.js"} <= scanned)

    def test_no_other_game_or_hub_links(self):
        for name in ("index.html", "guide.html"):
            html = self.files[name].decode("utf-8")
            self.assertIsNone(re.search(r'<a\b[^>]*\bhref="(?:https?:|//|\.\./)', html), name)
            for gone in ("13-perfect-tower", "14-perfect-moment", "data-mm-cross",
                         "mm-cross.js", 'href="../../"', 'href="./"'):
                self.assertNotIn(gone, html, "%s still has %s" % (name, gone))
        index = self.files["index.html"].decode("utf-8")
        self.assertNotIn("다른 무료 게임", index)
        self.assertIn('href="guide.html"', index)
        self.assertIn('href="index.html"', self.files["guide.html"].decode("utf-8"))

    def test_relative_references_all_resolve(self):
        self.assertEqual(build.verify_entries(self.entries), [])
        names = set(self.files)
        for name, text in self.text_files():
            self.assertNotIn("../../", text, "%s still has ../../" % name)
            base = os.path.dirname(name)
            if not name.endswith((".html", ".css", ".webmanifest")):
                continue
            for url in build.refs_of(name, text):
                url = url.strip()
                if build._is_inline(url):
                    continue
                self.assertFalse(re.match(r"(?:[a-z][a-z0-9+.-]*:)?//", url, re.I),
                                 "%s external ref %s" % (name, url))
                path = re.split(r"[?#]", url)[0]
                target = os.path.normpath(os.path.join(base, path)).replace(os.sep, "/")
                self.assertNotIn(target.split("/")[0], ("..", ""), "%s leaves root: %s" % (name, url))
                self.assertIn(target, names, "%s broken ref %s" % (name, url))
        manifest = self.files["manifest.webmanifest"].decode("utf-8")
        self.assertNotIn("../../", manifest)
        self.assertIn("assets/icon-192.png", manifest)

    def test_verify_catches_broken_or_dirty_copy(self):
        # a missing asset
        broken = [(n, b) for n, b in self.entries if n != "assets/brand.css"]
        bad = build.verify_entries(broken)
        self.assertTrue(any("missing file assets/brand.css" in b for b in bad), bad)
        # an ad tag put back
        dirty = []
        for n, b in self.entries:
            if n == "index.html":
                b = b.replace(b"</head>", b'<script async src="https://pagead2.googlesyndication.com/x.js"></script></head>')
            dirty.append((n, b))
        bad = build.verify_entries(dirty)
        self.assertTrue(any("tracker or ad tag" in b for b in bad), bad)
        # a dev doc
        bad = build.verify_entries(list(self.entries) + [("CHANGELOG.md", b"x")])
        self.assertTrue(any("development doc" in b for b in bad), bad)
        # an outbound link
        dirty = []
        for n, b in self.entries:
            if n == "guide.html":
                b = b.replace(b"</body>", b'<a href="https://example.com/">x</a></body>')
            dirty.append((n, b))
        bad = build.verify_entries(dirty)
        self.assertTrue(any("external reference" in b for b in bad), bad)

    def test_verify_cli(self):
        res = subprocess.run([sys.executable, str(SCRIPT), "--verify", str(self.out)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        self.assertIn("OK", res.stdout)
        dirty = self.tmp / "dirty"
        shutil.copytree(self.out, dirty)
        (dirty / "assets" / "brand.css").unlink()
        res = subprocess.run([sys.executable, str(SCRIPT), "--verify", str(dirty)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 1)
        self.assertIn("missing file assets/brand.css", res.stderr)


class OutputSafetyTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="samguk-safe-"))
        self.addCleanup(shutil.rmtree, self.tmp, True)

    def test_default_out_is_repo_dist(self):
        self.assertEqual(Path(build.DEFAULT_OUT), REPO / "dist" / "samguk-www")

    def test_refuses_repo_and_source_folders(self):
        for target in (REPO, REPO / "apps", REPO / "apps" / "15-samguk-march",
                       REPO / "assets", REPO / "tools", REPO.parent):
            code, _, err = run_main(["--out", str(target)])
            self.assertEqual(code, 2, "%s: %s" % (target, err))
            self.assertIn("FAIL", err)

    def test_refuses_unmarked_nonempty_folder_and_keeps_it(self):
        target = self.tmp / "mine"
        target.mkdir()
        (target / "keep.txt").write_text("do not delete", encoding="utf-8")
        code, _, err = run_main(["--out", str(target)])
        self.assertEqual(code, 2)
        self.assertIn("refusing", err)
        self.assertTrue((target / "keep.txt").is_file())
        self.assertFalse((target / build.MARKER).exists())

    def test_refuses_file_and_symlink(self):
        f = self.tmp / "afile"
        f.write_text("x", encoding="utf-8")
        code, _, _ = run_main(["--out", str(f)])
        self.assertEqual(code, 2)
        real = self.tmp / "real"
        real.mkdir()
        link = self.tmp / "link"
        link.symlink_to(real)
        code, _, err = run_main(["--out", str(link)])
        self.assertEqual(code, 2)
        self.assertIn("symlink", err)

    def test_rebuild_replaces_only_our_folder(self):
        out = self.tmp / "www"
        code, _, err = run_main(["--out", str(out)])
        self.assertEqual(code, 0, err)
        self.assertTrue((out / build.MARKER).is_file())
        (out / "stale.txt").write_text("old run", encoding="utf-8")
        code, _, err = run_main(["--out", str(out)])
        self.assertEqual(code, 0, err)
        self.assertFalse((out / "stale.txt").exists())
        self.assertTrue((out / "index.html").is_file())
        # an empty folder (no marker) is also fine to use
        empty = self.tmp / "empty"
        empty.mkdir()
        code, _, err = run_main(["--out", str(empty)])
        self.assertEqual(code, 0, err)
        self.assertTrue((empty / build.MARKER).is_file())


class PlaywrightSmokeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            import playwright  # noqa: F401
        except Exception:
            raise unittest.SkipTest("playwright not installed")
        cls.tmp = Path(tempfile.mkdtemp(prefix="samguk-smoke-"))
        cls.out = cls.tmp / "www"
        code, out, err = run_main(["--out", str(cls.out)])
        assert code == 0, err + out

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_390x844_no_console_error_no_404_start_screen(self):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            code = build.smoke(str(self.out))
        self.assertEqual(code, 0, err.getvalue())


if __name__ == "__main__":
    unittest.main()
