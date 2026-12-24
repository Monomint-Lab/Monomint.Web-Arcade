/* MonoMint · NO.08 닷지 러시 — Game logic (v1.3.0)
   100% vanilla JS, 0 dependencies, localStorage only.
   Loop: idle → countdown → run → (paused) → over.

   v1.3.0 — feel pass (lanes, speeds, spawn rule, shield and the 20s stages are
   the v1.2.1 numbers):
     · GRAZE: a barrier that passes the ship's line in the lane right beside it
       gives GRAZE! +5, a gold spark, +1 graze chain and a zip. A graze chain
       stays alive for 2.5s; 8 grazes inside a chain light FEVER.
     · FEVER (5s): the ship turns gold with a gold afterimage trail, the score
       doubles (time points and orbs ×2, grazes +10), and barriers that hit the
       ship shatter instead of ending the run (+10 each).
     · Stage moods: stage 1 mint night → stage 2 electric blue → stage 3 violet
       overdrive, with a STAGE pop, a chime and a faster grid; a live NEW BEST!
       pop + fanfare the moment the running score passes the previous best.
     · Result card: survival time, orbs, grazes, grade badge (S/A/B/C/D),
       best and NEW BEST. All new effects follow prefers-reduced-motion.
     · One-hand: tap still jumps to the tapped lane; dragging across the board
       now steers lane by lane (8px dead-zone at lane borders); the ship sits a
       little higher so the thumb has room, and a touch ring shows above the
       finger.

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

  var Sfx = window.DodgeAudio || null;
  var STORE = 'monomint.dodgerush.v1';

  /* The board itself gets wider: stage 1 is 3 lanes, stage 2 is 4, stage 3 is
     5, and each new stage also steps the fall speed and the spawn rate up, so
     surviving longer is not just the same game faster — there is more board to
     read and one more place a barrier can come from. */
  var LANES_BY_STAGE = [3, 4, 5];
  var STAGE_AFTER_MS = 20000;    // 20s per stage
  var STAGE_SPEED = 55;          // px/s added to the fall speed per stage
  var STAGE_SPAWN = 60;          // ms taken off the spawn gap per stage
  var SPAWN_BASE = 900, SPAWN_MIN = 360, SPAWN_STEP = 60, SPAWN_EVERY = 8;   // ms
  var SPEED_BASE = 360, SPEED_MAX = 760, SPEED_STEP = 25, SPEED_EVERY = 5;   // px/s
  var ORB_EVERY = 2600;          // ms
  var SHIELD_CHANCE = 0.08;      // an orb slot becomes a shield
  var INVINCIBLE_MS = 1000;
  var BAR_H = 18;
  var PLAYER_FROM_BOTTOM = 0.15; // a little higher than v1.2.1: room for the thumb
  var HIT_BAND = 14;             // px around the player's centre
  var COUNT_STEP = 1000;         // 3 · 2 · 1
  var CARD_TAP_MS = 600;         // a tap restarts only this long after the card

  /* v1.3.0 — graze, FEVER, grades */
  var PTS_GRAZE = 5;             // per graze
  var PTS_GRAZE_FEVER = 10;      // per graze while FEVER is on
  var PTS_ORB = 3;               // per orb
  var PTS_ORB_FEVER = 6;         // per orb while FEVER is on
  var SMASH_PTS = 10;            // a barrier shattered during FEVER
  var FEVER_CHAIN = 8;           // grazes in one chain to light FEVER
  var GRAZE_CHAIN_MS = 2500;     // a chain cools down this long after a graze
  var FEVER_MS = 5000;           // 5 seconds of FEVER
  var GRAZE_MILESTONES = [3, 5, 7];
  var TRAIL_EVERY = 55;          // ms between gold afterimages during FEVER
  var DRAG_DEADZONE = 8;         // px inside a new lane before a drag switches
  var GRADES = [
    { id: 's', min: 700 },
    { id: 'a', min: 400 },
    { id: 'b', min: 200 },
    { id: 'c', min: 100 },
    { id: 'd', min: 0 }
  ];

  var reduceMotion = false;
  try {
    reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { reduceMotion = false; }

  /* DOM */
  var board = document.getElementById('board');
  var layer = document.getElementById('layer');
  var playerEl = document.getElementById('player');
  var playerInner = playerEl.querySelector('.player-inner');
  var playerShield = document.getElementById('playerShield');
  var laneFocus = document.getElementById('laneFocus');
  var laneHost = document.querySelector('.lanes');
  var stageLine = document.getElementById('stageLine');
  var trailLayer = document.getElementById('trailLayer');
  var threatLine = document.getElementById('threatLine');
  var flashEl = document.getElementById('flash');
  var starHost = document.getElementById('stars');
  var scoreVal = document.getElementById('scoreVal');
  var bestVal = document.getElementById('bestVal');
  var speedVal = document.getElementById('speedVal');
  var shieldChip = document.getElementById('shieldChip');
  var comboChip = document.getElementById('comboChip');
  var comboVal = document.getElementById('comboVal');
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
  var resultScore = document.getElementById('resultScore');
  var resultTime = document.getElementById('resultTime');
  var resultOrbs = document.getElementById('resultOrbs');
  var resultGraze = document.getElementById('resultGraze');
  var resultBest = document.getElementById('resultBest');
  var newBestBadge = document.getElementById('newBestBadge');
  var gradeBadge = document.getElementById('gradeBadge');
  var gradeLetter = document.getElementById('gradeLetter');
  var gradeName = document.getElementById('gradeName');
  var overHint = document.getElementById('overHint');
  var liveText = document.getElementById('liveText');
  var chainGauge = document.getElementById('chainGauge');
  var feverBanner = document.getElementById('feverBanner');
  var feverBar = document.getElementById('feverBar');
  var touchRing = null;
  var thumbPad = document.getElementById('thumbPad');
  var rimTimer = 0;

  var S = {
    state: 'idle',        // idle | countdown | run | paused | over
    lane: 1,
    lanes: 3,
    stage: 1,
    stageAt: 0,           // elapsed ms when the current stage began (for the flash)
    elapsed: 0,           // ms of play
    orbs: 0,
    orbPts: 0,            // orb points actually earned (×2 in FEVER)
    grazePts: 0,          // graze + smash points
    score: 0,
    combo: 0,             // consecutive orbs collected (display only)
    best: 0,
    bestStage: 1,
    plays: 0,
    muted: false,
    shield: false,
    invincibleUntil: 0,   // in elapsed ms
    graze: 0,             // total grazes this run
    grazeChain: 0,        // current graze chain towards FEVER
    grazeChainMax: 0,
    lastGrazeAt: -1e9,    // elapsed ms of the last graze
    feverUntil: -1,       // elapsed ms when FEVER ends (-1 = off)
    feverMs: 0,           // elapsed ms counted inside FEVER (doubles time points)
    fevers: 0,
    feverUi: null,        // last rendered FEVER state
    lastMoveAt: -1e9,     // elapsed ms of the last lane change
    trailAt: 0,           // last gold afterimage spawn (elapsed ms)
    startBest: 0,         // best when the run started (live NEW BEST line)
    beatShown: false,
    grade: 'd',
    barriers: [],
    pickups: [],
    history: [],
    spawnTimer: 0,
    orbTimer: 0,
    lastTs: 0,
    raf: 0,
    cdTimers: [],
    countVal: 3,
    w: 0,
    h: 0,
    playerY: 0,
    newBest: false,
    cardAt: 0,
    sparkAt: 0,
    threatHot: false,
    rush: -1,
    tiltTimer: 0
  };

  /* ---------- storage ---------- */
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object') {
      S.best = Math.max(0, parseInt(raw.best, 10) || 0);
      S.bestStage = Math.max(1, Math.min(LANES_BY_STAGE.length, parseInt(raw.stage, 10) || 1));
      S.plays = Math.max(0, parseInt(raw.plays, 10) || 0);
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ best: S.best, stage: S.bestStage, plays: S.plays, muted: S.muted }));
    } catch (e) { /* private mode: the run still plays, it just is not kept */ }
  }

  /* ---------- helpers ---------- */
  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params);
    } catch (e) { /* analytics must never break a run */ }
  }

  function buzz(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* not on this device */ }
  }

  function secs() {
    return Math.round(S.elapsed / 100) / 10;
  }

  function stageNow(ms) {
    var t = (ms === undefined || ms === null) ? S.elapsed : ms;
    return Math.min(LANES_BY_STAGE.length, 1 + Math.floor(t / STAGE_AFTER_MS));
  }

  function lanesFor(stage) {
    return LANES_BY_STAGE[Math.max(0, Math.min(LANES_BY_STAGE.length - 1, stage - 1))];
  }

  function speedNow() {
    return Math.min(SPEED_MAX, SPEED_BASE
      + Math.floor(S.elapsed / 1000 / SPEED_EVERY) * SPEED_STEP
      + (S.stage - 1) * STAGE_SPEED);
  }

  function spawnIntervalNow() {
    return Math.max(SPAWN_MIN, SPAWN_BASE
      - Math.floor(S.elapsed / 1000 / SPAWN_EVERY) * SPAWN_STEP
      - (S.stage - 1) * STAGE_SPAWN);
  }

  function speedLabel() {
    return 1 + Math.floor(S.elapsed / 1000 / 10);
  }

  function feverOn() {
    return S.feverUntil > 0 && S.elapsed < S.feverUntil;
  }

  function currentScore() {
    /* 10 points per second alive (+ the same again for every second inside
       FEVER), plus orb points, graze points and smash points. Identical to
       v1.2.1's floor(elapsed/100) + orbs*3 when there is no graze or FEVER. */
    return Math.floor((S.elapsed + S.feverMs) / 100) + S.orbPts + S.grazePts;
  }

  function gradeFor(score) {
    for (var i = 0; i < GRADES.length; i++) {
      if (score >= GRADES[i].min) return GRADES[i].id;
    }
    return 'd';
  }

  function randInt(n) { return Math.floor(Math.random() * n); }

  function sameSet(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  /* One or two lanes, always leaving at least one open; two only when adjacent. */
  function randomSet() {
    var n = S.lanes;
    if (Math.random() < 0.5) return [randInt(n)];
    // two adjacent lanes only, and never so many that the board has no way out
    var start = randInt(n - 1);
    return [start, start + 1];
  }

  function genSet() {
    var p1 = S.history[0], p2 = S.history[1];
    for (var i = 0; i < 16; i++) {
      var c = randomSet();
      if (p1 && p2 && sameSet(c, p1) && sameSet(c, p2)) continue;   // never 3 in a row
      return c;
    }
    return [randInt(S.lanes)];
  }

  /* ---------- lanes ---------- */
  /* The dividers are rebuilt from the lane count instead of living in the
     markup as two fixed lines at 33% and 66%. */
  function buildLanes() {
    board.style.setProperty('--lanes', String(S.lanes));
    if (thumbPad) thumbPad.style.setProperty('--lanes', String(S.lanes));
    if (!laneHost) return;
    var old = laneHost.querySelectorAll('.lane-line');
    for (var i = 0; i < old.length; i++) {
      if (old[i].parentNode) old[i].parentNode.removeChild(old[i]);
    }
    for (var k = 1; k < S.lanes; k++) {
      var el = document.createElement('div');
      el.className = 'lane-line';
      el.style.left = (k * 100 / S.lanes) + '%';
      laneHost.appendChild(el);
    }
  }

  /* A stage change widens the board and carries the ship to the same relative
     place on it (lane 1 of 3 → lane 1 or 2 of 4), so the player never lands
     under a barrier that was in another lane a frame earlier. Each stage also
     changes the board's neon mood (CSS reads data-stage). */
  function enterStage(stage) {
    var prev = S.lanes;
    S.stage = stage;
    S.stageAt = S.elapsed;
    S.lanes = lanesFor(stage);
    if (S.lanes !== prev) {
      var ratio = (S.lane + 0.5) / prev;
      S.lane = Math.max(0, Math.min(S.lanes - 1, Math.floor(ratio * S.lanes)));
      playerEl.style.transform = 'translateX(' + (S.lane * 100) + '%)';
      setFocus(S.lane);
      buildLanes();
    }
    renderHud();
    flashBoard('mint');
    board.classList.remove('is-stageup');
    void board.offsetWidth;
    board.classList.add('is-stageup');
    setTimeout(function () { board.classList.remove('is-stageup'); }, 700);
    if (S.w) pop(S.w / 2, S.h * 0.18, t('hud.stageLine', { n: S.stage, lanes: S.lanes }), 'stage', 1.15, 20);
    if (liveText) liveText.textContent = t('a11y.stage', { n: S.stage, lanes: S.lanes });
    if (Sfx && Sfx.stage) Sfx.stage(); else if (Sfx && Sfx.block) Sfx.block();
    buzz(18);
    track('stage_up', { app: '08-dodge-rush', stage: S.stage, lanes: S.lanes });
  }

  /* ---------- board geometry ---------- */
  function layout() {
    var r = board.getBoundingClientRect();
    S.w = r.width;
    S.h = r.height;
    S.playerY = S.h * (1 - PLAYER_FROM_BOTTOM) - 13;
    if (threatLine) threatLine.style.top = S.playerY + 'px';
  }

  function laneWidth() { return S.w / S.lanes; }

  /* ---------- effects ---------- */
  function buildStars() {
    if (!starHost || starHost.childElementCount) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 48; i++) {
      var s = document.createElement('i');
      s.className = 'star' + (i % 3 === 0 ? ' star--far' : '');
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      s.style.top = (Math.random() * 100).toFixed(2) + '%';
      s.style.setProperty('--tw', (2.4 + Math.random() * 3.8).toFixed(2) + 's');
      s.style.setProperty('--tw-delay', (Math.random() * 4).toFixed(2) + 's');
      s.style.opacity = (0.16 + Math.random() * 0.5).toFixed(2);
      frag.appendChild(s);
    }
    starHost.appendChild(frag);
  }

  function ring(x, y, kind) {
    var r = document.createElement('span');
    r.className = 'ring' + (kind ? ' ring--' + kind : '');
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    layer.appendChild(r);
    setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 540);
  }

  function flashBoard(kind) {
    if (!flashEl) return;
    flashEl.className = 'flash';
    void flashEl.offsetWidth;
    flashEl.className = 'flash flash--' + (kind || 'mint');
  }

  /* v1.4.0 — the lane highlight is mirrored on the thumb pad */
  function setFocus(lane) {
    board.style.setProperty('--focus', String(lane));
    if (thumbPad) thumbPad.style.setProperty('--focus', String(lane));
  }

  /* v1.4.0 — a short edge glow on the board and the pad: coral all round for a
     hit, gold on the side the barrier shaved past for a graze. */
  function rim(kind) {
    var els = [board, thumbPad];
    for (var i = 0; i < els.length; i++) {
      if (!els[i]) continue;
      els[i].removeAttribute('data-rim');
      void els[i].offsetWidth;
      els[i].setAttribute('data-rim', kind);
    }
    clearTimeout(rimTimer);
    rimTimer = setTimeout(clearRim, 380);
  }

  function clearRim() {
    board.removeAttribute('data-rim');
    if (thumbPad) thumbPad.removeAttribute('data-rim');
  }

  /* v1.3.0 — floating text inside the board ("GRAZE! +5", "FEVER!", "NEW BEST!"). */
  function pop(x, y, text, kind, life, rise) {
    if (!layer) return;
    var el = document.createElement('span');
    el.className = 'pop' + (kind ? ' pop--' + kind : '');
    el.textContent = text;
    var wide = (kind === 'fever' || kind === 'newbest' || kind === 'stage');
    var edge = wide ? 70 : 46;
    var px = Math.max(edge, Math.min(S.w - edge, x));
    el.style.left = px.toFixed(1) + 'px';
    el.style.top = y.toFixed(1) + 'px';
    el.style.setProperty('--rise', (rise || 28) + 'px');
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, (life || 0.72) * 1000);
  }

  /* v1.3.0 — gold sparks thrown sideways from the gap the barrier just passed. */
  function goldSparks(x, y, dir) {
    if (reduceMotion) return;
    for (var i = 0; i < 7; i++) {
      var s = document.createElement('i');
      s.className = 'gspark';
      s.style.left = x.toFixed(1) + 'px';
      s.style.top = (y + randInt(10) - 5).toFixed(1) + 'px';
      s.style.setProperty('--gx', (dir * (12 + randInt(30)) + randInt(12) - 6) + 'px');
      s.style.setProperty('--gy', (-6 - randInt(26)) + 'px');
      layer.appendChild(s);
      (function (node) {
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 430);
      })(s);
    }
  }

  function ghostAt(lane, tilt, gold) {
    if (!trailLayer) return;
    var lw = laneWidth();
    var g = document.createElement('span');
    g.className = 'ghost' + (gold ? ' ghost--gold' : '');
    g.style.left = (lane * lw) + 'px';
    g.style.width = lw + 'px';
    g.style.transform = 'rotate(' + (tilt || 0) + 'deg)';
    trailLayer.appendChild(g);
    setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, gold ? 420 : 340);
  }

  function engineSpark() {
    var s = document.createElement('i');
    s.className = 'spark' + (feverOn() ? ' spark--gold' : '');
    s.style.left = (S.lane * laneWidth() + laneWidth() / 2 + (randInt(11) - 5)).toFixed(1) + 'px';
    s.style.top = (S.playerY + 14) + 'px';
    layer.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 460);
  }

  function tiltTo(deg) {
    if (!playerInner) return;
    playerInner.style.setProperty('--tilt', deg + 'deg');
    clearTimeout(S.tiltTimer);
    S.tiltTimer = setTimeout(function () {
      if (playerInner) playerInner.style.setProperty('--tilt', '0deg');
    }, 150);
  }

  /* ---------- graze chain / FEVER UI ---------- */
  function renderChain() {
    if (!chainGauge) return;
    var show = !feverOn() && S.grazeChain > 0;
    chainGauge.hidden = !show;
    if (!show) return;
    var pips = chainGauge.children;
    for (var i = 0; i < pips.length; i++) {
      pips[i].className = 'chain-pip' + (i < S.grazeChain ? ' is-on' : '');
    }
  }

  function renderFever() {
    var on = feverOn();
    if (on === S.feverUi) return;
    S.feverUi = on;
    if (feverBanner) feverBanner.hidden = !on;
    board.classList.toggle('is-fever', on);
    scoreVal.classList.toggle('is-fever', on);
  }

  /* ---------- entities ---------- */
  function mkBarrier(lanes, y) {
    var lw = laneWidth();
    var lo = Math.min.apply(null, lanes);
    var hi = Math.max.apply(null, lanes);
    var w = (hi - lo + 1) * lw - 12;
    var x = lo * lw + 6;
    var el = document.createElement('div');
    el.className = 'barrier';
    el.style.width = w + 'px';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    layer.appendChild(el);
    var b = { el: el, lanes: lanes.slice(), y: y, x: x, w: w, grazed: false };
    S.barriers.push(b);
    return b;
  }

  function naturalSpawn() {
    var set = genSet();
    S.history.unshift(set);
    S.history = S.history.slice(0, 2);
    mkBarrier(set, -BAR_H - 8);
    return set;
  }

  function mkPickup(lane, kind, y) {
    var lw = laneWidth();
    var size = kind === 'shield' ? 15 : 14;
    var el = document.createElement('div');
    el.className = 'pickup pickup--' + kind;
    el.style.left = (lane * lw + (lw - size) / 2) + 'px';
    el.style.top = y + 'px';
    layer.appendChild(el);
    var p = { el: el, lane: lane, kind: kind, y: y, size: size };
    S.pickups.push(p);
    return p;
  }

  function spawnPickup() {
    var lane = randInt(S.lanes);
    var kind = (Math.random() < SHIELD_CHANCE) ? 'shield' : 'orb';
    mkPickup(lane, kind, -16);
  }

  function collect(p) {
    var px = p.el.offsetLeft + p.size / 2;
    var py = p.y + p.size / 2;
    var on = feverOn();
    if (p.kind === 'shield') {
      if (!S.shield) {
        S.shield = true;
        ring(px, py, 'mint');
        if (!reduceMotion) frags(px - 5, py - 5, 6, 'mint');
        flashBoard('mint');
        pop(px, py - 12, t('pop.shield'), 'mint', 0.7, 20);
        if (Sfx) Sfx.shield();
      }
    } else {
      S.orbs += 1;
      S.combo += 1;
      var gain = on ? PTS_ORB_FEVER : PTS_ORB;
      S.orbPts += gain;
      ring(px, py, on ? 'gold' : 'mint');
      if (!reduceMotion) frags(px - 4, py - 4, 4, on ? 'gold' : 'mint');
      pop(px, py - 8, '+' + gain, on ? 'gold' : 'mint', 0.6, 18);
      if (S.combo >= 3) flashBoard('mint');
      if (S.combo === 3 || S.combo === 5 || (S.combo > 5 && S.combo % 5 === 0)) {
        pop(px, py - 28, t('pop.combo', { n: S.combo }), 'mint', 0.72, 16);
        if (Sfx && Sfx.combo) Sfx.combo(S.combo + 2);
      }
      if (Sfx) Sfx.orb(on);
    }
    renderHud();
    S.score = currentScore();
  }

  function frags(x, y, n, kind) {
    if (!n) n = 6;
    for (var i = 0; i < n; i++) {
      var f = document.createElement('div');
      f.className = 'frag' + (kind ? ' frag--' + kind : '');
      f.style.left = (x + randInt(18)) + 'px';
      f.style.top = (y + randInt(10)) + 'px';
      f.style.setProperty('--dx', (randInt(46) - 23) + 'px');
      f.style.setProperty('--dy', (14 + randInt(30)) + 'px');
      layer.appendChild(f);
      (function (node) {
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 480);
      })(f);
    }
  }

  function shake() {
    if (reduceMotion) return;
    board.classList.remove('is-shake');
    /* force a reflow so the animation can restart */
    void board.offsetWidth;
    board.classList.add('is-shake');
    setTimeout(function () { board.classList.remove('is-shake'); }, 400);
  }

  /* ---------- graze & FEVER ---------- */
  /* A barrier that crosses the ship's line (its bottom edge passes playerY)
     while the ship sits in a lane right next to it is a graze. The barrier
     that was in the ship's own lane would have hit it (or been smashed in
     FEVER), so anything that passes at distance 1 is a shave. */
  function evaluateGraze(b) {
    var nearest = 99;
    for (var i = 0; i < b.lanes.length; i++) {
      var d = Math.abs(b.lanes[i] - S.lane);
      if (d < nearest) nearest = d;
    }
    if (nearest !== 1) return;
    awardGraze(b);
  }

  function awardGraze(b) {
    var on = feverOn();
    var pts = on ? PTS_GRAZE_FEVER : PTS_GRAZE;
    S.graze += 1;
    S.grazePts += pts;
    S.lastGrazeAt = S.elapsed;

    var lw = laneWidth();
    var shipX = (S.lane + 0.5) * lw;
    var nearest = b.lanes[0] || S.lane;
    for (var i = 1; i < b.lanes.length; i++) {
      if (Math.abs(b.lanes[i] - S.lane) < Math.abs(nearest - S.lane)) nearest = b.lanes[i];
    }
    var dir = nearest < S.lane ? -1 : 1;
    var gx = shipX + dir * Math.min(lw * 0.5, 44);

    pop(shipX + dir * lw * 0.22, S.playerY - 28, t('pop.graze', { pts: pts }), 'gold', 0.72, 28);
    ring(gx, S.playerY, 'gold');
    goldSparks(gx, S.playerY, dir);
    rim(dir < 0 ? 'graze-l' : 'graze-r');

    if (!on) {
      S.grazeChain += 1;
      if (S.grazeChain > S.grazeChainMax) S.grazeChainMax = S.grazeChain;
      if (S.grazeChain >= FEVER_CHAIN) {
        S.score = currentScore();
        startFever();
      } else if (GRAZE_MILESTONES.indexOf(S.grazeChain) >= 0) {
        pop(S.w / 2, S.h * 0.22, t('pop.grazeChain', { n: S.grazeChain }), 'gold', 0.78, 16);
        if (Sfx && Sfx.combo) Sfx.combo(S.grazeChain);
      }
    }
    if (Sfx && Sfx.graze) Sfx.graze(S.grazeChain, on);
    buzz(on ? 12 : 8);
    renderChain();
    S.score = currentScore();
  }

  function startFever() {
    if (feverOn()) return;
    S.fevers += 1;
    S.grazeChain = 0;
    S.feverUntil = S.elapsed + FEVER_MS;
    S.trailAt = 0;
    board.classList.add('is-fever');
    flashBoard('gold');
    pop(S.w / 2, S.h * 0.38, t('pop.fever'), 'fever', 1.05, 24);
    pop(S.w / 2, S.h * 0.38 + 36, t('pop.feverSub'), 'gold', 1.05, 16);
    if (!reduceMotion) {
      var cx = (S.lane + 0.5) * laneWidth();
      ring(cx, S.playerY, 'gold');
      goldSparks(cx, S.playerY, 1);
      goldSparks(cx, S.playerY, -1);
    }
    if (Sfx && Sfx.fever) Sfx.fever();
    buzz([20, 30, 20]);
    if (liveText) liveText.textContent = t('a11y.fever');
    renderFever();
    renderChain();
    renderHud();
    track('fever', { app: '08-dodge-rush', at: secs() });
  }

  function endFever() {
    if (S.feverUntil < 0) return;
    S.feverUntil = -1;
    if (Sfx && Sfx.feverEnd) Sfx.feverEnd();
    renderFever();
    renderChain();
  }

  function smashBarrier(b) {
    var cx = b.x + b.w / 2;
    var cy = b.y + BAR_H / 2;
    if (b.el.parentNode) b.el.parentNode.removeChild(b.el);
    var idx = S.barriers.indexOf(b);
    if (idx >= 0) S.barriers.splice(idx, 1);
    S.grazePts += SMASH_PTS;
    pop(cx, cy - 10, '+' + SMASH_PTS, 'gold', 0.6, 18);
    ring(cx, cy, 'gold');
    if (!reduceMotion) frags(cx - 12, cy - 4, 10, 'gold');
    flashBoard('gold');
    if (Sfx) { if (Sfx.smash) Sfx.smash(); else Sfx.block(); }
    buzz(14);
    S.score = currentScore();
  }

  function checkBeat() {
    if (S.beatShown || S.startBest <= 0) return;
    if (S.score <= S.startBest) return;
    S.beatShown = true;
    pop(S.w / 2, S.h * 0.31, t('pop.newBest'), 'newbest', 1.1, 20);
    flashBoard('gold');
    if (bestVal) bestVal.classList.add('is-beat');
    if (Sfx && Sfx.newBest) Sfx.newBest();
    buzz([12, 40, 12]);
    if (liveText) liveText.textContent = t('a11y.newBest', { score: S.score });
  }

  /* ---------- simulation ---------- */
  function advance(dtMs, safe) {
    var dt = dtMs / 1000;
    var prevElapsed = S.elapsed;
    S.elapsed += dtMs;

    /* FEVER clock: only the part of this step that falls inside the window
       counts toward the doubled time points. */
    if (S.feverUntil > 0) {
      var fend = Math.min(S.elapsed, S.feverUntil);
      if (fend > prevElapsed) S.feverMs += fend - prevElapsed;
      if (S.elapsed >= S.feverUntil) endFever();
    }

    /* a graze chain cools down when no new graze lands in time */
    if (S.grazeChain > 0 && !feverOn() && S.elapsed - S.lastGrazeAt > GRAZE_CHAIN_MS) {
      S.grazeChain = 0;
      renderChain();
    }

    var stage = stageNow();
    if (stage !== S.stage) enterStage(stage);

    S.spawnTimer -= dtMs;
    if (S.spawnTimer <= 0) {
      naturalSpawn();
      S.spawnTimer = spawnIntervalNow();
    }

    S.orbTimer -= dtMs;
    if (S.orbTimer <= 0) {
      spawnPickup();
      S.orbTimer = ORB_EVERY;
    }

    var v = speedNow();
    var i, e;

    for (i = S.barriers.length - 1; i >= 0; i--) {
      e = S.barriers[i];
      e.y += v * dt;
      if (e.y > S.h + 30) {
        if (e.el.parentNode) e.el.parentNode.removeChild(e.el);
        S.barriers.splice(i, 1);
        continue;
      }
      e.el.style.top = e.y.toFixed(1) + 'px';
      /* the barrier crosses the ship's line: judge the graze once (never in
         the fast-forward tick, which skips collisions as well) */
      if (!e.grazed && !safe && e.y + BAR_H >= S.playerY) {
        e.grazed = true;
        evaluateGraze(e);
      }
    }

    for (i = S.pickups.length - 1; i >= 0; i--) {
      e = S.pickups[i];
      e.y += v * dt;
      if (e.y > S.h + 30) {
        if (e.kind === 'orb' && S.combo > 0) S.combo = 0;   // a missed orb breaks the run of them
        if (e.el.parentNode) e.el.parentNode.removeChild(e.el);
        S.pickups.splice(i, 1);
        continue;
      }
      e.el.style.top = e.y.toFixed(1) + 'px';
      if (Math.abs((e.y + e.size / 2) - S.playerY) < 18 && e.lane === S.lane) {
        collect(e);
        if (e.el.parentNode) e.el.parentNode.removeChild(e.el);
        S.pickups.splice(i, 1);
      }
    }

    if (!safe) checkCollisions();

    /* The line in front of the ship lights up when a barrier is about to reach
       it — coral when that barrier is in the player's own lane. */
    var nearest = 1e9;
    var inLane = false;
    for (i = 0; i < S.barriers.length; i++) {
      var gap = S.playerY - (S.barriers[i].y + BAR_H);
      if (gap < nearest) nearest = gap;
      if (gap < 150 && S.barriers[i].lanes.indexOf(S.lane) >= 0) inLane = true;
    }
    var hot = nearest < 150 && nearest > -BAR_H;
    if (hot !== S.threatHot) {
      S.threatHot = hot;
      threatLine.classList.toggle('is-hot', hot);
    }
    threatLine.classList.toggle('is-danger', hot && inLane);

    if (!safe && S.elapsed - S.sparkAt >= 85) {
      S.sparkAt = S.elapsed;
      engineSpark();
    }

    /* FEVER afterimages: a ribbon of gold ships behind the ship */
    if (!safe && feverOn() && !reduceMotion && S.elapsed - S.trailAt >= TRAIL_EVERY) {
      S.trailAt = S.elapsed;
      ghostAt(S.lane, 0, true);
    }

    S.score = currentScore();
    if (!safe) checkBeat();
  }

  function checkCollisions() {
    if (S.elapsed < S.invincibleUntil) return;
    for (var i = 0; i < S.barriers.length; i++) {
      var b = S.barriers[i];
      if (b.y + BAR_H < S.playerY - HIT_BAND) continue;
      if (b.y > S.playerY + HIT_BAND) continue;
      if (b.lanes.indexOf(S.lane) < 0) continue;
      if (feverOn()) { smashBarrier(b); return; }
      if (S.shield) { breakBarrier(b); return; }
      crash();
      return;
    }
  }

  function breakBarrier(b) {
    var cx = b.x + b.w / 2;
    var cy = b.y + BAR_H / 2;
    if (!reduceMotion) frags(cx - 12, cy - 4, 12, 'coral');
    ring(cx, cy, 'coral');
    flashBoard('mint');
    if (b.el.parentNode) b.el.parentNode.removeChild(b.el);
    var idx = S.barriers.indexOf(b);
    if (idx >= 0) S.barriers.splice(idx, 1);
    S.shield = false;
    S.invincibleUntil = S.elapsed + INVINCIBLE_MS;
    pop(cx, cy - 10, t('pop.shieldBreak'), 'mint', 0.7, 18);
    if (Sfx) Sfx.block();
    buzz([18, 24]);
    shake();
    rim('hit');
    renderHud();
  }

  function crash() {
    if (S.state !== 'run') return;
    stopLoop();
    S.score = currentScore();
    S.state = 'over';
    S.shield = false;   // a held shield would have broken the barrier, not died
    S.combo = 0;
    S.grazeChain = 0;
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    if (S.stage > S.bestStage) S.bestStage = S.stage;
    S.grade = gradeFor(S.score);
    if (S.feverUntil > 0) endFever();
    renderFever();
    renderChain();
    save();
    renderHud();
    playerEl.classList.add('is-hit');
    if (Sfx) Sfx.crash();
    buzz([30, 40, 80]);
    shake();
    flashBoard('danger');
    rim('hit');
    if (!reduceMotion) frags(S.w / 2 - 12, S.playerY - 6, 16, 'coral');
    ring(S.w / 2, S.playerY, 'coral');
    threatLine.classList.remove('is-hot', 'is-danger');
    liveText.textContent = t('a11y.over', { score: S.score, sec: secs() });
    setTimeout(showResult, 500);
    track('game_end', { app: '08-dodge-rush', score: S.score });
  }

  function loop(ts) {
    if (S.state !== 'run') { S.raf = 0; return; }
    var dt = ts - S.lastTs;
    if (!(dt > 0)) dt = 0;
    if (dt > 50) dt = 50;   // a paused tab must not teleport the world
    S.lastTs = ts;
    advance(dt, false);
    renderHud();
    S.raf = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
  }

  /* ---------- painting ---------- */
  function renderHud() {
    var scoreStr = String(S.score);
    if (scoreVal.textContent !== scoreStr) {
      scoreVal.textContent = scoreStr;
      scoreVal.classList.remove('is-bump');
      void scoreVal.offsetWidth;
      scoreVal.classList.add('is-bump');
    }
    bestVal.textContent = S.best > 0 ? String(S.best) : '—';
    if (bestVal) bestVal.classList.toggle('is-beat', S.beatShown);
    var sp = speedLabel();
    speedVal.textContent = String(sp);
    board.classList.toggle('is-fast', sp >= 3);
    if (stageLine) {
      stageLine.textContent = t('hud.stageLine', { n: S.stage, lanes: S.lanes });
    }
    board.setAttribute('data-stage', String(S.stage));

    var rush = Math.max(0, Math.min(1, (speedNow() - SPEED_BASE) / (SPEED_MAX - SPEED_BASE)));
    if (Math.abs(rush - S.rush) > 0.02) {
      S.rush = rush;
      board.style.setProperty('--rush', rush.toFixed(2));
    }

    renderFever();
    if (feverOn() && feverBar) {
      var left = Math.max(0, S.feverUntil - S.elapsed);
      feverBar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, left / FEVER_MS)).toFixed(3) + ')';
    }

    comboChip.hidden = S.combo < 2;
    comboVal.textContent = '×' + S.combo;
    shieldChip.hidden = !S.shield;
    if (playerShield) playerShield.hidden = !S.shield;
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

  function renderCount() {
    countNum.textContent = String(S.countVal);
  }

  function fillResult() {
    var g = gradeFor(S.score);
    resultScore.textContent = t('result.score', { score: S.score });
    resultTime.textContent = t('result.time', { sec: secs() });
    resultOrbs.textContent = t('result.orbs', { n: S.orbs });
    if (resultGraze) resultGraze.textContent = t('result.graze', { n: S.graze });
    if (gradeBadge) {
      gradeBadge.className = 'result-grade result-grade--' + g;
      gradeBadge.setAttribute('aria-label', t('grade.' + g + '.tag') + ' ' + t('grade.' + g + '.name'));
    }
    if (gradeLetter) gradeLetter.textContent = t('grade.' + g + '.tag');
    if (gradeName) gradeName.textContent = t('grade.' + g + '.name');
    resultBest.textContent = t('result.best', { best: S.best });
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
  function clearWorld() {
    for (var i = 0; i < S.barriers.length; i++) {
      if (S.barriers[i].el.parentNode) S.barriers[i].el.parentNode.removeChild(S.barriers[i].el);
    }
    for (var j = 0; j < S.pickups.length; j++) {
      if (S.pickups[j].el.parentNode) S.pickups[j].el.parentNode.removeChild(S.pickups[j].el);
    }
    if (layer) {
      var extras = layer.querySelectorAll('.pop, .gspark');
      for (var k = 0; k < extras.length; k++) {
        if (extras[k].parentNode) extras[k].parentNode.removeChild(extras[k]);
      }
    }
    S.barriers = [];
    S.pickups = [];
    S.history = [];
  }

  function resetWorld() {
    clearWorld();
    S.elapsed = 0;
    S.orbs = 0;
    S.orbPts = 0;
    S.grazePts = 0;
    S.score = 0;
    S.combo = 0;
    S.stage = 1;
    S.lanes = lanesFor(1);
    S.stageAt = 0;
    S.lane = 1;
    S.shield = false;
    S.invincibleUntil = 0;
    S.graze = 0;
    S.grazeChain = 0;
    S.grazeChainMax = 0;
    S.lastGrazeAt = -1e9;
    S.feverUntil = -1;
    S.feverMs = 0;
    S.fevers = 0;
    S.feverUi = null;
    S.lastMoveAt = -1e9;
    S.trailAt = 0;
    S.startBest = S.best;
    S.beatShown = false;
    S.grade = 'd';
    S.spawnTimer = 700;
    S.orbTimer = 1200;
    S.newBest = false;
    S.cardAt = 0;
    S.sparkAt = 0;
    S.threatHot = false;
    S.rush = -1;
    if (trailLayer) trailLayer.innerHTML = '';
    if (threatLine) threatLine.classList.remove('is-hot', 'is-danger');
    setFocus(1);
    clearRim();
    board.style.setProperty('--rush', '0');
    board.classList.remove('is-fast', 'is-stageup', 'is-shake');
    board.setAttribute('data-stage', '1');
    if (playerShield) playerShield.hidden = true;
    if (playerInner) playerInner.style.setProperty('--tilt', '0deg');
    playerEl.classList.remove('is-hit');
    renderFever();
    renderChain();
    if (feverBar) feverBar.style.transform = 'scaleX(1)';
    buildLanes();
    playerEl.style.transform = 'translateX(' + (S.lane * 100) + '%)';
    board.style.setProperty('--focus', String(S.lane));
    layout();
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
    if (Sfx) {
      Sfx.unlock();
      if (Sfx.count) Sfx.count(false);
    }
    S.cdTimers.push(setTimeout(function () { S.countVal = 2; renderCount(); if (Sfx && Sfx.count) Sfx.count(false); }, COUNT_STEP));
    S.cdTimers.push(setTimeout(function () { S.countVal = 1; renderCount(); if (Sfx && Sfx.count) Sfx.count(false); }, COUNT_STEP * 2));
    S.cdTimers.push(setTimeout(function () { clearCd(); beginRun(); }, COUNT_STEP * 3));
  }

  function beginRun() {
    S.state = 'run';
    S.lastTs = performance.now();
    showOnly(null);
    if (Sfx && Sfx.count) Sfx.count(true);
    renderHud();
    liveText.textContent = t('a11y.boardRun', { sec: secs(), score: S.score });
    if (!S.raf) S.raf = requestAnimationFrame(loop);
  }

  function startRun() {
    resetWorld();
    S.plays += 1;
    save();
    if (Sfx) Sfx.unlock();
    beginCountdown();
    track('game_start', { app: '08-dodge-rush' });
  }

  function pauseGame() {
    if (S.state !== 'run') return;
    stopLoop();
    S.state = 'paused';
    showOnly('pause');
    pauseBtn.setAttribute('aria-pressed', 'true');
    renderHud();
  }

  function resumeGame() {
    if (S.state !== 'paused') return;
    pauseBtn.setAttribute('aria-pressed', 'false');
    beginCountdown();
  }

  function moveTo(lane) {
    var next = Math.max(0, Math.min(S.lanes - 1, lane));
    if (next === S.lane) return;
    var dir = next > S.lane ? 1 : -1;
    ghostAt(S.lane, dir * 7, feverOn());
    S.lane = next;
    S.lastMoveAt = S.elapsed;
    playerEl.style.transform = 'translateX(' + (next * 100) + '%)';
    setFocus(next);
    tiltTo(dir * 14);
    if (Sfx) Sfx.whoosh();
  }

  /* ---------- input ---------- */
  /* One thumb on the board: a tap jumps straight to the tapped lane, and
     dragging across the board keeps steering lane by lane (a small dead-zone
     at the lane border stops a wiggling finger from flickering between two
     lanes). A touch ring is drawn a little ABOVE the finger so the thumb does
     not hide where the press is. */
  var boardPtr = null;

  function laneAtX(x) {
    var r = board.getBoundingClientRect();
    var lw = r.width / S.lanes;
    return Math.max(0, Math.min(S.lanes - 1, Math.floor((x - r.left) / lw)));
  }

  function laneAtDrag(x) {
    var r = board.getBoundingClientRect();
    var lw = r.width / S.lanes;
    var rel = x - r.left;
    var l = Math.max(0, Math.min(S.lanes - 1, Math.floor(rel / lw)));
    if (l !== S.lane) {
      if (l > S.lane && rel < (S.lane + 1) * lw + DRAG_DEADZONE) return S.lane;
      if (l < S.lane && rel > S.lane * lw - DRAG_DEADZONE) return S.lane;
    }
    return l;
  }

  function showTouch(clientX, clientY, pulse) {
    if (!touchRing) return;
    var r = board.getBoundingClientRect();
    var px = Math.max(11, Math.min(S.w - 11, clientX - r.left));
    var py = Math.max(11, Math.min(S.h - 11, clientY - r.top - 36));
    touchRing.hidden = false;
    touchRing.style.left = px.toFixed(1) + 'px';
    touchRing.style.top = py.toFixed(1) + 'px';
    if (pulse) {
      touchRing.classList.remove('is-on');
      void touchRing.offsetWidth;
      touchRing.classList.add('is-on');
    }
  }

  function hideTouch() {
    if (touchRing) touchRing.hidden = true;
  }

  /* v1.4.0 — the board and the thumb pad below it share these handlers; they
     are the same width, so an x position means the same lane on both. The
     touch ring is only drawn for presses on the board itself. */
  function steerDown(e) {
    if (e.target && e.target.closest && e.target.closest('button, a')) return;
    if (S.state === 'over') {
      if (Date.now() - S.cardAt >= CARD_TAP_MS && !ovResult.classList.contains('hidden')) startRun();
      return;
    }
    if (S.state !== 'run') return;
    e.preventDefault();
    boardPtr = { id: e.pointerId, el: e.currentTarget };
    try { boardPtr.el.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    if (boardPtr.el === board) showTouch(e.clientX, e.clientY, true);
    moveTo(laneAtX(e.clientX));
  }

  function steerMove(e) {
    if (!boardPtr || e.pointerId !== boardPtr.id || S.state !== 'run') return;
    if (boardPtr.el === board) showTouch(e.clientX, e.clientY, false);
    moveTo(laneAtDrag(e.clientX));
  }

  function boardRelease(e) {
    if (!boardPtr) return;
    if (e && e.pointerId !== undefined && e.pointerId !== boardPtr.id) return;
    boardPtr = null;
    hideTouch();
  }
  [board, thumbPad].forEach(function (el) {
    if (!el) return;
    el.addEventListener('pointerdown', steerDown);
    el.addEventListener('pointermove', steerMove);
    el.addEventListener('pointerup', boardRelease);
    el.addEventListener('pointercancel', boardRelease);
    el.addEventListener('lostpointercapture', boardRelease);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (S.state === 'run') pauseGame();
      else if (S.state === 'paused') resumeGame();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      if (S.state === 'run') { e.preventDefault(); moveTo(S.lane - 1); }
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      if (S.state === 'run') { e.preventDefault(); moveTo(S.lane + 1); }
    }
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
      if (Sfx) { Sfx.unlock(); Sfx.setMuted(S.muted); }
      save();
      renderHud();
    });
  }

  /* ---------- result actions ---------- */
  function shareUrl() {
    try { return window.location.origin + window.location.pathname; }
    catch (e) { return 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/08-dodge-rush/'; }
  }

  function copyResult() {
    var text = t('share.text', { score: S.score, sec: secs(), graze: S.graze, url: shareUrl() });
    var done = function () {
      var old = copyBtn.textContent;
      copyBtn.textContent = t('copied');
      setTimeout(function () { copyBtn.textContent = old; }, 1600);
      track('share_result', { app: '08-dodge-rush', method: 'clipboard' });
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
  window.__dodgerush = {
    get state() { return S.state; },
    get lane() { return S.lane; },
    get lanes() { return S.lanes; },
    get stage() { return S.stage; },
    get lanesAt() { return lanesFor; },
    get score() { return S.score; },
    get combo() { return S.combo; },
    get orbs() { return S.orbs; },
    get shield() { return S.shield; },
    get seconds() { return Math.round(S.elapsed / 1000 * 100) / 100; },
    get boardHeight() { return S.h; },
    get graze() { return S.graze; },
    get grazeChain() { return S.grazeChain; },
    get grazeMax() { return S.grazeChainMax; },
    get grazePts() { return S.grazePts; },
    get orbPts() { return S.orbPts; },
    get fever() { return feverOn(); },
    get fevers() { return S.fevers; },
    get feverMs() { return S.feverMs; },
    get grade() { return gradeFor(S.score); },
    get best() { return S.best; },
    get beatShown() { return S.beatShown; },
    /* spawn(lane, dy): a barrier in one lane, dy px above the player (0 = on
       the player). spawn() with no arguments fires a natural spawn and returns
       the lanes it blocks, so the 1~2-lane rule can be checked. */
    spawn: function (lane, dy) {
      if (!S.w) layout();
      if (lane === undefined || lane === null) return naturalSpawn();
      var l = parseInt(lane, 10);
      l = Math.max(0, Math.min(S.lanes - 1, isNaN(l) ? 0 : l));
      var off = (dy === undefined || dy === null) ? 0 : Number(dy);
      if (isNaN(off)) off = 0;
      mkBarrier([l], S.playerY - off - BAR_H / 2);
      return true;
    },
    /* drop(kind, lane, dy): an orb/shield dy px above the player, for the QA
       run — the dodge game has no other way to put a pickup where it wants. */
    drop: function (kind, lane, dy) {
      if (!S.w) layout();
      var l = Math.max(0, Math.min(S.lanes - 1, parseInt(lane, 10) || 0));
      var off = Number(dy);
      if (isNaN(off)) off = 20;
      mkPickup(l, kind === 'shield' ? 'shield' : 'orb', S.playerY - off - 8);
      return true;
    },
    /* tick(ms): fast-forward the simulation without player input. Collisions
       and grazes are skipped so a long jump measures time/score, not a death.
       Before returning, barriers that would hit the ship on the very first
       live frame (its lane, from 140px above down to the hit band) are cleared
       so the run continues cleanly when real time resumes. */
    tick: function (ms) {
      if (S.state !== 'run') return false;
      var left = Math.max(0, Number(ms) || 0);
      var guard = 0;
      while (left > 0 && guard < 4000) {
        var step = Math.min(50, left);
        advance(step, true);
        left -= step;
        guard += 1;
      }
      for (var bi = S.barriers.length - 1; bi >= 0; bi--) {
        var bb = S.barriers[bi];
        if (bb.lanes.indexOf(S.lane) < 0) continue;
        if (bb.y > S.playerY + HIT_BAND) continue;
        if (bb.y + BAR_H < S.playerY - 140) continue;
        if (bb.el.parentNode) bb.el.parentNode.removeChild(bb.el);
        S.barriers.splice(bi, 1);
      }
      renderHud();
      return true;
    },
    reset: function () {
      clearCd();
      stopLoop();
      clearWorld();
      resetWorld();
      S.state = 'idle';
      assumeIdle();
      return true;
    }
  };

  function assumeIdle() {
    showOnly('start');
    pauseBtn.setAttribute('aria-pressed', 'false');
    renderHud();
  }

  /* ---------- boot ---------- */
  load();
  buildStars();
  if (chainGauge) {
    for (var ci = 0; ci < FEVER_CHAIN; ci++) {
      var pip = document.createElement('span');
      pip.className = 'chain-pip';
      chainGauge.appendChild(pip);
    }
  }
  if (laneHost) {
    touchRing = document.createElement('span');
    touchRing.className = 'touch-ring';
    touchRing.hidden = true;
    touchRing.setAttribute('aria-hidden', 'true');
    laneHost.appendChild(touchRing);
  }
  layout();
  setFocus(1);
  board.style.setProperty('--rush', '0');
  threatLine.style.top = S.playerY + 'px';
  if (I18N) {
    I18N.onChange(function () {
      renderHud();
      if (!ovResult.classList.contains('hidden')) fillResult();
    });
  }
  renderHud();
  assumeIdle();
})();
