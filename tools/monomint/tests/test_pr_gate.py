"""수박이 안전장치: 화면 변경은 PR로만, 근거 없는 주장 문구는 불합격."""
import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path

from tools.monomint import gate, pr_gate, tg_bot


def sh(*a, cwd):
    return subprocess.run(a, cwd=cwd, capture_output=True, text=True, check=True).stdout.strip()


class ProposeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = Path(self.tmp.name)
        self.remote, self.root = t / "r.git", t / "w"
        sh("git", "init", "-q", "--bare", "-b", "main", str(self.remote), cwd=t)
        sh("git", "clone", "-q", str(self.remote), str(self.root), cwd=t)
        for k, v in (("user.name", "t"), ("user.email", "t@example.com")):
            sh("git", "config", k, v, cwd=self.root)
        (self.root / "index.html").write_text("old\n")
        (self.root / "memo.txt").write_text("a\n")
        sh("git", "add", "-A", cwd=self.root)
        sh("git", "commit", "-qm", "init", cwd=self.root)
        sh("git", "push", "-q", "origin", "HEAD:main", cwd=self.root)
        self.base = sh("git", "rev-parse", "main", cwd=self.remote)
        bindir = t / "bin"
        bindir.mkdir()
        self.gh = bindir / "gh"
        self.fake('echo "https://github.com/o/r/pull/1"')
        self.path = os.environ["PATH"]
        os.environ["PATH"] = f"{bindir}:{self.path}"

    def tearDown(self):
        os.environ["PATH"] = self.path
        self.tmp.cleanup()

    def fake(self, body):
        self.gh.write_text("#!/bin/sh\n" + body + "\n")
        self.gh.chmod(self.gh.stat().st_mode | stat.S_IXUSR)

    def test_pushes_branch_not_main_and_restores(self):
        (self.root / "index.html").write_text("new\n")
        (self.root / "add.html").write_text("x\n")
        (self.root / "memo.txt").write_text("사람이 고치던 것\n")
        ok, how = pr_gate.propose(self.root, "feat(app): 문구", ["index.html", "add.html"])
        self.assertTrue(ok, how)
        self.assertIn("/pull/1", how)
        self.assertEqual(sh("git", "rev-parse", "main", cwd=self.remote), self.base)
        b = sh("git", "for-each-ref", "--format=%(refname:short)", "refs/heads/bot", cwd=self.remote)
        self.assertTrue(b.startswith("bot/app-"))
        self.assertEqual(sh("git", "show", f"{b}:index.html", cwd=self.remote), "new")
        self.assertEqual(sh("git", "show", f"{b}:memo.txt", cwd=self.remote), "a")
        self.assertEqual((self.root / "index.html").read_text(), "old\n")
        self.assertFalse((self.root / "add.html").exists())
        self.assertEqual((self.root / "memo.txt").read_text(), "사람이 고치던 것\n")

    def test_push_failure_is_reported_and_kept(self):
        sh("git", "remote", "set-url", "origin", "/없는/곳", cwd=self.root)
        (self.root / "index.html").write_text("new\n")
        ok, how = pr_gate.propose(self.root, "feat(app): 문구", ["index.html"])
        self.assertFalse(ok)
        self.assertIn("보관", how)
        self.assertTrue(sh("git", "branch", "--list", "bot/*", cwd=self.root))

    def test_blocked(self):
        self.fake("""echo '[{"headRefName":"fix/a"},{"headRefName":"bot/a"}]'""")
        self.assertEqual(pr_gate.blocked(self.root), "")
        self.fake("""echo '[{"headRefName":"bot/b"},{"headRefName":"bot/a"}]'""")
        self.assertIn("2개", pr_gate.blocked(self.root))
        self.fake("exit 1")
        self.assertTrue(pr_gate.blocked(self.root))

    def test_ledger_path_is_only_inbox(self):
        seen = []
        saved = tg_bot._push_ledger
        tg_bot._push_ledger = lambda msg, *p: seen.append(p) or (True, "")
        try:
            tg_bot._commit_inbox("x")
        finally:
            tg_bot._push_ledger = saved
        self.assertEqual(seen, [(tg_bot.INBOX_REL,)])


class ClaimTest(unittest.TestCase):
    def bad(self, s, orig=""):
        return gate.claim_problems("index.html", f"<p>{s}</p>", orig)

    def test_rejects(self):
        for s in ("총 검사 1,280건 중 발견율 24%", "법적 유효기간은 1년", "이번 주 인기 글", "시간급 9,860원",
                  "2024년 기준 안내", "검색 키워드: 계산기", "민법 제398조", "4대보험 요율 안내", "약 225만 원"):
            self.assertTrue(self.bad(s), s)

    def test_allows(self):
        for s in ("결과를 복사했어요", "한 판 더 하기", "친구에게 기록 보내기", "3초 안에 눌러 보세요", "원하는 항목을 고르세요"):
            self.assertEqual(self.bad(s), [], s)

    def test_existing_copy_and_code_pass(self):
        o = "<p>민법 제398조</p>"
        self.assertEqual(gate.claim_problems("index.html", o + "<p>복사</p>", o), [])
        self.assertEqual(gate.claim_problems("a.css", ".a{width:50%}/* 최신 */", ""), [])
        self.assertEqual(self.bad('<b style="width:50%">복사</b>'), [])

    def test_js_string(self):
        self.assertTrue(gate.claim_problems("a.js", "html += '<b>최신 판례</b>';", ""))


if __name__ == "__main__":
    unittest.main()
