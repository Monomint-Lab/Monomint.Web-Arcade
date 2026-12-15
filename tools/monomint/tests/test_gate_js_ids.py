"""G2 보강 — JS 문법(node --check)·인라인 스크립트 전역 충돌·HTML id 중복 게이트.

봇이 JS가 깨진 페이지나 id가 겹친 페이지를 커밋하지 못하게 막는지 본다.

    python3 -m pytest tools/monomint/tests/test_gate_js_ids.py -q
"""

from __future__ import annotations

import shutil
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools.monomint import gate, repo_agent

HAS_NODE = gate.node_available()


def page(body: str, head: str = "") -> str:
    return ("<!doctype html>\n<html lang=\"ko\"><head><meta charset=\"utf-8\">"
            "<meta name=\"viewport\" content=\"width=device-width\">" + head +
            "</head><body>" + body + "</body></html>\n")


class DuplicateIdTest(unittest.TestCase):
    def test_duplicate_id_fails(self):
        probs = gate.syntax_problems("index.html", page('<p id="a"></p><div id="a"></div>'))
        self.assertIn('id 중복: "a"', probs)

    def test_single_quotes_and_case_of_attr(self):
        probs = gate.syntax_problems("index.html", page("<p ID='x'></p><span id='x'></span>"))
        self.assertIn('id 중복: "x"', probs)

    def test_each_duplicate_reported_once(self):
        probs = gate.duplicate_ids('<a id="z"></a><a id="z"></a><a id="z"></a>')
        self.assertEqual(probs, ['id 중복: "z"'])

    def test_data_id_and_aria_are_not_ids(self):
        html = page('<p id="a" data-id="a"></p><i data-id="a"></i><b aria-labelledby="a"></b>')
        self.assertEqual(gate.syntax_problems("index.html", html), [])

    def test_ids_inside_script_comment_template_are_ignored(self):
        html = page('<p id="a"></p>'
                    '<!-- <p id="a"></p> -->'
                    '<template><p id="a"></p></template>'
                    "<script>var s = '<p id=\"a\"></p>';</script>")
        self.assertEqual(gate.duplicate_ids(html), [])

    def test_unique_ids_pass(self):
        self.assertEqual(gate.syntax_problems("index.html", page('<p id="a"></p><p id="b"></p>')), [])


@unittest.skipUnless(HAS_NODE, "node 없음 — node --check 게이트는 node가 있어야 본다")
class JsSyntaxTest(unittest.TestCase):
    def test_broken_js_file_fails_with_its_own_name(self):
        probs = gate.syntax_problems("apps/03-five-sec/game.js", "function f( {\n")
        self.assertTrue(probs)
        self.assertIn("game.js", probs[0])

    def test_valid_js_file_passes(self):
        self.assertEqual(gate.syntax_problems("game.js", "(function(){ 'use strict'; var a = 1; })();\n"), [])

    def test_broken_inline_script_fails(self):
        probs = gate.syntax_problems("index.html", page("<script>document.getElementById('x').addEventListener('click', function() {</script>"))
        self.assertTrue(any("구문 오류" in p for p in probs), probs)

    def test_balanced_brackets_but_invalid_js_fails(self):
        """괄호 개수만 세면 통과하는 오류도 node --check는 잡는다."""
        probs = gate.syntax_problems("index.html", page("<script>const = 5;</script>"))
        self.assertTrue(probs)

    def test_cross_script_redeclaration_fails(self):
        html = page("<script>const resultText = 1;</script><p id=\"a\"></p>"
                    "<script>const resultText = 2;</script>")
        probs = gate.syntax_problems("index.html", html)
        self.assertTrue(any("충돌" in p for p in probs), probs)

    def test_separate_var_and_iife_scripts_pass(self):
        html = page("<script>var a = 1;</script>"
                    "<script>var a = 2; (function(){ const b = 1; })();</script>"
                    "<script>(function(){ const b = 2; })()</script>")
        self.assertEqual(gate.syntax_problems("index.html", html), [])

    def test_module_scripts_have_own_scope(self):
        html = page('<script type="module">const a = 1;</script>'
                    '<script type="module">const a = 2;</script>')
        self.assertEqual(gate.syntax_problems("index.html", html), [])

    def test_json_and_external_scripts_are_skipped(self):
        html = page('<script type="application/ld+json">{"@type":"WebApp"}</script>'
                    '<script src="game.js?v=1"></script>'
                    '<script type="application/json">{not js}</script>')
        self.assertEqual(gate.syntax_problems("index.html", html), [])

    def test_criteria_mentions_new_checks(self):
        text = gate.criteria_text()
        self.assertIn("id 중복", text)
        self.assertIn("node --check", text)


class DeadIdTest(unittest.TestCase):
    """G2 보강 — 버튼·입력·출력 id가 JS에서 한 번도 안 불리면 죽은 UI로 본다."""

    def test_new_button_without_js_is_blocked(self):
        prev = page('<p id="a"></p>')
        now = page('<p id="a"></p><button id="stageShareBtn">복사</button>')
        new, old = gate.dead_id_problems(now, "", prev)
        self.assertTrue(any("stageShareBtn" in m for m in new), new)
        self.assertEqual(old, [])

    def test_removed_element_is_not_reported(self):
        prev = page('<button id="stageShareBtn">복사</button>')
        self.assertEqual(gate.dead_id_problems(page("<p>없음</p>"), "", prev), ([], []))

    def test_wired_button_passes(self):
        html = page('<button id="startBtn">시작</button>')
        code = "document.getElementById('startBtn').addEventListener('click', f);"
        self.assertEqual(gate.dead_id_problems(html, code, ""), ([], []))

    def test_dynamic_prefix_counts_as_reference(self):
        html = page('<button id="tab-coin">동전</button>')
        self.assertEqual(gate.dead_id_problems(html, "var tab = el('tab-' + m);", ""), ([], []))

    def test_aria_for_and_svg_url_count_as_reference(self):
        html = page('<h2 id="statsTitle">기록</h2>'
                    '<button id="open" aria-controls="statsSheet">열기</button>'
                    '<section id="statsSheet" aria-labelledby="statsTitle"></section>'
                    '<svg><linearGradient id="shipHull"></linearGradient></svg>')
        self.assertEqual(gate.dead_id_problems(html, "document.getElementById('open');", ""), ([], []))

    def test_css_selector_counts_as_reference(self):
        html = page('<div id="movesLabel">남은 횟수</div>')
        self.assertEqual(gate.dead_id_problems(html, "#movesLabel { color: #fff }", ""), ([], []))

    def test_existing_dead_id_is_only_a_warning(self):
        html = page('<div id="movesLabel">남은 횟수</div>')
        new, old = gate.dead_id_problems(html, "", html)
        self.assertEqual(new, [])
        self.assertTrue(any("movesLabel" in m for m in old), old)

    def test_plain_container_is_not_a_candidate(self):
        html = page('<div id="stageTools"><span>.</span></div>')
        self.assertEqual(gate.dead_id_problems(html, "", ""), ([], []))

    def test_new_file_reports_every_dead_id(self):
        new, old = gate.dead_id_problems(page('<button id="copyBtn">복사</button>'), "", None)
        self.assertTrue(new, new)
        self.assertEqual(old, [])

    def test_input_and_output_like_ids_are_candidates(self):
        html = page('<input id="playerNickname"><div id="savedNicknameDisplay"></div>')
        new, _old = gate.dead_id_problems(html, "", "")
        self.assertTrue(any("playerNickname" in m for m in new), new)
        self.assertTrue(any("savedNicknameDisplay" in m for m in new), new)

    def test_page_bundle_reads_linked_js_and_css(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "game.js").write_text("document.getElementById('startBtn');", encoding="utf-8")
            (root / "style.css").write_text("#movesLabel{color:#fff}", encoding="utf-8")
            html = page('<button id="startBtn">시작</button><div id="movesLabel"></div>'
                        '<link rel="stylesheet" href="style.css?v=1.1.1">'
                        '<script src="game.js?v=1.1.1"></script>')
            (root / "index.html").write_text(html, encoding="utf-8")
            code = gate.page_bundle(root, "index.html")
            self.assertIn("startBtn", code)
            self.assertIn("movesLabel", code)
            self.assertEqual(gate.dead_id_problems(html, code, ""), ([], []))

    def test_criteria_mentions_dead_id(self):
        self.assertIn("죽은 id", gate.criteria_text())


class NodeLookupTest(unittest.TestCase):
    def test_falls_back_when_path_has_no_node(self):
        with tempfile.TemporaryDirectory() as d:
            fake = Path(d) / "node"
            fake.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            with mock.patch.object(gate.shutil, "which", return_value=None), \
                    mock.patch.object(gate, "NODE_FALLBACKS", (str(Path(d) / "nope"), str(fake))):
                self.assertEqual(gate.node_path(), str(fake))

    def test_none_when_nowhere(self):
        with mock.patch.object(gate.shutil, "which", return_value=None), \
                mock.patch.object(gate, "NODE_FALLBACKS", ("/nonexistent/node",)):
            self.assertIsNone(gate.node_path())
            self.assertFalse(gate.node_available())


class CommitBlockedTest(unittest.TestCase):
    """repo_agent 경로 끝단 — 게이트에 걸리면 커밋 0건 + 원본 복구."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="gate-js-ids-"))
        self.orig = page('<p id="a">원래 내용</p>')
        (self.tmp / "index.html").write_text(self.orig, encoding="utf-8")
        self._commit = repo_agent._commit_push
        self._blocked = repo_agent.pr_gate.blocked
        repo_agent.pr_gate.blocked = lambda root: ""
        self.commits = []
        repo_agent._commit_push = lambda root, msg: self.commits.append(msg) or (True, "pushed")

    def tearDown(self):
        repo_agent._commit_push = self._commit
        repo_agent.pr_gate.blocked = self._blocked
        shutil.rmtree(self.tmp, ignore_errors=True)

    def finish(self, content):
        data = {"files": [{"path": "index.html", "content": content}], "note": "테스트"}
        return repo_agent._finish("Monomint-Lab/X", self.tmp, data, "groq", "feat(x): 테스트", "개선")

    def test_duplicate_id_never_commits(self):
        text = self.finish(page('<p id="a">새 내용</p><button id="a">복사</button>'))
        self.assertIn("[실패]", text)
        self.assertEqual(self.commits, [])
        self.assertEqual((self.tmp / "index.html").read_text(encoding="utf-8"), self.orig)

    @unittest.skipUnless(HAS_NODE, "node 없음")
    def test_broken_inline_js_never_commits(self):
        text = self.finish(page('<p id="a">새 내용</p><script>const = ;</script>'))
        self.assertIn("[실패]", text)
        self.assertEqual(self.commits, [])
        self.assertEqual((self.tmp / "index.html").read_text(encoding="utf-8"), self.orig)

    def test_new_dead_button_never_commits(self):
        text = self.finish(page('<p id="a">새 내용</p><button id="stageShareBtn">복사</button>'))
        self.assertIn("[실패]", text)
        self.assertEqual(self.commits, [])
        self.assertEqual((self.tmp / "index.html").read_text(encoding="utf-8"), self.orig)


if __name__ == "__main__":
    unittest.main()
