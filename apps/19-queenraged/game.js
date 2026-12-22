/* MonoMint · NO.19 킹받는 퀸 (Queenraged) — game.js v1.1.0
   로더·데일리 선택·칸 규칙·실수·힌트 단계기·결과·공유·adGate 연결 (1221-72 §1).
   튜토리얼·규칙 창·구역색·효과음은 ui.js, 규칙·힌트 계산은 engine.js, 판 그리기는 assets/mm-grid.js, 기록·공유는 assets/mm-kit.js,
   광고 보상 훅은 assets/mm-adgate.js(공급자가 없으면 광고 버튼은 숨김)가 맡습니다. */
(function () {
  'use strict';

  var APP = '19-queenraged';
  var PACK_V = 'queens-pack-1.0.0';
  var VER = '1.1.0';
  var BASE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/19-queenraged/';
  var E = window.QueenEngine, Kit = window.MMKit, Gate = window.MMAdGate, Grid = window.MMGrid, UI = window.QueenUI;
  var I18N = window.MonoMintI18n || null;
  var DAY_MS = 86400000;

  function t(key, vars) {
    var s;
    if (I18N) { s = I18N.t(key, vars); }
    else {
      var d = window.MM_I18N && window.MM_I18N.ko;
      s = (d && d[key] != null) ? d[key] : key;
    }
    if (vars) {
      s = String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? m : String(vars[k]); });
    }
    return s;
  }
  function lang() { return I18N ? I18N.lang : 'ko'; }
  function $(id) { return document.getElementById(id); }
  function track(name, params) {
    try { if (typeof window.gtag === 'function') { window.gtag('event', name, params); } } catch (e) { /* 무시 */ }
  }

  var log = Kit.log(APP, { lowerIsBetter: true, tz: 'KST' });

  var S = {
    pack: null, loadError: false, puzzle: null, mode: null, grid: null, over: false,
    elapsed: 0, lastTick: 0, running: false, timer: 0,
    mistakes: 0, hints: 0, reveals: 0, hintRows: {}, ctx: null, now: Date.now(),
    countdown: 0, level: 'daily', stash: null, cleared: null, newBest: false
  };

  /* ---------- 날짜·판 고르기 ---------- */

  function dayLabel(key) {
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(key || '');
    if (!m) { return ''; }
    if (lang() === 'en') {
      return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[1] - 1] + ' ' + (+m[2]);
    }
    return (+m[1]) + '월 ' + (+m[2]) + '일';
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
  }
  function fmtLeft(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 3600) + ':' + ('0' + Math.floor((s % 3600) / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2);
  }

  function loadPack() {
    return fetch('puzzles.json?v=' + VER, { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) { return { error: true }; }
      return res.json().then(function (d) {
        if (!d || d.version !== PACK_V || d.v !== 1 || !Array.isArray(d.puzzles) || !Array.isArray(d.daily)) { return { error: true }; }
        var byId = {};
        d.puzzles.forEach(function (p) { byId[p.id] = p; });
        var byDate = {}, dailyIds = {};
        d.daily.forEach(function (x) { byDate[x.date] = byId[x.id]; dailyIds[x.id] = true; });
        var practice = d.puzzles.filter(function (p) { return !dailyIds[p.id]; });
        return { byId: byId, byDate: byDate, practice: practice };
      });
    }).catch(function () { return { error: true }; });
  }

  /* 난이도별 연습 판: 데일리에 없는 판만 크기로 나눈다. 순서는 이 기기에서만 이어 간다 */
  var LEVELS = { easy: [5], normal: [6], hard: [7, 8] };
  function levelOf(size) { return size <= 5 ? 'easy' : size === 6 ? 'normal' : 'hard'; }
  function store(name, val) {
    var k = 'mm.kit.' + APP + '.' + name;
    try {
      if (val === undefined) { return JSON.parse(window.localStorage.getItem(k) || 'null'); }
      window.localStorage.setItem(k, JSON.stringify(val));
    } catch (e) { /* 저장을 못 해도 화면은 계속 */ }
    return null;
  }
  function nextPractice(pack, level) {
    var list = pack.practice.filter(function (p) { return LEVELS[level].indexOf(p.size) >= 0; });
    var at = store('lv'), i;
    if (!at || typeof at !== 'object') { at = {}; }
    i = at[level] > 0 ? Math.floor(at[level]) % list.length : 0;
    at[level] = i + 1;
    store('lv', at);
    return list[i];
  }

  /* 내 최고 시간: 오늘 판(d)과 난이도 판(p)을 따로, 크기마다 하나씩 */
  function bestKey() { return (S.mode === 'daily' ? 'd' : 'p') + S.puzzle.size; }
  function getBest() { var b = store('best'), v = b && b[bestKey()]; return typeof v === 'number' && isFinite(v) ? v : null; }
  function saveBest(time) {
    var b = store('best'), old = getBest();
    if (old !== null && old <= time) { return false; }
    if (!b || typeof b !== 'object') { b = {}; }
    b[bestKey()] = time; store('best', b);
    return old !== null;
  }

  /* 표 1-4의 순서: 먼저 맞는 줄 */
  function pickBoard(pack, now, params) {
    var today = Kit.dayKeyKST(now), yest = Kit.dayKeyKST(now - DAY_MS);
    var d = params.get('d');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today) {
      if (d === yest && pack.byDate[d]) { return { mode: 'yesterday', puzzle: pack.byDate[d] }; }
      return { mode: 'past' };
    }
    /* 난이도 판 공유 주소(?b=). 데일리에 쓰는 판은 미리 보이지 않게 연습 판만 연다 */
    var shared = pack.practice.filter(function (p) { return p.id === params.get('b'); })[0];
    if (shared) { return { mode: 'shared', puzzle: shared }; }
    if (!pack.byDate[today]) { return { mode: 'out', puzzle: nextPractice(pack, 'normal') }; }
    if (log.daily(now).done) { return { mode: 'done', puzzle: pack.byDate[today] }; }
    return { mode: 'daily', puzzle: pack.byDate[today] };
  }

  /* ---------- 타이머 ---------- */

  function tick() {
    if (!S.running) { return; }
    var n = Date.now();
    S.elapsed += n - S.lastTick; S.lastTick = n;
    $('timeVal').textContent = fmtTime(S.elapsed / 1000);
  }
  function startTimer() {
    if (S.running || S.over) { return; }
    S.running = true; S.lastTick = Date.now();
    S.timer = window.setInterval(tick, 250);
  }
  function pauseTimer() {
    if (!S.running) { return; }
    tick(); S.running = false; window.clearInterval(S.timer);
  }
  function resumeTimer() { if (S.started && !S.over && !S.running) { S.running = true; S.lastTick = Date.now(); S.timer = window.setInterval(tick, 250); } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { pauseTimer(); } else { resumeTimer(); }
  });

  /* ---------- 화면 갱신 ---------- */

  function streakText() {
    if (S.mode === 'yesterday') { return t('stat.yesterday'); }
    if (S.mode === 'practice') { return ''; }
    var si = log.streakInfo(S.now);
    if (si.state === 'alive') { return t('stat.streak', { n: si.count }); }
    if (si.state === 'atRisk') { return t('stat.streakNext', { n: si.count, m: si.count + 1 }); }
    return '';
  }
  function renderStat() {
    $('dateVal').textContent = dayLabel(Kit.dayKeyKST(S.now));
    var st = streakText();
    $('streakVal').textContent = st;
    $('streakWrap').style.display = st ? '' : 'none';
    $('missVal').textContent = t('stat.mistakes', { n: S.mistakes });
    $('timeVal').textContent = fmtTime(S.elapsed / 1000);
    var best = S.puzzle ? getBest() : null;
    $('bestVal').hidden = best === null;
    $('bestVal').textContent = best === null ? '' : t('stat.best', { time: fmtTime(best) });
    renderCrowns(); renderHook(); renderLevels();
  }
  function renderCrowns() {
    if (!S.puzzle || !S.grid || S.grid.size !== S.puzzle.size) { return; }
    var n = S.puzzle.size, a = E.crownCount(stateGrid());
    $('crownVal').textContent = a + '/' + n;
    $('crownVal').setAttribute('aria-label', t('stat.crowns', { a: a, n: n }));
  }
  /* 도발 한 줄: 크기마다 목표 시간이 다르다 */
  function renderHook() {
    if (!S.puzzle) { return; }
    var n = S.puzzle.size, sec = { 5: 30, 6: 60, 7: 120, 8: 180 }[n] || 180;
    $('hook').textContent = t(S.mode === 'daily' ? 'tagline.daily' : 'tagline.level',
      { n: n, s: sec < 60 ? t('goal.sec', { n: sec }) : t('goal.min', { n: sec / 60 }) });
  }
  function renderLevels() {
    Array.prototype.forEach.call($('levels').children, function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lv') === S.level ? 'true' : 'false');
    });
  }

  function showBanner(msg, btnLabel, btnFn, ad) {
    $('banner').hidden = false;
    $('bannerMsg').textContent = msg;
    var b = $('bannerBtn');
    b.hidden = !btnLabel; b.textContent = btnLabel || '';
    b.onclick = btnFn || null;
    var a = $('bannerAd');
    if (ad) { a.hidden = false; a.textContent = ad.label; a.onclick = ad.fn; } else { a.hidden = true; a.onclick = null; }
  }
  function hideBanner() { $('banner').hidden = true; }

  function goToday() {
    var u = new URL(window.location.href);
    u.searchParams.delete('d'); u.searchParams.delete('b');
    /* 새로 불러오지 않는다: 맡아 둔 오늘 판이 사라지지 않게 주소만 고치고 다시 고른다 */
    try { window.history.replaceState(null, '', u.toString()); } catch (e) { window.location.href = u.toString(); return; }
    S.level = 'daily'; route();
  }

  function setPlayVisible(on) {
    $('stage').hidden = !on; $('tools').hidden = !on; $('statline').hidden = false;
    $('hook').hidden = !on && $('result').hidden;
  }

  /* ---------- 판 시작 ---------- */

  function stateGrid() {
    var n = S.puzzle.size, out = [], r, c;
    for (r = 0; r < n; r++) { out.push([]); for (c = 0; c < n; c++) { out[r].push(S.grid.get(r, c)); } }
    return out;
  }

  function buildGrid(snap) {
    if (S.grid) { S.grid.destroy(); }
    S.grid = Grid.create($('board'), {
      rows: S.puzzle.size, cols: S.puzzle.size, regions: S.puzzle.regions,
      cycle: ['empty', 'mark', 'place'], drag: 'mark', label: t('a11y.board'),
      onChange: onCellChange
    });
    S.grid.size = S.puzzle.size;
    UI.dressBoard(S.grid, S.puzzle.regions);
    if (snap) { S.grid.restore(snap); refreshFlags(); }
  }

  /* 첫 칸을 누르기 전 안내. 아직 한 판도 안 끝낸 사람에게는 자리가 정해진 칸을 짚어 준다 */
  function firstGuide() {
    var one = !store('best') && log.plays() === 0 ? UI.singles(S.puzzle.regions) : [];
    one.forEach(function (p) { S.grid.cellEl(p[0], p[1]).classList.add('q-pulse'); });
    $('hintLine').textContent = t(one.length ? 'first.pulse' : 'first.tap');
  }
  function endGuide() {
    Array.prototype.forEach.call(document.querySelectorAll('#board .q-pulse'), function (el) { el.classList.remove('q-pulse'); });
  }

  /* 하던 오늘 판을 두고 난이도 판을 보러 갈 때: 판·시간·실수·힌트를 그대로 맡아 둔다 */
  function stashDaily() {
    if (S.mode !== 'daily' || S.over || !S.started) { return; }
    pauseTimer();
    S.stash = {
      id: S.puzzle.id, snap: S.grid.snapshot(), elapsed: S.elapsed, mistakes: S.mistakes, hints: S.hints,
      reveals: S.reveals, hintRows: S.hintRows, cleared: S.cleared
    };
  }
  function unstash() {
    var k = S.stash;
    S.stash = null;
    if (!k || S.mode !== 'daily' || k.id !== S.puzzle.id) { return; }
    S.elapsed = k.elapsed; S.mistakes = k.mistakes; S.hints = k.hints; S.reveals = k.reveals; S.hintRows = k.hintRows; S.cleared = k.cleared;
    S.started = true;
    clearHint(); endGuide();
    S.grid.restore(k.snap); refreshFlags();
    resumeTimer(); renderStat(); renderTools();
  }
  function goLevel(lv) {
    if (!S.pack || (lv === S.level && !S.over)) { return; }
    stashDaily();
    if (lv === 'daily') {
      goToday(); return;
    }
    practiceNow(lv);
  }

  function startPuzzle(p, mode) {
    S.puzzle = p; S.mode = mode; S.over = false; S.started = false;
    S.elapsed = 0; S.mistakes = 0; S.hints = 0; S.reveals = 0; S.hintRows = {}; S.ctx = null; S.cleared = null; S.newBest = false;
    if (mode === 'daily') { S.level = 'daily'; }
    window.clearInterval(S.timer); S.running = false;
    window.clearInterval(S.countdown);
    Gate.resetRound(APP);
    $('result').hidden = true;
    setPlayVisible(true);
    $('hintLine').textContent = ''; $('hintLine').classList.remove('on');
    buildGrid(null); firstGuide();
    S.now = Date.now();
    renderStat(); renderTools();
    maybeTour();
    track('game_start', { app: APP, mode: mode, size: p.size });
  }

  /* ---------- 칸이 바뀔 때 ---------- */

  function refreshFlags() {
    S.grid.clearFlags('conflict');
    S.grid.flag(E.conflicts(S.puzzle.regions, stateGrid()), 'conflict');
  }

  function onCellChange(r, c, from, to, how) {
    if (how !== 'hint') { clearHint(); }
    if (S.over) { return; }
    endGuide();
    if ((how === 'tap' || how === 'drag') && !S.started) { S.started = true; startTimer(); }
    var why = null;
    if (to === 'place' && how === 'tap') {
      why = UI.clashReason(S.puzzle.regions, stateGrid(), r, c);
      if (why) { S.mistakes += 1; renderStat(); say(t('why.' + why), true); }
    }
    if (how === 'tap') {
      UI.play(why ? 'bad' : to === 'place' ? 'crown' : 'mark');
      if (to === 'place' && navigator.vibrate) { try { navigator.vibrate(why ? [20, 40, 20] : 12); } catch (e) { /* 무시 */ } }
    }
    renderCrowns();
    refreshFlags();
    renderTools();
    if (E.solved(S.puzzle.regions, stateGrid())) { finish(); }
  }

  /* ---------- 힌트 (무료 1번, 그다음 광고 보상 · 판당 최대 3) ---------- */

  function clearHint() {
    S.ctx = null;
    if (S.grid) { S.grid.clearFlags('hint'); }
    var hl = $('hintLine'); hl.textContent = ''; hl.classList.remove('on', 'warn');
  }
  function say(msg, warn) { var hl = $('hintLine'); hl.textContent = msg; hl.classList.toggle('warn', !!warn); hl.classList.toggle('on', !warn); }

  function reasonText(h) {
    if (h.type === 'fix') { return t(h.why === 'wrongCrown' ? 'hint.wrongCrown' : 'hint.wrongMark'); }
    var s = h.step;
    if (s.rule === 'R1') { return t('hint.r1.' + (s.kind === 'g' ? 'g' : s.kind)); }
    return t(s.rule === 'R2' ? 'hint.r2' : 'hint.r3');
  }

  function revealStage(stage) {
    var h = S.ctx.h, cells, i;
    S.hints += 1; S.reveals += 1;
    S.grid.clearFlags('hint');
    if (stage === 1) {
      cells = h.type === 'fix' ? h.cells : h.step.group;
      S.grid.flag(cells, 'hint');
      say(t(h.type === 'fix' ? 'hint.whereCell' : 'hint.where'));
    } else if (stage === 2) {
      cells = h.type === 'fix' ? h.cells : h.step.cells;
      S.grid.flag(cells, 'hint');
      say(reasonText(h));
      cells.forEach(function (p) { S.hintRows[p[0]] = true; });
    } else {
      cells = h.type === 'fix' ? h.cells : h.step.cells;
      cells.forEach(function (p) { S.hintRows[p[0]] = true; });
      var act = h.type === 'fix' ? (h.why === 'wrongCrown' ? 'empty' : 'place') : (h.step.act === 'place' ? 'place' : 'mark');
      S.ctx = null;
      for (i = 0; i < cells.length; i++) { S.grid.set(cells[i][0], cells[i][1], act, 'hint'); }
      S.grid.clearFlags('hint');
      say(t('hint.applied'));
      return;
    }
    S.ctx.stage = stage;
  }

  function onHint() {
    if (S.over || !S.grid) { return; }
    if (!S.started) { S.started = true; startTimer(); }
    if (!S.ctx) {
      var h = E.hint(S.puzzle.regions, stateGrid(), S.puzzle.solution);
      if (!h) { say(t('hint.empty')); return; }
      S.ctx = { h: h, stage: 0 };
    }
    var stage = S.ctx.stage + 1;
    if (S.reveals === 0) { revealStage(stage); renderTools(); return; }
    if (!Gate.available(APP, 'hint', 3)) { say(t('hint.cappedMsg')); renderTools(); return; }
    pauseTimer();
    Gate.offer({
      app: APP, placement: 'hint', limit: 3,
      give: { ko: t('ad.hintGive'), en: t('ad.hintGive') },
      onReward: function () { revealStage(stage); renderTools(); }
    }).then(function () { resumeTimer(); renderTools(); });
  }

  function isBlank() { return stateGrid().every(function (row) { return row.every(function (x) { return x === 'empty'; }); }); }
  /* 모두 지우기도 되돌릴 수 있다: 지우기 직전 판을 들고 있다가, 그 뒤에 둔 수를 다 되돌리면 다음 되돌리기로 복구 */
  function clearAll() {
    if (!S.grid || S.over || isBlank()) { return; }
    var before = { snap: S.grid.snapshot(), prev: S.cleared };
    S.grid.clear(); clearHint(); S.cleared = before;
    renderCrowns(); renderTools();
  }
  function undoOne() {
    if (!S.grid || S.over) { return; }
    if (S.grid.canUndo()) { S.grid.undo(); }
    else if (S.cleared) { var k = S.cleared; S.cleared = k.prev; clearHint(); S.grid.restore(k.snap); refreshFlags(); renderCrowns(); }
    renderTools();
  }

  function renderTools() {
    var undo = $('undoBtn'), hint = $('hintBtn'), label = $('hintLabel');
    undo.disabled = S.over || !S.grid || !(S.grid.canUndo() || S.cleared);
    $('clearBtn').disabled = S.over || !S.grid || isBlank();
    var canAd = Gate.available(APP, 'hint', 3);
    if (S.reveals === 0) { label.textContent = t('hint.free'); hint.disabled = S.over; }
    else if (S.ctx && S.ctx.stage > 0 && S.ctx.stage < 3 && canAd) { label.textContent = t('hint.ad'); hint.disabled = S.over; }
    else if (canAd) { label.textContent = t('hint.ad'); hint.disabled = S.over; }
    else { label.textContent = t('hint.capped'); hint.disabled = true; }
    var m = $('mistakeAd'), row = $('adrow');
    var showM = !S.over && S.mistakes >= 1 && Gate.available(APP, 'mistake_undo', 1);
    m.hidden = !showM; row.hidden = !showM;
  }

  function onMistakeAd() {
    pauseTimer();
    Gate.offer({
      app: APP, placement: 'mistake_undo', limit: 1,
      give: { ko: t('ad.mistakeGive'), en: t('ad.mistakeGive') },
      onReward: function () { S.mistakes = Math.max(0, S.mistakes - 1); renderStat(); }
    }).then(function () { resumeTimer(); renderTools(); });
  }

  /* ---------- 끝났을 때 ---------- */

  /* 구역 색 그대로의 이모지 판. 왕관 자리는 넣지 않고, 힌트가 짚은 줄 끝에만 💡 */
  var EMOJI = ['🟥', '🟧', '🟩', '🟦', '🟪', '⬜', '🟫', '🟨'];
  function emojiGrid() {
    return S.puzzle.regions.map(function (row, r) {
      return row.split('').map(function (ch) { return EMOJI[(ch.charCodeAt(0) - 65) % 8]; }).join('') + (S.hintRows[r] ? '💡' : '');
    }).join('\n');
  }
  function shareParts() {
    var daily = S.mode === 'daily';
    var n = S.puzzle.size, date = Kit.dayKeyKST(S.now), time = Math.round(S.elapsed / 1000), lv = t('lv.' + levelOf(n));
    var streak = log.streakInfo(S.now).count;
    var url = BASE_URL + (daily ? '?d=' + date : '?b=' + S.puzzle.id);
    var head = t('share.head', { date: daily ? date : lv, n: n });
    var stat = t(daily ? 'share.stat' : 'share.statLv', { time: fmtTime(time), hints: S.hints, mistakes: S.mistakes, streak: streak });
    var dare = t(daily ? 'share.dare' : 'share.dareLv', { time: fmtTime(time), lv: lv });
    return {
      id: APP, app: t('share.app'), title: t('share.imgTitle', { date: daily ? date : lv, n: n }), big: fmtTime(time), size: 'og',
      lines: [t('share.imgLine1', { hints: S.hints, mistakes: S.mistakes }), daily ? t('share.imgLine2', { streak: streak }) : ''],
      shareText: dare + '\n' + head + '\n' + stat + '\n' + emojiGrid() + '\n' + url, url: url
    };
  }

  /* 저장된 오늘 결과를 화면 상태로 — 끝낸 직후와 새로고침 뒤의 결과 카드·공유 글이 같은 값을 쓴다 */
  function useSavedDaily() {
    var d = log.daily(S.now);
    S.elapsed = d.time * 1000; S.hints = d.hints; S.mistakes = d.mistakes; S.hintRows = {};
    d.hintRows.forEach(function (r) { S.hintRows[r] = true; });
  }

  function finish() {
    if (S.over) { return; }
    pauseTimer(); S.over = true; S.running = false;
    var cells = [], r;
    for (r = 0; r < S.puzzle.size; r++) { cells.push([r, S.puzzle.solution[r]]); }
    S.grid.done(cells);
    var time = Math.round(S.elapsed / 1000);
    var scored = S.mode === 'daily';
    track('game_over', { app: APP, mode: S.mode, size: S.puzzle.size, hints: S.hints, mistakes: S.mistakes });
    if (scored) {
      log.finishDaily({ time: time, hints: S.hints, mistakes: S.mistakes, hintRows: Object.keys(S.hintRows).map(Number) }, S.now);
      useSavedDaily();
    }
    if (S.mode === 'daily' || S.mode === 'practice') { S.newBest = saveBest(time); }
    UI.play('win');
    renderTools();
    var pid = S.puzzle.id;
    window.setTimeout(function () { if (S.over && S.puzzle.id === pid) { showResult(scored); $('resultTitle').focus({ preventScroll: true }); $('resultTitle').scrollIntoView({ block: 'nearest' }); } }, 700);
  }

  function showResult(scored) {
    var time = Math.round(S.elapsed / 1000);
    $('resultTitle').textContent = t(scored ? 'result.title' : 'result.practice', { lv: S.mode === 'yesterday' ? t('stat.yesterday') : t('lv.' + levelOf(S.puzzle.size)) }) + (S.newBest ? ' · ' + t('result.newBest') : '');
    $('emoji').textContent = emojiGrid();
    $('resultBig').textContent = fmtTime(time);
    $('resultLine').textContent = t('result.line', { hints: S.hints, mistakes: S.mistakes });
    var si = log.streakInfo(S.now);
    $('resultStreak').textContent = scored && si.count ? t('result.streak', { n: si.count }) : '';
    $('resultStreak').hidden = !(scored && si.count);
    Kit.shareBar($('shareBar'), shareParts, { copy: true });
    $('shareBar').hidden = !(scored || S.mode === 'practice');
    $('practiceBtn').hidden = false;
    var nx = $('resultNext');
    window.clearInterval(S.countdown);
    if (scored || S.mode === 'daily') {
      var tom = S.pack && S.pack.byDate[Kit.dayKeyKST(Date.now() + DAY_MS)];
      var left = function () {
        var n = Date.now(), nextMidnight = (Math.floor((n + 9 * 3600000) / DAY_MS) + 1) * DAY_MS - 9 * 3600000;
        nx.textContent = t(tom ? 'result.next' : 'result.nextPlain', { n: tom ? tom.size : '', left: fmtLeft(nextMidnight - n) });
      };
      left(); S.countdown = window.setInterval(left, 1000); nx.hidden = false;
    } else { nx.hidden = true; }
    $('result').hidden = false;
    setPlayVisible(false);
    renderHook(); renderLevels();
    $('statline').hidden = true;
  }

  /* ---------- 진입 ---------- */

  function offerStreakRestore() {
    var si = log.streakInfo(S.now);
    if (si.state !== 'restorable' || !Gate.available(APP, 'streak_restore', 1)) { return null; }
    return {
      label: t('ad.streak'),
      fn: function () {
        pauseTimer();
        Gate.offer({
          app: APP, placement: 'streak_restore', limit: 1,
          give: { ko: t('ad.streakGive'), en: t('ad.streakGive') },
          onReward: function () { log.restoreStreak(S.now); renderStat(); }
        }).then(function () { resumeTimer(); route(); });
      }
    };
  }

  function route() {
    S.now = Date.now();
    hideBanner();
    if (S.loadError || !S.pack) {
      setPlayVisible(false); $('result').hidden = true;
      showBanner(t('banner.load'), t('btn.retry'), function () { init(); });
      $('statline').hidden = true;
      return;
    }
    $('statline').hidden = false;
    var pick = pickBoard(S.pack, S.now, new URLSearchParams(window.location.search));
    if (pick.mode === 'past') {
      setPlayVisible(false); $('result').hidden = true;
      showBanner(t('banner.past'), t('btn.today'), goToday);
      renderStat();
      return;
    }
    if (pick.mode === 'yesterday') {
      setPlayVisible(false); $('result').hidden = true;
      var ad = Gate.available(APP, 'yesterday_unlock', 1) ? {
        label: t('ad.yesterday'),
        fn: function () {
          Gate.offer({
            app: APP, placement: 'yesterday_unlock', limit: 1,
            give: { ko: t('ad.yesterdayGive'), en: t('ad.yesterdayGive') },
            onReward: function () { hideBanner(); startPuzzle(pick.puzzle, 'yesterday'); }
          });
        }
      } : null;
      showBanner(t('banner.yesterday'), t('btn.today'), goToday, ad);
      renderStat();
      return;
    }
    if (pick.mode === 'shared') { S.level = levelOf(pick.puzzle.size); startPuzzle(pick.puzzle, 'practice'); return; }
    if (pick.mode === 'done') {
      S.level = 'daily';
      S.puzzle = pick.puzzle; S.mode = 'daily'; S.over = true;
      useSavedDaily();
      showResult(true);
      return;
    }
    if (pick.mode === 'out') {
      showBanner(t('banner.out'));
      $('bannerBtn').hidden = true; S.level = levelOf(pick.puzzle.size);
      startPuzzle(pick.puzzle, 'practice');
      return;
    }
    var restore = offerStreakRestore();
    if (restore) { showBanner(t('stat.streak', { n: log.streakInfo(S.now).count }), null, null, restore); }
    startPuzzle(pick.puzzle, 'daily');
    unstash();
  }

  function init() {
    loadPack().then(function (p) {
      if (p.error) { S.loadError = true; S.pack = null; } else { S.loadError = false; S.pack = p; }
      route();
    });
  }

  function practiceNow(lv) {
    if (!S.pack) { return; }
    window.clearInterval(S.countdown);
    hideBanner();
    S.level = LEVELS[lv] ? lv : (S.level === 'daily' ? levelOf(S.puzzle.size) : S.level);
    startPuzzle(nextPractice(S.pack, S.level), 'practice');
  }

  /* 첫 방문 한 번만 3컷 튜토리얼. 규칙 창은 언제든 「? 규칙」으로 연다(열려 있는 동안 시간 멈춤) */
  function maybeTour() {
    if (store('tour') || log.plays() > 0) { return; }
    store('tour', 1);
    UI.openTour(t);
  }

  /* ---------- 이벤트 ---------- */

  $('crownIcon').innerHTML = UI.crownSvg();
  $('levels').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) { goLevel(b.getAttribute('data-lv')); }
  });
  $('rulesBtn').addEventListener('click', function () { pauseTimer(); UI.openRules(t); });
  $('helpDlg').addEventListener('close', resumeTimer);
  function renderSound() { $('sndBtn').setAttribute('aria-pressed', UI.soundOn() ? 'true' : 'false'); }
  $('sndBtn').addEventListener('click', function () { UI.setSound(!UI.soundOn()); renderSound(); UI.play('crown'); });
  renderSound();
  $('undoBtn').addEventListener('click', undoOne);
  $('hintBtn').addEventListener('click', onHint);
  $('clearBtn').addEventListener('click', clearAll);
  /* 판 안에서 z: 격자에 되돌릴 수가 없으면 지우기 직전 판으로 */
  $('stage').addEventListener('keydown', function (e) {
    if ((e.key === 'z' || e.key === 'Z') && S.grid && !S.grid.canUndo() && S.cleared) { e.preventDefault(); e.stopPropagation(); undoOne(); }
  }, true);
  /* 드래그 한 번은 한 묶음이라 손을 뗀 뒤에야 되돌리기가 생긴다 → 그때 도구 상태를 다시 그림 */
  $('board').addEventListener('pointerup', function () { window.setTimeout(renderTools, 0); });
  $('board').addEventListener('pointercancel', function () { window.setTimeout(renderTools, 0); });
  $('mistakeAd').addEventListener('click', onMistakeAd);
  $('practiceBtn').addEventListener('click', function () { practiceNow(); });

  document.addEventListener('monomint:langchange', function () {
    if ($('helpDlg').open) { $('helpDlg').close(); }
    if (S.grid && !S.over) { buildGrid(S.grid.snapshot()); clearHint(); if (!S.started) { firstGuide(); } }
    renderStat(); renderTools();
    if (!$('result').hidden && S.puzzle) { showResult(S.mode === 'daily' && log.daily(S.now).done); }
  });

  /* 테스트·QA용 읽기 전용 손잡이 */
  window.QueenrageDebug = { state: function () { return S; }, pickBoard: pickBoard };

  init();
})();
