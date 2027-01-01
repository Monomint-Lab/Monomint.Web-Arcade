/* MonoMint · NO.09 민트 러너 — Game logic (v1.2.0)
   100% vanilla JS + one <canvas>, 0 dependencies, localStorage only.
   Loop: idle → countdown → run → (paused) → over.

   v1.2.0 — design · opening · audio (rules, physics, obstacles, speed, hit
   boxes, score, save key monomint.runner.v1 and every v1.1.0 feature are
   unchanged):
   · opening.js 가 첫 진입(세션 1회)에 전체 화면 오프닝을 띄우고, 「시작하기」로 걷힐 때
     'runner:opening-closed'(reason:'start')를 보내면 바로 첫 판을 시작한다
   · audio.js 가 경쾌한 무한 루프 BGM 을 달리는 동안 켜고(시작·계속하기) 멈춘다(일시정지·충돌·음소거)
   · canvas: 구름·빛살·먼 산등성이 패럴랙스, 지평선 안개, 젤리·장애물·코인 광택, 비네트

   The world runs on a fixed 60 Hz step in logical units: the board is always
   300 units tall and as wide as its aspect allows, so a phone and a desktop
   see the same jump arc and the same reaction window.

   v1.1.0 — feel pass (the obstacle shapes, jump arcs, speed curve and FEVER
   numbers of v1.0.0 are unchanged):
   · NEAR MISS: passing a spike / 2-tier spike / hanging bar / pit by a hair
     pops "NEAR MISS! +15", sparks gold and adds +2 gauge
   · combo: coins and near misses chained inside 1.8 s; from combo 8 each coin
     adds one more gauge slot. FEVER now doubles distance points too (x2)
   · FEVER: golden + mint afterimage trail behind Minto, gold flash
   · sky bands: daylight → sunset → neon night as the run goes on (blend over
     the last 40 m before 220 m and 520 m), with a zone pop and chime
   · a NEW BEST! pop + fanfare the moment the running score passes the record
   · landing dust ring, crash shake and all extra motion respect
     prefers-reduced-motion
   · swipe down on the board slides (and dives in the air); result card fits
     the board at 390 px

   KO/EN: every dynamic string goes through the shared switch
   (../../assets/i18n.js); if that file is missing the Korean dictionary in
   i18n.js still answers, and the markup keeps its own Korean text. */
(function () {
  'use strict';

  var I18N = window.MonoMintI18n || null;
  function t(key, vars) {
    if (I18N) return I18N.t(key, vars);
    var d = window.MM_I18N && window.MM_I18N.ko;
    var s = (d && d[key] != null) ? d[key] : key;
    if (vars) {
      s = String(s).replace(/\{(\w+)\}/g, function (m, k) {
        return (vars[k] === undefined || vars[k] === null) ? m : String(vars[k]);
      });
    }
    return s;
  }

  var Sfx = window.RunnerAudio || null;
  var STORE = 'monomint.runner.v1';
  var APP = '09-mint-runner';

  /* ---------- tuning (logical units, seconds) ---------- */
  var H = 300;                 // logical board height
  var GY = 236;                // ground line
  var X0 = 64;                 // the runner's left edge
  var STEP = 1 / 60;           // fixed physics step
  var GRAVITY = 2200;
  var JUMP_V = 720;            // first jump: apex ~118 units, ~0.65 s in the air
  var DJUMP_V = 620;           // second jump from wherever the first one is
  var DIVE_V = 760;            // slide pressed in the air: drop fast
  var COYOTE = 0.09;           // a jump still counts this long after leaving the edge
  var BUFFER = 0.12;           // a tap this long before landing jumps on landing
  var RUN_W = 26, RUN_H = 34;  // standing box
  var SLIDE_W = 34, SLIDE_H = 16;
  var SPEED_BASE = 260, SPEED_STEP = 30, SPEED_EVERY = 15, SPEED_MAX = 560;
  var SPIKE_ONLY_FOR = 10;     // the first 10 s are low spikes only
  var DOUBLE_FROM = 25;        // the tall 2-tier spike appears after 25 s
  var COIN_PTS = 10;
  var FEVER_AT = 30;           // coins for one FEVER
  var FEVER_FOR = 6;           // seconds
  var FEVER_SPEED = 1.3;
  var SMASH_PTS = 20;          // an obstacle broken during FEVER
  var NEAR_PTS = 15;           // one near miss
  var NEAR_GAP = 14;           // safe clearance (units) over a spike / 2-tier spike that still counts as a near miss
  var NEAR_BAR_GAP = 14;       // clearance under a hanging bar (sliding on the ground leaves 11)
  var NEAR_PIT_GAP = 18;       // landing this close (units) to a pit's far edge, or taking off that close to its near edge
  var COMBO_WINDOW = 1.8;      // seconds a coin / near miss chain stays alive
  var COMBO_GIFT = 8;          // from this combo on, every coin adds one extra gauge slot
  var COMBO_POP = 5;           // a COMBO badge pops every this many in a row
  var FEVER_DIST_MULT = 2;     // distance points are x2 while FEVER is on
  var ZONE_AT = [0, 220, 520]; // metres where each sky band starts: daylight → sunset → neon night
  var ZONE_BLEND = 40;         // metres spent fading from one sky band to the next
  var COUNT_STEP = 1000;       // 3 · 2 · 1
  var CARD_TAP_MS = 600;       // a tap restarts only this long after the card
  var M_PER_UNIT = 1 / 40;     // distance shown in metres
  var PTS_PER_UNIT = 1 / 10;   // distance points

  /* obstacle shapes */
  var SPIKE = { w: 24, h: 22 };
  var BAR_GAP = 24;            // the hanging bar stops 24 units above the ground: slide under
  var BAR_W = 56;
  var DOUBLE = { w: 28, h: 128 }; // taller than one jump's apex (~118): needs the second jump
  var PIT_MIN = 72;

  /* DOM */
  var board = document.getElementById('board');
  var canvas = document.getElementById('world');
  var ctx = canvas.getContext('2d');
  var flashEl = document.getElementById('flash');
  var scoreVal = document.getElementById('scoreVal');
  var distLine = document.getElementById('distLine');
  var bestVal = document.getElementById('bestVal');
  var coinVal = document.getElementById('coinVal');
  var coinChip = document.getElementById('coinChip');
  var speedVal = document.getElementById('speedVal');
  var feverChip = document.getElementById('feverChip');
  var comboChip = document.getElementById('comboChip');
  var comboTag = document.getElementById('comboTag');
  var resultExtra = document.getElementById('resultExtra');
  var soundBtn = document.getElementById('soundBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var boardOv = document.getElementById('boardOv');
  var ovStart = document.getElementById('ovStart');
  var ovCount = document.getElementById('ovCount');
  var countNum = document.getElementById('countNum');
  var ovPause = document.getElementById('ovPause');
  var ovResult = document.getElementById('ovResult');
  var startBtn = document.getElementById('startBtn');
  var resumeBtn = document.getElementById('resumeBtn');
  var againBtn = document.getElementById('againBtn');
  var copyBtn = document.getElementById('copyBtn');
  var jumpBtn = document.getElementById('jumpBtn');
  var slideBtn = document.getElementById('slideBtn');
  var resultScore = document.getElementById('resultScore');
  var resultDist = document.getElementById('resultDist');
  var resultCoins = document.getElementById('resultCoins');
  var resultBest = document.getElementById('resultBest');
  var newBestBadge = document.getElementById('newBestBadge');
  var overHint = document.getElementById('overHint');
  var liveText = document.getElementById('liveText');

  /* accessibility: no shake, no afterimage trail, no particles */
  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { reduceMotion = false; }

  var S = {
    state: 'idle',        // idle | countdown | run | paused | over
    elapsed: 0,           // seconds of play
    dist: 0,              // logical units run
    coins: 0,             // coins this run
    coinPts: 0,
    smashPts: 0,
    feverGauge: 0,        // coins toward the next FEVER
    feverLeft: 0,         // seconds of FEVER left
    fevers: 0,
    score: 0,
    best: 0,
    bestDist: 0,
    plays: 0,
    muted: false,
    newBest: false,
    beatBest: false,      // the running score passed the old record this run
    bestAtStart: 0,       // the record as it stood when the run began
    cause: '',
    /* v1.1.0 feel */
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    nears: 0,
    nearPts: 0,
    feverPts: 0,          // extra distance points earned while FEVER is on
    zone: 0,              // 0 daylight · 1 sunset · 2 neon night
    trail: [],            // FEVER afterimages {y, w, h, life, max}
    trailAcc: 0,
    /* runner */
    y: GY,                // feet (bottom of the box)
    vy: 0,
    onGround: true,
    jumps: 0,             // 0 on the ground, 1 after the first jump, 2 after the second
    coyote: 0,
    buffer: 0,
    slideHeld: false,
    sliding: false,
    squash: 0,            // landing squash, decays
    phase: 0,             // run cycle
    /* world */
    obstacles: [],
    coinsList: [],
    parts: [],
    pops: [],
    cursor: 0,            // right edge of the last placed pattern (screen units)
    lastType: '',
    W: 400,
    scale: 1,
    dpr: 1,
    acc: 0,
    lastTs: 0,
    raf: 0,
    cdTimers: [],
    countVal: 3,
    cardAt: 0,
    shake: 0,
    seed: 0,
    skyline: null,
    stars: null,
    clouds: null,
    scroll: 0
  };

  /* ---------- seeded random (setSeed for QA; Math.random otherwise) ---------- */
  var rngState = 0;
  function rand() {
    if (!S.seed) return Math.random();
    rngState = (rngState + 0x6D2B79F5) | 0;
    var r = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  }
  function seedRng(n) { S.seed = n >>> 0; rngState = S.seed; }

  /* ---------- storage ---------- */
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object') {
      S.best = Math.max(0, parseInt(raw.best, 10) || 0);
      S.bestDist = Math.max(0, parseInt(raw.dist, 10) || 0);
      S.plays = Math.max(0, parseInt(raw.plays, 10) || 0);
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ best: S.best, dist: S.bestDist, plays: S.plays, muted: S.muted }));
    } catch (e) { /* private mode: the run still plays, it just is not kept */ }
  }

  /* ---------- helpers ---------- */
  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params);
    } catch (e) { /* analytics must never break a run */ }
  }

  function buzz(p) {
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not on this device */ }
  }

  function metres() { return Math.floor(S.dist * M_PER_UNIT); }

  function baseSpeed() {
    return Math.min(SPEED_MAX, SPEED_BASE + SPEED_STEP * Math.floor(S.elapsed / SPEED_EVERY));
  }
  function speedNow() { return baseSpeed() * (S.feverLeft > 0 ? FEVER_SPEED : 1); }
  /* 1 at the start, +1 every 15 s — what the HUD shows */
  function speedLevel() { return 1 + Math.round((baseSpeed() - SPEED_BASE) / SPEED_STEP); }

  function calcScore() {
    S.score = Math.floor(S.dist * PTS_PER_UNIT + S.feverPts) + S.coinPts + S.smashPts + S.nearPts;
    return S.score;
  }

  /* ---------- combo, gauge, near miss ---------- */
  function bumpCombo() {
    S.combo += 1;
    S.comboTimer = COMBO_WINDOW;
    if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    if (S.combo >= COMBO_POP && S.combo % COMBO_POP === 0) {
      pop(X0 + 44, S.y - 80, t('pop.combo', { n: S.combo }), 'combo', 0.9, 30);
      if (Sfx && Sfx.combo) Sfx.combo(S.combo);
    }
  }

  function addGauge(n) {
    if (S.feverLeft > 0) return;
    S.feverGauge += n;
    if (S.feverGauge >= FEVER_AT) startFever();
  }

  function fireNear(o) {
    if (o.nearDone) return;
    o.nearDone = true;
    if (S.state !== 'run' || S.feverLeft > 0) return;
    S.nearPts += NEAR_PTS;
    S.nears += 1;
    bumpCombo();
    addGauge(2);
    pop(X0 + 46, Math.min(S.y - 44, GY - 62), t('pop.near', { pts: NEAR_PTS }), 'near', 0.85, 44);
    burst(Math.min(S.W - 20, X0 + RUN_W + 4), Math.max(18, S.y - 20), 12, 'gold');
    if (Sfx && Sfx.nearMiss) Sfx.nearMiss();
    buzz(6);
  }

  /* landing just past an obstacle or a pit edge counts as a near miss too */
  function checkLandNear() {
    if (S.feverLeft > 0) return;
    var back = X0;
    for (var i = 0; i < S.obstacles.length; i++) {
      var o = S.obstacles[i];
      if (o.dead || o.nearDone || o.type === 'bar') continue;
      if (o.type === 'pit') {
        var far = o.x + o.w;
        if (o.tight || Math.abs(back - far) <= NEAR_PIT_GAP) fireNear(o);
      } else {
        var d = back - (o.x + o.w);
        if (d >= -2 && d <= NEAR_PIT_GAP) fireNear(o);
      }
    }
  }

  /* ---------- sky bands: daylight → sunset → neon night ---------- */
  function zoneIndexAt(m) {
    return m >= ZONE_AT[2] ? 2 : (m >= ZONE_AT[1] ? 1 : 0);
  }

  function zoneFloatAt(m) {
    if (m <= ZONE_AT[1] - ZONE_BLEND) return 0;
    if (m < ZONE_AT[1]) return (m - (ZONE_AT[1] - ZONE_BLEND)) / ZONE_BLEND;
    if (m <= ZONE_AT[2] - ZONE_BLEND) return 1;
    if (m < ZONE_AT[2]) return 1 + (m - (ZONE_AT[2] - ZONE_BLEND)) / ZONE_BLEND;
    return 2;
  }

  function announceZone(z) {
    var key = z === 1 ? 'zone.sunset' : 'zone.night';
    pop(S.W * 0.5, 74, t(key), 'zone', 1.5, 10);
    if (Sfx && Sfx.zone) Sfx.zone();
  }

  function runnerBox() {
    var w = S.sliding ? SLIDE_W : RUN_W;
    var h = S.sliding ? SLIDE_H : RUN_H;
    return { x: X0, y: S.y - h, w: w, h: h };
  }

  /* Is there ground under the feet? A pit only swallows the runner once both
     feet are past its near edge, so clipping a corner is still a landing. */
  function supported() {
    if (S.feverLeft > 0) return true;   // FEVER bridges every pit
    var box = runnerBox();
    var a = box.x + 5, b = box.x + box.w - 5;
    for (var i = 0; i < S.obstacles.length; i++) {
      var o = S.obstacles[i];
      if (o.type !== 'pit' || o.dead) continue;
      if (a >= o.x && b <= o.x + o.w) return false;
    }
    return true;
  }

  /* ---------- layout ---------- */
  function layout() {
    var r = board.getBoundingClientRect();
    var cw = Math.max(1, Math.round(r.width));
    var ch = Math.max(1, Math.round(r.height));
    S.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cw * S.dpr);
    canvas.height = Math.round(ch * S.dpr);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    S.scale = ch / H;
    S.W = cw / S.scale;
    buildSkyline();
    draw();
  }

  /* Two layers of night-city blocks, built once per layout from a fixed seed
     so the skyline is the same every visit (it is scenery, not the course). */
  function buildSkyline() {
    var keep = rngState, keepSeed = S.seed;
    seedRng(9091);
    var layers = [];
    for (var L = 0; L < 2; L++) {
      var list = [], x = 0, span = Math.max(600, S.W * 2);
      while (x < span) {
        var w = 26 + Math.floor(rand() * (L ? 46 : 34));
        var h = (L ? 70 : 100) + Math.floor(rand() * (L ? 70 : 60));
        var lit = [];
        for (var k = 0; k < 18; k++) lit.push(rand() < (L ? 0.32 : 0.2));
        list.push({ x: x, w: w, h: h, lit: lit, sign: L === 1 && rand() < 0.18 });
        x += w + 4 + Math.floor(rand() * 10);
      }
      layers.push({ list: list, span: x, k: L ? 0.34 : 0.14 });
    }
    S.skyline = layers;
    /* a fixed field of small stars that only shows in the neon night band */
    var stars = [];
    for (var s = 0; s < 30; s++) {
      stars.push({ x: Math.round(rand() * S.W), y: Math.round(10 + rand() * (GY - 150)), r: rand() < 0.3 ? 2 : 1.4, tw: rand() * 6.28 });
    }
    S.stars = stars;
    /* v1.2.0: slow drifting clouds for the multi-layer sky (scenery only, fixed seed) */
    var clouds = [];
    for (var cl = 0; cl < 6; cl++) {
      clouds.push({
        fx: rand(), y: 18 + rand() * (GY - 150),
        w: 84 + rand() * 72, h: 10 + rand() * 10,
        k: 0.025 + rand() * 0.05, a: 0.12 + rand() * 0.14
      });
    }
    S.clouds = clouds;
    S.seed = keepSeed;
    rngState = keep;
  }

  /* ---------- spawning ---------- */
  function addCoin(x, y) {
    S.coinsList.push({ x: x, y: y, taken: false, spin: rand() * 6.28 });
  }

  function coinLine(x0, n, y) {
    for (var i = 0; i < n; i++) addCoin(x0 + i * 20, y);
  }

  /* coins along the arc a jump started `lead` units before cx would take */
  function coinArc(cx, rise) {
    for (var i = -2; i <= 2; i++) {
      addCoin(cx + i * 22, GY - 22 - rise + i * i * (rise / 5.5));
    }
  }

  function pickType() {
    var tSec = S.elapsed;
    if (tSec < SPIKE_ONLY_FOR) return 'spike';
    var r = rand();
    if (tSec < DOUBLE_FROM) return r < 0.4 ? 'spike' : (r < 0.7 ? 'bar' : 'pit');
    return r < 0.28 ? 'spike' : (r < 0.52 ? 'bar' : (r < 0.76 ? 'pit' : 'double'));
  }

  /* place one obstacle (+ its coins) with its left edge at x; returns its right edge */
  function placeAt(type, x) {
    var o;
    if (type === 'bar') {
      o = { type: 'bar', x: x, w: BAR_W, top: 0, bottom: GY - BAR_GAP };
      S.obstacles.push(o);
      if (rand() < 0.75) coinLine(x - 6, 4, GY - 9);
    } else if (type === 'pit') {
      var w = Math.round(PIT_MIN + Math.min(40, (baseSpeed() - SPEED_BASE) * 0.1) + rand() * 18);
      o = { type: 'pit', x: x, w: w };
      S.obstacles.push(o);
      if (rand() < 0.7) coinArc(x + w / 2, 88);
    } else if (type === 'double') {
      o = { type: 'double', x: x, w: DOUBLE.w, h: DOUBLE.h };
      S.obstacles.push(o);
      if (rand() < 0.6) coinArc(x + DOUBLE.w / 2, 150);
    } else {
      o = { type: 'spike', x: x, w: SPIKE.w, h: SPIKE.h };
      S.obstacles.push(o);
      if (rand() < 0.65) coinArc(x + SPIKE.w / 2, 74);
    }
    return x + o.w;
  }

  /* gap before the next pattern: never less than ~0.95 s of running, so every
     obstacle can be read and answered after landing from the one before. */
  function gapNow() {
    var sp = speedNow();
    return Math.round(sp * (0.95 + rand() * 0.55));
  }

  function spawnAhead() {
    while (S.cursor < S.W + 60) {
      /* a 2-tier spike or a pit keeps the runner in the air longer: more room after it */
      var extra = (S.lastType === 'double' || S.lastType === 'pit') ? Math.round(speedNow() * 0.3) : 0;
      var x = Math.max(S.cursor + gapNow() + extra, S.W + 20);
      var type = pickType();
      S.lastType = type;
      var right = placeAt(type, x);
      /* sometimes a run of loose coins in the open stretch after it */
      if (rand() < 0.35) coinLine(right + 60, 5, GY - 9);
      S.cursor = right;
    }
  }

  /* ---------- particles ---------- */
  function burst(x, y, n, kind) {
    if (reduceMotion) return;
    for (var i = 0; i < n; i++) {
      var a = rand() * Math.PI * 2, v = 60 + rand() * 180;
      S.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0.5 + rand() * 0.3, max: 0.8, kind: kind, size: 2 + rand() * 2.5 });
    }
  }
  function dust(x, y, big) {
    if (reduceMotion) return;
    var n = big ? 10 : 5;
    for (var i = 0; i < n; i++) {
      S.parts.push({ x: x + rand() * 14, y: y, vx: -40 - rand() * 80, vy: -20 - rand() * 50,
        life: 0.3 + rand() * 0.2, max: 0.5, kind: 'dust', size: 1.5 + rand() * 2 });
    }
    /* a thin dust ring spreads along the floor on every landing */
    S.parts.push({ x: x + 8, y: y - 2, vx: 0, vy: 0, life: 0.32, max: 0.32, kind: 'ground', size: big ? 11 : 8 });
  }
  function pop(x, y, text, kind, life, rise) {
    S.pops.push({ x: x, y: y, text: text, life: life || 0.7, max: life || 0.7,
      kind: kind || 'mint', rise: rise || 40 });
  }

  function flashBoard(kind) {
    flashEl.className = 'flash';
    void flashEl.offsetWidth;
    flashEl.className = 'flash flash--' + kind;
  }

  /* ---------- actions ---------- */
  function pressJump() {
    if (S.state !== 'run') return;
    S.buffer = BUFFER;
  }

  function setSlide(on) {
    S.slideHeld = !!on;
    if (S.state === 'run' && on && !S.onGround && S.vy < DIVE_V) S.vy = DIVE_V;
  }

  function doJump(second) {
    S.vy = second ? -DJUMP_V : -JUMP_V;
    S.onGround = false;
    S.coyote = 0;
    S.buffer = 0;
    S.jumps = second ? 2 : 1;
    S.sliding = false;
    S.squash = -0.35;
    if (second) {
      burst(X0 + RUN_W / 2, S.y - 4, 8, 'gold');
      if (Sfx) Sfx.djump();
      buzz(8);
    } else {
      /* taking off right at a pit's near edge is a tight jump: remembered until the landing */
      var front = X0 + RUN_W;
      for (var i = 0; i < S.obstacles.length; i++) {
        var po = S.obstacles[i];
        if (po.type === 'pit' && !po.dead && !po.nearDone && po.x >= front - 6 && po.x - front <= NEAR_PIT_GAP + 8) po.tight = true;
      }
      dust(X0, S.y);
      if (Sfx) Sfx.jump();
    }
  }

  function collectCoin(c) {
    c.taken = true;
    S.coins += 1;
    var pts = COIN_PTS * (S.feverLeft > 0 ? 2 : 1);
    S.coinPts += pts;
    pop(c.x, c.y - 10, '+' + pts);
    if (!reduceMotion) S.parts.push({ x: c.x, y: c.y, vx: 0, vy: 0, life: 0.25, max: 0.25, kind: 'ring', size: 8 });
    if (Sfx) Sfx.coin(S.feverLeft > 0);
    bumpCombo();
    if (S.feverLeft <= 0) addGauge(S.combo >= COMBO_GIFT ? 2 : 1);
  }

  function startFever() {
    S.feverGauge = 0;
    S.feverLeft = FEVER_FOR;
    S.fevers += 1;
    flashBoard('gold');
    board.classList.add('is-fever');
    pop(X0 + 24, S.y - 62, t('hud.fever') + '!', 'fever', 1.0, 34);
    pop(X0 + 44, S.y - 92, '×' + FEVER_DIST_MULT, 'combo', 1.0, 26);
    burst(X0 + RUN_W / 2, S.y - RUN_H / 2, 16, 'gold');
    if (Sfx) Sfx.fever();
    buzz([20, 30, 20]);
  }

  function endFever() {
    S.feverLeft = 0;
    board.classList.remove('is-fever');
  }

  function smash(o) {
    o.dead = true;
    S.smashPts += SMASH_PTS;
    var cx = o.x + o.w / 2, cy = o.type === 'bar' ? o.bottom - 20 : GY - 20;
    burst(cx, cy, 14, 'coral');
    pop(cx, cy - 16, '+' + SMASH_PTS);
    if (Sfx) Sfx.smash();
    buzz(12);
  }

  function crash(cause) {
    if (S.state !== 'run') return;
    S.cause = cause;
    S.state = 'over';
    stopLoop();
    S.combo = 0;
    S.comboTimer = 0;
    calcScore();
    burst(X0 + RUN_W / 2, S.y - RUN_H / 2, 22, 'coral');
    S.shake = reduceMotion ? 0 : 0.35;
    flashBoard('danger');
    if (Sfx) { Sfx.crash(); if (Sfx.bgm) Sfx.bgm(false); }
    buzz([30, 40, 70]);
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    if (metres() > S.bestDist) S.bestDist = metres();
    save();
    track('game_over', { app: APP, score: S.score, distance_m: metres(), coins: S.coins, cause: cause });
    liveText.textContent = t('a11y.over', { score: S.score, m: metres() });
    /* let the burst play for a beat before the card covers it */
    var settle = 0, last = performance.now();
    function settleLoop(ts) {
      var dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      settle += dt;
      stepFx(dt);
      draw();
      if (settle < 0.45 && S.state === 'over') requestAnimationFrame(settleLoop);
    }
    requestAnimationFrame(settleLoop);
    setTimeout(function () { if (S.state === 'over') showResult(); }, 420);
    renderHud();
  }

  /* ---------- simulation ---------- */
  function stepFx(dt) {
    for (var i = S.parts.length - 1; i >= 0; i--) {
      var p = S.parts[i];
      p.life -= dt;
      if (p.life <= 0) { S.parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind !== 'ring') p.vy += 500 * dt;
    }
    for (var j = S.pops.length - 1; j >= 0; j--) {
      var q = S.pops[j];
      q.life -= dt;
      q.y -= (q.rise || 40) * dt;
      if (q.life <= 0) S.pops.splice(j, 1);
    }
    for (var ti = S.trail.length - 1; ti >= 0; ti--) {
      S.trail[ti].life -= dt;
      if (S.trail[ti].life <= 0) S.trail.splice(ti, 1);
    }
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt);
  }

  /* one fixed step; safe = no deaths (QA fast-forward) */
  function step(dt, safe) {
    var sp = speedNow();
    var dx = sp * dt;
    S.elapsed += dt;
    S.dist += dx;
    S.scroll += dx;
    S.phase += dt * (sp / 26);

    if (S.feverLeft > 0) {
      S.feverLeft -= dt;
      S.feverPts += dx * PTS_PER_UNIT * (FEVER_DIST_MULT - 1);
      if (S.feverLeft <= 0) endFever();
    }

    /* combo chain: drops after COMBO_WINDOW without a coin or near miss */
    if (S.comboTimer > 0) {
      S.comboTimer -= dt;
      if (S.comboTimer <= 0) { S.combo = 0; S.comboTimer = 0; }
    }

    /* world scroll */
    for (var i = 0; i < S.obstacles.length; i++) S.obstacles[i].x -= dx;
    for (var c = 0; c < S.coinsList.length; c++) { S.coinsList[c].x -= dx; S.coinsList[c].spin += dt * 6; }
    for (var p = 0; p < S.parts.length; p++) {
      if (S.parts[p].kind === 'dust') S.parts[p].x -= dx * 0.6;
      else if (S.parts[p].kind === 'ground') S.parts[p].x -= dx;
    }
    S.cursor -= dx;
    while (S.obstacles.length && S.obstacles[0].x + S.obstacles[0].w < -40) S.obstacles.shift();
    while (S.coinsList.length && S.coinsList[0].x < -20) S.coinsList.shift();
    spawnAhead();

    /* input timers */
    if (S.buffer > 0) S.buffer -= dt;
    if (S.coyote > 0) S.coyote -= dt;

    /* jump: ground (or coyote) first, else the one jump left in the air */
    if (S.buffer > 0) {
      if (S.onGround || S.coyote > 0) doJump(false);
      else if (S.jumps < 2 && S.y <= GY + 4) doJump(true);
    }

    /* vertical motion */
    if (!S.onGround) {
      S.vy += GRAVITY * dt;
      if (S.slideHeld && S.vy < DIVE_V) S.vy = Math.max(S.vy, DIVE_V * 0.6);
      var prevY = S.y;
      S.y += S.vy * dt;
      if (S.vy >= 0 && S.y >= GY && prevY <= GY + 6 && supported()) {
        S.y = GY;
        S.vy = 0;
        S.onGround = true;
        S.jumps = 0;
        S.squash = Math.min(0.45, 0.18 + (prevY < GY - 60 ? 0.22 : 0.08));
        dust(X0, GY, prevY < GY - 60);
        if (Sfx) Sfx.land();
        checkLandNear();
      }
    } else if (!supported()) {
      S.onGround = false;
      S.coyote = COYOTE;   // walking off an edge: the ground jump still counts for 90 ms
    }

    var wantSlide = S.slideHeld && S.onGround;
    if (wantSlide && !S.sliding && Sfx) Sfx.slide();
    S.sliding = wantSlide;
    if (S.squash > 0) S.squash = Math.max(0, S.squash - dt * 2.4);
    else if (S.squash < 0) S.squash = Math.min(0, S.squash + dt * 2);

    /* coins */
    var box = runnerBox();
    for (var k = 0; k < S.coinsList.length; k++) {
      var cn = S.coinsList[k];
      if (cn.taken) continue;
      if (cn.x + 8 > box.x - 4 && cn.x - 8 < box.x + box.w + 4 && cn.y + 8 > box.y - 4 && cn.y - 8 < box.y + box.h + 4) {
        collectCoin(cn);
      }
    }

    /* obstacles + near misses */
    var ay = box.y + 3, ay2 = box.y + box.h - 1, ax = box.x + 3, ax2 = box.x + box.w - 3;
    for (var m = 0; m < S.obstacles.length; m++) {
      var o = S.obstacles[m];
      if (o.dead || o.type === 'pit') continue;
      if (hits(box, o)) {
        if (S.feverLeft > 0) smash(o);
        else if (!safe) { crash(o.type); return; }
      } else if (!o.nearDone && S.feverLeft <= 0 && S.state === 'run') {
        var ox0, ox1, clear;
        if (o.type === 'bar') {
          ox0 = o.x + 2; ox1 = o.x + o.w - 2;
          clear = ay - o.bottom;                 // room between Minto's head and the sign
          if (ax2 > ox0 && ax < ox1 && clear >= 0 && clear <= NEAR_BAR_GAP) fireNear(o);
        } else if (o.type === 'double') {
          ox0 = o.x + 4; ox1 = o.x + o.w - 4;
          clear = (GY - o.h + 8) - ay2;          // room between Minto's feet and the 2-tier spike
          if (ax2 > ox0 && ax < ox1 && clear >= 0 && clear <= NEAR_GAP) fireNear(o);
        } else {
          ox0 = o.x + 5; ox1 = o.x + o.w - 5;
          clear = (GY - o.h + 7) - ay2;
          if (ax2 > ox0 && ax < ox1 && clear >= 0 && clear <= NEAR_GAP) fireNear(o);
        }
      }
    }

    /* falling into a pit */
    if (S.y > GY + 26) {
      if (safe || S.feverLeft > 0) { S.y = GY; S.vy = 0; S.onGround = true; S.jumps = 0; }
      else { crash('pit'); return; }
    }

    /* FEVER afterimages + gold sparks trailing behind Minto */
    if (S.feverLeft > 0) {
      S.trailAcc += dt;
      if (S.trailAcc >= 0.05) {
        S.trailAcc = 0;
        var gw = S.sliding ? SLIDE_W : RUN_W, gh = S.sliding ? SLIDE_H : RUN_H;
        S.trail.push({ y: S.y, w: gw, h: gh, life: 0.32, max: 0.32 });
        if (S.trail.length > 8) S.trail.shift();
        if (!reduceMotion) {
          S.parts.push({ x: X0 + 4, y: S.y - 6 - rand() * 22, vx: -sp * 0.55, vy: -20 - rand() * 30,
            life: 0.3, max: 0.3, kind: 'gold', size: 2.2 + rand() * 2.2 });
        }
      }
    }
    stepFx(dt);
    calcScore();

    /* live record: celebrate the moment the running score passes the old best */
    if (!S.beatBest && S.bestAtStart > 0 && S.score > S.bestAtStart) beatRecord();

    /* sky band changes on distance */
    var z = zoneIndexAt(metres());
    if (z !== S.zone) {
      S.zone = z;
      if (z > 0 && !safe) announceZone(z);
    }
  }

  function beatRecord() {
    S.beatBest = true;
    pop(X0 + 38, S.y - 86, t('pop.newBest'), 'best', 1.1, 26);
    burst(X0 + RUN_W / 2, S.y - 16, 16, 'gold');
    flashBoard('gold');
    if (Sfx && Sfx.newBest) Sfx.newBest();
    buzz([12, 30, 12]);
  }

  function hits(b, o) {
    var ax = b.x + 3, aw = b.w - 6, ay = b.y + 3, ah = b.h - 4;
    var ox, ow, oy, oh;
    if (o.type === 'spike') { ox = o.x + 5; ow = o.w - 10; oy = GY - o.h + 7; oh = o.h - 7; }
    else if (o.type === 'double') { ox = o.x + 4; ow = o.w - 8; oy = GY - o.h + 8; oh = o.h - 8; }
    else { ox = o.x + 2; ow = o.w - 4; oy = 0; oh = o.bottom; }
    return ax < ox + ow && ax + aw > ox && ay < oy + oh && ay + ah > oy;
  }

  function loop(ts) {
    if (S.state !== 'run') { S.raf = 0; return; }
    var dt = (ts - S.lastTs) / 1000;
    S.lastTs = ts;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;   // a stalled tab must not teleport the world
    S.acc += dt;
    while (S.acc >= STEP && S.state === 'run') {
      step(STEP, false);
      S.acc -= STEP;
    }
    if (S.state !== 'run') { S.raf = 0; return; }
    draw();
    renderHud();
    S.raf = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
  }

  /* ---------- drawing ---------- */
  var C = {
    mint: '#38f2c7', mintDeep: '#14b896', mintSoft: '#a6fbe8',
    coral: '#ff7a6b', coralSoft: '#ffb3a8', gold: '#ffd76a',
    ink: '#f1f5f9', night: '#050a0c'
  };

  /* sky bands: daylight (0) → sunset (1) → neon night (2). Colours stay inside
     the game's own palette (mint, coral, gold); the board above them is CSS.
     v1.2.0 adds cloud/ray/ridge/haze tones for the multi-layer parallax sky. */
  var ZONES = [
    {
      skyTop: '#0b3145', skyMid: '#1a5b6c', skyLow: '#3a928c',
      sun: '#ffe7a3', sunCore: '#fff7dc', sunR: 15, sunX: 0.82, sunY: 50,
      far: '#103640', near: '#0c2a34', win: 'rgba(255, 244, 200, .42)', winFar: 'rgba(255, 244, 200, .2)',
      groundTop: '#0c302e', groundLow: '#051412', stripe: 'rgba(56, 242, 199, .14)', line: '#38f2c7',
      cloud: '#d9fff4', ray: '#ffe7a3', ridge: '#155760', ridge2: '#0f4650', haze: '#3a928c'
    },
    {
      skyTop: '#2a1236', skyMid: '#70284a', skyLow: '#d95f45',
      sun: '#ff9d5c', sunCore: '#ffd49a', sunR: 22, sunX: 0.8, sunY: 132,
      far: '#2a1631', near: '#1b0d23', win: 'rgba(255, 214, 150, .5)', winFar: 'rgba(255, 214, 150, .22)',
      groundTop: '#1c1021', groundLow: '#08060b', stripe: 'rgba(255, 190, 140, .12)', line: '#38f2c7',
      cloud: '#ffd0a6', ray: '#ffb37a', ridge: '#3a1c3d', ridge2: '#2a1230', haze: '#d95f45'
    },
    {
      skyTop: '#050b10', skyMid: '#0a1a1d', skyLow: '#0f2a28',
      sun: '#a6fbe8', sunCore: '#d9fff5', sunR: 16, sunX: 0.86, sunY: 54,
      far: '#091417', near: '#0c1c1f', win: 'rgba(166, 251, 232, .42)', winFar: 'rgba(166, 251, 232, .2)',
      groundTop: '#0b1f1d', groundLow: '#040809', stripe: 'rgba(56, 242, 199, .1)', line: '#38f2c7',
      cloud: '#8fe8d6', ray: '#a6fbe8', ridge: '#08171b', ridge2: '#061114', haze: '#0f2a28'
    }
  ];

  function parseCol(c) {
    if (!c) return [0, 0, 0, 1];
    if (c.charAt(0) === '#') {
      var h = c.slice(1);
      if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    }
    var m = c.match(/[\d.]+/g) || [];
    return [Number(m[0]) || 0, Number(m[1]) || 0, Number(m[2]) || 0, m[3] === undefined ? 1 : Number(m[3])];
  }

  function mixCol(a, b, k) {
    var x = parseCol(a), y = parseCol(b);
    k = Math.max(0, Math.min(1, k));
    return 'rgba(' + Math.round(x[0] + (y[0] - x[0]) * k) + ',' + Math.round(x[1] + (y[1] - x[1]) * k) + ',' +
      Math.round(x[2] + (y[2] - x[2]) * k) + ',' + (x[3] + (y[3] - x[3]) * k).toFixed(2) + ')';
  }

  function withAlpha(col, a) {
    var p = parseCol(col);
    return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')';
  }

  function paletteNow() {
    var zf = zoneFloatAt(metres());
    var i = Math.min(1, Math.floor(zf));
    var k = zf - i;
    var a = ZONES[i], b = ZONES[i + 1];
    function c(n) { return mixCol(a[n], b[n], k); }
    function n(n2) { return a[n2] + (b[n2] - a[n2]) * k; }
    return {
      skyTop: c('skyTop'), skyMid: c('skyMid'), skyLow: c('skyLow'),
      sun: c('sun'), sunCore: c('sunCore'),
      far: c('far'), near: c('near'), win: c('win'), winFar: c('winFar'),
      groundTop: c('groundTop'), groundLow: c('groundLow'), stripe: c('stripe'), line: c('line'),
      cloud: c('cloud'), ray: c('ray'), ridge: c('ridge'), ridge2: c('ridge2'), haze: c('haze'),
      sunR: n('sunR'), sunX: n('sunX'), sunY: n('sunY'),
      night: Math.max(0, Math.min(1, zf - 1)),
      day: Math.max(0, Math.min(1, 1 - zf))
    };
  }

  /* soft drifting clouds — 6 puffs seeded per layout, each on its own slow parallax drift */
  function drawClouds(W, P) {
    if (!S.clouds) return;
    var span = W + 220;
    for (var i = 0; i < S.clouds.length; i++) {
      var c = S.clouds[i];
      var x = ((c.fx * span - S.scroll * c.k) % span + span) % span - 110;
      var y = c.y;
      ctx.globalAlpha = c.a;
      ctx.fillStyle = P.cloud;
      ctx.beginPath();
      ctx.ellipse(x, y, c.w * 0.5, c.h * 0.42, 0, 0, 6.283); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - c.w * 0.24, y + c.h * 0.12, c.w * 0.3, c.h * 0.34, 0, 0, 6.283); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + c.w * 0.22, y + c.h * 0.14, c.w * 0.28, c.h * 0.3, 0, 0, 6.283); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + c.w * 0.04, y - c.h * 0.22, c.w * 0.24, c.h * 0.34, 0, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* sun / moon light shafts fanning out across the sky (very soft, additive) */
  function drawRays(sunx, suny, W, P) {
    if (reduceMotion && S.elapsed === 0) { /* still draws one static fan on the idle frame */ }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var sway = Math.sin(S.elapsed * 0.35 + S.scroll * 0.002) * 0.09;
    var alpha = 0.1 + 0.08 * P.day + 0.05 * P.night;
    for (var i = 0; i < 4; i++) {
      var ang = (i - 1.5) * 0.42 + 0.6 + sway * (i % 2 ? 1 : -1);
      var len = 150 + (i % 2) * 46;
      ctx.save();
      ctx.translate(sunx, suny);
      ctx.rotate(ang);
      var g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, withAlpha(P.ray, alpha));
      g.addColorStop(1, withAlpha(P.ray, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-3, 0);
      ctx.lineTo(-len * 0.22, len);
      ctx.lineTo(len * 0.22, len);
      ctx.lineTo(3, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /* rolling far hills: two silhouette ridges that slide at their own pace behind the city */
  function drawRidges(W, P) {
    drawRidge(W, P.ridge, GY - 30, 15, 0.05, 190, 0.42);
    drawRidge(W, P.ridge2, GY - 12, 11, 0.09, 140, 0.62);
  }

  function drawRidge(W, color, baseY, amp, k, lam, alpha) {
    var off = (S.scroll * k) % 100000;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-4, GY + 2);
    for (var x = -4; x <= W + 4; x += 14) {
      var wx = x + off;
      var y = baseY - (Math.sin(wx / lam) * amp + Math.sin(wx / (lam * 0.41) + 1.2) * amp * 0.45 + amp);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 4, GY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* horizon haze band — blends the city into the ground and gives the sky depth */
  function drawHaze(W, P) {
    var g = ctx.createLinearGradient(0, GY - 78, 0, GY);
    g.addColorStop(0, withAlpha(P.haze, 0));
    g.addColorStop(1, withAlpha(P.haze, 0.34));
    ctx.fillStyle = g;
    ctx.fillRect(-4, GY - 78, W + 8, 78);
  }

  function drawVignette(W) {
    var cx = W * 0.5, cy = GY * 0.55, r = Math.max(W * 0.72, GY * 1.05);
    var g = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
    if (!g || !g.addColorStop) return;   /* no-op canvas (unit-test fake) */
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.3)');
    ctx.fillStyle = g;
    ctx.fillRect(-6, -6, W + 12, H + 12);
  }

  function draw() {
    var s = S.scale * S.dpr;
    var shx = 0, shy = 0;
    if (S.shake > 0 && !reduceMotion) {
      shx = (Math.random() - 0.5) * 8 * S.shake / 0.35;
      shy = (Math.random() - 0.5) * 6 * S.shake / 0.35;
    }
    ctx.setTransform(s, 0, 0, s, shx * s, shy * s);
    var W = S.W;
    var P = paletteNow();

    /* sky: deep top → glowing horizon (daylight → sunset → neon night) */
    var g = ctx.createLinearGradient(0, 0, 0, GY);
    g.addColorStop(0, P.skyTop);
    g.addColorStop(0.52, P.skyMid);
    g.addColorStop(0.86, P.skyLow);
    g.addColorStop(1, mixCol(P.skyLow, P.sun, 0.34));
    ctx.fillStyle = g;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    /* stars fade in with the neon night */
    if (P.night > 0.02 && S.stars) {
      ctx.fillStyle = '#a6fbe8';
      for (var st = 0; st < S.stars.length; st++) {
        var sr = S.stars[st];
        ctx.globalAlpha = P.night * (0.3 + 0.5 * Math.abs(Math.sin(S.elapsed * 1.4 + sr.tw)));
        ctx.fillRect(sr.x, sr.y, sr.r, sr.r);
      }
      ctx.globalAlpha = 1;
    }

    /* sun high (day) → low sun (sunset) → crescent moon (night) */
    var sunx = W * P.sunX, suny = P.sunY, sunr = P.sunR;
    var pulse = 1 + 0.06 * Math.sin(S.elapsed * 1.7);
    drawRays(sunx, suny, W, P);
    ctx.fillStyle = P.sun;
    ctx.globalAlpha = 0.1;
    ctx.beginPath(); ctx.arc(sunx, suny, sunr * 3.1 * pulse, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 0.17;
    ctx.beginPath(); ctx.arc(sunx, suny, sunr * 2.1 * pulse, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.beginPath(); ctx.arc(sunx, suny, sunr * 1.45, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = P.sunCore;
    ctx.beginPath(); ctx.arc(sunx, suny, sunr, 0, 6.283); ctx.fill();
    if (P.night > 0.01) {
      ctx.globalAlpha = P.night;
      ctx.fillStyle = P.skyTop;
      ctx.beginPath(); ctx.arc(sunx + sunr * 0.44, suny - sunr * 0.28, sunr * 0.9, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* clouds → far ridges → skyline → horizon haze, back to front */
    drawClouds(W, P);
    drawRidges(W, P);

    if (S.skyline) {
      for (var L = 0; L < S.skyline.length; L++) drawLayer(S.skyline[L], L, W, P);
    }
    drawHaze(W, P);

    /* ground */
    var gg = ctx.createLinearGradient(0, GY, 0, H);
    gg.addColorStop(0, P.groundTop);
    gg.addColorStop(1, P.groundLow);
    ctx.fillStyle = gg;
    ctx.fillRect(-10, GY, W + 20, H - GY + 10);
    /* a soft band of light just under the horizon line */
    var gl = ctx.createLinearGradient(0, GY, 0, GY + 16);
    gl.addColorStop(0, withAlpha(P.line, 0.2));
    gl.addColorStop(1, withAlpha(P.line, 0));
    ctx.fillStyle = gl;
    ctx.fillRect(-4, GY, W + 8, 16);
    /* moving floor stripes */
    ctx.strokeStyle = P.stripe;
    ctx.lineWidth = 1;
    var off = S.scroll % 40;
    ctx.beginPath();
    for (var x = -off; x < W + 40; x += 40) {
      ctx.moveTo(x, GY + 2);
      ctx.lineTo(x - 30, H);
    }
    ctx.moveTo(0, GY + 22); ctx.lineTo(W, GY + 22);
    ctx.stroke();
    /* dashed lane markers scrolling along the floor */
    ctx.strokeStyle = withAlpha(P.line, 0.2);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    var dashOff = S.scroll % 34;
    for (var dx = -dashOff; dx < W + 20; dx += 34) {
      ctx.moveTo(dx, GY + 12); ctx.lineTo(dx + 16, GY + 12);
    }
    ctx.stroke();

    /* pits cut the floor */
    for (var i = 0; i < S.obstacles.length; i++) {
      var o = S.obstacles[i];
      if (o.type !== 'pit') continue;
      if (S.feverLeft > 0) {
        ctx.fillStyle = 'rgba(56, 242, 199, .22)';
        ctx.fillRect(o.x, GY, o.w, 6);
        ctx.fillStyle = 'rgba(255, 215, 106, .4)';
        ctx.fillRect(o.x, GY, o.w, 1.5);
        continue;
      }
      ctx.fillStyle = C.night;
      ctx.fillRect(o.x, GY - 1, o.w, H - GY + 2);
      ctx.fillStyle = 'rgba(255, 122, 107, .16)';
      ctx.fillRect(o.x, GY + 10, o.w, H - GY);
      /* glowing coral lips on both edges */
      ctx.fillStyle = C.coral;
      ctx.fillRect(o.x - 2, GY - 1, 3, 12);
      ctx.fillRect(o.x + o.w - 1, GY - 1, 3, 12);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(o.x - 4, GY - 1, 7, 3);
      ctx.fillRect(o.x + o.w - 3, GY - 1, 7, 3);
      ctx.globalAlpha = 1;
    }

    /* the neon ground line, broken over each pit */
    ctx.strokeStyle = P.line;
    ctx.lineWidth = 2;
    ctx.shadowColor = P.line;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    var cx = -10;
    var pits = [];
    for (var p = 0; p < S.obstacles.length; p++) if (S.obstacles[p].type === 'pit' && S.feverLeft <= 0) pits.push(S.obstacles[p]);
    pits.sort(function (a, b) { return a.x - b.x; });
    for (var q = 0; q < pits.length; q++) {
      ctx.moveTo(cx, GY); ctx.lineTo(pits[q].x, GY);
      cx = pits[q].x + pits[q].w;
    }
    ctx.moveTo(cx, GY); ctx.lineTo(W + 10, GY);
    ctx.stroke();
    ctx.shadowBlur = 0;

    /* coins: mint gems with a shine bead that turns as they spin */
    for (var c = 0; c < S.coinsList.length; c++) {
      var cn = S.coinsList[c];
      if (cn.taken || cn.x < -12 || cn.x > W + 12) continue;
      var sx = Math.abs(Math.cos(cn.spin)) * 0.75 + 0.25;
      ctx.save();
      ctx.translate(cn.x, cn.y);
      ctx.fillStyle = 'rgba(56, 242, 199, .2)';
      ctx.beginPath(); ctx.arc(0, 0, 10.5 + Math.sin(cn.spin * 0.7) * 0.9, 0, 6.283); ctx.fill();
      ctx.scale(sx, 1);
      ctx.fillStyle = C.mintSoft;
      ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = C.mint;
      ctx.beginPath(); ctx.arc(0, 0, 5.3, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#0a2c25';
      ctx.fillRect(-1.2, -3.5, 2.4, 7);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath(); ctx.ellipse(-2, -3.2, 1.7, 1.1, -0.5, 0, 6.283); ctx.fill();
      ctx.restore();
    }

    /* obstacles */
    for (var k = 0; k < S.obstacles.length; k++) {
      var ob = S.obstacles[k];
      if (ob.dead || ob.x > W + 60 || ob.x + ob.w < -60) continue;
      if (ob.type === 'spike') drawSpikes(ob.x, GY, ob.w, ob.h, 2);
      else if (ob.type === 'double') {
        drawPillar(ob.x, GY - ob.h / 2, ob.w, ob.h / 2);
        drawSpikes(ob.x, GY - ob.h / 2, ob.w, ob.h / 2 - 8, 2);
        drawPillar(ob.x, GY - 4, ob.w, 4);
        drawSpikes(ob.x - 2, GY, ob.w + 4, 20, 3);
      } else if (ob.type === 'bar') drawBar(ob);
    }

    /* fever speed lines */
    if (S.feverLeft > 0 && !reduceMotion) {
      ctx.strokeStyle = 'rgba(255, 215, 106, .38)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var n = 0; n < 8; n++) {
        var ly = 24 + ((n * 53 + Math.floor(S.scroll)) % 196);
        var lx = (W - ((S.scroll * 1.6 + n * 97) % (W + 120)));
        var llen = 34 + (n % 3) * 16;
        ctx.moveTo(lx, ly); ctx.lineTo(lx + llen, ly);
      }
      ctx.stroke();
      /* warm golden rim around the whole board while FEVER burns */
      var fg = ctx.createLinearGradient(0, 0, 0, H);
      fg.addColorStop(0, 'rgba(255, 215, 106, .12)');
      fg.addColorStop(0.5, 'rgba(255, 215, 106, 0)');
      fg.addColorStop(1, 'rgba(255, 215, 106, .14)');
      ctx.fillStyle = fg;
      ctx.fillRect(-4, -4, W + 8, 10);
      ctx.fillRect(-4, H - 6, W + 8, 10);
    }

    /* particles + fever afterimages behind the runner */
    drawParts('trail');
    if (!reduceMotion) drawTrail();
    drawRunner();
    drawParts('fx');

    drawVignette(W);

    /* score pops */
    ctx.textAlign = 'center';
    ctx.font = '800 12px ui-sans-serif, system-ui, sans-serif';
    for (var r = 0; r < S.pops.length; r++) {
      var pp = S.pops[r];
      ctx.globalAlpha = Math.max(0, Math.min(1, pp.life / 0.4));
      if (pp.kind === 'fever') {
        ctx.font = '900 20px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = C.gold;
      } else if (pp.kind === 'best') {
        ctx.font = '900 18px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = C.gold;
      } else if (pp.kind === 'near') {
        ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = C.gold;
      } else if (pp.kind === 'combo') {
        ctx.font = '900 15px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = C.gold;
      } else if (pp.kind === 'zone') {
        ctx.font = '800 15px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = C.mintSoft;
      } else {
        ctx.font = '800 12px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = C.mint;
      }
      /* a dark under-stroke keeps the gold/mint pops readable over bright sky */
      if (pp.kind !== 'mint') {
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(4, 14, 16, .6)';
        ctx.strokeText(pp.text, pp.x, pp.y);
      }
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;
  }

  /* FEVER afterimages: faded bodies of where Minto was a moment ago, gold and
     mint alternating, drifting behind the runner. */
  function drawTrail() {
    var n = S.trail.length;
    if (!n) return;
    for (var i = 0; i < n; i++) {
      var g = S.trail[i];
      var a = Math.max(0, g.life / g.max);
      var k = n - i;
      var gx = X0 - k * 10;
      var gy = g.y - g.h;
      var rad = Math.min(g.w, g.h) * 0.42;
      ctx.globalAlpha = a * 0.32;
      ctx.fillStyle = (i % 2) ? C.mint : C.gold;
      ctx.beginPath();
      ctx.moveTo(gx + rad, gy);
      ctx.lineTo(gx + g.w - rad, gy);
      ctx.quadraticCurveTo(gx + g.w, gy, gx + g.w, gy + rad);
      ctx.lineTo(gx + g.w, g.y - 3);
      ctx.quadraticCurveTo(gx + g.w, g.y, gx + g.w - 4, g.y);
      ctx.lineTo(gx + 4, g.y);
      ctx.quadraticCurveTo(gx, g.y, gx, g.y - 3);
      ctx.lineTo(gx, gy + rad);
      ctx.quadraticCurveTo(gx, gy, gx + rad, gy);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLayer(layer, L, W, P) {
    var shift = (S.scroll * layer.k) % layer.span;
    var base = GY;
    for (var rep = 0; rep < 2; rep++) {
      var ox = -shift + rep * layer.span;
      for (var i = 0; i < layer.list.length; i++) {
        var b = layer.list[i];
        var x = ox + b.x;
        if (x > W + 4 || x + b.w < -4) continue;
        /* body with a faint vertical shade (roof lighter, base darker) */
        ctx.fillStyle = L ? P.near : P.far;
        ctx.fillRect(x, base - b.h, b.w, b.h);
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (L ? 0.06 : 0.04) + ')';
        ctx.fillRect(x, base - b.h, b.w, Math.max(2, b.h * 0.04));
        /* roof rim light */
        ctx.fillStyle = P.winFar;
        ctx.fillRect(x, base - b.h, b.w, 1.5);
        /* a soft vertical edge highlight on the left face */
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (L ? 0.035 : 0.02) + ')';
        ctx.fillRect(x, base - b.h, 1.2, b.h);
        /* windows */
        var cols = Math.max(1, Math.floor((b.w - 6) / 8));
        var rows = Math.min(6, Math.floor((b.h - 12) / 12));
        var n = 0;
        for (var r = 0; r < rows; r++) {
          for (var c = 0; c < cols; c++) {
            if (b.lit[(n++) % b.lit.length]) {
              ctx.fillStyle = L ? P.win : P.winFar;
              ctx.fillRect(x + 4 + c * 8, base - b.h + 8 + r * 12, 3, 4);
            }
          }
        }
        /* blinking rooftop beacon on the near layer */
        if (L && b.lit[0]) {
          var tw = 0.45 + 0.55 * Math.abs(Math.sin(S.elapsed * 2.2 + b.x * 0.07));
          ctx.globalAlpha = tw;
          ctx.fillStyle = C.coral;
          ctx.fillRect(x + b.w * 0.5 - 1, base - b.h - 4, 2, 4);
          ctx.globalAlpha = 1;
        }
        if (b.sign) {
          ctx.strokeStyle = 'rgba(255, 122, 107, .55)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + 4, base - b.h - 10, Math.min(24, b.w - 8), 7);
        }
      }
    }
  }

  function drawSpikes(x, baseY, w, h, n) {
    var sg = ctx.createLinearGradient(0, baseY - h, 0, baseY);
    sg.addColorStop(0, '#ffb0a2');
    sg.addColorStop(0.45, C.coral);
    sg.addColorStop(1, '#b9423a');
    ctx.fillStyle = sg;
    ctx.shadowColor = C.coral;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    var sw = w / n;
    for (var i = 0; i < n; i++) {
      ctx.moveTo(x + i * sw, baseY);
      ctx.lineTo(x + i * sw + sw / 2, baseY - h);
      ctx.lineTo(x + (i + 1) * sw, baseY);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    /* glassy highlight facets on the lit side of each tooth */
    ctx.fillStyle = 'rgba(255, 235, 230, .8)';
    for (var j = 0; j < n; j++) {
      ctx.beginPath();
      ctx.moveTo(x + j * sw + sw / 2, baseY - h + 2);
      ctx.lineTo(x + j * sw + sw / 2 - 2.2, baseY - h * 0.45);
      ctx.lineTo(x + j * sw + sw / 2, baseY - h * 0.45);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(x + j * sw + sw / 2 + 1, baseY - h + 5);
      ctx.lineTo(x + j * sw + sw / 2 + 1.2, baseY - h * 0.3);
      ctx.lineTo(x + j * sw + sw / 2 - 1, baseY - h * 0.3);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    /* dark seam under the teeth */
    ctx.fillStyle = 'rgba(80, 20, 16, .55)';
    ctx.fillRect(x, baseY - 1.5, w, 1.5);
  }

  function drawPillar(x, y, w, h) {
    var pg = ctx.createLinearGradient(x, 0, x + w, 0);
    pg.addColorStop(0, '#3d1712');
    pg.addColorStop(0.5, '#2a0f0c');
    pg.addColorStop(1, '#1d0a08');
    ctx.fillStyle = pg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255, 122, 107, .75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    /* inner bevel + rivets */
    ctx.fillStyle = 'rgba(255, 179, 168, .22)';
    ctx.fillRect(x + 2, y + 2, w - 4, 1.4);
    ctx.fillStyle = 'rgba(255, 179, 168, .5)';
    ctx.beginPath(); ctx.arc(x + 4.5, y + h - 4.5, 1.3, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w - 4.5, y + h - 4.5, 1.3, 0, 6.283); ctx.fill();
  }

  function drawBar(o) {
    var x = o.x, w = o.w, bot = o.bottom;
    /* chains from the top */
    ctx.strokeStyle = 'rgba(255, 179, 168, .45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 8, 0); ctx.lineTo(x + 8, bot - 34);
    ctx.moveTo(x + w - 8, 0); ctx.lineTo(x + w - 8, bot - 34);
    ctx.stroke();
    /* chain links */
    ctx.fillStyle = 'rgba(255, 179, 168, .55)';
    for (var ly = 6; ly < bot - 38; ly += 12) {
      ctx.fillRect(x + 6.5, ly, 3, 4);
      ctx.fillRect(x + w - 9.5, ly, 3, 4);
    }
    /* the sign itself: dark glass with a coral glow */
    var bg = ctx.createLinearGradient(0, bot - 34, 0, bot);
    bg.addColorStop(0, '#3d1712');
    bg.addColorStop(0.5, '#2a0f0c');
    bg.addColorStop(1, '#1b0907');
    ctx.fillStyle = bg;
    ctx.fillRect(x, bot - 34, w, 34);
    ctx.shadowColor = C.coral;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = C.coral;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, bot - 33, w - 2, 32);
    ctx.shadowBlur = 0;
    /* glass sheen across the top half */
    ctx.fillStyle = 'rgba(255, 210, 203, .1)';
    ctx.fillRect(x + 3, bot - 31, w - 6, 12);
    /* hazard stripes along the bottom edge */
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, bot - 10, w - 4, 8);
    ctx.clip();
    ctx.fillStyle = C.coral;
    for (var i = -10; i < w; i += 10) {
      ctx.beginPath();
      ctx.moveTo(x + i, bot - 2);
      ctx.lineTo(x + i + 5, bot - 2);
      ctx.lineTo(x + i + 11, bot - 10);
      ctx.lineTo(x + i + 6, bot - 10);
      ctx.fill();
    }
    ctx.restore();
    /* a down arrow: "go under" */
    ctx.fillStyle = C.coralSoft;
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 6, bot - 27);
    ctx.lineTo(x + w / 2 + 6, bot - 27);
    ctx.lineTo(x + w / 2, bot - 18);
    ctx.fill();
    /* corner rivets */
    ctx.fillStyle = 'rgba(255, 200, 190, .55)';
    ctx.beginPath(); ctx.arc(x + 5, bot - 5, 1.3, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w - 5, bot - 5, 1.3, 0, 6.283); ctx.fill();
  }

  function drawParts(which) {
    for (var i = 0; i < S.parts.length; i++) {
      var p = S.parts[i];
      var isTrail = p.kind === 'trail' || p.kind === 'dust';
      if ((which === 'trail') !== isTrail) continue;
      var a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      if (p.kind === 'ring') {
        ctx.strokeStyle = C.mintSoft;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - a) * 10, 0, 6.283); ctx.stroke();
      } else if (p.kind === 'ground') {
        ctx.strokeStyle = 'rgba(166, 251, 232, .42)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(p.x + 14, GY + 3, p.size + (1 - a) * 20, 2.5 + (1 - a) * 2, 0, 0, 6.283); ctx.stroke();
      } else {
        ctx.fillStyle = p.kind === 'coral' ? C.coral : p.kind === 'gold' ? C.gold : (p.kind === 'dust' ? 'rgba(166, 251, 232, .5)' : C.mint);
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* Minto: an original mint jelly — a soft rounded body, two eyes and a leaf.
     Squash on landing, stretch on the way up, a flat dash while sliding.
     v1.2.0: deeper jelly gloss, rim light, cheek blush and a leaf vein. */
  function drawRunner() {
    var hit = S.state === 'over' && S.cause;
    var w = S.sliding ? SLIDE_W : RUN_W;
    var h = S.sliding ? SLIDE_H : RUN_H;
    var sq = S.squash;
    if (!S.onGround && !S.sliding) {
      var st = Math.max(-0.18, Math.min(0.12, -S.vy / 4200));
      sq = Math.min(sq, -st);
    }
    var dw = w * (1 + sq * 0.5);
    var dh = h * (1 - sq * 0.5);
    var bob = (S.onGround && !S.sliding && S.state === 'run') ? Math.abs(Math.sin(S.phase)) * 1.6 : 0;
    var x = X0 + (w - dw) / 2;
    var y = S.y - dh - bob;

    /* shadow on the floor */
    if (S.y <= GY + 2 || supported()) {
      var air = Math.max(0, GY - S.y);
      ctx.fillStyle = 'rgba(0, 0, 0, ' + Math.max(0.12, 0.4 - air / 400).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(X0 + w / 2, GY + 2, Math.max(6, w / 2 - air / 12), 3, 0, 0, 6.283);
      ctx.fill();
    }

    /* fever glow: mint halo + inner gold heat */
    if (S.feverLeft > 0) {
      ctx.fillStyle = 'rgba(56, 242, 199, .22)';
      ctx.beginPath(); ctx.arc(x + dw / 2, y + dh / 2, Math.max(dw, dh) * 0.95, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255, 215, 106, .2)';
      ctx.beginPath(); ctx.arc(x + dw / 2, y + dh / 2, Math.max(dw, dh) * 0.68, 0, 6.283); ctx.fill();
    }

    /* feet (running) */
    if (S.onGround && !S.sliding) {
      var f = Math.sin(S.phase * 2);
      ctx.fillStyle = hit ? '#b24a3f' : C.mintDeep;
      ctx.beginPath(); ctx.ellipse(x + dw * 0.3 + f * 3, S.y - 1.5, 5, 3, 0, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + dw * 0.72 - f * 3, S.y - 1.5, 5, 3, 0, 0, 6.283); ctx.fill();
    }

    /* body */
    var body = ctx.createLinearGradient(0, y, 0, y + dh);
    if (hit) {
      body.addColorStop(0, '#ffd2cb');
      body.addColorStop(1, C.coral);
    } else {
      body.addColorStop(0, '#f2fffb');
      body.addColorStop(0.4, '#9cfbe6');
      body.addColorStop(0.78, '#38f2c7');
      body.addColorStop(1, C.mintDeep);
    }
    ctx.fillStyle = body;
    var rad = Math.min(dw, dh) * 0.42;
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + dw - rad, y);
    ctx.quadraticCurveTo(x + dw, y, x + dw, y + rad);
    ctx.lineTo(x + dw, y + dh - 3);
    ctx.quadraticCurveTo(x + dw, y + dh, x + dw - 4, y + dh);
    ctx.lineTo(x + 4, y + dh);
    ctx.quadraticCurveTo(x, y + dh, x, y + dh - 3);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.fill();
    ctx.strokeStyle = hit ? '#ffb3a8' : '#c9fff3';
    ctx.lineWidth = 1;
    ctx.stroke();
    /* bottom bounce light */
    if (!hit) {
      ctx.fillStyle = 'rgba(255, 255, 255, .16)';
      ctx.beginPath(); ctx.ellipse(x + dw * 0.5, y + dh - 4, dw * 0.32, 2.4, 0, 0, 6.283); ctx.fill();
    }
    /* jelly shine: main highlight + a second small glint */
    ctx.fillStyle = 'rgba(255, 255, 255, .62)';
    ctx.beginPath(); ctx.ellipse(x + dw * 0.28, y + dh * 0.22, dw * 0.11, dh * 0.085, -0.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, .45)';
    ctx.beginPath(); ctx.ellipse(x + dw * 0.24, y + dh * 0.42, dw * 0.045, dh * 0.05, -0.5, 0, 6.283); ctx.fill();

    /* eyes look ahead; closed lines on a crash */
    var ey = y + dh * (S.sliding ? 0.42 : 0.4);
    var ex1 = x + dw * 0.52, ex2 = x + dw * 0.8;
    if (hit) {
      ctx.strokeStyle = '#2a0f0c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ex1 - 2.5, ey - 2.5); ctx.lineTo(ex1 + 2.5, ey + 2.5);
      ctx.moveTo(ex1 + 2.5, ey - 2.5); ctx.lineTo(ex1 - 2.5, ey + 2.5);
      ctx.moveTo(ex2 - 2.5, ey - 2.5); ctx.lineTo(ex2 + 2.5, ey + 2.5);
      ctx.moveTo(ex2 + 2.5, ey - 2.5); ctx.lineTo(ex2 - 2.5, ey + 2.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#04120e';
      var eh = S.sliding ? 2.6 : 4;
      ctx.beginPath(); ctx.ellipse(ex1, ey, 2.4, eh, 0, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.ellipse(ex2, ey, 2.4, eh, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ex1 + 0.4, ey - eh + 1, 1.2, 1.4);
      ctx.fillRect(ex2 + 0.4, ey - eh + 1, 1.2, 1.4);
      /* cheek blush and a tiny smile */
      if (!S.sliding && !hit) {
        ctx.fillStyle = 'rgba(255, 138, 128, .4)';
        ctx.beginPath(); ctx.ellipse(x + dw * 0.88, ey + 6.2, 2.6, 1.6, 0, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(4, 18, 14, .75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x + dw * 0.62, ey + 5.4, 2.6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
    }

    /* leaf on top, swaying with the run */
    var lx = x + dw * 0.42, ly = y + 1;
    var sway = Math.sin(S.phase * 1.3) * 0.25 - (S.onGround ? 0 : S.vy / 2400);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(-0.5 + sway);
    ctx.fillStyle = hit ? C.coral : C.mint;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-3, -9, 2, -13);
    ctx.quadraticCurveTo(7, -8, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(4, 48, 38, .4)';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(0.6, -2); ctx.quadraticCurveTo(1.2, -6.5, 2, -11); ctx.stroke();
    ctx.restore();
  }

  /* ---------- HUD ---------- */
  function renderHud() {
    var scoreStr = String(S.score);
    if (scoreVal.textContent !== scoreStr) {
      scoreVal.textContent = scoreStr;
      scoreVal.classList.remove('is-bump');
      void scoreVal.offsetWidth;
      scoreVal.classList.add('is-bump');
    }
    distLine.textContent = t('hud.dist', { m: metres() });
    bestVal.textContent = S.best > 0 ? String(S.best) : '—';
    speedVal.textContent = String(speedLevel());
    coinVal.textContent = String(S.coins);
    var fv = S.feverLeft > 0 ? (S.feverLeft / FEVER_FOR) : Math.min(1, S.feverGauge / FEVER_AT);
    coinChip.style.setProperty('--fv', fv.toFixed(3));
    coinChip.classList.toggle('is-fever', S.feverLeft > 0);
    feverChip.hidden = !(S.feverLeft > 0);
    var comboOn = S.combo >= 2 && S.feverLeft <= 0;
    if (comboChip) comboChip.hidden = !comboOn;
    if (comboOn && comboTag) comboTag.textContent = t('hud.combo', { n: S.combo });
    if (bestVal) bestVal.classList.toggle('is-beat', S.beatBest);
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', S.muted ? 'false' : 'true');
      soundBtn.setAttribute('aria-label', S.muted ? t('a11y.soundOn') : t('a11y.soundOff'));
      soundBtn.classList.toggle('is-muted', S.muted);
    }
  }

  function showOnly(kind) {
    boardOv.classList.toggle('hidden', !kind);
    ovStart.classList.toggle('hidden', kind !== 'start');
    ovCount.classList.toggle('hidden', kind !== 'count');
    ovPause.classList.toggle('hidden', kind !== 'pause');
    ovResult.classList.toggle('hidden', kind !== 'result');
  }

  function renderCount() { countNum.textContent = String(S.countVal); }

  function fillResult() {
    resultScore.textContent = t('result.score', { score: S.score });
    resultDist.textContent = t('result.dist', { m: metres() });
    resultCoins.textContent = t('result.coins', { n: S.coins });
    resultBest.textContent = t('result.best', { best: S.best });
    if (resultExtra) resultExtra.textContent = t('result.extra', { combo: S.bestCombo, near: S.nears });
    newBestBadge.textContent = t('result.newBest');
    newBestBadge.hidden = !S.newBest;
    overHint.textContent = t('over.hint');
  }

  function showResult() {
    fillResult();
    showOnly('result');
    againBtn.disabled = true;
    setTimeout(function () { againBtn.disabled = false; }, 300);
    S.cardAt = Date.now();
  }

  /* ---------- flow ---------- */
  function resetWorld() {
    S.elapsed = 0;
    S.dist = 0;
    S.scroll = 0;
    S.coins = 0;
    S.coinPts = 0;
    S.smashPts = 0;
    S.score = 0;
    S.feverGauge = 0;
    S.feverLeft = 0;
    S.fevers = 0;
    S.newBest = false;
    S.beatBest = false;
    S.bestAtStart = S.best;
    S.cause = '';
    S.combo = 0;
    S.comboTimer = 0;
    S.bestCombo = 0;
    S.nears = 0;
    S.nearPts = 0;
    S.feverPts = 0;
    S.zone = 0;
    S.trail = [];
    S.trailAcc = 0;
    S.y = GY;
    S.vy = 0;
    S.onGround = true;
    S.jumps = 0;
    S.coyote = 0;
    S.buffer = 0;
    S.slideHeld = false;
    S.sliding = false;
    S.squash = 0;
    S.phase = 0;
    S.obstacles = [];
    S.coinsList = [];
    S.parts = [];
    S.pops = [];
    S.cursor = S.W + 120;   // the first stretch is empty floor
    S.lastType = '';
    S.acc = 0;
    S.shake = 0;
    S.cardAt = 0;
    board.classList.remove('is-fever');
    boardPtr = null;
    if (S.seed) rngState = S.seed;
    if (jumpBtn) jumpBtn.classList.remove('is-down');
    if (slideBtn) slideBtn.classList.remove('is-down');
    draw();
    renderHud();
  }

  function clearCd() {
    for (var i = 0; i < S.cdTimers.length; i++) clearTimeout(S.cdTimers[i]);
    S.cdTimers = [];
  }

  function beginCountdown() {
    clearCd();
    showOnly('count');
    S.state = 'countdown';
    S.countVal = 3;
    renderCount();
    if (Sfx) { Sfx.unlock(); if (Sfx.count) Sfx.count(false); }
    S.cdTimers.push(setTimeout(function () { S.countVal = 2; renderCount(); if (Sfx && Sfx.count) Sfx.count(false); }, COUNT_STEP));
    S.cdTimers.push(setTimeout(function () { S.countVal = 1; renderCount(); if (Sfx && Sfx.count) Sfx.count(false); }, COUNT_STEP * 2));
    S.cdTimers.push(setTimeout(function () { clearCd(); beginRun(); }, COUNT_STEP * 3));
  }

  function beginRun() {
    S.state = 'run';
    S.lastTs = performance.now();
    S.acc = 0;
    showOnly(null);
    renderHud();
    if (Sfx && Sfx.count) Sfx.count(true);
    liveText.textContent = t('a11y.boardRun');
    if (!S.raf) S.raf = requestAnimationFrame(loop);
  }

  function startRun() {
    resetWorld();
    S.plays += 1;
    save();
    if (Sfx) { Sfx.unlock(); if (Sfx.bgm) Sfx.bgm(true); }
    beginCountdown();
    track('game_start', { app: APP });
  }

  function pauseGame() {
    if (S.state !== 'run') return;
    stopLoop();
    S.state = 'paused';
    S.slideHeld = false;
    boardPtr = null;
    if (Sfx && Sfx.bgm) Sfx.bgm(false);
    showOnly('pause');
    pauseBtn.setAttribute('aria-pressed', 'true');
    renderHud();
  }

  function resumeGame() {
    if (S.state !== 'paused') return;
    pauseBtn.setAttribute('aria-pressed', 'false');
    if (Sfx) { Sfx.unlock(); if (Sfx.bgm) Sfx.bgm(true); }
    beginCountdown();
  }

  /* ---------- input ---------- */
  /* One thumb on the board: a tap jumps, and dragging down holds a slide
     (in the air it is the fast dive). Releasing lifts the slide. */
  var boardPtr = null;
  board.addEventListener('pointerdown', function (e) {
    if (e.target && e.target.closest && e.target.closest('button, a')) return;
    if (S.state === 'over') {
      if (Date.now() - S.cardAt >= CARD_TAP_MS && !ovResult.classList.contains('hidden')) startRun();
      return;
    }
    if (S.state === 'run') {
      e.preventDefault();
      pressJump();
      boardPtr = { id: e.pointerId, y: e.clientY, slid: false };
      try { board.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    }
  });
  board.addEventListener('pointermove', function (e) {
    if (!boardPtr || e.pointerId !== boardPtr.id || S.state !== 'run') return;
    if (!boardPtr.slid && (e.clientY - boardPtr.y) > 16) {
      boardPtr.slid = true;
      setSlide(true);
    }
  });
  function boardRelease(e) {
    if (!boardPtr) return;
    if (e && e.pointerId !== undefined && e.pointerId !== boardPtr.id) return;
    if (boardPtr.slid) setSlide(false);
    boardPtr = null;
  }
  board.addEventListener('pointerup', boardRelease);
  board.addEventListener('pointercancel', boardRelease);
  board.addEventListener('lostpointercapture', boardRelease);

  function holdButton(btn, down, up) {
    if (!btn) return;
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
      btn.classList.add('is-down');
      down();
    });
    var release = function () {
      if (!btn.classList.contains('is-down')) return;
      btn.classList.remove('is-down');
      if (up) up();
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    /* keyboard / screen-reader activation */
    btn.addEventListener('click', function (e) {
      if (e.detail === 0) { down(); if (up) setTimeout(up, 260); }
    });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  holdButton(jumpBtn, pressJump, null);
  holdButton(slideBtn, function () { setSlide(true); }, function () { setSlide(false); });

  function isJumpKey(k) { return k === ' ' || k === 'Spacebar' || k === 'ArrowUp' || k === 'w' || k === 'W'; }
  function isSlideKey(k) { return k === 'ArrowDown' || k === 's' || k === 'S'; }

  document.addEventListener('keydown', function (e) {
    /* v1.2.0: 오프닝이 떠 있는 동안에는 게임 키를 받지 않는다(Tab·Esc·Enter는 오프닝이 처리) */
    if (window.RunnerOpening && window.RunnerOpening.isOpen && window.RunnerOpening.isOpen()) return;
    if (e.key === 'Escape') {
      if (S.state === 'run') pauseGame();
      else if (S.state === 'paused') resumeGame();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var onButton = e.target && e.target.closest && e.target.closest('button, a');
    if (isJumpKey(e.key)) {
      if (S.state === 'run') {
        e.preventDefault();
        if (!e.repeat) pressJump();
      } else if ((S.state === 'idle' || (S.state === 'over' && Date.now() - S.cardAt >= CARD_TAP_MS)) && !onButton) {
        e.preventDefault();
        if (!e.repeat) startRun();
      }
    } else if (isSlideKey(e.key)) {
      if (S.state === 'run') { e.preventDefault(); if (!S.slideHeld) setSlide(true); }
    }
  });
  document.addEventListener('keyup', function (e) {
    if (isSlideKey(e.key)) setSlide(false);
  });

  window.addEventListener('blur', function () { if (S.state === 'run') pauseGame(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && S.state === 'run') pauseGame();
  });
  window.addEventListener('resize', function () { layout(); });

  startBtn.addEventListener('click', function () { if (S.state === 'idle' || S.state === 'over') startRun(); });
  againBtn.addEventListener('click', function () {
    if (againBtn.disabled) return;
    startRun();
  });
  resumeBtn.addEventListener('click', resumeGame);
  pauseBtn.addEventListener('click', function () {
    if (S.state === 'run') pauseGame();
    else if (S.state === 'paused') resumeGame();
  });

  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      if (Sfx) {
        Sfx.setMuted(S.muted);
        if (!S.muted) {
          Sfx.unlock();
          if (Sfx.bgm && S.state === 'run') Sfx.bgm(true);
        }
      }
      save();
      renderHud();
    });
  }

  /* v1.2.0: 오프닝이 걷힐 때 — 「시작하기」였으면 바로 첫 판을 시작한다(대기 중일 때만). */
  document.addEventListener('runner:opening-closed', function (e) {
    var d = e && e.detail;
    if (d && d.reason === 'start' && S.state === 'idle') startRun();
  });

  /* ---------- result actions ---------- */
  function shareUrl() {
    try { return window.location.origin + window.location.pathname; }
    catch (e) { return 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/09-mint-runner/'; }
  }

  function copyResult() {
    var text = t('share.text', { score: S.score, m: metres(), url: shareUrl() });
    var done = function () {
      var old = copyBtn.textContent;
      copyBtn.textContent = t('copied');
      setTimeout(function () { copyBtn.textContent = old; }, 1600);
      track('share_result', { app: APP, method: 'clipboard' });
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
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
      done();
    } catch (e) { /* nothing else to try; the card stays on screen */ }
  }

  copyBtn.addEventListener('click', copyResult);

  /* ---------- QA hook (no visible UI) ---------- */
  window.__runner = {
    get state() { return S.state; },
    get speed() { return Math.round(speedNow()); },
    get speedLevel() { return speedLevel(); },
    get score() { return S.score; },
    get coins() { return S.coins; },
    get gauge() { return S.feverGauge; },
    get fever() { return S.feverLeft > 0; },
    get feverLeft() { return Math.round(S.feverLeft * 100) / 100; },
    get distance() { return metres(); },
    get seconds() { return Math.round(S.elapsed * 100) / 100; },
    get y() { return Math.round(S.y * 10) / 10; },
    get ground() { return GY; },
    get onGround() { return S.onGround; },
    get jumps() { return S.jumps; },
    get sliding() { return S.sliding; },
    get cause() { return S.cause; },
    get best() { return S.best; },
    get combo() { return S.combo; },
    get bestCombo() { return S.bestCombo; },
    get nears() { return S.nears; },
    get zone() { return S.zone; },
    get beatBest() { return S.beatBest; },
    get bgm() { return !!(Sfx && Sfx.isBgm && Sfx.isBgm()); },
    get muted() { return S.muted; },
    get obstacles() {
      return S.obstacles.filter(function (o) { return !o.dead; })
        .map(function (o) { return { type: o.type, x: Math.round(o.x), w: o.w }; });
    },
    jump: function () { pressJump(); return true; },
    slide: function (on) { setSlide(on !== false); return true; },
    setSeed: function (n) { seedRng(parseInt(n, 10) || 0); return S.seed; },
    /* spawn(pattern, dx): one obstacle whose left edge is dx units ahead of the
       runner (default 90). pattern: spike | bar | pit | double | coins | fever */
    spawn: function (pattern, dx) {
      var off = (dx === undefined || dx === null) ? 90 : Number(dx);
      if (isNaN(off)) off = 90;
      var x = X0 + RUN_W + off;
      if (pattern === 'coins') { coinLine(x, 5, GY - 9); return true; }
      if (pattern === 'fever') { S.feverGauge = FEVER_AT - 1; coinLine(x, 1, GY - 9); return true; }
      var type = (pattern === 'bar' || pattern === 'pit' || pattern === 'double') ? pattern : 'spike';
      var keepLen = S.coinsList.length;
      placeAt(type, x);
      S.coinsList.length = keepLen;   // a QA spawn carries no coins of its own
      return true;
    },
    /* clear(): drop every obstacle and coin on screen (QA starts from a clean floor) */
    clear: function () {
      S.obstacles = []; S.coinsList = []; S.cursor = S.W + 1500; return true;
    },
    /* tick(ms, live): fast-forward the simulation. By default deaths are off so a
       long jump measures time and score; live=true runs the real rules. */
    tick: function (ms, live) {
      if (S.state !== 'run') return false;
      var n = Math.max(0, Math.round((Number(ms) || 0) / 1000 / STEP));
      for (var i = 0; i < n && S.state === 'run'; i++) step(STEP, !live);
      if (S.state === 'run') { draw(); renderHud(); }
      return true;
    },
    reset: function () {
      clearCd();
      stopLoop();
      S.state = 'idle';
      resetWorld();
      assumeIdle();
      return true;
    }
  };

  function assumeIdle() {
    if (Sfx && Sfx.bgm) Sfx.bgm(false);
    showOnly('start');
    pauseBtn.setAttribute('aria-pressed', 'false');
    renderHud();
  }

  /* ---------- boot ---------- */
  load();
  layout();
  resetWorld();
  if (I18N) {
    I18N.onChange(function () {
      renderHud();
      if (!ovResult.classList.contains('hidden')) fillResult();
    });
  }
  assumeIdle();
})();
