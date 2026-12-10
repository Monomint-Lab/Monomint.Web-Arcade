import re
import json, time, urllib.request
from pathlib import Path
from tools.monomint import router, notify, agent as ag, cli

HIST = Path.home() / ".config" / "monomint" / "chat_history.json"
_lh = lambda: json.loads(HIST.read_text(encoding="utf-8"))[-20:] if HIST.exists() else []
_sh = lambda h: HIST.write_text(json.dumps(h[-20:], ensure_ascii=False, indent=2), encoding="utf-8")

def _api(tok, m, p=None):
    req = urllib.request.Request(f"https://api.telegram.org/bot{tok}/{m}", data=json.dumps(p or {}).encode(), headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=35) as r: return json.loads(r.read().decode())

def run():
    env = router.load_env(); tok, my = env.get("TELEGRAM_BOT_TOKEN", ""), env.get("TELEGRAM_CHAT_ID", "")
    off = 0; notify.send("🤖 텔레그램 원격 에이전트 업그레이드 완료! (난이도별 모델 자동 선택)")
    while not cli.is_stopped():
        try:
            for u in _api(tok, "getUpdates", {"offset": off, "timeout": 25}).get("result", []):
                off = u["update_id"] + 1; m = u.get("message") or {}
                cid, txt = str(m.get("chat", {}).get("id", "")), (m.get("text") or "").strip()
                if cid != my or not txt: continue
                print(f"[수신] {txt}", flush=True)
                if txt == "/measure": cli.measure()
                elif txt.startswith(("/collect", "/수집")):
                    from tools.monomint import collector
                    q = txt.split(maxsplit=1)[1] if " " in txt else "html5 mini game"
                    collector.collect_internal(); notify.send(collector.collect_github(q)[:3500])
                elif txt == "/models": notify.send(router.MODELS_FILE.read_text(encoding="utf-8") if router.MODELS_FILE.exists() else "기본값 사용 중")
                elif txt.startswith("/build"):
                    notify.send("🛠️ 기획·제작 시작..."); p = ag.plan_app(txt[6:].strip()); ag.build_app(p)
                    notify.send(f"{'✅ PASS' if ag.verify_and_heal(p['slug']) else '❌ FAIL'}: {p['title']}")
                else:
                    h = _lh(); h.append(f"User: {txt}")
                    kw = ("전략", "분석", "추천", "개선", "왜", "어떻게", "고칠", "기획", "코드", "데이터", "방문자", "수익")
                    tier = "light" if (len(txt) < 18 and not any(k in txt for k in kw)) else "hard"
                    prompt = f"너는 1인 웹창업가(Monomint-Lab)의 공동창업자이자 전략가다.\n현재 앱: {ag._apps()}\nGA4 현황: {ag._stats()}\n최근 대화:\n" + "\n".join(h[-6:]) + "\n규칙: 1) ###, **, * 같은 마크다운 기호 절대 금지. 카톡으로 동료에게 말하듯 자연스럽고 읽기 쉬운 한국어로 답하라. 2) 질문 핵심을 정확히 짚어 구체적 수치·앱·바로 실행할 액션만 말하라."
                    prov, rep = router.ask(prompt, 2560, 0.4, False, tier=tier, thinking_level="LOW")
                    rep = re.sub(r"(?m)^#{1,6}\s*", "", rep).replace("**", ""); rep = re.sub(r"(?m)^\s*[-*]\s+", "• ", rep).strip()
                    h.append(f"Agent: {rep}"); _sh(h); notify.send(f"[{prov}] {rep}")
        except Exception as e:
            print(f"[오류] {e}", flush=True); time.sleep(3)
