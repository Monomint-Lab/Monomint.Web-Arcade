import json, os, subprocess, sys
from datetime import date, datetime
from pathlib import Path
import typer
from tools.monomint import router, notify, repos

app = typer.Typer(help="Monomint CLI")
REPO_ROOT = Path(__file__).resolve().parents[2]
STATS_DIR = REPO_ROOT / "stats"
INBOX = Path(__file__).resolve().parent / "inbox.json"

def _safe_ga4() -> dict:
    try:
        from tools.monomint import ga4
        return ga4.fetch_report()
    except Exception as e:
        return {"ok": False, "error": str(e)}

def _notify(msg: str):
    try: notify.send(msg)
    except Exception: pass

def is_stopped() -> bool:
    return (REPO_ROOT / "STOP").exists() or (Path(__file__).resolve().parent / "STOP").exists()

@app.command()
def status():
    """오늘 사용량 · 키 · 서킷 브레이커 · 앱 · 인박스 한눈에."""
    state = router.load_state(); keys = router.get_key_status()
    apps = sorted(p.name for p in (REPO_ROOT / "apps").iterdir() if p.is_dir())
    counts = state.get("daily_counts") or {}
    print(f"STOP: {is_stopped()} | 날짜: {counts.get('date') or '-'}")
    print(f"활성 저장소: {repos.active()}")
    print("사용량: " + (", ".join(f"{pid} {counts.get(pid, 0)}" for pid, _, _ in router.ALL_PROVIDERS) or "-"))
    for pid, _, label in router.PROVIDERS:
        print(f"- {label}: {'등록됨' if keys.get(pid) else '미등록'}")
    print(f"- {router.OLLAMA_LABEL}: {router.ollama_summary()}")
    print(f"- {router.GEMINI_CLI_LABEL}: {router.gemini_cli_summary()}")
    cool = router.active_cooldowns()
    print("서킷 브레이커: " + (", ".join(f"{k} {v}s" for k, v in cool.items()) if cool else "없음"))
    print(f"앱: {', '.join(apps) or '없음'}")
    try:
        from tools.monomint import indexnow
        print(f"IndexNow 키: {indexnow.KEY_FILE.name} ({'있음' if indexnow.KEY_FILE.exists() else '없음'})")
    except Exception as e:
        print(f"IndexNow: 오류 {e}")
    pending = [i for i in (_load_inbox() or []) if i.get("status") == "pending"]
    print(f"인박스: 대기 {len(pending)}건 / 전체 {len(_load_inbox() or [])}건")
    print(f"PSI_API_KEY: {'등록됨' if (router.load_env().get('PSI_API_KEY') or '') else '없음(무료 한도로 호출)'}")

@app.command()
def repo(name: str = typer.Argument("", help="저장소 이름·별칭(예: tools, review, owner/name)")):
    """활성 저장소를 바꿉니다(텔레그램 /repo 와 같은 동작)."""
    text, _kb = repos.switch(name)
    print(text)


@app.command("test-ai")
def test_ai():
    for pid, _, label in router.PROVIDERS:
        try: print(f"- {label}: OK -> {router.call_provider(pid, 'Reply with only: OK', 128, 0.0)[:30]}", flush=True)
        except Exception as e: print(f"- {label}: 실패 ({e})", flush=True)
    o = router.ollama_status(force=True)
    if not router.gemini_cli_bin():
        print(f"- {router.GEMINI_CLI_LABEL}: 건너뜀 (gemini 미설치 · GEMINI_CLI_BIN으로 경로 지정 가능)", flush=True)
    else:
        try: print(f"- {router.GEMINI_CLI_LABEL}: OK -> {router.call_provider(router.GEMINI_CLI_ID, 'Reply with only: OK', 64, 0.0)[:30]} ({router.gemini_cli_model() or 'CLI 기본'})", flush=True)
        except Exception as e: print(f"- {router.GEMINI_CLI_LABEL}: 실패 ({e})", flush=True)
    if not o["up"]:
        print(f"- {router.OLLAMA_LABEL}: 건너뜀 (서버 없음 · {o['base']})", flush=True); return
    if not o["model"]:
        print(f"- {router.OLLAMA_LABEL}: 건너뜀 (모델 없음 · `ollama pull <모델>`)", flush=True); return
    try: print(f"- {router.OLLAMA_LABEL}: OK -> {router.call_provider(router.OLLAMA_ID, 'Reply with only: OK', 64, 0.0)[:30]} ({o['model']})", flush=True)
    except Exception as e: print(f"- {router.OLLAMA_LABEL}: 실패 ({e})", flush=True)

@app.command()
def verify():
    raise typer.Exit(code=subprocess.run([sys.executable, "tools/qa.py"], cwd=REPO_ROOT).returncode)

@app.command()
def measure():
    if is_stopped(): raise typer.Exit(code=0)
    STATS_DIR.mkdir(parents=True, exist_ok=True)
    today = date.today().isoformat(); g = _safe_ga4()
    try:
        from tools.monomint import gsc
        sc = gsc.fetch_report()
    except Exception as e:
        sc = {"ok": False, "reason": str(e)}
    snap = {"date": today, "at": datetime.now().isoformat(timespec="seconds"), "ga4": g, "gsc": sc}
    (STATS_DIR / f"{today}.json").write_text(json.dumps(snap, ensure_ascii=False, indent=2), encoding="utf-8")
    top = ", ".join(f"{r['path']}({r['views']})" for r in g.get("top_pages", [])[:3])
    print(f"[measure 완료] {today}.json (GA4: {top or g})", flush=True)
    qtop = ", ".join(f"{r['query']}({r['clicks']}/{r['impr']})" for r in sc.get("top_queries", [])[:3]) or ("수집 대기중" if sc.get("ok") else "미연결")
    _notify(f"🍉 MonoMint 일일 측정 ({today})\nGA4: {top or g}\nGSC: {qtop}")

@app.command()
def agent(idea: str = typer.Option("", "--idea"), dry_run: bool = typer.Option(False, "--dry-run"), ship_pr: bool = typer.Option(False, "--ship")):
    if is_stopped(): raise typer.Exit(code=0)
    from tools.monomint import agent as ag
    plan = ag.plan_app(idea)
    print(f"[기획 완료] ({plan['provider']}) {plan['slug']} - {plan['title']}: {plan['desc']}", flush=True)
    if dry_run: return
    built = ag.build_app(plan)
    ok = ag.verify_and_heal(plan["slug"])
    if not ok:
        undone = ag.revert_app(plan["slug"], built.get("new_app", True))
        _notify(f"[실패] 에이전트 QA 실패 — 되돌림: {plan['slug']} ({', '.join(undone) or '없음'})")
        print(f"[롤백] {', '.join(undone) or '없음'}", flush=True)
        raise typer.Exit(code=1)
    _notify(f"[완료] 에이전트 빌드 & QA PASS: {plan['title']} ({plan['slug']})")
    if ship_pr:
        b = f"agent/{plan['slug']}"
        subprocess.run(["git", "checkout", "-B", b], cwd=REPO_ROOT, check=True)
        subprocess.run(["git", "add", f"apps/{plan['slug']}/", "tools/qa.py", "sitemap.xml", "index.html", "stats/"], cwd=REPO_ROOT, check=True)
        subprocess.run(["git", "commit", "-m", f"feat(agent): add {plan['title']}"], cwd=REPO_ROOT, check=True)
        subprocess.run(["git", "push", "-u", "origin", b], cwd=REPO_ROOT, check=True)
        subprocess.run(["gh", "pr", "create", "--title", f"feat(agent): {plan['title']}", "--body", "GA4 기반 AI 에이전트 자동 기획·제작·검증 완료."], cwd=REPO_ROOT, check=True)

@app.command()
def improve(slug: str, instruction: str, verify_after: bool = typer.Option(True, "--verify/--no-verify")):
    """기존 앱을 지시대로 부분 개선하고 QA로 검증한다(실패하면 되돌린다)."""
    if is_stopped(): raise typer.Exit(code=0)
    from tools.monomint import agent as ag
    snap = ag.snapshot_app(slug)
    if not snap:
        print(f"apps/{slug}/ 가 없다", flush=True); raise typer.Exit(code=1)
    res = ag.improve_app(slug, instruction)
    print(json.dumps(res, ensure_ascii=False, indent=2), flush=True)
    if not res.get("changed"):
        raise typer.Exit(code=0)
    if verify_after and not ag.verify_and_heal(slug):
        undone = ag.revert_app(slug, new_app=False, snapshot=snap)
        print(f"[롤백] {', '.join(undone)}", flush=True)
        _notify(f"[실패] 개선 QA 실패 — 되돌림: {slug}")
        raise typer.Exit(code=1)
    _notify(f"[완료] 개선 & QA PASS: {slug} → {res.get('version')}")

@app.command()
def chat():
    from tools.monomint import chat as ch
    ch.start()


@app.command("tg-bot")
def tg_bot():
    from tools.monomint import tg_bot as tb; tb.run()

@app.command()
def collect(q: str = "html5 mini game", trends: bool = typer.Option(True, "--trends/--no-trends")):
    from tools.monomint import collector
    print(collector.collect_internal())
    print(collector.collect_github(q))
    if trends:
        print(collector.collect_trends())

@app.command("auto-loop")
def auto_loop(status: bool = typer.Option(False, "--status", help="스케줄·마지막 실행 요약만 본다"),
              once: bool = typer.Option(False, "--once", help="지금 한 번 실행(pull·QA·트렌드·아이디어)"),
              cycle: bool = typer.Option(False, "--cycle", help="상시 회전 1회(타겟 1개 개선→QA→푸시)"),
              target: str = typer.Option("", "--target", help="회전 타겟 키(예: app:02-salary-2027)"),
              instr: str = typer.Option("", "--instr", help="지시를 직접 넣어 회전 1회"),
              local: bool = typer.Option(False, "--local", help="라이브 대신 로컬 서버로 검증"),
              allow_local: bool = typer.Option(False, "--allow-local", help="모델을 로컬 올라마·Gemini CLI까지 허용(기본은 클라우드 무료 API 전담)"),
              force: bool = typer.Option(False, "--force", help="인박스·락 확인을 무시(중복 실행 주의)"),
              notify: bool = typer.Option(False, "--notify", help="같은 내용을 텔레그램으로도 보낸다")):
    """자율 점검 — 정기 회차(품질·트렌드·아이디어)와 상시 회전(타겟 1개 개선)."""
    from tools.monomint import autoloop
    if allow_local:
        # 수박이의 기본은 클라우드 전담. 이 플래그 한 번으로만 로컬 폴백을 허용한다.
        os.environ[autoloop.ALLOW_LOCAL_ENV] = "1"
    if cycle or instr or target:
        tgt = autoloop._target_by_key(target.strip()) if target.strip() else None
        if target.strip() and not tgt:
            print("알 수 없는 타겟: %s\n가능: %s" % (target, ", ".join(t["key"] for t in autoloop.targets())))
            raise typer.Exit(code=1)
        rep = autoloop.cycle_once(force=True, target=tgt, instruction=instr)
        if rep.get("skipped"):
            print("건너뜀: " + rep["skipped"])
            return
        print("🍉 상시 회전 1회 — %s" % (rep.get("target") or "-"))
        if rep.get("instruction"):
            print("지시: " + rep["instruction"])
        print(("[완료] " if rep.get("ok") else "[주의] ") + (rep.get("note") or "-"))
        if notify and rep.get("text"):
            try:
                notify.send(rep["text"])
            except Exception as e:
                print(f"[알림 실패] {e}", flush=True)
        if not rep.get("ok"):
            raise typer.Exit(code=1)
        return
    if status or not once:
        print(autoloop.status_text())
        return
    rep = autoloop.run_once(trigger="manual", live=(not local), force=force)
    print(rep.get("text") or "")
    if notify and rep.get("text") and not rep.get("skipped"):
        try:
            notify.send(rep["text"], autoloop.keyboard(rep))
        except Exception as e:
            print(f"[알림 실패] {e}", flush=True)
    if not rep.get("ok") and not rep.get("skipped"):
        raise typer.Exit(code=1)

@app.command()
def indexnow(urls: list[str] = typer.Option(None, "--url", help="특정 URL만 알린다(여러 번 지정 가능)"),
             dry_run: bool = typer.Option(False, "--dry-run", help="전송하지 않고 페이로드만 확인")):
    """IndexNow에 새 URL을 즉시 알린다(Bing·Naver 등). 기본은 sitemap.xml 전체."""
    from tools.monomint import indexnow as ix
    rep = ix.ping(urls or None, dry_run=dry_run)
    print(json.dumps(rep, ensure_ascii=False, indent=2) if not rep.get("ok") else ix.summary(rep))
    if not rep.get("ok"):
        raise typer.Exit(code=1)

@app.command("psi")
def psi(url: str = typer.Option("", "--url"), strategy: str = typer.Option("mobile", "--strategy")):
    """Google PageSpeed Insights — 모바일 성능·접근성·SEO 점수(무료)."""
    from tools.monomint import pagespeed
    rep = pagespeed.fetch(url or pagespeed.BASE, strategy)
    print(pagespeed.summary(rep))
    print(json.dumps(rep, ensure_ascii=False, indent=2))
    if not rep.get("ok"):
        raise typer.Exit(code=1)

@app.command()
def enqueue(cmd: list[str] = typer.Argument(None, help="큐에 넣을 명령(여러 개 가능)"),
            push: bool = typer.Option(False, "--push", help="큐 파일을 커밋·푸시까지")):
    """텔레그램 봇 작업 큐(inbox.json)에 명령을 넣는다. 같은 명령이 대기 중이면 건너뛴다."""
    cmds = [c for c in (cmd or []) if str(c).strip()]
    if not cmds:
        print("형식: python3 -m tools.monomint.cli enqueue \"/improve 02-salary-2027 지시\" [--push]")
        raise typer.Exit(code=1)
    items = _load_inbox()
    now = datetime.now().isoformat(timespec="seconds")
    ids = []
    for raw in cmds:
        one = " ".join(str(raw).split())
        if any(str(i.get("status")) in ("pending", "running") and str(i.get("cmd") or "").strip() == one
               for i in items):
            print(f"[enqueue] 이미 대기 중 — {one}")
            continue
        item = {"id": f"{datetime.now():%Y%m%d-%H%M%S}-{len(items) + 1}", "cmd": one,
                "status": "pending", "created_at": now, "done_at": None, "result": None}
        items.append(item)
        ids.append(item["id"])
        print(f"[enqueue] {item['id']} ← {one}")
    if not ids:
        return
    INBOX.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if push:
        for args in (["add", "tools/monomint/inbox.json"],
                     ["commit", "-m", f"chore(inbox): enqueue {len(ids)}건"],
                     ["push", "origin", "main"]):
            r = subprocess.run(["git", *args], cwd=REPO_ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
            print(f"git {' '.join(args[:2])}: {'ok' if r.returncode == 0 else (r.stderr or r.stdout).strip()[:200]}")


def _load_inbox() -> list:
    try:
        data = json.loads(INBOX.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []

if __name__ == "__main__":
    app()
