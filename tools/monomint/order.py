"""대표님 텔레그램 지시 → 릴레이 우체통. AI 를 쓰지 않는다(배정은 아래 규칙표만).

대표님 개인 대화에서만 부른다(tg_bot._owner_message). 단톡방·인박스·버튼에서는 실행하지 않는다.
지시는 `<data_root>/jjokko/outbox/` 에 P0 JSON 1개로 넣는다. 릴레이(Monomint.Skills/relay)가 검증해
가져가고, 결과는 릴레이가 텔레그램으로 돌려준다. 노션에는 접수 1줄만 남기며, 실패해도 지시는 그대로 간다.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import re
import subprocess
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from tools.monomint import router

PAGE = "433e8ab3314b81048b55c4bcd966a8d1"
GUARD = Path.home() / "MonomintServer/bin/guard.py"
RELAY_ENV = Path.home() / ".monomint-relay.env"
PAUSE = Path.home() / ".monomint-relay-pause"
RELAY_LOG = Path("/tmp/monomint-relay.log")
SERVICE = "com.monomint.relay"
KST = timezone(timedelta(hours=9))
MAX = 3000
STALE_MIN = 10          # 엔진 로그가 이만큼 멈춰 있으면 다시 켠다(정상은 30초마다 기록)
RESTART_EVERY = 3600    # 자동 재시작은 1시간에 1번까지

NAMES = {"햄찌": "hamzzi", "여왕": "queen1", "부엉": "browser_cdp", "점박": "jeombak", "쪼꼬": "jjokko", "토리": "tori"}
LABELS = {v: k for k, v in NAMES.items()}
# 이름이 없을 때: 위에서부터 처음 맞는 줄. 끝까지 안 맞으면 코드 담당.
ROUTES = (
    (r"스킬.*(?:추가|등록|넣)", "queen1"),
    (r"조사|찾아|알아봐|레퍼런스|시장|경쟁|트렌드", "browser_cdp"),
    (r"스레드|인스타|페이스북|페북|sns|노션", "jjokko"),
    (r"설계|기획|판정|검토|리뷰|계획", "queen1"),
)
REPOS = (
    (r"릴레이|자동화|시스템|규칙|스킬", "Monomint.Skills"),
    (r"허브|블로그|애드센스|첫 ?페이지|사이트맵", "monomint-lab.github.io"),
    (r"게임|별수없다|킹받는|밀당|고양이 상자|너만 다름|(?<![\d/:.#-])(?:0[1-9]|1\d|2[01])(?![\d/:.%-]|시|분|일|월|개|건|초|명)", "Monomint.Web-Arcade"),
)
RESERVED = ((r"삼국", "15 삼국 대행진은 소피 전담"), (r"세계 ?신화|신화 카드", "16 세계 신화 카드는 여왕2 전담"))
RULES = ("\n\n[대표님 직접 지시] 이 일만 끝낸다. 쉬운 한국어로 결과부터 3줄 안에 적고 링크를 붙인다. "
         "결제·계정·로그인·도메인·삭제·가격·외부 게시는 직접 하지 말고, 바로 할 수 있게 준비한 뒤 '승인 필요'로 보고한다. "
         "코드는 최신 main 에서 새 브랜치로 PR 1개를 만들고, 자기 PR 은 머지하지 않는다.")
HELP = """대표님 명령 (이 대화창에서만)
/지시 01 별수없다 시작 버튼 키워줘 — 맨 앞에 넣고, 끝나면 결과를 보냅니다
햄찌 … · 여왕 … · 부엉 … · 점박 … · 쪼꼬 … — 담당을 정해서 시키기
/진행 — 지금 하는 일, 기다리는 일, 최근 실패
/토큰 — 담당별 사용 가능 여부, 오늘 쓴 양, 한도 풀리는 시각
/멈춰 — 새 작업 출발 중지(하던 일은 끝냅니다)
/다시 — 다시 시작"""
USAGE = "이렇게 보내 주세요: /지시 01 별수없다 시작 버튼 키워줘"
_COMMANDS = {"/지시": "order", "/order": "order", "/진행": "progress", "/멈춰": "pause", "/다시": "resume", "/명령": "help",
             "/토큰": "usage"}
_NAME_RE = re.compile(r"(%s)(?:이|아|야)?[\s,:]+(?=\S)" % "|".join(NAMES))
_last_restart = 0.0


def _command(text: str) -> str:
    return _COMMANDS.get(((text or "").split(maxsplit=1) or [""])[0], "")


def is_order(text: str) -> bool:
    """대표님 개인 대화 전용 `/명령` 인가."""
    return bool(_command(text))


def wants(text: str) -> bool:
    """대표님 개인 대화에서 여기로 와야 하는 말인가(`/명령` 또는 '햄찌 …')."""
    return is_order(text) or bool(_NAME_RE.match(text or ""))


def handle(text: str) -> str:
    kind = _command(text)
    if kind == "progress":
        return progress()
    if kind == "usage":
        return usage()
    if kind == "pause":
        PAUSE.touch()
        return "새 작업 출발을 멈췄습니다. 하던 일은 끝까지 합니다. 다시 켜려면 /다시"
    if kind == "resume":
        PAUSE.unlink(missing_ok=True)
        wake()
        return "다시 시작했습니다."
    if kind == "help":
        return HELP
    return register(text)


# ---------------------------------------------------------------------------
# 지시 → 작업
# ---------------------------------------------------------------------------

def _first(table, text: str) -> str:
    return next((value for pattern, value in table if re.search(pattern, text, re.I)), "")


def plan(text: str, now: datetime) -> dict | str:
    """작업 dict, 또는 대표님께 돌려줄 안내 문장."""
    body = text.strip()
    if is_order(body):
        body = "".join(body.split(None, 1)[1:]).strip()
    named = _NAME_RE.match(body)
    if named:
        body = body[named.end():].strip()
    if not body:
        return USAGE
    if len(body) > MAX:
        return f"[실패] {MAX}자를 넘습니다. 나눠서 보내 주세요."
    reserved = "" if named else _first(RESERVED, body)
    if reserved:
        return f"{reserved}이라 자동으로 넣지 않았습니다. 그 창에 직접 말씀하시거나, 담당을 정해 다시 보내 주세요(예: 햄찌 …)."
    target = NAMES[named.group(1)] if named else (_first(ROUTES, body) or "hamzzi")
    digest = hashlib.sha1(body.encode("utf-8")).hexdigest()[:4]
    return {"id": f"{now:%m%d-%H%M}-owner-{digest}", "title": re.sub(r"\s+", " ", body)[:80], "target": target,
            "repo": _first(REPOS, body), "priority": "P0", "grade": "A", "prompt": body + RULES,
            # owner-auto: 담당을 지정하지 않으셨다 → 바쁘거나 한도면 릴레이가 다른 코드 담당으로 넘긴다
            "created_by": "owner" if named else "owner-auto", "created_at": now.isoformat(timespec="seconds")}


def data_root() -> Path | None:
    raw = os.environ.get("MONOMINT_DATA_ROOT", "")
    if not raw and RELAY_ENV.exists():
        found = re.search(r"^\s*(?:export\s+)?MONOMINT_DATA_ROOT\s*=\s*[\"']?([^\"'\n]+)",
                          RELAY_ENV.read_text(encoding="utf-8"), re.M)
        raw = found.group(1).strip() if found else ""
    root = Path(raw).expanduser() if raw else None
    return root if root and root.is_dir() else None


def register(text: str, now: datetime | None = None) -> str:
    job = plan(text, now or datetime.now(KST))
    if isinstance(job, str):
        return job
    root = data_root()
    if root is None:
        return "[실패] 작업 폴더(외장하드)를 찾지 못해 넣지 못했습니다. 맥미니의 외장하드 연결을 확인해 주세요."
    box = root / "jjokko" / "outbox"
    name = job["id"] + ".json"
    if (box / name).exists() or (box.parent / "outbox_done" / name).exists():
        return "방금 같은 지시를 이미 받았습니다."
    try:
        box.mkdir(parents=True, exist_ok=True)
        tmp = box / f".tmp-{name}"
        tmp.write_text(json.dumps(job, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, box / name)  # 반쯤 쓴 파일을 릴레이가 읽지 않게
    except OSError as e:
        return f"[실패] 지시를 저장하지 못했습니다({type(e).__name__}). 다시 보내 주세요."
    wake()
    who = LABELS[job["target"]] + ("" if job["created_by"] == "owner" else " (바쁘면 다른 담당)"
                                   if job["target"] in ("hamzzi", "queen1") else "")
    note = "\n지금은 멈춤 상태라 /다시 를 보내시면 시작합니다." if PAUSE.exists() else ""
    return f"접수했습니다.\n담당: {who}\n내용: {job['title']}\n번호: {job['id']}\n끝나면 결과를 여기로 보냅니다.{note}"


# ---------------------------------------------------------------------------
# 엔진 깨우기 · 멈춤 감시 · 진행
# ---------------------------------------------------------------------------

def _launchctl(*args: str) -> bool:
    try:
        return subprocess.run(["launchctl", *args], capture_output=True, timeout=15).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def wake() -> None:
    """쉬고 있으면 바로 깨운다. 이미 돌고 있으면 아무 일도 없다(-k 를 쓰지 않는다)."""
    _launchctl("kickstart", f"gui/{os.getuid()}/{SERVICE}")


def _idle_min() -> float | None:
    try:
        return (time.time() - RELAY_LOG.stat().st_mtime) / 60
    except OSError:
        return None


def watchdog() -> str:
    """엔진이 조용히 멈췄으면 다시 켜고 알릴 문장을 돌려준다. 정상이면 빈 문자열."""
    global _last_restart
    if RELAY_ENV.exists() and data_root() is None and time.time() - _last_restart >= RESTART_EVERY:
        _last_restart = time.time()
        return "[주의] 외장하드가 보이지 않아 작업을 시작할 수 없습니다. 맥미니의 외장하드 연결을 확인해 주세요."
    idle = _idle_min()
    if idle is None or idle < STALE_MIN or time.time() - _last_restart < RESTART_EVERY:
        return ""
    _last_restart = time.time()
    ok = _launchctl("kickstart", "-k", f"gui/{os.getuid()}/{SERVICE}")
    return f"[주의] 작업 엔진이 {idle:.0f}분째 조용해서 " + (
        "다시 켰습니다." if ok else "다시 켜려 했지만 실패했습니다. 맥미니 확인이 필요합니다.")


def _relay_file(name: str) -> Path | None:
    """릴레이 폴더의 파일. 사본이 둘이면 더 최근 것."""
    root = data_root()
    found = [p for p in ((root / "Monomint.Skills/relay" / name) if root else None,
                         Path.home() / "Monomint/Monomint.Skills/relay" / name) if p and p.exists()]
    return max(found, key=lambda p: p.stat().st_mtime) if found else None


def _when(raw) -> datetime | None:
    try:
        t = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
    except ValueError:
        return None
    return (t if t.tzinfo else t.replace(tzinfo=KST)).astimezone(KST)


def _amount(n: int) -> str:
    return f"{n / 10000:.1f}만" if n >= 10000 else f"{n:,}"


def usage(now: datetime | None = None) -> str:
    """담당별 오늘 실사용량과 한도 상태. 남은 %는 알 수 없으므로 지어내지 않는다."""
    now = now or datetime.now(KST)
    board_path, results = _relay_file("state/TOKEN_BOARD.json"), _relay_file("results")
    if results is None:
        return "작업 기록을 찾지 못해 사용량을 볼 수 없습니다."
    try:
        board = json.loads(board_path.read_text(encoding="utf-8")).get("agents") or {} if board_path else {}
    except (OSError, ValueError):
        board = {}
    days = {now.date(): {}, (now - timedelta(days=1)).date(): {}}
    oldest = (now - timedelta(days=2)).timestamp()
    for path in results.glob("*.json"):
        try:
            if path.stat().st_mtime < oldest:
                continue
            res = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        done = _when(res.get("finished_at")) if isinstance(res, dict) else None
        if not done or done.date() not in days:
            continue
        row = days[done.date()].setdefault(res.get("target"), {"jobs": 0, "tokens": 0, "known": 0})
        row["jobs"] += 1
        if isinstance(res.get("usage"), dict):
            row["known"] += 1
            row["tokens"] += sum(int(res["usage"].get(k) or 0) for k in ("input_tokens", "output_tokens"))
    today, before = days.values()

    def left(target: str) -> str:
        """확인된 한도 숫자만. 창에서 받은 사용률, 없으면 토큰판에 적힌 남은 양."""
        path = _relay_file(f"state/quota/{target}.json")
        try:
            saved = json.loads(path.read_text(encoding="utf-8")) if path else {}
            parts = [f"{name} {row['used']}% 사용" for key, name in (("five_hour", "5시간"), ("seven_day", "주간"))
                     if (row := saved.get("windows", {}).get(key)) and (row.get("resets_at") or 0) > now.timestamp()]
            if parts:
                return f" · {', '.join(parts)}({datetime.fromtimestamp(saved['checked_at'], KST):%m-%d %H:%M} 확인)"
        except (OSError, ValueError, KeyError, TypeError):
            pass
        note = re.search(r"(\d+)% ?remaining|(\w+ \d+/\d+)", str((board.get(target) or {}).get("quota_note") or ""))
        return f" · 토큰판 기록: {note.group(1) + '% 남음' if note.group(1) else note.group(2)}(확인 시각 모름)" if note else ""

    lines = [f"토큰 상황 {now:%m-%d %H:%M}"]
    for target in ("hamzzi", "queen1", "browser_cdp", "jeombak", "jjokko", "tori"):
        until = _when((board.get(target) or {}).get("cooldown_until"))
        state = f"한도로 쉬는 중, {until:%m-%d %H:%M}에 풀림" if until and until > now else "사용 가능"
        row = today.get(target) or {"jobs": 0, "tokens": 0, "known": 0}
        line = f"{LABELS[target]}: {state} · 오늘 {row['jobs']}건"
        if target in ("hamzzi", "queen1"):
            old = before.get(target) or {}
            line += f" · {_amount(row['tokens'])} 토큰" if row["known"] else " · 토큰 기록 아직 없음"
            line += f" (어제 {_amount(old['tokens'])})" if old.get("known") else ""
        lines.append(line + left(target))
    return "\n".join(lines + ["", "토큰 양은 엔진이 시킨 작업만 셉니다. 클로드 사용률은 그 계정의 클로드 창이 열려 있을 때 갱신됩니다."])


def progress() -> str:
    lines = ["멈춤 상태입니다. 다시 켜려면 /다시"] if PAUSE.exists() else []
    idle = _idle_min()
    lines.append("엔진 상태: 확인 못 함" if idle is None else
                 f"엔진 상태: {idle:.0f}분째 조용함" if idle >= STALE_MIN else "엔진 상태: 정상")
    state = _relay_file("STATE.md")
    if state is None:
        return "\n".join(lines + ["작업 현황 파일을 찾지 못했습니다."])
    text = state.read_text(encoding="utf-8")
    return "\n".join(lines) + "\n\n" + re.sub(r"^#+ ", "", text, flags=re.M).replace("Relay STATE\n\n", "").strip()


# ---------------------------------------------------------------------------
# 노션 접수 1줄 (공개 현황판에 나오므로 검사하지 못하면 올리지 않는다)
# ---------------------------------------------------------------------------

def _problems(text: str) -> list[str]:
    spec = importlib.util.spec_from_file_location("mm_guard", GUARD)
    g = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(g)
    words = [w.strip() for w in g.lines(g.CONF / "guard-words.txt") if w.strip() and not w.startswith("#")]
    return g.problems("", text, words, g.secrets())


def _api(method: str, path: str, body: dict | None = None) -> dict:
    token = router.load_env().get("NOTION_TOKEN", "")
    if not token:
        raise RuntimeError("노션 키 없음")
    req = urllib.request.Request(
        "https://api.notion.com/v1/" + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {token}", "Notion-Version": "2022-06-28",
                 "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def mirror(reply: str, now: datetime | None = None) -> bool:
    """접수 답장을 노션 작업 기록에 1줄로 남긴다. 지시가 아니거나 실패하면 False."""
    got = re.search(r"담당: (\S+).*\n내용: (.+)\n번호: (\S+)", reply)
    if not reply.startswith("접수했습니다.") or not got:
        return False
    line = f"[접수→{got.group(1)}] {(now or datetime.now(KST)):%m-%d %H:%M} · 대표님 · {got.group(2)} · {got.group(3)}"
    try:
        if _problems(line):
            return False
        top = _api("GET", f"blocks/{PAGE}/children?page_size=1")["results"][0]
        _api("PATCH", f"blocks/{PAGE}/children", {"after": top["id"], "children": [{
            "object": "block", "type": "bulleted_list_item",
            "bulleted_list_item": {"rich_text": [{"type": "text", "text": {"content": line}}]}}]})
        return True
    except Exception as e:
        print(f"[노션 접수 기록 실패] {type(e).__name__}", flush=True)
        return False
