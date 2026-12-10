import re
from pathlib import Path
from tools.monomint import router

ROOT = Path(__file__).resolve().parents[2]
APP_DIR = ROOT / "apps" / "03-five-sec"


def _strip_fences(text: str) -> str:
    text = text.strip()
    m = re.search(r"```(?:html)?\s*(<!DOCTYPE html.*</html>)\s*```", text, re.S | re.I)
    if m:
        return m.group(1).strip()
    m2 = re.search(r"(<!DOCTYPE html.*</html>)", text, re.S | re.I)
    return m2.group(1).strip() if m2 else text


def _extract_js_hints() -> str:
    js = (APP_DIR / "game.js").read_text(encoding="utf-8")
    ids = sorted(set(re.findall(r"getElementById\(['\"]([^'\"]+)['\"]\)", js)))
    classes = sorted(set(re.findall(r"classList\.(?:add|remove|toggle|contains)\(['\"]([^'\"]+)['\"]", js)))
    attrs = sorted(set(re.findall(r"setAttribute\(['\"]([^'\"]+)['\"]", js)))
    return f"DOM IDs: {', '.join(ids)}\nCSS classes toggled by JS: {', '.join(classes)}\nAttrs: {', '.join(attrs)}"


def build_five_sec():
    hints = _extract_js_hints()
    print("game.js 단서 추출 완료 -> AI 릴레이 호출 중...", flush=True)

    prompt_index = f"""Create a complete, responsive, single-file Korean HTML5 game page `apps/03-five-sec/index.html` ("5초 감각 챌린지") matching MonoMint Web Arcade's dark theme (`#060809` bg, `#0f1418` card, `#00e5a0` accent, crisp monospace timer).

STRICT REQUIREMENTS:
1. Include ALL of these exact DOM IDs required by `game.js`:
{hints}
2. `#ringProgress` must be an SVG `<circle>` inside a centered timer ring (`stroke-dasharray` / `stroke-dashoffset` animated).
3. `#optMute` and `#optMotion` must be `<input type="checkbox">` inside `#statsSheet`.
4. `#startOverlay`, `#resultOverlay`, `#statsSheet` must toggle visibility cleanly (support both `.hidden` / `.open` / `.active` / `.show` classes as needed by JS).
5. Top header: link back to `../../` ("MonoMint"), title "5초 감각 챌린지", link to `guide.html`, and `<span class="mm-pill">v1.0.0</span>`.
6. Include `<link rel="manifest" href="manifest.webmanifest">` and `<link rel="icon" href="../../assets/icon.svg">`.
7. Load scripts at bottom in exact order: `<script src="audio.js"></script>` then `<script src="game.js"></script>`.
8. QA rules: ZERO horizontal scroll on 320px width (`overflow-x: hidden`, `box-sizing: border-box`), ALL clickable `a, button` must have `min-width: 44px; min-height: 44px;`.
9. Output ONLY valid raw HTML (`<!DOCTYPE html>...</html>`), no markdown or explanation."""

    prov1, html_index = router.ask(prompt_index, max_tokens=6000, temperature=0.2, use_cache=False)
    html_index = _strip_fences(html_index)
    (APP_DIR / "index.html").write_text(html_index, encoding="utf-8")
    print(f"[생성 완료] apps/03-five-sec/index.html ({len(html_index)} bytes, 공급자: {prov1})", flush=True)

    prompt_guide = """Create `apps/03-five-sec/guide.html` in Korean for "5초 감각 챌린지" matching MonoMint Web Arcade dark theme (`#060809` bg, `#0f1418` card, `#00e5a0` accent).
Include:
- Top bar with link to `./` ("게임으로 돌아가기"), link to `../../` ("아케이드 홈"), and `<span class="mm-pill">v1.0.0</span>`.
- Clear Korean guide: 게임 방법 (5.000초 맞추기), 블라인드 구간(2.5초 후 숫자 숨김), 데일리 챌린지(매일 목표 시간), 등급표(S/A/B/C), 조작 팁(스페이스바/터치).
- QA rules: ZERO horizontal scroll on 320px width, ALL `a, button` have `min-width: 44px; min-height: 44px;`.
- Output ONLY valid raw HTML (`<!DOCTYPE html>...</html>`), no markdown or explanation."""

    prov2, html_guide = router.ask(prompt_guide, max_tokens=2500, temperature=0.2)
    html_guide = _strip_fences(html_guide)
    (APP_DIR / "guide.html").write_text(html_guide, encoding="utf-8")
    print(f"[생성 완료] apps/03-five-sec/guide.html ({len(html_guide)} bytes, 공급자: {prov2})", flush=True)


if __name__ == "__main__":
    build_five_sec()