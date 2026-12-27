"""텔레그램 원격 에이전트 + GitHub 작업 큐(inbox.json).

명령
    /status  /qa  /improve <slug> <지시>  /build <아이디어>  /measure
    /psi [url]  /indexnow [url…] [--dry-run]  /collect  /models  /help
    /muse [n|status|check] — 쪼꼬(뮤즈) 작업 기록 최근 n건(기본 5)·감시 상태·지금 확인
    /repo [이름·별칭] — 활성 저장소(사이트) 전환
    그 밖의 문장 → 실행 의도로 읽어 [바로 실행]/[취소] 버튼, 잡담이면 전략 대화

방(개인방·단톡방)
    `TELEGRAM_CHAT_ID`에 쉼표로 여러 ID를 넣으면 그 방 전부로 보고한다
    (개인방 `123456789`, 단톡방 `-1001234567890`). 값이 없으면 지금까지처럼
    getUpdates에서 첫 방을 찾아 `.env`에 고정한다. 단톡방에서는 `/명령@봇이름`도
    `/명령`으로 읽고, 명령이나 나를 부른 말에만 답한다(잡담에 끼어들지 않는다).

쪼꼬 감시
    `muse.tick()`이 5분에 한 번 쪼꼬의 작업 기록(`monomint-lab.github.io`의
    `tools/monomint/inbox.json`)을 확인해 새 기록을 텔레그램으로 보고한다. 확인은
    봇 메인 루프에서 인박스·자율 점검과 같은 주기로 불린다.

저장소
    봇은 한 번에 한 저장소를 활성으로 두고 일한다(`state.json`의 `active_repo`).
    Web-Arcade는 이 체크아웃, 나머지는 `~/.cache/monomint-repos/<이름>`에 clone/pull.
    Web-Arcade 전용 `qa.py`는 Web-Arcade일 때만 돌고, 그 밖 저장소는 문법·구조 점검과
    `repo_agent`의 파일 수정·커밋·푸시를 쓴다.

버튼
    인라인 버튼은 `callback_query`로 받아 `answerCallbackQuery`로 응답한다. 버튼에는
    64바이트 제한이 있어 `act:<8자>`·`cancel:<8자>`·`repo:<별칭>`만 싣고, 실제 명령은
    메모리(`PENDING`)에 둔다. 누르면 버튼을 걷어내고 `dispatch(...)`로 실행한다.

작업 큐
    꼬망이 `tools/monomint/inbox.json`에 {"cmd": "...", "status": "pending"} 항목을
    넣고 main에 푸시하면, 이 봇이 30초마다 `git pull --rebase --autostash`로 받아
    실행한다. 실행 전에 상태를 `running`으로 바꿔 커밋·푸시하므로 같은 항목을 두 번
    돌리지 않는다. 끝나면 `done`/`error` + 결과 요약으로 바꿔 커밋·푸시하고, 대표님
    텔레그램으로 결과를 보낸다.

자율 루프
    큐가 비어 있어도 두 갈래로 움직인다. ① **정기 회차** — `AUTONOMOUS_HOURS`(기본 08:00,20:00)에
    pull → 라이브 QA → 트렌드 수집 → 오늘의 아이디어를 돌리고 텔레그램으로 한 통 보고한다.
    보고의 [큐에 넣기]를 누르면 그 명령이 큐에 들어가 30초 뒤 실행된다.
    ② **상시 회전(always-busy)** — 큐가 비고 `AUTOLOOP_IDLE_MIN`(기본 5분)이 지나면 앱·저장소를
    순환하며 개선 1건을 **실제로 실행**한다(`autoloop.cycle_once`). 앱은 qa.py, 저장소는
    문법·구조 점검을 통과해야만 PR로 올라가고(머지는 사람이 한다), 실패하면 스냅샷으로 되돌린 뒤 같은 타겟을
    `AUTOLOOP_FAIL_LIMIT`(2)회 연속 실패 시 `AUTOLOOP_COOLDOWN_MIN`(120분) 쉽다.
    성공은 짧은 1줄만 보내고(1시간 최대 6통), 실패는 콘솔에만 남기되 쿨다운에 들어갈 때만 알린다.

무엇이 실패해도 루프는 죽지 않는다. 429는 텔레그램이 알려준 `retry_after`(최소 30초·최대
300초)만큼, 502·503·504·타임아웃은 12초만큼 쉬었다가 다시 붙고, 쉬는 동안에도 인박스·쪼꼬
감시는 30초 주기로 계속 돈다. 이런 통신 오류는 sendMessage 경고를 쏘지 않고 콘솔에만
남긴다(막힌 상태에서 또 쏘면 차단만 길어진다). 그 밖의 오류는 짧게 요약해 알리고 다음
루프로 넘어간다.
"""

from __future__ import annotations

import hashlib
import json
import os
import queue
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

from tools.monomint import router, notify, tgfmt, agent as ag, cli
from tools.monomint import repos, intent as nlu, pr_gate, repo_agent, muse, order

HIST = Path.home() / ".config" / "monomint" / "chat_history.json"
HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[1]
INBOX = HERE / "inbox.json"
INBOX_REL = "tools/monomint/inbox.json"
LOCK = HERE / ".inbox.lock"
PULL_EVERY = 30
LOCK_STALE = 600
TG_LIMIT = 3800

_lh = lambda: json.loads(HIST.read_text(encoding="utf-8"))[-20:] if HIST.exists() else []
_sh = lambda h: HIST.write_text(json.dumps(h[-20:], ensure_ascii=False, indent=2), encoding="utf-8")

HELP = """🍉 수박이 (MonoMint 텔레그램 봇)
/지시 <내용> — 작업 엔진 맨 앞에 넣고 끝나면 결과를 보냄(대표님 개인 대화에서만)
/진행 · /토큰 · /멈춰 · /다시 · /명령 — 진행 · 사용량 · 새 작업 중지 · 재개 · 명령 안내
/status — 사용량·키·서킷·앱·인박스·활성 저장소
/repo — 활성 저장소 안내 + 저장소 전환 버튼
/repo tools — 이름·별칭으로 전환(등록 밖은 owner/name)
/qa — Web-Arcade는 tools/qa.py 전체 검증, 그 밖 저장소는 문법·구조 점검
/build <아이디어> — 기획→제작→QA (실패하면 자동 되돌림)
/improve <slug> <지시> — 앱 개선→QA (실패하면 자동 되돌림, 통과하면 커밋·푸시)
/improve repo:<이름> <지시> — 다른 저장소를 활성 전환 없이 바로 고친다(tools·review·clip·root)
/collect [검색어] — 내부·GitHub·HN·Reddit 수집
/indexnow [url…] — IndexNow 즉시 색인
/psi [url] — PageSpeed 모바일 점수
/measure — GA4·GSC 일일 측정
/sitecheck [이름] — 공개 서비스 1개 점검(열림·깨진 링크와 그림·검색 제목과 설명·가이드). 09~22시 매시 자동
/상황판 [상태] — 노션 배정상황판 읽기 확인, 상태를 주면 수박이 줄 상태 칸만 바꿈(맥미니 NOTION_TOKEN 필요)
/muse — 쪼꼬(뮤즈) 작업 기록 최근 5건 · /muse 10 · /muse status · /muse check
/autoloop — 자율 점검(정기 QA·트렌드·아이디어) 상태·지금 실행·켜고 끄기
           /autoloop run · status · on · off · always on|off · cycle

/ 없이 보내면 실행 의도로 읽어 [바로 실행] 버튼을 띄웁니다.
예: "03 버튼 좀 키워줘" · "Tools 저장소로 바꿔" · "지금 사이트 괜찮아?"
그 밖의 잡담은 수박이가 전략 대화로 답합니다.
단톡방에서도 /명령@봇이름 으로 쓸 수 있습니다."""

# 상태 표시·대기 버튼
PENDING: dict[str, dict] = {}     # act id → {"cmd", "intent", "summary", "at"}
PENDING_TTL = 3600                # 1시간 지난 카드의 버튼은 실행하지 않는다
PENDING_MAX = 40


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


# ---------------------------------------------------------------------------
# 텔레그램
# ---------------------------------------------------------------------------

def _api(tok, m, p=None, timeout=35):
    req = urllib.request.Request(f"https://api.telegram.org/bot{tok}/{m}",
                                 data=json.dumps(p or {}).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def _tell(text: str, markup: dict | None = None) -> None:
    """텔레그램 전송(토큰을 직접 다루지 않는 경로). 실패해도 예외를 던지지 않는다.

    `notify.send`가 🍉 외 이모지를 정리하고, 긴 글은 줄 경계에서 나눠 보낸다.
    """
    try:
        notify.send(text, markup)
    except Exception as e:
        print(f"[알림 실패] {e}", flush=True)


def _chat_ids() -> list[str]:
    """설정된 모든 방(개인방 + 단톡방). `TELEGRAM_CHAT_ID` 쉼표 구분."""
    try:
        raw = router.load_env().get("TELEGRAM_CHAT_ID") or os.environ.get("TELEGRAM_CHAT_ID", "")
    except Exception:
        raw = os.environ.get("TELEGRAM_CHAT_ID", "")
    return notify.parse_chat_ids(raw)


def _chat_id() -> str:
    """기본 방 하나(개인방). 설정이 없으면 빈 문자열."""
    ids = _chat_ids()
    return ids[0] if ids else ""


def _allowed(my, cid: str) -> bool:
    """이 방의 메시지를 처리해도 되는가. `my`는 방 하나(str) 또는 여러 방(list)."""
    if not cid:
        return False
    if isinstance(my, (list, tuple, set, frozenset)):
        return cid in {str(x).strip() for x in my}
    return cid == str(my or "")


def _send(tok: str, text: str, markup: dict | None = None, chat: str = "") -> bool:
    """sendMessage. chat을 주면 그 방 하나, 안 주면 설정된 모든 방으로 보낸다.

    🍉 외 이모지는 지우고, 긴 글은 줄 경계에서 나눠 보낸다(글씨가 중간에서 끊기지 않게).
    인라인 버튼은 마지막 통에만 실어 카드가 글 끝에 붙게 한다. 한 방이 실패해도 나머지는 보낸다.
    """
    chunks = tgfmt.parts(text, TG_LIMIT)
    if not chunks:
        return False
    targets = notify.parse_chat_ids(chat) if chat else _chat_ids()
    if not tok or not targets:
        _tell("\n\n".join(chunks), markup)
        return False
    ok = False
    for cid in targets:
        for i, chunk in enumerate(chunks):
            payload = {"chat_id": cid, "text": chunk}
            if markup and i == len(chunks) - 1:
                payload["reply_markup"] = markup
            try:
                _api(tok, "sendMessage", payload, timeout=20)
                ok = True
            except Exception as e:
                print(f"[전송 실패] {cid}: {e}", flush=True)
    if not ok:
        _tell("\n\n".join(chunks), markup)
    return ok


def _answer(tok: str, cqid: str, text: str = "", alert: bool = False) -> None:
    """answerCallbackQuery — 버튼을 누르면 반드시 불러야 텔레그램의 시계 아이콘이 멈춘다."""
    if not cqid:
        return
    try:
        _api(tok, "answerCallbackQuery",
             {"callback_query_id": cqid, "text": tgfmt.fit(tgfmt.clean(text), 190), "show_alert": bool(alert)}, timeout=15)
    except Exception as e:
        print(f"[콜백 응답 실패] {e}", flush=True)


def _edit(tok: str, cid: str, mid, text: str, markup: dict | None = None) -> None:
    """카드 문구를 바꾸고 버튼을 걷어낸다(markup 없이 부르면 버튼만 지운다)."""
    if not (cid and mid):
        return
    payload = {"chat_id": cid, "message_id": mid, "text": tgfmt.fit(tgfmt.clean(text), 4000),
               "reply_markup": markup or {"inline_keyboard": []}}
    try:
        _api(tok, "editMessageText", payload, timeout=15)
    except Exception as e:
        print(f"[메시지 수정 실패] {e}", flush=True)


# ---------------------------------------------------------------------------
# 단톡방·명령 파싱 (순수 함수)
# ---------------------------------------------------------------------------

def is_group(chat: dict) -> bool:
    """그룹·슈퍼그룹 방인가(방 ID가 음수이거나 type이 group/supergroup)."""
    chat = chat or {}
    ctype = str(chat.get("type") or "")
    cid = str(chat.get("id") or "")
    return ctype in ("group", "supergroup") or cid.startswith("-")


def command_text(text: str, username: str = "") -> tuple[str, bool]:
    """메시지 → (명령 본문, 나를 부른 메시지인가).

    - `/help@monomint_bot` → `/help` (그룹에서 붙는 봇 이름을 뗀다)
    - 다른 봇을 부른 `/help@other_bot` → ('', False) — 우리 것이 아니다
    - 봇 이름을 아직 모르면( getMe 실패) 붙은 이름을 떼고 우리 명령으로 읽는다
    - `/` 없는 문장에서 `@봇이름`을 부르면 그 이름을 지우고 (문장, True)
    """
    t = str(text or "").strip()
    if not t:
        return "", False
    if t.startswith("/"):
        head, _, rest = t.partition(" ")
        name = ""
        if "@" in head:
            head, _, name = head.partition("@")
        name = name.strip()
        if name and username and name.lower() != str(username).lower():
            return "", False
        return (head + (" " + rest if rest.strip() else "")).strip(), bool(name)
    if username and ("@" + str(username).lower()) in t.lower():
        plain = re.sub(r"@" + re.escape(str(username)), "", t, flags=re.I).strip()
        return plain, True
    return t, False


def should_respond(text: str, chat: dict, username: str = "") -> tuple[str, bool]:
    """(처리할 문장, 답할지). 단톡방에서는 명령과 나를 부른 말에만 답한다."""
    cmd, mentioned = command_text(text, username)
    if not cmd:
        return "", False
    if is_group(chat) and not (cmd.startswith("/") or mentioned):
        return "", False
    return cmd, True


# ---------------------------------------------------------------------------
# git
# ---------------------------------------------------------------------------

def _git(*args, timeout=90):
    try:
        return subprocess.run(["git", *args], cwd=REPO_ROOT, capture_output=True, text=True,
                              encoding="utf-8", errors="replace", timeout=timeout)
    except Exception as e:
        return subprocess.CompletedProcess(args, 1, "", str(e))


def _pull() -> tuple[bool, str]:
    """로컬 수정이 있어도 멈추지 않게 --autostash로 받는다. 실패는 무시."""
    r = _git("pull", "--rebase", "--autostash", "origin", "main")
    return r.returncode == 0, (r.stdout or r.stderr).strip()[:200]


def _commit_paths(msg: str, *paths: str) -> tuple[bool, str]:
    """앱·화면 변경은 PR로만 올린다(main 직접 푸시 없음)."""
    targets = [p for p in paths if (REPO_ROOT / p).exists()]
    return pr_gate.propose(REPO_ROOT, msg, targets) if targets else (True, "변경 없음")


def _push_ledger(msg: str, *paths: str) -> tuple[bool, str]:
    """작업 큐 기록(inbox.json)만 main에 올린다. 화면 파일에는 쓰지 않는다."""
    targets = [p for p in paths if (REPO_ROOT / p).exists()]
    if not targets:
        return True, "변경 없음"
    _git("add", *targets)
    if _git("diff", "--cached", "--quiet").returncode == 0:
        return True, "변경 없음"
    r = _git("commit", "-m", msg)
    if r.returncode != 0:
        r = _git("-c", "user.name=MonoMint Bot", "-c", "user.email=monomint.lab@gmail.com",
                 "commit", "-m", msg)
    if r.returncode != 0:
        return False, (r.stderr or r.stdout).strip()[:200]
    _pull()
    p = _git("push", "origin", "main")
    if p.returncode != 0:
        _pull()
        p = _git("push", "origin", "main")
    return p.returncode == 0, ((p.stderr or p.stdout).strip()[:160] or "pushed")


def _commit_inbox(msg: str) -> tuple[bool, str]:
    return _push_ledger(msg, INBOX_REL)


# ---------------------------------------------------------------------------
# 큐 파일
# ---------------------------------------------------------------------------

def _load_inbox() -> list:
    try:
        data = json.loads(INBOX.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def _save_inbox(items: list) -> None:
    INBOX.parent.mkdir(parents=True, exist_ok=True)
    INBOX.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def _acquire_lock() -> bool:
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
            return _acquire_lock()
        return False


def _release_lock() -> None:
    try:
        LOCK.unlink()
    except OSError:
        pass


# ---------------------------------------------------------------------------
# 명확한 결과 문구
# ---------------------------------------------------------------------------

def _status_text() -> str:
    state = router.load_state()
    keys = router.get_key_status()
    counts = state.get("daily_counts") or {}
    used = ", ".join(f"{pid} {counts.get(pid, 0)}" for pid, _, _ in router.ALL_PROVIDERS)
    key_line = " · ".join(f"{label.split()[0]} {'O' if keys.get(pid) else 'X'}"
                          for pid, _, label in router.PROVIDERS)
    cool = router.active_cooldowns()
    items = _load_inbox()
    pending = sum(1 for i in items if str(i.get("status")) == "pending")
    lines = [
        f"🍉 MonoMint 상태 ({counts.get('date') or '-'})",
        repos.status_line(),
        f"앱 {len(ag._apps())}: {', '.join(ag._apps()) or '없음'}",
        f"오늘 사용: {used}",
        f"키: {key_line}",
        f"로컬: {router.ollama_summary()}",
        f"Gemini CLI: {router.gemini_cli_summary()}",
        f"서킷: {', '.join(f'{k} {v}s' for k, v in cool.items()) or '없음'}",
        f"인박스: 대기 {pending} / 전체 {len(items)}",
    ]
    try:
        lines.append(muse.status_line())
    except Exception:
        pass
    try:
        from tools.monomint import autoloop
        st = router.load_state()
        last = st.get("last_auto_run") or {}
        lines.append(f"자율 점검: {'켜짐' if autoloop.enabled(st) else '꺼짐'} · "
                     f"{', '.join(autoloop.slots())} · 다음 {autoloop.next_slot(state=st)}"
                     + (f" · 마지막 {last.get('at', '')[:16].replace('T', ' ')} {last.get('qa') or ''}" if last else ""))
        lines.append("상시 회전: " + autoloop.always_line(st))
    except Exception:
        pass
    try:
        from tools.monomint import indexnow
        lines.append(f"IndexNow 키: {indexnow.KEY_FILE.name} ({'있음' if indexnow.KEY_FILE.exists() else '없음'})")
    except Exception:
        pass
    return "\n".join(lines)


def _qa_text() -> str:
    """Web-Arcade는 qa.py 전체 검증, 다른 저장소는 문법·구조 점검(qa.py는 이 저장소 전용)."""
    if repos.active() != repos.ARCADE:
        return repo_agent.check(repos.active())
    res = subprocess.run([sys.executable, "tools/qa.py", "--json"], cwd=REPO_ROOT,
                         capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=400)
    if res.returncode == 2:
        return "[실패] QA 관측 실패: " + (res.stderr or res.stdout).strip()[-300:]
    try:
        rep = json.loads(res.stdout)
    except ValueError:
        tail = [ln for ln in (res.stdout or "").splitlines() if ln.startswith(("RESULT", "FAIL", "WARN"))]
        why = (res.stderr or res.stdout or "").strip()[-250:] or "출력 없음"
        head = "QA: " + ("\n".join(tail[:10]) or "결과를 읽지 못했다")
        return f"{head}\n(exit {res.returncode}) {why}"
    out = [f"QA {rep.get('result')} ({rep.get('duration_s')}s)"]
    bad = [(p.get("path"), p.get("views") or {}) for p in rep.get("pages", [])
           if "FAIL" in (p.get("views") or {}).values()]
    for path, views in bad[:4]:
        out.append(f"- {path} {views}")
    for f in rep.get("fails", [])[:5]:
        out.append("FAIL " + f)
    for w in rep.get("warnings", [])[:5]:
        out.append("WARN " + w)
    return "\n".join(out)


def _psi_text(rest: str) -> str:
    from tools.monomint import pagespeed
    url = rest.strip().split()[0] if rest.strip() else pagespeed.BASE
    rep = pagespeed.fetch(url)
    return pagespeed.summary(rep)


def _indexnow_text(rest: str) -> str:
    from tools.monomint import indexnow as ix
    args = [a for a in rest.split() if a]
    dry = any(a in ("--dry-run", "-n", "미리보기") for a in args)
    urls = [a for a in args if a.startswith("http")]
    rep = ix.ping(urls or None, dry_run=dry)
    return ix.summary(rep) + ("\n" + json.dumps(rep.get("payload", {})["urlList"][:5], ensure_ascii=False, indent=1)
                              if dry and rep.get("ok") else "")


def _collect_text(rest: str) -> str:
    from tools.monomint import collector
    q = rest.strip() or "html5 mini game"
    out = []
    try:
        collector.collect_internal()
        out.append("내부 패턴 갱신")
    except Exception as e:
        out.append(f"내부 수집 실패: {type(e).__name__}")
    try:
        collector.collect_github(q)
        out.append(f"GitHub '{q}' 갱신")
    except Exception as e:
        out.append(f"GitHub 실패: {type(e).__name__}: {str(e)[:80]}")
    try:
        out.append(collector.collect_trends().splitlines()[0])
    except Exception as e:
        out.append(f"트렌드 실패: {type(e).__name__}: {str(e)[:80]}")
    return "수집\n" + "\n".join(f"- {o}" for o in out)


def _build_text(idea: str) -> str:
    if repos.active() != repos.ARCADE:
        if not idea.strip():
            return "형식: /build <만들 것>"
        return repo_agent.create(repos.active(), idea)
    why = pr_gate.blocked(REPO_ROOT)
    if why:
        return f"[주의] 새 작업 보류 — {why}"
    plan = ag.plan_app(idea)
    built = ag.build_app(plan)
    if ag.verify_and_heal(plan["slug"]):
        ok, how = _commit_paths(f"feat({plan['slug']}): {plan.get('title') or idea[:40]} (신규)",
                                f"apps/{plan['slug']}", "tools/qa.py", "sitemap.xml", "index.html")
        tail = f"\n확인 후 머지: {how}" if ok else f"\nPR 올리기 실패: {how}"
        return f"🍉 {plan['title']} ({plan['slug']}) QA PASS · {plan['provider']}{tail}"
    undone = ag.revert_app(plan["slug"], built.get("new_app", True))
    rep = ag.last_report(plan["slug"])
    why = (rep.get("failed") or ["사유 미기록"])[0]
    return (f"[실패] 재시도 상한 {ag.MAX_HEAL_ROUNDS}회 초과 롤백: {plan['slug']} "
            f"({', '.join(undone) or '변경 없음'})\n- {why}")


def _improve_text(rest: str) -> str:
    """`/improve <slug> <지시>` · `/improve repo:<이름> <지시>` · 활성 저장소 개선."""
    rest = (rest or "").strip()
    if rest.lower().startswith("repo:"):
        token, _, instr = rest[5:].strip().partition(" ")
        repo = repos.resolve(token)
        if not repo:
            return f"[?] `{token}` 를 저장소 이름으로 읽지 못했다. /repo 로 이름을 확인해라."
        if not instr.strip():
            return "형식: /improve repo:<이름> <지시>"
        repos.sync(repo)
        return repo_agent.improve(repo, instr.strip())
    if repos.active() != repos.ARCADE:
        if not rest:
            return "형식: /improve <지시>"
        return repo_agent.improve(repos.active(), rest)
    parts = rest.split(maxsplit=1)
    if len(parts) < 2:
        return "형식: /improve <slug> <지시>"
    slug, instruction = parts[0], parts[1]
    snap = ag.snapshot_app(slug)
    if not snap:
        return f"apps/{slug}/ 를 찾지 못했다"
    why = pr_gate.blocked(REPO_ROOT)
    if why:
        return f"[주의] 새 작업 보류 — {why}"
    try:
        if ag._read_parts(slug) is None:
            res = ag.patch_app(slug, instruction, snap)
        else:
            res = ag.improve_app(slug, instruction)
    except Exception as e:
        return f"[실패] 개선 실패: {type(e).__name__}: {str(e)[:180]}"
    if not res.get("changed"):
        why = "; ".join(res.get("skipped") or [])[:120]
        return f"변경 없음: {slug}" + (f" ({why})" if why else "")
    if not ag.verify_and_heal(slug):
        undone = ag.revert_app(slug, False, snap)
        rep = ag.last_report(slug)
        why = (rep.get("failed") or ["사유 미기록"])[0]
        return (f"[실패] 재시도 상한 {ag.MAX_HEAL_ROUNDS}회 초과 롤백: {slug} "
                f"({', '.join(undone)})\n- {why}")
    ok, how = _commit_paths(f"feat({slug}): {instruction[:60]} ({res.get('version') or 'v?'})",
                             f"apps/{slug}", "tools/qa.py", "sitemap.xml", "index.html")
    head = f"{slug} {res.get('version') or ''} QA PASS · {', '.join(res['changed'])}".strip()
    if res.get("note"):
        head += f"\n· {res['note']}"
    head += f"\n확인 후 머지: {how}" if ok else f"\nPR 올리기 실패: {how}"
    return head


def _chat(txt: str) -> str:
    h = _lh()
    h.append(f"User: {txt}")
    kw = ("전략", "분석", "추천", "개선", "왜", "어떻게", "고칠", "기획", "코드", "데이터", "방문자", "수익")
    tier = "light" if (len(txt) < 18 and not any(k in txt for k in kw)) else "hard"
    prompt = (
        "너는 1인 웹창업가(Monomint-Lab)의 텔레그램 일꾼 봇 '수박이'다. "
        "사용자(대표님)의 지시를 수행하며, 꼬망(피클 AI 비서)과 쪼꼬(메타 뮤즈)와 한 팀이다.\n"
        "브랜드 MonoMint: 딥 차콜(#060809) 바탕에 민트(#38f2c7) 하나, 시스템 폰트, "
        "로그인·서버·광고 없는 정적 웹, 제작자 표기 'by Carpe.diem', 이틀에 하나 새 미니 앱.\n"
        f"현재 앱: {ag._apps()}\nGA4 현황: {ag._stats()}\n최근 대화:\n"
        + "\n".join(h[-6:])
        + "\n규칙: 1) ###, **, * 같은 마크다운 기호 절대 금지. 카톡으로 동료에게 말하듯 친근하고 똑 부러지는 한국어로 답하라. 자신을 '수박이'라고 불러도 좋다. "
          "2) 질문 핵심을 정확히 짚어 구체적 수치·앱·바로 실행할 액션만 말하라. 3) 모르는 수치는 지어내지 말고 '아직 모른다'고 말하라."
    )
    prov, rep = router.ask(prompt, 2560, 0.4, False, tier=tier, thinking_level="LOW")
    rep = re.sub(r"(?m)^#{1,6}\s*", "", rep).replace("**", "")
    rep = re.sub(r"(?m)^\s*[-*]\s+", "• ", rep).strip()
    h.append(f"Agent: {rep}")
    _sh(h)
    return f"[{prov}] {rep}"


def dispatch(txt: str) -> str:
    """텔레그램 메시지·버튼 실행·인박스 항목이 같이 쓰는 단일 진입점."""
    t = (txt or "").strip()
    if not t:
        return ""
    low = t.lower()
    head = low.split(maxsplit=1)[0]
    if order.is_order(t):   # 인박스·버튼·단톡방은 여기로 온다
        return "이 명령은 대표님 개인 대화에서만 됩니다."
    if head in ("/repo", "/리포"):
        return repos.switch(t.split(maxsplit=1)[1] if " " in t else "")[0]
    if low in ("/status", "/상태"):
        return _status_text()
    if low in ("/qa", "/검증"):
        return _qa_text()
    if low in ("/help", "/도움말", "/start", "/시작"):
        return HELP
    if t.startswith(("/measure", "/측정")):
        if repos.active() != repos.ARCADE:
            return f"측정은 Web-Arcade 전용입니다(지금 활성: {repos.active()}). /repo arcade 로 바꿔 실행하세요."
        cli.measure()
        return "GA4·GSC 측정을 저장했습니다."
    if t.startswith(("/models", "/모델")):
        return router.MODELS_FILE.read_text(encoding="utf-8") if router.MODELS_FILE.exists() else "기본 티어 사용 중:\n" + json.dumps(router.DEFAULT_TIERS, ensure_ascii=False, indent=1)
    if t.startswith(("/psi", "/페이지스피드")):
        return _psi_text(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/indexnow", "/색인")):
        return _indexnow_text(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/collect", "/수집")):
        return _collect_text(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/build", "/만들")):
        return _build_text(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/improve", "/개선")):
        return _improve_text(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/muse", "/쪼꼬", "/뮤즈")):
        return muse.command(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/board", "/상황판")):
        from tools.monomint import notion_status
        return notion_status.command(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/sitecheck", "/점검")):
        from tools.monomint import sitecheck
        return sitecheck.command(t.split(maxsplit=1)[1] if " " in t else "")
    if t.startswith(("/autoloop", "/자동점검", "/auto_run")):
        from tools.monomint import autoloop
        return autoloop.command(t.split(maxsplit=1)[1] if " " in t else "")
    return _chat(t)


# ---------------------------------------------------------------------------
# 자연어 → 실행 버튼 · 콜백
# ---------------------------------------------------------------------------

def _gc_pending() -> None:
    now = time.time()
    for k in [k for k, v in PENDING.items() if now - float(v.get("at") or 0) > PENDING_TTL]:
        PENDING.pop(k, None)
    while len(PENDING) > PENDING_MAX:
        PENDING.pop(next(iter(PENDING)), None)


def _new_pending(cmd: str, it: dict) -> str:
    _gc_pending()
    aid = hashlib.sha1(f"{time.time():.6f}:{cmd}".encode()).hexdigest()[:8]
    PENDING[aid] = {"cmd": cmd, "intent": it.get("intent"),
                    "summary": (it.get("summary") or cmd)[:80], "at": time.time()}
    return aid


def _cmd_of(it: dict) -> str:
    """의도 → 실제 명령 문자열(카드에 보여주고 dispatch에 넘기는 값)."""
    name = str(it.get("intent") or "").strip().lower()
    args = str(it.get("args") or "").strip()
    if name in ("qa", "measure", "status"):
        return f"/{name}"
    if name in ("collect", "indexnow", "psi", "repo", "build", "improve"):
        return f"/{name}" + (f" {args}" if args else "")
    return ""


def _confirm(it: dict) -> tuple[str, dict | None]:
    """짧은 확인 카드 + [바로 실행]/[취소] 버튼. 바로 실행하지 않는다."""
    cmd = _cmd_of(it)
    if not cmd:
        return dispatch(str(it.get("args") or "")), None
    aid = _new_pending(cmd, it)
    lines = [f"🍉 {nlu.LABELS.get(it.get('intent'), it.get('intent'))} 요청으로 읽었습니다",
             f"▶ {cmd}",
             f"저장소: {repos.active()}"]
    if it.get("by") == "keyword":
        lines.append("(모델 대신 키워드로 분류)")
    lines.append("아래 버튼으로 실행하거나 취소하세요.")
    kb = {"inline_keyboard": [[
        {"text": "[바로 실행]", "callback_data": f"act:{aid}"},
        {"text": "[취소]", "callback_data": f"cancel:{aid}"},
    ]]}
    return "\n".join(lines), kb


def _run_cmd(tok: str, cmd: str) -> str:
    """버튼으로 확정된 명령을 실행하고 결과를 보낸다."""
    try:
        reply = dispatch(cmd)
    except Exception as e:
        reply = f"[실패] {cmd.split()[0]} 실행: {type(e).__name__}: {str(e)[:200]}"
        print(f"[실행 오류] {e}", flush=True)
    if reply:
        _send(tok, reply)
    return reply


def _handle_callback(tok: str, cq: dict, my) -> None:
    """callback_query 하나를 처리한다. 먼저 answerCallbackQuery로 응답한다."""
    msg = cq.get("message") or {}
    cid = str((msg.get("chat") or {}).get("id") or "")
    if not _allowed(my, cid):
        _answer(tok, cq.get("id"), "이 봇의 대화가 아닙니다", alert=True)
        return
    cqid, mid = cq.get("id"), msg.get("message_id")
    data = (cq.get("data") or "").strip()
    kind, _, val = data.partition(":")
    print(f"[콜백] {data}", flush=True)

    if kind == "cancel":
        ref = PENDING.pop(val, None)
        _answer(tok, cqid, "취소했습니다")
        _edit(tok, cid, mid, "취소했습니다" + (f"\n{ref['summary']}" if ref else ""))
        return

    if kind == "act":
        ref = PENDING.pop(val, None)
        if not ref:
            _answer(tok, cqid, "이미 처리했거나 만료된 버튼입니다", alert=True)
            _edit(tok, cid, mid, "만료된 버튼입니다. 다시 요청해 주세요.")
            return
        if time.time() - float(ref.get("at") or 0) > PENDING_TTL:
            _answer(tok, cqid, "만료된 버튼입니다", alert=True)
            _edit(tok, cid, mid, f"{PENDING_TTL // 60}분이 지나 실행하지 않았습니다. 다시 요청해 주세요.\n{ref.get('summary', '')}")
            return
        _answer(tok, cqid, "실행합니다…")
        _edit(tok, cid, mid, f"실행 · {ref.get('summary') or ref['cmd']}")
        _run_cmd(tok, ref["cmd"])
        return

    if kind in ("autoq", "autox"):
        from tools.monomint import autoloop
        ok, text = autoloop.press(val, accept=(kind == "autoq"))
        _answer(tok, cqid, "큐에 넣었습니다" if ok and kind == "autoq" else ("취소했습니다" if ok else "처리하지 못했습니다"),
                alert=not ok)
        _edit(tok, cid, mid, text)
        return

    if kind == "repo":
        _answer(tok, cqid, "저장소를 바꿉니다…")
        try:
            text, kb = repos.switch(val)
        except Exception as e:
            text, kb = f"[실패] 저장소 전환 실패: {type(e).__name__}: {str(e)[:160]}", None
        _send(tok, text, kb, cid)
        return

    _answer(tok, cqid, "알 수 없는 버튼입니다", alert=True)


def _respond(txt: str) -> tuple[str, dict | None]:
    """문장 하나 → (보낼 글, 인라인 키보드). / 명령은 그대로, 나머지는 의도 분류."""
    t = (txt or "").strip()
    if not t:
        return "", None
    if t.startswith("/"):
        head = t.split(maxsplit=1)[0].lower()
        if head in ("/repo", "/리포"):
            return repos.switch(t.split(maxsplit=1)[1] if " " in t else "")
        return dispatch(t), None
    try:
        it = nlu.classify(t)
    except Exception as e:
        print(f"[의도 분류 실패] {e}", flush=True)
        return dispatch(t), None
    if it.get("intent") in nlu.EXEC_INTENTS:
        try:
            return _confirm(it)
        except Exception as e:
            print(f"[확인 카드 실패] {e}", flush=True)
    return dispatch(t), None


def _owner_message(u: dict, my, username: str = "") -> tuple[str, str]:
    """대표님이 개인 대화에 보낸 지시·진행·멈춤 명령이면 (문장, 방), 아니면 ("", "")."""
    m = u.get("message") or {}
    chat = m.get("chat") or {}
    cid = str(chat.get("id") or "")
    if chat.get("type") != "private" or str((m.get("from") or {}).get("id") or "") != cid or not _allowed(my, cid):
        return "", ""
    cmd, _ = should_respond((m.get("text") or "").strip(), chat, username)
    return (cmd, cid) if cmd and order.wants(cmd) else ("", "")


def _handle_update(tok: str, u: dict, my, username: str = "") -> None:
    """getUpdates 한 건(message 또는 callback_query)을 처리한다.

    `my`는 허용된 방(문자열 하나 또는 리스트). 단톡방에서는 명령·멘션에만 답한다.
    """
    if u.get("callback_query"):
        _handle_callback(tok, u["callback_query"], my)
        return
    owner_cmd, owner_cid = _owner_message(u, my, username)
    if owner_cmd:
        print(f"[수신] {owner_cid} {owner_cmd}", flush=True)
        reply = order.handle(owner_cmd)
        _send(tok, reply, None, owner_cid)
        order.mirror(reply)
        return
    m = u.get("message") or {}
    chat = m.get("chat") or {}
    cid = str(chat.get("id") or "")
    txt = (m.get("text") or "").strip()
    if not txt or not _allowed(my, cid):
        return
    cmd, respond = should_respond(txt, chat, username)
    if not cmd or not respond:
        return
    print(f"[수신] {cid} {txt}", flush=True)
    reply, kb = _respond(cmd)
    if reply:
        _send(tok, reply, kb, cid)


# ---------------------------------------------------------------------------
# 인박스 처리
# ---------------------------------------------------------------------------

def _recover_stale_running(items: list) -> bool:
    """죽은 실행(`running` 상태로 45분 초과)을 다시 `pending`으로 돌린다(한 번만).

    두 번째부터는 `error`로 마감한다 — 같은 항목을 무한 재시도하지 않는다.
    반환값: 바뀐 것이 있으면 True.
    """
    from tools.monomint import autoloop
    changed = False
    for it in items:
        if not autoloop._stale_running(it):
            continue
        if it.get("retried"):
            it["status"] = "error"
            it["result"] = "실행 중 중단(45분 초과) — 자동 재시도하지 않습니다. 필요하면 다시 넣어 주세요."
        else:
            it["status"] = "pending"
            it["retried"] = True
            it["result"] = "실행 중 중단 → 다시 대기"
            it["done_at"] = None
        it["recovered_at"] = _now()
        changed = True
        print(f"[인박스] {it.get('id')} 죽은 실행 복구 → {it['status']}", flush=True)
    return changed


def _process_inbox() -> None:
    _pull()
    items = _load_inbox()
    if _recover_stale_running(items):
        _save_inbox(items)
        _commit_inbox("chore(inbox): recover stale running")
    pending = [i for i in items if str(i.get("status")) == "pending"]
    if not pending:
        return
    if not _acquire_lock():
        print("[인박스] 다른 실행이 처리 중 — 건너뜀", flush=True)
        return
    try:
        for item in pending:
            item["status"] = "running"
            item["started_at"] = _now()
            _save_inbox(items)
            claimed, how = _commit_inbox(f"chore(inbox): claim {item.get('id')}")
            print(f"[인박스] {item.get('id')} 실행 — claim {'ok' if claimed else '실패(' + how + ')'}", flush=True)
            result = ""
            try:
                result = dispatch(str(item.get("cmd") or "")) or "완료"
                # 실패 문구로 끝난 항목은 done이 아니라 error로 남긴다(대기열에서 바로 보이게).
                item["status"] = "error" if tgfmt.is_failure(result) else "done"
            except Exception as e:
                item["status"] = "error"
                result = f"{type(e).__name__}: {e}"
            item["done_at"] = _now()
            item["result"] = tgfmt.fit(str(result), 1200)
            _save_inbox(items)
            done, how = _commit_inbox(f"chore(inbox): {item['status']} {item.get('id')}")
            print(f"[인박스] {item.get('id')} {item['status']} — push {'ok' if done else '실패(' + how + ')'}", flush=True)
            if item.get("quiet"):
                # 매시간 점검처럼 조용한 항목: 정상은 보내지 않고(21시 하루치 1줄), 고장만 1줄.
                if item["status"] == "error":
                    _tell("🍉 " + str(result).strip().splitlines()[0])
            else:
                _tell(f"🍉 인박스 {item.get('id')} — {item['status']}\n{result}")
    finally:
        _release_lock()


def _sitecheck_tick(send) -> None:
    """매시간 서비스 점검 차례면 인박스에 `/sitecheck`를 넣는다(큐가 비었을 때만).

    넣은 항목은 다음 `_process_inbox`가 실행한다 — 결과는 inbox.json에 남는다.
    21시 이후 하루치 1줄도 여기서 보낸다.
    """
    from tools.monomint import sitecheck
    items = _load_inbox()
    if sitecheck.tick(items, send=send):
        _save_inbox(items)
        _commit_inbox("chore(inbox): sitecheck 차례")


# ---------------------------------------------------------------------------
# 텔레그램 장애 백오프
# ---------------------------------------------------------------------------
# getUpdates가 429로 막히거나 타임아웃이 나면, 예전에는 _warn()으로 sendMessage를
# 또 쏘고 5초 뒤 바로 다시 폴링해서 429 차단이 계속 길어졌다. 막힌 동안은 조용히
# 충분히 쉬고, 그 사이에도 인박스·감시는 계속 돌게 한다.

RATE_LIMIT_MIN = 30        # 429에서 최소로 쉬는 초
RATE_LIMIT_MAX = 300       # 429에서 최대로 쉬는 초
RETRY_AFTER_PAD = 2        # 텔레그램이 알려준 retry_after에 얹는 여유
TRANSIENT_WAIT = 12        # 502/503/504·타임아웃에서 쉬는 초(10~15)
OTHER_WAIT = 5             # 그 밖의 오류에서 쉬는 초
SLEEP_SLICE = 5            # 쉬는 동안 cli.is_stopped()·인박스를 확인하는 간격
TRANSIENT_CODES = frozenset({502, 503, 504})

_RATE_LIMIT_UNTIL = 0.0    # 429로 텔레그램 API가 막혀 있는 시각


def _rate_limited() -> bool:
    """지금 429 백오프 중인가."""
    return time.time() < _RATE_LIMIT_UNTIL


def _retry_after(err) -> float | None:
    """429 응답이 알려준 retry_after 초(본문 parameters → Retry-After 헤더).

    본문을 먼저 읽고(한 번만 읽을 수 있다), 못 찾으면 헤더를 본다. 없으면 None.
    """
    raw = b""
    try:
        raw = err.read() or b""
    except Exception:
        raw = b""
    if raw:
        try:
            data = json.loads(raw.decode("utf-8", "replace"))
            val = ((data.get("parameters") or {}).get("retry_after") if isinstance(data, dict) else None)
            if val is not None:
                return max(0.0, float(val))
        except (ValueError, TypeError, AttributeError):
            pass
    try:
        head = getattr(err, "headers", None)
        val = head.get("Retry-After") if head is not None else None
        if val is not None:
            return max(0.0, float(str(val).strip()))
    except (TypeError, ValueError):
        pass
    return None


def _telegram_error(err) -> tuple[str, float]:
    """폴링 예외 → (종류, 쉴 초).

    - rate_limit: 429 → retry_after + 2초를 30~300초로 가둔 값
    - transient: 502/503/504·TimeoutError·socket.timeout·연결 실패 → 12초
    - other: 그 밖(토큰 오류·409 등) → 5초
    """
    if isinstance(err, urllib.error.HTTPError):
        if err.code == 429:
            ra = _retry_after(err)
            wait = (ra if ra is not None else 0.0) + RETRY_AFTER_PAD
            return "rate_limit", float(min(RATE_LIMIT_MAX, max(RATE_LIMIT_MIN, wait)))
        if err.code in TRANSIENT_CODES:
            return "transient", float(TRANSIENT_WAIT)
        return "other", float(OTHER_WAIT)
    if isinstance(err, (TimeoutError, socket.timeout)):
        return "transient", float(TRANSIENT_WAIT)
    if isinstance(err, urllib.error.URLError):
        return "transient", float(TRANSIENT_WAIT)
    if isinstance(err, (ConnectionError, socket.gaierror)):
        return "transient", float(TRANSIENT_WAIT)
    return "other", float(OTHER_WAIT)


def _rest(sec: float, tick=None) -> None:
    """`sec`초를 SLEEP_SLICE씩 나눠 쉬며, 조각마다 `tick()`으로 인박스·감시를 돌린다.

    오래 쉬어도 `cli.is_stopped()`는 조각마다 확인하므로 중지가 늦지 않고,
    인박스도 PULL_EVERY(30초)보다 오래 굴지 않는다.
    """
    end = time.time() + max(0.0, float(sec))
    while True:
        if cli.is_stopped():
            return
        left = end - time.time()
        if left <= 0:
            return
        time.sleep(min(left, SLEEP_SLICE))
        if tick is not None:
            try:
                tick()
            except Exception as e:
                print(f"[주기 작업 오류] {e}", flush=True)


# ---------------------------------------------------------------------------
# 메인 루프
# ---------------------------------------------------------------------------

_warned: dict[str, float] = {}


def _warn(key: str, text: str, every: int = 300) -> None:
    """같은 경고를 5분에 한 번만 보낸다(네트워크가 끊겨도 스팸이 되지 않게).

    429 백오프 중에는 sendMessage를 아예 부르지 않는다 — 막힌 동안 쏘면 차단만 길어진다.
    """
    if _rate_limited():
        print(f"[경고 보류·429] {text}", flush=True)
        return
    now = time.time()
    if now - _warned.get(key, 0) < every:
        return
    _warned[key] = now
    _tell(text)


def _me(tok: str) -> str:
    """봇 사용자명 — 단톡방 `/명령@이름` 인식용. 실패해도 봇은 그대로 돈다."""
    try:
        res = _api(tok, "getMe", {}, timeout=15).get("result") or {}
        return str(res.get("username") or "")
    except Exception as e:
        print(f"[봇 이름 확인 실패] {e}", flush=True)
        return ""


def run():
    global _RATE_LIMIT_UNTIL
    env = router.load_env()
    tok = env.get("TELEGRAM_BOT_TOKEN", "")
    if not tok:
        print("TELEGRAM_BOT_TOKEN이 없다. ~/.config/monomint/.env를 확인해라.", flush=True)
        return
    # 개인방 + 단톡방을 쉼표로 모두 받는다. 설정이 없으면 예전처럼 한 번 찾아 고정한다.
    allowed = notify.parse_chat_ids(env.get("TELEGRAM_CHAT_ID") or os.environ.get("TELEGRAM_CHAT_ID", ""))
    if not allowed:
        try:
            allowed = notify.parse_chat_ids(notify._get_chat_id(tok))
        except Exception as e:
            print(f"[챗 ID 확인 실패] {e} — 대표님 대화방에서 아무 메시지나 한 번 보내야 합니다", flush=True)
    username = _me(tok)
    off, last_pull = 0, 0.0
    print(f"[시작] 텔레그램 원격 에이전트 · 방 {len(allowed)}개"
          f"{'' if not username else ' · @' + username}", flush=True)
    _tell(f"🍉 {'@' + username + ' ' if username else ''}수박이 online — 명령은 /help, 저장소 전환은 /repo,"
          " 작업 큐는 30초마다 확인합니다.")

    # 예전 코드(patches 이전)에서 "템플릿 마커가 없어" 실패한 개선 항목을 한 번만 다시 대기로.
    try:
        from tools.monomint import autoloop
        revived = autoloop.revive_legacy_errors()
        if revived:
            ok, how = _commit_inbox(f"chore(inbox): revive {len(revived)}건 (코드 업데이트)")
            print(f"[부활] 예전 코드 실패 {len(revived)}건 → pending · 커밋 {'ok' if ok else how}", flush=True)
            _tell(f"[복구] 예전 코드에서 실패한 개선 {len(revived)}건을 다시 대기로 돌렸습니다 — 이제 처리됩니다.")
    except Exception as e:
        print(f"[부활 오류] {e}", flush=True)

    def periodic() -> None:
        """30초마다 인박스·쪼꼬·자율 점검. 텔레그램이 쉬는 동안(429)에도 계속 돈다."""
        nonlocal last_pull
        if time.time() - last_pull < PULL_EVERY:
            return
        last_pull = time.time()
        try:
            _process_inbox()      # 큐가 우선이다
        except Exception as e:
            print(f"[인박스 오류] {e}", flush=True)
            _warn("inbox", f"[주의] 인박스 처리 오류: {type(e).__name__}: {str(e)[:160]}")
        try:
            _sitecheck_tick(lambda text: _send(tok, text))
        except Exception as e:
            print(f"[서비스 점검 오류] {e}", flush=True)
        try:
            muse.tick(send=lambda text, markup=None: _send(tok, text, markup))
        except Exception as e:
            print(f"[쪼꼬 감시 오류] {e}", flush=True)
            _warn("muse", f"[주의] 쪼꼬 감시 오류: {type(e).__name__}: {str(e)[:160]}")
        try:
            from tools.monomint import autoloop
            autoloop.tick(send=lambda text, markup=None: _send(tok, text, markup))
        except Exception as e:
            print(f"[자율 루프 오류] {e}", flush=True)
            _warn("autoloop", f"[주의] 자율 점검 오류: {type(e).__name__}: {str(e)[:160]}")

    # 오래 걸리는 일(점검·개선·대화)은 뒤에서 차례로 하고, 이 루프는 대표님 말만 바로 받는다.
    work: queue.Queue = queue.Queue()
    done = threading.Event()

    def guarded(fn) -> None:
        try:
            fn()
        except Exception as e:
            print(f"[업데이트 오류] {e}", flush=True)
            _warn("update", f"[주의] 텔레그램 처리 오류: {type(e).__name__}: {str(e)[:160]}")

    def worker() -> None:
        while True:
            while not work.empty():
                guarded(work.get())
            periodic()
            if done.wait(1) and work.empty():
                return

    def receive(u: dict) -> None:
        cmd, cid = _owner_message(u, allowed, username)
        if not cmd:
            work.put(lambda: _handle_update(tok, u, allowed, username))
            return
        print(f"[수신] {cid} {cmd}", flush=True)
        reply = order.handle(cmd)
        _send(tok, reply, None, cid)
        work.put(lambda: order.mirror(reply))

    back = threading.Thread(target=worker, name="subak-worker", daemon=True)
    back.start()
    while not cli.is_stopped():
        try:
            stuck = order.watchdog()
            if stuck:
                _tell(stuck)
            updates = _api(tok, "getUpdates",
                           {"offset": off, "timeout": 20,
                            "allowed_updates": ["message", "callback_query"]}, timeout=35).get("result", [])
            for u in updates:
                off = u.get("update_id", off) + 1
                guarded(lambda: receive(u))
        except Exception as e:
            kind, wait = _telegram_error(e)
            if kind == "rate_limit":
                # 429: 텔레그램이 알려준 만큼 조용히 쉬다 온다(콘솔에만 남긴다).
                _RATE_LIMIT_UNTIL = max(_RATE_LIMIT_UNTIL, time.time() + wait)
                print(f"[텔레그램 429] {int(wait)}초 쉬고 다시 붙는다", flush=True)
            elif kind == "transient":
                # 502/타임아웃: 통신이 안 되는 상태라 sendMessage 경고는 더 막을 뿐이다.
                print(f"[텔레그램 장애] {int(wait)}초 쉬고 다시 붙는다 — {type(e).__name__}: {e}", flush=True)
            else:
                print(f"[텔레그램 오류] {e}", flush=True)
                _warn("telegram", f"[주의] 텔레그램 연결 오류: {type(e).__name__}: {str(e)[:160]}")
            _rest(wait)
    done.set()
    back.join(10)


if __name__ == "__main__":
    run()
