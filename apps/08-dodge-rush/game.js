/* MonoMint · NO.08 닷지 러시 — Game logic (v1.1.0)
   100% vanilla JS, 0 dependencies, localStorage only.
   Loop: idle → countdown → run → (paused) → over.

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
  var PLAYER_FROM_BOTTOM = 0.12;
  var HIT_BAND = 14;             // px around the player's centre
  var COUNT_STEP = 1000;         // 3 · 2 · 1
  var CARD_TAP_MS = 600;         // a tap restarts only this long after the card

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
  var resultBest = document.getElementById('resultBest');
  var newBestBadge = document.getElementById('newBestBadge');
  var overHint = document.getElementById('overHint');
  var liveText = document.getElementById('liveText');

  var S = {
    state: 'idle',        // idle | countdown | run | paused | over
    lane: 1,
    lanes: 3,
    stage: 1,
    stageAt: 0,           // elapsed ms when the current stage began (for the flash)
    elapsed: 0,           // ms of play
    orbs: 0,
    score: 0,
    combo: 0,             // consecutive orbs collected (display only)
    best: 0,
    bestStage: 1,
    plays: 0,
    muted: false,
    shield: false,
    invincibleUntil: 0,   // in elapsed ms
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
     under a barrier that was in another lane a frame earlier. */
  function enterStage(stage) {
    var prev = S.lanes;
    S.stage = stage;
    S.stageAt = S.elapsed;
    S.lanes = lanesFor(stage);
    if (S.lanes !== prev) {
      var ratio = (S.lane + 0.5) / prev;
      S.lane = Math.max(0, Math.min(S.lanes - 1, Math.floor(ratio * S.lanes)));
      playerEl.style.transform = 'translateX(' + (S.lane * 100) + '%)';
      board.style.setProperty('--focus', String(S.lane));
      buildLanes();
    }
    renderHud();
    flashBoard('mint');
    board.classList.remove('is-stageup');
    void board.offsetWidth;
    board.classList.add('is-stageup');
    setTimeout(function () { board.classList.remove('is-stageup'); }, 700);
    if (liveText) liveText.textContent = t('a11y.stage', { n: S.stage, lanes: S.lanes });
    if (Sfx && Sfx.block) Sfx.block();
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

  function ghostAt(lane, tilt) {
    if (!trailLayer) return;
    var lw = laneWidth();
    var g = document.createElement('span');
    g.className = 'ghost';
    g.style.left = (lane * lw) + 'px';
    g.style.width = lw + 'px';
    g.style.transform = 'rotate(' + (tilt || 0) + 'deg)';
    trailLayer.appendChild(g);
    setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, 340);
  }

  function engineSpark() {
    var s = document.createElement('i');
    s.className = 'spark';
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
    var b = { el: el, lanes: lanes.slice(), y: y, x: x, w: w };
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
    if (p.kind === 'shield') {
      if (!S.shield) {
        S.shield = true;
        ring(px, py, 'mint');
        frags(px - 5, py - 5, 6, 'mint');
        flashBoard('mint');
        if (Sfx) Sfx.shield();
      }
    } else {
      S.orbs += 1;
      S.combo += 1;
      ring(px, py, 'mint');
      if (S.combo >= 3) flashBoard('mint');
      if (Sfx) Sfx.orb();
    }
    renderHud();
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
    board.classList.remove('is-shake');
    /* force a reflow so the animation can restart */
    void board.offsetWidth;
    board.classList.add('is-shake');
    setTimeout(function () { board.classList.remove('is-shake'); }, 400);
  }

  /* ---------- simulation ---------- */
  function advance(dtMs, safe) {
    var dt = dtMs / 1000;
    S.elapsed += dtMs;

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

    S.score = Math.floor(S.elapsed / 100) + S.orbs * 3;
  }

  function checkCollisions() {
    if (S.elapsed < S.invincibleUntil) return;
    for (var i = 0; i < S.barriers.length; i++) {
      var b = S.barriers[i];
      if (b.y + BAR_H < S.playerY - HIT_BAND) continue;
      if (b.y > S.playerY + HIT_BAND) continue;
      if (b.lanes.indexOf(S.lane) < 0) continue;
      if (S.shield) { breakBarrier(b); return; }
      crash();
      return;
    }
  }

  function breakBarrier(b) {
    var cx = b.x + b.w / 2;
    var cy = b.y + BAR_H / 2;
    frags(cx - 12, cy - 4, 12, 'coral');
    ring(cx, cy, 'coral');
    flashBoard('mint');
    if (b.el.parentNode) b.el.parentNode.removeChild(b.el);
    var idx = S.barriers.indexOf(b);
    if (idx >= 0) S.barriers.splice(idx, 1);
    S.shield = false;
    S.invincibleUntil = S.elapsed + INVINCIBLE_MS;
    if (Sfx) Sfx.block();
    shake();
    renderHud();
  }

  function crash() {
    if (S.state !== 'run') return;
    stopLoop();
    S.score = Math.floor(S.elapsed / 100) + S.orbs * 3;
    S.state = 'over';
    S.shield = false;   // a held shield would have broken the barrier, not died
    S.combo = 0;
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    if (S.stage > S.bestStage) S.bestStage = S.stage;
    save();
    renderHud();
    playerEl.classList.add('is-hit');
    if (Sfx) Sfx.crash();
    shake();
    flashBoard('danger');
    frags(S.w / 2 - 12, S.playerY - 6, 16, 'coral');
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
    resultScore.textContent = t('result.score', { score: S.score });
    resultTime.textContent = t('result.time', { sec: secs() });
    resultOrbs.textContent = t('result.orbs', { n: S.orbs });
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
    S.barriers = [];
    S.pickups = [];
    S.history = [];
  }

  function resetWorld() {
    clearWorld();
    S.elapsed = 0;
    S.orbs = 0;
    S.score = 0;
    S.combo = 0;
    S.stage = 1;
    S.lanes = lanesFor(1);
    S.stageAt = 0;
    S.lane = 1;
    S.shield = false;
    S.invincibleUntil = 0;
    S.spawnTimer = 700;
    S.orbTimer = 1200;
    S.newBest = false;
    S.cardAt = 0;
    S.sparkAt = 0;
    S.threatHot = false;
    S.rush = -1;
    if (trailLayer) trailLayer.innerHTML = '';
    if (threatLine) threatLine.classList.remove('is-hot', 'is-danger');
    board.style.setProperty('--focus', '1');
    board.style.setProperty('--rush', '0');
    board.classList.remove('is-fast');
    if (playerShield) playerShield.hidden = true;
    if (playerInner) playerInner.style.setProperty('--tilt', '0deg');
    playerEl.classList.remove('is-hit');
    board.classList.remove('is-stageup');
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
    if (Sfx) Sfx.unlock();
    S.cdTimers.push(setTimeout(function () { S.countVal = 2; renderCount(); }, COUNT_STEP));
    S.cdTimers.push(setTimeout(function () { S.countVal = 1; renderCount(); }, COUNT_STEP * 2));
    S.cdTimers.push(setTimeout(function () { clearCd(); beginRun(); }, COUNT_STEP * 3));
  }

  function beginRun() {
    S.state = 'run';
    S.lastTs = performance.now();
    showOnly(null);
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
    ghostAt(S.lane, dir * 7);
    S.lane = next;
    playerEl.style.transform = 'translateX(' + (next * 100) + '%)';
    board.style.setProperty('--focus', String(next));
    tiltTo(dir * 14);
    if (Sfx) Sfx.whoosh();
  }

  /* ---------- input ---------- */
  function onBoardTap(x) {
    if (S.state === 'over') {
      if (Date.now() - S.cardAt >= CARD_TAP_MS) startRun();
      return;
    }
    if (S.state !== 'run') return;
    var r = board.getBoundingClientRect();
    var lane = Math.floor((x - r.left) / (r.width / S.lanes));
    moveTo(lane);
  }

  board.addEventListener('pointerdown', function (e) {
    if (e.target && e.target.closest && e.target.closest('button, a')) return;
    onBoardTap(e.clientX);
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
    var text = t('share.text', { score: S.score, sec: secs(), url: shareUrl() });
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
       are skipped so a long jump measures time/score, not a death. */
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
  layout();
  board.style.setProperty('--focus', '1');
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
