"""G1~G5 판정 기준표·일괄 실패 리포트·재시도 상한 테스트.

    python3 -m unittest tools.monomint.tests.test_gate_report -v
"""

from __future__ import annotations

import shutil
import tempfile
import unittest
from pathlib import Path

from tools.monomint import agent, autoloop, gate, repo_agent, router

INDEX = """<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>도구</title></head>
<body><header><h1>도구 모음</h1></header>
<main><p class="lead">한 줄 설명이 없습니다.</p>
<a class="card" href="/a.html">도구 A</a>
<a class="card" href="/b.html">도구 B</a></main>
<footer>MonoMint</footer></body></html>
"""

JS = "const a = 1;\nconst b = 2;\n"


# ---------------------------------------------------------------------------
# 기준표 자체
# ---------------------------------------------------------------------------

class GateTableTest(unittest.TestCase):
    def test_five_gates_in_order(self):
        self.assertEqual([g[0] for g in gate.GATES], ["G1", "G2", "G3", "G4", "G5"])
        self.assertEqual(gate.GATE_ORDER, ("G1", "G2", "G3", "G4", "G5"))

    def test_criteria_are_measurable(self):
        text = gate.criteria_text()
        for must in ("44px", "0px", "0건", "60%", "node --check", "tools/qa.py", "viewport"):
            self.assertIn(must, text)

    def test_criteria_have_no_vague_words(self):
        text = gate.criteria_text()
        for vague in ("잘 ", "적절", "깔끔", "알맞", "가능하면"):
            self.assertNotIn(vague, text)

    def test_fail_line_names_gate_and_location(self):
        self.assertEqual(gate.fail_line("G2", "app.js: 12행 구문 오류"),
                         "[검증 실패 · G2 JS·HTML 구문] app.js: 12행 구문 오류")

    def test_report_collects_every_failed_item(self):
        rep = gate.report([
            gate.gate("G1", "PASS"),
            gate.gate("G2", "FAIL", ["app.js: { } 짝", "index.html: </html> 누락"]),
            gate.gate("G3", "FAIL", ["index.html: 생략 표기"]),
            gate.gate("G4", "WARN", ["WARN 320px 탭 44px 미만"]),
            gate.gate("G5", "SKIP", (), "tools/qa.py 없음"),
        ])
        self.assertFalse(rep["ok"])
        self.assertEqual(len(rep["failed"]), 3)
        self.assertTrue(all(f.startswith("[검증 실패 · G") for f in rep["failed"]))
        self.assertEqual(rep["counts"]["FAIL"], 2)


# ---------------------------------------------------------------------------
# G1~G3 규칙
# ---------------------------------------------------------------------------

class StaticRuleTest(unittest.TestCase):
    def test_omission_marker_is_g3(self):
        items = gate.forbidden_problems("index.html", "<p>기존과 동일</p>")
        self.assertTrue(any("생략 표기" in i for i in items))

    def test_code_fence_is_g3(self):
        items = gate.forbidden_problems("index.html", "```\n<html></html>\n")
        self.assertTrue(any("코드펜스" in i for i in items))

    def test_new_external_request_only_when_new(self):
        old = '<script src="https://cdn.example.com/a.js"></script>'
        self.assertEqual(gate.forbidden_problems("a.html", old, old), [])
        added = old + '<img src="https://evil.example.com/x.png">'
        self.assertTrue(any("외부 요청" in i for i in gate.forbidden_problems("a.html", added, old)))

    def test_broken_js_is_g2(self):
        items = gate.syntax_problems("app.js", "function f( {")
        self.assertTrue(items)

    def test_shrink_and_structure_loss_are_g1(self):
        orig = "<html><body><main class=\"card\">" + ("x" * 2000) + "</main></body></html>"
        items = gate.integrity_problems("index.html", "<html><body>짧음</body></html>", orig)
        self.assertTrue(any("급감" in i for i in items))
        self.assertTrue(any("<main" in i for i in items))

    def test_missing_internal_link_target(self):
        tmp = Path(tempfile.mkdtemp(prefix="gate-link-"))
        try:
            (tmp / "index.html").write_text('<a href="/nope.html">없음</a>', encoding="utf-8")
            items = gate.link_problems(tmp, "index.html", '<a href="/nope.html">없음</a>')
            self.assertTrue(any("내부 링크 대상이 없다" in i for i in items))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_sms_style_scheme_is_not_an_internal_link(self):
        # JS의 `location.href = 'sms:?body='`는 HREF 정규식에 href="sms:?body="처럼
        # 걸리지만 내부 파일 링크가 아니다 — ClipBrief가 G2 거짓 불합격으로 막혔다.
        tmp = Path(tempfile.mkdtemp(prefix="gate-link-"))
        try:
            text = ("<script>window.location.href = 'sms:?body=' + encodeURIComponent(t);"
                    "var mail = 'mailto:a@b.c';</script>")
            self.assertEqual(gate.link_problems(tmp, "index.html", text), [])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------------------
# 저장소 일괄 판정 + 재시도 상한 (repo_agent)
# ---------------------------------------------------------------------------

class RepoBase(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="gategate-"))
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

    def sequence(self, raws):
        it = iter(raws)

        def ask(prompt, **kw):
            self.prompts.append(prompt)
            try:
                return "fake", next(it)
            except StopIteration:
                return "fake", raws[-1]

        router.ask = ask

    def text(self, rel="index.html"):
        return (self.tmp / rel).read_text(encoding="utf-8")


class EvaluateTest(RepoBase):
    def test_evaluate_reports_all_broken_gates_at_once(self):
        (self.tmp / "app.js").write_text("function f( {\n", encoding="utf-8")
        (self.tmp / "index.html").write_text(
            INDEX.replace("한 줄 설명이 없습니다.", "기존과 동일"), encoding="utf-8")
        rep = repo_agent.evaluate(self.tmp, ["index.html", "app.js"],
                                  {"index.html": INDEX, "app.js": JS})
        ids = {g["id"] for g in rep["gates"] if g["status"] == "FAIL"}
        self.assertIn("G2", ids)
        self.assertIn("G3", ids)
        self.assertTrue(all(f.startswith("[검증 실패 · G") for f in rep["failed"]))

    def test_retry_gets_every_failure_then_rolls_back(self):
        broken = '{"edits":[{"file":"app.js","find":"const a = 1;","replace":"function f( {"}]}'
        self.sequence([broken, broken])
        text = repo_agent.improve("Monomint-Lab/X", "app.js에 함수를 더해라")
        self.assertIn("재시도 상한 2회 초과 롤백", text)
        self.assertIn("[검증 실패 · G2", text)
        self.assertEqual(self.commits, [])
        self.assertEqual(self.text("app.js"), JS)
        self.assertEqual(len(self.prompts), repo_agent.MAX_EDIT_RETRIES)
        # 2번째 프롬프트에는 1차 실패 항목 전체가 들어간다
        self.assertIn("불합격 항목", self.prompts[1])
        self.assertIn("[검증 실패 · G2", self.prompts[1])

    def test_second_attempt_fixes_and_commits_once(self):
        broken = '{"edits":[{"file":"app.js","find":"const a = 1;","replace":"function f( {"}]}'
        good = '{"edits":[{"file":"app.js","find":"const a = 1;","replace":"const a = 10;"}],"note":"a"}'
        self.sequence([broken, good])
        text = repo_agent.improve("Monomint-Lab/X", "app.js 상수를 바꿔라")
        self.assertIn("[완료]", text)
        self.assertIn("재시도 2/2", text)
        self.assertEqual(len(self.commits), 1)
        self.assertIn("const a = 10;", self.text("app.js"))


# ---------------------------------------------------------------------------
# patch_app · verify_and_heal 재시도 상한 (agent)
# ---------------------------------------------------------------------------

SHELL = """<!doctype html>
<html lang="ko"><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="google-adsense-account" content="ca-pub-1">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-SLP33NQ8TS"></script>
</head><body>
<main><p class="lead">5초 감각을 맞혀 보세요.</p>
<button id="go">시작</button></main>
<footer>MonoMint</footer>
<script src="app.js"></script>
</body></html>
"""


class AppBase(unittest.TestCase):
    slug = "09-demo"

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="appgate-"))
        self._old_apps = agent.APPS
        agent.APPS = self.tmp
        d = self.tmp / self.slug
        d.mkdir(parents=True)
        (d / "index.html").write_text(SHELL, encoding="utf-8")
        (d / "style.css").write_text(".lead { color: #fff; }\n", encoding="utf-8")
        (d / "app.js").write_text("document.getElementById('go').addEventListener('click', () => {});\n",
                                  encoding="utf-8")
        (d / "guide.html").write_text(SHELL, encoding="utf-8")
        self._ask = router.ask
        self._bump = agent._bump_version
        self._qa = agent._qa_run
        self._heal = agent._try_heal
        agent._bump_version = lambda slug: "v1.0.1"
        self.prompts = []
        self.heals = []

    def tearDown(self):
        agent.APPS = self._old_apps
        router.ask = self._ask
        agent._bump_version = self._bump
        agent._qa_run = self._qa
        agent._try_heal = self._heal
        shutil.rmtree(self.tmp, ignore_errors=True)

    def sequence(self, raws):
        it = iter(raws)

        def ask(prompt, **kw):
            self.prompts.append(prompt)
            try:
                return "fake", next(it)
            except StopIteration:
                return "fake", raws[-1]

        router.ask = ask

    def text(self, name):
        return (self.tmp / self.slug / name).read_text(encoding="utf-8")


class PatchRetryTest(AppBase):
    def test_broken_edit_retries_with_full_report_then_rolls_back(self):
        broken = '{"edits":[{"file":"style.css","find":".lead { color: #fff; }","replace":".lead { color: #fff; "}]}'
        self.sequence([broken, broken])
        res = agent.patch_app(self.slug, "리드 색을 바꿔라")
        self.assertEqual(res["changed"], [])
        self.assertIn("재시도 상한 2회 초과 롤백", res["note"])
        self.assertIn("[검증 실패 · G2", res["note"])
        self.assertEqual(res["attempts"], agent.MAX_EDIT_RETRIES)
        self.assertIn("불합격 항목", self.prompts[1])
        self.assertIn("color: #fff; }", self.text("style.css"))

    def test_second_attempt_passes_g1_to_g3(self):
        broken = '{"edits":[{"file":"style.css","find":".lead { color: #fff; }","replace":".lead { color: #fff; "}]}'
        good = '{"edits":[{"file":"style.css","find":".lead { color: #fff; }","replace":".lead { color: #000; }"}],"note":"색"}'
        self.sequence([broken, good])
        res = agent.patch_app(self.slug, "리드 색을 바꿔라")
        self.assertEqual(res["changed"], ["style.css"])
        self.assertEqual(res["attempts"], 2)
        self.assertEqual(res["version"], "v1.0.1")
        self.assertIn("color: #000;", self.text("style.css"))


class VerifyHealTest(AppBase):
    def fail_report(self):
        return {"result": "FAIL",
                "fails": ["apps/09-demo/ 콘솔 에러: ReferenceError: x is not defined"],
                "pages": [{"path": "apps/09-demo/",
                           "errors": ["ReferenceError: x is not defined"],
                           "scroll_failures": 2,
                           "tap_violations": {"320": [
                               {"el": "#go", "w": 40, "h": 40, "text": "시작"}]},
                           "pill": "v1.0.1", "pill_expected": "v1.0.1"}]}

    def pass_report(self):
        return {"result": "PASS", "fails": [],
                "pages": [{"path": "apps/09-demo/", "errors": [], "scroll_failures": 0,
                           "tap_violations": {}, "pill": "v1.0.1", "pill_expected": "v1.0.1"}]}

    def test_failure_collects_every_gate_item_and_rolls_back(self):
        agent._qa_run = lambda: self.fail_report()

        def heal(slug, issues, rnd):
            self.heals.append(list(issues))
            return ["app_js"]

        agent._try_heal = heal
        out = {}
        ok = agent.verify_and_heal(self.slug, max_rounds=2, out=out)
        self.assertFalse(ok)
        self.assertEqual(len(self.heals), 1)          # 전체 수리는 1회만
        joined = "\n".join(self.heals[0])
        self.assertIn("[검증 실패 · G4", joined)
        self.assertIn("[검증 실패 · G5", joined)
        self.assertIn("가로 스크롤 2회", joined)
        rep = agent.last_report(self.slug)
        self.assertFalse(rep["ok"])
        self.assertIn("G4", {g["id"] for g in rep["gates"] if g["status"] == "FAIL"})

    def test_pass_needs_no_heal(self):
        agent._qa_run = lambda: self.pass_report()
        agent._try_heal = lambda slug, issues, rnd: self.heals.append(issues) or []
        self.assertTrue(agent.verify_and_heal(self.slug))
        self.assertEqual(self.heals, [])

    def test_retry_cap_is_two(self):
        self.assertEqual(agent.MAX_HEAL_ROUNDS, 2)
        self.assertEqual(agent.MAX_EDIT_RETRIES, 2)
        self.assertEqual(autoloop.DEFAULT_FAIL_LIMIT, 2)
        self.assertEqual(repo_agent.MAX_EDIT_RETRIES, 2)


# ---------------------------------------------------------------------------
# 프롬프트 형식 — 목표/이유/완료 기준 + 결정적 수치, 모호어 없음
# ---------------------------------------------------------------------------

class PromptShapeTest(AppBase):
    VAGUE = ("잘 ", "적절", "깔끔", "알맞", "가능하면", "하지 마라", "하지마라")

    def test_patch_prompt_shape(self):
        prompt = agent._patch_prompt(self.slug, "리드 색을 바꿔라", {"index.html": SHELL})
        for head in ("[목표]", "[이유]", "[완료 기준", "[지켜야 하는 단계"):
            self.assertIn(head, prompt)
        for must in ("44px", "0건", "0px", "G1", "G5"):
            self.assertIn(must, prompt)
        for vague in self.VAGUE:
            self.assertNotIn(vague, prompt)

    def test_heal_prompt_shape(self):
        parts = {"app_js": "const a = 1;", "css_extra": "", "body_html": "<main></main>"}
        prompt = agent._heal_prompt(self.slug, ["[검증 실패 · G4 레이아웃·콘솔·탭44px] 가로 스크롤 2회"],
                                    parts, ["css_extra"])
        for head in ("[목표]", "[이유]", "[완료 기준", "[불합격 항목"):
            self.assertIn(head, prompt)
        self.assertIn("가로 스크롤 2회", prompt)
        for vague in self.VAGUE:
            self.assertNotIn(vague, prompt)

    def test_repo_rules_are_positive_and_measurable(self):
        rules = repo_agent.RULES
        for must in ("44px", "0px", "0건", "G1", "G5"):
            self.assertIn(must, rules)
        for vague in self.VAGUE:
            self.assertNotIn(vague, rules)


if __name__ == "__main__":
    unittest.main()
