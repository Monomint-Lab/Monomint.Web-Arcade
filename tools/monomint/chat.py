from tools.monomint import router, agent as ag, notify, cli

def start():
    print("🤖 MonoMint 한글 명령창 (명령: /측정, /검증, /모델, /build 아이디어 | 종료: 종료)\n")
    history = []
    while True:
        try: txt = input("나 > ").strip()
        except (EOFError, KeyboardInterrupt): break
        if not txt: continue
        if txt.lower() in ("exit", "quit", "종료"): break
        if txt in ("/측정", "/measure"): cli.measure(); continue
        if txt.startswith(("/수집", "/collect")):
            from tools.monomint import collector
            q = txt.split(maxsplit=1)[1] if " " in txt else "html5 mini game"
            print(collector.collect_internal()); print(collector.collect_github(q)); continue
        if txt in ("/검증", "/verify"):
            try: cli.verify()
            except Exception as e: print("QA 결과:", getattr(e, "exit_code", e))
            continue
        if txt in ("/모델", "/models"):
            print(router.MODELS_FILE.read_text("utf-8") if router.MODELS_FILE.exists() else "기본값"); continue
        if txt.startswith("/build"):
            p = ag.plan_app(txt[6:].strip() or (history[-2] if len(history) >= 2 else ""))
            print(f"\n[기획] {p['slug']} - {p['title']}: {p['desc']}")
            built = ag.build_app(p); ok = ag.verify_and_heal(p["slug"])
            if not ok:
                undone = ag.revert_app(p["slug"], built.get("new_app", True))
                print("[롤백]", ", ".join(undone) or "없음")
            msg = f"{'✅ PASS' if ok else '❌ FAIL'}: {p['title']} ({p['slug']})"
            print(msg)
            try: notify.send(msg)
            except Exception: pass
            continue
        history.append(f"User: {txt}")
        kw = ("전략", "분석", "추천", "개선", "왜", "어떻게", "고칠", "기획", "코드", "데이터", "방문자", "수익")
        tier = "light" if (len(txt) < 18 and not any(k in txt for k in kw)) else "hard"
        prompt = f"너는 1인 웹창업가(Monomint-Lab)의 공동창업자다.\n앱: {ag._apps()}\nGA4: {ag._stats()}\n최근 대화:\n" + "\n".join(history[-6:]) + "\n한국어로 핵심만 구체적으로 답하고 바로 실행할 액션을 짚어라."
        prov, rep = router.ask(prompt, 2560, 0.4, False, tier=tier, thinking_level="LOW")
        history.append(f"Agent: {rep}"); print(f"\n에이전트({prov}) > {rep}\n")
