"""텔레그램 원격 에이전트 + GitHub 작업 큐(inbox.json).

명령
    /status  /qa  /improve <slug> <지시>  /build <아이디어>  /measure
    /psi [url]  /indexnow [url…] [--dry-run]  /collect  /models  /help
    그 밖의 문장 → 전략 대화

작업 큐
    꼬망이 `tools/monomint/inbox.json`에 {"cmd": "...", "status": "pending"} 항목을
    넣고 main에 푸시하면, 이 봇이 30초마다 `git pull --rebase --autostash`로 받아
    실행한다. 실행 전에 상태를 `running`으로 바꿔 커밋·푸시하므로 같은 항목을 두 번
    돌리지 않는다. 끝나면 `done`/`error` + 결과 요약으로 바꿔 커밋·푸시하고, 대표님
    텔레그램으로 결과를 보낸다.

무엇이 실패해도 루프는 죽지 않는다. 네트워크·API 오류는 짧게 요약해 알리고 다음
루프로 넘어간다.
"""

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

from tools.monomint import router, notify, agent as ag, cli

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

HELP = """🤖 MonoMint 원격 명령
/status — 사용량·키·서킷·앱·인박스
/qa — tools/qa.py 전체 검증
/build <아이디어> — 기획→제작→QA (실패하면 자동 되돌림)
/improve <slug> <지시> — 앱 부분 개선→QA (실패하면 자동 되돌림)
/collect [검색어] — 내부·GitHub·HN·Reddit 수집
/indexnow [url…] — IndexNow 즉시 색인
/psi [url] — PageSpeed 모바일 점수
/measure — GA4·GSC 일일 측정
그 밖의 문장은 전략 대화로 답합니다."""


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


def _tell(text: str) -> None:
    """텔레그램 전송. 실패해도 예외를 밖으로 던지지 않는다."""
    try:
        notify.send(text[:TG_LIMIT])
    except Exception as e:
        print(f"[알림 실패] {e}", flush=True)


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


def _commit_inbox(msg: str) -> tuple[bool, str]:
    _git("add", INBOX_REL)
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
    return p.returncode == 0, (p.stderr or p.stdout).strip()[:160] or "pushed"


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
    used = ", ".join(f"{pid} {counts.get(pid, 0)}" for pid, _, _ in router.PROVIDERS)
    key_line = " · ".join(f"{label.split()[0]}{'✓' if keys.get(pid) else '✗'}"
                          for pid, _, label in router.PROVIDERS)
    cool = router.active_cooldowns()
    items = _load_inbox()
    pending = sum(1 for i in items if str(i.get("status")) == "pending")
    lines = [
        f"📊 MonoMint 상태 ({counts.get('date') or '-'})",
        f"앱 {len(ag._apps())}: {', '.join(ag._apps()) or '없음'}",
        f"오늘 사용: {used}",
        f"키: {key_line}",
        f"서킷: {', '.join(f'{k} {v}s' for k, v in cool.items()) or '없음'}",
        f"인박스: 대기 {pending} / 전체 {len(items)}",
    ]
    try:
        from tools.monomint import indexnow
        lines.append(f"IndexNow 키: {indexnow.KEY_FILE.name} ({'있음' if indexnow.KEY_FILE.exists() else '없음'})")
    except Exception:
        pass
    return "\n".join(lines)


def _qa_text() -> str:
    res = subprocess.run([sys.executable, "tools/qa.py", "--json"], cwd=REPO_ROOT,
                         capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=400)
    if res.returncode == 2:
        return "❌ QA 관측 실패: " + (res.stderr or res.stdout).strip()[-300:]
    try:
        rep = json.loads(res.stdout)
    except ValueError:
        tail = [ln for ln in (res.stdout or "").splitlines() if ln.startswith(("RESULT", "FAIL", "WARN"))]
        return "QA: " + ("\n".join(tail[:10]) or "결과를 읽지 못했다")
    out = [f"{'✅' if rep.get('result') == 'PASS' else '❌'} QA {rep.get('result')} ({rep.get('duration_s')}s)"]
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
    return "🧲 수집\n" + "\n".join(f"- {o}" for o in out)


def _build_text(idea: str) -> str:
    plan = ag.plan_app(idea)
    built = ag.build_app(plan)
    if ag.verify_and_heal(plan["slug"]):
        return f"✅ {plan['title']} ({plan['slug']}) QA PASS · {plan['provider']}"
    undone = ag.revert_app(plan["slug"], built.get("new_app", True))
    return f"❌ QA 실패로 되돌림: {plan['slug']} ({', '.join(undone) or '변경 없음'})"


def _improve_text(rest: str) -> str:
    parts = rest.strip().split(maxsplit=1)
    if len(parts) < 2:
        return "형식: /improve <slug> <지시>"
    slug, instruction = parts[0], parts[1]
    snap = ag.snapshot_app(slug)
    if not snap:
        return f"apps/{slug}/ 를 찾지 못했다"
    res = ag.improve_app(slug, instruction)
    if not res.get("changed"):
        return f"변경 없음: {slug}"
    if ag.verify_and_heal(slug):
        return f"✅ {slug} {res.get('version')} QA PASS · {', '.join(res['changed'])}"
    undone = ag.revert_app(slug, False, snap)
    return f"❌ QA 실패로 되돌림: {slug} ({', '.join(undone)})"


def _chat(txt: str) -> str:
    h = _lh()
    h.append(f"User: {txt}")
    kw = ("전략", "분석", "추천", "개선", "왜", "어떻게", "고칠", "기획", "코드", "데이터", "방문자", "수익")
    tier = "light" if (len(txt) < 18 and not any(k in txt for k in kw)) else "hard"
    prompt = (
        "너는 1인 웹창업가(Monomint-Lab)의 공동창업자이자 전략가다.\n"
        "브랜드 MonoMint: 딥 차콜(#060809) 바탕에 민트(#38f2c7) 하나, 시스템 폰트, "
        "로그인·서버·광고 없는 정적 웹, 제작자 표기 'by Carpe.diem', 이틀에 하나 새 미니 앱.\n"
        f"현재 앱: {ag._apps()}\nGA4 현황: {ag._stats()}\n최근 대화:\n"
        + "\n".join(h[-6:])
        + "\n규칙: 1) ###, **, * 같은 마크다운 기호 절대 금지. 카톡으로 동료에게 말하듯 자연스러운 한국어로 답하라. "
          "2) 질문 핵심을 정확히 짚어 구체적 수치·앱·바로 실행할 액션만 말하라. 3) 모르는 수치는 지어내지 말고 '아직 모른다'고 말하라."
    )
    prov, rep = router.ask(prompt, 2560, 0.4, False, tier=tier, thinking_level="LOW")
    rep = re.sub(r"(?m)^#{1,6}\s*", "", rep).replace("**", "")
    rep = re.sub(r"(?m)^\s*[-*]\s+", "• ", rep).strip()
    h.append(f"Agent: {rep}")
    _sh(h)
    return f"[{prov}] {rep}"


def dispatch(txt: str) -> str:
    """텔레그램 메시지와 인박스 항목이 같이 쓰는 단일 진입점."""
    t = (txt or "").strip()
    if not t:
        return ""
    low = t.lower()
    if low in ("/status", "/상태"):
        return _status_text()
    if low in ("/qa", "/검증"):
        return _qa_text()
    if low in ("/help", "/도움말", "/start", "/시작"):
        return HELP
    if t.startswith(("/measure", "/측정")):
        cli.measure()
        return "📊 GA4·GSC 측정을 저장했습니다."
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
    return _chat(t)


# ---------------------------------------------------------------------------
# 인박스 처리
# ---------------------------------------------------------------------------

def _process_inbox() -> None:
    _pull()
    items = _load_inbox()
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
                item["status"] = "done"
            except Exception as e:
                item["status"] = "error"
                result = f"{type(e).__name__}: {e}"
            item["done_at"] = _now()
            item["result"] = str(result)[:500]
            _save_inbox(items)
            done, how = _commit_inbox(f"chore(inbox): {item['status']} {item.get('id')}")
            print(f"[인박스] {item.get('id')} {item['status']} — push {'ok' if done else '실패(' + how + ')'}", flush=True)
            _tell(f"📥 인박스 {item.get('id')} — {item['status']}\n{str(result)[:1500]}")
    finally:
        _release_lock()


# ---------------------------------------------------------------------------
# 메인 루프
# ---------------------------------------------------------------------------

_warned: dict[str, float] = {}


def _warn(key: str, text: str, every: int = 300) -> None:
    """같은 경고를 5분에 한 번만 보낸다(네트워크가 끊겨도 스팸이 되지 않게)."""
    now = time.time()
    if now - _warned.get(key, 0) < every:
        return
    _warned[key] = now
    _tell(text)


def run():
    env = router.load_env()
    tok, my = env.get("TELEGRAM_BOT_TOKEN", ""), env.get("TELEGRAM_CHAT_ID", "")
    if not tok:
        print("TELEGRAM_BOT_TOKEN이 없다. ~/.config/monomint/.env를 확인해라.", flush=True)
        return
    off, last_pull = 0, 0.0
    _tell("🤖 텔레그램 원격 에이전트 online — 명령은 /help, 작업 큐는 30초마다 확인합니다.")
    print("[시작] 텔레그램 원격 에이전트", flush=True)
    while not cli.is_stopped():
        try:
            updates = _api(tok, "getUpdates", {"offset": off, "timeout": 20}, timeout=35).get("result", [])
            for u in updates:
                off = u.get("update_id", off) + 1
                m = u.get("message") or {}
                cid = str((m.get("chat") or {}).get("id", ""))
                txt = (m.get("text") or "").strip()
                if cid != my or not txt:
                    continue
                print(f"[수신] {txt}", flush=True)
                try:
                    reply = dispatch(txt)
                except Exception as e:
                    reply = f"⚠️ {txt.split()[0]} 실패: {type(e).__name__}: {str(e)[:200]}"
                    print(f"[명령 오류] {e}", flush=True)
                if reply:
                    _tell(reply)
        except Exception as e:
            print(f"[텔레그램 오류] {e}", flush=True)
            _warn("telegram", f"⚠️ 텔레그램 연결 오류: {type(e).__name__}: {str(e)[:160]}")
            time.sleep(5)

        if time.time() - last_pull >= PULL_EVERY:
            last_pull = time.time()
            try:
                _process_inbox()
            except Exception as e:
                print(f"[인박스 오류] {e}", flush=True)
                _warn("inbox", f"⚠️ 인박스 처리 오류: {type(e).__name__}: {str(e)[:160]}")
        time.sleep(1)


if __name__ == "__main__":
    run()
