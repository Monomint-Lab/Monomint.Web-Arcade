/* MonoMint · NO.07 순서 기억 — Game logic (v1.0.0)
   100% vanilla JS, 0 dependencies, localStorage only.
   Loop: idle → show → input → (clear | retry | over).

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
  var MAX_LEN = 25;       // the sequence never grows past this
  var LEAD_MS = 500;      // "잘 보세요" before the first tile lights
  var ON_BASE = 460;      // tile lit at level 1–9
  var ON_MIN = 300;       // floor from level 10 on
  var OFF_MS = 150;       // dark gap inside one tile
  var GAP_MS = 60;        // gap between two tiles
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
  function onMs() {
    if (S.level < 10) return ON_BASE;
    return Math.max(ON_MIN, ON_BASE - (S.level - 9) * 20);
  }

  function dots(n) {
    var s = '';
    for (var i = 0; i < 2; i++) s += i < n ? '●' : '○';
    return s;
  }

  function randTile(prev) {
    var n = Math.floor(Math.random() * 9);
    var guard = 0;
    while (n === prev && guard < 40) {
      n = Math.floor(Math.random() * 9);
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

  function clearBoard() {
    for (var i = 0; i < tiles.length; i++) {
      tiles[i].classList.remove('is-lit');
      tiles[i].classList.remove('is-wrong');
    }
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
      case 'clear': return { key: 'phase.cleared', cls: 'is-turn', vars: null };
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
  }

  function fillStats() {
    stBest.textContent = S.best > 0 ? String(S.best) : '—';
    stPlays.textContent = String(S.plays);
    stClears.textContent = String(S.clears);
  }

  function fillResult() {
    resultReached.textContent = t('result.reached', { level: S.lastReached || reachedNow() });
    resultBest.textContent = t('result.best', { best: S.best });
    newBestBadge.textContent = t('result.newBest');
    newBestBadge.hidden = !S.newBest;
    resultTier.textContent = t('tier.' + tierOf(S.lastReached || reachedNow()));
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
    clearBoard();
    S.phase = 'show';
    S.inputIndex = 0;
    S.hintUsed = false;
    render();

    var on = onMs();
    var at = LEAD_MS;
    for (var k = 0; k < S.sequence.length; k++) {
      (function (idx, startAt) {
        later(function () {
          setLit(idx, true);
          if (Sfx) Sfx.tile(idx);
        }, startAt);
        later(function () { setLit(idx, false); }, startAt + on);
      })(S.sequence[k], at);
      at += on + OFF_MS + GAP_MS;
    }
    later(function () {
      S.phase = 'input';
      S.inputIndex = 0;
      render();
    }, at + 30);
  }

  function startRun() {
    clearTimers();
    clearBoard();
    S.level = 1;
    S.passed = 0;
    S.chances = 2;
    S.newBest = false;
    S.lastReached = 0;
    S.prevBest = S.best;
    S.sequence = freshSequence(START_LEN);
    S.plays += 1;
    save();
    fillStats();
    hideResult();
    if (Sfx) Sfx.unlock();
    showSequence();
    track('game_start', { app: '07-sequence-memory' });
  }

  function levelCleared() {
    clearTimers();
    S.passed = S.level;
    S.clears += 1;
    if (S.passed > S.best) S.best = S.passed;
    save();
    fillStats();
    if (Sfx) Sfx.clear();
    S.phase = 'clear';
    render();
    later(function () {
      S.level += 1;
      S.chances = 2;
      if (S.sequence.length < MAX_LEN) appendTile();
      showSequence();
    }, CLEAR_DELAY);
  }

  function onWrong(i) {
    var expected = S.sequence[S.inputIndex];
    clearTimers();
    S.chances = Math.max(0, S.chances - 1);
    var fatal = S.chances <= 0;

    if (Sfx) Sfx.fail();
    setWrong(i, true);
    later(function () { setWrong(i, false); }, WRONG_MS);

    /* Echo the tile that was due, three times, so the run can be retried
       from the same picture instead of guessing. */
    for (var k = 0; k < ECHO_N; k++) {
      (function (delay) {
        later(function () { setLit(expected, true); }, delay);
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
    if (!(i >= 0 && i < 9)) return;
    if (S.phase === 'show') { hintBoard(); return; }
    if (S.phase !== 'input') return;

    var expected = S.sequence[S.inputIndex];
    if (i === expected) {
      if (Sfx) { Sfx.unlock(); Sfx.tile(i); }
      setLit(i, true);
      later(function () { setLit(i, false); }, TAP_MS);
      S.inputIndex += 1;
      if (S.inputIndex >= S.sequence.length) levelCleared();
    } else {
      onWrong(i);
    }
  }

  function giveUp() {
    clearTimers();
    clearBoard();
    S.phase = 'idle';
    S.level = 1;
    S.passed = 0;
    S.chances = 2;
    S.sequence = [];
    S.inputIndex = 0;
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
    S.sequence = [];
    S.inputIndex = 0;
    save();
    fillStats();
    render();
  }

  /* ---------- wiring ---------- */
  for (var ti = 0; ti < tiles.length; ti++) {
    (function (idx) {
      tiles[idx].addEventListener('click', function () { tap(idx); });
    })(ti);
  }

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
      if (Sfx) { Sfx.unlock(); Sfx.setMuted(S.muted); }
      save();
      render();
    });
  }

  if (optMute) {
    optMute.addEventListener('change', function () {
      S.muted = !!optMute.checked;
      if (Sfx) Sfx.setMuted(S.muted);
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
    if (n >= 1 && n <= 9 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      tap(n - 1);
    }
  });

  /* ---------- QA hook (no visible UI) ---------- */
  window.__seqmem = {
    get phase() { return S.phase; },
    get level() { return S.level; },
    get sequence() { return S.sequence.slice(); },
    get best() { return S.best; },
    get chances() { return S.chances; },
    tap: function (i) { tap(i); },
    /* QA only: put a known order on the board instead of waiting for chance. */
    setSequence: function (arr) {
      if (!arr || !arr.length) return;
      S.sequence = [].slice.call(arr).map(function (v) {
        var n = parseInt(v, 10);
        return ((n % 9) + 9) % 9;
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
