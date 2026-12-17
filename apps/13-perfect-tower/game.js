/* MonoMint · NO.13 퍼펙트 타워 — Game logic (v1.1.0)
   100% vanilla JS + one <canvas>, 0 dependencies, localStorage only.
   Loop: idle → play → over.

   A slab slides across above the tower. Tap (or Space) to drop it: the part
   that hangs past the block below is cut off and falls, so the tower gets
   narrower. Land within 6 units of the block below and it is a PERFECT: the
   slab snaps into line and keeps its width, and every 3 perfects in a row
   grow it back a little. Miss the tower entirely and the round is over.
   Score = floors stacked. The slab speeds up as the tower rises.

   The world is 300 × 400 units (3:4); the canvas maps it to its CSS size.
   KO/EN: every dynamic string goes through the shared switch
   (../../assets/i18n.js). */
(function () {
  'use strict';

  var I18N = window.MonoMintI18n || null;
  function t(key, vars) {
    var s;
    if (I18N) s = I18N.t(key, vars);
    else {
      var d = window.MM_I18N && window.MM_I18N.ko;
      s = (d && d[key] != null) ? d[key] : key;
    }
    if (vars) {
      s = String(s).replace(/\{(\w+)\}/g, function (m, k) {
        return (vars[k] === undefined || vars[k] === null) ? m : String(vars[k]);
      });
    }
    return s;
  }

  var Sfx = window.TowerAudio || null;
  var STORE = 'monomint.tower.v1';
  var APP = '13-perfect-tower';

  /* ---------- tuning (world units, seconds) ---------- */
  var WW = 300;                // world width
  var WH = 400;                // world height in view
  var BH = 22;                 // slab height
  var BASE_W = 180;            // the first slab's width
  var PERFECT_TOL = 6;         // |offset| at or under this is a perfect drop (v1.1.0: 4 → 6,
                               // at least one frame of travel at top speed, so a tap on the
                               // line is not lost to a frame step)
  var GROW_EVERY = 3;          // every this many perfects in a row…
  var GROW = 10;               // …the slab grows back this much (up to BASE_W)
  var SPEED0 = 135;            // units per second before floor 1 (v1.1.0: 150 → 135)
  var SPEED_UP = 4;            // added per floor (v1.1.0: 6 → 4, a longer climb)
  var SPEED_MAX = 330;         // reached on floor 49 (v1.1.0: 390 → 330)
  var OVERSHOOT = 40;          // the slab slides this far past each side
  var GRAVITY = 1500;          // for falling pieces
  var DROP_GUARD_MS = 110;     // a second drop this soon is the same tap
  var AGAIN_MS = 450;          // the result card ignores presses this soon after a miss
  var VIEW_TOP = 0.42;         // the top of the tower sits this far down the view

  function speedFor(floor) { return Math.min(SPEED_MAX, SPEED0 + SPEED_UP * floor); }

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var stage = $('stage');
  var canvas = $('tower');
  var ctx = canvas.getContext ? canvas.getContext('2d') : null;
  var ovStart = $('ovStart');
  var startBtn = $('startBtn');
  var scoreNow = $('scoreNow');
  var comboEl = $('comboVal');
  var vsBanner = $('vsBanner');
  var resultPanel = $('resultPanel');
  var resultScore = $('resultScore');
  var resultGrade = $('resultGrade');
  var resultBest = $('resultBest');
  var resultStats = $('resultStats');
  var resultVs = $('resultVs');
  var newBestBadge = $('newBestBadge');
  var againBtn = $('againBtn');
  var shareBtn = $('shareBtn');
  var bestVal = $('bestVal');
  var playsVal = $('playsVal');
  var perfVal = $('perfVal');
  var soundBtn = $('soundBtn');
  var liveText = $('liveText');

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* old browser */ }

  /* ---------- state ---------- */
  var S = {
    state: 'idle',          // idle | play | over
    blocks: [],             // placed slabs {x, w, hue}; blocks[0] is the base
    mover: null,            // {x, w, dir, hue}
    debris: [],             // falling cut-offs {x, y, w, vx, vy, rot, vr, hue}
    rings: [],              // perfect flashes {x, y, w, t}
    floats: [],             // floating words {text, x, y, t}
    score: 0,
    perfects: 0,
    combo: 0,
    bestCombo: 0,
    cam: 0,                 // world y at the bottom of the view
    camTarget: 0,
    hue0: 200,
    lastDrop: -1e9,
    lastOffset: 0,
    best: 0,
    plays: 0,
    perfTotal: 0,
    muted: false,
    vs: 0,
    newBest: false,
    overAt: 0,
    seed: 0,
    raf: 0,
    last: 0,
    time: 0,
    stars: []
  };

  /* ---------- storage ---------- */
  function clampInt(v, lo, hi) {
    var n = parseInt(v, 10);
    if (isNaN(n)) n = lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object') {
      S.best = clampInt(raw.best, 0, 9999);
      S.plays = clampInt(raw.plays, 0, 1e9);
      S.perfTotal = clampInt(raw.perfects, 0, 1e9);
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ best: S.best, plays: S.plays, perfects: S.perfTotal, muted: S.muted }));
    } catch (e) { /* private mode: the round still counts on screen */ }
  }

  /* ?vs=37 → a friend's 37 floors to beat */
  function readVs() {
    try {
      var m = /[?&]vs=(\d{1,4})(?:&|$)/.exec(window.location.search || '');
      if (m) {
        var n = parseInt(m[1], 10);
        if (n >= 1 && n <= 9999) return n;
      }
    } catch (e) { /* no query */ }
    return 0;
  }

  /* ---------- helpers ---------- */
  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params);
    } catch (e) { /* analytics must never break a round */ }
  }

  function buzz(p) {
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not on this device */ }
  }

  function now() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function rand() {
    S.seed = (S.seed + 0x6D2B79F5) | 0;
    var x = S.seed;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  function gradeKey(n) {
    if (n >= 60) return 'grade.sky';
    if (n >= 40) return 'grade.landmark';
    if (n >= 25) return 'grade.tower';
    if (n >= 12) return 'grade.building';
    return 'grade.base';
  }

  function top() { return S.blocks[S.blocks.length - 1]; }

  /* ---------- flow ---------- */
  function startRound() {
    if (!S.seed) S.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
    S.hue0 = Math.floor(rand() * 360);
    S.blocks = [{ x: (WW - BASE_W) / 2, w: BASE_W, hue: S.hue0 }];
    S.debris = [];
    S.rings = [];
    S.floats = [];
    S.score = 0;
    S.perfects = 0;
    S.combo = 0;
    S.bestCombo = 0;
    S.cam = 0;
    S.camTarget = 0;
    S.lastDrop = -1e9;
    S.lastOffset = 0;
    S.newBest = false;
    S.state = 'play';
    ovStart.classList.add('hidden');
    resultPanel.hidden = true;
    stage.classList.remove('is-over');
    stage.classList.add('is-play');
    spawn();
    renderHud();
    renderNow();
    if (Sfx) Sfx.go();
    track('game_start', { app: APP, vs: S.vs ? 1 : 0 });
    loop();
  }

  function spawn() {
    var tp = top();
    var fromLeft = S.blocks.length % 2 === 1;
    S.mover = {
      x: fromLeft ? -OVERSHOOT : WW + OVERSHOOT - tp.w,
      w: tp.w,
      dir: fromLeft ? 1 : -1,
      hue: (S.hue0 + S.blocks.length * 9) % 360
    };
  }

  /* drop the slab where it is; returns 'perfect', 'cut' or 'miss' */
  function drop() {
    if (S.state !== 'play' || !S.mover) return 'ignored';
    var tnow = now();
    if (tnow - S.lastDrop < DROP_GUARD_MS) return 'ignored';
    S.lastDrop = tnow;
    var tp = top();
    var m = S.mover;
    var offset = m.x - tp.x;
    S.lastOffset = offset;
    var y = S.blocks.length * BH;
    var result;

    if (Math.abs(offset) <= PERFECT_TOL) {
      /* perfect: snap into line, keep the width, maybe grow */
      S.perfects++;
      S.combo++;
      if (S.combo > S.bestCombo) S.bestCombo = S.combo;
      var w = tp.w;
      var grew = false;
      if (S.combo % GROW_EVERY === 0 && w < BASE_W) {
        var add = Math.min(GROW, BASE_W - w);
        w += add;
        grew = true;
      }
      var nx = tp.x - (w - tp.w) / 2;
      nx = Math.max(-OVERSHOOT / 2, Math.min(WW + OVERSHOOT / 2 - w, nx));
      S.blocks.push({ x: nx, w: w, hue: m.hue });
      S.rings.push({ x: nx, y: y, w: w, t: 0 });
      S.floats.push({ text: S.combo >= 2 ? t('perfectN', { n: S.combo }) : t('perfect'), x: nx + w / 2, y: y + BH * 2.2, t: 0 });
      if (Sfx) { Sfx.perfect(S.combo); if (grew) Sfx.grow(); }
      buzz(grew ? [10, 30, 10] : 12);
      result = 'perfect';
    } else {
      var left = Math.max(tp.x, m.x);
      var right = Math.min(tp.x + tp.w, m.x + m.w);
      var overlap = right - left;
      if (overlap <= 0) {
        /* nothing under it: the slab falls and the round ends */
        S.debris.push({ x: m.x, y: y, w: m.w, vx: m.dir * 40, vy: 0, rot: 0, vr: m.dir * 2.4, hue: m.hue });
        S.mover = null;
        S.combo = 0;
        if (Sfx) Sfx.miss();
        buzz([40, 60, 40]);
        end();
        return 'miss';
      }
      /* cut: keep the part over the tower, the rest falls on its own side */
      var cutX = offset > 0 ? right : m.x;
      var cutW = m.w - overlap;
      S.debris.push({ x: cutX, y: y, w: cutW, vx: (offset > 0 ? 1 : -1) * 60, vy: 40, rot: 0, vr: (offset > 0 ? 1 : -1) * 3, hue: m.hue });
      S.blocks.push({ x: left, w: overlap, hue: m.hue });
      S.combo = 0;
      if (Sfx) Sfx.cut(overlap / BASE_W);
      buzz(8);
      result = 'cut';
    }

    S.score = S.blocks.length - 1;
    S.camTarget = Math.max(0, S.blocks.length * BH - WH * (1 - VIEW_TOP));
    if (liveText) liveText.textContent = t('a11y.floor', { n: S.score });
    pop(scoreNow);
    renderNow();
    spawn();
    return result;
  }

  function end() {
    if (S.state !== 'play') return;
    S.state = 'over';
    S.overAt = Date.now();
    S.score = S.blocks.length - 1;
    S.plays++;
    S.perfTotal += S.perfects;
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    save();
    stage.classList.remove('is-play');
    stage.classList.add('is-over');
    track('game_over', { app: APP, score: S.score, cause: 'miss', perfects: S.perfects, combo: S.bestCombo });
    renderHud();
    renderNow();
    renderResult();
    if (liveText) liveText.textContent = t('a11y.over', { n: S.score });
    /* the result card follows once the falling slab has had a moment */
    setTimeout(function () {
      try {
        if (resultPanel.scrollIntoView && !reduceMotion) resultPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) { /* old browser */ }
    }, 350);
  }

  /* advance the world by dt seconds (frame loop and QA hook) */
  function step(dt) {
    S.time += dt;
    if (S.state === 'play' && S.mover) {
      var m = S.mover;
      var v = speedFor(S.blocks.length);
      m.x += m.dir * v * dt;
      var minX = -OVERSHOOT;
      var maxX = WW + OVERSHOOT - m.w;
      if (m.x > maxX) { m.x = maxX - (m.x - maxX); m.dir = -1; }
      if (m.x < minX) { m.x = minX + (minX - m.x); m.dir = 1; }
    }
    for (var i = S.debris.length - 1; i >= 0; i--) {
      var d = S.debris[i];
      d.vy -= GRAVITY * dt;
      d.y += d.vy * dt;
      d.x += d.vx * dt;
      d.rot += d.vr * dt;
      if (d.y < S.cam - 200) S.debris.splice(i, 1);
    }
    for (var r = S.rings.length - 1; r >= 0; r--) {
      S.rings[r].t += dt;
      if (S.rings[r].t > 0.6) S.rings.splice(r, 1);
    }
    for (var f = S.floats.length - 1; f >= 0; f--) {
      S.floats[f].t += dt;
      if (S.floats[f].t > 0.9) S.floats.splice(f, 1);
    }
    var k = reduceMotion ? 1 : Math.min(1, dt * 6);
    S.cam += (S.camTarget - S.cam) * k;
  }

  function busy() {
    return S.state === 'play' || S.debris.length > 0 || S.rings.length > 0 || S.floats.length > 0 ||
      Math.abs(S.camTarget - S.cam) > 0.5;
  }

  function loop() {
    if (S.raf) return;
    S.last = now();
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    var frame = function () {
      S.raf = 0;
      var n = now();
      var dt = Math.min(0.05, Math.max(0, (n - S.last) / 1000));   // a background tab stops the slab
      S.last = n;
      step(dt);
      draw();
      if (busy()) S.raf = raf(frame);
    };
    S.raf = raf(frame);
  }

  /* ---------- drawing ---------- */
  var cssW = WW;
  function layout() {
    if (!ctx) return;
    var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: WW };
    cssW = Math.max(1, Math.round(rect.width || WW));
    var cssH = Math.round(cssW * WH / WW);
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr * cssW / WW, 0, 0, dpr * cssW / WW, 0, 0);
    draw();
  }

  function lerp(a, b, k) { return a + (b - a) * k; }
  function mix(c1, c2, k) {
    return 'rgb(' + Math.round(lerp(c1[0], c2[0], k)) + ',' + Math.round(lerp(c1[1], c2[1], k)) + ',' + Math.round(lerp(c1[2], c2[2], k)) + ')';
  }
  /* the sky by height: a peach dusk, then lilac, then a starry night */
  var SKY = [
    { at: 0, top: [255, 158, 196], bot: [255, 214, 170] },
    { at: 25, top: [150, 120, 230], bot: [255, 160, 190] },
    { at: 50, top: [40, 34, 110], bot: [120, 92, 200] },
    { at: 80, top: [10, 10, 38], bot: [36, 30, 100] }
  ];
  function skyAt(floor) {
    for (var i = 0; i < SKY.length - 1; i++) {
      var a = SKY[i], b = SKY[i + 1];
      if (floor <= b.at) {
        var k = Math.max(0, (floor - a.at) / (b.at - a.at));
        return { top: mix(a.top, b.top, k), bot: mix(a.bot, b.bot, k), night: i >= 1 ? (i === 1 ? k * 0.4 : 0.4 + k * 0.6) : 0 };
      }
    }
    var l = SKY[SKY.length - 1];
    return { top: mix(l.top, l.top, 0), bot: mix(l.bot, l.bot, 0), night: 1 };
  }

  function sy(y) { return WH - (y - S.cam); }

  function slab(x, y, w, hue, alpha) {
    var yTop = sy(y + BH);
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = 'hsl(' + hue + ', 72%, 66%)';
    ctx.fillRect(x, yTop, w, BH);
    ctx.fillStyle = 'hsl(' + hue + ', 85%, 80%)';
    ctx.fillRect(x, yTop, w, 4);
    ctx.fillStyle = 'hsla(' + hue + ', 60%, 38%, .35)';
    ctx.fillRect(x, yTop + BH - 4, w, 4);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    for (var wx = x + 10; wx < x + w - 6; wx += 16) ctx.fillRect(wx, yTop + 8, 6, 7);
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!ctx) return;
    var floor = S.blocks.length - 1;
    var sky = skyAt(Math.max(0, floor));
    var g = ctx.createLinearGradient(0, 0, 0, WH);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WW, WH);

    /* stars come out as the tower climbs */
    if (sky.night > 0.02) {
      for (var i = 0; i < S.stars.length; i++) {
        var st = S.stars[i];
        var tw = 0.55 + 0.45 * Math.sin(S.time * st.s + st.p);
        ctx.globalAlpha = sky.night * tw;
        ctx.fillStyle = '#fff8e8';
        ctx.fillRect(st.x, st.y, st.r, st.r);
      }
      ctx.globalAlpha = 1;
    }

    /* a low sun and soft hills near the ground */
    var groundY = sy(0);
    if (groundY < WH + 140) {
      ctx.fillStyle = 'rgba(255, 236, 200, .85)';
      ctx.beginPath();
      ctx.arc(WW * 0.74, groundY - 70, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e98aa8';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.quadraticCurveTo(60, groundY - 46, 130, groundY - 18);
      ctx.quadraticCurveTo(210, groundY - 58, WW, groundY - 22);
      ctx.lineTo(WW, WH + 200);
      ctx.lineTo(0, WH + 200);
      ctx.fill();
      ctx.fillStyle = '#b8679a';
      ctx.fillRect(0, groundY, WW, WH + 200);
    }

    /* the tower */
    var first = Math.max(0, Math.floor((S.cam - BH) / BH));
    for (var b = first; b < S.blocks.length; b++) {
      var bl = S.blocks[b];
      var yb = b * BH;
      if (sy(yb + BH) > WH + BH) continue;
      if (b === 0) {
        ctx.fillStyle = '#6f3e7a';
        ctx.fillRect(bl.x, sy(BH), bl.w, BH);
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.fillRect(bl.x, sy(BH), bl.w, 3);
      } else {
        slab(bl.x, (b - 1) * BH + BH, bl.w, bl.hue);
      }
    }

    /* perfect flashes */
    for (var r = 0; r < S.rings.length; r++) {
      var ring = S.rings[r];
      var k = ring.t / 0.6;
      var grow = 4 + k * 18;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = '#fffbe8';
      ctx.lineWidth = 3;
      ctx.strokeRect(ring.x - grow, sy(ring.y + BH) - grow, ring.w + grow * 2, BH + grow * 2);
      ctx.globalAlpha = 1;
    }

    /* falling pieces */
    for (var d = 0; d < S.debris.length; d++) {
      var p = S.debris[d];
      ctx.save();
      ctx.translate(p.x + p.w / 2, sy(p.y + BH / 2));
      ctx.rotate(p.rot);
      ctx.fillStyle = 'hsl(' + p.hue + ', 62%, 58%)';
      ctx.fillRect(-p.w / 2, -BH / 2, p.w, BH);
      ctx.restore();
    }

    /* the sliding slab, with a soft guide shadow on the tower top */
    if (S.state === 'play' && S.mover) {
      var m = S.mover;
      var my = S.blocks.length * BH;
      ctx.fillStyle = 'rgba(40, 20, 70, .16)';
      ctx.fillRect(m.x, sy(my), m.w, 3);
      slab(m.x, my, m.w, m.hue);
    }

    /* PERFECT words */
    ctx.textAlign = 'center';
    ctx.font = '900 16px system-ui, -apple-system, "Segoe UI", sans-serif';
    for (var f = 0; f < S.floats.length; f++) {
      var fl = S.floats[f];
      ctx.globalAlpha = 1 - fl.t / 0.9;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(60, 20, 80, .55)';
      ctx.lineWidth = 3;
      var fy = sy(fl.y) - fl.t * 26;
      ctx.strokeText(fl.text, fl.x, fy);
      ctx.fillText(fl.text, fl.x, fy);
      ctx.globalAlpha = 1;
    }
  }

  function makeStars() {
    S.stars = [];
    var seed = 9137;
    function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 46; i++) {
      S.stars.push({ x: r() * WW, y: r() * WH * 0.8, r: r() < 0.2 ? 2 : 1.2, s: 1 + r() * 2.5, p: r() * 6 });
    }
  }

  /* ---------- input ---------- */
  function onDrop(e) {
    if (S.state !== 'play') return;
    if (e && e.preventDefault) e.preventDefault();
    drop();
  }
  /* v1.1.0: the whole stage takes the tap (not just the canvas), so a press
     on the score or on the margin beside a narrow canvas still drops.
     Buttons and links inside the stage keep their own job. */
  function onStageDown(e) {
    var el = e && e.target;
    while (el && el !== stage) {
      var tag = el.tagName ? String(el.tagName).toLowerCase() : '';
      if (tag === 'button' || tag === 'a' || tag === 'input') return;
      el = el.parentNode;
    }
    onDrop(e);
  }
  (stage || canvas).addEventListener('pointerdown', onStageDown);
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', function (e) {
      if (S.state !== 'play') return;
      if (e.key === ' ' || e.key === 'Enter' || e.code === 'Space') onDrop(e);
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) S.last = now();
    });
  }

  startBtn.addEventListener('click', function () {
    if (Sfx) Sfx.unlock();
    startRound();
  });
  againBtn.addEventListener('click', function () {
    if (S.state === 'over' && Date.now() - S.overAt < AGAIN_MS) return;
    if (Sfx) Sfx.unlock();
    startRound();
    track('again', { app: APP });
  });

  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      if (Sfx) { Sfx.unlock(); Sfx.setMuted(S.muted); }
      save();
      renderHud();
    });
  }

  /* ---------- render (HTML) ---------- */
  function renderHud() {
    bestVal.textContent = S.best > 0 ? String(S.best) : '—';
    playsVal.textContent = String(S.plays);
    perfVal.textContent = String(S.perfTotal);
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', S.muted ? 'false' : 'true');
      soundBtn.setAttribute('aria-label', S.muted ? t('a11y.soundOn') : t('a11y.soundOff'));
      soundBtn.classList.toggle('is-muted', S.muted);
    }
    if (vsBanner) {
      vsBanner.hidden = !S.vs;
      if (S.vs) vsBanner.textContent = t('vs.banner', { vs: S.vs });
    }
  }

  function renderNow() {
    scoreNow.textContent = String(S.score);
    comboEl.textContent = S.combo >= 2 ? t('combo', { n: S.combo }) : '';
    comboEl.hidden = S.combo < 2;
  }

  function pop(el) {
    if (reduceMotion || !el) return;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
  }

  function renderResult() {
    resultPanel.hidden = false;
    resultScore.textContent = t('result.count', { n: S.score });
    resultGrade.textContent = t(gradeKey(S.score));
    resultBest.textContent = S.best > 0 ? t('result.best', { best: S.best }) : t('result.noBest');
    resultStats.textContent = t('result.stats', { p: S.perfects, c: S.bestCombo });
    newBestBadge.hidden = !(S.newBest && S.score > 0);
    if (S.vs) {
      resultVs.hidden = false;
      resultVs.textContent = S.score > S.vs
        ? t('vs.win', { vs: S.vs })
        : (S.score === S.vs ? t('vs.tie', { vs: S.vs }) : t('vs.lose', { vs: S.vs, gap: S.vs - S.score }));
      resultVs.classList.toggle('is-win', S.score > S.vs);
    } else {
      resultVs.hidden = true;
    }
  }

  /* ---------- share: a dare link with my floors ---------- */
  function shareUrl() {
    var base;
    try { base = window.location.origin + window.location.pathname; }
    catch (e) { base = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/13-perfect-tower/'; }
    return base + '?vs=' + S.score;
  }

  function shareResult() {
    if (S.state !== 'over') return;
    var url = shareUrl();
    var text = t('share.text', { n: S.score, grade: t(gradeKey(S.score)) });
    var done = function (method) {
      var old = shareBtn.textContent;
      if (method === 'clipboard') {
        shareBtn.textContent = t('copied');
        setTimeout(function () { shareBtn.textContent = old; }, 1600);
      }
      track('share_result', { app: APP, method: method, score: S.score });
    };
    if (navigator.share && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
      navigator.share({ title: t('doc.title'), text: text, url: url })
        .then(function () { done('share_link'); }, function () { /* the user closed the sheet */ });
      return;
    }
    var full = text + ' ' + url;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(function () { done('clipboard'); }, function () { fallbackCopy(full, done); });
    } else {
      fallbackCopy(full, done);
    }
  }

  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done('clipboard');
    } catch (e) { /* nothing else to try; the count stays on screen */ }
  }

  shareBtn.addEventListener('click', shareResult);

  /* ---------- QA hook (no visible UI) ---------- */
  window.__tower = {
    get state() { return S.state; },
    get score() { return S.score; },
    get floors() { return S.blocks.length - 1; },
    get perfects() { return S.perfects; },
    get combo() { return S.combo; },
    get bestCombo() { return S.bestCombo; },
    get width() { return S.mover ? S.mover.w : (S.blocks.length ? top().w : 0); },
    get topX() { return S.blocks.length ? top().x : 0; },
    get topW() { return S.blocks.length ? top().w : 0; },
    get moverX() { return S.mover ? S.mover.x : null; },
    get speed() { return speedFor(S.blocks.length); },
    get debris() { return S.debris.length; },
    get cam() { return S.cam; },
    get camTarget() { return S.camTarget; },
    get lastOffset() { return S.lastOffset; },
    get best() { return S.best; },
    get plays() { return S.plays; },
    get perfTotal() { return S.perfTotal; },
    get vs() { return S.vs; },
    get newBest() { return S.newBest; },
    speedFor: speedFor,
    BASE_W: BASE_W,
    PERFECT_TOL: PERFECT_TOL,
    setSeed: function (n) { S.seed = n | 0; return S.seed; },
    start: function () { startRound(); return S.state; },
    /* dropAt(offset): move the slab to the top block's x + offset, then drop */
    dropAt: function (offset) {
      if (S.state !== 'play' || !S.mover) return 'ignored';
      S.mover.x = top().x + (Number(offset) || 0);
      S.lastDrop = -1e9;
      return drop();
    },
    perfect: function () { return this.dropAt(0); },
    drop: function () { S.lastDrop = -1e9; return drop(); },
    tick: function (ms) {
      var left = Math.max(0, Number(ms) || 0);
      while (left > 0) {
        var d = Math.min(50, left);
        step(d / 1000);
        left -= d;
      }
      draw();
      return S.state;
    },
    reset: function () {
      S.state = 'idle';
      S.mover = null;
      ovStart.classList.remove('hidden');
      resultPanel.hidden = true;
      stage.classList.remove('is-over', 'is-play');
      return true;
    }
  };

  /* ---------- boot ---------- */
  load();
  S.vs = readVs();
  makeStars();
  S.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
  S.hue0 = Math.floor(rand() * 360);
  /* a short sample tower sits under the start card */
  S.blocks = [{ x: (WW - BASE_W) / 2, w: BASE_W, hue: S.hue0 }];
  for (var k = 1; k <= 4; k++) {
    var pw = BASE_W - k * 14;
    S.blocks.push({ x: (WW - pw) / 2 + (k % 2 ? 6 : -5), w: pw, hue: (S.hue0 + k * 9) % 360 });
  }
  S.seed = 0;
  renderHud();
  renderNow();
  layout();
  window.addEventListener('resize', layout);
  if (typeof ResizeObserver === 'function') {
    try { new ResizeObserver(layout).observe(canvas); } catch (e) { /* resize event still works */ }
  }
  if (I18N && I18N.onChange) {
    I18N.onChange(function () {
      renderHud();
      renderNow();
      if (S.state === 'over') renderResult();
      draw();
    });
  }
})();
