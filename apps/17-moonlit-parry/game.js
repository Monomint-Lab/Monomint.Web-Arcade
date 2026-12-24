/* MonoMint · NO.17 달빛 슬래시 (Moonlit Slash) — game logic v2.0.0
   ---------------------------------------------------------------------------
   Pull-back slingshot slash action against the moonlit guardian 은록.

   How a run works
     · Touch anywhere and drag back (slingshot). The aim guide shows pull
       power, the shot arrow and the dotted first wall bounce. Release to
       launch 달토끼 as a starlight bullet.
     · The bullet bounces off walls, forest minis (슬라임·도깨비불·버섯) and
       은록. Every contact with a foe is an automatic slash: hit-stop, slash
       crescent, sparks, and a rising musical note per combo. The wall-bounce
       budget (반사 3) limits the pinball; hits on foes are free.
     · Multiplicative score / damage ladder (steering: numbers must pop):
         damage = 10 × combo mult × upgrades × (awakened ? 2 : 1)
         points = 50 × combo mult × (awakened ? 2 : 1)
       combo mult = 1 + (combo − 1) × (0.25 + 0.10 × 콤보 강화)
     · After the bullet returns home the minis take their turn: slimes hop one
       step toward home, wisps and mushrooms draw warning lines and fire. Any
       hit stuns a mini, interrupts its charge and knocks a slime back.
     · Clearing a wave's minis + its share of 은록's HP opens a 3-choice
       synergy draft, then the guardian changes phase palette (3 waves).
     · Hits charge the moonlight gauge. At 100 % the NEXT shot is a golden
       awakened shot: double damage, pierces without bouncing, shockwaves on
       every hit, stuns all minis, golden trail.
   --------------------------------------------------------------------------- */
(function () {
  'use strict';

  var Art = window.MoonParryArt, GEO = Art.GEO;
  var Snd = window.MoonParryAudio || null;

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function t(key, vars) {
    try { if (window.MonoMintI18n) return window.MonoMintI18n.t(key, vars); } catch (e) { /* ignore */ }
    return key;
  }
  function gtagSafe() {
    if (typeof window.gtag === 'function') {
      try { window.gtag.apply(window, arguments); } catch (e) { /* analytics never stops the game */ }
    }
  }

  /* ---------- constants ---------- */
  var STORE = 'monomint.moonlitslash.v2';
  var FIELD = GEO.field, HOME = GEO.home, BOSS_C = GEO.bossHit;
  var HERO_R = 7;
  var BOSS_SEG = [110, 120, 140];
  var BOSS_MAX = BOSS_SEG[0] + BOSS_SEG[1] + BOSS_SEG[2];       // 370
  var WAVE_FLOOR = [BOSS_SEG[1] + BOSS_SEG[2], BOSS_SEG[2], 0]; // 260 · 140 · 0
  var MAX_HEARTS = 3;
  var GAUGE_MAX = 100;
  var BASE_DMG = 10;
  var BASE_SCORE = 50;
  var BASE_BOUNCE = 3;                    // wall rebounds per shot (반사)
  var SPEED_MIN = 150, SPEED_MAX = 290;   // art px / s
  var PULL_MAX = 56;                      // art px drag for full power
  var DOOR = 42;                          // slime 'at the door' distance to home
  var SLIME_STOP = 40;                    // slimes never overlap the hero sprite at home
  var KILL_SCORE = { slime: 100, wisp: 180, mush: 320 };
  var FOE_DEF = {
    slime: { hp: 14, r: 9, chargeMax: 0, step: 25 },
    wisp:  { hp: 22, r: 8, chargeMax: 1 },
    mush:  { hp: 36, r: 9, chargeMax: 2 }
  };
  var WAVE_CLEAR_BONUS = 500;
  var HEART_CLEAR_BONUS = 300;
  var GRADES = [
    { key: 's', min: 11000 }, { key: 'a', min: 8000 }, { key: 'b', min: 5000 }, { key: 'c', min: 0 }
  ];
  var RANK = { d: 0, c: 1, b: 2, a: 3, s: 4 };
  var SYNERGIES = [
    { id: 'rebound', max: 3 },
    { id: 'ramp', max: 2 },
    { id: 'shock', max: 2 },
    { id: 'crit', max: 1 },
    { id: 'heal', max: 2 },
    { id: 'combo', max: 2 },
    { id: 'boss', max: 2 },
    { id: 'gauge', max: 1 },
    { id: 'power', max: 2 }
  ];
  var WAVES = [
    { foes: [
      { t: 'slime', x: 42, y: 176 }, { t: 'slime', x: 138, y: 176 }, { t: 'wisp', x: 32, y: 126 }
    ] },
    { foes: [
      { t: 'slime', x: 34, y: 150 }, { t: 'slime', x: 146, y: 150 }, { t: 'wisp', x: 150, y: 100 }, { t: 'mush', x: 26, y: 198 }
    ] },
    { foes: [
      { t: 'slime', x: 30, y: 184 }, { t: 'slime', x: 150, y: 184 }, { t: 'slime', x: 32, y: 118 },
      { t: 'wisp', x: 150, y: 112 }, { t: 'wisp', x: 64, y: 164 }, { t: 'mush', x: 152, y: 212 }
    ] }
  ];

  /* ---------- elements ---------- */
  var board = $('board'), cv = $('scene'), ctx = cv.getContext('2d');
  var elScore = $('scoreVal'), elBest = $('bestVal'), elComboChip = $('comboChip'), elCombo = $('comboVal'), elMult = $('comboMult');
  var elFeverChip = $('feverChip'), elFeverVal = $('feverVal'), elGaugeFill = $('gaugeFill');
  var elHearts = $('heartRow'), elPhaseLine = $('phaseLine');
  var elBossName = $('bossName'), elBossHpFill = $('bossHpFill'), elBossHpText = $('bossHpText'), elBossPhase = $('bossPhase'), elBossWard = $('bossWard');
  var elPop = $('popText'), elLive = $('liveText');
  var ovStart = $('ovStart'), ovPause = $('ovPause'), ovSynergy = $('ovSynergy'), ovResult = $('ovResult');
  var synCards = $('synCards');
  var elResultTitle = $('resultTitle'), elResultScore = $('resultScore'), elGradeBadge = $('gradeBadge'), elGradeLetter = $('gradeLetter'), elGradeName = $('gradeName');
  var elResultDetail = $('resultDetail'), elResultTime = $('resultTime'), elResultCombo = $('resultCombo'), elResultBest = $('resultBest'), elNewBest = $('newBestBadge'), elResultNote = $('resultNote');
  var btnStart = $('startBtn'), btnAgain = $('againBtn'), btnPause = $('pauseBtn'), btnResume = $('resumeBtn'), btnQuit = $('quitBtn'), btnCopy = $('copyBtn'), btnSound = $('soundBtn');

  /* ---------- persisted record ---------- */
  var rec = { best: 0, bestGrade: '', bestWave: 0, clears: 0, plays: 0, muted: false };
  (function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          rec.best = +o.best || 0; rec.bestGrade = String(o.bestGrade || '');
          rec.bestWave = +o.bestWave || 0; rec.clears = +o.clears || 0; rec.plays = +o.plays || 0;
          rec.muted = !!o.muted;
        }
      }
    } catch (e) { /* private mode: the run still works, just not saved */ }
  })();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(rec)); } catch (e) { /* ignore */ } }

  /* ---------- run state ---------- */
  var state = 'start';            // start | run | pause | over | win
  var mode = 'aim';               // aim | flight | return | enemy | closing | synergy
  var ambient = 0;                // always-running animation clock
  var runT = 0;                   // simulation clock (frozen by hit-stop)
  var wave = 0, phase = 0, prevPhase = 0, blend = 1, transition = 0;
  var bossHp = BOSS_MAX, hearts = MAX_HEARTS, score = 0;
  var maxCombo = 0, kills = 0, hitsTotal = 0, wallsTotal = 0, shotsFired = 0;
  var gauge = 0, feverReady = false, feverShot = false, dazed = false;
  var syn = {};
  var foes = [], foeSeq = 0;
  var shot = null;                // live shot while mode === 'flight'
  var ret = null;                 // return tween
  var trail = [], slashes = [], waves = [], floats = [], parts = [], bolts = [];
  var hitstop = 0, shakeAmp = 0, flashA = 0, flashC = '#ffffff';
  var heroFlash = 0, heroFlashC = '#ffffff', heroHurtT = 0;
  var bossFlash = 0, bossLunge = 0, bossRoar = 0, bossDead = 0, bossHurtT = 0;
  var closingWin = true, closingT = 0, closingShown = false;
  var enemyT = 0, enemyQueue = [], enemyAct = 0, enemyDur = 0, pendingHits = [];
  var synOptions = [];
  var drag = null;                // active slingshot drag
  var kb = { angle: -Math.PI / 2, power: 0.72, charging: false, chargeT: 0 };
  var newBestNow = false, liveBest = false, finished = false, lastResult = null;
  var evLog = [];
  var wardPopAt = -9;
  var lastPhase = -1, lastHearts = -1, lastGaugeTxt = '', lastFeverCls = '';
  var REDUCED = false;
  try { REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { REDUCED = false; }

  function ev(name) { evLog.push(name); if (evLog.length > 120) evLog.shift(); }

  /* ---------- canvas sizing (integer art-pixel scale, nearest neighbour) ---------- */
  var view = { k: 1 };
  function resize() {
    var cssW = board.clientWidth || 358;
    var dpr = Math.max(1, Math.round((window.devicePixelRatio || 1) * 10) / 10);
    var k = Math.max(1, Math.floor(cssW * Math.min(dpr, 2.5) / Art.W));
    view.k = k;
    if (cv.width !== Art.W * k || cv.height !== Art.H * k) {
      cv.width = Art.W * k; cv.height = Art.H * k;
    }
  }
  if (window.ResizeObserver) {
    try { new ResizeObserver(resize).observe(board); } catch (e) { /* ignore */ }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  /* ---------- text / HUD ---------- */
  function setTxt(el, s) { if (el && el.textContent !== s) el.textContent = s; }
  function fmt(n) { try { return Number(n).toLocaleString('en-US'); } catch (e) { return String(n); } }
  function phaseName(p) { return t('phase.' + (p + 1)); }

  function foesAlive() {
    var n = 0;
    for (var i = 0; i < foes.length; i++) if (foes[i].alive) n++;
    return n;
  }
  function wardActive() { return foesAlive() > 0 && bossHp <= WAVE_FLOOR[wave] + 0.001; }
  function waveCleared() { return foesAlive() === 0 && bossHp <= WAVE_FLOOR[wave] + 0.001; }
  function comboOf(c) { return 1 + Math.max(0, c - 1) * (0.25 + 0.10 * (syn.combo || 0)); }
  function fmtMult(m) { var v = Math.round(m * 100) / 100; return (v % 1 === 0) ? String(v) : v.toFixed(2).replace(/0$/, ''); }

  function updateHud() {
    setTxt(elScore, fmt(score));
    setTxt(elBest, rec.best > 0 ? fmt(rec.best) : '—');
    var liveCombo = shot ? shot.combo : 0;
    if (elComboChip) elComboChip.hidden = liveCombo < 1;
    if (liveCombo >= 1) {
      setTxt(elCombo, '×' + liveCombo);
      setTxt(elMult, t('hud.mult', { n: fmtMult(comboOf(liveCombo)) }));
    }
    // moonlight gauge / awakened state
    var fcls = feverShot ? 'is-active' : (feverReady ? 'is-ready' : '');
    if (elFeverChip && lastFeverCls !== fcls) {
      lastFeverCls = fcls;
      elFeverChip.className = 'score score--fever' + (fcls ? ' ' + fcls : '');
    }
    var gtxt = feverShot ? t('hud.feverActive') : (feverReady ? t('hud.feverReady') : t('hud.gaugePct', { n: Math.floor(gauge) }));
    if (lastGaugeTxt !== gtxt) { lastGaugeTxt = gtxt; setTxt(elFeverVal, gtxt); }
    if (elGaugeFill) elGaugeFill.style.width = clamp(gauge, 0, GAUGE_MAX).toFixed(1) + '%';
    // hearts
    if (lastHearts !== hearts) {
      lastHearts = hearts;
      if (elHearts) {
        var hs = elHearts.querySelectorAll('.heart');
        for (var i = 0; i < hs.length; i++) hs[i].classList.toggle('is-off', i >= hearts);
        elHearts.setAttribute('aria-label', t('a11y.hearts', { n: hearts, max: MAX_HEARTS }));
      }
    }
    // wave line + boss bar
    if (lastPhase !== phase) {
      lastPhase = phase;
      setTxt(elPhaseLine, t('hud.waveLine', { n: phase + 1, name: phaseName(phase) }));
    }
    var pct = clamp(bossHp / BOSS_MAX, 0, 1) * 100;
    if (elBossHpFill) elBossHpFill.style.width = pct.toFixed(2) + '%';
    setTxt(elBossHpText, fmt(Math.max(0, Math.ceil(bossHp))) + ' / ' + BOSS_MAX);
    setTxt(elBossPhase, (phase + 1) + ' / 3');
    if (elBossWard) {
      var on = wardActive();
      if (elBossWard.hidden === on) elBossWard.hidden = !on;
    }
    board.dataset.phase = String(phase);
    board.dataset.state = state;
    board.dataset.mode = mode;
    if (btnPause) btnPause.setAttribute('aria-pressed', state === 'pause' ? 'true' : 'false');
  }

  function showPop(text, cls) {
    if (!elPop) return;
    elPop.textContent = text;
    elPop.className = 'pop';
    void elPop.offsetWidth;                       // restart the CSS animation
    elPop.className = 'pop pop--' + (cls || 'good') + ' is-on';
  }
  function hidePop() { if (elPop) elPop.className = 'pop'; }
  function say(text) { if (elLive) elLive.textContent = text; }

  /* ---------- sound ---------- */
  function reflectSound() {
    if (Snd) Snd.setMuted(rec.muted);
    if (!btnSound) return;
    btnSound.classList.toggle('is-muted', rec.muted);
    btnSound.setAttribute('aria-pressed', rec.muted ? 'false' : 'true');
    btnSound.setAttribute('aria-label', t(rec.muted ? 'a11y.soundOn' : 'a11y.soundOff'));
  }
  if (btnSound) btnSound.addEventListener('click', function () {
    rec.muted = !rec.muted; save(); reflectSound();
    if (Snd && !rec.muted) { Snd.unlock(); Snd.ui(); }
  });
  function sfx(name, a, b) {
    if (Snd && !rec.muted && typeof Snd[name] === 'function') { try { Snd[name](a, b); } catch (e) { /* never stop for sound */ } }
  }
  function buzz(ms) {
    if (REDUCED) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ }
  }

  /* ---------- particles / floats / fx ---------- */
  var GOLD = ['#ffffff', '#fee761', '#f9c22b', '#f79617'];
  var MINT = ['#ffffff', '#8ff8e2', '#30e1b9', '#0eaf9b'];
  var RED = ['#ffffff', '#fca790', '#f04f78', '#c32454'];
  var ICE = ['#ffffff', '#c8fff4', '#8fd3ff', '#4d9be6'];

  function addPart(x, y, vx, vy, g, life, w, h, c) {
    if (parts.length > 190) return;
    parts.push({ x: x, y: y, vx: vx, vy: vy, g: g, life: life, max: life, w: w, h: h, c: c, a: 1 });
  }
  function burst(x, y, n, colors, opt) {
    opt = opt || {};
    if (REDUCED) n = Math.max(3, Math.round(n * 0.35));
    var sp = opt.speed || 60, up = opt.up || 30, g = opt.g === undefined ? 140 : opt.g;
    for (var i = 0; i < n; i++) {
      var a = (opt.dir !== undefined ? opt.dir : -Math.PI / 2) + (Math.random() - 0.5) * (opt.spread || Math.PI * 2);
      var v = sp * (0.35 + Math.random() * 0.85);
      var vx = Math.cos(a) * v + (opt.vx || 0), vy = Math.sin(a) * v - up * Math.random();
      var sz = Math.random() < 0.3 ? 2 : 1;
      addPart(x + (Math.random() - 0.5) * (opt.rx || 4), y + (Math.random() - 0.5) * (opt.ry || 4),
        vx, vy, g, 0.3 + Math.random() * (opt.life || 0.45), sz, sz, colors[(Math.random() * colors.length) | 0]);
    }
  }
  function updateParts(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var q = parts[i];
      q.life -= dt;
      if (q.life <= 0) { parts.splice(i, 1); continue; }
      q.vy += q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.a = clamp(q.life / q.max, 0, 1);
    }
  }
  function addFloat(x, y, text, col) {
    if (floats.length > 26) floats.shift();
    floats.push({ x: x, y: y, text: text, life: 0.72, max: 0.72, col: col || '#fff8d0' });
  }
  function addSlash(x, y, ang, gold) {
    if (slashes.length > 22) slashes.shift();
    slashes.push({ x: x, y: y, ang: ang, life: 0.26, max: 0.26, gold: !!gold });
  }
  function addWave(x, y, r0, r1, col, life, thick) {
    if (waves.length > 18) waves.shift();
    waves.push({ x: x, y: y, r0: r0, r1: r1, col: col || '#8ff8e2', life: life || 0.3, max: life || 0.3, thick: thick || 1 });
  }
  function addShake(a) { if (!REDUCED) shakeAmp = Math.max(shakeAmp, a); }
  // 약한 플래시가 더 강한 플래시(피격 빨강)의 색을 덮지 않게 함
  function addFlash(a, c) { if (a >= flashA) { flashA = a; flashC = c || '#ffffff'; } }
  function addTrail() {
    if (!shot) return;
    trail.push({ x: shot.x, y: shot.y, life: 0.32, max: 0.32, gold: shot.golden, s: shot.golden ? 3 : 2 });
    if (trail.length > 30) trail.shift();
  }

  /* ---------- run flow ---------- */
  function showOverlay(which) {
    if (ovStart) ovStart.classList.toggle('hidden', which !== 'start');
    if (ovPause) ovPause.classList.toggle('hidden', which !== 'pause');
    if (ovSynergy) ovSynergy.classList.toggle('hidden', which !== 'synergy');
    if (ovResult) ovResult.classList.toggle('hidden', which !== 'result');
  }

  function spawnWave(w) {
    foes = [];
    var defs = WAVES[w].foes;
    for (var i = 0; i < defs.length; i++) {
      var d = FOE_DEF[defs[i].t];
      foes.push({
        id: ++foeSeq, type: defs[i].t, x: defs[i].x, y: defs[i].y,
        hp: d.hp, maxHp: d.hp, r: d.r, alive: true, charge: 0, chargeMax: d.chargeMax,
        flash: 0, fireT: 0, attackT: 0, atDoor: false, stun: false, hopT: 9, hopDur: 0.26,
        hx0: 0, hy0: 0, hx1: 0, hy1: 0
      });
    }
  }

  function resetRun() {
    runT = 0; wave = 0; phase = 0; prevPhase = 0; blend = 1; transition = 0;
    bossHp = BOSS_MAX; hearts = MAX_HEARTS; score = 0; maxCombo = 0; kills = 0; hitsTotal = 0; wallsTotal = 0; shotsFired = 0;
    gauge = 0; feverReady = false; feverShot = false; dazed = false;
    syn = {}; for (var i = 0; i < SYNERGIES.length; i++) syn[SYNERGIES[i].id] = 0;
    foes = []; foeSeq = 0;
    shot = null; ret = null; trail = []; slashes = []; waves = []; floats = []; parts = []; bolts = [];
    hitstop = 0; shakeAmp = 0; flashA = 0; flashC = '#ffffff';
    heroFlash = 0; heroHurtT = 0; bossFlash = 0; bossLunge = 0; bossRoar = 0; bossDead = 0; bossHurtT = 0;
    closingWin = true; closingT = 0; closingShown = false;
    enemyT = 0; enemyQueue = []; enemyAct = 0; enemyDur = 0; pendingHits = [];
    synOptions = []; drag = null; kb.charging = false; kb.chargeT = 0; kb.angle = -Math.PI / 2; kb.power = 0.72;
    newBestNow = false; liveBest = false; finished = false; lastResult = null;
    evLog = []; wardPopAt = -9;
    lastPhase = -1; lastHearts = -1; lastGaugeTxt = ''; lastFeverCls = '';
  }

  function startRun() {
    resetRun();
    spawnWave(0);
    state = 'run'; mode = 'aim';
    if (Snd) Snd.unlock();
    sfx('start');
    showOverlay(null);
    hidePop();
    updateHud();
    showPop(t('pop.ready'), 'ready');
    say(t('a11y.startRun'));
    ev('start');
    gtagSafe('event', 'game_start', { game: 'moonlit-slash' });
  }

  function pauseRun() {
    if (state !== 'run' || mode === 'synergy' || mode === 'closing') return;
    state = 'pause';
    if (drag) cancelDrag(true);
    if (kb.charging) { kb.charging = false; sfx('pullEnd'); }
    showOverlay('pause');
    updateHud();
  }
  function resumeRun() {
    if (state !== 'pause') return;
    state = 'run';
    showOverlay(mode === 'synergy' ? 'synergy' : null);
    updateHud();
  }
  function quitToStart() {
    resetRun();
    state = 'start'; mode = 'aim';
    showOverlay('start');
    updateHud();
  }

  function finishRun(win) {
    if (finished) return;
    finished = true;
    state = win ? 'win' : 'over';
    mode = 'aim';
    var sec = Math.round(runT * 100) / 100;
    if (win) score += hearts * HEART_CLEAR_BONUS;
    var gk = 'd';
    if (win) {
      for (var i = 0; i < GRADES.length; i++) { if (score >= GRADES[i].min) { gk = GRADES[i].key; break; } }
    }
    var prevBest = rec.best;
    newBestNow = score > prevBest && score > 0;
    rec.plays += 1;
    if (score > rec.best) { rec.best = score; rec.bestGrade = gk; }
    else if (win && RANK[gk] > RANK[rec.bestGrade || 'd']) { rec.bestGrade = gk; }
    if (wave + 1 > rec.bestWave) rec.bestWave = wave + 1;
    if (win) rec.clears += 1;
    save();
    lastResult = {
      win: win, score: score, grade: gk, time: sec, wave: wave, maxCombo: maxCombo,
      kills: kills, hits: hitsTotal, walls: wallsTotal, shots: shotsFired, hearts: hearts
    };
    hidePop();
    renderResult();
    showOverlay('result');
    updateHud();
    if (win) {
      sfx('win');
      if (newBestNow) sfx('newBest', 0);
      for (var k = 0; k < 46; k++) {
        var a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 70;
        addPart(GEO.bossX + (Math.random() - 0.5) * 46, 96 + (Math.random() - 0.5) * 44, Math.cos(a) * sp, Math.sin(a) * sp - 24, 12, 0.7 + Math.random() * 0.9, Math.random() < 0.4 ? 2 : 1, 1, GOLD[(Math.random() * GOLD.length) | 0]);
      }
    } else {
      sfx('lose');
    }
    say(t(win ? 'a11y.win' : 'a11y.over', { score: fmt(score) }));
    ev(win ? 'win' : 'lose');
    gtagSafe('event', 'game_over', { game: 'moonlit-slash', score: score, win: win ? 1 : 0 });
  }

  function renderResult() {
    if (!lastResult) return;
    var r = lastResult;
    setTxt(elResultTitle, t(r.win ? 'result.winTitle' : 'result.loseTitle'));
    setTxt(elResultScore, t('result.score', { score: fmt(r.score) }));
    if (elGradeBadge) elGradeBadge.setAttribute('data-grade', r.grade);
    setTxt(elGradeLetter, r.grade.toUpperCase());
    setTxt(elGradeName, t('grade.' + r.grade + '.name'));
    setTxt(elResultDetail, t('result.detail', { combo: r.maxCombo, kills: r.kills, hits: r.hits }));
    setTxt(elResultTime, t('result.time', { sec: r.time.toFixed(1) }));
    setTxt(elResultCombo, t('result.shots', { n: r.shots, walls: r.walls }));
    setTxt(elResultBest, t('result.best', { best: fmt(rec.best) }));
    setTxt(elResultNote, r.win ? t('result.noteWin', { waves: 3 }) : t('result.noteLose', { n: r.wave + 1, name: phaseName(r.wave) }));
    if (elNewBest) elNewBest.hidden = !(newBestNow && r.score > 0);
    if (btnCopy) { btnCopy.disabled = false; setTxt(btnCopy, t('copy')); }
  }

  /* ---------- gauge / fever ---------- */
  function gainGauge(n) {
    if (feverShot || feverReady) return;
    gauge = clamp(gauge + n * (1 + 0.3 * (syn.gauge || 0)), 0, GAUGE_MAX);
    if (gauge >= GAUGE_MAX) {
      gauge = GAUGE_MAX; feverReady = true;
      sfx('feverReady');
      showPop(t('pop.feverReady'), 'fever');
      addFlash(0.22, '#fee761');
      addWave(GEO.home.x, GEO.home.y, 6, 44, '#fee761', 0.5, 1);
      burst(GEO.home.x, GEO.home.y, 18, GOLD, { speed: 60, up: 20, g: 0, rx: 8, ry: 8 });
      say(t('a11y.feverReady'));
      ev('feverReady');
    }
  }

  /* every score gain goes through here so the mid-run NEW BEST cheer fires once */
  function addScore(p) {
    score += p;
    if (!liveBest && rec.best > 0 && score > rec.best) {
      liveBest = true;
      showPop(t('pop.newBest'), 'best');
      sfx('newBest');
      addFlash(0.3, '#fee761');
      say(t('a11y.newBest', { score: fmt(score) }));
      burst(GEO.home.x, GEO.home.y - 20, 16, GOLD, { speed: 70, up: 30, g: 90, rx: 22, ry: 22 });
      ev('liveBest');
    }
  }

  /* ---------- combat ---------- */
  function comboMilestone(c) {
    var m = c === 3 || c === 5 || c === 10 || c === 15 || (c > 10 && c % 5 === 0);
    if (!m) return;
    var key = c >= 10 ? 'pop.comboBig' : 'pop.combo';
    showPop(t(key, { n: c, m: fmtMult(comboOf(c)) }), c >= 10 ? 'combo-big' : 'combo');
    sfx('combo', c);
    gainGauge(4);
    var gold = c >= 10;
    addFlash(gold ? 0.3 : 0.14, gold ? '#fee761' : '#8ff8e2');
    addShake(gold ? 2.8 : (c >= 5 ? 2.0 : 1.3));
    if (gold) { addWave(GEO.home.x, GEO.home.y, 10, 70, '#fee761', 0.45, 1); hitstop = Math.max(hitstop, 0.12); }
    ev('combo:' + c);
  }

  function hitFoe(f, dmg, srcX, srcY, gold) {
    var dealt = Math.min(f.hp, dmg);
    f.hp -= dmg; f.flash = 1;
    f.stun = true;
    f.charge = 0;
    if (f.type === 'slime' && f.hp > 0) {
      var dx = f.x - HOME.x, dy = f.y - HOME.y, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      f.x = clamp(f.x + dx / dl * 15, FIELD.l + 12, FIELD.r - 12);
      f.y = clamp(f.y + dy / dl * 15, FIELD.t + 12, FIELD.b - 12);
      f.atDoor = false;
    }
    burst(f.x, f.y, gold ? 24 : 16, gold ? GOLD : RED, { speed: gold ? 92 : 70, up: 24, g: 120, rx: 8, ry: 8 });
    burst(f.x, f.y, 5, ['#ffffff'], { speed: 38, up: 10, g: 0, rx: 6, ry: 6 });
    sfx('hitFoe');
    var killed = false;
    if (f.hp <= 0) {
      f.alive = false; killed = true;
      kills++;
      addScore(KILL_SCORE[f.type] || 100);
      gainGauge(8);
      addFloat(f.x, f.y - 10, '+' + (KILL_SCORE[f.type] || 100), '#fee761');
      burst(f.x, f.y, 26, gold ? GOLD : MINT, { speed: 96, up: 28, g: 90, rx: 10, ry: 10, life: 0.6 });
      addWave(f.x, f.y, 4, 26, gold ? '#fee761' : '#8ff8e2', 0.32, 1);
      sfx('kill');
      ev('kill:' + f.type);
    }
    return killed;
  }

  function applyBossDamage(dmg) {
    var floor = WAVE_FLOOR[wave];
    if (bossHp <= floor + 0.001) {
      if (foesAlive() > 0) {
        if (runT - wardPopAt > 0.9) {
          wardPopAt = runT;
          showPop(t('pop.ward'), 'ward');
          sfx('ward');
        }
        ev('ward');
        return 0;
      }
      return 0;
    }
    var eff = Math.min(dmg, bossHp - floor);
    bossHp -= eff;
    return eff;
  }

  /* one slash on a mini or on 은록. combo already incremented by caller. */
  function slashFoe(f, nx, ny, baseMult) {
    var c = shot.combo, m = comboOf(c);
    var dmg = BASE_DMG * m * baseMult;
    if (syn.ramp) dmg *= 1 + 0.25 * shot.rampStacks;
    if (syn.crit && c === 1) dmg *= 2;         // 첫 타격 크리티컬 ×2
    if (shot.golden) dmg *= 2;
    var pts = Math.round(BASE_SCORE * m * (shot.golden ? 2 : 1));
    addScore(pts);
    hitsTotal++;
    gainGauge(6);
    var killed = hitFoe(f, dmg, shot.x, shot.y, shot.golden);
    addSlash(f.x, f.y, Math.atan2(-ny, -nx), shot.golden);
    addFloat(f.x, f.y - 14, '+' + pts, shot.golden ? '#fee761' : (c >= 3 ? '#ffe761' : '#8ff8e2'));
    sfx('slash', c, shot.golden ? 1 : 0);
    // hit-stop: 50 ms normal · 80–120 ms for big moments (never over 200 ms)
    hitstop = Math.max(hitstop, killed ? (c >= 5 ? 0.12 : 0.09) : (shot.golden ? 0.08 : (c >= 5 ? 0.08 : 0.05)));
    addFlash(shot.golden ? 0.26 : (REDUCED ? 0.08 : 0.16), shot.golden ? '#fee761' : '#ffffff');
    addShake(shot.golden ? 2.2 : (0.7 + Math.min(2.0, c * 0.22)));
    buzz(c >= 5 ? 14 : 6);
    comboMilestone(c);
    if (shot.golden) doShockwave(f.x, f.y, dmg, f.id);
    if (syn.ramp && !shot.golden) shot.rampStacks++;
    if (waveCleared()) endShot();
  }

  function slashBoss(nx, ny) {
    var c = shot.combo, m = comboOf(c);
    var dmg = BASE_DMG * m;
    if (syn.ramp) dmg *= 1 + 0.25 * shot.rampStacks;
    if (syn.crit && c === 1) dmg *= 2;         // 첫 타격 크리티컬 ×2
    if (syn.boss) dmg *= 1.3;
    if (shot.golden) dmg *= 2;
    var pts = Math.round(BASE_SCORE * m * (shot.golden ? 2 : 1));
    var dealt = applyBossDamage(dmg);
    addScore(pts);
    hitsTotal++;
    gainGauge(6);
    bossFlash = 1; bossHurtT = 0.4; bossLunge = -0.6;
    var hx = shot.x, hy = shot.y;
    addSlash(hx, hy, Math.atan2(-ny, -nx), shot.golden);
    addFloat(hx, hy - 12, dealt > 0 ? (dealt >= 2 ? '+' + pts : '+' + pts) : t('pop.wardShort'), dealt > 0 ? (shot.golden ? '#fee761' : (c >= 3 ? '#ffe761' : '#8ff8e2')) : '#b9c7d6');
    burst(hx, hy, shot.golden ? 26 : 18, shot.golden ? GOLD : MINT, { speed: 88, up: 26, g: 110, rx: 10, ry: 10 });
    sfx('slash', c, shot.golden ? 1 : 0);
    sfx('bossHurt');
    hitstop = Math.max(hitstop, c >= 5 ? 0.1 : (shot.golden ? 0.09 : (c >= 3 ? 0.08 : 0.05)));
    addFlash(shot.golden ? 0.28 : (REDUCED ? 0.1 : 0.18), shot.golden ? '#fee761' : '#ffffff');
    addShake(shot.golden ? 2.4 : (0.8 + Math.min(2.2, c * 0.24)));
    buzz(c >= 5 ? 16 : 7);
    comboMilestone(c);
    if (shot.golden) doShockwave(hx, hy, dmg, 0);
    if (syn.ramp && !shot.golden) shot.rampStacks++;
    if (waveCleared()) endShot();
    void nx; void ny;
  }

  /* area damage: golden shot shockwave (fired on every hit) and wall-shockwave synergy */
  function areaDamage(cx, cy, radius, dmg, skipId, col) {
    addWave(cx, cy, 6, radius, col || '#fee761', 0.36, 1);
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (!f.alive || f.id === skipId) continue;
      var dx = f.x - cx, dy = f.y - cy;
      if (dx * dx + dy * dy <= (radius + f.r) * (radius + f.r)) {
        var d = Math.ceil(dmg);
        hitFoe(f, d, cx, cy, true);
        addFloat(f.x, f.y - 12, '+' + d, col || '#fee761');
        addSlash(f.x, f.y, Math.atan2(dy, dx), true);
      }
    }
    var bx = cx - BOSS_C.x, by = cy - BOSS_C.y;
    if (bx * bx + by * by <= (radius + BOSS_C.r) * (radius + BOSS_C.r)) {
      var bd = applyBossDamage(Math.ceil(dmg));
      if (bd > 0) {
        bossFlash = Math.max(bossFlash, 0.8); bossHurtT = 0.35;
        addFloat(cx, cy - 22, '+' + bd, col || '#fee761');
      }
    }
  }
  function doShockwave(x, y, dmg, skipId) {
    areaDamage(x, y, 34, dmg * 0.6, skipId, '#fee761');
  }

  /* ---------- enemy turn ---------- */
  function startEnemyTurn() {
    mode = 'enemy';
    enemyT = 0; enemyAct = 0; pendingHits = [];
    enemyQueue = [];
    for (var i = 0; i < foes.length; i++) if (foes[i].alive) enemyQueue.push(foes[i]);
    if (dazed) {
      enemyDur = 0.72;
      showPop(t('pop.dazed'), 'good');
      sfx('dazed');
      ev('dazed');
    } else {
      enemyDur = 0.16 + enemyQueue.length * 0.11 + 0.36;
    }
    drag = null;
    updateHud();
  }

  function actEnemy(f) {
    if (!f.alive) return;
    if (f.stun) { f.stun = false; ev('stun:' + f.type); return; }
    if (f.type === 'slime') {
      var dx = HOME.x - f.x, dy = HOME.y - f.y, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      if (dl <= DOOR) {
        f.attackT = 0.42;
        sfx('foeFire');
        ev('slimeBite');
        pendingHits.push({ at: enemyT + 0.16, n: 1, done: false });
      } else {
        var mv = Math.min(FOE_DEF.slime.step, Math.max(0, dl - SLIME_STOP));
        f.hx0 = f.x; f.hy0 = f.y;
        f.hx1 = clamp(f.x + dx / dl * mv, FIELD.l + 12, FIELD.r - 12);
        f.hy1 = clamp(f.y + dy / dl * mv, FIELD.t + 12, FIELD.b - 12);
        f.hopT = 0;
        if (dl - mv <= DOOR) f.atDoor = true;
        ev('slimeHop');
      }
    } else {
      if (f.charge >= f.chargeMax) {
        f.fireT = 0.42;
        f.charge = 0;
        bolts.push({ x0: f.x, y0: f.y, x1: HOME.x, y1: HOME.y, t: 0, dur: 0.16, kind: 'orb', s: f.type === 'mush' ? 1.15 : 0.8 });
        sfx('foeFire');
        ev('foeFire:' + f.type);
        pendingHits.push({ at: enemyT + 0.16, n: 1, done: false });
      } else {
        f.charge++;
        sfx('charge', f.charge / f.chargeMax);
        ev('charge:' + f.type + ':' + f.charge);
      }
    }
  }

  function loseHeart(n) {
    hearts = Math.max(0, hearts - n);
    heroFlash = 1; heroFlashC = '#ff5a6e'; heroHurtT = 0.9;
    addFlash(REDUCED ? 0.28 : 0.45, '#c32454');
    addShake(3.0);
    sfx('hurt');
    buzz(45);
    showPop(t('pop.hurt'), 'miss');
    say(t('a11y.hurt', { n: hearts }));
    burst(GEO.home.x, GEO.home.y, 18, RED, { speed: 66, up: 20, g: 140, rx: 10, ry: 10 });
    ev('hurt:' + hearts);
    updateHud();
    if (hearts <= 0) startClosing(false);
  }

  function finishEnemyTurn() {
    pendingHits = [];
    bolts = [];
    for (var i = 0; i < foes.length; i++) foes[i].stun = false;
    dazed = false;
    if (hearts <= 0) { startClosing(false); return; }
    if (waveCleared()) {
      if (wave >= WAVES.length - 1) startClosing(true); else openSynergy();
      return;
    }
    mode = 'aim';
    drag = null;
    updateHud();
  }

  function stepEnemy(dt) {
    enemyT += dt;
    // bolt flight visuals
    for (var b = bolts.length - 1; b >= 0; b--) {
      bolts[b].t += dt;
      if (bolts[b].t >= bolts[b].dur) bolts.splice(b, 1);
    }
    if (!dazed) {
      while (enemyAct < enemyQueue.length && enemyT >= 0.16 + enemyAct * 0.11) {
        actEnemy(enemyQueue[enemyAct]);
        enemyAct++;
        if (mode !== 'enemy') return;      // a heart hit may have ended the run
      }
    }
    for (var i = 0; i < pendingHits.length; i++) {
      var p = pendingHits[i];
      if (!p.done && enemyT >= p.at) {
        p.done = true;
        loseHeart(p.n);
        if (mode !== 'enemy') return;
      }
    }
    if (enemyT >= enemyDur) finishEnemyTurn();
  }

  /* ---------- wave clear → synergy draft ---------- */
  function rollSynergies() {
    var pool = [];
    for (var i = 0; i < SYNERGIES.length; i++) {
      var s = SYNERGIES[i];
      if ((syn[s.id] || 0) < s.max) pool.push(s.id);
    }
    var out = [];
    while (out.length < 3 && pool.length) {
      var k = (Math.random() * pool.length) | 0;
      out.push(pool.splice(k, 1)[0]);
    }
    return out;
  }

  function openSynergy() {
    mode = 'synergy';
    drag = null;
    synOptions = rollSynergies();
    if (!synOptions.length) synOptions = ['rebound'];
    addScore(WAVE_CLEAR_BONUS);
    addFloat(GEO.home.x, 150, '+' + WAVE_CLEAR_BONUS, '#fee761');
    renderSynergy();
    showOverlay('synergy');
    hidePop();
    sfx('waveClear');
    ev('waveClear:' + wave);
    updateHud();
  }

  function renderSynergy() {
    if (!synCards) return;
    var html = '';
    for (var i = 0; i < synOptions.length; i++) {
      var id = synOptions[i];
      var lv = syn[id] || 0, max = 0;
      for (var k = 0; k < SYNERGIES.length; k++) if (SYNERGIES[k].id === id) max = SYNERGIES[k].max;
      html += '<button class="syn-card" type="button" data-syn="' + id + '" data-idx="' + i + '">' +
        '<span class="syn-key" aria-hidden="true">' + (i + 1) + '</span>' +
        '<b class="syn-name">' + esc(t('syn.' + id + '.name')) + '</b>' +
        '<span class="syn-desc">' + esc(t('syn.' + id + '.desc')) + '</span>' +
        '<span class="syn-lv">' + esc(t('syn.level', { a: lv, b: max })) + '</span>' +
        '</button>';
    }
    synCards.innerHTML = html;
    var btns = synCards.querySelectorAll('.syn-card');
    for (var b = 0; b < btns.length; b++) {
      (function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.preventDefault();
          btn.blur();
          chooseSynergy(btn.getAttribute('data-syn'));
        });
      })(btns[b]);
    }
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function applySynergy(id) {
    syn[id] = (syn[id] || 0) + 1;
    if (id === 'heal') { hearts = Math.min(MAX_HEARTS, hearts + 1); sfx('heal'); }
    synOptions = [];
    if (wave < WAVES.length - 1) {
      prevPhase = phase; phase += 1; wave = phase; blend = 0; transition = 1.4;
      bossRoar = 1; bossFlash = 0.6;
      spawnWave(wave);
      shot = null; trail = []; slashes = []; waves = []; floats = []; parts = []; bolts = [];
      hitstop = 0; enemyT = 0; enemyQueue = []; pendingHits = []; dazed = false;
      mode = 'aim';
      showOverlay(null);
      showPop(t('pop.wave', { n: wave + 1, name: phaseName(wave) }), 'phase');
      sfx('phaseUp', phase);
      addFlash(0.26, '#ffffff');
      say(t('a11y.wave', { n: wave + 1 }));
    }
    lastPhase = -1; lastHearts = -1; lastGaugeTxt = ''; lastFeverCls = '';
    updateHud();
  }

  function chooseSynergy(id) {
    if (state !== 'run' || mode !== 'synergy') return false;
    if (synOptions.indexOf(id) < 0) return false;
    sfx('synergyPick');
    ev('synergyPick:' + id);
    applySynergy(id);
    gtagSafe('event', 'synergy_pick', { game: 'moonlit-slash', id: id });
    return true;
  }
  function chooseSynergyIndex(i) {
    if (i < 0 || i >= synOptions.length) return false;
    return chooseSynergy(synOptions[i]);
  }

  /* ---------- closing (victory / defeat) ---------- */
  function startClosing(win) {
    if (mode === 'closing') return;
    closingWin = win; closingT = 0; closingShown = false;
    mode = 'closing';
    drag = null;
    if (win) {
      hitstop = Math.max(hitstop, 0.1);
      addFlash(0.55, '#ffffff');
      addShake(3.0);
      sfx('bossDown');
      for (var k = 0; k < 40; k++) {
        var a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 80;
        addPart(GEO.bossX + (Math.random() - 0.5) * 44, 104 + (Math.random() - 0.5) * 40, Math.cos(a) * sp, Math.sin(a) * sp - 20, 10, 0.6 + Math.random() * 0.8, Math.random() < 0.4 ? 2 : 1, 1, GOLD[(Math.random() * GOLD.length) | 0]);
      }
      showPop(t('pop.cleared'), 'best');
    }
    ev(win ? 'closingWin' : 'closingLose');
  }

  function stepClosing(dt) {
    closingT += dt;
    if (closingWin) {
      bossDead = clamp(closingT / 0.85, 0, 1);
      if (closingT >= 1.05) finishRun(true);
    } else {
      if (closingT >= 0.45) finishRun(false);
    }
  }

  /* ---------- firing & flight physics ---------- */
  function predictBounce(x, y, dx, dy) {
    var r = HERO_R, best = Infinity, nx = 0, ny = 0, ok = false, tt;
    if (dx > 1e-6) { tt = (FIELD.r - r - x) / dx; if (tt >= 0 && tt < best) { best = tt; nx = -1; ny = 0; ok = true; } }
    if (dx < -1e-6) { tt = (FIELD.l + r - x) / dx; if (tt >= 0 && tt < best) { best = tt; nx = 1; ny = 0; ok = true; } }
    if (dy > 1e-6) { tt = (FIELD.b - r - y) / dy; if (tt >= 0 && tt < best) { best = tt; nx = 0; ny = -1; ok = true; } }
    if (dy < -1e-6) { tt = (FIELD.t + r - y) / dy; if (tt >= 0 && tt < best) { best = tt; nx = 0; ny = 1; ok = true; } }
    if (!ok || !isFinite(best)) return null;
    var bx = x + dx * best, by = y + dy * best;
    var rx = nx !== 0 ? -dx : dx, ry = ny !== 0 ? -dy : dy;
    var ax = bx + rx * 26, ay = by + ry * 26;
    if (ax < FIELD.l + r) { ax = FIELD.l + r; ay = by + ry * ((bx - ax) / Math.abs(rx || 1e-6)); }
    return { bx: bx, by: by, nx: nx, ny: ny, rx: rx, ry: ry, ax: clamp(ax, FIELD.l + r, FIELD.r - r), ay: clamp(ay, FIELD.t + r, FIELD.b - r) };
  }

  function fireShot(dx, dy, power) {
    if (state !== 'run' || mode !== 'aim') return false;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-6) return false;
    dx /= len; dy /= len;
    power = clamp(power, 0.12, 1);
    var spMin = SPEED_MIN * (1 + 0.06 * (syn.heal || 0) + 0.10 * (syn.power || 0));
    var spMax = SPEED_MAX * (1 + 0.12 * (syn.heal || 0) + 0.20 * (syn.power || 0));
    var sp = lerp(spMin, spMax, power);
    var golden = feverReady;
    if (golden) { feverReady = false; feverShot = true; sfx('feverShot'); addFlash(0.3, '#fee761'); say(t('a11y.feverShot')); ev('goldenFire'); }
    shot = {
      x: HOME.x, y: HOME.y, vx: dx * sp, vy: dy * sp, speed: sp,
      combo: 0, rampStacks: 0, bouncesLeft: BASE_BOUNCE + (syn.rebound || 0) + (golden ? 1 : 0),
      golden: golden, t: 0, hitCd: {}, trailAcc: 0, dirx: dx, diry: dy
    };
    mode = 'flight';
    drag = null;
    shotsFired++;
    sfx('fire', golden ? 1 : 0);
    addWave(HOME.x, HOME.y, 4, 20, golden ? '#fee761' : '#8ff8e2', 0.24, 1);
    burst(HOME.x, HOME.y, golden ? 18 : 10, golden ? GOLD : MINT, { speed: 60, up: 8, g: 0, rx: 6, ry: 6 });
    addTrail();
    ev('fire:' + Math.round(dx * 100) / 100 + ',' + Math.round(dy * 100) / 100 + ':' + Math.round(power * 100) / 100 + (golden ? ':golden' : ''));
    updateHud();
    return true;
  }

  function endShot() {
    if (mode !== 'flight' || !shot) return;
    mode = 'return';
    ret = { x0: shot.x, y0: shot.y, t: 0, dur: 0.2 };
    ev('endShot:' + (shot ? shot.combo : 0));
  }

  function stepReturn(dt) {
    if (ret) {
      ret.t += dt;
      if (trail.length) trail.shift();
      if (ret.t >= ret.dur) {
        var wasGolden = shot && shot.golden;
        shot = null; ret = null; trail = [];
        if (wasGolden) {
          feverShot = false; gauge = 0; dazed = true;
          showPop(t('pop.awakenEnd'), 'good');
          sfx('feverEnd');
          lastFeverCls = ''; lastGaugeTxt = '';
        }
        if (waveCleared()) {
          if (wave >= WAVES.length - 1) startClosing(true); else openSynergy();
        } else if (hearts <= 0) startClosing(false);
        else startEnemyTurn();
      }
    }
  }

  function wallBounce(nx, ny) {
    if (shot.bouncesLeft <= 0) {
      addWave(shot.x, shot.y, 2, 14, shot.golden ? '#fee761' : '#cfe0ec', 0.24, 1);
      burst(shot.x, shot.y, 4, shot.golden ? GOLD : ICE, { speed: 26, up: 4, g: 10, rx: 2, ry: 2 });
      sfx('endBounce');
      endShot();
      return;
    }
    shot.bouncesLeft--;
    if (nx !== 0) { shot.vx = -shot.vx; shot.x = nx > 0 ? FIELD.l + HERO_R : FIELD.r - HERO_R; }
    else { shot.vy = -shot.vy; shot.y = ny > 0 ? FIELD.t + HERO_R : FIELD.b - HERO_R; }
    if (syn.ramp) shot.rampStacks++;
    wallsTotal++;
    addScore(10);
    gainGauge(2);
    sfx('wallBounce');
    addWave(shot.x, shot.y, 2, 11, shot.golden ? '#fee761' : '#8ff8e2', 0.22, 1);
    burst(shot.x, shot.y, 5, shot.golden ? GOLD : ICE, { speed: 34, up: 6, g: 20, rx: 3, ry: 3 });
    ev('wall:' + shot.bouncesLeft);
    if (syn.shock) {
      var sdmg = BASE_DMG * comboOf(Math.max(1, shot.combo)) * 0.6 * (1 + 0.25 * (syn.shock - 1));
      areaDamage(shot.x, shot.y, 26 + 4 * syn.shock, sdmg, 0, '#8ff8e2');
      addFloat(shot.x, shot.y - 10, '✦', '#8ff8e2');
      if (waveCleared()) { endShot(); return; }
    }
  }

  function stepFlightSub(dt) {
    shot.t += dt;
    for (var id in shot.hitCd) { shot.hitCd[id] -= dt; if (shot.hitCd[id] <= 0) delete shot.hitCd[id]; }
    shot.x += shot.vx * dt; shot.y += shot.vy * dt;
    var r = HERO_R;
    if (shot.x < FIELD.l + r) { shot.x = FIELD.l + r; wallBounce(1, 0); if (mode !== 'flight') return; }
    else if (shot.x > FIELD.r - r) { shot.x = FIELD.r - r; wallBounce(-1, 0); if (mode !== 'flight') return; }
    if (shot.y < FIELD.t + r) { shot.y = FIELD.t + r; wallBounce(0, 1); if (mode !== 'flight') return; }
    else if (shot.y > FIELD.b - r) { shot.y = FIELD.b - r; wallBounce(0, -1); if (mode !== 'flight') return; }

    // forest minis
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (!f.alive) continue;
      var dx = shot.x - f.x, dy = shot.y - f.y, rr = f.r + r;
      var d2 = dx * dx + dy * dy;
      if (d2 > rr * rr) continue;
      var d = Math.sqrt(d2) || 0.001, nx = dx / d, ny = dy / d;
      if (shot.golden) {
        if (!shot.hitCd['e' + f.id]) {
          shot.combo++;
          if (shot.combo > maxCombo) maxCombo = shot.combo;
          shot.hitCd['e' + f.id] = 0.22;
          slashFoe(f, nx, ny, 1);
          if (mode !== 'flight') return;
        }
      } else {
        // bounce off the mini (always reflect so the bullet never sticks inside)
        var vn = shot.vx * nx + shot.vy * ny;
        if (vn < 0) { shot.vx -= 2 * vn * nx; shot.vy -= 2 * vn * ny; }
        shot.x = f.x + nx * (rr + 0.6); shot.y = f.y + ny * (rr + 0.6);
        if (!shot.hitCd['e' + f.id]) {
          shot.hitCd['e' + f.id] = 0.1;
          shot.combo++;
          if (shot.combo > maxCombo) maxCombo = shot.combo;
          slashFoe(f, nx, ny, 1);
          if (mode !== 'flight') return;
        }
      }
    }
    // 은록
    var bx = shot.x - BOSS_C.x, by = shot.y - BOSS_C.y, br = BOSS_C.r + r;
    if (bx * bx + by * by <= br * br) {
      var bd = Math.sqrt(bx * bx + by * by) || 0.001, bnx = bx / bd, bny = by / bd;
      if (shot.golden) {
        if (!shot.hitCd['boss']) {
          shot.combo++;
          if (shot.combo > maxCombo) maxCombo = shot.combo;
          shot.hitCd['boss'] = 0.22;
          slashBoss(bnx, bny);
          if (mode !== 'flight') return;
        }
      } else {
        var bvn = shot.vx * bnx + shot.vy * bny;
        if (bvn < 0) { shot.vx -= 2 * bvn * bnx; shot.vy -= 2 * bvn * bny; }
        shot.x = BOSS_C.x + bnx * (br + 0.6); shot.y = BOSS_C.y + bny * (br + 0.6);
        if (!shot.hitCd['boss']) {
          shot.hitCd['boss'] = 0.1;
          shot.combo++;
          if (shot.combo > maxCombo) maxCombo = shot.combo;
          slashBoss(bnx, bny);
          if (mode !== 'flight') return;
        }
      }
    }
    if (shot) { shot.dirx = shot.vx; shot.diry = shot.vy; }
  }

  function stepFlight(dt) {
    var steps = Math.max(1, Math.ceil(dt / 0.008)), sdt = dt / steps;
    for (var s = 0; s < steps && mode === 'flight'; s++) stepFlightSub(sdt);
    if (mode !== 'flight' || !shot) return;
    shot.trailAcc += dt;
    while (shot.trailAcc >= 0.018) { shot.trailAcc -= 0.018; shot.hitCd = shot.hitCd || {}; addTrail(); }
    if (shot.t > 9) endShot();
  }

  /* ---------- simulation step ---------- */
  function step(dt) {
    if (state !== 'run') return;
    if (hitstop > 0) { hitstop -= dt; if (hitstop > 0) return; dt = -hitstop; hitstop = 0; }
    if (dt <= 0) return;
    if (mode === 'synergy') return;
    runT += dt;
    if (mode === 'flight') stepFlight(dt);
    else if (mode === 'return') stepReturn(dt);
    else if (mode === 'enemy') stepEnemy(dt);
    else if (mode === 'closing') stepClosing(dt);
    if (state === 'run' && mode === 'aim') {
      if (kb.charging) {
        kb.chargeT += dt;
        kb.power = clamp(0.15 + kb.chargeT * 1.15, 0.15, 1);
        if (Snd && typeof Snd.pullSet === 'function' && !rec.muted) { try { Snd.pullSet(kb.power); } catch (e) { /* ignore */ } }
      }
      if (drag && drag.active) {
        kb.angle = Math.atan2(drag.dy, drag.dx); kb.power = drag.power;
      }
    }
  }

  /* ---------- input: slingshot drag ---------- */
  function toArt(ev) {
    var r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / (r.width || 1) * Art.W, y: (ev.clientY - r.top) / (r.height || 1) * Art.H };
  }
  function dragBegin(x, y) {
    drag = { sx: x, sy: y, cx: x, cy: y, active: true, power: 0, dx: 0, dy: -1, len: 0 };
    sfx('pullStart');
    sfx('pullSet', 0);
  }
  function dragMove(x, y) {
    if (!drag) return;
    drag.cx = x; drag.cy = y;
    var pullX = x - drag.sx, pullY = y - drag.sy;
    var len = Math.sqrt(pullX * pullX + pullY * pullY);
    drag.len = len;
    drag.power = clamp(len / PULL_MAX, 0, 1);
    if (len > 1e-3) { drag.dx = -pullX / len; drag.dy = -pullY / len; }
    if (Snd && typeof Snd.pullSet === 'function' && !rec.muted) { try { Snd.pullSet(drag.power); } catch (e) { /* ignore */ } }
    if (drag.power >= 0.12) { kb.angle = Math.atan2(drag.dy, drag.dx); kb.power = drag.power; }
  }
  function dragFinish(fire) {
    if (!drag) return false;
    var d = drag;
    drag = null;
    sfx('pullEnd');
    if (fire && d.power >= 0.12) return fireShot(d.dx, d.dy, d.power);
    return false;
  }
  function cancelDrag(silent) {
    if (!drag) return;
    drag = null;
    if (!silent) sfx('pullEnd');
  }

  function onPointerDown(ev) {
    var tg = ev.target;
    if (state === 'run' && mode === 'aim') {
      if (tg && tg.closest && tg.closest('button, a, .ov, .syn-card')) return;
      if (!ev.isPrimary) return;
      ev.preventDefault();
      var p = toArt(ev);
      dragBegin(p.x, p.y);
      try { if (board.setPointerCapture && ev.pointerId !== undefined) board.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      return;
    }
    if ((state === 'over' || state === 'win') && tg && tg.closest) {
      // 1-tap instant retry: anywhere on the result card that is not a button or link
      if (tg.closest('button, a')) return;
      if (tg.closest('#ovResult')) { ev.preventDefault(); startRun(); }
    }
  }
  board.addEventListener('pointerdown', onPointerDown);
  var thumbPad = document.getElementById('thumbPad');
  if (thumbPad) thumbPad.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', function (ev) {
    if (!drag) return;
    if (ev.cancelable) ev.preventDefault();
    var p = toArt(ev);
    dragMove(p.x, p.y);
  }, { passive: false });
  window.addEventListener('pointerup', function (ev) {
    if (!drag) return;
    var p = toArt(ev);
    dragMove(p.x, p.y);
    dragFinish(true);
  });
  window.addEventListener('pointercancel', function () { dragFinish(false); });

  window.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if (state === 'run' && mode === 'synergy') {
      if (k === '1' || k === '2' || k === '3') { ev.preventDefault(); chooseSynergyIndex(+k - 1); return; }
    } else if (state === 'run' && mode === 'aim') {
      if (k === 'ArrowLeft') { ev.preventDefault(); kb.angle -= 0.1; return; }
      if (k === 'ArrowRight') { ev.preventDefault(); kb.angle += 0.1; return; }
      if (k === 'ArrowUp') { ev.preventDefault(); kb.power = clamp(kb.power + 0.1, 0.15, 1); return; }
      if (k === 'ArrowDown') { ev.preventDefault(); kb.power = clamp(kb.power - 0.1, 0.15, 1); return; }
      if (k === ' ' && !ev.repeat) { ev.preventDefault(); if (!kb.charging) { kb.charging = true; kb.chargeT = 0; sfx('pullStart'); } return; }
      if (k === 'Enter') { ev.preventDefault(); fireShot(Math.cos(kb.angle), Math.sin(kb.angle), kb.power); return; }
    } else if (state === 'run') {
      if (k === ' ') ev.preventDefault();
    }
    if (state === 'run') {
      if (k === 'Escape' || k === 'p' || k === 'P') { ev.preventDefault(); pauseRun(); return; }
    } else if (state === 'pause') {
      if (k === 'Escape' || k === 'p' || k === 'P' || k === ' ') { ev.preventDefault(); resumeRun(); return; }
    } else if (state === 'start' || state === 'over' || state === 'win') {
      if ((k === ' ' || k === 'Enter') && ev.target === document.body) { ev.preventDefault(); startRun(); return; }
    }
    if (k === 'm' || k === 'M') { if (btnSound) btnSound.click(); }
  });
  window.addEventListener('keyup', function (ev) {
    if (ev.key === ' ' && kb.charging) {
      kb.charging = false;
      sfx('pullEnd');
      if (state === 'run' && mode === 'aim') fireShot(Math.cos(kb.angle), Math.sin(kb.angle), kb.power);
    }
  });

  if (btnStart) btnStart.addEventListener('click', function () { startRun(); });
  if (btnAgain) btnAgain.addEventListener('click', function () { startRun(); });
  if (btnPause) btnPause.addEventListener('click', function () { if (state === 'run') pauseRun(); else if (state === 'pause') resumeRun(); });
  if (btnResume) btnResume.addEventListener('click', function () { resumeRun(); });
  if (btnQuit) btnQuit.addEventListener('click', function () { quitToStart(); });
  if (btnCopy) btnCopy.addEventListener('click', function () {
    if (!lastResult) return;
    var text = t('share.text', { score: lastResult.score, grade: lastResult.grade.toUpperCase(), win: t(lastResult.win ? 'share.win' : 'share.lose'), combo: lastResult.maxCombo });
    function done() { setTxt(btnCopy, t('copied')); setTimeout(function () { if (btnCopy) setTxt(btnCopy, t('copy')); }, 1600); showPop(t('copied'), 'good'); }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      } else { fallbackCopy(text); done(); }
    } catch (e) { fallbackCopy(text); done(); }
    gtagSafe('event', 'share_result', { game: 'moonlit-slash', score: lastResult.score });
  });
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e) { /* nothing else to try */ }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && state === 'run') pauseRun(); });
  window.addEventListener('blur', function () { if (state === 'run') pauseRun(); });

  if (window.MonoMintI18n && typeof window.MonoMintI18n.onChange === 'function') {
    window.MonoMintI18n.onChange(function () {
      reflectSound();
      lastPhase = -1; lastHearts = -1; lastGaugeTxt = ''; lastFeverCls = '';
      updateHud();
      if (mode === 'synergy') renderSynergy();
      if (lastResult && ovResult && !ovResult.classList.contains('hidden')) renderResult();
    });
  }

  /* ---------- per-frame visual decay ---------- */
  function decay(dt) {
    heroFlash = Math.max(0, heroFlash - dt * 3.5);
    heroHurtT = Math.max(0, heroHurtT - dt);
    bossHurtT = Math.max(0, bossHurtT - dt);
    bossFlash = Math.max(0, bossFlash - dt * 4.5);
    bossLunge = bossLunge > 0 ? Math.max(0, bossLunge - dt * 5) : Math.min(0, bossLunge + dt * 4);
    bossRoar = Math.max(0, bossRoar - dt * 1.3);
    flashA = Math.max(0, flashA - dt * 4.2);
    shakeAmp = Math.max(0, shakeAmp - dt * 11);
    if (prevPhase !== phase) {
      if (transition > 0) { transition -= dt; if (transition < 0) transition = 0; blend = clamp(1 - transition / 1.1, 0, 1); }
      else blend = Math.min(1, blend + dt * 1.2);
    }
    for (var i = trail.length - 1; i >= 0; i--) { trail[i].life -= dt; if (trail[i].life <= 0) trail.splice(i, 1); }
    for (var s = slashes.length - 1; s >= 0; s--) { slashes[s].life -= dt; if (slashes[s].life <= 0) slashes.splice(s, 1); }
    for (var w = waves.length - 1; w >= 0; w--) { waves[w].life -= dt; if (waves[w].life <= 0) waves.splice(w, 1); }
    for (var fl = floats.length - 1; fl >= 0; fl--) { floats[fl].life -= dt; if (floats[fl].life <= 0) floats.splice(fl, 1); }
    for (var b = 0; b < foes.length; b++) {
      var f = foes[b];
      if (f.flash > 0) f.flash = Math.max(0, f.flash - dt * 4.5);
      if (f.fireT > 0) f.fireT = Math.max(0, f.fireT - dt);
      if (f.attackT > 0) f.attackT = Math.max(0, f.attackT - dt);
      if (f.hopT < f.hopDur) {
        f.hopT += dt;
        var u = clamp(f.hopT / f.hopDur, 0, 1);
        f.x = lerp(f.hx0, f.hx1, u);
        f.y = lerp(f.hy0, f.hy1, u) - Math.sin(Math.PI * u) * 7;
      }
    }
    updateParts(dt);
  }

  /* ---------- render ---------- */
  function heroNow() {
    if (state === 'run' && mode === 'flight' && shot) {
      return { x: shot.x, y: shot.y, rot: Math.atan2(shot.vy, shot.vx) + Math.PI / 2, flight: true };
    }
    if (state === 'run' && mode === 'return' && ret) {
      var u = clamp(ret.t / ret.dur, 0, 1), e = u * u * (3 - 2 * u);
      return { x: lerp(ret.x0, HOME.x, e), y: lerp(ret.y0, HOME.y, e), rot: 0, flight: true };
    }
    return { x: HOME.x, y: HOME.y, rot: 0, flight: false };
  }

  function aimView() {
    if (state !== 'run' || mode !== 'aim') return null;
    var active = false, dx = 0, dy = -1, power = 0;
    if (drag && drag.active) { active = true; dx = drag.dx; dy = drag.dy; power = drag.power; }
    else if (kb.charging) { active = true; dx = Math.cos(kb.angle); dy = Math.sin(kb.angle); power = kb.power; }
    if (!active || power < 0.06) {
      // first-shot hint: a faint up arrow pulses over the hero until the player drags once
      if (wave === 0 && shotsFired === 0 && !drag) {
        return { active: false, hintOnly: true, dx: 0, dy: -1, power: 0.45 + 0.15 * Math.sin(ambient * 4), golden: feverReady };
      }
      return { active: false };
    }
    var b = predictBounce(HOME.x, HOME.y, dx, dy);
    return {
      active: true, dx: dx, dy: dy, power: power, golden: feverReady,
      hasBounce: !!b, bx: b ? b.bx : 0, by: b ? b.by : 0, after: !!b, ax: b ? b.ax : 0, ay: b ? b.ay : 0
    };
  }

  function buildView() {
    var hp = heroNow();
    var pose = 'idle';
    if (state === 'win') pose = 'win';
    else if (state === 'over') pose = 'hit';
    else if (state === 'run' && heroHurtT > 0) pose = 'hit';
    else if (state === 'run' && (mode === 'flight' || mode === 'return' || (mode === 'aim' && ((drag && drag.active && drag.power >= 0.12) || kb.charging)))) pose = 'guard';
    var goldenNow = !!(shot && shot.golden);
    var enemyPhase = state === 'run' && (mode === 'enemy' || mode === 'closing' || mode === 'synergy');
    var foeList = [];
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (!f.alive) continue;
      foeList.push({
        id: f.id, type: f.type, x: f.x, y: f.y, alive: true,
        frame: (Math.floor(ambient * (f.type === 'wisp' ? 6 : 4) + i * 1.7) % 2),
        hp: f.hp, maxHp: f.maxHp, flash: f.flash,
        charge: f.charge, chargeMax: f.chargeMax, warn: f.chargeMax > 0 ? clamp(f.charge / f.chargeMax, 0, 1) : 0,
        fireT: f.fireT, attackT: f.attackT,
        stunMark: enemyPhase && (f.stun || dazed) && (mode === 'enemy' || dazed)
      });
    }
    var shotList = [];
    for (var b = 0; b < bolts.length; b++) {
      var bo = bolts[b], u = clamp(bo.t / bo.dur, 0, 1);
      var bx = lerp(bo.x0, bo.x1, u), by = lerp(bo.y0, bo.y1, u);
      var dx = bo.x1 - bo.x0, dy = bo.y1 - bo.y0, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      shotList.push({ kind: bo.kind, x: bx, y: by, s: bo.s, a: 1, tx: -dx / dl, ty: -dy / dl, rot: 0 });
    }
    return {
      t: ambient, phase: phase, prevPhase: prevPhase, blend: (prevPhase !== phase ? blend : 0),
      mode: state === 'run' ? 'run' : state,
      boss: { flash: bossFlash, lunge: bossLunge, roar: bossRoar, dead: bossDead, hurt: bossHurtT, eye: (state === 'run' && (mode === 'aim' || mode === 'flight')) ? 1 : 0, ward: wardActive() },
      hero: { pose: pose, flash: heroFlash, flashC: heroFlashC, x: hp.x, y: hp.y, rot: hp.rot, flip: hp.flight && shot && shot.vx < 0, golden: goldenNow },
      foes: foeList,
      shots: shotList,
      trail: trail,
      slashes: slashes,
      waves: waves,
      floats: floats,
      aim: aimView(),
      parts: parts,
      fever: goldenNow, feverReady: feverReady, flashA: flashA, flashC: flashC, reduced: REDUCED
    };
  }

  function render() {
    var k = view.k;
    if (!k) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#060809';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    var sx = 0, sy = 0;
    if (shakeAmp > 0.05 && !REDUCED) {
      sx = Math.round(Math.sin(ambient * 91.7) * shakeAmp);
      sy = Math.round(Math.cos(ambient * 73.3) * shakeAmp * 0.8);
    }
    ctx.save();
    ctx.translate(sx, sy);
    Art.draw(ctx, buildView());
    ctx.restore();
  }

  /* ---------- main loop ---------- */
  var last = 0, raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    ambient += dt;
    if (state === 'run') { step(dt); updateHud(); }
    if (state !== 'pause') decay(dt);
    render();
  }

  /* ---------- QA / automation hook (not shown on screen) ---------- */
  function snapshot() {
    var fsnap = [];
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      fsnap.push({
        id: f.id, type: f.type, x: Math.round(f.x * 10) / 10, y: Math.round(f.y * 10) / 10,
        hp: Math.round(f.hp * 10) / 10, maxHp: f.maxHp, alive: f.alive, charge: f.charge,
        chargeMax: f.chargeMax, atDoor: f.atDoor, stun: f.stun
      });
    }
    var synCopy = {}; for (var key in syn) synCopy[key] = syn[key];
    return {
      state: state, mode: mode, t: Math.round(runT * 1000) / 1000,
      wave: wave, phase: phase, prevPhase: prevPhase, blend: Math.round(blend * 100) / 100,
      bossHp: Math.round(bossHp * 10) / 10, bossMax: BOSS_MAX, floor: WAVE_FLOOR[wave], ward: wardActive(), waveCleared: waveCleared(),
      hearts: hearts, score: score, combo: shot ? shot.combo : 0, maxCombo: maxCombo,
      gauge: Math.round(gauge * 10) / 10, feverReady: feverReady, feverShot: !!(shot && shot.golden),
      bouncesLeft: shot ? shot.bouncesLeft : 0,
      shot: shot ? { x: Math.round(shot.x * 10) / 10, y: Math.round(shot.y * 10) / 10, vx: Math.round(shot.vx), vy: Math.round(shot.vy), combo: shot.combo, golden: shot.golden, bouncesLeft: shot.bouncesLeft, t: Math.round(shot.t * 1000) / 1000 } : null,
      hero: heroNow(),
      foes: fsnap, kills: kills, hits: hitsTotal, walls: wallsTotal, shots: shotsFired,
      syn: synCopy, synOptions: synOptions.slice(),
      closing: mode === 'closing', result: lastResult, best: rec.best, clears: rec.clears, plays: rec.plays, muted: rec.muted,
      dragging: !!(drag && drag.active), dragPower: drag ? Math.round(drag.power * 100) / 100 : 0,
      kb: { angle: kb.angle, power: kb.power, charging: kb.charging },
      events: evLog.slice(-50)
    };
  }

  var hook = {
    snap: snapshot,
    start: startRun,
    pause: pauseRun,
    resume: resumeRun,
    quit: quitToStart,
    tick: function (ms) {
      var n = Math.max(1, Math.round(ms / 16));
      var sdt = (ms / 1000) / n;
      for (var i = 0; i < n; i++) {
        ambient += sdt;
        if (state === 'run') step(sdt);
        if (state !== 'pause') decay(sdt);
      }
      updateHud();
      return snapshot();
    },
    fire: function (angleRad, power) { return fireShot(Math.cos(angleRad), Math.sin(angleRad), power === undefined ? 0.72 : power); },
    fireToward: function (tx, ty, power) { return fireShot(tx - HOME.x, ty - HOME.y, power === undefined ? 0.72 : power); },
    predict: function (dx, dy) { var l = Math.sqrt(dx * dx + dy * dy) || 1; return predictBounce(HOME.x, HOME.y, dx / l, dy / l); },
    dragStart: function (x, y) { dragBegin(x === undefined ? HOME.x : x, y === undefined ? HOME.y + 26 : y); return snapshot(); },
    dragMove: function (x, y) { dragMove(x, y); return snapshot(); },
    dragEnd: function (cancel) { var r = dragFinish(!cancel); updateHud(); return r; },
    pick: function (i) { return chooseSynergyIndex(i); },
    pickId: function (id) { return chooseSynergy(id); },
    choose: function () { return chooseSynergyIndex(0); },
    setBossHp: function (n) { bossHp = clamp(n, 0, BOSS_MAX); updateHud(); return snapshot(); },
    setHearts: function (n) { hearts = clamp(n | 0, 0, MAX_HEARTS); lastHearts = -1; updateHud(); return snapshot(); },
    setGauge: function (n) { gauge = clamp(n, 0, GAUGE_MAX); feverReady = gauge >= GAUGE_MAX && !feverShot; lastGaugeTxt = ''; lastFeverCls = ''; updateHud(); return snapshot(); },
    grantGauge: function (n) { gainGauge(n || 0); updateHud(); return snapshot(); },
    killMinions: function () {
      for (var i = 0; i < foes.length; i++) { foes[i].hp = 0; foes[i].alive = false; }
      updateHud(); return snapshot();
    },
    setFoeHp: function (i, hp) { if (foes[i]) { foes[i].hp = hp; if (hp <= 0) foes[i].alive = false; } return snapshot(); },
    setWave: function (w) { wave = phase = prevPhase = clamp(w | 0, 0, WAVES.length - 1); bossHp = BOSS_MAX - (BOSS_MAX - WAVE_FLOOR[wave]); prevPhase = phase; blend = 1; transition = 0; spawnWave(wave); mode = 'aim'; shot = null; updateHud(); return snapshot(); },
    setMode: function (m) { if (m === 'aim') { mode = 'aim'; drag = null; } return snapshot(); }
  };
  window.__moonparry = hook;
  window.__moonslash = hook;

  /* ---------- boot ---------- */
  Art.init();
  resize();
  reflectSound();
  for (var si = 0; si < SYNERGIES.length; si++) syn[SYNERGIES[si].id] = 0;
  updateHud();
  showOverlay('start');
  if (Snd && Snd.setMuted) Snd.setMuted(rec.muted);
  raf = requestAnimationFrame(frame);
  window.addEventListener('pagehide', function () { if (raf) cancelAnimationFrame(raf); });
})();
