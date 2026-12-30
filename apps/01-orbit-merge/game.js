/*!
 * 별수없다 (Starstuck, 옛 이름 Orbit Merge) — game.js — v1.11.0
 * A drop-and-merge arcade puzzle. 100% original vanilla JavaScript,
 * no libraries, no external assets. (The page loads one GA4 tag; this
 * file itself never talks to a server.)
 * MIT License — see /LEGAL.md
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * KO/EN — every string that reaches the screen goes through the shared
   * switch (../../assets/i18n.js, dictionary in i18n.js). If either file is
   * missing, t() falls back to the Korean dictionary and then to the Korean
   * text, so the game never loses a word it had before.
   * ------------------------------------------------------------------ */
  var I18N = window.MonoMintI18n || null;
  function t(key, vars) {
    var s;
    if (I18N) { s = I18N.t(key, vars); if (s !== key) { return s; } }
    var d = window.MM_I18N && window.MM_I18N.ko;
    s = d && d[key];
    if (!s) { return ''; }
    return vars ? String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return vars[k] === undefined ? m : String(vars[k]);
    }) : s;
  }

  /* ------------------------------------------------------------------ *
   * Config
   * ------------------------------------------------------------------ */
  var COLS = 5;
  var ROWS = 8;
  var MAX_LEVEL = 6;

  var POP_MS = 230;
  var FALL_MIN_MS = 400;    // gravity fall: a short hop still reads…
  var FALL_CELL_MS = 45;    // …and every extra cell of travel adds this much
  var FALL_MAX_MS = 720;    // empty board 720ms, a 7-high stack ≈ 445ms
  var SLAM_MS = 90;         // a second tap finishes the rest of the flight
  var SLAM_GUARD_MS = 120;  // the drop tap's own stray events cannot slam
  var SPARK_MS = 20;        // one fall spark every ~20ms behind the core
  var SQUASH_MS = 340;      // landing squash settles in this window
  var TRAIL_STEPS = 3;      // faint after-images right behind the falling core
  var CODEX_MIN_H = 22;     // reserved strip for the merge ladder
  var CODEX_MAX_H = 28;
  /* v1.7.1 — the strip above the board carries three things in one row: the
     floor countdown pill (`상승 N수`), the merge ladder, and the full-column
     badge (`꽉 찬 열 N/2`). Their widths are measured once per resize and both
     pills reserve their widest text, so a 320-360px phone keeps all three
     apart instead of stacking the right badge on the ladder. The strip height
     never changes, so the board is never pushed down. */
  var STRIP_PAD = 4;        // gap from the stage edge to a pill
  var STRIP_GAP = 7;        // minimum gap between the ladder and either pill
  var CODEX_MIN_D = 11;     // the ladder chip diameter never drops below this
  var LAUNCH_ROWS = 0.95;   // height of the launcher band, in cells
  var PAD_X = 10;
  var PAD_Y = 8;

  /* v1.6.6 — the FEVER gauge now asks for 10 chain units (0.10 each) instead
     of ~8 (0.13). Measured on this engine with identical seeds: with 0.13 a
     lucky early chain filled the gauge on 28.7% of an unaimed run's drops;
     at 0.10 that falls to 24.0% and the top-decile unaimed score drops about
     5% (the extreme tail is unchanged — it comes from long runs, not from
     FEVER). Attentive play still fires FEVER about four times a run and keeps
     the daily band: 5,000 ≈ 47-49% of runs, 86-87% within three runs. */
  var FEVER_MS = 7000;
  var FEVER_PER_MERGE = 0.10;
  var CHAIN_SHOW_MS = 1500;
  var UNDO_CHARGES = 3;         // one-step undos per run
  var END_DELAY_MS = 250;       // let the second lamp light before the result (v1.20.1: 700 → 250)
  var DANGER_ROWS = ROWS - 1;   // a column this tall is one drop from full
  var MAX_FULL_COLS = 2;        // this many columns full to the ceiling end the run

  /* v1.6.2 — rising floor. Every so often the whole floor pushes up one row:
     a new core appears under each column and the stack above it climbs. The
     countdown starts at RISE_BASE drops and tightens with the score phase down
     to RISE_MIN, so a long run cannot camp on a tall pile forever. */
  var RISE_BASE = 10;
  var RISE_MIN = 8;
  var RISE_FX_MS = 320;         // bottom sweep + shake of one floor push

  var KEY_BEST = 'orbitmerge.best';
  var KEY_DAILY = 'orbitmerge.daily';      // [{ date, clear }] — most recent first
  var KEY_STREAK = 'orbitmerge.streak';    // { last, count }
  var KEY_STATS = 'orbitmerge.stats';      // { games, bestChain, bursts, bestBursts, dailyClears, recent, bins }
  var KEY_A11Y = 'orbitmerge.a11y';        // { contrast, motion }
  /* v1.6.4 — daily goals re-measured for the v1.6.1/v1.6.2 rules (two full
     columns end the run, the floor pushes up every 8-10 drops). 100 simulated
     runs per play style on the real engine: unaimed drops end around 1,500
     points (median; p90 ≈ 3,500), while merge/chain/hold-aware play medians
     around 6,000. The band sits above the unaimed range and below the
     attentive median, so the goal takes intent but is reachable in a few
     tries. Six steps of 400 keep day-to-day variety. */
  var DAILY_TARGETS = [3000, 3400, 3800, 4200, 4600, 5000];
  var DAILY_KEEP = 21;                     // daily results kept on the device
  var RECENT_MAX = 7;                      // finished-run scores kept for the trend chart
  var DIST_BINS = 5;                       // lifetime score bands for the histogram
  var DIST_TOP = [999, 2999, 4999, 7999];  // upper edge of bins 0-3; bin 4 is 8,000+
  var LIVE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/01-orbit-merge/';
  /* v1.10.0 — which web-game portal we run on (../../assets/portal.js).
     'web' is our own site; a failed load keeps the game exactly as before. */
  var P = window.MMPortal || { id: 'web', onPortal: false, pageUrl: null };
  /* v1.7.5 — a deep link opens today's challenge straight away:
     apps/01-orbit-merge/?mode=daily skips the start overlay and deals the
     seeded daily board in the same tick. Any other value (or a query string
     this browser cannot parse) keeps the usual start screen. */
  var BOOT_MODE = (function () {
    try {
      return new URLSearchParams(window.location.search).get('mode');
    } catch (e) { return null; }
  })();
  /* v1.13.1 — challenge link (1223-4 spec): ?t= is the friend's score to beat.
     Anything that is not a plain whole number is ignored. Nothing else about
     the friend (name, device, time) is in the link. */
  var BOOT_DARE = (function () {
    try {
      var v = new URLSearchParams(window.location.search).get('t') || '';
      return /^\d{1,7}$/.test(v) && Number(v) > 0 ? Number(v) : 0;
    } catch (e) { return 0; }
  })();
  var WEEKDAYS = ['\uc77c', '\uc6d4', '\ud654', '\uc218', '\ubaa9', '\uae08', '\ud1a0'];
  var WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function weekdayShort(i) {
    return (I18N && I18N.lang === 'en') ? WEEKDAYS_EN[i] : WEEKDAYS[i];
  }

  /* ------------------------------------------------------------------ *
   * Analytics (GA4 G-SLP33NQ8TS) — aggregate events only
   * No user id, no personal data. The wrapper swallows every failure so an
   * ad blocker or a blocked gtag can never break the game.
   * ------------------------------------------------------------------ */
  var APP_ID = '01-orbit-merge';

  function track(name, params) {
    params = params || {};
    if (params.app && !params.app_id) { params.app_id = params.app; }  /* 1222-45: 3종 같은 이름 app_id */
    if (name === 'game_start' && VIA_DARE) { params.via = 'dare'; }  /* 도전 링크로 들어온 판 */
    try {
      if (typeof window.gtag === 'function') { window.gtag('event', name, params); }
    } catch (_) {}
  }
  var VIA_DARE = /[?&]t=\d/.test(window.location.search);
  /* 1222-45: 스크립트 오류 측정 — 앱 이름과 문구 앞 80자만(주소는 지움), 같은 오류는 한 번 */
  var seenErr = {};
  window.addEventListener('error', function (e) {
    var m = String((e && e.message) || 'error').replace(/https?:\S+/g, '').slice(0, 80);
    if (seenErr[m]) { return; }
    seenErr[m] = 1;
    track('app_error', { app_id: APP_ID, message: m });
  });


  /* The player's chosen run type, not the UI state (S.mode). */
  function trackMode() { return S.dailyRun ? 'daily' : 'normal'; }

  /* Score-anchored difficulty curve: spawn odds for levels 1-4 at each anchor.
     The odds blend linearly between anchors, so the ramp rises smoothly.
     Anchors roughly: opening (0-800), cruise (2-4k), pressure (7k), late (11k+).
     v1.6.5 — the opening anchor halves its high-core odds: the level-3 weight
     goes 0.08 → 0.04 (and 4, which never spawned at the opening, stays 0).
     The 0.04 taken out of the 3-slot is paid back to levels 1-2 in their 2:1
     ratio, so the anchor still sums to 1.00: writing 0.04 alone would leave a
     0.96 sum, and rollLevel's leftover branch would turn the missing 4% into
     level-4 cores — a bigger free gift than the 3s we meant to remove. */
  var CURVE = [
    { at: 0,     w: [0.64, 0.32, 0.04, 0.00] },
    { at: 800,   w: [0.53, 0.31, 0.12, 0.04] },
    { at: 2000,  w: [0.45, 0.31, 0.16, 0.08] },
    { at: 4000,  w: [0.37, 0.30, 0.21, 0.12] },
    { at: 7000,  w: [0.31, 0.28, 0.24, 0.17] },
    { at: 11000, w: [0.26, 0.26, 0.26, 0.22] }
  ];
  /* Rescue bias: when the tallest column is one cell from the top, the mix
     leans back toward small cores so a nearly lost run still has an out.
     v1.6.5 — the blend weight drops 0.35 → 0.25: a rescue used to be a big
     free swing toward level 1-2, which also let a barely-surviving tap-fest
     coast into high scores. A quarter-mix still leans away from a new top
     core, but survival now costs a little board management. */
  var RESCUE_W = [0.66, 0.30, 0.04, 0.00];
  var RESCUE_MIX = 0.25;

  /* Fixed orbit of fever starlight streaks (visual only, seeded at load). */
  var FEVER_STARS = [];
  (function () {
    for (var i = 0; i < 22; i++) {
      FEVER_STARS.push({
        a: Math.random() * Math.PI * 2,
        r: 0.55 + Math.random() * 1.05,
        len: 0.45 + Math.random() * 0.9,
        dir: Math.random() < 0.5 ? -1 : 1,
        w: 0.7 + Math.random() * 0.9
      });
    }
  })();

  /* 2026-12-31 — 밤하늘 장식 (순수 시각). 고정 시드 PRNG로 한 번만 만들어 두어
     매번 같은 밤하늘이 나오고, 일일 챌린지의 S.rng는 건드리지 않는다. 좌표는
     G.w/G.h에 대한 비율이라 리사이즈에도 그대로 맞는다. 별 구슬(코어) 가시성이
     최우선이라 별가루는 작고 어둡게, 성운은 아주 옅게만 깐다. */
  var SKY = (function () {
    var r = mulberry32(0x0b17a11);
    var stars = [];
    var i;
    for (i = 0; i < 78; i++) {
      var big = i < 7;
      stars.push({
        x: r(),
        y: r(),
        s: big ? 0.9 + r() * 0.5 : 0.35 + r() * 0.65,
        a: big ? 0.5 + r() * 0.28 : 0.16 + r() * 0.32,
        sp: 0.0006 + r() * 0.0016,
        ph: r() * Math.PI * 2,
        big: big,
        hue: r()
      });
    }
    return { stars: stars };
  })();

  /* level → palette. Original neon set, no brand colours. */
  var LEVELS = [null,
    { a: '#a6f7ff', b: '#0b566e', g: '#39d9ff' },
    { a: '#b7cbff', b: '#17387f', g: '#5b8dff' },
    { a: '#d9b3ff', b: '#41197a', g: '#a765ff' },
    { a: '#ffb3dc', b: '#711544', g: '#ff5fa8' },
    { a: '#ffc39a', b: '#7d3208', g: '#ff8a4c' },
    { a: '#ffe6a0', b: '#7f5a08', g: '#ffc93c' }
  ];

  /* ------------------------------------------------------------------ *
   * DOM
   * ------------------------------------------------------------------ */
  var stage = document.getElementById('stage');
  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');

  var scoreEl = document.getElementById('score');
  var scoreLabelEl = document.getElementById('scoreLabel');
  var bestEl = document.getElementById('best');
  var bestWrap = bestEl.parentNode;
  var chainEl = document.getElementById('chain');
  var feverEl = document.getElementById('fever');
  var soundBtn = document.getElementById('sound');
  var undoBtn = document.getElementById('undoBtn');
  var undoTextEl = document.getElementById('undoText');
  var nx1El = document.getElementById('nx1');
  var nx2El = document.getElementById('nx2');
  var nextLv1El = document.getElementById('nextLv1');
  var nextLv2El = document.getElementById('nextLv2');
  var restartBtn = document.getElementById('restartBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var pauseScr = document.getElementById('oscrPause');
  var resumeBtn = document.getElementById('resumeBtn');
  var rescueScr = document.getElementById('oscrRescue');
  var rescueEyebrow = document.getElementById('rescueEyebrow');
  var rescueTitleEl = document.getElementById('rescueTitle');
  var rescueSubEl = document.getElementById('rescueSub');
  var rescueMainBtn = document.getElementById('rescueMainBtn');
  var rescueSwapBtn = document.getElementById('rescueSwapBtn');
  var rescueSkipBtn = document.getElementById('rescueSkipBtn');

  var startScr = document.getElementById('oscr');
  var overScr = document.getElementById('oscrOver');
  var startBtn = document.getElementById('startBtn');
  var dailyBtn = document.getElementById('dailyBtn');
  var dailySubEl = document.getElementById('dailySub');
  var dailyResultEl = document.getElementById('dailyResult');
  var againBtn = document.getElementById('againBtn');
  var overSwitchBtn = document.getElementById('overSwitchBtn');
  var finalScoreEl = document.getElementById('finalScore');
  var overChainEl = document.getElementById('overChain');
  var overBurstEl = document.getElementById('overBurst');
  var overDropsEl = document.getElementById('overDrops');
  var overChainChip = document.getElementById('overChainChip');
  var overBurstChip = document.getElementById('overBurstChip');
  var overDropsChip = document.getElementById('overDropsChip');
  var finalBestEl = document.getElementById('finalBest');
  var newRecordEl = document.getElementById('newRecord');
  var shareBtn = document.getElementById('shareBtn');
  var shareOutEl = document.getElementById('shareOut');
  var copyScoreBtn = document.getElementById('copyScoreBtn');
  var cardBtn = document.getElementById('cardBtn');

  var overTitleEl = document.getElementById('overTitle');
  var statsBtn = document.getElementById('statsBtn');
  var statsSheet = document.getElementById('statsSheet');
  var statsClose = document.getElementById('statsClose');
  var stGamesEl = document.getElementById('stGames');
  var stBestEl = document.getElementById('stBest');
  var stChainEl = document.getElementById('stChain');
  var stBurstEl = document.getElementById('stBurst');
  var stBurstSubEl = document.getElementById('stBurstSub');
  var stDailyEl = document.getElementById('stDaily');
  var stWeekEl = document.getElementById('stWeek');
  var stStreakEl = document.getElementById('stStreak');
  var weekStripEl = document.getElementById('weekStrip');
  var recentChartEl = document.getElementById('recentChart');
  var recentEmptyEl = document.getElementById('recentEmpty');
  var stRecentAvgEl = document.getElementById('stRecentAvg');
  var distChartEl = document.getElementById('distChart');
  var distEmptyEl = document.getElementById('distEmpty');
  var stDistTotalEl = document.getElementById('stDistTotal');
  var optContrast = document.getElementById('optContrast');
  var optMotion = document.getElementById('optMotion');
  var optMotionNote = document.getElementById('optMotionNote');
  var optBgm = document.getElementById('optBgm');
  var toastEl = document.getElementById('toast');

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */
  var S = {
    mode: 'idle',        // idle | playing | over
    cols: [],            // cols[c] = array of cores, index 0 = bottom row
    boardRev: 0,         // bumped whenever the board changes (chain preview cache key)
    score: 0,
    fullCols: 0,         // columns full to the ceiling as of the last landing
    best: 0,
    paused: false,       // 1219-27: P / Esc / the pause button freeze the run
    bestStart: 0,        // best when this run began
    newBest: false,      // NEW BEST banner already fired this run
    dailyRun: null,      // { date, target } while a daily challenge is running
    dailyCleared: false, // today's target reached this run (v1.7.6)
    run: { bestChain: 0, bursts: 0 },  // totals collected for the current run
    drops: 0,            // cores landed this run (the result panel's 생존 수)
    rng: null,           // seeded PRNG for the daily challenge, null = Math.random
    current: 1,
    queue: [1, 1],       // the next two cores; index 0 drops first
    undo: null,          // the board as it was before the last drop
    undoLeft: UNDO_CHARGES,
    endAt: 0,            // S.t at which a closed board shows the result
    dangerOn: false,     // ceiling warning already shown on this climb
    aim: 2,
    fall: null,          // { col, lvl, row, t0, dur, slam, p0, slamT0 } while a core is in the air
    lastMulti: null,     // { kind, neighbours, pts, lvl, at } — last multi merge
    multis: 0,           // multi merges this run (diagnostics)
    maxLvl: 1,           // highest core level reached this run (merge ladder)
    chain: 0,
    chainAt: -9999,
    chainGaugeKey: -1,  // last drawn CHAIN gauge step (0..50)
    feverGauge: 0,
    feverActive: false,
    feverUntil: 0,
    particles: [],
    floats: [],
    rings: [],
    phase: 0,
    riseIn: RISE_BASE,   // drops left before the floor pushes up one row
    riseAt: -9999,       // timestamp of the last floor push (for its sweep fx)
    lastMerge: null,
    shake: 0,
    flash: 0,
    t: 0
  };

  var G = { w: 0, h: 0, dpr: 1, cell: 40, gx: 0, gy: 0, gridW: 0, gridH: 0, launchY: 0,
            codexH: 0, codex: null };

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd() { return S.rng ? S.rng() : Math.random(); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function colX(c) { return G.gx + (c + 0.5) * G.cell; }
  function rowY(i) { return G.gy + (ROWS - 1 - i + 0.5) * G.cell; }

  function rr(x, y, w, h, r) {
    var k = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + w - k, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + k);
    ctx.lineTo(x + w, y + h - k);
    ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
    ctx.lineTo(x + k, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - k);
    ctx.lineTo(x, y + k);
    ctx.quadraticCurveTo(x, y, x + k, y);
    ctx.closePath();
  }

  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* '#a6f7ff' + alpha → 'rgba(…)' so additive glows can fade smoothly. */
  function hexA(hex, a) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ------------------------------------------------------------------ *
   * Persistence (best score only — nothing leaves the device)
   * ------------------------------------------------------------------ */
  function loadBest() {
    try { return parseInt(localStorage.getItem(KEY_BEST) || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem(KEY_BEST, String(v)); } catch (e) { /* ignore */ }
  }
  function loadJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function saveJSON(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ *
   * Lifetime stats (local only — nothing leaves the device)
   * ------------------------------------------------------------------ */
  var STATS = { games: 0, bestChain: 0, bursts: 0, bestBursts: 0, dailyClears: 0, recent: [], bins: [0, 0, 0, 0, 0] };

  function toInt(v) {
    v = parseInt(v, 10);
    return isFinite(v) && v > 0 ? v : 0;
  }

  /* The last few finished-run scores, oldest first. Saved data from before
     v1.5.7 has no `recent`, and anything malformed is dropped, so an old or
     hand-edited entry can never break the records sheet. */
  function recentList(v) {
    if (!Array.isArray(v)) { return []; }
    var out = [];
    for (var i = 0; i < v.length; i++) {
      var n = parseInt(v[i], 10);
      if (isFinite(n) && n >= 0) { out.push(n); }
    }
    return out.length > RECENT_MAX ? out.slice(-RECENT_MAX) : out;
  }

  /* Lifetime score distribution: 5 counted bands (~999 / 1k~ / 3k~ / 5k~ /
     8k+). Saved data from before v1.6.9 has no `bins`, so a missing, short,
     long or malformed array becomes five zeroes instead of breaking the sheet.
     The game only ever adds to it — the 7-run `recent` list keeps its own
     window, so the histogram outlives it. */
  function distBins(v) {
    var out = [];
    for (var i = 0; i < DIST_BINS; i++) { out.push(0); }
    if (!Array.isArray(v)) { return out; }
    for (var j = 0; j < DIST_BINS && j < v.length; j++) {
      var n = parseInt(v[j], 10);
      out[j] = (isFinite(n) && n > 0) ? n : 0;
    }
    return out;
  }

  function distIndex(score) {
    var n = parseInt(score, 10);
    if (!isFinite(n) || n < 0) { return 0; }
    for (var i = 0; i < DIST_TOP.length; i++) {
      if (n <= DIST_TOP[i]) { return i; }
    }
    return DIST_BINS - 1;
  }

  function loadStats() {
    var s = loadJSON(KEY_STATS);
    if (!s || typeof s !== 'object') {
      /* First run on v1.1.0: seed the all-time daily clear count from whatever
         days are already stored, so an existing streak is not shown as zero. */
      var list = dailyList();
      var n = 0;
      for (var i = 0; i < list.length; i++) { if (list[i].clear) { n++; } }
      STATS.dailyClears = n;
      STATS.bins = distBins(null);
      if (n > 0) { saveStats(); }
      return;
    }
    STATS.games = toInt(s.games);
    STATS.bestChain = toInt(s.bestChain);
    STATS.bursts = toInt(s.bursts);
    STATS.bestBursts = toInt(s.bestBursts);
    STATS.dailyClears = toInt(s.dailyClears);
    STATS.recent = recentList(s.recent);
    STATS.bins = distBins(s.bins);
  }

  function saveStats() {
    saveJSON(KEY_STATS, {
      games: STATS.games,
      bestChain: STATS.bestChain,
      bursts: STATS.bursts,
      bestBursts: STATS.bestBursts,
      dailyClears: STATS.dailyClears,
      recent: recentList(STATS.recent),
      bins: distBins(STATS.bins)
    });
  }

  /* Keep the finished run's score for the trend chart (oldest first, newest at
     the end). The same orbitmerge.stats key carries it — no new storage key. */
  function recordRecentScore(score) {
    var n = parseInt(score, 10);
    if (!isFinite(n) || n < 0) { return; }
    STATS.recent = recentList(STATS.recent);
    STATS.recent.push(n);
    if (STATS.recent.length > RECENT_MAX) { STATS.recent = STATS.recent.slice(-RECENT_MAX); }
    /* Same run, same save: the histogram band counts every finished run,
       while `recent` keeps only the last seven. */
    STATS.bins = distBins(STATS.bins);
    STATS.bins[distIndex(n)] += 1;
    saveStats();
  }

  /* Fold the finished run into the lifetime totals. */
  function commitRunStats() {
    var run = S.run;
    if (!run) { return; }
    var changed = false;
    if (run.bestChain > STATS.bestChain) { STATS.bestChain = run.bestChain; changed = true; }
    if (run.bursts > STATS.bestBursts) { STATS.bestBursts = run.bursts; changed = true; }
    if (run.bursts > 0) { STATS.bursts += run.bursts; changed = true; }
    if (changed) { saveStats(); }
  }

  /* ------------------------------------------------------------------ *
   * Accessibility preferences (colour-blind contrast, reduced motion)
   *
   * The OS `prefers-reduced-motion` flag is deliberately NOT consulted here.
   * Android (One UI's "remove animations", power saving, accessibility
   * defaults) reports `reduce` for plenty of players who never asked for it,
   * and that flag used to switch the fall, trail, sparks, merge particles,
   * shock rings, squash and shake all off at once — the board looked dead.
   * The in-game `모션 줄이기` toggle is the one and only control now, it is
   * always switchable, and it is remembered per device.
   * ------------------------------------------------------------------ */
  var A11Y = { contrast: false, motion: false };

  function loadA11y() {
    var a = loadJSON(KEY_A11Y);
    if (a && typeof a === 'object') {
      A11Y.contrast = !!a.contrast;
      A11Y.motion = !!a.motion;
    }
  }

  function saveA11y() {
    saveJSON(KEY_A11Y, { contrast: A11Y.contrast, motion: A11Y.motion });
  }

  /* True only while the player has switched "모션 줄이기" on themselves. */
  function calm() { return A11Y.motion; }

  var Rules = window.OrbitRules;

  /* v1.13.0 — the effects added here (hit-stop, star sparks, extra shake)
     also stay off under the OS reduced-motion flag. The older board effects
     still follow only the in-game toggle, for the reason given above. */
  var OS_REDUCE = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function stillFx() { return calm() || !!(OS_REDUCE && OS_REDUCE.matches); }

  function punch(fx, x, y) {
    if (!fx || stillFx()) { return; }
    S.hitStop = Math.max(S.hitStop || 0, fx.stopMs);
    S.shake = Math.max(S.shake, fx.shake);
    addRing(x, y, '#ffe9a8', G.cell * (1.3 + fx.stars * 0.05), 3);
    for (var i = 0; i < fx.stars; i++) {
      var a = (i / fx.stars) * Math.PI * 2 + Math.random() * 0.3;
      var sp = rand(120, 270);
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: rand(0.35, 0.75), max: 0.75,
        size: rand(2.6, 5), color: i % 3 ? '#ffd76a' : '#fff6d8', star: true
      });
    }
  }

  function applyA11y() {
    var b = document.body;
    if (b) {
      b.classList.toggle('a11y-contrast', A11Y.contrast);
      b.classList.toggle('a11y-reduce', calm());
    }
    if (optContrast) { optContrast.checked = A11Y.contrast; }
    if (optMotion) { optMotion.checked = A11Y.motion; optMotion.disabled = false; }
    if (optMotionNote) { optMotionNote.textContent = t('opt.motionDesc'); }
  }

  /* ------------------------------------------------------------------ *
   * Daily challenge seed (local date only — nothing leaves the device)
   * ------------------------------------------------------------------ */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function yesterdayKey() {
    var d = new Date();
    d.setDate(d.getDate() - 1);
    return dateKey(d);
  }
  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    var f = function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    /* v1.18.0 — undo rewinds the daily draw as well. */
    f.get = function () { return a; };
    f.set = function (v) { a = v; };
    return f;
  }
  function dailyTarget(key) {
    return DAILY_TARGETS[hashSeed(key) % DAILY_TARGETS.length];
  }
  function currentStreak() {
    var st = loadJSON(KEY_STREAK);
    if (!st || !st.count) { return 0; }
    if (st.last === dateKey() || st.last === yesterdayKey()) { return st.count; }
    return 0;
  }

  /* Daily results live as a short list of { date, clear } records, newest
     first. v1.0.2 stored a single object, which still reads fine here. */
  function dailyList() {
    var raw = loadJSON(KEY_DAILY);
    var out = [];
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        var r = raw[i];
        if (r && typeof r.date === 'string') { out.push({ date: r.date, clear: !!r.clear }); }
      }
    } else if (raw && typeof raw.date === 'string') {
      out.push({ date: raw.date, clear: !!raw.clear });
    }
    return out;
  }

  function dailyRecord(list, key) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].date === key) { return list[i]; }
    }
    return null;
  }

  function saveDailyList(list) {
    list.sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
    saveJSON(KEY_DAILY, list.slice(0, DAILY_KEEP));
  }

  function todayCleared() {
    var rec = dailyRecord(dailyList(), dateKey());
    return !!(rec && rec.clear);
  }

  /* The last seven local days, oldest first, with their weekday letter. */
  function last7() {
    var out = [];
    var now = new Date();
    for (var i = 6; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      out.push({ key: dateKey(d), wd: weekdayShort(d.getDay()), today: i === 0 });
    }
    return out;
  }

  function weekClears(list) {
    var days = last7();
    var n = 0;
    for (var i = 0; i < days.length; i++) {
      var rec = dailyRecord(list, days[i].key);
      if (rec && rec.clear) { n++; }
    }
    return n;
  }
  function refreshDailySub() {
    if (!dailyBtn || !dailySubEl) { return; }
    var key = dateKey();
    var cleared = todayCleared();
    var streak = currentStreak();
    var txt = cleared
      ? t('dailySub.clear')
      : t('dailySub.target', { target: fmt(dailyTarget(key)) });
    if (streak >= 2) { txt += ' \u00b7 ' + t('dailySub.streak', { streak: streak }); }
    dailySubEl.textContent = txt;
    dailyBtn.classList.toggle('is-clear', cleared);
  }

  /* ------------------------------------------------------------------ *
   * Layout
   * ------------------------------------------------------------------ */
  function resize() {
    var rect = stage.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    G.w = Math.max(1, Math.round(rect.width));
    G.h = Math.max(1, Math.round(rect.height));
    G.dpr = dpr;

    canvas.width = Math.round(G.w * dpr);
    canvas.height = Math.round(G.h * dpr);
    canvas.style.width = G.w + 'px';
    canvas.style.height = G.h + 'px';

    /* A thin merge ladder lives in a reserved strip at the top of the board,
       so it can never sit on a grid cell at any viewport size. */
    G.codexH = Math.round(clamp(G.h * 0.036, CODEX_MIN_H, CODEX_MAX_H));
    var top = G.codexH + 4;

    var cellW = (G.w - PAD_X * 2) / COLS;
    var cellH = (G.h - top - PAD_Y) / (ROWS + LAUNCH_ROWS);
    G.cell = Math.max(18, Math.min(cellW, cellH));

    G.gridW = G.cell * COLS;
    G.gridH = G.cell * ROWS;
    var totalH = G.gridH + G.cell * LAUNCH_ROWS;
    G.gx = (G.w - G.gridW) / 2;
    G.gy = top + (G.h - top - totalH) / 2 + G.cell * LAUNCH_ROWS;
    G.launchY = G.gy - G.cell * LAUNCH_ROWS * 0.5;
    layoutCodex();
  }

  /* Width of a strip label in the weight the strip draws it with. */
  function stripTextWidth(text, fs) {
    ctx.save();
    ctx.font = '800 ' + fs + 'px ui-sans-serif, system-ui, sans-serif';
    var w = ctx.measureText(text).width;
    ctx.restore();
    return w;
  }

  /* Geometry of the merge ladder: six level chips in palette order, then the
     burst mark, plus the measured boxes of the two pills that share the strip.
     Kept in G so the renderer and the diagnostics agree. */
  function layoutCodex() {
    /* Both pills are measured against their widest text (`상승 10수`,
       `꽉 찬 열 2/2`) so ticking the countdown or filling a column never moves
       them. The ladder then takes whatever width is left, stepping its chip
       diameter down instead of letting either end collide with it. */
    var fsR = Math.round(clamp(G.codexH * 0.4, 8, 10));
    var riseW = Math.round(stripTextWidth(t('canvas.riseWide'), fsR) + fsR * 1.35);
    var lampR = Math.round(clamp(G.codexH * 0.24, 4, 6));
    var fullW = Math.ceil(lampR * 4.7);

    var perD = MAX_LEVEL * 1.62 + 1.04;   // ladder width = d * perD
    var room = G.w - STRIP_PAD * 2 - riseW - fullW - STRIP_GAP * 2;

    var d = Math.max(CODEX_MIN_D, Math.min(clamp(G.codexH * 0.6, 12, 17), room / perD));
    var gap = d * 0.62;
    var burstD = d * 1.04;
    var w = MAX_LEVEL * (d + gap) + burstD;
    /* Centre the ladder in the band the two pills leave, not on the stage: a
       wider right badge then costs the left gap nothing and both ends keep
       their minimum gap. */
    var bandL = STRIP_PAD + riseW + STRIP_GAP;
    var bandR = G.w - STRIP_PAD - fullW - STRIP_GAP;
    var left = bandL + Math.max(0, (bandR - bandL - w) / 2);
    var cy = G.codexH * 0.5 + 2;
    var chips = [];
    for (var l = 1; l <= MAX_LEVEL; l++) {
      chips.push({ lvl: l, x: left + (l - 1) * (d + gap) + d / 2, y: cy, r: d / 2, burst: false });
    }
    chips.push({ lvl: MAX_LEVEL, x: left + MAX_LEVEL * (d + gap) + burstD / 2, y: cy, r: burstD / 2, burst: true });
    G.codex = {
      h: G.codexH, y: cy, d: d, w: w, left: left, chips: chips,
      riseW: riseW, fullW: fullW, fsR: fsR, lampR: lampR
    };
  }

  /* ------------------------------------------------------------------ *
   * Game flow
   * ------------------------------------------------------------------ */
  function tallest() {
    var h = 0;
    for (var c = 0; c < COLS; c++) {
      if (S.cols[c].length > h) { h = S.cols[c].length; }
    }
    return h;
  }

  /* How many columns are stacked all the way to the ceiling. A merge that
     empties cells lowers the count again, so this is read fresh every time. */
  function fullCols() {
    var n = 0;
    for (var c = 0; c < COLS; c++) {
      if (S.cols[c] && S.cols[c].length >= ROWS) { n++; }
    }
    return n;
  }

  /* Index of the last curve anchor the score has passed. */
  function phaseOf(score) {
    var i = 0;
    while (i + 1 < CURVE.length && score >= CURVE[i + 1].at) { i++; }
    return i;
  }

  /* Drops between floor pushes: 10 at the opening, 9 from the cruise phase and
     8 from the pressure phase on, never less than RISE_MIN. Read fresh each
     time, so a run that jumps a phase tightens the next countdown. */
  function risePeriod() {
    return Math.max(RISE_MIN, RISE_BASE - Math.floor(phaseOf(S.score) / 2));
  }

  function spawnWeights() {
    var i = phaseOf(S.score);
    var a = CURVE[i];
    var b = CURVE[Math.min(i + 1, CURVE.length - 1)];
    var t = (b === a) ? 0 : clamp((S.score - a.at) / (b.at - a.at), 0, 1);
    var w = [];
    var k;
    for (k = 0; k < 4; k++) { w.push(a.w[k] + (b.w[k] - a.w[k]) * t); }
    if (tallest() >= ROWS - 1) {
      for (k = 0; k < 4; k++) { w[k] = w[k] * (1 - RESCUE_MIX) + RESCUE_W[k] * RESCUE_MIX; }
    }
    return w;
  }

  function rollLevel() {
    var w = spawnWeights();
    var r = rnd();
    var acc = 0;
    for (var k = 0; k < 4; k++) {
      acc += w[k];
      if (r < acc) { return k + 1; }
    }
    return 4;
  }

  function reset() {
    S.cols = [];
    for (var c = 0; c < COLS; c++) { S.cols.push([]); }
    S.boardRev += 1;
    S.score = 0;
    S.newBest = false;
    S.dailyCleared = false;
    bestWrap.classList.remove('is-record');
    scoreEl.classList.remove('is-goal');
    S.chain = 0;
    S.chainAt = -9999;
    S.feverGauge = 0;
    S.feverActive = false;
    S.feverUntil = 0;
    feverEl.style.width = '0%';
    feverEl.classList.remove('is-full');
    S.particles.length = 0;
    S.floats.length = 0;
    S.rings.length = 0;
    S.phase = 0;
    S.lastMerge = null;
    S.shake = 0;
    S.hitStop = 0;
    S.flash = 0;
    S.aim = Math.floor(COLS / 2);
    S.run = { bestChain: 0, bursts: 0 };
    S.drops = 0;
    S.playSec = 0;
    S.clearSec = 0;
    S.current = rollLevel();
    S.queue = [rollLevel(), rollLevel()];
    S.fall = null;
    S.lastMulti = null;
    S.multis = 0;
    S.maxLvl = 1;
    stage.classList.remove('is-fever');
    S.undo = null;
    S.undoLeft = UNDO_CHARGES;
    S.endAt = 0;
    S.dangerOn = false;
    S.fullCols = 0;
    S.riseIn = risePeriod();
    S.riseAt = -9999;
    /* 1221-49 — reward hooks: one bomb, two core swaps and one revive per
       normal run (1221-70 data pack). The daily challenge never offers them, so its target stays
       the same for everyone. */
    S.boost = { bomb: 1, swap: 2, revive: 1 };
    S.reward = null;
    if (window.MMAdGate) { MMAdGate.resetRound(APP_ID); }
  }

  /* 1219-27 — a run cut short by restart (R or the button) or by leaving the
     page used to drop its score: the best was only saved at game over, so a
     first run restarted mid-way showed BEST 0 again. */
  function keepBest() {
    if (S.score > S.best) { S.best = S.score; saveBest(S.best); }
  }

  function startGame(daily) {
    if (S.mode === 'playing') { keepBest(); }
    if (S.reward) { closeReward(); }
    setPaused(false, true);
    var key = dateKey();
    S.dailyRun = daily ? { date: key, target: dailyTarget(key) } : null;
    S.rng = daily ? mulberry32(hashSeed('orbit-' + key)) : null;
    if (dailyResultEl) { dailyResultEl.classList.add('hidden'); }
    if (shareOutEl) { shareOutEl.classList.add('hidden'); shareOutEl.value = ''; }
    reset();
    announce('');
    S.mode = 'playing';
    S.bestStart = S.best;
    disarmRestart();
    STATS.games += 1;
    saveStats();
    track('game_start', { app_id: APP_ID, mode: trackMode() });
    startScr.classList.add('hidden');
    overScr.classList.add('hidden');
    setTools(false);
    closeStats();
    if (window.Sfx) {
      /* Unlock first (real gesture), then the start jingle, then the loop. */
      Sfx.unlock();
      Sfx.start();
      if (Sfx.setBgmFever) { Sfx.setBgmFever(false); }
      if (Sfx.startBgm) { Sfx.startBgm(); }
    }
    updateHud();
    S.flash = calm() ? 0 : 0.25;
  }

  /* The records button only exists on the start and game-over screens, so the
     board stays clean while a run is in progress. */
  function setTools(on) {
    if (!stage) { return; }
    stage.classList.toggle('tools-on', !!on);
  }

  /* v1.7.3 — the result panel names the run that just ended: its best combo,
     how many cores burst, and how many drops the player survived. The numbers
     come from the run's own totals (S.run / S.drops) and follow the same rules
     as the share line — a combo counts from two links up, like the HUD's
     CHAIN ×N — so the panel, the share text and the HUD never disagree. They
     live in memory only; nothing new is saved. */
  function paintRunSummary() {
    var combo = (S.run && S.run.bestChain >= 2) ? S.run.bestChain : 0;
    var bursts = S.run ? S.run.bursts : 0;
    var drops = S.drops || 0;
    if (overChainEl) { overChainEl.textContent = '\u00d7' + combo; }
    if (overBurstEl) { overBurstEl.textContent = t('over.bursts', { n: bursts }); }
    if (overDropsEl) { overDropsEl.textContent = t('over.dropsUnit', { n: drops }); }
    if (overChainChip) { overChainChip.classList.toggle('is-zero', combo === 0); }
    if (overBurstChip) { overBurstChip.classList.toggle('is-zero', bursts === 0); }
    if (overDropsChip) { overDropsChip.classList.toggle('is-zero', drops === 0); }
  }

  /* v1.7.4 — one tap switches the mode from the result panel. A normal run
     offers today's challenge (with the day's target, or a check once the day is
     already cleared); a daily run offers a normal run. The label and the clear
     tone are rebuilt at every game over from the same day/daily records the
     start screen reads (#dailySub), so the two screens can never disagree. */
  function paintOverSwitch() {
    if (!overSwitchBtn) { return; }
    var daily = !!S.dailyRun;
    var cleared = todayCleared();
    var label;
    if (daily) {
      label = t('over.switch.normal');
    } else if (cleared) {
      label = t('over.switch.clear');
    } else {
      label = t('over.switch.daily', { target: fmt(dailyTarget(dateKey())) });
    }
    overSwitchBtn.textContent = label;
    overSwitchBtn.classList.toggle('is-clear', !daily && cleared);
  }

  function gameOver() {
    if (S.mode !== 'playing') { return; }
    S.mode = 'over';
    disarmRestart();
    /* The run is over: the FEVER aura belongs to the play screen, not the
       result panel. */
    S.feverActive = false;
    S.feverUntil = 0;
    S.feverGauge = 0;
    feverEl.classList.remove('is-full');
    stage.classList.remove('is-fever');
    var isRecord = S.score > S.best;
    if (isRecord) { S.best = S.score; saveBest(S.best); }
    finalScoreEl.textContent = fmt(S.score);
    finalBestEl.textContent = fmt(S.best);
    newRecordEl.classList.toggle('hidden', !isRecord);
    paintRunSummary();
    commitRunStats();
    recordRecentScore(S.score);
    if (S.dailyRun) { finishDaily(); }
    else if (dailyResultEl) { dailyResultEl.classList.add('hidden'); }
    paintOverSwitch();
    /* One game_over per run: mode, score and the run's own totals only. */
    var overParams = {
      app_id: APP_ID,
      mode: trackMode(),
      score: S.score,
      best_chain: S.run ? S.run.bestChain : 0,
      bursts: S.run ? S.run.bursts : 0
    };
    if (S.dailyRun) { overParams.daily_clear = S.score >= S.dailyRun.target; }
    track('game_over', overParams);
    overScr.classList.remove('hidden');
    setTools(true);
    announce(t('board.over', { score: fmt(S.score), best: fmt(S.best) }));
    /* Keyboard and screen-reader users continue from the result, not from the
       top of the document. */
    if (overTitleEl) { overTitleEl.focus({ preventScroll: true }); }
    if (shareOutEl) { shareOutEl.classList.add('hidden'); shareOutEl.value = ''; }
    /* Guard against the last fast tap landing on "다시 하기" and skipping the score. */
    overScr.style.pointerEvents = 'none';
    setTimeout(function () { overScr.style.pointerEvents = ''; }, END_DELAY_MS);
    updateHud();
    if (window.Sfx) {
      /* The music leaves the result screen immediately; the game-over jingle
         then rings out on its own. */
      if (Sfx.setBgmFever) { Sfx.setBgmFever(false); }
      if (Sfx.stopBgm) { Sfx.stopBgm(); }
      Sfx.over();
    }
    S.shake = calm() ? 0 : 8;
  }

  /* The daily line under the result panel. Rebuilt from the stored day/daily
     records every time it is painted, so a language switch can repaint it
     without re-finishing the run. */
  function paintDailyResult() {
    if (!dailyResultEl || !S.dailyRun) { return; }
    var run = S.dailyRun;
    var cleared = S.score >= run.target;
    var msg;
    if (cleared) {
      msg = t('daily.result.clear');
      var streak = currentStreak();
      if (streak >= 2) { msg += ' \u00b7 ' + t('daily.result.streak', { streak: streak }); }
      msg += ' \u00b7 ' + t('daily.result.week', { week: weekClears(dailyList()) });
    } else {
      /* v1.6.7 — lead with what is still missing ("목표까지 N점") so the
         next run has a number to chase; the day's target follows it. */
      msg = t('daily.result.miss', {
        gap: fmt(Math.max(0, run.target - S.score)),
        target: fmt(run.target)
      });
    }
    dailyResultEl.textContent = msg;
    dailyResultEl.classList.toggle('is-clear', cleared);
    dailyResultEl.classList.remove('hidden');
  }

  /* Records today's daily result and advances the streak. */
  function finishDaily() {
    var run = S.dailyRun;
    if (!run) { return; }
    var cleared = S.score >= run.target;

    var list = dailyList();
    var rec = dailyRecord(list, run.date);
    var firstClear = cleared && !(rec && rec.clear);
    if (!rec) { rec = { date: run.date, clear: false }; list.push(rec); }
    if (cleared) { rec.clear = true; }
    saveDailyList(list);
    if (firstClear) {
      STATS.dailyClears += 1;
      saveStats();
    }
    var week = weekClears(dailyList());

    var streak = currentStreak();
    if (cleared) {
      /* 1223-33: the day before the run's own date, so a run that crosses
         midnight keeps yesterday's streak going. */
      var next = Rules.streakAfter(loadJSON(KEY_STREAK), run.date);
      streak = next.count;
      saveJSON(KEY_STREAK, next);
    }

    paintDailyResult();
    refreshDailySub();
  }

  function updateHud() {
    scoreEl.textContent = fmt(S.score);
    if (scoreLabelEl) {
      /* v1.7.6 — once the target is crossed the label itself says so, so the
         clear is legible from the HUD and not only from the number colour. */
      var cleared = !!(S.dailyRun && S.score >= S.dailyRun.target);
      scoreLabelEl.textContent = S.dailyRun
        ? (cleared ? '\u2713 ' + t('hud.clear') + ' / ' + fmt(S.dailyRun.target)
                   : t('hud.score') + ' / ' + fmt(S.dailyRun.target))
        : t('hud.score');
      scoreLabelEl.classList.toggle('is-clear', cleared);
      scoreLabelEl.classList.toggle('is-tight', !!S.dailyRun);
    }
    scoreEl.classList.toggle('is-goal', !!(S.dailyRun && S.score >= S.dailyRun.target));
    bestEl.textContent = fmt(Math.max(S.best, S.score));
    chainEl.textContent = t('hud.combo') + ' \u00d7' + (S.chain >= 2 ? Math.min(S.chain, 9) : 0);
    chainEl.classList.toggle('is-on', S.chain >= 2);
    feverEl.style.width = Math.round(S.feverGauge * 100) + '%';
    feverEl.classList.toggle('is-full', S.feverActive);
    if (pauseBtn) { pauseBtn.hidden = S.mode !== 'playing'; }
    if (restartBtn) {
      restartBtn.hidden = S.mode !== 'playing';
      restartBtn.classList.toggle('is-armed', restartArmed && S.mode === 'playing');
    }
    updateTray();
  }

  /* v1.5.9 — one-line board summary for screen readers. The canvas is a
     role="img", so the label is rewritten only when the aim column, the held
     core, the stack height, the score or the mode actually changes: no live
     region and no per-frame DOM writes. */
  /* Two moments a screen reader must hear without asking: the floor push and
     the end of the run. Drops stay silent (the board label carries them). */
  var liveEl = document.getElementById('liveLine');
  function announce(msg) {
    if (liveEl) { liveEl.textContent = msg; }
  }

  var boardBaseLabel = canvas.getAttribute('aria-label') || '';
  var boardLabelSig = '';
  function updateBoardLabel() {
    var top = tallest();
    var fullN = fullCols();
    var dangerN = dangerCols();
    var sig = S.mode + '|' + S.aim + '|' + S.current + '|' + top + '|' + S.score + '|' + fullN + '|' + dangerN + '|' + S.riseIn;
    if (sig === boardLabelSig) { return; }
    boardLabelSig = sig;
    var label = boardBaseLabel;
    if (S.mode === 'playing') {
      label += ' ' + t('board.aim', { col: S.aim + 1, lvl: S.current, top: top });
      if (fullN > 0) {
        label += ' ' + t('board.full', { n: fullN, max: MAX_FULL_COLS });
      }
      /* v1.7.0 — the same ceiling state the canvas shows: how many columns are
         one drop from full, and whether that drop now ends the run. */
      if (dangerN > 0) {
        label += ' ' + t('board.danger', { n: dangerN });
        if (fullN > 0) { label += ' ' + t('board.matchpoint'); }
      }
      label += ' ' + t('board.rise', { n: Math.max(0, S.riseIn) });
    } else if (S.mode === 'over') {
      label += ' ' + t('board.over', { score: fmt(S.score), best: fmt(S.best) });
    }
    canvas.setAttribute('aria-label', label);
  }

  /* Hold slot + two-deep next preview in the core tray under the board. */
  function paintChip(el, lvl, empty) {
    if (!el) { return; }
    if (empty || !lvl) {
      el.classList.add('is-empty');
      el.style.removeProperty('--ca');
      el.style.removeProperty('--cb');
      el.style.removeProperty('--cg');
      return;
    }
    var L = LEVELS[lvl] || LEVELS[1];
    el.classList.remove('is-empty');
    el.style.setProperty('--ca', L.a);
    el.style.setProperty('--cb', L.b);
    el.style.setProperty('--cg', L.g);
  }

  function updateTray() {
    var q = S.queue || [1, 1];
    if (nextLv1El) { nextLv1El.textContent = String(q[0]); }
    if (nextLv2El) { nextLv2El.textContent = String(q[1]); }
    paintChip(nx1El, q[0], false);
    paintChip(nx2El, q[1], false);
    if (undoTextEl) { undoTextEl.textContent = t('tray.undo', { n: S.undoLeft }); }
    if (undoBtn) {
      var playing = S.mode === 'playing';
      var adUndo = canUndoAd();
      var none = !S.undo || (S.undoLeft <= 0 && !adUndo);
      undoBtn.disabled = !playing || none || !!S.fall || !!S.endAt || !!S.reward;
      undoBtn.setAttribute('aria-label', t('a11y.undo', { n: S.undoLeft }));
      if (adUndo) {
        if (undoTextEl) { undoTextEl.textContent = t('tray.undoAd'); }
        undoBtn.setAttribute('aria-label', t('a11y.undoAd'));
      }
    }
  }

  function startFever() {
    S.feverActive = true;
    S.feverUntil = S.t + FEVER_MS;
    S.feverGauge = 1;
    feverEl.classList.add('is-full');
    stage.classList.add('is-fever');
    addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.42, t('fx.fever'), '#ffe08a', 26, true);
    S.flash = 0.4;
    if (window.Sfx) {
      Sfx.fever();
      if (Sfx.setBgmFever) { Sfx.setBgmFever(true); }
    }
  }

  /* ------------------------------------------------------------------ *
   * Board rules
   * ------------------------------------------------------------------ */

  /* First adjacent pair of equal level. Row scan is deterministic. */
  function findPair() {
    for (var c = 0; c < COLS; c++) {
      var col = S.cols[c];
      for (var i = 0; i < col.length; i++) {
        if (i + 1 < col.length && col[i + 1].lvl === col[i].lvl) {
          return { a: { c: c, i: i }, b: { c: c, i: i + 1 } };
        }
        var right = S.cols[c + 1];
        if (right && right[i] && right[i].lvl === col[i].lvl) {
          return { a: { c: c, i: i }, b: { c: c + 1, i: i } };
        }
      }
    }
    return null;
  }

  function applyMerge(pair, chain) {
    var A = pair.a, B = pair.b;
    var ca = S.cols[A.c][A.i];
    var cb = S.cols[B.c][B.i];
    if (!ca || !cb) { return 0; }

    var lvl = ca.lvl;
    /* New core appears at the lower position (smaller row index). */
    var t = (A.i < B.i || (A.i === B.i && A.c <= B.c)) ? A : B;
    var tx = colX(t.c);
    var ty = rowY(t.i);

    /* Remove the higher index first so lower indices stay valid. */
    var order = [A, B].sort(function (p, q) { return p.c - q.c || q.i - p.i; });
    for (var k = 0; k < order.length; k++) {
      S.cols[order[k].c].splice(order[k].i, 1);
    }

    if (lvl >= MAX_LEVEL) {
      if (S.run) { S.run.bursts += 1; }
      var bonus = Rules.burstPoints(chain, S.feverActive);
      S.score += bonus;
      S.lastMerge = { x: tx, y: ty };
      addFloat(tx, ty - G.cell * 0.5, '+' + fmt(bonus), '#ffffff', 24, false, '#ffe9a8');
      addRing(tx, ty, '#ffe9a8', G.cell * 2.1, 3.2);
      burst(tx, ty, LEVELS[MAX_LEVEL].g, 42);
      S.shake = Math.max(S.shake, 13);
      S.flash = 0.55;
      punch(Rules.impact('burst'), tx, ty);
      if (window.Sfx) { Sfx.burst(); }
      return bonus;
    }

    var newLvl = lvl + 1;
    var target = S.cols[t.c];
    var at = Math.min(t.i, target.length);
    target.splice(at, 0, { lvl: newLvl, t0: S.t, pop: true });
    if (newLvl > S.maxLvl) { S.maxLvl = newLvl; }

    var pts = Rules.mergePoints(lvl, chain, S.feverActive);
    S.score += pts;
    S.lastMerge = { x: colX(t.c), y: rowY(at) };
    addFloat(colX(t.c), rowY(at) - G.cell * 0.62, '+' + fmt(pts), '#ffffff', 19 + lvl, false, LEVELS[newLvl].g);
    addRing(colX(t.c), rowY(at), LEVELS[newLvl].g, G.cell * (0.95 + lvl * 0.09), 1.4 + newLvl * 0.3);
    burst(colX(t.c), rowY(at), LEVELS[newLvl].g, 10 + lvl * 3);
    S.shake = Math.max(S.shake, 1.5 + lvl);
    if (window.Sfx) { Sfx.merge(lvl, chain); }
    return pts;
  }

  /* Multi merge: a core that lands touching two or more cores of its own level
     at once (below / above / left / right) collapses with all of them into one
     core a level higher, and the drop pays a bonus on top of the usual points —
     DOUBLE MERGE (+50%) for two neighbours, TRIPLE MERGE (×2) for three.
     Wedging a core into a notch between equal neighbours is now the strongest
     single move on the board. A 6 landing next to 6s stays a plain burst.
     Returns null when the landing is an ordinary one-neighbour merge. */
  function tryMultiMerge(col, row) {
    var core = S.cols[col] && S.cols[col][row];
    if (!core) { return null; }
    var lvl = core.lvl;
    if (lvl >= MAX_LEVEL) { return null; }

    var group = [{ c: col, i: row }];
    var below = row > 0 && S.cols[col][row - 1] && S.cols[col][row - 1].lvl === lvl;
    if (below) { group.push({ c: col, i: row - 1 }); }
    if (S.cols[col][row + 1] && S.cols[col][row + 1].lvl === lvl) { group.push({ c: col, i: row + 1 }); }
    var left = S.cols[col - 1];
    if (left && left[row] && left[row].lvl === lvl) { group.push({ c: col - 1, i: row }); }
    var right = S.cols[col + 1];
    if (right && right[row] && right[row].lvl === lvl) { group.push({ c: col + 1, i: row }); }
    if (group.length < 3) { return null; }

    /* Remove the group highest-index-first per column so the lower indices in
       that column stay valid while the rest are spliced away. */
    var order = group.slice().sort(function (a, b) { return a.c - b.c || b.i - a.i; });
    for (var k = 0; k < order.length; k++) { S.cols[order[k].c].splice(order[k].i, 1); }

    var newLvl = lvl + 1;
    var at = Math.min(below ? row - 1 : row, S.cols[col].length);
    S.cols[col].splice(at, 0, { lvl: newLvl, t0: S.t, pop: true });
    if (newLvl > S.maxLvl) { S.maxLvl = newLvl; }

    var n = group.length - 1;                       // neighbours merged at once
    var scored = Rules.multiPoints(lvl, n, S.feverActive);
    var kind = scored.kind;
    var pts = scored.pts;
    S.score += pts;
    S.multis += 1;

    var tx = colX(col);
    var ty = rowY(at);
    S.lastMerge = { x: tx, y: ty };
    S.lastMulti = { kind: kind, neighbours: n, pts: pts, lvl: newLvl, at: S.t };
    addFloat(tx, ty - G.cell * 0.6, '+' + fmt(pts), '#ffffff', 20 + lvl, false, LEVELS[newLvl].g);
    addFloat(
      tx, ty - G.cell * 1.06,
      kind === 'triple' ? t('fx.triple') : t('fx.double'),
      '#ffe08a', 16, true
    );
    addRing(tx, ty, '#ffe08a', G.cell * (1.15 + n * 0.28), 2.4);
    burst(tx, ty, LEVELS[newLvl].g, 16 + n * 8);
    S.shake = Math.max(S.shake, 4 + n * 1.8);
    S.flash = Math.max(S.flash, 0.18 + n * 0.07);
    punch(Rules.impact('multi', n), tx, ty);
    if (window.Sfx && Sfx.multi) { Sfx.multi(n); }
    return { kind: kind, neighbours: n, pts: pts, lvl: newLvl, row: at };
  }

  function resolveDrop(multi) {
    /* A multi merge is the first link of this drop's chain. */
    var chain = multi ? 1 : 0;
    var guard = 0;
    while (guard++ < 128) {
      var pair = findPair();
      if (!pair) { break; }
      chain++;
      applyMerge(pair, chain);
    }
    S.chain = chain;
    if (chain > 0) {
      S.chainAt = S.t;
      if (S.run && chain > S.run.bestChain) { S.run.bestChain = chain; }
      /* One rising triad per drop: the higher the chain, the higher the chord. */
      if (window.Sfx && Sfx.chain) { Sfx.chain(chain); }
      S.feverGauge = clamp(S.feverGauge + chain * FEVER_PER_MERGE, 0, 1);
      if (S.feverGauge >= 1 && !S.feverActive) { startFever(); }
      if (chain >= 2) {
        popChainHud();
        if (S.lastMerge) { punch(Rules.impact('chain', chain), S.lastMerge.x, S.lastMerge.y); }
        if (chain >= 3 && S.lastMerge) {
          var step = Math.min(chain, 9);
          addFloat(S.lastMerge.x, S.lastMerge.y - G.cell * 0.64, '\u00d7' + step + ' ' + t('hud.combo'), '#ffe6a0', 14 + step * 1.4, true);
          addRing(S.lastMerge.x, S.lastMerge.y, '#ffe6a0', G.cell * (2.0 + step * 0.12), 2.2);
          S.shake = Math.max(S.shake, 2 + step * 0.8);
        }
      }
    }
    return chain;
  }

  /* ------------------------------------------------------------------ *
   * Rising floor (v1.6.2)
   * ------------------------------------------------------------------ */

  /* Level for a core pushed in from below. Picking it against the core that
     will sit directly above and against the bottom of the column to its left
     keeps the push from paying out a free automatic merge (and a chain) the
     player never made. Drawn from S.rng, so the daily challenge stays exactly
     reproducible. */
  function riseLevel(above, left) {
    var pool = [];
    for (var l = 1; l <= 4; l++) {
      if (l !== above && l !== left) { pool.push(l); }
    }
    if (!pool.length) { pool = [1, 2, 3, 4]; }
    return pool[Math.floor(rnd() * pool.length)];
  }

  /* One floor push: a new core under each of the five columns, the stack above
     it moving up a row. A column already at the ceiling has no cell left for a
     sixth-row push, so it stays where it is; the full-column count is taken
     again afterwards and ends the run at MAX_FULL_COLS like any landing. */
  function riseFloor() {
    if (S.mode !== 'playing') { return; }
    for (var c = 0; c < COLS; c++) {
      var col = S.cols[c];
      if (!col || col.length >= ROWS) { continue; }
      var above = col[0] ? col[0].lvl : 0;
      var leftCol = c > 0 ? S.cols[c - 1] : null;
      var left = (leftCol && leftCol[0]) ? leftCol[0].lvl : 0;
      col.unshift({ lvl: riseLevel(above, left), t0: S.t, pop: true });
    }
    S.riseIn = risePeriod();
    S.riseAt = S.t;
    S.boardRev += 1;
    S.shake = Math.max(S.shake, calm() ? 2.5 : 11);
    if (!calm()) { S.flash = Math.max(S.flash, 0.2); }
    addFloat(G.gx + G.gridW / 2, G.gy + G.gridH - G.cell * 0.55, t('canvas.rise'), '#ff9aa8', 21, true, '#ffc2ca');
    vibrate(16);
    if (window.Sfx && Sfx.rise) { Sfx.rise(); }
    announce(t('live.rise', { top: tallest() }));

    var fullNow = fullCols();
    S.fullCols = fullNow;
    if (fullNow >= MAX_FULL_COLS) { if (!offerRevive()) { gameOver(); } }
  }

  /* One drop spent against the countdown. Called at the end of land(), once
     the landing chain has fully settled and only while the run is alive. */
  function tickRise() {
    if (S.mode !== 'playing') { return; }
    S.riseIn -= 1;
    if (S.riseIn <= 0) { riseFloor(); }
  }

  /* A drop is a real fall: the core leaves the launcher, accelerates down
     under a gravity curve with a light trail, and only lands — squash, impact,
     merges, score — when it reaches the stack. The grid is not touched until
     then, so the board never shows a core that is still in the air.

     A second tap (or Space/Enter) while the core is in the air slams it down:
     the effect can be watched, or skipped when the player is in a hurry. */
  function drop() {
    if (S.mode !== 'playing' || S.paused) { return; }
    if (S.fall) { slam(); return; }
    if (S.endAt) { return; }
    var c = S.aim;
    if (S.cols[c].length >= ROWS) {
      S.shake = Math.max(S.shake, 6);
      if (window.Sfx) { Sfx.blocked(); }
      return;
    }

    disarmRestart();

    var row = S.cols[c].length;
    /* Travel is measured in cells so a tall stack falls just a little and an
       empty board falls the whole board height. Motion settings skip the
       flight entirely (the core is simply placed). */
    var dur = 0;
    if (!calm()) {
      dur = Math.round(clamp(FALL_MIN_MS + (ROWS - row) * FALL_CELL_MS, FALL_MIN_MS, FALL_MAX_MS));
    }

    S.undo = takeSnapshot();
    S.fall = { col: c, lvl: S.current, row: row, t0: S.t, dur: dur, slam: false, p0: 0, slamT0: 0 };
    if (window.Sfx) { Sfx.drop(); }

    /* The launcher and NEXT tray move on right away so the player can line up
       the next drop while this one is still falling. */
    S.current = S.queue.shift();
    S.queue.push(rollLevel());
    updateHud();

    if (dur <= 0) { land(); }
  }

  /* How far the in-flight core has travelled, 0 (at the launcher) to 1 (landed).
     A slam keeps the same curve but runs the remaining distance in SLAM_MS, so
     the core visibly covers the rest of the lane instead of teleporting. */
  function fallProgress(f) {
    if (!f) { return 1; }
    if (f.slam) {
      var q = clamp((S.t - f.slamT0) / SLAM_MS, 0, 1);
      return f.p0 + (1 - f.p0) * (q * q);
    }
    return clamp((S.t - f.t0) / Math.max(1, f.dur), 0, 1);
  }

  /* Second input while the core is in the air: finish the drop right away.
     The drop tap itself, and any stray event it leaves behind, must not read as
     a slam — only an input at least SLAM_GUARD_MS after the drop leaves does. */
  function slam() {
    var f = S.fall;
    if (!f || f.slam) { return; }
    if (S.t - f.t0 < SLAM_GUARD_MS) { return; }
    var p = fallProgress(f);
    if (p > 0.94) { return; }
    f.p0 = p;
    f.slamT0 = S.t;
    f.slam = true;
    S.shake = Math.max(S.shake, 1.3);
    vibrate(4);
    if (window.Sfx && Sfx.slam) { Sfx.slam(); }
  }

  /* Commit the in-flight core to the column and let the board react. */
  function land() {
    var f = S.fall;
    if (!f) { return; }
    S.fall = null;
    if (S.mode !== 'playing') { return; }
    var col = S.cols[f.col];
    if (!col || col.length >= ROWS) { return; }

    var core = { lvl: f.lvl, t0: S.t, pop: false };
    if (!calm()) {
      /* Squash amount grows a little with the height of the fall. */
      core.sq = { t0: S.t, amt: 0.25 + Math.min(0.15, (ROWS - f.row) * 0.021) };
    }
    col.push(core);
    S.drops += 1;
    if (f.lvl > S.maxLvl) { S.maxLvl = f.lvl; }

    var lx = colX(f.col);
    var ly = rowY(f.row);
    var hard = !!f.slam;
    addRing(lx, ly + G.cell * 0.28, LEVELS[f.lvl].g, G.cell * (hard ? 0.98 : 0.84), hard ? 2.2 : 1.6);
    burst(lx, ly + G.cell * 0.3, LEVELS[f.lvl].g, hard ? 11 : 8);
    S.shake = Math.max(S.shake, (hard ? 2.2 : 1.5) + Math.min(3.4, (ROWS - f.row) * 0.26));
    vibrate(hard ? 9 : 6);
    if (window.Sfx && Sfx.land) { Sfx.land(ROWS - 1 - f.row); }

    /* A landing core wedged between two same-level neighbours merges them all
       at once (DOUBLE / TRIPLE MERGE) before the usual chain resolution. */
    var multi = tryMultiMerge(f.col, f.row);
    resolveDrop(multi);

    /* A new difficulty phase is worth feeling: name it on the board. */
    var ph = phaseOf(S.score);
    if (ph > S.phase) {
      S.phase = ph;
      addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.34, t('fx.phase', { n: ph + 1 }), '#ffe6a0', 22, true);
      S.flash = Math.max(S.flash, 0.3);
      if (window.Sfx) { Sfx.phase(); }
    }

    updateHud();

    /* The run ends when enough columns have reached the ceiling (v1.6.1: two).
       One full column is still playable — the rest of the board is open — but
       the next full column closes the run. The count is taken after the whole
       landing chain has settled, so a drop that merges its column back down
       below the ceiling keeps the run alive. */
    var fullNow = fullCols();
    if (fullNow > S.fullCols) {
      if (window.Sfx && Sfx.warn) { Sfx.warn(); }
    }
    var fullBefore = S.fullCols;
    S.fullCols = fullNow;
    S.boardRev += 1;
    if (fullNow >= MAX_FULL_COLS) {
      if (!offerRevive()) { S.endAt = S.t + END_DELAY_MS; updateTray(); }
      return;
    }
    if (fullNow > fullBefore && offerRescue()) { return; }

    /* v1.6.2 — the floor pushes up every few drops. The countdown is spent
       once the landing, the multi merge and the whole chain have settled, and
       never on the drop that just ended the run. */
    tickRise();
  }

  /* ------------------------------------------------------------------ *
   * 1221-49 — reward hooks (revive · bomb · core swap)
   * Every hook goes through ../../assets/mm-adgate.js. No ad provider is
   * plugged in yet, so available() is false, no card opens and the run plays
   * as before. ?adtest=1 turns on the fake provider for checks.
   * ------------------------------------------------------------------ */
  var HOOKS = {
    revive: { placement: 'revive', limit: 1, give: { ko: '이어 하기 1번', en: 'one continue' } },
    bomb: { placement: 'bomb', limit: 1, give: { ko: '폭탄 1개', en: 'one bomb' } },
    swap: { placement: 'core_swap', limit: 2, give: { ko: '코어 교체 1번', en: 'one core swap' } }
  };
  function canReward(kind) {
    var h = HOOKS[kind];
    return !!(window.MMAdGate && S.boost && S.boost[kind] > 0 && MMAdGate.available(APP_ID, h.placement, h.limit));
  }

  function setKey(el, key) {
    if (!el) { return; }
    el.setAttribute('data-i18n', key);
    el.textContent = t(key);
  }

  function openReward(kind) {
    if (!rescueScr) { return false; }
    S.reward = kind;
    S.paused = true;
    pointerDown = false;
    activePointerId = null;
    var revive = kind === 'revive';
    if (rescueEyebrow) { rescueEyebrow.textContent = t(revive ? 'fx.continue' : 'fx.rescue'); }
    setKey(rescueTitleEl, revive ? 'revive.title' : 'rescue.title');
    setKey(rescueSubEl, revive ? 'revive.sub' : 'rescue.sub');
    setKey(rescueSkipBtn, revive ? 'revive.skip' : 'rescue.skip');
    if (revive) {
      setKey(rescueMainBtn, 'revive.go');
      rescueMainBtn.hidden = false;
      rescueSwapBtn.hidden = true;
    } else {
      /* The bomb leads; once it is spent the swap takes the main button. */
      var bomb = canReward('bomb');
      setKey(rescueMainBtn, bomb ? 'rescue.bomb' : 'rescue.swap');
      rescueMainBtn.setAttribute('data-kind', bomb ? 'bomb' : 'swap');
      rescueMainBtn.hidden = false;
      rescueSwapBtn.hidden = !(bomb && canReward('swap'));
      paintSwapLabel();
    }
    rescueScr.classList.remove('hidden');
    if (window.Sfx && Sfx.warn) { Sfx.warn(); }
    rescueMainBtn.focus();
    return true;
  }

  /* The swap button shows how many swaps are left this run. Called again
     after a language switch, because the shared apply() has no {n}. */
  function paintSwapLabel() {
    if (S.reward !== 'rescue' || !S.boost) { return; }
    var swapEl = rescueMainBtn.getAttribute('data-kind') === 'bomb' ? rescueSwapBtn : rescueMainBtn;
    if (swapEl) { swapEl.textContent = t('rescue.swap', { n: S.boost.swap }); }
  }

  function closeReward() {
    S.reward = null;
    S.paused = false;
    if (rescueScr) { rescueScr.classList.add('hidden'); }
    if (document.activeElement && rescueScr && rescueScr.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    updateHud();
  }

  /* Normal runs only, and only while a hook is left and an ad is ready. */
  function offerRescue() {
    if (S.dailyRun || !S.boost || S.mode !== 'playing') { return false; }
    if (!canReward('bomb') && !canReward('swap')) { return false; }
    return openReward('rescue');
  }
  function offerRevive() {
    if (S.dailyRun || !S.boost || S.mode !== 'playing' || !canReward('revive')) { return false; }
    return openReward('revive');
  }

  function tallestCol() {
    var best = 0;
    for (var c = 1; c < COLS; c++) { if (S.cols[c].length > S.cols[best].length) { best = c; } }
    return best;
  }

  /* Pop the top n cores of one column with the usual burst effects. */
  function clearTop(c, n) {
    var col = S.cols[c];
    var k = 0;
    while (col.length && k < n) {
      var i = col.length - 1;
      var core = col.pop();
      burst(colX(c), rowY(i), LEVELS[core.lvl].g, 10);
      addRing(colX(c), rowY(i), LEVELS[core.lvl].g, G.cell * 0.9, 2);
      k += 1;
    }
    return k;
  }

  function settleAfterReward() {
    S.fullCols = fullCols();
    S.boardRev += 1;
    AIM_FB.sig = '';
    S.shake = calm() ? 0 : 5;
    S.flash = calm() ? 0 : 0.3;
    vibrate(14);
  }

  function grantReward(kind) {
    if (kind === 'revive') {
      S.boost.revive = 0;
      for (var c = 0; c < COLS; c++) {
        if (S.cols[c].length >= ROWS - 2) { clearTop(c, 3); }
      }
      addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.3, t('fx.revive'), '#ffe6a0', 22, true);
    } else if (kind === 'bomb') {
      S.boost.bomb = 0;
      var tc = tallestCol();
      clearTop(tc, 3);
      addFloat(colX(tc), G.gy + G.gridH * 0.3, t('fx.bomb'), '#ffc0c9', 20, true);
      if (window.Sfx && Sfx.burst) { Sfx.burst(); }
    } else if (kind === 'swap') {
      S.boost.swap = Math.max(0, S.boost.swap - 1);
      /* The new core matches the top of the tallest column, and the aim moves
         there, so the very next drop merges and lowers that stack. */
      var sc = tallestCol();
      var top = S.cols[sc][S.cols[sc].length - 1];
      S.current = top ? top.lvl : rollLevel();
      S.aim = sc;
      addFloat(colX(sc), G.launchY - G.cell * 0.08, t('fx.swap'), '#ffe6a0', 16, true);
      if (window.Sfx && Sfx.hold) { Sfx.hold(); }
    }
    settleAfterReward();
  }

  /* One sheet at a time: the card steps aside while the ad sheet is open and
     comes back if the ad was not finished, so nothing is lost by a miss. */
  function takeReward(kind) {
    S.undo = null;
    var h = HOOKS[kind];
    rescueScr.classList.add('hidden');
    MMAdGate.offer({
      app: APP_ID, placement: h.placement, limit: h.limit, give: h.give,
      onClose: function (result) {
        if (!S.reward) { return; }              // the run was restarted meanwhile
        if (result === 'rewarded') { closeReward(); grantReward(kind); return; }
        rescueScr.classList.remove('hidden');
        rescueMainBtn.focus();
      }
    });
  }

  if (rescueMainBtn) {
    rescueMainBtn.addEventListener('click', function () {
      if (!S.reward) { return; }
      takeReward(S.reward === 'revive' ? 'revive' : (rescueMainBtn.getAttribute('data-kind') || 'bomb'));
    });
  }
  if (rescueSwapBtn) {
    rescueSwapBtn.addEventListener('click', function () {
      if (S.reward === 'rescue') { takeReward('swap'); }
    });
  }
  if (rescueSkipBtn) {
    rescueSkipBtn.addEventListener('click', function () {
      var kind = S.reward;
      if (!kind) { return; }
      closeReward();
      if (kind === 'revive') { gameOver(); }
    });
  }

  /* v1.18.0 — one-step undo. drop() keeps a copy of everything a landing can
     change (board, score, draw, countdown), and undo puts it back. Restoring
     the queue and the seeded generator means the same cores come again, so it
     is a way to re-aim, not to reroll. */
  var UNDO_KEYS = ['score', 'chain', 'current', 'riseIn', 'drops', 'maxLvl', 'fullCols',
    'phase', 'multis', 'dangerOn', 'feverGauge', 'feverActive'];
  function takeSnapshot() {
    var snap = {
      cols: S.cols.map(function (col) { return col.map(function (k) { return k.lvl; }); }),
      queue: S.queue.slice(),
      run: { bestChain: S.run.bestChain, bursts: S.run.bursts },
      rng: S.rng ? S.rng.get() : null,
      chainAge: S.t - S.chainAt,
      feverLeft: S.feverUntil - S.t
    };
    UNDO_KEYS.forEach(function (k) { snap[k] = S[k]; });
    return snap;
  }

  /* v1.19.0 — rewarded-ad slot for a spent undo. Only the hook: no SDK, and
     with no provider in MMAdGate the button stays disabled as before. Normal
     runs only, once per run. The reward is one more undo of the kept drop. */
  var UNDO_AD = { placement: 'undo', limit: 1, give: { ko: '되돌리기 1번', en: 'one undo' } };
  function canUndoAd() {
    return !!(window.MMAdGate && !S.dailyRun && S.undo && S.undoLeft <= 0 &&
      MMAdGate.available(APP_ID, UNDO_AD.placement, UNDO_AD.limit));
  }
  function offerUndoAd() {
    S.reward = 'undo';
    S.paused = true;
    pointerDown = false;
    activePointerId = null;
    MMAdGate.offer({
      app: APP_ID, placement: UNDO_AD.placement, limit: UNDO_AD.limit, give: UNDO_AD.give,
      onClose: function (result) {
        if (S.reward !== 'undo') { return; }    // the run was restarted meanwhile
        if (result === 'rewarded') { S.undoLeft += 1; }
        closeReward();
      }
    });
  }

  function useUndo() {
    var snap = S.undo;
    if (S.mode !== 'playing' || S.paused || S.fall || S.endAt || S.reward) { return; }
    if (!snap) { return; }
    if (S.undoLeft <= 0) { if (canUndoAd()) { offerUndoAd(); } return; }
    UNDO_KEYS.forEach(function (k) { S[k] = snap[k]; });
    S.cols = snap.cols.map(function (col) {
      return col.map(function (lvl) { return { lvl: lvl, t0: -9999, pop: false }; });
    });
    S.queue = snap.queue.slice();
    S.run = { bestChain: snap.run.bestChain, bursts: snap.run.bursts };
    if (S.rng) { S.rng.set(snap.rng); }
    S.chainAt = S.t - snap.chainAge;
    S.feverUntil = S.t + snap.feverLeft;
    S.undo = null;
    S.undoLeft -= 1;
    S.boardRev += 1;
    S.particles.length = 0;
    S.floats.length = 0;
    S.rings.length = 0;
    S.lastMerge = null;
    S.lastMulti = null;
    S.shake = 0;
    S.hitStop = 0;
    S.flash = 0;
    feverEl.style.width = (S.feverGauge * 100) + '%';
    feverEl.classList.toggle('is-full', S.feverActive);
    stage.classList.toggle('is-fever', S.feverActive);
    if (window.Sfx && Sfx.setBgmFever) { Sfx.setBgmFever(S.feverActive); }
    AIM_FB.sig = '';
    vibrate(8);
    if (window.Sfx && Sfx.hold) { Sfx.hold(); }
    updateHud();
  }

  /* ------------------------------------------------------------------ *
   * Ceiling danger (columns one drop from full)
   * ------------------------------------------------------------------ */

  /* 0 = room to breathe, 1 = one drop from full, 2 = full. */
  function columnDanger(c) {
    var h = S.cols[c] ? S.cols[c].length : 0;
    return Rules.columnDanger(h, ROWS, DANGER_ROWS);
  }

  /* How many columns are one drop from the ceiling (7 cells). */
  function dangerCols() {
    var n = 0;
    for (var c = 0; c < COLS; c++) { if (columnDanger(c) === 1) { n++; } }
    return n;
  }

  /* v1.7.0 — the ceiling read, in three states that must never be confused:
       7칸 열 + 꽉 찬 열 0개  = 경고 (호박색, 느린 펄스, '!' 하나)
       7칸 열 + 꽉 찬 열 1개+ = 매치포인트 (빨강, 빠른 펄스, '!!', 이중 테두리)
       8칸 열                 = 닫힘 (정지한 마감선 + 옅은 적색 틴트, 펄스 없음)
     The state is carried by more than colour: the warning frame is dashed and
     pulses, the full cap is a still solid line, and the mark inside the empty
     top cell doubles at match point. 줄이기 모션 keeps every frame but stops
     the pulse; 색약 대비 thickens the lines and lifts the opacity. */
  function drawDanger() {
    if (S.mode !== 'playing') { return; }
    var hi = A11Y.contrast;
    var still = calm();
    var fullN = fullCols();
    for (var c = 0; c < COLS; c++) {
      var d = columnDanger(c);
      if (!d) { continue; }
      var x = G.gx + c * G.cell;
      var top = G.gy;

      /* ---- 8칸: already full — a closed door, not a warning ---------- */
      if (d === 2) {
        var tint = ctx.createLinearGradient(0, top, 0, top + G.cell);
        tint.addColorStop(0, 'rgba(255,70,96,' + (hi ? 0.30 : 0.19) + ')');
        tint.addColorStop(1, 'rgba(255,70,96,0)');
        ctx.fillStyle = tint;
        ctx.fillRect(x + 1, top, G.cell - 2, G.cell);

        ctx.save();
        ctx.fillStyle = 'rgba(255,178,192,' + (hi ? 1 : 0.86) + ')';
        ctx.fillRect(x + 1, top + 1, G.cell - 2, hi ? 3.4 : 2.8);
        ctx.fillStyle = 'rgba(122,18,34,' + (hi ? 0.92 : 0.7) + ')';
        ctx.fillRect(x + 1, top + (hi ? 4.6 : 4), G.cell - 2, 1);
        ctx.restore();
        continue;
      }

      /* ---- 7칸: one drop from the ceiling ---------------------------- */
      var match = fullN >= 1;
      var hue = match ? '255,66,92' : '255,166,66';
      var pulse = still ? 0.72 : 0.5 + 0.5 * Math.sin(S.t / (match ? 132 : 260));
      var a = (match ? 0.20 : 0.13) + pulse * (match ? 0.26 : 0.18);
      if (hi) { a = Math.min(0.9, a * 1.35 + 0.18); }

      /* Glow inside the empty top cell — the space a loss would take. */
      var glow = ctx.createLinearGradient(0, top, 0, top + G.cell * 1.5);
      glow.addColorStop(0, 'rgba(' + hue + ',' + a.toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(' + hue + ',0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x + 1.5, top, G.cell - 3, G.cell * 1.5);

      /* The ceiling line of this column changes colour and weight. */
      ctx.fillStyle = 'rgba(' + hue + ',' + Math.min(1, 0.55 + pulse * 0.4).toFixed(3) + ')';
      ctx.fillRect(x + 1, top, G.cell - 2, hi ? 3.2 : (match ? 2.6 : 2));

      /* Dashed frame on the one empty cell left. The aim column draws its own
         solid target frame in drawAim, so the two never sit on top of each
         other. */
      if (c !== S.aim) {
        ctx.save();
        var dash = [G.cell * 0.13, G.cell * 0.085];
        ctx.setLineDash(dash);
        if (!still) { ctx.lineDashOffset = -((S.t / (match ? 90 : 150)) % (dash[0] + dash[1])); }
        rr(x + G.cell * 0.06, top + G.cell * 0.06, G.cell * 0.88, G.cell * 0.88, G.cell * 0.2);
        ctx.strokeStyle = 'rgba(' + hue + ',' + (0.42 + pulse * 0.42).toFixed(3) + ')';
        ctx.lineWidth = hi ? (match ? 3 : 2.6) : (match ? 2 : 1.5);
        ctx.stroke();
        ctx.restore();

        /* Match point gets a second still frame inside the dashed one: a shape
           cue that survives a screen where amber and red look alike. */
        if (match) {
          ctx.save();
          rr(x + G.cell * 0.16, top + G.cell * 0.16, G.cell * 0.68, G.cell * 0.68, G.cell * 0.15);
          ctx.strokeStyle = 'rgba(255,150,168,' + (0.26 + pulse * 0.3).toFixed(3) + ')';
          ctx.lineWidth = hi ? 2 : 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Landing preview (ghost core + haptics)
   * ------------------------------------------------------------------ */

  /* Where the held core would come to rest, and which neighbours it would
     merge with on contact. Row 0 is the bottom row. */
  function landingInfo(c) {
    var col = S.cols[c] || [];
    var row = col.length;
    /* A core already falling into this column will land first, so the next one
       would come to rest one row higher. */
    if (S.fall && S.fall.col === c) { row += 1; }
    if (row >= ROWS) { return { blocked: true, row: ROWS - 1, merges: [] }; }
    var merges = [];
    if (row > 0 && col[row - 1] && col[row - 1].lvl === S.current) { merges.push('below'); }
    var left = S.cols[c - 1];
    if (left && left[row] && left[row].lvl === S.current) { merges.push('left'); }
    var right = S.cols[c + 1];
    if (right && right[row] && right[row].lvl === S.current) { merges.push('right'); }
    return { blocked: false, row: row, merges: merges };
  }

  /* ------------------------------------------------------------------ *
   * Chain preview — how far the combo runs if the held core drops here
   * ------------------------------------------------------------------ */

  /* Pure simulation on a level-copy of the board: drop `lvl` at (col, row),
     resolve one multi merge and then the findPair chain exactly the way
     resolveDrop does, so the answer is the chain the board will really run.
     Returns the chain length (0 = no merge), the highest grade the chain
     leaves on the board, and whether it ends in a 6 burst. It never touches
     S, so it is safe to call from a preview. */
  function chainSim(levels, col, row, lvl) {
    var sim = levels.map(function (c) { return c.slice(); });
    var here = sim[col];
    if (!here) { return { chain: 0, top: 0, burst: false }; }
    here.splice(Math.min(row, here.length), 0, lvl);

    var chain = 0;
    var top = 0;
    var burst = false;
    var guard = 0;

    /* The landing core wedged between two or more equal neighbours collapses
       with all of them first — that is the first link of the chain. */
    if (lvl < MAX_LEVEL) {
      var group = [{ c: col, i: row }];
      var below = row > 0 && here[row - 1] === lvl;
      if (below) { group.push({ c: col, i: row - 1 }); }
      if (here[row + 1] === lvl) { group.push({ c: col, i: row + 1 }); }
      var Lc = sim[col - 1];
      var Rc = sim[col + 1];
      if (Lc && Lc[row] === lvl) { group.push({ c: col - 1, i: row }); }
      if (Rc && Rc[row] === lvl) { group.push({ c: col + 1, i: row }); }
      if (group.length >= 3) {
        var order = group.sort(function (a, b) { return a.c - b.c || b.i - a.i; });
        for (var k = 0; k < order.length; k++) { sim[order[k].c].splice(order[k].i, 1); }
        var nl = lvl + 1;
        sim[col].splice(Math.min(below ? row - 1 : row, sim[col].length), 0, nl);
        chain = 1;
        if (nl > top) { top = nl; }
      }
    }

    /* Then the same board scan resolveDrop runs: first equal adjacent pair,
       left to right, bottom up, one merge per pass. */
    while (guard++ < 128) {
      var pair = null;
      for (var c = 0; c < COLS && !pair; c++) {
        var cc = sim[c];
        for (var i = 0; i < cc.length; i++) {
          if (i + 1 < cc.length && cc[i + 1] === cc[i]) {
            pair = { ac: c, ai: i, bc: c, bi: i + 1 };
            break;
          }
          var right = sim[c + 1];
          if (right && right[i] != null && right[i] === cc[i]) {
            pair = { ac: c, ai: i, bc: c + 1, bi: i };
            break;
          }
        }
      }
      if (!pair) { break; }
      chain++;

      var mlvl = sim[pair.ac][pair.ai];
      var t = (pair.ai < pair.bi || (pair.ai === pair.bi && pair.ac <= pair.bc))
        ? { c: pair.ac, i: pair.ai } : { c: pair.bc, i: pair.bi };
      var ord = [[pair.ac, pair.ai], [pair.bc, pair.bi]].sort(function (p, q) {
        return p[0] - q[0] || q[1] - p[1];
      });
      for (var m = 0; m < 2; m++) { sim[ord[m][0]].splice(ord[m][1], 1); }

      if (mlvl >= MAX_LEVEL) { burst = true; continue; }
      var upLvl = mlvl + 1;
      sim[t.c].splice(Math.min(t.i, sim[t.c].length), 0, upLvl);
      if (upLvl > top) { top = upLvl; }
    }

    return { chain: chain, top: top, burst: burst };
  }

  /* Cached chain preview for the aim column. The board copy is only rebuilt
     when the aim column, the held core, the in-flight core or the board
     itself changes — never once per frame. */
  var CHAIN_PREVIEW = { sig: '', chain: 0, top: 0, burst: false };
  function chainPreview(col) {
    var info = landingInfo(col);
    if (info.blocked) { return { chain: 0, top: 0, burst: false }; }
    var f = S.fall;
    var sig = col + ':' + S.current + ':' + S.boardRev +
      (f ? ':' + f.col + '/' + f.row + '/' + f.lvl : '');
    if (sig === CHAIN_PREVIEW.sig) { return CHAIN_PREVIEW; }

    var levels = S.cols.map(function (c) {
      return c.map(function (core) { return core.lvl; });
    });
    /* A core already in the air lands before this one, so it belongs in the
       virtual board. */
    if (f && levels[f.col]) { levels[f.col].push(f.lvl); }

    var res = chainSim(levels, col, info.row, S.current);
    CHAIN_PREVIEW.sig = sig;
    CHAIN_PREVIEW.chain = res.chain;
    CHAIN_PREVIEW.top = res.top;
    CHAIN_PREVIEW.burst = res.burst;
    return CHAIN_PREVIEW;
  }

  function vibrate(ms) {
    try {
      if (navigator.vibrate && localStorage.getItem('orbitmerge.muted') !== '1') { navigator.vibrate(ms); }
    } catch (e) { /* unsupported or blocked */ }
  }

  /* Short haptic tick when the aim lands on a merge, only when the aim or the
     held core changes — never on every frame. */
  var AIM_FB = { sig: '' };
  function aimFeedback() {
    if (S.mode !== 'playing') { AIM_FB.sig = ''; return; }
    var info = landingInfo(S.aim);
    var sig = S.aim + ':' + S.current;
    if (sig !== AIM_FB.sig) {
      AIM_FB.sig = sig;
      if (!info.blocked && info.merges.length > 0) { vibrate(12); }
    }
  }

  /* First score of a run that passes the stored record. */
  function onNewBest() {
    var cx = G.gx + G.gridW / 2;
    var cy = G.gy + G.gridH * 0.28;
    bestWrap.classList.add('is-record');
    addFloat(cx, cy, t('fx.newBest'), '#ffe08a', 24, true);
    addRing(cx, cy, '#ffe08a', G.cell * 1.9, 2.2);
    burst(cx, cy + G.cell * 0.35, '#ffe08a', 26);
    burst(cx - G.cell * 0.9, cy + G.cell * 0.7, '#fff3c4', 10);
    burst(cx + G.cell * 0.9, cy + G.cell * 0.7, '#fff3c4', 10);
    S.flash = Math.max(S.flash, 0.3);
    S.shake = Math.max(S.shake, 3);
    if (window.Sfx) { Sfx.newBest(); }
  }

  /* v1.7.6 — the daily target is crossed while the board is still live, so the
     clear reads like a live record break: banner, ring and a short fanfare.
     When the record and the goal fall on the same drop both fire in one frame,
     so the clear banner sits one step lower than NEW BEST and the two never
     stack on top of each other. */
  function onDailyClear(justNewBest) {
    var cx = G.gx + G.gridW / 2;
    var cy = G.gy + G.gridH * (justNewBest ? 0.4 : 0.3);
    addFloat(cx, cy, t('fx.dailyClear'), '#ffc93c', 23, true);
    addRing(cx, cy, '#ffc93c', G.cell * 2.1, 2.2);
    burst(cx - G.cell * 0.85, cy + G.cell * 0.55, '#ffc93c', 12);
    burst(cx + G.cell * 0.85, cy + G.cell * 0.55, '#ffe6a0', 12);
    S.flash = Math.max(S.flash, 0.28);
    if (window.Sfx && Sfx.dailyClear) { Sfx.dailyClear(); }
  }

  /* ------------------------------------------------------------------ *
   * Effects
   * ------------------------------------------------------------------ */
  function burst(x, y, color, n) {
    if (calm()) { return; }
    if (S.particles.length > 320) { S.particles.splice(0, S.particles.length - 320); }
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = rand(40, 230);
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: rand(0.25, 0.7),
        max: 0.7,
        size: rand(1.5, 4.2),
        color: color
      });
    }
  }

  /* A falling core sheds a few tiny sparks behind it. They are fired at the
     core's current point with a small random drift; because the core outruns
     them, they stay in the air above it as a glittering tail. */
  function emitFallSparks(dt) {
    var f = S.fall;
    if (!f) { return; }
    var p = fallProgress(f);
    if (p >= 0.985) { return; }
    f.sparkT = (f.sparkT || 0) + dt * 1000;
    if (f.sparkT < SPARK_MS) { return; }
    f.sparkT = 0;
    var y = G.launchY + (rowY(f.row) - G.launchY) * (p * p);
    var x = colX(f.col);
    var L = LEVELS[f.lvl] || LEVELS[1];
    if (S.particles.length > 320) { S.particles.splice(0, S.particles.length - 320); }
    S.particles.push({
      x: x + rand(-G.cell * 0.24, G.cell * 0.24),
      y: y + rand(-G.cell * 0.05, G.cell * 0.2),
      vx: rand(-30, 30),
      vy: rand(-46, 6),
      life: rand(0.18, 0.36),
      max: 0.36,
      size: rand(1.35, 3.3),
      color: Math.random() < 0.34 ? '#ffffff' : L.a,
      star: Math.random() < 0.4
    });
  }

  function addFloat(x, y, text, color, size, pill, glow) {
    S.floats.push({
      x: x, y: y, text: text, color: color, size: size || 15,
      life: 1.15, max: 1.15, pill: !!pill, glow: glow || null,
      drift: calm() ? 0 : rand(-9, 9),
      rise: calm() ? 0 : rand(26, 42)
    });
  }

  function addRing(x, y, color, size, width) {
    if (calm()) { return; }
    if (S.rings.length > 24) { S.rings.splice(0, S.rings.length - 24); }
    S.rings.push({
      x: x, y: y,
      r0: size * 0.16,
      r1: size,
      width: width || 2,
      color: color,
      life: 0.42,
      max: 0.42
    });
  }

  /* Re-triggers the HUD chain pulse on every chain, even back to back. */
  function popChainHud() {
    chainEl.classList.remove('is-pop');
    void chainEl.offsetWidth;
    chainEl.classList.add('is-pop');
    clearTimeout(popChainHud.timer);
    popChainHud.timer = setTimeout(function () {
      chainEl.classList.remove('is-pop');
    }, 430);
  }

  /* ------------------------------------------------------------------ *
   * Update
   * ------------------------------------------------------------------ */
  function update(dt) {
    if (S.endAt && S.t >= S.endAt) { S.endAt = 0; gameOver(); }
    S.shake = Math.max(0, S.shake - dt * 26);
    S.flash = Math.max(0, S.flash - dt * 2.2);
    updateBoardLabel();

    /* The fall advances on the same clock as everything else, so a hidden tab
       or a long frame cannot leave a core hanging in the air. */
    if (S.mode === 'playing' && S.fall && fallProgress(S.fall) >= 1) { land(); }

    /* Fine sparks peel off the core while it falls, so the drop reads even in
       a still frame: a bright speck trail above the core. */
    if (S.mode === 'playing' && S.fall && !calm()) { emitFallSparks(dt); }

    if (S.mode === 'playing') {
      S.playSec += dt;
      aimFeedback();
      var topNow = tallest();
      if (topNow >= DANGER_ROWS) {
        if (!S.dangerOn) {
          S.dangerOn = true;
          vibrate(18);
          if (window.Sfx && Sfx.warn) { Sfx.warn(); }
        }
      } else if (topNow <= ROWS - 3) {
        S.dangerOn = false;
      }
      var justNewBest = false;
      if (S.bestStart > 0 && !S.newBest && S.score > S.bestStart) {
        S.newBest = true;
        justNewBest = true;
        onNewBest();
      }
      if (S.dailyRun && !S.dailyCleared && S.score >= S.dailyRun.target) {
        S.dailyCleared = true;
        S.clearSec = S.playSec;
        onDailyClear(justNewBest);
      }
    }

    for (var i = S.particles.length - 1; i >= 0; i--) {
      var p = S.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.vx *= 0.985;
      p.life -= dt;
      if (p.life <= 0) { S.particles.splice(i, 1); }
    }
    for (var j = S.floats.length - 1; j >= 0; j--) {
      var f = S.floats[j];
      f.life -= dt;
      if (f.life <= 0) { S.floats.splice(j, 1); }
    }
    for (var m = S.rings.length - 1; m >= 0; m--) {
      S.rings[m].life -= dt;
      if (S.rings[m].life <= 0) { S.rings.splice(m, 1); }
    }

    if (S.feverActive) {
      S.feverGauge = clamp((S.feverUntil - S.t) / FEVER_MS, 0, 1);
      feverEl.style.width = (S.feverGauge * 100).toFixed(1) + '%';
      if (S.feverGauge <= 0) {
        S.feverActive = false;
        feverEl.classList.remove('is-full');
        stage.classList.remove('is-fever');
        if (window.Sfx && Sfx.setBgmFever) { Sfx.setBgmFever(false); }
      }
    }

    if (S.chain >= 2 && S.t - S.chainAt > CHAIN_SHOW_MS) {
      chainEl.classList.remove('is-on');
    }
    /* v1.11.0 (1221-49) — the CHAIN chip carries a thin gauge that drains
       over CHAIN_SHOW_MS, so the player sees how long the combo stays on the
       HUD. Width only (no animation), so the calm-motion setting is unaffected. */
    var chainLeft = (S.chain >= 2) ? clamp(1 - (S.t - S.chainAt) / CHAIN_SHOW_MS, 0, 1) : 0;
    var chainKey = Math.round(chainLeft * 50);
    if (chainKey !== S.chainGaugeKey) {
      S.chainGaugeKey = chainKey;
      chainEl.style.setProperty('--chain-left', String(chainKey / 50));
    }
  }

  /* ------------------------------------------------------------------ *
   * Render
   * ------------------------------------------------------------------ */
  /* 2026-12-31 — 밤하늘 깊이감: 옅은 성운 세 덩어리(왼쪽 위 금빛 · 오른쪽 위
     청록 · 아래 보랏빛)와 대각선 은하수 띠. 아주 천천히 흔들리고, 모션 줄이기
     (앱 설정 또는 OS prefers-reduced-motion)면 완전히 멈춘다. 합성 모드는
     'lighter'라 어두운 바탕에서만 은은하게 빛난다. */
  function drawNebula(still) {
    var w = G.w, h = G.h, t = still ? 0 : S.t;
    var fever = S.feverActive;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var blobs = fever
      ? [[0.14, 0.10, 0.78, '255,150,90', 0.12], [0.90, 0.22, 0.72, '255,110,170', 0.09], [0.78, 0.94, 0.86, '167,101,255', 0.11]]
      : [[0.12, 0.08, 0.82, '255,196,92', 0.10], [0.92, 0.20, 0.74, '64,206,255', 0.07], [0.80, 0.96, 0.88, '150,96,255', 0.09]];
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      var dx = still ? 0 : Math.sin(t / (17000 + i * 5000) + i * 2.1) * w * 0.05;
      var dy = still ? 0 : Math.cos(t / (21000 + i * 4000) + i * 1.3) * h * 0.035;
      var cx = b[0] * w + dx, cy = b[1] * h + dy;
      var rad = Math.max(w, h) * b[2] * 0.72;
      var g = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
      g.addColorStop(0, 'rgba(' + b[3] + ',' + b[4] + ')');
      g.addColorStop(0.55, 'rgba(' + b[3] + ',' + (b[4] * 0.36).toFixed(4) + ')');
      g.addColorStop(1, 'rgba(' + b[3] + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    var band = ctx.createLinearGradient(0, h * 0.08, w, h * 0.94);
    band.addColorStop(0, 'rgba(140,200,255,0)');
    band.addColorStop(0.44, fever ? 'rgba(255,214,150,.045)' : 'rgba(150,210,255,.032)');
    band.addColorStop(0.6, fever ? 'rgba(255,180,120,.03)' : 'rgba(190,160,255,.03)');
    band.addColorStop(1, 'rgba(140,200,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /* 별가루: 작고 어두운 점 78개 + 큰 별 7개만 짧은 십자 반짝임. 반짝임은
     sin 한 번이라 싸고, still이면 밝기를 고정한다. */
  function drawSkyStars(still) {
    var t = still ? 0 : S.t;
    ctx.save();
    for (var i = 0; i < SKY.stars.length; i++) {
      var s = SKY.stars[i];
      var x = s.x * G.w, y = s.y * G.h;
      var tw = still ? 0.82 : 0.62 + 0.38 * Math.sin(t * s.sp + s.ph);
      var a = s.a * tw;
      if (a <= 0.02) { continue; }
      var col = s.hue < 0.55 ? '255,255,255' : (s.hue < 0.8 ? '255,232,170' : '170,225,255');
      ctx.fillStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, s.s, 0, Math.PI * 2);
      ctx.fill();
      if (s.big) {
        var arm = s.s * (2.4 + (still ? 0 : 0.6 * Math.sin(t * s.sp * 1.4 + s.ph)));
        ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.6).toFixed(3) + ')';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x - arm, y); ctx.lineTo(x + arm, y);
        ctx.moveTo(x, y - arm); ctx.lineTo(x, y + arm);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* 궤도: 기존 금빛 원호 3겹 위에 기울어진 타원 궤도 두 줄과 그 위를 아주
     천천히 도는 작은 위성 별. calm/still이면 모두 제자리다. */
  function drawOrbits(still) {
    var spin = still ? 0 : S.t / 24000;
    ctx.save();
    ctx.translate(G.w / 2, G.gy + G.gridH * 0.5);
    var arcCol = S.feverActive ? '255,206,120' : '255,201,60';
    for (var k = 0; k < 3; k++) {
      var dir = (k % 2) ? -1 : 1;
      var r = G.cell * (2.3 + k * 1.7);
      var start = spin * dir + k * 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, start + 1.9);
      ctx.strokeStyle = 'rgba(' + arcCol + ',' + (0.07 - k * 0.013) + ')';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, start + 1.0, start + 1.9);
      ctx.strokeStyle = 'rgba(' + arcCol + ',' + (0.09 - k * 0.02) + ')';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    if (!ctx.ellipse) { ctx.restore(); return; }
    for (var e = 0; e < 2; e++) {
      var tilt = e ? 0.62 : -0.5;
      var rx = G.cell * (2.9 + e * 0.9);
      var ry = G.cell * (1.5 + e * 0.5);
      var ringCol = e ? '167,160,255' : '110,225,255';
      ctx.save();
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + ringCol + ',' + (0.05 + e * 0.012) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
      var sa = spin * 1.6 * (e ? -1 : 1) + e * 2.2 + 0.6;
      var sx = Math.cos(sa) * rx, sy = Math.sin(sa) * ry;
      var sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, G.cell * 0.34);
      sg.addColorStop(0, 'rgba(' + ringCol + ',' + (S.feverActive ? 0.8 : 0.55) + ')');
      sg.addColorStop(1, 'rgba(' + ringCol + ',0)');
      var uw = Math.cos(tilt) * sx - Math.sin(tilt) * sy;
      var uh = Math.sin(tilt) * sx + Math.cos(tilt) * sy;
      var px = G.w / 2 + uw, py = G.gy + G.gridH * 0.5 + uh;
      if (px > 10 && px < G.w - 10 && py > 10 && py < G.h - 10) {
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, G.cell * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBackdrop() {
    var calmMode = calm();
    var still = stillFx();
    var bg = ctx.createRadialGradient(G.w / 2, G.h * 0.32, 8, G.w / 2, G.h * 0.58, Math.max(G.w, G.h) * 0.9);
    if (S.feverActive) {
      bg.addColorStop(0, '#3a1330');
      bg.addColorStop(0.55, '#170c16');
      bg.addColorStop(1, '#060809');
    } else {
      bg.addColorStop(0, '#0d1a18');
      bg.addColorStop(0.55, '#0c0a06');
      bg.addColorStop(1, '#060809');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, G.w, G.h);

    drawNebula(still);
    drawSkyStars(still);
    drawOrbits(calmMode || still);

    if (S.feverActive) { drawFeverAura(); }
  }

  /* FEVER 7s: a warm gold-neon aura behind the board and starlight sweeping
     around it. The sweep speeds up as the gauge runs down, so the last second
     of FEVER feels like a rush rather than a countdown. */
  function drawFeverAura() {
    var gauge = clamp(S.feverGauge, 0, 1);
    var pulse = calm() ? 0.55 : 0.5 + 0.5 * Math.sin(S.t / 150);
    var rush = 1 + (1 - gauge) * 2.2;
    var cx = G.gx + G.gridW / 2;
    var cy = G.gy + G.gridH / 2;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    var rg = ctx.createRadialGradient(cx, cy, G.cell * 0.3, cx, cy, Math.max(G.gridW, G.gridH) * 0.8);
    rg.addColorStop(0, 'rgba(255,214,120,' + (0.11 + pulse * 0.05) + ')');
    rg.addColorStop(0.5, 'rgba(255,150,70,.055)');
    rg.addColorStop(0.82, 'rgba(167,101,255,.035)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(G.gx - G.cell * 1.3, G.gy - G.cell * 1.3,
                 G.gridW + G.cell * 2.6, G.gridH + G.cell * 2.6);

    /* Two cheap strokes per star instead of a per-star gradient: the wide dim
       pass is the glow, the thin bright pass is the head of the streak. */
    ctx.lineCap = 'round';
    var warm = 0.10 + pulse * 0.14;
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass
        ? 'rgba(255,250,235,' + (warm + 0.07) + ')'
        : 'rgba(255,222,150,' + (warm * 0.8) + ')';
      ctx.beginPath();
      for (var i = 0; i < FEVER_STARS.length; i++) {
        var st = FEVER_STARS[i];
        var a = st.a + (calm() ? 0 : S.t * 0.00024 * st.dir * rush);
        var rad = G.cell * st.r * 2.6;
        var x = cx + Math.cos(a) * rad;
        var y = cy + Math.sin(a) * rad * 0.9;
        if (x < 4 || x > G.w - 4 || y < 4 || y > G.h - 4) { continue; }
        var len = G.cell * st.len * 0.42 * rush;
        ctx.moveTo(x, y);
        ctx.lineTo(x - Math.sin(a) * len * st.dir, y + Math.cos(a) * len * st.dir * 0.9);
      }
      ctx.lineWidth = pass ? 0.7 : 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  /* A gold-violet neon frame hugging the grid while FEVER burns. */
  function drawFeverFrame() {
    if (!S.feverActive) { return; }
    var gauge = clamp(S.feverGauge, 0, 1);
    var pulse = calm() ? 0.55 : 0.5 + 0.5 * Math.sin(S.t / 150);
    var x = G.gx, y = G.gy, w = G.gridW, h = G.gridH;

    ctx.save();
    var g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255,224,138,' + (0.55 + pulse * 0.3) + ')');
    g.addColorStop(0.5, 'rgba(255,170,80,' + (0.40 + pulse * 0.25) + ')');
    g.addColorStop(1, 'rgba(167,101,255,' + (0.55 + pulse * 0.3) + ')');
    /* Bloom as a wide translucent stroke plus the crisp frame on top: cheaper
       than a live shadowBlur on a big rounded rect at 60fps. */
    rr(x - 5, y - 5, w + 10, h + 10, G.cell * 0.17);
    ctx.strokeStyle = 'rgba(255,196,80,' + (0.06 + pulse * 0.07 + (1 - gauge) * 0.03) + ')';
    ctx.lineWidth = 9;
    ctx.stroke();

    rr(x - 2, y - 2, w + 4, h + 4, G.cell * 0.13);
    ctx.strokeStyle = g;
    ctx.lineWidth = 2 + pulse * 1.2;
    ctx.stroke();

    rr(x + 2.5, y + 2.5, w - 5, h - 5, G.cell * 0.11);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.09 + pulse * 0.11) + ')';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  /* The merge ladder: 1 → 2 → 3 → 4 → 5 → 6 → burst, in core palette order,
     drawn in the strip reserved above the board. Levels this run has reached
     glow; levels still ahead stay visible but dim, so the whole ladder can be
     planned from the first drop. */
  function drawCodex() {
    var C = G.codex;
    if (!C) { return; }
    var chips = C.chips;
    var i;

    ctx.save();
    ctx.strokeStyle = 'rgba(150,178,170,.5)';
    ctx.lineWidth = 1.15;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (i = 0; i < chips.length - 1; i++) {
      var ax = (chips[i].x + chips[i + 1].x) / 2;
      var ay = chips[i].y;
      ctx.beginPath();
      var ch = Math.max(2.2, C.d * 0.2);
      ctx.moveTo(ax - ch * 0.8, ay - ch);
      ctx.lineTo(ax + ch * 0.7, ay);
      ctx.lineTo(ax - ch * 0.8, ay + ch);
      ctx.stroke();
    }

    for (i = 0; i < chips.length; i++) {
      var it = chips[i];
      if (it.burst) { drawBurstMark(it); continue; }
      var L = LEVELS[it.lvl];
      var reached = it.lvl <= S.maxLvl;
      ctx.save();
      ctx.globalAlpha = reached ? 1 : 0.42;
      var grd = ctx.createLinearGradient(it.x - it.r, it.y - it.r, it.x + it.r, it.y + it.r);
      grd.addColorStop(0, L.a);
      grd.addColorStop(1, L.b);
      if (reached) { ctx.shadowColor = L.g; ctx.shadowBlur = 8; }
      ctx.beginPath();
      ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (A11Y.contrast ? 0.95 : 0.72) + ')';
      ctx.stroke();
      ctx.fillStyle = 'rgba(4,10,20,.9)';
      ctx.font = '800 ' + Math.round(it.r * 1.18) + 'px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(it.lvl), it.x, it.y + 0.5);
      ctx.restore();
    }
    ctx.restore();
  }

  /* 6 + 6 → burst, as a gold star so the ladder ends on the biggest reward. */
  function drawBurstMark(it) {
    var reached = S.maxLvl >= MAX_LEVEL;
    var spikes = 8, step = Math.PI / spikes, rot = -Math.PI / 2;
    ctx.save();
    ctx.globalAlpha = reached ? 1 : 0.42;
    if (reached) { ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 10; }
    ctx.beginPath();
    for (var k = 0; k < spikes * 2; k++) {
      var rad = k % 2 ? it.r * 0.46 : it.r;
      var a = rot + k * step;
      var px = it.x + Math.cos(a) * rad;
      var py = it.y + Math.sin(a) * rad;
      if (k === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
    }
    ctx.closePath();
    var grd = ctx.createRadialGradient(it.x, it.y, it.r * 0.1, it.x, it.y, it.r);
    grd.addColorStop(0, '#fff6d8');
    grd.addColorStop(0.55, '#ffd76a');
    grd.addColorStop(1, '#ff8a4c');
    ctx.fillStyle = grd;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.stroke();
    ctx.restore();
  }

  /* v1.18.0 — ceiling state as two signal lamps, no words. 0 full columns:
     both dark glass. 1: the first lamp glows amber with a soft pulse. 2: the
     second lamp lights red, then the run ends. */
  function drawFullLamps() {
    if (S.mode !== 'playing') { return; }
    var C = G.codex;
    if (!C) { return; }
    var n = fullCols();
    var r = C.lampR;
    var cy = clamp(C.y, r + 2, Math.max(r + 2, G.codexH - r - 1));
    var pulse = calm() ? 0.5 : 0.5 + 0.5 * Math.sin(S.t / 420);
    var on = ['#ffb02e', '#ff3b55'];
    for (var i = 0; i < MAX_FULL_COLS; i++) {
      var x = G.w - STRIP_PAD - r - (MAX_FULL_COLS - 1 - i) * r * 2.7;
      var lit = n > i;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      if (lit) { ctx.shadowColor = on[i]; ctx.shadowBlur = r * (0.8 + pulse); }
      ctx.fillStyle = lit ? on[i] : 'rgba(148,163,184,.14)';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
      ctx.strokeStyle = lit ? 'rgba(255,255,255,.7)' : 'rgba(203,213,225,.42)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x - r * 0.3, cy - r * 0.32, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = lit ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.22)';
      ctx.fill();
      ctx.restore();
    }
  }

  /* v1.6.2 — a small countdown pill at the left end of the same strip:
     `상승 3수` means the floor pushes up after three more drops. It stays quiet
     in slate, turns amber with two drops left and red-pink on the last one, so
     the countdown is carried by brightness and colour together. v1.7.1 fixes
     its width to the widest count (`상승 10수`) so the digits tick inside a
     still pill and the ladder never has to make room for a growing label. */
  function drawRiseBadge() {
    if (S.mode !== 'playing') { return; }
    var C = G.codex;
    if (!C) { return; }

    var n = Math.max(0, S.riseIn);
    var hot = n <= 2;
    var last = n <= 1;
    var fs = C.fsR;
    var label = t('canvas.risePill', { n: n });
    var pw = C.riseW;
    var tw;
    ctx.save();
    ctx.font = '800 ' + fs + 'px ui-sans-serif, system-ui, sans-serif';
    tw = ctx.measureText(label).width;
    var ph = Math.round(Math.min(fs * 1.9, Math.max(10, C.h - 4)));
    var bx = STRIP_PAD;
    var by = clamp(C.y - ph / 2, 2, Math.max(2, G.codexH - ph - 1));

    var pulse = calm() ? 0 : 0.5 + 0.5 * Math.sin(S.t / (last ? 190 : 360));
    var fill = last
      ? 'rgba(52,10,18,' + (0.78 + pulse * 0.1).toFixed(3) + ')'
      : (hot ? 'rgba(40,24,8,' + (0.7 + pulse * 0.08).toFixed(3) + ')' : 'rgba(12,20,34,.62)');
    var line = last
      ? 'rgba(255,110,132,' + (0.6 + pulse * 0.34).toFixed(3) + ')'
      : (hot ? 'rgba(255,176,92,' + (0.5 + pulse * 0.3).toFixed(3) + ')' : 'rgba(150,172,208,.32)');
    var ink = last
      ? 'rgba(255,208,214,.98)'
      : (hot ? 'rgba(255,214,170,.96)' : 'rgba(178,196,224,.8)');

    rr(bx, by, pw, ph, ph / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + (pw - tw) / 2, by + ph / 2 + 0.5);
    ctx.restore();
  }

  /* v1.13.0 — the deadline along the top of the board and a soft glow on both
     sides, beating like a heart while the board is in danger. Amber for a
     warning, red and faster at match point; still under reduced motion. */
  function drawDeadline() {
    if (S.mode !== 'playing') { return; }
    var level = Rules.dangerStage(dangerCols(), fullCols(), S.riseIn);
    if (!level) { return; }
    var hot = level === 2;
    var hue = hot ? '255,66,92' : '255,176,92';
    var beat = stillFx() ? 0.5 : Math.pow(Math.abs(Math.sin(S.t / (hot ? 240 : 420))), 4);
    var w = G.cell * 0.5;
    ctx.save();
    for (var side = 0; side < 2; side++) {
      var x0 = side ? G.gx + G.gridW : G.gx;
      var x1 = side ? x0 - w : x0 + w;
      var g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, 'rgba(' + hue + ',' + (0.1 + beat * (hot ? 0.26 : 0.16)).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + hue + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x0, x1), G.gy, w, G.gridH);
    }
    ctx.fillStyle = 'rgba(' + hue + ',' + (0.55 + beat * 0.45).toFixed(3) + ')';
    ctx.fillRect(G.gx, G.gy - 2, G.gridW, 2 + beat * 2);
    ctx.restore();
  }

  /* v1.13.0 — until the first drop of a run, one line says what to do. */
  function drawFirstHint() {
    if (S.mode !== 'playing' || S.drops || S.fall) { return; }
    var fs = Math.max(13, Math.round(G.cell * 0.24));
    drawHintPill(t('canvas.firstDrop'), G.gy + G.gridH * 0.34, fs);
    /* v1.13.1 — a friend's score from a shared link sits one line below */
    if (BOOT_DARE) { drawHintPill(t('canvas.dare', { score: fmt(BOOT_DARE) }), G.gy + G.gridH * 0.34 + fs * 2.6, fs); }
  }
  function drawHintPill(text, y, fs) {
    ctx.save();
    ctx.font = '800 ' + fs + 'px ui-sans-serif, system-ui, sans-serif';
    var tw = Math.min(ctx.measureText(text).width, G.gridW - 24);
    var x = G.gx + G.gridW / 2;
    rr(x - tw / 2 - 11, y - fs, tw + 22, fs * 2, fs);
    ctx.fillStyle = 'rgba(4,6,14,.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5, G.gridW - 24);
    ctx.restore();
  }

  /* The last drop before a push: a red dashed line and a soft ember glow along
     the floor, so the row that is about to appear under the stack is visible
     before it arrives. Static under 줄이기 모션. */
  function drawRiseWarn() {
    if (S.mode !== 'playing' || S.riseIn > 1) { return; }
    var y = G.gy + G.gridH;
    var pulse = calm() ? 0.75 : 0.5 + 0.5 * Math.sin(S.t / 170);

    var glow = ctx.createLinearGradient(0, y - G.cell * 1.15, 0, y);
    glow.addColorStop(0, 'rgba(255,72,98,0)');
    glow.addColorStop(1, 'rgba(255,72,98,' + (0.13 + pulse * 0.15).toFixed(3) + ')');
    ctx.fillStyle = glow;
    ctx.fillRect(G.gx, y - G.cell * 1.15, G.gridW, G.cell * 1.15);

    ctx.save();
    ctx.setLineDash([G.cell * 0.16, G.cell * 0.1]);
    ctx.lineDashOffset = calm() ? 0 : -((S.t / 46) % (G.cell * 0.26));
    ctx.strokeStyle = 'rgba(255,96,120,' + (0.5 + pulse * 0.42).toFixed(3) + ')';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(G.gx + 2, y - 1.5);
    ctx.lineTo(G.gx + G.gridW - 2, y - 1.5);
    ctx.stroke();
    ctx.restore();

    /* One small upward chevron pair per column: the whole floor is about to
       rise, not just the lane the player happens to aim at. */
    ctx.save();
    ctx.strokeStyle = 'rgba(255,150,168,' + (0.3 + pulse * 0.3).toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    var lift = calm() ? 0 : Math.sin(S.t / 190) * 2;
    var cw = G.cell * 0.085;
    for (var c = 0; c < COLS; c++) {
      var cx = colX(c);
      for (var k = 0; k < 2; k++) {
        var ay = y - 4 - k * (G.cell * 0.13) + lift;
        ctx.beginPath();
        ctx.moveTo(cx - cw, ay);
        ctx.lineTo(cx, ay - cw * 0.85);
        ctx.lineTo(cx + cw, ay);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* The push itself: a red line sweeping up through the board for a beat as
     the new bottom row lands, so the eye follows the floor instead of finding
     a stack that jumped. */
  function drawRiseSweep() {
    if (S.mode !== 'playing') { return; }
    var age = S.t - S.riseAt;
    if (age < 0 || age > RISE_FX_MS) { return; }
    var k = age / RISE_FX_MS;
    var y = G.gy + G.gridH - k * G.gridH * 0.55;
    var a = (1 - k) * 0.5;
    ctx.fillStyle = 'rgba(255,86,112,' + (a * 0.32).toFixed(3) + ')';
    ctx.fillRect(G.gx, y, G.gridW, G.gridH - (y - G.gy));
    ctx.fillStyle = 'rgba(255,150,168,' + a.toFixed(3) + ')';
    ctx.fillRect(G.gx, y - 1.4, G.gridW, 2.8);
  }

  function drawGrid() {
    var radius = G.cell * 0.2;
    /* 2026-12-31 — 칸 채움은 위가 살짝 어둡고 아래로 갈수록 밝아지는 한 줄
       그라데이션(프레임당 1개)이라 판이 평평하지 않고 바닥에 빛이 고인다. */
    var cellFill = ctx.createLinearGradient(0, G.gy, 0, G.gy + G.gridH);
    cellFill.addColorStop(0, 'rgba(255,255,255,.012)');
    cellFill.addColorStop(0.5, 'rgba(255,255,255,.026)');
    cellFill.addColorStop(1, 'rgba(255,255,255,.042)');
    for (var row = 0; row < ROWS; row++) {
      for (var c = 0; c < COLS; c++) {
        var x = G.gx + c * G.cell + G.cell * 0.07;
        var y = G.gy + row * G.cell + G.cell * 0.07;
        var s = G.cell * 0.86;
        rr(x, y, s, s, radius);
        ctx.fillStyle = cellFill;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.055)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    /* 우물 안쪽 그림자(위)와 금빛 바닥 반사(아래) — 판을 살짝 파인 홈으로. */
    ctx.save();
    rr(G.gx, G.gy, G.gridW, G.gridH, G.cell * 0.12);
    ctx.clip();
    var well = ctx.createLinearGradient(0, G.gy, 0, G.gy + G.cell * 1.15);
    well.addColorStop(0, 'rgba(0,0,0,.30)');
    well.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = well;
    ctx.fillRect(G.gx, G.gy, G.gridW, G.cell * 1.15);
    var floorGlow = ctx.createLinearGradient(0, G.gy + G.gridH - G.cell * 1.3, 0, G.gy + G.gridH);
    floorGlow.addColorStop(0, 'rgba(255,201,60,0)');
    floorGlow.addColorStop(1, 'rgba(255,201,60,.055)');
    ctx.fillStyle = floorGlow;
    ctx.fillRect(G.gx, G.gy + G.gridH - G.cell * 1.3, G.gridW, G.cell * 1.3);
    ctx.restore();
    rr(G.gx, G.gy, G.gridW, G.gridH, G.cell * 0.12);
    ctx.strokeStyle = 'rgba(255,201,60,.20)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawAim() {
    if (S.mode !== 'playing') { return; }
    var c = S.aim;
    var x = G.gx + c * G.cell;
    var info = landingInfo(c);
    var full = info.blocked;
    var merge = !full && info.merges.length > 0;
    /* v1.5.9 — colour-blind contrast lifts the whole landing preview: brighter
       lane, heavier cell outline and a stronger ghost, so the drop spot reads
       on very bright or very dark screens without relying on hue. */
    var hi = A11Y.contrast;
    var still = calm();

    /* v1.7.0 — the lane wears its column's ceiling state, so "if I drop here,
       is that the last cell?" is answered before the drop. 7칸 = amber, red at
       match point (another column already full). A merge with the core under
       the landing spot is the way out of that cell, so that drop keeps the
       gold merge read instead of the warning hue. */
    var hazard = columnDanger(c);
    var match = hazard === 1 && fullCols() >= 1;
    var escape = hazard === 1 && merge;
    var warn = hazard === 1 && !escape;
    var warnHue = match ? '255,66,92' : '255,166,66';
    var warnPulse = still ? 0.7 : 0.5 + 0.5 * Math.sin(S.t / (match ? 132 : 240));

    rr(x + 1.5, G.gy, G.cell - 3, G.gridH, G.cell * 0.16);
    if (full) {
      ctx.fillStyle = hi ? 'rgba(255,90,110,.22)' : 'rgba(255,90,110,.10)';
    } else if (warn) {
      ctx.fillStyle = 'rgba(' + warnHue + ',' + (hi ? 0.24 : 0.09 + warnPulse * 0.04).toFixed(3) + ')';
    } else if (escape) {
      ctx.fillStyle = 'rgba(255,224,138,' + (hi ? 0.20 : 0.09) + ')';
    } else {
      ctx.fillStyle = 'rgba(90,220,255,' + (hi ? 0.18 : (S.feverActive ? 0.10 : 0.055)) + ')';
    }
    ctx.fill();

    /* Soft vertical guide: the whole column from launcher to floor glows a
       little brighter, so the eye reads the lane before the core falls. */
    var beamTop = G.launchY;
    var beamBot = G.gy + G.gridH;
    var beam = ctx.createLinearGradient(0, beamTop, 0, beamBot);
    if (full) {
      beam.addColorStop(0, 'rgba(255,90,110,0)');
      beam.addColorStop(0.5, hi ? 'rgba(255,90,110,.10)' : 'rgba(255,90,110,.03)');
      beam.addColorStop(1, hi ? 'rgba(255,120,140,.20)' : 'rgba(255,90,110,.07)');
    } else if (warn) {
      beam.addColorStop(0, 'rgba(' + warnHue + ',0)');
      beam.addColorStop(0.45, 'rgba(' + warnHue + ',' + (hi ? 0.16 : 0.05 + warnPulse * 0.03).toFixed(3) + ')');
      beam.addColorStop(1, 'rgba(' + warnHue + ',' + (hi ? 0.30 : 0.11 + warnPulse * 0.05).toFixed(3) + ')');
    } else if (escape) {
      beam.addColorStop(0, 'rgba(255,224,138,0)');
      beam.addColorStop(0.45, 'rgba(255,224,138,.05)');
      beam.addColorStop(1, 'rgba(255,228,150,' + (hi ? 0.24 : 0.11) + ')');
    } else if (hi) {
      beam.addColorStop(0, 'rgba(120,230,255,0)');
      beam.addColorStop(0.45, 'rgba(120,230,255,.10)');
      beam.addColorStop(1, 'rgba(160,240,255,.24)');
    } else {
      beam.addColorStop(0, 'rgba(120,230,255,0)');
      beam.addColorStop(0.45, 'rgba(120,230,255,.035)');
      beam.addColorStop(1, 'rgba(140,235,255,.10)');
    }
    ctx.fillStyle = beam;
    ctx.fillRect(x + G.cell * 0.3, beamTop, G.cell * 0.4, beamBot - beamTop);

    ctx.save();
    ctx.setLineDash([4, 7]);
    ctx.lineDashOffset = calm() ? 0 : -(S.t / 55) % 11;
    ctx.beginPath();
    ctx.moveTo(x + G.cell / 2, G.launchY + G.cell * 0.34);
    ctx.lineTo(x + G.cell / 2, G.gy + G.gridH);
    ctx.strokeStyle = full
      ? (hi ? 'rgba(255,150,168,.9)' : 'rgba(255,110,130,.5)')
      : warn
        ? 'rgba(' + warnHue + ',' + (hi ? 0.9 : 0.42 + warnPulse * 0.2).toFixed(3) + ')'
        : escape
          ? (hi ? 'rgba(255,232,160,.7)' : 'rgba(255,224,138,.3)')
          : (hi ? 'rgba(160,245,255,.62)' : 'rgba(120,230,255,.24)');
    ctx.lineWidth = hi ? 1.9 : (warn ? 1.5 : 1.1);
    ctx.stroke();
    ctx.restore();

    if (full) {
      /* Nothing can land here until a merge opens the column. */
      ctx.save();
      ctx.setLineDash([G.cell * 0.11, G.cell * 0.075]);
      rr(x + 1.5, G.gy, G.cell - 3, G.gridH, G.cell * 0.16);
      ctx.strokeStyle = hi ? 'rgba(255,182,196,.95)' : 'rgba(255,120,142,.6)';
      ctx.lineWidth = hi ? 2.6 : 1.6;
      ctx.stroke();
      ctx.restore();
      return;
    }

    /* Landing preview: tinted cell, spinning landing ring and a ghost of the
       held core exactly where it will stop. */
    var cx = colX(c);
    var cy = rowY(info.row);
    var calmMode = still;
    var pulse = calmMode ? 0.5 : 0.5 + 0.5 * Math.sin(S.t / 260);
    var gold = 'rgba(255,224,138,';
    var cellX = x + G.cell * 0.07;
    var cellY = G.gy + (ROWS - 1 - info.row) * G.cell + G.cell * 0.07;
    var cs = G.cell * 0.86;
    rr(cellX, cellY, cs, cs, G.cell * 0.2);
    if (merge) {
      ctx.fillStyle = gold + (hi ? 0.30 : 0.10 + pulse * 0.05) + ')';
    } else if (warn) {
      ctx.fillStyle = 'rgba(' + warnHue + ',' + (hi ? 0.24 : 0.08 + pulse * 0.04).toFixed(3) + ')';
    } else {
      ctx.fillStyle = hi ? 'rgba(120,230,255,.20)' : 'rgba(120,230,255,.045)';
    }
    ctx.fill();
    if (warn) {
      /* v1.7.0 — the aim cell reads as a danger zone with a diagonal hatch and
         a solid warning frame, never with the dashed badge the other 7칸
         columns wear. Match point doubles the frame. */
      ctx.save();
      rr(cellX, cellY, cs, cs, G.cell * 0.2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(' + warnHue + ',' + (hi ? 0.34 : 0.20 + pulse * 0.06).toFixed(3) + ')';
      ctx.lineWidth = hi ? 2.2 : 1.3;
      var step = G.cell * 0.17;
      for (var hx = -cs; hx < cs * 2; hx += step) {
        ctx.beginPath();
        ctx.moveTo(cellX + hx, cellY);
        ctx.lineTo(cellX + hx + cs, cellY + cs);
        ctx.stroke();
      }
      ctx.restore();

      rr(cellX, cellY, cs, cs, G.cell * 0.2);
      ctx.strokeStyle = 'rgba(' + warnHue + ',' + (hi ? 0.98 : 0.52 + pulse * 0.3).toFixed(3) + ')';
      ctx.lineWidth = hi ? 3 : (match ? 2.6 : 2);
      ctx.stroke();
      if (match) {
        rr(cellX + G.cell * 0.1, cellY + G.cell * 0.1, cs - G.cell * 0.2, cs - G.cell * 0.2, G.cell * 0.16);
        ctx.lineWidth = hi ? 2.2 : 1.5;
        ctx.stroke();
      }
    } else if (merge) {
      ctx.strokeStyle = gold + (hi ? 0.95 : 0.36 + pulse * 0.22) + ')';
      ctx.lineWidth = hi ? 2.2 : 1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = hi ? 'rgba(190,245,255,.72)' : 'rgba(150,235,255,.14)';
      ctx.lineWidth = hi ? 2.2 : 1;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(calmMode ? 0.4 : S.t / 1100);
    ctx.setLineDash([G.cell * 0.1, G.cell * 0.13]);
    ctx.beginPath();
    ctx.arc(0, 0, G.cell * 0.44, 0, Math.PI * 2);
    ctx.strokeStyle = hi
      ? 'rgba(205,250,255,' + (0.72 + pulse * 0.24) + ')'
      : (warn
        ? 'rgba(' + warnHue + ',' + (0.45 + pulse * 0.3).toFixed(3) + ')'
        : 'rgba(170,240,255,' + (0.34 + pulse * 0.2) + ')');
    ctx.lineWidth = hi ? 2.4 : (warn ? 1.7 : 1.3);
    ctx.stroke();
    ctx.restore();

    drawCore(cx, cy, G.cell * 0.37, S.current, merge
      ? (hi ? 0.56 : 0.34)
      : (hi ? 0.46 : 0.24), 0);
  }

  /* Merge Link (v1.5.4): the held core's landing spot and every core it will
     merge with are joined by a gold dashed thread, so "which cores does this
     drop touch" is readable before the drop — one link for a single merge,
     one per neighbour for a simultaneous double/triple merge.
     Returns the link geometry or null when the aim has nothing to merge. */
  function mergeLink() {
    if (S.mode !== 'playing') { return null; }
    var info = landingInfo(S.aim);
    if (info.blocked || !info.merges.length) { return null; }
    var from = { x: colX(S.aim), y: rowY(info.row) };
    var targets = [];
    for (var k = 0; k < info.merges.length; k++) {
      var m = info.merges[k];
      var mc = m === 'below' ? S.aim : (m === 'left' ? S.aim - 1 : S.aim + 1);
      targets.push({
        dir: m,
        x: colX(mc),
        /* The core below the landing row sits one row lower — the link ends on
           the core that will merge, not on the empty landing cell. */
        y: rowY(m === 'below' ? info.row - 1 : info.row)
      });
    }
    return { x: from.x, y: from.y, row: info.row, targets: targets };
  }

  /* The thread itself. Drawn under drawCores() and below the ×N badge so core
     bodies and the badge always stay on top: the line leaves the ghost's rim,
     runs under the target core and shows through the gap between them, with a
     gold bead in that gap so the connection reads even between a dash gap. */
  function drawMergeLink() {
    var link = mergeLink();
    if (!link) { return; }
    var calmMode = calm();
    var pulse = calmMode ? 0.6 : 0.5 + 0.5 * Math.sin(S.t / 190);
    var dashOn = G.cell * 0.085;
    var dashOff = G.cell * 0.062;
    var period = dashOn + dashOff;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([dashOn, dashOff]);
    /* Flowing dashes: the offset walks the dashes toward the target. Motion
       reduce keeps them still. */
    ctx.lineDashOffset = calmMode ? 0 : -((S.t / 46) % period);

    for (var k = 0; k < link.targets.length; k++) {
      var t = link.targets[k];
      var dx = t.x - link.x;
      var dy = t.y - link.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / len;
      var uy = dy / len;
      /* Start at the ghost's rim (ghost core radius ≈ .37 cell). */
      var x1 = link.x + ux * G.cell * 0.40;
      var y1 = link.y + uy * G.cell * 0.40;
      var x2 = t.x;
      var y2 = t.y;

      var grd = ctx.createLinearGradient(x1, y1, x2, y2);
      grd.addColorStop(0, 'rgba(255,244,196,' + (0.66 + pulse * 0.26).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(255,198,86,' + (0.56 + pulse * 0.3).toFixed(3) + ')');

      /* Soft gold glow pass, then the thin bright thread on top of it. */
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = 'rgba(255,206,96,' + (0.14 + pulse * 0.1).toFixed(3) + ')';
      ctx.lineWidth = G.cell * 0.2;
      ctx.shadowColor = 'rgba(255,198,84,' + (0.38 + pulse * 0.28).toFixed(3) + ')';
      ctx.shadowBlur = 9 + pulse * 6;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = grd;
      ctx.lineWidth = Math.max(1.8, G.cell * 0.06);
      ctx.stroke();

      /* A gold node in the seam between the two rims: even when a dash gap
         falls in the short span, the link stays readable. */
      var bx = link.x + ux * G.cell * 0.5;
      var by = link.y + uy * G.cell * 0.5;
      var br = Math.max(2.2, G.cell * 0.075);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,240,182,' + (0.8 + pulse * 0.2).toFixed(3) + ')';
      ctx.shadowColor = 'rgba(255,200,86,.9)';
      ctx.shadowBlur = 9 + pulse * 5;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(bx, by, br * 1.75, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,214,120,' + (0.2 + pulse * 0.2).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  /* Soft halo on the cores the held core would merge with on contact. */
  function drawMergeHint() {
    if (S.mode !== 'playing') { return; }
    var info = landingInfo(S.aim);
    if (info.blocked || !info.merges.length) { return; }
    var pulse = calm() ? 0.6 : 0.5 + 0.5 * Math.sin(S.t / 190);
    for (var k = 0; k < info.merges.length; k++) {
      var m = info.merges[k];
      var mc = m === 'below' ? S.aim : (m === 'left' ? S.aim - 1 : S.aim + 1);
      var mx = colX(mc);
      /* The core below the landing row sits one row lower — the halo belongs
         on the core that will merge, not on the empty landing cell. */
      var my = rowY(m === 'below' ? info.row - 1 : info.row);
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, my, G.cell * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,224,138,' + (0.05 + pulse * 0.07) + ')';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mx, my, G.cell * (0.435 + pulse * 0.03), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,224,138,' + (0.26 + pulse * 0.34) + ')';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  /* A small gold pill on the aim cell when the drop chains twice or more:
     ×2, ×3 … reads the angle before the tap. A plain one-merge stays the
     existing gold ghost and halo. */
  function drawChainBadge() {
    if (S.mode !== 'playing') { return; }
    var pv = chainPreview(S.aim);
    if (pv.chain < 2) { return; }
    var info = landingInfo(S.aim);
    if (info.blocked) { return; }

    var label = '\u00d7' + Math.min(pv.chain, 9);
    var fs = Math.max(9, Math.round(G.cell * 0.24));
    var cx = colX(S.aim);
    var cy = rowY(info.row);

    ctx.save();
    ctx.font = '800 ' + fs + 'px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var pw = Math.round(ctx.measureText(label).width + fs * 0.95);
    var ph = Math.round(fs * 1.45);
    var bx = cx + G.cell * 0.12;
    var by = cy - G.cell * 0.3 - ph / 2;
    if (bx + pw > G.gx + G.gridW - 2) { bx = cx - G.cell * 0.12 - pw; }
    if (bx < G.gx + 2) { bx = G.gx + 2; }
    if (by < G.gy + 2) { by = G.gy + 2; }
    if (by + ph > G.gy + G.gridH - 2) { by = G.gy + G.gridH - 2 - ph; }

    var pulse = calm() ? 0.75 : 0.7 + 0.3 * Math.sin(S.t / 190);
    ctx.shadowColor = 'rgba(255,214,120,' + (0.5 + pulse * 0.4).toFixed(3) + ')';
    ctx.shadowBlur = 8 + 6 * pulse;
    rr(bx, by, pw, ph, ph / 2);
    ctx.fillStyle = 'rgba(255,226,146,' + (0.8 + pulse * 0.18).toFixed(3) + ')';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(86,56,8,.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#33220a';
    ctx.fillText(label, bx + pw / 2, by + ph / 2 + 0.5);
    ctx.restore();
  }

  /* v1.5.9 — level emblem. A shape-only cue (the digit and the hue are the
     other two) drawn faintly inside the core, behind the digit, so two cores
     read apart without colour and the neon look still holds.
     1 single ring · 2 double ring · 3 triangle · 4 diamond · 5 pentagon ·
     6 hexagon. Contrast mode raises the alpha and the stroke weight. */
  function drawLevelEmblem(cx, cy, r, level) {
    var hi = A11Y.contrast;
    var k, a, px, py;
    ctx.strokeStyle = 'rgba(255,255,255,' + (hi ? 0.55 : 0.22) + ')';
    ctx.lineWidth = Math.max(1, r * (hi ? 0.085 : 0.05));
    if (level <= 2) {
      var rings = level === 2 ? [0.78, 0.52] : [0.68];
      for (k = 0; k < rings.length; k++) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * rings[k], 0, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }
    var sides = Math.min(6, level);
    ctx.beginPath();
    for (k = 0; k < sides; k++) {
      a = -Math.PI / 2 + (k * Math.PI * 2) / sides;
      px = cx + Math.cos(a) * r * 0.76;
      py = cy + Math.sin(a) * r * 0.76;
      if (k === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
    }
    ctx.closePath();
    ctx.stroke();
  }

  /* v1.16.1 — round five-point star outline. Each corner is a quadratic curve
     through edge midpoints, so the tips and valleys are soft. `r` is kept as
     the old body radius (scaled to the star tip), so layout and hit sizes do
     not change; rules.js and the physics are untouched. */
  var starSpin = 0;   // v1.17.0 — draw-only rotation of the falling star

  function starPath(cx, cy, r) {
    var tip = r * 1.18;
    var pts = [];
    var k, rad, a;
    for (k = 0; k < 10; k++) {
      rad = k % 2 === 0 ? tip : tip * 0.55;
      a = -Math.PI / 2 + starSpin + (k * Math.PI) / 5;
      pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
    var last = pts[9];
    ctx.beginPath();
    ctx.moveTo((last[0] + pts[0][0]) / 2, (last[1] + pts[0][1]) / 2);
    for (k = 0; k < 10; k++) {
      var p = pts[k];
      var q = pts[(k + 1) % 10];
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    ctx.closePath();
  }

  function drawCore(cx, cy, r, level, alpha, boost) {
    var L = LEVELS[level] || LEVELS[1];
    var hi = A11Y.contrast;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;

    /* 2026-12-31 — 별 둘레의 얇은 궤도 링. 등급 빛깔이 한 겹 더 돌아 별 구슬이
       바닥·성운과 또렷이 분리돼 보인다. 떨어지는 별(boost)은 링이 더 밝다.
       링 반지름 1.24r이라 이웃 칸 별과 겹치지 않는다. */
    if (r >= 8) {
      var ringA = Math.min(1, (hi ? 0.72 : 0.30) + (boost || 0) * 0.22);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.24, 0, Math.PI * 2);
      ctx.strokeStyle = hexA(L.g, +(ringA * 0.32).toFixed(3));
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.24, 0, Math.PI * 2);
      ctx.strokeStyle = hexA(L.g, +ringA.toFixed(3));
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.stroke();
    }

    ctx.shadowColor = L.g;
    ctx.shadowBlur = (9 + level * 2.2) * (1 + (boost || 0));

    starPath(cx, cy, r);

    var grd = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grd.addColorStop(0, L.a);
    grd.addColorStop(1, L.b);
    ctx.fillStyle = grd;
    ctx.fill();

    /* v1.16.1 — 3D read: a soft top-left shine and a darker lower rim, both
       clipped to the star so the level colour stays the base. */
    ctx.shadowBlur = 0;
    ctx.save();
    starPath(cx, cy, r);
    ctx.clip();
    var shine = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.05, cx, cy, r * 1.3);
    shine.addColorStop(0, 'rgba(255,255,255,' + (hi ? 0.6 : 0.42) + ')');
    shine.addColorStop(0.5, 'rgba(255,255,255,0)');
    shine.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = shine;
    ctx.fillRect(cx - r * 1.6, cy - r * 1.6, r * 3.2, r * 3.2);
    /* 2026-12-31 — 유리 돔 광택: 왼쪽 위에 조이고 작은 하이라이트와, 별 아래쪽
       안쪽을 어둡게 깎는 림 음영. 별 색 위에 얹는 반투명 층이라 등급 색과
       숫자 가독성은 그대로다(대비 강화 모드에서는 음영을 거의 지운다). */
    var dome = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.42, 0, cx - r * 0.28, cy - r * 0.42, r * 0.66);
    dome.addColorStop(0, 'rgba(255,255,255,' + (hi ? 0.72 : 0.66) + ')');
    dome.addColorStop(0.42, 'rgba(255,255,255,' + (hi ? 0.16 : 0.16) + ')');
    dome.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = dome;
    ctx.fillRect(cx - r * 1.6, cy - r * 1.6, r * 3.2, r * 3.2);
    var lowRim = ctx.createLinearGradient(0, cy + r * 0.1, 0, cy + r * 1.1);
    lowRim.addColorStop(0, 'rgba(0,0,0,0)');
    lowRim.addColorStop(1, 'rgba(0,0,0,' + (hi ? 0.05 : 0.32) + ')');
    ctx.fillStyle = lowRim;
    ctx.fillRect(cx - r * 1.6, cy - r * 0.1, r * 3.2, r * 2);
    ctx.restore();

    /* Colour-blind contrast: thicker white outline, white-outlined number and
       a row of dots repeating the level so hue is never the only cue. */
    starPath(cx, cy, r);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, r * (hi ? 0.12 : 0.07));
    ctx.strokeStyle = hi ? 'rgba(255,255,255,.94)' : 'rgba(255,255,255,.68)';
    ctx.stroke();

    /* 2026-12-31 — 별 왼쪽 위 모서리의 작은 십자 글린트(보석 광택). 숫자와
       겹치지 않는 자리이며, 대비 강화 모드에서는 숫자 쪽을 방해하지 않게 뺀다. */
    if (!hi && r >= 9) {
      var gx = cx - r * 0.42, gy = cy - r * 0.46, gr = r * 0.15;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.88)';
      ctx.lineWidth = Math.max(1, r * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx - gr, gy); ctx.lineTo(gx + gr, gy);
      ctx.moveTo(gx, gy - gr); ctx.lineTo(gx, gy + gr);
      ctx.stroke();
      ctx.restore();
    }

    drawLevelEmblem(cx, cy, r, level);

    ctx.font = '800 ' + Math.round(r * (hi ? 0.82 : 0.88)) + 'px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (hi) {
      var ty = cy - r * 0.04;
      ctx.lineWidth = Math.max(2, r * 0.15);
      ctx.strokeStyle = 'rgba(3,8,16,.95)';
      ctx.strokeText(String(level), cx, ty);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(level), cx, ty);
      var step = r * 0.26;
      var left = cx - (level - 1) * step / 2;
      for (var p = 0; p < level; p++) {
        ctx.beginPath();
        ctx.arc(left + p * step, cy + r * 0.6, Math.max(1.1, r * 0.075), 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(5,13,24,.84)';
      ctx.fillText(String(level), cx, cy + r * 0.05);
    }
    ctx.restore();
  }

  function drawCores() {
    for (var c = 0; c < COLS; c++) {
      var col = S.cols[c];
      for (var i = 0; i < col.length; i++) {
        var core = col[i];
        var y = rowY(i);
        var scale = 1;
        var sx = 1;
        var sy = 1;
        var age = S.t - core.t0;

        if (core.pop && age < POP_MS) {
          /* New merged core: springs out of the merge point with a small hop. */
          var k = clamp(age / POP_MS, 0, 1);
          scale = 0.5 + 0.5 * easeOutBack(k);
          if (!calm()) { y -= G.cell * 0.19 * Math.sin(Math.PI * k); }
        }

        /* Landing squash: damped oscillation — flat on contact, a small
           counter-bulge, then rest. The number squashes with the core, which
           is what sells the weight of the hit. */
        if (core.sq && !calm()) {
          var q = (S.t - core.sq.t0) / SQUASH_MS;
          if (q >= 0 && q < 1) {
            var wave = Math.exp(-4.2 * q) * Math.cos(q * Math.PI * 3.1);
            sy = 1 - core.sq.amt * wave;
            sx = 1 + core.sq.amt * 0.85 * wave;
          }
        }

        if (sx !== 1 || sy !== 1) {
          ctx.save();
          ctx.translate(colX(c), y);
          ctx.scale(sx, sy);
          drawCore(0, 0, G.cell * 0.38 * scale, core.lvl, 1, S.feverActive ? 0.5 : 0);
          ctx.restore();
        } else {
          drawCore(colX(c), y, G.cell * 0.38 * scale, core.lvl, 1, S.feverActive ? 0.5 : 0);
        }
      }
    }
  }

  function drawFall() {
    var f = S.fall;
    if (!f || S.mode !== 'playing') { return; }
    var p = fallProgress(f);
    var from = G.launchY;
    var to = rowY(f.row);
    var x = colX(f.col);
    var y = from + (to - from) * (p * p);       // gravity: slow start, fast hit
    var L = LEVELS[f.lvl] || LEVELS[1];

    /* The landing lane lights up while the core drops through it. */
    var beamTop = from - G.cell * 0.3;
    var beamH = to - beamTop + G.cell * 0.28;
    var beam = ctx.createLinearGradient(0, beamTop, 0, beamTop + beamH);
    beam.addColorStop(0, 'rgba(120,230,255,.026)');
    beam.addColorStop(0.6, 'rgba(120,230,255,.11)');
    beam.addColorStop(1, 'rgba(150,240,255,.24)');
    ctx.fillStyle = beam;
    ctx.fillRect(x - G.cell * 0.32, beamTop, G.cell * 0.64, beamH);

    if (!calm()) {
      /* Comet tail: the same gravity curve sampled a little behind the core,
         drawn as a ribbon that narrows and fades toward its tail. A dark
         under-ribbon keeps it readable over bright cores, then the additive
         light pass on top makes it read as light rather than a solid shape. */
      var span = 0.36;
      var steps = 11;
      var halfW = G.cell * 0.335;
      var j, q, py, w;
      var tailQ = Math.max(0, p - span);
      var tailY = from + (to - from) * (tailQ * tailQ);

      var ribbonWidth = function (j2) {
        return halfW * (0.06 + 0.94 * Math.pow(j2 / steps, 1.55));
      };
      var ribbonY = function (j2) {
        var qq = Math.max(0, p - span * (1 - j2 / steps));
        return from + (to - from) * (qq * qq);
      };

      ctx.save();
      ctx.beginPath();
      for (j = 0; j <= steps; j++) {
        py = ribbonY(j);
        w = ribbonWidth(j) * 1.16;
        if (j === 0) { ctx.moveTo(x - w, py); } else { ctx.lineTo(x - w, py); }
      }
      for (j = steps; j >= 0; j--) {
        py = ribbonY(j);
        w = ribbonWidth(j) * 1.16;
        ctx.lineTo(x + w, py);
      }
      ctx.closePath();
      var under = ctx.createLinearGradient(0, tailY, 0, y);
      under.addColorStop(0, 'rgba(3,7,14,0)');
      under.addColorStop(0.6, 'rgba(3,7,14,' + (0.2 + p * 0.13) + ')');
      under.addColorStop(1, 'rgba(3,7,14,' + (0.38 + p * 0.2) + ')');
      ctx.fillStyle = under;
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      for (j = 0; j <= steps; j++) {
        py = ribbonY(j);
        w = ribbonWidth(j);
        if (j === 0) { ctx.moveTo(x - w, py); } else { ctx.lineTo(x - w, py); }
      }
      for (j = steps; j >= 0; j--) {
        py = ribbonY(j);
        w = ribbonWidth(j);
        ctx.lineTo(x + w, py);
      }
      ctx.closePath();
      var tail = ctx.createLinearGradient(0, tailY, 0, y);
      tail.addColorStop(0, hexA(L.g, 0));
      tail.addColorStop(0.5, hexA(L.g, 0.09 + p * 0.13));
      tail.addColorStop(1, hexA(L.g, 0.3 + p * 0.26));
      ctx.fillStyle = tail;
      ctx.fill();

      /* A hot inner streak down the middle of the tail. */
      var streak = ctx.createLinearGradient(0, tailY, 0, y);
      streak.addColorStop(0, hexA('#ffffff', 0));
      streak.addColorStop(0.55, hexA('#ffffff', 0.07 + p * 0.1));
      streak.addColorStop(1, hexA('#ffffff', 0.21 + p * 0.21));
      ctx.fillStyle = streak;
      ctx.fillRect(x - G.cell * 0.075, tailY, G.cell * 0.15, Math.max(0, y - tailY));

      /* v1.17.0 — two thin side streaks that sway, like a shooting star. */
      var sideLen = (y - tailY) * 1.25;
      for (var side = -1; side <= 1; side += 2) {
        var sway = Math.sin(S.t / 70 + side * 1.7) * G.cell * 0.05;
        var sg = ctx.createLinearGradient(0, y - sideLen, 0, y);
        sg.addColorStop(0, hexA(L.g, 0));
        sg.addColorStop(1, hexA('#ffe9a8', 0.25 + p * 0.45));
        ctx.strokeStyle = sg;
        ctx.lineWidth = Math.max(1, G.cell * 0.028);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + side * G.cell * 0.2 + sway, y - sideLen);
        ctx.quadraticCurveTo(x + side * G.cell * 0.34, y - sideLen * 0.35,
          x + side * G.cell * 0.3, y);
        ctx.stroke();
      }

      /* Faint after-images right behind the core keep the motion readable. */
      for (var i = TRAIL_STEPS; i >= 1; i--) {
        var pp = p - i * 0.042;
        if (pp <= 0.03) { continue; }
        var gh = from + (to - from) * (pp * pp);
        drawCore(x, gh, G.cell * (0.31 - i * 0.012), f.lvl, (0.11 + p * 0.05) * (1 - i * 0.15), 0.28);
      }
      ctx.restore();
    }

    /* Stretch a little as it speeds up, so contact can squash it back. */
    var st = calm() ? 0 : p * p * (f.slam ? 0.2 : 0.16);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 - st * 0.6, 1 + st);
    /* v1.17.0 — the falling star turns faster as it drops and comes to rest
       point-up on contact (four fifth-turns = same outline). */
    starSpin = calm() ? 0 : (f.col % 2 ? -1 : 1) * p * p * Math.PI * 1.6;
    drawCore(0, 0, G.cell * 0.37, f.lvl, 1, 0.35 + p * 0.75);
    starSpin = 0;
    ctx.restore();
  }

  function drawLauncher() {
    if (S.mode !== 'playing') { return; }
    var x = colX(S.aim);
    var busy = !!S.fall;
    var bob = (calm() || busy) ? 0 : Math.sin(S.t / 380) * G.cell * 0.02;
    var full = S.cols[S.aim] && S.cols[S.aim].length >= ROWS;

    ctx.beginPath();
    ctx.arc(x, G.launchY, G.cell * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = full ? 'rgba(255,110,130,.10)' : 'rgba(120,230,255,.07)';
    ctx.fill();
    /* 2026-12-31 — 발사대 둘레의 얇은 금빛 링(별이 놓일 자리 표시). */
    ctx.beginPath();
    ctx.arc(x, G.launchY, G.cell * 0.48, 0, Math.PI * 2);
    ctx.strokeStyle = full ? 'rgba(255,110,130,.34)' : 'rgba(255,214,122,.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawCore(x, G.launchY + bob, G.cell * 0.36, S.current, busy ? 0.55 : 1, S.feverActive ? 0.7 : 0);
  }

  function drawFx() {
    var i, p, f, k, g;

    /* Merge shock rings: quick expanding outline at the merge point. */
    for (i = 0; i < S.rings.length; i++) {
      g = S.rings[i];
      k = 1 - Math.max(0, g.life / g.max);
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r0 + (g.r1 - g.r0) * easeOut(k), 0, Math.PI * 2);
      ctx.strokeStyle = g.color;
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.lineWidth = g.width * (1 - k * 0.55) * 1.1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < S.particles.length; i++) {
      p = S.particles[i];
      k = Math.max(0, p.life / p.max);
      ctx.globalAlpha = Math.min(1, k * 1.05);
      ctx.fillStyle = p.color;
      var pr = p.size * (0.5 + k * 1.05);
      ctx.beginPath();
      if (p.star) {
        /* four-point star: long tips, pinched waist */
        var q = pr * 0.28;
        ctx.moveTo(p.x, p.y - pr * 1.7);
        ctx.lineTo(p.x + q, p.y - q); ctx.lineTo(p.x + pr * 1.7, p.y);
        ctx.lineTo(p.x + q, p.y + q); ctx.lineTo(p.x, p.y + pr * 1.7);
        ctx.lineTo(p.x - q, p.y + q); ctx.lineTo(p.x - pr * 1.7, p.y);
        ctx.lineTo(p.x - q, p.y - q);
        ctx.closePath();
      } else {
        ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < S.floats.length; i++) {
      f = S.floats[i];
      k = Math.max(0, f.life / f.max);
      /* Score text pops in slightly oversized, drifts up and fades. Motion
         settings keep it still at its spot and skip the scale-in. */
      var born = f.max - f.life;
      var popS = calm() ? 1 : 0.78 + 0.22 * easeOutBack(clamp(born / 0.14, 0, 1));
      ctx.save();
      /* Stays solid through the first half of its life, then fades, so a score
         left hanging while the next core falls is still readable. */
      var fade = Math.min(1, k * 1.75);
      ctx.globalAlpha = fade;
      ctx.fillStyle = f.color;
      ctx.font = '800 ' + Math.round(f.size) + 'px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var tw = ctx.measureText(f.text).width;
      var fx = clamp(f.x, tw / 2 + 8, G.w - tw / 2 - 8);
      var fy = f.y - (1 - k) * f.rise;
      ctx.translate(fx + f.drift * (1 - k) * 0.45, fy);
      ctx.scale(popS, popS);
      if (f.pill) {
        var ph2 = f.size * 0.92;
        rr(-tw / 2 - 9, -ph2 / 2, tw + 18, ph2, ph2 / 2);
        ctx.globalAlpha = fade * 0.78;
        ctx.fillStyle = 'rgba(4,6,14,.94)';
        ctx.fill();
        ctx.globalAlpha = fade;
        ctx.fillStyle = f.color;
      } else {
        ctx.shadowColor = f.glow || f.color;
        ctx.shadowBlur = Math.round(f.size * 0.5);
        ctx.strokeStyle = 'rgba(3,7,14,.94)';
        ctx.lineWidth = Math.max(2, f.size * 0.15);
        ctx.lineJoin = 'round';
        ctx.strokeText(f.text, 0, 0);
        ctx.shadowBlur = 0;
      }
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, G.w, G.h);
    drawBackdrop();
    drawCodex();
    drawFullLamps();
    drawRiseBadge();

    var calmMode = calm();
    ctx.save();
    if (S.shake > 0.05 && !stillFx()) {
      ctx.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake));
    }
    drawGrid();
    drawRiseSweep();
    drawFeverFrame();
    drawDanger();
    drawRiseWarn();
    drawDeadline();
    drawAim();
    drawMergeLink();
    drawCores();
    drawMergeHint();
    drawChainBadge();
    drawFall();
    drawLauncher();
    drawFx();
    drawFirstHint();
    ctx.restore();

    if (S.flash > 0.01 && !calmMode) {
      ctx.fillStyle = 'rgba(255,242,205,' + (S.flash * 0.45) + ')';
      ctx.fillRect(0, 0, G.w, G.h);
    }
  }

  /* ------------------------------------------------------------------ *
   * Loop
   * ------------------------------------------------------------------ */
  var lastTs = 0;
  /* 1219-27 — while paused the game clock (S.t) stands still: every timer in
     the run (fall, slam, fever, combo window, floor sweep) reads S.t, so the
     time spent paused is simply taken out of it. */
  var pausedMs = 0;
  function frame(ts) {
    if (!lastTs) { lastTs = ts; }
    var raw = ts - lastTs;
    var dt = Math.min(raw / 1000, 0.05);
    lastTs = ts;
    /* A hit-stop holds the game clock for a few frames, the same way a pause
       does, so falls and effects freeze together and then carry on. */
    var held = !S.paused && S.hitStop > 0;
    if (held) { S.hitStop = Math.max(0, S.hitStop - raw); }
    if (S.paused || held) { pausedMs += raw; }
    S.t = ts - pausedMs;

    if (!S.paused && !held) { update(dt); }
    render();
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ *
   * Input
   * ------------------------------------------------------------------ */
  var pointerDown = false;
  /* One finger owns the board at a time. Android hands out touch pointer ids
     again after a gesture, and a second finger (or a late `pointerup` left
     behind by one) used to read as a fresh drop and slam the core that was
     still falling — which skipped exactly the effects the player wanted to
     see. Only the pointer that started the gesture can move the aim, drop,
     cancel, or release it. */
  var activePointerId = null;

  function laneFromClientX(clientX) {
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left;
    return clamp(Math.floor((x - G.gx) / G.cell), 0, COLS - 1);
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (window.Sfx) { Sfx.unlock(); }
    if (undoBtn && document.activeElement === undoBtn) { undoBtn.blur(); }
    if (S.mode !== 'playing' || S.paused) { return; }
    if (activePointerId !== null) { e.preventDefault(); return; }
    activePointerId = e.pointerId;
    pointerDown = true;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    S.aim = laneFromClientX(e.clientX);
    if (window.Sfx) { Sfx.tap(); }
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointermove', function (e) {
    if (!pointerDown || e.pointerId !== activePointerId || S.mode !== 'playing') { return; }
    var lane = laneFromClientX(e.clientX);
    if (lane !== S.aim) { S.aim = lane; }
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointerup', function (e) {
    if (!pointerDown || e.pointerId !== activePointerId) { return; }
    activePointerId = null;
    pointerDown = false;
    if (S.mode !== 'playing') { return; }
    S.aim = laneFromClientX(e.clientX);
    drop();
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointercancel', function (e) {
    if (e && e.pointerId !== undefined && e.pointerId !== activePointerId) { return; }
    activePointerId = null;
    pointerDown = false;
  });

  /* v1.17.0 — inside an embed a long press must not raise the browser menu. */
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('keydown', function (e) {
    if (e.repeat) { return; }
    var k = e.key;
    if (statsSheet && !statsSheet.classList.contains('hidden')) {
      if (k === 'Escape') { closeStats(); e.preventDefault(); }
      else if (k === 'Tab') {
        var f = statsSheet.querySelectorAll('button, input');
        if (f.length) {
          var first = f[0];
          var last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
          else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
        }
      }
      return;
    }
    if (k === 'p' || k === 'P' || k === 'Escape') {
      if (S.mode === 'playing') { setPaused(!S.paused); e.preventDefault(); }
      return;
    }
    /* While paused only sound (M) and restart (R) still work. */
    if (S.paused && k !== 'm' && k !== 'M' && k !== 'r' && k !== 'R') { return; }
    /* A focused button turns Space/Enter into its own click, so let the button
       have the key instead of dropping a core as well. */
    if ((k === ' ' || k === 'Enter') && e.target && e.target.tagName === 'BUTTON') { return; }
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      S.aim = clamp(S.aim - 1, 0, COLS - 1);
      e.preventDefault();
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      S.aim = clamp(S.aim + 1, 0, COLS - 1);
      e.preventDefault();
    } else if (k >= '1' && k <= '5') {
      S.aim = parseInt(k, 10) - 1;
      e.preventDefault();
    } else if (k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'ArrowDown' || k === 's' || k === 'S') {
      if (S.mode === 'playing') { drop(); e.preventDefault(); }
    } else if (k === 'm' || k === 'M') {
      toggleSound();
      e.preventDefault();
    } else if (k === 'h' || k === 'H' || k === 'z' || k === 'Z') {
      useUndo();
      e.preventDefault();
    } else if (k === 'r' || k === 'R') {
      if (S.mode !== 'idle') { startGame(!!S.dailyRun); }
      e.preventDefault();
    }
  });

  /* 1219-27 — pause. The button sits next to restart during a run; P and Esc
     do the same. The board stays drawn under a dim panel and nothing moves
     until the player resumes. `quiet` skips sound and focus (used by
     startGame, which also clears the pause). */
  function setPaused(on, quiet) {
    if (S.reward) { return; }
    on = !!on && S.mode === 'playing';
    if (S.paused === on) { return; }
    S.paused = on;
    if (on) {
      pointerDown = false;
      activePointerId = null;
      disarmRestart();
    }
    if (pauseScr) { pauseScr.classList.toggle('hidden', !on); }
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      pauseBtn.classList.toggle('is-on', on);
    }
    if (!quiet && window.Sfx) {
      if (on && Sfx.stopBgm) { Sfx.stopBgm(); }
      else if (!on && Sfx.startBgm) { Sfx.startBgm(); }
    }
    if (!quiet) {
      if (on && resumeBtn) { resumeBtn.focus(); }
      else if (!on && document.activeElement === resumeBtn) { resumeBtn.blur(); }
    }
    updateHud();
  }
  if (pauseBtn) { pauseBtn.addEventListener('click', function () { setPaused(!S.paused); }); }
  if (resumeBtn) { resumeBtn.addEventListener('click', function () { setPaused(false); }); }

  /* ------------------------------------------------------------------ *
   * Records sheet (stats + accessibility) and result sharing
   * ------------------------------------------------------------------ */
  var toastTimer = 0;
  function toast(msg) {
    if (!toastEl) { return; }
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.add('hidden');
    }, 2200);
  }

  /* In-run restart: one tap arms the button, a second tap within a couple of
     seconds restarts the run, so a stray touch never wipes a live board. */
  var restartArmed = false;
  var restartTimer = 0;

  function disarmRestart() {
    restartArmed = false;
    clearTimeout(restartTimer);
    if (restartBtn) {
      restartBtn.classList.remove('is-armed');
      restartBtn.setAttribute('aria-label', t('a11y.restart'));
      restartBtn.setAttribute('title', t('title.restart'));
    }
  }

  function armRestart() {
    if (!restartBtn || S.mode !== 'playing') { return; }
    if (restartArmed) {
      disarmRestart();
      /* A keyboard restart would otherwise leave the button focused and swallow
         the next Space, so hand the keyboard back to the board. */
      if (document.activeElement === restartBtn) { restartBtn.blur(); }
      startGame(!!S.dailyRun);
      return;
    }
    restartArmed = true;
    restartBtn.classList.add('is-armed');
    restartBtn.setAttribute('aria-label', t('a11y.restartArmed'));
    restartBtn.setAttribute('title', t('title.restartArmed'));
    toast(t('toast.restartArmed'));
    if (window.Sfx) { Sfx.tap(); }
    clearTimeout(restartTimer);
    restartTimer = setTimeout(disarmRestart, 2800);
  }

  /* 최근 판 점수 추이 — plain DOM + CSS bars, no canvas and no library. The
     bar height is the score's share of the window's best run, the latest run
     is highlighted, and the average is printed in the section head. */
  function renderRecent() {
    if (!recentChartEl) { return; }
    var list = recentList(STATS.recent);
    recentChartEl.innerHTML = '';
    var has = list.length > 0;
    recentChartEl.classList.toggle('is-empty', !has);
    if (recentEmptyEl) { recentEmptyEl.classList.toggle('hidden', has); }

    var max = 0;
    var sum = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i] > max) { max = list[i]; }
      sum += list[i];
    }
    if (stRecentAvgEl) {
      stRecentAvgEl.textContent = has ? fmt(Math.round(sum / list.length)) : '\u2013';
    }
    if (!has) {
      recentChartEl.removeAttribute('aria-label');
      return;
    }

    var spoken = [];
    for (var j = 0; j < list.length; j++) {
      var last = j === list.length - 1;
      var ratio = max > 0 ? (list[j] / max) : 0;
      var pct = Math.max(ratio * 100, 4);
      var col = document.createElement('div');
      col.className = 'rc' + (last ? ' is-latest' : '');
      col.setAttribute('title', (last
        ? t('sheet.recentLatest')
        : t('sheet.recentAgo', { n: list.length - 1 - j }))
        + ' \u00b7 ' + t('sheet.scorePoint', { score: fmt(list[j]) }));
      var bar = document.createElement('span');
      bar.className = 'rc-bar';
      bar.style.height = pct.toFixed(1) + '%';
      var val = document.createElement('span');
      val.className = 'rc-v';
      val.textContent = fmt(list[j]);
      val.style.bottom = 'calc(' + pct.toFixed(1) + '% + 3px)';
      col.appendChild(bar);
      col.appendChild(val);
      recentChartEl.appendChild(col);
      spoken.push(fmt(list[j]));
    }
    recentChartEl.setAttribute('aria-label',
      t('sheet.recentAria', { n: list.length, list: spoken.join(', ') }));
  }

  /* Lifetime score distribution — how many finished runs landed in each of
     the five bands. The bar height is the band's share of the busiest band,
     the exact count sits above the bar and the band name below it, so the
     shape reads at a glance and colour is never the only cue. */
  var DIST_LABELS = ['~999', '1k~', '3k~', '5k~', '8k+'];
  function distTitles() {
    return [t('sheet.band0'), t('sheet.band1'), t('sheet.band2'), t('sheet.band3'), t('sheet.band4')];
  }

  function renderDist() {
    if (!distChartEl) { return; }
    var bins = distBins(STATS.bins);
    var max = 0;
    var total = 0;
    for (var i = 0; i < bins.length; i++) {
      if (bins[i] > max) { max = bins[i]; }
      total += bins[i];
    }
    var has = total > 0;
    distChartEl.innerHTML = '';
    distChartEl.classList.toggle('is-empty', !has);
    if (distEmptyEl) { distEmptyEl.classList.toggle('hidden', has); }
    if (stDistTotalEl) { stDistTotalEl.textContent = fmt(total); }
    if (!has) {
      distChartEl.removeAttribute('aria-label');
      return;
    }

    var spoken = [];
    for (var j = 0; j < DIST_BINS; j++) {
      var n = bins[j];
      var ratio = max > 0 ? (n / max) : 0;
      var col = document.createElement('div');
      col.className = 'dq' + (n > 0 ? '' : ' is-zero');
      col.setAttribute('title', distTitles()[j] + ' \u00b7 ' + t('sheet.distRuns', { n: fmt(n) }));
      var val = document.createElement('span');
      val.className = 'dq-v';
      val.textContent = n > 0 ? fmt(n) : '0';
      var track = document.createElement('span');
      track.className = 'dq-track';
      var bar = document.createElement('span');
      bar.className = 'dq-bar';
      bar.style.height = (n > 0 ? Math.max(ratio * 100, 8) : 0) + '%';
      track.appendChild(bar);
      var key = document.createElement('span');
      key.className = 'dq-k';
      key.textContent = DIST_LABELS[j];
      col.appendChild(val);
      col.appendChild(track);
      col.appendChild(key);
      distChartEl.appendChild(col);
      spoken.push(distTitles()[j] + ' ' + t('sheet.distRuns', { n: fmt(n) }));
    }
    distChartEl.setAttribute('aria-label',
      t('sheet.distAria', { n: fmt(total), list: spoken.join(', ') }));
  }

  function renderStats() {
    if (!statsSheet) { return; }
    var list = dailyList();
    var streak = currentStreak();
    var days = last7();
    var wk = 0;
    if (stGamesEl) { stGamesEl.textContent = fmt(STATS.games); }
    if (stBestEl) { stBestEl.textContent = fmt(Math.max(S.best, S.score || 0)); }
    if (stChainEl) { stChainEl.textContent = '\u00d7' + (STATS.bestChain || 0); }
    if (stBurstEl) { stBurstEl.textContent = fmt(STATS.bursts || 0); }
    if (stBurstSubEl) {
      stBurstSubEl.textContent = STATS.bestBursts > 0
        ? t('sheet.burstBest', { n: STATS.bestBursts })
        : t('sheet.burstDefault');
    }
    if (stDailyEl) { stDailyEl.textContent = fmt(STATS.dailyClears || 0); }
    renderRecent();
    renderDist();

    if (weekStripEl) {
      weekStripEl.innerHTML = '';
      for (var i = 0; i < days.length; i++) {
        var rec = dailyRecord(list, days[i].key);
        var cleared = !!(rec && rec.clear);
        var miss = !!(rec && !rec.clear);
        if (cleared) { wk++; }
        var li = document.createElement('li');
        li.className = 'wk' + (cleared ? ' is-clear' : (miss ? ' is-miss' : '')) + (days[i].today ? ' is-today' : '');
        li.setAttribute('title', days[i].key + (cleared ? t('sheet.dayClear') : (miss ? t('sheet.dayMiss') : t('sheet.dayNone'))));
        var wd = document.createElement('b');
        wd.textContent = days[i].wd;
        var mk = document.createElement('span');
        mk.className = 'mk';
        mk.textContent = cleared ? '\u2713' : (miss ? '\u00b7' : '');
        li.appendChild(wd);
        li.appendChild(mk);
        weekStripEl.appendChild(li);
      }
    }
    if (stWeekEl) { stWeekEl.textContent = wk + '/7'; }
    if (stStreakEl) {
      stStreakEl.textContent = streak >= 1
        ? t('sheet.streak', { streak: streak })
        : t('sheet.streakNone');
    }
  }

  function openStats() {
    if (!statsSheet) { return; }
    renderStats();
    syncBgmOpt();
    statsSheet.classList.remove('hidden');
    if (window.Sfx) { Sfx.tap(); }
    if (statsClose) { statsClose.focus(); }
  }

  function closeStats() {
    if (!statsSheet || statsSheet.classList.contains('hidden')) { return; }
    statsSheet.classList.add('hidden');
    if (stage && stage.classList.contains('tools-on') && statsBtn) { statsBtn.focus(); }
  }

  /* One line for today's challenge: in a daily run it is this run against the
     target, otherwise it is the record this device already holds. The streak
     is read from the same key the records sheet uses, so the shared text and
     the screen can't disagree. */
  function shareChallengeLine() {
    var target = S.dailyRun ? S.dailyRun.target : dailyTarget(dateKey());
    var cleared = todayCleared();
    var streak = currentStreak();
    var line;
    if (cleared) {
      line = t('share.clear', { target: fmt(target) });
    } else if (S.dailyRun) {
      line = t('share.dailyGap', { target: fmt(target), gap: fmt(Math.max(0, target - S.score)) });
    } else {
      line = t('share.dailyNone', { target: fmt(target) });
    }
    if (cleared && streak >= 2) { line += ' \u00b7 ' + t('share.streak', { streak: streak }); }
    return line;
  }

  function sharePayload() {
    var lines = [];
    /* 1223 — a daily run opens with the dare, which already carries the score */
    if (S.dailyRun) { lines.push(t('share.dareDaily', { score: fmt(S.score) }), t('share.headDaily')); }
    else { lines.push(t('share.head') + ' \u2014 ' + t('share.score', { score: fmt(S.score) })); }
    var bits = [];
    if (S.run && S.run.bestChain >= 2) { bits.push(t('share.combo', { n: S.run.bestChain })); }
    if (S.run && S.run.bursts > 0) { bits.push(t('share.bursts', { n: S.run.bursts })); }
    if (bits.length) { lines.push(bits.join(' \u00b7 ')); }
    /* 1223-13 — the challenge and week lines only belong to a daily run */
    if (S.dailyRun) {
      lines.push(shareChallengeLine());
      lines.push(t('share.week', { week: weekClears(dailyList()) }));
    }
    /* v1.7.7 — the studio signature under the score card, so a shared result
       carries MonoMint anywhere it lands. Still no extra key, no server. */
    lines.push(t('share.sign'));
    /* v1.7.5 — a shared daily run opens the same challenge for the friend who
       taps it; a normal run keeps the plain game URL. Both are built from the
       one LIVE_URL prefix, so a future domain move stays a single replace. */
    lines.push(t('share.play', { url: shareUrl() }));
    return lines.join('\n');
  }

  /* v1.10.0 — on a portal the link is the portal's game page (a ?mode=daily
     would not reach the game frame there), on our own site it is unchanged. */
  function shareUrl() {
    if (P.onPortal) { return P.pageUrl || LIVE_URL; }
    /* v1.13.1 — the score rides along as &t= so the friend sees what to beat */
    return LIVE_URL + (S.dailyRun ? '?mode=daily&t=' : '?t=') + Math.max(0, Math.round(S.score || 0));
  }
  function cardHost() {
    var u = (P.onPortal && P.pageUrl) ? P.pageUrl : LIVE_URL.replace(/apps\/01-orbit-merge\/$/, '');
    var h = u.replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, '');
    return h.length > 46 ? h.slice(0, 45) + '\u2026' : h;   // a long portal path must not reach the brand
  }

  /* ------------------------------------------------------------------ *
   * v1.10.0 — score card: an inline SVG drawn from the finished run in the
   * language on screen (KO or EN), saved or shared as a 1200×630 PNG where
   * the browser can draw one, as the SVG file otherwise. No image file, no
   * network request, nothing stored.
   * ------------------------------------------------------------------ */
  function xml(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function cardSvg() {
    var head = S.dailyRun ? t('card.daily', { day: S.dailyRun.date || dateKey() }) : t('card.normal');
    var big = t('share.score', { score: fmt(S.score) });
    var best = t('card.best', { best: fmt(Math.max(S.best, S.score)) });
    var bits = [];
    if (S.run && S.run.bestChain >= 2) { bits.push(t('share.combo', { n: S.run.bestChain })); }
    if (S.run && S.run.bursts > 0) { bits.push(t('share.bursts', { n: S.run.bursts })); }
    var line = S.dailyRun ? shareChallengeLine() : bits.join(' \u00b7 ');
    var sub = S.dailyRun ? bits.join(' \u00b7 ') : '';
    var cores = '';
    ['#a6f7ff', '#6aa7e8', '#a98ae8', '#e8c46a', '#e86a6a'].forEach(function (c, i) {
      cores += '<circle cx="' + (452 + i * 26) + '" cy="52" r="' + (7 + i) + '" fill="' + c + '"/>';
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 315" width="1200" height="630" role="img" aria-label="' +
      xml(t('share.head') + ' \u00b7 ' + head + ' \u00b7 ' + big) + '">' +
      '<style>text{font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR","Segoe UI",sans-serif}</style>' +
      '<rect width="600" height="315" rx="24" fill="#0b1220"/>' +
      '<rect x="12" y="12" width="576" height="291" rx="16" fill="none" stroke="#ffc93c" stroke-opacity=".45" stroke-width="2"/>' +
      cores +
      '<text x="40" y="58" fill="#ffc93c" font-size="15" font-weight="700" letter-spacing="2">' + xml(t('share.head').toUpperCase()) + '</text>' +
      '<text x="40" y="96" fill="#fbf0d0" font-size="20" font-weight="600">' + xml(head) + '</text>' +
      '<text x="40" y="162" fill="#ffffff" font-size="54" font-weight="800">' + xml(big) + '</text>' +
      '<text x="40" y="200" fill="#ffc93c" font-size="22" font-weight="700">' + xml(best) + '</text>' +
      (line ? '<text x="40" y="234" fill="#e0d2ac" font-size="16">' + xml(line) + '</text>' : '') +
      (sub ? '<text x="40" y="258" fill="#e0d2ac" font-size="16">' + xml(sub) + '</text>' : '') +
      '<text x="40" y="283" fill="#a8996f" font-size="13" font-weight="700">MonoMint</text>' +
      '<text x="560" y="283" fill="#a8996f" font-size="13" text-anchor="end">' + xml(cardHost()) + '</text>' +
      '</svg>';
  }
  /* PNG via canvas where the browser has one; the SVG file otherwise */
  function cardBlob(cb) {
    var svg = cardSvg();
    var svgBlob = new Blob([svg], { type: 'image/svg+xml' });
    var cv = document.createElement('canvas');
    if (!window.Image || typeof cv.toBlob !== 'function') { cb(svgBlob, 'svg'); return; }
    var img = new Image();
    img.onload = function () {
      cv.width = 1200; cv.height = 630;
      var g = cv.getContext('2d');
      if (!g) { cb(svgBlob, 'svg'); return; }
      g.drawImage(img, 0, 0, 1200, 630);
      cv.toBlob(function (b) { cb(b || svgBlob, b ? 'png' : 'svg'); }, 'image/png');
    };
    img.onerror = function () { cb(svgBlob, 'svg'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function cardName(ext) {
    return 'orbit-merge-' + (S.dailyRun ? (S.dailyRun.date || dateKey()) : String(Math.round(S.score))) + '.' + ext;
  }
  function saveCard() {
    if (S.mode !== 'over') { return; }
    cardBlob(function (blob, ext) {
      var a = document.createElement('a');
      var url = URL.createObjectURL(blob);
      a.href = url; a.download = cardName(ext);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast(t('toast.cardSaved'));
      track('share_result', { app_id: APP_ID, mode: trackMode(), method: 'card' });
    });
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  function showShareFallback(text) {
    if (!shareOutEl) { return; }
    shareOutEl.value = text;
    shareOutEl.classList.remove('hidden');
    shareOutEl.focus();
    shareOutEl.select();
  }

  function copyResult(text, okKey) {
    function done(ok) {
      if (ok) {
        toast(t(okKey || 'toast.copied'));
        if (window.Sfx && Sfx.chime) { Sfx.chime(); }
      } else {
        showShareFallback(text);
        toast(t('toast.copyManual'));
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopy(text)); });
    } else {
      done(legacyCopy(text));
    }
  }

  function shareResult() {
    track('share_result', { app_id: APP_ID, mode: trackMode(), method: navigator.share ? 'share' : 'clipboard' });
    var text = sharePayload();
    if (navigator.share) {
      var data = { title: t('share.title', { score: fmt(S.score) }), text: text };
      var go = function (d) {
        var p = null;
        try { p = navigator.share(d); } catch (e) { p = null; }
        if (p && p.then) {
          p.then(function () { toast(t('toast.shared')); }, function (err) {
            if (err && err.name === 'AbortError') { return; }
            copyResult(text);
          });
        } else {
          copyResult(text);
        }
      };
      /* v1.10.0 — the score card goes along where the share sheet takes
         files (most phones); the text alone everywhere else, as before. */
      if (!navigator.canShare || typeof File !== 'function') { go(data); return; }
      cardBlob(function (blob, ext) {
        var file = null;
        try { file = new File([blob], cardName(ext), { type: blob.type }); } catch (e) { file = null; }
        if (file && navigator.canShare({ files: [file] })) { data.files = [file]; }
        go(data);
      });
      return;
    }
    copyResult(text);
  }

  /* ------------------------------------------------------------------ *
   * Buttons
   * ------------------------------------------------------------------ */
  function syncSoundBtn() {
    var on = window.Sfx ? Sfx.isEnabled() : false;
    soundBtn.classList.toggle('is-off', !on);
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', on ? t('a11y.soundOff') : t('a11y.soundOn'));
  }

  /* The music switch lives in the records sheet; it reads the same preference
     audio.js keeps in localStorage ('orbitmerge.bgm', default on). */
  function syncBgmOpt() {
    if (!optBgm) { return; }
    optBgm.checked = (window.Sfx && Sfx.isBgmEnabled) ? !!Sfx.isBgmEnabled() : true;
  }

  function toggleSound() {
    if (!window.Sfx) { return; }
    Sfx.toggle();
    syncSoundBtn();
  }

  soundBtn.addEventListener('click', function (e) {
    toggleSound();
    /* After a mouse or touch click the next Space must drop a core, not flip
       the sound again. Keyboard users (detail 0) keep their focus. */
    if (e.detail > 0) { soundBtn.blur(); }
    if (window.Sfx && Sfx.isEnabled()) { Sfx.tap(); }
  });

  /* The KR/EN button is built by the shared i18n.js, so it is caught here: same
     rule as the sound button, the next Space drops a core. */
  document.addEventListener('click', function (e) {
    var langBtn = e.target && e.target.closest ? e.target.closest('.mm-lang-btn') : null;
    if (langBtn && e.detail > 0) { langBtn.blur(); }
  });

  startBtn.addEventListener('click', function () {
    startGame(false);
  });

  if (dailyBtn) {
    dailyBtn.addEventListener('click', function () {
      startGame(true);
    });
  }

  if (undoBtn) {
    undoBtn.addEventListener('click', function (e) {
      useUndo();
      /* Pointer users keep Space for dropping; keyboard users keep the button. */
      if (e.detail > 0) { undoBtn.blur(); }
    });
  }

  if (restartBtn) {
    restartBtn.addEventListener('click', function (e) {
      armRestart();
      if (e.detail > 0) { restartBtn.blur(); }
    });
  }

  againBtn.addEventListener('click', function () {
    startGame(!!S.dailyRun);
  });

  if (overSwitchBtn) {
    overSwitchBtn.addEventListener('click', function () {
      startGame(!S.dailyRun);
    });
  }

  if (statsBtn) { statsBtn.addEventListener('click', openStats); }
  if (statsClose) { statsClose.addEventListener('click', function () { closeStats(); }); }
  if (statsSheet) {
    statsSheet.addEventListener('click', function (e) {
      if (e.target === statsSheet) { closeStats(); }
    });
  }
  if (shareBtn) { shareBtn.addEventListener('click', shareResult); }
  if (cardBtn) { cardBtn.addEventListener('click', saveCard); }

  /* v1.10.0 — portals ask for no links out to other game sites, so on a
     portal the MonoMint hub links and the other-game banner go away (the
     brand stays as a plain label). The guide link stays. */
  (function portalLinks() {
    document.body.setAttribute('data-portal', P.id);
    if (!P.onPortal) { return; }
    Array.prototype.forEach.call(document.querySelectorAll('[data-offsite]'), function (e) { e.hidden = true; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mm-cross]'), function (e) { e.parentNode.removeChild(e); });
    var brand = document.querySelector('.st-brand');
    if (brand) {
      brand.removeAttribute('href');
      brand.removeAttribute('data-i18n-aria-label');
      brand.removeAttribute('aria-label');
    }
  })();

  /* v1.9.1 — the result panel's copy button. v1.20.0 — one tap puts a
     spoiler-free card (score, combo, clear or play time, one line of banter,
     link) on the clipboard in the visitor's language. It reuses the share flow's
     clipboard path, so a browser without the async clipboard API still gets
     the text box it can copy by hand, and the event matches what the privacy
     page already lists for a copy/share (app id, mode, clipboard). */
  function scoreCopyText() {
    var daily = S.dailyRun;
    var cleared = !!(daily && S.dailyCleared);
    var sec = Math.floor(cleared ? S.clearSec : S.playSec);
    var time = Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60);
    return [
      daily ? t('scoreCopy.daily', { day: daily.date }) : t('share.head'),
      t('share.score', { score: fmt(S.score) }) + ' \u00b7 ' +
        t('share.combo', { n: S.run && S.run.bestChain >= 2 ? S.run.bestChain : 0 }) + ' \u00b7 ' +
        t(cleared ? 'scoreCopy.clearTime' : 'scoreCopy.playTime', { time: time }),
      t(cleared ? 'scoreCopy.quipClear' : (daily ? 'scoreCopy.quipMiss' : 'scoreCopy.quip')),
      shareUrl()
    ].join('\n');
  }
  if (copyScoreBtn) {
    copyScoreBtn.addEventListener('click', function () {
      copyResult(scoreCopyText(), 'toast.scoreCopied');
      track('share_result', { app_id: APP_ID, mode: trackMode(), method: 'clipboard' });
    });
  }

  if (optContrast) {
    optContrast.addEventListener('change', function () {
      A11Y.contrast = !!optContrast.checked;
      saveA11y();
      applyA11y();
      if (window.Sfx) { Sfx.tap(); }
    });
  }
  if (optMotion) {
    optMotion.addEventListener('change', function () {
      A11Y.motion = !!optMotion.checked;
      saveA11y();
      applyA11y();
    });
  }
  if (optBgm) {
    optBgm.addEventListener('change', function () {
      if (!window.Sfx || !Sfx.setBgmEnabled) { return; }
      Sfx.setBgmEnabled(!!optBgm.checked);
      /* A short tick confirms the switch itself; effects stay untouched. */
      if (Sfx.isEnabled()) { Sfx.tap(); }
    });
  }

  /* Pause the rAF clock reference when the tab is hidden, and keep the music
     out of a hidden tab: it stops at once and comes back only if a run is
     still going when the page is shown again. */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (window.Sfx && Sfx.stopBgm) { Sfx.stopBgm(); }
      if (S.mode === 'playing') { keepBest(); setPaused(true, true); }
      return;
    }
    lastTs = 0;
    if (window.Sfx && Sfx.startBgm && S.mode === 'playing' && !S.paused) { Sfx.startBgm(); }
  });

  /* Closing or bfcaching the page: nothing should keep playing. */
  window.addEventListener('pagehide', function () {
    if (S.mode === 'playing') { keepBest(); }
    if (window.Sfx && Sfx.stopBgm) { Sfx.stopBgm(); }
  });

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */
  S.best = loadBest();
  loadStats();
  loadA11y();
  reset();
  S.phase = 0;
  S.current = 1;
  S.queue = [1, 1];
  resize();
  updateHud();
  syncSoundBtn();
  syncBgmOpt();
  applyA11y();
  setTools(true);
  refreshDailySub();
  paintOverSwitch();

  /* A language switch repaints what is on screen — the HUD, the start panel's
     daily line, a finished run's summary and daily line, the records sheet and
     the board label — without restarting the run or touching a stored value. */
  if (I18N) {
    I18N.onChange(function () {
      boardBaseLabel = canvas.getAttribute('aria-label') || boardBaseLabel;
      boardLabelSig = '';
      updateBoardLabel();
      updateHud();
      syncSoundBtn();
      refreshDailySub();
      paintOverSwitch();
      paintSwapLabel();
      if (S.mode === 'over') { paintRunSummary(); paintDailyResult(); }
      if (statsSheet && !statsSheet.classList.contains('hidden')) { renderStats(); }
    });
  }

  /* v1.7.5 — ?mode=daily boot: no start overlay, the daily board is live from
     the first frame. Everything after this (다시 하기, 모드 전환, 아케이드) is
     the untouched v1.7.4 flow, because startGame() is the same entry point the
     start-screen button uses. */
  /* v1.13.1 — a friend's score from a shared link: one line on the start
     screen (and read out), or on the board before the first drop when the
     link opens today's challenge straight away. */
  (function () {
    var el = document.getElementById('dareLine');
    if (!el || !BOOT_DARE) { return; }
    var put = function () { el.textContent = t('start.dare', { score: fmt(BOOT_DARE) }); };
    put(); el.classList.remove('hidden');
    document.addEventListener('monomint:langchange', put);
  })();
  if (BOOT_MODE === 'daily') {
    /* Drop the pre-paint tag in the same tick, so a failure here would fall
       back to the ordinary start screen instead of a blank stage. */
    document.documentElement.removeAttribute('data-boot');
    startGame(true);
    if (BOOT_DARE) { announce(t('start.dare', { score: fmt(BOOT_DARE) })); }
  } else if (document.documentElement.hasAttribute('data-boot')) {
    document.documentElement.removeAttribute('data-boot');
  }

  if (window.ResizeObserver) {
    new ResizeObserver(function () { resize(); }).observe(stage);
  } else {
    window.addEventListener('resize', function () { resize(); });
  }
  window.addEventListener('orientationchange', function () {
    setTimeout(resize, 120);
  });

  /* Read-only snapshot for automated smoke tests. It exposes only what is
     already visible on the board (mode, score, column heights, the in-flight
     core) and has no setter. */
  window.orbitSnapshot = function () {
    var bgmState = (window.Sfx && Sfx.bgmState) ? Sfx.bgmState() : null;
    return {
      version: '1.9.1',
      mode: S.mode,
      score: S.score,
      /* v1.7.5 — which challenge this run is played on (null for a normal
         run), so the ?mode=daily deep link can be checked from outside. */
      daily: S.dailyRun ? { date: S.dailyRun.date, target: S.dailyRun.target } : null,
      /* v1.7.6 — whether this run has crossed its daily target (read-only). */
      dailyCleared: !!S.dailyCleared,
      aim: S.aim,
      preview: (function () {
        var info = landingInfo(S.aim);
        var pv = chainPreview(S.aim);
        return {
          col: S.aim,
          blocked: !!info.blocked,
          row: info.blocked ? -1 : info.row,
          merges: info.merges.slice(),
          links: (function () {
            var lk = info.blocked ? null : mergeLink();
            if (!lk) { return []; }
            return lk.targets.map(function (t) {
              return { dir: t.dir, x: +t.x.toFixed(1), y: +t.y.toFixed(1) };
            }).concat([{ dir: 'from', x: +lk.x.toFixed(1), y: +lk.y.toFixed(1) }]);
          })(),
          chain: pv.chain,
          top: pv.top,
          burst: pv.burst
        };
      })(),
      board: { gx: +G.gx.toFixed(1), gy: +G.gy.toFixed(1), cell: +G.cell.toFixed(2), w: +G.w.toFixed(1), h: +G.h.toFixed(1), dpr: G.dpr },
      heights: S.cols.map(function (col) { return col.length; }),
      fullCols: fullCols(),
      dangerCols: dangerCols(),
      maxFullCols: MAX_FULL_COLS,
      riseIn: S.riseIn,
      risePeriod: risePeriod(),
      levels: S.cols.map(function (col) { return col.map(function (core) { return core.lvl; }); }),
      falling: S.fall ? {
        col: S.fall.col,
        row: S.fall.row,
        dur: S.fall.dur,
        age: Math.round(S.t - S.fall.t0),
        slam: !!S.fall.slam,
        p: +fallProgress(S.fall).toFixed(3)
      } : null,
      multis: S.multis,
      chain: S.chain,
      lastMulti: S.lastMulti ? {
        kind: S.lastMulti.kind,
        neighbours: S.lastMulti.neighbours,
        pts: S.lastMulti.pts,
        lvl: S.lastMulti.lvl,
        age: Math.round(S.t - S.lastMulti.at)
      } : null,
      restartArmed: restartArmed,
      fever: {
        active: S.feverActive,
        gauge: +S.feverGauge.toFixed(3),
        left: Math.max(0, Math.round(S.feverUntil - S.t))
      },
      maxLvl: S.maxLvl,
      /* v1.7.3 — the run the result panel summarises (read-only). */
      run: {
        bestChain: S.run ? S.run.bestChain : 0,
        bursts: S.run ? S.run.bursts : 0,
        drops: S.drops || 0
      },
      bgmEnabled: bgmState ? !!bgmState.enabled : false,
      bgmPlaying: bgmState ? !!bgmState.playing : false,
      bgmFever: bgmState ? !!bgmState.fever : false,
      bgmBpm: bgmState ? bgmState.bpm : 0,
      slamGuardMs: SLAM_GUARD_MS,
      codex: G.codex ? {
        h: G.codex.h,
        y: G.codex.y,
        w: +G.codex.w.toFixed(1),
        d: +G.codex.d.toFixed(2),
        chips: G.codex.chips.map(function (it) {
          return { lvl: it.lvl, burst: !!it.burst, x: +it.x.toFixed(1), y: +it.y.toFixed(1), r: +it.r.toFixed(1) };
        }),
        /* v1.7.1 — the measured strip boxes, so the countdown pill, the ladder
           and the full-column badge can be checked for overlap from outside. */
        strip: {
          rise: { x: STRIP_PAD, w: G.codex.riseW, fs: G.codex.fsR },
          ladder: { x: +G.codex.left.toFixed(1), w: +G.codex.w.toFixed(1) },
          full: { x: +(G.w - STRIP_PAD - G.codex.fullW).toFixed(1), w: G.codex.fullW,
                  r: G.codex.lampR },
          gap: STRIP_GAP
        }
      } : null,
      floats: S.floats.length,
      floatDump: S.floats.map(function (fl) {
        return { text: fl.text, pill: fl.pill, size: fl.size, y: Math.round(fl.y), life: +fl.life.toFixed(2), rise: Math.round(fl.rise), drift: Math.round(fl.drift) };
      }),
      rings: S.rings.length,
      particles: S.particles.length,
      undoLeft: S.undoLeft,
      canUndo: !!S.undo,
      queue: S.queue.slice(),
      current: S.current
    };
  };

  requestAnimationFrame(frame);
})();
