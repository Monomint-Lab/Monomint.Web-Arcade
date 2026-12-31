/* MonoMint · NO.07 순서 기억 — Game logic (v1.5.0)
   100% vanilla JS, 0 dependencies, localStorage only.
   Loop: idle → show → input → (clear | retry | over).

   v1.5.0: 첫 진입 오프닝(opening.js)이 걷히며 'seqmem:opening-closed'를 보내면
   「시작하기」였을 때 바로 첫 판을 시작하고, 집중용 BGM(audio.js)을 켭니다.
   규칙·판정·점수·밸런스·저장 키(monomint.seqmem.v1)는 v1.4.0 그대로입니다.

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

  var Sfx = window.SeqMemAudio || null;
  var STORE = 'monomint.seqmem.v1';

  var START_LEN = 3;      // level 1 sequence length
  var LEN_MAX = 25;       // the sequence never grows past this (a full 5×5 board)
  var GRID_4_AT = 7;      // 4×4 from this level (was 5 before v1.2.0)
  var GRID_5_AT = 14;     // 5×5 from this level (was 10 before v1.2.0)
  var LEAD_MS = 900;      // "잘 보세요" before the first tile lights
  var EASY_UNTIL = 5;     // levels 1–5 keep the slowest light and the widest gap
  var FEVER_AT = 5;       // from this level the board turns golden (FEVER)
  var ON_BASE = 650;      // tile lit at levels 1–5
  var ON_STEP = 20;       // each level after 5 shortens the light by 20ms…
  var ON_MIN = 320;       // …down to this floor from level 22 on
  var GAP_BASE = 300;     // dark time between two tiles at levels 1–5
  var GAP_STEP = 10;      // each level after 5 trims the gap by 10ms…
  var GAP_MIN = 210;      // …down to this floor from level 14 on
  var TAP_MS = 90;        // a tapped tile stays lit this long
  var WRONG_MS = 700;     // the wrong tile stays coral this long
  var ECHO_STEP = 250;    // the right tile is echoed 3× at this interval
  var ECHO_N = 3;
  var RETRY_DELAY = 1250;
  var CLEAR_DELAY = 700;
  var OVER_DELAY = 1200;

  /* DOM */
  var board = document.getElementById('board');
  var tiles = [].slice.call(board.querySelectorAll('.tile'));
  var levelVal = document.getElementById('levelVal');
  var gridBadge = document.getElementById('gridBadge');
  var bestVal = document.getElementById('bestVal');
  var chanceVal = document.getElementById('chanceVal');
  var phaseText = document.getElementById('phaseText');
  var startBtn = document.getElementById('startBtn');
  var startBtnTxt = document.getElementById('startBtnTxt');
  var soundBtn = document.getElementById('soundBtn');
  var statsBtn = document.getElementById('statsBtn');

  var resultOverlay = document.getElementById('resultOverlay');
  var resultReached = document.getElementById('resultReached');
  var resultBest = document.getElementById('resultBest');
  var newBestBadge = document.getElementById('newBestBadge');
  var resultTier = document.getElementById('resultTier');
  var resultGrade = document.getElementById('resultGrade');
  var resultMaxLen = document.getElementById('resultMaxLen');
  var resultCorrect = document.getElementById('resultCorrect');
  var againBtn = document.getElementById('againBtn');
  var copyBtn = document.getElementById('copyBtn');
  var resetBtn = document.getElementById('resetBtn');

  var statsSheet = document.getElementById('statsSheet');
  var closeStatsBtn = document.getElementById('closeStatsBtn');
  var stBest = document.getElementById('stBest');
  var stPlays = document.getElementById('stPlays');
  var stClears = document.getElementById('stClears');
  var optMute = document.getElementById('optMute');
  var resetBtn2 = document.getElementById('resetBtn2');

  var fxLayer = document.getElementById('fxLayer');
  var feverChip = document.getElementById('feverChip');
  var newBestPop = document.getElementById('newBestPop');
  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* old browser */ }
  var popTimer = 0;

  var S = {
    phase: 'idle',        // idle | show | input | clear | retry | over
    level: 1,
    passed: 0,            // levels fully cleared in this run
    sequence: [],
    inputIndex: 0,
    chances: 2,
    best: 0,
    plays: 0,
    clears: 0,
    muted: false,
    prevBest: 0,
    lastReached: 0,
    newBest: false,
    hintUsed: false,
    nextGrid: 0,
    maxLen: 0,            // longest order faced in this run
    correct: 0,           // correct taps in this run
    liveBest: false,      // NEW BEST! already celebrated during this run
    missAnswer: -1,       // the tile that was due on the last miss
    feverOn: false,
    timers: []
  };

  /* ---------- storage ---------- */
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object') {
      S.best = Math.max(0, parseInt(raw.best, 10) || 0);
      S.plays = Math.max(0, parseInt(raw.plays, 10) || 0);
      S.clears = Math.max(0, parseInt(raw.clears, 10) || 0);
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        best: S.best, plays: S.plays, clears: S.clears, muted: S.muted
      }));
    } catch (e) { /* private mode: the run still plays, it just is not kept */ }
  }

  /* ---------- motion / fever ---------- */
  function motionReduced() {
    if (reduceMotion) return true;
    return !!(document.documentElement && document.documentElement.classList.contains('reduce-motion'));
  }

  function isFever() {
    if (S.level < FEVER_AT) return false;
    return S.phase === 'show' || S.phase === 'input' || S.phase === 'clear' || S.phase === 'retry';
  }

  /* v1.4.0: from level 5 the whole page turns golden — border, lit tiles,
     score and the FEVER chip on the board. */
  function applyFever() {
    var fever = isFever();
    if (document.body) document.body.classList.toggle('is-fever', fever);
    if (feverChip) feverChip.hidden = !fever;
    if (fever && !S.feverOn && Sfx && Sfx.fever) Sfx.fever();
    S.feverOn = fever;
  }

  /* ---------- timers ---------- */
  function later(fn, ms) {
    var id = setTimeout(fn, ms);
    S.timers.push(id);
    return id;
  }
  function clearTimers() {
    for (var i = 0; i < S.timers.length; i++) clearTimeout(S.timers[i]);
    S.timers = [];
  }

  /* ---------- helpers ---------- */
  /* The board itself gets harder: 3×3 for levels 1–6, 4×4 for 7–13, 5×5
     from 14 on. The sequence keeps one tile longer each level, so a wider
     board makes the same length take longer to scan and remember. Levels 1–5
     are played slow on purpose (long light, wide gap, long lead-in). */
  function gridSizeFor(level) {
    var lv = parseInt(level, 10);
    if (isNaN(lv) || lv < 1) lv = 1;
    if (lv >= GRID_5_AT) return 5;
    if (lv >= GRID_4_AT) return 4;
    return 3;
  }

  /* v1.3.0: every wider board starts over at 3 tiles, then grows by one tile
     a level again (3×3: levels 1–6 → 3–8, 4×4: levels 7–13 → 3–9,
     5×5: level 14 on → 3, 4, … up to 25). */
  function gridStartLevel(level) {
    var size = gridSizeFor(level);
    if (size === 5) return GRID_5_AT;
    if (size === 4) return GRID_4_AT;
    return 1;
  }

  function seqLenFor(level) {
    var lv = parseInt(level, 10);
    if (isNaN(lv) || lv < 1) lv = 1;
    return Math.min(LEN_MAX, START_LEN + lv - gridStartLevel(lv));
  }

  function onMsFor(level) {
    var lv = parseInt(level, 10);
    if (isNaN(lv) || lv < 1) lv = 1;
    if (lv <= EASY_UNTIL) return ON_BASE;
    return Math.max(ON_MIN, ON_BASE - (lv - EASY_UNTIL) * ON_STEP);
  }

  function gapMsFor(level) {
    var lv = parseInt(level, 10);
    if (isNaN(lv) || lv < 1) lv = 1;
    if (lv <= EASY_UNTIL) return GAP_BASE;
    return Math.max(GAP_MIN, GAP_BASE - (lv - EASY_UNTIL) * GAP_STEP);
  }

  function onMs() { return onMsFor(S.level); }

  function gridNow() { return Math.round(Math.sqrt(tiles.length)) || 3; }

  function dots(n) {
    var s = '';
    for (var i = 0; i < 2; i++) s += i < n ? '●' : '○';
    return s;
  }

  function randTile(prev) {
    var count = tiles.length || 9;
    var n = Math.floor(Math.random() * count);
    var guard = 0;
    while (n === prev && guard < 40) {
      n = Math.floor(Math.random() * count);
      guard += 1;
    }
    return n;
  }

  function freshSequence(len) {
    var out = [];
    for (var i = 0; i < len; i++) out.push(randTile(i ? out[i - 1] : -1));
    return out;
  }

  function appendTile() {
    var last = S.sequence.length ? S.sequence[S.sequence.length - 1] : -1;
    S.sequence.push(randTile(last));
  }

  /* At the maximum length the run keeps going: the oldest tile falls off and a
     new one is appended, so the order is fresh every level and the board is
     never the same twice. */
  function growSequence() {
    if (S.sequence.length < LEN_MAX) {
      appendTile();
      return;
    }
    S.sequence.shift();
    appendTile();
  }

  /* ---------- board ---------- */
  /* Touch and mouse answer on pointerdown, so a fast finger is not held back
     by the click that follows touchend. The click that follows is skipped;
     a keyboard press (Enter / Space) still arrives as a plain click. */
  function wireTile(idx, el) {
    var pressedAt = 0;
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pressedAt = Date.now();
      tap(idx);
    });
    el.addEventListener('click', function () {
      if (pressedAt && Date.now() - pressedAt < 800) { pressedAt = 0; return; }
      pressedAt = 0;
      tap(idx);
    });
  }

  function buildBoard(size) {
    var want = size * size;
    if (tiles.length !== want) {
      /* Keep the FX layer, FEVER chip and NEW BEST pop that sit inside the board;
         only the tile buttons are rebuilt for the new grid size. */
      var old = board.querySelectorAll('.tile');
      for (var oi = 0; oi < old.length; oi++) old[oi].parentNode.removeChild(old[oi]);
      tiles = [];
      for (var i = 0; i < want; i++) {
        var el = document.createElement('button');
        el.className = 'tile';
        el.type = 'button';
        el.setAttribute('data-i', String(i));
        el.setAttribute('data-n', String(i + 1));
        el.innerHTML = '<span class="num">' + (i + 1) + '</span><span class="dot"></span><span class="mark" aria-hidden="true"></span>';
        board.appendChild(el);
        tiles.push(el);
        wireTile(i, el);
      }
      board.classList.remove('is-grow');
      void board.offsetWidth;
      board.classList.add('is-grow');
      setTimeout(function () { board.classList.remove('is-grow'); }, 620);
    }
    board.setAttribute('data-grid', String(size));
  }

  function reachedNow() {
    /* The level you were shown is the level you reached; failing the very
       first rung still reads "1단계", never "0단계". */
    return Math.max(1, S.passed);
  }

  function tierOf(level) {
    if (level <= 3) return 1;
    if (level <= 6) return 2;
    if (level <= 9) return 3;
    if (level <= 12) return 4;
    return 5;
  }

  /* Fun grade badge on the result card: S (13+) → D (1–3). */
  function gradeOf(level) {
    var tier = tierOf(level);
    return ['D', 'C', 'B', 'A', 'S'][tier - 1];
  }

  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params);
    } catch (e) { /* analytics must never break a run */ }
  }

  /* ---------- painting ---------- */
  function setLit(i, on) {
    var el = tiles[i];
    if (!el) return;
    el.classList.toggle('is-lit', !!on);
  }

  function setWrong(i, on) {
    var el = tiles[i];
    if (!el) return;
    el.classList.toggle('is-wrong', !!on);
  }

  function setAnswer(i, on) {
    var el = tiles[i];
    if (!el) return;
    el.classList.toggle('is-answer', !!on);
  }

  function clearBoard() {
    for (var i = 0; i < tiles.length; i++) {
      tiles[i].classList.remove('is-lit');
      tiles[i].classList.remove('is-wrong');
      tiles[i].classList.remove('is-answer');
    }
  }

  /* ---------- FX: neon rings, sparks, board wave, NEW BEST pop ---------- */
  function fxBurst(idx, opts) {
    if (motionReduced() || !fxLayer) return;
    var tile = tiles[idx];
    if (!tile) return;
    var br = board.getBoundingClientRect();
    var tr = tile.getBoundingClientRect();
    if (!br.width || !tr.width) return;
    var cx = tr.left - br.left + tr.width / 2;
    var cy = tr.top - br.top + tr.height / 2;
    var size = Math.max(18, Math.min(tr.width, tr.height));
    var fever = !!(opts && opts.fever);
    var small = !!(opts && opts.small);
    var wrong = !!(opts && opts.wrong);

    var ring = document.createElement('i');
    ring.className = 'fx-ring' + (fever ? ' is-fever' : '') + (small ? ' is-small' : '') + (wrong ? ' is-wrong' : '');
    ring.style.left = cx + 'px';
    ring.style.top = cy + 'px';
    ring.style.width = size + 'px';
    ring.style.height = size + 'px';
    fxLayer.appendChild(ring);

    var colors = wrong
      ? ['#ff7a6b', '#ffb3a9', '#ff7a6b']
      : fever
        ? ['#ffd76a', '#ffe9a3', '#ffb938']
        : ['#38f2c7', '#9ff7e3', '#2ee6b8'];
    var count = small ? (fever ? 6 : 4) : (fever ? 10 : 6);
    var parts = [ring];
    for (var k = 0; k < count; k++) {
      var ang = (Math.PI * 2 * k / count) + (Math.random() * 0.5 - 0.25);
      var dist = (size * (small ? 0.42 : 0.6)) + (Math.random() * size * 0.35);
      var sp = document.createElement('i');
      sp.className = 'fx-spark' + (fever && !wrong ? ' is-fever' : '') + (wrong ? ' is-wrong' : '');
      sp.style.left = cx + 'px';
      sp.style.top = cy + 'px';
      sp.style.background = colors[k % colors.length];
      sp.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      sp.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      sp.style.animationDelay = (Math.random() * 0.04) + 's';
      fxLayer.appendChild(sp);
      parts.push(sp);
    }
    setTimeout(function () {
      for (var j = 0; j < parts.length; j++) {
        if (parts[j].parentNode === fxLayer) fxLayer.removeChild(parts[j]);
      }
    }, 600);
  }

  /* Round clear: a wave ripples out from the centre of the board. */
  function waveCeremony() {
    if (motionReduced()) return;
    var g = gridNow();
    var c = (g - 1) / 2;
    for (var i = 0; i < tiles.length; i++) {
      var r = Math.floor(i / g), col = i % g;
      var d = Math.round((Math.abs(r - c) + Math.abs(col - c)) * 30);
      tiles[i].style.setProperty('--wave-d', d + 'ms');
    }
    board.classList.remove('is-clear');
    void board.offsetWidth;
    board.classList.add('is-clear');
  }

  function clearWave() {
    board.classList.remove('is-clear');
    for (var i = 0; i < tiles.length; i++) tiles[i].style.removeProperty('--wave-d');
  }

  function hideNewBest() {
    if (popTimer) { clearTimeout(popTimer); popTimer = 0; }
    if (!newBestPop) return;
    newBestPop.hidden = true;
    newBestPop.classList.remove('is-show');
  }

  function showNewBest() {
    if (!newBestPop) return;
    newBestPop.textContent = t('result.newBestPop');
    newBestPop.hidden = false;
    newBestPop.classList.remove('is-show');
    void newBestPop.offsetWidth;
    if (!motionReduced()) newBestPop.classList.add('is-show');
    if (popTimer) clearTimeout(popTimer);
    popTimer = setTimeout(hideNewBest, 1150);
  }

  function hintBoard() {
    if (S.hintUsed) return;
    S.hintUsed = true;
    board.classList.add('is-hint');
    later(function () { board.classList.remove('is-hint'); }, 500);
  }

  function phaseCopy() {
    switch (S.phase) {
      case 'input': return { key: 'phase.yourTurn', cls: 'is-turn', vars: null };
      case 'retry': return { key: 'phase.retry', cls: 'is-miss', vars: null };
      case 'over': return { key: 'phase.over', cls: 'is-miss', vars: { level: S.lastReached || reachedNow() } };
      case 'clear': return {
        key: S.nextGrid ? 'phase.gridUp' : (S.level + 1 === FEVER_AT ? 'phase.feverUp' : 'phase.cleared'),
        cls: 'is-turn',
        vars: S.nextGrid ? { n: S.nextGrid + '×' + S.nextGrid } : null
      };
      default: return { key: 'phase.watch', cls: '', vars: null };
    }
  }

  function render() {
    levelVal.textContent = String(S.level);
    bestVal.textContent = S.best > 0 ? String(S.best) : '—';
    chanceVal.textContent = dots(S.phase === 'idle' ? 2 : S.chances);

    var copy = phaseCopy();
    phaseText.textContent = t(copy.key, copy.vars);
    phaseText.className = 'phase' + (copy.cls ? ' ' + copy.cls : '');

    if (gridBadge) {
      var g = gridNow();
      gridBadge.textContent = g + '×' + g;
      gridBadge.setAttribute('aria-label', t('a11y.grid', { n: g + '×' + g }));
    }

    var running = S.phase === 'show' || S.phase === 'input' || S.phase === 'clear' || S.phase === 'retry';
    startBtnTxt.textContent = running ? t('giveUp') : t('start');
    startBtn.classList.toggle('is-ghost', running);
    startBtn.setAttribute('aria-label', running ? t('a11y.actionGiveUp') : t('a11y.actionStart'));

    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', S.muted ? 'false' : 'true');
      soundBtn.setAttribute('aria-label', S.muted ? t('a11y.soundOn') : t('a11y.soundOff'));
      soundBtn.classList.toggle('is-muted', S.muted);
    }
    if (optMute) optMute.checked = S.muted;

    for (var i = 0; i < tiles.length; i++) {
      tiles[i].setAttribute('aria-label', t('a11y.tile', { n: i + 1 }));
    }

    applyFever();
  }

  function fillStats() {
    stBest.textContent = S.best > 0 ? String(S.best) : '—';
    stPlays.textContent = String(S.plays);
    stClears.textContent = String(S.clears);
  }

  function fillResult() {
    var reached = S.lastReached || reachedNow();
    resultReached.textContent = t('result.reached', { level: reached });
    resultBest.textContent = t('result.best', { best: S.best });
    newBestBadge.textContent = t('result.newBest');
    newBestBadge.hidden = !S.newBest;
    resultTier.textContent = t('tier.' + tierOf(reached));
    var g = gradeOf(reached);
    if (resultGrade) {
      resultGrade.textContent = g;
      resultGrade.setAttribute('data-grade', g);
      resultGrade.setAttribute('aria-label', t('a11y.grade', { g: g }));
    }
    if (resultMaxLen) resultMaxLen.textContent = t('result.maxLenVal', { n: S.maxLen });
    if (resultCorrect) resultCorrect.textContent = t('result.correctVal', { n: S.correct });
  }

  function showResult() {
    fillResult();
    resultOverlay.classList.remove('hidden');
    againBtn.disabled = true;
    later(function () { againBtn.disabled = false; }, 300);
  }

  function hideResult() {
    resultOverlay.classList.add('hidden');
  }

  /* ---------- the loop ---------- */
  function showSequence() {
    clearTimers();
    clearWave();
    var wasRetry = S.phase === 'retry';
    clearBoard();
    S.phase = 'show';
    S.inputIndex = 0;
    S.hintUsed = false;
    if (S.sequence.length > S.maxLen) S.maxLen = S.sequence.length;
    /* While the retried order replays, the tile that was due keeps its gold ✓. */
    if (wasRetry && S.missAnswer >= 0) setAnswer(S.missAnswer, true);
    render();

    var on = onMs();
    var gap = gapMsFor(S.level);
    var at = LEAD_MS;
    var fever = isFever();
    for (var k = 0; k < S.sequence.length; k++) {
      (function (idx, startAt) {
        later(function () {
          setLit(idx, true);
          fxBurst(idx, { fever: fever });
          if (Sfx) Sfx.tile(idx, fever);
        }, startAt);
        later(function () { setLit(idx, false); }, startAt + on);
      })(S.sequence[k], at);
      at += on + gap;
    }
    later(function () {
      S.phase = 'input';
      S.inputIndex = 0;
      clearBoard();
      render();
    }, at + 30);
  }

  function startRun() {
    clearTimers();
    clearWave();
    hideNewBest();
    clearBoard();
    S.level = 1;
    S.passed = 0;
    S.chances = 2;
    S.newBest = false;
    S.lastReached = 0;
    S.prevBest = S.best;
    S.nextGrid = 0;
    S.maxLen = 0;
    S.correct = 0;
    S.liveBest = false;
    S.missAnswer = -1;
    buildBoard(3);
    S.sequence = freshSequence(START_LEN);
    S.plays += 1;
    save();
    fillStats();
    hideResult();
    if (Sfx) { Sfx.unlock(); if (Sfx.bgm) Sfx.bgm(true); }
    showSequence();
    track('game_start', { app: '07-sequence-memory' });
  }

  function levelCleared() {
    clearTimers();
    /* clearTimers also cancels the 'tap stays lit' timers, so let the last
       tap show for a moment and then wipe the board before the next level. */
    setTimeout(clearBoard, 130);
    S.passed = S.level;
    S.clears += 1;
    if (S.passed > S.best) S.best = S.passed;
    save();
    fillStats();
    if (Sfx) Sfx.clear();
    waveCeremony();
    /* The moment the run passes its old best: NEW BEST! pop + fanfare. */
    if (S.passed > S.prevBest && !S.liveBest) {
      S.liveBest = true;
      showNewBest();
      if (Sfx && Sfx.newBest) Sfx.newBest();
    }
    /* Announce a wider board before the next level builds it. */
    var nextSize = gridSizeFor(S.level + 1);
    S.nextGrid = nextSize !== gridNow() ? nextSize : 0;
    S.phase = 'clear';
    render();
    later(function () {
      S.level += 1;
      S.chances = 2;
      S.nextGrid = 0;
      var size = gridSizeFor(S.level);
      var widened = size !== gridNow();
      buildBoard(size);
      /* A wider board resets the order to 3 fresh tiles on the new board. */
      if (widened) S.sequence = freshSequence(seqLenFor(S.level));
      else growSequence();
      showSequence();
    }, CLEAR_DELAY);
  }

  function onWrong(i) {
    var expected = S.sequence[S.inputIndex];
    clearTimers();
    S.chances = Math.max(0, S.chances - 1);
    var fatal = S.chances <= 0;

    if (Sfx) Sfx.fail();
    clearWave();
    /* v1.4.0: the tile I tapped is marked coral ✕ and the tile that was due
       is marked gold ✓ (and echoed three times) — no guessing which is which. */
    setWrong(i, true);
    setAnswer(expected, true);
    S.missAnswer = expected;
    fxBurst(i, { wrong: true, small: true });
    later(function () { setWrong(i, false); }, WRONG_MS);

    /* Echo the tile that was due, three times, so the run can be retried
       from the same picture instead of guessing. */
    var fever = isFever();
    for (var k = 0; k < ECHO_N; k++) {
      (function (delay) {
        later(function () { setLit(expected, true); if (Sfx) Sfx.tile(expected, fever); }, delay);
        later(function () { setLit(expected, false); }, delay + 180);
      })(330 + k * ECHO_STEP);
    }

    if (fatal) {
      S.phase = 'over';
      S.lastReached = reachedNow();
      S.newBest = S.lastReached > S.prevBest;
      if (S.lastReached > S.best) S.best = S.lastReached;
      save();
      fillStats();
      render();
      later(function () {
        showResult();
        if (S.newBest && !S.liveBest && Sfx && Sfx.newBest) Sfx.newBest();
        track('game_end', { app: '07-sequence-memory', level: S.lastReached });
      }, OVER_DELAY);
    } else {
      S.phase = 'retry';
      render();
      later(showSequence, RETRY_DELAY);
    }
  }

  function tap(i) {
    i = Number(i);
    if (!(i >= 0 && i < tiles.length)) return;
    if (S.phase === 'show') { hintBoard(); return; }
    if (S.phase !== 'input') return;

    var expected = S.sequence[S.inputIndex];
    if (i === expected) {
      var fever = isFever();
      if (Sfx) { Sfx.unlock(); Sfx.tile(i, fever); }
      setLit(i, true);
      fxBurst(i, { fever: fever, small: true });
      S.correct += 1;
      later(function () { setLit(i, false); }, TAP_MS);
      S.inputIndex += 1;
      if (S.inputIndex >= S.sequence.length) levelCleared();
    } else {
      onWrong(i);
    }
  }

  function giveUp() {
    clearTimers();
    clearWave();
    hideNewBest();
    clearBoard();
    S.phase = 'idle';
    S.level = 1;
    S.passed = 0;
    S.chances = 2;
    S.nextGrid = 0;
    S.missAnswer = -1;
    S.liveBest = false;
    S.sequence = [];
    S.inputIndex = 0;
    buildBoard(3);
    render();
  }

  /* ---------- result actions ---------- */
  function shareUrl() {
    try { return window.location.origin + window.location.pathname; }
    catch (e) { return 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/07-sequence-memory/'; }
  }

  function copyResult() {
    var text = t('share.text', { level: S.lastReached || reachedNow(), url: shareUrl() });
    var done = function () {
      var old = copyBtn.textContent;
      copyBtn.textContent = t('copied');
      later(function () { copyBtn.textContent = old; }, 1600);
      track('share_result', { app: '07-sequence-memory', method: 'clipboard' });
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
    } catch (e) { /* nothing else to try; the line stays on screen */ }
  }

  function resetAll() {
    clearTimers();
    clearWave();
    hideNewBest();
    clearBoard();
    hideResult();
    statsSheet.classList.add('hidden');
    S.best = 0;
    S.plays = 0;
    S.clears = 0;
    S.prevBest = 0;
    S.lastReached = 0;
    S.newBest = false;
    S.phase = 'idle';
    S.level = 1;
    S.passed = 0;
    S.chances = 2;
    S.nextGrid = 0;
    S.maxLen = 0;
    S.correct = 0;
    S.liveBest = false;
    S.missAnswer = -1;
    S.sequence = [];
    S.inputIndex = 0;
    buildBoard(3);
    save();
    fillStats();
    render();
  }

  /* ---------- wiring ---------- */
  for (var wi = 0; wi < tiles.length; wi++) wireTile(wi, tiles[wi]);

  startBtn.addEventListener('click', function () {
    var running = S.phase === 'show' || S.phase === 'input' || S.phase === 'clear' || S.phase === 'retry';
    if (running) giveUp();
    else startRun();
  });

  againBtn.addEventListener('click', function () {
    if (againBtn.disabled) return;
    startRun();
  });

  copyBtn.addEventListener('click', copyResult);
  resetBtn.addEventListener('click', resetAll);
  if (resetBtn2) resetBtn2.addEventListener('click', resetAll);

  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      if (Sfx) {
        Sfx.setMuted(S.muted);
        if (!S.muted) { Sfx.unlock(); if (Sfx.bgm) Sfx.bgm(true); }
      }
      save();
      render();
    });
  }

  if (optMute) {
    optMute.addEventListener('change', function () {
      S.muted = !!optMute.checked;
      if (Sfx) {
        Sfx.setMuted(S.muted);
        if (!S.muted) { Sfx.unlock(); if (Sfx.bgm) Sfx.bgm(true); }
      }
      save();
      render();
    });
  }

  statsBtn.addEventListener('click', function () {
    fillStats();
    statsSheet.classList.remove('hidden');
    closeStatsBtn.focus();
  });
  closeStatsBtn.addEventListener('click', function () {
    statsSheet.classList.add('hidden');
    statsBtn.focus();
  });
  statsSheet.addEventListener('click', function (e) {
    if (e.target === statsSheet) statsSheet.classList.add('hidden');
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!statsSheet.classList.contains('hidden')) { statsSheet.classList.add('hidden'); return; }
      if (!resultOverlay.classList.contains('hidden')) { hideResult(); return; }
      return;
    }
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9 && tiles.length === 9 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      tap(n - 1);
    }
  });

  /* v1.5.0: 오프닝이 걷힐 때 — 「시작하기」였으면 바로 첫 판을 시작한다(대기 중일 때만). */
  document.addEventListener('seqmem:opening-closed', function (e) {
    var d = e && e.detail;
    if (d && d.reason === 'start' && S.phase === 'idle') startRun();
  });

  /* ---------- QA hook (no visible UI) ---------- */
  window.__seqmem = {
    get phase() { return S.phase; },
    get level() { return S.level; },
    get sequence() { return S.sequence.slice(); },
    get best() { return S.best; },
    get chances() { return S.chances; },
    get grid() { return gridNow(); },
    get tileCount() { return tiles.length; },
    get fever() { return document.body.classList.contains('is-fever'); },
    get maxLen() { return S.maxLen; },
    get correct() { return S.correct; },
    get grade() { return gradeOf(S.lastReached || reachedNow()); },
    get bgm() { return !!(Sfx && Sfx.isBgm && Sfx.isBgm()); },
    get muted() { return S.muted; },
    /* difficultyAt(n): the board and timing level n is played at. */
    difficultyAt: function (level) {
      return {
        grid: gridSizeFor(level), len: seqLenFor(level),
        onMs: onMsFor(level), gapMs: gapMsFor(level)
      };
    },
    /* QA only: build a 3×3 / 4×4 / 5×5 board to measure it without playing. */
    setGrid: function (size) {
      var n = parseInt(size, 10);
      if (n !== 3 && n !== 4 && n !== 5) return false;
      buildBoard(n);
      render();
      return true;
    },
    tap: function (i) { tap(i); },
    /* QA only: start a run at level n (board and length as difficultyAt(n))
       so the reset on a wider board can be checked without playing 6 levels. */
    playFrom: function (level) {
      var lv = parseInt(level, 10);
      if (isNaN(lv) || lv < 1) lv = 1;
      startRun();
      clearTimers();
      S.level = lv;
      buildBoard(gridSizeFor(lv));
      S.sequence = freshSequence(seqLenFor(lv));
      showSequence();
      return true;
    },
    /* QA only: put a known order on the board instead of waiting for chance. */
    setSequence: function (arr) {
      if (!arr || !arr.length) return;
      S.sequence = [].slice.call(arr).map(function (v) {
        var n = parseInt(v, 10);
        var count = tiles.length || 9;
        return ((n % count) + count) % count;
      });
      S.inputIndex = 0;
      if (S.phase === 'show') {
        clearTimers();
        showSequence();
      } else {
        render();
      }
    }
  };

  /* ---------- boot ---------- */
  load();
  if (I18N) {
    I18N.onChange(function () {
      render();
      fillStats();
      if (!resultOverlay.classList.contains('hidden')) fillResult();
    });
  }
  render();
  fillStats();
  fillResult();
})();
