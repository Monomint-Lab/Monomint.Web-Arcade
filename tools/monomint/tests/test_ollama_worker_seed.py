"""올라마 워커 확장 테스트 — 문구 감수(audit-copy)·홍보 초안(draft-promo)·자율 순환(auto_seed)·backoff.

    python3 -m unittest tools.monomint.tests.test_ollama_worker_seed -v

네트워크·모델·키를 쓰지 않는다: HTML은 문자열로 주고, 모델은 `ask_local`을, git은 `pull_fn`을
모의한다. 보는 것 — ① 본문·메타 추출과 규칙 지적 ② 감수 리포트(규칙+모델, 모델 실패 시 규칙만 보존)
③ 홍보 초안 정규화·채널·비공개 서비스 표시 ④ 순환 순서(퀴즈→감수→홍보→링크)·자율 시드 조건(STOP·
대기 상한·꺼짐)·backoff ⑤ ollama_out 상한 정리 ⑥ watch의 시드·재시작·재시작없음 ⑦ status·CLI.
"""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

from tools.monomint import ollama_worker as w

ENV_KEYS = ("OLLAMA_WORKER_OUT", "OLLAMA_WORKER_JOBS", "OLLAMA_WORKER_INTERVAL",
            "OLLAMA_WORKER_MAX_TOKENS", "OLLAMA_WORKER_HTTP_TIMEOUT", "OLLAMA_WORKER_SEED",
            "OLLAMA_WORKER_SEED_STATE", "OLLAMA_WORKER_SEED_GAP", "OLLAMA_WORKER_OUT_MAX",
            "OLLAMA_WORKER_PULL")

GOOD_HTML = """<!doctype html>
<html lang="ko">
<head>
  <title>닷지 러시 — 세 차선 피하기 게임</title>
  <meta name="description" content="세 차선에서 장벽을 피하는 한 손 게임입니다. 구슬과 실드를 모아 점수를 올리고 최고 기록에 도전하세요.">
  <meta property="og:title" content="닷지 러시">
  <meta property="og:description" content="한 손 회피 게임">
  <meta property="og:image" content="/og.png">
  <link rel="canonical" href="https://example.com/game/">
  <script>var secret = "스크립트는 본문이 아니다";</script>
  <style>.a{color:red}</style>
</head>
<body>
  <h1>닷지 러시</h1>
  <p>세 차선을 탭으로 옮겨 장벽을 피합니다. 구슬을 먹으면 점수가 오르고, 실드는 장벽 하나를 부숩니다.</p>
  <p>오늘 점수를 복사해서 친구와 비교해 보세요. 할수있다는 마음으로 다시 도전하세요.</p>
  <img src="a.png" alt="게임 화면">
  <img src="b.png">
</body>
</html>"""


def _clock(first, rest=5):
    """watch 시험용 시계 — 첫 호출만 first, 그 뒤로는 rest(무한)."""
    state = {"first": True}

    def now():
        if state["first"]:
            state["first"] = False
            return first
        return rest

    return now


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="ollama-seed-"))
        self._old = {k: getattr(w, k) for k in ("OUT_DIR", "JOBS_FILE", "STOP_FILE")}
        w.OUT_DIR = self.tmp / "out"
        w.OUT_DIR.mkdir(parents=True, exist_ok=True)
        w.JOBS_FILE = self.tmp / "ollama_jobs.json"
        w.STOP_FILE = self.tmp / "STOP"
        self._env = {k: os.environ.pop(k, None) for k in ENV_KEYS}

    def tearDown(self):
        for k, v in self._old.items():
            setattr(w, k, v)
        for k, v in self._env.items():
            os.environ.pop(k, None)
            if v is not None:
                os.environ[k] = v
        shutil.rmtree(self.tmp, ignore_errors=True)

    def out_files(self, suffix):
        return sorted(p for p in w.output_dir().iterdir() if p.name.endswith(suffix))


# ---------------------------------------------------------------------------
# ① 본문·메타 추출
# ---------------------------------------------------------------------------

class HtmlTest(unittest.TestCase):
    def test_text_drops_script_style_and_tags(self):
        text = w.html_text(GOOD_HTML)
        self.assertIn("장벽을 피합니다", text)
        self.assertNotIn("스크립트는 본문이 아니다", text)
        self.assertNotIn("color:red", text)
        self.assertNotIn("<p>", text)

    def test_text_is_capped(self):
        self.assertLessEqual(len(w.html_text("<p>" + "가" * 9000 + "</p>")), w.MAX_AUDIT_CHARS)

    def test_meta_is_collected(self):
        meta = w.html_meta(GOOD_HTML)
        self.assertEqual(meta["title"], "닷지 러시 — 세 차선 피하기 게임")
        self.assertIn("한 손 게임", meta["description"])
        self.assertEqual(meta["lang"], "ko")
        self.assertEqual(meta["h1"], ["닷지 러시"])
        self.assertEqual(meta["images"], 2)
        self.assertEqual(meta["img_missing_alt"], 1)
        self.assertTrue(meta["og"]["og:title"])
        self.assertTrue(meta["canonical"])

    def test_entities_are_decoded(self):
        meta = w.html_meta("<html><head><title>A &amp; B</title></head><body><h1>가 &lt;b&gt;</h1></body></html>")
        self.assertEqual(meta["title"], "A & B")
        self.assertEqual(meta["h1"], ["가 <b>"])


class RuleFindingsTest(unittest.TestCase):
    def test_good_page_has_few_findings(self):
        meta = w.html_meta(GOOD_HTML)
        kinds = [f["type"] for f in w.rule_findings(meta, w.html_text(GOOD_HTML))]
        self.assertNotIn("seo", kinds)          # 제목·설명·h1·og는 다 있다
        self.assertIn("ko", kinds)              # '할수있다' 띄어쓰기 후보

    def test_bare_page_lists_seo_gaps(self):
        html = "<html><body><p>짧은 소개</p></body></html>"
        meta = w.html_meta(html)
        found = w.rule_findings(meta, w.html_text(html))
        issues = " ".join(f["issue"] for f in found)
        self.assertIn("제목", issues)
        self.assertIn("메타 설명", issues)
        self.assertIn("언어 속성", issues)
        self.assertIn("h1", issues)
        self.assertIn("얇다", issues)
        self.assertTrue(all(f["source"] == "rule" for f in found))

    def test_long_title_and_multi_h1(self):
        html = ("<html lang='en'><head><title>%s</title>"
                "<meta name='description' content='%s'></head>"
                "<body><h1>A</h1><h1>B</h1><p>%s</p></body></html>") % (
                    "x" * 80, "y" * 200, "본문 " * 200)
        found = w.rule_findings(w.html_meta(html), w.html_text(html))
        issues = " ".join(f["issue"] for f in found)
        self.assertIn("잘린다", issues)
        self.assertIn("h1이 2개", issues)
        self.assertIn("권장 40~170자 밖", issues)

    def test_findings_are_capped(self):
        html = "<html><body>%s</body></html>" % ("recieve seperate occured adress teh " * 60)
        found = w.rule_findings(w.html_meta(html), w.html_text(html))
        self.assertLessEqual(len(found), w.MAX_FINDINGS)


# ---------------------------------------------------------------------------
# ② 문구 감수 (audit-copy)
# ---------------------------------------------------------------------------

AUDIT_JSON = """```json
{"findings": [
 {"type": "en", "where": "Tap to move", "issue": "번역이 어색하다", "fix": "Tap a lane to move"},
 {"type": "tone", "where": "최고 기록에 도전하세요", "issue": "명령조", "fix": "최고 기록에 도전해 보세요"}
]}
```"""


class EnStringsTest(unittest.TestCase):
    def test_extracts_only_english_values(self):
        js = ("window.MM_I18N = {\n ko: {'doc.title': '제목', 'a': '한글만'},\n"
              "  en: {\n 'doc.title': 'Dodge Rush', 'a': 'Plain English', 'b': '한글 섮임',\n 'c': 'Nested {x: y}' }\n}")
        got = w.en_strings_from_js(js)
        self.assertIn("Dodge Rush", got)
        self.assertIn("Plain English", got)
        self.assertNotIn("한글만", got)
        self.assertNotIn("한글 섮임", got)

    def test_missing_dictionary_is_empty(self):
        self.assertEqual(w.en_strings_from_js("var a = 1;"), [])
        self.assertEqual(w.sibling_english(""), [])
        self.assertEqual(w.sibling_english("없는폴더/index.html"), [])

    def test_real_app_dictionary_is_read(self):
        en = w.sibling_english("apps/08-dodge-rush/index.html")
        self.assertGreater(len(en), 5)
        self.assertTrue(any("Dodge" in e for e in en))

    def test_audit_uses_app_english_strings(self):
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", '{"findings": []}'

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.audit_copy(path="apps/08-dodge-rush/index.html")
        self.assertGreater(rep["en_chars"], 5)
        self.assertIn("Turn sound off", prompts[0])
        md = Path(rep["files"]["md"]).read_text(encoding="utf-8")
        self.assertIn("영어 문구", md)


class AuditCopyTest(Base):
    def test_rule_and_model_findings_merge(self):
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", AUDIT_JSON

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.audit_copy(name="08-dodge-rush", html=GOOD_HTML)
        self.assertEqual(rep["kind"], "audit-copy")
        self.assertGreaterEqual(rep["rule_count"], 1)
        self.assertEqual(rep["model_count"], 2)
        self.assertEqual(len(rep["findings"]), rep["rule_count"] + 2)
        self.assertIn("08-dodge-rush", prompts[0])
        self.assertIn("닷지 러시", prompts[0])           # 제목이 프롬프트에 실린다
        self.assertNotIn("스크립트는 본문이 아니다", prompts[0])
        md = Path(rep["files"]["md"]).read_text(encoding="utf-8")
        self.assertIn("검수 필요", md)
        self.assertIn("Tap to move", md)
        self.assertEqual(len(self.out_files(".json")), 1)

    def test_model_failure_keeps_rule_report(self):
        with mock.patch.object(w, "ask_local", side_effect=w.WorkerError("Ollama 서버·모델 없음")):
            with self.assertRaises(w.WorkerError) as ctx:
                w.audit_copy(name="portal", html=GOOD_HTML)
        self.assertIn("규칙 지적", str(ctx.exception))
        mds = self.out_files(".md")
        self.assertEqual(len(mds), 1)
        body = mds[0].read_text(encoding="utf-8")
        self.assertIn("모델 감수 실패", body)

    def test_empty_body_raises(self):
        with self.assertRaises(w.WorkerError):
            w.audit_copy(name="x", html="<html><head><title>t</title></head><body><script>x()</script></body></html>")

    def test_unreadable_url_raises(self):
        with mock.patch.object(w.urllib.request, "urlopen", side_effect=OSError("boom")):
            with self.assertRaises(w.WorkerError):
                w.audit_copy(url="https://example.com/")

    def test_path_is_read_from_repo_root(self):
        rep_files = Path(w.repo_root()) / "index.html"
        self.assertTrue(rep_files.exists(), "저장소 index.html이 있어야 하는 테스트")
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", '{"findings": []}')):
            rep = w.audit_copy(path="index.html")
        self.assertEqual(rep["path"], "index.html")
        self.assertGreater(rep["text_chars"], 100)

    def test_english_strings_reach_the_prompt(self):
        html = ('<html lang="ko"><head><title>도구 포털 제목</title>'
                '<meta name="description" content="%s"></head><body>'
                '<h1>도구</h1><a data-en="Open the toolbox" href="/">도구함 열기</a>'
                '<p>%s</p></body></html>') % ("설명 " * 30, "본문 " * 100)
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", '{"findings": []}'

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.audit_copy(name="portal", html=html)
        self.assertIn("Open the toolbox", prompts[0])
        self.assertNotIn("en_strings", json.dumps(rep["meta"]))     # meta에는 안 남긴다

    def test_non_json_answer_is_tolerated(self):
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", "지적할 것이 없습니다.")):
            rep = w.audit_copy(name="portal", html=GOOD_HTML)
        self.assertEqual(rep["model_count"], 0)
        self.assertTrue(Path(rep["files"]["json"]).exists())


# ---------------------------------------------------------------------------
# ③ 홍보 초안 (draft-promo)
# ---------------------------------------------------------------------------

PROMO_JSON = """{"variants": [
 {"channel": "reddit", "lang": "en", "title": "I made a 3-lane dodge game",
  "body": "I built a small game where you dodge barriers. Would love feedback.", "hashtags": []},
 {"channel": "producthunt", "lang": "en", "title": "Dodge Rush",
  "body": "A one-hand dodging game with orbs and shields.", "hashtags": ["indiegame"]},
 {"channel": "x", "lang": "en", "title": "", "body": "Tiny game, one hand, three lanes.",
  "hashtags": ["gamedev", "sideproject", "x", "y", "z"]}
]}"""


class DraftPromoTest(Base):
    def test_variants_are_normalised(self):
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", PROMO_JSON

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.draft_promo("08-dodge-rush", audience="global")
        self.assertEqual(rep["kind"], "draft-promo")
        self.assertEqual(rep["count"], 3)
        self.assertEqual(rep["service"], "Dodge Rush")
        self.assertEqual(rep["audience"], "global")
        self.assertIn("장벽을 피하는", prompts[0])        # 실제 기능이 프롬프트에 실린다
        self.assertIn("reddit(en)", prompts[0])
        self.assertEqual(rep["variants"][2]["hashtags"][:4], ["gamedev", "sideproject", "x", "y"])
        md = Path(rep["files"]["md"]).read_text(encoding="utf-8")
        self.assertIn("#indiegame", md)
        self.assertIn("복사해서 쓰기 전에 사실관계 확인", md)

    def test_korean_audience_uses_threads_and_community(self):
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", '{"variants":[{"body":"짧은 소개"}]}'

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.draft_promo("08-dodge-rush", audience="kr")
        self.assertIn("threads(ko)", prompts[0])
        self.assertIn("community(ko)", prompts[0])
        self.assertEqual(rep["variants"][0]["channel"], "threads")   # 빈 채널은 순서대로 채운다

    def test_channel_filter(self):
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", '{"variants":[{"body":"b"}]}'

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            w.draft_promo("03-five-sec", audience="global", channel="reddit")
        self.assertIn("reddit(en)", prompts[0])
        self.assertNotIn("producthunt", prompts[0])

    def test_studyquest_is_marked_not_live(self):
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", '{"variants":[{"body":"b"}]}')):
            rep = w.draft_promo("studyquest", audience="kr")
        self.assertFalse(rep["live"])
        md = Path(rep["files"]["md"]).read_text(encoding="utf-8")
        self.assertIn("비공개 베타", md)

    def test_unknown_service_uses_the_name(self):
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", '{"variants":[{"body":"b"}]}'

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.draft_promo("새 도구", url="https://example.com/new")
        self.assertEqual(rep["service"], "새 도구")
        self.assertIn("카탈로그에 설명 없음", prompts[0])
        self.assertIn("https://example.com/new", prompts[0])

    def test_empty_service_raises(self):
        with self.assertRaises(w.WorkerError):
            w.draft_promo("")

    def test_unreadable_answer_saves_raw_and_raises(self):
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", "못 만들겠습니다")):
            with self.assertRaises(w.WorkerError):
                w.draft_promo("08-dodge-rush")
        self.assertEqual(len(self.out_files(".raw.txt")), 1)


# ---------------------------------------------------------------------------
# ④ 자율 순환 (auto_seed) · backoff
# ---------------------------------------------------------------------------

class NextSeedTest(Base):
    def test_rotation_order(self):
        st = {}
        seen = []
        for _ in range(8):
            cmd, args, st = w.next_seed(st)
            seen.append(cmd)
            self.assertIn(cmd, w.RUNNERS)
            self.assertIsInstance(args, dict)
        self.assertEqual(seen, ["draft-quiz", "audit-copy", "draft-promo", "check-links"] * 2)

    def test_quiz_args_carry_grade_and_lecture(self):
        cmd, args, _st = w.next_seed({})
        self.assertEqual(cmd, "draft-quiz")
        self.assertEqual(args["count"], 5)
        self.assertTrue(args["lecture"].startswith("lec_"))
        self.assertIn("학년", args["body"])

    def test_quiz_cycles_through_units(self):
        st = {"counts": {"quiz": len(w.QUIZ_UNITS) - 1}, "cursor": 0}
        _c1, a1, st = w.next_seed(st)
        self.assertEqual(a1["lecture"], w.QUIZ_UNITS[-1]["lecture"])
        _c2, a2, _st = w.next_seed({"counts": st["counts"], "cursor": 0})
        self.assertEqual(a2["lecture"], w.QUIZ_UNITS[0]["lecture"])   # 처음으로 돌아온다

    def test_audit_cycles_through_live_pages(self):
        st = {"cursor": 1, "counts": {"audit": len(w.LIVE_PAGES) - 1}}
        _c, args, st = w.next_seed(st)
        self.assertEqual(args["url"], w.LIVE_PAGES[-1]["url"])
        _c, args, _st = w.next_seed({"cursor": 1, "counts": st["counts"]})
        self.assertEqual(args["url"], w.LIVE_PAGES[0]["url"])
        self.assertEqual(len(w.LIVE_PAGES), 11)                       # 11개 라이브 페이지

    def test_promo_alternates_audience(self):
        st = {"cursor": 2, "counts": {"promo": len(w.PROMO_SERVICES) - 1}}
        _c, a1, st = w.next_seed(st)
        self.assertEqual(a1["audience"], "global")
        _c, a2, _st = w.next_seed({"cursor": 2, "counts": st["counts"]})
        self.assertEqual(a2["audience"], "kr")
        self.assertEqual(a2["service"], w.PROMO_SERVICES[0]["key"])  # 한 바퀴 돌면 첫 서비스로

    def test_links_uses_sitemap(self):
        _c, args, _st = w.next_seed({"cursor": 3})
        self.assertEqual(args["sitemap"], w.SITEMAP_URL)

    def test_promo_catalog_has_12_services(self):
        self.assertEqual(len(w.PROMO_SERVICES), 12)                   # 게임 4 + 도구 7 + StudyQuest
        keys = [s["key"] for s in w.PROMO_SERVICES]
        self.assertEqual(len(keys), len(set(keys)))                   # 키 중복 없음
        self.assertEqual(len([s for s in w.PROMO_SERVICES if s["kind"] == "game"]), 4)
        self.assertEqual(len([s for s in w.PROMO_SERVICES if s["kind"] == "tool"]), 7)


class AutoSeedTest(Base):
    def test_seeds_when_queue_empty(self):
        got = w.auto_seed()
        self.assertTrue(got["seeded"])
        self.assertEqual(got["job"]["cmd"], "draft-quiz")
        self.assertEqual(got["job"]["source"], "auto")
        self.assertEqual(w.pending_count(), 1)
        st = w.load_seed_state()
        self.assertEqual(st["cursor"], 1)
        self.assertEqual(st["seeded"], 1)

    def test_does_not_seed_past_the_pending_cap(self):
        for i in range(w.MAX_PENDING_JOBS):
            w.enqueue("summarize", {"text": "본문 %d" % i})
        got = w.auto_seed()
        self.assertFalse(got["seeded"])
        self.assertIn("대기 3건", got["reason"])
        self.assertEqual(w.pending_count(), w.MAX_PENDING_JOBS)

    def test_respects_stop_file(self):
        w.STOP_FILE.write_text("", encoding="utf-8")
        got = w.auto_seed()
        self.assertFalse(got["seeded"])
        self.assertEqual(got["reason"], "STOP")
        self.assertEqual(w.load_jobs(), [])

    def test_disabled_by_env(self):
        os.environ["OLLAMA_WORKER_SEED"] = "0"
        got = w.auto_seed()
        self.assertFalse(got["seeded"])
        self.assertIn("꺼짐", got["reason"])
        os.environ["OLLAMA_WORKER_SEED"] = "1"
        self.assertTrue(w.auto_seed()["seeded"])

    def test_backoff_blocks_seeding_until_due(self):
        now = datetime.now()
        w.save_seed_state({"fails": 3, "next_at": (now + timedelta(minutes=20)).isoformat()})
        got = w.auto_seed(now=now)
        self.assertFalse(got["seeded"])
        self.assertIn("backoff", got["reason"])
        later = now + timedelta(minutes=21)
        self.assertTrue(w.auto_seed(now=later)["seeded"])

    def test_force_ignores_backoff_and_env(self):
        os.environ["OLLAMA_WORKER_SEED"] = "0"
        w.save_seed_state({"fails": 9, "next_at": (datetime.now() + timedelta(hours=5)).isoformat()})
        got = w.auto_seed(force=True)
        self.assertTrue(got["seeded"])


class BackoffTest(Base):
    def test_cooldown_grows_and_is_capped(self):
        self.assertEqual(w._cooldown_minutes(3), w.SEED_COOLDOWN_MIN)
        self.assertEqual(w._cooldown_minutes(4), w.SEED_COOLDOWN_MIN * 2)
        self.assertEqual(w._cooldown_minutes(5), w.SEED_COOLDOWN_MIN * 4)
        self.assertEqual(w._cooldown_minutes(20), w.SEED_COOLDOWN_MAX_MIN)

    def test_failures_set_next_at_and_success_clears(self):
        now = datetime.now()
        for _ in range(2):
            st = w.note_outcome(True, now=now)
        self.assertEqual(st["fails"], 2)
        self.assertEqual(st.get("next_at", ""), "")          # 한도 미만이면 쉬지 않는다

        st = w.note_outcome(True, now=now)
        self.assertEqual(st["fails"], 3)
        self.assertTrue(w._seed_cooling(st, now))
        due = datetime.fromisoformat(st["next_at"])
        self.assertLessEqual(due, now + timedelta(minutes=w.SEED_COOLDOWN_MIN))

        st = w.note_outcome(False, now=now)
        self.assertEqual(st["fails"], 0)
        self.assertEqual(st["next_at"], "")
        self.assertFalse(w._seed_cooling(st, now))

    def test_watch_wait(self):
        self.assertEqual(w._watch_wait(60, 0, False), 60)
        self.assertEqual(w._watch_wait(60, 0, True), 15)      # 일을 만들었으면 짧게
        self.assertEqual(w._watch_wait(60, 1, True), 120)     # 실패가 있으면 두 배
        self.assertEqual(w._watch_wait(60, 3, True), 480)
        self.assertEqual(w._watch_wait(3600, 5, False), 1800)  # 상한 30분


# ---------------------------------------------------------------------------
# ⑤ ollama_out 상한
# ---------------------------------------------------------------------------

class PruneTest(Base):
    def test_old_files_are_removed(self):
        for i in range(8):
            p = w.output_dir() / ("f%02d.json" % i)
            p.write_text("{}", encoding="utf-8")
            os.utime(p, (1000 + i, 1000 + i))
        removed = w.prune_output(limit=3)
        self.assertEqual(removed, 5)
        left = sorted(p.name for p in w.output_dir().iterdir())
        self.assertEqual(left, ["f05.json", "f06.json", "f07.json"])   # 최신 3개만 남는다

    def test_under_limit_is_noop(self):
        (w.output_dir() / "a.json").write_text("{}", encoding="utf-8")
        self.assertEqual(w.prune_output(limit=10), 0)


# ---------------------------------------------------------------------------
# ⑥ watch — 자율 순환 · backoff · 코드 재시작
# ---------------------------------------------------------------------------

class WatchSeedTest(Base):
    def test_once_seeds_and_runs_one_job(self):
        with mock.patch.object(w, "run_job", return_value={"kind": "draft-quiz", "questions": [1, 2]}):
            self.assertEqual(w.watch(once=True, seed=True), 0)
        jobs = w.load_jobs()
        self.assertEqual(len(jobs), 1)
        self.assertEqual(jobs[0]["status"], "done")
        self.assertEqual(jobs[0]["source"], "auto")
        self.assertEqual(w.load_seed_state()["cursor"], 1)

    def test_seed_off_leaves_queue_empty(self):
        with mock.patch.object(w, "run_job", return_value={"kind": "summarize"}):
            self.assertEqual(w.watch(once=True, seed=False, pull_interval=0), 0)
        self.assertEqual(w.load_jobs(), [])

    def test_failure_then_backoff_sleeps_longer(self):
        slept = []

        def fake_run_queue(*_a, **_kw):
            return {"ran": [{"id": "1", "cmd": "draft-quiz", "status": "error", "note": "boom"}],
                    "done": 0, "failed": 1, "pending": 0, "revived": 0}

        def fake_sleep(sec):
            slept.append(sec)
            if len(slept) >= 3:
                raise KeyboardInterrupt

        with mock.patch.object(w, "run_queue", side_effect=fake_run_queue):
            with self.assertRaises(KeyboardInterrupt):
                w.watch(interval=10, seed=False, pull_interval=0, sleep=fake_sleep)
        self.assertEqual(slept, [20, 40, 80])                 # 실패가 쌓일수록 두 배
        self.assertEqual(w.load_seed_state()["fails"], 3)

    def test_reload_called_when_code_changed(self):
        calls = []

        def reload():
            calls.append("reload")
            raise KeyboardInterrupt

        with mock.patch.object(w, "run_job", return_value={"kind": "summarize"}):
            with self.assertRaises(KeyboardInterrupt):
                w.watch(seed=False, pull_interval=1,
                        pull_fn=lambda: {"ok": True, "changed": True, "out": "abc1234"},
                        reload=reload, clock=_clock(0, 5), sleep=lambda _s: None)
        self.assertEqual(calls, ["reload"])

    def test_no_reload_when_unchanged(self):
        calls = []
        ticks = _clock(0, 5)

        def fake_sleep(_sec):
            raise KeyboardInterrupt

        with mock.patch.object(w, "run_job", return_value={"kind": "summarize"}):
            with self.assertRaises(KeyboardInterrupt):
                w.watch(seed=False, pull_interval=1,
                        pull_fn=lambda: {"ok": True, "changed": False, "out": "이미 최신"},
                        reload=lambda: calls.append("reload"), clock=ticks, sleep=fake_sleep)
        self.assertEqual(calls, [])

    def test_failed_pull_does_not_stop_watch(self):
        slept = []

        def fake_sleep(sec):
            slept.append(sec)
            raise KeyboardInterrupt

        with mock.patch.object(w, "run_job", return_value={"kind": "summarize"}):
            with self.assertRaises(KeyboardInterrupt):
                w.watch(seed=False, pull_interval=1, pull_fn=lambda: (_ for _ in ()).throw(OSError("no git")),
                        clock=_clock(0, 5), sleep=fake_sleep)
        self.assertEqual(slept, [60])                          # git이 없어도 계속 돈다


class GitPullTest(Base):
    def test_reports_change(self):
        class Res:
            def __init__(self, out, code=0):
                self.stdout, self.stderr, self.returncode = out, "", code

        heads = iter(["aaa", "bbb"])
        with mock.patch.object(w.subprocess, "run",
                               side_effect=lambda *a, **k: Res(next(heads) if "rev-parse" in a[0] else "up to date")):
            res = w.git_pull()
        self.assertTrue(res["ok"])
        self.assertTrue(res["changed"])

    def test_no_change_when_head_is_same(self):
        class Res:
            def __init__(self, out, code=0):
                self.stdout, self.stderr, self.returncode = out, "", code

        with mock.patch.object(w.subprocess, "run",
                               side_effect=lambda *a, **k: Res("aaa" if "rev-parse" in a[0] else "")):
            res = w.git_pull()
        self.assertFalse(res["changed"])

    def test_git_missing_is_not_fatal(self):
        with mock.patch.object(w.subprocess, "run", side_effect=OSError("git 없음")):
            res = w.git_pull()
        self.assertFalse(res["ok"])
        self.assertFalse(res["changed"])
        self.assertIn("git 없음", res["out"])


# ---------------------------------------------------------------------------
# ⑦ status · CLI
# ---------------------------------------------------------------------------

class StatusSeedTest(Base):
    def test_status_shows_seed_state(self):
        w.auto_seed()
        with mock.patch.object(w.router, "ollama_status",
                               return_value={"up": True, "model": "qwen2.5:7b", "base": "http://127.0.0.1:11434"}):
            st = w.status()
            line = w.status_line(st)
        self.assertTrue(st["seed"]["on"])
        self.assertEqual(st["seed"]["seeded"], 1)
        self.assertEqual(st["seed"]["phase"], "audit")     # 다음 단계
        self.assertIn("자율 순환", line)
        self.assertIn("만든 일 1", line)


class CliExtTest(Base):
    def test_seed_command(self):
        self.assertEqual(w.main(["seed"]), 0)
        self.assertEqual(w.pending_count(), 1)
        self.assertEqual(w.load_jobs()[0]["source"], "auto")

    def test_seed_command_twice_stays_under_cap(self):
        self.assertEqual(w.main(["seed", "--count", "2"]), 0)
        self.assertEqual(len(w.load_jobs()), 2)

    def test_audit_command(self):
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", '{"findings": []}')):
            self.assertEqual(w.main(["audit-copy", "--path", "index.html"]), 0)
        self.assertEqual(len(self.out_files(".md")), 1)

    def test_audit_without_target_fails(self):
        self.assertEqual(w.main(["audit-copy"]), 1)

    def test_promo_command(self):
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", '{"variants":[{"body":"b"}]}')):
            self.assertEqual(w.main(["draft-promo", "--service", "01-orbit-merge", "--audience", "kr"]), 0)
        self.assertEqual(len(self.out_files(".json")), 1)

    def test_enqueue_accepts_new_commands(self):
        self.assertEqual(w.main(["enqueue", "--cmd", "audit-copy", "--arg", "url=https://a/"]), 0)
        self.assertEqual(w.main(["enqueue", "--cmd", "draft-promo", "--arg", "service=studyquest"]), 0)
        self.assertEqual(w.pending_count(), 2)

    def test_watch_accepts_no_seed_flag(self):
        parser = w.build_parser()
        args = parser.parse_args(["watch", "--no-seed", "--pull", "0"])
        self.assertTrue(args.no_seed)
        self.assertEqual(args.pull, 0)


if __name__ == "__main__":
    unittest.main()
