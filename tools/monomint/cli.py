import json, subprocess, sys
from datetime import date, datetime
from pathlib import Path
import typer
from tools.monomint import router, notify

app = typer.Typer(help="Monomint CLI")
REPO_ROOT = Path(__file__).resolve().parents[2]
STATS_DIR = REPO_ROOT / "stats"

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
    state = router.load_state(); keys = router.get_key_status()
    print(f"STOP: {is_stopped()} | counts: {state.get('daily_counts')}")
    for pid, _, label in router.PROVIDERS:
        print(f"- {label}: {'등록됨' if keys.get(pid) else '미등록'}")

@app.command("test-ai")
def test_ai():
    for pid, _, label in router.PROVIDERS:
        try: print(f"- {label}: OK -> {router.call_provider(pid, 'Reply with only: OK', 128, 0.0)[:30]}", flush=True)
        except Exception as e: print(f"- {label}: 실패 ({e})", flush=True)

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
    _notify(f"📊 MonoMint 일일 측정 ({today})\nGA4: {top or g}\nGSC: {qtop}")

@app.command()
def agent(idea: str = typer.Option("", "--idea"), dry_run: bool = typer.Option(False, "--dry-run"), ship_pr: bool = typer.Option(False, "--ship")):
    if is_stopped(): raise typer.Exit(code=0)
    from tools.monomint import agent as ag
    plan = ag.plan_app(idea)
    print(f"[기획 완료] ({plan['provider']}) {plan['slug']} - {plan['title']}: {plan['desc']}", flush=True)
    if dry_run: return
    ag.build_app(plan)
    if not ag.verify_and_heal(plan["slug"]):
        _notify(f"❌ 에이전트 QA 실패: {plan['slug']}")
        raise typer.Exit(code=1)
    _notify(f"✅ 에이전트 빌드 & QA PASS: {plan['title']} ({plan['slug']})")
    if ship_pr:
        b = f"agent/{plan['slug']}"
        subprocess.run(["git", "checkout", "-B", b], cwd=REPO_ROOT, check=True)
        subprocess.run(["git", "add", f"apps/{plan['slug']}/", "tools/qa.py", "stats/"], cwd=REPO_ROOT, check=True)
        subprocess.run(["git", "commit", "-m", f"feat(agent): add {plan['title']}"], cwd=REPO_ROOT, check=True)
        subprocess.run(["git", "push", "-u", "origin", b], cwd=REPO_ROOT, check=True)
        subprocess.run(["gh", "pr", "create", "--title", f"feat(agent): {plan['title']}", "--body", "GA4 기반 AI 에이전트 자동 기획·제작·검증 완료."], cwd=REPO_ROOT, check=True)


@app.command()
def chat():
    from tools.monomint import chat as ch
    ch.start()


@app.command("tg-bot")
def tg_bot():
    from tools.monomint import tg_bot as tb; tb.run()

@app.command()
def collect(q: str = "html5 mini game"):
    from tools.monomint import collector
    print(collector.collect_internal()); print(collector.collect_github(q))

if __name__ == "__main__":
    app()
