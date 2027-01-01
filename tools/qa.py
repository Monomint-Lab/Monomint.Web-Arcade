#!/usr/bin/env python3
"""MonoMint Web Arcade — one reusable verification run for every page.

Since 2026-12-11 this site is games only: the calculator (02) and the prompt
builder (05) moved to Monomint.Services, and their old addresses are checked as
redirect stubs (LEGACY).

    python3 tools/qa.py           # local: serve this folder over http.server
    python3 tools/qa.py --live    # https://monomint-lab.github.io/Monomint.Web-Arcade/
    python3 tools/qa.py --json    # machine-readable summary

Exit codes: 0 = pass, 1 = a P0 violation (blocking), 2 = the observation itself failed.
Needs only Python 3 and Playwright (sync API, Chromium); no other package.
"""

import argparse
import functools
import json
import math
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE_BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"

# This container's Chromium sometimes needs a local copy of libnspr4/libnss.
# Append whichever of these exist; on a normal machine nothing is added.
LIB_DIRS = (
    "/workspace/.libs/usr/lib/x86_64-linux-gnu",
    "/workspace/tmp/libfix/root/usr/lib/x86_64-linux-gnu",
)

PAGES = (
    {"path": "", "label": "/", "pill": "v1.9.24"},
    {"path": "apps/01-orbit-merge/", "label": "/apps/01-orbit-merge/", "pill": "v1.20.2"},
    {"path": "apps/01-orbit-merge/guide.html", "label": "/apps/01-orbit-merge/guide.html", "pill": "v1.20.2"},
    {"path": "apps/03-five-sec/", "label": "/apps/03-five-sec/", "pill": "v1.4.1"},
    {"path": "apps/03-five-sec/guide.html", "label": "/apps/03-five-sec/guide.html", "pill": "v1.4.1"},
    {"path": "apps/04-quick-decision/", "label": "/apps/04-quick-decision/", "pill": "v1.5.4"},
    {"path": "apps/04-quick-decision/guide.html", "label": "/apps/04-quick-decision/guide.html", "pill": "v1.5.4"},
    {"path": "apps/04-quick-decision/lunch-roulette/", "label": "/apps/04-quick-decision/lunch-roulette/", "pill": "v1.5.4"},
    {"path": "apps/04-quick-decision/weekend-roulette/", "label": "/apps/04-quick-decision/weekend-roulette/", "pill": "v1.5.4"},
    {"path": "apps/04-quick-decision/yes-or-no-coin/", "label": "/apps/04-quick-decision/yes-or-no-coin/", "pill": "v1.5.4"},
    {"path": "apps/07-sequence-memory/", "label": "/apps/07-sequence-memory/", "pill": "v1.5.0"},
    {"path": "apps/07-sequence-memory/guide.html", "label": "/apps/07-sequence-memory/guide.html", "pill": "v1.5.0"},
    {"path": "apps/08-dodge-rush/", "label": "/apps/08-dodge-rush/", "pill": "v1.5.0"},
    {"path": "apps/08-dodge-rush/guide.html", "label": "/apps/08-dodge-rush/guide.html", "pill": "v1.5.0"},
    {"path": "apps/09-mint-runner/", "label": "/apps/09-mint-runner/", "pill": "v1.2.0"},
    {"path": "apps/09-mint-runner/guide.html", "label": "/apps/09-mint-runner/guide.html", "pill": "v1.2.0"},
    {"path": "apps/10-perfect-circle/", "label": "/apps/10-perfect-circle/", "pill": "v1.2.1"},
    {"path": "apps/10-perfect-circle/guide.html", "label": "/apps/10-perfect-circle/guide.html", "pill": "v1.2.1"},
    {"path": "apps/11-chosung-speed/", "label": "/apps/11-chosung-speed/", "pill": "v1.2.0"},
    {"path": "apps/11-chosung-speed/guide.html", "label": "/apps/11-chosung-speed/guide.html", "pill": "v1.2.0"},
    {"path": "apps/12-odd-color/", "label": "/apps/12-odd-color/", "pill": "v2.3.1"},
    {"path": "apps/12-odd-color/guide.html", "label": "/apps/12-odd-color/guide.html", "pill": "v2.3.1"},
    {"path": "apps/13-perfect-tower/", "label": "/apps/13-perfect-tower/", "pill": "v1.4.0"},
    {"path": "apps/13-perfect-tower/guide.html", "label": "/apps/13-perfect-tower/guide.html", "pill": "v1.4.0"},
    {"path": "apps/14-perfect-moment/", "label": "/apps/14-perfect-moment/", "pill": "v1.3.1"},
    {"path": "apps/14-perfect-moment/guide.html", "label": "/apps/14-perfect-moment/guide.html", "pill": "v1.3.1"},
    {"path": "apps/15-samguk-march/", "label": "/apps/15-samguk-march/", "pill": "v1.38.0"},
    {"path": "apps/15-samguk-march/guide.html", "label": "/apps/15-samguk-march/guide.html", "pill": "v1.38.0"},
    {"path": "apps/16-card-album/", "label": "/apps/16-card-album/", "pill": "v2.16.0"},
    {"path": "apps/16-card-album/guide.html", "label": "/apps/16-card-album/guide.html", "pill": "v2.16.0"},
    {"path": "apps/17-moonlit-parry/", "label": "/apps/17-moonlit-parry/", "pill": "v2.1.0"},
    {"path": "apps/17-moonlit-parry/guide.html", "label": "/apps/17-moonlit-parry/guide.html", "pill": "v2.1.0"},
    {"path": "apps/18-signal-auction/", "label": "/apps/18-signal-auction/", "pill": "v1.1.0"},
    {"path": "apps/18-signal-auction/guide.html", "label": "/apps/18-signal-auction/guide.html", "pill": "v1.1.0"},
    {"path": "apps/19-queenraged/", "label": "/apps/19-queenraged/", "pill": "v2.2.0"},
    {"path": "apps/19-queenraged/guide.html", "label": "/apps/19-queenraged/guide.html", "pill": "v2.2.0"},
    {"path": "apps/20-pushover/", "label": "/apps/20-pushover/", "pill": "v1.17.0"},
    {"path": "apps/20-pushover/guide.html", "label": "/apps/20-pushover/guide.html", "pill": "v1.17.0"},
    {"path": "apps/21-cat-box/", "label": "/apps/21-cat-box/", "pill": "v1.3.0"},
    {"path": "apps/21-cat-box/guide.html", "label": "/apps/21-cat-box/guide.html", "pill": "v1.3.0"},
    {"path": "apps/23-mochi-drop/", "label": "/apps/23-mochi-drop/", "pill": "v0.4.1"},
    {"path": "apps/23-mochi-drop/guide.html", "label": "/apps/23-mochi-drop/guide.html", "pill": "v0.4.1"},

    {"path": "privacy.html", "label": "/privacy.html", "pill": "v1.9.2"},
    {"path": "terms.html", "label": "/terms.html", "pill": "v1.9.2"},
)
VIEWPORTS = ((390, 844), (320, 640), (1280, 900))
MOBILE = (390, 320)  # where tap targets are measured (1280 is layout + console only)

GAME_PATH = "apps/01-orbit-merge/?mode=daily"
FIVESEC_PATH = "apps/03-five-sec/?challenge=20"
FIVESEC_EXPECT = "도전장: 0.02초(PERFECT) 기록 깨기!"
# Every Korean-mode context pins ko-KR: the site answers in the visitor's own
# language, so an unpinned (en-US) Chromium would check the English page and
# the Korean regression values would look broken.
KO_LOCALE = "ko-KR"

# ?lang=en mode: the games that ship a KO/EN switch, the selector that
# proves the page is really in English, and the text it must read.
EN_TARGETS = (
    ("apps/01-orbit-merge/?lang=en", "#startBtn", "Start"),
    ("apps/03-five-sec/?lang=en", "#startBtn", "Start"),
    ("apps/07-sequence-memory/?lang=en", "#startBtn", "Start"),
    ("apps/08-dodge-rush/?lang=en", "#startBtn", "Start"),
    ("apps/09-mint-runner/?lang=en", "#startBtn", "Start"),
    ("apps/10-perfect-circle/?lang=en", "#startBtn", "Start"),
    ("apps/11-chosung-speed/?lang=en", "#startBtn", "Start"),
    ("apps/12-odd-color/?lang=en", "#startBtn", "Start"),
    ("apps/13-perfect-tower/?lang=en", "#startBtn", "Start"),
    ("apps/14-perfect-moment/?lang=en", "#startBtn", "Start"),
    ("apps/15-samguk-march/?lang=en", "#startBtn", "March!"),
    ("apps/16-card-album/?lang=en", "#startBtn", "Open a pack"),
    ("apps/18-signal-auction/?lang=en", "#startBtn", "Start"),
    ("apps/19-queenraged/?lang=en", "#hintBtn", "Hint · free"),
    ("apps/20-pushover/?lang=en", "#waitBtn b", "Wait"),
    ("apps/21-cat-box/?lang=en", "#hintBtn", "Hint"),
    ("apps/23-mochi-drop/?lang=en", "#startBtn", "Start"),
)

# Moved apps (2026-12-11): 02 and 05 now live on Monomint.Services. The old
# addresses stay behind as redirect stubs, so what is checked is that each one
# still answers 200, links to the new address and carries it as canonical.
LEGACY = (
    ("apps/02-salary-2027/", "https://monomint-lab.github.io/Monomint.Services/apps/02-salary-2027/"),
    ("apps/02-salary-2027/guide.html", "https://monomint-lab.github.io/Monomint.Services/apps/02-salary-2027/guide.html"),
    ("apps/05-prompt-builder/", "https://monomint-lab.github.io/Monomint.Services/apps/05-prompt-builder/"),
    ("apps/05-prompt-builder/guide.html", "https://monomint-lab.github.io/Monomint.Services/apps/05-prompt-builder/guide.html"),
)

QD_PATH = "apps/04-quick-decision/"
QD_RESULTS = ("앞면", "뒷면")

JS_TAPS = r"""
() => {
  const out = [];
  const sel = 'a, button, summary, [role=button], input[type=button]';
  for (const el of document.querySelectorAll(sel)) {
    if (el.checkVisibility && !el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.width >= 44 && r.height >= 44) continue;
    const tag = el.tagName.toLowerCase();
    const cs = getComputedStyle(el);
    const ptag = el.parentElement ? el.parentElement.tagName.toLowerCase() : '';
    // WCAG 2.5.8 exception: an inline text link inside a sentence.
    if (tag === 'a' && ['p', 'li', 'td'].indexOf(ptag) >= 0 && cs.display === 'inline') continue;
    // QA.md §6.3: a text link/chip whose width is set by its text still has a 44px row.
    if (r.height >= 44) continue;
    // QA.md §6.3: a pseudo-element that widens the hit area to 44x44 counts.
    let covered = false;
    for (const pe of ['::after', '::before']) {
      const p = getComputedStyle(el, pe);
      if (p.content === 'none' || p.display === 'none') continue;
      const w = parseFloat(p.width) || 0, h = parseFloat(p.height) || 0;
      if (w >= 44 && h >= 44) covered = true;
    }
    if (covered) continue;
    out.push({
      el: el.id ? '#' + el.id
        : tag + (typeof el.className === 'string' && el.className.trim()
            ? '.' + el.className.trim().split(/\s+/).join('.') : ''),
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      text: ((el.innerText || el.getAttribute('aria-label') || '') + '').trim().replace(/\s+/g, ' ').slice(0, 24)
    });
  }
  return out;
}
"""

# 1222-45: the three focus games (별수없다 · 킹받는 퀸 · 밀당) on a short phone,
# in Korean and English, with reduced motion on.
TRIO_PATHS = ("apps/01-orbit-merge/", "apps/19-queenraged/", "apps/20-pushover/")
TRIO_VIEWS = ((320, 568), (390, 844))
TRIO_TABS = 12

# 4e3. 킹받는 퀸 v2.0.0 (리뉴얼 Phase 7). strict=True면 도구 줄이 화면 밖이면 P0, False면 경고(지금은 세 화면 모두 True).
QUEEN_PATH = "apps/19-queenraged/"
QUEEN_KEY = "mm.kit.19-queenraged"
QUEEN_VIEWS = ((360, 740, True), (375, 667, True), (360, 640, True))
def _qday(ago):
    """KST 기준 ago일 전 날짜. 저장 데이터 날짜를 고정하면 이틀 뒤부터 연속 기록이 끊겨 검사가 깨진다."""
    return time.strftime("%Y-%m-%d", time.gmtime(time.time() + 9 * 3600 - ago * 86400))


def _qmonday():
    return _qday(time.gmtime(time.time() + 9 * 3600).tm_wday)


# v1.9.0에서 실제로 쓰던 저장 구조(어제까지 3일 연속 · 여정 2판 · 도감 2명)
QUEEN_V190 = {
    "": {"v": 2, "daily": {_qday(1): {"time": 95, "hints": 0, "mistakes": 1, "hintRows": []}}, "bestStreak": 3,
         "restoredOn": None, "recent": [{"d": _qday(1), "s": 95}], "best": 95, "plays": 4,
         "streak": {"last": _qday(1), "count": 3}},
    ".best": {"d8": 95, "p5": 40},
    ".bank": {"n": 2, "day": _qday(1)},
    ".dex": {"v": 1, "owned": {"cat": 1, "final": 1}, "shards": 0, "day": _qday(1), "got": {}},
    ".journey": {"s": {"1": {"st": 3, "t": 40}, "2": {"st": 2, "t": 61}}},
    ".habit": {"v": 1, "days": {_qday(3): "on", _qday(2): "on", _qday(1): "on"},
               "sizes": {"5": {"n": 1, "sum": 40, "best": 40, "nh": 1}, "8": {"n": 1, "sum": 95, "best": 95, "nh": 1}},
               "wk": {_qmonday(): 3}, "q": {"date": _qday(1), "games": 2, "nohint": 1, "clean": 0, "fast": 1},
               "claimed": {}, "owed": 0},
    ".growth": {"v": 1, "first": _qday(3), "last": _qday(1), "old": False, "tap": True, "solve": True,
                "share": False, "solves": 4, "no": 0, "until": "", "installed": False},
    ".tour": "1",
}
JS_QUEEN_FIT = r"""
() => {
  const b = document.getElementById('board').getBoundingClientRect();
  const t = document.querySelector('.tools').getBoundingClientRect();
  return {scroll: document.documentElement.scrollWidth, vw: window.innerWidth, vh: window.innerHeight,
          board_w: Math.round(b.width), tools_bottom: Math.round(t.bottom + window.scrollY),
          ribbon: document.getElementById('ribbon').dataset.state,
          parts: Array.from(document.querySelectorAll('.hud, .main > *')).filter(e => e.offsetParent !== null)
            .map(e => (e.id || e.className.split(' ')[0]) + ':' + Math.round(e.getBoundingClientRect().height)).join(' ')};
}
"""
JS_QUEEN_MOTION = r"""
() => {
  const rb = document.getElementById('ribbon'), pill = document.getElementById('journeyBtn');
  const had = rb.className; rb.classList.add('q-rib-new');
  const name = getComputedStyle(pill).animationName;
  rb.className = had;
  return name;
}
"""
JS_QUEEN_CB = r"""
() => {
  const wrap = document.getElementById('board').parentNode;
  const cell = document.querySelector('#board .mmg-cell[data-reg="1"]');
  const had = wrap.classList.contains('q-cb');
  wrap.classList.remove('q-cb'); const off = getComputedStyle(cell).backgroundImage;
  wrap.classList.add('q-cb'); const on = getComputedStyle(cell).backgroundImage;
  wrap.classList.toggle('q-cb', had);
  return {off: off, on: on};
}
"""

# After each Tab: is the focused element on screen with a visible focus mark?
JS_FOCUS = r"""
() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return {el: null};
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
  const name = el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '');
  return {el: name, ring: !!ring, onscreen: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth};
}
"""

JS_PILL = r"""
() => { const e = document.querySelector('.mm-pill, .st-ver, .guide-pill'); return e ? e.textContent.trim() : null; }
"""

JS_SCROLL = r"""
() => [document.documentElement.scrollWidth, window.innerWidth]
"""

JS_CONTRAST = r"""
() => {
  const parse = c => { const m = (c.match(/[\d.]+/g) || []).map(Number); return {r: m[0] || 0, g: m[1] || 0, b: m[2] || 0, a: m.length > 3 ? m[3] : 1}; };
  const over = (f, b) => ({r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1});
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  // Background = the nearest opaque background colour, with any translucent
  // layers above it composited. Gradient images are ignored: this site paints
  // them as subtle tints over the solid page colour, and reading a gradient's
  // darkest/lightest stop as "the" background invents contrast failures.
  const bgCandidates = el => {
    const layers = [];
    let n = el, base = null, gradFallback = null;
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      const bg = parse(cs.backgroundColor);
      if (bg.a >= 0.999) { base = [bg]; break; }
      if (bg.a > 0) layers.push(bg);
      const img = cs.backgroundImage || 'none';
      if (img.indexOf('gradient') >= 0) {
        const cols = (img.match(/(?:rgba?|color)\([^)]*\)/g) || []).map(parse);
        if (cols.length) gradFallback = cols[cols.length - 1];  // the gradient's last, usually solid, stop
      }
      n = n.parentElement;
    }
    if (!base) base = [gradFallback && gradFallback.a >= 0.999 ? gradFallback : {r: 255, g: 255, b: 255, a: 1}];
    return base.map(c => layers.slice().reverse().reduce((acc, l) => over(l, acc), c));
  };
  const opacityOf = el => { let o = 1, n = el; while (n && n.nodeType === 1) { o *= parseFloat(getComputedStyle(n).opacity); n = n.parentElement; } return o; };
  const hasOwnText = el => { for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) return true; return false; };
  const out = [];
  for (const el of document.querySelectorAll('p, .mm-foot-line')) {
    if (!el.innerText || !el.innerText.trim()) continue;
    if (!hasOwnText(el)) continue;  // its words are painted by child elements with their own colour
    if (el.checkVisibility && !el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})) continue;
    const fg0 = parse(getComputedStyle(el).color);
    fg0.a = fg0.a * opacityOf(el);
    let worst = Infinity;
    for (const bg of bgCandidates(el)) {
      const r = ratio(over(fg0, bg), bg);
      if (r < worst) worst = r;
    }
    if (worst < 4.5) out.push({text: el.innerText.trim().replace(/\s+/g, ' ').slice(0, 34), ratio: Math.round(worst * 100) / 100});
  }
  return out;
}
"""

JS_GAME = r"""
() => {
  const o = document.getElementById('oscr');
  const b = document.getElementById('board');
  const cs = o ? getComputedStyle(o) : null;
  const rect = b ? b.getBoundingClientRect() : null;
  return {
    overlay: !!o,
    overlay_hidden: !!o && (o.classList.contains('hidden') || (cs && (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0)) || o.getBoundingClientRect().height === 0),
    canvas: !!b && !!rect && rect.width > 0 && rect.height > 0
  };
}
"""

# The result panel's "오늘 점수 복사" card + merge ladder. This block was once
# appended to the end of .stage below the board, where overflow:hidden cut it
# off — in the DOM, never on screen. The check unhides the result overlay for a
# moment (nothing is stored) and measures the card inside the stage, so a card
# that is clipped again, a tap target under 44px, or a ladder cell whose text no
# longer fits fails here instead of on a phone.
JS_RESULT_CARD = r"""
() => {
  const over = document.getElementById('oscrOver');
  const stage = document.getElementById('stage');
  const card = document.querySelector('.over-tools');
  const btn = document.getElementById('copyScoreBtn');
  const ladder = document.querySelector('.over-merge');
  if (!over || !stage || !card || !btn) return {present: false};
  const score = document.getElementById('finalScore');
  const best = document.getElementById('finalBest');
  const oldScore = score.textContent, oldBest = best.textContent;
  const wasHidden = over.classList.contains('hidden');
  score.textContent = '12,340'; best.textContent = '15,600';
  over.classList.remove('hidden');
  const s = stage.getBoundingClientRect();
  const c = card.getBoundingClientRect();
  const panelEl = document.querySelector('#oscrOver .panel');
  const p = panelEl.getBoundingClientRect();
  const b = btn.getBoundingClientRect();
  const cells = ladder ? [...ladder.querySelectorAll('li')] : [];
  const inside = r => r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5
                    && r.left >= s.left - 0.5 && r.right <= s.right + 0.5;
  const out = {
    present: true,
    card_inside_stage: inside(c),
    panel_inside_stage: inside(p),
    overlay_scroll: over.scrollHeight - over.clientHeight,
    /* 2027-01-02 — the panel itself is the box that scrolls (max-height:100%),
       so measuring only the overlay missed a 127px inner scroll at 320x640. */
    panel_scroll: Math.max(0, panelEl.scrollHeight - panelEl.clientHeight),
    btn_w: Math.round(b.width), btn_h: Math.round(b.height),
    btn_text: (btn.textContent || '').trim(),
    card_btn: (() => { const cb = document.getElementById('cardBtn'); if (!cb) return null;
      const r = cb.getBoundingClientRect(); const sp = cb.querySelector('span');
      return {w: Math.round(r.width), h: Math.round(r.height), inside: inside(r),
              clipped: !!sp && (sp.scrollWidth > sp.clientWidth + 1 || r.height > 64)}; })(),
    cells: cells.length,
    cells_clipped: cells.filter(li => li.scrollWidth > li.clientWidth + 1).map(li => li.textContent.trim())
  };
  if (wasHidden) over.classList.add('hidden');
  score.textContent = oldScore; best.textContent = oldBest;
  return out;
}
"""

JS_HANGUL = r"""
() => {
  const text = (document.body && document.body.innerText) || '';
  const left = (text.match(/[\uac00-\ud7a3]/g) || []).length;
  const m = text.match(/[\uac00-\ud7a3][^\n]{0,40}/);
  return { left: left, snippet: m ? m[0] : '' };
}
"""

SEQ_PATH = "apps/07-sequence-memory/"
DODGE_PATH = "apps/08-dodge-rush/"
# 맥미니 부하(올라마·봇 동시 실행) 때 rAF가 늦어 2.5초 대기가 가끔 넘친다 → 판정 기준은 그대로, 기다림만 늘린다.
DODGE_WAIT_MS = 8000

RUNNER_PATH = "apps/09-mint-runner/"
RUNNER_WAIT_MS = 8000

JS_RUNNER = r"""
() => {
  const r = window.__runner;
  if (!r) return null;
  return {state: r.state, speed: r.speed, speedLevel: r.speedLevel, score: r.score,
          coins: r.coins, gauge: r.gauge, fever: r.fever, distance: r.distance,
          seconds: r.seconds, y: r.y, ground: r.ground, onGround: r.onGround,
          jumps: r.jumps, sliding: r.sliding, cause: r.cause, best: r.best};
}
"""

# One scripted scene inside a single evaluate, so the page's own frame loop
# cannot move the world between the steps. Returns the state after the scene.
JS_RUNNER_SCENE = r"""
(scene) => {
  const r = window.__runner;
  for (let i = 0; i < 40 && r.fever; i++) r.tick(250);   // FEVER smashes obstacles; let it end first
  r.clear();
  if (scene === 'spikeJump') { r.spawn('spike', 60); r.tick(60, true); r.jump(); r.tick(1500, true); }
  if (scene === 'pitJump') { r.spawn('pit', 60); r.tick(60, true); r.jump(); r.tick(1500, true); }
  if (scene === 'barSlide') { r.spawn('bar', 80); r.slide(true); r.tick(1200, true); r.slide(false); r.tick(300, true); }
  if (scene === 'doubleOne') { r.spawn('double', 200); r.tick(200, true); r.jump(); r.tick(1600, true); }
  if (scene === 'doubleTwo') { r.spawn('double', 200); r.tick(350, true); r.jump(); r.tick(200, true); r.jump(); r.tick(1500, true); }
  if (scene === 'spikeStand') { r.spawn('spike', 40); r.tick(1000, true); }
  return {state: r.state, cause: r.cause, score: r.score, coins: r.coins, fever: r.fever};
}
"""

# v1.2.0: 09 첫 진입 오프닝(전체 화면 무한 루프) 상태 — 열림·장면 요소·스크롤 잠금·버튼 44px·문구.
JS_RUNNER_OPENING = r"""
() => {
  const o = window.RunnerOpening;
  const el = document.getElementById('opening');
  const vis = el ? !el.hidden && getComputedStyle(el).display !== 'none' : false;
  const box = el ? el.getBoundingClientRect() : {width: 0, height: 0};
  const rect = id => { const e = document.getElementById(id); if (!e) return [0, 0]; const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
  const txt = id => { const e = document.getElementById(id); return e ? e.textContent.trim() : null; };
  return {api: !!o, visible: vis, w: Math.round(box.width), h: Math.round(box.height),
          reduced: o ? o.reduced : null, alive: o ? o.alive : null, t: o ? Math.round(o.t * 100) / 100 : 0,
          stars: o ? o.stars : 0, dust: o ? o.dust : 0, clouds: o ? o.clouds : 0, trees: o ? o.trees : 0,
          start: rect('opStart'), skip: rect('opSkip'),
          locked: document.documentElement.classList.contains('rn-open-lock'),
          inert: !!document.querySelector('.app') && document.querySelector('.app').hasAttribute('inert'),
          sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, vw: innerWidth, vh: innerHeight,
          title: txt('opTitle'), startText: txt('opStart'), skipText: txt('opSkip'),
          hangul: ((el && el.innerText) || '').match(/[\uac00-\ud7a3]/g) ? ((el.innerText.match(/[\uac00-\ud7a3]/g)) || []).length : 0,
          seen: (function(){ try { return localStorage.getItem('monomint.runner.open'); } catch(e){ return null; } })()};
}
"""

# v1.2.0 소리 가드: AudioContext 생성 횟수를 센다(손대기 전·음소거 상태에서 0회인지).
JS_AC_COUNT = r"""
(() => {
  window.__acCount = 0;
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (Orig) {
    function Counted() { window.__acCount += 1; return new Orig(); }
    Counted.prototype = Orig.prototype;
    window.AudioContext = Counted;
    window.webkitAudioContext = Counted;
  }
})();
"""

CIRCLE_PATH = "apps/10-perfect-circle/"
CIRCLE_WAIT_MS = 8000

JS_CIRCLE = r"""
() => {
  const c = window.__circle;
  if (!c) return null;
  const rp = document.getElementById('resultPanel');
  return {state: c.state, score: c.score, partial: c.partial, reason: c.reason, best: c.best, plays: c.plays,
          n90: c.n90, turn: c.turn, live: c.live,
          panel: !!rp && !rp.hidden,
          resultScore: document.getElementById('resultScore') ? document.getElementById('resultScore').textContent.trim() : null};
}
"""

CHOSUNG_PATH = "apps/11-chosung-speed/"
CHOSUNG_WAIT_MS = 8000

JS_CHOSUNG = r"""
() => {
  const c = window.__chosung;
  if (!c) return null;
  const rp = document.getElementById('resultPanel');
  const tiles = document.querySelectorAll('#tiles .tile').length;
  return {state: c.state, left: c.left, score: c.score, combo: c.combo, topic: c.topic,
          cho: c.cho, word: c.word, passes: c.passes, missed: c.missed, best: c.best,
          plays: c.plays, total: c.total, lit: c.lit, tiles: tiles, bgm: c.bgm, muted: c.muted,
          panel: !!rp && !rp.hidden,
          value: document.getElementById('answerIn') ? document.getElementById('answerIn').value : null,
          resultScore: document.getElementById('resultScore') ? document.getElementById('resultScore').textContent.trim() : null};
}
"""

# v1.2.0: 11 첫 진입 오프닝(전체 화면 무한 루프) 상태 — 열림·자모 카드 8·빛가루·스크롤 잠금·버튼 44px·문구.
JS_CHOSUNG_OPENING = r"""
() => {
  const o = document.getElementById('opening');
  const op = window.ChosungOpening;
  if (!o || !op) return null;
  const st = document.getElementById('openStart').getBoundingClientRect();
  const sk = document.getElementById('openSkip').getBoundingClientRect();
  const app = document.querySelector('.app');
  return {open: op.isOpen(), hidden: o.hidden, cards: op.cards, dust: op.dust,
    sw: o.scrollWidth, sh: o.scrollHeight, vw: innerWidth, vh: innerHeight,
    startH: Math.round(st.height), skipH: Math.round(sk.height), skipW: Math.round(sk.width),
    locked: document.documentElement.classList.contains('cs-open-lock'),
    inert: !!app && app.hasAttribute('inert'),
    title: document.getElementById('openTitle').textContent.trim(),
    startText: document.getElementById('openStart').textContent.trim(),
    skipText: document.getElementById('openSkip').textContent.trim(),
    neverText: document.querySelector('#openNever + span') ? document.querySelector('#openNever + span').textContent.trim() : ''};
}
"""

# v1.2.0 소리 가드: AudioContext 생성 횟수를 센다(손대기 전·음소거 상태에서 0회인지).
JS_AC_COUNT = r"""
(() => {
  window.__acCount = 0;
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (Orig) {
    function Counted() { window.__acCount += 1; return new Orig(); }
    Counted.prototype = Orig.prototype;
    window.AudioContext = Counted;
    window.webkitAudioContext = Counted;
  }
})();
"""

ODD_PATH = "apps/12-odd-color/"
ODD_WAIT_MS = 8000

JS_ODD = r"""
() => {
  const o = window.__oddcolor;
  if (!o) return null;
  const rp = document.getElementById('resultPanel');
  const b = document.getElementById('board');
  const tiles = b ? b.querySelectorAll('.tile') : [];
  const box = b ? b.getBoundingClientRect() : {width: 0, height: 0};
  return {state: o.state, left: o.left, level: o.level, score: o.score, n: o.n, odd: o.odd,
          gap: o.gap, mistakes: o.mistakes, best: o.best, plays: o.plays, total: o.total,
          tiles: tiles.length, boardW: Math.round(box.width), boardH: Math.round(box.height),
          reveal: !!(tiles[o.odd] && tiles[o.odd].classList.contains('is-reveal')),
          panel: !!rp && !rp.hidden,
          resultScore: document.getElementById('resultScore') ? document.getElementById('resultScore').textContent.trim() : null};
}
"""

TOWER_PATH = "apps/13-perfect-tower/"

JS_TOWER_OPENING = r"""
() => {
  const o = window.__towerOpening;
  const el = document.getElementById('opening');
  const vis = el ? !el.hidden && getComputedStyle(el).display !== 'none' : false;
  const box = el ? el.getBoundingClientRect() : {width: 0, height: 0};
  const sb = document.getElementById('opStart');
  const sbr = sb ? sb.getBoundingClientRect() : {width: 0, height: 0};
  return {api: !!o, visible: vis, w: Math.round(box.width), h: Math.round(box.height),
          reduced: o ? o.reduced : null, alive: o ? o.alive : null, slabs: o ? o.slabs : 0,
          dust: o ? o.dust : 0, clouds: o ? o.clouds : 0, t: o ? o.t : 0,
          startW: Math.round(sbr.width), startH: Math.round(sbr.height),
          locked: document.documentElement.classList.contains('op-lock'),
          seen: (function(){ try { return localStorage.getItem('mm.kit.13-tower.open'); } catch(e){ return null; } })()};
}
"""

# NO.17 달빛 슬래시 (v2.1.0): first-entry opening + audio guards.
MOONLIT_PATH = "apps/17-moonlit-parry/"

JS_MOONLIT_OPENING = r"""
() => {
  const o = window.__moonOpening;
  const el = document.getElementById('opening');
  const vis = el ? !el.hidden && getComputedStyle(el).display !== 'none' : false;
  const box = el ? el.getBoundingClientRect() : {width: 0, height: 0};
  const sb = document.getElementById('opStart');
  const sbr = sb ? sb.getBoundingClientRect() : {width: 0, height: 0};
  return {api: !!o, visible: vis, w: Math.round(box.width), h: Math.round(box.height),
          reduced: o ? o.reduced : null, alive: o ? o.alive : null, t: o ? Math.round(o.t * 10) / 10 : 0,
          stars: o ? o.stars : 0, dust: o ? o.dust : 0, petals: o ? o.petals : 0, clouds: o ? o.clouds : 0,
          slashes: o ? o.slashes : 0, ridges: o ? o.ridges : 0, moon: o ? Math.round(o.moon) : 0,
          startW: Math.round(sbr.width), startH: Math.round(sbr.height),
          locked: document.documentElement.classList.contains('op-lock'),
          seen: (function(){ try { return localStorage.getItem('mm.kit.17-moonlit.open'); } catch(e){ return null; } })()};
}
"""

JS_MOONLIT_OP_BTNS = r"""
() => {
  const r = el => { if (!el) return {w: 0, h: 0}; const b = el.getBoundingClientRect(); return {w: Math.round(b.width), h: Math.round(b.height)}; };
  const s = r(document.getElementById('opStart')), k = r(document.getElementById('opSkip')), n = r(document.querySelector('.op-never'));
  return {startW: s.w, startH: s.h, skipW: k.w, skipH: k.h, neverW: n.w, neverH: n.h};
}
"""

# NO.18 시그널 경매전 (v1.1.0): first-entry opening + audio guards.
AUCTION_PATH = "apps/18-signal-auction/"
AUCTION_OPEN_KEY = "mm.kit.18-signal-auction.open"

JS_AUCTION_OPENING = r"""
() => {
  const o = window.__auctionOpening;
  const el = document.getElementById('opening');
  const vis = el ? !el.hidden && getComputedStyle(el).display !== 'none' : false;
  const box = el ? el.getBoundingClientRect() : {width: 0, height: 0};
  const r = id => { const e = document.getElementById(id); if (!e) return {w: 0, h: 0}; const b = e.getBoundingClientRect(); return {w: Math.round(b.width), h: Math.round(b.height)}; };
  const st = r('opStart'), sk = r('opSkip'), nv = r('opNever');
  const au = (window.SignalAudio && window.SignalAudio.getState) ? window.SignalAudio.getState() : null;
  let seen = null; try { seen = localStorage.getItem('mm.kit.18-signal-auction.open'); } catch (e) {}
  return {api: !!o, visible: vis, w: Math.round(box.width), h: Math.round(box.height),
          reduced: o ? o.reduced : null, alive: o ? o.alive : null, t: o ? Math.round(o.t * 10) / 10 : 0,
          blips: o ? o.blips : 0, dust: o ? o.dust : 0, cards: o ? o.cards : 0, rings: o ? o.rings : 0,
          radar: o ? Math.round(o.radar) : 0, ticker: o ? Math.round(o.ticker) : 0,
          startW: st.w, startH: st.h, skipW: sk.w, skipH: sk.h, neverW: nv.w, neverH: nv.h,
          locked: document.documentElement.classList.contains('op-lock'),
          screen: document.body.getAttribute('data-screen'), seen: seen, audio: au,
          focus: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : ''};
}
"""

JS_TOWER = r"""
() => {
  const t = window.__tower;
  if (!t) return null;
  const rp = document.getElementById('resultPanel');
  const c = document.getElementById('tower');
  const box = c ? c.getBoundingClientRect() : {width: 0, height: 0};
  return {state: t.state, floors: t.floors, score: t.score, perfects: t.perfects, combo: t.combo,
          topW: t.topW, width: t.width, best: t.best, plays: t.plays, perfTotal: t.perfTotal,
          canvasW: Math.round(box.width), canvasH: Math.round(box.height),
          backing: c ? c.width : 0,
          panel: !!rp && !rp.hidden,
          resultScore: document.getElementById('resultScore') ? document.getElementById('resultScore').textContent.trim() : null};
}
"""

MOMENT_PATH = "apps/14-perfect-moment/"

JS_MOMENT_OPENING = r"""
() => {
  const o = window.__momentOpening;
  const el = document.getElementById('opening');
  const vis = el ? !el.hidden && getComputedStyle(el).display !== 'none' : false;
  const box = el ? el.getBoundingClientRect() : {width: 0, height: 0};
  const sb = document.getElementById('opStart');
  const sk = document.getElementById('opSkip');
  const sbr = sb ? sb.getBoundingClientRect() : {width: 0, height: 0};
  const shr = sk ? sk.getBoundingClientRect() : {width: 0, height: 0};
  const a = window.MomentAudio && window.MomentAudio.getState ? window.MomentAudio.getState() : null;
  return {api: !!o, visible: vis, w: Math.round(box.width), h: Math.round(box.height),
          reduced: o ? o.reduced : null, alive: o ? o.alive : null, t: o ? o.t : 0,
          ticks: o ? o.ticks : 0, stars: o ? o.stars : 0, dust: o ? o.dust : 0, waves: o ? o.waves : 0,
          startW: Math.round(sbr.width), startH: Math.round(sbr.height),
          skipH: Math.round(shr.height),
          locked: document.documentElement.classList.contains('op-lock'),
          audio: a,
          state: window.__moment ? window.__moment.state : null,
          seen: (function(){ try { return localStorage.getItem('mm.kit.14-moment.open'); } catch(e){ return null; } })()};
}
"""

JS_MOMENT = r"""
() => {
  const m = window.__moment;
  if (!m) return null;
  const vis = id => { const e = document.getElementById(id); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; };
  const ring = document.getElementById('ring');
  const box = ring ? ring.getBoundingClientRect() : {width: 0, height: 0};
  return {state: m.state, score: m.score, hearts: m.hearts, hits: m.hits, perfects: m.perfects, goods: m.goods,
          misses: m.misses, combo: m.combo, good: m.good, perfect: m.perfect, speed: m.speed,
          timeLeft: m.timeLeft, endCause: m.endCause, best: m.best, plays: m.plays, perfTotal: m.perfTotal,
          start: vis('startScreen'), play: vis('playScreen'), panel: vis('resultPanel'), pause: vis('pauseOv'),
          ringW: Math.round(box.width), ringH: Math.round(box.height),
          zoneD: (document.getElementById('zoneGood') || {getAttribute: () => ''}).getAttribute('d') || '',
          scoreText: document.getElementById('scoreNow') ? document.getElementById('scoreNow').textContent.trim() : null,
          resultScore: document.getElementById('resultScore') ? document.getElementById('resultScore').textContent.trim() : null};
}
"""

SAMGUK_PATH = "apps/15-samguk-march/"

JS_SAMGUK = r"""
() => {
  const g = window.__samguk;
  if (!g) return null;
  const vis = id => { const e = document.getElementById(id); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; };
  const st = g.state();
  const field = document.getElementById('field');
  const fb = field ? field.getBoundingClientRect() : {width: 0, height: 0};
  return {version: g.version, screen: st.screen, units: st.units, team: st.team, stars: st.stars,
          battle: st.battle, result: st.result, paused: st.paused,
          start: vis('startScreen'), play: vis('playScreen'), roster: vis('rosterScreen'), panel: vis('resultPanel'),
          pause: vis('pauseOv'), deployBtns: document.querySelectorAll('#deployRow .d-btn').length,
          codexCards: document.querySelectorAll('#codex button').length,
          gachaCards: document.querySelectorAll('#gGrid .g-card, #gReveal .g-mgrid .g-card').length, coins: st.coins, owned: st.owned,
          gacha: vis('gachaScreen'), fieldW: Math.round(fb.width), fieldH: Math.round(fb.height),
          resultStars: document.getElementById('resultStars') ? document.getElementById('resultStars').textContent.trim() : null,
          spBtn: vis('spBtn'), special: st.special};
}
"""

ALBUM_PATH = "apps/16-card-album/"

JS_ALBUM = r"""
() => {
  const g = window.__cards;
  if (!g) return null;
  const vis = id => { const e = document.getElementById(id); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; };
  const h = sel => { const e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().height) : 0; };
  return Object.assign({version: g.version, home: vis('startScreen'), packScr: vis('packScreen'), albumScr: vis('albumScreen'),
                        mini: vis('playScreen'), panel: vis('resultPanel'), detailOpen: vis('detail'),
                        doneBtn: vis('packDoneBtn'), flipBtn: vis('flipAllBtn'),
                        start: document.getElementById('startBtn').innerText.trim(),
                        pcH: h('#fan .pc-in'), artH: h('#detailCard .mc-art'), artW: (document.querySelector('#detailCard .mc-art') || {getBoundingClientRect: () => ({width: 0})}).getBoundingClientRect().width, faceH: h('#fan .pc.is-flip .mc'), cellH: h('#grid button.cell .mc'), bigH: h('#detailCard .mc'),
                        fighterH: h('#sideP .fighter .mc'), oddsShown: h('.odds') > 0, loreShown: vis('detailLore'), runScr: vis('runScreen'), pokerScr: vis('pokerScreen'), handH: h('#hand .hc .mc')}, g.state());
}
"""

JS_DODGE = r"""
() => {
  const d = window.__dodgerush;
  if (!d) return null;
  return {state: d.state, lane: d.lane, lanes: d.lanes, stage: d.stage,
          score: d.score, seconds: d.seconds, boardHeight: d.boardHeight,
          laneLines: document.querySelectorAll('.lane-line').length,
          stageText: document.getElementById('stageLine') ? document.getElementById('stageLine').textContent.trim() : null,
          focusW: document.getElementById('laneFocus') ? Math.round(document.getElementById('laneFocus').getBoundingClientRect().width) : 0,
          boardW: document.getElementById('board') ? Math.round(document.getElementById('board').getBoundingClientRect().width) : 0,
          stars: document.querySelectorAll('#stars .star').length,
          ship: !!document.querySelector('.ship'),
          gridLayer: !!document.querySelector('.grid'),
          comboChip: document.getElementById('comboChip') ? !document.getElementById('comboChip').hidden : null,
          combo: d.combo, orbs: d.orbs, shield: d.shield};
}
"""

# v1.5.0: 08 첫 진입 오프닝(전체 화면 무한 루프) 상태 — 열림·별빛·스크롤 잠금·버튼 44px·문구.
JS_DODGE_OPENING = r"""
() => {
  const o = document.getElementById('opening');
  const op = window.DodgeOpening;
  if (!o || !op) return null;
  const st = document.getElementById('openStart').getBoundingClientRect();
  const sk = document.getElementById('openSkip').getBoundingClientRect();
  const app = document.querySelector('.app');
  return {open: op.isOpen(), hidden: o.hidden, stars: op.stars,
    sw: o.scrollWidth, sh: o.scrollHeight, vw: innerWidth, vh: innerHeight,
    startH: Math.round(st.height), skipH: Math.round(sk.height), skipW: Math.round(sk.width),
    locked: document.documentElement.classList.contains('dr-open-lock'),
    inert: !!app && app.hasAttribute('inert'),
    title: document.getElementById('openTitle').textContent.trim(),
    startText: document.getElementById('openStart').textContent.trim(),
    skipText: document.getElementById('openSkip').textContent.trim(),
    neverText: document.getElementById('openNever') ? document.getElementById('openNever').parentElement.textContent.trim() : null};
}
"""

# v1.5.0 소리 가드: AudioContext 생성 횟수를 센다(손대기 전·음소거 상태에서 0회인지).
JS_AC_COUNT = r"""
(() => {
  window.__acCount = 0;
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (Orig) {
    function Counted() { window.__acCount += 1; return new Orig(); }
    Counted.prototype = Orig.prototype;
    window.AudioContext = Counted;
    window.webkitAudioContext = Counted;
  }
})();
"""

JS_SEQMEM = r"""
() => {
  const m = window.__seqmem;
  if (!m) return null;
  return {phase: m.phase, level: m.level, sequence: m.sequence, best: m.best, chances: m.chances,
          grid: m.grid, tiles: m.tileCount};
}
"""

# v1.5.0: 07 첫 진입 오프닝(전체 화면 무한 루프) 상태 — 열림·타일 25·빛가루·스크롤 잠금·버튼 44px·문구.
JS_SEQMEM_OPENING = r"""
() => {
  const o = document.getElementById('opening');
  const op = window.SeqMemOpening;
  if (!o || !op) return null;
  const st = document.getElementById('openStart').getBoundingClientRect();
  const sk = document.getElementById('openSkip').getBoundingClientRect();
  const app = document.querySelector('.app');
  return {open: op.isOpen(), hidden: o.hidden, tiles: op.tiles, dust: op.dust,
    sw: o.scrollWidth, sh: o.scrollHeight, vw: innerWidth, vh: innerHeight,
    startH: Math.round(st.height), skipH: Math.round(sk.height), skipW: Math.round(sk.width),
    locked: document.documentElement.classList.contains('so-open-lock'),
    inert: !!app && app.hasAttribute('inert'),
    title: document.getElementById('openTitle').textContent.trim(),
    startText: document.getElementById('openStart').textContent.trim(),
    skipText: document.getElementById('openSkip').textContent.trim()};
}
"""

# v1.5.0 소리 가드: AudioContext 생성 횟수를 센다(손대기 전·음소거 상태에서 0회인지).
JS_AC_COUNT = r"""
(() => {
  window.__acCount = 0;
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (Orig) {
    function Counted() { window.__acCount += 1; return new Orig(); }
    Counted.prototype = Orig.prototype;
    window.AudioContext = Counted;
    window.webkitAudioContext = Counted;
  }
})();
"""

JS_GRID_PROBE = r"""
() => {
  const b = document.getElementById('board');
  const rects = [...b.querySelectorAll('.tile')].map(t => t.getBoundingClientRect());
  return {
    grid: window.__seqmem.grid,
    count: rects.length,
    cols: getComputedStyle(b).gridTemplateColumns.split(' ').filter(Boolean).length,
    minW: rects.length ? Math.min(...rects.map(r => r.width)) : 0,
    minH: rects.length ? Math.min(...rects.map(r => r.height)) : 0,
    boardOverflow: b.scrollWidth - b.clientWidth,
    docOverflow: document.documentElement.scrollWidth - window.innerWidth
  };
}
"""

JS_QD = r"""
() => {
  const s = window.quickDecisionSnapshot ? window.quickDecisionSnapshot() : null;
  if (!s) return null;
  return {mode: s.mode, busy: s.busy, last: s.last, items: (s.items || []).length,
          heads: s.heads, tails: s.tails,
          coinFaces: s.coinFaces, dice: s.dice, diceCubes: s.diceCubes, dicePips: s.dicePips,
          lotTotal: s.lotTotal, lotPick: s.lotPick, lotCards: s.lotCards,
          lotWins: s.lotWins, lotNames: s.lotNames, lotScans: s.lotScans, lotBadges: s.lotBadges,
          coinDeg: s.coinDeg, wheelWin: s.wheelWin, wheelPointer: s.wheelPointer,
          fxBursts: s.fxBursts, itemNames: (s.items || []).slice(),
          wheelWinClass: !!document.querySelector('.wheel-wrap.is-win'),
          resultText: document.getElementById('resultText') ? document.getElementById('resultText').textContent.trim() : null,
          resultLabel: document.getElementById('resultLabel') ? document.getElementById('resultLabel').textContent.trim() : null,
          faceA: document.getElementById('coinHeadFace') ? document.getElementById('coinHeadFace').textContent.trim() : null,
          faceB: document.getElementById('coinTailFace') ? document.getElementById('coinTailFace').textContent.trim() : null,
          lotBox: document.getElementById('lotsGrid') ? document.getElementById('lotsGrid').children.length : 0};
}
"""

JS_FIVESEC = r"""
() => {
  const card = document.getElementById('challengeCard');
  const cardTxt = document.getElementById('challengeCardTxt');
  const snap = window.fivesecSnapshot ? window.fivesecSnapshot() : null;
  const td = document.getElementById('timeDisplay');
  const bb = document.getElementById('blindBadge');
  const cd = document.getElementById('countDown');
  return {
    card: !!card && card.getBoundingClientRect().height > 0,
    cardText: cardTxt ? cardTxt.textContent.trim() : null,
    startVisible: (function () {
      const o = document.getElementById('startOverlay');
      return !!o && o.getBoundingClientRect().height > 0;
    })(),
    state: snap ? snap.state : null,
    countdown: snap ? snap.countdown : null,
    countdownVisible: snap ? snap.countdownVisible : null,
    blindAt: snap ? snap.blindAt : null,
    timeText: td ? td.textContent.trim() : null,
    blindBadge: !!bb && !bb.hidden,
    countdownBox: !!cd && cd.getBoundingClientRect().height > 0,
    challenge: snap ? snap.challenge : null,
    best: localStorage.getItem('fivesec.best')
  };
}
"""


# Portal cards (v1.9.2). The desktop grid used to be 1.15fr 1.15fr .78fr, which
# squeezed the third card to ~206px and cut its bottom-bar pills (가이드·활용 예시
# + 바로 쓰기) at the card's right edge — the card's overflow:hidden made it look
# like a design choice. This reads the portal as laid out: the columns of one row
# must be the same width (Δ ≤ 1px), nothing painted inside a card may cross its
# left/right edge, a pill's label must fit inside the pill, and the two pills of
# one bottom bar must stay on one row.
JS_CARDS = r"""
() => {
  const r1 = n => Math.round(n * 10) / 10;
  const cards = [...document.querySelectorAll('.card')];
  const out = {count: cards.length, widths: [], row_delta: 0, equal: true,
               overflow: [], clipped: [], wrapped: [], heights: [], descs: []};
  const rows = new Map();
  cards.forEach((card, i) => {
    const c = card.getBoundingClientRect();
    out.widths.push(r1(c.width));
    out.heights.push(Math.round(c.height));
    const d = card.querySelector('.desc');
    const meta = card.querySelector('.card-meta');
    if (d) {
      const lh = parseFloat(getComputedStyle(d).lineHeight) || 20;
      out.descs.push({
        card: i,
        lines: Math.round(d.getBoundingClientRect().height / lh * 10) / 10,
        chars: d.textContent.trim().length,
        tags: card.querySelectorAll('.tags span').length,
        tagRows: (function () {
          const ts = [...card.querySelectorAll('.tags span')].map(t => Math.round(t.getBoundingClientRect().top));
          return ts.length ? new Set(ts).size : 0;
        })(),
        metaRows: meta ? Math.round(meta.getBoundingClientRect().height) : null,
        descTop: Math.round(d.getBoundingClientRect().top - c.top)
      });
    }
    const key = Math.round(c.top / 4) * 4;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(c.width);
    for (const el of card.querySelectorAll('.card-main, .card-aux, .card-guide, .card-daily, .cta, .tags, .tags span, .card-state, .state, .soon-badge')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > c.right + 1 || r.left < c.left - 1) {
        out.overflow.push({card: i, el: el.className || el.tagName,
                           left: r1(r.left), right: r1(r.right), card_right: r1(c.right),
                           text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 18)});
      }
    }
    for (const el of card.querySelectorAll('.card-guide, .card-daily')) {
      if (el.scrollWidth > el.clientWidth + 1) {
        out.clipped.push({card: i, el: el.className, sw: el.scrollWidth, cw: el.clientWidth,
                          text: (el.innerText || '').trim().slice(0, 18)});
      }
    }
    const aux = card.querySelector('.card-aux');
    if (aux) {
      const tops = [...aux.children].map(k => r1(k.getBoundingClientRect().top));
      if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 1) {
        out.wrapped.push({card: i, tops: tops});
      }
    }
  });
  for (const ws of rows.values()) {
    if (ws.length < 2) continue;
    const d = Math.max(...ws) - Math.min(...ws);
    if (d > out.row_delta) out.row_delta = r1(d);
    if (d > 1) out.equal = false;
  }
  return out;
}
"""


class ObservationError(Exception):
    pass


# 0-token static checks (A1, 2026-12-13): what qa.py's browser pass and gate.py
# G1–G5 did not cover yet — the share/search head and leftover placeholder text.
# 320px scroll and 44px taps are already measured below, so they are not repeated.
HEAD_META = (
    ("name", "description"),
    ("property", "og:title"),
    ("property", "og:description"),
    ("property", "og:url"),
    ("property", "og:image"),
)
PLACEHOLDER_RE = re.compile(r"lorem ipsum|\bTBD\b|\bTODO\b|\bFIXME\b", re.I)


def _meta_content(head, attr, key):
    for tag in re.findall(r"<meta\b[^>]*>", head, re.I):
        if re.search(r'\b%s\s*=\s*["\']%s["\']' % (attr, re.escape(key)), tag, re.I):
            m = re.search(r'\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*\'([^\']*)\'', tag, re.I)
            return ((m.group(1) or m.group(2) or "") if m else "").strip()
    return None


def static_problems(html):
    """Return P0 lines for one page: missing/empty head meta, placeholder text."""
    out = []
    head = re.split(r"</head\s*>", html, maxsplit=1, flags=re.I)[0]
    for attr, key in HEAD_META:
        val = _meta_content(head, attr, key)
        if val is None:
            out.append("meta %s missing" % key)
        elif not val:
            out.append("meta %s is empty" % key)
    text = re.sub(r"(?is)<(script|style)\b.*?</\1\s*>|<!--.*?-->", " ", html)
    found = sorted({m.group(0) for m in PLACEHOLDER_RE.finditer(text)})
    if found:
        out.append("placeholder text left: %s" % ", ".join(found))
    return out


def prepare_env():
    dirs = [d for d in LIB_DIRS if os.path.isdir(d)]
    extra = os.environ.get("QA_LD_LIBRARY_PATH", "")
    dirs += [d for d in extra.split(":") if d and os.path.isdir(d)]
    if not dirs:
        return
    parts = dirs + [p for p in os.environ.get("LD_LIBRARY_PATH", "").split(":") if p]
    seen, ordered = set(), []
    for p in parts:
        if p not in seen:
            seen.add(p)
            ordered.append(p)
    os.environ["LD_LIBRARY_PATH"] = ":".join(ordered)


def http_status(url, timeout=15):
    req = urllib.request.Request(url, headers={"User-Agent": "MonoMint-QA/1.0 (+tools/qa.py)"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        return e.code, str(e)
    except Exception as e:  # network, TLS, timeout
        return None, str(e)


def sitemap_locs(base, timeout=15):
    req = urllib.request.Request(base + "sitemap.xml", headers={"User-Agent": "MonoMint-QA/1.0 (+tools/qa.py)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        text = r.read().decode("utf-8", "replace")
    return re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", text)


def start_local_server():
    handler = functools.partial(QuietHandler, directory=ROOT)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://127.0.0.1:%d/" % srv.server_address[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def short_err(msg):
    msg = (msg or "").strip().replace("\n", " ")
    return msg[:160]


def run(live=False):
    started = time.time()
    failures = []   # P0
    warnings = []   # P1 / advisory
    rows = []
    detail = {"pages": [], "http": {}, "game": {}}

    mode = "live" if live else "local"
    srv = None
    if live:
        base = LIVE_BASE
    else:
        srv, base = start_local_server()

    try:
        # 1. HTTP — every page, plus every sitemap URL in live mode.
        http = {"pages": [], "sitemap": [], "sitemap_ok": None}
        for p in PAGES:
            url = base + p["path"]
            code, err = http_status(url)
            http["pages"].append({"url": url, "status": code, "error": err})
            if code != 200:
                failures.append("HTTP %s -> %s %s" % (p["label"], code if code else "no response", short_err(err)))
        if live:
            try:
                locs = sitemap_locs(base)
            except Exception as e:
                http["sitemap_ok"] = False
                failures.append("sitemap.xml unreadable: %s" % short_err(str(e)))
                locs = []
            for loc in locs:
                code, err = http_status(loc)
                http["sitemap"].append({"url": loc, "status": code})
                if code != 200:
                    failures.append("sitemap URL %s -> %s" % (loc, code if code else "no response"))
            if not locs:
                failures.append("sitemap.xml lists no URLs")
            http["sitemap_ok"] = bool(locs) and all(s["status"] == 200 for s in http["sitemap"])
        detail["http"] = http

        # 1b. Moved apps — the old 02/05 addresses must not 404.
        legacy = {"ok": True, "pages": []}
        for path, target in LEGACY:
            url = base + path
            code, err = http_status(url)
            body = ""
            if code == 200:
                try:
                    req = urllib.request.Request(url, headers={"User-Agent": "MonoMint-QA/1.0 (+tools/qa.py)"})
                    with urllib.request.urlopen(req, timeout=15) as r:
                        body = r.read().decode("utf-8", "replace")
                except Exception as e:  # network, TLS, timeout
                    err = str(e)
            has_link = target in body
            has_canonical = ('rel="canonical" href="%s"' % target) in body
            legacy["pages"].append({"url": url, "status": code, "target": target,
                                    "target_in_body": has_link, "canonical": has_canonical})
            if code != 200:
                legacy["ok"] = False
                failures.append("LEGACY %s -> %s %s" % (path, code if code else "no response", short_err(err)))
            elif not has_link:
                legacy["ok"] = False
                failures.append("LEGACY %s: no link to %s" % (path, target))
            elif not has_canonical:
                legacy["ok"] = False
                failures.append("LEGACY %s: canonical does not point at %s" % (path, target))
        detail["legacy"] = legacy

        # 1c. Static head/text — meta description + OG tags, no TBD/Lorem/TODO.
        static = {}
        for p in PAGES:
            try:
                req = urllib.request.Request(base + p["path"], headers={"User-Agent": "MonoMint-QA/1.0 (+tools/qa.py)"})
                with urllib.request.urlopen(req, timeout=15) as r:
                    body = r.read().decode("utf-8", "replace")
            except Exception:  # unreachable pages already failed in step 1
                continue
            probs = static_problems(body)
            static[p["label"]] = probs
            for prob in probs:
                failures.append("STATIC %s: %s" % (p["label"], prob))
        detail["static"] = static

        # 2. Browser observation.
        try:
            from playwright.sync_api import sync_playwright
        except Exception as e:
            raise ObservationError("playwright not importable: %s" % short_err(str(e)))

        try:
            pw = sync_playwright().start()
        except Exception as e:
            raise ObservationError("playwright start failed: %s" % short_err(str(e)))
        try:
            browser = pw.chromium.launch()
        except Exception as e:
            pw.stop()
            raise ObservationError("chromium launch failed: %s" % short_err(str(e)))

        try:
            errors_by_page = {}
            for width, height in VIEWPORTS:
                ctx = browser.new_context(viewport={"width": width, "height": height}, locale=KO_LOCALE)
                for p in PAGES:
                    page = ctx.new_page()
                    seen = []
                    page.on("console", lambda m: seen.append(m.text) if m.type == "error" else None)
                    page.on("pageerror", lambda e: seen.append(str(e)))
                    url = base + p["path"]
                    status = None
                    try:
                        resp = page.goto(url, wait_until="load", timeout=30000)
                        status = resp.status if resp else None
                        page.wait_for_timeout(450)
                        scroll = page.evaluate(JS_SCROLL)
                        pill = page.evaluate(JS_PILL) if width == 390 else None
                        taps = page.evaluate(JS_TAPS) if width in MOBILE else []
                        contrast = page.evaluate(JS_CONTRAST) if width == 390 else []
                    except Exception as e:
                        failures.append("%s %dpx: could not observe (%s)" % (p["label"], width, short_err(str(e))))
                        page.close()
                        continue

                    rec = errors_by_page.setdefault(p["label"], {"errors": [], "scroll": 0, "views": {}, "taps": {}, "pill": None, "contrast": []})
                    if status is None or status >= 400:
                        failures.append("%s %dpx: HTTP %s" % (p["label"], width, status))
                    errs = [short_err(x) for x in seen]
                    if errs:
                        rec["errors"].extend(errs)
                        failures.append("%s %dpx: %d console/page error(s): %s" % (p["label"], width, len(errs), errs[0]))
                    ok_scroll = scroll[0] <= scroll[1] + 1
                    if not ok_scroll:
                        rec["scroll"] += 1
                        failures.append("%s %dpx: horizontal scroll %dpx wide in %dpx viewport" % (p["label"], width, scroll[0], scroll[1]))
                    if width in MOBILE:
                        rec["taps"][width] = taps
                    if width == 390:
                        rec["pill"] = pill
                        rec["contrast"] = contrast
                    rec["views"][width] = "ok" if (not errs and ok_scroll and status and status < 400) else "FAIL"
                    page.close()
                ctx.close()

            # 3. Rows + pill / tap / contrast judgement.
            for p in PAGES:
                rec = errors_by_page.get(p["label"])
                if rec is None:
                    rows.append({"page": p["label"], "views": {}, "errors": "?", "scroll": "?", "taps": "?", "pill": p["pill"]})
                    continue
                tap_max, tap_where, samples = 0, None, []
                for w in MOBILE:
                    t = rec["taps"].get(w, [])
                    if len(t) > tap_max:
                        tap_max, tap_where, samples = len(t), w, t
                if tap_max:
                    desc = ", ".join("%s %sx%s%s" % (s["el"], s["w"], s["h"], (' "%s"' % s["text"]) if s["text"] else "") for s in samples[:3])
                    warnings.append("tap<44 %s %dpx: %d element(s) - %s" % (p["label"], tap_where, tap_max, desc))
                pill = rec["pill"]
                if pill != p["pill"]:
                    warnings.append("pill %s: expected %s, found %s" % (p["label"], p["pill"], pill))
                for c in rec["contrast"][:5]:
                    warnings.append("contrast %s: %.2f:1 \"%s\"" % (p["label"], c["ratio"], c["text"]))
                view_cells = {}
                for w, _h in VIEWPORTS:
                    v = rec["views"].get(w)
                    view_cells[str(w)] = v if v else "skip"
                rows.append({
                    "page": p["label"],
                    "views": view_cells,
                    "errors": len(rec["errors"]),
                    "scroll": rec["scroll"],
                    "taps": tap_max,
                    "pill": pill or "-",
                })
                detail["pages"].append({
                    "path": p["path"],
                    "views": view_cells,
                    "errors": rec["errors"],
                    "scroll_failures": rec["scroll"],
                    "tap_violations": {str(w): rec["taps"].get(w, []) for w in MOBILE},
                    "pill": pill,
                    "pill_expected": p["pill"],
                    "contrast_warnings": rec["contrast"],
                })

            # 4. Game deep link smoke (?mode=daily).
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            game_errs = []
            page.on("console", lambda m: game_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: game_errs.append(str(e)))
            try:
                page.goto(base + GAME_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(1200)
                state = page.evaluate(JS_GAME)
            except Exception as e:
                state = {"overlay": None, "overlay_hidden": None, "canvas": None}
                failures.append("GAME ?mode=daily: could not observe (%s)" % short_err(str(e)))
            if state.get("overlay_hidden") is False:
                failures.append("GAME ?mode=daily: start overlay #oscr is still visible")
            if state.get("canvas") is False:
                failures.append("GAME ?mode=daily: board canvas #board missing or 0-sized")
            if game_errs:
                failures.append("GAME ?mode=daily: %d console/page error(s): %s" % (len(game_errs), short_err(game_errs[0])))
            game_ok = bool(state.get("overlay_hidden")) and bool(state.get("canvas")) and not game_errs
            detail["game"] = {"ok": game_ok, **state, "errors": [short_err(e) for e in game_errs]}
            page.close()
            ctx.close()

            # 4a. 01 result panel — the "오늘 점수 복사" card and the merge ladder
            #     must sit inside the stage (they once lived at the end of .stage,
            #     clipped by overflow:hidden), keep a 44px tap target and never
            #     clip a ladder cell, at 390 and at 320.
            rc_detail = {"ok": True, "views": []}
            for width, height in ((390, 844), (320, 640)):
                ctx = browser.new_context(viewport={"width": width, "height": height}, locale=KO_LOCALE)
                page = ctx.new_page()
                rc = {"width": width}
                try:
                    page.goto(base + GAME_PATH, wait_until="load", timeout=30000)
                    page.wait_for_timeout(700)
                    rc.update(page.evaluate(JS_RESULT_CARD))
                except Exception as e:
                    failures.append("RESULTCARD %dpx: could not observe (%s)" % (width, short_err(str(e))))
                    rc_detail["ok"] = False
                    page.close()
                    ctx.close()
                    continue
                if not rc.get("present"):
                    failures.append("RESULTCARD %dpx: #copyScoreBtn / .over-tools missing from the result panel" % width)
                    rc_detail["ok"] = False
                else:
                    if not rc.get("card_inside_stage") or not rc.get("panel_inside_stage"):
                        failures.append("RESULTCARD %dpx: result card or panel is clipped outside the stage" % width)
                        rc_detail["ok"] = False
                    if rc.get("overlay_scroll") or rc.get("panel_scroll"):
                        failures.append("RESULTCARD %dpx: result panel needs %spx of inner scroll"
                                        % (width, rc.get("overlay_scroll") or rc.get("panel_scroll")))
                        rc_detail["ok"] = False
                    if (rc.get("btn_w") or 0) < 44 or (rc.get("btn_h") or 0) < 44:
                        warnings.append("RESULTCARD %dpx: copy button %sx%s is under 44px"
                                        % (width, rc.get("btn_w"), rc.get("btn_h")))
                    # v1.10.0 — the score card button sits beside the copy button
                    cb = rc.get("card_btn")
                    if not cb:
                        failures.append("RESULTCARD %dpx: #cardBtn (score card) missing" % width)
                        rc_detail["ok"] = False
                    elif not cb.get("inside") or cb.get("clipped") or (cb.get("h") or 0) < 44:
                        failures.append("RESULTCARD %dpx: #cardBtn %sx%s clipped or under 44px"
                                        % (width, cb.get("w"), cb.get("h")))
                        rc_detail["ok"] = False
                    if rc.get("cells") != 6:
                        failures.append("RESULTCARD %dpx: merge ladder has %s cells, expected 6"
                                        % (width, rc.get("cells")))
                        rc_detail["ok"] = False
                    if rc.get("cells_clipped"):
                        failures.append("RESULTCARD %dpx: ladder cell text clipped - %s"
                                        % (width, ", ".join(rc["cells_clipped"])))
                        rc_detail["ok"] = False
                rc_detail["views"].append(rc)
                page.close()
                ctx.close()
            detail["resultcard"] = rc_detail

            # 4a. 01 v1.10.0 PortalAdapter (assets/portal.js): ?portal=itch hides
            #     the MonoMint hub links and the other-game banner, and our own
            #     site (no param) keeps them.
            pt_detail = {"ok": True}
            for q, want in (("?portal=itch", "itch"), ("", "web")):
                ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
                page = ctx.new_page()
                try:
                    page.goto(base + "apps/01-orbit-merge/" + q, wait_until="load", timeout=30000)
                    page.wait_for_timeout(500)
                    pt = page.evaluate("""() => ({
                      id: document.body.getAttribute('data-portal'),
                      offsite: [...document.querySelectorAll('[data-offsite]')].length,
                      offsiteShown: [...document.querySelectorAll('[data-offsite]')].filter(e => !e.hidden).length,
                      cross: document.querySelectorAll('[data-mm-cross]').length,
                      brandHref: !!(document.querySelector('.st-brand') || {}).getAttribute && document.querySelector('.st-brand').hasAttribute('href')
                    })""")
                except Exception as e:
                    failures.append("PORTAL 01 %s: could not observe (%s)" % (want, short_err(str(e))))
                    pt_detail["ok"] = False
                    page.close()
                    ctx.close()
                    continue
                pt_detail[want] = pt
                if pt.get("id") != want:
                    failures.append("PORTAL 01: data-portal=%s, expected %s" % (pt.get("id"), want))
                    pt_detail["ok"] = False
                if want == "web" and (pt.get("offsiteShown") != pt.get("offsite") or pt.get("cross") != 1 or not pt.get("brandHref")):
                    failures.append("PORTAL 01 web: hub links or banner missing on our own site (%s)" % pt)
                    pt_detail["ok"] = False
                if want != "web" and (pt.get("offsite", 0) < 3 or pt.get("offsiteShown") or pt.get("cross") or pt.get("brandHref")):
                    failures.append("PORTAL 01 %s: hub links still shown on a portal (%s)" % (want, pt))
                    pt_detail["ok"] = False
                page.close()
                ctx.close()
            detail["portal01"] = pt_detail

            # 4b. Five-sec challenge link smoke (?challenge=20): the start screen
            #     shows the challenge card, one tap starts a run, and the
            #     visitor's own best stays untouched.
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            fs_errs = []
            page.on("console", lambda m: fs_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: fs_errs.append(str(e)))
            fs = {}
            try:
                page.goto(base + FIVESEC_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                fs["before"] = page.evaluate(JS_FIVESEC)
                page.locator("#challengeStartBtn").click()
                page.wait_for_timeout(250)
                # v1.2.0 — a tap now runs 3 · 2 · 1 · START! first
                fs["countdown"] = page.evaluate(JS_FIVESEC)
                page.wait_for_function(
                    "() => window.fivesecSnapshot && window.fivesecSnapshot().state === 'running'",
                    timeout=6000)
                fs["after"] = page.evaluate(JS_FIVESEC)
                # the visible number must fade out at 2.00s and leave the blind mask
                page.wait_for_timeout(2600)
                fs["blind"] = page.evaluate(JS_FIVESEC)
            except Exception as e:
                failures.append("FIVESEC ?challenge=20: could not observe (%s)" % short_err(str(e)))
            before, after = fs.get("before") or {}, fs.get("after") or {}
            cf = fs.get("countdown") or {}
            bl = fs.get("blind") or {}
            fs_ok = bool(before.get("card")) and before.get("cardText") == FIVESEC_EXPECT \
                and bool(before.get("startVisible")) \
                and cf.get("state") == "countdown" and cf.get("countdownVisible") is True \
                and cf.get("countdownBox") is True \
                and (cf.get("countdown") or "").strip() in ("3", "2", "1", "START!") \
                and after.get("state") == "running" \
                and (before.get("best") or "") == (after.get("best") or "") \
                and bl.get("blindAt") is True and bl.get("blindBadge") is True \
                and bl.get("timeText") == "?.??s"
            if before and not before.get("card"):
                failures.append("FIVESEC ?challenge=20: challenge card is not visible on the start screen")
            if before and before.get("cardText") != FIVESEC_EXPECT:
                failures.append("FIVESEC ?challenge=20: card text %r != %r" % (before.get("cardText"), FIVESEC_EXPECT))
            if cf and cf.get("state") != "countdown":
                failures.append("FIVESEC ?challenge=20: 바로 도전 did not enter the 3·2·1 countdown (state=%s)" % cf.get("state"))
            if cf and not (cf.get("countdown") or "").strip():
                failures.append("FIVESEC ?challenge=20: the countdown number is empty")
            if after and after.get("state") != "running":
                failures.append("FIVESEC ?challenge=20: the countdown never started the run (state=%s)" % after.get("state"))
            if bl and bl.get("timeText") != "?.??s":
                failures.append("FIVESEC: after 2.00s the clock reads %r, expected the blind mask" % bl.get("timeText"))
            if bl and bl.get("blindAt") is not True:
                failures.append("FIVESEC: the 2-second blind fade never ran")
            if before and after and (before.get("best") or "") != (after.get("best") or ""):
                failures.append("FIVESEC ?challenge=20: best record was overwritten (%s -> %s)" % (before.get("best"), after.get("best")))
            if fs_errs:
                failures.append("FIVESEC ?challenge=20: %d console/page error(s): %s" % (len(fs_errs), short_err(fs_errs[0])))
                fs_ok = False
            detail["fivesec"] = {"ok": fs_ok, **fs, "errors": [short_err(e) for e in fs_errs]}
            page.close()
            ctx.close()

            # 4c. 04-quick-decision smoke: the three new draws must really run.
            #     Coin: the player types the two options, they are painted on the
            #     two faces, the coin turns a full 3D flip and the result is one
            #     of those two texts. Dice: a 1~6 pip cube is on the board and a
            #     roll gives a face. Lots: 1~10 cards with names, the highlight
            #     races and stops on exactly one winner.
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            qd_errs = []
            page.on("console", lambda m: qd_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: qd_errs.append(str(e)))
            qd = {}
            try:
                page.goto(base + QD_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(300)
                qd["before"] = page.evaluate(JS_QD)
                # --- roulette (v1.4.0): long tense spin with an overshoot that
                #     springs back; the pin must end on the announced winner,
                #     the winner slice is marked and the result fires one burst.
                page.locator("#actionBtn").click()
                page.wait_for_timeout(200)
                qd["spinMid"] = page.evaluate(JS_QD)
                page.wait_for_function("() => window.quickDecisionSnapshot().busy === false", timeout=9000)
                page.wait_for_timeout(120)
                qd["spun"] = page.evaluate(JS_QD)
                qd["spunText"] = page.locator("#resultText").inner_text().strip()
                # --- coin with the player's own two options
                page.locator("#tab-coin").click()
                page.locator("#coinOptA").fill("김치찌개")
                page.locator("#coinOptB").fill("된장찌개")
                page.locator("#coinOptB").dispatch_event("input")
                page.wait_for_timeout(120)
                qd["coinReady"] = page.evaluate(JS_QD)
                page.locator("#actionBtn").click()
                page.wait_for_function("() => window.quickDecisionSnapshot().busy === false", timeout=4000)
                page.wait_for_timeout(120)
                qd["after"] = page.evaluate(JS_QD)
                qd["text"] = page.locator("#resultText").inner_text().strip()
                # --- dice (6 faces → real pip cube)
                page.locator("#tab-dice").click()
                page.wait_for_timeout(120)
                qd["diceReady"] = page.evaluate(JS_QD)
                page.locator("#actionBtn").click()
                page.wait_for_timeout(1450)
                qd["diceRolled"] = page.evaluate(JS_QD)
                qd["diceText"] = page.locator("#resultText").inner_text().strip()
                # two dice at once
                page.locator("[data-count='2']").click()
                page.wait_for_timeout(120)
                page.locator("#actionBtn").click()
                page.wait_for_timeout(1450)
                qd["diceTwo"] = page.evaluate(JS_QD)
                # v1.5.0: 20 faces -> a canvas icosahedron per die that tumbles
                #         and lands with the rolled number facing the player
                page.locator("[data-sides='20']").click()
                page.wait_for_timeout(120)
                page.locator("#actionBtn").click()
                page.wait_for_function("() => window.quickDecisionSnapshot().busy === false", timeout=5000)
                qd["diceD20"] = page.evaluate("() => window.quickDecisionSnapshot()")
                page.locator("[data-sides='6']").click()
                page.locator("[data-count='1']").click()
                # --- lots: 6 lots with names, highlight decelerates to a stop
                page.locator("#tab-lots").click()
                page.locator("#lotTotal").fill("6")
                page.locator("#lotTotal").dispatch_event("change")
                page.locator("#lotNames").fill("김치찌개\n된장찌개\n제육볶음\n김밥")
                page.locator("#lotNames").dispatch_event("input")
                page.wait_for_timeout(150)
                qd["lotsReady"] = page.evaluate(JS_QD)
                page.locator("#actionBtn").click()
                page.wait_for_timeout(220)
                qd["lotsScan"] = page.evaluate(JS_QD)
                page.wait_for_function("() => window.quickDecisionSnapshot().busy === false", timeout=20000)
                qd["lotsDone"] = page.evaluate(JS_QD)
                qd["lotsText"] = page.locator("#resultText").inner_text().strip()
                qd["lotsLabel"] = page.locator("#resultLabel").inner_text().strip()
            except Exception as e:
                failures.append("QUICKDECISION: could not observe (%s)" % short_err(str(e)))
            qd_before = qd.get("before") or {}
            qd_after = qd.get("after") or {}
            qd_coin = qd.get("coinReady") or {}
            qd_ok = (
                qd_before.get("mode") == "roulette"
                and qd_coin.get("faceA") == "김치찌개" and qd_coin.get("faceB") == "된장찌개"
                and qd_after.get("mode") == "coin"
                and qd_after.get("busy") is False
                and (qd.get("text") or "") in ("김치찌개", "된장찌개")
                and (qd_after.get("resultLabel") or "").startswith("동전")
                and (qd_after.get("heads", 0) + qd_after.get("tails", 0)) == 1
                and abs(qd_after.get("coinDeg") or 0) >= 1800
            )
            if qd and not qd_ok:
                failures.append("QUICKDECISION: coin flip did not produce a custom-option result (text=%r after=%r)"
                                % (qd.get("text"), qd_after))
            spun = qd.get("spun") or {}
            spin_mid = qd.get("spinMid") or {}
            names = spun.get("itemNames") or []
            win = spun.get("wheelWin")
            if qd and not (
                spin_mid.get("busy") is True
                and spun.get("busy") is False
                and isinstance(win, int) and 0 <= win < len(names)
                and spun.get("wheelPointer") == win
                and qd.get("spunText") == names[win]
                and spun.get("wheelWinClass") is True
                and (spun.get("fxBursts") or 0) >= 1
            ):
                failures.append("QUICKDECISION: roulette did not land on its announced winner "
                                "(text=%r mid=%r spun=%r)" % (qd.get("spunText"), spin_mid, spun))
            if qd and (qd_after.get("fxBursts") or 0) < 2:
                failures.append("QUICKDECISION: the coin result fired no result burst (fxBursts=%s)"
                                % qd_after.get("fxBursts"))
            dready = qd.get("diceReady") or {}
            rolled = qd.get("diceRolled") or {}
            if dready.get("diceCubes") != 1 or (dready.get("dicePips") or 0) != 21:
                failures.append("QUICKDECISION: the 6-sided die is not a 6-face pip cube (cubes=%s pips=%s)"
                                % (dready.get("diceCubes"), dready.get("dicePips")))
                qd_ok = False
            if not re.match(r"^\d+ \(6면\)$", qd.get("diceText") or ""):
                failures.append("QUICKDECISION: dice result reads %r" % qd.get("diceText"))
                qd_ok = False
            if (rolled.get("dice") or [0])[0] not in range(1, 7):
                failures.append("QUICKDECISION: the rolled face is %s" % rolled.get("dice"))
                qd_ok = False
            two = qd.get("diceTwo") or {}
            if two.get("diceCubes") != 2 or len(two.get("dice") or []) != 2:
                failures.append("QUICKDECISION: two dice did not render two cubes (%s / %s)"
                                % (two.get("diceCubes"), two.get("dice")))
                qd_ok = False
            d20 = qd.get("diceD20") or {}
            if d20.get("dicePoly") != 2 or (d20.get("polyFrames") or 0) < 5 \
                    or d20.get("polyFront") != d20.get("dice") \
                    or not all(1 <= v <= 20 for v in (d20.get("dice") or [0])):
                failures.append("QUICKDECISION: 20-sided dice did not tumble onto the rolled face "
                                "(poly=%s frames=%s dice=%s front=%s)"
                                % (d20.get("dicePoly"), d20.get("polyFrames"), d20.get("dice"), d20.get("polyFront")))
                qd_ok = False
            lots_ready = qd.get("lotsReady") or {}
            lots_scan = qd.get("lotsScan") or {}
            lots_done = qd.get("lotsDone") or {}
            if lots_ready.get("lotCards") != 6:
                failures.append("QUICKDECISION: lots grid has %s cards, expected 6" % lots_ready.get("lotCards"))
                qd_ok = False
            if (lots_ready.get("lotNames") or [])[:4] != ["김치찌개", "된장찌개", "제육볶음", "김밥"]:
                failures.append("QUICKDECISION: lot names read %s" % (lots_ready.get("lotNames"),))
                qd_ok = False
            if (lots_done.get("lotScans") or 0) < 3:
                failures.append("QUICKDECISION: the draw only moved the highlight %s time(s)"
                                % lots_done.get("lotScans"))
                qd_ok = False
            if (lots_scan.get("lotScan") or 0) and not (lots_done.get("lotScans") or 0) >= 3:
                qd_ok = False
            if lots_done.get("lotBadges") != 1:
                failures.append("QUICKDECISION: the winning lot got %s '당첨' ribbon(s), expected 1"
                                % lots_done.get("lotBadges"))
                qd_ok = False
            if lots_done.get("lotWins") != 1:
                failures.append("QUICKDECISION: the draw ended with %s winning cards, expected 1"
                                % lots_done.get("lotWins"))
                qd_ok = False
            if (qd.get("lotsLabel") or "") != "제비뽑기 (당첨 번호)":
                failures.append("QUICKDECISION: lots label reads %r" % qd.get("lotsLabel"))
                qd_ok = False
            if not re.match(r"^\d+번( .+)?$", qd.get("lotsText") or ""):
                failures.append("QUICKDECISION: lots result reads %r" % qd.get("lotsText"))
                qd_ok = False
            if qd_errs:
                failures.append("QUICKDECISION: %d console/page error(s): %s" % (len(qd_errs), short_err(qd_errs[0])))
                qd_ok = False
            detail["quickdecision"] = {"ok": qd_ok, **qd, "errors": [short_err(e) for e in qd_errs]}
            page.close()
            ctx.close()

            # 4e. English mode (?lang=en): the two games that ship the KO/EN
            #     switch must really answer in English — <html lang> and the start
            #     button — and the English layout must hold the same three widths
            #     with 0 console errors and 0 horizontal scroll. Any Hangul left in
            #     the visible English page is reported (a dictionary gap, not a crash).
            en_detail = {"ok": True, "pages": []}
            for width, height in VIEWPORTS:
                ctx = browser.new_context(viewport={"width": width, "height": height}, locale="en-US")
                for path, sel, expect in EN_TARGETS:
                    page = ctx.new_page()
                    seen = []
                    page.on("console", lambda m: seen.append(m.text) if m.type == "error" else None)
                    page.on("pageerror", lambda e: seen.append(str(e)))
                    rec = {"path": path, "width": width, "lang": None, "text": None,
                           "scroll": None, "taps": [], "errors": [], "hangul": None}
                    try:
                        page.goto(base + path, wait_until="load", timeout=30000)
                        page.wait_for_timeout(500)
                        rec["lang"] = page.evaluate("document.documentElement.lang")
                        rec["text"] = page.locator(sel).first.inner_text().strip()
                        rec["scroll"] = page.evaluate(JS_SCROLL)
                        rec["taps"] = page.evaluate(JS_TAPS) if width in MOBILE else []
                        rec["hangul"] = page.evaluate(JS_HANGUL)
                    except Exception as e:
                        failures.append("EN %s %dpx: could not observe (%s)" % (path, width, short_err(str(e))))
                        en_detail["ok"] = False
                        page.close()
                        continue
                    errs = [short_err(x) for x in seen]
                    rec["errors"] = errs
                    if errs:
                        failures.append("EN %s %dpx: %d console/page error(s): %s" % (path, width, len(errs), errs[0]))
                        en_detail["ok"] = False
                    if rec["lang"] != "en":
                        failures.append("EN %s %dpx: <html lang>=%r" % (path, width, rec["lang"]))
                        en_detail["ok"] = False
                    if rec["text"] != expect:
                        failures.append("EN %s %dpx: %s reads %r, expected %r"
                                        % (path, width, sel, rec["text"], expect))
                        en_detail["ok"] = False
                    if rec["scroll"][0] > rec["scroll"][1] + 1:
                        failures.append("EN %s %dpx: horizontal scroll %dpx wide in %dpx viewport"
                                        % (path, width, rec["scroll"][0], rec["scroll"][1]))
                        en_detail["ok"] = False
                    if rec["taps"]:
                        desc = ", ".join("%s %sx%s" % (t["el"], t["w"], t["h"]) for t in rec["taps"][:3])
                        warnings.append("EN tap<44 %s %dpx: %d element(s) - %s" % (path, width, len(rec["taps"]), desc))
                    if rec["hangul"] and rec["hangul"]["left"]:
                        warnings.append("EN %s %dpx: %d Hangul character(s) left on screen - %r"
                                        % (path, width, rec["hangul"]["left"], rec["hangul"]["snippet"]))
                    en_detail["pages"].append(rec)
                    page.close()
                ctx.close()
            detail["en"] = en_detail

            # 4e2. 1222-45 three focus games: 320x568 (short phone) and 390x844,
            #      Korean and ?lang=en, prefers-reduced-motion on. Console errors and
            #      horizontal scroll fail; taps under 44px and Tab stops without a
            #      visible focus mark are warnings (QA.md §6.3 keeps 7x7/8x8 cells exempt).
            trio_detail = {"ok": True, "views": []}
            for width, height in TRIO_VIEWS:
                for loc, suffix in ((KO_LOCALE, ""), ("en-US", "?lang=en")):
                    ctx = browser.new_context(viewport={"width": width, "height": height}, locale=loc,
                                              reduced_motion="reduce")
                    for path in TRIO_PATHS:
                        page = ctx.new_page()
                        seen = []
                        page.on("console", lambda m: seen.append(m.text) if m.type == "error" else None)
                        page.on("pageerror", lambda e: seen.append(str(e)))
                        tag = "TRIO %s%s %dx%d" % (path, suffix, width, height)
                        rec = {"path": path + suffix, "width": width, "height": height,
                               "errors": [], "scroll": None, "taps": [], "nofocus": []}
                        try:
                            page.goto(base + path + suffix, wait_until="load", timeout=30000)
                            page.wait_for_timeout(500)
                            rec["scroll"] = page.evaluate(JS_SCROLL)
                            rec["taps"] = page.evaluate(JS_TAPS)
                            for _ in range(TRIO_TABS):
                                page.keyboard.press("Tab")
                                f = page.evaluate(JS_FOCUS)
                                if f.get("el") and not (f.get("ring") and f.get("onscreen")):
                                    if f["el"] not in rec["nofocus"]:
                                        rec["nofocus"].append(f["el"])
                        except Exception as e:
                            failures.append("%s: could not observe (%s)" % (tag, short_err(str(e))))
                            trio_detail["ok"] = False
                            page.close()
                            continue
                        rec["errors"] = [short_err(x) for x in seen]
                        if rec["errors"]:
                            failures.append("%s: %d console/page error(s): %s" % (tag, len(rec["errors"]), rec["errors"][0]))
                            trio_detail["ok"] = False
                        if rec["scroll"][0] > rec["scroll"][1] + 1:
                            failures.append("%s: horizontal scroll %dpx wide in %dpx viewport"
                                            % (tag, rec["scroll"][0], rec["scroll"][1]))
                            trio_detail["ok"] = False
                        if rec["taps"]:
                            desc = ", ".join("%s %sx%s" % (t["el"], t["w"], t["h"]) for t in rec["taps"][:3])
                            warnings.append("%s: tap<44 %d element(s) - %s" % (tag, len(rec["taps"]), desc))
                        if rec["nofocus"]:
                            warnings.append("%s: Tab stop without a visible focus mark - %s"
                                            % (tag, ", ".join(rec["nofocus"][:3])))
                        trio_detail["views"].append(rec)
                        page.close()
                    ctx.close()
            detail["trio"] = trio_detail

            # 4e3. 킹받는 퀸 v2.0.0 (리뉴얼 Phase 7): 빈 저장소와 v1.9.0 저장 데이터로 열기,
            #      360px 한 화면 맞춤, 움직임 줄이기, KO↔EN, 색약 모드 ON/OFF, 드래그 긋기·지우기·되돌리기,
            #      하트 0 선택지, 도전장 고스트 막대. 콘솔 오류·경고는 하나라도 실패.
            queen_detail = {"ok": True, "checks": []}

            def queen_fail(msg):
                failures.append("QUEEN %s" % msg)
                queen_detail["ok"] = False

            def queen_page(ctx, query, seen):
                page = ctx.new_page()
                # 오류는 전부, 경고는 이 사이트 파일에서 난 것만 (외부 광고·분석 스크립트의 경고는 우리가 못 고친다)
                page.on("console", lambda m: seen.append("%s: %s" % (m.type, m.text))
                        if m.type == "error" or (m.type == "warning" and (m.location or {}).get("url", "").startswith(base))
                        else None)
                page.on("pageerror", lambda e: seen.append("pageerror: %s" % e))
                page.goto(base + QUEEN_PATH + query, wait_until="load", timeout=30000)
                page.wait_for_selector("#board .mmg-cell", timeout=15000)
                page.wait_for_timeout(300)
                return page

            def queen_S(page, expr):
                return page.evaluate("() => { const S = window.QueenrageDebug.state(); return %s; }" % expr)

            def queen_crown(page, r, c):
                cell = page.locator('#board .mmg-cell[data-r="%d"][data-c="%d"]' % (r, c))
                cell.press("Enter")
                cell.press("Enter")

            for width, height, strict in QUEEN_VIEWS:
                for loc, suffix in ((KO_LOCALE, "?lang=ko"), ("en-US", "?lang=en")):
                    tag = "%dx%d%s" % (width, height, suffix)
                    seen = []
                    ctx = browser.new_context(viewport={"width": width, "height": height}, locale=loc,
                                              reduced_motion="reduce", has_touch=False)
                    try:
                        page = queen_page(ctx, suffix, seen)
                        fit = page.evaluate(JS_QUEEN_FIT)
                        rec = {"view": tag, "fit": fit}
                        if fit["scroll"] > fit["vw"] + 1:
                            queen_fail("%s: horizontal scroll %dpx" % (tag, fit["scroll"]))
                        if fit["ribbon"] not in ("first", "none"):
                            queen_fail("%s: empty storage shows ribbon %r, expected 'first'" % (tag, fit["ribbon"]))
                        if fit["tools_bottom"] > fit["vh"] + 1:
                            msg = "%s: tool row ends at %spx, below the %spx screen (%s)" % (tag, fit["tools_bottom"], fit["vh"], fit["parts"])
                            if strict:
                                queen_fail(msg)
                            else:
                                warnings.append("QUEEN " + msg)
                        if fit["board_w"] < 240:
                            queen_fail("%s: board only %spx wide" % (tag, fit["board_w"]))
                        queen_detail["checks"].append(rec)
                        page.close()
                    except Exception as e:
                        queen_fail("%s: could not observe (%s)" % (tag, short_err(str(e))))
                    if seen:
                        queen_fail("%s: %d console error/warning(s): %s" % (tag, len(seen), short_err(seen[0])))
                    ctx.close()

            seen = []
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script("localStorage.setItem('%s.tour','1')" % QUEEN_KEY)
            try:
                # 드래그: 빈칸에서 끌면 ×, ×에서 끌면 지우기, 되돌리기는 한 번에 한 묶음
                page = queen_page(ctx, "?lang=ko", seen)
                box = lambda r, c: page.locator('#board .mmg-cell[data-r="%d"][data-c="%d"]' % (r, c)).bounding_box()
                marks = lambda: page.locator("#board .mmg-s-mark").count()

                def drag(a, b):
                    p, q = box(*a), box(*b)
                    page.mouse.move(p["x"] + p["width"] / 2, p["y"] + p["height"] / 2)
                    page.mouse.down()
                    page.mouse.move(q["x"] + q["width"] / 2, q["y"] + q["height"] / 2, steps=8)
                    page.mouse.up()
                    page.wait_for_timeout(80)

                drag((0, 0), (0, 2))
                after_paint = marks()
                drag((0, 0), (0, 1))
                after_erase = marks()
                page.click("#undoBtn")
                after_undo1 = marks()
                page.click("#undoBtn")
                after_undo2 = marks()
                got = [after_paint, after_erase, after_undo1, after_undo2]
                queen_detail["checks"].append({"drag": got})
                if got != [3, 1, 3, 0]:
                    queen_fail("drag: marks after paint/erase/undo/undo = %s, expected [3, 1, 3, 0]" % got)
                # 색약 모드 ON/OFF: 무늬가 생기고 사라진다
                cb = page.evaluate(JS_QUEEN_CB)
                queen_detail["checks"].append({"cb": cb})
                if not (cb["off"] == "none" and cb["on"] != "none"):
                    queen_fail("color-blind mode: pattern off=%r on=%r" % (cb["off"], cb["on"]))
                # KO → EN 전환: 한글이 남지 않는다
                page.evaluate("() => window.MonoMintI18n.setLang('en')")
                page.wait_for_timeout(200)
                left = page.evaluate(JS_HANGUL)
                if left["left"]:
                    queen_fail("ko->en toggle leaves %d Hangul characters (%s)" % (left["left"], left["snippet"]))
                page.evaluate("() => window.MonoMintI18n.setLang('ko')")
                # 하트 0: 판은 그대로, 세 갈래 선택지
                sol = queen_S(page, "S.puzzle.solution")
                for r in range(3):
                    queen_crown(page, r, (sol[r] + 1) % len(sol))
                page.wait_for_timeout(200)
                zero = {"hearts": queen_S(page, "S.hearts"), "locked": queen_S(page, "S.grid.isLocked()"),
                        "box": page.is_visible("#outBox"), "cancel": page.is_visible("#outCx"),
                        "go": page.is_visible("#outGo"), "reset": page.is_visible("#outReset"),
                        "crowns": page.locator("#board .mmg-s-place").count()}
                queen_detail["checks"].append({"zero": zero})
                if zero != {"hearts": 0, "locked": True, "box": True, "cancel": True, "go": True, "reset": True, "crowns": 3}:
                    queen_fail("hearts 0: %s" % zero)
                page.close()
            except Exception as e:
                queen_fail("play checks could not observe (%s)" % short_err(str(e)))
            ctx.close()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script("localStorage.setItem('%s.tour','1')" % QUEEN_KEY)
            try:
                # 도전장 고스트 막대: 접기·펴기, 완성하면 사라짐
                page = queen_page(ctx, "?lang=ko&t=42&h=0&m=0", seen)
                g0 = page.evaluate("() => [document.getElementById('ghostBar').hidden, document.getElementById('ghostText').textContent]")
                page.click("#ghostBar")
                g1 = page.evaluate("() => [document.getElementById('ghostBar').getAttribute('aria-pressed'), localStorage.getItem('%s.ghostOff')]" % QUEEN_KEY)
                page.click("#ghostBar")
                for r, c in enumerate(queen_S(page, "S.puzzle.solution")):
                    queen_crown(page, r, c)
                page.wait_for_timeout(2000)
                g2 = page.evaluate("() => [document.getElementById('ghostBar').hidden, !document.getElementById('vsPanel').hidden]")
                queen_detail["checks"].append({"ghost": [g0, g1, g2]})
                if g0[0] or "0:42" not in g0[1] or g1[0] != "false" or g1[1] != "1" or g2 != [True, True]:
                    queen_fail("ghost bar: %s %s %s" % (g0, g1, g2))
                page.close()
            except Exception as e:
                queen_fail("ghost bar could not observe (%s)" % short_err(str(e)))
            if seen:
                queen_fail("play checks: %d console error/warning(s): %s" % (len(seen), short_err(seen[0])))
            ctx.close()

            # v1.9.0 저장 데이터: 그대로 읽히고, 오늘 판을 끝내면 이어진다
            seen = []
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            ctx.add_init_script("(o => { if (!localStorage.getItem('%s')) Object.entries(o).forEach(([k, v]) => "
                                "localStorage.setItem('%s' + k, typeof v === 'string' ? v : JSON.stringify(v))); })(%s)"
                                % (QUEEN_KEY, QUEEN_KEY, json.dumps(QUEEN_V190)))
            try:
                page = queen_page(ctx, "?lang=ko", seen)
                rib = page.evaluate("() => [document.getElementById('ribbon').dataset.state,"
                                    " document.getElementById('journeyBtn').textContent.trim(),"
                                    " document.getElementById('dexPill').textContent.trim(),"
                                    " document.getElementById('streakPill').textContent.trim()]")
                # 움직임 줄이기: 리본 반짝임이 꺼지고, 설정을 풀면 다시 켜진다
                motion = [page.evaluate(JS_QUEEN_MOTION)]
                page.emulate_media(reduced_motion="no-preference")
                motion.append(page.evaluate(JS_QUEEN_MOTION))
                page.emulate_media(reduced_motion="reduce")
                queen_detail["checks"].append({"motion": motion})
                if motion[0] != "none" or motion[1] == "none":
                    queen_fail("reduced motion: ribbon sparkle reduce=%r normal=%r" % tuple(motion))
                for r, c in enumerate(queen_S(page, "S.puzzle.solution")):
                    queen_crown(page, r, c)
                page.wait_for_timeout(2000)
                kept = page.evaluate("k => { const g = n => JSON.parse(localStorage.getItem(k + n)); return [g('').streak.count,"
                                     " Object.keys(g('.journey').s).length, Object.keys(g('.dex').owned).length >= 2,"
                                     " !document.getElementById('result').hidden]; }", QUEEN_KEY)
                queen_detail["checks"].append({"v190": [rib, kept]})
                if rib != ["full", "여정 2/72", "도감 2/42", "연속 3일"] or kept != [4, 2, True, True]:
                    queen_fail("v1.9.0 save: ribbon %s, after solve %s" % (rib, kept))
                page.close()
            except Exception as e:
                queen_fail("v1.9.0 save could not observe (%s)" % short_err(str(e)))
            if seen:
                queen_fail("v1.9.0 save: %d console error/warning(s): %s" % (len(seen), short_err(seen[0])))
            ctx.close()
            detail["queen"] = queen_detail

            # 4f. Portal cards — equal columns, nothing clipped, no wrapped bar.
            #     Checked at every breakpoint the layout has: 1 column (320·390),
            #     2 columns (600·720) and 3 columns (900·1024·1280).
            card_detail = {"ok": True, "views": []}
            for width, height in ((320, 640), (390, 844), (600, 900), (720, 900),
                                  (900, 900), (1024, 900), (1280, 900)):
                ctx = browser.new_context(viewport={"width": width, "height": height}, locale=KO_LOCALE)
                page = ctx.new_page()
                rec = {"width": width}
                try:
                    page.goto(base, wait_until="load", timeout=30000)
                    page.wait_for_timeout(300)
                    rec.update(page.evaluate(JS_CARDS))
                except Exception as e:
                    failures.append("CARDS %dpx: could not observe (%s)" % (width, short_err(str(e))))
                    card_detail["ok"] = False
                    page.close()
                    ctx.close()
                    continue
                if rec.get("count", 0) < 3:
                    failures.append("CARDS %dpx: found %s cards, expected 3" % (width, rec.get("count")))
                    card_detail["ok"] = False
                # v1.9.3 — every card: 2~3 line description, 3 chips on one row,
                # one meta row, and the same card height in a one-column layout.
                for d in rec.get("descs", []):
                    if d["tags"] != 3 or d["tagRows"] != 1:
                        failures.append("CARDS %dpx: card %d has %s chips on %s row(s), expected 3 on 1"
                                        % (width, d["card"], d["tags"], d["tagRows"]))
                        card_detail["ok"] = False
                    if not (1.9 <= d["lines"] <= 3.05):
                        failures.append("CARDS %dpx: card %d description is %s lines (%s chars), expected 2~3"
                                        % (width, d["card"], d["lines"], d["chars"]))
                        card_detail["ok"] = False
                    if d["metaRows"] is not None and d["metaRows"] > 16:
                        failures.append("CARDS %dpx: card %d meta line is %spx tall, expected one 15px row"
                                        % (width, d["card"], d["metaRows"]))
                        card_detail["ok"] = False
                hs = rec.get("heights") or []
                if width < 600 and hs and (max(hs) - min(hs)) > 1:
                    failures.append("CARDS %dpx: card heights differ by %spx %s"
                                    % (width, max(hs) - min(hs), hs))
                    card_detail["ok"] = False
                if not rec.get("equal"):
                    failures.append("CARDS %dpx: card widths in one row differ by %spx %s"
                                    % (width, rec.get("row_delta"), rec.get("widths")))
                    card_detail["ok"] = False
                if rec.get("overflow"):
                    o = rec["overflow"][0]
                    failures.append("CARDS %dpx: %d element(s) cross the card edge - %s \"%s\" right %s > %s"
                                    % (width, len(rec["overflow"]), o["el"], o["text"], o["right"], o["card_right"]))
                    card_detail["ok"] = False
                if rec.get("clipped"):
                    o = rec["clipped"][0]
                    failures.append("CARDS %dpx: %d pill label(s) wider than the pill - %s \"%s\" %s>%s"
                                    % (width, len(rec["clipped"]), o["el"], o["text"], o["sw"], o["cw"]))
                    card_detail["ok"] = False
                if rec.get("wrapped"):
                    failures.append("CARDS %dpx: bottom-bar pills fell on two rows in card(s) %s"
                                    % (width, [w["card"] for w in rec["wrapped"]]))
                    card_detail["ok"] = False
                card_detail["views"].append(rec)
                page.close()
                ctx.close()
            detail["cards"] = card_detail

            # 4g. 07 순서 기억 smoke: the memory loop must really run — start →
            #     show → input, a known order played back clears the level, one
            #     miss is a retry at the same level and the second miss ends the
            #     run with a result card, the best survives a reload, the English
            #     page answers in English, and reduced motion removes the tile
            #     transitions.
            sq = {}
            sq_errs = []
            sq_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: sq_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: sq_errs.append(str(e)))
            try:
                page.goto(base + SEQ_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                sq["idle"] = page.evaluate(JS_SEQMEM)
                sq["h1"] = page.locator("h1").first.inner_text().strip()
                sq["startText"] = page.locator("#startBtn").inner_text().strip()
                # v1.5.0: 첫 진입 오프닝(전체 화면)을 재고, 실사용처럼 건너뛰기로 닫은 뒤 시작한다.
                sq["opening"] = page.evaluate(JS_SEQMEM_OPENING)
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                sq["openingClosed"] = page.evaluate("() => ({open: window.SeqMemOpening.isOpen(), locked: document.documentElement.classList.contains('so-open-lock'), inert: document.querySelector('.app').hasAttribute('inert')})")
                page.locator("#startBtn").click()
                page.wait_for_timeout(120)
                sq["afterStart"] = page.evaluate(JS_SEQMEM)
                # v1.2.0: level 1 shows slowly (0.9s lead-in + 3 × (0.65s light + 0.30s gap)).
                page.wait_for_function("() => window.__seqmem && window.__seqmem.phase === 'input'", timeout=6500)
                sq["lvl1"] = page.evaluate(JS_SEQMEM)
                page.evaluate("() => window.__seqmem.setSequence([0, 4, 8])")
                page.evaluate("() => [0, 4, 8].forEach(i => window.__seqmem.tap(i))")
                page.wait_for_function("() => window.__seqmem && window.__seqmem.level === 2", timeout=3500)
                sq["lvl2"] = page.evaluate(JS_SEQMEM)
                page.wait_for_function("() => window.__seqmem.phase === 'show'", timeout=3500)
                sq["lvl2show"] = page.evaluate(JS_SEQMEM)
                page.wait_for_function("() => window.__seqmem.phase === 'input'", timeout=8000)
                sq["lvl2input"] = page.evaluate(JS_SEQMEM)
                page.evaluate("() => { const m = window.__seqmem; m.tap((m.sequence[0] + 1) % 9); }")
                page.wait_for_function("() => window.__seqmem.phase === 'retry'", timeout=2000)
                sq["retry"] = page.evaluate(JS_SEQMEM)
                page.wait_for_function("() => window.__seqmem.phase === 'input'", timeout=8000)
                page.evaluate("() => { const m = window.__seqmem; m.tap((m.sequence[0] + 1) % 9); }")
                page.wait_for_function("() => window.__seqmem.phase === 'over'", timeout=3000)
                sq["over"] = page.evaluate(JS_SEQMEM)
                page.wait_for_function("() => { const o = document.getElementById('resultOverlay'); return !!o && !o.classList.contains('hidden'); }", timeout=5000)
                sq["card"] = page.locator("#resultReached").inner_text().strip()
                sq["tier"] = page.locator("#resultTier").inner_text().strip()
                sq["store"] = page.evaluate("() => localStorage.getItem('monomint.seqmem.v1')")
                page.reload(wait_until="load")
                page.wait_for_timeout(400)
                sq["hudBest"] = page.locator("#bestVal").inner_text().strip()
                sq["reload"] = page.evaluate(JS_SEQMEM)
                sq["reloadOpening"] = page.evaluate("() => ({open: !!(window.SeqMemOpening && window.SeqMemOpening.isOpen()), hidden: document.getElementById('opening').hidden})")
                # the board itself gets harder: 3×3 → 4×4 → 5×5, measured at
                # 390 and 320 so a wider grid never costs the 44px tap target.
                sq["difficulty"] = page.evaluate(
                    "() => [1, 5, 6, 7, 13, 14, 23, 40].map(n => window.__seqmem.difficultyAt(n))")
                sq["grids"] = {}
                for size in (4, 5):
                    page.evaluate("(n) => window.__seqmem.setGrid(n)", size)
                    page.wait_for_timeout(90)
                    sq["grids"][size] = page.evaluate(JS_GRID_PROBE)
                page.evaluate("() => window.__seqmem.setGrid(3)")
                page.set_viewport_size({"width": 320, "height": 640})
                page.evaluate("() => window.__seqmem.setGrid(5)")
                page.wait_for_timeout(90)
                sq["grid320"] = page.evaluate(JS_GRID_PROBE)
                # v1.3.0: clearing level 6 (3×3) opens 4×4 with a fresh 3-tile order.
                page.set_viewport_size({"width": 390, "height": 844})
                page.evaluate("() => window.__seqmem.playFrom(6)")
                page.wait_for_function("() => window.__seqmem.phase === 'input'", timeout=12000)
                page.evaluate("() => { const m = window.__seqmem; const s = [0, 1, 2, 3, 4, 5, 6, 7];"
                              " m.setSequence(s); s.forEach(i => m.tap(i)); }")
                page.wait_for_function("() => window.__seqmem.level === 7 && window.__seqmem.phase === 'show'",
                                       timeout=4000)
                sq["reset4"] = page.evaluate(JS_SEQMEM)
                page.wait_for_function("() => window.__seqmem.phase === 'input'", timeout=8000)
            except Exception as e:
                failures.append("SEQMEM: could not observe (%s)" % short_err(str(e)))
                sq_ok = False
            idle = sq.get("idle") or {}
            lvl1 = sq.get("lvl1") or {}
            retry = sq.get("retry") or {}
            over = sq.get("over") or {}
            if sq.get("startText") and sq["startText"] != "시작하기":
                failures.append("SEQMEM: start button reads %r, expected '시작하기'" % sq["startText"])
                sq_ok = False
            sqop = sq.get("opening")
            if not sqop or not sqop.get("open") or sqop.get("hidden") or sqop.get("tiles") != 25 or (sqop.get("dust") or 0) < 12:
                failures.append("SEQMEM opening: first visit did not show the opening (%s)" % sqop)
                sq_ok = False
            else:
                if not sqop.get("locked") or not sqop.get("inert"):
                    failures.append("SEQMEM opening: scroll lock / inert missing (%s)" % sqop)
                    sq_ok = False
                if (sqop.get("sw") or 0) > (sqop.get("vw") or 0) + 1 or (sqop.get("sh") or 0) > (sqop.get("vh") or 0) + 1:
                    failures.append("SEQMEM opening: overflows the viewport (%sx%s in %sx%s)" % (sqop.get("sw"), sqop.get("sh"), sqop.get("vw"), sqop.get("vh")))
                    sq_ok = False
                if min(sqop.get("startH") or 0, sqop.get("skipH") or 0, sqop.get("skipW") or 0) < 44:
                    failures.append("SEQMEM opening: tap target under 44px (start %s / skip %sx%s)" % (sqop.get("startH"), sqop.get("skipW"), sqop.get("skipH")))
                    sq_ok = False
                if sqop.get("title") != "순서 기억" or sqop.get("startText") != "시작하기" or sqop.get("skipText") != "건너뛰기":
                    failures.append("SEQMEM opening: copy reads %r / %r / %r" % (sqop.get("title"), sqop.get("startText"), sqop.get("skipText")))
                    sq_ok = False
            sqoc = sq.get("openingClosed") or {}
            if sqoc.get("open") or sqoc.get("locked") or sqoc.get("inert"):
                failures.append("SEQMEM opening: skip did not close the opening and release the lock (%s)" % sqoc)
                sq_ok = False
            sqro = sq.get("reloadOpening") or {}
            if sqro.get("open") or not sqro.get("hidden"):
                failures.append("SEQMEM opening: it showed again in the same session after reload (%s)" % sqro)
                sq_ok = False
            if sq.get("idle") is not None and idle.get("phase") != "idle":
                failures.append("SEQMEM: page did not start idle (phase=%s)" % idle.get("phase"))
                sq_ok = False
            if sq.get("afterStart") is not None and (sq["afterStart"] or {}).get("phase") != "show":
                failures.append("SEQMEM: 시작하기 did not enter show (phase=%s)" % (sq["afterStart"] or {}).get("phase"))
                sq_ok = False
            if lvl1.get("phase") != "input" or len(lvl1.get("sequence") or []) != 3:
                failures.append("SEQMEM: level 1 did not reach input with 3 tiles (%s / %s)"
                                % (lvl1.get("phase"), len(lvl1.get("sequence") or [])))
                sq_ok = False
            if (sq.get("lvl2") or {}).get("level") != 2:
                failures.append("SEQMEM: a cleared level 1 did not advance to level 2 (level=%s)"
                                % (sq.get("lvl2") or {}).get("level"))
                sq_ok = False
            if (sq.get("lvl2show") or {}).get("phase") != "show":
                failures.append("SEQMEM: level 2 did not replay the sequence (phase=%s)"
                                % (sq.get("lvl2show") or {}).get("phase"))
                sq_ok = False
            if retry.get("phase") != "retry" or retry.get("level") != 2:
                failures.append("SEQMEM: first miss did not become a retry at the same level (%s / level %s)"
                                % (retry.get("phase"), retry.get("level")))
                sq_ok = False
            if over.get("phase") != "over":
                failures.append("SEQMEM: second miss did not end the run (phase=%s)" % over.get("phase"))
                sq_ok = False
            if not (sq.get("card") or "").startswith("도달"):
                failures.append("SEQMEM: result card reads %r" % sq.get("card"))
                sq_ok = False
            if "best" not in (sq.get("store") or ""):
                failures.append("SEQMEM: monomint.seqmem.v1 was not written (%r)" % sq.get("store"))
                sq_ok = False
            if sq.get("hudBest") in (None, "", "—"):
                failures.append("SEQMEM: HUD best is %r after a reload" % sq.get("hudBest"))
                sq_ok = False
            if sq_errs:
                failures.append("SEQMEM: %d console/page error(s): %s" % (len(sq_errs), short_err(sq_errs[0])))
                sq_ok = False
            diff = sq.get("difficulty") or []
            # v1.2.0 easier curve: 4×4 from level 7, 5×5 from level 14.
            # v1.3.0: each wider board starts the order over at 3 tiles.
            want_grid = [3, 3, 3, 4, 4, 5, 5, 5]
            want_len = [3, 7, 8, 3, 9, 3, 12, 25]
            r4 = sq.get("reset4") or {}
            if r4.get("grid") != 4 or len(r4.get("sequence") or []) != 3 or r4.get("tiles") != 16:
                failures.append("SEQMEM: clearing level 6 did not open 4×4 with a 3-tile order (%s)" % r4)
                sq_ok = False
            if [d.get("grid") for d in diff] != want_grid:
                failures.append("SEQMEM: board sizes by level are %s, expected %s"
                                % ([d.get("grid") for d in diff], want_grid))
                sq_ok = False
            if [d.get("len") for d in diff] != want_len:
                failures.append("SEQMEM: sequence lengths by level are %s, expected %s"
                                % ([d.get("len") for d in diff], want_len))
                sq_ok = False
            onms = [d.get("onMs") for d in diff]
            want_on = [650, 650, 630, 610, 490, 470, 320, 320]
            if onms != want_on:
                failures.append("SEQMEM: light time curve is %s, expected %s (650ms held to level 5, 320ms floor)"
                                % (onms, want_on))
                sq_ok = False
            gaps = [d.get("gapMs") for d in diff]
            want_gap = [300, 300, 290, 280, 220, 210, 210, 210]
            if gaps != want_gap:
                failures.append("SEQMEM: gap between tiles is %s, expected %s (300ms held to level 5, 210ms floor)"
                                % (gaps, want_gap))
                sq_ok = False
            for label, probe in (("390 4×4", (sq.get("grids") or {}).get(4)),
                                 ("390 5×5", (sq.get("grids") or {}).get(5)),
                                 ("320 5×5", sq.get("grid320"))):
                probe = probe or {}
                if probe.get("count") != probe.get("grid", 0) ** 2 or probe.get("cols") != probe.get("grid"):
                    failures.append("SEQMEM %s: %s tiles in %s columns" % (label, probe.get("count"), probe.get("cols")))
                    sq_ok = False
                if min(probe.get("minW") or 0, probe.get("minH") or 0) < 43.5:
                    failures.append("SEQMEM %s: smallest tile is %s×%s, expected ≥44px"
                                    % (label, round(probe.get("minW") or 0, 1), round(probe.get("minH") or 0, 1)))
                    sq_ok = False
                if (probe.get("boardOverflow") or 0) > 1 or (probe.get("docOverflow") or 0) > 0:
                    failures.append("SEQMEM %s: board/doc overflows by %s/%s px"
                                    % (label, probe.get("boardOverflow"), probe.get("docOverflow")))
                    sq_ok = False
            page.close()
            ctx.close()

            # 4g-en. 07 in English: H1, the start button and the result card
            #        are all translated, not just the <html lang> attribute.
            sq_en = {}
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="en-US")
            page = ctx.new_page()
            sq_en_errs = []
            page.on("console", lambda m: sq_en_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: sq_en_errs.append(str(e)))
            try:
                page.goto(base + SEQ_PATH + "?lang=en", wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                sq_en["opening"] = page.evaluate(JS_SEQMEM_OPENING)
                sq_en["h1"] = page.locator("h1").first.inner_text().strip()
                sq_en["startText"] = page.locator("#startBtn").inner_text().strip()
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                page.locator("#startBtn").click()
                # v1.2.0: level 1 shows slowly (0.9s lead-in + 3 × (0.65s light + 0.30s gap)).
                page.wait_for_function("() => window.__seqmem && window.__seqmem.phase === 'input'", timeout=6500)
                page.evaluate("() => window.__seqmem.setSequence([0, 1, 2])")
                page.evaluate("() => window.__seqmem.tap(1)")
                page.wait_for_function("() => window.__seqmem.phase === 'input'", timeout=8000)
                page.evaluate("() => window.__seqmem.tap(1)")
                page.wait_for_function("() => { const o = document.getElementById('resultOverlay'); return !!o && !o.classList.contains('hidden'); }", timeout=6000)
                sq_en["card"] = page.locator("#resultReached").inner_text().strip()
                sq_en["again"] = page.locator("#againBtn").inner_text().strip()
            except Exception as e:
                failures.append("SEQMEM en: could not observe (%s)" % short_err(str(e)))
            if sq_en.get("h1") != "Remember the order.":
                failures.append("SEQMEM en: H1 reads %r" % sq_en.get("h1"))
            eop = sq_en.get("opening") or {}
            if not eop.get("open") or eop.get("title") != "Sequence Memory" or eop.get("startText") != "Start" or eop.get("skipText") != "Skip":
                failures.append("SEQMEM en opening: %s" % eop)
            if sq_en.get("startText") != "Start":
                failures.append("SEQMEM en: start button reads %r" % sq_en.get("startText"))
            if not (sq_en.get("card") or "").startswith("Reached level"):
                failures.append("SEQMEM en: result card reads %r" % sq_en.get("card"))
            if sq_en.get("again") != "Play again":
                failures.append("SEQMEM en: play-again button reads %r" % sq_en.get("again"))
            if sq_en_errs:
                failures.append("SEQMEM en: %d console/page error(s): %s" % (len(sq_en_errs), short_err(sq_en_errs[0])))
            page.close()
            ctx.close()

            # 4g-rm. reduced motion: tile lighting changes colour only.
            sq_rm = {}
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            try:
                page.goto(base + SEQ_PATH, wait_until="load", timeout=30000)
                sq_rm["opening"] = page.evaluate(JS_SEQMEM_OPENING)
                sq_rm["anim"] = page.evaluate("() => ({tile: getComputedStyle(document.querySelector('.so-tile')).animationName, title: getComputedStyle(document.querySelector('.so-open-title')).animationName, mote: getComputedStyle(document.querySelector('.so-mote')).animationName})")
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                page.locator("#startBtn").click()
                page.wait_for_function("() => !!document.querySelector('.tile.is-lit')", timeout=4000)
                sq_rm["dur"] = page.evaluate("() => getComputedStyle(document.querySelector('.tile.is-lit')).transitionDuration")
                sq_rm["dot"] = page.evaluate("() => getComputedStyle(document.querySelector('.tile.is-lit .dot')).transitionDuration")
            except Exception as e:
                failures.append("SEQMEM reduced-motion: could not observe (%s)" % short_err(str(e)))
            rmop = sq_rm.get("opening") or {}
            rm_anim = sq_rm.get("anim") or {}
            if not rmop.get("open") or rm_anim.get("tile") != "none" or rm_anim.get("title") != "none" or rm_anim.get("mote") != "none":
                failures.append("SEQMEM reduced-motion: opening motion not stopped (%s / %s)" % (rmop, rm_anim))
                sq_ok = False
            for name, val in (("tile", sq_rm.get("dur")), ("dot", sq_rm.get("dot"))):
                parts = [p.strip() for p in (val or "").split(",") if p.strip()]
                if not parts or any(float(p.replace("s", "")) > 0 for p in parts):
                    failures.append("SEQMEM reduced-motion: %s transition is %r" % (name, val))
                    sq_ok = False
            page.close()
            ctx.close()

            # 4g-mute. v1.5.0 소리 가드: 손대기 전 AudioContext 0회,
            #          저장된 음소거(muted=true)면 시작·탭을 해도 AudioContext 0회.
            sq_mute = {}
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script(JS_AC_COUNT)
            page = ctx.new_page()
            sq_mute_errs = []
            page.on("console", lambda m: sq_mute_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: sq_mute_errs.append(str(e)))
            try:
                page.goto(base + SEQ_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                sq_mute["beforeGesture"] = page.evaluate("() => window.__acCount")
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                page.evaluate("() => localStorage.setItem('monomint.seqmem.v1', JSON.stringify({best:0, plays:0, clears:0, muted:true}))")
                page.reload(wait_until="load")
                page.wait_for_timeout(300)
                sq_mute["mutedBefore"] = page.evaluate("() => window.__seqmem.muted")
                page.locator("#startBtn").click()
                page.wait_for_function("() => window.__seqmem.phase === 'input'", timeout=6500)
                page.evaluate("() => { const m = window.__seqmem; m.tap((m.sequence[0] + 1) % 9); }")
                page.wait_for_function("() => window.__seqmem.phase === 'retry'", timeout=3000)
                sq_mute["muted"] = page.evaluate("() => ({muted: window.__seqmem.muted, ac: window.__acCount, bgm: window.__seqmem.bgm})")
            except Exception as e:
                failures.append("SEQMEM mute guard: could not observe (%s)" % short_err(str(e)))
                sq_ok = False
            if sq_mute.get("beforeGesture") != 0:
                failures.append("SEQMEM audio: AudioContext was created before a user gesture (%s)" % sq_mute.get("beforeGesture"))
                sq_ok = False
            sqmm = sq_mute.get("muted") or {}
            if sq_mute.get("mutedBefore") is not True or sqmm.get("muted") is not True or sqmm.get("ac") != 0 or sqmm.get("bgm") is not False:
                failures.append("SEQMEM muted: sound guard failed (%s / %s)" % (sq_mute.get("mutedBefore"), sqmm))
                sq_ok = False
            if sq_mute_errs:
                failures.append("SEQMEM mute guard: %d console/page error(s): %s" % (len(sq_mute_errs), short_err(sq_mute_errs[0])))
                sq_ok = False
            sq["mute"] = sq_mute
            page.close()
            ctx.close()

            detail["seqmem"] = {"ok": sq_ok, **sq, "en": sq_en, "rm": sq_rm,
                                "errors": [short_err(e) for e in sq_errs + sq_en_errs]}

            # 4h. 08 닷지 러시 smoke: the dodge loop must really run — start →
            #     countdown → run in the middle lane, a tap on the left/right
            #     sixth moves one lane each way, a barrier on the player ends the
            #     run with a card, a 10s fast-forward gives ~10s / >90 pts / speed
            #     2, pausing freezes the clock and resuming does not jump it, the
            #     best survives a reload, and 100 natural spawns always leave a
            #     lane open without a third repeat.
            dg = {}
            dg_errs = []
            dg_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: dg_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: dg_errs.append(str(e)))
            try:
                page.goto(base + DODGE_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                dg["idle"] = page.evaluate(JS_DODGE)
                dg["h1"] = page.locator("h1").first.inner_text().strip()
                dg["startText"] = page.locator("#startBtn").inner_text().strip()
                # v1.5.0: 첫 진입 오프닝(전체 화면)을 재고, 실사용처럼 건너뛰기로 닫은 뒤 시작한다.
                dg["opening"] = page.evaluate(JS_DODGE_OPENING)
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                dg["openingClosed"] = page.evaluate("() => ({open: window.DodgeOpening.isOpen(), locked: document.documentElement.classList.contains('dr-open-lock'), inert: document.querySelector('.app').hasAttribute('inert')})")
                page.locator("#startBtn").click()
                page.wait_for_timeout(150)
                dg["afterStart"] = page.evaluate(JS_DODGE)
                page.wait_for_function("() => window.__dodgerush && window.__dodgerush.state === 'run'", timeout=5000)
                dg["run"] = page.evaluate(JS_DODGE)
                box = page.locator("#board").bounding_box()
                page.mouse.click(box["x"] + box["width"] / 6, box["y"] + box["height"] / 2)
                page.wait_for_timeout(120)
                dg["laneL"] = page.evaluate(JS_DODGE)
                page.mouse.click(box["x"] + box["width"] * 5 / 6, box["y"] + box["height"] / 2)
                page.wait_for_timeout(120)
                dg["laneR"] = page.evaluate(JS_DODGE)
                page.mouse.click(box["x"] + box["width"] / 6, box["y"] + box["height"] / 2)
                page.wait_for_timeout(120)
                # pause (blur) → resume: the clock must not move
                dg["beforePause"] = page.evaluate(JS_DODGE)
                page.evaluate("() => window.dispatchEvent(new Event('blur'))")
                page.wait_for_function("() => window.__dodgerush.state === 'paused'", timeout=2000)
                dg["paused"] = page.evaluate(JS_DODGE)
                page.wait_for_timeout(400)
                dg["pausedLater"] = page.evaluate(JS_DODGE)
                page.locator("#resumeBtn").click()
                page.wait_for_function("() => window.__dodgerush.state === 'run'", timeout=6000)
                page.wait_for_timeout(120)
                dg["resumed"] = page.evaluate(JS_DODGE)
                # a barrier placed on the player ends the run
                page.evaluate("() => { const d = window.__dodgerush; d.spawn(d.lane, 0); }")
                page.wait_for_function("() => window.__dodgerush.state === 'over'", timeout=DODGE_WAIT_MS)
                dg["over"] = page.evaluate(JS_DODGE)
                page.wait_for_function("() => { const o = document.getElementById('ovResult'); return !!o && !o.classList.contains('hidden'); }", timeout=3000)
                dg["card"] = page.locator("#resultScore").inner_text().strip()
                # play again, then fast-forward ten seconds
                page.wait_for_timeout(350)
                page.locator("#againBtn").click()
                page.wait_for_function("() => window.__dodgerush.state === 'run'", timeout=6000)
                page.evaluate("() => window.__dodgerush.tick(10000)")
                page.wait_for_timeout(120)
                dg["afterTick"] = page.evaluate(JS_DODGE)
                dg["speedHud"] = page.locator("#speedVal").inner_text().strip()

                # pickups dropped right in front of the ship: one orb, a second
                # orb (combo shows from ×2), then a shield
                page.evaluate("() => { const d = window.__dodgerush; d.drop('orb', d.lane, 20); d.tick(16); }")
                dg["orb1"] = page.evaluate(JS_DODGE)
                page.evaluate("() => { const d = window.__dodgerush; d.drop('orb', d.lane, 20); d.tick(16); }")
                dg["orb2"] = page.evaluate(JS_DODGE)
                dg["comboText"] = page.locator("#comboVal").inner_text().strip()
                page.evaluate("() => { const d = window.__dodgerush; d.drop('shield', d.lane, 20); d.tick(16); }")
                dg["shielded"] = page.evaluate(JS_DODGE)
                # stage 1 → 2 → 3 while the run is still live: the board widens
                # (3 → 4 → 5 lanes), the dividers are rebuilt, the ship keeps a
                # lane inside the new board and the HUD stage line follows.
                for key, target_ms in (("stage1", 1500), ("stage2", 21000), ("stage3", 41000)):
                    page.evaluate("(ms) => window.__dodgerush.tick(ms - window.__dodgerush.seconds * 1000)", target_ms)
                    page.wait_for_timeout(120)
                    dg[key] = page.evaluate(JS_DODGE)

                # crash on purpose so a best is written — the shield picked up
                # above eats the first barrier, so break it, wait out the 1s of
                # invincibility, then hit the second one.
                page.evaluate("() => { const d = window.__dodgerush; d.spawn(d.lane, 0); }")
                page.wait_for_timeout(150)
                page.evaluate("() => window.__dodgerush.tick(1200)")
                page.evaluate("() => { const d = window.__dodgerush; d.spawn(d.lane, 0); }")
                page.wait_for_function("() => window.__dodgerush.state === 'over'", timeout=DODGE_WAIT_MS)
                dg["crashed"] = page.evaluate(JS_DODGE)
                page.wait_for_timeout(600)
                page.reload(wait_until="load")
                page.wait_for_timeout(400)
                dg["hudBest"] = page.locator("#bestVal").inner_text().strip()
                dg["store"] = page.evaluate("() => localStorage.getItem('monomint.dodgerush.v1')")
                dg["reload"] = page.evaluate(JS_DODGE)
                dg["reloadOpening"] = page.evaluate("() => ({open: !!(window.DodgeOpening && window.DodgeOpening.isOpen()), hidden: document.getElementById('opening').hidden})")
                # spawn rule, 100 natural spawns
                page.evaluate("() => window.__dodgerush.reset()")
                dg["spawns"] = page.evaluate(
                    "() => { const d = window.__dodgerush; const out = []; "
                    "for (let i = 0; i < 100; i++) out.push(d.spawn()); return out; }")
                page.evaluate("() => window.__dodgerush.reset()")
            except Exception as e:
                failures.append("DODGE: could not observe (%s)" % short_err(str(e)))
                dg_ok = False
            run_state = dg.get("run") or {}
            after_start = dg.get("afterStart") or {}
            if dg.get("startText") and dg["startText"] != "시작하기":
                failures.append("DODGE: start button reads %r, expected '시작하기'" % dg["startText"])
                dg_ok = False
            dgop = dg.get("opening")
            if not dgop or not dgop.get("open") or dgop.get("hidden") or (dgop.get("stars") or 0) < 20:
                failures.append("DODGE opening: first visit did not show the opening (%s)" % dgop)
                dg_ok = False
            else:
                if not dgop.get("locked") or not dgop.get("inert"):
                    failures.append("DODGE opening: scroll lock / inert missing (%s)" % dgop)
                    dg_ok = False
                if (dgop.get("sw") or 0) > (dgop.get("vw") or 0) + 1 or (dgop.get("sh") or 0) > (dgop.get("vh") or 0) + 1:
                    failures.append("DODGE opening: overflows the viewport (%sx%s in %sx%s)" % (dgop.get("sw"), dgop.get("sh"), dgop.get("vw"), dgop.get("vh")))
                    dg_ok = False
                if min(dgop.get("startH") or 0, dgop.get("skipH") or 0, dgop.get("skipW") or 0) < 44:
                    failures.append("DODGE opening: tap target under 44px (start %s / skip %sx%s)" % (dgop.get("startH"), dgop.get("skipW"), dgop.get("skipH")))
                    dg_ok = False
                if dgop.get("title") != "닷지 러시" or dgop.get("startText") != "시작하기" or dgop.get("skipText") != "건너뛰기" or dgop.get("neverText") != "다시 안 보기":
                    failures.append("DODGE opening: copy reads %r / %r / %r / %r" % (dgop.get("title"), dgop.get("startText"), dgop.get("skipText"), dgop.get("neverText")))
                    dg_ok = False
            dgoc = dg.get("openingClosed") or {}
            if dgoc.get("open") or dgoc.get("locked") or dgoc.get("inert"):
                failures.append("DODGE opening: skip did not close the opening and release the lock (%s)" % dgoc)
                dg_ok = False
            dgro = dg.get("reloadOpening") or {}
            if dgro.get("open") or not dgro.get("hidden"):
                failures.append("DODGE opening: it showed again in the same session after reload (%s)" % dgro)
                dg_ok = False
            if dg.get("idle") is not None and (dg["idle"] or {}).get("state") != "idle":
                failures.append("DODGE: page did not start idle (state=%s)" % (dg["idle"] or {}).get("state"))
                dg_ok = False
            if after_start.get("state") != "countdown":
                failures.append("DODGE: 시작하기 did not enter countdown (state=%s)" % after_start.get("state"))
                dg_ok = False
            if run_state.get("state") != "run" or run_state.get("lane") != 1:
                failures.append("DODGE: did not reach run in the middle lane (%s / lane %s)"
                                % (run_state.get("state"), run_state.get("lane")))
                dg_ok = False
            if (dg.get("laneL") or {}).get("lane") != 0:
                failures.append("DODGE: left sixth tap gave lane %s" % (dg.get("laneL") or {}).get("lane"))
                dg_ok = False
            if (dg.get("laneR") or {}).get("lane") != 2:
                failures.append("DODGE: right sixth tap gave lane %s" % (dg.get("laneR") or {}).get("lane"))
                dg_ok = False
            paused = dg.get("paused") or {}
            paused_later = dg.get("pausedLater") or {}
            if paused.get("state") != "paused":
                failures.append("DODGE: blur did not pause the run (state=%s)" % paused.get("state"))
                dg_ok = False
            elif abs((paused_later.get("seconds") or 0) - (paused.get("seconds") or 0)) > 0.05:
                failures.append("DODGE: the clock moved while paused (%s -> %s)"
                                % (paused.get("seconds"), paused_later.get("seconds")))
                dg_ok = False
            resumed = dg.get("resumed") or {}
            if resumed.get("state") != "run":
                failures.append("DODGE: 계속하기 did not resume the run (state=%s)" % resumed.get("state"))
                dg_ok = False
            elif abs((resumed.get("seconds") or 0) - (paused.get("seconds") or 0)) > 0.5:
                failures.append("DODGE: the clock jumped on resume (%s -> %s)"
                                % (paused.get("seconds"), resumed.get("seconds")))
                dg_ok = False
            if (dg.get("over") or {}).get("state") != "over":
                failures.append("DODGE: a barrier on the player did not end the run (state=%s)"
                                % (dg.get("over") or {}).get("state"))
                dg_ok = False
            if not (dg.get("card") or "").startswith("점수"):
                failures.append("DODGE: result card reads %r" % dg.get("card"))
                dg_ok = False
            ticked = dg.get("afterTick") or {}
            if abs((ticked.get("seconds") or 0) - 10) > 0.35:
                failures.append("DODGE: tick(10000) gave %ss" % ticked.get("seconds"))
                dg_ok = False
            if (ticked.get("score") or 0) <= 90:
                failures.append("DODGE: tick(10000) gave score %s, expected >90" % ticked.get("score"))
                dg_ok = False
            if dg.get("speedHud") != "2":
                failures.append("DODGE: HUD speed reads %r after 10s, expected '2'" % dg.get("speedHud"))
                dg_ok = False
            # stage 1 → 2 → 3: the board really widens and the HUD says so.
            for key, want_stage, want_lanes in (("stage1", 1, 3), ("stage2", 2, 4), ("stage3", 3, 5)):
                probe = dg.get(key) or {}
                if probe.get("stage") != want_stage or probe.get("lanes") != want_lanes:
                    failures.append("DODGE %s: stage %s / %s lanes (want %s / %s)"
                                    % (key, probe.get("stage"), probe.get("lanes"), want_stage, want_lanes))
                    dg_ok = False
                if (probe.get("laneLines") or 0) != want_lanes - 1:
                    failures.append("DODGE %s: %s lane dividers for %s lanes"
                                    % (key, probe.get("laneLines"), want_lanes))
                    dg_ok = False
                if not (0 <= (probe.get("lane") if probe.get("lane") is not None else -1) < want_lanes):
                    failures.append("DODGE %s: the ship sits in lane %s of %s"
                                    % (key, probe.get("lane"), want_lanes))
                    dg_ok = False
                want_txt = "STAGE %d · %d차선" % (want_stage, want_lanes)
                if probe.get("stageText") != want_txt:
                    failures.append("DODGE %s: HUD stage line reads %r, expected %r"
                                    % (key, probe.get("stageText"), want_txt))
                    dg_ok = False
                if probe.get("focusW") and probe.get("boardW") and \
                        abs(probe["focusW"] - round(probe["boardW"] / want_lanes)) > 2:
                    failures.append("DODGE %s: lane band is %spx on a %spx board with %s lanes"
                                    % (key, probe["focusW"], probe["boardW"], want_lanes))
                    dg_ok = False
            # spawn rule with 5 lanes: never more than 2 blocked, always adjacent
            five = dg.get("stage3") or {}
            if five.get("lanes") == 5:
                lanes5 = page.evaluate(
                    "() => { const d = window.__dodgerush; const out = []; "
                    "for (let i = 0; i < 60; i++) out.push(d.spawn()); return out; }")
                dg["spawns5"] = lanes5
                for i, ls in enumerate(lanes5):
                    ls = [int(x) for x in (ls or [])]
                    if not ls or len(ls) > 2 or len(set(ls)) != len(ls) or any(x < 0 or x > 4 for x in ls):
                        failures.append("DODGE 5-lane spawn %d blocks %s" % (i, ls))
                        dg_ok = False
                        break
                    if len(ls) == 2 and abs(ls[0] - ls[1]) != 1:
                        failures.append("DODGE 5-lane spawn %d blocks non-adjacent lanes %s" % (i, ls))
                        dg_ok = False
                        break
            crashed = dg.get("crashed") or {}
            if crashed.get("state") != "over" or (crashed.get("score") or 0) <= 90:
                failures.append("DODGE: the fast-forwarded run did not end with its score (state=%s score=%s)"
                                % (crashed.get("state"), crashed.get("score")))
                dg_ok = False
            if "best" not in (dg.get("store") or ""):
                failures.append("DODGE: monomint.dodgerush.v1 was not written (%r)" % dg.get("store"))
                dg_ok = False
            if dg.get("hudBest") in (None, "", "—"):
                failures.append("DODGE: HUD best is %r after a reload" % dg.get("hudBest"))
                dg_ok = False
            idle_probe = dg.get("idle") or {}
            if (idle_probe.get("stars") or 0) < 24:
                failures.append("DODGE: the starfield has %s stars, expected ≥24" % idle_probe.get("stars"))
                dg_ok = False
            if not idle_probe.get("ship") or not idle_probe.get("gridLayer"):
                failures.append("DODGE: the ship or the perspective grid layer is missing")
                dg_ok = False
            if idle_probe.get("comboChip") is not False:
                failures.append("DODGE: the combo chip is on before any orb (%s)" % idle_probe.get("comboChip"))
                dg_ok = False
            orb1 = dg.get("orb1") or {}
            orb2 = dg.get("orb2") or {}
            if (orb1.get("combo") or 0) < 1 or (orb1.get("orbs") or 0) < 1:
                failures.append("DODGE: an orb in front of the ship was not collected (combo=%s orbs=%s)"
                                % (orb1.get("combo"), orb1.get("orbs")))
                dg_ok = False
            if (orb2.get("combo") or 0) < 2 or orb2.get("comboChip") is not True:
                failures.append("DODGE: a second orb did not raise the combo chip (combo=%s chip=%s)"
                                % (orb2.get("combo"), orb2.get("comboChip")))
                dg_ok = False
            combo_txt = dg.get("comboText") or ""
            if not combo_txt.startswith("×") or not combo_txt[1:].isdigit() \
                    or int(combo_txt[1:]) < max(2, orb2.get("combo") or 0):
                failures.append("DODGE: combo chip reads %r for combo %s"
                                % (combo_txt, orb2.get("combo")))
                dg_ok = False
            if (dg.get("shielded") or {}).get("shield") is not True:
                failures.append("DODGE: a shield in front of the ship was not picked up")
                dg_ok = False
            spawns = dg.get("spawns") or []
            if len(spawns) != 100:
                failures.append("DODGE: %d spawns observed, expected 100" % len(spawns))
                dg_ok = False
            for i, lanes in enumerate(spawns):
                lanes = [int(x) for x in (lanes or [])]
                if not lanes or len(lanes) > 2 or len(set(lanes)) != len(lanes) or any(x < 0 or x > 2 for x in lanes):
                    failures.append("DODGE: spawn %d blocks %s" % (i, lanes))
                    dg_ok = False
                    break
                if len(lanes) == 2 and abs(lanes[0] - lanes[1]) != 1:
                    failures.append("DODGE: spawn %d blocks non-adjacent lanes %s" % (i, lanes))
                    dg_ok = False
                    break
                if i >= 2 and lanes == [int(x) for x in spawns[i - 1]] == [int(x) for x in spawns[i - 2]]:
                    failures.append("DODGE: spawn %d repeats the same lanes a third time %s" % (i, lanes))
                    dg_ok = False
                    break
            if dg_errs:
                failures.append("DODGE: %d console/page error(s): %s" % (len(dg_errs), short_err(dg_errs[0])))
                dg_ok = False
            page.close()
            ctx.close()

            detail["dodge"] = {"ok": dg_ok, **dg, "errors": [short_err(e) for e in dg_errs]}

            # 4h-en. v1.5.0 08 오프닝 영어: ?lang=en 이면 오프닝 문구도 영어로.
            dg_en = {}
            dg_en_errs = []
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="en-US")
            page = ctx.new_page()
            page.on("console", lambda m: dg_en_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: dg_en_errs.append(str(e)))
            try:
                page.goto(base + DODGE_PATH + "?lang=en", wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                dg_en["opening"] = page.evaluate(JS_DODGE_OPENING)
                dg_en["hangul"] = page.evaluate(JS_HANGUL)
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                dg_en["startText"] = page.locator("#startBtn").inner_text().strip()
            except Exception as e:
                failures.append("DODGE en: could not observe (%s)" % short_err(str(e)))
                dg_ok = False
            eop = dg_en.get("opening") or {}
            if not eop.get("open") or eop.get("title") != "Dodge Rush" or eop.get("startText") != "Start" or eop.get("skipText") != "Skip":
                failures.append("DODGE en opening: %s" % eop)
                dg_ok = False
            if dg_en.get("startText") != "Start":
                failures.append("DODGE en: start button reads %r" % dg_en.get("startText"))
                dg_ok = False
            if (dg_en.get("hangul") or {}).get("left"):
                failures.append("DODGE en opening: %d Hangul character(s) left on screen - %r" % (dg_en["hangul"]["left"], dg_en["hangul"]["snippet"]))
                dg_ok = False
            if dg_en_errs:
                failures.append("DODGE en opening: %d console/page error(s): %s" % (len(dg_en_errs), short_err(dg_en_errs[0])))
                dg_ok = False
            dg["en"] = dg_en
            page.close()
            ctx.close()

            # 4h-rm. v1.5.0 08 reduced motion: 오프닝 모션 정지.
            dg_rm = {}
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            try:
                page.goto(base + DODGE_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(300)
                dg_rm["opening"] = page.evaluate(JS_DODGE_OPENING)
                dg_rm["anim"] = page.evaluate("() => ({glider: getComputedStyle(document.querySelector('.dr-glider')).animationName, title: getComputedStyle(document.querySelector('.dr-open-title')).animationName, lane: getComputedStyle(document.querySelector('.dr-lane'), '::before').animationName, haz: getComputedStyle(document.querySelector('.dr-haz')).animationName})")
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
            except Exception as e:
                failures.append("DODGE reduced-motion: could not observe (%s)" % short_err(str(e)))
                dg_ok = False
            rmop = dg_rm.get("opening") or {}
            rm_anim = dg_rm.get("anim") or {}
            if not rmop.get("open") or any(rm_anim.get(k) != "none" for k in ("glider", "title", "lane", "haz")):
                failures.append("DODGE reduced-motion: opening motion not stopped (%s / %s)" % (rmop, rm_anim))
                dg_ok = False
            dg["rm"] = dg_rm
            page.close()
            ctx.close()

            # 4h-mute. v1.5.0 소리 가드: 손대기 전 AudioContext 0회,
            #          저장된 음소거(muted=true)면 시작·탭을 해도 AudioContext 0회.
            dg_mute = {}
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script(JS_AC_COUNT)
            page = ctx.new_page()
            dg_mute_errs = []
            page.on("console", lambda m: dg_mute_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: dg_mute_errs.append(str(e)))
            try:
                page.goto(base + DODGE_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                dg_mute["beforeGesture"] = page.evaluate("() => window.__acCount")
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                page.evaluate("() => localStorage.setItem('monomint.dodgerush.v1', JSON.stringify({best:0, stage:1, plays:0, muted:true}))")
                page.reload(wait_until="load")
                page.wait_for_timeout(300)
                dg_mute["mutedBefore"] = page.evaluate("() => window.__dodgerush.muted")
                page.locator("#startBtn").click()
                page.wait_for_function("() => window.__dodgerush && window.__dodgerush.state === 'run'", timeout=8000)
                box = page.locator("#board").bounding_box()
                page.mouse.click(box["x"] + box["width"] / 6, box["y"] + box["height"] / 2)
                page.wait_for_timeout(150)
                dg_mute["muted"] = page.evaluate("() => ({muted: window.__dodgerush.muted, ac: window.__acCount, bgm: window.__dodgerush.bgm})")
            except Exception as e:
                failures.append("DODGE mute guard: could not observe (%s)" % short_err(str(e)))
                dg_ok = False
            if dg_mute.get("beforeGesture") != 0:
                failures.append("DODGE audio: AudioContext was created before a user gesture (%s)" % dg_mute.get("beforeGesture"))
                dg_ok = False
            dgmm = dg_mute.get("muted") or {}
            if dg_mute.get("mutedBefore") is not True or dgmm.get("muted") is not True or dgmm.get("ac") != 0 or dgmm.get("bgm") is not False:
                failures.append("DODGE muted: sound guard failed (%s / %s)" % (dg_mute.get("mutedBefore"), dgmm))
                dg_ok = False
            if dg_mute_errs:
                failures.append("DODGE mute guard: %d console/page error(s): %s" % (len(dg_mute_errs), short_err(dg_mute_errs[0])))
                dg_ok = False
            dg["mute"] = dg_mute
            page.close()
            ctx.close()
            detail["dodge"] = {"ok": dg_ok, **dg, "errors": [short_err(e) for e in dg_errs]}

            # 4i. 09 민트 러너 smoke: start → countdown → run, a tap on the board
            #     jumps, holding the slide button slides, and the four obstacles
            #     behave as the guide says (one jump clears a spike and a pit,
            #     sliding passes under the bar, the 2-tier spike needs the double
            #     jump), standing still on a spike ends the run with a result
            #     card and a saved best, FEVER starts at 30 coins, a long
            #     fast-forward steps the speed up, and 한 번 더 restarts.
            rn = {}
            rn_errs = []
            rn_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: rn_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: rn_errs.append(str(e)))
            try:
                page.goto(base + RUNNER_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                # v1.2.0: 첫 진입 오프닝을 재고, 실사용처럼 건너뛰기로 닫은 뒤 시작한다.
                rn["opening"] = page.evaluate(JS_RUNNER_OPENING)
                page.locator("#opSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                rn["openingClosed"] = page.evaluate("() => ({visible: window.RunnerOpening.isOpen(), locked: document.documentElement.classList.contains('rn-open-lock'), inert: document.querySelector('.app').hasAttribute('inert')})")
                page.wait_for_timeout(120)
                rn["idle"] = page.evaluate(JS_RUNNER)
                rn["startText"] = page.locator("#startBtn").inner_text().strip()
                page.locator("#startBtn").click()
                page.wait_for_function("() => window.__runner.state === 'run'", timeout=RUNNER_WAIT_MS)
                page.evaluate("() => { window.__runner.setSeed(3); window.__runner.clear(); }")
                # a real tap on the board jumps
                box = page.locator("#world").bounding_box()
                page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
                page.wait_for_timeout(120)
                rn["tapped"] = page.evaluate(JS_RUNNER)
                page.wait_for_function("() => window.__runner.onGround", timeout=3000)
                # holding the slide button slides, letting go stands up
                sb = page.locator("#slideBtn").bounding_box()
                page.mouse.move(sb["x"] + sb["width"] / 2, sb["y"] + sb["height"] / 2)
                page.mouse.down()
                page.wait_for_timeout(120)
                rn["slideDown"] = page.evaluate(JS_RUNNER)
                page.mouse.up()
                page.wait_for_timeout(120)
                rn["slideUp"] = page.evaluate(JS_RUNNER)
                for scene in ("spikeJump", "pitJump", "barSlide", "doubleTwo"):
                    rn[scene] = page.evaluate(JS_RUNNER_SCENE, scene)
                # FEVER at 30 coins
                rn["fever"] = page.evaluate(
                    "() => { const r = window.__runner; r.clear(); r.spawn('fever', 0); r.tick(400); "
                    "return {fever: r.fever, coins: r.coins, speed: r.speed}; }")
                page.evaluate("() => { const r = window.__runner; r.tick(7000); }")
                # 30 s later the speed has stepped up twice
                rn["fast"] = page.evaluate(
                    "() => { const r = window.__runner; const s0 = r.seconds; r.clear(); r.tick(30500); "
                    "return {from: s0, seconds: r.seconds, speedLevel: r.speedLevel, fever: r.fever}; }")
                # a single jump never clears the 2-tier spike
                rn["doubleOne"] = page.evaluate(JS_RUNNER_SCENE, "doubleOne")
                page.wait_for_function("() => { const o = document.getElementById('ovResult'); return !!o && !o.classList.contains('hidden'); }", timeout=3000)
                rn["card"] = page.locator("#resultScore").inner_text().strip()
                rn["store"] = page.evaluate("() => localStorage.getItem('monomint.runner.v1')")
                page.wait_for_timeout(350)
                page.locator("#againBtn").click()
                page.wait_for_function("() => window.__runner.state === 'run'", timeout=RUNNER_WAIT_MS)
                rn["again"] = page.evaluate(JS_RUNNER)
                rn["spikeStand"] = page.evaluate(JS_RUNNER_SCENE, "spikeStand")
                page.evaluate("() => window.__runner.reset()")
            except Exception as e:
                failures.append("RUNNER: could not observe (%s)" % short_err(str(e)))
                rn_ok = False

            def rn_fail(msg):
                failures.append("RUNNER: " + msg)

            idle = rn.get("idle") or {}
            if rn and idle.get("state") != "idle":
                rn_fail("page did not start idle (state=%s)" % idle.get("state")); rn_ok = False
            if rn.get("startText") is not None and rn.get("startText") != "시작하기":
                rn_fail("start button reads %r, expected '시작하기'" % rn.get("startText")); rn_ok = False
            rop = rn.get("opening") or {}
            if rn and not (rop.get("api") and rop.get("visible") and rop.get("w") == 390 and rop.get("h") == 844):
                rn_fail("first entry did not show the full-screen opening (%s)" % rop); rn_ok = False
            elif rn and rop:
                if not (rop.get("stars", 0) >= 40 and rop.get("dust", 0) >= 12 and rop.get("clouds", 0) >= 4 and rop.get("trees", 0) >= 4):
                    rn_fail("opening scene is sparse (%s)" % rop); rn_ok = False
                if not (rop.get("locked") and rop.get("inert")):
                    rn_fail("opening scroll lock / inert missing (%s)" % rop); rn_ok = False
                if rop.get("sw", 0) > rop.get("vw", 0) + 1 or rop.get("sh", 0) > rop.get("vh", 0) + 1:
                    rn_fail("opening overflows the viewport (%sx%s in %sx%s)" % (rop.get("sw"), rop.get("sh"), rop.get("vw"), rop.get("vh"))); rn_ok = False
                if min(rop.get("start", [0, 0])[1], rop.get("skip", [0, 0])[0], rop.get("skip", [0, 0])[1]) < 44:
                    rn_fail("opening tap target under 44px (%s / %s)" % (rop.get("start"), rop.get("skip"))); rn_ok = False
                if rop.get("title") != "민트 러너" or rop.get("startText") != "시작하기" or rop.get("skipText") != "건너뛰기":
                    rn_fail("opening copy reads %r / %r / %r" % (rop.get("title"), rop.get("startText"), rop.get("skipText"))); rn_ok = False
            roc = rn.get("openingClosed") or {}
            if rn and (roc.get("visible") or roc.get("locked") or roc.get("inert")):
                rn_fail("opening skip did not close it and release the lock (%s)" % roc); rn_ok = False
            tapped = rn.get("tapped")
            if tapped is not None and not (tapped.get("jumps", 0) >= 1 and tapped.get("y", 999) < tapped.get("ground", 0) - 20):
                rn_fail("a tap on the board did not jump (jumps %s, y %s)" % (tapped.get("jumps"), tapped.get("y"))); rn_ok = False
            if rn.get("slideDown") is not None and not rn["slideDown"].get("sliding"):
                rn_fail("holding the slide button did not slide"); rn_ok = False
            if rn.get("slideUp") is not None and rn["slideUp"].get("sliding"):
                rn_fail("letting go of the slide button did not stand up"); rn_ok = False
            for scene in ("spikeJump", "pitJump", "barSlide", "doubleTwo"):
                got = rn.get(scene)
                if got is not None and got.get("state") != "run":
                    rn_fail("%s ended the run (cause %s)" % (scene, got.get("cause"))); rn_ok = False
            fv = rn.get("fever")
            if fv is not None and not (fv.get("fever") and fv.get("coins", 0) >= 1):
                rn_fail("the 30th coin did not start FEVER (%s)" % fv); rn_ok = False
            fast = rn.get("fast")
            if fast is not None and not (fast.get("speedLevel", 0) >= 3):
                rn_fail("30 s fast-forward left the speed at level %s" % fast.get("speedLevel")); rn_ok = False
            d1 = rn.get("doubleOne")
            if d1 is not None and not (d1.get("state") == "over" and d1.get("cause") == "double"):
                rn_fail("one jump cleared the 2-tier spike (state %s, cause %s)" % (d1.get("state"), d1.get("cause"))); rn_ok = False
            if rn.get("card") is not None and not rn["card"].startswith("점수"):
                rn_fail("result card reads %r" % rn.get("card")); rn_ok = False
            if "store" in rn:
                try:
                    rec = json.loads(rn["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int(rec.get("best", 0)) > 0 and int(rec.get("plays", 0)) >= 1):
                    rn_fail("monomint.runner.v1 did not keep the best (%s)" % rn.get("store")); rn_ok = False
            ag = rn.get("again")
            if ag is not None and not (ag.get("state") == "run" and ag.get("score", 1) < 50):
                rn_fail("한 번 더 did not start a fresh run (%s)" % ag); rn_ok = False
            st = rn.get("spikeStand")
            if st is not None and not (st.get("state") == "over" and st.get("cause") == "spike"):
                rn_fail("standing on a spike did not end the run (%s)" % st); rn_ok = False
            if rn_errs:
                rn_fail("%d console/page error(s): %s" % (len(rn_errs), short_err(rn_errs[0]))); rn_ok = False
            page.close()
            ctx.close()

            detail["runner"] = {"ok": rn_ok, **rn, "errors": [short_err(e) for e in rn_errs]}

            # 4i2. v1.2.0 09 첫 진입 오프닝 + 소리 가드: 「다시 안 보기」+「시작하기」는 바로 첫 판을
            #      시작하고 새 키(monomint.runner.open)에 기억, 다시 열면 오프닝을 건너뛴다.
            #      reduced-motion이면 루프를 돌리지 않고, 손대기 전·저장된 음소거에서는 AudioContext 0회.
            ro = {}
            ro_errs = []
            ro_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script(JS_AC_COUNT)
            page = ctx.new_page()
            page.on("console", lambda m: ro_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: ro_errs.append(str(e)))
            try:
                page.goto(base + RUNNER_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(450)
                ro["open"] = page.evaluate(JS_RUNNER_OPENING)
                ro["acBeforeGesture"] = page.evaluate("() => window.__acCount")
                page.wait_for_timeout(250)
                ro["openLater"] = page.evaluate(JS_RUNNER_OPENING)
                page.locator("#opNever").check()
                page.locator("#opStart").click()
                page.wait_for_timeout(140)
                ro["acAfterStart"] = page.evaluate("() => window.__acCount")
                page.wait_for_function("() => document.getElementById('opening').hidden", timeout=2000)
                page.wait_for_function("() => window.__runner.state === 'run'", timeout=RUNNER_WAIT_MS)
                ro["started"] = page.evaluate(JS_RUNNER_OPENING)
                ro["afterStart"] = page.evaluate("() => ({state: window.__runner.state, bgm: window.__runner.bgm, ac: window.__acCount})")
                page.reload(wait_until="load")
                page.wait_for_timeout(400)
                ro["reload"] = page.evaluate(JS_RUNNER_OPENING)
            except Exception as e:
                failures.append("RUNNER opening: could not observe (%s)" % short_err(str(e)))
                ro_ok = False
            opn = ro.get("open") or {}
            opl = ro.get("openLater") or {}
            if ro and not (opn.get("visible") and opn.get("seen") is None and opn.get("alive") and opn.get("reduced") is False):
                ro_ok = False; failures.append("RUNNER opening: not shown as a running loop on a fresh visit (%s)" % opn)
            if ro and not (opl.get("t", 0) > opn.get("t", 0) + 0.1):
                ro_ok = False; failures.append("RUNNER opening: the loop did not advance (%s -> %s)" % (opn.get("t"), opl.get("t")))
            if ro.get("acBeforeGesture") != 0:
                ro_ok = False; failures.append("RUNNER audio: AudioContext was created before a user gesture (%s)" % ro.get("acBeforeGesture"))
            if ro and not (ro.get("acAfterStart") == 1):
                ro_ok = False; failures.append("RUNNER audio: 시작하기 did not create exactly one AudioContext inside the click (%s)" % ro.get("acAfterStart"))
            stt = ro.get("started") or {}
            if ro and not (stt.get("visible") is False and stt.get("locked") is False and stt.get("inert") is False and stt.get("seen") == "0"):
                ro_ok = False; failures.append("RUNNER opening: 시작하기 did not close/remember 다시 안 보기 (%s)" % stt)
            aft = ro.get("afterStart") or {}
            if ro and not (aft.get("state") == "run" and aft.get("bgm") is True and aft.get("ac") == 1):
                ro_ok = False; failures.append("RUNNER opening: 시작하기 did not begin a run with the BGM on (%s)" % aft)
            rl = ro.get("reload") or {}
            if ro and rl.get("visible"):
                ro_ok = False; failures.append("RUNNER opening: 다시 안 보기 did not hide the opening after reload (%s)" % rl)
            if ro_errs:
                ro_ok = False; failures.append("RUNNER opening: %d console/page error(s): %s" % (len(ro_errs), short_err(ro_errs[0])))
            page.close()
            ctx.close()

            # saved muted: 시작하기·점프·코인·충돌을 거쳐도 AudioContext 0회, BGM 꺼짐
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script(JS_AC_COUNT)
            page = ctx.new_page()
            page.on("console", lambda m: ro_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: ro_errs.append(str(e)))
            try:
                page.goto(base + RUNNER_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(300)
                page.evaluate("() => { localStorage.setItem('monomint.runner.v1', JSON.stringify({best: 0, dist: 0, plays: 0, muted: true})); localStorage.setItem('monomint.runner.open', '0'); }")
                page.reload(wait_until="load")
                page.wait_for_timeout(350)
                ro["mutedLoad"] = page.evaluate("() => ({muted: window.__runner.muted, ac: window.__acCount, visible: window.RunnerOpening.isOpen()})")
                page.locator("#startBtn").click()
                page.wait_for_function("() => window.__runner.state === 'run'", timeout=RUNNER_WAIT_MS)
                page.evaluate("() => { const r = window.__runner; r.setSeed(3); r.clear(); r.spawn('coins', 40); r.spawn('spike', 150); r.jump(); r.tick(320, true); r.jump(); r.tick(500, true); r.spawn('spike', 30); r.tick(900, true); }")
                page.wait_for_timeout(500)
                ro["mutedRun"] = page.evaluate("() => ({muted: window.__runner.muted, bgm: window.__runner.bgm, ac: window.__acCount, state: window.__runner.state})")
            except Exception as e:
                failures.append("RUNNER opening muted: could not observe (%s)" % short_err(str(e)))
                ro_ok = False
            ml = ro.get("mutedLoad") or {}
            mr = ro.get("mutedRun") or {}
            if ro and not (ml.get("muted") is True and ml.get("ac") == 0 and ml.get("visible") is False):
                ro_ok = False; failures.append("RUNNER muted: saved mute or opening key not applied (%s)" % ml)
            if ro and not (mr.get("muted") is True and mr.get("bgm") is False and mr.get("ac") == 0):
                ro_ok = False; failures.append("RUNNER muted: sound guard failed through a run (%s)" % mr)
            if ro_errs:
                ro_ok = False; failures.append("RUNNER muted: %d console/page error(s): %s" % (len(ro_errs), short_err(ro_errs[0])))
            page.close()
            ctx.close()

            # reduced-motion: 오프닝은 뜨되 루프를 돌리지 않는다
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            try:
                page.goto(base + RUNNER_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(350)
                ro["reduced"] = page.evaluate(JS_RUNNER_OPENING)
            except Exception as e:
                ro_ok = False; failures.append("RUNNER opening reduced: could not observe (%s)" % short_err(str(e)))
            rd = ro.get("reduced") or {}
            if ro and not (rd.get("visible") and rd.get("reduced") is True and rd.get("alive") is False):
                ro_ok = False; failures.append("RUNNER opening: reduced-motion still animates the opening (%s)" % rd)
            page.close()
            ctx.close()

            # ?lang=en: 오프닝 문구도 영어(한글 0)
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="en-US")
            page = ctx.new_page()
            try:
                page.goto(base + RUNNER_PATH + "?lang=en", wait_until="load", timeout=30000)
                page.wait_for_timeout(350)
                ro["en"] = page.evaluate(JS_RUNNER_OPENING)
                ro["enStart"] = page.locator("#startBtn").inner_text().strip()
            except Exception as e:
                ro_ok = False; failures.append("RUNNER opening en: could not observe (%s)" % short_err(str(e)))
            eno = ro.get("en") or {}
            if ro and not (eno.get("visible") and eno.get("title") == "Mint Runner" and eno.get("startText") == "Start" and eno.get("skipText") == "Skip" and eno.get("hangul") == 0 and ro.get("enStart") == "Start"):
                ro_ok = False; failures.append("RUNNER opening en: %s / start=%r" % (eno, ro.get("enStart")))
            page.close()
            ctx.close()
            detail["runner_opening"] = {"ok": ro_ok, **ro, "errors": [short_err(e) for e in ro_errs]}

            # 4j. 10 완벽한 원 그리기 smoke: start → ready, a machine circle
            #     scores ≥ 99 %, a 1.2 ellipse scores lower, a small circle
            #     (r 40) and a big one (r 470) are both scored (v1.1.0: size is
            #     no fail rule), a stroke into the dot fails with 'close' and a
            #     stroke released early fails with 'short' yet both still show
            #     a percentage (roundness × turn done), the result panel and
            #     the saved store follow, 다시
            #     그리기 returns to ready, and a real mouse drag round the dot
            #     on the canvas is scored.
            pc = {}
            pc_errs = []
            pc_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: pc_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: pc_errs.append(str(e)))
            try:
                page.goto(base + CIRCLE_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                pc["idle"] = page.evaluate(JS_CIRCLE)
                pc["startText"] = page.locator("#startBtn").inner_text().strip()
                page.locator("#startBtn").click()
                page.wait_for_function("() => window.__circle.state === 'ready'", timeout=CIRCLE_WAIT_MS)
                pc["perfect"] = page.evaluate("() => window.__circle.circle({r: 300})")
                pc["after"] = page.evaluate(JS_CIRCLE)
                pc["store"] = page.evaluate("() => localStorage.getItem('monomint.circle.v1')")
                pc["ellipse"] = page.evaluate("() => { window.__circle.ready(); return window.__circle.circle({r: 300, sx: 1.2}); }")
                pc["tiny"] = page.evaluate("() => { window.__circle.ready(); return window.__circle.circle({r: 40}); }")
                pc["huge"] = page.evaluate("() => { window.__circle.ready(); return window.__circle.circle({r: 470}); }")
                pc["close"] = page.evaluate("() => { window.__circle.ready(); window.__circle.stroke([[800, 500, 0], [650, 500, 50], [500, 500, 100]]); return {state: window.__circle.state, reason: window.__circle.reason, partial: window.__circle.partial}; }")
                pc["short"] = page.evaluate("() => { window.__circle.ready(); window.__circle.circle({r: 300, turns: 0.5}); return {state: window.__circle.state, reason: window.__circle.reason, partial: window.__circle.partial}; }")
                pc["failView"] = page.evaluate(JS_CIRCLE)
                page.wait_for_timeout(400)
                page.locator("#againBtn").click()
                pc["again"] = page.evaluate(JS_CIRCLE)
                # a real mouse drag: 1.1 turns round the dot at 30 % of the board
                box = page.locator("#paper").bounding_box()
                cx = box["x"] + box["width"] / 2
                cy = box["y"] + box["height"] / 2
                rad = box["width"] * 0.3
                steps = 72
                page.mouse.move(cx + rad, cy)
                page.mouse.down()
                for i in range(1, int(steps * 1.1) + 1):
                    a = 2 * math.pi * i / steps
                    page.mouse.move(cx + rad * math.cos(a), cy + rad * math.sin(a))
                page.mouse.up()
                page.wait_for_timeout(150)
                pc["drag"] = page.evaluate(JS_CIRCLE)
                page.evaluate("() => window.__circle.reset()")
            except Exception as e:
                failures.append("CIRCLE: could not observe (%s)" % short_err(str(e)))
                pc_ok = False

            def pc_fail(msg):
                failures.append("CIRCLE: " + msg)

            idle = pc.get("idle") or {}
            if pc and idle.get("state") != "idle":
                pc_fail("page did not start idle (state=%s)" % idle.get("state")); pc_ok = False
            if pc.get("startText") is not None and pc.get("startText") != "시작하기":
                pc_fail("start button reads %r, expected '시작하기'" % pc.get("startText")); pc_ok = False
            pf = pc.get("perfect")
            if pf is not None and not (pf.get("state") == "over" and pf.get("reason") == "done" and (pf.get("score") or 0) >= 99):
                pc_fail("a machine circle did not score 99 %% or more (%s)" % pf); pc_ok = False
            af = pc.get("after")
            if af is not None and not (af.get("panel") and (af.get("resultScore") or "").endswith("%") and af.get("turn") == 360):
                pc_fail("result panel after a circle is wrong (%s)" % af); pc_ok = False
            if "store" in pc:
                try:
                    rec = json.loads(pc["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int(rec.get("best", 0)) >= 990 and int(rec.get("plays", 0)) == 1 and int(rec.get("n90", 0)) == 1):
                    pc_fail("monomint.circle.v1 did not keep best/plays/n90 (%s)" % pc.get("store")); pc_ok = False
            el = pc.get("ellipse")
            if el is not None and pf is not None and not (el.get("reason") == "done" and (el.get("score") or 100) < (pf.get("score") or 0) - 5):
                pc_fail("a 1.2 ellipse did not score clearly lower (%s)" % el); pc_ok = False
            for key in ("tiny", "huge"):
                sz = pc.get(key)
                if sz is not None and not (sz.get("reason") == "done" and (sz.get("score") or 0) >= 95):
                    pc_fail("a %s machine circle was not scored ≥ 95 %% (%s)" % (key, sz)); pc_ok = False
            cl = pc.get("close")
            if cl is not None and cl.get("reason") != "close":
                pc_fail("a stroke into the dot did not fail with 'close' (%s)" % cl); pc_ok = False
            sh = pc.get("short")
            if sh is not None and not (sh.get("reason") == "short" and 40 <= (sh.get("partial") or 0) <= 50):
                pc_fail("a half loop released early did not fail with 'short' at 40-50 %% (%s)" % sh); pc_ok = False
            fvw = pc.get("failView")
            if fvw is not None and not (fvw.get("panel") and (fvw.get("resultScore") or "").endswith("%") and fvw.get("score") is None and fvw.get("plays") == 4):
                pc_fail("a failed try showed no panel or counted as a play (%s)" % fvw); pc_ok = False
            ag = pc.get("again")
            if ag is not None and not (ag.get("state") == "ready" and not ag.get("panel")):
                pc_fail("다시 그리기 did not return to ready (%s)" % ag); pc_ok = False
            dr = pc.get("drag")
            if dr is not None and not (dr.get("state") == "over" and dr.get("reason") == "done" and (dr.get("score") or 0) >= 90):
                pc_fail("a mouse drag round the dot was not scored (%s)" % dr); pc_ok = False
            if pc_errs:
                pc_fail("%d console/page error(s): %s" % (len(pc_errs), short_err(pc_errs[0]))); pc_ok = False
            page.close()
            ctx.close()

            detail["circle"] = {"ok": pc_ok, **pc, "errors": [short_err(e) for e in pc_errs]}

            # --- 4k. NO.11 초성 스피드 60초: 시작하기 runs the 3·2·1 count and
            #     the clock; the hook's answer() and a real keyboard typing the
            #     word both score without Enter; a pass costs 3 s and the combo;
            #     a wrong word + Enter changes nothing; the clock running out
            #     shows the result panel, saves the store, and 한 판 더 restarts.
            cs = {}
            cs_errs = []
            cs_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: cs_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: cs_errs.append(str(e)))
            try:
                page.goto(base + CHOSUNG_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                cs["idle"] = page.evaluate(JS_CHOSUNG)
                cs["startText"] = page.locator("#startBtn").inner_text().strip()
                # v1.2.0: 첫 진입 오프닝(전체 화면)을 재고, 실사용처럼 건너뛰기로 닫은 뒤 시작한다.
                cs["opening"] = page.evaluate(JS_CHOSUNG_OPENING)
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                cs["openingClosed"] = page.evaluate("() => ({open: window.ChosungOpening.isOpen(), locked: document.documentElement.classList.contains('cs-open-lock'), inert: document.querySelector('.app').hasAttribute('inert'), state: window.__chosung.state})")
                page.evaluate("() => window.__chosung.setSeed(7)")
                page.locator("#startBtn").click()
                cs["count"] = page.evaluate(JS_CHOSUNG)
                page.wait_for_function("() => window.__chosung.state === 'play'", timeout=CHOSUNG_WAIT_MS)
                cs["play"] = page.evaluate(JS_CHOSUNG)
                page.evaluate("() => window.__chosung.answer()")
                cs["hook"] = page.evaluate(JS_CHOSUNG)
                page.wait_for_timeout(450)
                word = page.evaluate("() => window.__chosung.word")
                page.locator("#answerIn").focus()
                page.keyboard.type(word, delay=30)
                page.wait_for_timeout(150)
                cs["typed"] = page.evaluate(JS_CHOSUNG)
                page.wait_for_timeout(450)
                cs["wrong"] = page.evaluate("() => window.__chosung.type('아무말대잔치', true)")
                cs["wrongView"] = page.evaluate(JS_CHOSUNG)
                cs["prePass"] = page.evaluate("() => window.__chosung.left")
                page.locator("#passBtn").click()
                cs["pass"] = page.evaluate(JS_CHOSUNG)
                page.evaluate("() => window.__chosung.tick(70000)")
                page.wait_for_timeout(300)
                cs["over"] = page.evaluate(JS_CHOSUNG)
                cs["store"] = page.evaluate("() => localStorage.getItem('monomint.chosung.v1')")
                page.wait_for_timeout(500)
                page.locator("#againBtn").click()
                cs["again"] = page.evaluate(JS_CHOSUNG)
                # 같은 세션에서 새로고침해도 오프닝은 다시 뜨지 않는다(진행 중인 판은 초기화).
                page.reload(wait_until="load")
                page.wait_for_timeout(300)
                cs["reloadOpening"] = page.evaluate("() => ({open: window.ChosungOpening.isOpen(), hidden: document.getElementById('opening').hidden, locked: document.documentElement.classList.contains('cs-open-lock')})")
                page.evaluate("() => window.__chosung.reset()")
            except Exception as e:
                failures.append("CHOSUNG: could not observe (%s)" % short_err(str(e)))
                cs_ok = False

            def cs_fail(msg):
                failures.append("CHOSUNG: " + msg)

            idle = cs.get("idle") or {}
            if cs and idle.get("state") != "idle":
                cs_fail("page did not start idle (state=%s)" % idle.get("state")); cs_ok = False
            if cs.get("startText") is not None and cs.get("startText") != "시작하기":
                cs_fail("start button reads %r, expected '시작하기'" % cs.get("startText")); cs_ok = False
            csop = cs.get("opening")
            if not csop or not csop.get("open") or csop.get("hidden") or csop.get("cards") != 8 or (csop.get("dust") or 0) < 12:
                cs_fail("opening: first visit did not show the opening (%s)" % csop)
                cs_ok = False
            else:
                if not csop.get("locked") or not csop.get("inert"):
                    cs_fail("opening: scroll lock / inert missing (%s)" % csop)
                    cs_ok = False
                if (csop.get("sw") or 0) > (csop.get("vw") or 0) + 1 or (csop.get("sh") or 0) > (csop.get("vh") or 0) + 1:
                    cs_fail("opening: overflows the viewport (%sx%s in %sx%s)" % (csop.get("sw"), csop.get("sh"), csop.get("vw"), csop.get("vh")))
                    cs_ok = False
                if min(csop.get("startH") or 0, csop.get("skipH") or 0, csop.get("skipW") or 0) < 44:
                    cs_fail("opening: tap target under 44px (start %s / skip %sx%s)" % (csop.get("startH"), csop.get("skipW"), csop.get("skipH")))
                    cs_ok = False
                if csop.get("title") != "초성 스피드 60초" or csop.get("startText") != "시작하기" or csop.get("skipText") != "건너뛰기" or csop.get("neverText") != "다시 안 보기":
                    cs_fail("opening: copy reads %r / %r / %r / %r" % (csop.get("title"), csop.get("startText"), csop.get("skipText"), csop.get("neverText")))
                    cs_ok = False
            csoc = cs.get("openingClosed") or {}
            if csoc.get("open") or csoc.get("locked") or csoc.get("inert"):
                cs_fail("opening: skip did not close the opening and release the lock (%s)" % csoc)
                cs_ok = False
            csro = cs.get("reloadOpening") or {}
            if csro.get("open") or not csro.get("hidden"):
                cs_fail("opening: it showed again in the same session after reload (%s)" % csro)
                cs_ok = False
            co = cs.get("count")
            if co is not None and co.get("state") != "count":
                cs_fail("시작하기 did not begin the 3-2-1 count (%s)" % co.get("state")); cs_ok = False
            pl = cs.get("play")
            if pl is not None and pl.get("bgm") is not True:
                cs_fail("bgm did not start with the round (%s)" % pl); cs_ok = False
            if pl is not None and not (pl.get("state") == "play" and pl.get("score") == 0 and pl.get("cho") and pl.get("tiles", 0) >= 2):
                cs_fail("play did not show a topic and 초성 tiles (%s)" % pl); cs_ok = False
            hk = cs.get("hook")
            if hk is not None and not (hk.get("score") == 1 and hk.get("combo") == 1 and hk.get("value") == ""):
                cs_fail("answer() did not score and clear the box (%s)" % hk); cs_ok = False
            ty = cs.get("typed")
            if ty is not None and not (ty.get("score") == 2 and ty.get("combo") == 2):
                cs_fail("typing the word on a keyboard did not score without Enter (%s)" % ty); cs_ok = False
            wv = cs.get("wrongView")
            if wv is not None and not (wv.get("score") == 2 and wv.get("state") == "play"):
                cs_fail("a wrong word + Enter changed the score or state (%s)" % wv); cs_ok = False
            ps = cs.get("pass")
            if ps is not None and cs.get("prePass") is not None and not (ps.get("passes") == 1 and ps.get("combo") == 0 and ps.get("left") <= cs["prePass"] - 2.9 and len(ps.get("missed") or []) == 1):
                cs_fail("pass did not cost 3 s, reset the combo and note the word (%s, before %s)" % (ps, cs.get("prePass"))); cs_ok = False
            ov = cs.get("over")
            if ov is not None and not (ov.get("state") == "over" and ov.get("panel") and ov.get("resultScore") and ov.get("plays") == 1 and ov.get("best") == 2):
                cs_fail("the clock running out did not show the result (%s)" % ov); cs_ok = False
            if "store" in cs:
                try:
                    rec = json.loads(cs["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int(rec.get("best", 0)) == 2 and int(rec.get("plays", 0)) == 1 and int(rec.get("total", 0)) == 2):
                    cs_fail("monomint.chosung.v1 did not keep best/plays/total (%s)" % cs.get("store")); cs_ok = False
            ag = cs.get("again")
            if ag is not None and not (ag.get("state") == "count" and not ag.get("panel") and ag.get("score") == 0):
                cs_fail("한 판 더 did not start a new round (%s)" % ag); cs_ok = False
            if cs_errs:
                cs_fail("%d console/page error(s): %s" % (len(cs_errs), short_err(cs_errs[0]))); cs_ok = False
            page.close()
            ctx.close()

            # 4k-en. v1.2.0 오프닝 영문: ?lang=en 첫 진입 오프닝은 영어 문구로 뜬다.
            cs_en = {}
            cs_en_errs = []
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="en-US")
            page = ctx.new_page()
            page.on("console", lambda m: cs_en_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: cs_en_errs.append(str(e)))
            try:
                page.goto(base + CHOSUNG_PATH + "?lang=en", wait_until="load", timeout=30000)
                page.wait_for_timeout(500)
                cs_en["opening"] = page.evaluate(JS_CHOSUNG_OPENING)
                cs_en["startText"] = page.locator("#startBtn").inner_text().strip()
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
            except Exception as e:
                failures.append("CHOSUNG en opening: could not observe (%s)" % short_err(str(e)))
                cs_ok = False
            eop = cs_en.get("opening") or {}
            if not eop.get("open") or eop.get("title") != "Chosung Speed 60" or eop.get("startText") != "Start" or eop.get("skipText") != "Skip":
                failures.append("CHOSUNG en opening: %s" % eop)
                cs_ok = False
            if cs_en.get("startText") != "Start":
                failures.append("CHOSUNG en: start button reads %r" % cs_en.get("startText"))
                cs_ok = False
            if cs_en_errs:
                failures.append("CHOSUNG en opening: %d console/page error(s): %s" % (len(cs_en_errs), short_err(cs_en_errs[0])))
                cs_ok = False
            page.close()
            ctx.close()

            # 4k-rm. v1.2.0 움직임 줄이기: 오프닝 자모 카드·빛살·빛가루 모션이 모두 멈춘다.
            cs_rm = {}
            cs_rm_errs = []
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            page.on("console", lambda m: cs_rm_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: cs_rm_errs.append(str(e)))
            try:
                page.goto(base + CHOSUNG_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                cs_rm["opening"] = page.evaluate(JS_CHOSUNG_OPENING)
                cs_rm["anim"] = page.evaluate("() => ({card: getComputedStyle(document.querySelector('.cs-card')).animationName, aurora: getComputedStyle(document.querySelector('.cs-open-aurora')).animationName, mote: getComputedStyle(document.querySelector('.cs-mote')).animationName})")
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
            except Exception as e:
                failures.append("CHOSUNG reduced-motion: could not observe (%s)" % short_err(str(e)))
                cs_ok = False
            rmop = cs_rm.get("opening") or {}
            rman = cs_rm.get("anim") or {}
            if not rmop.get("open") or rman.get("card") != "none" or rman.get("aurora") != "none" or rman.get("mote") != "none":
                failures.append("CHOSUNG reduced-motion: opening motion not stopped (%s / %s)" % (rmop, rman))
                cs_ok = False
            if cs_rm_errs:
                failures.append("CHOSUNG reduced-motion: %d console/page error(s): %s" % (len(cs_rm_errs), short_err(cs_rm_errs[0])))
                cs_ok = False
            page.close()
            ctx.close()

            # 4k-mute. v1.2.0 소리 가드: 손대기 전 AudioContext 0회,
            #          저장된 음소거(muted=true)면 시작·정답을 해도 AudioContext 0회.
            cs_mute = {}
            cs_mute_errs = []
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script(JS_AC_COUNT)
            page = ctx.new_page()
            page.on("console", lambda m: cs_mute_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: cs_mute_errs.append(str(e)))
            try:
                page.goto(base + CHOSUNG_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                cs_mute["beforeGesture"] = page.evaluate("() => window.__acCount")
                page.locator("#openSkip").click()
                page.wait_for_function("() => { const o = document.getElementById('opening'); return !!o && o.hidden; }", timeout=4000)
                page.evaluate("() => localStorage.setItem('monomint.chosung.v1', JSON.stringify({best:0, plays:0, total:0, muted:true}))")
                page.reload(wait_until="load")
                page.wait_for_timeout(300)
                cs_mute["mutedBefore"] = page.evaluate("() => window.__chosung.muted")
                page.locator("#startBtn").click()
                page.wait_for_function("() => window.__chosung.state === 'play'", timeout=CHOSUNG_WAIT_MS)
                page.evaluate("() => window.__chosung.answer()")
                page.wait_for_timeout(150)
                cs_mute["muted"] = page.evaluate("() => ({muted: window.__chosung.muted, ac: window.__acCount, bgm: window.__chosung.bgm})")
            except Exception as e:
                failures.append("CHOSUNG mute guard: could not observe (%s)" % short_err(str(e)))
                cs_ok = False
            if cs_mute.get("beforeGesture") != 0:
                failures.append("CHOSUNG audio: AudioContext was created before a user gesture (%s)" % cs_mute.get("beforeGesture"))
                cs_ok = False
            csmm = cs_mute.get("muted") or {}
            if cs_mute.get("mutedBefore") is not True or csmm.get("muted") is not True or csmm.get("ac") != 0 or csmm.get("bgm") is not False:
                failures.append("CHOSUNG muted: sound guard failed (%s / %s)" % (cs_mute.get("mutedBefore"), csmm))
                cs_ok = False
            if cs_mute_errs:
                failures.append("CHOSUNG mute guard: %d console/page error(s): %s" % (len(cs_mute_errs), short_err(cs_mute_errs[0])))
                cs_ok = False
            cs["mute"] = cs_mute
            cs["en"] = cs_en
            cs["rm"] = cs_rm
            page.close()
            ctx.close()

            detail["chosung"] = {"ok": cs_ok, **cs, "errors": [short_err(e) for e in cs_errs]}

            # --- 4l. NO.12 다른 색 찾기: 시작하기 runs the 3·2·1 count and the
            #     clock; a real click on the odd tile moves to a bigger board;
            #     a real click on another tile costs 3 s and keeps the board;
            #     the board stays square; the clock running out outlines the
            #     odd tile, shows the result, saves, and 한 판 더 restarts.
            oc = {}
            oc_errs = []
            oc_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: oc_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: oc_errs.append(str(e)))
            try:
                page.goto(base + ODD_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                oc["idle"] = page.evaluate(JS_ODD)
                oc["startText"] = page.locator("#startBtn").inner_text().strip()
                page.evaluate("() => window.__oddcolor.setSeed(12)")
                page.locator("#startBtn").click()
                oc["count"] = page.evaluate(JS_ODD)
                page.wait_for_function("() => window.__oddcolor.state === 'play'", timeout=ODD_WAIT_MS)
                oc["play"] = page.evaluate(JS_ODD)
                odd = page.evaluate("() => window.__oddcolor.odd")
                page.locator('#board .tile[data-i="%d"]' % odd).click()
                page.wait_for_timeout(250)
                oc["found"] = page.evaluate(JS_ODD)
                for _ in range(3):
                    page.evaluate("() => window.__oddcolor.hit()")
                oc["hooked"] = page.evaluate(JS_ODD)
                page.wait_for_timeout(250)
                odd = page.evaluate("() => window.__oddcolor.odd")
                other = 0 if odd != 0 else 1
                oc["preMiss"] = page.evaluate("() => window.__oddcolor.left")
                page.locator('#board .tile[data-i="%d"]' % other).click()
                oc["miss"] = page.evaluate(JS_ODD)
                page.evaluate("() => window.__oddcolor.tick(70000)")
                page.wait_for_timeout(300)
                oc["over"] = page.evaluate(JS_ODD)
                oc["store"] = page.evaluate("() => localStorage.getItem('monomint.oddcolor.v1')")
                page.wait_for_timeout(500)
                page.locator("#againBtn").click()
                oc["again"] = page.evaluate(JS_ODD)
                page.evaluate("() => window.__oddcolor.reset()")
            except Exception as e:
                failures.append("ODD: could not observe (%s)" % short_err(str(e)))
                oc_ok = False

            def oc_fail(msg):
                failures.append("ODD: " + msg)

            idle = oc.get("idle") or {}
            if oc and idle.get("state") != "idle":
                oc_fail("page did not start idle (state=%s)" % idle.get("state")); oc_ok = False
            if oc.get("startText") is not None and oc.get("startText") != "시작하기":
                oc_fail("start button reads %r, expected '시작하기'" % oc.get("startText")); oc_ok = False
            co = oc.get("count")
            if co is not None and co.get("state") != "count":
                oc_fail("시작하기 did not begin the 3-2-1 count (%s)" % co.get("state")); oc_ok = False
            pl = oc.get("play")
            if pl is not None and not (pl.get("state") == "play" and pl.get("n") == 2 and pl.get("tiles") == 4 and pl.get("boardW", 0) > 200 and abs(pl.get("boardW", 0) - pl.get("boardH", 0)) <= 2):
                oc_fail("level 1 is not a square 2x2 board (%s)" % pl); oc_ok = False
            fd = oc.get("found")
            if fd is not None and not (fd.get("score") == 1 and fd.get("level") == 2 and fd.get("n") == 3 and fd.get("tiles") == 9):
                oc_fail("a click on the odd tile did not move to a 3x3 board (%s)" % fd); oc_ok = False
            hk = oc.get("hooked")
            if hk is not None and not (hk.get("score") == 4 and hk.get("n") == 4 and hk.get("tiles") == 16 and hk.get("gap", 99) < 22):
                oc_fail("boards did not grow and tighten after 4 finds (%s)" % hk); oc_ok = False
            ms = oc.get("miss")
            if ms is not None and oc.get("preMiss") is not None and not (ms.get("mistakes") == 1 and ms.get("score") == 4 and ms.get("left") <= oc["preMiss"] - 2.9 and ms.get("state") == "play"):
                oc_fail("a wrong tile did not cost 3 s and keep the board (%s, before %s)" % (ms, oc.get("preMiss"))); oc_ok = False
            ov = oc.get("over")
            if ov is not None and not (ov.get("state") == "over" and ov.get("panel") and ov.get("reveal") and ov.get("plays") == 1 and ov.get("best") == 4):
                oc_fail("the clock running out did not show the result and the odd tile (%s)" % ov); oc_ok = False
            if "store" in oc:
                try:
                    rec = json.loads(oc["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int(rec.get("best", 0)) == 4 and int(rec.get("plays", 0)) == 1 and int(rec.get("total", 0)) == 4):
                    oc_fail("monomint.oddcolor.v1 did not keep best/plays/total (%s)" % oc.get("store")); oc_ok = False
            ag = oc.get("again")
            if ag is not None and not (ag.get("state") == "count" and not ag.get("panel") and ag.get("score") == 0 and ag.get("n") == 2):
                oc_fail("한 판 더 did not start a new round (%s)" % ag); oc_ok = False
            if oc_errs:
                oc_fail("%d console/page error(s): %s" % (len(oc_errs), short_err(oc_errs[0]))); oc_ok = False
            page.close()
            ctx.close()

            detail["odd"] = {"ok": oc_ok, **oc, "errors": [short_err(e) for e in oc_errs]}

            # --- 4m. NO.13 퍼펙트 타워: 시작하기 starts sliding at once; a real
            #     click on the canvas drops the slab (one floor); three perfect
            #     drops keep (or widen) the width; an off-line drop is cut;
            #     a drop with nothing under it ends the round, shows the
            #     result, saves, and 한 판 더 restarts. The canvas keeps 3:4.
            pt = {}
            pt_errs = []
            pt_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: pt_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: pt_errs.append(str(e)))
            try:
                page.goto(base + TOWER_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                pt["opening"] = page.evaluate(JS_TOWER_OPENING)
                if page.locator("#opSkip").is_visible():
                    page.locator("#opSkip").click()
                    page.wait_for_timeout(250)
                pt["openingSkipped"] = page.evaluate(JS_TOWER_OPENING)
                pt["idle"] = page.evaluate(JS_TOWER)
                pt["startText"] = page.locator("#startBtn").inner_text().strip()
                page.evaluate("() => window.__tower.setSeed(13)")
                page.locator("#startBtn").click()
                pt["play"] = page.evaluate(JS_TOWER)
                page.locator("#tower").click()
                page.wait_for_timeout(200)
                pt["clicked"] = page.evaluate(JS_TOWER)
                for _ in range(3):
                    page.evaluate("() => window.__tower.perfect()")
                pt["perfect"] = page.evaluate(JS_TOWER)
                page.evaluate("() => window.__tower.dropAt(40)")
                pt["cut"] = page.evaluate(JS_TOWER)
                page.evaluate("() => window.__tower.dropAt(999)")
                page.wait_for_timeout(300)
                pt["over"] = page.evaluate(JS_TOWER)
                pt["store"] = page.evaluate("() => localStorage.getItem('monomint.tower.v1')")
                page.wait_for_timeout(500)
                page.locator("#againBtn").click()
                pt["again"] = page.evaluate(JS_TOWER)
                page.evaluate("() => window.__tower.reset()")
            except Exception as e:
                failures.append("TOWER: could not observe (%s)" % short_err(str(e)))
                pt_ok = False

            def pt_fail(msg):
                failures.append("TOWER: " + msg)

            idle = pt.get("idle") or {}
            op = pt.get("opening") or {}
            if pt and not (op.get("api") and op.get("visible") and op.get("w") == 390 and op.get("h") == 844):
                pt_fail("first entry did not show the full-screen opening (%s)" % op); pt_ok = False
            if pt and op and not (op.get("slabs", 0) >= 8 and op.get("dust", 0) > 0 and op.get("clouds", 0) > 0 and op.get("startH", 0) >= 44 and op.get("locked")):
                pt_fail("opening scene or scroll lock missing (%s)" % op); pt_ok = False
            ops = pt.get("openingSkipped") or {}
            if pt and ops and (ops.get("visible") or ops.get("locked")):
                pt_fail("skip did not close the opening and unlock scroll (%s)" % ops); pt_ok = False
            if pt and idle.get("state") != "idle":
                pt_fail("page did not start idle (state=%s)" % idle.get("state")); pt_ok = False
            if pt and not (idle.get("canvasW", 0) > 200 and abs(idle.get("canvasW", 0) * 4 - idle.get("canvasH", 0) * 3) <= 12 and idle.get("backing", 0) >= idle.get("canvasW", 0)):
                pt_fail("the canvas is not a sharp 3:4 stage (%s)" % idle); pt_ok = False
            if pt.get("startText") is not None and pt.get("startText") != "시작하기":
                pt_fail("start button reads %r, expected '시작하기'" % pt.get("startText")); pt_ok = False
            pl = pt.get("play")
            if pl is not None and not (pl.get("state") == "play" and pl.get("floors") == 0 and pl.get("width") == 180):
                pt_fail("시작하기 did not start a fresh tower (%s)" % pl); pt_ok = False
            ck = pt.get("clicked")
            if ck is not None and not (ck.get("state") == "play" and ck.get("floors") == 1 and 0 < ck.get("topW", 0) <= 180):
                pt_fail("a real click on the stage did not drop one slab (%s)" % ck); pt_ok = False
            pf = pt.get("perfect")
            if pf is not None and ck is not None and not (pf.get("floors") == 4 and pf.get("perfects") >= 3 and pf.get("combo") >= 3 and pf.get("topW", 0) >= ck.get("topW", 999)):
                pt_fail("three perfect drops lost width (%s, before %s)" % (pf, ck)); pt_ok = False
            cu = pt.get("cut")
            if cu is not None and pf is not None and not (cu.get("floors") == 5 and abs(cu.get("topW", 0) - (pf.get("topW", 0) - 40)) < 0.01 and cu.get("combo") == 0):
                pt_fail("an off-line drop was not cut by its overhang (%s, before %s)" % (cu, pf)); pt_ok = False
            ov = pt.get("over")
            if ov is not None and not (ov.get("state") == "over" and ov.get("panel") and ov.get("plays") == 1 and ov.get("best") == 5 and ov.get("resultScore") == "5층"):
                pt_fail("a drop with nothing under it did not end and show the result (%s)" % ov); pt_ok = False
            if "store" in pt:
                try:
                    rec = json.loads(pt["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int(rec.get("best", 0)) == 5 and int(rec.get("plays", 0)) == 1 and int(rec.get("perfects", 0)) >= 3):
                    pt_fail("monomint.tower.v1 did not keep best/plays/perfects (%s)" % pt.get("store")); pt_ok = False
            ag = pt.get("again")
            if ag is not None and not (ag.get("state") == "play" and not ag.get("panel") and ag.get("floors") == 0):
                pt_fail("한 판 더 did not start a new round (%s)" % ag); pt_ok = False
            if pt_errs:
                pt_fail("%d console/page error(s): %s" % (len(pt_errs), short_err(pt_errs[0]))); pt_ok = False
            page.close()
            ctx.close()

            # 4m2. NO.13 첫 진입 오프닝: 「다시 안 보기」+「시작하기」는 바로 판을 열고 새 키에
            #      기억, 다시 열면 오프닝을 건너뛴다. reduced-motion이면 루프를 돌리지 않는다.
            pt2 = {}
            pt2_errs = []
            pt2_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: pt2_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: pt2_errs.append(str(e)))
            try:
                page.goto(base + TOWER_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(350)
                pt2["open"] = page.evaluate(JS_TOWER_OPENING)
                page.locator("#opNever").check()
                page.locator("#opStart").click()
                page.wait_for_timeout(300)
                pt2["started"] = page.evaluate(JS_TOWER_OPENING)
                pt2["state"] = page.evaluate("() => window.__tower.state")
                page.reload(wait_until="load")
                page.wait_for_timeout(350)
                pt2["reload"] = page.evaluate(JS_TOWER_OPENING)
            except Exception as e:
                failures.append("TOWER opening: could not observe (%s)" % short_err(str(e)))
                pt2_ok = False
            opn = pt2.get("open") or {}
            if pt2 and not (opn.get("visible") and opn.get("seen") is None):
                pt2_ok = False; failures.append("TOWER opening: not shown on a fresh visit (%s)" % opn)
            st = pt2.get("started") or {}
            if pt2 and not (st.get("visible") is False and st.get("locked") is False and st.get("seen") == "0" and pt2.get("state") == "play"):
                pt2_ok = False; failures.append("TOWER opening: 시작하기 did not start the round or remember 다시 안 보기 (%s, state=%s)" % (st, pt2.get("state")))
            rl = pt2.get("reload") or {}
            if pt2 and rl.get("visible"):
                pt2_ok = False; failures.append("TOWER opening: 다시 안 보기 did not hide the opening after reload (%s)" % rl)
            if pt2_errs:
                pt2_ok = False; failures.append("TOWER opening: %d console/page error(s): %s" % (len(pt2_errs), short_err(pt2_errs[0])))
            page.close()
            ctx.close()

            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            try:
                page.goto(base + TOWER_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(350)
                pt2["reduced"] = page.evaluate(JS_TOWER_OPENING)
            except Exception as e:
                pt2_ok = False; failures.append("TOWER opening reduced: could not observe (%s)" % short_err(str(e)))
            rd = pt2.get("reduced") or {}
            if pt2 and rd and not (rd.get("visible") and rd.get("reduced") and rd.get("alive") is False):
                pt2_ok = False; failures.append("TOWER opening: reduced-motion still animates the opening (%s)" % rd)
            page.close()
            ctx.close()
            detail["tower_opening"] = {"ok": pt2_ok, **pt2, "errors": [short_err(e) for e in pt2_errs]}

            detail["tower"] = {"ok": pt_ok, **pt, "errors": [short_err(e) for e in pt_errs]}

            # --- 4n. NO.14 딱 맞는 순간: 시작 opens the play screen with a
            #     zone on the ring; a real click on the tap area is judged;
            #     PERFECT/GOOD/MISS follow the zone edges (inclusive) and the
            #     combo multiplier; pause stops the clock; three MISSes end the
            #     round, show the result, save; 60 s ends a round on time;
            #     다시 하기 restarts.
            mo = {}
            mo_errs = []
            mo_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: mo_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: mo_errs.append(str(e)))
            try:
                page.goto(base + MOMENT_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                mo["opening"] = page.evaluate(JS_MOMENT_OPENING)
                if page.locator("#opSkip").is_visible():
                    page.locator("#opSkip").click()
                    page.wait_for_timeout(250)
                mo["openingSkipped"] = page.evaluate(JS_MOMENT_OPENING)
                mo["idle"] = page.evaluate(JS_MOMENT)
                mo["startText"] = page.locator("#startBtn").inner_text().strip()
                page.evaluate("() => window.__moment.setSeed(14)")
                page.locator("#startBtn").click()
                mo["play"] = page.evaluate(JS_MOMENT)
                page.locator(".tapzone").click()
                page.wait_for_timeout(150)
                mo["clicked"] = page.evaluate(JS_MOMENT)
                mo["edges"] = page.evaluate("""() => {
                  const m = window.__moment, g = m.good, p = m.perfect, out = [];
                  out.push(m.judge(p, g, p), m.judge(p + 0.01, g, p), m.judge(-g, g, p), m.judge(g + 0.01, g, p));
                  return out;
                }""")
                page.evaluate("() => window.__moment.reset()")
                page.locator("#startBtn").click()
                for _ in range(5):
                    page.evaluate("() => window.__moment.perfectTap()")
                mo["five"] = page.evaluate(JS_MOMENT)
                page.evaluate("() => window.__moment.tapAt(window.__moment.good - 0.5)")
                mo["good"] = page.evaluate(JS_MOMENT)
                page.locator("#pauseBtn").click()
                mo["paused0"] = page.evaluate(JS_MOMENT)
                page.evaluate("() => window.__moment.tick(5000)")
                page.wait_for_timeout(300)
                mo["paused"] = page.evaluate(JS_MOMENT)
                page.locator("#resumeBtn").click()
                for _ in range(3):
                    page.evaluate("() => window.__moment.tapAt(90)")
                page.wait_for_timeout(200)
                mo["over"] = page.evaluate(JS_MOMENT)
                mo["store"] = page.evaluate("() => localStorage.getItem('monomint.moment.v1')")
                page.wait_for_timeout(500)
                page.locator("#againBtn").click()
                mo["again"] = page.evaluate(JS_MOMENT)
                page.evaluate("() => window.__moment.tick(61000)")
                mo["timeup"] = page.evaluate(JS_MOMENT)
                page.evaluate("() => window.__moment.reset()")
            except Exception as e:
                failures.append("MOMENT: could not observe (%s)" % short_err(str(e)))
                mo_ok = False

            def mo_fail(msg):
                failures.append("MOMENT: " + msg)

            idle = mo.get("idle") or {}
            op = mo.get("opening") or {}
            if mo and not (op.get("api") and op.get("visible") and op.get("w") == 390 and op.get("h") == 844 and op.get("alive")):
                mo_fail("first entry did not show the full-screen opening (%s)" % op); mo_ok = False
            if mo and op and not (op.get("ticks", 0) >= 60 and op.get("dust", 0) > 0 and op.get("stars", 0) > 0 and op.get("startH", 0) >= 44 and op.get("skipH", 0) >= 44 and op.get("locked")):
                mo_fail("opening dial, tap targets or scroll lock missing (%s)" % op); mo_ok = False
            ops = mo.get("openingSkipped") or {}
            if mo and ops and (ops.get("visible") or ops.get("locked")):
                mo_fail("skip did not close the opening and unlock scroll (%s)" % ops); mo_ok = False
            if mo and not (idle.get("state") == "idle" and idle.get("start") and not idle.get("play")):
                mo_fail("page did not start idle on the start screen (%s)" % idle); mo_ok = False
            if mo.get("startText") is not None and mo.get("startText") != "시작":
                mo_fail("start button reads %r, expected '시작'" % mo.get("startText")); mo_ok = False
            pl = mo.get("play")
            if pl is not None and not (pl.get("state") == "play" and pl.get("play") and not pl.get("start")
                                       and pl.get("hearts") == 3 and pl.get("score") == 0
                                       and pl.get("zoneD", "").startswith("M") and pl.get("ringW", 0) >= 200
                                       and abs(pl.get("ringW", 0) - pl.get("ringH", 0)) <= 2):
                mo_fail("시작 did not open a fresh round with a zone on the ring (%s)" % pl); mo_ok = False
            ck = mo.get("clicked")
            if ck is not None and not (ck.get("state") == "play" and (ck.get("hits", 0) + ck.get("misses", 0)) == 1):
                mo_fail("a real click on the tap area was not judged once (%s)" % ck); mo_ok = False
            if mo.get("edges") is not None and mo.get("edges") != ["perfect", "good", "good", "miss"]:
                mo_fail("zone edges judged wrong (%s)" % mo.get("edges")); mo_ok = False
            fv = mo.get("five")
            if fv is not None and not (fv.get("perfects") == 5 and fv.get("combo") == 5 and fv.get("score") == 660
                                       and fv.get("speed") == 180 and abs(fv.get("good", 0) - 20) < 1e-6):
                mo_fail("five PERFECTs did not score 4x120+180 and speed/narrow the zone (%s)" % fv); mo_ok = False
            gd = mo.get("good")
            if gd is not None and not (gd.get("goods") == 1 and gd.get("score") == 735 and gd.get("combo") == 6):
                mo_fail("a tap just inside the green was not a x1.5 GOOD (%s)" % gd); mo_ok = False
            pz = mo.get("paused")
            p0 = mo.get("paused0") or {}
            if pz is not None and not (pz.get("state") == "paused" and pz.get("pause")
                                       and pz.get("timeLeft") == p0.get("timeLeft") and 0 < pz.get("timeLeft", 0) < 60000):
                mo_fail("pause did not stop the clock (%s)" % pz); mo_ok = False
            ov = mo.get("over")
            if ov is not None and not (ov.get("state") == "over" and ov.get("panel") and not ov.get("play")
                                       and ov.get("hearts") == 0 and ov.get("endCause") == "hearts"
                                       and ov.get("plays") == 1 and ov.get("best") == 735 and ov.get("resultScore") == "735"):
                mo_fail("three MISSes did not end the round and show the result (%s)" % ov); mo_ok = False
            if "store" in mo:
                try:
                    rec = json.loads(mo["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int(rec.get("best", 0)) == 735 and int(rec.get("plays", 0)) == 1 and int(rec.get("perfects", 0)) == 5):
                    mo_fail("monomint.moment.v1 did not keep best/plays/perfects (%s)" % mo["store"]); mo_ok = False
            ag = mo.get("again")
            if ag is not None and not (ag.get("state") == "play" and ag.get("play") and not ag.get("panel") and ag.get("score") == 0 and ag.get("hearts") == 3):
                mo_fail("다시 하기 did not start a new round (%s)" % ag); mo_ok = False
            tu = mo.get("timeup")
            if tu is not None and not (tu.get("state") == "over" and tu.get("endCause") == "time" and tu.get("timeLeft") == 0 and tu.get("panel")):
                mo_fail("60 seconds did not end the round on time (%s)" % tu); mo_ok = False
            if mo_errs:
                mo_fail("%d console/page error(s): %s" % (len(mo_errs), short_err(mo_errs[0]))); mo_ok = False
            page.close()
            ctx.close()

            detail["moment"] = {"ok": mo_ok, **mo, "errors": [short_err(e) for e in mo_errs]}

            # --- 4n2. NO.14 첫 진입 오프닝 기억 + 오디오 가드·BGM: 「다시 안 보기」+「시작하기」는
            #     바로 판을 열고 새 키에 기억한다. 사용자 제스처 전과 음소거 상태에선
            #     AudioContext를 만들지 않고, 판이 도는 동안 BGM 루프가 돌며 일시정지·결과에서
            #     멈춘다. reduced-motion이면 루프를 돌리지 않는다.
            mo2 = {}
            mo2_errs = []
            mo2_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: mo2_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: mo2_errs.append(str(e)))
            try:
                page.goto(base + MOMENT_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(450)
                mo2["open"] = page.evaluate(JS_MOMENT_OPENING)
                mo2["gesture0"] = page.evaluate("() => window.MomentAudio.getState()")
                page.locator("#opNever").check()
                page.locator("#opStart").click()
                page.wait_for_timeout(400)
                mo2["started"] = page.evaluate(JS_MOMENT_OPENING)
                page.evaluate("() => window.__moment.setSeed(14)")
                for _ in range(3):
                    page.evaluate("() => window.__moment.perfectTap()")
                page.wait_for_timeout(150)
                mo2["fever"] = page.evaluate("() => ({a: window.MomentAudio.getState(), fever: window.__moment.fever})")
                page.locator("#pauseBtn").click()
                page.wait_for_timeout(150)
                mo2["paused"] = page.evaluate("() => ({a: window.MomentAudio.getState(), s: window.__moment.state})")
                page.locator("#resumeBtn").click()
                page.wait_for_timeout(250)
                mo2["resumed"] = page.evaluate("() => ({a: window.MomentAudio.getState(), s: window.__moment.state})")
                for _ in range(3):
                    page.evaluate("() => window.__moment.tapAt(90)")
                page.wait_for_timeout(250)
                mo2["over"] = page.evaluate("() => ({a: window.MomentAudio.getState(), s: window.__moment.state})")
                page.wait_for_timeout(500)
                page.locator("#againBtn").click()
                page.wait_for_timeout(300)
                mo2["again"] = page.evaluate("() => ({a: window.MomentAudio.getState(), s: window.__moment.state})")
                page.reload(wait_until="load")
                page.wait_for_timeout(350)
                mo2["reload"] = page.evaluate(JS_MOMENT_OPENING)
            except Exception as e:
                failures.append("MOMENT opening: could not observe (%s)" % short_err(str(e)))
                mo2_ok = False
            op2 = mo2.get("open") or {}
            if mo2 and not (op2.get("visible") and op2.get("seen") is None):
                mo2_ok = False; failures.append("MOMENT opening: not shown on a fresh visit (%s)" % op2)
            g0 = mo2.get("gesture0") or {}
            if mo2 and not (g0.get("hasCtx") is False and g0.get("bgm") is False):
                mo2_ok = False; failures.append("MOMENT audio: an AudioContext existed before any user gesture (%s)" % g0)
            stt = mo2.get("started") or {}
            sa = stt.get("audio") or {}
            if mo2 and not (stt.get("visible") is False and stt.get("locked") is False and stt.get("seen") == "0" and stt.get("state") == "play"):
                mo2_ok = False; failures.append("MOMENT opening: 시작하기 did not start the round or remember 다시 안 보기 (%s)" % stt)
            if mo2 and not (sa.get("hasCtx") and sa.get("bgm") and sa.get("timer") and sa.get("ctxState") == "running"):
                mo2_ok = False; failures.append("MOMENT audio: the 시작하기 click did not start the BGM loop (%s)" % sa)
            fv2 = mo2.get("fever") or {}
            if mo2 and not (fv2.get("fever") is True and (fv2.get("a") or {}).get("fever") is True):
                mo2_ok = False; failures.append("MOMENT audio: three PERFECTs did not lift the BGM into FEVER (%s)" % fv2)
            pz2 = mo2.get("paused") or {}
            if mo2 and not (pz2.get("s") == "paused" and (pz2.get("a") or {}).get("bgm") is False and (pz2.get("a") or {}).get("timer") is False):
                mo2_ok = False; failures.append("MOMENT audio: pause did not stop the BGM loop (%s)" % pz2)
            rs2 = mo2.get("resumed") or {}
            if mo2 and not (rs2.get("s") == "play" and (rs2.get("a") or {}).get("bgm") is True and (rs2.get("a") or {}).get("timer") is True):
                mo2_ok = False; failures.append("MOMENT audio: 계속하기 did not resume the BGM loop (%s)" % rs2)
            ov2 = mo2.get("over") or {}
            if mo2 and not (ov2.get("s") == "over" and (ov2.get("a") or {}).get("bgm") is False):
                mo2_ok = False; failures.append("MOMENT audio: the BGM loop kept playing on the result (%s)" % ov2)
            ag2 = mo2.get("again") or {}
            if mo2 and not (ag2.get("s") == "play" and (ag2.get("a") or {}).get("bgm") is True and (ag2.get("a") or {}).get("timer") is True):
                mo2_ok = False; failures.append("MOMENT audio: 다시 하기 did not restart the BGM loop (%s)" % ag2)
            rl2 = mo2.get("reload") or {}
            if mo2 and rl2.get("visible"):
                mo2_ok = False; failures.append("MOMENT opening: 다시 안 보기 did not hide the opening after reload (%s)" % rl2)
            if mo2_errs:
                mo2_ok = False; failures.append("MOMENT opening: %d console/page error(s): %s" % (len(mo2_errs), short_err(mo2_errs[0])))
            page.close()
            ctx.close()

            # reduced motion: one still frame of the opening
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            try:
                page.goto(base + MOMENT_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                mo2["reduced"] = page.evaluate(JS_MOMENT_OPENING)
            except Exception as e:
                mo2_ok = False; failures.append("MOMENT opening reduced: could not observe (%s)" % short_err(str(e)))
            rd2 = mo2.get("reduced") or {}
            if mo2 and rd2 and not (rd2.get("visible") and rd2.get("reduced") and rd2.get("alive") is False):
                mo2_ok = False; failures.append("MOMENT opening: reduced-motion still animates the opening (%s)" % rd2)
            page.close()
            ctx.close()

            # muted from the start: no AudioContext until the sound button is pressed
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script("try { localStorage.setItem('monomint.moment.v1', JSON.stringify({best: 0, plays: 0, perfects: 0, muted: true})); } catch (e) {}")
            page = ctx.new_page()
            mo2_ms_errs = []
            page.on("console", lambda m: mo2_ms_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: mo2_ms_errs.append(str(e)))
            try:
                page.goto(base + MOMENT_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                page.locator("#opStart").click()
                page.wait_for_timeout(350)
                mo2["mutedStart"] = page.evaluate("() => ({a: window.MomentAudio.getState(), s: window.__moment.state})")
                page.locator("#pauseBtn").click()
                page.wait_for_timeout(80)
                page.locator("#quitBtn").click()
                page.wait_for_timeout(250)
                page.reload(wait_until="load")
                page.wait_for_timeout(400)
                page.locator("#soundBtn").click()
                page.wait_for_timeout(250)
                mo2["unmuted"] = page.evaluate("() => window.MomentAudio.getState()")
            except Exception as e:
                mo2_ok = False; failures.append("MOMENT audio muted: could not observe (%s)" % short_err(str(e)))
            ms = mo2.get("mutedStart") or {}
            if mo2 and not (ms.get("s") == "play" and (ms.get("a") or {}).get("muted") is True and (ms.get("a") or {}).get("hasCtx") is False):
                mo2_ok = False; failures.append("MOMENT audio: a muted start built an AudioContext (%s)" % ms)
            um = mo2.get("unmuted") or {}
            if mo2 and not (um.get("muted") is False and um.get("hasCtx") is True and um.get("ctxState") == "running"):
                mo2_ok = False; failures.append("MOMENT audio: the sound button did not build a running context (%s)" % um)
            if mo2_ms_errs:
                mo2_ok = False; failures.append("MOMENT audio muted: %d console/page error(s): %s" % (len(mo2_ms_errs), short_err(mo2_ms_errs[0])))
            page.close()
            ctx.close()
            detail["moment_opening"] = {"ok": mo2_ok, **mo2, "errors": [short_err(e) for e in mo2_errs]}

            # --- 4o. NO.15 삼국 대행진: the start screen shows the 110-unit
            #     roster and a 5-slot team; 출진! opens a battle with five
            #     deploy buttons; a real click on a deploy button spends food
            #     and puts a unit on the field; pause stops the clock; a won
            #     battle shows the result with stars and saves them.
            sg = {}
            sg_errs = []
            sg_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: sg_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: sg_errs.append(str(e)))
            try:
                page.goto(base + SAMGUK_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                sg["idle"] = page.evaluate(JS_SAMGUK)
                sg["startText"] = page.locator("#startBtn").inner_text().strip()
                page.evaluate("() => window.__samguk.setSeed(15)")
                page.locator("#startBtn").click()
                page.wait_for_timeout(200)
                # v1.29.0: the first time a place is played, a short story card comes first; a real click goes on
                sg["story"] = page.locator("#storyOv").is_visible()
                if sg["story"]:
                    page.locator("#storyBtn").click()
                    page.wait_for_timeout(200)
                # v1.5.0: the first battle opens a one-time guide; a real click closes it
                sg["coach"] = page.evaluate("() => window.__samguk.state().coach")
                page.locator("#coachBtn").click()
                page.wait_for_timeout(100)
                sg["play"] = page.evaluate(JS_SAMGUK)
                # give stays under the level-1 food cap (450); the 4th slot of
                # the default team is the spear soldier (cost 50), which the
                # cap always allows (관우 520 needs farm level 2 first). The first
                # soldiers of a battle are the free vanguard, so no food is spent.
                page.evaluate("() => window.__samguk.give(300)")
                sg["before"] = page.evaluate(JS_SAMGUK)
                page.locator("#deployRow .d-btn").nth(3).click()
                page.wait_for_timeout(100)
                sg["deployed"] = page.evaluate(JS_SAMGUK)
                page.locator("#pauseBtn").click()
                sg["paused0"] = page.evaluate(JS_SAMGUK)
                page.evaluate("() => window.__samguk.tick(5000)")
                page.wait_for_timeout(300)
                sg["paused"] = page.evaluate(JS_SAMGUK)
                page.locator("#resumeBtn").click()
                page.evaluate("() => window.__samguk.tick(3000)")
                sg["moved"] = page.evaluate(JS_SAMGUK)
                # v1.4.0 lead special: fill the gauge, then a real click on the button fires it once
                page.evaluate("() => window.__samguk.fill()")
                page.locator("#spBtn").click()
                sg["special"] = page.evaluate(JS_SAMGUK)
                page.evaluate("() => window.__samguk.winNow()")
                page.wait_for_timeout(300)
                sg["won"] = page.evaluate(JS_SAMGUK)
                sg["store"] = page.evaluate("() => localStorage.getItem('monomint.samguk.v1')")
                page.evaluate("() => window.__samguk.reset()")
                page.evaluate("() => window.__samguk.roster()")
                page.wait_for_timeout(200)
                sg["roster"] = page.evaluate(JS_SAMGUK)
                # v1.1.0 장수 모집: a fresh record has 1,000 coins and six starters;
                # a real click on the ten-pull spends 900 and shows ten cards.
                page.evaluate("() => window.__samguk.reset()")
                page.locator("#gachaBtn").click()
                page.wait_for_timeout(100)
                page.locator("#pull10").click()
                # v1.10.0: the gacha machine rolls first; a tap on it skips to the cards.
                page.wait_for_timeout(200)
                page.locator("#gReveal").click()
                page.wait_for_timeout(900)
                sg["gacha"] = page.evaluate(JS_SAMGUK)
                # today's missions can include recruiting; the ten-pull may finish one and pay its coins (40 each, 80 for all)
                sg["gachaDm"] = page.evaluate("() => window.__samguk.state().dm")
                page.evaluate("() => window.__samguk.reset()")
            except Exception as e:
                failures.append("SAMGUK: could not observe (%s)" % short_err(str(e)))
                sg_ok = False

            def sg_fail(msg):
                failures.append("SAMGUK: " + msg)

            idle = sg.get("idle") or {}
            if sg and not (idle.get("screen") == "start" and idle.get("start") and not idle.get("play")
                           and idle.get("units") == 110 and len(idle.get("team") or []) == 6):
                sg_fail("page did not start on the start screen with 110 units and a 6-slot team (%s)" % idle); sg_ok = False
            if sg.get("startText") is not None and sg.get("startText") != "출진!":
                sg_fail("start button reads %r, expected '출진!'" % sg.get("startText")); sg_ok = False
            if "coach" in sg and sg.get("coach") is not True:
                sg_fail("the first battle did not open the one-time guide (#coachOv)"); sg_ok = False
            pl = sg.get("play")
            if pl is not None and not (pl.get("screen") == "play" and pl.get("play") and not pl.get("start")
                                       and pl.get("deployBtns") == 6 and (pl.get("battle") or {}).get("over") is False
                                       and pl.get("fieldW", 0) >= 380 and pl.get("fieldH", 0) > 200):
                sg_fail("출진! did not open a battle with six deploy buttons (%s)" % pl); sg_ok = False
            bf = (sg.get("before") or {}).get("battle") or {}
            dp = (sg.get("deployed") or {}).get("battle") or {}
            if sg.get("deployed") is not None and not (dp.get("deployed") == bf.get("deployed", 0) + 1
                                                       and dp.get("food", 0) < bf.get("food", 0) + 10):
                sg_fail("a real click on a deploy button did not deploy the free vanguard soldier (%s -> %s)" % (bf, dp)); sg_ok = False
            p0 = (sg.get("paused0") or {}).get("battle") or {}
            pz = sg.get("paused")
            if pz is not None and not (pz.get("paused") and pz.get("pause") and (pz.get("battle") or {}).get("t") == p0.get("t")):
                sg_fail("pause did not stop the battle clock (%s)" % pz); sg_ok = False
            mv = (sg.get("moved") or {}).get("battle") or {}
            if sg.get("moved") is not None and not (mv.get("t", 0) > p0.get("t", 0)):
                sg_fail("the battle did not go on after resume (%s)" % mv); sg_ok = False
            spx = sg.get("special")
            if spx is not None and not (spx.get("spBtn") and ((spx.get("special") or {}).get("used") == 1)
                                        and (spx.get("special") or {}).get("gauge", 1) < 0.2):
                sg_fail("a real click on the special button did not fire the lead hero's special (%s)" % spx.get("special")); sg_ok = False
            wn = sg.get("won")
            if wn is not None and not (wn.get("screen") == "result" and wn.get("panel")
                                       and (wn.get("result") or {}).get("won") and (wn.get("result") or {}).get("stars", 0) >= 1):
                sg_fail("a won battle did not show the result with stars (%s)" % wn); sg_ok = False
            if "store" in sg:
                try:
                    rec = json.loads(sg["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int((rec.get("stars") or {}).get("1", 0)) >= 1 and int(rec.get("wins", 0)) == 1):
                    sg_fail("monomint.samguk.v1 did not keep stage stars and wins (%s)" % sg["store"]); sg_ok = False
            ro = sg.get("roster")
            # v1.31.0: the codex shows 90 heroes and one card per soldier line (5), so 95 cards; a 10-pull shows its ten on the reveal board
            if ro is not None and not (ro.get("roster") and ro.get("codexCards") == 95):
                sg_fail("the roster did not list all 95 cards (90 heroes + 5 soldier lines) (%s)" % ro); sg_ok = False
            ga = sg.get("gacha")
            gdm = sg.get("gachaDm") or {}
            ga_paid = 40 * sum(1 for v in (gdm.get("got") or {}).values() if v) + (80 if gdm.get("all") else 0)
            if ga is not None and not (ga.get("gacha") and ga.get("gachaCards") == 10 and ga.get("coins") == 100 + ga_paid
                                       and (ga.get("owned") or 0) >= 6):
                sg_fail("the ten-pull did not spend 900 coins and show ten cards (%s)" % ga); sg_ok = False
            if sg_errs:
                sg_fail("%d console/page error(s): %s" % (len(sg_errs), short_err(sg_errs[0]))); sg_ok = False
            page.close()
            ctx.close()

            detail["samguk"] = {"ok": sg_ok, **sg, "errors": [short_err(e) for e in sg_errs]}

            # --- 4p. NO.16 세계 신화 카드 (v2.0.0): a fresh album starts on the
            #     home screen with 200 coins and 10 region chips; a real click
            #     on 카드팩 열기 spends 100 and opens a pack of the chosen
            #     region; tearing deals a stack of five; 모두 넘기기 reveals all
            #     five into the album; the album shows 40 slots per region
            #     (cards + empty sleeves) on 9-pocket pages; a card opens big;
            #     the mini game pays 25 coins for 5/5; completing a region
            #     pays 500 and gives its keepsake; another region's chip opens
            #     its own album and packs; the gold pack costs 300.
            al = {}
            al_errs = []
            al_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: al_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: al_errs.append(str(e)))
            try:
                page.goto(base + ALBUM_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(300)
                page.evaluate("() => { window.__cards.reset(); window.__cards.setSeed(16); }")
                al["idle"] = page.evaluate(JS_ALBUM)
                page.locator("#startBtn").click()
                page.wait_for_timeout(200)
                al["bought"] = page.evaluate(JS_ALBUM)
                page.locator("#packOpen").click()
                page.wait_for_timeout(1500)
                al["dealt"] = page.evaluate(JS_ALBUM)
                page.locator("#flipAllBtn").click()
                page.wait_for_timeout(800)
                al["flipped"] = page.evaluate(JS_ALBUM)
                page.locator("#packDoneBtn").click()
                page.wait_for_timeout(300)
                al["album"] = page.evaluate(JS_ALBUM)
                page.locator("#grid button.cell").first.click()
                page.wait_for_timeout(300)
                al["detail"] = page.evaluate(JS_ALBUM)
                page.locator("#detailClose").click()
                page.evaluate("() => window.__cards.home()")
                page.locator("#miniBtn").click()
                page.wait_for_timeout(300)
                al["hub"] = page.evaluate(JS_ALBUM)
                page.locator("#miniTiming").click()
                page.wait_for_timeout(300)
                al["mini"] = page.evaluate(JS_ALBUM)
                for _ in range(5):
                    page.evaluate("() => window.__cards.tap(true)")
                    page.wait_for_timeout(750)
                page.wait_for_timeout(200)
                al["result"] = page.evaluate(JS_ALBUM)
                al["store"] = page.evaluate("() => localStorage.getItem('monomint.cardalbum.v2')")
                # 신수 짝 맞추기: solve every pair (+25), then 그림자 맞히기 all wrong (no coins)
                page.locator("#toHubBtn").click()
                page.wait_for_timeout(200)
                page.locator("#miniMemory").click()
                page.wait_for_timeout(300)
                al["mem"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => window.__cards.memSolve()")
                page.wait_for_timeout(1200)
                al["memRes"] = page.evaluate(JS_ALBUM)
                page.locator("#toHubBtn").click()
                page.wait_for_timeout(200)
                page.locator("#miniQuiz").click()
                page.wait_for_timeout(300)
                al["quiz"] = page.evaluate(JS_ALBUM)
                for _ in range(5):
                    page.evaluate("() => window.__cards.quizAnswer(false)")
                    page.wait_for_timeout(1300)
                al["quizRes"] = page.evaluate(JS_ALBUM)
                al["quizRes"]["coinText"] = page.locator("#resultCoins").inner_text()
                # 신화 원정: set out, step onto the first battle, play a hand
                page.evaluate("() => { localStorage.removeItem('monomint.cardalbum.run'); window.__cards.home(); }")
                page.locator("#runBtn").click()
                page.wait_for_timeout(200)
                page.locator("#runStart").click()
                page.wait_for_timeout(300)
                al["run"] = page.evaluate(JS_ALBUM)
                page.locator("#road .node.is-next").first.click()
                page.wait_for_timeout(400)
                al["runFight"] = page.evaluate(JS_ALBUM)
                for i in range(3):
                    page.locator("#hand .hc").nth(i).click()
                page.locator("#playBtn").click()
                page.wait_for_function("() => { const s = window.__cards.state(); return s.screen !== 'poker' || !document.getElementById('playBtn').disabled; }", timeout=8000)
                al["runPlayed"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => { window.__cards.reset(); }")
                # completing a region: all of 한국 but one, the guarantee due, 100 coins more
                page.evaluate("() => { const g = window.__cards; g.reset(); g.setSeed(16); g.fillRegion('kr', 1); g.guaranteeNext(); g.grant(100); }")
                page.locator("#startBtn").click()
                page.wait_for_timeout(200)
                page.locator("#packOpen").click()
                page.wait_for_timeout(1500)
                page.locator("#flipAllBtn").click()
                page.wait_for_timeout(1800)
                al["done1"] = page.evaluate(JS_ALBUM)
                page.locator("#doneOk").click()
                page.wait_for_timeout(300)
                al["album1"] = page.evaluate(JS_ALBUM)
                page.locator("#albumRegions [data-region=jp]").click()
                page.wait_for_timeout(300)
                al["album2"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => window.__cards.home()")
                page.locator("#startBtn").click()
                page.wait_for_timeout(200)
                al["jp"] = page.evaluate(JS_ALBUM)
                page.reload(wait_until="load")
                page.wait_for_timeout(300)
                al["reload"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => { window.__cards.grant(300); window.__cards.home(); }")
                page.locator("#premiumBtn").click()
                page.wait_for_timeout(200)
                al["premium"] = page.evaluate(JS_ALBUM)
                # an old v1 album is turned into coins once, with a notice
                page.evaluate("() => { localStorage.removeItem('monomint.cardalbum.v2'); localStorage.setItem('monomint.cardalbum.v1', JSON.stringify({coins: 50, owned: {f01: 3, f36: 1, k1: 1}, packs: 9, plays: 4})); }")
                page.reload(wait_until="load")
                page.wait_for_timeout(300)
                al["migrated"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => { localStorage.removeItem('monomint.cardalbum.v1'); window.__cards.reset(); }")
                # v2.1.0 카드 대결: no cards → no duel; after packs, 자동 편성 + a real
                # click on 대결 시작 opens stage 1; 공격 plays a round; a win pays 60
                page.locator("#battleBtn").click()
                page.wait_for_timeout(200)
                al["deck0"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => { const g = window.__cards; g.setSeed(16); g.grant(500); for (let i = 0; i < 6; i++) { g.home(); g.buy('basic'); g.flipAll(); } g.home(); }")
                page.locator("#battleBtn").click()
                page.wait_for_timeout(200)
                page.locator("#autoDeckBtn").click()
                page.wait_for_timeout(200)
                al["deck"] = page.evaluate(JS_ALBUM)
                page.locator("#fightBtn").click()
                page.wait_for_timeout(300)
                al["fight"] = page.evaluate(JS_ALBUM)
                page.locator("#atkBtn").click()
                page.wait_for_timeout(1800)
                al["round"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => window.__cards.resolve('skill')")
                page.wait_for_timeout(300)
                al["fought"] = page.evaluate(JS_ALBUM)
                page.evaluate("() => window.__cards.reset()")
            except Exception as e:
                failures.append("ALBUM: could not observe (%s)" % short_err(str(e)))
                al_ok = False

            def al_fail(msg):
                failures.append("ALBUM: " + msg)

            ai = al.get("idle") or {}
            if al and not (ai.get("screen") == "home" and ai.get("home") and ai.get("coins") == 200 and ai.get("owned") == 0
                           and ai.get("regions") == 10 and ai.get("region") == "kr"):
                al_fail("page did not start on the home screen with 200 coins, an empty album and 10 regions (%s)" % ai); al_ok = False
            if al and not ai.get("premiumOff"):
                al_fail("황금 팩 button is not disabled at 200 coins (%s)" % ai); al_ok = False
            if ai.get("start") is not None and ai.get("start") != "카드팩 열기":
                al_fail("start button reads %r, expected '카드팩 열기'" % ai.get("start")); al_ok = False
            ab = al.get("bought")
            if ab is not None and not (ab.get("screen") == "pack" and ab.get("packScr") and ab.get("coins") == 100 and ab.get("packs") == 1
                                       and all(str(i).startswith("kr") for i in (ab.get("pack") or ["x"]))):
                al_fail("카드팩 열기 did not spend 100 coins and open a 한국 pack (%s)" % ab); al_ok = False
            ad = al.get("dealt")
            if ad is not None and not (ad.get("fan") == 5 and ad.get("flipBtn") and not ad.get("doneBtn")):
                al_fail("tearing the pack did not deal a stack of five face-down cards (%s)" % ad); al_ok = False
            if ad is not None and not (ad.get("pcH", 0) >= 200):
                al_fail("the dealt cards are not visible (stack card height %spx, expected ≥200)" % ad.get("pcH")); al_ok = False
            af = al.get("flipped")
            if af is not None and not (af.get("flipped") == 5 and af.get("doneBtn") and af.get("owned", 0) >= 1):
                al_fail("모두 넘기기 did not reveal all five cards into the album (%s)" % af); al_ok = False
            if af is not None and not (af.get("faceH", 0) >= 100):
                al_fail("the revealed cards are not visible in the summary (card face height %spx, expected ≥100)" % af.get("faceH")); al_ok = False
            aa = al.get("album")
            if aa is not None and not (aa.get("screen") == "album" and aa.get("albumScr") and aa.get("cells") == aa.get("ownedRegion")
                                       and aa.get("cells", 0) + aa.get("missing", 0) == 40 and aa.get("pages") == 5):
                al_fail("the album did not show collected cards plus empty sleeves for 40 slots on 5 pages (%s)" % aa); al_ok = False
            if aa is not None and not (aa.get("cellH", 0) >= 100):
                al_fail("album cards are not visible (cell card height %spx, expected ≥100)" % aa.get("cellH")); al_ok = False
            dt = al.get("detail")
            if dt is not None and dt.get("artW") and not (dt.get("artH", 0) >= dt["artW"] * 0.6):
                al_fail("the picture window on the big card is squashed (%sx%spx, expected height ≥ 60%% of width)" % (round(dt["artW"]), dt.get("artH"))); al_ok = False
            if dt is not None and not (dt.get("bigH", 0) >= 300):
                al_fail("the big card is not visible (height %spx, expected ≥300)" % dt.get("bigH")); al_ok = False
            if dt is not None and not dt.get("loreShown"):
                al_fail("the big card has no 신화 노트 line (%s)" % dt); al_ok = False
            if dt is not None and not (dt.get("detailOpen") and dt.get("detail")):
                al_fail("tapping a collected card did not open it big (%s)" % dt); al_ok = False
            hb = al.get("hub")
            if hb is not None and not (hb.get("screen") == "hub" and hb.get("hubTiles") == 3 and not hb.get("oddsShown")):
                al_fail("미니게임 did not open the list of three games, or the odds table still shows there (%s)" % hb); al_ok = False
            me, mr = al.get("mem"), al.get("memRes")
            if me is not None and not (me.get("screen") == "mem" and me.get("memCards") == 12):
                al_fail("신수 짝 맞추기 did not deal 12 cards (%s)" % me); al_ok = False
            if mr is not None and not (mr.get("screen") == "result" and mr.get("coins") == 150):
                al_fail("finding all 6 pairs did not pay 25 coins (%s)" % mr); al_ok = False
            qz, qr = al.get("quiz"), al.get("quizRes")
            if qz is not None and not (qz.get("screen") == "quiz" and qz.get("quizI") == 0):
                al_fail("그림자 맞히기 did not open (%s)" % qz); al_ok = False
            if qr is not None and not (qr.get("screen") == "result" and qr.get("coins") == 150 and qr.get("plays") == 3 and "+" not in qr.get("coinText", "+")):
                al_fail("0 of 5 in 그림자 맞히기 should pay no coins (%s)" % qr); al_ok = False
            ru, fi, pl = al.get("run"), al.get("runFight"), al.get("runPlayed")
            if ru is not None and not (ru.get("screen") == "run" and ru.get("runRow") == -1 and ru.get("nextNodes") == 1):
                al_fail("신화 원정 did not start on its map (%s)" % ru); al_ok = False
            if fi is not None and not (fi.get("screen") == "poker" and fi.get("pokerScr") and fi.get("handN") == 8 and fi.get("handH", 0) >= 60):
                al_fail("the first expedition battle did not show 8 visible cards in hand (%s)" % fi); al_ok = False
            if fi is not None and pl is not None and not (pl.get("foeHp") is None or pl.get("foeHp") < fi.get("foeHp", 0) or pl.get("screen") == "run"):
                al_fail("playing a hand did not hit the foe (%s → %s)" % (fi.get("foeHp"), pl.get("foeHp"))); al_ok = False
            mi = al.get("mini")
            if mi is not None and not (mi.get("screen") == "mini" and mi.get("mini") and mi.get("round") == 0):
                al_fail("미니게임 did not open the mini game (%s)" % mi); al_ok = False
            rs = al.get("result")
            if rs is not None and not (rs.get("screen") == "result" and rs.get("panel") and rs.get("coins") == 125 and rs.get("plays") == 1):
                al_fail("5 hits of 5 did not pay 25 coins and show the result (%s)" % rs); al_ok = False
            if "store" in al:
                try:
                    rec = json.loads(al["store"] or "{}")
                except ValueError:
                    rec = {}
                if not (int(rec.get("coins", -1)) == 125 and int(rec.get("packs", 0)) == 1 and len(rec.get("owned") or {}) >= 1):
                    al_fail("monomint.cardalbum.v2 did not keep coins, packs and cards (%s)" % al["store"]); al_ok = False
            d1 = al.get("done1")
            if d1 is not None and not (d1.get("doneSheet") and d1.get("done") and d1.get("coins") == 700 and d1.get("keep") and d1.get("doneCard")):
                al_fail("completing 한국 did not show the done sheet, pay 500 (200+100-100+500=700) and give the keepsake (%s)" % d1); al_ok = False
            a1 = al.get("album1")
            if a1 is not None and not (a1.get("view") == "kr" and a1.get("keepCell") and a1.get("cells", 0) + a1.get("missing", 0) == 40):
                al_fail("the 한국 album did not show the keepsake card beside its 40 slots (%s)" % a1); al_ok = False
            a2 = al.get("album2")
            if a2 is not None and not (a2.get("view") == "jp" and a2.get("region") == "jp" and a2.get("cells") == 0 and a2.get("missing") == 40):
                al_fail("the 일본 chip did not open an empty 40-slot album (%s)" % a2); al_ok = False
            jp = al.get("jp")
            if jp is not None and not (jp.get("screen") == "pack" and jp.get("pack") and all(str(i).startswith("jp") for i in jp["pack"])):
                al_fail("after choosing 일본 the next pack was not a 일본 pack (%s)" % jp); al_ok = False
            rl = al.get("reload")
            if rl is not None and not (rl.get("region") == "jp" and (rl.get("doneMap") or {}).get("kr") and rl.get("ownedRegion", 0) >= 1):
                al_fail("reloading did not keep the chosen region, its cards and the 한국 stamp (%s)" % rl); al_ok = False
            pr = al.get("premium")
            if pr is not None and rl is not None and not (pr.get("screen") == "pack" and pr.get("kind") == "premium"
                                                       and pr.get("coins") == rl.get("coins", 0) + 300 - 300
                                                       and all(str(i).startswith("jp") for i in (pr.get("pack") or ["x"]))):
                al_fail("황금 팩 did not spend 300 coins and open a gold pack of the chosen region (%s)" % pr); al_ok = False
            mg = al.get("migrated")
            if mg is not None and not (mg.get("migOpen") and mg.get("coins") == 50 + 30 + 2000 + 500 and mg.get("owned") == 0):
                al_fail("an old v1 album was not turned into coins with a notice (%s)" % mg); al_ok = False
            d0 = al.get("deck0")
            if d0 is not None and not (d0.get("screen") == "deck" and d0.get("fightOff") and d0.get("deck") == []):
                al_fail("카드 대결 with no cards did not open the deck screen with 대결 시작 off (%s)" % d0); al_ok = False
            dk = al.get("deck")
            if dk is not None and not (len(dk.get("deck") or []) == 5 and not dk.get("fightOff") and dk.get("deckStage") == 1 and dk.get("picks", 0) >= 5):
                al_fail("자동 편성 did not fill a deck of five and turn 대결 시작 on (%s)" % dk); al_ok = False
            fg = al.get("fight")
            if fg is not None and not (fg.get("screen") == "battle" and (fg.get("battle") or {}).get("stage") == 1
                                       and (fg.get("battle") or {}).get("pAlive") == 5 and (fg.get("battle") or {}).get("eAlive") == 5):
                al_fail("대결 시작 did not open stage 1 with five cards a side (%s)" % fg); al_ok = False
            if fg is not None and not (fg.get("fighterH", 0) >= 150):
                al_fail("the duel cards are not visible (front card height %spx, expected ≥150)" % fg.get("fighterH")); al_ok = False
            rd = al.get("round")
            if rd is not None and not ((rd.get("battle") or {}).get("turn", 0) >= 2):
                al_fail("공격 did not play a round (%s)" % rd); al_ok = False
            fo = al.get("fought")
            if fo is not None and fg is not None:
                won = (fo.get("battle") or {}).get("over") == "win"
                if not (fo.get("battleSheet") and (fo.get("battle") or {}).get("over") in ("win", "lose")):
                    al_fail("the duel did not end with a result sheet (%s)" % fo); al_ok = False
                elif won and not (fo.get("stage") == 1 and fo.get("wins") == 1 and fo.get("coins") == fg.get("coins", 0) + 60):
                    al_fail("winning stage 1 did not pay 60 coins and mark it cleared (%s)" % fo); al_ok = False
            for k in ("idle", "album1", "reload"):
                w = (al.get(k) or {}).get("wallet")
                if w is not None and ("{" in w or not any(ch.isdigit() for ch in w)):
                    al_fail("wallet label still shows a placeholder (%s: %r)" % (k, w)); al_ok = False
            if al_errs:
                al_fail("%d console/page error(s): %s" % (len(al_errs), short_err(al_errs[0]))); al_ok = False
            page.close()
            ctx.close()

            detail["album"] = {"ok": al_ok, **al, "errors": [short_err(e) for e in al_errs]}

            # --- 4z. NO.17 달빛 슬래시 (v2.1.0): first-entry opening (session once,
            #     다시 안 보기, skip/Esc) and audio guards (no AudioContext before a
            #     gesture or while muted; the BGM timer starts with the run).
            ml = {}
            ml_errs = []
            ml_ok = True
            def ml_fail(msg):
                failures.append("MOONLIT: " + msg)

            ml_ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ml_page = ml_ctx.new_page()
            ml_page.on("console", lambda m: ml_errs.append(m.text) if m.type == "error" else None)
            ml_page.on("pageerror", lambda e: ml_errs.append(str(e)))
            try:
                ml_page.goto(base + MOONLIT_PATH, wait_until="load", timeout=30000)
                ml_page.wait_for_timeout(450)
                ml["opening"] = ml_page.evaluate(JS_MOONLIT_OPENING)
                ml["audio0"] = ml_page.evaluate("() => window.MoonParryAudio && window.MoonParryAudio.getState()")
                ml["opSizes"] = ml_page.evaluate(JS_MOONLIT_OP_BTNS)
                ml_page.locator("#opSkip").click()
                ml_page.wait_for_timeout(250)
                ml["afterSkip"] = ml_page.evaluate(JS_MOONLIT_OPENING)
                ml_page.locator("#startBtn").click()
                ml_page.wait_for_timeout(300)
                ml["state"] = ml_page.evaluate("() => window.__moonparry.snap().state")
                ml_page.wait_for_timeout(450)
                ml["audioRun"] = ml_page.evaluate("() => window.MoonParryAudio && window.MoonParryAudio.getState()")
            except Exception as e:
                ml_fail("could not observe (%s)" % short_err(str(e)))
                ml_ok = False
            op = ml.get("opening") or {}
            if ml and not (op.get("api") and op.get("visible") and op.get("w") == 390 and op.get("h") == 844):
                ml_fail("first entry did not show the full-screen opening (%s)" % op); ml_ok = False
            if ml and op and not (op.get("stars", 0) >= 40 and op.get("dust", 0) > 0 and op.get("petals", 0) > 0
                                  and op.get("clouds", 0) > 0 and op.get("slashes", 0) > 0
                                  and op.get("ridges", 0) >= 2 and op.get("moon", 0) >= 30
                                  and op.get("startH", 0) >= 44 and op.get("locked")):
                ml_fail("opening scene or scroll lock missing (%s)" % op); ml_ok = False
            sz = ml.get("opSizes") or {}
            if ml and sz and not (sz.get("startW", 0) >= 120 and sz.get("startH", 0) >= 52
                                  and sz.get("skipH", 0) >= 44 and sz.get("neverH", 0) >= 44):
                ml_fail("opening buttons are under the 44px tap target (%s)" % sz); ml_ok = False
            a0 = ml.get("audio0") or {}
            if ml and a0 and not (a0.get("hasCtx") is False and a0.get("gesture") is False and a0.get("timer") is False):
                ml_fail("an AudioContext was built before any user gesture (%s)" % a0); ml_ok = False
            sk = ml.get("afterSkip") or {}
            if ml and sk and (sk.get("visible") or sk.get("locked")):
                ml_fail("skip did not close the opening and unlock scroll (%s)" % sk); ml_ok = False
            if ml and ml.get("state") != "run":
                ml_fail("시작하기 did not open a run (state=%s)" % ml.get("state")); ml_ok = False
            ar = ml.get("audioRun") or {}
            if ml and ar and not (ar.get("hasCtx") and ar.get("ctxState") == "running" and ar.get("timer") and ar.get("bgm")):
                ml_fail("BGM did not start with the run (%s)" % ar); ml_ok = False
            if ml and ar and ar.get("step", 0) < 4:
                ml_fail("BGM scheduler did not advance (%s steps)" % ar.get("step")); ml_ok = False
            if ml_errs:
                ml_fail("%d console/page error(s): %s" % (len(ml_errs), short_err(ml_errs[0]))); ml_ok = False
            ml_page.close()
            ml_ctx.close()

            ml2 = {}
            ml2_errs = []
            ml2_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: ml2_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: ml2_errs.append(str(e)))
            try:
                page.goto(base + MOONLIT_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                ml2["open"] = page.evaluate(JS_MOONLIT_OPENING)
                page.locator("#opNever").check()
                page.locator("#opStart").click()
                page.wait_for_timeout(300)
                ml2["started"] = page.evaluate(JS_MOONLIT_OPENING)
                ml2["state"] = page.evaluate("() => window.__moonslash.snap().state")
                page.reload(wait_until="load")
                page.wait_for_timeout(400)
                ml2["reload"] = page.evaluate(JS_MOONLIT_OPENING)
                page.evaluate("() => { try { localStorage.setItem('monomint.moonlitslash.v2', JSON.stringify({best:0,bestGrade:'',bestWave:0,clears:0,plays:0,muted:true})); } catch(e){} }")
                page.reload(wait_until="load")
                page.wait_for_timeout(350)
                page.locator("#startBtn").click()
                page.wait_for_timeout(300)
                ml2["muted"] = page.evaluate("() => window.MoonParryAudio && window.MoonParryAudio.getState()")
            except Exception as e:
                ml2_ok = False; failures.append("MOONLIT: could not observe again (%s)" % short_err(str(e)))
            o1 = ml2.get("open") or {}
            if ml2 and not (o1.get("visible") and o1.get("seen") is None):
                ml2_ok = False; failures.append("MOONLIT: not shown on a fresh visit (%s)" % o1)
            st2 = ml2.get("started") or {}
            if ml2 and not (st2.get("visible") is False and st2.get("locked") is False and st2.get("seen") == "0" and ml2.get("state") == "run"):
                ml2_ok = False; failures.append("MOONLIT: 시작하기 did not start the run or remember 다시 안 보기 (%s, state=%s)" % (st2, ml2.get("state")))
            rl = ml2.get("reload") or {}
            if ml2 and rl.get("visible"):
                ml2_ok = False; failures.append("MOONLIT: 다시 안 보기 did not hide the opening after reload (%s)" % rl)
            mu = ml2.get("muted") or {}
            if ml2 and mu and not (mu.get("muted") and mu.get("hasCtx") is False and mu.get("timer") is False):
                ml2_ok = False; failures.append("MOONLIT: a muted visit still built an AudioContext (%s)" % mu)
            if ml2_errs:
                ml2_ok = False; failures.append("MOONLIT: %d console/page error(s): %s" % (len(ml2_errs), short_err(ml2_errs[0])))
            page.close()
            ctx.close()

            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            try:
                page.goto(base + MOONLIT_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(350)
                ml2["reduced"] = page.evaluate(JS_MOONLIT_OPENING)
            except Exception as e:
                ml2_ok = False; failures.append("MOONLIT opening reduced: could not observe (%s)" % short_err(str(e)))
            rd = ml2.get("reduced") or {}
            if ml2 and rd and not (rd.get("visible") and rd.get("reduced") and rd.get("alive") is False):
                ml2_ok = False; failures.append("MOONLIT opening: reduced-motion still animates the opening (%s)" % rd)
            page.close()
            ctx.close()
            detail["moonlit"] = {"ok": ml_ok and ml2_ok, **ml, **ml2, "errors": [short_err(e) for e in ml_errs + ml2_errs]}

            # --- 4za. NO.18 시그널 경매전 (v1.1.0): first-entry opening (session once,
            #     다시 안 보기, skip/Esc, Tab trap) and audio guards (no AudioContext
            #     before a gesture or while muted; the BGM loop starts with the run).
            au = {}
            au_errs = []
            au_ok = True
            def au_fail(msg):
                failures.append("AUCTION: " + msg)

            au_ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            au_page = au_ctx.new_page()
            au_page.on("console", lambda m: au_errs.append(m.text) if m.type == "error" else None)
            au_page.on("pageerror", lambda e: au_errs.append(str(e)))
            try:
                au_page.goto(base + AUCTION_PATH, wait_until="load", timeout=30000)
                au_page.wait_for_timeout(450)
                au["opening"] = au_page.evaluate(JS_AUCTION_OPENING)
                au_page.wait_for_timeout(900)
                au["opening2"] = au_page.evaluate(JS_AUCTION_OPENING)
                foc = []
                for _ in range(3):
                    au_page.keyboard.press("Tab")
                    au_page.wait_for_timeout(60)
                    foc.append(au_page.evaluate("() => document.activeElement ? document.activeElement.id : ''"))
                au["tab"] = foc
                au_page.locator("#opSkip").click()
                au_page.wait_for_timeout(250)
                au["afterSkip"] = au_page.evaluate(JS_AUCTION_OPENING)
                au_page.locator("#startBtn").click()
                au_page.wait_for_timeout(400)
                au["play"] = au_page.evaluate(JS_AUCTION_OPENING)
                au_page.wait_for_timeout(900)
                au["run"] = au_page.evaluate(JS_AUCTION_OPENING)
                au_page.locator("#cards .card").first.click()
                au_page.wait_for_timeout(120)
                au_page.locator("#plusBtn").click()
                au_page.wait_for_timeout(120)
                au_page.locator("#confirmBtn").click()
                au_page.wait_for_timeout(2500)
                au["reveal"] = au_page.evaluate("() => ({screen: document.body.getAttribute('data-screen'), open: document.querySelectorAll('#revealList .is-open').length, won: document.getElementById('wonList').children.length})")
                au_page.locator("#nextBtn").click()
                au_page.wait_for_timeout(350)
                au["round2"] = au_page.evaluate("() => ({screen: document.body.getAttribute('data-screen'), label: document.getElementById('roundLabel').textContent})")
                au["result"] = au_page.evaluate("() => window.__signalQA.autoplay('bots')")
            except Exception as e:
                au_fail("could not observe (%s)" % short_err(str(e)))
                au_ok = False
            op = au.get("opening") or {}
            if au and not (op.get("api") and op.get("visible") and op.get("w") == 390 and op.get("h") == 844):
                au_fail("first entry did not show the full-screen opening (%s)" % op); au_ok = False
            if au and op and not (op.get("blips", 0) >= 5 and op.get("dust", 0) >= 20 and op.get("cards", 0) >= 4
                                  and op.get("radar", 0) >= 60 and op.get("ticker", 0) > 0
                                  and op.get("startH", 0) >= 52 and op.get("skipH", 0) >= 44
                                  and op.get("neverW", 0) >= 44 and op.get("neverH", 0) >= 44
                                  and op.get("locked") and op.get("screen") == "startScreen"):
                au_fail("opening scene, tap targets or scroll lock missing (%s)" % op); au_ok = False
            a0 = op.get("audio") or {}
            if au and a0 and not (a0.get("hasCtx") is False and a0.get("gesture") is False and a0.get("timer") is False):
                au_fail("an AudioContext was built before any user gesture (%s)" % a0); au_ok = False
            op2 = au.get("opening2") or {}
            if au and op2 and not (op2.get("alive") is True and op2.get("t", 0) > op.get("t", 0)
                                   and op2.get("rings", 0) >= 1 and op2.get("rings", 0) >= op.get("rings", 0)):
                au_fail("the opening loop did not advance or emit a signal pulse (%s)" % op2); au_ok = False
            tb = au.get("tab") or []
            if au and not (len(tb) == 3 and all(x in ("opStart", "opSkip", "opNever") for x in tb) and len(set(tb)) >= 2):
                au_fail("Tab did not stay trapped inside the opening controls (%s)" % tb); au_ok = False
            sk = au.get("afterSkip") or {}
            if au and sk and (sk.get("visible") or sk.get("locked") or sk.get("screen") != "startScreen"):
                au_fail("skip did not close the opening and unlock scroll (%s)" % sk); au_ok = False
            pl = au.get("play") or {}
            pa = pl.get("audio") or {}
            if au and not (pl.get("visible") is False and pl.get("screen") == "bidScreen"):
                au_fail("경매 시작 did not open the bid screen (%s)" % pl); au_ok = False
            if au and pa and not (pa.get("hasCtx") and pa.get("gesture") and pa.get("ctxState") == "running"
                                  and pa.get("bgm") and pa.get("timer")):
                au_fail("the lounge-jazz BGM did not start with the run (%s)" % pa); au_ok = False
            ra = (au.get("run") or {}).get("audio") or {}
            if au and ra and not (ra.get("timer") and ra.get("step", 0) >= 3):
                au_fail("BGM scheduler did not advance (%s steps)" % ra.get("step")); au_ok = False
            rv = au.get("reveal") or {}
            if au and not (rv.get("screen") == "revealScreen" and rv.get("open") == 4 and rv.get("won", 0) >= 1):
                au_fail("confirm did not reveal all four bids and a winner (%s)" % rv); au_ok = False
            r2 = au.get("round2") or {}
            if au and not (r2.get("screen") == "bidScreen" and "2" in (r2.get("label") or "")):
                au_fail("다음 라운드 did not open round 2 (%s)" % r2); au_ok = False
            rs = au.get("result") or {}
            if au and not (rs.get("screen") == "resultPanel" and rs.get("ranks") == 4):
                au_fail("autoplay did not reach the result screen (%s)" % rs); au_ok = False
            if au_errs:
                au_fail("%d console/page error(s): %s" % (len(au_errs), short_err(au_errs[0]))); au_ok = False
            au_page.close()
            au_ctx.close()

            au2 = {}
            au2_errs = []
            au2_ok = True
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            page.on("console", lambda m: au2_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: au2_errs.append(str(e)))
            try:
                page.goto(base + AUCTION_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                au2["open"] = page.evaluate(JS_AUCTION_OPENING)
                page.locator("#opNever").check()
                page.locator("#opStart").click()
                page.wait_for_timeout(350)
                au2["started"] = page.evaluate(JS_AUCTION_OPENING)
                page.reload(wait_until="load")
                page.wait_for_timeout(400)
                au2["reload"] = page.evaluate(JS_AUCTION_OPENING)
                page.evaluate("() => { try { localStorage.setItem('monomint.signal.v1', JSON.stringify({best: 0, plays: 0, muted: true})); } catch (e) {} }")
                page.reload(wait_until="load")
                page.wait_for_timeout(400)
                au2["muted0"] = page.evaluate(JS_AUCTION_OPENING)
                page.locator("#startBtn").click()
                page.wait_for_timeout(400)
                au2["muted"] = page.evaluate(JS_AUCTION_OPENING)
            except Exception as e:
                au2_ok = False; failures.append("AUCTION: could not observe again (%s)" % short_err(str(e)))
            o1 = au2.get("open") or {}
            if au2 and not (o1.get("visible") and o1.get("seen") is None):
                au2_ok = False; failures.append("AUCTION: not shown on a fresh visit (%s)" % o1)
            st2 = au2.get("started") or {}
            if au2 and not (st2.get("visible") is False and st2.get("locked") is False and st2.get("seen") == "0" and st2.get("screen") == "bidScreen"):
                au2_ok = False; failures.append("AUCTION: 시작하기 did not start the auction or remember 다시 안 보기 (%s)" % st2)
            rl = au2.get("reload") or {}
            if au2 and rl.get("visible"):
                au2_ok = False; failures.append("AUCTION: 다시 안 보기 did not hide the opening after reload (%s)" % rl)
            m0 = au2.get("muted0") or {}
            if au2 and (m0.get("visible") or ((m0.get("audio") or {}).get("muted") is not True)):
                au2_ok = False; failures.append("AUCTION: muted visit did not stay closed/silent before the start (%s)" % m0)
            mu = au2.get("muted") or {}
            mua = mu.get("audio") or {}
            if au2 and not (mua.get("muted") is True and mua.get("hasCtx") is False and mua.get("timer") is False):
                au2_ok = False; failures.append("AUCTION: a muted visit still built an AudioContext (%s)" % mua)
            if au2_errs:
                au2_ok = False; failures.append("AUCTION: %d console/page error(s): %s" % (len(au2_errs), short_err(au2_errs[0])))
            page.close()
            ctx.close()

            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE, reduced_motion="reduce")
            page = ctx.new_page()
            try:
                page.goto(base + AUCTION_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(350)
                au2["reduced"] = page.evaluate(JS_AUCTION_OPENING)
            except Exception as e:
                au2_ok = False; failures.append("AUCTION opening reduced: could not observe (%s)" % short_err(str(e)))
            rd = au2.get("reduced") or {}
            if au2 and rd and not (rd.get("visible") and rd.get("reduced") and rd.get("alive") is False):
                au2_ok = False; failures.append("AUCTION opening: reduced-motion still animates the opening (%s)" % rd)
            page.close()
            ctx.close()
            detail["auction"] = {"ok": au_ok and au2_ok, **au, **au2, "errors": [short_err(e) for e in au_errs + au2_errs]}
        finally:
            browser.close()
            pw.stop()
    finally:
        if srv is not None:
            srv.shutdown()
            srv.server_close()

    result = "PASS" if not failures else "FAIL"
    return {
        "mode": mode,
        "base": base,
        "duration_s": round(time.time() - started, 1),
        "rows": rows,
        "game": detail["game"],
        "resultcard": detail.get("resultcard", {}),
        "portal01": detail.get("portal01", {}),
        "fivesec": detail.get("fivesec", {}),
        "quickdecision": detail.get("quickdecision", {}),
        "seqmem": detail.get("seqmem", {}),
        "dodge": detail.get("dodge", {}),
        "runner": detail.get("runner", {}),
        "runner_opening": detail.get("runner_opening", {}),
        "circle": detail.get("circle", {}),
        "chosung": detail.get("chosung", {}),
        "odd": detail.get("odd", {}),
        "tower": detail.get("tower", {}),
        "tower_opening": detail.get("tower_opening", {}),
        "moment": detail.get("moment", {}),
        "moment_opening": detail.get("moment_opening", {}),
        "samguk": detail.get("samguk", {}),
        "album": detail.get("album", {}),
        "moonlit": detail.get("moonlit", {}),
        "auction": detail.get("auction", {}),
        "en": detail.get("en", {}),
        "trio": detail.get("trio", {}),
        "queen": detail.get("queen", {}),
        "cards": detail.get("cards", {}),
        "legacy": detail.get("legacy", {}),
        "http": detail["http"],
        "pages": detail["pages"],
        "result": result,
        "fails": failures,
        "warnings": warnings,
    }


def print_table(rep):
    lines = []
    header = "%-32s %-8s %-7s %-6s %-6s %-6s %-8s %s" % ("PAGE", "390", "320", "1280", "errors", "scroll", "taps<44", "pill")
    lines.append(header)
    for r in rep["rows"]:
        lines.append("%-32s %-8s %-7s %-6s %-6s %-6s %-8s %s" % (
            r["page"], r["views"].get("390", "-"), r["views"].get("320", "-"), r["views"].get("1280", "-"),
            r["errors"], r["scroll"], r["taps"], r["pill"]))
    g = rep["game"]
    lines.append("GAME daily           %s" % ("ok" if g.get("ok") else "FAIL"))
    rc = rep.get("resultcard", {})
    if rc.get("views"):
        lines.append("RESULTCARD 01        %s (%s)" % ("ok" if rc.get("ok") else "FAIL",
                                                      "/".join(str(v.get("width")) for v in rc["views"])))
    pt = rep.get("portal01")
    if pt:
        lines.append("PORTAL 01            %s" % ("ok" if pt.get("ok") else "FAIL"))
    f = rep.get("fivesec", {})
    lines.append("FIVESEC challenge    %s" % ("ok" if f.get("ok") else "FAIL"))
    q = rep.get("quickdecision", {})
    lines.append("QUICKDECISION coin   %s" % ("ok" if q.get("ok") else "FAIL"))
    sq = rep.get("seqmem", {})
    lines.append("SEQMEM sequence      %s" % ("ok" if sq.get("ok") else "FAIL"))
    dg = rep.get("dodge", {})
    lines.append("DODGE rush           %s" % ("ok" if dg.get("ok") else "FAIL"))
    rr = rep.get("runner", {})
    lines.append("RUNNER mint          %s" % ("ok" if rr.get("ok") else "FAIL"))
    rro = rep.get("runner_opening", {})
    lines.append("RUNNER opening       %s" % ("ok" if rro.get("ok") else "FAIL"))
    pcr = rep.get("circle", {})
    lines.append("CIRCLE perfect       %s" % ("ok" if pcr.get("ok") else "FAIL"))
    csr = rep.get("chosung", {})
    lines.append("CHOSUNG speed        %s" % ("ok" if csr.get("ok") else "FAIL"))
    ocr = rep.get("odd", {})
    lines.append("ODD color            %s" % ("ok" if ocr.get("ok") else "FAIL"))
    ptr = rep.get("tower", {})
    lines.append("TOWER perfect        %s" % ("ok" if ptr.get("ok") else "FAIL"))
    pto = rep.get("tower_opening", {})
    lines.append("TOWER opening        %s" % ("ok" if pto.get("ok") else "FAIL"))
    mor = rep.get("moment", {})
    lines.append("MOMENT perfect       %s" % ("ok" if mor.get("ok") else "FAIL"))
    mop = rep.get("moment_opening", {})
    lines.append("MOMENT opening       %s" % ("ok" if mop.get("ok") else "FAIL"))
    sgr = rep.get("samguk", {})
    lines.append("SAMGUK march         %s" % ("ok" if sgr.get("ok") else "FAIL"))
    alr = rep.get("album", {})
    lines.append("ALBUM card pack      %s" % ("ok" if alr.get("ok") else "FAIL"))
    mlr = rep.get("moonlit", {})
    if mlr:
        lines.append("MOONLIT slash        %s" % ("ok" if mlr.get("ok") else "FAIL"))
    aur = rep.get("auction", {})
    if aur:
        lines.append("AUCTION signal       %s" % ("ok" if aur.get("ok") else "FAIL"))
    en = rep.get("en", {})
    if en.get("pages"):
        bad = [p for p in en["pages"] if p["lang"] != "en" or p["text"] is None
               or p["errors"] or (p["scroll"] and p["scroll"][0] > p["scroll"][1] + 1)]
        lines.append("EN ?lang=en          %s (%d views)" % ("ok" if not bad else "FAIL", len(en["pages"])))
    tr = rep.get("trio", {})
    if tr.get("views"):
        lines.append("TRIO 3 games low/en  %s (%d views)" % ("ok" if tr.get("ok") else "FAIL", len(tr["views"])))
    cd = rep.get("cards", {})
    if cd.get("views"):
        delta = max((v.get("row_delta") or 0) for v in cd["views"])
        lines.append("CARDS portal equal   %s (%d widths, max Δ%s px)"
                     % ("ok" if cd.get("ok") else "FAIL", len(cd["views"]), delta))
    lg = rep.get("legacy", {})
    lines.append("LEGACY 02/05 moved  %s" % ("ok" if lg.get("ok") else "FAIL"))
    lines.append("RESULT               %s" % rep["result"])
    if rep["fails"]:
        lines.append("")
        for f in rep["fails"]:
            lines.append("FAIL  " + f)
    if rep["warnings"]:
        lines.append("")
        for w in rep["warnings"]:
            lines.append("WARN  " + w)
    lines.append("(%s, %.1fs)" % (rep["base"], rep["duration_s"]))
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="One reusable verification run for the MonoMint Web Arcade pages.")
    ap.add_argument("--live", action="store_true", help="check the published GitHub Pages site instead of a local server")
    ap.add_argument("--json", action="store_true", help="print a machine-readable summary instead of the table")
    args = ap.parse_args(argv)

    prepare_env()
    try:
        rep = run(live=args.live)
    except ObservationError as e:
        print("QA could not observe: %s" % e, file=sys.stderr)
        return 2
    except Exception as e:  # noqa: BLE001 - any hard failure is an observation failure
        print("QA could not observe: %s" % short_err(str(e)), file=sys.stderr)
        return 2

    if args.json:
        print(json.dumps(rep, ensure_ascii=False, indent=2))
    else:
        print(print_table(rep))
    return 0 if rep["result"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
