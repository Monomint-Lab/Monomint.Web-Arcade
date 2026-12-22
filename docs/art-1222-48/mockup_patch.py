import re,sys,pathlib
R=pathlib.Path(sys.argv[1])
def edit(f,pairs=(),append=''):
    p=R/f; s=p.read_text()
    for a,b in pairs:
        assert a in s,(f,a); s=s.replace(a,b)
    p.write_text(s+append)
def recolor(f,rgb):
    p=R/f; p.write_text(p.read_text().replace('56,242,199',rgb).replace('56, 242, 199',rgb))
# ---- 01 별수없다: 심해·우주 네온 아케이드 ----
recolor('apps/01-orbit-merge/style.css','34,211,255')
edit('apps/01-orbit-merge/game.js',[
("""    { a: '#a6f7ff', b: '#0b566e', g: '#39d9ff' },
    { a: '#b7cbff', b: '#17387f', g: '#5b8dff' },
    { a: '#d9b3ff', b: '#41197a', g: '#a765ff' },
    { a: '#ffb3dc', b: '#711544', g: '#ff5fa8' },
    { a: '#ffc39a', b: '#7d3208', g: '#ff8a4c' },
    { a: '#ffe6a0', b: '#7f5a08', g: '#ffc93c' }""",
"""    { a: '#c9fbff', b: '#00a9d6', g: '#22d3ff' },
    { a: '#d8dcff', b: '#3b46ff', g: '#6b78ff' },
    { a: '#f0d2ff', b: '#8a1bff', g: '#b44cff' },
    { a: '#ffd0f2', b: '#e3007e', g: '#ff2ea6' },
    { a: '#ffe1cc', b: '#ff3d5e', g: '#ff5d73' },
    { a: '#fffbd0', b: '#ff9d00', g: '#ffd21f' }"""),
("""      bg.addColorStop(0, '#0d1a18');
      bg.addColorStop(0.55, '#080c0b');
      bg.addColorStop(1, '#060809');""","""      bg.addColorStop(0, '#1a1656');
      bg.addColorStop(0.55, '#0a0a2e');
      bg.addColorStop(1, '#03030f');"""),
("""    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, G.w, G.h);
""","""    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, G.w, G.h);
    for (var si = 0; si < 90; si++) { var sx = (si * 137.5) % G.w, sy = (si * 89.3 + si * si * 7) % G.h; ctx.fillStyle = 'rgba(190,220,255,' + (0.15 + (si % 5) * 0.11) + ')'; ctx.fillRect(sx, sy, si % 11 ? 1.2 : 2.4, si % 11 ? 1.2 : 2.4); }
    ctx.lineWidth = 1.5;
    [[0.62, 'rgba(34,211,255,.22)', -0.35], [0.82, 'rgba(255,46,166,.18)', 0.3], [1.05, 'rgba(34,211,255,.10)', -0.15]].forEach(function (o) { ctx.strokeStyle = o[1]; ctx.beginPath(); ctx.ellipse(G.w / 2, G.h * 0.55, G.w * o[0], G.w * o[0] * 0.34, o[2], 0, Math.PI * 2); ctx.stroke(); });
"""),
("""    var radius = G.cell * 0.2;
    for""","""    var radius = G.cell * 0.5;
    for"""),
("ctx.fillStyle = 'rgba(255,255,255,.022)';","ctx.fillStyle = 'rgba(80,120,255,.07)';"),
("ctx.strokeStyle = 'rgba(255,255,255,.05)';","ctx.strokeStyle = 'rgba(34,211,255,.20)';"),
])
edit('apps/01-orbit-merge/style.css',append="""
:root{--mm-bg:#03030f;--mm-bg-2:#0c0b2a;--mm-ink:#eef6ff;--mm-dim:#8f9bd6;--mm-soft:#c3ccff;--mm-mint:#22d3ff;--mm-mint-deep:#ff2ea6;--mm-mint-ink:#05041a;--mm-line:rgba(110,140,255,.28);--mm-line-2:rgba(34,211,255,.45)}
body{background:radial-gradient(120% 70% at 50% 0%,#1d1760 0%,#08072a 45%,#03030f 100%);font-family:"Trebuchet MS","Avenir Next",ui-rounded,system-ui,"Noto Sans KR",sans-serif}
.hud-value{font-size:34px;font-weight:900;color:#fff;text-shadow:0 0 12px #22d3ff,0 0 26px rgba(34,211,255,.6)}.hud-value--sm{font-size:19px;text-shadow:0 0 10px #ff2ea6;color:#ffc8e8}
.stage{border:2px solid rgba(34,211,255,.55);border-radius:34px;box-shadow:0 0 0 4px rgba(255,46,166,.12),0 0 40px rgba(34,211,255,.35),inset 0 0 40px rgba(120,80,255,.25)}
.btn{border-radius:999px;font-weight:900;letter-spacing:.04em}
.btn--primary{background:linear-gradient(100deg,#22d3ff,#8a5bff 55%,#ff2ea6);color:#fff;box-shadow:0 0 24px rgba(138,91,255,.75),inset 0 2px 0 rgba(255,255,255,.55);text-shadow:0 1px 4px rgba(0,0,0,.45)}
.btn--ghost,.hold,.icon-btn,.restart{background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(120,140,255,.05));border:1px solid rgba(34,211,255,.5);color:#dff6ff;border-radius:999px}
.title{font-size:44px;letter-spacing:.02em;font-style:italic;font-weight:900}.title span{background:linear-gradient(95deg,#22d3ff,#b44cff 50%,#ff2ea6);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 0 14px rgba(180,76,255,.8))}
.rules{background:rgba(20,18,70,.65);border-color:rgba(34,211,255,.35);border-radius:22px}.rules li::before{content:"✦";color:#ff2ea6}
.st-mark{filter:hue-rotate(40deg) saturate(2)}.st-brand-txt b span{color:#22d3ff}
.st-ver,.mm-foot-links a{color:#aeb8ff}.tray-n{color:#9fe8ff}
""")
# ---- 19 킹받는 퀸: 로열 누아르 ----
recolor('apps/19-queenraged/style.css','214,184,120')
edit('assets/mm-grid.js',[("['#f4b6b0', '#f6d6a0', '#bfe3b4', '#a9d8ec', '#cdb9ec', '#f2c6e0', '#b8e6d9', '#d9d9a6']","['#e9c9c6','#e8d5a8','#c3d2b4','#b9c9d6','#cdbfd6','#d9b8b0','#bcd0cc','#d8d0b6']")])
edit('apps/19-queenraged/ui.js',[("['#a8435a', '#8f5f1c', '#39793a', '#2369a0', '#6a48b0', '#9b3686', '#17766f', '#666a1e']","['#7a1f33', '#8a6a2c', '#2f5542', '#2b4562', '#4d3566', '#7d4a3a', '#24595a', '#57551f']")])
edit('apps/19-queenraged/style.css',append="""
:root{--mm-bg:#0e0b0c;--mm-bg-2:#170f12;--mm-ink:#f4ead8;--mm-dim:#a2907c;--mm-soft:#d3c2a5;--mm-mint:#d9b56a;--mm-mint-deep:#b08a3e;--mm-mint-ink:#1c0d10;--mm-line:rgba(217,181,106,.22);--mm-line-2:rgba(217,181,106,.5);--mm-coral-ink:#ff8f87}
html,body{background:radial-gradient(90% 55% at 50% 0%,#3a1220 0%,#170c10 55%,#0e0b0c 100%) fixed;font-family:Georgia,"Times New Roman","Nanum Myeongjo","Noto Serif KR","Noto Serif CJK KR",serif}
.hud{border-bottom:3px double rgba(217,181,106,.5)}.hud-title{letter-spacing:.16em;text-transform:uppercase;font-size:13px}.hud-title span{color:#d9b56a}.hud-mark{filter:sepia(1) saturate(1.6) hue-rotate(-10deg)}
.title{font-size:32px;font-weight:700;letter-spacing:.04em;color:#e8cc8a;text-shadow:0 2px 0 #3a1220}
.title-row{justify-content:space-between}
.tagline{font-style:italic;color:#c9ab86}
.rules-btn,.icon-btn--line{border-radius:2px;border:1px solid #d9b56a;background:#2a0f18;color:#e8cc8a}
.levels{border-radius:2px;background:#1b0e12;border:3px double rgba(217,181,106,.55)}.levels button{border-radius:0}.levels button[aria-pressed="true"]{background:#6d1b2f;color:#f6e3b4;box-shadow:inset 0 0 0 1px #d9b56a}
.statline b{color:#e8cc8a}
.frame{border-radius:3px;padding:12px;border:2px solid #d9b56a;outline:1px solid rgba(217,181,106,.6);outline-offset:4px;background:repeating-linear-gradient(112deg,#2b2224 0 22px,#3a2e30 23px 24px,#231b1d 25px 49px,#4a3a3a 50px 51px);box-shadow:0 18px 40px rgba(0,0,0,.65)}
.frame::after{inset:12px;border-radius:0}
#board.mmg{border-radius:0}
#board .mmg-cell{border-radius:0;background-image:radial-gradient(120% 70% at 20% 10%,rgba(255,255,255,.55),rgba(255,255,255,0) 55%),repeating-linear-gradient(128deg,rgba(90,60,60,0) 0 13px,rgba(90,60,60,.16) 14px,rgba(90,60,60,0) 16px 31px),linear-gradient(180deg,rgba(255,255,255,.06),rgba(40,10,14,.2))}
#board .mmg-x path{stroke:#5a1426;opacity:.9}.q-auto{stroke:#5a1426}
.tool{border-radius:2px;background:linear-gradient(180deg,#2a161b,#190d10);border:1px solid rgba(217,181,106,.45);color:#e6d3ad}.tool--hint{background:linear-gradient(180deg,#f0d495,#b98f43);color:#24100a;border-color:#f6e3b4}
.result{border-radius:3px;border:3px double #d9b56a;background:radial-gradient(80% 60% at 50% 20%,#35121e,#150b0e)}
.result-big{color:#e8cc8a;font-weight:700}
.mm-btn{border-radius:2px}.q-dlg{border-radius:4px;background:#1b0f12;border:3px double #d9b56a}
""")
# ---- 20 밀당: 전술 블루프린트 HUD ----
recolor('apps/20-pushover/style.css','255,138,31')
edit('apps/20-pushover/game.js',[('fill="#38f2c7"/><circle cx="9.2"','fill="#d8cf9a"/><circle cx="9.2"'),('fill="#ff7a6b"/><path d="M8 11.500h8"','fill="#ff8a1f"/><path d="M8 11.500h8"')]+[('fill="#ff9b8e"/>\') +','fill="#ffb14d"/>\') +')] if False else [])
p=R/'apps/20-pushover/game.js'; s=p.read_text(); s=s.replace('<circle cx="12" cy="12" r="8.5" fill="#38f2c7"/>','<path d="M12 2.5l8.5 5v9L12 21.500l-8.5-5v-9z" fill="#d8cf9a" stroke="#0b2a4a" stroke-width="1.200"/>').replace('#ff9b8e','#ffb14d').replace('#ff7a6b','#ff8a1f').replace('#f0f4f2','#eaf4ff'); p.write_text(s)
edit('apps/20-pushover/style.css',append="""
:root{--mm-bg:#0a2440;--mm-bg-2:#0d2d50;--mm-ink:#eaf4ff;--mm-dim:#8fb2d4;--mm-soft:#c2dcf3;--mm-mint:#ff8a1f;--mm-mint-deep:#e06f0b;--mm-mint-ink:#111004;--mm-line:rgba(160,205,255,.25);--mm-line-2:rgba(160,205,255,.5)}
html,body{background:linear-gradient(rgba(140,195,255,.10) 1px,transparent 1px) 0 0/24px 24px,linear-gradient(90deg,rgba(140,195,255,.10) 1px,transparent 1px) 0 0/24px 24px,linear-gradient(rgba(140,195,255,.16) 1px,transparent 1px) 0 0/120px 120px,linear-gradient(90deg,rgba(140,195,255,.16) 1px,transparent 1px) 0 0/120px 120px,#0a2440;font-family:ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,"Noto Sans KR",monospace}
.hud{border-bottom:2px dashed rgba(160,205,255,.45)}.hud-title{letter-spacing:.2em;text-transform:uppercase;font-size:13px}.hud-title span{color:#ff8a1f}.hud-mark{filter:hue-rotate(195deg) saturate(2)}.mm-pill{border-radius:0;color:#c2dcf3;border-color:rgba(160,205,255,.5)}
.title{font-family:Impact,"Oswald","Arial Narrow",ui-sans-serif,"Noto Sans KR",sans-serif;font-size:34px;letter-spacing:.34em;text-indent:.34em;color:#d8cf9a}
.tagline{font-size:15px}
.stat b{color:#ff8a1f}
.mini,.tool,.chip{border-radius:0;clip-path:polygon(9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%,0 9px);background:rgba(20,60,102,.92);border:1px solid #7fb4e6;color:#eaf4ff;letter-spacing:.06em}
.chip[aria-pressed="true"]{border:2px solid #ff8a1f;color:#ffb14d;background:#24405a}
.go{border-radius:0;clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px);background:repeating-linear-gradient(135deg,#ff8a1f 0 14px,#ff9d40 14px 28px);color:#111004;border:0}
#board{padding:8px;border:2px solid #9cc8f0;background:#0d2d50;box-shadow:0 0 0 5px #0a2440,0 0 0 6px rgba(156,200,240,.5)}
#board .mmg-cell{border-radius:0;border:1px dashed rgba(156,200,240,.6);--mmg-bg:#103459;background-image:linear-gradient(rgba(140,195,255,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(140,195,255,.12) 1px,transparent 1px);background-size:50% 50%}
#board .po-rock{background:repeating-linear-gradient(45deg,#8c8a63 0 6px,#6f6d4c 6px 12px);box-shadow:inset 0 0 0 4px #103459}
#board .po-pit{background:repeating-radial-gradient(circle,#04111f 0 8px,#0b2440 9px 10px);outline:2px solid #ff8a1f;outline-offset:-6px}
.po-tag{background:#ff8a1f;color:#111004;border-radius:0}.po-go{color:#ff8a1f}#board .po-me{box-shadow:inset 0 0 0 4px #ff8a1f}
#board.po-fire .mmg-ov-hatch{background-color:rgba(255,138,31,.75)}
.result{border:2px solid #9cc8f0;border-radius:0;background:#0d2d50}
""")
print('patched')
