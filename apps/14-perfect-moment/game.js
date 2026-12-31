/* MonoMint · NO.14 딱 맞는 순간 — Game logic (v1.3.0)
   100% vanilla JS + inline SVG, 0 dependencies, localStorage only.
   Loop: idle → play (⇄ paused) → over.

   A yellow dot circles a ring. Part of the ring is a green zone with a white
   centre. Tap anywhere (or Space/Enter) while the dot is inside the zone:
   the white centre is a PERFECT (+120), the rest of the green is a GOOD (+50),
   outside the zone is a MISS and costs one of three hearts. Every hit moves
   the zone, speeds the dot up a little and narrows the zone a little (down to
   a floor). A combo of hits multiplies the points (×1.5 from 5, ×2 from 10).
   A round ends after 60 seconds or when the hearts run out.

   Judging uses the time of the tap, not the last drawn frame: the dot's angle
   is advanced from the last step by the time that passed until the tap event,
   so a slow phone and a fast one judge the same tap the same way.

   v1.1.0 adds the feel (고도화):
   · hit impact — a short visual hit-stop of the dot, expanding ring ripple,
     sparks, a screen flash, a micro shake and a popping judge word
   · FEVER — 3 PERFECTs in a row switch the ring, dot and trail to gold and
     play a rise; a GOOD or MISS ends it (the score multiplier is unchanged:
     the combo multiplier ×1.5/×2 above is the only score maths)
   · FAST! / SLOW! — a GOOD near the edge or a MISS just outside the green
     says whether the tap was early (dot still approaching) or late
   · mood — the backdrop and ring track move night → dusk → twilight → aurora
     at hits 5, 10 and 15; a live NEW BEST (score passing the old record)
     drops confetti, a gold flash and a NEW BEST! stamp
   · precision — every hit's angular error is kept in ms and px and reported
     on the result screen

   v1.3.0 — design, opening and audio only (no rule, number, save key or
   input change):
   · the round BGM (audio.js v1.3.0) starts from the 시작/다시 하기/계속하기
     click (a user gesture), stops on pause and on the result, and a MISS just
     outside the green plays its own "so close" sound; FEVER lifts the loop
   · the first-entry opening (opening.js) closes into #startBtn's own click,
     so the round and its audio still begin inside the user's gesture
   · the ring, HUD and buttons are redrawn as a glass dial (style.css v1.3.0)

   Angles are degrees, 0 = top, clockwise. KO/EN: every dynamic string goes
   through the shared switch (../../assets/i18n.js). */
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

  var Sfx = window.MomentAudio || null;
  var STORE = 'monomint.moment.v1';
  var APP = '14-perfect-moment';

  /* ---------- tuning ---------- */
  var ROUND_MS = 60000;        // one round
  var HEARTS = 3;
  var SPEED0 = 150;            // degrees per second at the start (2.4 s a lap)
  var SPEED_UP = 6;            // added per hit
  var SPEED_MAX = 330;         // ~1.1 s a lap
  var GOOD_H0 = 24;            // half-width of the green zone at the start (degrees)
  var GOOD_SHRINK = 0.8;       // narrower by this per hit…
  var GOOD_MIN = 12;           // …down to this
  var PERFECT_RATIO = 1 / 3;   // the white centre is a third of the green
  var PERFECT_MIN = 4;         // but never under this half-width
  var GAP_MIN = 120;           // a new zone appears at least this far ahead of the dot
  var GAP_SPAN = 150;          // …plus up to this much more
  var PTS_PERFECT = 120;
  var PTS_GOOD = 50;
  var TAP_GUARD_MS = 80;       // a second tap this soon is the same finger
  var AGAIN_MS = 450;          // the result ignores presses this soon after the end
  var DAILY_TARGETS = [6, 8, 10, 12];   // PERFECTs in one round
  var GRID_MAX = 20;           // marks in the share grid
  var FEVER_AT = 3;            // PERFECTs in a row that light FEVER
  var NEAR_MISS_BAND = 12;     // degrees outside the green that still show FAST!/SLOW!
  var BEAT_DEG = 90;           // a quarter lap between beat ticks
  var BEAT_FEVER_DEG = 45;     // in FEVER the beat doubles
  var CONF_COLORS = ['#FFD84D', '#7CF5B0', '#FF6B8B', '#8DB9FF', '#F4F6FF'];
  var DEG2RAD = Math.PI / 180;

  function speedFor(hits) { return Math.min(SPEED_MAX, SPEED0 + SPEED_UP * hits); }
  function goodFor(hits) { return Math.max(GOOD_MIN, GOOD_H0 - GOOD_SHRINK * hits); }
  function perfectFor(good) { return Math.max(PERFECT_MIN, good * PERFECT_RATIO); }
  function multFor(combo) { return combo >= 10 ? 2 : (combo >= 5 ? 1.5 : 1); }
  function moodFor(hits) { return hits >= 15 ? 4 : (hits >= 10 ? 3 : (hits >= 5 ? 2 : 1)); }

  /* signed shortest distance from b to a, in (-180, 180] */
  function angDiff(a, b) {
    var d = ((a - b) % 360 + 540) % 360 - 180;
    return d === -180 ? 180 : d;
  }

  /* the judgement itself: |offset| on the edge counts as inside (EPS soaks
     up float error from wrapping angles at 0°/360°) */
  var EPS = 1e-6;
  function judge(offset, good, perfect) {
    var d = Math.abs(offset);
    if (d <= perfect + EPS) return 'perfect';
    if (d <= good + EPS) return 'good';
    return 'miss';
  }

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var app = $('app');
  var startScreen = $('startScreen');
  var playScreen = $('playScreen');
  var resultPanel = $('resultPanel');
  var startBtn = $('startBtn');
  var soundBtn = $('soundBtn');
  var pauseBtn = $('pauseBtn');
  var pauseOv = $('pauseOv');
  var resumeBtn = $('resumeBtn');
  var quitBtn = $('quitBtn');
  var bestVal = $('bestVal');
  var dailyText = $('dailyText');
  var streakVal = $('streakVal');
  var vsBanner = $('vsBanner');
  var scoreNow = $('scoreNow');
  var heartsEl = $('hearts');
  var timeFill = $('timeFill');
  var timeLeftEl = $('timeLeft');
  var comboEl = $('comboVal');
  var ring = $('ring');
  var zoneGlow = $('zoneGlow');
  var zoneGood = $('zoneGood');
  var zonePerfect = $('zonePerfect');
  var dotTrail = $('dotTrail');
  var dot = $('dot');
  var fxGroup = $('fxGroup');
  var cueText = $('cueText');
  var judgeText = $('judgeText');
  var gainText = $('gainText');
  var hintText = $('hintText');
  var bestStamp = $('bestStamp');
  var screenFlash = $('screenFlash');
  var fxLayer = $('fxLayer');
  var liveText = $('liveText');
  var resultEnd = $('resultEnd');
  var resultScore = $('resultScore');
  var newBestBadge = $('newBestBadge');
  var resultGrade = $('resultGrade');
  var resultStats = $('resultStats');
  var resultPrecision = $('resultPrecision');
  var resultDaily = $('resultDaily');
  var resultVs = $('resultVs');
  var resultGrid = $('resultGrid');
  var resultBest = $('resultBest');
  var againBtn = $('againBtn');
  var shareBtn = $('shareBtn');

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* old browser */ }

  /* ---------- state ---------- */
  var S = {
    state: 'idle',          // idle | play | paused | over
    angle: 0,               // the dot
    drawAngle: 0,           // the dot's drawn angle (held briefly on a hit-stop)
    zone: 0,                // centre of the zone
    hits: 0,                // PERFECT + GOOD this round (drives speed and width)
    score: 0,
    hearts: HEARTS,
    perfects: 0,
    goods: 0,
    misses: 0,
    combo: 0,
    bestCombo: 0,
    perfStreak: 0,          // PERFECTs in a row (FEVER)
    bestPerfStreak: 0,
    fever: false,
    marks: [],              // 'p' | 'g' | 'm' for the share grid
    clock: 0,               // ms of play this round (pauses excluded)
    lastReal: 0,            // real time of the last step
    lastTap: -1e9,
    endCause: '',
    best: 0,
    prevBest: 0,            // the record to beat this round
    liveBest: false,        // the live NEW BEST celebration already fired
    plays: 0,
    perfTotal: 0,
    muted: false,
    daily: { date: '', clear: false },
    streak: { count: 0, last: '' },
    dailyJustCleared: false,
    vs: 0,
    newBest: false,
    overAt: 0,
    seed: 0,
    raf: 0,
    judgeUntil: 0,
    freezeUntil: 0,         // visual hit-stop ends at this clock ms
    beatAcc: 0,             // degrees since the last beat tick
    mood: 1,                // 1 night · 2 dusk · 3 twilight · 4 aurora
    errSumMs: 0,            // precision: summed absolute error of PERFECT/GOOD taps
    errSumPx: 0,
    errCount: 0,
    errBestMs: -1,
    errBestPx: 0,
    fastHits: 0,            // taps before the zone centre
    slowHits: 0             // taps after the zone centre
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
      S.best = clampInt(raw.best, 0, 999999);
      S.plays = clampInt(raw.plays, 0, 1e9);
      S.perfTotal = clampInt(raw.perfects, 0, 1e9);
      S.muted = !!raw.muted;
      if (raw.daily && typeof raw.daily === 'object') {
        S.daily = { date: String(raw.daily.date || ''), clear: !!raw.daily.clear };
      }
      if (raw.streak && typeof raw.streak === 'object') {
        S.streak = { count: clampInt(raw.streak.count, 0, 9999), last: String(raw.streak.last || '') };
      }
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        best: S.best, plays: S.plays, perfects: S.perfTotal, muted: S.muted,
        daily: S.daily, streak: S.streak
      }));
    } catch (e) { /* private mode: the round still counts on screen */ }
  }

  /* ?vs=1240 → a friend's score to beat */
  function readVs() {
    try {
      var m = /[?&]vs=(\d{1,6})(?:&|$)/.exec(window.location.search || '');
      if (m) {
        var n = parseInt(m[1], 10);
        if (n >= 1 && n <= 999999) return n;
      }
    } catch (e) { /* no query */ }
    return 0;
  }

  /* ---------- daily challenge ---------- */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function yesterdayKey() { var d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }
  function hashStr(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function dailyTarget(key) { return DAILY_TARGETS[hashStr('moment:' + key) % DAILY_TARGETS.length]; }
  function todayCleared() { return S.daily.date === dayKey(new Date()) && S.daily.clear; }
  /* the streak still counts if the last clear was today or yesterday */
  function streakNow() {
    var today = dayKey(new Date());
    return (S.streak.last === today || S.streak.last === yesterdayKey()) ? S.streak.count : 0;
  }
  function clearDaily() {
    var today = dayKey(new Date());
    if (todayCleared()) return false;
    S.daily = { date: today, clear: true };
    S.streak = { count: S.streak.last === yesterdayKey() ? S.streak.count + 1 : 1, last: today };
    return true;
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

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtMs(v) {
    if (v >= 100) return String(Math.round(v));
    var r = Math.round(v * 10) / 10;
    return String(r);
  }

  function gradeKey(score) {
    if (score >= 6000) return 'grade.s';
    if (score >= 4000) return 'grade.a';
    if (score >= 2500) return 'grade.b';
    if (score >= 1000) return 'grade.c';
    return 'grade.d';
  }

  function placeZone() {
    S.zone = (S.angle + GAP_MIN + rand() * GAP_SPAN) % 360;
  }

  /* ---------- feel: FX (all optional — a minimal DOM just skips them) ---------- */
  var fx = [];
  var timers = {};
  var NS = 'http://www.w3.org/2000/svg';

  function reflow(el) {
    try { if (el && el.getBoundingClientRect) el.getBoundingClientRect(); } catch (e) { /* skip */ }
  }

  function setTimer(name, fn, ms) {
    if (timers[name]) { try { clearTimeout(timers[name]); } catch (e) { /* skip */ } }
    timers[name] = setTimeout(fn, ms);
  }

  function svgNode(tag) {
    try {
      if (typeof document.createElementNS !== 'function') return null;
      return document.createElementNS(NS, tag);
    } catch (e) { return null; }
  }

  function clearFx() {
    for (var i = fx.length - 1; i >= 0; i--) {
      var el = fx[i].el;
      if (el && el.parentNode && el.parentNode.removeChild) el.parentNode.removeChild(el);
    }
    fx.length = 0;
  }

  /* small round sparks flying out of the hit point, pulled back by drag */
  function addSparks(x, y, col, n, power) {
    if (!fxGroup || typeof document.createElementNS !== 'function') return;
    if (reduceMotion) n = Math.min(n, 3);
    for (var i = 0; i < n; i++) {
      var el = svgNode('circle');
      if (!el) return;
      var ang = Math.random() * Math.PI * 2;
      var sp = (40 + Math.random() * 120) * (power || 1);
      var r = 1.4 + Math.random() * 2.2;
      el.setAttribute('cx', x.toFixed(1));
      el.setAttribute('cy', y.toFixed(1));
      el.setAttribute('r', r.toFixed(2));
      el.setAttribute('fill', col);
      fxGroup.appendChild(el);
      fx.push({
        el: el, kind: 'spark', x: x, y: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: 0, max: 0.3 + Math.random() * 0.28
      });
    }
  }

  /* an expanding ring at the hit point (the "light wave") */
  function addRipple(x, y, col, maxR) {
    if (!fxGroup || typeof document.createElementNS !== 'function') return;
    var el = svgNode('circle');
    if (!el) return;
    el.setAttribute('cx', x.toFixed(1));
    el.setAttribute('cy', y.toFixed(1));
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke', col);
    el.setAttribute('stroke-width', reduceMotion ? 3 : 4);
    el.setAttribute('r', '7');
    fxGroup.appendChild(el);
    fx.push({ el: el, kind: 'ripple', x: x, y: y, life: 0, max: reduceMotion ? 0.24 : 0.46, r0: 7, r1: maxR || 42 });
  }

  function stepFx(dt) {
    if (!fx.length) return;
    var sec = dt / 1000;
    for (var i = fx.length - 1; i >= 0; i--) {
      var p = fx[i];
      p.life += sec;
      var k = Math.min(1, p.life / p.max);
      if (p.kind === 'spark') {
        p.x += p.vx * sec;
        p.y += p.vy * sec;
        p.vx *= (1 - 2.6 * sec);
        p.vy *= (1 - 2.6 * sec);
        p.el.setAttribute('cx', p.x.toFixed(1));
        p.el.setAttribute('cy', p.y.toFixed(1));
        p.el.setAttribute('opacity', (1 - k).toFixed(2));
      } else {
        var rr = p.r0 + (p.r1 - p.r0) * (1 - (1 - k) * (1 - k));
        p.el.setAttribute('r', rr.toFixed(1));
        p.el.setAttribute('opacity', (0.85 * (1 - k)).toFixed(2));
      }
      if (k >= 1) {
        var el = p.el;
        if (el.parentNode && el.parentNode.removeChild) el.parentNode.removeChild(el);
        fx.splice(i, 1);
      }
    }
  }

  /* CSS-animated confetti squares floating down the whole viewport */
  function spawnConfetti(n) {
    if (!fxLayer || typeof document.createElement !== 'function') return;
    if (reduceMotion) n = Math.min(n, 8);
    for (var i = 0; i < n; i++) {
      var el = document.createElement('i');
      if (!el) continue;
      el.className = 'confetti';
      var dur = 0.9 + Math.random() * 0.8;
      var delay = Math.random() * 0.18;
      el.style.left = (Math.random() * 100).toFixed(1) + '%';
      el.style.background = CONF_COLORS[i % CONF_COLORS.length];
      el.style.width = (5 + Math.round(Math.random() * 5)) + 'px';
      el.style.height = (9 + Math.round(Math.random() * 8)) + 'px';
      el.style.animationDuration = dur.toFixed(2) + 's';
      el.style.animationDelay = delay.toFixed(2) + 's';
      fxLayer.appendChild(el);
      (function (node, ms) {
        setTimeout(function () {
          if (node && node.parentNode && node.parentNode.removeChild) node.parentNode.removeChild(node);
        }, ms);
      })(el, Math.round((dur + delay + 0.2) * 1000));
    }
  }

  function clearConfetti() {
    try {
      while (fxLayer && fxLayer.firstChild && fxLayer.removeChild) fxLayer.removeChild(fxLayer.firstChild);
    } catch (e) { /* skip */ }
  }

  var FLASH_CLASSES = ['is-perfect', 'is-good', 'is-miss', 'is-gold'];
  function flashScreen(kind) {
    if (!screenFlash || reduceMotion || !screenFlash.classList) return;
    screenFlash.classList.remove(FLASH_CLASSES[0], FLASH_CLASSES[1], FLASH_CLASSES[2], FLASH_CLASSES[3]);
    reflow(screenFlash);
    screenFlash.classList.add('is-' + kind);
    setTimer('flash', function () {
      screenFlash.classList.remove(FLASH_CLASSES[0], FLASH_CLASSES[1], FLASH_CLASSES[2], FLASH_CLASSES[3]);
    }, 340);
  }

  var SHAKE_CLASSES = ['is-shake-1', 'is-shake-2', 'is-shake-3'];
  function shakeApp(level) {
    if (!app || reduceMotion || !level || !app.classList) return;
    app.classList.remove(SHAKE_CLASSES[0], SHAKE_CLASSES[1], SHAKE_CLASSES[2]);
    reflow(app);
    app.classList.add('is-shake-' + Math.max(1, Math.min(3, level)));
    setTimer('shake', function () {
      app.classList.remove(SHAKE_CLASSES[0], SHAKE_CLASSES[1], SHAKE_CLASSES[2]);
    }, 240);
  }

  function pulseRing(cls) {
    if (!ring || reduceMotion || !ring.classList) return;
    ring.classList.remove('is-hit-perfect', 'is-hit-good');
    reflow(ring);
    ring.classList.add(cls);
    setTimer('ringpulse', function () { ring.classList.remove('is-hit-perfect', 'is-hit-good'); }, 280);
  }

  function showCue(text) {
    if (!cueText) return;
    cueText.textContent = text;
    cueText.classList.remove('is-on');
    reflow(cueText);
    cueText.classList.add('is-on');
    setTimer('cue', function () {
      cueText.classList.remove('is-on');
      cueText.textContent = '';
    }, 950);
  }

  function showStamp() {
    if (!bestStamp || !bestStamp.classList) return;
    bestStamp.classList.remove('is-on');
    reflow(bestStamp);
    bestStamp.classList.add('is-on');
    setTimer('stamp', function () { bestStamp.classList.remove('is-on'); }, 1350);
  }

  function setFever(on) {
    if (S.fever === on) return;
    S.fever = on;
    if (app && app.classList) app.classList.toggle('is-fever', on);
    if (Sfx && Sfx.bgmFever) Sfx.bgmFever(on);
  }

  function setMood(n) {
    if (S.mood === n) return false;
    S.mood = n;
    if (app && app.setAttribute) app.setAttribute('data-mood', String(n));
    try {
      if (document.body && document.body.setAttribute) document.body.setAttribute('data-mood', String(n));
    } catch (e) { /* skip */ }
    return true;
  }

  function ringRadiusPx() {
    var w = 0;
    try {
      if (ring && ring.getBoundingClientRect) w = ring.getBoundingClientRect().width;
      if (!w && ring) w = ring.clientWidth || 0;
    } catch (e) { w = 0; }
    if (!w) w = 280;
    return w * (128 / 320);
  }

  function liveBestCelebrate() {
    showStamp();
    spawnConfetti(26);
    flashScreen('gold');
    shakeApp(3);
    if (Sfx) {
      if (Sfx.newBest) Sfx.newBest();
      else Sfx.go();
    }
    buzz([18, 40, 18, 40, 50]);
  }

  /* ---------- flow ---------- */
  function show(which) {
    startScreen.hidden = which !== 'start';
    playScreen.hidden = which !== 'play';
    resultPanel.hidden = which !== 'result';
    if (app) app.classList.toggle('is-play', which === 'play');
  }

  function startRound() {
    if (!S.seed) S.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
    clearFx();
    clearConfetti();
    S.angle = 0;
    S.drawAngle = 0;
    S.hits = 0;
    S.score = 0;
    S.hearts = HEARTS;
    S.perfects = 0;
    S.goods = 0;
    S.misses = 0;
    S.combo = 0;
    S.bestCombo = 0;
    S.perfStreak = 0;
    S.bestPerfStreak = 0;
    setFever(false);
    S.marks = [];
    S.clock = 0;
    S.lastReal = now();
    S.lastTap = -1e9;
    S.endCause = '';
    S.prevBest = S.best;
    S.liveBest = false;
    S.newBest = false;
    S.dailyJustCleared = false;
    S.judgeUntil = 0;
    S.freezeUntil = 0;
    S.beatAcc = 0;
    S.errSumMs = 0;
    S.errSumPx = 0;
    S.errCount = 0;
    S.errBestMs = -1;
    S.errBestPx = 0;
    S.fastHits = 0;
    S.slowHits = 0;
    S.mood = 0;
    setMood(1);
    if (ring && ring.classList) ring.classList.remove('is-near', 'is-in', 'is-hit-perfect', 'is-hit-good');
    if (playScreen && playScreen.classList) playScreen.classList.remove('is-near', 'is-in');
    placeZone();
    S.state = 'play';
    pauseOv.hidden = true;
    show('play');
    judgeText.textContent = '';
    judgeText.setAttribute('class', 'judge');
    gainText.textContent = '';
    if (hintText) { hintText.textContent = ''; hintText.setAttribute('class', 'hint'); }
    if (cueText) { cueText.textContent = ''; cueText.classList.remove('is-on'); }
    if (bestStamp) bestStamp.classList.remove('is-on');
    drawZone();
    drawPlay();
    renderPlayHud();
    if (Sfx) { Sfx.unlock(); Sfx.go(); }
    track('game_start', { app: APP, vs: S.vs ? 1 : 0 });
    try { if (window.scrollTo) window.scrollTo(0, 0); } catch (e) { /* old browser */ }
    loop();
  }

  /* tap at real time tReal (ms on the performance clock); returns the judgement */
  function tap(tReal) {
    if (S.state !== 'play') return 'ignored';
    var n = now();
    if (typeof tReal !== 'number' || !(tReal >= S.lastReal - 1) || tReal > n + 5) tReal = n;
    if (tReal - S.lastTap < TAP_GUARD_MS) return 'ignored';
    S.lastTap = tReal;
    var extra = Math.max(0, Math.min(50, tReal - S.lastReal));
    var at = S.angle + speedFor(S.hits) * extra / 1000;
    return judgeAt(angDiff(at, S.zone));
  }

  function judgeAt(offset) {
    var good = goodFor(S.hits);
    var perfect = perfectFor(good);
    var res = judge(offset, good, perfect);
    var gained = 0;
    var absOff = Math.abs(offset);
    var speedAt = speedFor(S.hits);
    var hitAngle = ((S.zone + offset) % 360 + 360) % 360;
    var hp = pt(hitAngle);

    if (res === 'miss') {
      S.misses++;
      S.combo = 0;
      S.perfStreak = 0;
      setFever(false);
      S.hearts = Math.max(0, S.hearts - 1);
      S.marks.push('m');
      if (Sfx) {
        if (absOff <= good + NEAR_MISS_BAND && Sfx.near) Sfx.near();
        else Sfx.miss();
      }
      buzz([30, 40, 30]);
      addSparks(hp.x, hp.y, '#FF6B8B', 5, 0.7);
      flashScreen('miss');
      shakeApp(3);
    } else {
      S.combo++;
      if (S.combo > S.bestCombo) S.bestCombo = S.combo;
      gained = Math.round((res === 'perfect' ? PTS_PERFECT : PTS_GOOD) * multFor(S.combo));
      S.score += gained;
      if (res === 'perfect') S.perfects++; else S.goods++;
      S.hits++;
      S.marks.push(res === 'perfect' ? 'p' : 'g');

      /* precision: the same miss in milliseconds and arc pixels */
      var errMs = speedAt > 0 ? absOff / speedAt * 1000 : 0;
      var errPx = absOff * DEG2RAD * ringRadiusPx();
      S.errSumMs += errMs;
      S.errSumPx += errPx;
      S.errCount++;
      if (S.errBestMs < 0 || errMs < S.errBestMs) { S.errBestMs = errMs; S.errBestPx = errPx; }
      if (offset < 0) S.fastHits++; else if (offset > 0) S.slowHits++;

      if (res === 'perfect') {
        S.perfStreak++;
        if (S.perfStreak > S.bestPerfStreak) S.bestPerfStreak = S.perfStreak;
        if (!S.fever && S.perfStreak >= FEVER_AT) {
          setFever(true);
          showCue(t('fever'));
          if (Sfx && Sfx.feverStart) Sfx.feverStart();
          buzz([15, 30, 15, 30, 35]);
          spawnConfetti(10);
        }
      } else {
        S.perfStreak = 0;
        setFever(false);
      }

      placeZone();
      drawZone();

      /* hit impact: freeze the drawn dot for a beat, ripple, sparks, flash, shake */
      if (res === 'perfect') {
        if (S.clock >= S.freezeUntil) S.freezeUntil = S.clock + (reduceMotion ? 0 : 80);
        addRipple(hp.x, hp.y, S.fever ? '#FFD84D' : '#7CF5B0', S.fever ? 50 : 44);
        addSparks(hp.x, hp.y, S.fever ? '#FFE878' : '#7CF5B0', S.fever ? 16 : 12, S.fever ? 1.2 : 1);
        flashScreen(S.fever ? 'gold' : 'perfect');
        shakeApp(S.fever ? 2 : 1);
        pulseRing('is-hit-perfect');
        if (Sfx) Sfx.perfect(S.combo, S.fever);
        buzz(S.fever ? 18 : 14);
      } else {
        if (S.clock >= S.freezeUntil) S.freezeUntil = S.clock + (reduceMotion ? 0 : 35);
        addRipple(hp.x, hp.y, '#F4F6FF', 34);
        addSparks(hp.x, hp.y, '#7CF5B0', 7, 0.8);
        flashScreen('good');
        shakeApp(1);
        pulseRing('is-hit-good');
        if (Sfx) Sfx.good(S.combo);
        buzz(8);
      }
      pop(scoreNow);

      /* speed steps up the mood at hits 5 / 10 / 15 */
      var nm = moodFor(S.hits);
      if (nm !== S.mood) {
        setMood(nm);
        if (!S.fever) showCue(t('speedUp'));
        if (Sfx && Sfx.moodUp) Sfx.moodUp(nm);
        flashScreen('good');
      }

      /* a live new record: pass the old best and celebrate on the spot */
      if (!S.liveBest && S.prevBest > 0 && S.score > S.prevBest) {
        S.liveBest = true;
        liveBestCelebrate();
      }
    }
    showJudge(res, gained, offset, good);
    renderPlayHud();
    if (S.hearts <= 0) end('hearts');
    return res;
  }

  function showJudge(res, gained, offset, good) {
    var baseCls = 'judge' + (res === 'good' ? ' is-good' : (res === 'miss' ? ' is-miss' : ' is-perfect'));
    var hint = '';
    if (res === 'good') {
      if (Math.abs(offset) > good * 0.72) hint = offset < 0 ? t('fast') : t('slow');
      judgeText.textContent = t('good');
      gainText.textContent = '+' + gained;
    } else if (res === 'miss') {
      if (Math.abs(offset) <= good + NEAR_MISS_BAND) hint = offset < 0 ? t('fast') : t('slow');
      judgeText.textContent = t('miss');
      gainText.textContent = '−♥';
    } else {
      judgeText.textContent = t('perfect');
      gainText.textContent = '+' + gained;
    }
    judgeText.setAttribute('class', baseCls);
    reflow(judgeText);
    judgeText.setAttribute('class', baseCls + ' is-pop');
    if (hintText) {
      hintText.textContent = hint;
      hintText.setAttribute('class', 'hint' + (hint ? (res === 'good' ? ' is-fast' : ' is-warn') : ''));
    }
    S.judgeUntil = S.clock + 700;
    if (liveText) {
      liveText.textContent = hint
        ? t('a11y.judgeHint', { j: t(res), h: hint, s: S.score })
        : t('a11y.judge', { j: t(res), s: S.score });
    }
  }

  function pause() {
    if (S.state !== 'play') return false;
    S.state = 'paused';
    if (Sfx && Sfx.bgmStop) Sfx.bgmStop();
    pauseOv.hidden = false;
    if (ring && ring.classList) ring.classList.remove('is-near', 'is-in');
    if (playScreen && playScreen.classList) playScreen.classList.remove('is-near', 'is-in');
    try { resumeBtn.focus(); } catch (e) { /* no focus */ }
    return true;
  }

  function resume() {
    if (S.state !== 'paused') return false;
    S.state = 'play';
    pauseOv.hidden = true;
    S.lastReal = now();
    loop();
    return true;
  }

  function end(cause) {
    if (S.state !== 'play' && S.state !== 'paused') return;
    S.state = 'over';
    S.endCause = cause;
    S.overAt = Date.now();
    pauseOv.hidden = true;
    if (Sfx && Sfx.bgmStop) Sfx.bgmStop();
    clearFx();
    setFever(false);
    S.mood = 0;
    setMood(1);
    if (ring && ring.classList) ring.classList.remove('is-near', 'is-in');
    if (playScreen && playScreen.classList) playScreen.classList.remove('is-near', 'is-in');
    S.plays++;
    S.perfTotal += S.perfects;
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    var target = dailyTarget(dayKey(new Date()));
    if (S.perfects >= target) S.dailyJustCleared = clearDaily();
    save();
    if (S.newBest && S.score > 0) {
      spawnConfetti(30);
      if (newBestBadge && newBestBadge.classList) {
        newBestBadge.classList.remove('is-pop');
        reflow(newBestBadge);
        newBestBadge.classList.add('is-pop');
      }
      if (Sfx) { if (Sfx.newBest) Sfx.newBest(); else Sfx.end(); }
    } else if (Sfx) Sfx.end();
    track('game_over', { app: APP, score: S.score, cause: cause, perfects: S.perfects, combo: S.bestCombo });
    show('result');
    renderStart();
    renderResult();
    if (liveText) liveText.textContent = t('a11y.over', { s: S.score });
    try { if (window.scrollTo) window.scrollTo(0, 0); } catch (e) { /* old browser */ }
  }

  /* advance play time by dt ms (frame loop and QA hook) */
  function step(dt) {
    if (S.state !== 'play') return;
    S.clock += dt;
    S.angle = (S.angle + speedFor(S.hits) * dt / 1000) % 360;
    if (S.judgeUntil && S.clock > S.judgeUntil) {
      S.judgeUntil = 0;
      judgeText.textContent = '';
      judgeText.setAttribute('class', 'judge');
      gainText.textContent = '';
      if (hintText) { hintText.textContent = ''; hintText.setAttribute('class', 'hint'); }
    }
    /* beat ticker: one soft tick per quarter lap (half a quarter in FEVER) */
    if (Sfx && Sfx.tick) {
      S.beatAcc += speedFor(S.hits) * dt / 1000;
      var span = S.fever ? BEAT_FEVER_DEG : BEAT_DEG;
      if (S.beatAcc >= span) {
        S.beatAcc = S.beatAcc % span;
        Sfx.tick(S.fever);
      }
    }
    stepFx(dt);
    if (S.clock >= ROUND_MS) {
      S.clock = ROUND_MS;
      end('time');
    }
  }

  function loop() {
    if (S.raf) return;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    var frame = function () {
      S.raf = 0;
      if (S.state !== 'play') return;
      var n = now();
      var dt = Math.min(50, Math.max(0, n - S.lastReal));   // a background tab stops the dot
      S.lastReal = n;
      step(dt);
      if (S.state === 'play') {
        drawPlay();
        S.raf = raf(frame);
      }
    };
    S.raf = raf(frame);
  }

  /* ---------- drawing (SVG, viewBox 320, r 128) ---------- */
  var CX = 160, CY = 160, R = 128;
  function pt(a) {
    var rad = a * Math.PI / 180;
    return { x: CX + R * Math.sin(rad), y: CY - R * Math.cos(rad) };
  }
  function arc(c, h) {
    var a = pt(c - h), b = pt(c + h);
    return 'M' + a.x.toFixed(2) + ' ' + a.y.toFixed(2) +
      ' A' + R + ' ' + R + ' 0 0 1 ' + b.x.toFixed(2) + ' ' + b.y.toFixed(2);
  }
  function drawZone() {
    var good = goodFor(S.hits);
    zoneGood.setAttribute('d', arc(S.zone, good));
    zonePerfect.setAttribute('d', arc(S.zone, perfectFor(good)));
    if (zoneGlow) zoneGlow.setAttribute('d', arc(S.zone, good + 1.5));
  }
  var lastSec = -1;
  function drawPlay() {
    /* tension: glow the zone as the dot gets close, brighter once inside */
    if (ring && ring.classList) {
      var off = angDiff(S.angle, S.zone);
      var good = goodFor(S.hits);
      var near = S.state === 'play' && Math.abs(off) <= good + 18;
      var inZone = S.state === 'play' && Math.abs(off) <= good;
      ring.classList.toggle('is-near', near);
      ring.classList.toggle('is-in', inZone);
      if (playScreen && playScreen.classList) {
        playScreen.classList.toggle('is-near', near);
        playScreen.classList.toggle('is-in', inZone);
      }
    }
    /* hit-stop: the drawn dot holds for a beat right after a hit */
    if (S.clock >= S.freezeUntil) S.drawAngle = S.angle;
    var p = pt(S.drawAngle);
    dot.setAttribute('cx', p.x.toFixed(2));
    dot.setAttribute('cy', p.y.toFixed(2));
    if (dotTrail) {
      var trail = S.fever ? Math.min(36, 16 + S.perfStreak * 3) : 6;
      dotTrail.setAttribute('d', arc(S.drawAngle - trail / 2, trail / 2));
    }
    var leftMs = Math.max(0, ROUND_MS - S.clock);
    if (timeFill) timeFill.style.transform = 'scaleX(' + (leftMs / ROUND_MS).toFixed(4) + ')';
    var sec = Math.ceil(leftMs / 1000);
    if (sec !== lastSec) {
      lastSec = sec;
      timeLeftEl.textContent = t('left', { n: sec });
    }
  }

  /* ---------- render (HTML) ---------- */
  function heartsText(n) {
    var out = [];
    for (var i = 0; i < HEARTS; i++) out.push(i < n ? '♥' : '♡');
    return out.join(' ');
  }

  function renderPlayHud() {
    scoreNow.textContent = fmt(S.score);
    heartsEl.textContent = heartsText(S.hearts);
    heartsEl.setAttribute('aria-label', t('a11y.hearts', { n: S.hearts }));
    comboEl.textContent = S.combo >= 2 ? (S.fever ? t('comboFever', { n: S.combo }) : t('combo', { n: S.combo })) : '\u00a0';
    if (comboEl.classList) comboEl.classList.toggle('is-fever', !!(S.fever && S.combo >= 2));
    lastSec = -1;
    drawPlay();
  }

  function renderStart() {
    bestVal.textContent = S.best > 0 ? fmt(S.best) : '—';
    var target = dailyTarget(dayKey(new Date()));
    dailyText.textContent = todayCleared() ? t('dailyDone') : t('daily', { n: target });
    streakVal.textContent = t('streak', { n: streakNow() });
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', S.muted ? 'false' : 'true');
      soundBtn.setAttribute('aria-label', S.muted ? t('a11y.soundOn') : t('a11y.soundOff'));
      soundBtn.classList.toggle('is-muted', S.muted);
    }
    if (vsBanner) {
      vsBanner.hidden = !S.vs;
      if (S.vs) vsBanner.textContent = t('vs.banner', { vs: fmt(S.vs) });
    }
  }

  function pop(el) {
    if (reduceMotion || !el) return;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
  }

  function gridText() {
    var map = { p: '⬜', g: '🟩', m: '🟥' };
    var marks = S.marks.slice(-GRID_MAX);
    var out = '';
    for (var i = 0; i < marks.length; i++) {
      out += map[marks[i]];
      if (i % 10 === 9 && i < marks.length - 1) out += '\n';
    }
    return out;
  }

  function precisionText() {
    if (!S.errCount) return t('result.precisionNone');
    var avgMs = S.errSumMs / S.errCount;
    var avgPx = S.errSumPx / S.errCount;
    var bestMs = S.errBestMs < 0 ? 0 : S.errBestMs;
    var line = t('result.precision', {
      ms: fmtMs(avgMs),
      px: (Math.round(avgPx * 10) / 10).toFixed(1),
      best: fmtMs(bestMs)
    });
    if (S.fastHits + S.slowHits > 0) {
      line += ' · ' + t('result.precisionDir', { f: S.fastHits, s: S.slowHits });
    }
    return line;
  }

  function renderResult() {
    resultEnd.textContent = S.endCause === 'hearts' ? t('result.endHearts') : t('result.endTime');
    resultScore.textContent = fmt(S.score);
    newBestBadge.hidden = !(S.newBest && S.score > 0);
    resultGrade.textContent = t(gradeKey(S.score));
    resultStats.textContent = t('result.stats', { p: S.perfects, g: S.goods, c: S.bestCombo });
    if (resultPrecision) resultPrecision.textContent = precisionText();
    var target = dailyTarget(dayKey(new Date()));
    if (S.dailyJustCleared || todayCleared()) {
      resultDaily.textContent = t('result.dailyClear', { n: streakNow() });
    } else {
      resultDaily.textContent = t('result.dailyLeft', { n: Math.max(1, target - S.perfects) });
    }
    if (S.vs) {
      resultVs.hidden = false;
      resultVs.textContent = S.score > S.vs
        ? t('vs.win', { vs: fmt(S.vs) })
        : (S.score === S.vs ? t('vs.tie', { vs: fmt(S.vs) }) : t('vs.lose', { vs: fmt(S.vs), gap: fmt(S.vs - S.score) }));
      resultVs.classList.toggle('is-win', S.score > S.vs);
    } else {
      resultVs.hidden = true;
    }
    resultGrid.textContent = gridText();
    /* the gap to the record: hidden on a new best (S.best already holds this round) or with no record yet */
    var toBest = S.best - S.score;
    resultBest.hidden = S.newBest || S.best <= 0 || toBest <= 0;
    resultBest.textContent = resultBest.hidden ? '' : t('result.toBest', { n: fmt(toBest) });
  }

  /* ---------- share: score, a grid of hits, and a dare link ---------- */
  function shareUrl() {
    var base;
    try { base = window.location.origin + window.location.pathname; }
    catch (e) { base = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/14-perfect-moment/'; }
    return base + '?vs=' + S.score;
  }

  function shareText() {
    return t('share.text', { s: fmt(S.score), p: S.perfects, c: S.bestCombo }) + '\n' + gridText();
  }

  function shareResult() {
    if (S.state !== 'over') return;
    var url = shareUrl();
    var text = shareText();
    var done = function (method) {
      if (method === 'clipboard') {
        shareBtn.textContent = t('copied');
        setTimeout(function () { shareBtn.textContent = t('share'); }, 1600);
      }
      track('share_result', { app: APP, method: method, score: S.score });
    };
    if (navigator.share && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
      navigator.share({ title: t('doc.title'), text: text, url: url })
        .then(function () { done('share_link'); }, function () { /* the user closed the sheet */ });
      return;
    }
    var full = text + '\n' + url;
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
    } catch (e) { /* nothing else to try; the score stays on screen */ }
  }

  /* ---------- input ---------- */
  /* the whole play screen takes the tap; its own buttons keep their job */
  function onPlayDown(e) {
    if (S.state !== 'play') return;
    var el = e && e.target;
    while (el && el !== playScreen) {
      var tag = el.tagName ? String(el.tagName).toLowerCase() : '';
      if (tag === 'button' || tag === 'a' || tag === 'input') return;
      el = el.parentNode;
    }
    if (e && e.preventDefault) e.preventDefault();
    tap(e && typeof e.timeStamp === 'number' && e.timeStamp > 0 ? e.timeStamp : now());
  }
  playScreen.addEventListener('pointerdown', onPlayDown);
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', function (e) {
      if (S.state === 'play' && (e.key === ' ' || e.key === 'Enter' || e.code === 'Space')) {
        if (e.repeat) return;
        if (e.preventDefault) e.preventDefault();
        tap(typeof e.timeStamp === 'number' && e.timeStamp > 0 ? e.timeStamp : now());
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (S.state === 'play') pause(); else if (S.state === 'paused') resume();
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && S.state === 'play') pause();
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
  pauseBtn.addEventListener('click', function () { pause(); });
  resumeBtn.addEventListener('click', function () {
    if (Sfx) { Sfx.unlock(); if (Sfx.bgmStart) Sfx.bgmStart(); }
    resume();
  });
  quitBtn.addEventListener('click', function () { end('quit'); });
  shareBtn.addEventListener('click', shareResult);

  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      /* muted: never build an AudioContext; unmuted: this click is the gesture */
      if (Sfx) { Sfx.setMuted(S.muted); if (!S.muted) Sfx.unlock(); }
      save();
      renderStart();
    });
  }

  /* ---------- QA hook (no visible UI) ---------- */
  window.__moment = {
    get state() { return S.state; },
    get score() { return S.score; },
    get hearts() { return S.hearts; },
    get hits() { return S.hits; },
    get perfects() { return S.perfects; },
    get goods() { return S.goods; },
    get misses() { return S.misses; },
    get combo() { return S.combo; },
    get bestCombo() { return S.bestCombo; },
    get perfStreak() { return S.perfStreak; },
    get bestPerfStreak() { return S.bestPerfStreak; },
    get fever() { return S.fever; },
    get mood() { return S.mood; },
    get liveBest() { return S.liveBest; },
    get prevBest() { return S.prevBest; },
    get errAvgMs() { return S.errCount ? S.errSumMs / S.errCount : 0; },
    get errAvgPx() { return S.errCount ? S.errSumPx / S.errCount : 0; },
    get errBestMs() { return S.errBestMs < 0 ? 0 : S.errBestMs; },
    get fastHits() { return S.fastHits; },
    get slowHits() { return S.slowHits; },
    get angle() { return S.angle; },
    get zone() { return S.zone; },
    get good() { return goodFor(S.hits); },
    get perfect() { return perfectFor(goodFor(S.hits)); },
    get speed() { return speedFor(S.hits); },
    get timeLeft() { return Math.max(0, ROUND_MS - S.clock); },
    get endCause() { return S.endCause; },
    get best() { return S.best; },
    get plays() { return S.plays; },
    get perfTotal() { return S.perfTotal; },
    get streak() { return streakNow(); },
    get dailyTarget() { return dailyTarget(dayKey(new Date())); },
    get dailyCleared() { return todayCleared(); },
    get vs() { return S.vs; },
    get newBest() { return S.newBest; },
    get grid() { return gridText(); },
    judge: judge,
    angDiff: angDiff,
    speedFor: speedFor,
    goodFor: goodFor,
    perfectFor: perfectFor,
    multFor: multFor,
    moodFor: moodFor,
    ROUND_MS: ROUND_MS,
    GOOD_H0: GOOD_H0,
    FEVER_AT: FEVER_AT,
    setSeed: function (n) { S.seed = n | 0; return S.seed; },
    start: function () { startRound(); return S.state; },
    /* tapAt(offset): put the dot `offset` degrees from the zone centre and tap */
    tapAt: function (offset) {
      if (S.state !== 'play') return 'ignored';
      S.angle = ((S.zone + (Number(offset) || 0)) % 360 + 360) % 360;
      S.lastTap = -1e9;
      S.lastReal = now();
      return tap(S.lastReal);
    },
    perfectTap: function () { return this.tapAt(0); },
    tick: function (ms) {
      var left = Math.max(0, Number(ms) || 0);
      while (left > 0 && S.state === 'play') {
        var d = Math.min(50, left);
        step(d);
        left -= d;
      }
      S.lastReal = now();
      if (S.state === 'play') drawPlay();
      return S.state;
    },
    pause: pause,
    resume: resume,
    reset: function () {
      clearFx();
      clearConfetti();
      setFever(false);
      S.mood = 0;
      setMood(1);
      if (ring && ring.classList) ring.classList.remove('is-near', 'is-in', 'is-hit-perfect', 'is-hit-good');
      if (playScreen && playScreen.classList) playScreen.classList.remove('is-near', 'is-in');
      S.state = 'idle';
      show('start');
      renderStart();
      return true;
    }
  };

  /* ---------- boot ---------- */
  load();
  S.vs = readVs();
  S.mood = 0;
  setMood(1);
  show('start');
  renderStart();
  if (I18N && I18N.onChange) {
    I18N.onChange(function () {
      renderStart();
      if (S.state === 'play' || S.state === 'paused') renderPlayHud();
      if (S.state === 'over') renderResult();
      shareBtn.textContent = t('share');
    });
  }
})();
