"""repo_agent 적용 뒤 점검 게이트 — 문법이 깨지면 커밋하지 않고 되돌린다.

    python3 -m unittest tools.monomint.tests.test_repo_gate -v
"""

from __future__ import annotations

import json
import shutil
import tempfile
import unittest
from pathlib import Path

from tools.monomint import repo_agent


class FinishGateTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="repogate-"))
        (self.tmp / "index.html").write_text(
            "<!doctype html>\n<html><head></head><body><p>원래 내용</p></body></html>\n", encoding="utf-8")
        (self.tmp / "app.js").write_text("const a = 1;\n", encoding="utf-8")
        self._commit = repo_agent._commit_push
        self._blocked = repo_agent.pr_gate.blocked
        repo_agent.pr_gate.blocked = lambda root: ""
        self.commits = []
        repo_agent._commit_push = lambda root, msg: self.commits.append(msg) or (True, "pushed")

    def tearDown(self):
        repo_agent._commit_push = self._commit
        repo_agent.pr_gate.blocked = self._blocked
        shutil.rmtree(self.tmp, ignore_errors=True)

    def data(self, path, content):
        return {"files": [{"path": path, "content": content}], "note": "테스트"}

    def test_valid_change_is_committed(self):
        text = repo_agent._finish("Monomint-Lab/X", self.tmp,
                                  self.data("index.html",
                                            "<!doctype html>\n<html><body><p>새 내용</p></body></html>\n"),
                                  "groq", "feat(x): 테스트", "개선")
        self.assertIn("[완료]", text)
        self.assertEqual(len(self.commits), 1)

    def test_broken_syntax_never_commits(self):
        text = repo_agent._finish("Monomint-Lab/X", self.tmp,
                                  self.data("app.js", "function f( { \n"),
                                  "groq", "feat(x): 테스트", "개선")
        self.assertIn("[실패]", text)
        self.assertEqual(self.commits, [])
        self.assertEqual((self.tmp / "app.js").read_text(encoding="utf-8"), "const a = 1;\n")

    def test_check_failure_after_write_restores_all_files(self):
        """한 파일은 문법상 통과하지만 다른 파일이 깨져 있으면 둘 다 되돌린다."""
        # 저장소에 이미 깨진 파일이 있는 상태를 만든 뒤, 다른 파일을 고치면
        # _check_all이 저장소 전체를 보고 커밋을 막고 원래대로 되돌려야 한다.
        (self.tmp / "broken.css").write_text(".a { color: red; \n", encoding="utf-8")
        text = repo_agent._finish("Monomint-Lab/X", self.tmp,
                                  self.data("index.html",
                                            "<!doctype html>\n<html><body><p>새 내용</p></body></html>\n"),
                                  "groq", "feat(x): 테스트", "개선")
        self.assertIn("[실패]", text)
        self.assertEqual(self.commits, [])
        self.assertIn("원래 내용", (self.tmp / "index.html").read_text(encoding="utf-8"))


class QaReportFormatTest(unittest.TestCase):
    """qa.py마다 다른 결과 양식(result·fails / pass·failures)을 같은 판정으로 읽는다."""

    def verdict(self, payload):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "tools").mkdir()
            (root / "tools" / "qa.py").write_text("print(%r)" % json.dumps(payload), encoding="utf-8")
            repo_agent._QA_CACHE.clear()
            return repo_agent._g5(root)["status"]

    def test_formats(self):
        self.assertEqual(self.verdict({"result": "PASS", "fails": []}), "PASS")
        self.assertEqual(self.verdict({"pass": True, "failures": []}), "PASS")
        self.assertEqual(self.verdict({"pass": False, "failures": ["x"]}), "FAIL")
        self.assertEqual(self.verdict({"result": "FAIL", "fails": ["x"]}), "FAIL")


if __name__ == "__main__":
    unittest.main()
