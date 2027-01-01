/* MonoMint · NO.11 초성 스피드 60초 — Game logic (v1.2.0)
   100% vanilla JS, 0 dependencies, localStorage only.
   Loop: idle → count (3·2·1) → play (60 s) → over.

   v1.2.0: 첫 진입 오프닝(opening.js)이 「시작하기」로 걷히면 'chosung:opening-closed'를
   받아 바로 카운트다운 판을 시작하고, 판이 시작될 때 퀴즈쇼 BGM(audio.js)을 켭니다.
   광택 타이머 링은 renderClock()이 --p(남은 시간 %)만 갱신합니다.
   규칙·판정·타이머·점수·저장 키(monomint.chosung.v1)는 v1.1.0 그대로입니다.

   A question is one word from words.js shown as its initial consonants (초성)
   with its topic as the hint. ANY word of that topic with the same 초성 is
   right, and a right word moves on at once, without Enter. A pass costs
   3 seconds, every 5 right in a row gives 3 back, and after 6 seconds on one
   question its first syllable shows as a hint. Score = words right.

   v1.1.0 — FEVER: the 5th right in a row (the same +3 s step) turns the stage
   into FEVER while the combo lives. Every FEVER answer adds one combo bonus
   point, shown beside the score and on the result card, while the record,
   grades and save stay on the word count exactly as before. A live NEW BEST
   fires the moment the old record falls; wrong letters light the tile red;
   the clock flashes what a pass or a combo bonus did to it.

   KO/EN: every dynamic string goes through the shared switch
   (../../assets/i18n.js); the words themselves are always Korean. */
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

  var Sfx = window.ChosungAudio || null;
  var Words = window.ChosungWords;
  var STORE = 'monomint.chosung.v1';
  var APP = '11-chosung-speed';

  /* ---------- tuning (ms) ---------- */
  var LIMIT = 60000;           // one round
  var COUNT_MS = 3000;         // 3·2·1 before the clock starts
  var PASS_COST = 3000;        // a pass takes this off the clock
  var BONUS_EVERY = 5;         // every this many right in a row…
  var BONUS = 3000;            // …gives this back
  var FEVER_AT = BONUS_EVERY;  // this many in a row turns on FEVER (v1.1.0)
  var FEVER_BONUS = 1;         // combo bonus points for each right answer in FEVER
  var HINT_MS = 6000;          // after this long on one question the first syllable shows
  var HURRY_MS = 5000;         // the last seconds tick
  var GUARD_MS = 260;          // a lone syllable typed this soon after a right word is the IME echo
  var AGAIN_MS = 450;          // the result card ignores presses this soon after time up
  var MISSED_MAX = 8;

  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var stage = $('stage');
  var ovStart = $('ovStart');
  var startBtn = $('startBtn');
  var countEl = $('countdown');
  var clockEl = $('clock');
  var timeVal = $('timeVal');
  var timeBar = $('timeBar');
  var clockDelta = $('clockDelta');
  var scoreNow = $('scoreNow');
  var recordLive = $('recordLive');
  var comboEl = $('comboVal');
  var bonusVal = $('bonusVal');
  var topicEl = $('topic');
  var tilesEl = $('tiles');
  var feedEl = $('feed');
  var form = $('answerForm');
  var input = $('answerIn');
  var passBtn = $('passBtn');
  var vsBanner = $('vsBanner');
  var resultPanel = $('resultPanel');
  var resultScore = $('resultScore');
  var resultGrade = $('resultGrade');
  var resultStats = $('resultStats');
  var resultBest = $('resultBest');
  var resultVs = $('resultVs');
  var newBestBadge = $('newBestBadge');
  var missedWrap = $('missedWrap');
  var missedList = $('missedList');
  var againBtn = $('againBtn');
  var shareBtn = $('shareBtn');
  var bestVal = $('bestVal');
  var playsVal = $('playsVal');
  var totalVal = $('totalVal');
  var soundBtn = $('soundBtn');
  var fxEl = $('fx');
  var confettiEl = $('confetti');
  var liveText = $('liveText');

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* old browser */ }

  /* ---------- state ---------- */
  var S = {
    state: 'idle',          // idle | count | play | over
    countLeft: 0,
    left: LIMIT,            // ms on the clock
    score: 0,
    combo: 0,
    bestCombo: 0,
    bonus: 0,               // FEVER combo bonus points (kept apart from the word count)
    passedBest: false,      // the old best was overtaken during this round
    passes: 0,
    hints: 0,
    missAt: -1,             // first tile the typed text gets wrong
    q: null,                // {topic, word, cho, answers}
    qElapsed: 0,
    hintShown: false,
    deck: [],
    deckAt: 0,
    missed: [],
    best: 0,
    plays: 0,
    total: 0,
    muted: false,
    vs: 0,
    newBest: false,
    overAt: 0,
    guardUntil: 0,
    lastTick: -1,
    seed: 0,
    raf: 0,
    last: 0
  };
  var deltaTimer = 0;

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
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ best: S.best, plays: S.plays, total: S.total, muted: S.muted }));
    } catch (e) { /* private mode: the round still counts on screen */ }
  }

  /* ?vs=18 → a friend's 18 words to beat */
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

  /* a small seeded generator, so a QA run can replay the same deck */
  function rand() {
    S.seed = (S.seed + 0x6D2B79F5) | 0;
    var x = S.seed;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  function normalize(v) {
    v = String(v || '').replace(/\s+/g, '');
    try { v = v.normalize('NFC'); } catch (e) { /* old engine: already composed */ }
    return v;
  }

  /* the 초성 a typed character stands for: a whole syllable, or a lone
     consonant still being composed (ㅅ on the way to 사) */
  function choOf(ch) {
    var c = ch.charCodeAt(0) - 0xAC00;
    if (c >= 0 && c <= 11171) return CHO.charAt(Math.floor(c / 588));
    if (CHO.indexOf(ch) >= 0) return ch;
    return '';
  }

  function gradeKey(n) {
    if (n >= 25) return 'grade.god';
    if (n >= 18) return 'grade.king';
    if (n >= 12) return 'grade.fast';
    if (n >= 6) return 'grade.warm';
    return 'grade.start';
  }

  /* ---------- deck ---------- */
  function buildDeck() {
    var deck = [];
    for (var i = 0; i < Words.TOPICS.length; i++) {
      var topic = Words.TOPICS[i];
      var list = Words.words[topic];
      for (var j = 0; j < list.length; j++) deck.push({ topic: topic, word: list[j] });
    }
    for (var k = deck.length - 1; k > 0; k--) {
      var r = Math.floor(rand() * (k + 1));
      var tmp = deck[k]; deck[k] = deck[r]; deck[r] = tmp;
    }
    S.deck = deck;
    S.deckAt = 0;
  }

  function nextQuestion() {
    var prev = S.q;
    var pick = null;
    for (var guard = 0; guard < 8; guard++) {
      if (S.deckAt >= S.deck.length) buildDeck();
      pick = S.deck[S.deckAt++];
      /* never the same topic, or the same 초성, twice in a row */
      if (!prev || (pick.topic !== prev.topic && Words.chosung(pick.word) !== prev.cho)) break;
    }
    var cho = Words.chosung(pick.word);
    S.q = { topic: pick.topic, word: pick.word, cho: cho, answers: Words.answers(pick.topic, cho) };
    S.qElapsed = 0;
    S.hintShown = false;
    S.missAt = -1;
    renderQuestion();
  }

  /* ---------- flow ---------- */
  function startRound(skipCount) {
    /* 사용자 동작(시작하기·한 판 더·오프닝 시작하기) 안에서만 불린다 — 음소거면 audio.js가 컨텍스트를 만들지 않는다 */
    if (Sfx) { Sfx.unlock(); if (Sfx.bgm) Sfx.bgm(true); }
    if (!S.seed) S.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
    buildDeck();
    S.left = LIMIT;
    S.score = 0;
    S.combo = 0;
    S.bestCombo = 0;
    S.bonus = 0;
    S.passedBest = false;
    S.passes = 0;
    S.hints = 0;
    S.missAt = -1;
    S.missed = [];
    S.q = null;
    S.newBest = false;
    S.lastTick = -1;
    S.guardUntil = 0;
    ovStart.classList.add('hidden');
    resultPanel.hidden = true;
    stage.classList.remove('is-over', 'is-hurry', 'is-fever', 'is-record', 'is-shake');
    countEl.hidden = true;
    clearFx();
    clearConfetti();
    if (clockDelta) clockDelta.className = 'clock-delta';
    if (comboEl) comboEl.classList.remove('is-hot', 'is-fever', 'is-pop');
    if (recordLive) recordLive.hidden = true;
    if (bonusVal) bonusVal.hidden = true;
    if (resultStats) resultStats.textContent = '';
    input.classList.remove('is-over');
    input.value = '';
    tilesEl.textContent = '';
    topicEl.textContent = '';
    feed('', '');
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
    input.value = '';
    nextQuestion();
    if (Sfx) Sfx.go();
    track('game_start', { app: APP, vs: S.vs ? 1 : 0 });
    loop();
  }

  function correct(word) {
    S.score++;
    S.combo++;
    if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    S.guardUntil = now() + GUARD_MS;
    input.value = '';
    var bonus = S.combo % BONUS_EVERY === 0;
    var feverOn = S.combo >= FEVER_AT;
    var feverStart = S.combo === FEVER_AT;
    if (bonus) S.left += BONUS;
    if (feverOn) S.bonus += FEVER_BONUS;
    if (Sfx) {
      Sfx.correct(S.combo, feverOn);
      if (bonus) Sfx.bonus();
      if (feverStart) Sfx.fever();
    }
    buzz(feverStart ? [12, 40, 12, 40, 20] : (bonus ? [12, 40, 12] : 10));
    if (feverStart) {
      feed(t('feverBonus'), 'is-fever');
      fxBurst(20, ['#ffcc29', '#ffe27a', '#52f2a3', '#fff6dc'], 100);
      bump(comboEl);
      deltaTime('+' + (BONUS / 1000) + t('sec'), 'is-gain');
      if (liveText) liveText.textContent = t('a11y.fever', { n: S.combo });
    } else if (feverOn) {
      feed(t('feverHit', { b: FEVER_BONUS }), 'is-fever');
      fxBurst(9, ['#ffcc29', '#52f2a3'], 64);
    } else if (bonus) {
      feed(t('bonus'), 'is-bonus');
      fxBurst(8, ['#ffcc29', '#ffe27a'], 58);
      deltaTime('+' + (BONUS / 1000) + t('sec'), 'is-gain');
    } else {
      feed(t('correct'), 'is-good');
      fxBurst(6, ['#52f2a3', '#b8ffd9'], 46);
    }
    pop(scoreNow);
    if (liveText) liveText.textContent = t('a11y.correct', { word: word, n: S.score });
    /* the old record falls mid-round: celebrate the moment it happens */
    if (!S.passedBest && S.best > 0 && S.score > S.best) {
      S.passedBest = true;
      if (Sfx) Sfx.newBest();
      fxBurst(14, ['#ffcc29', '#ffe27a', '#fff6dc'], 86);
      feed(t('record'), 'is-record');
      retrigger(stage, 'is-record');
      if (liveText) liveText.textContent = t('a11y.record', { n: S.score });
      track('new_best', { app: APP, score: S.score });
    }
    nextQuestion();
    renderClock();
  }

  function pass() {
    if (S.state !== 'play') return;
    S.passes++;
    S.combo = 0;
    if (S.missed.length < MISSED_MAX) S.missed.push(S.q.word);
    S.left -= PASS_COST;
    input.value = '';
    input.classList.remove('is-over');
    if (Sfx) Sfx.pass();
    buzz(30);
    feed(t('answerWas', { w: S.q.word }), 'is-pass');
    deltaTime('−' + (PASS_COST / 1000) + t('sec'), 'is-loss');
    retrigger(stage, 'is-shake');
    if (S.left <= 0) { S.left = 0; end(); return; }
    nextQuestion();
    renderClock();
  }

  function end() {
    if (S.state !== 'play') return;
    S.state = 'over';
    S.overAt = Date.now();
    S.left = 0;
    if (S.q && S.missed.length < MISSED_MAX) S.missed.push(S.q.word);
    S.plays++;
    S.total += S.score;
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    save();
    stage.classList.remove('is-play', 'is-hurry', 'is-fever');
    stage.classList.add('is-over');
    if (Sfx) {
      Sfx.end();
      if (S.newBest && S.score > 0) Sfx.fanfare();
    }
    buzz([40, 60, 40]);
    if (S.newBest && S.plays > 1) confetti();
    track('game_over', { app: APP, score: S.score, cause: 'time', combo: S.bestCombo, passes: S.passes, bonus: S.bonus });
    try { input.blur(); } catch (e) { /* nothing focused */ }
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
    S.qElapsed += dt;
    if (!S.hintShown && S.qElapsed >= HINT_MS) {
      S.hintShown = true;
      S.hints++;
      renderTiles();
      if (Sfx) Sfx.hint();
      if (tilesEl.children && tilesEl.children[0]) bump(tilesEl.children[0]);
      if (liveText) liveText.textContent = t('a11y.hint', { ch: S.q.word.charAt(0) });
    }
    if (S.left <= HURRY_MS && S.left > 0) {
      var sec = Math.ceil(S.left / 1000);
      if (sec !== S.lastTick) {
        S.lastTick = sec;
        if (Sfx) Sfx.tick();
        retrigger(clockEl, 'is-tick');
      }
    }
    if (S.left <= 0) { end(); return; }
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
  function judge(fromEnter) {
    if (S.state !== 'play' || !S.q) return;
    var v = normalize(input.value);
    if (v && now() < S.guardUntil && v.length <= 1) {
      /* the keyboard re-sent the last syllable of the word just answered */
      input.value = '';
      return;
    }
    if (v && S.q.answers.indexOf(v) >= 0) { correct(v); return; }
    var prevLit = 0, prevMiss = S.missAt;
    var tiles = tilesEl.children || [];
    for (var i = 0; i < tiles.length; i++) if (tiles[i].classList.contains('is-hit')) prevLit++;
    var lit = renderTiles(v);
    if (lit > prevLit) { if (Sfx) Sfx.key(); }
    else if (S.missAt >= 0 && S.missAt !== prevMiss) { if (Sfx) Sfx.typo(); }
    if (fromEnter && v) {
      if (Sfx) Sfx.wrong();
      buzz(20);
      feed(t('wrong'), 'is-bad');
      shake(tilesEl);
    }
  }

  input.addEventListener('input', function () { judge(false); });
  input.addEventListener('compositionend', function () {
    if (now() < S.guardUntil) { setTimeout(function () { if (now() < S.guardUntil + 200) input.value = ''; }, 0); return; }
    judge(false);
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    judge(true);
  });
  passBtn.addEventListener('click', function () {
    pass();
    try { input.focus(); } catch (e) { /* keep going */ }
  });

  /* tapping the board while playing brings the keyboard back if it was dismissed */
  if (typeof stage.addEventListener === 'function') {
    stage.addEventListener('pointerdown', function (e) {
      if (S.state !== 'play') return;
      var tgt = e && e.target;
      try {
        if (tgt && tgt.closest && tgt.closest('button, a, input')) return;
      } catch (err) { /* old browser */ }
      try { input.focus(); } catch (err) { /* no keyboard */ }
    });
  }

  startBtn.addEventListener('click', function () {
    if (Sfx) Sfx.unlock();
    /* focus inside the tap, so a phone opens its keyboard */
    try { input.focus(); } catch (e) { /* no keyboard */ }
    startRound(false);
  });
  againBtn.addEventListener('click', function () {
    if (S.state === 'over' && Date.now() - S.overAt < AGAIN_MS) return;
    if (Sfx) Sfx.unlock();
    try { input.focus(); } catch (e) { /* no keyboard */ }
    startRound(false);
    track('again', { app: APP });
  });

  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      if (Sfx) {
        Sfx.setMuted(S.muted);                    /* 끌 때는 먼저 — 음소거면 컨텍스트를 만들지 않는다 */
        if (!S.muted) { Sfx.unlock(); if (Sfx.bgm) Sfx.bgm(true); }
      }
      save();
      renderHud();
    });
  }

  /* v1.2.0: 오프닝이 걷힐 때 — 「시작하기」였으면 같은 클릭 안에서 바로 카운트다운 판을 시작한다 */
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('chosung:opening-closed', function (e) {
      var d = e && e.detail;
      if (d && d.reason === 'start' && S.state === 'idle') {
        try { input.focus(); } catch (err) { /* no keyboard */ }
        startRound(false);
      } else if (d && d.reason === 'skip' && S.state === 'idle') {
        try { startBtn.focus({ preventScroll: true }); } catch (err) { /* old browser */ }
      }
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
    var pct = Math.min(100, ms / LIMIT * 100);
    timeVal.textContent = String(Math.ceil(ms / 1000));
    timeBar.style.width = pct.toFixed(1) + '%';
    if (clockEl && clockEl.style && clockEl.style.setProperty) clockEl.style.setProperty('--p', pct.toFixed(1));
    stage.classList.toggle('is-hurry', S.state === 'play' && ms <= HURRY_MS);
    scoreNow.textContent = String(S.score);
    var fever = S.combo >= FEVER_AT;
    comboEl.textContent = S.combo >= 2 ? (fever ? t('comboFever', { n: S.combo }) : t('combo', { n: S.combo })) : '';
    comboEl.hidden = S.combo < 2;
    comboEl.classList.toggle('is-hot', S.combo >= 3 && !fever);
    comboEl.classList.toggle('is-fever', fever);
    if (bonusVal) {
      bonusVal.hidden = S.bonus < 1;
      if (S.bonus >= 1) bonusVal.textContent = t('bonusHud', { n: S.bonus });
    }
    if (recordLive) recordLive.hidden = !(S.passedBest && S.state === 'play');
    stage.classList.toggle('is-fever', S.state === 'play' && fever);
  }

  function renderQuestion() {
    topicEl.textContent = t('topic.' + S.q.topic);
    tilesEl.setAttribute('aria-label', t('a11y.question', { topic: t('topic.' + S.q.topic), cho: S.q.cho.split('').join(' ') }));
    tilesEl.textContent = '';
    for (var i = 0; i < S.q.cho.length; i++) {
      var tile = document.createElement('span');
      tile.className = 'tile';
      tile.textContent = S.q.cho.charAt(i);
      if (tile.style && tile.style.setProperty) tile.style.setProperty('--i', String(i));
      tilesEl.appendChild(tile);
    }
    tilesEl.classList.remove('is-new');
    void tilesEl.offsetWidth;
    if (!reduceMotion) tilesEl.classList.add('is-new');
    renderTiles(normalize(input.value));
  }

  /* light each tile the typed text already fits; a wrong letter marks the
     first tile it breaks; returns how many are lit */
  function renderTiles(v) {
    if (!S.q) return 0;
    v = v === undefined ? normalize(input.value) : v;
    var tiles = tilesEl.children || [];
    var lit = 0;
    var missAt = -1;
    var prefix = true;
    for (var i = 0; i < tiles.length; i++) {
      var tile = tiles[i];
      var cho = S.q.cho.charAt(i);
      var ch = v.charAt(i);
      var hit = !!ch && choOf(ch) === cho;
      var good = prefix && hit;
      if (prefix && ch && !hit && missAt < 0) missAt = i;
      if (!good) prefix = false;
      var was = tile.classList.contains('is-hit');
      tile.classList.toggle('is-hit', good);
      tile.classList.toggle('is-miss', i === missAt);
      if (good) {
        lit++;
        if (!was) bump(tile);
      }
      var showHint = i === 0 && S.hintShown && !good;
      tile.classList.toggle('is-hint', showHint);
      tile.textContent = showHint ? S.q.word.charAt(0) : (good && ch.charCodeAt(0) >= 0xAC00 ? ch : cho);
    }
    S.missAt = missAt;
    input.classList.toggle('is-over', !!v && v.length > S.q.cho.length);
    return lit;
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

  function retrigger(el, cls) {
    if (reduceMotion || !el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function pop(el) { retrigger(el, 'is-pop'); }
  function bump(el) { retrigger(el, 'is-lit'); }
  function shake(el) { retrigger(el, 'is-shake'); }

  /* what a pass or a combo bonus just did to the clock, floating under it */
  function deltaTime(text, cls) {
    if (!clockDelta) return;
    clockDelta.textContent = text;
    clockDelta.className = 'clock-delta';
    void clockDelta.offsetWidth;
    clockDelta.classList.add('is-show', cls);
    if (deltaTimer) clearTimeout(deltaTimer);
    deltaTimer = setTimeout(function () { if (clockDelta) clockDelta.className = 'clock-delta'; }, 720);
  }

  /* sparks over the stage: FEVER gold/mint, a right answer mint, a record gold */
  function fxBurst(n, colors, spread) {
    if (reduceMotion || !fxEl) return;
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      var ang = (Math.PI * 2 * i / n) + (Math.random() * 0.7);
      var dist = 46 + Math.random() * (spread || 60);
      p.style.left = (46 + Math.random() * 8) + '%';
      p.style.top = (46 + Math.random() * 10) + '%';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(0) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist * 0.8 - 8).toFixed(0) + 'px');
      p.style.setProperty('--rot', (Math.random() * 400 - 200).toFixed(0) + 'deg');
      p.style.setProperty('--sz', (5 + Math.random() * 6).toFixed(0) + 'px');
      fxEl.appendChild(p);
    }
    setTimeout(clearFx, 780);
  }
  function clearFx() { if (fxEl) fxEl.textContent = ''; }

  function renderResult() {
    resultPanel.hidden = false;
    resultScore.textContent = t('result.count', { n: S.score });
    resultGrade.textContent = t(gradeKey(S.score));
    if (resultStats) {
      resultStats.textContent = S.bonus > 0
        ? t('result.statsBonus', { words: S.score, combo: S.bestCombo, bonus: S.bonus })
        : t('result.stats', { words: S.score, combo: S.bestCombo });
    }
    resultBest.textContent = S.best > 0 ? t('result.best', { best: S.best }) : t('result.noBest');
    newBestBadge.hidden = !(S.newBest && S.score > 0);
    if (S.vs) {
      resultVs.hidden = false;
      resultVs.textContent = S.score > S.vs
        ? t('vs.win', { vs: S.vs })
        : (S.score === S.vs ? t('vs.tie', { vs: S.vs }) : t('vs.lose', { vs: S.vs, gap: S.vs - S.score }));
      resultVs.classList.toggle('is-win', S.score > S.vs);
    } else {
      resultVs.hidden = true;
    }
    missedList.textContent = '';
    for (var i = 0; i < S.missed.length; i++) {
      var li = document.createElement('li');
      li.textContent = S.missed[i];
      missedList.appendChild(li);
    }
    missedWrap.hidden = S.missed.length === 0;
  }

  function confetti() {
    if (reduceMotion || !confettiEl) return;
    clearConfetti();
    var colors = ['#ffcc29', '#ff4b3e', '#3de0ff', '#fff6dc', '#8d7bff'];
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
    catch (e) { base = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/11-chosung-speed/'; }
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
  window.__chosung = {
    get state() { return S.state; },
    get left() { return Math.round(Math.max(0, S.left) / 100) / 10; },
    get score() { return S.score; },
    get combo() { return S.combo; },
    get bestCombo() { return S.bestCombo; },
    get bonus() { return S.bonus; },
    get fever() { return S.combo >= FEVER_AT; },
    get topic() { return S.q ? S.q.topic : null; },
    get cho() { return S.q ? S.q.cho : null; },
    get word() { return S.q ? S.q.word : null; },
    get answers() { return S.q ? S.q.answers.slice() : []; },
    get passes() { return S.passes; },
    get missed() { return S.missed.slice(); },
    get hintShown() { return S.hintShown; },
    get best() { return S.best; },
    get plays() { return S.plays; },
    get total() { return S.total; },
    get vs() { return S.vs; },
    get newBest() { return S.newBest; },
    get passedBest() { return S.passedBest; },
    get missAt() { return S.missAt; },
    get lit() { return renderTiles(); },
    get bgm() { return !!(Sfx && Sfx.isBgm && Sfx.isBgm()); },
    get muted() { return S.muted; },
    FEVER_AT: FEVER_AT,
    FEVER_BONUS: FEVER_BONUS,
    setSeed: function (n) { S.seed = n | 0; return S.seed; },
    /* start(skipCount): a round; skipCount jumps straight to play */
    start: function (skipCount) { startRound(skipCount !== false); return S.state; },
    /* type(text, enter): put text in the box as a keyboard would */
    type: function (text, enter) {
      input.value = text;
      judge(!!enter);
      return { state: S.state, score: S.score, value: input.value };
    },
    /* answer(): type the current word */
    answer: function () { return this.type(S.q ? S.q.word : ''); },
    pass: function () { pass(); return S.state; },
    tick: function (ms) {
      var left = Math.max(0, Number(ms) || 0);
      while (left > 0 && (S.state === 'count' || S.state === 'play')) {
        var d = Math.min(100, left);
        step(d);
        left -= d;
      }
      return S.state;
    },
    reset: function () {
      if (S.raf) { try { cancelAnimationFrame(S.raf); } catch (e) { /* none */ } S.raf = 0; }
      S.state = 'idle';
      S.q = null;
      ovStart.classList.remove('hidden');
      resultPanel.hidden = true;
      stage.classList.remove('is-over', 'is-play', 'is-hurry', 'is-count', 'is-fever', 'is-record', 'is-shake');
      countEl.hidden = true;
      clearFx();
      if (recordLive) recordLive.hidden = true;
      if (bonusVal) bonusVal.hidden = true;
      if (clockDelta) clockDelta.className = 'clock-delta';
      return true;
    }
  };

  /* ---------- boot ---------- */
  load();
  S.vs = readVs();
  renderHud();
  renderClock();
  if (I18N && I18N.onChange) {
    I18N.onChange(function () {
      renderHud();
      renderClock();
      if (S.q && S.state === 'play') renderQuestion();
      if (S.state === 'over') renderResult();
    });
  }
})();
