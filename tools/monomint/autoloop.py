"""자율 루프 — 시키지 않아도 스스로 일하고 보고한다.

`tg_bot.py`는 30초마다 `inbox.json`을 확인해 큐에 든 명령만 실행한다. 큐가 비어 있으면
이 모듈이 대신 일을 만든다. 두 갈래가 있다.

    정기 회차   AUTONOMOUS_HOURS(기본 08:00,20:00)에 pull → 라이브 QA → 트렌드 → 아이디어 1건
    상시 회전   큐가 비고 유휴 시간이 차면(기본 5분) 타겟 하나를 골라 개선 1건을 **실제로 실행**

    tick(send)            봇 메인 루프가 30초마다 부른다. 정기 슬롯이면 그 회차, 아니면 상시 회전.
    run_once(...)         정기 한 회차(점검·트렌드·아이디어 보고)
    cycle_once(...)       상시 회전 한 회차(타겟 1개 개선 → QA → 커밋·푸시 / 실패하면 되돌림)
    idle_due(now)         지금 상시 회전을 돌릴 때인가
    next_target(now)      커서 다음 타겟(쿨다운은 건너뛴다)
    command(rest)         `/autoloop [run|cycle|status|on|off|always on|off]`
    press(token, accept)  보고 메시지의 [큐에 넣기]/[건너뛰기] 버튼
    due_slot(...)         지금 실행할 슬롯(없으면 None) — 중복 실행 방지의 핵심

상시 회전의 순서(Backlog · Round-Robin)
    01-orbit-merge → 02-salary-2027 → 03-five-sec → 04-quick-decision →
    Monomint.Tools → Monomint.ReviewReply → Monomint.ClipBrief → monomint-lab.github.io → 처음으로.
    앱은 qa.py를 통과해야만, 저장소는 문법·구조 점검을 통과해야만 커밋·푸시된다. 실패하면
    스냅샷(또는 적용 전 파일)으로 되돌리고, 같은 타겟이 연속 `AUTOLOOP_FAIL_LIMIT`(기본 2)회
    실패하면 `AUTOLOOP_COOLDOWN_MIN`(기본 120분) 동안 건너뛴다(무한 에러 루프 방지).

설정(환경변수 또는 `~/.config/monomint/.env`, `router.load_env()`가 둘 다 읽는다)

    AUTONOMOUS_LOOP=1              자율 루프 사용(기본 1, 0/off/false/no면 끔 · 정기·상시 함께)
    AUTONOMOUS_HOURS=08:00,20:00   정기 실행 시각(기본 하루 두 번)
    AUTONOMOUS_QA_LIVE=1           라이브 QA(1) / 로컬 서버 검증(0)
    AUTONOMOUS_IDEA=1              무료 AI 아이디어·지시 생성(0이면 QA·트렌드만, 토큰 0)
    AUTONOMOUS_GRACE_MIN=720       예정 시각을 놓쳤을 때 따라잡는 한도(분)
    AUTOLOOP_ALWAYS_ON=0           상시 회전(기본 꺼짐 — 이어하기는 릴레이가 맡는다)
    AUTOLOOP_IDLE_MIN=5            큐가 빈 뒤 다음 작업까지 기다리는 분
    AUTOLOOP_FAIL_LIMIT=2          같은 타겟 연속 실패 한도 → 쿨다운
    AUTOLOOP_COOLDOWN_MIN=120      쿨다운 분
    AUTOLOOP_ALLOW_LOCAL=0         기본 0 = 클라우드 무료 API 전담(올라마·Gemini CLI로 안 떨어짐)
                                   1이면 로컬까지 허용(예전 동작) — `cli auto-loop --allow-local`도 같은 뜻

`/autoloop off`(또는 `on`)는 `state.json`의 `auto_loop.enabled`에, `/autoloop always off`는
`auto_loop.always_on`에 남겨 환경변수보다 우선한다. 재시작해도 유지되고, 환경변수는 건드리지 않는다.

텔레그램(429 방지)
    상시 회전은 **배포에 성공한 1회만 짧은 한 줄**을 보내고, 실패는 콘솔 로그에만 남긴다.
    예외적으로 같은 타겟이 연속 실패해 쿨다운에 들어갈 때만 한 통 알린다. 그마저도 1시간에
    `TG_PER_HOUR`(6)통을 넘지 않는다.

중복 실행 방지
    `state.json`의 `last_auto_run`(날짜·슬롯)으로 같은 슬롯을 두 번 돌지 않는다.
    실행 전에 슬롯을 먼저 `last_auto_run`에 적어 두므로, 회차가 중간에 죽어도 30초마다
    무한 재시도하지 않는다. `.autoloop.lock`으로 CLI와 봇의 동시 실행을 막고,
    `inbox.json`에 `pending`/`running` 항목이 있거나 `.inbox.lock`이 살아 있으면
    이번 차례는 건너뛴다(큐가 우선). 상시 회전도 같은 락·큐 규칙을 지키며,
    `auto_loop.last_cycle_at`으로 유휴 시간을 잰다.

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

# 상시 회전(Always-Busy) 기본값 — 환경변수나 state의 스위치로 바꾼다.
DEFAULT_IDLE_MIN = 5        # 큐가 빈 뒤 다음 작업까지 기다리는 분
DEFAULT_FAIL_LIMIT = 2      # 같은 타겟 연속 실패 한도 → 쿨다운
DEFAULT_COOLDOWN_MIN = 120  # 쿨다운 분
TG_PER_HOUR = 6             # 상시 회전이 1시간에 보내는 텔레그램 최대 통수(429 방지)
CYCLE_HISTORY = 20
RUNNING_STALE = 2700        # 45분 넘게 running인 인박스 항목은 죽은 실행으로 본다

# 순환 타겟 — 앱 앱 앱 앱 → 저장소 저장소 저장소 저장소 순서로 돌아간다.
# `ideas`는 AI(무료·올라마)가 죽어 있을 때도 일이 멈추지 않게 하는 고정 지시다.
TARGETS: Tuple[Dict[str, Any], ...] = (
    {"key": "app:01-orbit-merge", "kind": "app", "slug": "01-orbit-merge",
     "label": "01 오비트 머지", "focus": "게임 체류시간·재방문·공유·SEO",
     "ideas": ("결과 화면에 이번 판 점수와 최고 기록을 한 줄로 공유하는 버튼을 넣어라",
               "시작 전 화면에 3초 안에 규칙을 알 수 있는 한 줄 안내를 넣어라",
               "게임 오버 화면에 '한 판 더' 버튼과 오늘 최고 점수를 함께 보여라")},
    {"key": "app:03-five-sec", "kind": "app", "slug": "03-five-sec",
     "label": "03 5초 감각", "focus": "게임 체류시간·재도전·공유",
     "ideas": ("도전장 결과 화면에 친구에게 보낼 수 있는 공유 링크를 넣어라",
               "기록 갱신 때 다음 도전을 바로 시작하는 버튼을 함께 보여라",
               "첫 화면에 최고 기록과 도전 난이도 선택을 한 줄로 보여라")},
    {"key": "app:04-quick-decision", "kind": "app", "slug": "04-quick-decision",
     "label": "04 1초 결정", "focus": "도구 체류시간·결과 공유·SEO",
     "ideas": ("결과 직후 '다시 돌리기'와 '결과 복사' 버튼을 함께 보여라",
               "고르는 항목을 직접 입력해 추가할 수 있는 입력칸을 보태라",
               "최근에 낸 결정 3개를 한 줄씩 보여주는 기록 블록을 넣어라")},
    {"key": "repo:Monomint.Tools", "kind": "repo", "repo": "%s/Monomint.Tools" % repos.OWNER,
     "label": "Monomint.Tools (고정비 누수)", "focus": "고정비·구독 누수 진단기(LeakFinder)의 수익화·검색 유입·체류시간",
     "ideas": ("결과 리포트의 복사·공유 안내 문구를 한 줄 더 명확하게 다듬어라",
               "체크리스트 상단 힌트 문구를 더 읽기 쉽게 다듬어라",
               "자주 묻는 질문(FAQ) 답변 문구 중 한 줄을 더 구체적으로 보강하라")},
    # ReviewReply(계약서 검사)는 문구 하나하나가 법률 조언이라 자동 순환에서 제외(2026-12-15)
    {"key": "repo:Monomint.ClipBrief", "kind": "repo", "repo": "%s/Monomint.ClipBrief" % repos.OWNER,
     "label": "Monomint.ClipBrief (회의비용)", "focus": "회의 비용 타이머·내 진짜 시급 계산기의 체류시간·검색 유입·공유",
     "ideas": ("회의 비용 타이머 결과 공유 안내 문구를 한 줄 보강하라",
               "시급 계산기 입력 힌트 한 줄을 더 알기 쉽게 다듬어라",
               "자주 묻는 질문(FAQ) 답변 중 한 줄을 더 실용적으로 보강하라")},
    {"key": "repo:Monomint.Services", "kind": "repo", "repo": "%s/Monomint.Services" % repos.OWNER,
     "label": "Monomint.Services (도구함)", "focus": "도구함(02 월급 비교기·05 프롬프트 조립기)의 검색 유입·체류시간·SEO",
     "ideas": ("도구함 소개 문구 한 줄을 검색 유입에 맞게 다듬어라",
               "각 도구 카드의 한 줄 설명을 더 직관적으로 다듬어라",
               "자주 묻는 질문이나 안내 문구를 한 줄 보강하라")},
    # monomint-lab.github.io (루트 허브)는 애드센스 심사 중 훼손 방지를 위해 자동 순환에서 제외
)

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


def _num(key: str, default: int, low: int = 0, high: int = 100000) -> int:
    try:
        return min(high, max(low, int(cfg(key, str(default)))))
    except ValueError:
        return default


def idle_min() -> int:
    """큐가 빈 뒤 다음 작업을 만들기까지 기다리는 분(기본 5분)."""
    return _num("AUTOLOOP_IDLE_MIN", DEFAULT_IDLE_MIN, low=1, high=1440)


def fail_limit() -> int:
    """같은 타겟을 몇 번 연속 실패하면 쿨다운으로 보낼지(기본 2)."""
    return _num("AUTOLOOP_FAIL_LIMIT", DEFAULT_FAIL_LIMIT, low=1, high=10)


def cooldown_min() -> int:
    """연속 실패한 타겟을 쉬게 하는 분(기본 120)."""
    return _num("AUTOLOOP_COOLDOWN_MIN", DEFAULT_COOLDOWN_MIN, low=1, high=10080)


def always_on(state: Optional[Dict[str, Any]] = None) -> bool:
    """상시 회전이 켜져 있는가. state의 스위치가 있으면 그것, 없으면 AUTOLOOP_ALWAYS_ON(기본 꺼짐).

    릴레이(Monomint.Skills/relay)가 같은 저장소에 일을 넣으므로, 서로 모르는 두 일꾼이 한 파일을 고치지 않게 끈다.
    """
    st = _state() if state is None else state
    override = (st.get("auto_loop") or {}).get("always_on")
    if isinstance(override, bool):
        return override
    return _truthy(cfg("AUTOLOOP_ALWAYS_ON", "0"), False)


def set_always_on(on: bool) -> Dict[str, Any]:
    st = _state()
    al = st.setdefault("auto_loop", {})
    al["always_on"] = bool(on)
    al["changed_at"] = _now()
    _save(st)
    return st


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
    """큐가 돌고 있으면 이유를, 아니면 빈 문자열. 인박스 작업이 우선이다.

    오래된(45분 초과) `running` 항목은 죽은 실행으로 보고 무시한다 — 그대로 두면
    상시 회전과 정기 회차가 영원히 막힌다(`tg_bot._process_inbox`가 다시 대기로 돌린다).
    """
    items = _load_inbox()
    running = [i for i in items if str(i.get("status")) == "running" and not _stale_running(i)]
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


def _stale_running(item: Dict[str, Any], now: Optional[datetime] = None) -> bool:
    """`running`인 채로 RUNNING_STALE(45분)를 넘긴 항목 — 죽은 실행."""
    if str(item.get("status")) != "running":
        return False
    now = now or datetime.now()
    started = _dt(item.get("started_at") or item.get("created_at"))
    return bool(started and (now - started).total_seconds() > RUNNING_STALE)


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
    return s if len(s) <= limit else s[:limit - 1].rstrip() + "…"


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


# 모델 범위 — 수박이는 기본으로 클라우드 무료 API만 쓴다. 로컬 소형 모델(올라마)로
# 떨어지면 JSON이 깨지고 같은 문장을 반복하는 일이 있어, 그런 작업은 `ollama_worker.py`가
# 따로 맡는다. 1이면 예전처럼 로컬 폴백까지 허용한다.
ALLOW_LOCAL_ENV = "AUTOLOOP_ALLOW_LOCAL"


def allow_local() -> bool:
    """AUTOLOOP_ALLOW_LOCAL=1이면 로컬(올라마·Gemini CLI)까지 허용. 기본은 클라우드 전담."""
    return _truthy(cfg(ALLOW_LOCAL_ENV, ""), default=False)


def ask_cloud(prompt: str, max_tokens: int, temperature: float, use_cache: bool,
              tier: str = "light", thinking_level: str = "LOW") -> Tuple[str, str]:
    """수박이의 모델 호출 — 기본은 클라우드 무료 API만(로컬 올라마로 떨어지지 않는다).

    `--allow-local`/`AUTOLOOP_ALLOW_LOCAL=1`일 때만 로컬 폴백을 허용한다.
    """
    return router.ask(prompt, max_tokens, temperature, use_cache, tier=tier,
                      thinking_level=thinking_level, cloud_only=not allow_local())


def make_idea(apps: Optional[List[str]] = None,
              trend_titles: Optional[List[str]] = None) -> Tuple[str, str, str]:
    """무료 클라우드 AI로 오늘의 아이디어 1건 → (아이디어, 명령, 모델). 실패하면 빈 값.

    기본은 클라우드 전담이고 `--allow-local`일 때만 올라마까지 닿는다.
    """
    if not idea_on():
        return "", "", ""
    titles = list(trend_titles or [])
    prompt = IDEA_PROMPT.format(
        apps=", ".join(apps or []) or "01-orbit-merge, 02-salary-2027, 03-five-sec, 04-quick-decision",
        trends=" · ".join(titles) or "수집된 트렌드 없음",
    )
    try:
        prov, raw = ask_cloud(prompt, 700, 0.5, True)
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
        return "%s 건너뜀" % mode
    kind = str(qa.get("kind") or ("pass" if qa.get("ok") else "fail"))
    if kind == "pass":
        return "%s PASS · %s페이지 · %ss" % (mode, qa.get("pages") or "-", qa.get("duration") or "-")
    if kind == "observe":
        return "%s [주의] %s" % (mode, _clean(qa.get("text"), 200))
    if kind == "skip":
        return "%s 건너뜀 — %s" % (mode, _clean(qa.get("text"), 200) or "이유 없음")
    return "%s FAIL · %s건" % (mode, len(qa.get("fails") or []))


def format_report(rep: Dict[str, Any]) -> str:
    """텔레그램 보고문. 길면 `tg_bot._send`가 줄 경계에서 나눠 보낸다(내용은 줄이지 않는다)."""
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
        lines.append("건너뜀 — " + _clean(rep["skipped"], 160))
        return "\n".join(lines)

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
        lines.append("트렌드: " + _clean(trends["summary"], 140))
    if rep.get("idea"):
        lines.append("아이디어: " + _clean(rep["idea"], 160))
    elif rep.get("idea_error"):
        lines.append("아이디어 없음 — " + _clean(rep["idea_error"], 120))
    if rep.get("cmd"):
        lines.append("명령: " + rep["cmd"])
        lines.append("아래 버튼을 누르면 큐에 넣고 봇이 실행합니다.")
    elif rep.get("idea"):
        lines.append("(큐 명령을 만들지 못했습니다 — /improve·/build 형식 아님)")

    foot = "전체 %ss" % ("%.0f" % float(rep.get("elapsed") or 0))
    if rep.get("provider"):
        foot += " · " + _clean(rep["provider"], 40)
    lines.append(foot)
    return "\n".join(lines)


def alert_text(rep: Dict[str, Any]) -> str:
    """실패는 요약을 기다리지 않고 바로 한 통 더 보낸다."""
    qa = rep.get("qa") or {}
    repo_name = repos.short(str(rep.get("repo") or ""))
    lines = ["🍉 자율 점검 실패 — %s" % (repo_name or "저장소"),
             "· 점검: %s" % _qa_line(qa, bool(rep.get("live")))]
    for f in (qa.get("fails") or [])[:4]:
        lines.append("· " + _clean(f, 150))
    if (rep.get("pull") or {}).get("ok") is False:
        lines.append("· pull 실패: " + _clean((rep.get("pull") or {}).get("detail"), 140))
    lines.append("이어서 전체 요약을 보냅니다.")
    return "\n".join(lines)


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
                rep["idea_error"] = "무료 클라우드 AI 응답 없음(키·한도 확인 · 로컬은 --allow-local)"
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
    """[큐에 넣기]/[건너뛰기] — callback_data 64바이트 제한 안쪽."""
    if not rep.get("cmd"):
        return None
    token = str(rep.get("id") or "")[:48]
    if not token:
        return None
    return {"inline_keyboard": [[
        {"text": "[큐에 넣기]", "callback_data": "autoq:%s" % token},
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
        return False, "만료된 버튼입니다. /autoloop 로 다시 실행해 주세요."
    try:
        at = datetime.fromisoformat(str(rec.get("at") or ""))
    except ValueError:
        at = None
    if at and (datetime.now() - at) > timedelta(hours=PRESS_TTL_HOURS):
        return False, "%d시간이 지난 제안입니다. /autoloop 로 새로 뽑아 주세요." % PRESS_TTL_HOURS
    if not accept:
        return True, "건너뛰었습니다" + ("\n아이디어: " + _clean(rec.get("idea"), 160) if rec.get("idea") else "")
    cmd = validate_cmd(str(rec.get("cmd") or ""), _apps())
    if not cmd:
        return False, "큐에 넣을 명령이 없습니다. /improve·/build로 직접 지시해 주세요."
    ok, item_id, how = enqueue(cmd)
    if not ok:
        return False, "[실패] 큐 등록 실패: %s\n명령: %s" % (_clean(how, 140), cmd)
    return True, "[큐] 넣었습니다 — %s%s\n명령: %s\n(봇이 30초 안에 실행합니다)" % (
        item_id, " · " + how if how and how != "pushed" else "", cmd)


# ---------------------------------------------------------------------------
# 상시 회전(always-busy) — 큐가 비면 유휴 시간마다 다음 타겟 작업 1건
# 규칙: 새 기능은 페이지에 아직 없는 것만 넣는다(중복 버튼·중복 기능 금지).
# ---------------------------------------------------------------------------

def targets() -> List[Dict[str, Any]]:
    """순환 타겟(앱 → 저장소). 리스트 순서대로 돌고, 끝나면 처음으로 돌아온다."""
    return [dict(t) for t in TARGETS]


def _target_by_key(key: str) -> Optional[Dict[str, Any]]:
    for t in TARGETS:
        if t["key"] == key:
            return dict(t)
    return None


def _dt(text) -> Optional[datetime]:
    try:
        return datetime.fromisoformat(str(text or ""))
    except ValueError:
        return None


def _cooling(st: Dict[str, Any], key: str, now: datetime) -> bool:
    """이 타겟이 연속 실패로 쿨다운 중인가."""
    until = _dt(((st.get("auto_loop") or {}).get("cooling") or {}).get(key))
    return bool(until and now < until)


def _cooling_text(st: Dict[str, Any], now: Optional[datetime] = None) -> str:
    now = now or datetime.now()
    cool = (st.get("auto_loop") or {}).get("cooling") or {}
    live = []
    for key, until in cool.items():
        at = _dt(until)
        if not at or at <= now:
            continue
        left = int((at - now).total_seconds() // 60) + 1
        live.append("%s %d분" % (key.split(":", 1)[-1], left))
    return ", ".join(live)


def next_target(now: Optional[datetime] = None, state: Optional[Dict[str, Any]] = None
                ) -> Tuple[Optional[Dict[str, Any]], int]:
    """커서 다음 타겟(쿨다운은 건너뛴다) → (타겟 또는 None, 인덱스)."""
    now = now or datetime.now()
    st = _state() if state is None else state
    lst = targets()
    if not lst:
        return None, 0
    cur = int((st.get("auto_loop") or {}).get("cursor") or 0) % len(lst)
    for i in range(len(lst)):
        idx = (cur + i) % len(lst)
        if _cooling(st, lst[idx]["key"], now):
            continue
        return lst[idx], idx
    return None, cur


def _advance_cursor(key: str) -> None:
    """실행 전에 커서를 넘겨 둔다(중간에 죽어도 같은 타겟만 반복하지 않게)."""
    lst = targets()
    keys = [t["key"] for t in lst]
    st = _state()
    al = st.setdefault("auto_loop", {})
    idx = keys.index(key) if key in keys else -1
    al["cursor"] = (idx + 1) % max(1, len(keys))
    al["last_target"] = key
    _save(st)


def _last_activity(st: Dict[str, Any]) -> Optional[datetime]:
    """마지막으로 봇이 일한 시각(정기 회차·상시 회전·인박스 처리 가운데 가장 최근)."""
    cands = [_dt((st.get("auto_loop") or {}).get("last_cycle_at")),
             _dt((st.get("last_auto_run") or {}).get("at"))]
    for it in _load_inbox():
        if str(it.get("status")) in ("pending", "running"):
            cands.append(_dt(it.get("done_at") or it.get("started_at") or it.get("created_at")))
    live = [c for c in cands if c]
    return max(live) if live else None


def idle_due(now: Optional[datetime] = None, state: Optional[Dict[str, Any]] = None) -> bool:
    """지금 상시 회전을 한 번 돌릴 때인가(큐 우선·유휴 시간·쿨다운)."""
    now = now or datetime.now()
    st = _state() if state is None else state
    if not (enabled(st) and always_on(st)):
        return False
    if STOP_FILE.exists():
        return False
    if busy():
        return False
    last = _last_activity(st)
    if last and (now - last) < timedelta(minutes=idle_min()):
        return False
    tgt, _idx = next_target(now, st)
    return tgt is not None


NO_DUP_RULE = "이미 있는 버튼·기능·문구는 다시 추가·복제하지 않는다(중복 금지). 새 기능은 지금 페이지에 없는 것만 고른다."

TASK_PROMPT = """너는 1인 웹창업가 Monomint-Lab의 수익 담당이다. 로그인·서버·결제가 없는 정적 사이트를 혼자 운영하고, 수익은 애드센스와 검색 유입, 체류시간이다.
[타겟] {label} ({kind})
[초점] {focus}
[이 타겟에서 이미 한 일]
{history}
지금 바로 실행할 개선 지시를 한국어 한 문장(60자 이내)으로 써라.
조건: 한 번에 코드 몇 줄로 끝나는 작은 변경, 모바일 한 화면에서 확인 가능, 서버·로그인·결제·외부 요청 없음, 과장·감탄 표현 없음.
금지: {nodup} 법률·세금·금액·통계·시점(이번 주·최신·연도) 문구, 검색 키워드 나열, 근거 없는 숫자.
출력은 지시 문장 한 줄만. 머리말·번호·따옴표·설명 금지."""


def _clean_task(raw: str) -> str:
    """모델이 준 한 줄을 명령으로 쓸 수 있게 다듬는다."""
    line = next((ln.strip() for ln in str(raw or "").splitlines() if ln.strip()), "")
    line = _unmark(line)
    line = re.sub(r"^(지시\s*[:：]?|명령\s*[:：]?)\s*", "", line)
    return _clean(_unmark(line), 120)


def make_task(tgt: Dict[str, Any], state: Optional[Dict[str, Any]] = None) -> Tuple[str, str]:
    """타겟 하나의 개선 지시 1건 → (지시, 만든 곳). AI가 죽어 있으면 고정 지시로 이어 간다."""
    st = _state() if state is None else state
    hist = [h for h in ((st.get("auto_loop") or {}).get("cycle_history") or [])
            if isinstance(h, dict) and h.get("target") == tgt["key"]]
    recent = "\n".join("- %s" % _clean(h.get("note") or h.get("instruction") or "", 90)
                       for h in hist[-3:]) or "(없음)"
    if idea_on():
        prompt = TASK_PROMPT.format(label=tgt.get("label") or tgt["key"], kind=tgt.get("kind"),
                                    focus=tgt.get("focus") or "수익화", history=recent,
                                    nodup=NO_DUP_RULE)
        try:
            prov, raw = ask_cloud(prompt, 200, 0.6, False)
            idea = _clean_task(raw)
            if 8 <= len(idea) <= 120:
                return idea, str(prov or "")
        except Exception as e:
            print("[자율] 지시 생성 실패: %s" % e, flush=True)
    ideas = list(tgt.get("ideas") or [])
    if not ideas:
        return "", ""
    pick = ideas[len(hist) % len(ideas)]
    return pick, "고정"


def _is_fail_text(text: str) -> bool:
    """결과 문구가 실패인가 — `[실패]`(새 표기)와 예전 `❌`를 모두 읽는다."""
    head = str(text or "").lstrip()
    return head.startswith(("[실패]", "❌", "⚠"))


def _is_ok_text(text: str) -> bool:
    """결과 문구가 성공인가 — `[완료]`·`QA PASS`(새 표기)와 예전 `✅`를 모두 읽는다."""
    head = str(text or "").lstrip()
    return head.startswith(("[완료]", "✅")) or "QA PASS" in head.splitlines()[0]


def _baseline_ok(tgt: Dict[str, Any]) -> Tuple[bool, str]:
    """고치기 전 상태가 이미 통과하는가(아니면 이번 타겟은 건너뛴다)."""
    if tgt.get("kind") == "repo":
        try:
            from tools.monomint import repo_agent
            text = repo_agent.check(str(tgt["repo"]))
        except Exception as e:
            return False, "%s: %s" % (type(e).__name__, str(e)[:100])
        return (not _is_fail_text(text)), _clean(text.splitlines()[0] if text else "", 120)
    qa = run_qa(repos.ARCADE, qa_live())
    kind = str(qa.get("kind") or ("pass" if qa.get("ok") else "fail"))
    return kind in ("pass", "skip"), _qa_line(qa, qa_live())


def _execute(tgt: Dict[str, Any], instruction: str) -> Dict[str, Any]:
    """지시 1건 실행 → {'ok','ver','note','changed'}. 검증 실패는 반드시 되돌린다."""
    out: Dict[str, Any] = {"ok": False, "ver": "", "note": "", "changed": []}
    if tgt.get("kind") == "repo":
        from tools.monomint import repo_agent
        text = repo_agent.improve(str(tgt["repo"]), instruction)
        out["ok"] = _is_ok_text(text)
        out["note"] = _clean(text, 200)
        return out
    slug = str(tgt.get("slug") or "")
    try:
        from tools.monomint import agent as ag
    except Exception as e:
        out["note"] = "agent 불러오기 실패: %s" % e
        return out
    snap = ag.snapshot_app(slug)
    if not snap:
        out["note"] = "apps/%s/ 가 없다" % slug
        return out
    from tools.monomint import pr_gate
    why = pr_gate.blocked(REPO_ROOT)
    if why:
        out["note"] = "새 작업 보류 — %s" % why
        return out
    try:
        if ag._read_parts(slug) is None:
            res = ag.patch_app(slug, instruction, snap)
        else:
            res = ag.improve_app(slug, instruction)
    except Exception as e:
        ag.revert_app(slug, False, snap)
        out["note"] = "%s: %s" % (type(e).__name__, str(e)[:120])
        return out
    out["ver"] = str(res.get("version") or "")
    out["changed"] = list(res.get("changed") or [])
    out["note"] = _clean(res.get("note") or ", ".join(out["changed"]), 120)
    if not out["changed"]:
        why = "; ".join((res.get("skipped") or [])[:2])
        out["note"] = "적용된 변경 없음" + (" (%s)" % _clean(why, 80) if why else "")
        return out
    if not ag.verify_and_heal(slug):
        undone = ag.revert_app(slug, False, snap)
        rep = ag.last_report(slug)
        first = (rep.get("failed") or ["사유 미기록"])[0]
        out["note"] = ("재시도 상한 %d회 초과 롤백(되돌림: %s) — %s"
                       % (ag.MAX_HEAL_ROUNDS, ", ".join(undone) or "변경 없음", _clean(first, 90)))
        out["gates"] = rep.get("gates") or []
        return out
    try:
        from tools.monomint import tg_bot as tb
        ok, how = tb._commit_paths(
            "feat(%s): %s (%s)" % (slug, _clean(instruction, 60), out["ver"] or "v?"),
            "apps/%s" % slug, "tools/qa.py", "sitemap.xml", "index.html")
    except Exception as e:
        ok, how = False, "%s: %s" % (type(e).__name__, str(e)[:100])
    out["ok"] = bool(ok)
    if ok and "/pull/" in how:
        out["note"] = _clean(out["note"], 80) + " · 확인 후 머지: " + how
    if not ok:
        out["note"] = "QA PASS했지만 PR 올리기 실패: %s" % _clean(how, 100)
    return out


def _touch_cycle(now: Optional[datetime] = None) -> None:
    """유휴 기준 시각만 새로 잡는다(오류로 끝난 회차가 30초마다 재시도되지 않게)."""
    now = now or datetime.now()
    st = _state()
    al = st.setdefault("auto_loop", {})
    al["last_cycle_at"] = now.isoformat(timespec="seconds")
    _save(st)


def _mark_cycle(key: str, ok: bool, note: str = "", now: Optional[datetime] = None,
                ver: str = "", instruction: str = "") -> Dict[str, Any]:
    """회차 결과를 state에 남기고, 연속 실패면 쿨다운을 건다."""
    now = now or datetime.now()
    st = _state()
    al = st.setdefault("auto_loop", {})
    fails = al.get("fails") if isinstance(al.get("fails"), dict) else {}
    cooling = al.get("cooling") if isinstance(al.get("cooling"), dict) else {}
    entered = False
    if ok:
        fails.pop(key, None)
        cooling.pop(key, None)
    else:
        n = int(fails.get(key) or 0) + 1
        fails[key] = n
        if n >= fail_limit():
            cooling[key] = (now + timedelta(minutes=cooldown_min())).isoformat(timespec="seconds")
            fails[key] = 0
            entered = True
    al["fails"] = fails
    al["cooling"] = cooling
    al["last_cycle_at"] = now.isoformat(timespec="seconds")
    hist = [h for h in (al.get("cycle_history") or []) if isinstance(h, dict)]
    hist.append({"at": al["last_cycle_at"], "target": key, "ok": bool(ok), "ver": ver,
                 "note": _clean(note, 120), "instruction": _clean(instruction, 100)})
    al["cycle_history"] = hist[-CYCLE_HISTORY:]
    st["auto_loop"] = al
    _save(st)
    return {"entered_cooldown": entered, "fails": fails.get(key, 0),
            "cooling_until": cooling.get(key, "")}


def _tg_budget(now: Optional[datetime] = None) -> bool:
    """상시 회전 텔레그램 통수 제한(1시간에 TG_PER_HOUR통). 넘으면 조용히 로그만."""
    now = now or datetime.now()
    st = _state()
    al = st.setdefault("auto_loop", {})
    cutoff = now - timedelta(hours=1)
    marks = [t for t in (al.get("tg_times") or []) if isinstance(t, str)]
    alive = [t for t in marks if (_dt(t) or cutoff) > cutoff]
    if len(alive) >= TG_PER_HOUR:
        al["tg_times"] = alive[-TG_PER_HOUR:]
        _save(st)
        return False
    alive.append(now.isoformat(timespec="seconds"))
    al["tg_times"] = alive[-TG_PER_HOUR:]
    _save(st)
    return True


def _cycle_message(tgt: Dict[str, Any], rep: Dict[str, Any], mark: Dict[str, Any]) -> str:
    """성공은 짧은 1줄, 실패는 쿨다운에 들어갈 때만."""
    label = tgt.get("label") or tgt["key"]
    if rep.get("ok"):
        ver = (" " + rep["ver"]) if rep.get("ver") else ""
        return "🍉 [완료] %s%s · %s" % (label, ver, _clean(rep.get("note") or "개선 완료", 90))
    return ("🍉 [주의] %s %d회 연속 실패 — %s\n%d분 동안 이 타겟은 건너뜁니다."
            % (label, max(1, int(mark.get("fails") or 1)),
               _clean(rep.get("note") or rep.get("skipped") or "이유 없음", 100), cooldown_min()))


def cycle_once(send: Optional[Callable] = None, now: Optional[datetime] = None,
               force: bool = False, target: Optional[Dict[str, Any]] = None,
               instruction: str = "") -> Dict[str, Any]:
    """상시 회전 한 회차 — 타겟 1개의 개선 1건을 실제로 실행하고 검증한다."""
    started = time.time()
    now = now or datetime.now()
    rep: Dict[str, Any] = {
        "at": now.isoformat(timespec="seconds"), "id": "cycle-%s" % now.strftime("%Y%m%d-%H%M%S"),
        "trigger": "cycle", "target": "", "ok": False, "skipped": "", "note": "",
        "ver": "", "instruction": "", "provider": "", "pull": {}, "elapsed": 0, "text": "",
    }
    if STOP_FILE.exists():
        rep["skipped"] = "STOP 파일이 있습니다"
        return rep
    if not force:
        why = busy()
        if why:
            rep["skipped"] = why + " — 큐가 끝난 뒤 다시 봅니다"
            return rep
    if not _acquire():
        rep["skipped"] = "다른 자율 작업이 실행 중입니다"
        return rep
    try:
        st = _state()
        tgt = target or next_target(now, st)[0]
        if not tgt:
            rep["skipped"] = "모든 타겟이 쿨다운 중입니다"
            return rep
        rep["target"] = tgt["key"]
        _advance_cursor(tgt["key"])

        repo = str(tgt.get("repo") or repos.ARCADE)
        rep["pull"] = pull_repo(repo)
        base_ok, base_note = _baseline_ok(tgt)
        if not base_ok:
            rep["note"] = "기준선 검증 실패 — " + base_note
            mark = _mark_cycle(tgt["key"], False, rep["note"], now)
            rep["elapsed"] = round(time.time() - started, 1)
            if send and mark.get("entered_cooldown"):
                rep["text"] = _cycle_message(tgt, rep, mark)
            print("[자율·회전] %s 건너뜀 — %s" % (tgt["key"], rep["note"]), flush=True)
            return rep

        idea, prov = make_task(tgt, st)
        rep["instruction"], rep["provider"] = instruction.strip() or idea, prov
        if not rep["instruction"]:
            rep["skipped"] = "지시를 만들지 못했습니다"
            return rep

        res = _execute(tgt, rep["instruction"])
        rep.update({"ok": bool(res.get("ok")), "ver": res.get("ver") or "",
                    "note": res.get("note") or ""})
        mark = _mark_cycle(tgt["key"], rep["ok"], rep["note"], now, rep["ver"], rep["instruction"])
        rep["elapsed"] = round(time.time() - started, 1)
        if rep["ok"]:
            rep["text"] = _cycle_message(tgt, rep, mark)
        elif mark.get("entered_cooldown"):
            rep["text"] = _cycle_message(tgt, rep, mark)
        print("[자율·회전] %s ok=%s %s · %s (%.0fs)" % (tgt["key"], rep["ok"], rep["ver"],
                                                       rep["note"], rep["elapsed"]), flush=True)
        if send and rep["text"] and _tg_budget(now):
            try:
                send(rep["text"])
            except Exception as e:
                print("[자율] 회전 보고 전송 실패: %s" % e, flush=True)
        return rep
    except Exception as e:
        rep["note"] = "실행 오류: %s: %s" % (type(e).__name__, str(e)[:140])
        rep["elapsed"] = round(time.time() - started, 1)
        _touch_cycle(now)          # 같은 오류로 30초마다 재시도하지 않게 유휴 시간을 새로 잡는다
        print("[자율·회전] 오류 — %s" % rep["note"], flush=True)
        return rep
    finally:
        _release()


def cycle_tick(send: Optional[Callable] = None, now: Optional[datetime] = None) -> Optional[Dict[str, Any]]:
    """봇 주기(30초)에서 불린다. 유휴 시간이 찼으면 한 회차 돌린다."""
    now = now or datetime.now()
    if not idle_due(now):
        return None
    return cycle_once(send=send, now=now)


# 예전 코드(patches 이전)에서만 나던 실패 문구 — 상시 회전 코드가 적용되면 고쳐진다.
LEGACY_ERROR_MARKS = (
    "템플릿 마커가 없어 자동 개선할 수 없다",
    "apps/repo:",
    "apps/ 를 찾지 못했다",
)


def revive_legacy_errors(now: Optional[datetime] = None) -> List[str]:
    """예전 코드에서 실패한 개선 항목을 **한 번만** 다시 `pending`으로 되돌린다.

    `agent.patch_app()`·`/improve repo:<이름>`이 없던 버전에서 실패한 `/improve` 항목은
    코드가 새로 적용되면 처리할 수 있다. 예전 코드는 앱 항목을 `error`, `repo:` 항목을
    "apps/repo:tools/ 를 찾지 못했다"는 결과와 함께 `done`으로 마감했으므로 **둘 다** 본다.
    `state.json`의 `auto_loop.revived_at`으로 한 번만 동작하므로 이후의 진짜 실패를
    되살리지 않는다.
    """
    now = now or datetime.now()
    st = _state()
    al = st.setdefault("auto_loop", {})
    if al.get("revived_at"):
        return []
    items = _load_inbox()
    alive = {str(i.get("cmd") or "").strip() for i in items
             if str(i.get("status")) in ("pending", "running")}
    revived: List[str] = []
    for it in items:
        if str(it.get("status")) not in ("error", "done"):
            continue
        cmd = str(it.get("cmd") or "").strip()
        res = str(it.get("result") or "")
        if not cmd.startswith(("/improve", "/개선")):
            continue
        if not any(m in res for m in LEGACY_ERROR_MARKS):
            continue
        if cmd in alive:          # 같은 명령이 이미 대기 중이면 또 넣지 않는다
            continue
        alive.add(cmd)
        it["status"] = "pending"
        it["result"] = None
        it["done_at"] = None
        it["revived_at"] = now.isoformat(timespec="seconds")
        revived.append(str(it.get("id") or ""))
    if revived:
        _save_inbox(items)
    al["revived_at"] = now.isoformat(timespec="seconds")
    _save(st)
    return revived


# ---------------------------------------------------------------------------
# 상태 문구 · 텔레그램 명령
# ---------------------------------------------------------------------------

def _rec_line(rec: Dict[str, Any]) -> str:
    try:
        at = datetime.fromisoformat(str(rec.get("at") or ""))
        when = at.strftime("%m-%d %H:%M")
    except ValueError:
        when = str(rec.get("at") or "-")[:16]
    mark = "[완료]" if rec.get("ok") else "[실패]"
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
             "상시 회전: " + always_line(st),
             "모델: " + ("로컬까지 허용(--allow-local)" if allow_local() else "클라우드 무료 API 전담"),
             "마지막 정기: " + (_rec_line(last) if last else "없음")]
    if hist:
        lines.append("최근 기록:")
        lines += ["  " + _rec_line(h) for h in hist]
    cyc = [h for h in ((st.get("auto_loop") or {}).get("cycle_history") or []) if isinstance(h, dict)][-3:]
    if cyc:
        lines.append("최근 회전:")
        lines += ["  %s %s %s · %s" % ("[완료]" if c.get("ok") else "[실패]", str(c.get("at") or "")[5:16].replace("T", " "),
                                      str(c.get("target") or ""), _clean(c.get("note"), 60)) for c in cyc]
    if busy():
        lines.append("지금은 " + busy() + " — 큐가 끝난 뒤 실행합니다")
    lines.append("켜고 끄기: /autoloop off · on · always on|off / 지금 실행: /autoloop run · cycle")
    return "\n".join(lines)


def always_line(st: Optional[Dict[str, Any]] = None) -> str:
    """상태 한 줄 — 상시 회전 설정·다음 타겟·쿨다운."""
    st = _state() if st is None else st
    if not always_on(st):
        return "꺼짐"
    now = datetime.now()
    nxt, _idx = next_target(now, st)
    parts = ["켜짐", "큐 빈 뒤 %d분마다 1건" % idle_min(),
             "다음 " + ((nxt or {}).get("label") or "없음")]
    cool = _cooling_text(st, now)
    if cool:
        parts.append("쿨다운 " + cool)
    last = _dt((st.get("auto_loop") or {}).get("last_cycle_at"))
    if last:
        parts.append("마지막 %s" % last.strftime("%m-%d %H:%M"))
    return " · ".join(parts)


def command(rest: str = "") -> str:
    """텔레그램 `/autoloop [run|cycle|status|on|off|always on|off]`."""
    arg = (rest or "").strip().lower()
    if arg in ("status", "상태", "?"):
        return status_text()
    if arg.replace(" ", "") in ("alwayson", "상시오", "상시켜", "상시회전켜"):
        set_always_on(True)
        return "[완료] 상시 회전을 켰습니다 — " + always_line()
    if arg.replace(" ", "") in ("alwaysoff", "상시오프", "상시꺼", "상시회전꺼"):
        set_always_on(False)
        return "상시 회전을 껐습니다. 다시 켜려면 /autoloop always on"
    if arg in ("always", "상시", "상시회전"):
        return "상시 회전: " + always_line() + "\n켜기 /autoloop always on · 끄기 /autoloop always off"
    if arg in ("on", "켜", "켜기", "시작"):
        set_enabled(True)
        return "[완료] 자율 점검을 켰습니다 · 매일 %s · 상시 회전 %s" % (", ".join(slots()), "켜짐" if always_on() else "꺼짐")
    if arg in ("off", "꺼", "끄기", "중지", "정지"):
        set_enabled(False)
        return "자율 점검을 껐습니다. 다시 켜려면 /autoloop on"
    if arg in ("cycle", "회전", "상시실행"):
        rep = cycle_once(force=True)
        if rep.get("skipped"):
            return "건너뜀: " + rep["skipped"]
        head = "🍉 상시 회전 1회 — %s" % (rep.get("target") or "-")
        body = []
        if rep.get("instruction"):
            body.append("지시: " + rep["instruction"])
        body.append(("[완료] " if rep.get("ok") else "[주의] ") + _clean(rep.get("note") or "-", 200))
        if rep.get("ver"):
            body.append("버전 " + rep["ver"])
        return "\n".join([head] + body)
    if arg not in ("", "run", "now", "지금", "once", "test", "테스트"):
        return "형식: /autoloop [run|cycle|status|on|off|always on|off]"
    rep = run_once(trigger="manual")
    return rep.get("text") or "(결과 없음)"


# ---------------------------------------------------------------------------
# 봇 루프에서 부르는 진입점
# ---------------------------------------------------------------------------

def tick(send: Optional[Callable] = None, now: Optional[datetime] = None) -> Optional[Dict[str, Any]]:
    """30초마다 불린다. 정기 슬롯이면 그 회차를, 아니면 유휴하면 상시 회전 1회를 돌린다."""
    now = now or datetime.now()
    try:
        slot = due_slot(now)
        if not slot:
            return cycle_tick(send=send, now=now)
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
