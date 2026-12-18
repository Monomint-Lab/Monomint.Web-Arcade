/* MonoMint · NO.17 달빛 패링 (Moonlit Parry) — game logic v1.0.0
   ---------------------------------------------------------------------------
   One-thumb timing duel against the moonlit guardian 은록 (Silverbark).

   How a run works
     · The guardian winds up an attack pattern: one ring (or a flurry of them)
       shrinks toward the sweet-spot ring around the hero.
     · Tap ANYWHERE while a ring is active to parry.
         | tap − hit | ≤ 65 ms  → PERFECT   (heavy claw: 55 ms)
         | tap − hit | ≤ 150 ms → GOOD      (heavy claw: 130 ms)
         anything else          → MISS, −1 heart (3 hearts per run)
     · PERFECT/GOOD fill the moonlit gauge (20). Full gauge → FEVER 6 s:
       rings slow to 0.75×, windows widen ×1.5, damage ×2, score ×2.
     · The guardian has 540 HP in three phases; crossing 66 % / 33 % changes
       the whole palette (달빛 고요 → 오로라 장막 → 월식) and tightens timings.
     · Victory → grade S–D by score. Defeat → D. Best score / fastest clear
       are kept in localStorage only.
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
  var STORE = 'monomint.moonlitparry.v1';
  var BOSS_HP = 540;
  var MAX_HEARTS = 3;
  var GAUGE_MAX = 20;
  var FEVER_DUR = 6.0;
  var R_SWEET = 14, R_START = 68;
  var W_PERFECT = 0.065, W_GOOD = 0.15;
  var CLAW_PERFECT = 0.055, CLAW_GOOD = 0.13;
  var KILL_HP = [0.66, 0.33];                 // phase 2 / phase 3 thresholds (fraction of max)
  var SHRINK = [0.80, 0.70, 0.60];           // seconds, ring from R_START to R_SWEET
  var GAP = [0.52, 0.42, 0.34];               // pause between patterns (seconds)
  var GRADES = [
    { key: 's', min: 24000 }, { key: 'a', min: 13000 }, { key: 'b', min: 8000 }, { key: 'c', min: 0 }
  ];
  var RANK = { d: 0, c: 1, b: 2, a: 3, s: 4 };

  /* attack patterns: beat offsets (seconds after the first beat's hit time) + kind */
  var PATTERNS = {
    single: [{ dt: 0, kind: 'orb' }],
    double: [{ dt: 0, kind: 'orb' }, { dt: 0.36, kind: 'orb' }],
    triple: [{ dt: 0, kind: 'orb' }, { dt: 0.30, kind: 'orb' }, { dt: 0.60, kind: 'orb' }],
    flurry: [{ dt: 0, kind: 'dart' }, { dt: 0.26, kind: 'dart' }, { dt: 0.52, kind: 'dart' }, { dt: 0.78, kind: 'dart' }],
    heavy: [{ dt: 0, kind: 'claw' }],
    heavy2: [{ dt: 0, kind: 'claw' }, { dt: 0.66, kind: 'orb' }]
  };
  var POOLS = [
    ['single', 'single', 'double', 'single', 'heavy', 'double', 'single', 'single', 'heavy'],
    ['single', 'double', 'triple', 'heavy', 'double', 'flurry', 'single', 'triple', 'double', 'heavy2'],
    ['double', 'triple', 'flurry', 'heavy', 'heavy2', 'triple', 'flurry', 'double', 'heavy']
  ];

  /* ---------- elements ---------- */
  var board = $('board'), cv = $('scene'), ctx = cv.getContext('2d');
  var elScore = $('scoreVal'), elBest = $('bestVal'), elComboChip = $('comboChip'), elCombo = $('comboVal'), elMult = $('comboMult');
  var elFeverChip = $('feverChip'), elHearts = $('heartRow'), elPhaseLine = $('phaseLine');
  var elBossName = $('bossName'), elBossHpFill = $('bossHpFill'), elBossHpText = $('bossHpText'), elBossPhase = $('bossPhase');
  var elPop = $('popText'), elLive = $('liveText');
  var ovStart = $('ovStart'), ovPause = $('ovPause'), ovResult = $('ovResult');
  var elResultTitle = $('resultTitle'), elResultScore = $('resultScore'), elGradeBadge = $('gradeBadge'), elGradeLetter = $('gradeLetter'), elGradeName = $('gradeName');
  var elResultDetail = $('resultDetail'), elResultTime = $('resultTime'), elResultCombo = $('resultCombo'), elResultBest = $('resultBest'), elNewBest = $('newBestBadge'), elResultNote = $('resultNote');
  var btnStart = $('startBtn'), btnAgain = $('againBtn'), btnPause = $('pauseBtn'), btnResume = $('resumeBtn'), btnQuit = $('quitBtn'), btnCopy = $('copyBtn'), btnSound = $('soundBtn');

  /* ---------- persisted record ---------- */
  var rec = { best: 0, bestGrade: '', fastest: 0, clears: 0, plays: 0, muted: false };
  (function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          rec.best = +o.best || 0; rec.bestGrade = String(o.bestGrade || '');
          rec.fastest = +o.fastest || 0; rec.clears = +o.clears || 0; rec.plays = +o.plays || 0;
          rec.muted = !!o.muted;
        }
      }
    } catch (e) { /* private mode: the run still works, just not saved */ }
  })();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(rec)); } catch (e) { /* ignore */ } }

  /* ---------- run state ---------- */
  var state = 'start';            // start | run | pause | over | win
  var ambient = 0;                // always-running animation clock
  var runT = 0;                   // simulation clock (only advances in run; frozen by hit-stop)
  var bossHp = BOSS_HP, hearts = MAX_HEARTS, combo = 0, maxCombo = 0, gauge = 0, feverLeft = 0;
  var score = 0, nPerfect = 0, nGood = 0, nMiss = 0, cleared = false;
  var phase = 0, prevPhase = 0, blend = 0, transition = 0;
  var beats = [], shots = [], parts = [];
  var nextPatternAt = 1.0, patternCount = 0, recent = [], autoSchedule = true;
  var closing = false, closingT = 0, closingShown = false;
  var hitstop = 0, guardT = 0, ringPulse = 0, heroFlash = 0, heroFlashC = '#ffffff';
  var bossFlash = 0, bossLunge = 0, bossRoar = 0, bossDead = 0, bossHurtT = 0, heroHurtT = 0;
  var flashA = 0, flashC = '#ffffff', shakeAmp = 0;
  var newBestNow = false, liveBest = false, finished = false, lastResult = null;
  var REDUCED = false;
  try { REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { REDUCED = false; }

  function phaseFor(hp) {
    var f = hp / BOSS_HP;
    if (f > KILL_HP[0]) return 0;
    if (f > KILL_HP[1]) return 1;
    return 2;
  }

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
  var lastPhase = -1, lastHearts = -1;

  function updateHud() {
    setTxt(elScore, fmt(score));
    setTxt(elBest, rec.best > 0 ? fmt(rec.best) : '—');
    if (elComboChip) elComboChip.hidden = combo < 2;
    if (combo >= 2) {
      setTxt(elCombo, '×' + combo);
      setTxt(elMult, t('hud.mult', { n: multText(combo) }));
    }
    if (elFeverChip) elFeverChip.hidden = !(feverLeft > 0);
    // hearts
    if (lastHearts !== hearts) {
      lastHearts = hearts;
      if (elHearts) {
        var hs = elHearts.querySelectorAll('.heart');
        for (var i = 0; i < hs.length; i++) hs[i].classList.toggle('is-off', i >= hearts);
        elHearts.setAttribute('aria-label', t('a11y.hearts', { n: hearts, max: MAX_HEARTS }));
      }
    }
    // phase line + boss bar
    setTxt(elPhaseLine, t('hud.phaseLine', { n: phase + 1, name: phaseName(phase) }));
    var pct = clamp(bossHp / BOSS_HP, 0, 1) * 100;
    if (elBossHpFill) elBossHpFill.style.width = pct.toFixed(2) + '%';
    setTxt(elBossHpText, fmt(Math.max(0, Math.ceil(bossHp))) + ' / ' + BOSS_HP);
    setTxt(elBossPhase, (phase + 1) + ' / 3');
    board.dataset.phase = String(phase);
    board.dataset.state = state;
    if (btnPause) btnPause.setAttribute('aria-pressed', state === 'pause' ? 'true' : 'false');
  }

  function multOf(comboN) { return 1 + Math.min(6, Math.floor(comboN / 5)) * 0.5; }
  function multText(comboN) { var m = multOf(comboN); return (m % 1 === 0) ? String(m) : m.toFixed(1); }

  function showPop(text, cls) {
    if (!elPop) return;
    elPop.textContent = text;
    elPop.className = 'pop';
    // restart the CSS animation
    void elPop.offsetWidth;
    elPop.className = 'pop pop--' + (cls || 'good') + ' is-on';
  }
  function hidePop() { if (elPop) elPop.className = 'pop'; }
  var liveTimer = 0;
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

  /* ---------- particles ---------- */
  var GOLD = ['#ffffff', '#fee761', '#f9c22b', '#f79617'];
  var MINT = ['#ffffff', '#8ff8e2', '#30e1b9', '#0eaf9b'];
  var RED = ['#ffffff', '#fca790', '#f04f78', '#c32454'];
  var ICE = ['#ffffff', '#c8fff4', '#8fd3ff', '#4d9be6'];

  function addPart(x, y, vx, vy, g, life, w, h, c) {
    if (parts.length > 180) return;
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

  /* ---------- run flow ---------- */
  function showOverlay(which) {
    if (ovStart) ovStart.classList.toggle('hidden', which !== 'start');
    if (ovPause) ovPause.classList.toggle('hidden', which !== 'pause');
    if (ovResult) ovResult.classList.toggle('hidden', which !== 'result');
  }

  function resetRun() {
    runT = 0; bossHp = BOSS_HP; hearts = MAX_HEARTS; combo = 0; maxCombo = 0; gauge = 0; feverLeft = 0;
    score = 0; nPerfect = 0; nGood = 0; nMiss = 0; cleared = false;
    phase = 0; prevPhase = 0; blend = 0; transition = 0;
    beats = []; shots = []; parts = [];
    nextPatternAt = 1.0; patternCount = 0; recent = [];
    closing = false; closingT = 0; closingShown = false;
    hitstop = 0; guardT = 0; ringPulse = 0; heroFlash = 0; bossFlash = 0; bossLunge = 0; bossRoar = 0; bossDead = 0;
    bossHurtT = 0; heroHurtT = 0;
    flashA = 0; shakeAmp = 0; newBestNow = false; liveBest = false; finished = false; lastResult = null;
    lastPhase = -1; lastHearts = -1;
  }

  function startRun() {
    resetRun();
    state = 'run';
    showOverlay(null);
    hidePop();
    if (Snd) Snd.unlock();
    sfx('start');
    updateHud();
    showPop(t('pop.ready'), 'ready');
    say(t('a11y.startRun'));
    gtagSafe('event', 'game_start', { game: 'moonlit-parry' });
  }

  function pauseRun() {
    if (state !== 'run' || closing) return;
    state = 'pause';
    showOverlay('pause');
    updateHud();
  }
  function resumeRun() {
    if (state !== 'pause') return;
    state = 'run';
    showOverlay(null);
    updateHud();
  }
  function quitToStart() {
    resetRun();
    state = 'start';
    showOverlay('start');
    updateHud();
  }

  function windowsFor(beat) {
    var heavy = beat.kind === 'claw';
    var fk = feverLeft > 0 ? 1.5 : 1;
    return { p: (heavy ? CLAW_PERFECT : W_PERFECT) * fk, g: (heavy ? CLAW_GOOD : W_GOOD) * fk };
  }

  function finishRun(win) {
    if (finished) return;
    finished = true;
    cleared = win;
    state = win ? 'win' : 'over';
    var sec = Math.round(runT * 100) / 100;
    if (win) score += hearts * 500;            // clear bonus: 500 per heart still lit
    // grade
    var gk = 'd';
    if (win) {
      for (var i = 0; i < GRADES.length; i++) { if (score >= GRADES[i].min) { gk = GRADES[i].key; break; } }
    }
    var prevBest = rec.best;
    newBestNow = score > prevBest && score > 0;
    rec.plays += 1;
    if (score > rec.best) { rec.best = score; rec.bestGrade = gk; }
    else if (win && RANK[gk] > RANK[rec.bestGrade || 'd']) { rec.bestGrade = gk; }
    if (win) { rec.clears += 1; if (!rec.fastest || sec < rec.fastest) rec.fastest = sec; }
    save();
    lastResult = { win: win, score: score, grade: gk, time: sec, maxCombo: maxCombo, perfect: nPerfect, good: nGood, miss: nMiss, phase: phase };
    guardT = win ? 999 : 0;
    renderResult();
    showOverlay('result');
    updateHud();
    if (win) {
      sfx('win');
      if (newBestNow) sfx('newBest', 0);
      showPop(t('pop.cleared'), 'best');
      for (var k = 0; k < 46; k++) {
        var a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 70;
        addPart(GEO.bossX + (Math.random() - 0.5) * 46, 96 + (Math.random() - 0.5) * 44, Math.cos(a) * sp, Math.sin(a) * sp - 24, 12, 0.7 + Math.random() * 0.9, Math.random() < 0.4 ? 2 : 1, 1, GOLD[(Math.random() * GOLD.length) | 0]);
      }
    } else {
      sfx('lose');
    }
    say(t(win ? 'a11y.win' : 'a11y.over', { score: fmt(score) }));
    gtagSafe('event', 'game_over', { game: 'moonlit-parry', score: score, win: win ? 1 : 0 });
  }

  function renderResult() {
    if (!lastResult) return;
    var r = lastResult;
    setTxt(elResultTitle, t(r.win ? 'result.winTitle' : 'result.loseTitle'));
    setTxt(elResultScore, t('result.score', { score: fmt(r.score) }));
    if (elGradeBadge) elGradeBadge.setAttribute('data-grade', r.grade);
    setTxt(elGradeLetter, r.grade.toUpperCase());
    setTxt(elGradeName, t('grade.' + r.grade + '.name'));
    setTxt(elResultDetail, t('result.detail', { p: r.perfect, g: r.good, m: r.miss }));
    setTxt(elResultTime, t('result.time', { sec: r.time.toFixed(1) }));
    setTxt(elResultCombo, t('result.combo', { n: r.maxCombo }));
    setTxt(elResultBest, t('result.best', { best: fmt(rec.best) }));
    setTxt(elResultNote, r.win ? t('result.noteWin', { sec: (rec.fastest || r.time).toFixed(1) })
      : t('result.noteLose', { n: r.phase + 1, name: phaseName(r.phase) }));
    if (elNewBest) elNewBest.hidden = !(newBestNow && r.score > 0);
    if (btnCopy) { btnCopy.disabled = false; setTxt(btnCopy, t('copy')); }
  }

  /* ---------- patterns & beats ---------- */
  function pickPattern() {
    var pool = POOLS[phase];
    var name = pool[(Math.random() * pool.length) | 0];
    var tries = 0;
    while (recent.length >= 1 && recent[recent.length - 1] === name && tries < 6) {
      var n2 = pool[(Math.random() * pool.length) | 0];
      if (recent.length >= 2 && recent[recent.length - 2] === name && n2 === name) { tries++; continue; }
      name = n2; tries++;
      if (recent.length < 2 || !(recent[recent.length - 1] === name && recent[recent.length - 2] === name)) break;
    }
    // never the same three times in a row
    if (recent.length >= 2 && recent[recent.length - 1] === name && recent[recent.length - 2] === name) {
      for (var i = 0; i < pool.length; i++) { if (pool[i] !== name) { name = pool[i]; break; } }
    }
    return name;
  }

  function spawnPattern(name, opt) {
    opt = opt || {};
    if (!PATTERNS[name]) name = 'single';
    var def = PATTERNS[name];
    var shrinkBase = opt.shrink !== undefined ? opt.shrink : SHRINK[phase];
    // within a phase the rings slowly tighten, never below 84 % of the base
    var ramp = opt.raw ? 1 : Math.max(0.84, 1 - patternCount * 0.012);
    var shrink = shrinkBase * ramp * (feverLeft > 0 ? 0.75 : 1);
    var lead = opt.lead !== undefined ? opt.lead : 0.22;
    var t0 = runT + lead;
    for (var i = 0; i < def.length; i++) {
      var hitAt = t0 + shrink + def[i].dt;
      beats.push({ kind: def[i].kind, hitAt: hitAt, shrink: shrink, bornAt: hitAt - shrink, judged: false, res: null, idx: i, side: (i % 2 ? -1 : 1), lane: ((patternCount + i) % 3) - 1 });
    }
    if (!opt.raw) { patternCount++; recent.push(name); if (recent.length > 3) recent.shift(); }
    return name;
  }

  function scheduleNext() {
    nextPatternAt = runT + GAP[phase] + Math.random() * 0.12;
  }

  function unjudgedActive() {
    var out = [];
    for (var i = 0; i < beats.length; i++) if (!beats[i].judged) out.push(beats[i]);
    return out;
  }

  function startFever() {
    feverLeft = FEVER_DUR;
    gauge = GAUGE_MAX;
    sfx('fever');
    showPop(t('pop.fever'), 'fever');
    say(t('a11y.fever'));
    flashA = Math.max(flashA, 0.28); flashC = '#fee761';
    ringPulse = 1;
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2;
      addPart(GEO.heroX + Math.cos(a) * 16, GEO.ringY + Math.sin(a) * 16, Math.cos(a) * 36, Math.sin(a) * 36 - 20, -10, 0.5 + Math.random() * 0.4, 1, 2, GOLD[(Math.random() * 4) | 0]);
    }
  }

  function resolve(beat, res) {
    if (beat.judged) return;
    beat.judged = true; beat.res = res;
    var fever = feverLeft > 0;
    var heavy = beat.kind === 'claw';
    var mult = multOf(combo);
    guardT = Math.max(guardT, 0.16);
    if (res === 'perfect' || res === 'good') {
      var isP = res === 'perfect';
      // only a PERFECT keeps the chain alive: GOOD scores at the current
      // multiplier (40 % base) and then resets the combo to 0
      if (isP) {
        combo += 1;
        if (combo > maxCombo) maxCombo = combo;
        mult = multOf(combo);
      }
      var dmg = (heavy ? (isP ? 12 : 6) : (isP ? 6 : 3)) * (fever ? 2 : 1);
      var base = (heavy ? 200 : 100) * (isP ? 1 : 0.4);
      var pts = Math.round(base * mult * (fever ? 2 : 1));
      score += pts;
      if (isP) nPerfect++; else { nGood++; combo = 0; }
      if (fever) gauge = GAUGE_MAX; else gauge = Math.min(GAUGE_MAX, gauge + (heavy ? (isP ? 3 : 1) : (isP ? 2 : 1)));
      bossHp = Math.max(0, bossHp - dmg);
      bossFlash = isP ? 1 : 0.55;
      bossHurtT = isP ? 0.55 : 0.36;
      heroHurtT = 0;
      guardT = Math.max(guardT, isP ? 0.4 : 0.22);
      bossLunge = isP ? -0.6 : -0.3;
      ringPulse = 1;
      if (isP) {
        hitstop = heavy ? 0.11 : 0.07;
        flashA = Math.max(flashA, heavy ? 0.42 : 0.3); flashC = fever ? '#fee761' : '#ffffff';
        shakeAmp = Math.max(shakeAmp, heavy ? 2.2 : 1.2);
        burst(GEO.ringX, GEO.ringY, heavy ? 34 : 22, fever ? GOLD : MINT, { speed: heavy ? 110 : 84, up: 26, g: 120, rx: 10, ry: 10 });
        burst(GEO.ringX, GEO.ringY, 6, ['#ffffff'], { speed: 40, up: 10, g: 0, rx: 6, ry: 6 });
        showPop(t('pop.perfect'), 'perfect');
        sfx('perfect', heavy ? 1 : 0, combo);
        buzz(heavy ? 18 : 8);
        say(t('a11y.perfect'));
      } else {
        hitstop = 0.02;
        flashA = Math.max(flashA, 0.1); flashC = '#ffffff';
        shakeAmp = Math.max(shakeAmp, 0.6);
        burst(GEO.ringX, GEO.ringY, 10, MINT, { speed: 54, up: 16, g: 110, rx: 8, ry: 8 });
        showPop(t('pop.good'), 'good');
        sfx('good', heavy ? 1 : 0);
        say(t('a11y.good'));
      }
      // live new record: passing the stored best mid-run gets its own cheer
      if (!liveBest && rec.best > 0 && score > rec.best) {
        liveBest = true;
        showPop(t('pop.newBest'), 'best');
        sfx('newBest');
        flashA = Math.max(flashA, 0.3); flashC = '#fee761';
        say(t('a11y.newBest', { score: fmt(score) }));
        for (var nb = 0; nb < 16; nb++) burst(GEO.ringX, GEO.ringY - 8, 1, GOLD, { speed: 70, up: 30, g: 90, rx: 22, ry: 22 });
      }
      // combo milestones
      if (combo > 0 && combo % 10 === 0) { showPop(t('pop.combo', { n: combo }), 'combo'); sfx('combo', combo); }
      if (bossHp <= 0 && !closing) {
        closing = true; closingT = 0; closingShown = false;
        hitstop = Math.max(hitstop, 0.12);
        flashA = 0.6; flashC = '#ffffff';
        shakeAmp = Math.max(shakeAmp, 3);
      }
    } else {
      nMiss++; combo = 0;
      hearts = Math.max(0, hearts - 1);
      heroFlash = 1; heroFlashC = '#ff5a6e';
      heroHurtT = 0.7; guardT = 0;
      flashA = Math.max(flashA, 0.3); flashC = '#c32454';
      if (!REDUCED) shakeAmp = Math.max(shakeAmp, 3.2);
      bossLunge = 1;
      burst(GEO.ringX, GEO.ringY, 18, RED, { speed: 72, up: 20, g: 150, rx: 12, ry: 12 });
      showPop(t('pop.miss'), 'miss');
      sfx('miss');
      buzz(40);
      say(t('a11y.miss', { n: hearts }));
      if (hearts <= 0 && !closing) { closing = true; closingT = 0; closingWin = false; }
    }
    // boss defeated?
    if (bossHp <= 0 && closing) closingWin = true;
    // phase transition
    var np = phaseFor(bossHp);
    if (bossHp > 0 && np > phase && !closing) {
      prevPhase = phase; phase = np; blend = 0; transition = 1.25;
      bossRoar = 1; flashA = Math.max(flashA, 0.36); flashC = '#ffffff';
      shakeAmp = Math.max(shakeAmp, 2);
      showPop(t('pop.phase', { n: phase + 1, name: phaseName(phase) }), 'phase');
      sfx('phaseUp', phase);
      beats.length = 0; shots.length = 0;
      nextPatternAt = runT + 1.3;
    }
    // fever trigger
    if (gauge >= GAUGE_MAX && feverLeft <= 0 && !closing) startFever();
    // once the last beat of a pattern is judged, wait the phase's gap before the next one
    var anyLeft = false;
    for (var q = 0; q < beats.length; q++) if (!beats[q].judged && beats[q] !== beat) { anyLeft = true; break; }
    if (!anyLeft && !closing && transition <= 0) scheduleNext();
    updateHud();
  }
  var closingWin = true;

  /* ---------- simulation step ---------- */
  function step(dt) {
    if (state !== 'run') return;
    if (hitstop > 0) { hitstop -= dt; if (hitstop > 0) return; dt = -hitstop; hitstop = 0; }
    if (dt <= 0) return;
    runT += dt;

    if (feverLeft > 0) {
      feverLeft -= dt;
      if (feverLeft <= 0) {
        feverLeft = 0; gauge = 0;
        sfx('feverEnd');
        showPop(t('pop.feverEnd'), 'good');
      }
    }
    if (transition > 0) {
      transition -= dt;
      blend = 1 - clamp(transition / 1.1, 0, 1);
    } else if (blend < 1 && prevPhase !== phase) { blend = 1; }

    if (closing) {
      closingT += dt;
      if (closingWin) {
        bossDead = clamp(closingT / 0.9, 0, 1);
        if (closingT > 0.2 && !closingShown) {
          closingShown = true;
          sfx('bossDown');
          burst(GEO.bossX, 100, 40, GOLD, { speed: 95, up: 30, g: 20, rx: 40, ry: 36, life: 1.0 });
          burst(GEO.bossX, 100, 22, MINT, { speed: 70, up: 20, g: 10, rx: 30, ry: 30, life: 1.0 });
        }
        if (closingT >= 1.15) finishRun(true);
      } else {
        if (closingT >= 0.55) finishRun(false);
      }
      return;
    }

    // schedule the next pattern
    if (autoSchedule && transition <= 0 && runT >= nextPatternAt) {
      var any = false;
      for (var i = 0; i < beats.length; i++) if (!beats[i].judged) { any = true; break; }
      if (!any) spawnPattern(pickPattern());
    }

    // beats: auto-miss when the good window has passed
    for (var b = 0; b < beats.length; b++) {
      var bt = beats[b];
      if (bt.judged) continue;
      var win = windowsFor(bt);
      if (runT > bt.hitAt + win.g) resolve(bt, 'miss');
    }
    // drop resolved beats
    for (var k = beats.length - 1; k >= 0; k--) if (beats[k].judged) beats.splice(k, 1);
  }

  /* ---------- input ---------- */
  function onTap() {
    if (state !== 'run' || closing) return;
    var now = runT;
    var target = null;
    for (var i = 0; i < beats.length; i++) {
      var b = beats[i];
      if (b.judged || now < b.bornAt) continue;
      if (!target || b.hitAt < target.hitAt) target = b;
    }
    if (!target) return;                          // empty tap: nothing happens
    var d = now - target.hitAt;                   // negative = early
    var win = windowsFor(target);
    var ad = Math.abs(d);
    if (ad <= win.p) resolve(target, 'perfect');
    else if (ad <= win.g) resolve(target, 'good');
    else resolve(target, 'miss');                 // early whiff (late is auto-missed)
  }

  function onPointerDown(ev) {
    if (state !== 'run') return;
    var tg = ev.target;
    if (tg && tg.closest && tg.closest('button, a, .ov')) return;
    ev.preventDefault();
    onTap();
  }
  board.addEventListener('pointerdown', onPointerDown);

  window.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if (state === 'run') {
      if (k === ' ' || k === 'Enter' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'z' || k === 'Z' || k === 'x' || k === 'X') {
        ev.preventDefault(); onTap(); return;
      }
      if (k === 'Escape' || k === 'p' || k === 'P') { ev.preventDefault(); pauseRun(); return; }
    } else if (state === 'pause') {
      if (k === 'Escape' || k === 'p' || k === 'P' || k === ' ') { ev.preventDefault(); resumeRun(); return; }
    } else if (state === 'start' || state === 'over' || state === 'win') {
      if ((k === ' ' || k === 'Enter') && ev.target === document.body) { ev.preventDefault(); startRun(); return; }
    }
    if (k === 'm' || k === 'M') { if (btnSound) btnSound.click(); }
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
    gtagSafe('event', 'share_result', { game: 'moonlit-parry', score: lastResult.score });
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
      reflectSound(); updateHud(); if (lastResult && ovResult && !ovResult.classList.contains('hidden')) renderResult();
    });
  }

  /* ---------- view for the renderer ---------- */
  function buildView() {
    var pose = 'idle';
    if (state === 'win') pose = 'win';
    else if (state === 'over') pose = 'hit';
    else if (state === 'run' && heroHurtT > 0) pose = 'hit';
    else if (guardT > 0) pose = 'guard';
    if (state === 'start') pose = 'idle';
    var bob = 0;   // breathing is stepped as 4 idle frames inside the renderer

    var rings = [], shotList = [];
    if (state === 'run' && beats.length) {
      for (var i = 0; i < beats.length; i++) {
        var b = beats[i];
        var tth = b.hitAt - runT;
        if (tth > b.shrink + 0.02) continue;
        var ttc = Math.max(0, tth);
        var r = R_SWEET + (R_START - R_SWEET) * (ttc / b.shrink);
        rings.push({ r: r, kind: b.kind, alpha: 1 });
        var p = clamp(1 - tth / b.shrink, 0, 1);
        shotList.push(shotFor(b, p));
      }
    }
    return {
      t: ambient, phase: phase, prevPhase: prevPhase, blend: (prevPhase !== phase ? blend : 0), mode: state,
      boss: { flash: bossFlash, lunge: bossLunge, roar: bossRoar, dead: bossDead, hurt: bossHurtT, eye: (beats.length && state === 'run') ? 1 : 0 },
      hero: { pose: pose, flash: heroFlash, flashC: heroFlashC, bob: bob },
      rings: rings, shots: shotList, parts: parts,
      fever: feverLeft > 0, flashA: flashA, flashC: flashC, ringPulse: ringPulse, gauge: gauge, reduced: REDUCED
    };
  }

  /* projectile path from the guardian to the hero's guard point */
  function shotFor(b, p) {
    var ex = GEO.ringX, ey = GEO.ringY - 4;
    var x0, y0, x1, y1;
    if (b.kind === 'claw') { x0 = GEO.bossX; y0 = 98; x1 = GEO.bossX; y1 = 150; }
    else if (b.kind === 'dart') { x0 = GEO.bossX + b.side * 22; y0 = 74; x1 = GEO.bossX + b.side * 34; y1 = 146; }
    else { x0 = GEO.bossX + b.lane * 14; y0 = 102; x1 = GEO.bossX + b.lane * 30; y1 = 156; }
    var u = 1 - p;
    var x = u * u * x0 + 2 * u * p * x1 + p * p * ex;
    var y = u * u * y0 + 2 * u * p * y1 + p * p * ey;
    // backward tangent for the comet tail (towards where it came from)
    var dx = 2 * u * (x1 - x0) + 2 * p * (ex - x1);
    var dy = 2 * u * (y1 - y0) + 2 * p * (ey - y1);
    var dl = Math.sqrt(dx * dx + dy * dy) || 1;
    var sc = b.kind === 'claw' ? (0.85 + p * 0.95) : (b.kind === 'dart' ? (0.9 + p * 0.45) : (0.8 + p * 0.55));
    return { kind: b.kind, x: x, y: y, s: sc, a: 1, tx: -dx / dl, ty: -dy / dl, rot: b.kind === 'claw' ? (p * 1.4 - 0.7) : 0 };
  }

  /* ---------- per-frame visual decay ---------- */
  function decay(dt) {
    if (guardT > 0 && guardT < 900) guardT = Math.max(0, guardT - dt);
    ringPulse = Math.max(0, ringPulse - dt * 3.2);
    heroFlash = Math.max(0, heroFlash - dt * 5);
    heroHurtT = Math.max(0, heroHurtT - dt);
    bossHurtT = Math.max(0, bossHurtT - dt);
    bossFlash = Math.max(0, bossFlash - dt * 7);
    bossLunge = bossLunge > 0 ? Math.max(0, bossLunge - dt * 5) : Math.min(0, bossLunge + dt * 4);
    bossRoar = Math.max(0, bossRoar - dt * 1.4);
    flashA = Math.max(0, flashA - dt * 4.2);
    shakeAmp = Math.max(0, shakeAmp - dt * 12);
    if (prevPhase !== phase && transition <= 0) { blend = Math.min(1, blend + dt * 1.2); }
    updateParts(dt);
  }

  /* ---------- render ---------- */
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
    if (state === 'run') step(dt);
    if (state !== 'pause') decay(dt);
    render();
  }

  /* ---------- test / QA hook (not shown on screen) ---------- */
  function snapshot() {
    var act = null, any = 0;
    for (var i = 0; i < beats.length; i++) {
      if (beats[i].judged) continue;
      any++;
      if (runT >= beats[i].bornAt - 0.0001) {
        if (!act || beats[i].hitAt < act.hitAt) act = beats[i];
      }
    }
    return {
      state: state, t: Math.round(runT * 1000) / 1000, phase: phase, prevPhase: prevPhase, blend: Math.round(blend * 100) / 100,
      bossHp: bossHp, bossMax: BOSS_HP, hearts: hearts, combo: combo, maxCombo: maxCombo,
      gauge: Math.round(gauge * 10) / 10, fever: feverLeft > 0, feverLeft: Math.round(feverLeft * 1000) / 1000,
      score: score, perfect: nPerfect, good: nGood, miss: nMiss, beats: any,
      active: act ? { kind: act.kind, hitAt: act.hitAt, shrink: act.shrink, r: clamp(R_SWEET + (R_START - R_SWEET) * Math.max(0, act.hitAt - runT) / act.shrink, 0, 99) } : null,
      nextAt: nextPatternAt, closing: closing, result: lastResult, best: rec.best, fastest: rec.fastest, clears: rec.clears, plays: rec.plays, muted: rec.muted
    };
  }
  var hook = {
    snap: snapshot,
    start: startRun,
    tap: onTap,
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
    force: function (name, opt) { return spawnPattern(name || 'single', Object.assign({ lead: 0.02, raw: true }, opt || {})); },
    auto: function (on) { autoSchedule = on !== false; return autoSchedule; },
    // advance the simulation clock (hit-stop included) to the next beat's hit
    // moment + offsetMs, then tap there — lets QA hit exact timing windows
    tapNext: function (offsetMs) {
      var b0 = null, i;
      for (i = 0; i < beats.length; i++) {
        if (beats[i].judged) continue;
        if (!b0 || beats[i].hitAt < b0.hitAt) b0 = beats[i];
      }
      if (!b0) return snapshot();
      var targetT = Math.max(runT, b0.hitAt + (offsetMs || 0) / 1000);
      var guard = 0;
      while (runT < targetT - 0.0005 && guard++ < 4000 && state === 'run') {
        var sdt = Math.min(0.008, targetT - runT);
        ambient += sdt;
        step(sdt);
        decay(sdt);
      }
      onTap();
      updateHud();
      return snapshot();
    },
    setBossHp: function (n) { bossHp = clamp(n, 0, BOSS_HP); updateHud(); return snapshot(); },
    grantGauge: function (n) { gauge = clamp(gauge + (n || 0), 0, GAUGE_MAX); updateHud(); return snapshot(); }
  };
  window.__moonparry = hook;

  /* ---------- boot ---------- */
  Art.init();
  resize();
  reflectSound();
  updateHud();
  showOverlay('start');
  if (Snd && Snd.setMuted) Snd.setMuted(rec.muted);
  raf = requestAnimationFrame(frame);
  window.addEventListener('pagehide', function () { if (raf) cancelAnimationFrame(raf); });
})();
