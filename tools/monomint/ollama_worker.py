"""올라마 보조 워커 — 맥미니 로컬 Ollama로 소소한 반복 작업만 처리하는 가벼운 에이전트.

수박이(`autoloop.py`)는 클라우드 무료 API 전담이고, 이 워커는 로컬에서 아래 다섯 가지만 돈다.
결과는 전부 `ollama_out/`에 JSON·마크다운으로 남겨 꼬망·쪼꼬가 검수한다(자동 발행 없음).

    ① check-links  URL·사이트맵의 HTTP 상태(404·5xx·연결 실패) 점검 → 마크다운·JSON 리포트
    ② summarize    긴 텍스트·자막 → 3~5줄 핵심 요약
    ③ draft-quiz   StudyQuest용 4지선다·OX 퀴즈 초안 JSON(정답·해설 포함, 검수 필요)
    ④ audit-copy   라이브 URL·저장소 HTML의 KO/EN 문구·SEO 메타·오탈자·어색한 번역 1차 감수
    ⑤ draft-promo  라이브 서비스 홍보 카피 변형 초안(해외 Reddit·Product Hunt / 국내 스레드·커뮤니티)

**자율 순환(auto_seed)** — `watch`는 큐가 비면 스스로 다음 일을 만든다(퀴즈 → 감수 → 홍보 →
링크 점검 순환). 같은 일을 되풀이하지 않는다(12-17 대표님 지시): 링크 점검은 사이트마다 하루 1번,
문구 감수는 저장소의 글이 마지막 감수 뒤 바뀐 페이지만, 퀴즈·홍보 초안은 아직 만든 적 없는 주제만
만들고, 다 했으면 쉰다. 성공한 일만 '했음'으로 적어 실패한 주제는 다음에 다시 한다. 대표님·담당이
넣은 일(`source`가 auto가 아닌 것)은 큐에서 늘 먼저 돈다. 만든 초안은 파일 상한 정리에서 지우지 않는다.
**하루 1번 20:30** — `watch`가 그날 수박이 매시간 점검(inbox.json의 `by: sitecheck`) 기록만 세어
5줄 요약 초안을 `ollama_out/sitecheck-digest-YYYYMMDD.md`에 남긴다(모델 없이 기록 숫자만). 켜고 끄기: `OLLAMA_WORKER_SEED=0`, 한 번만 `seed` 명령, 또는 `STOP` 파일.
연속 실패가 쌓이면 backoff(30분부터 두 배씩, 최대 6시간)로 쉬고, `ollama_out/`은 파일 수 상한
(`OLLAMA_WORKER_OUT_MAX`, 기본 400)으로 오래된 것부터 지운다. `OLLAMA_WORKER_PULL`(기본 600초)마다
`git pull --ff-only origin main`을 확인해 코드가 바뀌면 `os.execv`로 자기를 다시 띄운다(0이면 끔).

명령
    python3 -m tools.monomint.ollama_worker check-links --sitemap https://monomint-lab.github.io/Monomint.Web-Arcade/sitemap.xml
    python3 -m tools.monomint.ollama_worker check-links --url https://… --url https://…
    python3 -m tools.monomint.ollama_worker summarize --file notes.txt --name 회의록
    python3 -m tools.monomint.ollama_worker summarize --text "긴 글…"
    python3 -m tools.monomint.ollama_worker draft-quiz --topic "분수의 기초" --lecture lec_frac_basics --count 5
    python3 -m tools.monomint.ollama_worker audit-copy --url https://monomint-lab.github.io/Monomint.Web-Arcade/
    python3 -m tools.monomint.ollama_worker audit-copy --path apps/08-dodge-rush/index.html
    python3 -m tools.monomint.ollama_worker draft-promo --service 08-dodge-rush --audience kr
    python3 -m tools.monomint.ollama_worker enqueue --cmd draft-quiz --arg topic="분수의 기초" --arg count=5
    python3 -m tools.monomint.ollama_worker seed       # 자율 순환에서 다음 일 하나를 지금 만든다
    python3 -m tools.monomint.ollama_worker run        # 큐(ollama_jobs.json)를 한 번에 비운다
    python3 -m tools.monomint.ollama_worker watch      # launchd용 — 큐를 계속 돈다(STOP 파일이면 멈춘다)
    python3 -m tools.monomint.ollama_worker digest     # 오늘 수박이 점검 5줄 요약(초안)을 지금 만든다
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
    OLLAMA_WORKER_SEED         자율 순환(큐가 비면 스스로 다음 일 만들기) 켜기 — 기본 1, `0`이면 끔
    OLLAMA_WORKER_SEED_STATE   순환 커서 파일(기본 큐 파일 옆 `ollama_seed.json`)
    OLLAMA_WORKER_SEED_GAP     자율 순환으로 일을 만들었을 때 쉬는 초(기본 15)
    OLLAMA_WORKER_OUT_MAX      `ollama_out/`에 남길 파일 수 상한(기본 400)
    OLLAMA_WORKER_PULL         코드 변경 확인 주기(초, 기본 600, 0이면 끔) — 바뀌면 스스로 재시작

이 워커는 **클라우드로 넘어가지 않는다.** 올라마가 없거나 응답이 비면 그 작업은 `error`로
남기고 끝낸다 — 수박이의 클라우드 무료 한도를 쓰지 않고, 실패가 조용히 섞이지도 않는다.
Python 3.9에서도 import되도록 PEP 604 타입은 런타임에 평가하지 않는다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from html import unescape
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from tools.monomint import router

HERE = Path(__file__).resolve().parent
OUT_DIR = HERE / "ollama_out"
JOBS_FILE = HERE / "ollama_jobs.json"
STOP_FILE = HERE / "STOP"
INBOX_FILE = HERE / "inbox.json"   # 수박이 인박스 — 20:30 점검 요약이 읽기만 한다

USER_AGENT = "monomint-ollama-worker/1.0"
MAX_JOBS = 200                 # 큐 파일이 무한히 자라지 않게
RUNNING_STALE = 1800           # 30분 넘게 running인 작업은 죽은 실행으로 보고 다시 대기시킨다
MAX_SUMMARY_CHARS = 6000       # 로컬 모델에 넣을 본문 상한(속도·램 보호)
MAX_QUESTIONS = 10
MAX_AUDIT_CHARS = 3500         # 감수용 본문 발췌 상한(로컬 모델 속도·램 보호)
MAX_FINDINGS = 12
MAX_OUT_FILES = 400           # ollama_out/ 파일 수 상한(디스크 폭주 방지)
MAX_PENDING_JOBS = 3          # 자율 순환이 한꺼번에 쌓지 않는 대기 상한
SEED_FAIL_LIMIT = 3           # 자율 순환 연속 실패 한도 → backoff
SEED_COOLDOWN_MIN = 30        # backoff 첫 쉼(분)
SEED_COOLDOWN_MAX_MIN = 360   # backoff 최대 쉼(분)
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
    """URL 하나의 HTTP 상태. HEAD가 실패하면(오류 코드·연결 문제 모두) GET으로 한 번 더 본다 —
    HEAD만 404·403·5xx로 막는 정상 사이트(1220-136: support.google.com·cont.insure.or.kr)를 고장으로 잘못 세지 않게."""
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
            if method == "HEAD":
                continue          # HEAD 오류 코드는 GET 결과로 판정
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
# ④ 문구 감수 (audit-copy)
# ---------------------------------------------------------------------------

SITE_BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"
SITEMAP_URL = SITE_BASE + "sitemap.xml"

# 감수 대상 라이브 페이지 11개 — tools/qa.py의 PAGES와 같은 목록(포털 + 게임 5종 × 앱·가이드).
LIVE_PAGES: Tuple[Dict[str, str], ...] = (
    {"label": "portal", "file": "index.html", "url": SITE_BASE},
    {"label": "01-orbit-merge", "file": "apps/01-orbit-merge/index.html",
     "url": SITE_BASE + "apps/01-orbit-merge/"},
    {"label": "01-orbit-merge-guide", "file": "apps/01-orbit-merge/guide.html",
     "url": SITE_BASE + "apps/01-orbit-merge/guide.html"},
    {"label": "03-five-sec", "file": "apps/03-five-sec/index.html",
     "url": SITE_BASE + "apps/03-five-sec/"},
    {"label": "03-five-sec-guide", "file": "apps/03-five-sec/guide.html",
     "url": SITE_BASE + "apps/03-five-sec/guide.html"},
    {"label": "04-quick-decision", "file": "apps/04-quick-decision/index.html",
     "url": SITE_BASE + "apps/04-quick-decision/"},
    {"label": "04-quick-decision-guide", "file": "apps/04-quick-decision/guide.html",
     "url": SITE_BASE + "apps/04-quick-decision/guide.html"},
    {"label": "07-sequence-memory", "file": "apps/07-sequence-memory/index.html",
     "url": SITE_BASE + "apps/07-sequence-memory/"},
    {"label": "07-sequence-memory-guide", "file": "apps/07-sequence-memory/guide.html",
     "url": SITE_BASE + "apps/07-sequence-memory/guide.html"},
    {"label": "08-dodge-rush", "file": "apps/08-dodge-rush/index.html",
     "url": SITE_BASE + "apps/08-dodge-rush/"},
    {"label": "08-dodge-rush-guide", "file": "apps/08-dodge-rush/guide.html",
     "url": SITE_BASE + "apps/08-dodge-rush/guide.html"},
)

_SCRIPT_RE = re.compile(r"<(script|style|noscript|svg)\b[^>]*>.*?</\1\s*>", re.I | re.S)
_COMMENT_RE = re.compile(r"<!--.*?-->", re.S)
_TAG_RE = re.compile(r"<[^>]+>")
_TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title\s*>", re.I | re.S)
_HEAD_RE = re.compile(r"<h([1-3])\b[^>]*>(.*?)</h\1\s*>", re.I | re.S)
_META_RE = re.compile(r"<meta\b[^>]*>", re.I)
_HTML_RE = re.compile(r"<html\b[^>]*>", re.I)
_IMG_RE = re.compile(r"<img\b[^>]*>", re.I)
_CANON_RE = re.compile(r"<link\b[^>]*\brel=[\"']?canonical[\"']?[^>]*>", re.I)
_ATTR_RE = re.compile(r"([\w:.-]+)\s*=\s*(?:\"([^\"]*)\"|'([^']*)')")
_DATA_EN_RE = re.compile(r"\bdata-en\s*=\s*(?:\"([^\"]*)\"|'([^']*)')", re.I)
_BLOCK_RE = re.compile(r"</(?:p|div|li|h[1-6]|tr|section|article|header|footer|nav)\s*>|<br\s*/?>", re.I)

# 한국어·영어 페이지에서 자주 보이는 오탈자·번역투 후보(모델이 놓쳐도 잡는다).
_TYPOS: Tuple[Tuple[str, str], ...] = (
    ("recieve", "receive"), ("seperate", "separate"), ("occured", "occurred"),
    ("adress", "address"), ("teh ", "the "), ("langauge", "language"),
    ("sucessful", "successful"), ("enviroment", "environment"),
    ("neccessary", "necessary"), ("untill", "until"), ("wirting", "writing"),
    ("할수있다", "할 수 있다"), ("될수있다", "될 수 있다"), ("볼수있다", "볼 수 있다"),
    ("몇일", "며칠"), ("역활", "역할"), ("금새", "금세"), ("희안", "희한"),
    ("왠지모르게", "왠지 모르게"), ("가르키", "가리키"), ("오랫만", "오랜만"),
)


def repo_root() -> Path:
    """저장소 루트(이 파일 기준 두 단계 위)."""
    return HERE.parents[1]


def _attrs(tag: str) -> Dict[str, str]:
    """HTML 태그 하나의 속성을 dict로(따옴표 두 종류 모두)."""
    out: Dict[str, str] = {}
    for m in _ATTR_RE.finditer(str(tag or "")):
        key = m.group(1).strip().lower()
        val = m.group(2) if m.group(2) is not None else m.group(3)
        if key and key not in out:
            out[key] = unescape(str(val or "")).strip()
    return out


def _plain(html_fragment: str) -> str:
    """HTML 조각 → 글자만(태그·엔티티 제거)."""
    text = _TAG_RE.sub(" ", str(html_fragment or ""))
    return re.sub(r"\s+", " ", unescape(text)).strip()


def html_text(html: str, limit: int = MAX_AUDIT_CHARS) -> str:
    """페이지 본문 텍스트 — 스크립트·스타일·주석을 걷어내고 길이를 자른다(로컬 모델 보호)."""
    raw = _COMMENT_RE.sub(" ", str(html or ""))
    raw = _SCRIPT_RE.sub(" ", raw)
    raw = _BLOCK_RE.sub("\n", raw)
    text = unescape(_TAG_RE.sub(" ", raw))
    text = re.sub(r"[ \t\u00a0]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n", text).strip()
    return text[:limit]


def html_meta(html: str) -> Dict[str, Any]:
    """제목·메타 설명·OG·h1·alt·canonical 같은 페이지 머리 정보를 모은다(모델 없이)."""
    raw = str(html or "")
    title_m = _TITLE_RE.search(raw)
    metas: Dict[str, str] = {}
    for tag in _META_RE.findall(raw):
        attrs = _attrs(tag)
        key = (attrs.get("name") or attrs.get("property") or "").lower()
        if key and key not in metas and attrs.get("content"):
            metas[key] = attrs["content"]
    html_tag = _HTML_RE.search(raw)
    heads = []
    for level, inner in _HEAD_RE.findall(raw):
        text = _plain(inner)
        if text:
            heads.append((int(level), text))
    imgs = _IMG_RE.findall(raw)
    missing_alt = sum(1 for tag in imgs if not _attrs(tag).get("alt"))
    # 화면의 영어 문구(data-en)도 모아 두면 '어색한 번역'을 모델이 볼 수 있다.
    en: List[str] = []
    for m in _DATA_EN_RE.finditer(raw):
        text = unescape(m.group(1) if m.group(1) is not None else m.group(2)).strip()
        if text and text not in en:
            en.append(text)
    body = html_text(raw)
    return {
        "title": _plain(title_m.group(1)) if title_m else "",
        "description": metas.get("description", ""),
        "lang": (_attrs(html_tag.group(0)).get("lang") if html_tag else "") or "",
        "og": {k: v for k, v in metas.items() if k.startswith("og:")},
        "h1": [t for lvl, t in heads if lvl == 1],
        "headings": [t for _lvl, t in heads],
        "images": len(imgs),
        "img_missing_alt": missing_alt,
        "canonical": bool(_CANON_RE.search(raw)),
        "jsonld": "application/ld+json" in raw.lower(),
        "en_strings": en[:40],
        "text_chars": len(body),
    }


def rule_findings(meta: Dict[str, Any], text: str) -> List[Dict[str, str]]:
    """모델 없이 확정적으로 잡을 수 있는 SEO·접근성·오탈자 지적."""
    out: List[Dict[str, str]] = []

    def add(kind: str, where: str, issue: str, fix: str) -> None:
        out.append({"type": kind, "where": str(where or "")[:120],
                    "issue": issue, "fix": fix, "source": "rule"})

    title = str(meta.get("title") or "")
    desc = str(meta.get("description") or "")
    og = meta.get("og") or {}
    if not title:
        add("seo", "<title>", "페이지 제목이 없다", "검색결과에 쓸 제목 한 줄을 넣는다")
    elif len(title) < 10:
        add("seo", title, "제목이 %d자로 너무 짧다" % len(title), "핵심어를 넣어 20~45자로 늘린다")
    elif len(title) > 60:
        add("seo", title, "제목이 %d자로 길어 검색결과에서 잘린다" % len(title), "45자 안으로 줄인다")
    if not desc:
        add("seo", "meta description", "메타 설명이 없다", "한 문장 80~150자로 페이지 요약을 넣는다")
    elif not 40 <= len(desc) <= 170:
        add("seo", desc, "메타 설명이 %d자(권장 40~170자 밖)" % len(desc), "핵심 내용 한두 문장으로 맞춘다")
    if not meta.get("lang"):
        add("seo", "<html lang>", "언어 속성이 없다", "<html lang=\"ko\">처럼 넣는다")
    for key in ("og:title", "og:description", "og:image"):
        if not og.get(key):
            add("seo", key, "공유 카드 값이 없다", "%s를 넣어 링크 미리보기를 채운다" % key)
    h1 = meta.get("h1") or []
    if not h1:
        add("seo", "<h1>", "h1이 없다", "화면의 대표 제목을 h1으로 올린다")
    elif len(h1) > 1:
        add("seo", " / ".join(h1[:3]), "h1이 %d개다" % len(h1), "h1은 한 개만 두고 나머지는 h2로 내린다")
    if meta.get("img_missing_alt"):
        add("a11y", "<img>", "이미지 %d개에 alt가 없다" % int(meta["img_missing_alt"]),
            "뜻이 있는 이미지에 짧은 alt를 넣는다")
    if not meta.get("canonical"):
        add("seo", "rel=canonical", "canonical 링크가 없다", "정식 주소를 canonical로 밝힌다")
    if int(meta.get("text_chars") or 0) < 300:
        add("content", "본문", "본문이 %d자로 얇다" % int(meta.get("text_chars") or 0),
            "검색·심사에 도움이 될 설명을 300자 이상 보탠다")
    low = str(text or "").lower()
    for wrong, right in _TYPOS:
        pos = low.find(wrong.lower())
        if pos >= 0:
            around = str(text)[max(0, pos - 24):pos + len(wrong) + 24].replace("\n", " ")
            add("ko" if re.search(r"[가-힣]", wrong) else "en", around,
                "오탈자·띄어쓰기 후보 '%s'" % wrong, "'%s'로 고친다" % right)
    return out[:MAX_FINDINGS]


AUDIT_PROMPT = """너는 한국어·영어 웹페이지 문구 감수자다. 아래 페이지의 제목·메타·본문 발췌만 보고 문제를 찾아라.

페이지: {name}
제목: {title}
메타 설명: {desc}
본문 발췌:
{body}
{en}
찾을 것: ① 한국어 오탈자·맞춤법·띄어쓰기 ② 어색한 영어 번역·문법 ③ 제목·설명이 실제 내용과 어긋남 ④ 같은 말 반복·모호한 문장
규칙: 발췌에 실제로 있는 문구만 인용한다. 없는 내용은 지적하지 않는다. 최대 6건. 칭찬·총평·인사 금지.
출력은 이 모양의 JSON 하나:
{{"findings":[{{"type":"ko|en|seo|tone","where":"문제가 된 문구 그대로","issue":"무엇이 왜 문제인지 한 문장","fix":"고친 문장"}}]}}"""


def _normalize_findings(raw: Any, source: str = "model") -> List[Dict[str, str]]:
    """모델 JSON을 지적 목록으로 다듬는다. 못 읽은 항목은 버린다."""
    data = raw
    if isinstance(raw, str):
        try:
            data = _parse_json(raw)
        except ValueError:
            return []
    items = data.get("findings") if isinstance(data, dict) else data
    if not isinstance(items, list):
        return []
    out: List[Dict[str, str]] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        where = str(item.get("where") or item.get("quote") or "").strip()
        issue = str(item.get("issue") or item.get("problem") or "").strip()
        fix = str(item.get("fix") or item.get("suggestion") or "").strip()
        if not issue and not fix:
            continue
        out.append({"type": str(item.get("type") or "tone").strip().lower()[:12],
                    "where": where[:120], "issue": issue[:200], "fix": fix[:200],
                    "source": source})
        if len(out) >= MAX_FINDINGS:
            break
    return out


def fetch_html(url: str = "", path: str = "", timeout: Optional[float] = None) -> str:
    """라이브 URL이나 저장소 안 HTML 파일을 읽는다(외부 전송 없음 — 내려받기만)."""
    url = str(url or "").strip()
    path = str(path or "").strip()
    if url:
        timeout = float(timeout or _int_setting("OLLAMA_WORKER_HTTP_TIMEOUT", 10, low=1, high=120))
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read().decode("utf-8", "replace")
        except Exception as e:
            raise WorkerError("페이지를 못 읽었다: %s (%s)" % (url, e))
    if not path:
        raise WorkerError("감수할 페이지가 없다(--url 또는 --path).")
    file_path = Path(path)
    if not file_path.is_absolute():
        file_path = repo_root() / file_path
    try:
        return file_path.read_text(encoding="utf-8", errors="replace")
    except OSError as e:
        raise WorkerError("HTML 파일을 못 읽었다: %s (%s)" % (file_path, e))


_I18N_PAIR_RE = re.compile(r"['\"]?[\w.\-]+['\"]?\s*:\s*['\"]([^'\"]{2,160})['\"]")


def en_strings_from_js(text: str, limit: int = 40) -> List[str]:
    """앱의 `i18n.js`에서 영어 사전(`en: {…}`) 값만 뽑는다(어색한 번역 감수용)."""
    raw = str(text or "")
    hit = re.search(r"\ben\s*[:=]\s*\{", raw)
    if not hit:
        return []
    start = raw.find("{", hit.start())
    depth, end = 0, len(raw)
    for i in range(start, len(raw)):
        ch = raw[i]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i
                break
    out: List[str] = []
    for m in _I18N_PAIR_RE.finditer(raw[start:end]):
        val = m.group(1).strip()
        if not val or re.search(r"[가-힣]", val) or val in out:
            continue
        out.append(val)
        if len(out) >= limit:
            break
    return out


def sibling_english(path: str) -> List[str]:
    """감수 대상 HTML 옆의 `i18n.js`에서 영어 문구를 꺼낸다(없으면 빈 목록)."""
    rel = str(path or "").strip()
    if not rel:
        return []
    file_path = Path(rel)
    if not file_path.is_absolute():
        file_path = repo_root() / file_path
    js = file_path.parent / "i18n.js"
    try:
        return en_strings_from_js(js.read_text(encoding="utf-8", errors="replace"))
    except OSError:
        return []


def _audit_markdown(rep: Dict[str, Any]) -> str:
    findings = rep.get("findings") or []
    lines = ["# 문구·SEO 감수 — %s" % (rep.get("name") or rep.get("url") or rep.get("path") or ""),
             "",
             "- 만든 곳: Ollama %s · %s" % (rep.get("model") or "(모델 없음)", rep.get("at", "")),
             "- 대상: %s" % (rep.get("url") or rep.get("path") or "-"),
             "- 지적 %d건(규칙 %d · 모델 %d) · 검수 필요(그대로 반영 금지)" % (
                 len(findings), rep.get("rule_count", 0), rep.get("model_count", 0))]
    if rep.get("title"):
        lines.append("- 제목: %s" % rep["title"])
    if rep.get("text_chars"):
        lines.append("- 본문 %d자 감수" % int(rep["text_chars"]))
    if rep.get("en_chars"):
        lines.append("- 영어 문구 %d개 감수" % int(rep["en_chars"]))
    if rep.get("model_error"):
        lines.append("- [주의] 모델 감수 실패: %s" % rep["model_error"])
    lines.append("")
    if not findings:
        lines.append("모델 감수 실패 — 규칙 점검만 했다(지적 0건)." if rep.get("model_error")
                     else "지적 없음 — 규칙·모델 모두 문제를 찾지 못했다.")
    for i, f in enumerate(findings, 1):
        lines.append("## %d. [%s] %s" % (i, f.get("type", "tone"), f.get("issue") or "지적"))
        if f.get("where"):
            lines.append("- 문구: %s" % f["where"])
        if f.get("fix"):
            lines.append("- 고침: %s" % f["fix"])
        lines.append("- 출처: %s" % ("규칙" if f.get("source") == "rule" else "모델"))
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def audit_copy(url: str = "", path: str = "", name: str = "", html: Optional[str] = None,
               write: bool = True) -> Dict[str, Any]:
    """페이지 하나의 문구·SEO 메타를 1차 감수한다(발행 없음 — 검수용 파일만)."""
    label = str(name or path or url or "page").strip()
    raw = fetch_html(url, path) if html is None else str(html)
    meta = html_meta(raw)
    body = html_text(raw)
    if not body.strip():
        raise WorkerError("감수할 본문이 없다(스크립트로만 그리는 페이지일 수 있다).")
    rules = rule_findings(meta, body)
    en = list(meta.get("en_strings") or []) or sibling_english(path)
    en_block = ""
    if en:
        en_block = ("\n화면의 영어 문구 — 번역이 어색한지 보라:\n"
                    + "\n".join("- %s" % e for e in en[:25]) + "\n")
    prompt = AUDIT_PROMPT.format(name=label, title=meta.get("title") or "-",
                                 desc=meta.get("description") or "-", body=body,
                                 en=en_block) + JSON_HINT
    rep: Dict[str, Any] = {
        "kind": "audit-copy", "at": _now_iso(), "name": label, "url": url or "",
        "path": path or "", "title": meta.get("title") or "",
        "description": meta.get("description") or "", "text_chars": meta.get("text_chars", 0),
        "en_chars": len(en),
        "meta": {k: v for k, v in meta.items() if k not in ("headings", "en_strings")},
        "rule_count": len(rules), "model_count": 0, "findings": list(rules), "model": "",
    }
    try:
        model, answer = ask_local(prompt, max_tokens=max(_token_limit(), 900), temperature=0.2)
    except WorkerError as e:
        rep["model_error"] = str(e)[:300]
        if write:
            rep["files"] = _save("audit-copy-%s-%s" % (_slug(label, "page"), _stamp()),
                                 rep, _audit_markdown(rep))
        raise WorkerError("모델 감수 실패 — 규칙 지적 %d건은 %s에 남겼다: %s" % (
            len(rules), (rep.get("files") or {}).get("md") or "ollama_out", e))
    model_findings = _normalize_findings(answer, source="model")
    rep["model"] = model
    rep["model_count"] = len(model_findings)
    rep["findings"] = (rules + model_findings)[:MAX_FINDINGS]
    if write:
        rep["files"] = _save("audit-copy-%s-%s" % (_slug(label, "page"), _stamp()),
                             rep, _audit_markdown(rep))
    return rep


# ---------------------------------------------------------------------------
# ⑤ 홍보 카피 초안 (draft-promo)
# ---------------------------------------------------------------------------

# 라이브 서비스 — 게임 4종·도구 7종·StudyQuest(비공개 베타). 홍보 초안의 재료.
PROMO_SERVICES: Tuple[Dict[str, Any], ...] = (
    {"key": "01-orbit-merge", "name": "Orbit Merge", "kind": "game", "live": True,
     "url": SITE_BASE + "apps/01-orbit-merge/",
     "features": "숫자 타일을 합쳐 키우는 퍼즐, 하루 한 판 모드, 최고 점수 공유"},
    {"key": "03-five-sec", "name": "5초 감각 챌린지", "kind": "game", "live": True,
     "url": SITE_BASE + "apps/03-five-sec/",
     "features": "5초를 마음으로 세는 감각 게임, 20초 챌린지 모드, 기록 비교"},
    {"key": "07-sequence-memory", "name": "순서 기억", "kind": "game", "live": True,
     "url": SITE_BASE + "apps/07-sequence-memory/",
     "features": "켜진 순서를 기억해 누르는 기억 게임, 판이 3×3에서 5×5로 넓어짐"},
    {"key": "08-dodge-rush", "name": "Dodge Rush", "kind": "game", "live": True,
     "url": SITE_BASE + "apps/08-dodge-rush/",
     "features": "세 차선에서 장벽을 피하는 한 손 게임, 구슬·실드, 점점 빨라짐"},
    {"key": "04-quick-decision", "name": "1초 결정기", "kind": "tool", "live": True,
     "url": SITE_BASE + "apps/04-quick-decision/",
     "features": "고민될 때 1초 만에 하나를 골라 주는 동전 도구, 결과 복사"},
    {"key": "02-salary-2027", "name": "2026 vs 2027 월급 실수령 비교기", "kind": "tool", "live": True,
     "url": "https://monomint-lab.github.io/Monomint.Services/apps/02-salary-2027/",
     "features": "연봉·부양가족으로 2026년과 2027년 실수령액을 나란히 비교"},
    {"key": "05-prompt-builder", "name": "AI 프롬프트 조립기", "kind": "tool", "live": True,
     "url": "https://monomint-lab.github.io/Monomint.Services/apps/05-prompt-builder/",
     "features": "역할·맥락·형식을 골라 AI 프롬프트를 조립, 프리셋 저장"},
    {"key": "06-exam-maker", "name": "빈칸·객관식 시험지 만들기", "kind": "tool", "live": True,
     "url": "https://monomint-lab.github.io/Monomint.Services/apps/06-exam-maker/",
     "features": "지문을 넣으면 빈칸·객관식 시험지와 답안지를 만든다"},
    {"key": "leakfinder", "name": "LeakFinder", "kind": "tool", "live": True,
     "url": "https://monomint-lab.github.io/Monomint.Tools/",
     "features": "고정비·구독 누수 진단, 월·연 낭비액 리포트"},
    {"key": "clauseguard", "name": "ClauseGuard", "kind": "tool", "live": True,
     "url": "https://monomint-lab.github.io/Monomint.ReviewReply/",
     "features": "계약서 독소조항 안전 검토, 위험 조항 표시"},
    {"key": "clipbrief", "name": "ClipBrief", "kind": "tool", "live": True,
     "url": "https://monomint-lab.github.io/Monomint.ClipBrief/",
     "features": "회의 비용 타이머와 내 진짜 시급 계산, 공유 링크"},
    {"key": "studyquest", "name": "StudyQuest", "kind": "study", "live": False,
     "url": "",
     "features": "유튜브 무료 강의로 배우고 퀴즈를 통과하면 캐릭터가 자라는 초·중등 학습 PWA(비공개 베타)"},
)

PROMO_CHANNELS = {
    "global": (("reddit", "en"), ("producthunt", "en"), ("x", "en")),
    "kr": (("threads", "ko"), ("community", "ko"), ("x", "ko")),
}

PROMO_PROMPT = """너는 1인 개발자 Monomint-Lab의 홍보 문구 작성자다. 아래 서비스 소개 글 초안을 서로 다른 톤으로 {count}개 만들어라.

서비스: {name}
종류: {kind}
상태: {state}
주소: {url}
실제 기능: {features}
채널·언어: {channels}

규칙: ① 실제로 있는 기능만 쓴다(없는 기능·수치·가격 금지) ② 최상급·과장 금지(revolutionary, best, game-changing, 혁신적인 금지) ③ 만든 사람이 의견을 묻는 톤, 광고 티 금지 ④ 주소는 본문 끝에 한 번만 ⑤ Reddit·Product Hunt는 해시태그 없음, 스레드·X는 1~2개 ⑥ 해외 글 120~200단어, 한국어 글 300~500자 ⑦ 이모지 금지
출력은 이 모양의 JSON 하나:
{{"variants":[{{"channel":"reddit","lang":"en","title":"...","body":"...","hashtags":[]}}]}}"""


def _promo_service(key: str) -> Optional[Dict[str, Any]]:
    """카탈로그에서 서비스를 찾는다(키·이름·URL 일부 모두 허용)."""
    want = str(key or "").strip().lower()
    if not want:
        return None
    for svc in PROMO_SERVICES:
        if want in (str(svc["key"]).lower(), str(svc["name"]).lower()):
            return svc
    for svc in PROMO_SERVICES:
        if want in str(svc["key"]).lower() or want in str(svc["name"]).lower():
            return svc
    return None


def _normalize_variants(raw: Any, limit: int = 5) -> List[Dict[str, Any]]:
    """모델 JSON을 홍보 초안 목록으로 다듬는다."""
    data = raw
    if isinstance(raw, str):
        try:
            data = _parse_json(raw)
        except ValueError:
            return []
    items = data.get("variants") if isinstance(data, dict) else data
    if not isinstance(items, list):
        return []
    out: List[Dict[str, Any]] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        body = str(item.get("body") or item.get("text") or "").strip()
        title = str(item.get("title") or item.get("headline") or "").strip()
        if not body:
            continue
        tags = item.get("hashtags") if isinstance(item.get("hashtags"), list) else []
        out.append({"channel": str(item.get("channel") or "").strip().lower()[:20],
                    "lang": str(item.get("lang") or "").strip().lower()[:8],
                    "title": title[:200], "body": body[:3000],
                    "hashtags": [str(t).strip()[:40] for t in tags if str(t).strip()][:4]})
        if len(out) >= limit:
            break
    return out


def _promo_markdown(rep: Dict[str, Any]) -> str:
    variants = rep.get("variants") or []
    lines = ["# 홍보 초안 — %s" % (rep.get("service") or ""), "",
             "- 만든 곳: Ollama %s · %s" % (rep.get("model") or "", rep.get("at", "")),
             "- 주소: %s" % (rep.get("url") or "(없음)"),
             "- 대상: %s · 초안 %d개 · 복사해서 쓰기 전에 사실관계 확인" % (rep.get("audience", ""), len(variants))]
    if not rep.get("live", True):
        lines.append("- [주의] 아직 비공개 베타다 — '출시 예정·대기 명단'으로만 쓸 수 있다.")
    lines.append("")
    for i, v in enumerate(variants, 1):
        lines.append("## %d. %s (%s)" % (i, v.get("channel") or "-", v.get("lang") or "-"))
        if v.get("title"):
            lines.append("**%s**" % v["title"])
            lines.append("")
        lines.append(v.get("body") or "")
        if v.get("hashtags"):
            lines.append("")
            lines.append(" ".join("#%s" % t if not t.startswith("#") else t for t in v["hashtags"]))
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def draft_promo(service: str = "", url: str = "", audience: str = "global",
                channel: str = "", write: bool = True) -> Dict[str, Any]:
    """라이브 서비스의 홍보 카피 변형 초안을 만든다(발행 없음 — 검수용 파일만)."""
    key = str(service or "").strip()
    svc = _promo_service(key)
    name = str(svc.get("name") if svc else key).strip()
    if not name:
        raise WorkerError("홍보할 서비스가 없다(--service key 또는 이름).")
    live = bool(svc.get("live")) if svc else True
    features = str(svc.get("features") if svc else "").strip()
    target_url = str(url or (svc.get("url") if svc else "") or "").strip()
    aud = str(audience or "global").strip().lower()
    if aud not in PROMO_CHANNELS:
        aud = "global"
    wanted = [c for c in PROMO_CHANNELS[aud] if not channel or c[0] == str(channel).strip().lower()]
    if channel and not wanted:
        wanted = [(str(channel).strip().lower(), "ko" if aud == "kr" else "en")]
    prompt = PROMO_PROMPT.format(
        count=len(wanted), name=name, kind=(svc.get("kind") if svc else "service"),
        state=("공개" if live else "비공개 베타 — 출시 전"), url=(target_url or "(아직 없음)"),
        features=(features or "(카탈로그에 설명 없음 — 이름만 보고 쓰지 말고 일반적인 소개로)"),
        channels=", ".join("%s(%s)" % (c, l) for c, l in wanted)) + JSON_HINT
    model, answer = ask_local(prompt, max_tokens=max(_token_limit(), 1200), temperature=0.7)
    variants = _normalize_variants(answer)
    if not variants:
        try:
            (output_dir() / ("draft-promo-%s.raw.txt" % _stamp())).write_text(
                str(answer)[:4000], encoding="utf-8")
        except OSError:
            pass
        raise WorkerError("홍보 초안 JSON을 읽지 못했다(원문은 ollama_out에 남김).")
    for i, v in enumerate(variants):
        if not v["channel"] and i < len(wanted):
            v["channel"] = wanted[i][0]
        if not v["lang"] and i < len(wanted):
            v["lang"] = wanted[i][1]
    rep: Dict[str, Any] = {
        "kind": "draft-promo", "at": _now_iso(), "model": model, "service": name,
        "key": (svc.get("key") if svc else key), "url": target_url, "audience": aud,
        "live": live, "count": len(variants), "variants": variants,
    }
    if write:
        rep["files"] = _save("draft-promo-%s-%s-%s" % (_slug(name, "service"), aud, _stamp()),
                             rep, _promo_markdown(rep))
    return rep


# ---------------------------------------------------------------------------
# 자율 순환 (auto_seed) — 큐가 비면 스스로 다음 일을 만든다
# ---------------------------------------------------------------------------

SEED_STATE_NAME = "ollama_seed.json"
SEED_PHASES = ("quiz", "audit", "promo", "links")

# StudyQuest 단원별 퀴즈 재료 — 과목 5개 × 학년대 4. 돌면서 조금씩 새 단원을 만든다.
QUIZ_UNITS: Tuple[Dict[str, str], ...] = (
    {"subject": "수학", "grade": "초3–4", "topic": "분수의 뜻과 크기 비교",
     "lecture": "lec_frac_compare"},
    {"subject": "수학", "grade": "초5–6", "topic": "약분과 통분", "lecture": "lec_frac_reduce"},
    {"subject": "수학", "grade": "초6", "topic": "소수의 곱셈과 나눗셈", "lecture": "lec_decimal_ops"},
    {"subject": "수학", "grade": "중1–2", "topic": "정수와 유리수의 사칙연산", "lecture": "lec_integer_ops"},
    {"subject": "과학", "grade": "초3–4", "topic": "물질의 세 가지 상태",
     "lecture": "lec_matter_states"},
    {"subject": "과학", "grade": "초5–6", "topic": "용해와 용액", "lecture": "lec_solution"},
    {"subject": "과학", "grade": "초6–중1", "topic": "전기 회로와 직렬·병렬",
     "lecture": "lec_circuit_series"},
    {"subject": "과학", "grade": "중2–3", "topic": "빛의 굴절과 렌즈", "lecture": "lec_light_lens"},
    {"subject": "국어", "grade": "초3–4", "topic": "자주 틀리는 맞춤법", "lecture": "lec_spelling_basic"},
    {"subject": "국어", "grade": "초5–6", "topic": "낱말의 뜻과 문맥", "lecture": "lec_word_context"},
    {"subject": "국어", "grade": "초6–중1", "topic": "비유와 상징", "lecture": "lec_metaphor"},
    {"subject": "국어", "grade": "중2–3", "topic": "문장 성분과 호응", "lecture": "lec_sentence_parts"},
    {"subject": "영어", "grade": "초3–4", "topic": "be동사와 인사 표현", "lecture": "lec_be_verb"},
    {"subject": "영어", "grade": "초5–6", "topic": "현재진행형", "lecture": "lec_present_progressive"},
    {"subject": "영어", "grade": "초6–중1", "topic": "과거시제 규칙·불규칙", "lecture": "lec_past_tense"},
    {"subject": "영어", "grade": "중2–3", "topic": "관계대명사 who·which", "lecture": "lec_relative_pronoun"},
    {"subject": "사회", "grade": "초3–4", "topic": "우리 고장의 모습", "lecture": "lec_my_town"},
    {"subject": "사회", "grade": "초5–6", "topic": "인권과 헌법", "lecture": "lec_human_rights"},
    {"subject": "사회", "grade": "초6–중1", "topic": "지구촌 갈등과 평화", "lecture": "lec_global_peace"},
    {"subject": "사회", "grade": "중2–3", "topic": "시장 경제와 수요·공급", "lecture": "lec_market_econ"},
)


def seed_enabled() -> bool:
    """자율 순환 켜짐 여부(OLLAMA_WORKER_SEED, 기본 켜짐)."""
    raw = str(_setting("OLLAMA_WORKER_SEED", "1")).strip().lower()
    return raw not in ("0", "off", "false", "no", "n", "꺼짐", "아니오")


def seed_state_path() -> Path:
    raw = _setting("OLLAMA_WORKER_SEED_STATE", "")
    return Path(raw) if raw else queue_path().parent / SEED_STATE_NAME


def load_seed_state(path: Optional[Path] = None) -> Dict[str, Any]:
    p = Path(path) if path else seed_state_path()
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def save_seed_state(state: Dict[str, Any], path: Optional[Path] = None) -> Path:
    p = Path(path) if path else seed_state_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    return p


def _repo_file_hash(rel: str) -> str:
    """저장소 파일 내용의 짧은 해시(없으면 빈 문자열) — 감수할 페이지 글이 바뀌었는지 본다."""
    try:
        data = (repo_root() / rel).read_bytes()
    except OSError:
        return ""
    return hashlib.sha1(data).hexdigest()[:12]


def link_sitemaps() -> Tuple[str, ...]:
    """링크 점검 대상 사이트맵 — 수박이 매시간 점검(sitecheck)과 같은 7개 사이트."""
    try:
        from tools.monomint import sitecheck   # sitecheck가 이 모듈을 import하므로 여기서 늦게 부른다
        return tuple(sitecheck.SITEMAPS)
    except Exception:
        return (SITEMAP_URL,)


def _made(st: Dict[str, Any]) -> List[str]:
    made = st.get("made")
    return [str(x) for x in made] if isinstance(made, list) else []


def _seed_candidate(phase: str, st: Dict[str, Any], day: str) -> Optional[Tuple[str, Dict[str, Any]]]:
    """한 단계에서 아직 할 일이 있으면 (명령, 인자)를, 없으면 None을 돌려준다.

    - quiz·promo: 아직 초안을 만든 적 없는 주제만(만든 것은 다시 만들지 않는다).
    - audit: 저장소 파일 내용이 마지막 감수 때와 달라진 페이지만.
    - links: 사이트마다 하루 1번.
    """
    made = set(_made(st))
    counts = st.get("counts") if isinstance(st.get("counts"), dict) else {}
    if phase == "quiz":
        legacy = _int(counts.get("quiz"), 0)        # 이 규칙 전에 이미 만든 단원 수
        for i, unit in enumerate(QUIZ_UNITS):
            key = "quiz:%s" % unit["lecture"]
            if i < legacy or key in made:
                continue
            return "draft-quiz", {
                "topic": unit["topic"], "lecture": unit["lecture"], "count": 5,
                "body": "과목: %s, 학년: %s. 이 학년 수준에 맞춰 출제한다." % (unit["subject"], unit["grade"]),
                "seed_key": key}
        return None
    if phase == "promo":
        legacy = _int(counts.get("promo"), 0)
        n = len(PROMO_SERVICES)
        for i in range(2 * n):                       # 서비스마다 해외(global)·국내(kr) 한 번씩
            svc = PROMO_SERVICES[i % n]
            audience = "kr" if i >= n else "global"
            key = "promo:%s:%s" % (svc["key"], audience)
            if i < legacy or key in made:
                continue
            return "draft-promo", {"service": svc["key"], "audience": audience, "seed_key": key}
        return None
    if phase == "audit":
        seen = st.get("audit_seen") if isinstance(st.get("audit_seen"), dict) else {}
        for page in LIVE_PAGES:
            digest = _repo_file_hash(page["file"])
            if not digest or seen.get(page["label"]) == digest:
                continue
            return "audit-copy", {"url": page["url"], "path": page["file"], "name": page["label"],
                                  "seed_key": "audit:%s:%s" % (page["label"], digest)}
        return None
    links = st.get("links") if isinstance(st.get("links"), dict) else {}
    done = set(links.get("done") or []) if links.get("day") == day else set()
    for sm in link_sitemaps():
        if sm not in done:
            return "check-links", {"sitemap": sm, "seed_key": "links:%s:%s" % (day, sm)}
    return None


def next_seed(state: Optional[Dict[str, Any]] = None,
              now: Optional[datetime] = None) -> Tuple[str, Dict[str, Any], Dict[str, Any]]:
    """순환 커서로 다음 작업 하나를 정한다(부작용 없음 — 상태만 갱신해 돌려준다).

    할 일이 없는 단계는 건너뛰고, 네 단계 모두 할 일이 없으면 명령이 빈 문자열("")이다(쉼).
    """
    st = dict(state or {})
    cursor = _int(st.get("cursor"), 0)
    day = (now or datetime.now()).strftime("%Y-%m-%d")
    for step in range(len(SEED_PHASES)):
        phase = SEED_PHASES[(cursor + step) % len(SEED_PHASES)]
        got = _seed_candidate(phase, st, day)
        if got:
            st["cursor"] = cursor + step + 1
            st["phase"] = phase
            return got[0], got[1], st
    st["phase"] = ""
    return "", {}, st


def mark_seed_done(seed_key: str, path: Optional[Path] = None) -> Dict[str, Any]:
    """자율 순환 작업이 성공했을 때만 '했음'으로 적는다(실패한 주제·페이지는 다음에 다시)."""
    key = str(seed_key or "")
    st = load_seed_state(path)
    kind = key.split(":", 1)[0]
    if kind in ("quiz", "promo"):
        made = _made(st)
        if key not in made:
            made.append(key)
        st["made"] = made
    elif kind == "audit":
        _k, label, digest = (key.split(":", 2) + ["", ""])[:3]
        seen = st.get("audit_seen") if isinstance(st.get("audit_seen"), dict) else {}
        seen[label] = digest
        st["audit_seen"] = seen
    elif kind == "links":
        _k, day, sm = (key.split(":", 2) + ["", ""])[:3]
        links = st.get("links") if isinstance(st.get("links"), dict) else {}
        done = list(links.get("done") or []) if links.get("day") == day else []
        if sm not in done:
            done.append(sm)
        st["links"] = {"day": day, "done": done}
    else:
        return st
    save_seed_state(st, path)
    return st


def _cooldown_minutes(fails: int) -> int:
    """연속 실패가 한도를 넘은 만큼 두 배씩 늘린다(30분 → 60 → 120 … 최대 6시간)."""
    over = max(0, int(fails) - SEED_FAIL_LIMIT)
    return min(SEED_COOLDOWN_MIN * (2 ** min(over, 6)), SEED_COOLDOWN_MAX_MIN)


def _seed_cooling(state: Dict[str, Any], now: Optional[datetime] = None) -> bool:
    """backoff 중인가(다음 시도 시각이 아직 안 왔는가)."""
    raw = str(state.get("next_at") or "")
    if not raw:
        return False
    try:
        when = datetime.fromisoformat(raw)
    except (TypeError, ValueError):
        return False
    return (now or datetime.now()) < when


def note_outcome(failed: bool, path: Optional[Path] = None,
                 now: Optional[datetime] = None) -> Dict[str, Any]:
    """회차 결과를 순환 상태에 반영한다 — 실패가 쌓이면 backoff, 성공하면 해제."""
    st = load_seed_state(path)
    now = now or datetime.now()
    if failed:
        fails = _int(st.get("fails"), 0) + 1
        st["fails"] = fails
        if fails >= SEED_FAIL_LIMIT:
            st["next_at"] = (now + timedelta(minutes=_cooldown_minutes(fails))).isoformat(timespec="seconds")
    else:
        st["fails"] = 0
        st["next_at"] = ""
    save_seed_state(st, path)
    return st


def auto_seed(path: Optional[Path] = None, state_path: Optional[Path] = None,
              now: Optional[datetime] = None, force: bool = False,
              stop_file: Optional[Path] = None) -> Dict[str, Any]:
    """큐가 비었으면 자율 순환으로 다음 작업을 하나 만든다. STOP·backoff·대기 상한은 지킨다."""
    stop = Path(stop_file) if stop_file else STOP_FILE
    if stop.exists():
        return {"seeded": False, "reason": "STOP"}
    if not force and not seed_enabled():
        return {"seeded": False, "reason": "자율 순환 꺼짐(OLLAMA_WORKER_SEED=0)"}
    jobs = load_jobs(path)
    pending = sum(1 for j in jobs if j.get("status") == "pending")
    if pending >= MAX_PENDING_JOBS:
        return {"seeded": False, "reason": "대기 %d건" % pending}
    st = load_seed_state(state_path)
    if not force and _seed_cooling(st, now):
        return {"seeded": False, "reason": "backoff(%s까지 쉼)" % st.get("next_at")}
    cmd, args, st2 = next_seed(st, now=now)
    if not cmd:
        return {"seeded": False, "reason": "할 일 다 함 — 쉼(새 주제·바뀐 글·오늘 안 본 사이트 없음)"}
    item = enqueue(cmd, args, path=path, source="auto")
    st2["seeded"] = _int(st.get("seeded"), 0) + 1
    st2["last"] = {"cmd": cmd, "args": args, "at": _now_iso()}
    save_seed_state(st2, state_path)
    return {"seeded": True, "job": item, "phase": st2.get("phase"), "reason": ""}


# ---------------------------------------------------------------------------
# 코드 자동 반영 — git pull 후 os.execv로 자기 재시작
# ---------------------------------------------------------------------------

def git_pull(root: Optional[Path] = None, timeout: int = 90) -> Dict[str, Any]:
    """`git pull --ff-only origin main`. 실패해도 워커를 죽이지 않는다."""
    cwd = str(root or repo_root())

    def run(*args: str) -> "subprocess.CompletedProcess":
        return subprocess.run(["git"] + list(args), cwd=cwd, capture_output=True,
                              text=True, timeout=timeout)

    try:
        before = run("rev-parse", "HEAD").stdout.strip()
        res = run("pull", "--ff-only", "origin", "main")
        after = run("rev-parse", "HEAD").stdout.strip()
    except Exception as e:
        return {"ok": False, "changed": False, "out": ("git 실패: %s" % e)[:400]}
    changed = bool(before and after and before != after)
    return {"ok": res.returncode == 0, "changed": changed,
            "out": (res.stdout + res.stderr).strip()[:400]}


def restart(argv: Optional[List[str]] = None, exe: str = "") -> None:
    """같은 인자로 자기를 갈아 끼운다(os.execv — launchd KeepAlive와 무관하게 즉시 새 코드)."""
    exe = exe or sys.executable
    tail = list(sys.argv[1:]) if argv is None else list(argv)
    try:
        os.chdir(str(repo_root()))
    except OSError:
        pass
    os.execv(exe, [exe, "-m", "tools.monomint.ollama_worker"] + tail)


KEEP_PREFIXES = ("draft-quiz-", "draft-promo-", "sitecheck-digest-")


def prune_output(limit: int = 0) -> int:
    """`ollama_out/` 파일이 상한을 넘으면 오래된 것부터 지운다(디스크 폭주 방지). 초안은 남긴다."""
    cap = limit or _int_setting("OLLAMA_WORKER_OUT_MAX", MAX_OUT_FILES, low=10, high=1000000)
    folder = output_dir()
    # 만든 초안(퀴즈·홍보·점검 요약)은 지우지 않는다 — 상한은 링크·감수·요약 리포트에만 적용.
    files = [p for p in folder.iterdir() if p.is_file() and not p.name.startswith(KEEP_PREFIXES)]
    extra = len(files) - cap
    if extra <= 0:
        return 0
    try:
        files.sort(key=lambda p: p.stat().st_mtime)
    except OSError:
        return 0
    removed = 0
    for p in files[:extra]:
        try:
            p.unlink()
            removed += 1
        except OSError:
            pass
    return removed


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
            path: Optional[Path] = None, source: str = "manual") -> Dict[str, Any]:
    """큐에 작업 하나를 넣는다(꼬망·쪼꼬는 수동, auto_seed는 source="auto"). 같은 내용이 대기 중이면 다시 넣지 않는다."""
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
            "result": "", "source": str(source or "manual")[:12]}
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
    if cmd == "audit-copy":
        return audit_copy(str(args.get("url") or ""), str(args.get("path") or ""),
                          str(args.get("name") or ""))
    if cmd == "draft-promo":
        return draft_promo(str(args.get("service") or ""), str(args.get("url") or ""),
                           str(args.get("audience") or "global"), str(args.get("channel") or ""))
    raise WorkerError("알 수 없는 작업: %s" % cmd)


RUNNERS = ("check-links", "summarize", "draft-quiz", "audit-copy", "draft-promo")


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
    # 대표님·담당이 넣은 일(source가 auto가 아닌 것)을 늘 먼저, 자율 순환 일은 그 뒤에.
    order = ([j for j in jobs if j.get("source") != "auto"]
             + [j for j in jobs if j.get("source") == "auto"])
    for job in order:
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
            seed_key = (job.get("args") or {}).get("seed_key")
            if job.get("source") == "auto" and seed_key:
                mark_seed_done(str(seed_key))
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
    if ran:
        prune_output()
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
    if kind == "audit-copy":
        return "감수 지적 %d건(규칙 %d · 모델 %d)" % (len(rep.get("findings") or []),
                                                   rep.get("rule_count", 0),
                                                   rep.get("model_count", 0))
    if kind == "draft-promo":
        return "홍보 초안 %d개(%s)" % (len(rep.get("variants") or []), rep.get("audience", ""))
    return ""


# ---------------------------------------------------------------------------
# 하루 1번 20:30 — 수박이 점검 결과 5줄 요약(초안, 기록 숫자만)
# ---------------------------------------------------------------------------

DIGEST_AT = (20, 30)
_LINKS_N_RE = re.compile(r"링크·그림 (\d+)개")
_UNCHECKED_N_RE = re.compile(r"확인 못 함 (\d+)건")
_BAD_NAME_RE = re.compile(r"점검 고장 · ([^·(\n]+)")


def _inbox_items(path: Optional[Path] = None) -> List[Dict[str, Any]]:
    p = Path(path) if path else INBOX_FILE
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [i for i in raw if isinstance(i, dict)] if isinstance(raw, list) else []


def sitecheck_digest(items: List[Dict[str, Any]], day: str) -> List[str]:
    """그날 수박이 점검(by=sitecheck) 기록만 세어 5줄을 만든다. 모델을 쓰지 않는다 —
    숫자는 모두 인박스 기록에서 그대로 센 것이라 없는 숫자가 끼지 않는다."""
    mine = [i for i in items if i.get("by") == "sitecheck"
            and str(i.get("created_at") or "").startswith(day)]
    fin = [i for i in mine if str(i.get("status")) in ("done", "error")]
    bad = [i for i in fin if str(i.get("status")) == "error"]
    names: List[str] = []
    for i in bad:
        m = _BAD_NAME_RE.search(str(i.get("result") or ""))
        name = m.group(1).strip() if m else str(i.get("id"))
        if name not in names:
            names.append(name)
    links = unchecked = guides = 0
    for i in fin:
        res = str(i.get("result") or "")
        m = _LINKS_N_RE.search(res)
        links += int(m.group(1)) if m else 0
        m = _UNCHECKED_N_RE.search(res)
        unchecked += int(m.group(1)) if m else 0
        guides += 1 if "가이드 열림" in res else 0
    times = sorted(str(i.get("created_at") or "")[11:16] for i in mine)
    return [
        "[초안] %s 수박이 점검 요약 · 기록 숫자만" % day,
        "점검 %d건 · 정상 %d · 고장 %d · 안 끝남 %d" % (
            len(mine), len(fin) - len(bad), len(bad), len(mine) - len(fin)),
        ("고장 난 서비스: " + ", ".join(names[:5])) if names else "고장 난 서비스: 없음",
        "정상 점검에서 본 링크·그림 %d개 · 가이드 열림 %d곳 · 확인 못 함 %d건" % (links, guides, unchecked),
        ("점검 시각 %s ~ %s" % (times[0], times[-1])) if times else "점검 시각: 기록 없음",
    ]


def daily_digest(now: Optional[datetime] = None, inbox: Optional[Path] = None,
                 state_path: Optional[Path] = None, force: bool = False) -> Optional[Dict[str, Any]]:
    """20:30이 지났고 오늘 아직 안 했으면 요약 5줄을 `ollama_out/`에 남긴다(하루 1번)."""
    now = now or datetime.now()
    day = now.strftime("%Y-%m-%d")
    st = load_seed_state(state_path)
    if not force and ((now.hour, now.minute) < DIGEST_AT or st.get("digest_day") == day):
        return None
    lines = sitecheck_digest(_inbox_items(inbox), day)
    rep = {"kind": "sitecheck-digest", "day": day, "draft": True, "lines": lines,
           "made": _now_iso()}
    rep["files"] = _save("sitecheck-digest-%s" % now.strftime("%Y%m%d"), rep,
                         "\n".join(lines) + "\n")
    st["digest_day"] = day
    save_seed_state(st, state_path)
    return rep


def _watch_wait(base: int, fails: int, fired: bool) -> int:
    """회차 뒤 쉬는 초 — 일을 만들었으면 짧게, 실패가 쌓였으면 두 배씩 길게(최대 30분)."""
    if fails:
        return min(base * (2 ** min(int(fails), 3)), 1800)
    if fired:
        return min(base, _int_setting("OLLAMA_WORKER_SEED_GAP", 15, low=1, high=600))
    return base


def watch(interval: int = 0, once: bool = False, path: Optional[Path] = None,
          stop_file: Optional[Path] = None, sleep=time.sleep, seed: Optional[bool] = None,
          pull_interval: Optional[int] = None, pull_fn=None, reload=None,
          clock=time.time) -> int:
    """큐를 계속 돈다. launchd용 — STOP 파일이면 멈춘다.

    큐가 비면 자율 순환(auto_seed)이 다음 일을 만들고, 연속 실패는 backoff로 쉬며,
    `OLLAMA_WORKER_PULL`마다 코드 변경을 확인해 바뀌었으면 `reload()`(기본 os.execv 재시작)를 부른다.
    """
    wait = interval or _int_setting("OLLAMA_WORKER_INTERVAL", 60, low=5, high=3600)
    seed_on = seed_enabled() if seed is None else bool(seed)
    stop = Path(stop_file) if stop_file else STOP_FILE
    pull_every = (_int_setting("OLLAMA_WORKER_PULL", 600, low=0, high=86400)
                  if pull_interval is None else max(0, int(pull_interval)))
    puller = pull_fn or git_pull
    last_pull = clock()
    fails = _int(load_seed_state().get("fails"), 0)
    last_reason = ""
    while True:
        fired = False
        try:
            dg = daily_digest()
            if dg:
                print("[올라마 워커] 20:30 점검 요약(초안) → %s" % dg["files"].get("md", ""), flush=True)
        except Exception as e:
            print("[올라마 워커] 점검 요약 실패: %s" % e, flush=True)
        if seed_on and pending_count(load_jobs(path)) == 0:
            try:
                got = auto_seed(path=path, stop_file=stop)
                fired = bool(got.get("seeded"))
                reason = str(got.get("reason") or "")
                if fired:
                    print("[올라마 워커] 자율 순환 — 다음 일: %s %s" % (
                        (got.get("job") or {}).get("cmd"), (got.get("job") or {}).get("args")),
                        flush=True)
                elif reason and reason != "STOP" and reason != last_reason:
                    print("[올라마 워커] 자율 순환 쉼: %s" % reason, flush=True)
                last_reason = reason
            except Exception as e:
                print("[올라마 워커] 자율 순환 실패: %s" % e, flush=True)
        try:
            rep = run_queue(path=path)
            if rep["ran"] or rep.get("revived"):
                print("[올라마 워커] 처리 %d건(성공 %d · 실패 %d · 남음 %d)" % (
                    len(rep["ran"]), rep["done"], rep["failed"], rep["pending"]), flush=True)
            if rep["ran"]:
                fails = _int(note_outcome(bool(rep["failed"]) and not rep["done"]).get("fails"), 0)
                if rep["failed"]:
                    print("[올라마 워커] 실패 %d건 — 연속 %d회, %s" % (
                        rep["failed"], fails,
                        ("다음 일 만들기 %d분 쉼" % _cooldown_minutes(fails)) if fails >= SEED_FAIL_LIMIT
                        else "다음 회차에 다시 시도"), flush=True)
            else:
                fails = _int(load_seed_state().get("fails"), 0)
        except Exception as e:
            print("[올라마 워커] 큐 처리 실패: %s" % e, flush=True)
        if once:
            return 0
        if stop.exists():
            print("[올라마 워커] STOP 파일 — 멈춘다", flush=True)
            return 0
        if pull_every and (clock() - last_pull) >= pull_every:
            last_pull = clock()
            try:
                res = puller()
                if res.get("changed"):
                    print("[올라마 워커] 코드가 바뀌었다 — 새 코드로 재시작: %s" % res.get("out", ""),
                          flush=True)
                    (reload or restart)()
                elif not res.get("ok"):
                    print("[올라마 워커] git pull 실패(계속 돈다): %s" % res.get("out", ""), flush=True)
            except Exception as e:
                print("[올라마 워커] 코드 확인 실패(계속 돈다): %s" % e, flush=True)
        sleep(_watch_wait(wait, fails, fired))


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
    seed = load_seed_state()
    cursor = _int(seed.get("cursor"), 0)
    try:
        out_files = sum(1 for p in output_dir().iterdir() if p.is_file())
    except OSError:
        out_files = 0
    return {"ollama": {"up": bool(o["up"]), "model": o["model"], "base": o["base"]},
            "jobs": counts, "queue": str(queue_path()), "out": str(output_dir()),
            "out_files": out_files,
            "seed": {"on": seed_enabled(), "cursor": cursor,
                     "phase": SEED_PHASES[cursor % len(SEED_PHASES)],
                     "seeded": _int(seed.get("seeded"), 0),
                     "fails": _int(seed.get("fails"), 0),
                     "next_at": str(seed.get("next_at") or "")}}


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
    seed = st.get("seed") or {}
    seed_line = ("자율 순환 켜짐(다음 %s · 만든 일 %d)" % (seed.get("phase") or "quiz",
                                                       _int(seed.get("seeded"), 0))
                 if seed.get("on") else "자율 순환 꺼짐")
    if seed.get("fails"):
        seed_line += " · 연속 실패 %d" % seed["fails"]
    return "올라마 워커: %s · 큐 대기 %d · 완료 %d · 실패 %d · %s · 결과 %d개 %s" % (
        model, j["pending"], j["done"], j["error"], seed_line,
        _int(st.get("out_files"), 0), st["out"])


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="ollama_worker",
        description="올라마 보조 워커 — 링크 점검·요약·퀴즈·문구 감수·홍보 초안·자율 순환(클라우드 폴백 없음)")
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

    a = sub.add_parser("audit-copy", help="페이지 문구·SEO 문구 감수")
    a.add_argument("--url", default="", help="라이브 URL")
    a.add_argument("--path", default="", help="저장소 안 HTML 파일(상대 경로)")
    a.add_argument("--name", default="", help="결과 파일에 붙일 이름")
    a.add_argument("--json", action="store_true", dest="as_json")

    pr = sub.add_parser("draft-promo", help="서비스 홍보 카피 초안")
    pr.add_argument("--service", required=True, help="서비스 key·이름(예: 08-dodge-rush)")
    pr.add_argument("--url", default="", help="카탈로그와 다른 주소를 쓸 때")
    pr.add_argument("--audience", default="global", choices=["global", "kr"], help="해외·국내")
    pr.add_argument("--channel", default="", help="특정 채널만(reddit·threads 등)")
    pr.add_argument("--json", action="store_true", dest="as_json")

    sd = sub.add_parser("seed", help="자율 순환에서 다음 일을 지금 만든다")
    sd.add_argument("--count", type=int, default=1, help="만들 일 수(기본 1)")
    sd.add_argument("--json", action="store_true", dest="as_json")

    r = sub.add_parser("run", help="큐를 한 번에 비운다")
    r.add_argument("--limit", type=int, default=0, help="최대 처리 건수(0=전부)")
    r.add_argument("--json", action="store_true", dest="as_json")

    w = sub.add_parser("watch", help="launchd용 — 큐를 계속 돈다")
    w.add_argument("--interval", type=int, default=0, help="주기(초, 기본 60)")
    w.add_argument("--once", action="store_true", help="한 바퀴만 돌고 끝낸다")
    w.add_argument("--no-seed", action="store_true", help="자율 순환 없이 큐만 처리한다")
    w.add_argument("--pull", type=int, default=None,
                   help="코드 변경 확인 주기(초, 0=끔, 기본 환경변수/600)")

    dg = sub.add_parser("digest", help="오늘 수박이 점검 결과 5줄 요약(초안)을 지금 만든다")
    dg.add_argument("--json", action="store_true", dest="as_json")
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
        if args.action == "audit-copy":
            rep = audit_copy(args.url, args.path, args.name)
            if args.as_json:
                print(json.dumps(rep, ensure_ascii=False, indent=2))
            else:
                print("문구 감수: %s · 지적 %d건(규칙 %d · 모델 %d) → %s" % (
                    rep["name"], len(rep["findings"]), rep["rule_count"],
                    rep["model_count"], rep["files"]["md"]))
                print("그대로 반영하지 말고 검수 후에 고치세요.")
            return 0
        if args.action == "draft-promo":
            rep = draft_promo(args.service, args.url, args.audience, args.channel)
            if args.as_json:
                print(json.dumps(rep, ensure_ascii=False, indent=2))
            else:
                print("홍보 초안 %d개 (%s · %s) → %s" % (
                    len(rep["variants"]), rep["service"], rep["audience"], rep["files"]["md"]))
                print("발행 전에 사실관계·채널 규칙을 확인하세요.")
            return 0
        if args.action == "seed":
            made = []
            for _ in range(max(1, min(int(args.count or 1), MAX_PENDING_JOBS))):
                got = auto_seed(force=True)
                if not got.get("seeded"):
                    print("자율 순환: %s" % got.get("reason"), file=sys.stderr)
                    break
                made.append(got.get("job") or {})
            if args.as_json:
                print(json.dumps(made, ensure_ascii=False, indent=2))
            else:
                for job in made:
                    print("큐에 넣음(자동): %s %s (%s)" % (job.get("cmd"), job.get("args"), job.get("id")))
                if not made:
                    print("자율 순환에서 만든 일 없음")
            return 0
        if args.action == "run":
            rep = run_queue(limit=max(0, args.limit))
            print(json.dumps(rep, ensure_ascii=False, indent=2) if args.as_json
                  else "큐 처리: %d건(성공 %d · 실패 %d · 남음 %d)" % (
                      len(rep["ran"]), rep["done"], rep["failed"], rep["pending"]))
            return 0 if not rep["failed"] else 1
        if args.action == "watch":
            return watch(interval=args.interval, once=args.once, seed=(not args.no_seed),
                         pull_interval=args.pull)
        if args.action == "digest":
            rep = daily_digest(force=True)
            if args.as_json:
                print(json.dumps(rep, ensure_ascii=False, indent=2))
            else:
                print("\n".join(rep["lines"]))
                print("→ %s" % rep["files"].get("md", ""))
            return 0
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
