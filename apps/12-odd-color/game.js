/* MonoMint · NO.12 너만 다름 — Game logic (v2.0.0)
   100% vanilla JS, 0 dependencies, localStorage only.
   Loop: idle → count (3·2·1) → play (60 s) → over.

   Each board is an n×n grid (2×2 up to 7×7) of little faces with exactly one
   that differs. Every level takes the next wave kind: colour, shape, tilt,
   face, then decoy (identical tiles wiggle to mislead). A wrong tile costs
   3 seconds, every 10 found give 3 back, and after 10 seconds on one board
   the odd tile starts to pulse. 5 correct in a row turns on FEVER
   (+0.5 s per find) until a wrong tap. Score = tiles found.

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

  var Sfx = window.OddColorAudio || null;
  var STORE = 'monomint.oddcolor.v1';
  var APP = '12-odd-color';

  /* ---------- tuning ---------- */
  var LIMIT = 60000;           // one round (ms)
  var COUNT_MS = 3000;         // 3·2·1 before the clock starts
  var WRONG_COST = 3000;       // a wrong tile takes this off the clock
  var BONUS_EVERY = 10;        // every this many found…
  var BONUS = 3000;            // …gives this back
  var HINT_MS = 10000;         // after this long on one board the odd tile pulses
  var HURRY_MS = 5000;         // the last seconds tick
  var GUARD_MS = 140;          // taps this soon after a new board are a carried-over double tap
  var AGAIN_MS = 450;          // the result card ignores presses this soon after time up
  var MAX_N = 7;               // the biggest grid
  var GAP0 = 22;               // lightness gap (percentage points) on level 1
  var GAP_DECAY = 0.88;        // each level keeps this share of the gap
  var GAP_MIN = 2;             // the gap never gets smaller than this
  var FEVER_AT = 5;            // this many correct taps in a row turns on FEVER
  var FEVER_BONUS = 500;       // every find while FEVER lasts gives this much time back
  var WRONG_MS = 380;          // the red stage flash after a wrong tile
  var BURST_MS = 1000;         // the live NEW BEST stamp stays this long

  /* grid side for a level: 2, 3, 3, 4, 4, … 8 */
  function sizeFor(level) { return Math.min(MAX_N, 2 + Math.floor(level / 2)); }
  /* lightness gap for a level */
  function gapFor(level) { return Math.max(GAP_MIN, GAP0 * Math.pow(GAP_DECAY, level - 1)); }

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var stage = $('stage');
  var ovStart = $('ovStart');
  var startBtn = $('startBtn');
  var countEl = $('countdown');
  var timeVal = $('timeVal');
  var timeBar = $('timeBar');
  var scoreNow = $('scoreNow');
  var levelVal = $('levelVal');
  var diffVal = $('diffVal');
  var comboChip = $('comboChip');
  var board = $('board');
  var fxEl = $('fx');
  var recordBurst = $('recordBurst');
  var feedEl = $('feed');
  var vsBanner = $('vsBanner');
  var resultPanel = $('resultPanel');
  var resultScore = $('resultScore');
  var resultGrade = $('resultGrade');
  var gradeRank = $('gradeRank');
  var resultBest = $('resultBest');
  var resultFinest = $('resultFinest');
  var resultReveal = $('resultReveal');
  var resultVs = $('resultVs');
  var statLevel = $('statLevel');
  var statCombo = $('statCombo');
  var statFinest = $('statFinest');
  var newBestBadge = $('newBestBadge');
  var againBtn = $('againBtn');
  var shareBtn = $('shareBtn');
  var bestVal = $('bestVal');
  var playsVal = $('playsVal');
  var totalVal = $('totalVal');
  var bestComboVal = $('bestComboVal');
  var soundBtn = $('soundBtn');
  var confettiEl = $('confetti');
  var liveText = $('liveText');

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* old browser */ }
  var wrongTimer = 0;
  var burstTimer = 0;

  /* ---------- state ---------- */
  var S = {
    state: 'idle',          // idle | count | play | over
    countLeft: 0,
    left: LIMIT,
    level: 1,
    score: 0,
    mistakes: 0,
    hints: 0,
    n: 2,                   // grid side
    odd: 0,                 // index of the odd tile
    base: null,             // {h, s, l}
    oddL: 0,                // the odd tile's lightness
    gap: GAP0,
    kind: 'color',          // this wave's difference
    look: null,
    oddLook: null,
    decoys: [],
    finest: 0,              // smallest gap found this round
    biggest: 0,             // biggest grid found this round
    boardElapsed: 0,
    hintShown: false,
    combo: 0,               // consecutive correct taps
    maxCombo: 0,            // best combo this round
    bestCombo: 0,           // best combo ever (saved)
    fever: false,           // true while combo >= FEVER_AT
    beatBest: false,        // already showed the live NEW BEST stamp this round
    liveBest: 0,            // best at the start of this round
    best: 0,
    plays: 0,
    total: 0,
    muted: false,
    vs: 0,
    newBest: false,
    overAt: 0,
    guardUntil: 0,
    lastTick: -1,
    lastHue: -1,
    seed: 0,
    raf: 0,
    last: 0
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
      S.best = clampInt(raw.best, 0, 999);
      S.plays = clampInt(raw.plays, 0, 1e9);
      S.total = clampInt(raw.total, 0, 1e9);
      S.bestCombo = clampInt(raw.bestCombo, 0, 999);
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        best: S.best, plays: S.plays, total: S.total,
        bestCombo: S.bestCombo, muted: S.muted
      }));
    } catch (e) { /* private mode: the round still counts on screen */ }
  }

  /* ?vs=21 → a friend's 21 to beat */
  function readVs() {
    try {
      var m = /[?&]vs=(\d{1,3})(?:&|$)/.exec(window.location.search || '');
      if (m) {
        var n = parseInt(m[1], 10);
        if (n >= 1 && n <= 999) return n;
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

  /* a small seeded generator, so a QA run can replay the same boards */
  function rand() {
    S.seed = (S.seed + 0x6D2B79F5) | 0;
    var x = S.seed;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  function hsl(h, s, l) {
    return 'hsl(' + Math.round(h) + ', ' + s.toFixed(1) + '%, ' + l.toFixed(2) + '%)';
  }

  /* colour-sense grade ladder: 6 steps, 30+ is the top */
  function gradeKey(n) {
    if (n >= 30) return 'grade.god';
    if (n >= 22) return 'grade.hawk';
    if (n >= 15) return 'grade.colorist';
    if (n >= 8) return 'grade.designer';
    if (n >= 4) return 'grade.ok';
    return 'grade.tired';
  }

  function rankFor(n) {
    if (n >= 30) return 'S+';
    if (n >= 22) return 'S';
    if (n >= 15) return 'A';
    if (n >= 8) return 'B';
    if (n >= 4) return 'C';
    return 'D';
  }

  function oneDecimal(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function fmtSec(ms) {
    var v = Math.round(ms / 100) / 10;   // one decimal place, in seconds
    return String(v);
  }

  /* ---------- wave variants ---------- */
  /* each level takes the next kind, so colour is only one wave in five */
  var KINDS = ['color', 'shape', 'rotate', 'face', 'decoy'];
  function kindFor(level) { return KINDS[(level - 1) % KINDS.length]; }

  var SHAPES = [
    '<circle cx="50" cy="50" r="38"/>',
    '<rect x="14" y="14" width="72" height="72" rx="14"/>',
    '<path d="M50 9 93 85H7Z" stroke-linejoin="round"/>',
    '<path d="M50 6 94 50 50 94 6 50Z"/>'
  ];
  var EYES = '<circle cx="38" cy="47" r="5"/><circle cx="62" cy="47" r="5"/>';
  function mouth(d) { return '<path d="' + d + '" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round"/>'; }
  var SMILE = 'M37 63Q50 75 63 63';
  var FACES = [
    EYES + mouth(SMILE),
    EYES + mouth('M37 71Q50 59 63 71'),
    EYES + mouth('M38 66H62'),
    '<circle cx="38" cy="47" r="5"/>' + mouth('M56 47H68') + mouth(SMILE),
    EYES + '<circle cx="50" cy="67" r="7"/>'
  ];

  function creature(shape, face, deg) {
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(' + deg + ' 50 50)">' +
      '<g fill="#fff" fill-opacity=".5">' + SHAPES[shape] + '</g>' +
      '<g fill="#111">' + FACES[face] + '</g></g></svg>';
  }

  /* ---------- boards ---------- */
  function newBoard() {
    var n = sizeFor(S.level);
    var gap = gapFor(S.level);
    /* a fresh hue at least 50° from the last one, so boards don't blur together */
    var h = 0;
    for (var tries = 0; tries < 6; tries++) {
      h = rand() * 360;
      var d = Math.abs(h - S.lastHue);
      if (S.lastHue < 0 || Math.min(d, 360 - d) >= 50) break;
    }
    S.lastHue = h;
    var s = 55 + rand() * 30;            // 55–85 % saturation: vivid, never grey
    var l = 40 + rand() * 22;            // 40–62 % lightness: room to go either way
    var oddL = l < 51 ? l + gap : l - gap;
    S.n = n;
    S.gap = gap;
    S.base = { h: h, s: s, l: l };
    S.oddL = oddL;
    S.odd = Math.floor(rand() * n * n);
    S.kind = kindFor(S.level);
    var shape = Math.floor(rand() * SHAPES.length);
    S.look = { shape: shape, face: 0, deg: 0 };
    S.oddLook = { shape: shape, face: 0, deg: 0 };
    S.decoys = [];
    if (S.kind === 'shape') {
      S.oddLook.shape = (shape + 1 + Math.floor(rand() * (SHAPES.length - 1))) % SHAPES.length;
    } else if (S.kind === 'rotate') {
      S.oddLook.deg = Math.round(Math.max(18, 90 * Math.pow(0.95, S.level))) * (rand() < 0.5 ? -1 : 1);
    } else if (S.kind === 'face' || S.kind === 'decoy') {
      S.oddLook.face = 1 + Math.floor(rand() * (FACES.length - 1));
    }
    /* decoys look like everyone else; they only wiggle to pull the eye */
    if (S.kind === 'decoy') {
      while (S.decoys.length < n - 1) {
        var j = Math.floor(rand() * n * n);
        if (j !== S.odd && S.decoys.indexOf(j) < 0) S.decoys.push(j);
      }
    }
    S.boardElapsed = 0;
    S.hintShown = false;
    S.guardUntil = now() + GUARD_MS;
    renderBoard();
  }

  /* ---------- flow ---------- */
  function startRound(skipCount) {
    if (!S.seed) S.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
    S.left = LIMIT;
    S.level = 1;
    S.score = 0;
    S.mistakes = 0;
    S.hints = 0;
    S.finest = 0;
    S.biggest = 0;
    S.combo = 0;
    S.maxCombo = 0;
    S.fever = false;
    S.beatBest = false;
    S.liveBest = S.best;
    S.newBest = false;
    S.lastTick = -1;
    S.lastHue = -1;
    ovStart.classList.add('hidden');
    resultPanel.hidden = true;
    stage.classList.remove('is-over', 'is-hurry', 'is-fever', 'is-wrong');
    resetStageFx();
    clearConfetti();
    feed('', '');
    newBoard();
    renderClock();
    if (skipCount) {
      go();
    } else {
      S.state = 'count';
      S.countLeft = COUNT_MS;
      stage.classList.add('is-count');
      renderCount();
      if (Sfx) Sfx.count();
      loop();
    }
  }

  function go() {
    S.state = 'play';
    stage.classList.remove('is-count');
    stage.classList.add('is-play');
    countEl.hidden = true;
    S.boardElapsed = 0;
    S.guardUntil = 0;
    if (Sfx) Sfx.go();
    track('game_start', { app: APP, vs: S.vs ? 1 : 0 });
    renderClock();
    loop();
  }

  /* a tap on tile i; returns 'found', 'wrong' or 'ignored' */
  function tap(i) {
    if (S.state !== 'play') return 'ignored';
    if (now() < S.guardUntil) return 'ignored';
    i = i | 0;
    if (i < 0 || i >= S.n * S.n) return 'ignored';
    if (i === S.odd) {
      found();
      return 'found';
    }
    wrong(i);
    return 'wrong';
  }

  function addTime(ms) {
    S.left = Math.min(LIMIT, S.left + ms);
  }

  function found() {
    var tile = (board.children || [])[S.odd];
    S.score++;
    S.combo++;
    if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    if (S.combo > S.bestCombo) {
      S.bestCombo = S.combo;
      if (bestComboVal) bestComboVal.textContent = String(S.bestCombo);
    }
    var feverNow = S.combo >= FEVER_AT;
    var enteredFever = feverNow && !S.fever;
    S.fever = feverNow;
    if (S.kind === 'color' && (!S.finest || S.gap < S.finest)) S.finest = S.gap;
    if (S.n > S.biggest) S.biggest = S.n;

    var bonus = S.score % BONUS_EVERY === 0;
    var gain = 0;
    if (bonus) gain += BONUS;
    if (feverNow) gain += FEVER_BONUS;
    if (gain) addTime(gain);

    /* impact: wave + sparks from the tile that was tapped */
    burstAt(tile, feverNow);

    if (Sfx) {
      Sfx.found(S.level, S.combo);
      if (bonus) Sfx.bonus();
      if (enteredFever) Sfx.fever();
      else if (S.combo >= 2) Sfx.combo(S.combo);
    }
    buzz(enteredFever ? [14, 30, 14, 30, 22] : (bonus ? [12, 40, 12] : 8));

    if (enteredFever) {
      feed(t('feverEnterGain', { s: fmtSec(gain) }), 'is-fever');
    } else if (bonus || feverNow) {
      feed(t('bonusGain', { s: fmtSec(gain) }), feverNow ? 'is-fever' : 'is-bonus');
    } else if (S.combo >= 2) {
      feed(t('comboFeed', { n: S.combo }), 'is-combo');
    } else {
      feed(t('found'), 'is-good');
    }

    /* live NEW BEST: passed the old record for the first time this round */
    if (S.liveBest > 0 && !S.beatBest && S.score > S.liveBest) {
      S.beatBest = true;
      showRecordBurst();
      if (Sfx) Sfx.record();
      buzz([18, 40, 18, 40, 28]);
      if (liveText) liveText.textContent = t('a11y.record', { n: S.score });
    } else if (liveText) {
      liveText.textContent = feverNow ? t('a11y.fever', { n: S.combo }) : t('a11y.found', { n: S.level + 1 });
    }

    pop(scoreNow);
    S.level++;
    newBoard();
    renderClock();
  }

  function wrong(i) {
    var hadCombo = S.combo >= 2;
    S.mistakes++;
    S.combo = 0;
    S.fever = false;
    S.left -= WRONG_COST;
    if (Sfx) Sfx.wrong();
    buzz(30);
    feed(t('wrongFeed'), 'is-bad');
    shake(board);
    flashWrong();
    var tiles = board.children || [];
    var tile = tiles[i];
    if (tile && tile.classList) {
      tile.classList.remove('is-miss');
      void tile.offsetWidth;
      tile.classList.add('is-miss');
    }
    if (liveText) liveText.textContent = hadCombo ? t('a11y.comboBreak') : t('a11y.wrong');
    if (S.left <= 0) { S.left = 0; end('wrong'); return; }
    renderClock();
  }

  function end(cause) {
    if (S.state !== 'play') return;
    S.state = 'over';
    S.overAt = Date.now();
    S.left = 0;
    S.fever = false;
    S.combo = 0;
    stage.classList.remove('is-wrong');
    S.plays++;
    S.total += S.score;
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    save();
    stage.classList.remove('is-play', 'is-hurry', 'is-fever');
    stage.classList.add('is-over');
    feed('', '');
    revealOdd();
    if (Sfx) { Sfx.end(); if (S.newBest && S.score > 0) Sfx.record(); }
    buzz([40, 60, 40]);
    if (S.newBest && S.plays > 1 && S.score > 0) confetti();
    track('game_over', { app: APP, score: S.score, cause: cause || 'time', level: S.level, mistakes: S.mistakes, maxCombo: S.maxCombo });
    renderClock();
    renderHud();
    renderResult();
    if (liveText) liveText.textContent = t('a11y.over', { n: S.score });
    try {
      if (resultPanel.scrollIntoView && !reduceMotion) resultPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { /* old browser */ }
  }

  /* advance the clocks by dt ms (the frame loop and the QA hook both use this) */
  function step(dt) {
    if (S.state === 'count') {
      var before = Math.ceil(S.countLeft / 1000);
      S.countLeft -= dt;
      if (S.countLeft <= 0) { go(); return; }
      var after = Math.ceil(S.countLeft / 1000);
      if (after !== before && Sfx) Sfx.count();
      renderCount();
      return;
    }
    if (S.state !== 'play') return;
    S.left -= dt;
    S.boardElapsed += dt;
    if (!S.hintShown && S.boardElapsed >= HINT_MS) {
      S.hintShown = true;
      S.hints++;
      var tile = (board.children || [])[S.odd];
      if (tile && tile.classList) tile.classList.add('is-hint');
    }
    if (S.left <= HURRY_MS && S.left > 0) {
      var sec = Math.ceil(S.left / 1000);
      if (sec !== S.lastTick) { S.lastTick = sec; if (Sfx) Sfx.tick(sec); }
    }
    if (S.left <= 0) { end('time'); return; }
    renderClock();
  }

  function loop() {
    if (S.raf) return;
    S.last = now();
    var frame = function () {
      S.raf = 0;
      if (S.state !== 'count' && S.state !== 'play') return;
      var n = now();
      var dt = Math.min(100, Math.max(0, n - S.last));   // a background tab stops the clock
      S.last = n;
      step(dt);
      if (S.state === 'count' || S.state === 'play') S.raf = requestAnimationFrame(frame);
    };
    S.raf = requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  board.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el !== board && !(el.getAttribute && el.getAttribute('data-i') !== null)) el = el.parentNode;
    if (!el || el === board) return;
    tap(parseInt(el.getAttribute('data-i'), 10));
  });

  startBtn.addEventListener('click', function () {
    if (Sfx) Sfx.unlock();
    startRound(false);
  });
  againBtn.addEventListener('click', function () {
    if (S.state === 'over' && Date.now() - S.overAt < AGAIN_MS) return;
    if (Sfx) Sfx.unlock();
    startRound(false);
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

  if (typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) S.last = now();
    });
  }

  /* ---------- render ---------- */
  function renderHud() {
    bestVal.textContent = S.best > 0 ? String(S.best) : '—';
    playsVal.textContent = String(S.plays);
    totalVal.textContent = String(S.total);
    if (bestComboVal) bestComboVal.textContent = S.bestCombo > 0 ? String(S.bestCombo) : '—';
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

  function renderCount() {
    countEl.hidden = false;
    var n = Math.max(1, Math.ceil(S.countLeft / 1000));
    if (countEl.textContent !== String(n)) {
      countEl.textContent = String(n);
      pop(countEl);
    }
  }

  function renderClock() {
    var ms = Math.max(0, S.left);
    timeVal.textContent = String(Math.ceil(ms / 1000));
    timeBar.style.width = Math.min(100, ms / LIMIT * 100).toFixed(1) + '%';
    stage.classList.toggle('is-hurry', S.state === 'play' && ms <= HURRY_MS);
    var feverOn = S.state === 'play' && S.fever;
    stage.classList.toggle('is-fever', feverOn);
    if (comboChip) {
      var show = S.state === 'play' && S.combo >= 2;
      comboChip.hidden = !show;
      comboChip.classList.toggle('is-fever', feverOn);
      if (show) {
        var label = feverOn ? t('feverChip', { n: S.combo }) : t('comboChip', { n: S.combo });
        if (comboChip.textContent !== label) comboChip.textContent = label;
      } else if (comboChip.textContent !== '') {
        comboChip.textContent = '';
      }
    }
    scoreNow.textContent = String(S.score);
    levelVal.textContent = t('level', { n: S.level });
    diffVal.textContent = t('kind.' + (S.kind || 'color'));
  }

  function renderBoard() {
    var n = S.n;
    var b = S.base;
    var baseColor = hsl(b.h, b.s, b.l);
    var oddColor = hsl(b.h, b.s, S.oddL);
    board.textContent = '';
    board.setAttribute('aria-label', t('a11y.board', { n: n }));
    if (board.style && board.style.setProperty) {
      board.style.setProperty('--n', String(n));
      board.style.setProperty('--ink', hsl(b.h, Math.min(90, b.s), Math.max(14, b.l - 30)));
    }
    for (var i = 0; i < n * n; i++) {
      var tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.setAttribute('data-i', String(i));
      tile.setAttribute('aria-label', t('a11y.tile', { r: Math.floor(i / n) + 1, c: (i % n) + 1 }));
      tile.style.background = (i === S.odd && S.kind === 'color') ? oddColor : baseColor;
      var look = i === S.odd ? S.oddLook : S.look;
      tile.innerHTML = creature(look.shape, look.face, look.deg);
      if (S.decoys.indexOf(i) >= 0) tile.className += ' is-decoy';
      board.appendChild(tile);
    }
    board.classList.remove('is-new');
    void board.offsetWidth;
    if (!reduceMotion) board.classList.add('is-new');
  }

  function revealOdd() {
    var tile = (board.children || [])[S.odd];
    if (!tile || !tile.classList) return;
    tile.classList.add('is-reveal');
    var tag = document.createElement('span');
    tag.className = 'reveal-tag';
    tag.textContent = t('revealTag');
    tile.appendChild(tag);
  }

  /* sparks + ring wave from the tile that was tapped (skipped when motion is reduced) */
  function burstAt(tile, fever) {
    if (reduceMotion || !fxEl || !tile || !board) return;
    var br = board.getBoundingClientRect();
    var tr = tile.getBoundingClientRect();
    var cx = tr.left - br.left + tr.width / 2;
    var cy = tr.top - br.top + tr.height / 2;
    var size = Math.max(24, Math.min(tr.width, tr.height));

    var ring = document.createElement('i');
    ring.className = 'fx-ring' + (fever ? ' is-fever' : '');
    ring.style.left = cx + 'px';
    ring.style.top = cy + 'px';
    ring.style.width = size + 'px';
    ring.style.height = size + 'px';
    fxEl.appendChild(ring);

    var colors = fever
      ? ['#ffd76a', '#ffb300', '#ff4fa3', '#ffd76a', '#2b59ff']
      : ['#ff4fa3', '#ffd23f', '#2b59ff', '#19c37d', '#111111'];
    var count = fever ? 12 : 7;
    var parts = [];
    for (var k = 0; k < count; k++) {
      var ang = (Math.PI * 2 * k / count) + (Math.random() * 0.5 - 0.25);
      var dist = (size * 0.65) + (Math.random() * size * 0.55);
      var s = document.createElement('i');
      s.className = 'fx-spark';
      s.style.left = cx + 'px';
      s.style.top = cy + 'px';
      s.style.background = colors[k % colors.length];
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      s.style.animationDelay = (Math.random() * 0.04) + 's';
      fxEl.appendChild(s);
      parts.push(s);
    }
    parts.push(ring);
    setTimeout(function () {
      for (var j = 0; j < parts.length; j++) {
        if (parts[j].parentNode === fxEl) fxEl.removeChild(parts[j]);
      }
    }, 620);
  }

  function resetStageFx() {
    if (fxEl) fxEl.textContent = '';
    if (wrongTimer) { clearTimeout(wrongTimer); wrongTimer = 0; }
    if (burstTimer) { clearTimeout(burstTimer); burstTimer = 0; }
    if (recordBurst) {
      recordBurst.hidden = true;
      recordBurst.classList.remove('is-show');
    }
  }

  function flashWrong() {
    if (!stage) return;
    stage.classList.remove('is-wrong');
    void stage.offsetWidth;
    stage.classList.add('is-wrong');
    if (wrongTimer) clearTimeout(wrongTimer);
    wrongTimer = setTimeout(function () {
      wrongTimer = 0;
      stage.classList.remove('is-wrong');
    }, WRONG_MS);
  }

  function showRecordBurst() {
    if (!recordBurst) return;
    recordBurst.textContent = t('record.live');
    recordBurst.hidden = false;
    recordBurst.classList.remove('is-show');
    void recordBurst.offsetWidth;
    if (!reduceMotion) recordBurst.classList.add('is-show');
    if (burstTimer) clearTimeout(burstTimer);
    burstTimer = setTimeout(function () {
      burstTimer = 0;
      recordBurst.hidden = true;
      recordBurst.classList.remove('is-show');
    }, BURST_MS);
  }

  function feed(text, cls) {
    feedEl.textContent = text;
    feedEl.className = 'feed' + (cls ? ' ' + cls : '');
    if (text && !reduceMotion) {
      feedEl.classList.remove('is-show');
      void feedEl.offsetWidth;
      feedEl.classList.add('is-show');
    }
  }

  function pop(el) {
    if (reduceMotion || !el) return;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
  }

  function shake(el) {
    if (reduceMotion || !el) return;
    el.classList.remove('is-shake');
    void el.offsetWidth;
    el.classList.add('is-shake');
  }

  function renderResult() {
    resultPanel.hidden = false;
    resultScore.textContent = t('result.count', { n: S.score });
    resultGrade.textContent = t(gradeKey(S.score));
    if (gradeRank) {
      gradeRank.textContent = rankFor(S.score);
      gradeRank.classList.toggle('is-top', S.score >= 22);
    }
    if (statLevel) statLevel.textContent = t('level', { n: Math.max(1, S.level) });
    if (statCombo) statCombo.textContent = 'x' + S.maxCombo;
    if (statFinest) statFinest.textContent = S.score > 0 ? oneDecimal(S.finest) + '%' : '–';
    resultBest.textContent = S.best > 0 ? t('result.best', { best: S.best }) : t('result.noBest');
    newBestBadge.hidden = !(S.newBest && S.score > 0);
    if (S.score > 0) {
      resultFinest.hidden = false;
      resultFinest.textContent = t('result.finest', { n: S.biggest });
    } else {
      resultFinest.hidden = true;
    }
    resultReveal.textContent = t('result.reveal');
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

  function confetti() {
    if (reduceMotion || !confettiEl) return;
    clearConfetti();
    var colors = ['#ff4fa3', '#ffd23f', '#2b59ff', '#19c37d', '#111111', '#ffd76a'];
    for (var i = 0; i < 30; i++) {
      var s = document.createElement('i');
      s.style.left = (6 + Math.random() * 88) + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.25) + 's';
      s.style.setProperty('--dx', ((Math.random() - 0.5) * 140) + 'px');
      s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      confettiEl.appendChild(s);
    }
    setTimeout(clearConfetti, 1800);
  }
  function clearConfetti() { if (confettiEl) confettiEl.textContent = ''; }

  /* ---------- share: a dare link with my count ---------- */
  function shareUrl() {
    var base;
    try { base = window.location.origin + window.location.pathname; }
    catch (e) { base = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/12-odd-color/'; }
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
  window.__oddcolor = {
    get state() { return S.state; },
    get left() { return Math.round(Math.max(0, S.left) / 100) / 10; },
    get level() { return S.level; },
    get score() { return S.score; },
    get n() { return S.n; },
    get odd() { return S.odd; },
    get kind() { return S.kind; },
    get gap() { return Math.round(S.gap * 100) / 100; },
    get base() { return S.base ? { h: S.base.h, s: S.base.s, l: S.base.l } : null; },
    get oddL() { return S.oddL; },
    get mistakes() { return S.mistakes; },
    get hintShown() { return S.hintShown; },
    get finest() { return S.finest; },
    get biggest() { return S.biggest; },
    get combo() { return S.combo; },
    get maxCombo() { return S.maxCombo; },
    get bestCombo() { return S.bestCombo; },
    get fever() { return S.fever; },
    get beatBest() { return S.beatBest; },
    get best() { return S.best; },
    get plays() { return S.plays; },
    get total() { return S.total; },
    get vs() { return S.vs; },
    get newBest() { return S.newBest; },
    sizeFor: sizeFor,
    gapFor: gapFor,
    gradeKey: gradeKey,
    rankFor: rankFor,
    setSeed: function (n) { S.seed = n | 0; return S.seed; },
    /* start(skipCount): a round; skipCount jumps straight to play */
    start: function (skipCount) { startRound(skipCount !== false); return S.state; },
    /* tap(i): as if tile i were tapped (the double-tap guard is skipped) */
    tap: function (i) { S.guardUntil = 0; return tap(i); },
    hit: function () { S.guardUntil = 0; return tap(S.odd); },
    miss: function () { S.guardUntil = 0; return tap(S.odd === 0 ? 1 : 0); },
    tick: function (ms) {
      var left = Math.max(0, Number(ms) || 0);
      while (left > 0 && (S.state === 'count' || S.state === 'play')) {
        var d = Math.min(100, left);
        step(d);
        left -= d;
      }
      return S.state;
    },
    /* slow(ms): let the current board age without running the clock out */
    age: function (ms) { S.boardElapsed += Math.max(0, Number(ms) || 0); return S.boardElapsed; },
    reset: function () {
      if (S.raf) { try { cancelAnimationFrame(S.raf); } catch (e) { /* none */ } S.raf = 0; }
      S.state = 'idle';
      S.fever = false;
      ovStart.classList.remove('hidden');
      resultPanel.hidden = true;
      stage.classList.remove('is-over', 'is-play', 'is-hurry', 'is-count', 'is-fever', 'is-wrong');
      countEl.hidden = true;
      resetStageFx();
      return true;
    }
  };

  /* ---------- boot ---------- */
  load();
  S.vs = readVs();
  S.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
  newBoard();                 /* a sample board sits under the start card */
  S.seed = 0;
  renderHud();
  renderClock();
  if (I18N && I18N.onChange) {
    I18N.onChange(function () {
      renderHud();
      renderClock();
      board.setAttribute('aria-label', t('a11y.board', { n: S.n }));
      var tiles = board.children || [];
      for (var i = 0; i < tiles.length; i++) {
        tiles[i].setAttribute('aria-label', t('a11y.tile', { r: Math.floor(i / S.n) + 1, c: (i % S.n) + 1 }));
      }
      if (S.state === 'over') renderResult();
    });
  }
})();
