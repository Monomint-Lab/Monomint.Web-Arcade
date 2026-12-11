"""쪼꼬(메타 뮤즈) 작업 기록 감시 — 새 기록이 생기면 텔레그램으로 바로 보고한다.

꼬망(피클)·쪼꼬(뮤즈)·수박이(텔레봇)는 한 팀이다. 쪼꼬는 자기 작업을
`Monomint-Lab/monomint-lab.github.io`의 `tools/monomint/inbox.json`에 쌓는다.

    {"entries": [{"date": "2026-12-11", "title": "...", "detail": "...",
                  "status": "done", "link": "https://..."}], "updated_at": "..."}

이 모듈은 그 파일을 **5분에 한 번**(`MUSE_WATCH_SEC`) 짧은 타임아웃으로 읽어,
`state.json`의 `muse.seen`(항목 지문)에 없던 기록이 있으면 텔레그램 한 통으로 보고한다.
첫 확인에서는 지금까지 쌓인 기록을 기준선으로만 잡고 연동 안내 한 줄만 보낸다(과거 기록
전부를 새 기록처럼 쏘지 않는다).

    tick(send)            봇 메인 루프가 30초마다 부른다. 5분이 안 됐으면 아무것도 안 한다.
    check(send)           지금 한 번 확인 — 새 기록이 있으면 보고문을 보낸다.
    recent(n)             `/muse` — 최근 n건(기본 5건)
    format_new(...) 정규화된 기록 → 보고문 (순수 함수, 테스트용)
    command(rest)         텔레그램 `/muse [n|status|check]`

기록은 `entries` 맨 앞에 새 것이 붙으므로, 보고 순서도 파일 순서(최신 먼저)를 따른다.
지문(`date·title·status·detail`의 sha1)으로 비교하므로 파일에서 순서가 바뀌거나 항목이
빠져도 같은 기록을 두 번 보고하지 않는다.

네트워크가 끊기면 raw URL 대신 로컬 캐시 클론(`repos.path(...)`)의 같은 파일을 읽고,
그것도 없으면 **조용히 건너뛴다**(예외를 밖으로 던지지 않는다). 실패해도 확인 시각은
기록해 5분마다 같은 실패를 반복하지 않는다.

설정(환경변수 또는 `~/.config/monomint/.env`)

    MUSE_WATCH=1              감시 켜기/끄기(0·off면 tick이 아무것도 안 한다)
    MUSE_WATCH_SEC=300        확인 주기(초, 최소 60)
    MUSE_WATCH_TIMEOUT=6      HTTP 타임아웃(초)
"""

from __future__ import annotations

import hashlib
import json
import os
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from tools.monomint import router

REPO = "Monomint-Lab/monomint-lab.github.io"
REL = "tools/monomint/inbox.json"
RAW = "https://raw.githubusercontent.com/%s/main/%s" % (REPO, REL)

STATE_KEY = "muse"
EVERY_SEC = 300          # 기본 확인 주기
MIN_EVERY = 60
HTTP_TIMEOUT = 6         # 짧게 — 봇 루프를 붙잡지 않는다
SEEN_MAX = 300           # 기억하는 지문 수
CACHE_MAX = 10           # `/muse`가 오프라인일 때 보여줄 최근 기록
MAX_ITEMS = 6            # 한 통에 담는 새 기록 수
TG_LIMIT = 3800

STATUS_ICON = {
    "done": "✅", "완료": "✅",
    "draft": "📝", "초안": "📝",
    "pending": "⏳", "대기": "⏳",
    "running": "🔄", "진행": "🔄",
    "error": "❌", "실패": "❌",
    "blocked": "⛔",
}


# ---------------------------------------------------------------------------
# 설정 · 시간
# ---------------------------------------------------------------------------

def _env(key: str, default: str = "") -> str:
    """환경변수 → .env 순서. 앞뒤 공백은 버린다."""
    val = os.environ.get(key)
    if val is None or not str(val).strip():
        try:
            val = router.load_env().get(key, "")
        except Exception:
            val = ""
    return str(val or "").strip() or default


def _truthy(val: str, default: bool = True) -> bool:
    if val is None or str(val).strip() == "":
        return default
    return str(val).strip().lower() not in ("0", "off", "false", "no", "n", "꺼짐", "끄기")


def watch_on() -> bool:
    return _truthy(_env("MUSE_WATCH", "1"), True)


def interval() -> int:
    try:
        return max(MIN_EVERY, int(_env("MUSE_WATCH_SEC", str(EVERY_SEC))))
    except ValueError:
        return EVERY_SEC


def timeout() -> int:
    try:
        return max(2, int(_env("MUSE_WATCH_TIMEOUT", str(HTTP_TIMEOUT))))
    except ValueError:
        return HTTP_TIMEOUT


def _now(now: Optional[datetime] = None) -> str:
    return (now or datetime.now()).isoformat(timespec="seconds")


def _dt(text: str) -> Optional[datetime]:
    """ISO 문자열 → datetime. 시간대가 붙어 있으면 naive로 떼어 비교한다."""
    s = str(text or "").strip()
    if not s:
        return None
    try:
        d = datetime.fromisoformat(s)
    except ValueError:
        return None
    return d.replace(tzinfo=None) if d.tzinfo else d


def _when(text: str) -> str:
    """`2026-12-11T09:19:00+09:00` → `12-11 09:19`. 못 읽으면 앞부분만."""
    d = _dt(text)
    return d.strftime("%m-%d %H:%M") if d else str(text or "")[:16]


def _clean(text: Any, limit: int = 140) -> str:
    s = " ".join(str(text or "").split())
    return s[:limit] + ("…" if len(s) > limit else "")


# ---------------------------------------------------------------------------
# 읽기
# ---------------------------------------------------------------------------

def _cache_path() -> Path:
    """로컬 캐시 클론의 inbox.json 경로(없어도 된다)."""
    try:
        from tools.monomint import repos
        return repos.path(REPO) / REL
    except Exception:
        return Path.home() / ".cache" / "monomint-repos" / REPO.split("/")[-1] / REL


def fetch_inbox(timeout_s: Optional[int] = None) -> Optional[dict]:
    """raw URL 우선, 실패하면 로컬 캐시 클론 파일. 둘 다 없으면 None."""
    try:
        req = urllib.request.Request(
            RAW,
            headers={"User-Agent": "MonoMint-MuseWatch/1.0 (+%s)" % "monomint-lab.github.io",
                     "Accept": "application/json", "Cache-Control": "no-cache"},
        )
        with urllib.request.urlopen(req, timeout=int(timeout_s or timeout())) as r:
            return json.loads(r.read().decode("utf-8", "replace"))
    except Exception as e:
        print("[쪼꼬] 원격 읽기 실패: %s: %s" % (type(e).__name__, str(e)[:120]), flush=True)
    try:
        p = _cache_path()
        if p.exists():
            return json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:
        print("[쪼꼬] 캐시 읽기 실패: %s: %s" % (type(e).__name__, str(e)[:120]), flush=True)
    return None


# ---------------------------------------------------------------------------
# 정규화 · 지문
# ---------------------------------------------------------------------------

KEEP = ("date", "title", "detail", "status", "link", "type")


def parse(payload: Any) -> Dict[str, Any]:
    """응답 → {'entries': [...], 'updated_at': '', 'from': ''}.

    `entries`가 dict여도, 파일이 그냥 리스트여도 받아준다. 항목은 문자열이어도 된다.
    """
    if isinstance(payload, list):
        raw_entries, meta = payload, {}
    elif isinstance(payload, dict):
        raw_entries, meta = payload.get("entries"), payload
    else:
        raw_entries, meta = [], {}
    if isinstance(raw_entries, dict):
        raw_entries = list(raw_entries.values())
    out: List[Dict[str, str]] = []
    for e in raw_entries or []:
        if isinstance(e, str):
            out.append({"title": e, "detail": "", "status": "", "date": "", "link": "", "type": ""})
        elif isinstance(e, dict):
            out.append({k: ("" if e.get(k) is None else str(e.get(k))) for k in KEEP})
    return {"entries": out,
            "updated_at": str((meta or {}).get("updated_at") or ""),
            "from": str((meta or {}).get("from") or "")}


def fingerprint(entry: Dict[str, Any]) -> str:
    """같은 기록인지 가르는 지문(날짜·제목·상태·내용)."""
    raw = "\x1f".join(str((entry or {}).get(k) or "") for k in ("date", "title", "status", "detail"))
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def new_items(entries: List[Dict[str, Any]], seen) -> List[Dict[str, Any]]:
    """아직 보고하지 않은 기록(파일 순서 유지)."""
    known = set(str(x) for x in (seen or []))
    return [e for e in (entries or []) if fingerprint(e) not in known]


def _merge_seen(fresh: List[str], old) -> List[str]:
    out: List[str] = []
    for fp in list(fresh) + [str(x) for x in (old or [])]:
        if fp and fp not in out:
            out.append(fp)
    return out[:SEEN_MAX]


# ---------------------------------------------------------------------------
# 문구
# ---------------------------------------------------------------------------

def status_label(status: Any) -> str:
    s = str(status or "").strip()
    return STATUS_ICON.get(s.lower(), STATUS_ICON.get(s, "·"))


def format_new(items: List[Dict[str, Any]], total: int = 0,
               updated_at: str = "") -> str:
    """새 기록 → 텔레그램 한 통. 기록이 없으면 빈 문자열."""
    items = [e for e in (items or []) if isinstance(e, dict)]
    if not items:
        return ""
    lines = ["🍫 쪼꼬 새 작업 보고 (%d건)" % len(items)]
    for e in items[:MAX_ITEMS]:
        title = _clean(e.get("title"), 60) or "(제목 없음)"
        lines.append("· %s %s" % (status_label(e.get("status")), title))
        detail = _clean(e.get("detail"), 160)
        if detail:
            lines.append("   " + detail)
    if len(items) > MAX_ITEMS:
        lines.append("…외 %d건" % (len(items) - MAX_ITEMS))
    foot = []
    if total:
        foot.append("전체 %d건" % total)
    if updated_at:
        foot.append("마지막 %s" % _when(updated_at))
    foot.append("/muse 로 최근 기록")
    lines.append(" · ".join(foot))
    return "\n".join(lines)[:TG_LIMIT]


def format_connected(total: int, updated_at: str = "") -> str:
    """첫 확인에서 한 번만 보내는 연동 안내."""
    tail = " (마지막 기록 %s)" % _when(updated_at) if updated_at else ""
    return ("🔗 쪼꼬(뮤즈) 작업 기록 연동 — 지금까지 %d건%s\n"
            "새 기록이 올라오면 이 대화로 바로 알려드립니다. 최근 것은 /muse" % (total, tail))[:TG_LIMIT]


def format_recent(parsed: Dict[str, Any], n: int = 5) -> str:
    """`/muse` — 최근 n건을 제목·상태·날짜·내용으로."""
    entries = (parsed or {}).get("entries") or []
    if not entries:
        return "🍫 쪼꼬 작업 기록이 아직 없습니다. (inbox.json entries 비어 있음)"
    n = max(1, min(int(n or 5), 20, len(entries)))
    lines = ["🍫 쪼꼬 작업 기록 최근 %d건 (전체 %d건)" % (n, len(entries))]
    for i, e in enumerate(entries[:n], 1):
        lines.append("%d. %s %s" % (i, status_label(e.get("status")), _clean(e.get("title"), 60) or "(제목 없음)"))
        meta = " · ".join(x for x in (str(e.get("date") or ""), str(e.get("status") or "")) if x)
        if meta:
            lines.append("   " + meta)
        detail = _clean(e.get("detail"), 200)
        if detail:
            lines.append("   " + detail)
        link = str(e.get("link") or "")
        if link.startswith("http"):
            lines.append("   " + link)
    if (parsed or {}).get("updated_at"):
        lines.append("마지막 갱신 %s" % _when(parsed["updated_at"]))
    return "\n".join(lines)[:TG_LIMIT]


# ---------------------------------------------------------------------------
# 확인 · 보고
# ---------------------------------------------------------------------------

def _state() -> Dict[str, Any]:
    try:
        st = router.load_state()
        return st if isinstance(st, dict) else {}
    except Exception:
        return {}


def _save(st: Dict[str, Any]) -> None:
    try:
        router.save_state(st)
    except Exception as e:
        print("[쪼꼬] state 저장 실패: %s" % e, flush=True)


def check(send: Optional[Callable] = None, fetch: Optional[Callable] = None,
          now: Optional[datetime] = None, state: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """지금 한 번 확인한다. 새 기록이 있으면 `send(보고문)`으로 보낸다.

    반환: {ok, new(새 기록), text(보고문), sent(보냈는지), first(첫 확인),
           total(전체 건수), updated_at, error}
    """
    st = _state() if state is None else state
    prev = dict(st.get(STATE_KEY) or {})
    ts = _now(now)
    out: Dict[str, Any] = {"ok": False, "new": [], "text": "", "sent": False, "first": False,
                           "total": 0, "updated_at": "", "error": ""}

    payload = None
    try:
        payload = (fetch or fetch_inbox)()
    except Exception as e:
        out["error"] = "%s: %s" % (type(e).__name__, str(e)[:120])

    if not payload:
        prev.update({"checked_at": ts, "last_error": out["error"] or "응답 없음"})
        st[STATE_KEY] = prev
        _save(st)
        return out

    parsed = parse(payload)
    entries = parsed["entries"]
    seen = [str(x) for x in (prev.get("seen") or [])]
    initialized = bool(prev.get("initialized"))
    fresh = new_items(entries, seen) if initialized else []
    updated_at = parsed["updated_at"] or str(prev.get("last_muse_updated_at") or "")

    text = ""
    if not initialized:
        out["first"] = True
        text = format_connected(len(entries), updated_at) if entries else ""
    elif fresh:
        text = format_new(fresh, len(entries), updated_at)

    if text and send:
        try:
            send(text)
            out["sent"] = True
        except Exception as e:
            out["error"] = "전송 실패: %s: %s" % (type(e).__name__, str(e)[:120])
            print("[쪼꼬] 보고 전송 실패: %s" % e, flush=True)

    prev.update({
        "initialized": True,
        "last_muse_updated_at": updated_at,
        "checked_at": ts,
        "last_report_at": ts if out["sent"] else str(prev.get("last_report_at") or ""),
        "seen": _merge_seen([fingerprint(e) for e in entries], seen),
        "count": len(entries),
        "last_error": out["error"],
        "cache": entries[:CACHE_MAX],
    })
    st[STATE_KEY] = prev
    st["last_muse_updated_at"] = updated_at
    _save(st)

    out.update({"ok": True, "text": text, "total": len(entries),
                "updated_at": updated_at, "new": fresh})
    return out


def tick(send: Optional[Callable] = None, now: Optional[datetime] = None,
         fetch: Optional[Callable] = None) -> Optional[Dict[str, Any]]:
    """주기 확인 — 아직 `interval()`초가 안 됐으면 None(네트워크를 건드리지 않는다)."""
    if not watch_on():
        return None
    now = now or datetime.now()
    prev = dict(_state().get(STATE_KEY) or {})
    last = _dt(str(prev.get("checked_at") or ""))
    if last and (now - last).total_seconds() < interval():
        return None
    return check(send=send, fetch=fetch, now=now)


def recent(n: int = 5) -> str:
    """`/muse` — 원격(없으면 캐시)에서 최근 n건."""
    payload = None
    err = ""
    try:
        payload = fetch_inbox()
    except Exception as e:
        err = "%s: %s" % (type(e).__name__, str(e)[:100])
    if payload:
        return format_recent(parse(payload), n)
    cached = (_state().get(STATE_KEY) or {}).get("cache") or []
    if cached:
        return format_recent({"entries": cached}, n) + "\n(지금은 못 읽어 마지막으로 확인한 기록입니다)"
    return "🍫 쪼꼬 작업 기록을 못 읽었습니다" + (": " + err if err else " (연결 확인 필요)")


# ---------------------------------------------------------------------------
# 상태 · 텔레그램 명령
# ---------------------------------------------------------------------------

def status_line() -> str:
    """`/status`에 붙는 한 줄."""
    prev = (_state().get(STATE_KEY) or {})
    last = str(prev.get("last_muse_updated_at") or "")
    bits = ["전체 %s건" % (prev.get("count") if prev.get("count") is not None else "-")]
    if last:
        bits.append("마지막 기록 %s" % _when(last))
    bits.append("%s · 확인 %s" % ("감시 %d분" % (interval() // 60) if watch_on() else "감시 꺼짐",
                                  _when(str(prev.get("checked_at") or "")) if prev.get("checked_at") else "아직"))
    if prev.get("last_error"):
        bits.append("오류 %s" % _clean(prev["last_error"], 60))
    return "🍫 쪼꼬 기록: " + " · ".join(bits)


def status_text() -> str:
    prev = (_state().get(STATE_KEY) or {})
    last = _dt(str(prev.get("checked_at") or ""))
    if not watch_on():
        when = "MUSE_WATCH=0"
    elif last:
        when = "다음 확인 %s" % (last + timedelta(seconds=interval())).strftime("%H:%M")
    else:
        when = "다음 확인 곧"
    lines = ["🍫 쪼꼬(뮤즈) 작업 기록 감시",
             "%s · %d분마다 · %s" % ("켜짐" if watch_on() else "꺼짐", interval() // 60, when),
             "기록 %s건 · 마지막 기록 %s" % (prev.get("count") if prev.get("count") is not None else "-",
                                       _when(str(prev.get("last_muse_updated_at") or "")) or "-"),
             "마지막 확인 %s · 마지막 보고 %s" % (_when(str(prev.get("checked_at") or "")) or "아직",
                                          _when(str(prev.get("last_report_at") or "")) or "없음"),
             "출처 %s" % RAW]
    if prev.get("last_error"):
        lines.append("최근 오류: " + _clean(prev["last_error"], 160))
    lines.append("지금 확인: /muse check · 최근 기록: /muse or /muse 10")
    return "\n".join(lines)[:TG_LIMIT]


def command(rest: str = "") -> str:
    """텔레그램 `/muse [n|status|check]`."""
    arg = (rest or "").strip()
    low = arg.lower()
    if low in ("status", "상태", "?"):
        return status_text()
    if low in ("check", "확인", "now", "지금", "refresh"):
        rep = check(now=datetime.now())
        if rep.get("new"):
            return rep.get("text") or ""
        if rep.get("first") and rep.get("text"):
            return rep["text"]
        if not rep.get("ok"):
            return "🍫 쪼꼬 기록을 못 읽었습니다" + (": " + _clean(rep.get("error"), 120) if rep.get("error") else "")
        return "새 기록이 없습니다 · 전체 %d건 (마지막 갱신 %s)" % (rep.get("total") or 0,
                                                        _when(str(rep.get("updated_at") or "")) or "-")
    n = 5
    if arg.isdigit():
        n = int(arg)
    return recent(n)


if __name__ == "__main__":
    print(status_text())
