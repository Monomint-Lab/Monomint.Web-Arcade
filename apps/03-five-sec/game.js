/* MonoMint · NO.03 5초 감각 챌린지 — Game Logic (v1.4.0)
   100% Vanilla JS, 0 dependencies, local storage only.
   Strictly adheres to DESIGN.md, LEGAL.md & QA.md standards.

   v1.4.0 — 디자인 고도화 · 오프닝 · BGM (측정·규칙·점수·저장 키는 v1.3.0 그대로):
   · 크로노그래프 문자판: 타이머 링 안쪽에 눈금 60칸(5칸마다 굵게)을 그리고 5.000초 자리에
     금빛 표식을 두었습니다(시각 전용, 측정에는 손대지 않음).
   · 오프닝(opening.js)이 걷힐 때 fivesec:opening-closed를 받아 reason==='start'면 한 판 시작.
   · 판이 시작되면 절제된 긴장감 BGM(Sfx.bgmStart)이 돌고 멈출 때 멈춥니다(Sfx.bgmStop).
     0.000초 EXACT면 Sfx.exact, MISS(오차)면 Sfx.errorCue로 방향을 들려줍니다.

   v1.3.0 — feel & tension polish:
   · 정지 임팩트: PERFECT/GREAT/GOOD마다 황금·민트 파동, 스파크, 화면 플래시,
     미세 흔들림(동작 줄이기에서는 생략), 판정 큐(등급 + FAST!/SLOW!).
   · 연속 오차 콤보/FEVER: GOOD 이상 3판 연속 → FEVER(황금 링·배지·팡파르).
   · 2.0초 블라인드 가림막 연출 + 4.0초 이후 심박 맥동(숫자·힌트 없음).
   · 결과 화면 정리: 쓰이지 않던 빈 줄 7개와 고정 막대 제거, 평균·최고·이전 판
     비교만 남김. NEW BEST 배지가 늘 보이던 hidden 버그 수정.
   · Web Audio 합성음(카운트다운·심박·FEVER·신기록) — 음소거 localStorage 유지. */
(function () {
  'use strict';

  /* KO/EN: every dynamic string below goes through the shared switch
     (../../assets/i18n.js). If that file is missing, the Korean dictionary in
     i18n.js still answers, and the markup keeps its own Korean. */
  var I18N = window.MonoMintI18n || null;
  function t(key, vars) {
    if (I18N) return I18N.t(key, vars);
    /* the shared switch failed to load: answer from the local dictionary, and
       still fill {vars} so no raw template reaches the screen */
    var d = window.MM_I18N && window.MM_I18N.ko;
    var str = (d && d[key]) || '';
    if (vars) {
      str = String(str).replace(/\{(\w+)\}/g, function (m, k) {
        return (vars[k] === undefined || vars[k] === null) ? m : String(vars[k]);
      });
    }
    return str;
  }

  var Sfx = window.FiveSecAudio;
  var KEY_BEST = 'fivesec.best';
  var KEY_STATS = 'fivesec.stats';
  var KEY_DAILY = 'fivesec.daily';
  var KEY_STREAK = 'fivesec.streak';
  var KEY_A11Y = 'fivesec.a11y';

  var DAILY_TARGETS = [80, 100, 120, 150]; // ms targets

  var TARGET_TIME_MS = 5000;
  var BLIND_TIME_MS = 2000;
  var MAX_TIMEOUT_MS = 9000;
  var BLIND_FADE_MS = 260;   // how long the visible number takes to fade out
  var COUNT_STEP = 620;      // 3 → 2 → 1 → START!, then the clock starts

  var FEVER_COMBO = 3;             // GOOD 이상 3판 연속 -> FEVER
  var GOOD_MAX_ERR = 300;          // GOOD 이상 = 오차 300ms 이하
  var HEARTBEAT_START_MS = 4000;   // 4.00초부터 심박 맥동
  var HEARTBEAT_STEP_MS = 500;     // 0.5초 간격 (lub-dub)
  var IMPACT_DELAY = { PERFECT: 380, GREAT: 280, GOOD: 190, NORMAL: 120, MISS: 180 };
  var FX_SPARKS = { PERFECT: 18, GREAT: 12, GOOD: 6, NORMAL: 0, MISS: 0 };
  var GOLD = '#ffd76a';

  var TIERS = [
    { name: 'PERFECT', maxErr: 50, color: '#ffd76a', badge: '✦ PERFECT' },
    { name: 'GREAT', maxErr: 150, color: '#38f2c7', badge: 'GREAT' },
    { name: 'GOOD', maxErr: 300, color: '#6ee7b7', badge: 'GOOD' },
    { name: 'NORMAL', maxErr: 600, color: 'var(--mm-soft)', badge: 'NORMAL' },
    { name: 'MISS', maxErr: Infinity, color: 'var(--mm-coral)', badge: 'MISS' }
  ];
  function tierLabel(tier) { return t('tier.' + tier.name.toLowerCase()); }

  // DOM Elements
  var stageEl = document.getElementById('stage');
  var appEl = document.getElementById('app');
  var timeDisplayEl = document.getElementById('timeDisplay');
  var blindBadgeEl = document.getElementById('blindBadge');
  var ringProgressEl = document.getElementById('ringProgress');
  var timerWrapEl = document.getElementById('timerWrap');
  var stopCueEl = document.getElementById('stopCue');
  var sparkLayerEl = document.getElementById('sparkLayer');
  var screenFlashEl = document.getElementById('screenFlash');
  var comboChipEl = document.getElementById('comboChip');
  var comboChipTxtEl = document.getElementById('comboChipTxt');
  var actionBtn = document.getElementById('actionBtn');
  var actionBtnTxt = document.getElementById('actionBtnTxt');
  var soundBtn = document.getElementById('soundBtn');
  var statsBtn = document.getElementById('statsBtn');
  var bestValEl = document.getElementById('bestVal');
  var modeLabelEl = document.getElementById('modeLabel');
  var countDownEl = document.getElementById('countDown');
  var countDownNumEl = document.getElementById('countDownNum');

  // Overlays & Sheets
  var startOverlay = document.getElementById('startOverlay');
  var startBtn = document.getElementById('startBtn');
  var dailyStartBtn = document.getElementById('dailyStartBtn');
  var dailyTargetText = document.getElementById('dailyTargetText');
  var resultOverlay = document.getElementById('resultOverlay');
  var resultTimeEl = document.getElementById('resultTime');
  var resultDiffEl = document.getElementById('resultDiff');
  var resultCueEl = document.getElementById('resultCue');
  var resultCueWordEl = document.getElementById('resultCueWord');
  var resultCueSubEl = document.getElementById('resultCueSub');
  var resultTierEl = document.getElementById('resultTier');
  var resultTierDescEl = document.getElementById('resultTierDesc');
  var resultComboEl = document.getElementById('resultCombo');
  var resultTimelineMarker = document.getElementById('resultTimelineMarker');
  var resultBestDiffEl = document.getElementById('resultBestDiff');
  var resultPrevDiffEl = document.getElementById('resultPrevDiff');
  var newBestBadge = document.getElementById('newBestBadge');
  var feverBadge = document.getElementById('feverBadge');
  var dailyResultBadge = document.getElementById('dailyResultBadge');
  var retryBtn = document.getElementById('retryBtn');
  var modeSwitchBtn = document.getElementById('modeSwitchBtn');
  var shareBtn = document.getElementById('shareBtn');
  var statsSheet = document.getElementById('statsSheet');
  var closeStatsBtn = document.getElementById('closeStatsBtn');

  // Challenge link (?challenge=<기록 오차 ms>)
  var challengeCard = document.getElementById('challengeCard');
  var challengeCardTxt = document.getElementById('challengeCardTxt');
  var challengeStartBtn = document.getElementById('challengeStartBtn');
  var challengeStrip = document.getElementById('challengeStrip');
  var challengeResultEl = document.getElementById('challengeResult');

  // Stats Sheet elements
  var stTotalRuns = document.getElementById('stTotalRuns');
  var stBestErr = document.getElementById('stBestErr');
  var stStreak = document.getElementById('stStreak');
  var stMaxCombo = document.getElementById('stMaxCombo');
  var stRecentChart = document.getElementById('stRecentChart');
  var optMute = document.getElementById('optMute');
  var optMotion = document.getElementById('optMotion');

  // Runtime State
  var S = {
    mode: 'normal', // 'normal' | 'daily'
    state: 'idle',  // 'idle' | 'countdown' | 'running' | 'stopped'
    startTime: 0,
    stopTime: 0,
    elapsed: 0,
    errorMs: 0,
    diffMs: 0,
    tier: null,
    isNewBest: false,
    dailyCleared: false,
    challenge: null,      // 상대가 보낸 기록(오차 ms) — 내 저장값과 무관
    challengeBeat: null,  // 이번 판이 그 기록을 깼는지
    todayTarget: 100,
    animFrame: null,
    lastTickedSec: 0,
    blindAt: false,
    cdTimers: [],
    // v1.3.0
    combo: 0,
    fever: false,
    prevCombo: 0,
    prevErr: null,
    prevBest: null,
    heartAt: false,
    lastBeat: -1,
    overlayPending: false,
    overlayTimer: null,
    a11y: {
      reduceMotion: false
    }
  };

  // Utilities
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function readJson(k) {
    try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; }
  }
  function writeJson(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  }
  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function getDailyTarget(dKey) {
    return DAILY_TARGETS[hashSeed(dKey) % DAILY_TARGETS.length];
  }

  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', name, params);
      }
    } catch (_) {}
  }

  function getTier(errMs) {
    for (var i = 0; i < TIERS.length; i++) {
      if (errMs <= TIERS[i].maxErr) return TIERS[i];
    }
    return TIERS[TIERS.length - 1];
  }

  /* ---- 도전장 (?challenge=<오차 ms>) ------------------------------------
     결과 화면의 공유 링크가 보낸 사람의 기록(오차 ms)을 들고 옵니다. 이
     값은 이번 판의 목표로만 쓰고 localStorage(fivesec.best 등)에는 절대
     쓰지 않으므로, 링크를 연 사람의 기존 최고 기록은 그대로 남습니다. */
  function readChallengeFromUrl() {
    try {
      var raw = new URLSearchParams(window.location.search).get('challenge');
      if (raw === null || !/^\d{1,4}$/.test(raw)) return null;
      var ms = parseInt(raw, 10);
      if (!isFinite(ms) || ms > MAX_TIMEOUT_MS) return null;
      return ms;
    } catch (_) {
      return null;
    }
  }

  function challengeText(ms) {
    return t('challenge', { sec: (ms / 1000).toFixed(2), tier: getTier(ms).name });
  }

  function applyChallenge(ms) {
    S.challenge = ms;
    if (ms === null) return;
    var txt = challengeText(ms);
    if (challengeCardTxt) challengeCardTxt.textContent = txt;
    if (challengeStrip) challengeStrip.textContent = txt;
    if (challengeCard) challengeCard.classList.remove('hidden');
    // 도전장 카드가 소개 문장 자리를 대신합니다(작은 화면에서 시작 패널이
    // 안으로 스크롤되지 않도록 확보한 44px 높이입니다).
    var taglineEl = document.getElementById('tagline');
    if (taglineEl) taglineEl.classList.add('hidden');
    // "바로 도전"과 하는 일이 같은 기본 시작 버튼은 감춥니다.
    if (startBtn) startBtn.classList.add('hidden');
    if (S.state === 'idle') {
      actionBtnTxt.textContent = t('action.challenge');
      actionBtn.setAttribute('aria-label', t('a11y.challengeGo'));
    }
    track('challenge_open', { app_id: '03-five-sec', record_ms: ms });
  }

  // Load Preferences & Storage
  function loadA11y() {
    var saved = readJson(KEY_A11Y);
    if (saved && typeof saved === 'object') {
      S.a11y.reduceMotion = !!saved.reduceMotion;
    } else {
      try {
        S.a11y.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch (_) {
        S.a11y.reduceMotion = false;
      }
    }
    applyA11y();
  }

  function applyA11y() {
    document.documentElement.classList.toggle('reduce-motion', S.a11y.reduceMotion);
    if (optMotion) optMotion.checked = S.a11y.reduceMotion;
  }

  function saveA11y() {
    writeJson(KEY_A11Y, S.a11y);
    applyA11y();
  }

  function loadBest() {
    var b = parseInt(localStorage.getItem(KEY_BEST), 10);
    return isFinite(b) && b >= 0 ? b : null;
  }

  function saveBest(val) {
    localStorage.setItem(KEY_BEST, String(val));
    updateBestUI();
  }

  function updateBestUI() {
    var b = loadBest();
    if (bestValEl) {
      bestValEl.textContent = (b !== null ? (b === 0 ? '0ms' : '±' + b + 'ms') : '—');
    }
  }

  /* stats object is read defensively: older saves had no combo fields. */
  function readStats() {
    var st = readJson(KEY_STATS) || {};
    if (typeof st.games !== 'number') st.games = 0;
    if (!st.tiers || typeof st.tiers !== 'object') st.tiers = {};
    if (!Array.isArray(st.recent)) st.recent = [];
    if (typeof st.combo !== 'number') st.combo = 0;
    if (typeof st.maxCombo !== 'number') st.maxCombo = 0;
    return st;
  }

  /* Average error of the last five runs (value only — label lives in markup). */
  function updateAvgDiff() {
    var el = document.getElementById('resultAvgDiff');
    if (!el) { return; }
    var recent = readStats().recent.slice(0, 5);
    if (!recent.length) { el.textContent = '—'; return; }
    var sum = 0;
    for (var i = 0; i < recent.length; i++) { sum += recent[i] || 0; }
    el.textContent = Math.round(sum / recent.length) + 'ms';
  }

  /* HUD combo chip: ×2 from two GOOD-or-better runs in a row, 🔥×3 in FEVER. */
  function updateComboUI() {
    var stats = readStats();
    var combo = stats.combo || 0;
    var fever = combo >= FEVER_COMBO;
    if (comboChipEl) {
      comboChipEl.hidden = combo < 2;
      comboChipEl.classList.toggle('is-fever', fever);
      var aria = fever ? t('hud.feverAria', { n: combo }) : t('hud.comboAria', { n: combo });
      comboChipEl.setAttribute('aria-label', aria);
      comboChipEl.title = aria;
    }
    if (comboChipTxtEl) {
      comboChipTxtEl.textContent = fever
        ? t('hud.feverShort', { n: combo })
        : t('hud.comboShort', { n: combo });
    }
  }

  function isDailyClearedToday() {
    var today = dayKey(new Date());
    var recs = readJson(KEY_DAILY);
    if (Array.isArray(recs)) {
      for (var i = 0; i < recs.length; i++) {
        if (recs[i] && recs[i].date === today && recs[i].clear) return true;
      }
      return false;
    }
    return !!(recs && recs.date === today && recs.clear);
  }

  function recordDaily(clear, errMs, tierName) {
    var today = dayKey(new Date());
    var recs = readJson(KEY_DAILY) || [];
    if (!Array.isArray(recs)) recs = [];
    var existingIdx = -1;
    for (var i = 0; i < recs.length; i++) {
      if (recs[i] && recs[i].date === today) { existingIdx = i; break; }
    }
    var entry = {
      date: today,
      clear: !!clear,
      errorMs: errMs,
      tier: tierName
    };
    if (existingIdx >= 0) {
      if (clear && !recs[existingIdx].clear) {
        recs[existingIdx] = entry;
      } else if (errMs < recs[existingIdx].errorMs) {
        recs[existingIdx] = entry;
      }
    } else {
      recs.unshift(entry);
    }
    if (recs.length > 28) recs.length = 28;
    writeJson(KEY_DAILY, recs);

    if (clear) {
      updateStreak();
    }
  }

  function updateStreak() {
    var today = dayKey(new Date());
    var yest = new Date();
    yest.setDate(yest.getDate() - 1);
    var yestKey = dayKey(yest);

    var st = readJson(KEY_STREAK) || { count: 0, last: '' };
    if (st.last === today) {
      return; // already updated today
    }
    if (st.last === yestKey) {
      st.count = (st.count || 0) + 1;
    } else {
      st.count = 1;
    }
    st.last = today;
    writeJson(KEY_STREAK, st);
  }

  function getStreakCount() {
    var st = readJson(KEY_STREAK);
    if (!st || !st.count) return 0;
    var today = dayKey(new Date());
    var yest = new Date();
    yest.setDate(yest.getDate() - 1);
    var yestKey = dayKey(yest);
    if (st.last === today || st.last === yestKey) return st.count;
    return 0;
  }

  function recordStats(errMs, tierName, combo) {
    var stats = readStats();
    stats.games += 1;
    stats.tiers[tierName] = (stats.tiers[tierName] || 0) + 1;
    stats.recent.unshift(errMs);
    if (stats.recent.length > 7) stats.recent.length = 7;
    stats.combo = combo;
    if (combo > stats.maxCombo) stats.maxCombo = combo;
    writeJson(KEY_STATS, stats);
  }

  // Ring progress (Circumference calculation)
  // SVG circle radius 140 -> C = 2 * PI * 140 = 879.64
  var CIRCUMFERENCE = 879.64;

  function setRingProgress(ratio) {
    if (!ringProgressEl) return;
    var offset = CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, ratio)));
    ringProgressEl.style.strokeDashoffset = offset;
  }

  /* ---- v1.3.0 stage effects ------------------------------------------- */
  var lateTimers = [];
  function later(fn, ms) {
    var id = setTimeout(function () {
      var i = lateTimers.indexOf(id);
      if (i >= 0) lateTimers.splice(i, 1);
      fn();
    }, ms);
    lateTimers.push(id);
    return id;
  }
  function clearLater() {
    for (var i = 0; i < lateTimers.length; i++) { clearTimeout(lateTimers[i]); }
    lateTimers = [];
  }

  function resetStageFx() {
    if (timerWrapEl) {
      timerWrapEl.classList.remove('fx-perfect', 'fx-great', 'fx-good', 'fx-normal', 'fx-miss',
        'is-heartbeat', 'is-blind', 'is-fever');
    }
    if (stopCueEl) { stopCueEl.hidden = true; stopCueEl.className = 'stop-cue'; stopCueEl.textContent = ''; }
    if (sparkLayerEl) sparkLayerEl.innerHTML = '';
    if (screenFlashEl) screenFlashEl.className = 'screen-flash';
    if (appEl) appEl.classList.remove('is-shaking');
  }

  function spawnSparks(tierName) {
    if (!sparkLayerEl) return;
    sparkLayerEl.innerHTML = '';
    var n = FX_SPARKS[tierName] || 0;
    if (!n || S.a11y.reduceMotion) return;
    for (var i = 0; i < n; i++) {
      var sp = document.createElement('span');
      sp.className = 'spark';
      var ang = (Math.PI * 2 * i) / n + (i % 2 ? 0.16 : -0.12);
      var dist = 74 + ((i * 37) % 48);
      sp.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(1) + 'px');
      sp.style.animationDelay = ((i % 3) * 0.02).toFixed(2) + 's';
      sparkLayerEl.appendChild(sp);
    }
  }

  /* ---- v1.4.0 — 크로노그래프 문자판 눈금 60칸(시각 전용, 측정과 무관) ----
     .timer-svg가 rotate(-90deg)라서 12시 방향(φ=0)은 회전 전 좌표의 오른쪽(160+r, 160)입니다. */
  function buildDialTicks() {
    var box = document.getElementById('dialTicks');
    if (!box || box.childNodes.length) return;
    var ns = 'http://www.w3.org/2000/svg';
    for (var i = 0; i < 60; i++) {
      var a = (i * 6) * Math.PI / 180;
      var major = (i % 5 === 0);
      var r1 = major ? 121 : 127;
      var r2 = 134;
      var ln = document.createElementNS(ns, 'line');
      ln.setAttribute('x1', (160 + r1 * Math.cos(a)).toFixed(2));
      ln.setAttribute('y1', (160 + r1 * Math.sin(a)).toFixed(2));
      ln.setAttribute('x2', (160 + r2 * Math.cos(a)).toFixed(2));
      ln.setAttribute('y2', (160 + r2 * Math.sin(a)).toFixed(2));
      ln.setAttribute('class', major ? 'dial-tick dial-tick--major' : 'dial-tick');
      box.appendChild(ln);
    }
  }

  function applyStopImpact() {
    var name = S.tier.name.toLowerCase();
    if (timerWrapEl) {
      timerWrapEl.classList.remove('fx-perfect', 'fx-great', 'fx-good', 'fx-normal', 'fx-miss',
        'is-heartbeat', 'is-blind', 'is-fever');
      timerWrapEl.classList.add('fx-' + name);
    }
    if (screenFlashEl) {
      screenFlashEl.className = 'screen-flash';
      void screenFlashEl.offsetWidth;
      screenFlashEl.className = 'screen-flash show fx-' + name;
    }
    if (appEl && !S.a11y.reduceMotion &&
        (S.tier.name === 'PERFECT' || S.tier.name === 'GREAT' || S.tier.name === 'MISS')) {
      appEl.classList.remove('is-shaking', 'fx-perfect');
      void appEl.offsetWidth;
      appEl.classList.add('is-shaking');
      if (S.tier.name === 'PERFECT') appEl.classList.add('fx-perfect');
      later(function () { appEl.classList.remove('is-shaking', 'fx-perfect'); }, 460);
    }
    spawnSparks(S.tier.name);
    if (stopCueEl) {
      var dirKey = S.diffMs < 0 ? 'cue.fast' : (S.diffMs > 0 ? 'cue.slow' : 'cue.exact');
      var label = S.tier.badge + (S.diffMs === 0 ? '' : ' · ' + t(dirKey));
      stopCueEl.textContent = S.fever ? '🔥 ' + label : label;
      stopCueEl.className = 'stop-cue fx-' + name;
      stopCueEl.hidden = false;
      void stopCueEl.offsetWidth;
      stopCueEl.classList.add('is-show');
    }
  }

  // Animation Loop
  function tick() {
    if (S.state !== 'running') return;
    var now = performance.now();
    var elapsed = now - S.startTime;

    if (elapsed <= BLIND_TIME_MS) {
      // 0 ~ 2.0s: Visible countdown
      var sec = (elapsed / 1000).toFixed(2);
      timeDisplayEl.textContent = sec + 's';
      blindBadgeEl.hidden = true;
      setRingProgress(elapsed / TARGET_TIME_MS);

      var intSec = Math.floor(elapsed / 1000);
      if (intSec > S.lastTickedSec && intSec >= 1) {
        S.lastTickedSec = intSec;
        if (Sfx) Sfx.tick(intSec);
      }
    } else {
      // 2.0s ~ : Blind Mode. The last visible number fades out (260ms) before
      // the mask appears, so "the numbers disappear" is something the player
      // sees happen rather than a jump they have to explain to themselves.
      if (!S.blindAt) {
        S.blindAt = true;
        blindBadgeEl.hidden = false;
        timeDisplayEl.classList.add('is-fading');
        if (timerWrapEl) timerWrapEl.classList.add('is-blind');
        if (Sfx) Sfx.blindNotice();
        setTimeout(function () {
          if (S.state !== 'running') return;
          timeDisplayEl.classList.remove('is-fading');
          timeDisplayEl.textContent = '?.??s';
        }, BLIND_FADE_MS);
      }
      if (!timeDisplayEl.classList.contains('is-fading')) {
        timeDisplayEl.textContent = '?.??s';
      }
      // keep ring progress hidden/dormant or show faint blind pulse
      setRingProgress(2000 / TARGET_TIME_MS);

      // 4.00s ~ : heartbeat pulse. No numbers and no hint — only the ring beats
      // (the sound repeats the same 0.5s rhythm).
      if (elapsed >= HEARTBEAT_START_MS) {
        if (!S.heartAt) {
          S.heartAt = true;
          if (timerWrapEl) {
            timerWrapEl.classList.remove('is-blind');
            timerWrapEl.classList.add('is-heartbeat');
          }
        }
        var beat = Math.floor((elapsed - HEARTBEAT_START_MS) / HEARTBEAT_STEP_MS);
        if (beat > S.lastBeat) {
          S.lastBeat = beat;
          if (Sfx) Sfx.heartbeat(beat);
        }
      }
    }

    if (elapsed >= MAX_TIMEOUT_MS) {
      // Auto timeout
      stopRun(MAX_TIMEOUT_MS);
      return;
    }

    S.animFrame = requestAnimationFrame(tick);
  }

  // Start & Stop Run
  function startRun(isDaily) {
    if (Sfx) Sfx.unlock();
    if (Sfx) Sfx.bgmStart();
    if (S.animFrame) cancelAnimationFrame(S.animFrame);
    clearLater();
    if (S.overlayTimer) { clearTimeout(S.overlayTimer); S.overlayTimer = null; }
    S.overlayPending = false;
    resetStageFx();

    S.mode = isDaily ? 'daily' : 'normal';
    S.lastTickedSec = 0;
    S.todayTarget = getDailyTarget(dayKey(new Date()));
    S.blindAt = false;
    S.heartAt = false;
    S.lastBeat = -1;

    // Hide overlays
    startOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    statsSheet.classList.add('hidden');

    modeLabelEl.textContent = S.mode === 'daily'
      ? t('mode.daily', { ms: S.todayTarget })
      : t('mode.normal');

    timeDisplayEl.textContent = '0.00s';
    timeDisplayEl.classList.remove('is-fading');
    blindBadgeEl.hidden = true;
    setRingProgress(0);
    if (challengeStrip) challengeStrip.classList.toggle('hidden', S.challenge === null);
    if (challengeResultEl) challengeResultEl.hidden = true;

    actionBtn.classList.remove('is-running');
    actionBtnTxt.textContent = t('action.countdown');
    actionBtn.setAttribute('aria-label', t('a11y.countdown'));

    track('game_start', { app_id: '03-five-sec', mode: S.mode });

    beginCountdown();
  }

  /* 3 → 2 → 1 → START! until the clock actually starts. Without it a tap on
     시작하기 began timing on the same frame, so the first half second was gone
     before the player had even moved a finger off the button. A tap during the
     countdown is ignored on purpose: it is short, and letting it start or stop
     the clock would bring the same surprise back. */
  function beginCountdown() {
    clearCountdown();
    S.state = 'countdown';
    if (!countDownEl || !countDownNumEl) { beginRun(); return; }

    var steps = ['3', '2', '1', t('countdown.start')];
    countDownEl.classList.remove('hidden');
    actionBtn.classList.add('is-counting');
    if (stageEl) { stageEl.classList.add('is-counting'); }
    for (var i = 0; i < steps.length; i++) {
      (function (idx) {
        S.cdTimers.push(setTimeout(function () {
          countDownNumEl.textContent = steps[idx];
          countDownNumEl.classList.toggle('is-go', idx === steps.length - 1);
          countDownEl.classList.remove('is-pop');
          void countDownEl.offsetWidth;
          countDownEl.classList.add('is-pop');
          if (Sfx) Sfx.countdown(idx, steps.length);
        }, COUNT_STEP * idx));
      })(i);
    }
    S.cdTimers.push(setTimeout(function () {
      clearCountdown();
      beginRun();
    }, COUNT_STEP * steps.length));
  }

  function clearCountdown() {
    for (var i = 0; i < S.cdTimers.length; i++) { clearTimeout(S.cdTimers[i]); }
    S.cdTimers = [];
    if (countDownEl) { countDownEl.classList.add('hidden'); }
    if (stageEl) { stageEl.classList.remove('is-counting'); }
  }

  function beginRun() {
    S.state = 'running';
    stageEl.classList.remove('is-counting');
    actionBtn.classList.remove('is-counting');
    actionBtn.classList.add('is-running');
    actionBtnTxt.textContent = t('action.stop');
    actionBtn.setAttribute('aria-label', t('a11y.actionStop'));
    if (Sfx) Sfx.start();
    // 직전 3판 연속 GOOD 이상(FEVER)이면 이번 판 링은 황금빛으로 시작합니다.
    if (timerWrapEl) {
      timerWrapEl.classList.toggle('is-fever', (readStats().combo || 0) >= FEVER_COMBO);
    }
    S.startTime = performance.now();
    S.animFrame = requestAnimationFrame(tick);
  }

  function stopRun(forcedElapsed) {
    if (S.state !== 'running') return;
    if (Sfx) Sfx.bgmStop();
    if (S.animFrame) cancelAnimationFrame(S.animFrame);
    clearCountdown();
    actionBtn.classList.remove('is-counting');
    S.state = 'stopped';
    S.stopTime = performance.now();

    var elapsed = (forcedElapsed !== undefined) ? forcedElapsed : (S.stopTime - S.startTime);
    S.elapsed = elapsed;
    S.diffMs = Math.round(elapsed - TARGET_TIME_MS);
    S.errorMs = Math.abs(S.diffMs);
    S.tier = getTier(S.errorMs);

    var secFormatted = (elapsed / 1000).toFixed(3) + 's';
    timeDisplayEl.classList.remove('is-fading');
    timeDisplayEl.textContent = secFormatted;
    blindBadgeEl.hidden = true;
    setRingProgress(Math.min(1, elapsed / TARGET_TIME_MS));

    actionBtn.classList.remove('is-running');
    actionBtnTxt.textContent = t('action.retry');
    actionBtn.setAttribute('aria-label', t('a11y.actionRetry'));

    // Snapshot of what came before this run (for combo / comparison lines).
    var statsBefore = readStats();
    S.prevErr = statsBefore.recent.length ? statsBefore.recent[0] : null;
    S.prevCombo = statsBefore.combo || 0;
    var prevBest = loadBest();
    S.prevBest = prevBest;

    // v1.3.0 — GOOD 이상 3판 연속이면 FEVER. 그 밖의 판은 콤보 초기화.
    var isHit = S.errorMs <= GOOD_MAX_ERR;
    S.combo = isHit ? S.prevCombo + 1 : 0;
    S.fever = isHit && S.combo >= FEVER_COMBO;

    // Best Record check
    var isNewBest = false;
    if (prevBest === null || S.errorMs < prevBest) {
      isNewBest = true;
      saveBest(S.errorMs);
    }
    S.isNewBest = isNewBest;

    // Daily Mode check
    var dailyCleared = false;
    if (S.mode === 'daily') {
      if (S.errorMs <= S.todayTarget) {
        dailyCleared = true;
        recordDaily(true, S.errorMs, S.tier.name);
      } else {
        recordDaily(false, S.errorMs, S.tier.name);
      }
    }
    S.dailyCleared = dailyCleared;

    // 도전장 판정: 상대 기록보다 오차가 작아야 "깼다"(동점은 미달).
    if (S.challenge !== null) {
      S.challengeBeat = S.errorMs < S.challenge;
      track('challenge_result', {
        app_id: '03-five-sec',
        record_ms: S.challenge,
        error_ms: S.errorMs,
        beat: S.challengeBeat
      });
    } else {
      S.challengeBeat = null;
    }

    recordStats(S.errorMs, S.tier.name, S.combo);

    if (Sfx) {
      if (dailyCleared) {
        Sfx.dailyClear();
      } else {
        Sfx.stopResult(S.tier.name);
      }
      // v1.4.0 — 정확(0ms)/오차(MISS) 큐를 등급음 위에 얹습니다
      if (S.diffMs === 0) {
        Sfx.exact();
      } else if (S.errorMs > GOOD_MAX_ERR) {
        Sfx.errorCue(S.diffMs);
      }
      if (S.fever) {
        later(function () { if (Sfx) Sfx.fever(); }, 300);
      }
      if (isNewBest) {
        later(function () { if (Sfx) Sfx.newBest(); }, S.fever ? 640 : 340);
      }
    }

    track('game_over', {
      app_id: '03-five-sec',
      mode: S.mode,
      error_ms: S.errorMs,
      tier: S.tier.name,
      daily_clear: dailyCleared,
      combo: S.combo,
      fever: S.fever
    });

    updateComboUI();
    applyStopImpact();

    // The stage impact gets a short beat to land before the result panel
    // covers it. Reduced motion skips the wait entirely.
    S.overlayPending = true;
    var delay = S.a11y.reduceMotion ? 0 : (IMPACT_DELAY[S.tier.name] || 150);
    if (S.overlayTimer) clearTimeout(S.overlayTimer);
    S.overlayTimer = setTimeout(function () {
      S.overlayTimer = null;
      S.overlayPending = false;
      if (S.state === 'stopped') showResult();
    }, delay);
  }

  function showResult() {
    resultTimeEl.textContent = t('result.time', { sec: (S.elapsed / 1000).toFixed(3) });

    var diffSign = S.diffMs > 0 ? '+' : (S.diffMs < 0 ? '-' : '±');
    resultDiffEl.textContent = S.diffMs === 0
      ? t('result.diffZero')
      : t('result.diff', {
          sign: diffSign,
          ms: Math.abs(S.diffMs),
          dir: S.diffMs < 0 ? t('result.fast') : t('result.slow')
        });
    resultDiffEl.style.color = S.fever ? GOLD : S.tier.color;

    // v1.3.0 — FAST! / SLOW! / EXACT! cue
    if (resultCueEl) {
      var isFast = S.diffMs < 0;
      var isSlow = S.diffMs > 0;
      if (resultCueWordEl) {
        resultCueWordEl.textContent = isFast ? t('cue.fast') : (isSlow ? t('cue.slow') : t('cue.exact'));
      }
      if (resultCueSubEl) {
        resultCueSubEl.textContent = isFast
          ? t('cue.subFast', { sec: (Math.abs(S.diffMs) / 1000).toFixed(3) })
          : (isSlow
            ? t('cue.subSlow', { sec: (Math.abs(S.diffMs) / 1000).toFixed(3) })
            : t('cue.subExact'));
      }
      resultCueEl.className = 'result-cue ' + (isFast ? 'is-fast' : (isSlow ? 'is-slow' : 'is-exact'));
      resultCueEl.style.color = S.fever ? GOLD : S.tier.color;
    }

    resultTierEl.textContent = S.tier.badge;
    resultTierEl.style.color = S.fever ? GOLD : S.tier.color;
    resultTierDescEl.textContent = tierLabel(S.tier);
    updateAvgDiff();

    // Best comparison
    if (resultBestDiffEl) {
      if (S.isNewBest) {
        resultBestDiffEl.textContent = t('result.bestNew', {
          best: S.errorMs,
          prev: S.prevBest === null ? t('result.firstRun') : '±' + S.prevBest + 'ms'
        });
        resultBestDiffEl.classList.add('is-best');
      } else {
        resultBestDiffEl.textContent = t('result.bestGap', {
          best: S.prevBest,
          gap: S.errorMs - S.prevBest
        });
        resultBestDiffEl.classList.remove('is-best');
      }
    }
    // Previous run comparison
    if (resultPrevDiffEl) {
      if (S.prevErr === null) resultPrevDiffEl.textContent = t('result.prevFirst');
      else if (S.errorMs === S.prevErr) resultPrevDiffEl.textContent = t('result.prevSame');
      else if (S.errorMs < S.prevErr) resultPrevDiffEl.textContent = t('result.prevBetter', { ms: S.prevErr - S.errorMs });
      else resultPrevDiffEl.textContent = t('result.prevWorse', { ms: S.errorMs - S.prevErr });
    }

    // Combo / FEVER
    if (feverBadge) {
      feverBadge.hidden = !S.fever;
      feverBadge.textContent = t('result.feverBadge', { n: S.combo });
    }
    if (resultComboEl) {
      resultComboEl.className = 'result-combo' + (S.fever ? ' is-fever' : '');
      if (S.fever) {
        resultComboEl.textContent = t('result.comboFever', { n: S.combo });
      } else if (S.combo >= 1) {
        resultComboEl.textContent = t('result.combo', { n: S.combo, left: FEVER_COMBO - S.combo });
      } else {
        resultComboEl.textContent = t('result.comboBroken');
      }
    }

    // Timeline marker (range 4.0s ~ 6.0s, total 2.0s window)
    var rawPct = ((S.elapsed - 4000) / 2000) * 100;
    var clamped = rawPct < 0 || rawPct > 100;
    var markerPct = Math.max(0, Math.min(100, rawPct));
    resultTimelineMarker.style.left = markerPct + '%';
    resultTimelineMarker.style.boxShadow = '0 0 0 2px ' + (S.fever ? GOLD : S.tier.color);
    resultTimelineMarker.classList.toggle('is-clamped', clamped);

    newBestBadge.hidden = !S.isNewBest;

    if (S.mode === 'daily') {
      dailyResultBadge.hidden = false;
      if (S.dailyCleared) {
        dailyResultBadge.textContent = t('result.dailyClear', { ms: S.todayTarget });
        dailyResultBadge.className = 'daily-badge daily-badge--success';
      } else {
        dailyResultBadge.textContent = t('result.dailyMiss', { ms: S.todayTarget });
        dailyResultBadge.className = 'daily-badge daily-badge--fail';
      }
      modeSwitchBtn.textContent = t('result.switchNormal');
    } else {
      dailyResultBadge.hidden = true;
      var todayCleared = isDailyClearedToday();
      modeSwitchBtn.textContent = todayCleared
        ? t('result.switchDailyClear')
        : t('result.switchDaily', { ms: S.todayTarget });
    }

    resultOverlay.classList.toggle('is-fever', S.fever);
    resultOverlay.classList.remove('hidden');

    if (challengeResultEl) {
      if (S.challenge !== null && S.challengeBeat !== null) {
        challengeResultEl.hidden = false;
        challengeResultEl.className = 'challenge-result ' + (S.challengeBeat ? 'is-win' : 'is-lose');
        challengeResultEl.textContent = S.challengeBeat
          ? t('result.challengeWin', { sec: (S.challenge / 1000).toFixed(2) })
          : t('result.challengeLose', {
              sec: (S.challenge / 1000).toFixed(2),
              ms: S.errorMs,
              gap: S.errorMs - S.challenge
            });
      } else {
        challengeResultEl.hidden = true;
      }
    }
  }

  // Share Result
  function shareResult() {
    var diffSign = S.diffMs > 0 ? '+' : (S.diffMs < 0 ? '-' : '±');
    var diffText = (S.diffMs === 0) ? '0ms' : (diffSign + Math.abs(S.diffMs) + 'ms');
    var lines = [
      t('share.line1', { sec: (S.elapsed / 1000).toFixed(3), diff: diffText }),
      t('share.tier', { badge: S.tier.badge, label: tierLabel(S.tier) })
    ];

    if (S.mode === 'daily') {
      lines.push(S.dailyCleared
        ? t('share.dailyClear', { ms: S.todayTarget })
        : t('share.dailyMiss', { ms: S.todayTarget }));
    }

    if (S.challenge !== null && S.challengeBeat !== null) {
      lines.push(S.challengeBeat
        ? t('share.challengeWin', { sec: (S.challenge / 1000).toFixed(2) })
        : t('share.challengeLose', { sec: (S.challenge / 1000).toFixed(2) }));
    }

    var streak = getStreakCount();
    if (streak >= 2) {
      lines.push(t('share.streak', { n: streak }));
    }

    if (S.fever) {
      lines.push('🔥 FEVER ×' + S.combo);
    }

    lines.push(t('share.sign'));
    lines.push(t('share.cta'));
    lines.push('https://monomint-lab.github.io/Monomint.Web-Arcade/apps/03-five-sec/?challenge='
      + S.errorMs + (S.mode === 'daily' ? '&mode=daily' : ''));

    var text = lines.join('\n');

    if (navigator.share) {
      navigator.share({ title: t('share.title'), text: text }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        alert(t('share.copied'));
      }).catch(function () {
        prompt(t('share.copyPrompt'), text);
      });
    } else {
      prompt(t('share.copyPrompt'), text);
    }

    track('share_result', { app_id: '03-five-sec', mode: S.mode });
  }

  // Open / Close Records Sheet
  function openStatsSheet() {
    var stats = readStats();
    var best = loadBest();
    var streak = getStreakCount();

    stTotalRuns.textContent = t('stats.runs', { n: stats.games || 0 });
    stBestErr.textContent = (best !== null ? (best === 0 ? '0ms' : '±' + best + 'ms') : '—');
    stStreak.textContent = t('stats.days', { n: streak });
    if (stMaxCombo) stMaxCombo.textContent = t('stats.times', { n: stats.maxCombo || 0 });

    // Render Recent 7 runs bar chart
    stRecentChart.innerHTML = '';
    var recent = stats.recent || [];
    if (recent.length === 0) {
      stRecentChart.innerHTML = '<p class="mm-cap mm-dim" style="text-align:center;width:100%;">'
        + t('stats.noRecent') + '</p>';
    } else {
      var maxRecent = Math.max.apply(null, recent.concat([300]));
      for (var i = recent.length - 1; i >= 0; i--) {
        var err = recent[i];
        var barWrap = document.createElement('div');
        barWrap.className = 'chart-bar-wrap';

        var barVal = document.createElement('span');
        barVal.className = 'chart-bar-val';
        barVal.textContent = err + 'ms';

        var bar = document.createElement('div');
        bar.className = 'chart-bar';
        var pct = Math.max(10, Math.min(100, (err / maxRecent) * 100));
        bar.style.height = pct + '%';
        if (err <= 50) bar.classList.add('bar--perfect');
        else if (err <= 150) bar.classList.add('bar--great');
        else if (err > 600) bar.classList.add('bar--miss');

        var barLabel = document.createElement('span');
        barLabel.className = 'chart-bar-label';
        barLabel.textContent = (i === 0 ? t('stats.recentNow') : t('stats.recentAgo', { n: i + 1 }));

        barWrap.appendChild(barVal);
        barWrap.appendChild(bar);
        barWrap.appendChild(barLabel);
        stRecentChart.appendChild(barWrap);
      }
    }

    if (optMute && Sfx) optMute.checked = Sfx.isMuted();
    if (optMotion) optMotion.checked = S.a11y.reduceMotion;

    statsSheet.classList.remove('hidden');
  }

  function closeStatsSheet() {
    statsSheet.classList.add('hidden');
  }

  // Event Listeners Setup
  function initEvents() {
    // Action button & Stage tap
    function handleAction() {
      if (S.overlayPending) return;   // the stop impact is still landing
      if (window.FiveSecOpening && window.FiveSecOpening.isOpen()) return;  // 오프닝이 떠 있으면 판을 건드리지 않습니다
      if (S.state === 'running') {
        stopRun();
      } else if (S.state === 'countdown') {
        return;   // the countdown is short — a tap must not start or cut it
      } else if (S.state === 'stopped') {
        startRun(S.mode === 'daily');
      } else if (S.state === 'idle') {
        startRun(false);
      }
    }

    actionBtn.addEventListener('click', handleAction);

    // Keyboard controls: Space or Enter
    window.addEventListener('keydown', function (e) {
      // Escape closes the records sheet even while a checkbox inside has focus.
      if (e.key === 'Escape' && !statsSheet.classList.contains('hidden')) {
        closeStatsSheet();
        return;
      }
      var tag = e.target && e.target.tagName;
      if ((e.key === 'm' || e.key === 'M') && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        if (Sfx) {
          var m = Sfx.toggleMuted();
          updateSoundBtn(m);
          if (optMute) optMute.checked = m;
        }
        return;
      }
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') {
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleAction();
      }
    });

    // Sound toggle
    function updateSoundBtn(isMuted) {
      if (!soundBtn) return;
      soundBtn.setAttribute('aria-pressed', isMuted ? 'false' : 'true');
      soundBtn.setAttribute('aria-label', isMuted ? t('a11y.soundOn') : t('a11y.soundOff'));
      soundBtn.classList.toggle('is-muted', isMuted);
    }

    soundBtn.addEventListener('click', function () {
      if (Sfx) {
        var m = Sfx.toggleMuted();
        updateSoundBtn(m);
        if (optMute) optMute.checked = m;
      }
    });

    if (optMute) {
      optMute.addEventListener('change', function () {
        if (Sfx) {
          var m = Sfx.setMuted(optMute.checked);
          updateSoundBtn(m);
        }
      });
    }

    if (optMotion) {
      optMotion.addEventListener('change', function () {
        S.a11y.reduceMotion = optMotion.checked;
        saveA11y();
      });
    }

    // Stats button & sheet
    statsBtn.addEventListener('click', openStatsSheet);
    closeStatsBtn.addEventListener('click', closeStatsSheet);

    // "기록 지우는 방법" fine link opens the records sheet (it used to only
    // change the URL hash and do nothing).
    var fineLinks = document.querySelectorAll('.fine-link');
    for (var fi = 0; fi < fineLinks.length; fi++) {
      fineLinks[fi].addEventListener('click', function (e) {
        e.preventDefault();
        openStatsSheet();
      });
    }

    // Overlay buttons
    startBtn.addEventListener('click', function () {
      startRun(false);
    });

    dailyStartBtn.addEventListener('click', function () {
      startRun(true);
    });

    retryBtn.addEventListener('click', function () {
      startRun(S.mode === 'daily');
    });

    modeSwitchBtn.addEventListener('click', function () {
      startRun(S.mode !== 'daily');
    });

    shareBtn.addEventListener('click', shareResult);

    // 도전장 카드의 한 번 짜리 도전 버튼 (일반 모드 1판)
    if (challengeStartBtn) {
      challengeStartBtn.addEventListener('click', function () {
        startRun(false);
      });
    }

    // v1.4.0 — 오프닝이 걷힌 뒤: 「시작하기」로 닫혔으면 바로 한 판, 아니면 시작 버튼으로 초점
    document.addEventListener('fivesec:opening-closed', function (e) {
      var d = e && e.detail;
      if (d && d.reason === 'start') {
        startRun(false);
      } else if (startBtn && !startOverlay.classList.contains('hidden')) {
        try { startBtn.focus({ preventScroll: true }); } catch (_) {}
      }
    });
  }

  /* A language switch re-paints only what is on screen: the start dock, a
     running run's label, or the result panel of a finished one. */
  function relabel() {
    updateBestUI();
    updateAvgDiff();
    updateComboUI();
    if (Sfx && soundBtn) {
      soundBtn.setAttribute('aria-label', Sfx.isMuted() ? t('a11y.soundOn') : t('a11y.soundOff'));
    }
    if (S.challenge !== null) { applyChallenge(S.challenge); }
    if (S.state === 'idle') {
      if (S.challenge === null) {
        actionBtnTxt.textContent = t('action.start');
        actionBtn.setAttribute('aria-label', t('a11y.actionStart'));
      }
      modeLabelEl.textContent = t('mode.normal');
      if (dailyTargetText) { dailyTargetText.textContent = t('dailyTarget', { ms: S.todayTarget }); }
    } else if (S.state === 'countdown') {
      actionBtnTxt.textContent = t('action.countdown');
      actionBtn.setAttribute('aria-label', t('a11y.countdown'));
    } else if (S.state === 'running') {
      actionBtnTxt.textContent = t('action.stop');
      actionBtn.setAttribute('aria-label', t('a11y.actionStop'));
      modeLabelEl.textContent = S.mode === 'daily'
        ? t('mode.daily', { ms: S.todayTarget })
        : t('mode.normal');
    } else if (S.state === 'stopped') {
      actionBtnTxt.textContent = t('action.retry');
      actionBtn.setAttribute('aria-label', t('a11y.actionRetry'));
      if (!S.overlayPending) { showResult(); }
    }
    if (!statsSheet.classList.contains('hidden')) { openStatsSheet(); }
  }

  // Boot
  function boot() {
    buildDialTicks();
    loadA11y();
    updateBestUI();
    updateAvgDiff();
    updateComboUI();
    if (I18N) { I18N.onChange(relabel); }

    var todayKey = dayKey(new Date());
    S.todayTarget = getDailyTarget(todayKey);
    if (dailyTargetText) {
      dailyTargetText.textContent = t('dailyTarget', { ms: S.todayTarget });
    }

    if (Sfx) {
      var muted = Sfx.isMuted();
      if (soundBtn) {
        soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
        soundBtn.setAttribute('aria-label', muted ? t('a11y.soundOn') : t('a11y.soundOff'));
        soundBtn.classList.toggle('is-muted', muted);
      }
    }

    initEvents();

    // 도전장 링크(?challenge=NN)로 들어왔으면 시작 화면에 배너를 올립니다.
    applyChallenge(readChallengeFromUrl());

    // Check query params (?mode=daily)
    var isDailyMode = false;
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'daily') {
        isDailyMode = true;
      }
    } catch (_) {}

    if (isDailyMode) {
      startRun(true);
    }
  }

  // Expose snapshot for QA
  window.fivesecSnapshot = function () {
    var st = readStats();
    return {
      version: '1.4.1',
      mode: S.mode,
      state: S.state,
      countdown: countDownNumEl ? countDownNumEl.textContent : null,
      blindAt: S.blindAt,
      countdownVisible: !!countDownEl && !countDownEl.classList.contains('hidden'),
      elapsed: S.elapsed,
      errorMs: S.errorMs,
      diffMs: S.diffMs,
      tier: S.tier ? S.tier.name : null,
      dailyTarget: S.todayTarget,
      isDailyCleared: isDailyClearedToday(),
      streak: getStreakCount(),
      best: loadBest(),
      challenge: S.challenge,
      challengeBeat: S.challengeBeat,
      combo: st.combo || 0,
      maxCombo: st.maxCombo || 0,
      fever: !!S.fever,
      heartAt: !!S.heartAt
    };
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
