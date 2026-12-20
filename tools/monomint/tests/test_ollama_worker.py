"""올라마 보조 워커 테스트 — 모의 Ollama 응답·모의 HTTP만 쓴다(네트워크·모델·키 없음).

    python3 -m unittest tools.monomint.tests.test_ollama_worker -v

보는 것: ① 링크 점검(HEAD→GET 폴백·404·5xx·연결 실패·사이트맵 인덱스)
② 요약(3~5줄·자막 타임스탬프 제거·저장) ③ 퀴즈 초안(JSON 정규화·StudyQuest 모양·검수 파일)
④ 클라우드 폴백 없음(올라마 없음·반복 루프 = 실패) ⑤ 큐(pending→done/error)·watch·CLI.
"""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

from tools.monomint import ollama_worker as w

ENV_KEYS = ("OLLAMA_WORKER_OUT", "OLLAMA_WORKER_JOBS", "OLLAMA_WORKER_INTERVAL",
            "OLLAMA_WORKER_MAX_TOKENS", "OLLAMA_WORKER_HTTP_TIMEOUT")


class FakeResp:
    def __init__(self, status=200, body=b""):
        self.status = status
        self._body = body

    def read(self):
        return self._body

    def getcode(self):
        return self.status

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="ollama-worker-"))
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
            os.environ.pop(k, None)          # 테스트가 남긴 값은 지운다(다른 테스트로 새지 않게)
            if v is not None:
                os.environ[k] = v
        shutil.rmtree(self.tmp, ignore_errors=True)

    def out_files(self, suffix):
        return sorted(p for p in w.output_dir().iterdir() if p.name.endswith(suffix))


# ---------------------------------------------------------------------------
# JSON 파싱 · 정규화
# ---------------------------------------------------------------------------

class ParseJsonTest(unittest.TestCase):
    def test_fence_and_leading_text(self):
        self.assertEqual(w._parse_json('```json\n{"a": 1}\n```'), {"a": 1})
        self.assertEqual(w._parse_json('설명입니다.\n{"a": 2}'), {"a": 2})
        self.assertEqual(w._parse_json('[{"q": 1}]'), [{"q": 1}])

    def test_truncated_tail_is_salvaged(self):
        self.assertEqual(w._parse_json('{"questions": []}\n\n이상입니다'), {"questions": []})

    def test_empty_raises(self):
        with self.assertRaises(ValueError):
            w._parse_json("   ")


class NormalizeTest(unittest.TestCase):
    def test_choice_and_ox(self):
        data = {"questions": [
            {"type": "choice", "prompt": "1/4와 같은 분수는?", "options": ["1/8", "2/8", "4/1", "2/4"],
             "answerIndex": 1, "explain": "1/4 = 2/8", "rewatchAtSec": 40},
            {"type": "ox", "prompt": "분모는 전체를 몇 개로 나눴는지 나타낸다.", "answer": True},
        ]}
        qs = w.normalize_questions(data, limit=5)
        self.assertEqual(len(qs), 2)
        self.assertEqual(qs[0]["type"], "choice")
        self.assertEqual(qs[0]["answerIndex"], 1)
        self.assertEqual(qs[0]["rewatchAtSec"], 40)
        self.assertEqual(qs[1]["type"], "ox")
        self.assertEqual(qs[1]["options"], ["O", "X"])
        self.assertEqual(qs[1]["answerIndex"], 0)

    def test_answer_as_text_and_bare_list(self):
        qs = w.normalize_questions([
            {"question": "물은 몇 도에서 어나?", "choices": ["0도", "100도"], "answer": "100도"},
            {"prompt": "지구는 둥글다.", "answer": "X"},
        ], limit=5)
        self.assertEqual(qs[0]["answerIndex"], 1)
        self.assertEqual(qs[1]["answerIndex"], 1)
        self.assertEqual(qs[1]["options"], ["O", "X"])

    def test_items_without_answer_or_prompt_are_dropped(self):
        qs = w.normalize_questions({"questions": [
            {"prompt": "정답 없음", "options": ["a", "b"]},
            {"prompt": "", "answerIndex": 0},
            "not a dict",
        ]}, limit=5)
        self.assertEqual(qs, [])

    def test_limit_is_respected(self):
        data = {"questions": [{"prompt": "q%d" % i, "options": ["a", "b"], "answerIndex": 0}
                              for i in range(8)]}
        self.assertEqual(len(w.normalize_questions(data, limit=3)), 3)


# ---------------------------------------------------------------------------
# ① 링크 점검
# ---------------------------------------------------------------------------

class CheckUrlTest(unittest.TestCase):
    def test_ok(self):
        with mock.patch.object(w.urllib.request, "urlopen", return_value=FakeResp(200)):
            self.assertTrue(w.check_url("https://example.com")["ok"])

    def test_head_405_falls_back_to_get(self):
        methods = []

        def fake(req, timeout=None):
            methods.append(req.get_method())
            if req.get_method() == "HEAD":
                raise urllib.error.HTTPError(req.full_url, 405, "Method Not Allowed", {}, None)
            return FakeResp(200)

        with mock.patch.object(w.urllib.request, "urlopen", side_effect=fake):
            rep = w.check_url("https://example.com")
        self.assertTrue(rep["ok"])
        self.assertEqual(methods, ["HEAD", "GET"])

    def test_head_error_codes_fall_back_to_get(self):
        # 1220-136: HEAD만 404·403·5xx로 막는 정상 링크는 GET 200이면 정상
        for head_code in (404, 403, 500, 503):
            methods = []

            def fake(req, timeout=None):
                methods.append(req.get_method())
                if req.get_method() == "HEAD":
                    raise urllib.error.HTTPError(req.full_url, head_code, "HEAD blocked", {}, None)
                return FakeResp(200)

            with mock.patch.object(w.urllib.request, "urlopen", side_effect=fake):
                rep = w.check_url("https://example.com/%d" % head_code)
            self.assertTrue(rep["ok"], head_code)
            self.assertEqual((rep["status"], methods), (200, ["HEAD", "GET"]))

    def test_head_and_get_404_is_still_bad(self):
        def fake(req, timeout=None):
            raise urllib.error.HTTPError(req.full_url, 404, "Not Found", {}, None)

        with mock.patch.object(w.urllib.request, "urlopen", side_effect=fake):
            rep = w.check_url("https://example.com/gone")
        self.assertFalse(rep["ok"])
        self.assertEqual(rep["status"], 404)

    def test_404_and_500_are_bad(self):
        for code in (404, 500):
            with mock.patch.object(w.urllib.request, "urlopen",
                                   return_value=FakeResp(code)):
                rep = w.check_url("https://example.com/%d" % code)
            self.assertEqual(rep["status"], code)
            self.assertFalse(rep["ok"])

    def test_connection_error_is_bad_not_raised(self):
        with mock.patch.object(w.urllib.request, "urlopen",
                               side_effect=urllib.error.URLError("connection refused")):
            rep = w.check_url("https://example.com")
        self.assertFalse(rep["ok"])
        self.assertEqual(rep["status"], 0)
        self.assertIn("refused", rep["error"])

    def test_empty_url(self):
        self.assertFalse(w.check_url("")["ok"])


class SitemapTest(Base):
    def test_urlset(self):
        body = b'<?xml version="1.0"?><urlset><url><loc>https://a/1</loc></url><url><loc>https://a/2</loc></url></urlset>'
        with mock.patch.object(w.urllib.request, "urlopen", return_value=FakeResp(200, body)):
            self.assertEqual(w.sitemap_urls("https://a/sitemap.xml"), ["https://a/1", "https://a/2"])

    def test_sitemapindex_is_followed(self):
        index = b"<sitemapindex><sitemap><loc>https://a/s1.xml</loc></sitemap></sitemapindex>"
        child = b"<urlset><url><loc>https://a/page</loc></url></urlset>"

        def fake(req, timeout=None):
            return FakeResp(200, index if req.full_url.endswith("index.xml") else child)

        with mock.patch.object(w.urllib.request, "urlopen", side_effect=fake):
            self.assertEqual(w.sitemap_urls("https://a/index.xml"), ["https://a/page"])

    def test_unreadable_sitemap_raises(self):
        with mock.patch.object(w.urllib.request, "urlopen", side_effect=OSError("boom")):
            with self.assertRaises(w.WorkerError):
                w.sitemap_urls("https://a/sitemap.xml")


class CheckLinksTest(Base):
    def test_report_files_and_bad_list(self):
        def fake(req, timeout=None):
            code = 404 if req.full_url.endswith("/gone") else 200
            return FakeResp(code)

        with mock.patch.object(w.urllib.request, "urlopen", side_effect=fake):
            rep = w.check_links(["https://a/ok", "https://a/gone", "https://a/ok"])
        self.assertEqual(rep["total"], 2)                    # 중복 제거
        self.assertEqual(rep["ok"], 1)
        self.assertEqual([r["url"] for r in rep["bad"]], ["https://a/gone"])
        self.assertTrue(Path(rep["files"]["json"]).exists())
        md = Path(rep["files"]["md"]).read_text(encoding="utf-8")
        self.assertIn("https://a/gone", md)
        self.assertIn("점검 2개", md)

    def test_no_targets_raises(self):
        with self.assertRaises(w.WorkerError):
            w.check_links([])

    def test_sitemap_and_urls_merge(self):
        body = b"<urlset><url><loc>https://a/1</loc></url></urlset>"
        with mock.patch.object(w.urllib.request, "urlopen", return_value=FakeResp(200, body)):
            rep = w.check_links(["https://a/1"], "https://a/sitemap.xml")
        self.assertEqual(rep["total"], 1)                    # 사이트맵의 같은 URL은 한 번만
        self.assertEqual(rep["sitemap"], "https://a/sitemap.xml")


# ---------------------------------------------------------------------------
# ② 요약
# ---------------------------------------------------------------------------

class SummarizeTest(Base):
    def test_summary_is_saved_and_trimmed_to_five_lines(self):
        answer = "1줄\n2줄\n3줄\n4줄\n5줄\n6줄은 버린다"
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", answer

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.summarize("[00:12] 첫 번째 사실입니다.\n00:30 둘째 줄입니다.", "회의록")
        self.assertEqual(len(rep["summary"].splitlines()), 5)
        self.assertIn("첫 번째 사실입니다", prompts[0])       # 본문은 프롬프트에 실린다
        self.assertNotIn("00:12", prompts[0])                # 자막 타임스탬프는 걷어낸다
        md = Path(rep["files"]["md"]).read_text(encoding="utf-8")
        self.assertIn("회의록", md)
        self.assertIn("1줄", md)

    def test_empty_text_raises(self):
        with self.assertRaises(w.WorkerError):
            w.summarize("   \n\n")

    def test_long_text_is_capped(self):
        self.assertLessEqual(len(w._clean_text("가" * 20000)), w.MAX_SUMMARY_CHARS)


# ---------------------------------------------------------------------------
# ③ 퀴즈 초안
# ---------------------------------------------------------------------------

QUIZ_JSON = """```json
{"questions": [
 {"type": "choice", "prompt": "1/4과 같은 분수는?", "options": ["1/8", "2/8", "4/1", "2/4"],
  "answerIndex": 1, "explain": "1/4 = 2/8", "rewatchAtSec": 40},
 {"type": "ox", "prompt": "분모는 전체를 몇 개로 나눴는지 나타낸다.", "options": ["O", "X"],
  "answerIndex": 0, "explain": "분모가 전체 조각 수"}
]}
```"""


class DraftQuizTest(Base):
    def test_quiz_is_normalized_to_studyquest_shape(self):
        prompts = []

        def fake_ask(prompt, max_tokens=1024, temperature=0.2):
            prompts.append(prompt)
            return "qwen2.5:7b", QUIZ_JSON

        with mock.patch.object(w, "ask_local", side_effect=fake_ask):
            rep = w.draft_quiz("분수의 기초", lecture="lec_frac_basics", count=5)
        self.assertEqual(len(rep["questions"]), 2)
        self.assertEqual(rep["missing"], 3)
        self.assertEqual(rep["questions"][0]["id"], "q_lec_frac_basics_1")
        self.assertEqual(rep["questions"][1]["type"], "ox")
        for key in ("id", "prompt", "options", "answerIndex", "explain", "rewatchAtSec"):
            self.assertIn(key, rep["questions"][0])
        self.assertIn("lec_frac_basics", prompts[0])
        self.assertIn("JSON", prompts[0])
        data = json.loads(Path(rep["files"]["json"]).read_text(encoding="utf-8"))
        self.assertEqual(data["lectureId"], "lec_frac_basics")
        md = Path(rep["files"]["md"]).read_text(encoding="utf-8")
        self.assertIn("검수 필요", md)
        self.assertIn("(정답)", md)

    def test_non_json_answer_is_saved_for_review(self):
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", "죄송하지만 못 만들겠습니다.")):
            with self.assertRaises(w.WorkerError):
                w.draft_quiz("분수")
        self.assertEqual(len(self.out_files(".raw.txt")), 1)

    def test_questions_without_answers_raise(self):
        bad = json.dumps({"questions": [{"prompt": "정답 없음", "options": ["a", "b"]}]})
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", bad)):
            with self.assertRaises(w.WorkerError):
                w.draft_quiz("분수")

    def test_topic_required(self):
        with self.assertRaises(w.WorkerError):
            w.draft_quiz("", "")

    def test_count_is_clamped(self):
        many = json.dumps({"questions": [{"prompt": "q%d" % i, "options": ["a", "b"], "answerIndex": 0}
                                         for i in range(30)]})
        with mock.patch.object(w, "ask_local", return_value=("qwen2.5:7b", many)):
            rep = w.draft_quiz("주제", count=99)
        self.assertEqual(len(rep["questions"]), w.MAX_QUESTIONS)


# ---------------------------------------------------------------------------
# 로컬 호출 — 클라우드 폴백 없음
# ---------------------------------------------------------------------------

class AskLocalTest(Base):
    def test_no_model_raises(self):
        with mock.patch.object(w.router, "ollama_model", return_value=""):
            with self.assertRaises(w.WorkerError) as ctx:
                w.ask_local("질문")
        self.assertIn("Ollama", str(ctx.exception))

    def test_repetition_loop_is_failure(self):
        with mock.patch.object(w.router, "ollama_model", return_value="qwen2.5:7b"), \
                mock.patch.object(w.router, "_call_model",
                                  return_value="\n".join(["같은 문장을 다시 확인하겠습니다."] * 5)):
            with self.assertRaises(w.WorkerError) as ctx:
                w.ask_local("질문")
        self.assertIn("반복", str(ctx.exception))

    def test_empty_answer_is_failure(self):
        with mock.patch.object(w.router, "ollama_model", return_value="qwen2.5:7b"), \
                mock.patch.object(w.router, "_call_model", return_value="   "):
            with self.assertRaises(w.WorkerError):
                w.ask_local("질문")

    def test_cloud_is_never_called(self):
        called = []

        def fake_call(pid, model, *_a, **_kw):
            called.append(pid)
            return "로컬 답"

        with mock.patch.object(w.router, "ollama_model", return_value="qwen2.5:7b"), \
                mock.patch.object(w.router, "_call_model", side_effect=fake_call), \
                mock.patch.object(w.router, "load_env", return_value={"GROQ_API_KEY": "k"}):
            model, text = w.ask_local("질문")
        self.assertEqual(model, "qwen2.5:7b")
        self.assertEqual(text, "로컬 답")
        self.assertEqual(called, ["ollama"])


# ---------------------------------------------------------------------------
# 큐 · watch · 상태 · CLI
# ---------------------------------------------------------------------------

class QueueTest(Base):
    def test_enqueue_and_dedupe(self):
        item = w.enqueue("summarize", {"text": "안녕"})
        self.assertEqual(item["status"], "pending")
        again = w.enqueue("summarize", {"text": "안녕"})
        self.assertEqual(item["id"], again["id"])
        self.assertEqual(len(w.load_jobs()), 1)
        self.assertEqual(w.pending_count(), 1)

    def test_unknown_job_is_rejected(self):
        with self.assertRaises(w.WorkerError):
            w.enqueue("delete-everything")

    def test_run_queue_marks_done_and_error(self):
        w.enqueue("check-links", {"urls": ["https://a/1"]})
        w.enqueue("summarize", {"text": "본문"})

        def fake_run(cmd, args=None):
            if cmd == "summarize":
                raise w.WorkerError("Ollama 서버·모델 없음")
            return {"kind": "check-links", "total": 1, "bad": [], "files": {"md": "/tmp/r.md"}}

        with mock.patch.object(w, "run_job", side_effect=fake_run):
            rep = w.run_queue()
        self.assertEqual(len(rep["ran"]), 2)
        self.assertEqual(rep["done"], 1)
        self.assertEqual(rep["failed"], 1)
        self.assertEqual(rep["pending"], 0)
        jobs = w.load_jobs()
        self.assertEqual([j["status"] for j in jobs], ["done", "error"])
        self.assertIn("점검 1", jobs[0]["note"])
        self.assertIn("Ollama", jobs[1]["error"])
        self.assertEqual(jobs[0]["result"], "/tmp/r.md")

    def test_run_queue_limit(self):
        for i in range(3):
            w.enqueue("summarize", {"text": "본문 %d" % i})
        with mock.patch.object(w, "run_job", return_value={"kind": "summarize", "summary": "요약"}):
            rep = w.run_queue(limit=2)
        self.assertEqual(len(rep["ran"]), 2)
        self.assertEqual(rep["pending"], 1)

    def test_jobs_file_is_trimmed(self):
        jobs = [{"id": str(i), "status": "done"} for i in range(w.MAX_JOBS + 20)]
        w.save_jobs(jobs)
        self.assertEqual(len(w.load_jobs()), w.MAX_JOBS)

    def test_broken_queue_file_reads_empty(self):
        w.JOBS_FILE.write_text("{not json", encoding="utf-8")
        self.assertEqual(w.load_jobs(), [])

    def test_stale_running_job_is_retried(self):
        w.save_jobs([{"id": "1", "cmd": "summarize", "args": {"text": "본문"},
                      "status": "running", "started": "2020-01-01T00:00:00"}])
        with mock.patch.object(w, "run_job", return_value={"kind": "summarize", "summary": "요약"}):
            rep = w.run_queue()
        self.assertEqual(rep["revived"], 1)
        self.assertEqual(rep["done"], 1)
        self.assertEqual(w.load_jobs()[0]["status"], "done")


class WatchTest(Base):
    def test_once_returns_after_one_round(self):
        w.enqueue("summarize", {"text": "본문"})
        with mock.patch.object(w, "run_job", return_value={"kind": "summarize", "summary": "요약"}):
            self.assertEqual(w.watch(once=True), 0)
        self.assertEqual(w.load_jobs()[0]["status"], "done")

    def test_stop_file_ends_loop(self):
        w.STOP_FILE.write_text("", encoding="utf-8")
        slept = []
        with mock.patch.object(w, "run_job", return_value={"kind": "summarize", "summary": "요약"}):
            self.assertEqual(w.watch(interval=5, sleep=slept.append), 0)
        self.assertEqual(slept, [])                          # STOP이면 자지 않고 끝난다

    def test_failure_does_not_kill_watch(self):
        w.enqueue("summarize", {"text": "본문"})
        w.STOP_FILE.write_text("", encoding="utf-8")
        with mock.patch.object(w, "run_job", side_effect=RuntimeError("boom")):
            self.assertEqual(w.watch(once=False, sleep=lambda s: None), 0)
        self.assertEqual(w.load_jobs()[0]["status"], "error")


class StatusTest(Base):
    def test_status_line_counts_jobs(self):
        w.enqueue("summarize", {"text": "본문"})
        with mock.patch.object(w.router, "ollama_status",
                               return_value={"up": True, "model": "qwen2.5:7b",
                                             "base": "http://127.0.0.1:11434"}):
            line = w.status_line()
        self.assertIn("qwen2.5:7b", line)
        self.assertIn("대기 1", line)

    def test_status_without_server(self):
        with mock.patch.object(w.router, "ollama_status",
                               return_value={"up": False, "model": "", "base": "http://x"}):
            self.assertIn("서버 없음", w.status_line())


class MainTest(Base):
    def test_status_command(self):
        with mock.patch.object(w.router, "ollama_status",
                               return_value={"up": False, "model": "", "base": "http://x"}):
            self.assertEqual(w.main(["status"]), 0)

    def test_check_links_without_target_fails(self):
        self.assertEqual(w.main(["check-links"]), 1)

    def test_enqueue_command(self):
        self.assertEqual(w.main(["enqueue", "--cmd", "draft-quiz",
                                 "--arg", "topic=분수", "--arg", "count=3"]), 0)
        job = w.load_jobs()[0]
        self.assertEqual(job["cmd"], "draft-quiz")
        self.assertEqual(job["args"], {"topic": "분수", "count": 3})

    def test_bad_arg_pair_fails(self):
        self.assertEqual(w.main(["enqueue", "--cmd", "summarize", "--arg", "nope"]), 1)

    def test_draft_quiz_without_ollama_fails_cleanly(self):
        with mock.patch.object(w.router, "ollama_model", return_value=""):
            self.assertEqual(w.main(["draft-quiz", "--topic", "분수"]), 1)

    def test_no_subcommand_shows_help(self):
        self.assertEqual(w.main([]), 2)


if __name__ == "__main__":
    unittest.main()
