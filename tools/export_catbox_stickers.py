#!/usr/bin/env python3
"""21 고양이 상자 냥이 표정 13종 → 투명 512x512 PNG + contact-sheet.png.

사용: python3 tools/export_catbox_stickers.py   (Playwright 필요)
게임 코드(chars.js)는 읽기만 한다. 글꼴 기호 <text>는 여기서 SVG 도형으로 바꾼다.
모양 장식 없는 1칸 냥이(주황)를 쓴다.
"""
import base64
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "stickers" / "catbox-v1"
MOODS = "wait calm love lonely grumpy corner squish boss loaf lean wow yawn wink".split()

RENDER_JS = r"""
(mood) => {
  const solid = (d, c, w) => `<path d="${d}" fill="${c}" stroke="#fff" stroke-width="${w}" stroke-linejoin="round" paint-order="stroke"/>`;
  const line = (d, c, w) => ['#fff', c].map((col, i) =>
    `<path d="${d}" fill="none" stroke="${col}" stroke-width="${i ? w : w + 9}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  // 도형 좌표: 글자 크기 100 기준, 중심 (0,0)
  const SHAPE = {
    '♥': c => solid('M0 34C-14 22 -40 6 -40 -14C-40 -28 -30 -36 -20 -36C-11 -36 -4 -31 0 -23C4 -31 11 -36 20 -36C30 -36 40 -28 40 -14C40 6 14 22 0 34Z', c, 12),
    'z': c => line('M-17 -12H16L-17 24H18', c, 11),
    'Z': c => line('M-22 -30H22L-22 30H23', c, 12),
    '♪': c => solid('M2 -40L11 -40C13 -24 34 -22 30 2C27 -10 20 -13 11 -15V22C11 34 0 40 -11 40C-22 40 -28 34 -26 27C-23 17 -9 13 2 18Z', c, 12),
    '✦': c => solid('M0 -40Q7 -7 40 0Q7 7 0 40Q-7 7 -40 0Q-7 -7 0 -40Z', c, 12),
    '💢': c => line('M-34 -10Q-10 -10 -10 -34M10 -34Q10 -10 34 -10M34 10Q10 10 10 34M-10 34Q-10 10 -34 10', c, 11),
    '♨': c => line('M-20 8C-48 16 -36 38 0 38C36 38 48 16 20 8M-17 16q-11 -14 0 -27t0 -27M1 20q-11 -14 0 -29t0 -29M19 16q-11 -14 0 -27t0 -27', c, 7),
    '〃': c => line('M-8 -24L-28 22M24 -24L4 22', c, 11),
    '!': c => solid('M-11 -40H11L6 12H-6Z M-10 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z', c, 12),
  };
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${
    window.CatChars.draw([[0, 0]], 100, window.CatChars.FUR[0], 0, mood).replace('undefined', '')}</svg>`;
  const svg = document.querySelector('svg');
  for (const t of svg.querySelectorAll('text')) {
    const n = k => Number(t.getAttribute(k));
    const make = SHAPE[t.textContent];
    if (!make) throw new Error('도형 없는 기호: ' + t.textContent);
    const s = n('font-size');
    const g = document.createElementNS(svg.namespaceURI, 'g');
    g.setAttribute('transform', `translate(${n('x')} ${n('y') - s * .35}) scale(${s / 100})`);
    g.innerHTML = make(t.getAttribute('fill'));
    t.replaceWith(g);
  }
  const b = svg.querySelector('.cat').getBBox();
  return [b.x, b.y, b.x + b.width, b.y + b.height];
}
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 512, "height": 512})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_content("<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style><body></body>")
        page.evaluate("window.CatBox = { kind: () => 'plain' }")
        page.add_script_tag(path=str(ROOT / "apps" / "21-cat-box" / "chars.js"))

        # 13종이 같은 크기·위치가 되도록 전체를 감싸는 상자 하나로 맞춘다
        boxes = [page.evaluate(RENDER_JS, m) for m in MOODS]
        x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
        x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
        side = max(x1 - x0, y1 - y0) * 1.12  # 외곽선 + 여백
        view = f"{(x0 + x1 - side) / 2} {(y0 + y1 - side) / 2} {side} {side}"

        for mood in MOODS:
            page.evaluate(RENDER_JS, mood)
            page.evaluate("v => document.querySelector('svg').setAttribute('viewBox', v)", view)
            page.screenshot(path=str(OUT / f"{mood}.png"), omit_background=True)

        cells = "".join(
            f'<figure><img src="data:image/png;base64,{base64.b64encode((OUT / f"{m}.png").read_bytes()).decode()}">'
            f"<figcaption>{m}</figcaption></figure>"
            for m in MOODS
        )
        page.set_viewport_size({"width": 1280, "height": 1360})
        page.set_content(
            "<!doctype html><meta charset=utf-8><style>body{margin:0;padding:16px;background:#fff;"
            "font:700 22px system-ui,sans-serif;color:#222;display:grid;grid-template-columns:repeat(4,300px);gap:16px}"
            "figure{margin:0;height:320px;text-align:center;border-radius:12px;background:#e9ecf1}"
            "img{width:280px;height:280px;margin-top:6px}</style>" + cells
        )
        page.wait_for_function("[...document.images].every(i => i.complete)")
        page.screenshot(path=str(OUT / "contact-sheet.png"), full_page=True)
        browser.close()
    assert not errors, errors
    print(f"{len(MOODS)} stickers + contact-sheet.png → {OUT}")


if __name__ == "__main__":
    main()
