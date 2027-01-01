/* MonoMint · NO.13 퍼펙트 타워 — Game logic (v1.4.0)
   100% vanilla JS + one <canvas>, 0 dependencies, localStorage only.
   Loop: idle → play → over.

   A slab slides across above the tower. Tap (or Space) to drop it: the part
   that hangs past the block below is cut off and falls, so the tower gets
   narrower. Land within 6 units of the block below and it is a PERFECT: the
   slab snaps into line and keeps its width, and every 3 perfects in a row
   grow it back a little. Miss the tower entirely and the round is over.
   Score = floors stacked. The slab speeds up as the tower rises.

   v1.2.0 — feel pass (no rule change to the numbers above except the extra
   cue when a cut lands just past the line):
   · spark / dust / confetti particles, landing squash, a spring kick on the
     whole tower and a micro screen shake (all turned down for reduce-motion)
   · FEVER from 3 perfects in a row: rainbow-gold slab, pulsing combo chip
   · "so close" cue for a cut within 14 units, NEW BEST celebration the
     moment the running floor count passes the old record
   · the sky climbs through four altitude bands: above the clouds (10F),
     stratosphere (20F, moon), aurora (35F), outer space (50F, ringed planet)
   · dashed alignment guides light up gold while the slab is inside the
     perfect window, and a speed trail follows the slab

   v1.4.0 — design polish only (no rule, number, save key or input change):
   · the sky gets a sun halo, layered hills and a golden horizon line; the
     slabs become bevelled glass-like blocks with gloss, edge shine and
     windows, and the base sits on a gold-trimmed plinth
   · the landing pad glows while the slab is inside the PERFECT window, and
     a soft vignette frames the stage
   · the start / again buttons start the light dusk BGM (audio.js v1.4.0)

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
  var CLOSE_TOL = 14;          // a cut this close to the line gets the "so close" cue (v1.2.0)
  var FEVER_AT = 3;            // this many perfects in a row turns on FEVER (v1.2.0)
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

  /* altitude bands shown in the sky (floor → name key) */
  var STAGES = [
    { at: 10, key: 'stage.clouds' },
    { at: 20, key: 'stage.strato' },
    { at: 35, key: 'stage.aurora' },
    { at: 50, key: 'stage.space' }
  ];

  function speedFor(floor) { return Math.min(SPEED_MAX, SPEED0 + SPEED_UP * floor); }

  function stageAt(floor) {
    var idx = -1;
    for (var i = 0; i < STAGES.length; i++) if (floor >= STAGES[i].at) idx = i;
    return idx;
  }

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
    blocks: [],             // placed slabs {x, w, hue, at}; blocks[0] is the base
    mover: null,            // {x, w, dir, hue}
    debris: [],             // falling cut-offs {x, y, w, vx, vy, rot, vr, hue}
    parts: [],              // sparks / dust / confetti {x, y, vx, vy, g, life, max, size, col, rot, vr, shape}
    rings: [],              // perfect flashes {x, y, w, t, gold, big, soft}
    floats: [],             // floating words {text, x, y, t, max, size, color, stroke, rise}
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
    bestAtStart: 0,
    beatBest: false,
    stageIdx: -1,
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
    shake: 0,               // screen shake amplitude (world units), decays
    kick: 0,                // whole-tower landing spring (world units, + = pushed down)
    kickV: 0,
    feverAcc: 0,
    stars: [],
    clouds: []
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

  function trimParts() {
    while (S.parts.length > 150) S.parts.shift();
  }

  /* ---------- particles ---------- */
  function burstSparks(x, y, n, power, speed) {
    if (reduceMotion) n = Math.min(n, 4);
    var cols = ['#fff4e6', '#ffd36e', '#ffb38a', '#ff8fc0'];
    for (var i = 0; i < n; i++) {
      var a = Math.PI * (0.12 + 0.76 * rand());
      var sp = (speed || 170) * (0.45 + rand() * 0.75) * (power || 1);
      S.parts.push({
        x: x + (rand() - 0.5) * 24, y: y + (rand() - 0.5) * 4,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        g: -360, life: 0.35 + rand() * 0.35, max: 0.7,
        size: 2 + rand() * 2.6, col: cols[Math.floor(rand() * cols.length)],
        rot: 0, vr: 0, shape: 'spark'
      });
    }
    trimParts();
  }

  function burstDust(x, y, n, power) {
    if (reduceMotion) n = Math.min(n, 3);
    for (var i = 0; i < n; i++) {
      var dir = rand() < 0.5 ? -1 : 1;
      S.parts.push({
        x: x + (rand() - 0.5) * 8, y: y + (rand() - 0.5) * 6,
        vx: dir * (20 + rand() * 60) * (power || 1), vy: 10 + rand() * 50,
        g: -90, life: 0.4 + rand() * 0.35, max: 0.75,
        size: 3 + rand() * 4, col: 'rgba(255, 236, 220, .75)',
        rot: 0, vr: 0, shape: 'dust'
      });
    }
    trimParts();
  }

  function burstConfetti(n) {
    var cols = ['#ffd36e', '#ffb38a', '#ff8fc0', '#8ff0c8', '#fff4e6'];
    for (var i = 0; i < n; i++) {
      S.parts.push({
        x: 16 + rand() * (WW - 32), y: S.cam + WH * (0.9 + rand() * 0.12),
        vx: (rand() - 0.5) * 50, vy: -(30 + rand() * 90),
        g: -280, life: 0.9 + rand() * 0.5, max: 1.4,
        size: 3.5 + rand() * 3, col: cols[i % cols.length],
        rot: rand() * 6, vr: (rand() - 0.5) * 12, shape: 'confetti'
      });
    }
    trimParts();
  }

  /* ---------- flow ---------- */
  function startRound() {
    if (!S.seed) S.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
    S.hue0 = Math.floor(rand() * 360);
    S.blocks = [{ x: (WW - BASE_W) / 2, w: BASE_W, hue: S.hue0 }];
    S.debris = [];
    S.parts = [];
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
    S.bestAtStart = S.best;
    S.beatBest = false;
    S.stageIdx = -1;
    S.shake = 0;
    S.kick = 0;
    S.kickV = 0;
    S.feverAcc = 0;
    S.state = 'play';
    ovStart.classList.add('hidden');
    resultPanel.hidden = true;
    stage.classList.remove('is-over', 'is-fever');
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

  function stageCue(i) {
    var st = STAGES[i];
    if (!st) return;
    var name = t(st.key);
    var msg = t('stage.enter', { name: name });
    var y0 = S.camTarget + WH * 0.70;
    S.floats.push({ text: msg, x: WW / 2, y: y0, t: 0, max: 1.5, size: 20, color: '#fff6e0', stroke: 'rgba(60, 20, 80, .7)', rise: 10 });
    S.rings.push({ x: 20, y: S.camTarget + WH * (1 - VIEW_TOP) - BH, w: WW - 40, t: 0, gold: true, big: true, soft: true });
    if (Sfx) Sfx.stage(i);
    if (liveText) liveText.textContent = msg;
  }

  function bestCue() {
    var y0 = S.camTarget + WH * 0.70;
    S.floats.push({ text: t('beatBest'), x: WW / 2, y: y0, t: 0, max: 1.5, size: 22, color: '#ffe38f', stroke: 'rgba(70, 20, 60, .75)', rise: 14 });
    if (reduceMotion) burstSparks(WW / 2, S.camTarget + WH * 0.6, 6, 1, 140);
    else burstConfetti(26);
    S.shake = Math.max(S.shake, reduceMotion ? 0 : 2);
    if (Sfx) Sfx.best();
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
      var add = 0;
      if (S.combo % GROW_EVERY === 0 && w < BASE_W) {
        add = Math.min(GROW, BASE_W - w);
        w += add;
        grew = true;
      }
      var nx = tp.x - (w - tp.w) / 2;
      nx = Math.max(-OVERSHOOT / 2, Math.min(WW + OVERSHOOT / 2 - w, nx));
      S.blocks.push({ x: nx, w: w, hue: m.hue, at: S.time });
      var fever = S.combo >= FEVER_AT;
      var cx = nx + w / 2;
      S.rings.push({ x: nx, y: y, w: w, t: 0, gold: fever, big: grew });
      if (grew) S.rings.push({ x: nx, y: y, w: w, t: -0.07, gold: true, big: true });
      S.floats.push({
        text: S.combo >= 2 ? t('perfectN', { n: S.combo }) : t('perfect'),
        x: cx, y: y + BH * 2.2, t: 0, max: 0.9, size: 16, color: '#ffffff', stroke: 'rgba(60, 20, 80, .55)', rise: 26
      });
      if (grew) {
        S.floats.push({ text: t('growN', { n: add }), x: cx, y: y + BH * 1.05, t: 0, max: 0.95, size: 11, color: '#ffe9a8', stroke: 'rgba(60, 20, 80, .62)', rise: 12 });
        burstSparks(cx, y + BH, 22, 1.25, 210);
      } else {
        burstSparks(cx, y + BH, fever ? 14 : 9, 1, 170);
      }
      if (S.combo === FEVER_AT) {
        S.floats.push({ text: t('fever'), x: cx, y: y + BH * 4.0, t: 0, max: 1.05, size: 22, color: '#ffe38f', stroke: 'rgba(80, 20, 60, .7)', rise: 16 });
      }
      S.kickV += reduceMotion ? 0 : (grew ? 150 : 110);
      S.shake = Math.max(S.shake, reduceMotion ? 0 : (grew ? 2.4 : 1.4));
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
        burstDust(m.x + m.w / 2, y + BH / 2, 10, 1.4);
        S.mover = null;
        S.combo = 0;
        S.shake = Math.max(S.shake, reduceMotion ? 0 : 6.5);
        if (Sfx) Sfx.miss();
        buzz([40, 60, 40]);
        end();
        return 'miss';
      }
      /* cut: keep the part over the tower, the rest falls on its own side */
      var cutX = offset > 0 ? right : m.x;
      var cutW = m.w - overlap;
      S.debris.push({ x: cutX, y: y, w: cutW, vx: (offset > 0 ? 1 : -1) * 60, vy: 40, rot: 0, vr: (offset > 0 ? 1 : -1) * 3, hue: m.hue });
      S.blocks.push({ x: left, w: overlap, hue: m.hue, at: S.time });
      S.combo = 0;
      var near = Math.abs(offset) <= CLOSE_TOL;
      var edgeX = offset > 0 ? right : left;
      burstDust(edgeX, y + BH * 0.65, near ? 4 : 7, near ? 0.7 : 1);
      if (near) {
        S.floats.push({ text: t('soClose'), x: left + overlap / 2, y: y + BH * 2.2, t: 0, max: 0.85, size: 15, color: '#ffd0c8', stroke: 'rgba(80, 20, 60, .62)', rise: 20 });
        S.shake = Math.max(S.shake, reduceMotion ? 0 : 1.0);
        S.kickV += reduceMotion ? 0 : 70;
      } else {
        S.shake = Math.max(S.shake, reduceMotion ? 0 : Math.min(4.6, 1.2 + cutW / 14));
        S.kickV += reduceMotion ? 0 : Math.min(220, 90 + cutW * 1.6);
      }
      if (Sfx) { Sfx.cut(overlap / BASE_W); if (near) Sfx.soClose(); }
      buzz(8);
      result = 'cut';
    }

    S.score = S.blocks.length - 1;
    S.camTarget = Math.max(0, S.blocks.length * BH - WH * (1 - VIEW_TOP));
    var si = stageAt(S.score);
    if (si > S.stageIdx) {
      S.stageIdx = si;
      stageCue(si);
    }
    if (!S.beatBest && S.bestAtStart > 0 && S.score > S.bestAtStart) {
      S.beatBest = true;
      bestCue();
    }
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
    stage.classList.remove('is-play', 'is-fever');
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
      /* a faint spark trail while FEVER is on */
      if (S.combo >= FEVER_AT && !reduceMotion) {
        S.feverAcc += dt;
        while (S.feverAcc >= 0.06) {
          S.feverAcc -= 0.06;
          S.parts.push({
            x: m.x + (m.dir > 0 ? 0 : m.w) + (rand() - 0.5) * 6,
            y: S.blocks.length * BH + rand() * BH,
            vx: -m.dir * (10 + rand() * 20), vy: 6 + rand() * 20,
            g: -40, life: 0.25 + rand() * 0.2, max: 0.45,
            size: 1.6 + rand() * 1.8, col: rand() < 0.5 ? '#ffe38f' : '#fff4e6',
            rot: 0, vr: 0, shape: 'spark'
          });
        }
        trimParts();
      }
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
      if (S.rings[r].t > 0.75) S.rings.splice(r, 1);
    }
    for (var f = S.floats.length - 1; f >= 0; f--) {
      S.floats[f].t += dt;
      if (S.floats[f].t > (S.floats[f].max || 0.9)) S.floats.splice(f, 1);
    }
    for (var pi = S.parts.length - 1; pi >= 0; pi--) {
      var q = S.parts[pi];
      q.vy += q.g * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.vr * dt;
      q.life -= dt;
      if (q.life <= 0 || q.y < S.cam - 220) S.parts.splice(pi, 1);
    }
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * (14 + S.shake * 8));
    if (Math.abs(S.kick) > 0.01 || Math.abs(S.kickV) > 0.01) {
      S.kickV += (-S.kick * 240 - S.kickV * 20) * dt;
      S.kick += S.kickV * dt;
      if (Math.abs(S.kick) < 0.02 && Math.abs(S.kickV) < 0.2) { S.kick = 0; S.kickV = 0; }
    }
    var k = reduceMotion ? 1 : Math.min(1, dt * 6);
    S.cam += (S.camTarget - S.cam) * k;
  }

  function busy() {
    return S.state === 'play' || S.debris.length > 0 || S.rings.length > 0 || S.floats.length > 0 ||
      S.parts.length > 0 || S.shake > 0.05 || Math.abs(S.kick) > 0.05 ||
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

  /* the sky by height (v1.2.0): peach dusk → above the clouds → stratosphere
     → deep aurora night → outer space */
  var SKY = [
    { at: 0, top: [255, 158, 196], bot: [255, 214, 170], night: 0 },
    { at: 10, top: [236, 146, 204], bot: [255, 184, 172], night: 0.06 },
    { at: 20, top: [116, 92, 214], bot: [214, 132, 196], night: 0.38 },
    { at: 35, top: [42, 30, 114], bot: [104, 74, 176], night: 0.68 },
    { at: 50, top: [9, 8, 32], bot: [28, 20, 72], night: 0.95 },
    { at: 70, top: [4, 4, 18], bot: [14, 10, 42], night: 1 }
  ];
  function skyAt(floor) {
    for (var i = 0; i < SKY.length - 1; i++) {
      var a = SKY[i], b = SKY[i + 1];
      if (floor <= b.at) {
        var k = Math.max(0, Math.min(1, (floor - a.at) / (b.at - a.at)));
        return { top: mix(a.top, b.top, k), bot: mix(a.bot, b.bot, k), night: lerp(a.night, b.night, k) };
      }
    }
    var l = SKY[SKY.length - 1];
    return { top: mix(l.top, l.top, 0), bot: mix(l.bot, l.bot, 0), night: 1 };
  }

  function sy(y) { return WH - (y - S.cam); }

  /* radial gradient with a tiny stub fallback for the headless rule tests */
  function radialGrad(x0, y0, r0, x1, y1, r1) {
    if (typeof ctx.createRadialGradient === 'function') {
      var g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
      if (g && typeof g.addColorStop === 'function') return g;
    }
    return { addColorStop: function () {} };
  }

  /* rounded-rectangle path (ctx.roundRect when the browser has it) */
  function rrPath(x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function slab(x, y, w, hue, alpha, opt) {
    opt = opt || {};
    var sq = opt.sq === undefined ? 1 : opt.sq;
    var yTop = sy(y + BH) + (1 - sq) * BH;
    var h = BH * sq;
    var rad = Math.min(5, h * 0.28, w * 0.2);
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    /* body: light top → colour → darker foot, like a bevelled glass tile */
    var g = ctx.createLinearGradient(0, yTop, 0, yTop + h);
    g.addColorStop(0, 'hsl(' + hue + ', 82%, 74%)');
    g.addColorStop(0.45, 'hsl(' + hue + ', 72%, 64%)');
    g.addColorStop(1, 'hsl(' + hue + ', 64%, 48%)');
    ctx.fillStyle = g;
    rrPath(x, yTop, w, h, rad);
    ctx.fill();
    /* top gloss line */
    ctx.fillStyle = 'hsla(' + hue + ', 100%, 91%, .78)';
    rrPath(x + 1.6, yTop + 1.2, Math.max(0, w - 3.2), Math.max(1.6, 3.2 * sq), Math.max(0.8, rad * 0.55));
    ctx.fill();
    /* bottom shade */
    ctx.fillStyle = 'hsla(' + hue + ', 56%, 26%, .4)';
    ctx.fillRect(x + 2, yTop + h - Math.max(2, 4 * sq), Math.max(0, w - 4), Math.max(2, 4 * sq));
    /* left edge highlight */
    ctx.fillStyle = 'rgba(255, 255, 255, .14)';
    ctx.fillRect(x + 1.6, yTop + 3, Math.max(1.4, 2.1), Math.max(0, h - 6));
    if (sq > 0.75 && w > 24) {
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (var wx = x + 10; wx < x + w - 6; wx += 16) ctx.fillRect(wx, yTop + 8 * sq, 6, 7 * sq);
    }
    if (opt.outline) {
      ctx.strokeStyle = 'rgba(255, 227, 143, .95)';
      ctx.lineWidth = 1.8;
      rrPath(x + 1, yTop + 1, w - 2, h - 2, Math.max(0.8, rad - 1));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCloud(c) {
    var yy = sy(c.y);
    if (yy < -40 || yy > WH + 40) return;
    var cx = c.x + Math.sin(S.time * 0.25 + c.y * 0.13) * 8;
    var s = c.s;
    /* soft lit top → fading underside */
    var cg = ctx.createLinearGradient(0, yy - 14 * s, 0, yy + 10 * s);
    cg.addColorStop(0, 'rgba(255, 250, 244, ' + Math.min(1, c.a * 1.25) + ')');
    cg.addColorStop(0.6, 'rgba(255, 232, 226, ' + c.a + ')');
    cg.addColorStop(1, 'rgba(255, 208, 214, ' + (c.a * 0.45) + ')');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, yy, 26 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 14 * s, yy - 4 * s, 14 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 12 * s, yy - 5 * s, 16 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26 * s, yy, 12 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAurora(floor) {
    if (floor < 30) return;
    var aa = Math.min(1, (floor - 30) / 8);
    if (floor > 50) aa *= Math.max(0, 1 - (floor - 50) / 18);
    if (aa <= 0.01) return;
    var ribbons = [
      [WH * 0.18, 14, 'rgba(120, 255, 205, '],
      [WH * 0.26, 12, 'rgba(186, 140, 255, '],
      [WH * 0.33, 10, 'rgba(255, 150, 210, ']
    ];
    ctx.lineCap = 'round';
    for (var ai = 0; ai < ribbons.length; ai++) {
      var rb = ribbons[ai];
      ctx.beginPath();
      for (var ax = -10; ax <= WW + 10; ax += 10) {
        var ay = rb[0] + Math.sin(ax * 0.028 + S.time * (0.5 + ai * 0.17) + ai * 1.9) * rb[1];
        if (ax === -10) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
      }
      ctx.strokeStyle = rb[2] + (0.26 * aa) + ')';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = rb[2] + (0.34 * aa) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  function drawMoon(floor, sky) {
    if (floor < 13) return;
    var ma = Math.min(1, (floor - 13) / 10);
    var mx = WW * 0.22, my = WH * 0.2;
    ctx.globalAlpha = ma * 0.16;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = ma * 0.95;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = ma;
    ctx.fillStyle = sky.top;
    ctx.beginPath(); ctx.arc(mx + 7, my - 4, 13, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawPlanet(floor) {
    if (floor < 43) return;
    var pa = Math.min(1, (floor - 43) / 9);
    var px = WW * 0.76, py = WH * 0.23;
    ctx.globalAlpha = pa;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(255, 214, 170, .75)';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, 0, 32, 9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#b98de6';
    ctx.beginPath(); ctx.arc(px, py, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, .18)';
    ctx.beginPath(); ctx.arc(px - 5, py - 5, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(60, 30, 110, .28)';
    ctx.fillRect(px - 18, py + 3, 36, 3);
    ctx.fillRect(px - 16, py - 8, 32, 2);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(255, 214, 170, .85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, 0, 32, 9, 0, 0, Math.PI); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!ctx) return;
    var floor = Math.max(0, S.blocks.length - 1);
    var sky = skyAt(floor);
    var g = ctx.createLinearGradient(0, 0, 0, WH);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WW, WH);

    /* stars come out as the tower climbs, with a slow parallax */
    if (sky.night > 0.02) {
      var span = WH * 0.92;
      for (var i = 0; i < S.stars.length; i++) {
        var st = S.stars[i];
        var tw = 0.55 + 0.45 * Math.sin(S.time * st.s + st.p);
        var yy = ((st.y + S.cam * 0.16) % span + span) % span;
        ctx.globalAlpha = Math.min(1, sky.night * 1.15) * tw;
        ctx.fillStyle = st.warm ? '#ffe9c8' : '#fff8e8';
        ctx.fillRect(st.x, yy, st.r, st.r);
      }
      ctx.globalAlpha = 1;
    }

    drawAurora(floor);
    drawMoon(floor, sky);
    drawPlanet(floor);

    /* a low sun, its warm halo, and layered soft hills near the ground */
    var groundY = sy(0);
    if (groundY < WH + 140) {
      var sunX = WW * 0.74, sunY = groundY - 70;
      var sg = radialGrad(sunX, sunY, 6, sunX, sunY, 132);
      sg.addColorStop(0, 'rgba(255, 246, 214, .72)');
      sg.addColorStop(0.32, 'rgba(255, 214, 170, .34)');
      sg.addColorStop(1, 'rgba(255, 190, 150, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
      ctx.fillStyle = 'rgba(255, 240, 204, .95)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, .38)';
      ctx.beginPath();
      ctx.arc(sunX - 8, sunY - 9, 12, 0, Math.PI * 2);
      ctx.fill();
      /* far hill range */
      ctx.fillStyle = '#d47aa2';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.quadraticCurveTo(46, groundY - 58, 114, groundY - 26);
      ctx.quadraticCurveTo(182, groundY - 66, 250, groundY - 30);
      ctx.quadraticCurveTo(282, groundY - 40, WW, groundY - 18);
      ctx.lineTo(WW, WH + 200);
      ctx.lineTo(0, WH + 200);
      ctx.fill();
      /* near hill range */
      ctx.fillStyle = '#b8679a';
      ctx.beginPath();
      ctx.moveTo(0, groundY + 2);
      ctx.quadraticCurveTo(84, groundY - 28, 168, groundY - 2);
      ctx.quadraticCurveTo(244, groundY - 22, WW, groundY - 4);
      ctx.lineTo(WW, WH + 200);
      ctx.lineTo(0, WH + 200);
      ctx.fill();
      /* golden horizon band + darker ground */
      var gg = ctx.createLinearGradient(0, groundY, 0, groundY + 120);
      gg.addColorStop(0, '#9d5792');
      gg.addColorStop(1, '#4a2a70');
      ctx.fillStyle = gg;
      ctx.fillRect(0, groundY, WW, WH + 200);
      ctx.fillStyle = 'rgba(255, 226, 170, .5)';
      ctx.fillRect(0, groundY - 1, WW, 1.6);
    }

    /* clouds you climb through (world-anchored, 6F..21F) */
    for (var ci = 0; ci < S.clouds.length; ci++) drawCloud(S.clouds[ci]);

    /* altitude marker lines */
    ctx.font = '800 9px system-ui, -apple-system, "Segoe UI", sans-serif';
    for (var mi = 0; mi < STAGES.length; mi++) {
      var stg = STAGES[mi];
      var lsy = sy(stg.at * BH);
      if (lsy < -18 || lsy > WH + 18) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 244, 230, .30)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(0, lsy);
      ctx.lineTo(WW, lsy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'left';
      var lab = t('stage.label', { n: stg.at, name: t(stg.key) });
      var mt = ctx.measureText ? ctx.measureText(lab) : null;
      var tw2 = (mt && typeof mt.width === 'number') ? mt.width : 60;
      ctx.fillStyle = 'rgba(36, 22, 64, .55)';
      ctx.fillRect(4, lsy - 11, tw2 + 10, 14);
      ctx.fillStyle = 'rgba(255, 244, 230, .85)';
      ctx.fillText(lab, 9, lsy - 0.5);
      ctx.restore();
    }

    /* foreground: the tower, the slab, sparks and words get a micro shake +
       the landing spring */
    var dx = 0, dy = S.kick || 0;
    if (S.shake > 0.02) {
      dx = Math.sin(S.time * 131) * S.shake;
      dy += Math.cos(S.time * 97) * S.shake * 0.7;
    }
    ctx.save();
    if (dx || dy) ctx.translate(dx, dy);

    /* the tower */
    var first = Math.max(0, Math.floor((S.cam - BH) / BH));
    for (var b = first; b < S.blocks.length; b++) {
      var bl = S.blocks[b];
      var yb = b * BH;
      if (sy(yb + BH) > WH + BH) continue;
      if (b === 0) {
        /* the base sits on a gold-trimmed plinth */
        var baseG = ctx.createLinearGradient(0, sy(BH), 0, sy(0));
        baseG.addColorStop(0, '#7d4a8c');
        baseG.addColorStop(1, '#3c2058');
        ctx.fillStyle = baseG;
        rrPath(bl.x, sy(BH), bl.w, BH, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 227, 143, .62)';
        ctx.fillRect(bl.x + 3, sy(BH) + 0.8, bl.w - 6, 2.4);
        ctx.fillStyle = 'rgba(255,255,255,.18)';
        ctx.fillRect(bl.x + 3, sy(BH) + 3.4, bl.w - 6, 2);
        ctx.fillStyle = 'rgba(255, 227, 143, .28)';
        ctx.fillRect(bl.x - 8, sy(0) - 2, bl.w + 16, 2);
      } else {
        var sq = 1;
        if (!reduceMotion && bl.at !== undefined) {
          var age = S.time - bl.at;
          if (age >= 0 && age < 0.32) sq = 1 - 0.24 * Math.exp(-age * 14) * Math.cos(age * 30);
        }
        slab(bl.x, (b - 1) * BH + BH, bl.w, bl.hue, 1, { sq: sq });
      }
    }

    /* alignment guides + the sliding slab */
    if (S.state === 'play' && S.mover) {
      var m = S.mover;
      var my = S.blocks.length * BH;
      var tp = top();
      var inZone = Math.abs(m.x - tp.x) <= PERFECT_TOL;
      var fever = S.combo >= FEVER_AT;

      ctx.save();
      ctx.lineWidth = inZone ? 2 : 1;
      ctx.strokeStyle = inZone ? 'rgba(255, 227, 143, .95)' : 'rgba(255, 244, 230, .26)';
      ctx.setLineDash(inZone ? [] : [4, 5]);
      ctx.beginPath();
      ctx.moveTo(tp.x, sy(my + BH + 6));
      ctx.lineTo(tp.x, sy(my - 4));
      ctx.moveTo(tp.x + tp.w, sy(my + BH + 6));
      ctx.lineTo(tp.x + tp.w, sy(my - 4));
      ctx.stroke();
      ctx.restore();

      /* the landing pad glows warm while the slab is over the PERFECT line */
      if (inZone) {
        var padA = 0.2 + 0.12 * Math.sin(S.time * 13);
        var pg = ctx.createLinearGradient(0, sy(my + BH), 0, sy(my));
        pg.addColorStop(0, 'rgba(255, 233, 168, ' + (padA + 0.28) + ')');
        pg.addColorStop(1, 'rgba(255, 233, 168, ' + padA + ')');
        ctx.fillStyle = pg;
        rrPath(tp.x - 3, sy(my + BH) - 3, tp.w + 6, BH + 6, 6);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(40, 20, 70, .22)';
      ctx.fillRect(m.x, sy(my), m.w, 3);

      var v = speedFor(S.blocks.length);
      if (!reduceMotion) {
        for (var tI = 2; tI >= 1; tI--) {
          slab(m.x - m.dir * v * 0.016 * tI, my, m.w, m.hue, 0.13 / tI, {});
        }
      }
      if (fever) {
        var pulse = 0.55 + 0.45 * Math.sin(S.time * 12);
        ctx.globalAlpha = 0.2 + 0.18 * pulse;
        ctx.fillStyle = '#ffe38f';
        ctx.fillRect(m.x - 4, sy(my + BH) - 4, m.w + 8, BH + 8);
        ctx.globalAlpha = 1;
      }
      var hue = fever ? (m.hue + S.time * 140) % 360 : m.hue;
      slab(m.x, my, m.w, hue, 1, { outline: inZone || fever });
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

    /* particles: sparks, dust, confetti */
    for (var pi = 0; pi < S.parts.length; pi++) {
      var q = S.parts[pi];
      var pa = Math.max(0, q.life / q.max);
      var qy = sy(q.y);
      if (q.shape === 'dust') {
        ctx.globalAlpha = pa * 0.55;
        ctx.fillStyle = q.col;
        ctx.beginPath();
        ctx.arc(q.x, qy, q.size * (1.4 - pa * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (q.shape === 'confetti') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, pa * 1.6);
        ctx.translate(q.x, qy);
        ctx.rotate(q.rot);
        ctx.fillStyle = q.col;
        ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size * 1.6);
        ctx.restore();
      } else {
        ctx.globalAlpha = Math.min(1, pa * 1.5);
        ctx.fillStyle = q.col;
        ctx.fillRect(q.x - q.size / 2, qy - q.size / 2, q.size, q.size);
      }
    }
    ctx.globalAlpha = 1;

    /* perfect flashes */
    for (var r = 0; r < S.rings.length; r++) {
      var ring = S.rings[r];
      if (ring.t < 0) continue;
      var k = Math.min(1, ring.t / 0.7);
      var ry = sy(ring.y + BH);
      var grow = 3 + k * (ring.big ? 26 : 18);
      ctx.globalAlpha = (1 - k) * 0.95;
      ctx.strokeStyle = ring.gold ? '#ffe38f' : '#fffbe8';
      ctx.lineWidth = 3;
      ctx.strokeRect(ring.x - grow, ry - grow, ring.w + grow * 2, BH + grow * 2);
      ctx.globalAlpha = (1 - k) * 0.45;
      ctx.lineWidth = 1.5;
      var grow2 = 2 + k * (ring.big ? 46 : 30);
      ctx.strokeRect(ring.x - grow2, ry - grow2, ring.w + grow2 * 2, BH + grow2 * 2);
      if (!ring.soft) {
        ctx.globalAlpha = (1 - k) * 0.3;
        ctx.fillStyle = ring.gold ? '#fff0b8' : '#ffffff';
        ctx.fillRect(ring.x, ry, ring.w, BH);
      }
      ctx.globalAlpha = 1;
    }

    /* floating words */
    ctx.textAlign = 'center';
    for (var f = 0; f < S.floats.length; f++) {
      var fl = S.floats[f];
      var kk = Math.min(1, fl.t / (fl.max || 0.9));
      var size = fl.size || 16;
      ctx.font = '900 ' + size + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.globalAlpha = 1 - kk * kk;
      ctx.fillStyle = fl.color || '#ffffff';
      ctx.strokeStyle = fl.stroke || 'rgba(60, 20, 80, .55)';
      ctx.lineWidth = Math.max(2.5, size * 0.16);
      var fy = sy(fl.y) - fl.t * (fl.rise || 26);
      var sc = 1;
      if (fl.t < 0.12) sc = 1 + (1 - fl.t / 0.12) * 0.28;
      if (sc !== 1) {
        ctx.save();
        ctx.translate(fl.x, fy);
        ctx.scale(sc, sc);
        ctx.strokeText(fl.text, 0, 0);
        ctx.fillText(fl.text, 0, 0);
        ctx.restore();
      } else {
        ctx.strokeText(fl.text, fl.x, fy);
        ctx.fillText(fl.text, fl.x, fy);
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    /* a soft vignette frames the stage */
    var vg = ctx.createLinearGradient(0, 0, 0, WH);
    vg.addColorStop(0, 'rgba(20, 10, 44, .2)');
    vg.addColorStop(0.16, 'rgba(20, 10, 44, 0)');
    vg.addColorStop(0.84, 'rgba(20, 10, 44, 0)');
    vg.addColorStop(1, 'rgba(20, 10, 44, .26)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, WW, WH);
  }

  function makeStars() {
    S.stars = [];
    var seed = 9137;
    function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 64; i++) {
      S.stars.push({ x: r() * WW, y: r() * WH * 0.9, r: r() < 0.2 ? 2 : 1.2, s: 1 + r() * 2.5, p: r() * 6, warm: r() < 0.3 });
    }
  }

  function makeClouds() {
    S.clouds = [];
    var seed = 4211;
    function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 8; i++) {
      S.clouds.push({
        x: r() * (WW + 60) - 30, y: (6 + r() * 15) * BH,
        s: 0.7 + r() * 0.9, a: 0.22 + r() * 0.3
      });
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
    if (Sfx) { Sfx.unlock(); if (Sfx.bgmStart) Sfx.bgmStart(); }
    startRound();
  });
  againBtn.addEventListener('click', function () {
    if (S.state === 'over' && Date.now() - S.overAt < AGAIN_MS) return;
    if (Sfx) { Sfx.unlock(); if (Sfx.bgmStart) Sfx.bgmStart(); }
    startRound();
    track('again', { app: APP });
  });

  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      /* muted: never build an AudioContext; unmuted: this click is the gesture */
      if (Sfx) { Sfx.setMuted(S.muted); if (!S.muted) Sfx.unlock(); }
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
    var n = S.combo;
    var fever = n >= FEVER_AT;
    comboEl.textContent = n >= 2 ? (fever ? t('comboFever', { n: n }) : t('combo', { n: n })) : '';
    comboEl.hidden = n < 2;
    comboEl.classList.toggle('is-fever', fever);
    if (stage && stage.classList) stage.classList.toggle('is-fever', S.state === 'play' && fever);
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
    // 최고까지 남은 층수: 신기록(S.best가 이번 판 점수와 같음)·기록 없음·동률(0층)이면 숨김
    var gapToBest = S.best - S.score;
    var showGap = !S.newBest && S.best > 0 && gapToBest > 0;
    resultBest.textContent = S.best > 0
      ? t('result.best', { best: S.best }) + (showGap ? ' · ' + t('result.bestGap', { gap: gapToBest }) : '')
      : t('result.noBest');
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
    get fever() { return S.combo >= FEVER_AT; },
    get beatBest() { return S.beatBest; },
    get stageIdx() { return S.stageIdx; },
    get parts() { return S.parts.length; },
    get shake() { return S.shake; },
    speedFor: speedFor,
    BASE_W: BASE_W,
    PERFECT_TOL: PERFECT_TOL,
    FEVER_AT: FEVER_AT,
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
      S.parts = [];
      S.shake = 0;
      S.kick = 0;
      S.kickV = 0;
      ovStart.classList.remove('hidden');
      resultPanel.hidden = true;
      stage.classList.remove('is-over', 'is-play', 'is-fever');
      return true;
    }
  };

  /* ---------- boot ---------- */
  load();
  S.vs = readVs();
  makeStars();
  makeClouds();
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
