"""자율 루프 — 시키지 않아도 정해진 시각에 스스로 점검하고 보고한다.

`tg_bot.py`는 30초마다 `inbox.json`을 확인해 큐에 든 명령만 실행한다. 큐가 비어 있으면
아무 일도 하지 않으므로, 이 모듈이 **정해진 시각이 되면** 대신 일을 시작한다.

    tick(send)            봇 메인 루프가 30초마다 부른다. 지금이 슬롯이면 한 회차 실행.
    run_once(...)         한 회차: pull → 라이브 QA → 트렌드 수집 → 아이디어 1건 → 텔레그램 보고
    command(rest)         텔레그램 `/autoloop [status|on|off]`
    status_text()         스케줄·마지막 실행 요약
    press(token, accept)  보고 메시지의 [🚀 큐에 넣기]/[건너뛰기] 버튼
    due_slot(...)         지금 실행할 슬롯(없으면 None) — 중복 실행 방지의 핵심

설정(환경변수 또는 `~/.config/monomint/.env`, `router.load_env()`가 둘 다 읽는다)

    AUTONOMOUS_LOOP=1              자율 루프 사용(기본 1, 0/off/false/no면 끔)
    AUTONOMOUS_HOURS=08:00,20:00   실행 시각(기본 하루 두 번)
    AUTONOMOUS_QA_LIVE=1           라이브 QA(1) / 로컬 서버 검증(0)
    AUTONOMOUS_IDEA=1              무료 AI 아이디어 생성(0이면 QA·트렌드만, 토큰 0)
    AUTONOMOUS_GRACE_MIN=720       예정 시각을 놓쳤을 때 따라잡는 한도(분)

`/autoloop off`(또는 `on`)는 `state.json`의 `auto_loop.enabled`에 남겨 환경변수보다
우선한다. 재시작해도 유지되고, 환경변수는 건드리지 않는다.

중복 실행 방지
    `state.json`의 `last_auto_run`(날짜·슬롯)으로 같은 슬롯을 두 번 돌지 않는다.
    실행 전에 슬롯을 먼저 `last_auto_run`에 적어 두므로, 회차가 중간에 죽어도 30초마다
    무한 재시도하지 않는다. `.autoloop.lock`으로 CLI와 봇의 동시 실행을 막고,
    `inbox.json`에 `pending`/`running` 항목이 있거나 `.inbox.lock`이 살아 있으면
    이번 차례는 건너뛴다(큐가 우선).

Python 3.9에서도 읽히도록 `from __future__ import annotations`를 쓰고 `X | Y` 타입을
런타임에 평가하지 않는다.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from tools.monomint import collector, repos, router

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[1]
INBOX = HERE / "inbox.json"
INBOX_REL = "tools/monomint/inbox.json"
LOCK = HERE / ".autoloop.lock"
INBOX_LOCK = HERE / ".inbox.lock"
STOP_FILE = HERE / "STOP"

DEFAULT_SLOTS = "08:00,20:00"
GRACE_MIN = 720          # 12시간까지는 놓친 슬롯을 따라잡는다
LOCK_STALE = 1800        # 30분 넘은 락은 죽은 것으로 본다
PRESS_TTL_HOURS = 72     # 사흘 지난 보고의 버튼은 실행하지 않는다
HISTORY_MAX = 10
QA_TIMEOUT = 900
TG_LIMIT = 3800

WEEKDAY = "월화수목금토일"


# ---------------------------------------------------------------------------
# 설정
# ---------------------------------------------------------------------------

def _env() -> Dict[str, str]:
    try:
        return dict(router.load_env())
    except Exception:
        return {}


def cfg(key: str, default: str = "") -> str:
    """환경변수 우선, 없으면 .env 값, 없으면 default. 앞뒤 공백은 버린다."""
    val = os.environ.get(key)
    if val is None or not str(val).strip():
        val = _env().get(key, "")
    val = str(val or "").strip()
    return val or default


def _truthy(val: str, default: bool = True) -> bool:
    if val is None or str(val).strip() == "":
        return default
    return str(val).strip().lower() not in ("0", "off", "false", "no", "n", "꺼짐", "아니오", "아뇨")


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
        print("[자율] state 저장 실패: %s" % e, flush=True)


def enabled(state: Optional[Dict[str, Any]] = None) -> bool:
    """state의 on/off 스위치가 있으면 그것을, 없으면 AUTONOMOUS_LOOP를 따른다."""
    st = _state() if state is None else state
    override = (st.get("auto_loop") or {}).get("enabled")
    if isinstance(override, bool):
        return override
    return _truthy(cfg("AUTONOMOUS_LOOP", "1"), True)


def set_enabled(on: bool) -> Dict[str, Any]:
    st = _state()
    st["auto_loop"] = {"enabled": bool(on), "changed_at": _now()}
    _save(st)
    return st


def slots(raw: Optional[str] = None) -> List[str]:
    """`08:00,20:00` → ['08:00', '20:00']. 형식이 틀린 값은 버리고 기본값으로 돌아간다."""
    text = cfg("AUTONOMOUS_HOURS", DEFAULT_SLOTS) if raw is None else raw
    out: List[str] = []
    for part in re.split(r"[,\s]+", str(text or "")):
        m = re.fullmatch(r"(\d{1,2})[:.]?(\d{2})", part.strip())
        if not m:
            continue
        h, mi = int(m.group(1)), int(m.group(2))
        if not (0 <= h <= 23 and 0 <= mi <= 59):
            continue
        slot = "%02d:%02d" % (h, mi)
        if slot not in out:
            out.append(slot)
    if not out:
        out = [s for s in DEFAULT_SLOTS.split(",")]
    return sorted(out)


def qa_live() -> bool:
    return _truthy(cfg("AUTONOMOUS_QA_LIVE", "1"), True)


def idea_on() -> bool:
    return _truthy(cfg("AUTONOMOUS_IDEA", "1"), True)


def grace_min() -> int:
    try:
        return max(0, int(cfg("AUTONOMOUS_GRACE_MIN", str(GRACE_MIN))))
    except ValueError:
        return GRACE_MIN


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


# ---------------------------------------------------------------------------
# 스케줄 판정
# ---------------------------------------------------------------------------

def _slot_today(now: datetime, slot: str) -> datetime:
    h, m = [int(x) for x in slot.split(":")]
    return now.replace(hour=h, minute=m, second=0, microsecond=0)


def due_slot(now: Optional[datetime] = None, state: Optional[Dict[str, Any]] = None,
             slot_list: Optional[List[str]] = None,
             grace: Optional[int] = None) -> Optional[str]:
    """지금 실행해야 할 슬롯 이름. 없으면 None.

    - 아직 오지 않은 슬롯은 대상이 아니다.
    - 오늘 이미 돈 슬롯(과 그 이전 슬롯)은 다시 돌지 않는다.
    - 예정 시각을 놓쳤어도 grace(기본 12시간) 안이면 한 번 따라잡는다.
    """
    now = now or datetime.now()
    st = _state() if state is None else state
    if not enabled(st):
        return None
    lst = slots() if slot_list is None else sorted(slot_list)
    limit = grace_min() if grace is None else int(grace)

    done_idx = -1
    last = st.get("last_auto_run") or {}
    if str(last.get("date") or "") == now.date().isoformat():
        done = str(last.get("slot") or "")
        if done in lst:
            done_idx = lst.index(done)

    for i, slot in enumerate(lst):
        if i <= done_idx:
            continue
        t = _slot_today(now, slot)
        if now < t:
            continue
        if (now - t).total_seconds() > limit * 60:
            continue
        return slot
    return None


def next_slot(now: Optional[datetime] = None, state: Optional[Dict[str, Any]] = None) -> str:
    """다음 실행 예정 시각 'MM-DD HH:MM'. 스케줄이 꺼져 있으면 '꺼짐'."""
    now = now or datetime.now()
    st = _state() if state is None else state
    if not enabled(st):
        return "꺼짐"
    lst = slots()
    for slot in lst:
        t = _slot_today(now, slot)
        if t > now:
            return "%s %s" % (t.strftime("%m-%d"), slot)
    tomorrow = now + timedelta(days=1)
    return "%s %s" % (tomorrow.strftime("%m-%d"), lst[0])


# ---------------------------------------------------------------------------
# 락 · 인박스
# ---------------------------------------------------------------------------

def _acquire() -> bool:
    try:
        fd = os.open(str(LOCK), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        os.write(fd, str(os.getpid()).encode())
        os.close(fd)
        return True
    except FileExistsError:
        try:
            age = time.time() - LOCK.stat().st_mtime
        except OSError:
            return False
        if age > LOCK_STALE:
            try:
                LOCK.unlink()
            except OSError:
                return False
            return _acquire()
        return False
    except OSError:
        return False


def _release() -> None:
    try:
        LOCK.unlink()
    except OSError:
        pass


def _load_inbox() -> List[Dict[str, Any]]:
    try:
        data = json.loads(INBOX.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def _save_inbox(items: List[Dict[str, Any]]) -> None:
    INBOX.parent.mkdir(parents=True, exist_ok=True)
    INBOX.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def busy() -> str:
    """큐가 돌고 있으면 이유를, 아니면 빈 문자열. 인박스 작업이 우선이다."""
    items = _load_inbox()
    running = [i for i in items if str(i.get("status")) == "running"]
    if running:
        return "인박스 실행 중(%s)" % (running[0].get("id") or "?")
    pending = [i for i in items if str(i.get("status")) == "pending"]
    if pending:
        return "인박스 대기(%s)" % (pending[0].get("id") or "?")
    try:
        if INBOX_LOCK.exists() and (time.time() - INBOX_LOCK.stat().st_mtime) <= LOCK_STALE:
            return "인박스 처리 중"
    except OSError:
        pass
    return ""


# ---------------------------------------------------------------------------
# 실행 단계
# ---------------------------------------------------------------------------

def _git(*args: str, timeout: int = 120) -> "subprocess.CompletedProcess":
    try:
        return subprocess.run(["git", *args], cwd=str(REPO_ROOT), capture_output=True, text=True,
                              encoding="utf-8", errors="replace", timeout=timeout)
    except Exception as e:
        return subprocess.CompletedProcess(list(args), 1, "", str(e))


def pull_repo(repo: Optional[str] = None) -> Dict[str, Any]:
    """활성 저장소를 최신으로. Web-Arcade는 pull, 나머지는 clone/pull(`repos.sync`)."""
    target = repo or repos.active()
    try:
        rep = repos.sync(target)
        if not isinstance(rep, dict):
            rep = {"ok": False, "detail": "동기화 결과를 읽지 못했다", "action": "pull"}
    except Exception as e:
        rep = {"ok": False, "detail": "%s: %s" % (type(e).__name__, str(e)[:120]), "action": "pull"}
    rep.setdefault("ok", False)
    rep.setdefault("detail", "")
    return rep


def _clean(text: str, limit: int = 200) -> str:
    s = re.sub(r"\s+", " ", str(text or "")).strip()
    return s[:limit]


def run_qa(repo: Optional[str] = None, live: Optional[bool] = None) -> Dict[str, Any]:
    """활성 저장소 검증. Web-Arcade는 tools/qa.py, 그 밖은 repo_agent 문법·구조 점검."""
    target = repo or repos.active()
    use_live = qa_live() if live is None else bool(live)
    out: Dict[str, Any] = {"ok": None, "kind": "skip", "mode": "live" if use_live else "local",
                           "pages": 0, "duration": 0.0, "fails": [], "warns": [], "text": ""}
    started = time.time()
    if target != repos.ARCADE:
        try:
            from tools.monomint import repo_agent
            text = repo_agent.check(target)
        except Exception as e:
            out.update({"ok": False, "kind": "observe",
                        "text": "점검 실패: %s: %s" % (type(e).__name__, str(e)[:120])})
            return out
        ok = "FAIL" not in text.upper()
        out.update({"ok": ok, "kind": "pass" if ok else "fail", "text": text[:600]})
        return out

    script = REPO_ROOT / "tools" / "qa.py"
    if not script.exists():
        out.update({"ok": None, "kind": "skip", "text": "tools/qa.py 없음"})
        return out
    args = [sys.executable, str(script), "--json"] + (["--live"] if use_live else [])
    try:
        res = subprocess.run(args, cwd=str(REPO_ROOT), capture_output=True, text=True,
                             encoding="utf-8", errors="replace", timeout=QA_TIMEOUT)
    except Exception as e:
        out.update({"ok": False, "kind": "observe",
                    "text": "QA 실행 실패: %s: %s" % (type(e).__name__, str(e)[:120])})
        return out
    out["duration"] = round(time.time() - started, 1)
    raw = (res.stdout or "").strip()
    rep: Dict[str, Any] = {}
    if raw:
        try:
            rep = json.loads(raw)
        except ValueError:
            m = re.search(r"\{.*\}", raw, re.S)
            if m:
                try:
                    rep = json.loads(m.group(0))
                except ValueError:
                    rep = {}
    if not isinstance(rep, dict) or not rep:
        tail = _clean((res.stderr or res.stdout or "").strip()[-200:], 200) or "exit %s" % res.returncode
        out.update({"ok": False, "kind": "observe",
                    "text": "QA 관측 실패(브라우저·playwright 확인): " + tail})
        return out
    fails = [str(f) for f in (rep.get("fails") or [])]
    warns = [str(w) for w in (rep.get("warnings") or [])]
    passed = str(rep.get("result") or "").upper() == "PASS"
    out.update({"ok": passed, "kind": "pass" if passed else "fail",
                "pages": len(rep.get("pages") or []),
                "fails": fails, "warns": warns,
                "duration": rep.get("duration_s") or out["duration"]})
    return out


def collect_trends() -> Dict[str, Any]:
    """해커뉴스 Show HN + 레딧. 작업 트리를 더럽히지 않게 파일로 남기지 않는다."""
    out: Dict[str, Any] = {"ok": False, "summary": "", "titles": [], "text": ""}
    try:
        block = collector.collect_trends(write=False)
    except Exception as e:
        out["summary"] = "수집 실패: %s: %s" % (type(e).__name__, str(e)[:100])
        return out
    lines = [ln.strip() for ln in str(block or "").splitlines() if ln.strip()]
    out["summary"] = _clean(lines[0] if lines else "", 120)
    out["titles"] = [m for m in re.findall(r"^- \*\*(.+?)\*\*", str(block or ""), re.M)][:10]
    out["text"] = block or ""
    out["ok"] = bool(out["titles"])
    return out


IDEA_PROMPT = """너는 1인 웹창업가 Monomint-Lab의 수익 담당이다.
로그인·서버·결제가 없는 정적 미니앱 사이트 https://monomint-lab.github.io/Monomint.Web-Arcade/ 를 혼자 운영하고, 수익은 애드센스와 검색 유입이다.
현재 앱: {apps}
최근 공개 트렌드(해커뉴스 Show HN·레딧):
{trends}

위 트렌드를 참고해 지금 바로 실행할 수 있는 개선 또는 신작 아이디어 1개만 골라라.
조건: 한국 사용자의 검색 유입(네이버·구글)과 애드센스 노출에 도움이 될 것, 서버·로그인·결제가 필요 없을 것, 모바일 한 화면에서 3초 안에 이해되는 도구일 것.
출력은 정확히 두 줄, 다른 말은 쓰지 마라.
IDEA: <한국어 한 문장 60자 이내>
CMD: /improve <위 앱 중 하나의 slug> <구체적 지시 한 줄>  또는  /build <새 앱 아이디어 한 줄>"""


def parse_idea(raw: str, apps: Optional[List[str]] = None) -> Tuple[str, str]:
    """모델 응답 → (아이디어 한 줄, 검증된 큐 명령). 형식이 어긋나면 가능한 만큼만."""
    apps = list(apps or [])
    idea, cmd = "", ""
    for line in str(raw or "").splitlines():
        s = line.strip().strip("*#`").strip()
        s = re.sub(r"^[-•>]\s*", "", s).strip()
        up = s.upper()
        if not idea and (up.startswith("IDEA:") or up.startswith("IDEA：")):
            idea = s.split(":", 1)[1].strip()
        elif not cmd and (up.startswith("CMD:") or up.startswith("CMD：")):
            cmd = s.split(":", 1)[1].strip()
    if not idea:
        first = next((ln.strip() for ln in str(raw or "").splitlines() if ln.strip()), "")
        first = re.sub(r"^(IDEA|아이디어)\s*[:：]\s*", "", first, flags=re.I)
        idea = first if not first.upper().startswith("CMD:") else ""
    return _clean(_unmark(idea), 120), validate_cmd(cmd, apps)


def _unmark(text: str) -> str:
    """모델이 붙인 마크다운 장식(`**`, 백틱, 따옴표)을 걷어낸다."""
    s = str(text or "").strip()
    for _ in range(3):
        s = s.strip().strip("*#`_\"'“”‘’ ").strip()
        s = re.sub(r"^[-•>]\s*", "", s).strip()
    return s


def validate_cmd(cmd: str, apps: Optional[List[str]] = None) -> str:
    """큐에 넣어도 되는 명령만 통과시킨다(/improve는 있는 앱, /build는 4자 이상)."""
    apps = list(apps or [])
    c = re.sub(r"\s+", " ", _unmark(cmd)).strip()
    if not c.startswith("/"):
        return ""
    head, _, rest = c.partition(" ")
    head = head.lower()
    rest = rest.strip()
    if head in ("/improve", "/개선"):
        slug, _, instr = rest.partition(" ")
        slug = slug.strip()
        instr = instr.strip()
        if not slug or not instr or len(slug) > 40:
            return ""
        if apps and slug not in apps:
            return ""
        return _clean("/improve %s %s" % (slug, instr), 300)
    if head in ("/build", "/만들"):
        if len(rest) < 4:
            return ""
        return _clean("/build %s" % rest, 300)
    return ""


def make_idea(apps: Optional[List[str]] = None,
              trend_titles: Optional[List[str]] = None) -> Tuple[str, str, str]:
    """무료 AI/올라마로 오늘의 아이디어 1건 → (아이디어, 명령, 모델). 실패하면 빈 값."""
    if not idea_on():
        return "", "", ""
    titles = list(trend_titles or [])
    prompt = IDEA_PROMPT.format(
        apps=", ".join(apps or []) or "01-orbit-merge, 02-salary-2027, 03-five-sec, 04-quick-decision",
        trends=" · ".join(titles) or "수집된 트렌드 없음",
    )
    try:
        prov, raw = router.ask(prompt, 700, 0.5, True, tier="light", thinking_level="LOW")
    except Exception as e:
        print("[자율] 아이디어 생성 실패: %s" % e, flush=True)
        return "", "", ""
    idea, cmd = parse_idea(raw, apps)
    return idea, cmd, str(prov or "")


# ---------------------------------------------------------------------------
# 상태 기록
# ---------------------------------------------------------------------------

def _run_id(now: datetime, slot: str) -> str:
    return "%sT%s" % (now.date().isoformat(), slot or now.strftime("%H:%M"))


def _record(rec: Dict[str, Any], scheduled: bool) -> None:
    st = _state()
    if scheduled:
        st["last_auto_run"] = dict(rec)
    hist = [h for h in (st.get("auto_history") or []) if isinstance(h, dict)]
    hist.append(dict(rec))
    st["auto_history"] = hist[-HISTORY_MAX:]
    _save(st)


def _find_run(st: Dict[str, Any], token: str) -> Optional[Dict[str, Any]]:
    token = str(token or "").strip()
    if not token:
        return None
    for rec in list(reversed(st.get("auto_history") or [])) + [st.get("last_auto_run") or {}]:
        if isinstance(rec, dict) and str(rec.get("id") or "") == token:
            return rec
    return None


# ---------------------------------------------------------------------------
# 보고 문구
# ---------------------------------------------------------------------------

def _qa_line(qa: Dict[str, Any], live: bool) -> str:
    mode = "라이브 QA" if live else "로컬 QA"
    if not qa:
        return "%s ⏭ 건너뜀" % mode
    kind = str(qa.get("kind") or ("pass" if qa.get("ok") else "fail"))
    if kind == "pass":
        return "%s ✅ PASS · %s페이지 · %ss" % (mode, qa.get("pages") or "-", qa.get("duration") or "-")
    if kind == "observe":
        return "%s ⚠️ %s" % (mode, _clean(qa.get("text"), 200))
    if kind == "skip":
        return "%s ℹ️ %s" % (mode, _clean(qa.get("text"), 200) or "건너뜀")
    return "%s ❌ FAIL · %s건" % (mode, len(qa.get("fails") or []))


def format_report(rep: Dict[str, Any]) -> str:
    """텔레그램 한 통(3800자) 분량의 요약."""
    try:
        now = datetime.fromisoformat(str(rep.get("at")))
    except ValueError:
        now = datetime.now()
    head = "🍉 수박이 자율 점검 · %s(%s) %s · %s" % (
        now.strftime("%m-%d"), WEEKDAY[now.weekday()], now.strftime("%H:%M"),
        "정기" if rep.get("trigger") == "schedule" else "수동")
    if rep.get("slot"):
        head = "🍉 수박이 자율 점검 · %s(%s) %s 정기" % (now.strftime("%m-%d"), WEEKDAY[now.weekday()], rep["slot"])
    lines = [head]

    if rep.get("skipped"):
        lines.append("⏭ 건너뜀 — " + _clean(rep["skipped"], 160))
        return "\n".join(lines)[:TG_LIMIT]

    pull = rep.get("pull") or {}
    repo_name = repos.short(str(rep.get("repo") or ""))
    lines.append("저장소 %s — %s %s" % (
        repo_name or "-", "pull" if pull.get("action", "pull") == "pull" else pull.get("action", "pull"),
        "ok" if pull.get("ok") else "실패: " + _clean(pull.get("detail"), 140)))

    qa = rep.get("qa") or {}
    lines.append(_qa_line(qa, bool(rep.get("live"))))
    for f in (qa.get("fails") or [])[:3]:
        lines.append("  · " + _clean(f, 150))
    if qa.get("ok") is False and not qa.get("fails") and qa.get("text"):
        lines.append("  · " + _clean(qa.get("text"), 150))

    trends = rep.get("trends") or {}
    if trends.get("summary"):
        lines.append("🧲 " + _clean(trends["summary"], 140))
    if rep.get("idea"):
        lines.append("💡 " + _clean(rep["idea"], 160))
    elif rep.get("idea_error"):
        lines.append("💡 아이디어 없음 — " + _clean(rep["idea_error"], 120))
    if rep.get("cmd"):
        lines.append("▶ " + rep["cmd"])
        lines.append("아래 버튼을 누르면 큐에 넣고 봇이 실행합니다.")
    elif rep.get("idea"):
        lines.append("(큐 명령을 만들지 못했습니다 — /improve·/build 형식 아님)")

    foot = "전체 %ss" % ("%.0f" % float(rep.get("elapsed") or 0))
    if rep.get("provider"):
        foot += " · " + _clean(rep["provider"], 40)
    lines.append(foot)
    return "\n".join(lines)[:TG_LIMIT]


def alert_text(rep: Dict[str, Any]) -> str:
    """실패는 요약을 기다리지 않고 바로 한 통 더 보낸다."""
    qa = rep.get("qa") or {}
    repo_name = repos.short(str(rep.get("repo") or ""))
    lines = ["🚨 자율 점검 실패 — %s" % (repo_name or "저장소"),
             "· 점검: %s" % _qa_line(qa, bool(rep.get("live")))]
    for f in (qa.get("fails") or [])[:4]:
        lines.append("· " + _clean(f, 150))
    if (rep.get("pull") or {}).get("ok") is False:
        lines.append("· pull 실패: " + _clean((rep.get("pull") or {}).get("detail"), 140))
    lines.append("이어서 전체 요약을 보냅니다.")
    return "\n".join(lines)[:TG_LIMIT]


# ---------------------------------------------------------------------------
# 한 회차
# ---------------------------------------------------------------------------

def run_once(trigger: str = "manual", slot: str = "", live: Optional[bool] = None,
             with_idea: Optional[bool] = None, send: Optional[Callable] = None,
             force: bool = False, pull: bool = True,
             now: Optional[datetime] = None) -> Dict[str, Any]:
    """한 회차 실행. 예외는 밖으로 던지지 않고 결과 dict로 돌려준다."""
    started = time.time()
    now = now or datetime.now()
    live_mode = qa_live() if live is None else bool(live)
    idea_mode = idea_on() if with_idea is None else bool(with_idea)
    rep: Dict[str, Any] = {
        "at": now.isoformat(timespec="seconds"), "id": _run_id(now, slot),
        "trigger": trigger, "slot": slot, "live": live_mode, "ok": True,
        "repo": "", "pull": {}, "qa": {}, "trends": {}, "idea": "", "cmd": "",
        "provider": "", "idea_error": "", "skipped": "", "elapsed": 0, "text": "",
    }

    if STOP_FILE.exists():
        rep["skipped"] = "STOP 파일이 있습니다"
        rep["text"] = format_report(rep)
        return rep
    if not force:
        why = busy()
        if why:
            rep["skipped"] = why + " — 큐가 끝난 뒤 차례에 다시 봅니다"
            rep["text"] = format_report(rep)
            return rep
    if not _acquire():
        rep["skipped"] = "다른 자율 점검이 실행 중입니다"
        rep["text"] = format_report(rep)
        return rep

    scheduled = trigger == "schedule"
    try:
        rep["repo"] = repos.active()
        # 슬롯을 먼저 소비해 둔다(중간에 죽어도 30초마다 재시도하지 않게).
        # date가 빠지면 due_slot이 '오늘 안 돈 슬롯'으로 다시 보고 무한 재시도한다.
        if scheduled:
            _record({"id": rep["id"], "date": now.date().isoformat(), "slot": slot,
                     "at": rep["at"], "trigger": trigger, "repo": rep["repo"],
                     "ok": rep["ok"], "qa": "", "idea": "", "cmd": ""}, True)

        rep["pull"] = pull_repo(rep["repo"]) if pull else {"ok": True, "action": "pull", "detail": "건너뜀"}
        rep["qa"] = run_qa(rep["repo"], live_mode)
        rep["trends"] = collect_trends() if idea_mode else {"summary": "", "titles": []}
        if idea_mode:
            apps = _apps()
            idea, cmd, prov = make_idea(apps, (rep["trends"] or {}).get("titles"))
            rep["idea"], rep["cmd"], rep["provider"] = idea, cmd, prov
            if not idea:
                rep["idea_error"] = "무료 AI 응답 없음(한도·올라마 상태 확인)"
        else:
            rep["idea_error"] = "AUTONOMOUS_IDEA=0"

        # 관측 실패(브라우저·playwright)는 사이트 결함이 아니므로 요약에만 남기고 경보는 안 보낸다.
        qa_kind = str(rep["qa"].get("kind") or ("pass" if rep["qa"].get("ok") else "fail"))
        rep["ok"] = bool(qa_kind != "fail" and (rep["pull"] or {}).get("ok") is not False)
        rep["elapsed"] = round(time.time() - started, 1)
        rep["text"] = format_report(rep)

        _record({"id": rep["id"], "date": now.date().isoformat(), "slot": slot, "at": rep["at"],
                 "trigger": trigger, "repo": rep["repo"], "ok": rep["ok"],
                 "qa": {"pass": "PASS", "fail": "FAIL", "observe": "관측실패"}.get(qa_kind, "-"),
                 "idea": _clean(rep["idea"], 120), "cmd": rep["cmd"]}, scheduled)

        if rep["ok"] is False and send:
            try:
                send(alert_text(rep))
            except Exception as e:
                print("[자율] 실패 알림 전송 오류: %s" % e, flush=True)
        return rep
    except Exception as e:
        rep["ok"] = False
        rep["elapsed"] = round(time.time() - started, 1)
        rep["skipped"] = "실행 오류: %s: %s" % (type(e).__name__, str(e)[:140])
        rep["text"] = format_report(rep)
        try:
            _record({"id": rep["id"], "date": now.date().isoformat(), "slot": slot, "at": rep["at"],
                     "trigger": trigger, "repo": rep["repo"], "ok": False, "qa": "ERR",
                     "idea": "", "cmd": ""}, scheduled)
        except Exception:
            pass
        return rep
    finally:
        _release()


def _apps() -> List[str]:
    try:
        from tools.monomint import agent as ag
        return [str(a) for a in ag._apps()]
    except Exception:
        try:
            return sorted(p.name for p in (REPO_ROOT / "apps").iterdir() if p.is_dir())
        except Exception:
            return []


def keyboard(rep: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """[🚀 큐에 넣기]/[건너뛰기] — callback_data 64바이트 제한 안쪽."""
    if not rep.get("cmd"):
        return None
    token = str(rep.get("id") or "")[:48]
    if not token:
        return None
    return {"inline_keyboard": [[
        {"text": "🚀 큐에 넣기", "callback_data": "autoq:%s" % token},
        {"text": "건너뛰기", "callback_data": "autox:%s" % token},
    ]]}


# ---------------------------------------------------------------------------
# 버튼 · 큐 등록
# ---------------------------------------------------------------------------

def enqueue(cmd: str) -> Tuple[bool, str, str]:
    """아이디어 명령을 `inbox.json`에 pending으로 넣고 커밋·푸시한다."""
    cmd = re.sub(r"\s+", " ", str(cmd or "")).strip()
    if not cmd:
        return False, "", "빈 명령"
    items = _load_inbox()
    for it in items:
        if str(it.get("status")) in ("pending", "running") and str(it.get("cmd") or "").strip() == cmd:
            return True, str(it.get("id") or ""), "이미 대기 중"
    item = {"id": "%s-%d" % (datetime.now().strftime("%Y%m%d-%H%M%S"), len(items) + 1),
            "cmd": cmd, "status": "pending", "created_at": _now(),
            "done_at": None, "result": None, "by": "autoloop"}
    items.append(item)
    _save_inbox(items)
    try:
        from tools.monomint import tg_bot as tb
        ok, how = tb._commit_inbox("chore(inbox): enqueue %s (auto)" % item["id"])
    except Exception as e:
        return False, item["id"], "%s: %s" % (type(e).__name__, str(e)[:120])
    return bool(ok), item["id"], str(how)


def press(token: str, accept: bool = True) -> Tuple[bool, str]:
    """보고 메시지 버튼 처리 → (성공, 보여줄 문구)."""
    st = _state()
    rec = _find_run(st, token)
    if not rec:
        return False, "⌛ 만료된 버튼입니다. /autoloop 로 다시 실행해 주세요."
    try:
        at = datetime.fromisoformat(str(rec.get("at") or ""))
    except ValueError:
        at = None
    if at and (datetime.now() - at) > timedelta(hours=PRESS_TTL_HOURS):
        return False, "⌛ %d시간이 지난 제안입니다. /autoloop 로 새로 뽑아 주세요." % PRESS_TTL_HOURS
    if not accept:
        return True, "❌ 건너뛰었습니다" + ("\n💡 " + _clean(rec.get("idea"), 160) if rec.get("idea") else "")
    cmd = validate_cmd(str(rec.get("cmd") or ""), _apps())
    if not cmd:
        return False, "큐에 넣을 명령이 없습니다. /improve·/build로 직접 지시해 주세요."
    ok, item_id, how = enqueue(cmd)
    if not ok:
        return False, "⚠️ 큐 등록 실패: %s\n▶ %s" % (_clean(how, 140), cmd)
    return True, "🚀 큐에 넣었습니다 — %s%s\n▶ %s\n(봇이 30초 안에 실행합니다)" % (
        item_id, " · " + how if how and how != "pushed" else "", cmd)


# ---------------------------------------------------------------------------
# 상태 문구 · 텔레그램 명령
# ---------------------------------------------------------------------------

def _rec_line(rec: Dict[str, Any]) -> str:
    try:
        at = datetime.fromisoformat(str(rec.get("at") or ""))
        when = at.strftime("%m-%d %H:%M")
    except ValueError:
        when = str(rec.get("at") or "-")[:16]
    mark = "✅" if rec.get("ok") else "❌"
    return "%s %s %s · QA %s%s" % (mark, when, "정기" if rec.get("trigger") == "schedule" else "수동",
                                   rec.get("qa") or "-",
                                   " · " + _clean(rec.get("idea"), 60) if rec.get("idea") else "")


def status_text() -> str:
    st = _state()
    on = enabled(st)
    lst = slots()
    last = st.get("last_auto_run") or {}
    hist = [h for h in (st.get("auto_history") or []) if isinstance(h, dict)][-3:]
    lines = ["🍉 수박이 자율 점검 상태",
             "%s · 매일 %s · 다음 %s" % ("켜짐" if on else "꺼짐", ", ".join(lst), next_slot(state=st)),
             "라이브 QA: %s · 아이디어: %s" % ("켜짐" if qa_live() else "로컬", "켜짐" if idea_on() else "꺼짐"),
             "마지막 정기: " + (_rec_line(last) if last else "없음")]
    if hist:
        lines.append("최근 기록:")
        lines += ["  " + _rec_line(h) for h in hist]
    if busy():
        lines.append("지금은 " + busy() + " — 큐가 끝난 뒤 실행합니다")
    lines.append("켜고 끄기: /autoloop off · on / 지금 실행: /autoloop run")
    return "\n".join(lines)[:TG_LIMIT]


def command(rest: str = "") -> str:
    """텔레그램 `/autoloop [run|status|on|off]`."""
    arg = (rest or "").strip().lower()
    if arg in ("status", "상태", "?"):
        return status_text()
    if arg in ("on", "켜", "켜기", "시작"):
        set_enabled(True)
        return "✅ 자율 점검을 켰습니다 · 매일 %s" % ", ".join(slots())
    if arg in ("off", "꺼", "끄기", "중지", "정지"):
        set_enabled(False)
        return "⏸ 자율 점검을 껐습니다. 다시 켜려면 /autoloop on"
    if arg not in ("", "run", "now", "지금", "once", "test", "테스트"):
        return "형식: /autoloop [run|status|on|off]"
    rep = run_once(trigger="manual")
    return rep.get("text") or "(결과 없음)"


# ---------------------------------------------------------------------------
# 봇 루프에서 부르는 진입점
# ---------------------------------------------------------------------------

def tick(send: Optional[Callable] = None, now: Optional[datetime] = None) -> Optional[Dict[str, Any]]:
    """지금이 슬롯이면 한 회차 돌리고 텔레그램으로 보고한다. 아니면 None."""
    now = now or datetime.now()
    try:
        slot = due_slot(now)
        if not slot:
            return None
        rep = run_once(trigger="schedule", slot=slot, send=send)
        if rep.get("skipped"):
            print("[자율] %s — %s" % (slot, rep["skipped"]), flush=True)
            return rep
        if send:
            try:
                send(rep.get("text") or "", keyboard(rep))
            except Exception as e:
                print("[자율] 보고 전송 실패: %s" % e, flush=True)
        print("[자율] %s 회차 완료 ok=%s" % (slot, rep.get("ok")), flush=True)
        return rep
    except Exception as e:
        print("[자율] tick 오류: %s: %s" % (type(e).__name__, e), flush=True)
        return None


if __name__ == "__main__":
    print(status_text())
