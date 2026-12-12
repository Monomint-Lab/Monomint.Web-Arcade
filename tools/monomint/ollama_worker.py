"""올라마 보조 워커 — 맥미니 로컬 Ollama로 소소한 반복 작업만 처리하는 가벼운 에이전트.

수박이(`autoloop.py`)는 클라우드 무료 API 전담이고, 이 워커는 로컬에서 아래 세 가지만 돈다.
결과는 전부 `ollama_out/`에 JSON·마크다운으로 남겨 꼬망·쪼꼬가 검수한다(자동 발행 없음).

    ① check-links  URL·사이트맵의 HTTP 상태(404·5xx·연결 실패) 점검 → 마크다운·JSON 리포트
    ② summarize    긴 텍스트·자막 → 3~5줄 핵심 요약
    ③ draft-quiz   StudyQuest용 4지선다·OX 퀴즈 초안 JSON(정답·해설 포함, 검수 필요)

명령
    python3 -m tools.monomint.ollama_worker check-links --sitemap https://monomint-lab.github.io/Monomint.Web-Arcade/sitemap.xml
    python3 -m tools.monomint.ollama_worker check-links --url https://… --url https://…
    python3 -m tools.monomint.ollama_worker summarize --file notes.txt --name 회의록
    python3 -m tools.monomint.ollama_worker summarize --text "긴 글…"
    python3 -m tools.monomint.ollama_worker draft-quiz --topic "분수의 기초" --lecture lec_frac_basics --count 5
    python3 -m tools.monomint.ollama_worker enqueue --cmd draft-quiz --arg topic="분수의 기초" --arg count=5
    python3 -m tools.monomint.ollama_worker run        # 큐(ollama_jobs.json)를 한 번에 비운다
    python3 -m tools.monomint.ollama_worker watch      # launchd용 — 큐를 계속 돈다(STOP 파일이면 멈춘다)
    python3 -m tools.monomint.ollama_worker status

`--json`을 붙이면 기계가 읽을 JSON 한 덩어리만 출력한다.

설정(환경변수 또는 `~/.config/monomint/.env` — 앞의 환경변수가 이긴다)
    OLLAMA_BASE_URL            서버 주소(기본 http://127.0.0.1:11434) — router가 읽는다
    OLLAMA_MODEL               모델 이름(비우면 설치된 모델 중 자동 선택) — router가 읽는다
    OLLAMA_WORKER_OUT          결과 폴더(기본 tools/monomint/ollama_out, .gitignore)
    OLLAMA_WORKER_JOBS         큐 파일(기본 tools/monomint/ollama_jobs.json)
    OLLAMA_WORKER_INTERVAL     watch 주기(초, 기본 60)
    OLLAMA_WORKER_MAX_TOKENS   요약·퀴즈에 쓸 최대 토큰(기본 1024)
    OLLAMA_WORKER_HTTP_TIMEOUT 링크 점검 한 건의 초(기본 10)

이 워커는 **클라우드로 넘어가지 않는다.** 올라마가 없거나 응답이 비면 그 작업은 `error`로
남기고 끝낸다 — 수박이의 클라우드 무료 한도를 쓰지 않고, 실패가 조용히 섞이지도 않는다.
Python 3.9에서도 import되도록 PEP 604 타입은 런타임에 평가하지 않는다.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from tools.monomint import router

HERE = Path(__file__).resolve().parent
OUT_DIR = HERE / "ollama_out"
JOBS_FILE = HERE / "ollama_jobs.json"
STOP_FILE = HERE / "STOP"

USER_AGENT = "monomint-ollama-worker/1.0"
MAX_JOBS = 200                 # 큐 파일이 무한히 자라지 않게
RUNNING_STALE = 1800           # 30분 넘게 running인 작업은 죽은 실행으로 보고 다시 대기시킨다
MAX_SUMMARY_CHARS = 6000       # 로컬 모델에 넣을 본문 상한(속도·램 보호)
MAX_QUESTIONS = 10
JSON_HINT = ("\n\n반드시 다른 설명 없이 JSON 하나만 출력해. "
             "코드펜스(```)와 머리말·꼬리말은 붙이지 마.")


class WorkerError(RuntimeError):
    """이 워커가 작업을 끝내지 못한 이유(올라마 없음·응답 형식 오류 등)."""


# ---------------------------------------------------------------------------
# 설정
# ---------------------------------------------------------------------------

def _setting(name: str, default: str = "") -> str:
    """환경변수 우선, 없으면 .env, 없으면 default. 앞뒤 공백은 버린다."""
    val = os.environ.get(name)
    if not val or not str(val).strip():
        try:
            val = router.load_env().get(name, "")
        except Exception:
            val = ""
    val = str(val or "").strip()
    return val or default


def _int_setting(name: str, default: int, low: int = 1, high: int = 100000) -> int:
    try:
        val = int(str(_setting(name, "")).strip())
    except (TypeError, ValueError):
        return default
    return val if low <= val <= high else default


def output_dir() -> Path:
    raw = _setting("OLLAMA_WORKER_OUT", "")
    path = Path(raw) if raw else OUT_DIR
    path.mkdir(parents=True, exist_ok=True)
    return path


def queue_path() -> Path:
    raw = _setting("OLLAMA_WORKER_JOBS", "")
    return Path(raw) if raw else JOBS_FILE


def _now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _stamp() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def _token_limit() -> int:
    return _int_setting("OLLAMA_WORKER_MAX_TOKENS", 1024, low=64, high=8192)


def _slug(text: str, fallback: str = "job") -> str:
    """파일 이름에 쓸 짧은 조각. 한글·영문·숫자만 남긴다."""
    body = re.sub(r"[^0-9A-Za-z가-힣_-]+", "-", str(text or "")).strip("-")
    return (body[:40] or fallback)


# ---------------------------------------------------------------------------
# 로컬 모델 호출 — 클라우드 폴백 없음
# ---------------------------------------------------------------------------

def ask_local(prompt: str, max_tokens: int = 1024, temperature: float = 0.2) -> Tuple[str, str]:
    """올라마에 한 번 묻는다 → (모델, 본문). 실패는 WorkerError. 클라우드로 가지 않는다."""
    model = router.ollama_model(force=True)
    if not model:
        raise WorkerError("Ollama 서버·모델 없음 (%s)" % router.ollama_base_url())
    try:
        text = router._call_model(router.OLLAMA_ID, model, "", prompt, max_tokens, temperature)
    except Exception as e:  # 연결 거부·타임아웃·HTTP 오류 전부 여기로
        raise WorkerError("Ollama 호출 실패: %s" % e)
    text = str(text or "").strip()
    if not text:
        raise WorkerError("Ollama 빈 응답")
    if router._has_repetition_loop(text):
        raise WorkerError("Ollama 반복 루프 응답")
    return model, text


# ---------------------------------------------------------------------------
# ① 링크 점검
# ---------------------------------------------------------------------------

LOC_RE = re.compile(r"<loc>\s*([^<\s]+)\s*</loc>", re.I)


def check_url(url: str, timeout: Optional[float] = None) -> Dict[str, Any]:
    """URL 하나의 HTTP 상태. HEAD가 막히면(405·501) GET으로 다시 본다."""
    url = str(url or "").strip()
    if not url:
        return {"url": url, "status": 0, "ok": False, "error": "빈 URL"}
    timeout = float(timeout or _int_setting("OLLAMA_WORKER_HTTP_TIMEOUT", 10, low=1, high=120))
    last = ""
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                code = int(getattr(resp, "status", 0) or 0)
            return {"url": url, "status": code, "ok": 200 <= code < 400, "error": ""}
        except urllib.error.HTTPError as e:
            code = int(getattr(e, "code", 0) or 0)
            if method == "HEAD" and code in (405, 501):
                continue
            return {"url": url, "status": code, "ok": 200 <= code < 400,
                    "error": str(e)[:200]}
        except Exception as e:
            last = str(e)[:200]
            if method == "HEAD":
                continue          # HEAD 거부·연결 문제는 GET으로 한 번 더
            return {"url": url, "status": 0, "ok": False, "error": last or "응답 없음"}
    return {"url": url, "status": 0, "ok": False, "error": last or "응답 없음"}


def sitemap_urls(sitemap_url: str, timeout: Optional[float] = None,
                 max_sitemaps: int = 5) -> List[str]:
    """사이트맵의 <loc>을 모은다. 사이트맵 인덱스면 하위 사이트맵까지 한 단계 더 본다."""
    timeout = float(timeout or _int_setting("OLLAMA_WORKER_HTTP_TIMEOUT", 10, low=1, high=120))
    pending = [str(sitemap_url or "").strip()]
    seen, urls = set(), []
    while pending and len(seen) < max_sitemaps:
        current = pending.pop(0)
        if not current or current in seen:
            continue
        seen.add(current)
        try:
            req = urllib.request.Request(current, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = resp.read().decode("utf-8", "replace")
        except Exception as e:
            raise WorkerError("사이트맵을 못 읽었다: %s (%s)" % (current, e))
        locs = LOC_RE.findall(body)
        if "<sitemapindex" in body.lower():
            pending.extend(x for x in locs if x.lower().split("?")[0].endswith((".xml", ".xml.gz")))
            continue
        for loc in locs:
            if loc not in urls:
                urls.append(loc)
    return urls


def _links_markdown(rep: Dict[str, Any]) -> str:
    lines = ["# 링크 점검 — %s" % rep.get("at", ""), "",
             "- 점검 %d개 · 정상 %d · 문제 %d" % (rep.get("total", 0), rep.get("ok", 0),
                                                len(rep.get("bad") or []))]
    if rep.get("sitemap"):
        lines.append("- 사이트맵: %s" % rep["sitemap"])
    lines.append("")
    bad = rep.get("bad") or []
    if bad:
        lines += ["## 문제", "", "| 상태 | URL | 비고 |", "| --- | --- | --- |"]
        for r in bad:
            note = str(r.get("error") or "").replace("|", "\\|")[:120]
            lines.append("| %s | %s | %s |" % (r.get("status") or "연결 실패", r.get("url"), note))
    else:
        lines.append("문제 없음 — 404·5xx·연결 실패 0건.")
    for err in rep.get("errors") or []:
        lines.append("- [주의] %s" % err)
    return "\n".join(lines).rstrip() + "\n"


def check_links(urls: Optional[List[str]] = None, sitemap: str = "",
                write: bool = True) -> Dict[str, Any]:
    """URL 목록(또는 사이트맵)을 점검하고 리포트를 만든다. 모델을 부르지 않는다."""
    targets = [str(u).strip() for u in (urls or []) if str(u).strip()]
    errors: List[str] = []
    if sitemap:
        try:
            targets += sitemap_urls(sitemap)
        except WorkerError as e:
            errors.append(str(e))
    # 순서를 지키며 중복만 제거한다.
    targets = list(dict.fromkeys(t for t in targets if t))
    if not targets:
        raise WorkerError("점검할 URL이 없다(--url 또는 --sitemap).")
    results = [check_url(u) for u in targets]
    bad = [r for r in results if not r["ok"]]
    rep: Dict[str, Any] = {
        "kind": "check-links", "at": _now_iso(), "sitemap": sitemap or "",
        "total": len(results), "ok": len(results) - len(bad), "bad": bad,
        "results": results, "errors": errors,
    }
    if write:
        rep["files"] = _save("check-links-%s" % _stamp(), rep, _links_markdown(rep))
    return rep


# ---------------------------------------------------------------------------
# ② 요약
# ---------------------------------------------------------------------------

TRANSCRIPT_TIME = re.compile(r"^\s*(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)+", re.M)


def _clean_text(text: str, limit: int = MAX_SUMMARY_CHARS) -> str:
    """자막 타임스탬프와 빈 줄을 걷어내고 길이를 자른다(로컬 모델 보호)."""
    body = str(text or "").replace("\r\n", "\n").replace("\r", "\n")
    body = TRANSCRIPT_TIME.sub("", body)
    body = re.sub(r"\n{3,}", "\n\n", body).strip()
    return body[:limit]


def summarize(text: str, name: str = "", write: bool = True) -> Dict[str, Any]:
    """긴 글·자막을 3~5줄로 요약한다. 요약은 올라마가 한다."""
    body = _clean_text(text)
    if not body:
        raise WorkerError("요약할 텍스트가 비었다.")
    prompt = (
        "다음 글을 한국어로 3~5줄로 요약해라.\n"
        "규칙: 한 줄에 한 사실만, 각 줄은 '- '로 시작, 숫자·고유명사는 원문 그대로, "
        "추측·감상·인사말 금지, 원문에 없는 내용 금지.\n\n"
        "본문:\n%s" % body
    )
    model, raw = ask_local(prompt, max_tokens=_token_limit(), temperature=0.2)
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    summary = "\n".join(lines[:5])
    rep: Dict[str, Any] = {"kind": "summarize", "at": _now_iso(), "model": model,
                           "name": name or "", "chars": len(body), "summary": summary}
    if write:
        md = "# 요약 — %s\n\n- 만든 곳: Ollama %s · %s\n- 원문 %d자\n\n%s\n" % (
            name or "(이름 없음)", model, rep["at"], len(body), summary)
        rep["files"] = _save("summarize-%s-%s" % (_slug(name, "text"), _stamp()), rep, md)
    return rep


# ---------------------------------------------------------------------------
# ③ 퀴즈 초안 (StudyQuest 형식)
# ---------------------------------------------------------------------------

OX_OPTIONS = ["O", "X"]

QUIZ_PROMPT = """너는 StudyQuest(초·중등 학습 앱)의 퀴즈 출제 보조다. 아래 주제로 4지선다와 OX 문항을 만들어라.

주제: {topic}
강의 id: {lecture}
문항 수: {count}개 (4지선다는 최소 절반, 나머지는 OX)

출력은 아래 모양의 JSON 하나만:
{{"questions": [
  {{"type": "choice", "prompt": "질문 한 문장", "options": ["보기1", "보기2", "보기3", "보기4"], "answerIndex": 0, "explain": "왜 정답인지 한 문장", "rewatchAtSec": 0}},
  {{"type": "ox", "prompt": "참/거짓으로 답할 문장", "options": ["O", "X"], "answerIndex": 0, "explain": "한 문장", "rewatchAtSec": 0}}
]}}

조건: 문제는 한 문장, 보기는 짧고 서로 겹치지 않게, 정답은 하나, answerIndex는 0부터 시작,
explain은 초등학생이 읽을 수 있는 쉬운 말, 같은 내용 반복 금지.
{body}"""


def _parse_json(text: str) -> Any:
    """모델 응답에서 JSON만 꺼낸다(코드펜스·머리말 허용)."""
    raw = str(text or "").strip()
    if not raw:
        raise ValueError("빈 응답")
    fence = re.search(r"```(?:json)?\s*(.+?)```", raw, re.S)
    if fence:
        raw = fence.group(1).strip()
    starts = [i for i in (raw.find("{"), raw.find("[")) if i >= 0]
    if starts and min(starts) > 0:
        raw = raw[min(starts):]
    try:
        return json.loads(raw)
    except ValueError:
        end = max(raw.rfind("}"), raw.rfind("]"))
        if end > 0:
            return json.loads(raw[:end + 1])
        raise


def _answer_index(item: Dict[str, Any], options: List[str]) -> int:
    for key in ("answerIndex", "answer_index", "answerindex", "answer"):
        if key not in item:
            continue
        val = item[key]
        if isinstance(val, bool):
            return 0 if val else 1
        if isinstance(val, int):
            return val if 0 <= val < len(options) else -1
        if isinstance(val, str):
            s = val.strip()
            if s.isdigit():
                idx = int(s)
                return idx if 0 <= idx < len(options) else -1
            if s in options:
                return options.index(s)
            up = s.upper()
            if up in ("O", "TRUE", "T", "맞다", "맞음", "참"):
                return 0
            if up in ("X", "FALSE", "F", "틀리다", "틀림", "거짓"):
                return 1
    return -1


def _int(value: Any, default: int = 0) -> int:
    try:
        val = int(str(value).strip())
    except (TypeError, ValueError):
        return default
    return val if val >= 0 else default


def normalize_questions(data: Any, limit: int = 5) -> List[Dict[str, Any]]:
    """모델이 준 JSON을 StudyQuest `QuizQuestion` 모양으로 다듬는다. 못 읽은 문항은 버린다."""
    items = data.get("questions") if isinstance(data, dict) else data
    if not isinstance(items, list):
        return []
    out: List[Dict[str, Any]] = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        prompt = str(raw.get("prompt") or raw.get("question") or raw.get("q") or "").strip()
        if not prompt:
            continue
        options = raw.get("options") if isinstance(raw.get("options"), list) else raw.get("choices")
        options = [str(o).strip() for o in (options or []) if str(o).strip()][:5]
        kind = str(raw.get("type") or raw.get("kind") or "").strip().lower()
        if kind in ("ox", "o/x", "truefalse", "true_false", "true-false") or not options:
            options = list(OX_OPTIONS)
        if len(options) < 2:
            options = list(OX_OPTIONS)
        idx = _answer_index(raw, options)
        if idx < 0:
            continue
        out.append({
            "id": "",
            "type": "ox" if options == OX_OPTIONS else "choice",
            "prompt": prompt,
            "options": options,
            "answerIndex": idx,
            "explain": str(raw.get("explain") or raw.get("explanation") or "").strip(),
            "rewatchAtSec": _int(raw.get("rewatchAtSec") or raw.get("rewatch_at_sec"), 0),
        })
        if len(out) >= limit:
            break
    return out


def _quiz_markdown(rep: Dict[str, Any]) -> str:
    lines = ["# 퀴즈 초안 — %s" % (rep.get("topic") or "(주제 없음)"), "",
             "- 만든 곳: Ollama %s · %s" % (rep.get("model", ""), rep.get("at", "")),
             "- 강의 id: %s" % (rep.get("lectureId") or "-"),
             "- 문항 %d개 · 검수 필요(정답·해설·보기 확인)" % len(rep.get("questions") or [])]
    if rep.get("missing"):
        lines.append("- [주의] 모델이 준 문항 중 %d개는 형식이 맞지 않아 뺐다." % rep["missing"])
    lines.append("")
    for i, q in enumerate(rep.get("questions") or [], 1):
        lines.append("## %d. %s" % (i, q["prompt"]))
        for j, opt in enumerate(q["options"]):
            mark = " (정답)" if j == q["answerIndex"] else ""
            lines.append("- %d) %s%s" % (j + 1, opt, mark))
        if q.get("explain"):
            lines.append("- 해설: %s" % q["explain"])
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def draft_quiz(topic: str = "", body: str = "", lecture: str = "", count: int = 5,
               write: bool = True) -> Dict[str, Any]:
    """주제·본문으로 StudyQuest용 퀴즈 초안을 만든다(발행 없음 — 검수용 파일만)."""
    count = max(1, min(_int(count, 5), MAX_QUESTIONS))
    topic = str(topic or "").strip()
    body = _clean_text(body)
    if not topic and not body:
        raise WorkerError("주제가 없다(--topic 또는 --body).")
    prompt = QUIZ_PROMPT.format(topic=topic or "(본문 참고)", lecture=lecture or "-",
                                count=count,
                                body=("본문:\n%s\n" % body) if body else "") + JSON_HINT
    model, raw = ask_local(prompt, max_tokens=max(_token_limit(), 900), temperature=0.4)
    stamp = _stamp()

    def _save_raw(reason: str) -> None:
        try:
            (output_dir() / ("draft-quiz-%s.raw.txt" % stamp)).write_text(
                "reason: %s\n\n%s\n" % (reason, raw), encoding="utf-8")
        except OSError:
            pass

    try:
        data = _parse_json(raw)
    except ValueError as e:
        _save_raw("JSON 아님: %s" % e)
        raise WorkerError("퀴즈 JSON이 아니다(원문은 ollama_out에 남김): %s" % e)
    questions = normalize_questions(data, limit=count)
    if not questions:
        _save_raw("문항 0개(형식 불일치)")
        raise WorkerError("퀴즈 문항을 하나도 읽지 못했다(원문은 ollama_out에 남김).")
    prefix = _slug(lecture or topic or "draft", "draft")[:24]
    for i, q in enumerate(questions, 1):
        q["id"] = "q_%s_%d" % (prefix, i)
    rep: Dict[str, Any] = {
        "kind": "draft-quiz", "at": _now_iso(), "model": model, "topic": topic,
        "lectureId": lecture or "", "count": len(questions), "missing": max(0, count - len(questions)),
        "questions": questions,
    }
    if write:
        rep["files"] = _save("draft-quiz-%s-%s" % (_slug(lecture or topic, "draft"), stamp),
                             rep, _quiz_markdown(rep))
    return rep


# ---------------------------------------------------------------------------
# 저장
# ---------------------------------------------------------------------------

def _save(name: str, payload: Dict[str, Any], markdown: str = "") -> Dict[str, str]:
    folder = output_dir()
    js = folder / (name + ".json")
    js.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    files = {"json": str(js)}
    if markdown:
        md = folder / (name + ".md")
        md.write_text(markdown, encoding="utf-8")
        files["md"] = str(md)
    return files


# ---------------------------------------------------------------------------
# 큐 (ollama_jobs.json)
# ---------------------------------------------------------------------------

def load_jobs(path: Optional[Path] = None) -> List[Dict[str, Any]]:
    p = Path(path) if path else queue_path()
    if not p.exists():
        return []
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [j for j in raw if isinstance(j, dict)] if isinstance(raw, list) else []


def save_jobs(jobs: List[Dict[str, Any]], path: Optional[Path] = None) -> Path:
    p = Path(path) if path else queue_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(jobs[-MAX_JOBS:], ensure_ascii=False, indent=2), encoding="utf-8")
    return p


def enqueue(cmd: str, args: Optional[Dict[str, Any]] = None,
            path: Optional[Path] = None) -> Dict[str, Any]:
    """큐에 작업 하나를 넣는다(꼬망·쪼꼬가 쓰는 입구). 같은 내용이 대기 중이면 다시 넣지 않는다."""
    cmd = str(cmd or "").strip()
    if cmd not in RUNNERS:
        raise WorkerError("알 수 없는 작업: %s (가능: %s)" % (cmd, ", ".join(sorted(RUNNERS))))
    args = dict(args or {})
    jobs = load_jobs(path)
    for job in jobs:
        if job.get("status") == "pending" and job.get("cmd") == cmd and job.get("args") == args:
            return job
    item = {"id": "%s-%04d" % (datetime.now().strftime("%Y%m%d%H%M%S"), len(jobs) % 10000),
            "cmd": cmd, "args": args, "status": "pending", "created": _now_iso(),
            "result": ""}
    jobs.append(item)
    save_jobs(jobs, path)
    return item


def run_job(cmd: str, args: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """작업 하나를 실제로 돈다(모델·네트워크 호출은 여기서만)."""
    args = dict(args or {})
    if cmd == "check-links":
        urls = args.get("urls")
        if not isinstance(urls, list):
            urls = [args["url"]] if args.get("url") else []
        return check_links([str(u) for u in urls], str(args.get("sitemap") or ""))
    if cmd == "summarize":
        text = str(args.get("text") or "")
        if not text and args.get("file"):
            text = Path(str(args["file"])).read_text(encoding="utf-8", errors="replace")
        return summarize(text, str(args.get("name") or ""))
    if cmd == "draft-quiz":
        body = str(args.get("body") or "")
        if not body and args.get("body_file"):
            body = Path(str(args["body_file"])).read_text(encoding="utf-8", errors="replace")
        return draft_quiz(str(args.get("topic") or ""), body,
                          str(args.get("lecture") or ""), _int(args.get("count"), 5))
    raise WorkerError("알 수 없는 작업: %s" % cmd)


RUNNERS = ("check-links", "summarize", "draft-quiz")


def pending_count(jobs: Optional[List[Dict[str, Any]]] = None) -> int:
    return sum(1 for j in (jobs if jobs is not None else load_jobs()) if j.get("status") == "pending")


def _stale_running(job: Dict[str, Any]) -> bool:
    """죽은 실행(running인 채로 오래된 작업)인지. 시작 시각을 못 읽으면 죽은 것으로 본다."""
    try:
        started = datetime.fromisoformat(str(job.get("started") or ""))
    except (TypeError, ValueError):
        return True
    return (datetime.now() - started).total_seconds() > RUNNING_STALE


def run_queue(limit: int = 0, path: Optional[Path] = None) -> Dict[str, Any]:
    """큐의 pending을 차례로 실행하고 상태를 파일에 남긴다(중간에 죽어도 남은 것부터 다시)."""
    jobs = load_jobs(path)
    revived = 0
    for job in jobs:
        if job.get("status") == "running" and _stale_running(job):
            job["status"] = "pending"
            job["note"] = "죽은 실행 복구"
            revived += 1
    if revived:
        save_jobs(jobs, path)
    ran: List[Dict[str, Any]] = []
    for job in jobs:
        if job.get("status") != "pending":
            continue
        job["status"] = "running"
        job["started"] = _now_iso()
        save_jobs(jobs, path)
        try:
            rep = run_job(str(job.get("cmd") or ""), job.get("args") or {})
            job["status"] = "done"
            job["result"] = str((rep.get("files") or {}).get("md")
                                or (rep.get("files") or {}).get("json") or "")
            job["note"] = _job_note(rep)
        except Exception as e:
            job["status"] = "error"
            job["error"] = str(e)[:300]
            job["note"] = ""
        job["finished"] = _now_iso()
        save_jobs(jobs, path)
        ran.append({"id": job.get("id"), "cmd": job.get("cmd"), "status": job["status"],
                    "note": job.get("note") or job.get("error") or ""})
        if limit and len(ran) >= limit:
            break
    return {"ran": ran, "done": sum(1 for r in ran if r["status"] == "done"),
            "failed": sum(1 for r in ran if r["status"] == "error"),
            "pending": pending_count(jobs), "revived": revived}


def _job_note(rep: Dict[str, Any]) -> str:
    kind = rep.get("kind")
    if kind == "check-links":
        return "점검 %d · 문제 %d" % (rep.get("total", 0), len(rep.get("bad") or []))
    if kind == "summarize":
        return "요약 %d자" % len(str(rep.get("summary") or ""))
    if kind == "draft-quiz":
        return "퀴즈 %d문항" % len(rep.get("questions") or [])
    return ""


def watch(interval: int = 0, once: bool = False, path: Optional[Path] = None,
          stop_file: Optional[Path] = None, sleep=time.sleep) -> int:
    """큐를 계속 돈다. launchd용 — STOP 파일이 생기면 쉬는 사이에 끝난다."""
    wait = interval or _int_setting("OLLAMA_WORKER_INTERVAL", 60, low=5, high=3600)
    stop = Path(stop_file) if stop_file else STOP_FILE
    while True:
        try:
            rep = run_queue(path=path)
            if rep["ran"] or rep.get("revived"):
                print("[올라마 워커] 처리 %d건(성공 %d · 실패 %d · 남음 %d)" % (
                    len(rep["ran"]), rep["done"], rep["failed"], rep["pending"]), flush=True)
        except Exception as e:
            print("[올라마 워커] 큐 처리 실패: %s" % e, flush=True)
        if once:
            return 0
        if stop.exists():
            print("[올라마 워커] STOP 파일 — 멈춘다", flush=True)
            return 0
        sleep(wait)


# ---------------------------------------------------------------------------
# 상태
# ---------------------------------------------------------------------------

def status() -> Dict[str, Any]:
    o = router.ollama_status(force=True)
    jobs = load_jobs()
    counts = {"pending": 0, "running": 0, "done": 0, "error": 0}
    for job in jobs:
        st = str(job.get("status") or "")
        if st in counts:
            counts[st] += 1
    return {"ollama": {"up": bool(o["up"]), "model": o["model"], "base": o["base"]},
            "jobs": counts, "queue": str(queue_path()), "out": str(output_dir())}


def status_line(st: Optional[Dict[str, Any]] = None) -> str:
    st = status() if st is None else st
    o = st["ollama"]
    if not o["up"]:
        model = "서버 없음 (%s)" % o["base"]
    elif not o["model"]:
        model = "모델 없음 — ollama pull <모델>"
    else:
        model = o["model"]
    j = st["jobs"]
    return "올라마 워커: %s · 큐 대기 %d · 완료 %d · 실패 %d · 결과 %s" % (
        model, j["pending"], j["done"], j["error"], st["out"])


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="ollama_worker",
        description="올라마 보조 워커 — 링크 점검·요약·퀴즈 초안(클라우드 폴백 없음)")
    sub = p.add_subparsers(dest="action")

    c = sub.add_parser("check-links", help="URL·사이트맵 HTTP 상태 점검")
    c.add_argument("--url", action="append", default=[], help="점검할 URL(여러 번 가능)")
    c.add_argument("--sitemap", default="", help="사이트맵 URL(하위 사이트맵까지)")
    c.add_argument("--json", action="store_true", dest="as_json")

    s = sub.add_parser("summarize", help="긴 글·자막 3~5줄 요약")
    s.add_argument("--file", default="", help="읽을 텍스트 파일")
    s.add_argument("--text", default="", help="요약할 글(짧을 때)")
    s.add_argument("--name", default="", help="결과 파일에 붙일 이름")
    s.add_argument("--json", action="store_true", dest="as_json")

    q = sub.add_parser("draft-quiz", help="StudyQuest용 퀴즈 초안 JSON")
    q.add_argument("--topic", default="", help="주제")
    q.add_argument("--body", default="", help="참고 본문(짧을 때)")
    q.add_argument("--body-file", default="", help="참고 본문 파일")
    q.add_argument("--lecture", default="", help="강의 id(예: lec_frac_basics)")
    q.add_argument("--count", type=int, default=5, help="문항 수(1~10)")
    q.add_argument("--json", action="store_true", dest="as_json")

    e = sub.add_parser("enqueue", help="큐에 작업 넣기")
    e.add_argument("--cmd", required=True, choices=list(RUNNERS))
    e.add_argument("--arg", action="append", default=[], help="key=value(여러 번 가능)")

    r = sub.add_parser("run", help="큐를 한 번에 비운다")
    r.add_argument("--limit", type=int, default=0, help="최대 처리 건수(0=전부)")
    r.add_argument("--json", action="store_true", dest="as_json")

    w = sub.add_parser("watch", help="launchd용 — 큐를 계속 돈다")
    w.add_argument("--interval", type=int, default=0, help="주기(초, 기본 60)")
    w.add_argument("--once", action="store_true", help="한 바퀴만 돌고 끝낸다")

    sub.add_parser("status", help="올라마 상태·큐 요약")
    return p


def _parse_args(pairs: List[str]) -> Dict[str, Any]:
    """`--arg key=value`들을 dict로. count처럼 숫자는 int로 바꾼다."""
    out: Dict[str, Any] = {}
    for pair in pairs or []:
        key, sep, val = str(pair).partition("=")
        key = key.strip()
        if not sep or not key:
            raise WorkerError("--arg는 key=value 모양이어야 한다: %s" % pair)
        val = val.strip()
        out[key] = int(val) if val.isdigit() else val
    return out


def main(argv: Optional[List[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    if not args.action:
        build_parser().print_help()
        return 2
    try:
        if args.action == "check-links":
            rep = check_links(args.url, args.sitemap)
            if args.as_json:
                print(json.dumps(rep, ensure_ascii=False, indent=2))
            else:
                print("링크 점검: %d개 · 정상 %d · 문제 %d" % (rep["total"], rep["ok"], len(rep["bad"])))
                for r in rep["bad"]:
                    print("- %s %s" % (r["status"] or "연결 실패", r["url"]))
                print("리포트: %s" % rep["files"]["md"])
            return 0
        if args.action == "summarize":
            text = args.text or (Path(args.file).read_text(encoding="utf-8", errors="replace")
                                 if args.file else "")
            rep = summarize(text, args.name)
            print(json.dumps(rep, ensure_ascii=False, indent=2) if args.as_json else rep["summary"])
            if not args.as_json:
                print("\n저장: %s" % rep["files"]["md"])
            return 0
        if args.action == "draft-quiz":
            body = args.body or (Path(args.body_file).read_text(encoding="utf-8", errors="replace")
                                 if args.body_file else "")
            rep = draft_quiz(args.topic, body, args.lecture, args.count)
            if args.as_json:
                print(json.dumps(rep, ensure_ascii=False, indent=2))
            else:
                print("퀴즈 초안 %d문항 (%s) → %s" % (
                    len(rep["questions"]), rep["model"], rep["files"]["md"]))
                print("정답·해설은 검수 후에 쓰세요(자동 발행 없음).")
            return 0
        if args.action == "enqueue":
            item = enqueue(args.cmd, _parse_args(args.arg))
            print("큐에 넣음: %s %s (%s)" % (item["cmd"], item["args"], item["id"]))
            return 0
        if args.action == "run":
            rep = run_queue(limit=max(0, args.limit))
            print(json.dumps(rep, ensure_ascii=False, indent=2) if args.as_json
                  else "큐 처리: %d건(성공 %d · 실패 %d · 남음 %d)" % (
                      len(rep["ran"]), rep["done"], rep["failed"], rep["pending"]))
            return 0 if not rep["failed"] else 1
        if args.action == "watch":
            return watch(interval=args.interval, once=args.once)
        if args.action == "status":
            print(status_line())
            return 0
    except WorkerError as e:
        print("[올라마 워커] %s" % e, file=sys.stderr, flush=True)
        return 1
    except Exception as e:
        print("[올라마 워커] 예상치 못한 오류: %s" % e, file=sys.stderr, flush=True)
        return 1
    return 2


if __name__ == "__main__":
    sys.exit(main())
