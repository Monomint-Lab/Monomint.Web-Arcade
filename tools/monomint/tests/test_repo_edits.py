"""repo_agent 부분 치환(edits) — 모델·실제 저장소 파일을 건드리지 않는다.

    python3 -m unittest tools.monomint.tests.test_repo_edits -v
"""

from __future__ import annotations

import shutil
import tempfile
import unittest
from pathlib import Path

from tools.monomint import repo_agent, router

INDEX = """<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>도구</title></head>
<body><header><h1>도구 모음</h1></header>
<main><p class="lead">한 줄 설명이 없습니다.</p>
<a class="card" href="/a.html">도구 A</a>
<a class="card" href="/b.html">도구 B</a></main>
<footer>MonoMint</footer></body></html>
"""

JS = "const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\n"


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="repoedits-"))
        (self.tmp / ".git").mkdir()
        (self.tmp / "index.html").write_text(INDEX, encoding="utf-8")
        (self.tmp / "app.js").write_text(JS, encoding="utf-8")
        self._commit = repo_agent._commit_push
        self._blocked = repo_agent.pr_gate.blocked
        repo_agent.pr_gate.blocked = lambda root: ""
        self._root = repo_agent._root
        self._ask = router.ask
        self.commits = []
        self.prompts = []
        repo_agent._commit_push = lambda root, msg: self.commits.append(msg) or (True, "pushed")
        repo_agent._root = lambda repo: self.tmp

    def tearDown(self):
        repo_agent._commit_push = self._commit
        repo_agent.pr_gate.blocked = self._blocked
        repo_agent._root = self._root
        router.ask = self._ask
        shutil.rmtree(self.tmp, ignore_errors=True)

    def edit(self, find, replace, f="index.html"):
        return {"file": f, "find": find, "replace": replace}

    def fake(self, raw, tokens=None):
        def ask(prompt, **kw):
            self.prompts.append(prompt)
            if tokens is not None:
                tokens.append(kw.get("max_tokens"))
            return "gemini_cli:x", raw
        router.ask = ask

    def text(self, rel="index.html"):
        return (self.tmp / rel).read_text(encoding="utf-8")


class ApplyEditsTest(Base):
    def test_applies_single_occurrence(self):
        applied, skipped = repo_agent.apply_edits(
            self.tmp, [self.edit("한 줄 설명이 없습니다.", "무료·설치 없음.")])
        self.assertEqual(applied, ["index.html"])
        self.assertEqual(skipped, [])
        self.assertIn("무료·설치 없음.", self.text())

    def test_skips_when_find_appears_twice(self):
        applied, skipped = repo_agent.apply_edits(self.tmp, [self.edit("도구", "툴")])
        self.assertEqual(applied, [])
        self.assertIn("번 나온다", skipped[0])
        self.assertIn("도구 모음", self.text())

    def test_skips_missing_find(self):
        applied, skipped = repo_agent.apply_edits(self.tmp, [self.edit("없는 문장", "새 문장")])
        self.assertEqual(applied, [])
        self.assertIn("0번", skipped[0])

    def test_rejects_path_outside_repo(self):
        applied, skipped = repo_agent.apply_edits(self.tmp, [self.edit("x", "y", "../evil.html")])
        self.assertEqual(applied, [])
        self.assertIn("저장소 밖 경로", skipped[0])

    def test_rejects_non_text_extension(self):
        (self.tmp / "logo.png").write_bytes(b"\x89PNG")
        applied, skipped = repo_agent.apply_edits(self.tmp, [self.edit("x", "y", "logo.png")])
        self.assertEqual(applied, [])
        self.assertIn("확장자", skipped[0])

    def test_applies_at_most_three(self):
        edits = [self.edit("const a = 1;", "const a = 10;", "app.js"),
                 self.edit("const b = 2;", "const b = 20;", "app.js"),
                 self.edit("const c = 3;", "const c = 30;", "app.js"),
                 self.edit("const d = 4;", "const d = 40;", "app.js")]
        applied, _skipped = repo_agent.apply_edits(self.tmp, edits)
        self.assertEqual(applied, ["app.js"])
        js = self.text("app.js")
        self.assertIn("const a = 10;", js)
        self.assertIn("const c = 30;", js)
        self.assertIn("const d = 4;", js)      # 4번째는 적용하지 않는다

    def test_replacement_that_breaks_syntax_is_reverted_by_gate(self):
        """적용은 하고, 최종 결과물 판정(G2)에서 잡혀 커밋 전에 되돌린다."""
        applied, skipped = repo_agent.apply_edits(
            self.tmp, [self.edit("const a = 1;", "function f( {", "app.js")])
        self.assertEqual(applied, ["app.js"])
        self.assertEqual(skipped, [])
        rep = repo_agent.evaluate(self.tmp, ["app.js"], {"app.js": JS})
        self.assertFalse(rep["ok"])
        self.assertTrue(any(f.startswith("[검증 실패 · G2") for f in rep["failed"]))

    def test_two_edits_on_same_file_see_first_result(self):
        applied, skipped = repo_agent.apply_edits(
            self.tmp, [self.edit("한 줄 설명이 없습니다.", "한 줄 설명."),
                       self.edit("<footer>MonoMint</footer>", "<footer>MonoMint · 무료</footer>")])
        self.assertEqual(applied, ["index.html"])
        self.assertEqual(skipped, [])
        self.assertIn("한 줄 설명.", self.text())
        self.assertIn("MonoMint · 무료", self.text())


class WindowTest(unittest.TestCase):
    def test_short_text_is_returned_as_is(self):
        self.assertEqual(repo_agent._window(INDEX, "카드마다 링크를"), INDEX)

    def test_far_region_is_shown_for_its_instruction(self):
        filler = "".join("<p>채우기 %d</p>\n" % i for i in range(1200))
        body = ("<section>\n" + "".join(
            '<article class="card">\n<p class="desc">도구 %d</p>\n'
            '<a class="chip" href="/%d.html">열기</a>\n</article>\n' % (i, i)
            for i in range(20)) + "</section>\n")
        text = "<!doctype html>\n<html><head><title>t</title></head><body>\n" + body + filler + "</body></html>\n"
        window = repo_agent._window(text, "카드마다 링크를 넣어라")
        self.assertLessEqual(len(window), repo_agent.FILE_LIMIT + 200)
        self.assertIn('<article class="card">', window)
        self.assertIn("앞부분", window)          # 생략 표시로 잘라 냈음을 알린다

    def test_no_match_still_returns_bounded_excerpt(self):
        text = "<!doctype html>\n<html><body>\n" + ("x" * 30000) + "\n</body></html>\n"
        window = repo_agent._window(text, "관계없는 지시")
        self.assertLessEqual(len(window), repo_agent.FILE_LIMIT + 200)


class FinishEditsTest(Base):
    def test_commits_and_adds_adsense(self):
        data = {"edits": [self.edit('<p class="lead">한 줄 설명이 없습니다.</p>',
                                    '<p class="lead">도구마다 한 줄 설명.</p>')],
                "note": "한 줄 설명"}
        text = repo_agent._finish("Monomint-Lab/X", self.tmp, data, "gemini_cli:x", "feat(x): 테스트", "개선")
        self.assertIn("[완료]", text)
        self.assertIn("한 줄 설명", text)              # note가 결과에 남는다
        self.assertEqual(len(self.commits), 1)
        self.assertIn("도구마다 한 줄 설명.", self.text())
        self.assertIn("google-adsense-account", self.text())

    def test_ambiguous_edit_leaves_file_and_never_commits(self):
        data = {"edits": [self.edit("도구", "툴")], "note": "중복"}
        text = repo_agent._finish("Monomint-Lab/X", self.tmp, data, "gemini_cli:x", "feat(x): 테스트", "개선")
        self.assertIn("[주의]", text)
        self.assertIn("적용된 변경 없음", text)
        self.assertEqual(self.commits, [])
        self.assertEqual(self.text(), INDEX)

    def test_skip_reason_is_reported(self):
        """한 건이 적용되고 한 건이 건너뛰어지면 둘 다 결과에 남긴다."""
        data = {"edits": [self.edit("한 줄 설명이 없습니다.", "무료·설치 없음."),
                          self.edit("없는 문장", "새 문장")], "note": ""}
        text = repo_agent._finish("Monomint-Lab/X", self.tmp, data, "gemini_cli:x", "feat(x): 테스트", "개선")
        self.assertIn("[완료]", text)
        self.assertIn("건너뜀 1건", text)
        self.assertIn("find가 0번", text)
        self.assertEqual(len(self.commits), 1)

    def test_repo_wide_gate_reverts_edits(self):
        (self.tmp / "broken.css").write_text(".a { color: red; \n", encoding="utf-8")
        data = {"edits": [self.edit("한 줄 설명이 없습니다.", "무료·설치 없음.")], "note": ""}
        text = repo_agent._finish("Monomint-Lab/X", self.tmp, data, "gemini_cli:x", "feat(x): 테스트", "개선")
        self.assertIn("[실패]", text)
        self.assertEqual(self.commits, [])
        self.assertIn("한 줄 설명이 없습니다.", self.text())


class ImproveEditsTest(Base):
    def test_improve_asks_for_edits_with_small_budget(self):
        tokens = []
        self.fake('{"edits":[{"file":"index.html","find":"한 줄 설명이 없습니다.",'
                  '"replace":"무료·설치 없음."}],"note":"한 줄"}', tokens)
        text = repo_agent.improve("Monomint-Lab/Monomint.Tools", "카드마다 한 줄 효익 문구를 넣어라")
        self.assertIn("[완료]", text)
        self.assertEqual(tokens, [repo_agent.PATCH_TOKENS])
        prompt = self.prompts[0]
        self.assertIn('"edits"', prompt)
        self.assertIn("정확히 1회", prompt)
        self.assertIn("G1~G5", prompt)
        self.assertIn("[목표]", prompt)
        self.assertNotIn("content\":\"고친 파일 전체 내용", prompt)   # 전체 쓰기 지시가 없다
        self.assertIn("무료·설치 없음.", self.text())

    def test_improve_forbids_duplicate_buttons(self):
        """이미 있는 버튼·기능을 다시 넣지 말라는 규칙이 실행 프롬프트에 실린다."""
        self.fake('{"edits":[{"file":"index.html","find":"한 줄 설명이 없습니다.",'
                  '"replace":"무료·설치 없음."}],"note":"한 줄"}')
        repo_agent.improve("Monomint-Lab/Monomint.ReviewReply", "공유 버튼 문구를 다듬어라")
        prompt = self.prompts[0]
        self.assertIn("중복", prompt)
        self.assertIn("다시 넣지 않는다", prompt)

    def test_improve_accepts_legacy_files_json(self):
        new_index = INDEX.replace("한 줄 설명이 없습니다.", "무료·설치 없음.")
        self.fake('{"files":[{"path":"index.html","content":%s}],"note":"전체"}' % _json_str(new_index))
        text = repo_agent.improve("Monomint-Lab/Monomint.Tools", "카드마다 한 줄 효익 문구를 넣어라")
        self.assertIn("[완료]", text)
        self.assertIn("무료·설치 없음.", self.text())

    def test_improve_salvages_truncated_edits(self):
        raw = ('{"edits":[{"file":"index.html","find":"한 줄 설명이 없습니다.",'
               '"replace":"무료·설치 없음."},{"file":"index.html","find":"도구 A')
        self.fake(raw)
        text = repo_agent.improve("Monomint-Lab/Monomint.Tools", "카드마다 한 줄 효익 문구를 넣어라")
        self.assertIn("[완료]", text)
        self.assertIn("무료·설치 없음.", self.text())

    def test_improve_reports_non_json_answer(self):
        self.fake("설명만 있는 답")
        text = repo_agent.improve("Monomint-Lab/Monomint.Tools", "한 줄 넣어라")
        self.assertIn("롤백", text)
        self.assertIn("재시도 상한", text)
        self.assertIn("[검증 실패 · G1", text)
        self.assertEqual(self.commits, [])


class SalvageTest(Base):
    def test_keeps_complete_objects(self):
        raw = ('{"edits":[{"file":"index.html","find":"a } b","replace":"c"},'
               '{"file":"index.html","find":"잘린')
        data = repo_agent._salvage(raw)
        self.assertEqual(len(data["edits"]), 1)
        self.assertEqual(data["edits"][0]["find"], "a } b")

    def test_returns_none_without_complete_object(self):
        self.assertIsNone(repo_agent._salvage('{"edits":[{"file":"index.html","find":"a'))
        self.assertIsNone(repo_agent._salvage("설명만"))


class CreateTest(Base):
    def test_create_adds_file_and_links_index_by_edits(self):
        page = ("<!doctype html>\n<html lang=\"ko\"><head><title>새 도구</title></head>"
                "<body><main><h1>새 도구</h1></main></body></html>\n")
        self.fake('{"files":[{"path":"new-tool.html","content":%s}],'
                  '"edits":[{"file":"index.html","find":"<footer>MonoMint</footer>",'
                  '"replace":"<a class=\\"card\\" href=\\"/new-tool.html\\">새 도구</a></main>'
                  '<footer>MonoMint</footer>"}],"note":"새 도구"}' % _json_str(page))
        text = repo_agent.create("Monomint-Lab/Monomint.Tools", "새 도구를 더해라")
        self.assertIn("[완료]", text)
        self.assertTrue((self.tmp / "new-tool.html").exists())
        self.assertIn("/new-tool.html", self.text())
        self.assertIn("google-adsense-account", (self.tmp / "new-tool.html").read_text(encoding="utf-8"))


def _json_str(text: str) -> str:
    import json
    return json.dumps(text, ensure_ascii=False)


if __name__ == "__main__":
    unittest.main()
