#!/usr/bin/env python3
"""토스 제출용 로고 600×600·썸네일 1932×828 (01·19·20, 1223-20).

    MM_FONT_DIR=/경로/Pretendard/static python3 tools/toss_art.py   # -> tools/toss-assets/{01,19,20}/

게임마다 자기 세계관 색과 그림만 씁니다(민트 공통룩 없음).
  01 별수없다: 밤하늘 남색 + 별빛 골드 코어(#ffc93c, game.js 코어 6번 색)
  19 킹받는 퀸: 종이색(#f3dfb8) + 오려 붙인 빨간 카드(#c93a27) + ui.js 왕관 경로
  20 썸 밀당: 분홍 그라데이션(#ffdbe9→#fff6ec) + chars.js 썸녀·썸남 SVG
필요: Pillow, cairosvg, node, Pretendard OTF(Black·Bold). 남의 그림·글꼴 파일은 저장소에 넣지 않습니다.
"""
import os, subprocess, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = tempfile.mkdtemp(prefix="toss-art-")
import math, random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = os.path.join(os.environ.get('MM_FONT_DIR', '/tmp/pt/package/dist/public/static'), 'Pretendard-')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', 'toss-assets')
def font(w, s): return ImageFont.truetype(F + w + '.otf', s)
def grad(w, h, top, bot):
    im = Image.new('RGB', (w, h), top); d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1); d.line([(0, y), (w, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bot)))
    return im
def hexagon(d, cx, cy, r, fill, edge, ew):
    pts = [(cx + r * math.cos(math.radians(60 * i - 90)), cy + r * math.sin(math.radians(60 * i - 90))) for i in range(6)]
    d.polygon(pts, fill=fill); d.line(pts + [pts[0]], fill=edge, width=ew, joint='curve')
def stars(im, n, seed, box):
    d = ImageDraw.Draw(im); rnd = random.Random(seed)
    for _ in range(n):
        x = rnd.uniform(box[0], box[2]); y = rnd.uniform(box[1], box[3]); r = rnd.choice([1, 1, 2, 2, 3])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 236, 190) if rnd.random() < .7 else (255, 201, 60))
def core(im, cx, cy, r, num):
    glow = Image.new('RGBA', im.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    gd.ellipse([cx - r * 1.5, cy - r * 1.5, cx + r * 1.5, cy + r * 1.5], fill=(255, 201, 60, 90))
    glow = glow.filter(ImageFilter.GaussianBlur(r * .35)); im.paste(glow, (0, 0), glow)
    d = ImageDraw.Draw(im)
    hexagon(d, cx, cy, r, (255, 201, 60), (127, 90, 8), max(4, int(r * .07)))
    hexagon(d, cx, cy - r * .06, r * .78, (255, 230, 160), (255, 230, 160), 1)
    f = font('Black', int(r * 1.05)); d.text((cx, cy + r * .02), str(num), font=f, fill=(90, 60, 4), anchor='mm')
def orbit(im, cx, cy, rx, ry, w):
    lay = Image.new('RGBA', im.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(lay)
    ld.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=(255, 201, 60, 150), width=w)
    lay = lay.rotate(-18, center=(cx, cy)); im.paste(lay, (0, 0), lay)
def paste(im, path, cx, cy, size):
    p = Image.open(path).convert('RGBA').resize((size, size), Image.LANCZOS); im.paste(p, (int(cx - size / 2), int(cy - size / 2)), p)
def heart(d, cx, cy, s, fill):
    d.ellipse([cx - s, cy - s * .6, cx, cy + s * .4], fill=fill); d.ellipse([cx, cy - s * .6, cx + s, cy + s * .4], fill=fill)
    d.polygon([(cx - s * .97, cy - s * .02), (cx + s * .97, cy - s * .02), (cx, cy + s * 1.05)], fill=fill)
def card(d, box, fill, shadow, r):
    x0, y0, x1, y1 = box; d.rounded_rectangle([x0 + 10, y0 + 14, x1 + 10, y1 + 14], r, fill=shadow); d.rounded_rectangle(box, r, fill=fill)

def g01(kind):
    W, H = (600, 600) if kind == 'logo' else (1932, 828)
    im = grad(W, H, (16, 22, 52), (5, 7, 15)).convert('RGBA'); stars(im, 70 if kind == 'logo' else 220, 1, (0, 0, W, H))
    if kind == 'logo':
        orbit(im, 300, 300, 250, 120, 6); core(im, 300, 300, 150, 2)
    else:
        orbit(im, 1460, 414, 380, 170, 8)
        core(im, 1300, 470, 150, 2); core(im, 1590, 330, 105, 4); core(im, 1620, 600, 70, 1)
        d = ImageDraw.Draw(im)
        d.text((150, 330), '별수없다', font=font('Black', 190), fill=(255, 201, 60), anchor='lm')
        d.text((156, 520), '같은 숫자끼리 붙이면 펑, 더 커져요', font=font('Bold', 62), fill=(255, 236, 190), anchor='lm')
    return im.convert('RGB')

CROWNS = [(0, 1), (1, 3), (2, 0), (3, 2), (4, 4)]
def g19(kind):
    W, H = (600, 600) if kind == 'logo' else (1932, 828)
    im = Image.new('RGBA', (W, H), (243, 223, 184)); d = ImageDraw.Draw(im)
    # paper grid of colored regions (game's own region feel, simplified)
    cols = [(232, 150, 120), (240, 201, 106), (150, 190, 140), (160, 180, 220), (200, 160, 210)]
    if kind == 'logo':
        card(d, (70, 70, 530, 530), (201, 58, 39), (142, 42, 29), 60)
        paste(im, os.path.join(ART, 'crown.png'), 300, 285, 380)
    else:
        n, cs, gx, gy = 5, 118, 1180, 120
        for r in range(n):
            for c in range(n):
                col = cols[(r * 2 + c * 3 + (r * c) % 2) % len(cols)]
                if (r, c) in CROWNS: col = cols[CROWNS.index((r, c))]
                d.rounded_rectangle([gx + c * cs, gy + r * cs, gx + c * cs + cs - 10, gy + r * cs + cs - 10], 16, fill=col)
        for r, c in CROWNS:
            paste(im, os.path.join(ART, 'crown.png'), gx + c * cs + (cs - 10) / 2, gy + r * cs + (cs - 10) / 2 + 2, 92)
        card(d, (130, 230, 1020, 470), (201, 58, 39), (142, 42, 29), 40)
        d.text((575, 352), '킹받는 퀸', font=font('Black', 160), fill=(255, 248, 234), anchor='mm')
        d.text((140, 590), '줄과 색 구역마다 왕관 하나씩', font=font('Bold', 64), fill=(43, 29, 18), anchor='lm')
    return im.convert('RGB')

def g20(kind):
    W, H = (600, 600) if kind == 'logo' else (1932, 828)
    im = grad(W, H, (255, 219, 233), (255, 246, 236)).convert('RGBA'); d = ImageDraw.Draw(im)
    if kind == 'logo':
        paste(im, os.path.join(ART, 'her.png'), 185, 345, 320); paste(im, os.path.join(ART, 'him-wink.png'), 415, 345, 320)
        heart(d, 300, 96, 40, (224, 57, 107))
    else:
        paste(im, os.path.join(ART, 'her.png'), 1270, 470, 520); paste(im, os.path.join(ART, 'him-wink.png'), 1680, 470, 520)
        heart(d, 1475, 120, 58, (224, 57, 107))
        d.text((150, 330), '썸 밀당', font=font('Black', 190), fill=(90, 24, 54), anchor='lm')
        d.text((156, 520), '끼어들 칸을 보고 밀고 당기기', font=font('Bold', 62), fill=(122, 53, 83), anchor='lm')
    return im.convert('RGB')



def prepare():
    js = ("global.window={Image:function(){}};eval(require('fs').readFileSync(process.argv[1],'utf8'));"
          "var fs=require('fs'),C=window.PushChars,X='<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"400\" height=\"400\" ';"
          "fs.writeFileSync(process.argv[2]+'/her.svg',C.svg('her').replace('<svg ',X));"
          "fs.writeFileSync(process.argv[2]+'/him-wink.svg',C.svg('him',true).replace('<svg ',X));")
    subprocess.run(["node", "-e", js, os.path.join(ROOT, "apps", "20-pushover", "chars.js"), ART], check=True)
    import cairosvg
    for w in ("her", "him-wink"):
        cairosvg.svg2png(url=os.path.join(ART, w + ".svg"), write_to=os.path.join(ART, w + ".png"), output_width=800, output_height=800)
    crown = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="800" height="800">'
             '<path fill="#ffd21f" stroke="#2b1d12" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" d="M3 18L2 7l6 4 4-7 4 7 6-4-1 11z"/>'
             '<path fill="none" stroke="#2b1d12" stroke-width="2.4" stroke-linecap="round" d="M4 21h16"/></svg>')
    cairosvg.svg2png(bytestring=crown.encode(), write_to=os.path.join(ART, "crown.png"))


prepare()
for g, fn in (('01', g01), ('19', g19), ('20', g20)):
    for kind, name in (('logo', 'logo-600x600.png'), ('thumb', 'thumbnail-1932x828.png')):
        im = fn(kind); im.save('%s/%s/%s' % (OUT, g, name), optimize=True); print(g, name, im.size)
