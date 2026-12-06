/*!
 * Orbit Merge — game.js — v1.2.0
 * A drop-and-merge arcade puzzle. 100% original vanilla JavaScript,
 * no libraries, no external assets, no network calls.
 * MIT License — see /LEGAL.md
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Config
   * ------------------------------------------------------------------ */
  var COLS = 5;
  var ROWS = 8;
  var MAX_LEVEL = 6;

  var FALL_MS = 140;
  var POP_MS = 230;
  var LAUNCH_ROWS = 0.95;   // height of the launcher band, in cells
  var PAD_X = 10;
  var PAD_Y = 8;

  var FEVER_MS = 7000;
  var FEVER_PER_MERGE = 0.13;
  var CHAIN_SHOW_MS = 1500;
  var HOLD_CHARGES = 3;         // core holds per run: a bad draw becomes a choice
  var DANGER_ROWS = ROWS - 1;   // a column this tall is one drop from full

  var KEY_BEST = 'orbitmerge.best';
  var KEY_DAILY = 'orbitmerge.daily';      // [{ date, clear }] — most recent first
  var KEY_STREAK = 'orbitmerge.streak';    // { last, count }
  var KEY_STATS = 'orbitmerge.stats';      // { games, bestChain, bursts, bestBursts, dailyClears }
  var KEY_A11Y = 'orbitmerge.a11y';        // { contrast, motion }
  var DAILY_TARGETS = [2600, 2800, 3000, 3200, 3400, 3600];
  var DAILY_KEEP = 21;                     // daily results kept on the device
  var LIVE_URL = 'https://woong0327-debug.github.io/web-arcade/apps/01-orbit-merge/';
  var WEEKDAYS = ['\uc77c', '\uc6d4', '\ud654', '\uc218', '\ubaa9', '\uae08', '\ud1a0'];

  /* Score-anchored difficulty curve: spawn odds for levels 1-4 at each anchor.
     The odds blend linearly between anchors, so the ramp rises smoothly.
     Anchors roughly: opening (0-800), cruise (2-4k), pressure (7k), late (11k+). */
  var CURVE = [
    { at: 0,     w: [0.62, 0.30, 0.08, 0.00] },
    { at: 800,   w: [0.53, 0.31, 0.12, 0.04] },
    { at: 2000,  w: [0.45, 0.31, 0.16, 0.08] },
    { at: 4000,  w: [0.37, 0.30, 0.21, 0.12] },
    { at: 7000,  w: [0.31, 0.28, 0.24, 0.17] },
    { at: 11000, w: [0.26, 0.26, 0.26, 0.22] }
  ];
  /* Rescue bias: when the tallest column is one cell from the top, the mix
     leans back toward small cores so a nearly lost run still has an out. */
  var RESCUE_W = [0.66, 0.30, 0.04, 0.00];
  var RESCUE_MIX = 0.35;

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
  var holdBtn = document.getElementById('holdBtn');
  var holdChip = document.getElementById('holdChip');
  var holdLvEl = document.getElementById('holdLv');
  var holdUsesEl = document.getElementById('holdUses');
  var nx1El = document.getElementById('nx1');
  var nx2El = document.getElementById('nx2');
  var nextLv1El = document.getElementById('nextLv1');
  var nextLv2El = document.getElementById('nextLv2');

  var startScr = document.getElementById('oscr');
  var overScr = document.getElementById('oscrOver');
  var startBtn = document.getElementById('startBtn');
  var dailyBtn = document.getElementById('dailyBtn');
  var dailySubEl = document.getElementById('dailySub');
  var dailyResultEl = document.getElementById('dailyResult');
  var againBtn = document.getElementById('againBtn');
  var finalScoreEl = document.getElementById('finalScore');
  var finalBestEl = document.getElementById('finalBest');
  var newRecordEl = document.getElementById('newRecord');
  var shareBtn = document.getElementById('shareBtn');
  var shareOutEl = document.getElementById('shareOut');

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
  var optContrast = document.getElementById('optContrast');
  var optMotion = document.getElementById('optMotion');
  var optMotionNote = document.getElementById('optMotionNote');
  var toastEl = document.getElementById('toast');

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */
  var S = {
    mode: 'idle',        // idle | playing | over
    cols: [],            // cols[c] = array of cores, index 0 = bottom row
    score: 0,
    best: 0,
    bestStart: 0,        // best when this run began
    newBest: false,      // NEW BEST banner already fired this run
    dailyRun: null,      // { date, target } while a daily challenge is running
    dailyHit: false,     // target reached this run
    run: { bestChain: 0, bursts: 0 },  // totals collected for the current run
    rng: null,           // seeded PRNG for the daily challenge, null = Math.random
    current: 1,
    queue: [1, 1],       // the next two cores; index 0 drops first
    hold: null,          // core parked in the hold slot
    holdLeft: HOLD_CHARGES,
    holdLocked: false,   // the current core was already swapped once
    dangerOn: false,     // ceiling warning already shown on this climb
    aim: 2,
    chain: 0,
    chainAt: -9999,
    feverGauge: 0,
    feverActive: false,
    feverUntil: 0,
    particles: [],
    floats: [],
    rings: [],
    phase: 0,
    lastMerge: null,
    shake: 0,
    flash: 0,
    t: 0
  };

  var G = { w: 0, h: 0, dpr: 1, cell: 40, gx: 0, gy: 0, gridW: 0, gridH: 0, launchY: 0 };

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
  var STATS = { games: 0, bestChain: 0, bursts: 0, bestBursts: 0, dailyClears: 0 };

  function toInt(v) {
    v = parseInt(v, 10);
    return isFinite(v) && v > 0 ? v : 0;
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
      if (n > 0) { saveStats(); }
      return;
    }
    STATS.games = toInt(s.games);
    STATS.bestChain = toInt(s.bestChain);
    STATS.bursts = toInt(s.bursts);
    STATS.bestBursts = toInt(s.bestBursts);
    STATS.dailyClears = toInt(s.dailyClears);
  }

  function saveStats() {
    saveJSON(KEY_STATS, {
      games: STATS.games,
      bestChain: STATS.bestChain,
      bursts: STATS.bursts,
      bestBursts: STATS.bestBursts,
      dailyClears: STATS.dailyClears
    });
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
   * ------------------------------------------------------------------ */
  var A11Y = { contrast: false, motion: false };
  var SYS_REDUCE = false;

  function loadA11y() {
    var a = loadJSON(KEY_A11Y);
    if (a && typeof a === 'object') {
      A11Y.contrast = !!a.contrast;
      A11Y.motion = !!a.motion;
    }
    try {
      if (window.matchMedia) {
        var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        SYS_REDUCE = !!mq.matches;
        if (mq.addEventListener) {
          mq.addEventListener('change', function (ev) {
            SYS_REDUCE = !!ev.matches;
            applyA11y();
          });
        }
      }
    } catch (e) { /* matchMedia unavailable */ }
  }

  function saveA11y() {
    saveJSON(KEY_A11Y, { contrast: A11Y.contrast, motion: A11Y.motion });
  }

  /* True while motion should be kept to a minimum (system setting or toggle). */
  function calm() { return A11Y.motion || SYS_REDUCE; }

  function applyA11y() {
    var b = document.body;
    if (b) {
      b.classList.toggle('a11y-contrast', A11Y.contrast);
      b.classList.toggle('a11y-reduce', calm());
    }
    if (optContrast) { optContrast.checked = A11Y.contrast; }
    if (optMotion) { optMotion.checked = A11Y.motion; optMotion.disabled = SYS_REDUCE; }
    if (optMotionNote) {
      optMotionNote.textContent = SYS_REDUCE
        ? '기기 설정이 이미 모션을 줄입니다'
        : '화면 흔들림과 폭발 효과를 줄입니다';
    }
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
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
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
      out.push({ key: dateKey(d), wd: WEEKDAYS[d.getDay()], today: i === 0 });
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
    var txt = cleared ? '\u2713 \uc624\ub298 \ud074\ub9ac\uc5b4' : '\ubaa9\ud45c ' + fmt(dailyTarget(key));
    if (streak >= 2) { txt += ' \u00b7 ' + streak + '\uc77c \uc5f0\uc18d'; }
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

    var cellW = (G.w - PAD_X * 2) / COLS;
    var cellH = (G.h - PAD_Y * 2) / (ROWS + LAUNCH_ROWS);
    G.cell = Math.max(18, Math.min(cellW, cellH));

    G.gridW = G.cell * COLS;
    G.gridH = G.cell * ROWS;
    var totalH = G.gridH + G.cell * LAUNCH_ROWS;
    G.gx = (G.w - G.gridW) / 2;
    G.gy = (G.h - totalH) / 2 + G.cell * LAUNCH_ROWS;
    G.launchY = G.gy - G.cell * LAUNCH_ROWS * 0.5;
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

  /* Index of the last curve anchor the score has passed. */
  function phaseOf(score) {
    var i = 0;
    while (i + 1 < CURVE.length && score >= CURVE[i + 1].at) { i++; }
    return i;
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
    S.score = 0;
    S.newBest = false;
    S.dailyHit = false;
    bestWrap.classList.remove('is-record');
    scoreEl.classList.remove('is-goal');
    S.chain = 0;
    S.chainAt = -9999;
    S.feverGauge = 0;
    S.feverActive = false;
    S.feverUntil = 0;
    S.particles.length = 0;
    S.floats.length = 0;
    S.rings.length = 0;
    S.phase = 0;
    S.lastMerge = null;
    S.shake = 0;
    S.flash = 0;
    S.aim = Math.floor(COLS / 2);
    S.run = { bestChain: 0, bursts: 0 };
    S.current = rollLevel();
    S.queue = [rollLevel(), rollLevel()];
    S.hold = null;
    S.holdLeft = HOLD_CHARGES;
    S.holdLocked = false;
    S.dangerOn = false;
  }

  function startGame(daily) {
    var key = dateKey();
    S.dailyRun = daily ? { date: key, target: dailyTarget(key) } : null;
    S.rng = daily ? mulberry32(hashSeed('orbit-' + key)) : null;
    if (dailyResultEl) { dailyResultEl.classList.add('hidden'); }
    if (shareOutEl) { shareOutEl.classList.add('hidden'); shareOutEl.value = ''; }
    reset();
    S.mode = 'playing';
    S.bestStart = S.best;
    STATS.games += 1;
    saveStats();
    startScr.classList.add('hidden');
    overScr.classList.add('hidden');
    setTools(false);
    closeStats();
    if (window.Sfx) { Sfx.unlock(); Sfx.start(); }
    updateHud();
    S.flash = calm() ? 0 : 0.25;
  }

  /* The records button only exists on the start and game-over screens, so the
     board stays clean while a run is in progress. */
  function setTools(on) {
    if (!stage) { return; }
    stage.classList.toggle('tools-on', !!on);
  }

  function gameOver() {
    if (S.mode !== 'playing') { return; }
    S.mode = 'over';
    var isRecord = S.score > S.best;
    if (isRecord) { S.best = S.score; saveBest(S.best); }
    finalScoreEl.textContent = fmt(S.score);
    finalBestEl.textContent = fmt(S.best);
    newRecordEl.classList.toggle('hidden', !isRecord);
    commitRunStats();
    if (S.dailyRun) { finishDaily(); }
    else if (dailyResultEl) { dailyResultEl.classList.add('hidden'); }
    overScr.classList.remove('hidden');
    setTools(true);
    if (shareOutEl) { shareOutEl.classList.add('hidden'); shareOutEl.value = ''; }
    /* Guard against the last fast tap landing on "다시 하기" and skipping the score. */
    overScr.style.pointerEvents = 'none';
    setTimeout(function () { overScr.style.pointerEvents = ''; }, 700);
    updateHud();
    if (window.Sfx) { Sfx.over(); }
    S.shake = calm() ? 0 : 8;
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
      var st = loadJSON(KEY_STREAK) || { last: '', count: 0 };
      if (st.last === run.date) { streak = Math.max(1, st.count || 0); }
      else if (st.last === yesterdayKey()) { streak = (st.count || 0) + 1; }
      else { streak = 1; }
      saveJSON(KEY_STREAK, { last: run.date, count: streak });
    }

    if (!dailyResultEl) { return; }
    var msg;
    if (cleared) {
      msg = '\uc624\ub298\uc758 \ucc4c\ub9b0\uc9c0 \ud074\ub9ac\uc5b4';
      if (streak >= 2) { msg += ' \u00b7 ' + streak + '\uc77c \uc5f0\uc18d'; }
      msg += ' \u00b7 \uc774\ubc88 \uc8fc ' + week + '/7';
    } else {
      msg = '\ubaa9\ud45c ' + fmt(run.target) + ' \u00b7 ' + fmt(Math.max(0, run.target - S.score)) + '\uc810 \ubd80\uc871';
    }
    dailyResultEl.textContent = msg;
    dailyResultEl.classList.toggle('is-clear', cleared);
    dailyResultEl.classList.remove('hidden');
    refreshDailySub();
  }

  function updateHud() {
    scoreEl.textContent = fmt(S.score);
    if (scoreLabelEl) {
      scoreLabelEl.textContent = S.dailyRun ? 'SCORE / ' + fmt(S.dailyRun.target) : 'SCORE';
    }
    scoreEl.classList.toggle('is-goal', !!(S.dailyRun && S.score >= S.dailyRun.target));
    bestEl.textContent = fmt(Math.max(S.best, S.score));
    chainEl.textContent = 'CHAIN \u00d7' + (S.chain >= 2 ? Math.min(S.chain, 9) : 0);
    chainEl.classList.toggle('is-on', S.chain >= 2);
    feverEl.style.width = Math.round(S.feverGauge * 100) + '%';
    feverEl.classList.toggle('is-full', S.feverActive);
    updateTray();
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
    if (holdLvEl) { holdLvEl.textContent = S.hold ? String(S.hold) : '\u2013'; }
    paintChip(holdChip, S.hold, !S.hold);
    if (holdUsesEl) { holdUsesEl.textContent = S.holdLeft + '\ud68c'; }
    if (holdBtn) {
      var playing = S.mode === 'playing';
      var locked = playing && S.holdLocked;
      var out = S.holdLeft <= 0;
      holdBtn.disabled = !playing || out || locked;
      holdBtn.classList.toggle('is-locked', locked && !out);
      var label = '\ucf54\uc5b4 \ubcf4\ub958';
      if (out) { label += ' \u2014 \ub0a8\uc740 \ud69f\uc218 \uc5c6\uc74c'; }
      else if (locked) { label += ' \u2014 \uc774\ubc88 \ucf54\uc5b4\ub294 \uc774\ubbf8 \ubcf4\ub958\ud588\uc2b5\ub2c8\ub2e4'; }
      else if (playing) { label += ' \u2014 ' + S.holdLeft + '\ud68c \ub0a8\uc74c'; }
      holdBtn.setAttribute('aria-label', label);
    }
  }

  function startFever() {
    S.feverActive = true;
    S.feverUntil = S.t + FEVER_MS;
    S.feverGauge = 1;
    feverEl.classList.add('is-full');
    addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.42, 'FEVER', '#ffe08a', 26, true);
    S.flash = 0.4;
    if (window.Sfx) { Sfx.fever(); }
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

    var mult = Math.min(chain, 5) * (S.feverActive ? 2 : 1);

    if (lvl >= MAX_LEVEL) {
      if (S.run) { S.run.bursts += 1; }
      var bonus = 600 * mult;
      S.score += bonus;
      S.lastMerge = { x: tx, y: ty };
      addFloat(tx, ty, '+' + fmt(bonus), '#ffe9a8', 22);
      addRing(tx, ty, '#ffe9a8', G.cell * 2.1, 3.2);
      burst(tx, ty, LEVELS[MAX_LEVEL].g, 42);
      S.shake = Math.max(S.shake, 13);
      S.flash = 0.55;
      if (window.Sfx) { Sfx.burst(); }
      return bonus;
    }

    var newLvl = lvl + 1;
    var target = S.cols[t.c];
    var at = Math.min(t.i, target.length);
    target.splice(at, 0, { lvl: newLvl, t0: S.t, fromRow: null, pop: true });

    var pts = Math.round(10 * Math.pow(1.55, lvl - 1)) * mult;
    S.score += pts;
    S.lastMerge = { x: colX(t.c), y: rowY(at) };
    addFloat(colX(t.c), rowY(at), '+' + fmt(pts), LEVELS[newLvl].a, 16 + lvl);
    addRing(colX(t.c), rowY(at), LEVELS[newLvl].g, G.cell * (0.95 + lvl * 0.09), 1.4 + newLvl * 0.3);
    burst(colX(t.c), rowY(at), LEVELS[newLvl].g, 10 + lvl * 3);
    S.shake = Math.max(S.shake, 1.5 + lvl);
    if (window.Sfx) { Sfx.merge(lvl, chain); }
    return pts;
  }

  function resolveDrop() {
    var chain = 0;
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
        if (chain >= 3 && S.lastMerge) {
          var step = Math.min(chain, 9);
          addFloat(S.lastMerge.x, S.lastMerge.y - G.cell * 0.64, '\u00d7' + step + ' COMBO', '#9be8ff', 14 + step * 1.4, true);
          addRing(S.lastMerge.x, S.lastMerge.y, '#9be8ff', G.cell * (2.0 + step * 0.12), 2.2);
          S.shake = Math.max(S.shake, 2 + step * 0.8);
        }
      }
    }
    return chain;
  }

  function drop() {
    if (S.mode !== 'playing') { return; }
    var c = S.aim;
    if (S.cols[c].length >= ROWS) {
      S.shake = Math.max(S.shake, 6);
      addFloat(colX(c), G.gy + G.cell * 0.7, 'FULL', '#ff6b7a', 15);
      if (window.Sfx) { Sfx.blocked(); }
      return;
    }

    S.cols[c].push({ lvl: S.current, t0: S.t, fromRow: -1.15, pop: false });
    S.holdLocked = false;
    if (window.Sfx) { Sfx.drop(); }

    resolveDrop();

    /* A new difficulty phase is worth feeling: name it on the board. */
    var ph = phaseOf(S.score);
    if (ph > S.phase) {
      S.phase = ph;
      addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.34, 'PHASE ' + (ph + 1), '#a9c0ff', 22, true);
      S.flash = Math.max(S.flash, 0.3);
      if (window.Sfx) { Sfx.phase(); }
    }

    S.current = S.queue.shift();
    S.queue.push(rollLevel());

    var full = true;
    for (var i = 0; i < COLS; i++) {
      if (S.cols[i].length < ROWS) { full = false; break; }
    }
    updateHud();
    if (full) { gameOver(); }
  }

  /* Park the falling core in the hold slot, or take the parked one back.
     A run gets HOLD_CHARGES swaps and one core cannot be swapped twice in a
     row — the same once-per-piece rule Tetris uses, so an unwanted draw is
     deferred by a decision instead of rerolled for free. */
  function useHold() {
    if (S.mode !== 'playing') { return; }
    if (S.holdLeft <= 0 || S.holdLocked) {
      if (window.Sfx) { Sfx.blocked(); }
      return;
    }
    var outgoing = S.current;
    if (S.hold == null) {
      S.hold = outgoing;
      S.current = S.queue.shift();
      S.queue.push(rollLevel());
    } else {
      S.current = S.hold;
      S.hold = outgoing;
    }
    S.holdLeft -= 1;
    S.holdLocked = true;
    AIM_FB.sig = '';
    addFloat(colX(S.aim), G.launchY - G.cell * 0.08, 'HOLD', '#9be8ff', 14, true);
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
    if (h >= ROWS) { return 2; }
    if (h >= DANGER_ROWS) { return 1; }
    return 0;
  }

  /* A red ceiling band over columns that are about to top out, so the space a
     loss would take is readable before it is gone. The band pulses, and a
     '!' marks the cell the next core would fill, so the warning is never
     carried by colour alone. */
  function drawDanger() {
    if (S.mode !== 'playing') { return; }
    var pulse = calm() ? 0.6 : 0.5 + 0.5 * Math.sin(S.t / 180);
    for (var c = 0; c < COLS; c++) {
      var d = columnDanger(c);
      if (!d) { continue; }
      var full = d === 2;
      var x = G.gx + c * G.cell;
      var a = full ? 0.46 + pulse * 0.3 : 0.22 + pulse * 0.24;

      var glow = ctx.createLinearGradient(0, G.gy, 0, G.gy + G.cell * 1.7);
      glow.addColorStop(0, 'rgba(255,74,100,' + (a * 0.6) + ')');
      glow.addColorStop(1, 'rgba(255,74,100,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x + G.cell * 0.05, G.gy, G.cell * 0.9, G.cell * 1.7);

      rr(x + G.cell * 0.07, G.gy + G.cell * 0.07, G.cell * 0.86, G.cell * 0.86, G.cell * 0.2);
      ctx.save();
      ctx.setLineDash([G.cell * 0.12, G.cell * 0.1]);
      ctx.strokeStyle = 'rgba(255,96,120,' + (0.4 + pulse * 0.4) + ')';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = 'rgba(255,88,112,' + a + ')';
      ctx.fillRect(x + G.cell * 0.17, G.gy + 1.5, G.cell * 0.66, Math.max(2, G.cell * 0.06));

      /* Aim already shows its own ghost in that cell. */
      if (!full && c !== S.aim) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,196,206,' + (0.7 + pulse * 0.3) + ')';
        ctx.font = '800 ' + Math.round(G.cell * 0.32) + 'px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', x + G.cell / 2, G.gy + G.cell * 0.52);
        ctx.restore();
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
    if (row >= ROWS) { return { blocked: true, row: ROWS - 1, merges: [] }; }
    var merges = [];
    if (row > 0 && col[row - 1] && col[row - 1].lvl === S.current) { merges.push('below'); }
    var left = S.cols[c - 1];
    if (left && left[row] && left[row].lvl === S.current) { merges.push('left'); }
    var right = S.cols[c + 1];
    if (right && right[row] && right[row].lvl === S.current) { merges.push('right'); }
    return { blocked: false, row: row, merges: merges };
  }

  function vibrate(ms) {
    try {
      if (navigator.vibrate) { navigator.vibrate(ms); }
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
    addFloat(cx, cy, 'NEW BEST!', '#ffe08a', 24, true);
    addRing(cx, cy, '#ffe08a', G.cell * 1.9, 2.2);
    burst(cx, cy + G.cell * 0.35, '#ffe08a', 26);
    burst(cx - G.cell * 0.9, cy + G.cell * 0.7, '#fff3c4', 10);
    burst(cx + G.cell * 0.9, cy + G.cell * 0.7, '#fff3c4', 10);
    S.flash = Math.max(S.flash, 0.3);
    S.shake = Math.max(S.shake, 3);
    if (window.Sfx) { Sfx.newBest(); }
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
        size: rand(1.2, 3.4),
        color: color
      });
    }
  }

  function addFloat(x, y, text, color, size, pill) {
    S.floats.push({ x: x, y: y, text: text, color: color, size: size || 15, life: 1.0, max: 1.0, pill: !!pill });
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
    S.shake = Math.max(0, S.shake - dt * 26);
    S.flash = Math.max(0, S.flash - dt * 2.2);

    if (S.mode === 'playing') {
      aimFeedback();
      var topNow = tallest();
      if (topNow >= DANGER_ROWS) {
        if (!S.dangerOn) {
          S.dangerOn = true;
          addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.16, 'DANGER \u00b7 \ucc9c\uc7a5 \uadfc\uc811', '#ff8b98', 17, true);
          vibrate(18);
          if (window.Sfx && Sfx.warn) { Sfx.warn(); }
        }
      } else if (topNow <= ROWS - 3) {
        S.dangerOn = false;
      }
      if (S.bestStart > 0 && !S.newBest && S.score > S.bestStart) {
        S.newBest = true;
        onNewBest();
      }
      if (S.dailyRun && !S.dailyHit && S.score >= S.dailyRun.target) {
        S.dailyHit = true;
        addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.2, '\ubaa9\ud45c \ub2ec\uc131!', '#ffe08a', 20, true);
        addRing(G.gx + G.gridW / 2, G.gy + G.gridH * 0.2, '#ffe08a', G.cell * 2.4, 2.2);
        if (window.Sfx) { Sfx.goal(); }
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
      }
    }

    if (S.chain >= 2 && S.t - S.chainAt > CHAIN_SHOW_MS) {
      chainEl.classList.remove('is-on');
    }
  }

  /* ------------------------------------------------------------------ *
   * Render
   * ------------------------------------------------------------------ */
  function drawBackdrop() {
    var calmMode = calm();
    var bg = ctx.createRadialGradient(G.w / 2, G.h * 0.32, 8, G.w / 2, G.h * 0.58, Math.max(G.w, G.h) * 0.9);
    if (S.feverActive) {
      bg.addColorStop(0, '#2c1150');
      bg.addColorStop(0.55, '#0d0a1e');
      bg.addColorStop(1, '#04060e');
    } else {
      bg.addColorStop(0, '#0e1c37');
      bg.addColorStop(0.55, '#070c18');
      bg.addColorStop(1, '#04060e');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, G.w, G.h);

    ctx.save();
    ctx.translate(G.w / 2, G.gy + G.gridH * 0.5);
    var spin = calmMode ? 0 : S.t / 24000;
    for (var k = 0; k < 3; k++) {
      var dir = (k % 2) ? -1 : 1;
      var r = G.cell * (2.3 + k * 1.7);
      var start = spin * dir + k * 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, start + 1.9);
      ctx.strokeStyle = 'rgba(92,182,255,' + (0.055 - k * 0.012) + ')';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrid() {
    var radius = G.cell * 0.2;
    for (var row = 0; row < ROWS; row++) {
      for (var c = 0; c < COLS; c++) {
        var x = G.gx + c * G.cell + G.cell * 0.07;
        var y = G.gy + row * G.cell + G.cell * 0.07;
        var s = G.cell * 0.86;
        rr(x, y, s, s, radius);
        ctx.fillStyle = 'rgba(255,255,255,.022)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.05)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    rr(G.gx, G.gy, G.gridW, G.gridH, G.cell * 0.12);
    ctx.strokeStyle = 'rgba(120,200,255,.12)';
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

    rr(x + 1.5, G.gy, G.cell - 3, G.gridH, G.cell * 0.16);
    ctx.fillStyle = full
      ? 'rgba(255,90,110,.10)'
      : 'rgba(90,220,255,' + (S.feverActive ? 0.10 : 0.055) + ')';
    ctx.fill();

    ctx.save();
    ctx.setLineDash([4, 7]);
    ctx.lineDashOffset = calm() ? 0 : -(S.t / 55) % 11;
    ctx.beginPath();
    ctx.moveTo(x + G.cell / 2, G.launchY + G.cell * 0.34);
    ctx.lineTo(x + G.cell / 2, G.gy + G.gridH);
    ctx.strokeStyle = full ? 'rgba(255,110,130,.45)' : 'rgba(120,230,255,.33)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    if (full) { return; }

    /* Landing preview: tinted cell, spinning landing ring and a ghost of the
       held core exactly where it will stop. */
    var cx = colX(c);
    var cy = rowY(info.row);
    var calmMode = calm();
    var pulse = calmMode ? 0.5 : 0.5 + 0.5 * Math.sin(S.t / 260);
    var gold = 'rgba(255,224,138,';
    var cellX = x + G.cell * 0.07;
    var cellY = G.gy + (ROWS - 1 - info.row) * G.cell + G.cell * 0.07;
    var cs = G.cell * 0.86;
    rr(cellX, cellY, cs, cs, G.cell * 0.2);
    ctx.fillStyle = merge ? gold + (0.10 + pulse * 0.05) + ')' : 'rgba(120,230,255,.045)';
    ctx.fill();
    ctx.strokeStyle = merge ? gold + (0.36 + pulse * 0.22) + ')' : 'rgba(150,235,255,.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(calmMode ? 0.4 : S.t / 1100);
    ctx.setLineDash([G.cell * 0.1, G.cell * 0.13]);
    ctx.beginPath();
    ctx.arc(0, 0, G.cell * 0.44, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(170,240,255,' + (0.34 + pulse * 0.2) + ')';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    drawCore(cx, cy, G.cell * 0.37, S.current, merge ? 0.34 : 0.24, 0);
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
      var my = rowY(info.row);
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

  function drawCore(cx, cy, r, level, alpha, boost) {
    var L = LEVELS[level] || LEVELS[1];
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;

    ctx.shadowColor = L.g;
    ctx.shadowBlur = (9 + level * 2.2) * (1 + (boost || 0));

    var sides = 3 + level;
    var rot = -Math.PI / 2 + level * 0.2;
    ctx.beginPath();
    for (var k = 0; k < sides; k++) {
      var a = rot + (k * Math.PI * 2) / sides;
      var px = cx + Math.cos(a) * r;
      var py = cy + Math.sin(a) * r;
      if (k === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
    }
    ctx.closePath();

    var grd = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grd.addColorStop(0, L.a);
    grd.addColorStop(1, L.b);
    ctx.fillStyle = grd;
    ctx.fill();

    /* Colour-blind contrast: thicker white outline, white-outlined number and
       a row of dots repeating the level so hue is never the only cue. */
    var hi = A11Y.contrast;
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, r * (hi ? 0.12 : 0.07));
    ctx.strokeStyle = hi ? 'rgba(255,255,255,.94)' : 'rgba(255,255,255,.6)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
    ctx.strokeStyle = hi ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.22)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.stroke();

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
        var age = S.t - core.t0;

        if (core.fromRow != null && age < FALL_MS) {
          var k = easeOut(clamp(age / FALL_MS, 0, 1));
          var from = rowY(core.fromRow);
          y = from + (y - from) * k;
          scale = 0.88 + 0.12 * k;
        } else if (core.pop && age < POP_MS) {
          scale = 0.55 + 0.45 * easeOutBack(clamp(age / POP_MS, 0, 1));
        }

        drawCore(colX(c), y, G.cell * 0.38 * scale, core.lvl, 1, S.feverActive ? 0.5 : 0);
      }
    }
  }

  function drawLauncher() {
    if (S.mode !== 'playing') { return; }
    var x = colX(S.aim);
    var bob = calm() ? 0 : Math.sin(S.t / 380) * G.cell * 0.02;
    var full = S.cols[S.aim] && S.cols[S.aim].length >= ROWS;

    ctx.beginPath();
    ctx.arc(x, G.launchY, G.cell * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = full ? 'rgba(255,110,130,.10)' : 'rgba(120,230,255,.07)';
    ctx.fill();

    drawCore(x, G.launchY + bob, G.cell * 0.36, S.current, 1, S.feverActive ? 0.7 : 0);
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
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.lineWidth = g.width * (1 - k * 0.55);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < S.particles.length; i++) {
      p = S.particles[i];
      k = Math.max(0, p.life / p.max);
      ctx.globalAlpha = k * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < S.floats.length; i++) {
      f = S.floats[i];
      k = Math.max(0, f.life / f.max);
      ctx.globalAlpha = k;
      ctx.fillStyle = f.color;
      ctx.font = '800 ' + Math.round(f.size) + 'px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var tw = ctx.measureText(f.text).width;
      var fx = clamp(f.x, tw / 2 + 6, G.w - tw / 2 - 6);
      var fy = calm() ? f.y : f.y - (1 - k) * 28;
      if (f.pill) {
        var ph2 = f.size * 0.62;
        rr(fx - tw / 2 - 8, fy - ph2 / 2, tw + 16, ph2, ph2 / 2);
        ctx.globalAlpha = k * 0.62;
        ctx.fillStyle = 'rgba(4,6,14,.92)';
        ctx.fill();
        ctx.globalAlpha = k;
        ctx.fillStyle = f.color;
      }
      ctx.fillText(f.text, fx, fy);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, G.w, G.h);
    drawBackdrop();

    var calmMode = calm();
    ctx.save();
    if (S.shake > 0.05 && !calmMode) {
      ctx.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake));
    }
    drawGrid();
    drawDanger();
    drawAim();
    drawCores();
    drawMergeHint();
    drawLauncher();
    drawFx();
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
  function frame(ts) {
    if (!lastTs) { lastTs = ts; }
    var dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    S.t = ts;

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ *
   * Input
   * ------------------------------------------------------------------ */
  var pointerDown = false;

  function laneFromClientX(clientX) {
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left;
    return clamp(Math.floor((x - G.gx) / G.cell), 0, COLS - 1);
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (window.Sfx) { Sfx.unlock(); }
    if (holdBtn && document.activeElement === holdBtn) { holdBtn.blur(); }
    if (S.mode !== 'playing') { return; }
    pointerDown = true;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    S.aim = laneFromClientX(e.clientX);
    if (window.Sfx) { Sfx.tap(); }
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointermove', function (e) {
    if (!pointerDown || S.mode !== 'playing') { return; }
    var lane = laneFromClientX(e.clientX);
    if (lane !== S.aim) { S.aim = lane; }
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointerup', function (e) {
    if (!pointerDown) { return; }
    pointerDown = false;
    if (S.mode !== 'playing') { return; }
    S.aim = laneFromClientX(e.clientX);
    drop();
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointercancel', function () { pointerDown = false; });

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
    /* A focused button turns Space/Enter into its own click, so let the button
       have the key instead of dropping a core as well. */
    if ((k === ' ' || k === 'Enter') && e.target && e.target.tagName === 'BUTTON') { return; }
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      S.aim = clamp(S.aim - 1, 0, COLS - 1);
      e.preventDefault();
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      S.aim = clamp(S.aim + 1, 0, COLS - 1);
      e.preventDefault();
    } else if (k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'ArrowDown' || k === 's' || k === 'S') {
      if (S.mode === 'playing') { drop(); e.preventDefault(); }
    } else if (k === 'm' || k === 'M') {
      toggleSound();
      e.preventDefault();
    } else if (k === 'h' || k === 'H') {
      useHold();
      e.preventDefault();
    } else if (k === 'r' || k === 'R') {
      if (S.mode !== 'idle') { startGame(!!S.dailyRun); }
      e.preventDefault();
    }
  });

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
        ? ('\ud55c \ud310 \ucd5c\ub2e4 ' + STATS.bestBursts + '\ud68c')
        : '6+6 \ud3ed\ubc1c';
    }
    if (stDailyEl) { stDailyEl.textContent = fmt(STATS.dailyClears || 0); }

    if (weekStripEl) {
      weekStripEl.innerHTML = '';
      for (var i = 0; i < days.length; i++) {
        var rec = dailyRecord(list, days[i].key);
        var cleared = !!(rec && rec.clear);
        var miss = !!(rec && !rec.clear);
        if (cleared) { wk++; }
        var li = document.createElement('li');
        li.className = 'wk' + (cleared ? ' is-clear' : (miss ? ' is-miss' : '')) + (days[i].today ? ' is-today' : '');
        li.setAttribute('title', days[i].key + (cleared ? ' \u00b7 \ud074\ub9ac\uc5b4' : (miss ? ' \u00b7 \ubbf8\ub2ec' : ' \u00b7 \uae30\ub85d \uc5c6\uc74c')));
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
        ? ('\uc5f0\uc18d ' + streak + '\uc77c\uc9f8')
        : '\uc5f0\uc18d \uae30\ub85d \uc5c6\uc74c';
    }
  }

  function openStats() {
    if (!statsSheet) { return; }
    renderStats();
    statsSheet.classList.remove('hidden');
    if (window.Sfx) { Sfx.tap(); }
    if (statsClose) { statsClose.focus(); }
  }

  function closeStats() {
    if (!statsSheet || statsSheet.classList.contains('hidden')) { return; }
    statsSheet.classList.add('hidden');
    if (stage && stage.classList.contains('tools-on') && statsBtn) { statsBtn.focus(); }
  }

  function sharePayload() {
    var lines = [];
    lines.push((S.dailyRun ? 'Orbit Merge \u00b7 \uc77c\uc77c \ucc4c\ub9b0\uc9c0' : 'Orbit Merge') + ' \u2014 ' + fmt(S.score) + '\uc810');
    var bits = [];
    if (S.run && S.run.bestChain >= 2) { bits.push('\ucd5c\uace0 \ucf64\ubcf4 \u00d7' + S.run.bestChain); }
    if (S.run && S.run.bursts > 0) { bits.push('\ucf54\uc5b4 \ud3ed\ubc1c ' + S.run.bursts + '\ud68c'); }
    if (bits.length) { lines.push(bits.join(' \u00b7 ')); }
    if (S.dailyRun) {
      lines.push(S.score >= S.dailyRun.target
        ? ('\u2713 \uc624\ub298\uc758 \ucc4c\ub9b0\uc9c0 \ud074\ub9ac\uc5b4 (\ubaa9\ud45c ' + fmt(S.dailyRun.target) + ')')
        : ('\uc624\ub298\uc758 \ucc4c\ub9b0\uc9c0 \ubaa9\ud45c ' + fmt(S.dailyRun.target) + ' \u00b7 ' + fmt(Math.max(0, S.dailyRun.target - S.score)) + '\uc810 \ubd80\uc871'));
    }
    lines.push(LIVE_URL);
    return lines.join('\n');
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

  function copyResult(text) {
    function done(ok) {
      if (ok) {
        toast('\uacb0\uacfc\ub97c \ubcf5\uc0ac\ud588\uc5b4\uc694');
        if (window.Sfx && Sfx.chime) { Sfx.chime(); }
      } else {
        showShareFallback(text);
        toast('\uc544\ub798 \uae00\uc744 \uae38\uac8c \ub20c\ub7ec \ubcf5\uc0ac\ud574 \uc8fc\uc138\uc694');
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopy(text)); });
    } else {
      done(legacyCopy(text));
    }
  }

  function shareResult() {
    var text = sharePayload();
    if (navigator.share) {
      var p = null;
      try {
        p = navigator.share({ title: 'Orbit Merge \u2014 ' + fmt(S.score) + '\uc810', text: text });
      } catch (e) { p = null; }
      if (p && p.then) {
        p.then(function () { toast('\uacf5\uc720 \ucc3d\uc744 \uc5f4\uc5c8\uc5b4\uc694'); }, function (err) {
          if (err && err.name === 'AbortError') { return; }
          copyResult(text);
        });
      } else {
        copyResult(text);
      }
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
    soundBtn.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기');
  }

  function toggleSound() {
    if (!window.Sfx) { return; }
    Sfx.toggle();
    syncSoundBtn();
  }

  soundBtn.addEventListener('click', function () {
    toggleSound();
    if (window.Sfx && Sfx.isEnabled()) { Sfx.tap(); }
  });

  startBtn.addEventListener('click', function () {
    startGame(false);
  });

  if (dailyBtn) {
    dailyBtn.addEventListener('click', function () {
      startGame(true);
    });
  }

  if (holdBtn) {
    holdBtn.addEventListener('click', function (e) {
      useHold();
      /* Pointer users keep Space for dropping; keyboard users keep the button. */
      if (e.detail > 0) { holdBtn.blur(); }
    });
  }

  againBtn.addEventListener('click', function () {
    startGame(!!S.dailyRun);
  });

  if (statsBtn) { statsBtn.addEventListener('click', openStats); }
  if (statsClose) { statsClose.addEventListener('click', function () { closeStats(); }); }
  if (statsSheet) {
    statsSheet.addEventListener('click', function (e) {
      if (e.target === statsSheet) { closeStats(); }
    });
  }
  if (shareBtn) { shareBtn.addEventListener('click', shareResult); }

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

  /* Pause the rAF clock reference when the tab is hidden. */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { lastTs = 0; }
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
  applyA11y();
  setTools(true);
  refreshDailySub();

  if (window.ResizeObserver) {
    new ResizeObserver(function () { resize(); }).observe(stage);
  } else {
    window.addEventListener('resize', function () { resize(); });
  }
  window.addEventListener('orientationchange', function () {
    setTimeout(resize, 120);
  });

  requestAnimationFrame(frame);
})();
