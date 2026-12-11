#!/usr/bin/env python3
"""MonoMint Web Arcade — one reusable verification run for every page.

    python3 tools/qa.py           # local: serve this folder over http.server
    python3 tools/qa.py --live    # https://monomint-lab.github.io/Monomint.Web-Arcade/
    python3 tools/qa.py --json    # machine-readable summary

Exit codes: 0 = pass, 1 = a P0 violation (blocking), 2 = the observation itself failed.
Needs only Python 3 and Playwright (sync API, Chromium); no other package.
"""

import argparse
import functools
import json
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
    {"path": "", "label": "/", "pill": "v1.9.1"},
    {"path": "apps/01-orbit-merge/", "label": "/apps/01-orbit-merge/", "pill": "v1.9.1"},
    {"path": "apps/01-orbit-merge/guide.html", "label": "/apps/01-orbit-merge/guide.html", "pill": "v1.9.1"},
    {"path": "apps/02-salary-2027/", "label": "/apps/02-salary-2027/", "pill": "v1.1.6"},
    {"path": "apps/02-salary-2027/guide.html", "label": "/apps/02-salary-2027/guide.html", "pill": "v1.1.6"},
    {"path": "apps/03-five-sec/", "label": "/apps/03-five-sec/", "pill": "v1.1.0"},
    {"path": "apps/03-five-sec/guide.html", "label": "/apps/03-five-sec/guide.html", "pill": "v1.1.0"},
    {"path": "apps/04-quick-decision/", "label": "/apps/04-quick-decision/", "pill": "v1.1.4"},
    {"path": "apps/04-quick-decision/guide.html", "label": "/apps/04-quick-decision/guide.html", "pill": "v1.1.4"},
    {"path": "apps/05-prompt-builder/", "label": "/apps/05-prompt-builder/", "pill": "v1.1.0"},
    {"path": "apps/05-prompt-builder/guide.html", "label": "/apps/05-prompt-builder/guide.html", "pill": "v1.1.0"},

    {"path": "privacy.html", "label": "/privacy.html", "pill": "v1.9.1"},
    {"path": "terms.html", "label": "/terms.html", "pill": "v1.9.1"},
)
VIEWPORTS = ((390, 844), (320, 640), (1280, 900))
MOBILE = (390, 320)  # where tap targets are measured (1280 is layout + console only)

GAME_PATH = "apps/01-orbit-merge/?mode=daily"
FIVESEC_PATH = "apps/03-five-sec/?challenge=20"
FIVESEC_EXPECT = "도전장: 0.02초(PERFECT) 기록 깨기!"
CALC_PATH = "apps/02-salary-2027/"
CALC_EXPECT = {"2026": "2,611,530", "2027": "2,604,590"}
# Every Korean-mode context pins ko-KR: the site answers in the visitor's own
# language, so an unpinned (en-US) Chromium would check the English page and
# the Korean regression values would look broken.
KO_LOCALE = "ko-KR"

# ?lang=en mode: the three apps that ship a KO/EN switch, the selector that
# proves the page is really in English, and the text it must read.
EN_TARGETS = (
    ("apps/01-orbit-merge/?lang=en", "#startBtn", "Start"),
    ("apps/03-five-sec/?lang=en", "#startBtn", "Start"),
    ("apps/05-prompt-builder/?lang=en", "#dailyBtn", "Fill today's prompt"),
)

QD_PATH = "apps/04-quick-decision/"
QD_RESULTS = ("앞면", "뒷면")
PB_PATH = "apps/05-prompt-builder/"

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

JS_PILL = r"""
() => { const e = document.querySelector('.mm-pill, .st-ver'); return e ? e.textContent.trim() : null; }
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
  const p = document.querySelector('#oscrOver .panel').getBoundingClientRect();
  const b = btn.getBoundingClientRect();
  const cells = ladder ? [...ladder.querySelectorAll('li')] : [];
  const inside = r => r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5
                    && r.left >= s.left - 0.5 && r.right <= s.right + 0.5;
  const out = {
    present: true,
    card_inside_stage: inside(c),
    panel_inside_stage: inside(p),
    overlay_scroll: over.scrollHeight - over.clientHeight,
    btn_w: Math.round(b.width), btn_h: Math.round(b.height),
    btn_text: (btn.textContent || '').trim(),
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

JS_QD = r"""
() => {
  const s = window.quickDecisionSnapshot ? window.quickDecisionSnapshot() : null;
  if (!s) return null;
  return {mode: s.mode, busy: s.busy, last: s.last, items: (s.items || []).length,
          heads: s.heads, tails: s.tails};
}
"""

JS_FIVESEC = r"""
() => {
  const card = document.getElementById('challengeCard');
  const cardTxt = document.getElementById('challengeCardTxt');
  const strip = document.getElementById('challengeStrip');
  const snap = window.fivesecSnapshot ? window.fivesecSnapshot() : null;
  return {
    card: !!card && card.getBoundingClientRect().height > 0,
    cardText: cardTxt ? cardTxt.textContent.trim() : null,
    startVisible: (function () {
      const o = document.getElementById('startOverlay');
      return !!o && o.getBoundingClientRect().height > 0;
    })(),
    state: snap ? snap.state : null,
    challenge: snap ? snap.challenge : null,
    best: localStorage.getItem('fivesec.best')
  };
}
"""


class ObservationError(Exception):
    pass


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
    detail = {"pages": [], "http": {}, "game": {}, "calc": {}}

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
                    if rc.get("overlay_scroll"):
                        failures.append("RESULTCARD %dpx: result panel needs %spx of inner scroll"
                                        % (width, rc.get("overlay_scroll")))
                        rc_detail["ok"] = False
                    if (rc.get("btn_w") or 0) < 44 or (rc.get("btn_h") or 0) < 44:
                        warnings.append("RESULTCARD %dpx: copy button %sx%s is under 44px"
                                        % (width, rc.get("btn_w"), rc.get("btn_h")))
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
                page.wait_for_timeout(700)
                fs["after"] = page.evaluate(JS_FIVESEC)
            except Exception as e:
                failures.append("FIVESEC ?challenge=20: could not observe (%s)" % short_err(str(e)))
            before, after = fs.get("before") or {}, fs.get("after") or {}
            fs_ok = bool(before.get("card")) and before.get("cardText") == FIVESEC_EXPECT \
                and bool(before.get("startVisible")) \
                and after.get("state") == "running" \
                and (before.get("best") or "") == (after.get("best") or "")
            if before and not before.get("card"):
                failures.append("FIVESEC ?challenge=20: challenge card is not visible on the start screen")
            if before and before.get("cardText") != FIVESEC_EXPECT:
                failures.append("FIVESEC ?challenge=20: card text %r != %r" % (before.get("cardText"), FIVESEC_EXPECT))
            if after and after.get("state") != "running":
                failures.append("FIVESEC ?challenge=20: 바로 도전 did not start a run (state=%s)" % after.get("state"))
            if before and after and (before.get("best") or "") != (after.get("best") or ""):
                failures.append("FIVESEC ?challenge=20: best record was overwritten (%s -> %s)" % (before.get("best"), after.get("best")))
            if fs_errs:
                failures.append("FIVESEC ?challenge=20: %d console/page error(s): %s" % (len(fs_errs), short_err(fs_errs[0])))
                fs_ok = False
            detail["fivesec"] = {"ok": fs_ok, **fs, "errors": [short_err(e) for e in fs_errs]}
            page.close()
            ctx.close()

            # 4c. 04-quick-decision smoke: the tool actually runs (v1.1.0 replaced
            #     the static shell) — switch to the coin and one flip must leave a
            #     concrete result, not just an animation.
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
                page.locator("#tab-coin").click()
                page.locator("#actionBtn").click()
                page.wait_for_timeout(1600)
                qd["after"] = page.evaluate(JS_QD)
                qd["text"] = page.locator("#resultText").inner_text().strip()
            except Exception as e:
                failures.append("QUICKDECISION: could not observe (%s)" % short_err(str(e)))
            qd_before, qd_after = qd.get("before") or {}, qd.get("after") or {}
            qd_ok = (
                qd_before.get("mode") == "roulette"
                and qd_after.get("mode") == "coin"
                and qd_after.get("busy") is False
                and (qd.get("text") or "") in QD_RESULTS
                and (qd_after.get("heads", 0) + qd_after.get("tails", 0)) == 1
            )
            if qd and not qd_ok:
                failures.append("QUICKDECISION: coin flip did not produce a result (text=%r after=%r)"
                                % (qd.get("text"), qd_after))
            if qd_errs:
                failures.append("QUICKDECISION: %d console/page error(s): %s" % (len(qd_errs), short_err(qd_errs[0])))
                qd_ok = False
            detail["quickdecision"] = {"ok": qd_ok, **qd, "errors": [short_err(e) for e in qd_errs]}
            page.close()
            ctx.close()

            # 4d. 05-prompt-builder smoke: a preset must fill the five fields,
            #     build the sectioned prompt with the [ ] warning, and copy must
            #     answer with a toast — a static shell fails here.
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            page = ctx.new_page()
            pb_errs = []
            page.on("console", lambda m: pb_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: pb_errs.append(str(e)))
            pb = {}
            try:
                page.goto(base + PB_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(300)
                page.locator('[data-preset="meeting"]').click()
                page.wait_for_timeout(200)
                pb["preview"] = page.locator("#preview").inner_text().strip()
                pb["count"] = page.locator("#qualityCount").inner_text().strip()
                pb["warn"] = page.locator("#qualityWarn").inner_text().strip()
                page.locator("#copyBtn").click()
                page.wait_for_timeout(350)
                pb["toast"] = page.locator("#toast").inner_text().strip()
            except Exception as e:
                failures.append("PROMPTBUILDER: could not observe (%s)" % short_err(str(e)))
            pb_ok = (
                (pb.get("preview") or "").startswith("## 역할")
                and "## 할 일" in (pb.get("preview") or "")
                and "## 지킬 것" in (pb.get("preview") or "")
                and "5칸 중 5칸" in (pb.get("count") or "")
                and "[ ] 자리가 1개" in (pb.get("warn") or "")
                and "복사했어요" in (pb.get("toast") or "")
            )
            if pb and not pb_ok:
                failures.append("PROMPTBUILDER: preset/copy did not work (count=%r warn=%r toast=%r preview=%r)"
                                % (pb.get("count"), pb.get("warn"), pb.get("toast"), (pb.get("preview") or "")[:60]))
            if pb_errs:
                failures.append("PROMPTBUILDER: %d console/page error(s): %s" % (len(pb_errs), short_err(pb_errs[0])))
                pb_ok = False
            detail["promptbuilder"] = {"ok": pb_ok, **pb, "errors": [short_err(e) for e in pb_errs]}
            page.close()
            ctx.close()

            # 4e. English mode (?lang=en): the three apps that ship the KO/EN
            #     switch must really answer in English — <html lang>, the start
            #     button and, for 05, a preset that builds "## Role" — and the
            #     English layout must hold the same three widths with 0 console
            #     errors and 0 horizontal scroll. Any Hangul left in the visible
            #     English page is reported (a dictionary gap, not a crash).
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
                        if path.startswith(PB_PATH) and width == 390:
                            page.locator('[data-preset="meeting"]').click()
                            page.wait_for_timeout(200)
                            rec["preview"] = page.locator("#preview").inner_text().strip()[:40]
                            rec["count"] = page.locator("#qualityCount").inner_text().strip()
                            if not rec["preview"].startswith("## Role"):
                                failures.append("EN PROMPTBUILDER: preview starts %r, not '## Role'"
                                                % rec.get("preview"))
                                en_detail["ok"] = False
                            if "of 5 fields filled" not in (rec.get("count") or ""):
                                failures.append("EN PROMPTBUILDER: quality count %r is not English"
                                                % rec.get("count"))
                                en_detail["ok"] = False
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

            # 5. Calculator regression (monthly 300, nontax 0, family 1).
            #    The condition is built from the app's own defaults: a fresh context
            #    has no storage, and the init script drops the app key anyway, so a
            #    condition saved by an earlier run can never sit in #amount for the
            #    next typing to append to.
            #    The amount is set with fill() (select-all + insert), never with
            #    Ctrl+A: on macOS Chromium Ctrl+A moves the caret to the start of the
            #    line instead of selecting, so "300" was prepended to the default
            #    "4,500" → "3004500" → clamped to the monthly maximum and this check
            #    read 16,196,630 / 16,183,050 on the Mac mini. The 비과세 range input
            #    cannot be typed into, so its value is set with an input event, the
            #    same event the slider fires when a thumb is dragged.
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale=KO_LOCALE)
            ctx.add_init_script("try { localStorage.removeItem('monomint.salary2027.v1'); } catch (e) {}")
            page = ctx.new_page()
            calc_errs = []
            page.on("console", lambda m: calc_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: calc_errs.append(str(e)))
            got = {}
            try:
                page.goto(base + CALC_PATH, wait_until="load", timeout=30000)
                page.wait_for_timeout(400)
                page.get_by_role("button", name="월급", exact=True).click()
                page.locator("#amount").fill("300")
                page.locator("#amount").press("Enter")   # blur → the app re-formats the box
                if page.locator("#amount").input_value().strip() != "300":
                    warnings.append("CALC: fill('300') did not replace #amount (got %r) — set directly"
                                    % page.locator("#amount").input_value())
                    page.locator("#amount").evaluate(
                        "el => { el.value = '300'; el.dispatchEvent(new Event('input', {bubbles: true})); }")
                page.locator("#nontax").evaluate(
                    "el => { el.value = '0'; el.dispatchEvent(new Event('input', {bubbles: true})); }")
                page.wait_for_timeout(400)
                got = {
                    "mode": page.locator("#tabMonthly").get_attribute("aria-pressed"),
                    "family": page.locator("#family").input_value(),
                    "nontax": page.locator("#nontax").input_value(),
                    "amount": page.locator("#amount").input_value(),
                    "2026": page.locator("#net2026").inner_text().strip(),
                    "2027": page.locator("#net2027").inner_text().strip(),
                }
            except Exception as e:
                failures.append("CALC: could not observe (%s)" % short_err(str(e)))
            calc_ok = (got.get("mode") == "true"
                       and got.get("2026") == CALC_EXPECT["2026"]
                       and got.get("2027") == CALC_EXPECT["2027"])
            if got and got.get("mode") != "true":
                failures.append("CALC: 월급 tab was not selected (aria-pressed=%r)" % got.get("mode"))
            if got and (got.get("amount") != "300" or got.get("nontax") != "0"):
                failures.append("CALC: condition did not take (amount=%r nontax=%r)"
                                % (got.get("amount"), got.get("nontax")))
            if got and not calc_ok:
                failures.append("CALC: expected %s / %s, got %s / %s" % (CALC_EXPECT["2026"], CALC_EXPECT["2027"], got.get("2026"), got.get("2027")))
            if got and got.get("family") not in ("1", ""):
                warnings.append("CALC: family=%s (expected 1)" % got.get("family"))
            if calc_errs:
                failures.append("CALC: %d console/page error(s): %s" % (len(calc_errs), short_err(calc_errs[0])))
                calc_ok = False
            detail["calc"] = {"ok": calc_ok, "got": got, "expected": CALC_EXPECT, "errors": [short_err(e) for e in calc_errs]}
            page.close()
            ctx.close()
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
        "fivesec": detail.get("fivesec", {}),
        "quickdecision": detail.get("quickdecision", {}),
        "promptbuilder": detail.get("promptbuilder", {}),
        "en": detail.get("en", {}),
        "calc": detail["calc"],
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
    f = rep.get("fivesec", {})
    lines.append("FIVESEC challenge    %s" % ("ok" if f.get("ok") else "FAIL"))
    q = rep.get("quickdecision", {})
    lines.append("QUICKDECISION coin   %s" % ("ok" if q.get("ok") else "FAIL"))
    pb = rep.get("promptbuilder", {})
    lines.append("PROMPTBUILDER preset %s" % ("ok" if pb.get("ok") else "FAIL"))
    en = rep.get("en", {})
    if en.get("pages"):
        bad = [p for p in en["pages"] if p["lang"] != "en" or p["text"] is None
               or p["errors"] or (p["scroll"] and p["scroll"][0] > p["scroll"][1] + 1)]
        lines.append("EN ?lang=en          %s (%d views)" % ("ok" if not bad else "FAIL", len(en["pages"])))
    c = rep["calc"]
    if c.get("got"):
        lines.append("CALC 2026/2027       %s / %s  %s" % (c["got"].get("2026"), c["got"].get("2027"), "ok" if c.get("ok") else "FAIL"))
    else:
        lines.append("CALC 2026/2027       - / -  FAIL")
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
    ap = argparse.ArgumentParser(description="One reusable verification run for the five MonoMint Web Arcade pages.")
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
