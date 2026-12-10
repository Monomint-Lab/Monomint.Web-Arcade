/* MonoMint · NO.03 5초 감각 챌린지 — Game Logic (v1.0.2)
   100% Vanilla JS, 0 dependencies, local storage only.
   Strictly adheres to DESIGN.md, LEGAL.md & QA.md standards. */
(function () {
  'use strict';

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

  var TIERS = [
    { name: 'PERFECT', label: '신의 감각', maxErr: 50, color: 'var(--mm-mint)', badge: '✦ PERFECT' },
    { name: 'GREAT', label: '초인적 감각', maxErr: 150, color: '#38f2c7', badge: 'GREAT' },
    { name: 'GOOD', label: '예리한 감각', maxErr: 300, color: '#6ee7b7', badge: 'GOOD' },
    { name: 'NORMAL', label: '보통의 감각', maxErr: 600, color: 'var(--mm-soft)', badge: 'NORMAL' },
    { name: 'MISS', label: '감각 이탈', maxErr: Infinity, color: 'var(--mm-coral)', badge: 'MISS' }
  ];

  // DOM Elements
  var stageEl = document.getElementById('stage');
  var timeDisplayEl = document.getElementById('timeDisplay');
  var blindBadgeEl = document.getElementById('blindBadge');
  var ringProgressEl = document.getElementById('ringProgress');
  var actionBtn = document.getElementById('actionBtn');
  var actionBtnTxt = document.getElementById('actionBtnTxt');
  var soundBtn = document.getElementById('soundBtn');
  var statsBtn = document.getElementById('statsBtn');
  var bestValEl = document.getElementById('bestVal');
  var modeLabelEl = document.getElementById('modeLabel');

  // Overlays & Sheets
  var startOverlay = document.getElementById('startOverlay');
  var startBtn = document.getElementById('startBtn');
  var dailyStartBtn = document.getElementById('dailyStartBtn');
  var dailyTargetText = document.getElementById('dailyTargetText');
  var resultOverlay = document.getElementById('resultOverlay');
  var resultTimeEl = document.getElementById('resultTime');
  var resultDiffEl = document.getElementById('resultDiff');
  var resultTierEl = document.getElementById('resultTier');
  var resultTierDescEl = document.getElementById('resultTierDesc');
  var resultTimelineMarker = document.getElementById('resultTimelineMarker');
  var newBestBadge = document.getElementById('newBestBadge');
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
  var stRecentChart = document.getElementById('stRecentChart');
  var optMute = document.getElementById('optMute');
  var optMotion = document.getElementById('optMotion');

  // Runtime State
  var S = {
    mode: 'normal', // 'normal' | 'daily'
    state: 'idle',  // 'idle' | 'running' | 'stopped'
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
    return '도전장: ' + (ms / 1000).toFixed(2) + '초(' + getTier(ms).name + ') 기록 깨기!';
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
      actionBtnTxt.textContent = '도전장에 도전';
      actionBtn.setAttribute('aria-label', '도전장 기록 깨기에 도전하기');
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

  function recordStats(errMs, tierName) {
    var stats = readJson(KEY_STATS) || { games: 0, tiers: {}, recent: [] };
    stats.games = (stats.games || 0) + 1;
    stats.tiers = stats.tiers || {};
    stats.tiers[tierName] = (stats.tiers[tierName] || 0) + 1;
    stats.recent = stats.recent || [];
    stats.recent.unshift(errMs);
    if (stats.recent.length > 7) stats.recent.length = 7;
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
      // 2.0s ~ : Blind Mode
      if (blindBadgeEl.hidden) {
        blindBadgeEl.hidden = false;
        if (Sfx) Sfx.blindNotice();
      }
      timeDisplayEl.textContent = '?.??s';
      // keep ring progress hidden/dormant or show faint blind pulse
      setRingProgress(2000 / TARGET_TIME_MS);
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
    if (S.animFrame) cancelAnimationFrame(S.animFrame);

    S.mode = isDaily ? 'daily' : 'normal';
    S.state = 'running';
    S.lastTickedSec = 0;
    S.todayTarget = getDailyTarget(dayKey(new Date()));

    // Hide overlays
    startOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    statsSheet.classList.add('hidden');

    modeLabelEl.textContent = S.mode === 'daily'
      ? '일일 챌린지 · 목표 ±' + S.todayTarget + 'ms'
      : '일반 모드 · 목표 5.000s';

    timeDisplayEl.textContent = '0.00s';
    blindBadgeEl.hidden = true;
    setRingProgress(0);
    if (challengeStrip) challengeStrip.classList.toggle('hidden', S.challenge === null);
    if (challengeResultEl) challengeResultEl.hidden = true;

    actionBtn.classList.add('is-running');
    actionBtnTxt.textContent = '멈춤 (STOP)';
    actionBtn.setAttribute('aria-label', '5초에 맞춰 멈추기');

    if (Sfx) Sfx.start();

    track('game_start', { app_id: '03-five-sec', mode: S.mode });

    S.startTime = performance.now();
    S.animFrame = requestAnimationFrame(tick);
  }

  function stopRun(forcedElapsed) {
    if (S.state !== 'running') return;
    if (S.animFrame) cancelAnimationFrame(S.animFrame);
    S.state = 'stopped';
    S.stopTime = performance.now();

    var elapsed = (forcedElapsed !== undefined) ? forcedElapsed : (S.stopTime - S.startTime);
    S.elapsed = elapsed;
    S.diffMs = Math.round(elapsed - TARGET_TIME_MS);
    S.errorMs = Math.abs(S.diffMs);
    S.tier = getTier(S.errorMs);

    var secFormatted = (elapsed / 1000).toFixed(3) + 's';
    timeDisplayEl.textContent = secFormatted;
    blindBadgeEl.hidden = true;
    setRingProgress(Math.min(1, elapsed / TARGET_TIME_MS));

    actionBtn.classList.remove('is-running');
    actionBtnTxt.textContent = '다시 하기';
    actionBtn.setAttribute('aria-label', '다시 도전하기');

    // Best Record check
    var prevBest = loadBest();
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

    recordStats(S.errorMs, S.tier.name);

    if (Sfx) {
      if (dailyCleared) {
        Sfx.dailyClear();
      } else {
        Sfx.stopResult(S.tier.name);
      }
    }

    track('game_over', {
      app_id: '03-five-sec',
      mode: S.mode,
      error_ms: S.errorMs,
      tier: S.tier.name,
      daily_clear: dailyCleared
    });

    showResult();
  }

  function showResult() {
    resultTimeEl.textContent = (S.elapsed / 1000).toFixed(3) + '초';

    var diffSign = S.diffMs > 0 ? '+' : (S.diffMs < 0 ? '-' : '±');
    var diffText = (S.diffMs === 0) ? '0ms 정확!' : (diffSign + Math.abs(S.diffMs) + 'ms ' + (S.diffMs < 0 ? '빠름' : '느림'));
    resultDiffEl.textContent = '오차 ' + diffText;
    resultDiffEl.style.color = S.tier.color;

    resultTierEl.textContent = S.tier.badge;
    resultTierEl.style.color = S.tier.color;
    resultTierDescEl.textContent = S.tier.label;

    // Timeline marker (range 4.0s ~ 6.0s, total 2.0s window)
    var markerPct = ((S.elapsed - 4000) / 2000) * 100;
    markerPct = Math.max(0, Math.min(100, markerPct));
    resultTimelineMarker.style.left = markerPct + '%';

    newBestBadge.hidden = !S.isNewBest;

    if (S.mode === 'daily') {
      dailyResultBadge.hidden = false;
      if (S.dailyCleared) {
        dailyResultBadge.textContent = '✓ 오늘의 챌린지 성공! (목표 ±' + S.todayTarget + 'ms)';
        dailyResultBadge.className = 'daily-badge daily-badge--success';
      } else {
        dailyResultBadge.textContent = '오늘의 챌린지 미달 (목표 ±' + S.todayTarget + 'ms)';
        dailyResultBadge.className = 'daily-badge daily-badge--fail';
      }
      modeSwitchBtn.textContent = '일반 모드로 플레이';
    } else {
      dailyResultBadge.hidden = true;
      var todayCleared = isDailyClearedToday();
      modeSwitchBtn.textContent = todayCleared
        ? '오늘의 챌린지 (✓ 클리어)'
        : '오늘의 챌린지 도전 (목표 ±' + S.todayTarget + 'ms)';
    }

    resultOverlay.classList.remove('hidden');

    if (challengeResultEl) {
      if (S.challenge !== null && S.challengeBeat !== null) {
        challengeResultEl.hidden = false;
        challengeResultEl.className = 'challenge-result ' + (S.challengeBeat ? 'is-win' : 'is-lose');
        challengeResultEl.textContent = S.challengeBeat
          ? '✓ 도전장 성공 — ' + (S.challenge / 1000).toFixed(2) + '초 기록을 깼습니다'
          : '도전장 기록 ' + (S.challenge / 1000).toFixed(2) + '초 · 내 오차 '
            + S.errorMs + 'ms (' + (S.errorMs - S.challenge) + 'ms 차이)';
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
      '5초 감각 챌린지 — ' + (S.elapsed / 1000).toFixed(3) + '초 (오차 ' + diffText + ')',
      '등급: ' + S.tier.badge + ' · ' + S.tier.label
    ];

    if (S.mode === 'daily') {
      lines.push(S.dailyCleared
        ? '✓ 오늘의 챌린지 클리어 (목표 ±' + S.todayTarget + 'ms)'
        : '오늘의 챌린지 도전 (목표 ±' + S.todayTarget + 'ms)');
    }

    if (S.challenge !== null && S.challengeBeat !== null) {
      lines.push(S.challengeBeat
        ? '✓ 도전장 성공 — ' + (S.challenge / 1000).toFixed(2) + '초 기록을 깼습니다'
        : '도전장 기록 ' + (S.challenge / 1000).toFixed(2) + '초에는 못 미쳤습니다');
    }

    var streak = getStreakCount();
    if (streak >= 2) {
      lines.push('연속 달성: ' + streak + '일');
    }

    lines.push('MonoMint · 오리지널 미니 아케이드');
    lines.push('내 기록 깨기 도전장 ↓');
    lines.push('https://monomint-lab.github.io/Monomint.Web-Arcade/apps/03-five-sec/?challenge='
      + S.errorMs + (S.mode === 'daily' ? '&mode=daily' : ''));

    var text = lines.join('\n');

    if (navigator.share) {
      navigator.share({ title: '5초 감각 챌린지', text: text }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        alert('결과가 클립보드에 복사되었습니다!');
      }).catch(function () {
        prompt('결과를 복사하세요:', text);
      });
    } else {
      prompt('결과를 복사하세요:', text);
    }

    track('share_result', { app_id: '03-five-sec', mode: S.mode });
  }

  // Open / Close Records Sheet
  function openStatsSheet() {
    var stats = readJson(KEY_STATS) || { games: 0, tiers: {}, recent: [] };
    var best = loadBest();
    var streak = getStreakCount();

    stTotalRuns.textContent = String(stats.games || 0) + '회';
    stBestErr.textContent = (best !== null ? (best === 0 ? '0ms' : '±' + best + 'ms') : '—');
    stStreak.textContent = streak + '일';

    // Render Recent 7 runs bar chart
    stRecentChart.innerHTML = '';
    var recent = stats.recent || [];
    if (recent.length === 0) {
      stRecentChart.innerHTML = '<p class="mm-cap mm-dim" style="text-align:center;width:100%;">아직 완료한 기록이 없습니다.</p>';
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
        barLabel.textContent = (i === 0 ? '최근' : (i + 1) + '전');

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
      if (S.state === 'running') {
        stopRun();
      } else if (S.state === 'stopped') {
        startRun(S.mode === 'daily');
      } else if (S.state === 'idle') {
        startRun(false);
      }
    }

    actionBtn.addEventListener('click', handleAction);

    // Keyboard controls: Space or Enter
    window.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'A' || e.target.tagName === 'INPUT') {
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleAction();
      } else if (e.key === 'm' || e.key === 'M') {
        if (Sfx) {
          var m = Sfx.toggleMuted();
          updateSoundBtn(m);
        }
      }
    });

    // Sound toggle
    function updateSoundBtn(isMuted) {
      if (!soundBtn) return;
      soundBtn.setAttribute('aria-pressed', isMuted ? 'false' : 'true');
      soundBtn.setAttribute('aria-label', isMuted ? '소리 켜기' : '소리 끄기');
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
  }

  // Boot
  function boot() {
    loadA11y();
    updateBestUI();

    var todayKey = dayKey(new Date());
    S.todayTarget = getDailyTarget(todayKey);
    if (dailyTargetText) {
      dailyTargetText.textContent = '오늘의 목표: 오차 ±' + S.todayTarget + 'ms 이내';
    }

    if (Sfx) {
      var muted = Sfx.isMuted();
      if (soundBtn) {
        soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
        soundBtn.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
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
    return {
      version: '1.0.2',
      mode: S.mode,
      state: S.state,
      elapsed: S.elapsed,
      errorMs: S.errorMs,
      diffMs: S.diffMs,
      tier: S.tier ? S.tier.name : null,
      dailyTarget: S.todayTarget,
      isDailyCleared: isDailyClearedToday(),
      streak: getStreakCount(),
      best: loadBest(),
      challenge: S.challenge,
      challengeBeat: S.challengeBeat
    };
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
