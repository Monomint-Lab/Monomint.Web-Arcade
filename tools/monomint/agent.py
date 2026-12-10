import json, re, subprocess, sys
from pathlib import Path
from tools.monomint import router, collector

ROOT = Path(__file__).resolve().parents[2]
_json = lambda t: json.loads(re.search(r"\{.*\}", t, re.S).group(0))
_html = lambda t: (re.search(r"(<!DOCTYPE html.*</html>)", t, re.S | re.I) or [t, t])[1].strip()
def _stats() -> str:
    fs = sorted((ROOT / "stats").glob("*.json")) if (ROOT / "stats").exists() else []
    if not fs: return "데이터 없음"
    d = json.loads(fs[-1].read_text("utf-8"))
    g = ", ".join(f"{r['path']}({r['users']}명/{r['views']}뷰)" for r in d.get("ga4", {}).get("top_pages", [])[:3]) or "없음"
    q = ", ".join(f"{r['query']}({r['clicks']}/{r['impr']})" for r in d.get("gsc", {}).get("top_queries", [])[:3]) or "수집중"
    return f"GA4: {g} | GSC: {q}"
_apps = lambda: sorted(p.name for p in (ROOT / "apps").iterdir() if p.is_dir())

def plan_app(idea: str = "") -> dict:
    apps = _apps(); no = f"{len(apps)+1:02d}"
    hint = idea or "Pick a viral 1-minute Korean browser micro-game or utility."
    p = f'Plan next MonoMint Web Arcade app (#060809 dark, Korean UI). Existing: {apps}. GA4: {_stats()}. Refs: {collector.get_refs(800)}. Idea: {hint}. Return ONLY JSON: {{"slug":"{no}-kebab-name","title":"한국어 제목","desc":"1~2문장","core_mechanic":"핵심 동작"}}'
    prov, raw = router.ask(p, max_tokens=1500, temperature=0.4, use_cache=False, tier="hard", thinking_level="LOW")
    d = _json(raw); d["provider"] = prov; d["no"] = no
    return d

def build_app(plan: dict):
    slug = plan["slug"]; d = ROOT / "apps" / slug; d.mkdir(parents=True, exist_ok=True)
    p1 = f'Create complete Korean single-file HTML5 app apps/{slug}/index.html for "{plan["title"]}" ({plan["desc"]}). Theme #060809 bg, #0f1418 card, #00e5a0 accent. Header: <a href="../../">MonoMint</a>, <a href="guide.html">가이드</a>, <span class="mm-pill">v1.0.0</span>. CSS: box-sizing:border-box; overflow-x:hidden; ALL a,button must have min-width:44px; min-height:44px; display:inline-flex; align-items:center; justify-content:center;. Refs:\n{collector.get_refs(600)}\nZero console errors. Output ONLY raw HTML.'
    prov1, h1 = router.ask(p1, max_tokens=6000, temperature=0.25, use_cache=False, tier="hard", thinking_level="MEDIUM")
    (d / "index.html").write_text(_html(h1), encoding="utf-8")
    p2 = f'Create Korean guide.html for "{plan["title"]}" (#060809 bg, #00e5a0 accent). Include <a href="./">돌아가기</a>, <a href="../../">홈</a>, <span class="mm-pill">v1.0.0</span>, min-width:44px; min-height:44px on a,button. Output ONLY raw HTML.'
    prov2, h2 = router.ask(p2, max_tokens=2500, temperature=0.2, use_cache=False, tier="light", thinking_level="LOW")
    (d / "guide.html").write_text(_html(h2), encoding="utf-8")
    qa_p = ROOT / "tools" / "qa.py"; qt = qa_p.read_text(encoding="utf-8")
    if slug not in qt:
        ins = f'    {{"path": "apps/{slug}/", "label": "/apps/{slug}/", "pill": "v1.0.0"}},\n    {{"path": "apps/{slug}/guide.html", "label": "/apps/{slug}/guide.html", "pill": "v1.0.0"}},\n'
        qa_p.write_text(qt.replace('    {"path": "privacy.html"', ins + '    {"path": "privacy.html"', 1), encoding="utf-8")
    print(f"[제작 완료] apps/{slug}/ ({prov1}, {prov2})", flush=True)

def verify_and_heal(slug: str, max_rounds: int = 4) -> bool:
    passes, idx = 0, ROOT / "apps" / slug / "index.html"
    for r in range(1, max_rounds + 1):
        res = subprocess.run([sys.executable, "tools/qa.py"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if res.returncode == 0:
            passes += 1
            print(f"[검증 PASS {passes}/2] 라운드 {r}", flush=True)
            if passes >= 2: return True
            _, rev = router.ask(f"2차 검수: 아래 HTML에서 한국어 어색함·기능 버그·모바일 불편 요소가 있으면 고치고, 문제 없으면 정확히 OK 한 단어만 답하고, 버그가 있을 때만 고친 전체 HTML을 반환하라.\n\n{idx.read_text(encoding='utf-8')[:12000]}", max_tokens=6000, temperature=0.1, use_cache=False, tier="hard", thinking_level="LOW")
            if rev.strip().upper() != "OK" and "<html" in rev.lower(): idx.write_text(_html(rev), encoding="utf-8")
            else: print("[2차 검수] 이상 없음 (OK)", flush=True)
            continue
        passes = 0
        errs = "\n".join([l for l in (res.stdout + res.stderr).splitlines() if "FAIL" in l or "WARN" in l][:8]) or res.stdout[-400:]
        print(f"[자가수정 {r}/{max_rounds}]\n{errs}", flush=True)
        _, fixed = router.ask(f"Fix these QA errors in HTML:\n{errs}\n\n{idx.read_text(encoding='utf-8')[:12000]}\nReturn ONLY raw HTML.", max_tokens=6000, temperature=0.1, use_cache=False, tier="hard")
        idx.write_text(_html(fixed), encoding="utf-8")
    return False
