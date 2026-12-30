/* MonoMint · NO.19 킹받는 퀸 (Queenraged) — game.js v1.9.0
   로더·데일리 선택·칸 규칙·실수·힌트 단계기·결과·공유·adGate 연결 (1221-72 §1).
   튜토리얼·규칙 창·구역색·효과음은 ui.js, 규칙·힌트 계산은 engine.js, 판 그리기는 assets/mm-grid.js, 기록·공유는 assets/mm-kit.js,
   광고 보상 훅은 assets/mm-adgate.js(공급자가 없으면 광고 버튼은 숨김)가 맡습니다. */
(function () {
  'use strict';

  var APP = '19-queenraged';
  var PACK_V = 'queens-pack-1.0.0';
  var VER = '1.9.0';
  var BASE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/19-queenraged/';
  var Comfort = window.QueenComfort;
  var E = window.QueenEngine, Kit = window.MMKit, Gate = window.MMAdGate, Grid = window.MMGrid, UI = window.QueenUI, FX = window.QueenFX, Habit = window.QueenHabit, J = window.QueenJourney, Share = window.QueenShare;
  var I18N = window.MonoMintI18n || null;
  var Dex = window.QueenDex || null;
  var Jz = window.QueenJigsaw || null;
  var Growth = window.QueenGrowth || null;
  var DAY_MS = 86400000;
  var HEARTS = 3;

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
    params = params || {};
    if (params.app && !params.app_id) { params.app_id = params.app; }  /* 1222-45: 3종 같은 이름 app_id */
    if (name === 'game_start' && VIA_DARE) { params.via = 'dare'; }  /* 도전 링크로 들어온 판 */
    try { if (typeof window.gtag === 'function') { window.gtag('event', name, params); } } catch (e) { /* 무시 */ }
    if (window.QueenGrowth && window.QueenGrowth.on) { window.QueenGrowth.on(name); }  /* growth.js: 퍼널 걸음 */
  }
  var VIA_DARE = /[?&]t=\d/.test(window.location.search);
  /* 1222-45: 스크립트 오류 측정 — 앱 이름과 문구 앞 80자만(주소는 지움), 같은 오류는 한 번 */
  var seenErr = {};
  window.addEventListener('error', function (e) {
    var m = String((e && e.message) || 'error').replace(/https?:\S+/g, '').slice(0, 80);
    if (seenErr[m]) { return; }
    seenErr[m] = 1;
    track('app_error', { app_id: APP, message: m });
  });


  var P = window.MMPortal || { onPortal: false, pageUrl: null, gameplayStart: function () {}, gameplayStop: function () {}, hideOffsite: function () {} };
  P.hideOffsite();
  var log = Kit.log(APP, { lowerIsBetter: true, tz: 'KST' });

  var S = {
    pack: null, loadError: false, puzzle: null, mode: null, grid: null, over: false,
    elapsed: 0, lastTick: 0, running: false, timer: 0,
    mistakes: 0, hints: 0, reveals: 0, selfs: 0, hintRows: {}, ctx: null, now: Date.now(),
    countdown: 0, level: 'daily', stash: null, cleared: null, newBest: false, archDate: null, auto: true,
    bankUsed: 0, bankNote: null, dare: null, stage: null, rules: null, friend: null, card: null,
    inMode: 'cycle', zen: false, zenRun: false, assist: false, jigsaw: null
  };
  function fouls() { return S.mistakes + (S.canceled ? 1 : 0); }
  function maxHearts() { return S.mode === 'journey' ? S.rules.hearts : HEARTS; }
  /* 1.12.0 젠 모드: 연습 판·여정의 보통 판에서만 켜진다(하트가 줄지 않고, 내 최고 기록·그랜드마스터는 없음) */
  function zenOk() { return UI.zenAllowed(S.mode, S.mode === 'journey' && !!(S.rules && S.rules.boss)); }
  function zenOn() { return S.zen && zenOk(); }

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
  /* v1.3.0 힌트 저금통(1223-5, 대표님 12-23 확정): 힌트 없이 풀면 한국 날짜로 하루 1개, 최대 3개까지 모인다.
     쓰는 순서는 판마다 무료 1번 → 저금 → 광고(공급자가 생기면). 저금은 판마다 2개까지. 광고는 저금통을 채우지 않는다.
     저장을 못 하는 기기는 읽으면 0개라 예전과 똑같이 돈다 */
  var BANK_MAX = 3, BANK_PER_BOARD = 2;
  function bankGet() {
    var b = store('bank'), n = b && typeof b === 'object' ? Math.floor(b.n) : 0;
    return { n: n >= 0 && n <= BANK_MAX ? n : 0, day: b && typeof b.day === 'string' ? b.day : '' };
  }
  function bankCanSpend() { return S.bankUsed < BANK_PER_BOARD && bankGet().n > 0; }
  function bankSpend() {
    var b = bankGet();
    if (b.n < 1) { return false; }
    store('bank', { n: b.n - 1, day: b.day });
    if (bankGet().n !== b.n - 1) { return false; }
    S.bankUsed += 1;
    track('hint_spend', { app_id: APP });
    return true;
  }
  function bankEarn() {
    var b = bankGet(), today = Kit.dayKeyKST(Date.now());
    if (b.n >= BANK_MAX) { return { k: 'full' }; }
    if (b.day === today) { return { k: 'today' }; }
    store('bank', { n: b.n + 1, day: today });
    if (bankGet().n !== b.n + 1) { return null; }
    track('hint_save', { app_id: APP });
    return { k: 'saved', n: b.n + 1 };
  }
  /* 재방문 보상(habit.js): 저금통 자리만큼만 넣고, 넣은 개수를 돌려준다. '오늘 저금' 날짜는 건드리지 않는다 */
  function bankAdd(k) {
    var b = bankGet(), add = Math.min(k, BANK_MAX - b.n);
    if (add < 1) { return 0; }
    store('bank', { n: b.n + add, day: b.day });
    return bankGet().n - b.n;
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
    var today = Kit.dayKeyKST(now);
    var d = params.get('d');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today) {
      return pack.byDate[d] ? { mode: 'archive', puzzle: pack.byDate[d], date: d } : { mode: 'past' };
    }
    /* 난이도 판 공유 주소(?b=). 데일리에 쓰는 판은 미리 보이지 않게 연습 판만 연다 */
    var shared = pack.practice.filter(function (p) { return p.id === params.get('b'); })[0];
    if (shared) { return { mode: 'shared', puzzle: shared }; }
    var lost = !!params.get('b');
    if (!pack.byDate[today]) { return { mode: 'out', puzzle: nextPractice(pack, 'normal') }; }
    if (log.daily(now).done) { return { mode: 'done', puzzle: pack.byDate[today] }; }
    return { mode: 'daily', puzzle: pack.byDate[today], lost: lost };
  }

  /* ---------- 타이머 ---------- */

  function tick() {
    if (!S.running) { return; }
    var n = Date.now();
    S.elapsed += n - S.lastTick; S.lastTick = n;
    $('timeVal').textContent = fmtTime(S.elapsed / 1000);
    renderGhost();
  }
  /* 1.14.0 고스트 막대: 도전 링크로 연 판에서 「친구 기록 0:42 · 지금 남은 시간 0:18」. 누르면 접고 펴며, 접은 것은 기억한다 */
  function renderGhost() {
    var b = $('ghostBar'), f = friendNow();
    b.hidden = !f || S.over;
    if (b.hidden) { return; }
    var g = Share.ghost(S.elapsed / 1000, f.time), open = !store('ghostOff'), ft = fmtTime(f.time);
    b.setAttribute('aria-pressed', open ? 'true' : 'false');
    b.classList.toggle('q-ghost--over', g.over > 0);
    b.setAttribute('aria-label', t('ghost.a', { f: ft }));
    $('ghostText').textContent = open ? t(g.over ? 'ghost.over' : 'ghost.left', { f: ft, left: fmtTime(g.left), over: fmtTime(g.over) }) : t('ghost.mini', { f: ft });
    $('ghostFill').style.width = g.p + '%';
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
  /* 창이 열려 있는 동안 탭을 다녀와도 시간은 멈춘 채로. 창이 닫히면 그때 다시 부른다 */
  function resumeTimer() {
    if (!S.started || S.over || S.running || document.querySelector('dialog[open], .mm-ad')) { return; }
    S.running = true; S.lastTick = Date.now(); S.timer = window.setInterval(tick, 250);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { pauseTimer(); } else { resumeTimer(); }
  });

  /* ---------- 화면 갱신 ---------- */

  function streakText() {
    if (S.mode !== 'daily') { return ''; }
    var si = log.streakInfo(S.now);
    if (si.state === 'alive') { return t('stat.streak', { n: si.count }); }
    if (si.state === 'atRisk') { return t('stat.streakNext', { n: si.count, m: si.count + 1 }); }
    return '';
  }
  function renderStat() {
    $('dateVal').textContent = dayLabel(Kit.dayKeyKST(S.now));
    var h = S.hearts == null ? HEARTS : S.hearts, max = maxHearts();
    $('missVal').textContent = '♥♥♥'.slice(0, h) + '♡♡♡'.slice(3 - max + h);
    $('missVal').setAttribute('aria-label', t('stat.hearts', { a: h, n: S.mistakes }));
    $('timeVal').textContent = fmtTime(S.elapsed / 1000);
    var best = S.puzzle && S.mode !== 'archive' && S.mode !== 'journey' ? getBest() : null;
    $('bestVal').hidden = best === null;
    /* 2.1.0 칩 줄에 나란히 앉도록 짧게 ★ 0:27, 읽는 이름표는 원래대로 */
    $('bestVal').textContent = best === null ? '' : t('stat.bestShort', { time: fmtTime(best) });
    $('bestVal').setAttribute('aria-label', best === null ? '' : t('stat.best', { time: fmtTime(best) }));
    $('bestVal').setAttribute('title', best === null ? '' : t('stat.best', { time: fmtTime(best) }));
    renderCrowns(); renderHook(); renderLevels(); renderJourneyEntry(); renderGhost();
  }
  function renderCrowns() {
    if (!S.puzzle || !S.grid || S.grid.size !== S.puzzle.size) { return; }
    var n = S.puzzle.size, a = E.crownCount(stateGrid());
    $('crownVal').textContent = a + '/' + n;
    $('crownVal').setAttribute('aria-label', t('stat.crowns', { a: a, n: n }));
    renderProgress();
  }
  /* 2.1.0 색별 진행 칩: 어떤 색에 왕관이 들어갔는지 한눈에. 왕관 놓기·빼기·되돌리기·새 판이 모두 이 함수를 거친다 */
  function renderProgress() {
    var box = $('progChips');
    if (!box || !S.puzzle || !S.grid || S.grid.size !== S.puzzle.size) { return; }
    var list = UI.progress(S.puzzle.regions, stateGrid());
    var sig = lang() + '|' + list.map(function (x) { return x.ch; }).join('');
    if (box.getAttribute('data-sig') !== sig) {
      box.style.setProperty('--n', list.length);
      box.setAttribute('data-n', list.length);
      box.innerHTML = list.map(function (x) {
        return '<span class="q-chip" role="listitem" data-ch="' + x.ch + '" style="--c:' + UI.art.PAPER[x.i] + '">' +
          '<svg class="q-chip-sym" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="#2b1d12">' + UI.symPath(x.i) + '</svg>' +
          '<svg class="q-chip-ok" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5 10 17.5 19 7"/></svg></span>';
      }).join('');
      box.setAttribute('data-sig', sig);
    }
    var doneN = 0;
    Array.prototype.forEach.call(box.children, function (chip, i) {
      var x = list[i];
      if (!x) { return; }
      var done = !!x.done;
      if (done) { doneN += 1; }
      chip.classList.toggle('is-done', done);
      var label = t('prog.tip', { name: t('prog.name.' + x.i), state: t(done ? 'prog.done' : 'prog.todo') });
      chip.setAttribute('title', label);
      chip.setAttribute('aria-label', label);
    });
    box.classList.toggle('is-complete', doneN === list.length && list.length > 0);
    var st = $('progStatus');
    if (st) { st.textContent = doneN === list.length && list.length > 0 ? t('prog.all') : ''; }
  }
  /* 도발 한 줄: 크기마다 목표 시간이 다르다 */
  function renderHook() {
    if (!S.puzzle) { return; }
    if (S.mode === 'archive') { $('hook').textContent = t('tagline.arch', { lv: boardName() }); return; }
    if (S.mode === 'journey') {
      $('hook').textContent = S.stage.boss ? J.txt(lang(), 'hookBoss', { s: S.stage.label, boss: J.chapter(S.stage, lang()).boss, h: S.rules.hearts })
        : J.txt(lang(), 'hook', { s: S.stage.label, time: fmtTime(J.TIME[S.puzzle.size]) });
      return;
    }
    var n = S.puzzle.size, sec = UI.goal[n] || 180;
    $('hook').textContent = t(S.mode === 'daily' ? 'tagline.daily' : 'tagline.level',
      { n: n, s: sec < 60 ? t('goal.sec', { n: sec }) : t('goal.min', { n: sec / 60 }) });
  }
  /* 결과 제목·공유 글에 쓰는 판 이름: 「12월 21일 판」 또는 난이도 */
  function boardName() { return S.mode === 'journey' ? J.txt(lang(), 'board', { s: S.stage.label }) : S.mode === 'archive' ? t('arch.lv', { d: dayLabel(S.archDate) }) : t('lv.' + levelOf(S.puzzle.size)); }
  function renderLevels() {
    Array.prototype.forEach.call($('levels').children, function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lv') === S.level ? 'true' : 'false');
    });
  }

  /* 문구는 함수로 받는다: 언어를 바꾸면 같은 안내를 다시 그린다 */
  function showBanner(msg, btnLabel, btnFn, ad) {
    S.banner = [msg, btnLabel, btnFn, ad];
    $('banner').hidden = false;
    $('banner').classList.remove('q-dare');
    $('bannerMsg').textContent = msg();
    var b = $('bannerBtn');
    b.hidden = !btnLabel; b.textContent = btnLabel ? btnLabel() : '';
    b.onclick = btnFn || null;
    var a = $('bannerAd');
    if (ad) { a.hidden = false; a.textContent = ad.label(); a.onclick = ad.fn; } else { a.hidden = true; a.onclick = null; }
  }
  function tr(key) { return function () { return t(key); }; }
  function hideBanner() { $('banner').hidden = true; }

  function goToday() {
    var u = new URL(window.location.href);
    u.searchParams.delete('d'); u.searchParams.delete('b'); ['t', 'h', 'm', 'r'].forEach(function (k) { u.searchParams.delete(k); });
    /* 새로 불러오지 않는다: 맡아 둔 오늘 판이 사라지지 않게 주소만 고치고 다시 고른다 */
    try { window.history.replaceState(null, '', u.toString()); } catch (e) { window.location.href = u.toString(); return; }
    S.level = 'daily'; route();
  }

  /* 아직 한 판도 안 끝낸 사람: 첫 칸을 짚어 준다. 하트가 보여야 하므로 상태줄은 처음부터 켠다 */
  function firstRun() { return !store('best') && !store('arch') && !store('journey') && log.plays() === 0; }
  function setPlayVisible(on) {
    $('stage').hidden = !on; $('tools').hidden = !on; $('statline').hidden = false; $('progRow').hidden = !on;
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
    $('board').style.setProperty('--q-n', S.puzzle.size);
    S.grid = Grid.create($('board'), {
      rows: S.puzzle.size, cols: S.puzzle.size, regions: S.puzzle.regions,
      cycle: UI.cycleFor(S.inMode), drag: 'mark', label: t('a11y.board'),
      onChange: onCellChange
    });
    S.grid.size = S.puzzle.size;
    Comfort.reset();
    UI.dressBoard(S.grid, S.puzzle.regions);
    UI.guide(S.grid, S.puzzle.regions, $('board'));
    if (snap) { S.grid.restore(snap); }
    if (!S.over && S.hearts === 0) { S.grid.lock(true); }  /* 언어·입력 방식을 바꿔 다시 그려도 잠금 유지 */
    refreshFlags();
  }

  /* 2.1.0 첫 3초 시작점 안내: 한 칸짜리 색(없으면 가장 쉬운 R1 칸)에 점선 + 「여기부터」 라벨. 첫 수를 두거나 3초가 지나면 걷힌다 */
  var guideTimer = 0, guideOff = 0;
  function clearStartGuide() {
    window.clearTimeout(guideTimer); window.clearTimeout(guideOff);
    guideTimer = 0; guideOff = 0;
    var b = $('board');
    if (b) { b.classList.remove('q-starting', 'q-start--out'); }
    Array.prototype.forEach.call(document.querySelectorAll('#board .q-pulse, #board .q-start'), function (el) {
      el.classList.remove('q-pulse', 'q-start');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#board .q-start-tag'), function (el) { if (el.parentNode) { el.parentNode.removeChild(el); } });
  }
  function firstGuide() {
    if (!S.grid || !S.puzzle) { return; }
    clearStartGuide();
    var b = $('board'), start = UI.startCells(S.puzzle.regions), cells = start.cells;
    cells.forEach(function (p) {
      var el = S.grid.cellEl(p[0], p[1]);
      if (!el) { return; }
      el.classList.add('q-start');
      var tag = document.createElement('span');
      tag.className = 'q-start-tag'; tag.setAttribute('aria-hidden', 'true'); tag.textContent = t('start.label');
      el.appendChild(tag);
    });
    if (cells.length) {
      b.classList.add('q-starting');
      guideTimer = window.setTimeout(function () { b.classList.add('q-start--out'); }, 3000);
      guideOff = window.setTimeout(clearStartGuide, 3500);
    }
    $('hintLine').textContent = t(cells.length ? (start.kind === 'single' ? 'first.pulse' : 'first.easy') : firstRun() ? 'first.stuck' : 'first.tap');
  }
  function endGuide() { clearStartGuide(); }

  /* 하던 오늘 판을 두고 난이도 판을 보러 갈 때: 판·시간·실수·힌트를 그대로 맡아 둔다 */
  function stashDaily() {
    if (S.mode !== 'daily' || S.over || !S.started) { return; }
    pauseTimer();
    S.stash = {
      id: S.puzzle.id, snap: S.grid.snapshot(), elapsed: S.elapsed, mistakes: S.mistakes, hints: S.hints,
      reveals: S.reveals, selfs: S.selfs, hintRows: S.hintRows, cleared: S.cleared, canceled: S.canceled, lastMiss: S.lastMiss, bankUsed: S.bankUsed, hearts: S.hearts, assist: S.assist
    };
  }
  function unstash() {
    var k = S.stash;
    S.stash = null;
    if (!k || S.mode !== 'daily' || k.id !== S.puzzle.id) { return; }
    S.elapsed = k.elapsed; S.mistakes = k.mistakes; S.hints = k.hints; S.reveals = k.reveals; S.selfs = k.selfs || 0; S.hintRows = k.hintRows; S.cleared = k.cleared; S.bankUsed = k.bankUsed || 0; S.hearts = k.hearts;
    S.started = true;
    clearHint(); endGuide();
    S.grid.restore(k.snap); refreshFlags();
    S.canceled = k.canceled; S.lastMiss = k.lastMiss; S.assist = !!k.assist;
    /* 1.12.0: 하트 0개로 두고 갔던 판은 비우지 않고 세 갈래 선택지를 다시 띄운다 */
    if (S.hearts === 0) { S.grid.lock(true); }
    renderCancel(); renderOut();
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
    S.puzzle = p; S.mode = mode; S.over = false; S.started = false; S.run = (S.run || 0) + 1;
    S.elapsed = 0; S.mistakes = 0; S.hints = 0; S.reveals = 0; S.selfs = 0; S.hintRows = {}; S.ctx = null; S.cleared = null; S.newBest = false; S.reward = null; S.jigsaw = null;
    S.bankUsed = 0; S.bankNote = null; S.combo = 0; S.hearts = maxHearts();
    S.canceled = false; S.lastMiss = null; S.assist = false; S.zenRun = false; S.rematch = false; renderCancel(); renderOut();
    P.gameplayStart();
    FX.reset();
    if (mode === 'daily') { S.level = 'daily'; }
    window.clearInterval(S.timer); S.running = false;
    window.clearInterval(S.countdown);
    window.clearTimeout(S.refill);
    Gate.resetRound(APP);
    var fromResult = $('result').contains(document.activeElement);
    $('result').hidden = true;
    $('journeyResult').hidden = true; $('result').classList.remove('result--journey');
    setPlayVisible(true);
    $('hintLine').textContent = ''; $('hintLine').classList.remove('on');
    buildGrid(null); firstGuide();
    /* 결과 화면 버튼(다음 스테이지·한 판 더)이 사라지면 키보드 초점을 판으로 */
    if (fromResult) { S.grid.cellEl(0, 0).focus({ preventScroll: true }); }
    S.now = Date.now();
    renderStat(); renderAuto(); renderModes(); renderTools();
    bossSay('intro');
    mountHud();
    maybeTour();
    track('game_start', { app: APP, mode: mode, size: p.size });
  }

  /* ---------- 칸이 바뀔 때 ---------- */

  function refreshFlags() {
    S.grid.clearFlags('conflict');
    var st = stateGrid();
    var wrong = [];
    st.forEach(function (row, r) { row.forEach(function (v, c) { if (v === 'place' && S.puzzle.solution[r] !== c) { wrong.push([r, c]); } }); });
    S.grid.flag(E.conflicts(S.puzzle.regions, st).concat(wrong), 'conflict');
    decorate();
  }
  /* 라이브 여왕 HUD(1.11.0): 여정에서는 그 왕국 여왕의 얼굴, 보스 판은 보스의 첫 말과 실수 대사 */
  function mountHud() {
    var who = null, ch;
    if (S.mode === 'journey' && S.stage && J.faceSvg) {
      ch = J.chapter(S.stage, lang());
      who = { face: function (m) { return J.faceSvg(S.stage.ch, m); }, lines: S.stage.boss ? { idle: [ch.intro], miss: [ch.miss], perfect: [ch.beaten], clean: [ch.beaten], done: [ch.beaten] } : null };
    }
    FX.hudMount({ el: $('qHud'), lang: lang(), hearts: S.hearts, who: who });
  }
  function autoOn() { return S.auto && !(S.mode === 'journey' && S.rules.noAuto); }
  function decorate() { if (S.grid && S.puzzle && S.grid.size === S.puzzle.size) { UI.decorate(S.grid, S.puzzle.regions, stateGrid(), autoOn(), t('auto.cell')); paintHint(); renderProgress(); } }
  function renderAuto() { $('autoBtn').setAttribute('aria-pressed', autoOn() ? 'true' : 'false'); $('autoBtn').disabled = S.mode === 'journey' && S.rules.noAuto; }
  /* 1.12.0 입력 방식 칩 [× | 👑 | 순환] — 순환이 기본, 고른 방식은 이 기기에 남는다. 판은 그대로 두고 탭 차례만 바꾼다 */
  function renderModes() {
    Array.prototype.forEach.call($('chips').querySelectorAll('button[data-mode]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-mode') === S.inMode ? 'true' : 'false');
    });
    var z = $('zenBtn'), ok = !!S.puzzle && zenOk();
    z.hidden = !ok;
    z.setAttribute('aria-pressed', ok && S.zen ? 'true' : 'false');
    $('missVal').classList.toggle('q-zen', ok && S.zen);
  }
  function setMode(m) {
    m = UI.modeOf(m);
    if (m === S.inMode) { renderModes(); return; }
    S.inMode = m; store('mode', m);
    if (S.grid && !S.over) {
      var had = $('board').contains(document.activeElement), at = had && document.activeElement.closest('.mmg-cell');
      buildGrid(S.grid.snapshot()); decorate();
      if (at) { S.grid.cellEl(+at.getAttribute('data-r'), +at.getAttribute('data-c')).focus({ preventScroll: true }); }
    }
    renderModes(); renderTools();
    say(t('mode.say.' + m));
  }
  function toggleZen() {
    if (!zenOk()) { return; }
    S.zen = !S.zen; store('zen', S.zen ? 1 : 0);
    if (S.zen && S.started && !S.over) { S.zenRun = true; }
    renderModes(); renderStat();
    say(t(S.zen ? 'zen.on' : 'zen.off'));
  }
  function toggleAuto() { S.auto = !S.auto; store('auto', S.auto ? 1 : 0); renderAuto(); if (!S.over) { decorate(); } }

  function onCellChange(r, c, from, to, how) {
    if (how !== 'hint') {
      var hp = S.ctx && S.ctx.stage === 1 ? UI.hintProgress(S.ctx.h, stateGrid(), r, c) : null;
      if (hp === 'done' && !(to === 'place' && how === 'tap' && S.puzzle.solution[r] !== c)) { selfSolved(); }
      else if (hp !== 'part') { clearHint(); }
    }
    if (S.over) { return; }
    endGuide();
    if (S.lastMiss && how !== 'undo') { S.lastMiss.fresh = false; }
    if (to === 'mark' && how === 'tap') { Comfort.marked(r, c, Date.now()); }
    if ((how === 'tap' || how === 'drag') && zenOn()) { S.zenRun = true; }
    if ((how === 'tap' || how === 'drag') && !S.started) {
      S.started = true; startTimer();
      if (friendNow()) { track('challenge_start', { app_id: APP }); }
    }
    var bad = false;
    if (from === 'place' && to !== 'place') { S.combo = 0; }
    if (to === 'place' && how === 'tap') {
      /* 정답 자리가 아니면 오답: 지금 부딪히지 않아도 하트가 줄어든다 */
      bad = S.puzzle.solution[r] !== c;
      if (bad) { S.combo = 0; S.lastMiss = { r: r, c: c, from: from, fresh: true }; loseHeart(UI.clashReason(S.puzzle.regions, stateGrid(), r, c)); }
      else {
        S.combo += 1;
        if (S.combo >= 3) { say(t('combo.nice')); }
      }
    }
    if (how === 'tap') {
      UI.play(bad ? 'bad' : to === 'place' ? 'crown' : to === 'empty' ? 'erase' : 'mark', E.crownCount(stateGrid()));
      if (to !== 'place') { FX.hud({ act: to === 'empty' ? 'erase' : 'mark', lang: lang() }); }
      if (to === 'place' && UI.soundOn() && navigator.vibrate) { try { navigator.vibrate(bad ? [20, 40, 20] : 15); } catch (e) { /* 무시 */ } }
    }
    renderCrowns();
    refreshFlags();
    renderTools();
    /* 손맛 연출(fx.js): 완성 순간은 finish의 축하에 맡긴다 */
    if (to === 'place' && how === 'tap') {
      if (bad) { FX.mistake({ cell: S.grid.cellEl(r, c), lang: lang(), hearts: S.hearts }); }
      else { FX.correct({ grid: S.grid, regions: S.puzzle.regions, r: r, c: c, combo: S.combo, left: S.puzzle.size - E.crownCount(stateGrid()), lang: lang() }); }
    }
    renderCancel();
    if (E.solved(S.puzzle.regions, stateGrid())) { finish(); }
  }

  /* 오답: 하트 -1, 판 흔들기, 도발 한 줄(부딪힌 이유가 있으면 이어서).
     1.12.0: 젠 모드면 하트는 그대로(실수 수만 센다). 0개가 되면 판을 비우지 않고 판 위에 세 갈래 선택지를 띄운다 */
  function loseHeart(why) {
    S.mistakes += 1;
    var zen = zenOn();
    if (!zen) { S.hearts = Math.max(0, S.hearts - 1); }
    renderStat();
    var frame = $('board').parentNode;
    frame.classList.remove('q-shake'); void frame.offsetWidth; frame.classList.add('q-shake');
    if (zen || S.hearts > 0) { say((S.mode === 'journey' && S.stage.boss ? J.chapter(S.stage, lang()).miss : t(zen ? 'zen.miss' : 'taunt.' + (S.mistakes % 3))) + (why ? ' ' + t('why.' + why) : ''), true); return; }
    say(t('heart.out'), true);
    window.clearTimeout(S.refill);  /* 예전(1.11.0까지) 자동 비우기 타이머는 더 걸지 않는다 */
    var inBoard = $('board').contains(document.activeElement);
    S.grid.lock(true); renderCancel(); renderOut();
    if (inBoard) { var f = $('outBox').querySelector('button:not([hidden])'); if (f) { f.focus({ preventScroll: true }); } }
  }
  /* 하트 0개 선택지: [실수 취소](판마다 1번 무료가 남았을 때) · [이 판 계속 풀기] · [처음부터 다시] */
  function renderOut() {
    var out = !!S.puzzle && !S.over && S.hearts === 0;
    $('outBox').hidden = !out;
    $('outCx').hidden = !out || S.canceled || !S.lastMiss;
  }
  /* 하트를 다시 채우고 판을 그대로 이어 푼다. 이 판은 「완주」로만 남는다(등급 클리어, 내 최고·별 조건 없음) */
  function continueBoard() {
    if (S.over || S.hearts > 0) { return; }
    S.assist = true; S.hearts = maxHearts(); S.lastMiss = null;
    S.grid.lock(false); clearHint();
    renderOut(); renderCancel(); renderStat(); renderTools();
    say(t('out.goSay'));
    FX.hud({ hearts: S.hearts, lang: lang() });
    S.grid.cellEl(0, 0).focus({ preventScroll: true });
  }
  function restartBoard() {
    if (S.over || S.hearts > 0) { return; }
    refill(S.puzzle); clearHint(); say(t('out.resetSay'));
    S.grid.cellEl(0, 0).focus({ preventScroll: true });
  }
  /* 판마다 1번 무료 「실수 취소」: 마지막 오답 왕관을 되돌리고 하트·실수를 돌려준다. 대신 그 판의 등급은 S까지 */
  function renderCancel() { $('cxRow').hidden = S.over || S.canceled || !S.lastMiss || S.hearts === 0; }
  function cancelMistake() {
    var m = S.lastMiss;
    if (S.over || S.canceled || !m) { return; }
    S.canceled = true; S.lastMiss = null;
    S.mistakes = Math.max(0, S.mistakes - 1); S.hearts = Math.min(maxHearts(), S.hearts + 1);
    S.grid.lock(false); clearHint();
    if (S.grid.get(m.r, m.c) === 'place') {
      if (m.fresh && S.grid.canUndo()) { S.grid.undo(); } else { S.grid.set(m.r, m.c, m.from, 'api'); }
    }
    renderCancel(); renderOut(); renderStat(); renderTools(); say(t('cx.done'));
    FX.hud({ hearts: S.hearts, lang: lang() });
  }
  /* 시간·실수·힌트 기록은 그대로 두고 판과 하트만 새로 */
  function refill(p) {
    if (S.over || S.puzzle !== p || S.hearts > 0) { return; }
    S.grid.clear(); S.cleared = null; S.combo = 0; S.hearts = maxHearts(); FX.reset();
    S.ctx = null; S.lastMiss = null; S.grid.lock(false); renderCancel(); renderOut(); refreshFlags(); renderStat(); renderTools();
    mountHud();
  }

  /* 글자 없는 콤보 표시: 부딪히지 않고 이어 놓은 왕관, 그리고 연속 클리어 */
  function pop(text, at) {
    var b = document.createElement('b'), box = at.getBoundingClientRect();
    b.className = 'q-combo'; b.setAttribute('aria-hidden', 'true'); b.textContent = text;
    b.style.left = (box.left + box.width / 2) + 'px'; b.style.top = box.top + 'px';
    document.body.appendChild(b);
    window.setTimeout(function () { b.remove(); }, 900);
  }

  /* ---------- 힌트 (무료 1번, 그다음 광고 보상 · 판당 최대 3) ---------- */

  function clearHint() {
    S.ctx = null;
    if (S.grid) { S.grid.clearFlags('hint'); decorate(); }
    $('board').classList.remove('q-hinting');
    var hl = $('hintLine'); hl.textContent = ''; hl.classList.remove('on', 'warn');
  }
  function say(msg, warn) { var hl = $('hintLine'); hl.textContent = msg; hl.classList.toggle('warn', !!warn); hl.classList.toggle('on', !warn); }

  /* 1.13.0 힌트는 두 단계: ① 설명(언제나 무료) — 관련 없는 칸을 흐리고 왜 그런지 판 위에 그린다 ② 적용(판마다 첫 번은 무료, 그다음 저금·광고) */
  function groupName(kind, key) {
    if (kind === 'r' || kind === 'c') { return t('hint.name.' + kind, { n: +String(key).slice(1) + 1 }); }
    return t('hint.name.g');
  }
  function reasonText(h) {
    if (h.type === 'fix') { return t(h.why === 'wrongCrown' ? 'hint.wrongCrown' : 'hint.wrongMark'); }
    var s = h.step, e = s.explain;
    if (!e) {
      if (s.rule === 'R1') { return t('hint.r1.' + (s.kind === 'g' ? 'g' : s.kind)); }
      return t(s.rule === 'R2' ? 'hint.r2' : 'hint.r3');
    }
    if (s.rule === 'R1') { return t(e.blockers.length ? 'hint.x.r1' : 'hint.x.r1m', { g: groupName(e.groupKind, e.groupKey) }); }
    if (s.rule === 'R2') { return t('hint.x.r2', { src: groupName(e.srcKind, e.srcKey), dst: groupName(e.targetKind, e.targetKey) }); }
    return t('hint.x.r3', { g: groupName(e.deadKind, e.deadKey) });
  }
  function hintCells(h) { return h.type === 'fix' ? h.cells : h.step.cells; }
  function paintHint() {
    if (!S.grid || !S.puzzle || S.grid.size !== S.puzzle.size) { return; }
    var plan = S.ctx && S.ctx.stage === 1 ? S.ctx.plan : null;
    UI.paintHint(S.grid, S.puzzle.size, plan);
    $('board').classList.toggle('q-hinting', !!plan);
  }

  function explainHint() {
    var c = S.ctx, h = c.h;
    S.hints += 1;
    c.rows = [];
    hintCells(h).forEach(function (p) { if (!S.hintRows[p[0]]) { S.hintRows[p[0]] = true; c.rows.push(p[0]); } });
    c.plan = UI.hintPlan(h);
    c.stage = 1;
    S.grid.clearFlags('hint'); decorate();
    say(reasonText(h));
    track('hint_explain', { app_id: APP });
    FX.hint(lang());
  }
  function applyHint() {
    var h = S.ctx.h, cells = hintCells(h);
    var act = h.type === 'fix' ? (h.why === 'wrongCrown' ? 'empty' : 'place') : (h.step.act === 'place' ? 'place' : 'mark');
    S.reveals += 1;
    cells.forEach(function (p) { S.hintRows[p[0]] = true; });
    S.ctx = null;
    for (var i = 0; i < cells.length; i++) { S.grid.set(cells[i][0], cells[i][1], act, 'hint'); }
    S.grid.clearFlags('hint'); decorate();
    $('board').classList.remove('q-hinting');
    say(t('hint.applied'));
  }
  /* 설명을 보고 손으로 그 한 걸음을 마치면: 힌트를 쓴 셈에서 빼 준다(저금 모으기·공유 기록 그대로) */
  function selfSolved() {
    var c = S.ctx;
    S.hints = Math.max(0, S.hints - 1);
    S.selfs += 1;
    (c.rows || []).forEach(function (r) { delete S.hintRows[r]; });
    clearHint();
    say(t('hint.self'));
    track('hint_self', { app_id: APP });
    FX.hud({ act: 'place', lang: lang() });
  }

  function onHint() {
    if (S.over || !S.grid || S.hearts === 0 || (S.mode === 'journey' && S.rules.noHint)) { return; }
    endGuide();
    if (!S.started) { S.started = true; startTimer(); }
    if (!S.ctx) {
      var h = E.hint(S.puzzle.regions, stateGrid(), S.puzzle.solution);
      if (!h) { say(t('hint.empty')); return; }
      S.ctx = { h: h, stage: 0 };
    }
    if (S.ctx.stage === 0) { explainHint(); renderTools(); return; }
    if (S.reveals === 0) { applyHint(); renderTools(); return; }
    if (bankCanSpend()) { if (bankSpend()) { applyHint(); } renderTools(); return; }
    if (!Gate.available(APP, 'hint', 3)) { say(t(bankGet().n > 0 ? 'hint.boardCap' : 'hint.cappedMsg')); renderTools(); return; }
    pauseTimer();
    Gate.offer({
      app: APP, placement: 'hint', limit: 3,
      give: { ko: t('ad.hintGive'), en: t('ad.hintGive') },
      onReward: function () { if (S.ctx && S.ctx.stage === 1) { applyHint(); } renderTools(); }
    }).then(function () { resumeTimer(); renderTools(); });
  }

  function isBlank() { return stateGrid().every(function (row) { return row.every(function (x) { return x === 'empty'; }); }); }
  /* 모두 지우기도 되돌릴 수 있다: 지우기 직전 판을 들고 있다가, 그 뒤에 둔 수를 다 되돌리면 다음 되돌리기로 복구 */
  function clearAll() {
    if (!S.grid || S.over || S.hearts === 0 || isBlank()) { return; }
    var before = { snap: S.grid.snapshot(), prev: S.cleared };
    S.grid.clear(); clearHint(); S.cleared = before;
    renderCrowns(); renderTools();
  }
  function undoOne() {
    if (!S.grid || S.over || S.hearts === 0) { return; }
    if (S.grid.canUndo()) { S.grid.undo(); }
    else if (S.cleared) { var k = S.cleared; S.cleared = k.prev; clearHint(); S.grid.restore(k.snap); refreshFlags(); renderCrowns(); }
    renderTools();
  }

  function renderTools() {
    var undo = $('undoBtn'), hint = $('hintBtn'), label = $('hintLabel');
    undo.disabled = S.over || !S.grid || !(S.grid.canUndo() || S.cleared);
    $('clearBtn').disabled = S.over || !S.grid || isBlank();
    var canAd = Gate.available(APP, 'hint', 3);
    if (S.mode === 'journey' && S.rules.noHint) { label.textContent = J.txt(lang(), 'hintOff'); hint.disabled = true; }
    /* 설명은 언제나 무료, 설명을 본 다음 누르면 적용(판마다 첫 번은 무료 → 저금 → 광고) */
    else if (!S.ctx || S.ctx.stage === 0) { label.textContent = t('hint.free'); hint.disabled = S.over; }
    else if (S.reveals === 0) { label.textContent = t('hint.applyFree'); hint.disabled = S.over; }
    else if (bankCanSpend()) { label.textContent = t('hint.applyBank', { n: bankGet().n }); hint.disabled = S.over; }
    else if (canAd) { label.textContent = t('hint.applyAd'); hint.disabled = S.over; }
    /* 적용이 끝나도 누르면 다음에 할 일(힌트 없이 풀면 1개 모임)을 말해 준다 */
    else { label.textContent = t('hint.capped'); hint.disabled = S.over; }
    if (S.hearts === 0) { undo.disabled = hint.disabled = $('clearBtn').disabled = true; }
    var m = $('mistakeAd'), row = $('adrow');
    var showM = !S.over && S.mistakes >= 1 && Gate.available(APP, 'mistake_undo', 1);
    m.hidden = !showM; row.hidden = !showM;
  }

  function onMistakeAd() {
    pauseTimer();
    Gate.offer({
      app: APP, placement: 'mistake_undo', limit: 1,
      give: { ko: t('ad.mistakeGive'), en: t('ad.mistakeGive') },
      onReward: function () { S.mistakes = Math.max(0, S.mistakes - 1); S.hearts = Math.min(maxHearts(), S.hearts + 1); S.grid.lock(false); renderStat(); renderCancel(); renderOut(); }
    }).then(function () { resumeTimer(); renderTools(); });
  }

  /* ---------- 끝났을 때 ---------- */

  function gradeNow() { return UI.capGrade(UI.grade(S.puzzle.size, Math.round(S.elapsed / 1000), S.mistakes, S.canceled), { assist: S.assist, zen: S.zenRun }); }
  function canceledDays() { var m = store('cx'); return m && typeof m === 'object' ? m : {}; }
  function assistDays() { var m = store('assist'); return m && typeof m === 'object' ? m : {}; }
  /* 지금 판에 걸린 친구 기록(도전 링크로 연 바로 그 판에서만) */
  function friendNow() { return S.dare && S.puzzle && S.dare.id === S.puzzle.id ? S.dare : null; }
  /* 공유 글·카드의 재료. 정답(solution)은 넣지 않는다 */
  function shareInfo() {
    var daily = S.mode === 'daily', arch = S.mode === 'archive';
    var date = arch ? S.archDate : Kit.dayKeyKST(S.now), time = Math.round(S.elapsed / 1000), friend = friendNow();
    var o = {
      lang: lang(), n: S.puzzle.size, name: daily || arch ? dayLabel(date) : boardName(),
      time: time, hints: S.hints, mistakes: fouls(), streak: daily ? log.streakInfo(S.now).count : 0,
      grade: gradeNow(), gradeName: t('grade.' + gradeNow()), regions: S.puzzle.regions, hintRows: S.hintRows,
      board: daily || arch ? 'd=' + date : 'b=' + S.puzzle.id, friend: friend, reply: !!friend,
      /* 포털에서는 github.io 주소 대신 포털 게임 페이지(모르면 주소 없이) */
      site: (P.onPortal ? (P.pageUrl || '') : BASE_URL).replace(/^https:\/\/|\/$/g, '')
    };
    o.url = P.onPortal ? (P.pageUrl || '') : Share.link(BASE_URL, o);
    return o;
  }

  /* 결과 공유: 휴대폰 공유 창(이미지+글) → 안 되면 글 복사 → 그것도 안 되면 직접 복사할 글 상자. PNG 저장은 따로 */
  function shareSay(msg) { $('shareMsg').textContent = msg; }
  function shareKind() { return friendNow() ? 'reply' : 'result'; }
  function shareTrack(name, method) { track(name, { app_id: APP, method: method, kind: shareKind() }); }
  function pngOf(canvas) { return new Promise(function (ok) { canvas.toBlob(ok, 'image/png'); }); }
  /* 카드 이미지는 결과가 뜰 때 미리 만든다: 누른 뒤에 만들면 아이폰에서 공유 창이 막힌다 */
  function prepareCard() {
    var o = shareInfo(), card = { text: Share.text(o), blob: null, file: null };
    S.card = card;
    Share.drawCard($('cardPreview'), o, UI.art);
    pngOf($('cardPreview')).then(function (blob) {
      card.blob = blob;
      try { card.file = blob && new File([blob], 'queenraged-result.png', { type: 'image/png' }); } catch (e) { card.file = null; }
    });
  }
  function saveImage() {
    var blob = S.card && S.card.blob;
    if (!blob) { shareSay(t('share.fail')); return; }
    var a = document.createElement('a'), href = URL.createObjectURL(blob);
    a.href = href; a.download = 'queenraged-result.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(href); }, 4000);
    shareSay(t('share.saved')); shareTrack('share_result', 'image');
  }
  function manualCopy(str) {
    var box = $('shareText');
    box.value = str; box.hidden = false; box.setAttribute('aria-label', Share.tr(lang(), 'manualLabel'));
    box.focus(); box.select();
    shareSay(Share.tr(lang(), 'manual')); shareTrack('share_fail', 'manual');
  }
  function copyText(str) {
    return Share.copy(str).then(function (ok) {
      if (!ok) { manualCopy(str); return; }
      shareSay(Share.tr(lang(), 'copied')); shareTrack('share_result', 'copy');
    });
  }
  function copyResult() { shareTrack('share_click', 'copy'); if (S.card) { copyText(S.card.text); } }
  function shareResult() {
    var card = S.card;
    if (!card) { return; }
    shareTrack('share_click', navigator.share ? 'native' : 'copy');
    if (!navigator.share) { copyText(card.text); return; }
    var data = { title: Share.tr(lang(), 'app'), text: card.text };
    try { if (card.file && navigator.canShare && navigator.canShare({ files: [card.file] })) { data.files = [card.file]; } } catch (e) { /* 글만 보낸다 */ }
    var failed = function (e) {
      if (e && e.name === 'AbortError') { shareTrack('share_cancel', 'native'); return; }
      copyText(card.text);
    };
    try {
      navigator.share(data).then(function () { shareSay(Share.tr(lang(), 'shared')); shareTrack('share_result', data.files ? 'share_image' : 'share_link'); }, failed);
    } catch (e) { failed(e); }
  }

  /* 결과 카드의 칭호·배지·맞대결 */
  function renderChallenge() {
    var o = shareInfo(), L = o.lang, f = o.friend, vs = $('vsPanel');
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (text != null) { e.textContent = text; } return e; }
    $('resultNick').textContent = '「' + Share.nick(o) + '」';
    $('resultBadges').replaceChildren.apply($('resultBadges'), Share.badges(o).slice(0, 2).map(function (b) { return el('li', b.good ? 'good' : '', b.icon + ' ' + b.label); }));
    $('shareBtn').textContent = Share.tr(L, 'sendShort');
    $('shareBtn').setAttribute('aria-label', Share.tr(L, 'send'));
    /* 주 버튼은 하나: 맞대결은 설욕전, 여정은 다음 스테이지, 그 밖은 한 판 더. 공유는 늘 그다음 */
    $('practiceBtn').classList.toggle('mm-btn--ghost', !!f);
    vs.hidden = !f;
    if (!f) { vs.replaceChildren(); return; }
    var v = Share.verdict(o.time, f.time), row = el('div', 'q-vs-row');
    function side(who, x, top) {
      var box = el('div', 'q-vs-side' + (top ? ' top' : ''));
      box.appendChild(el('span', '', Share.tr(L, who)));
      box.appendChild(el('b', '', fmtTime(x.time)));
      /* 옛 링크에는 친구의 힌트·실수가 없다: 모르는 것은 쓰지 않는다 */
      if (x.hints != null && x.mistakes != null) { box.appendChild(el('em', '', Share.badges({ lang: L, hints: x.hints, mistakes: x.mistakes }).map(function (b) { return b.label; }).join(' · '))); }
      return box;
    }
    row.appendChild(side('vs.me', o, v.k !== 'lose'));
    row.appendChild(side('vs.friend', f, v.k !== 'win'));
    /* 이기면 역도전장, 지면 같은 판으로 설욕전(내 최고 기록에는 넣지 않는다), 비기면 결판 도전장 */
    var btn = el('button', 'mm-btn', Share.tr(L, 'again.' + v.k));
    btn.type = 'button'; btn.id = 'revengeBtn'; btn.addEventListener('click', v.k === 'lose' ? rematch : shareResult);
    vs.replaceChildren(el('h3', '', Share.tr(L, 'vs.' + v.k, { d: v.diff < 60 ? t('goal.sec', { n: v.diff }) : fmtTime(v.diff) })), row, btn);
  }

  function rematch() {
    var p = S.puzzle;
    track('challenge_rematch', { app_id: APP });
    S.level = levelOf(p.size); startPuzzle(p, 'practice'); S.rematch = true; renderGhost();
  }

  /* 저장된 오늘 결과를 화면 상태로 — 끝낸 직후와 새로고침 뒤의 결과 카드·공유 글이 같은 값을 쓴다 */
  function useSavedDaily() {
    var d = log.daily(S.now);
    S.elapsed = d.time * 1000; S.hints = d.hints; S.mistakes = d.mistakes; S.hintRows = {};
    d.hintRows.forEach(function (r) { S.hintRows[r] = true; });
    S.canceled = !!canceledDays()[Kit.dayKeyKST(S.now)]; S.assist = !!assistDays()[Kit.dayKeyKST(S.now)]; S.lastMiss = null; renderCancel();
  }

  /* 성깔 여왕 도감(collection.js): 같은 날 같은 판은 한 번만 주므로 여러 번 불러도 된다 */
  function dexClaim() {
    if (!Dex) { return null; }
    var daily = S.mode === 'daily';
    return Dex.claim({ id: S.puzzle.id, daily: daily, day: Kit.dayKeyKST(daily ? S.now : Date.now()), mistakes: fouls(), hints: S.hints });
  }

  function finish() {
    if (S.over) { return; }
    pauseTimer(); S.over = true; S.running = false; renderGhost();
    P.gameplayStop();
    var cells = [], r;
    for (r = 0; r < S.puzzle.size; r++) { cells.push([r, S.puzzle.solution[r]]); }
    S.grid.done(cells);
    var time = Math.round(S.elapsed / 1000);
    var scored = S.mode === 'daily';
    S.lastMiss = null; renderCancel();
    if (scored && S.canceled) { var cx = canceledDays(); cx[Kit.dayKeyKST(S.now)] = 1; store('cx', cx); }
    if (scored && S.assist) { var as = assistDays(); as[Kit.dayKeyKST(S.now)] = 1; store('assist', as); }
    renderOut();
    track('game_over', { app: APP, mode: S.mode, size: S.puzzle.size, hints: S.hints, mistakes: S.mistakes });
    if (scored) {
      log.finishDaily({ time: time, hints: S.hints, mistakes: S.mistakes, hintRows: Object.keys(S.hintRows).map(Number) }, S.now);
      useSavedDaily();
    }
    /* 이어 푼 판·젠 모드 판은 내 최고 기록에 넣지 않는다 */
    if ((S.mode === 'daily' || S.mode === 'practice') && !S.assist && !S.zenRun && !S.rematch) { S.newBest = saveBest(time); }
    if (S.mode === 'archive') { saveArchive(S.archDate, { time: time, mistakes: S.mistakes, cx: S.canceled ? 1 : 0, as: S.assist ? 1 : 0 }); }
    if (S.mode === 'journey') { saveJourney(time); }
    S.bankNote = S.hints === 0 && !S.assist ? bankEarn() : null;
    if (Habit) {
      Habit.finish({
        mode: S.mode, date: Kit.dayKeyKST(scored ? S.now : Date.now()), puzzleDate: S.mode === 'archive' ? S.archDate : null,
        size: S.puzzle.size, time: time, hints: S.hints, mistakes: fouls(), goal: UI.goal[S.puzzle.size]
      });
    }
    UI.play('win'); FX.win({ lang: lang(), mistakes: fouls(), hints: S.hints });
    S.reward = dexClaim();
    /* 모찌 여왕 직소: 판을 깰 때마다 1조각 (8장 × 9조각 = 72판). 실패해도 게임은 계속 */
    S.jigsaw = null;
    if (Jz) { try { S.jigsaw = Jz.claim(); } catch (e) { S.jigsaw = null; } }
    if (friendNow()) { track('challenge_finish', { app_id: APP, outcome: Share.verdict(time, S.dare.time).k }); }
    /* 이 방문에서 실수 없이 이어 푼 판 수 */
    S.clearRun = S.mistakes || S.canceled || S.assist ? 0 : (S.clearRun || 0) + 1;
    /* 축하 카드와 겹치지 않게 판 아랫줄에 */
    if (S.clearRun >= 2) { pop('🔥×' + S.clearRun, S.grid.cellEl(S.puzzle.size - 1, Math.floor(S.puzzle.size / 2))); }
    renderTools();
    var pid = S.puzzle.id, shown = false;
    function reveal() {
      if (shown) { return; }
      shown = true; window.clearTimeout(tm);
      document.removeEventListener('pointerdown', skipFx, true); document.removeEventListener('keydown', skipFx, true);
      if (S.over && S.puzzle.id === pid) { showResult(scored); $('resultTitle').focus({ preventScroll: true }); $('resultTitle').scrollIntoView({ block: 'nearest' }); }
    }
    /* 완성 연출은 누르거나 키를 치면 건너뛴다(1.11.0): 왕관 비·축하 카드를 걷고 바로 결과 */
    function skipFx(e) { if (e.type === 'keydown' && e.key === 'Tab') { return; } FX.skip(); reveal(); }
    var tm = window.setTimeout(reveal, 1300); /* 완성 축하(fx.css 1.5초)가 걷힌 뒤에 결과 — 원탭 다음 판으로 빠르게 */
    window.setTimeout(function () { if (!shown) { document.addEventListener('pointerdown', skipFx, true); document.addEventListener('keydown', skipFx, true); } }, 150);
  }

  function showResult(scored) {
    var time = Math.round(S.elapsed / 1000);
    $('resultTitle').textContent = t(scored ? 'result.title' : 'result.practice', { lv: boardName() }) + (S.newBest ? ' · ' + t('result.newBest') : '');
    var g = gradeNow();
    $('gradeBadge').className = 'grade grade--' + g;
    $('gradeBadge').innerHTML = UI.crownSvg() + '<span></span>';
    $('gradeBadge').lastChild.textContent = t('grade.' + g);
    $('gradeWhy').textContent = g === 'gm' ? '' : S.canceled && g === 's' ? t('cx.cap') : t(g === 's' ? 'grade.next0' : 'grade.next', { g: t('grade.' + { s: 'gm', a: 's', c: 'a' }[g]), time: fmtTime(UI.goal[S.puzzle.size] * { s: 1, a: 2, c: 4 }[g]), m: { s: 0, a: 1, c: 3 }[g] });
    if (S.canceled) { $('gradeWhy').textContent = t('cx.used') + ($('gradeWhy').textContent ? ' · ' + $('gradeWhy').textContent : ''); }
    if (S.assist) { $('gradeWhy').textContent = t('out.gradeWhy'); }
    else if (S.zenRun) { $('gradeWhy').textContent = t('zen.gradeWhy'); }
    renderChallenge(); prepareCard();
    if ($('banner').classList.contains('q-dare')) { hideBanner(); }
    $('shareMsg').textContent = ''; $('shareText').hidden = true;
    $('resultBig').textContent = fmtTime(time);
    var si = log.streakInfo(S.now);
    $('resultStreak').innerHTML = UI.flameSvg() + '<span></span>';
    $('resultStreak').lastChild.textContent = scored && si.count ? t('result.streak', { n: si.count }) : '';
    $('resultStreak').hidden = !(scored && si.count);
    var bn = S.bankNote, bl = $('resultBank');
    bl.textContent = bn ? t('result.bank.' + bn.k, { n: bn.n }) : '';
    bl.hidden = !bn;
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
    if (Habit) { Habit.result(); }
    renderReward();
    var reward = null;
    if (Dex) {
      /* 방금 푼 판은 받은 그대로, 새로고침 뒤 다시 보는 오늘 판은 저장된 여왕(도감 전에 푼 판이면 지금 드림) */
      reward = S.reward || dexClaim();
      Dex.showReward($('dexReward'), reward, lang());
    }
    if (Jz) { Jz.showReward($('jigsawReward'), S.jigsaw, lang()); }
    showJourneyResult(time);
    renderJourneyEntry();
    $('result').hidden = false;
    setPlayVisible(false);
    renderHook(); renderLevels();
    $('statline').hidden = true;
    if (Growth) { Growth.result(reward); }
  }

  /* ---------- 지난 판 ---------- */

  function saveArchive(date, res) {
    var a = store('arch'), old;
    if (!a || typeof a !== 'object') { a = {}; }
    old = a[date];
    if (res.as ? !old : (!old || old.as || !(old.time <= res.time))) { a[date] = res; store('arch', a); }
  }
  /* 그날 바로 푼 기록과 나중에 다시 푼 기록 중 빠른 쪽 */
  function doneOn(date) {
    var a = store('arch'), x = a && a[date], d = log.daily(Date.parse(date + 'T03:00:00Z'));
    if (x && !(typeof x.time === 'number' && isFinite(x.time))) { x = null; }
    if (d.done && (!x || d.time <= x.time)) { x = d; }
    return x || null;
  }
  function showArchive() {
    if (!S.pack) { return; }
    pauseTimer();
    var today = Kit.dayKeyKST(Date.now());
    UI.openArchive(t, Object.keys(S.pack.byDate).filter(function (d) { return d < today; }).sort().reverse().map(function (d) {
      var x = doneOn(d), n = S.pack.byDate[d].size;
      return { date: d, label: dayLabel(d), size: n, done: x && { time: fmtTime(x.time), grade: t('grade.' + UI.grade(n, x.time, x.mistakes || 0, x.hints === undefined ? x.cx : canceledDays()[d])) } };
    }), function (d) { stashDaily(); hideBanner(); startArchive(d); });
  }
  function startArchive(date) { S.archDate = date; S.level = 'archive'; startPuzzle(S.pack.byDate[date], 'archive'); }

  /* ---------- 왕국 정복 여정 (journey.js) ---------- */

  var journeyMem = null;
  function journey() { if (!journeyMem) { journeyMem = J.clean(store('journey')); } return journeyMem; }
  /* 1.14.0 빠른 리본 [여정 12/72] [도감 5/42] [연속 N일]: 판 위 한 줄(44px). 첫 판 전에는 「오늘의 판 먼저!」만 —
     판에만 눈이 가게 하고, 첫 판을 깨면 알약들이 한 번 반짝이며 열린다. 메뉴에는 늘 있다 */
  var ribSig = '';
  function dexCount() { try { return Dex ? Object.keys(Dex.load().owned).length : 0; } catch (e) { return 0; } }
  function renderJourneyEntry() {
    var rb = $('ribbon'), si = log.streakInfo(S.now || Date.now()), pr = journey();
    var o = UI.ribbon({
      first: firstRun() && S.mode !== 'journey', jy: Object.keys(pr.s).length, jyAll: J.STAGES.length,
      dex: dexCount(), dexAll: Dex ? Dex.QUEENS.length : 0, streak: si.state === 'alive' || si.state === 'atRisk' ? si.count : 0, risk: si.state === 'atRisk'
    });
    var state = S.pack ? o.state : 'none', was = rb.getAttribute('data-state');
    /* 시계가 돌 때마다 불리므로 바뀐 것이 없으면 건드리지 않는다 */
    var sig = state + JSON.stringify(o.items) + lang() + J.current(pr).label;
    if (sig === ribSig) { return; }
    ribSig = sig;
    rb.setAttribute('data-state', state);
    $('ribFirst').hidden = state !== 'first';
    var shown = {};
    o.items.forEach(function (it) { shown[it.k] = it; });
    function pill(id, it, html, label) {
      var b = $(id);
      b.hidden = state !== 'full' || !it;
      if (b.hidden) { return; }
      b.innerHTML = html; b.setAttribute('aria-label', label);
      b.classList.toggle('q-rib--risk', !!it.risk);
    }
    var jy = shown.jy, dx = shown.dex, st = shown.st;
    pill('journeyBtn', jy, UI.crownSvg() + '<span>' + (jy ? t('rib.jy', { a: jy.a, b: jy.b }) : '') + '</span>',
      jy ? t('rib.jyA', { a: jy.a, b: jy.b }) + ', ' + J.txt(lang(), 'go', { s: J.current(pr).label }) : '');
    pill('dexPill', Dex ? dx : null, '<span>' + (dx ? t('rib.dex', { a: dx.a, b: dx.b }) : '') + '</span>', dx ? t('rib.dexA', { a: dx.a, b: dx.b }) : '');
    pill('streakPill', st, UI.flameSvg() + '<span>' + (st ? t('rib.st', { n: st.a }) : '') + '</span>', st ? t(st.risk ? 'rib.stRisk' : 'rib.stA', { n: st.a }) : '');
    /* 첫 판을 깬 바로 그 순간 한 번만 반짝(움직임 줄이기면 CSS가 끈다) */
    if (was === 'first' && state === 'full' && !store('ribNew')) { store('ribNew', 1); rb.classList.add('q-rib-new'); window.setTimeout(function () { rb.classList.remove('q-rib-new'); }, 2600); }
  }
  /* 1.14.0 결과 보상 카드: 여왕 반응 + 오늘 임무·여정·도감 막대를 한 화면에 */
  function renderReward() {
    var box = $('rewardCard'), pr = journey(), g = gradeNow();
    var o = UI.reward({ grade: g, quests: Habit && Habit.quests ? Habit.quests() : [], jy: Object.keys(pr.s).length, jyAll: J.STAGES.length, dex: dexCount(), dexAll: Dex ? Dex.QUEENS.length : 0 });
    var ch = S.mode === 'journey' && S.stage ? S.stage.ch : 0;
    function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    box.innerHTML = '<p class="q-rw-q">' + J.faceSvg(ch, o.mood) + '<span>“' + esc(t(o.say)) + '”</span></p>' +
      '<ul class="q-rw-rows" aria-label="' + esc(t('rw.label')) + '">' + o.rows.map(function (r) {
        return '<li class="q-rw-r-' + r.k + '"><span>' + esc(t('rw.' + r.k)) + '</span><i class="q-rw-bar" aria-hidden="true"><i style="width:' + r.p + '%"></i></i><b>' + r.a + '/' + r.b + '</b></li>';
      }).join('') + '</ul>';
    box.hidden = false;
  }
  function bossSay(key) {
    if (S.mode === 'journey' && S.stage.boss) { say(J.chapter(S.stage, lang()).boss + ': “' + J.chapter(S.stage, lang())[key] + '”', true); }
  }
  function startStage(st) {
    var p = S.pack && S.pack.byId[st.id];
    if (!p) { return; }
    stashDaily(); hideBanner();
    window.clearInterval(S.countdown);
    S.stage = st; S.rules = J.rules(st); S.level = 'journey';
    startPuzzle(p, 'journey');
    $('ribbon').scrollIntoView({ block: 'nearest' });
  }
  function openJourney() {
    if (!S.pack) { return; }
    pauseTimer();
    J.openMap(journey(), lang(), function (st) { if (J.resumes(S, st)) { resumeTimer(); } else { startStage(st); } }, resumeTimer);
    track('journey_map', { app_id: APP });
  }
  function saveJourney(time) {
    var got = J.starMarks(journeyRes(time), S.puzzle.size), old = journey().s[S.stage.no];
    S.firstClear = !old;
    /* 이어 푼 판은 별 1개(완주)만, 최고 시간도 바꾸지 않는다 */
    journeyMem = J.record(journey(), S.stage.no, got.n, S.assist && old ? old.t : time);
    store('journey', journeyMem);
    track('journey_clear', { app_id: APP, stage: S.stage.no, stars: got.n });
    renderJourneyEntry();
  }
  function journeyRes(time) { return { time: S.assist ? Infinity : time, mistakes: S.mistakes, hints: S.hints, canceled: S.canceled || S.assist }; }
  function showJourneyResult(time) {
    var on = S.mode === 'journey';
    $('result').classList.toggle('result--journey', on);
    $('journeyResult').hidden = !on;
    if (!on) { return; }
    $('resultTitle').textContent = S.stage.boss ? J.txt(lang(), 'winBoss', { boss: J.chapter(S.stage, lang()).boss }) : J.txt(lang(), 'win', { s: S.stage.label });
    J.renderResult($('journeyResult'), {
      stage: S.stage, res: journeyRes(time), size: S.puzzle.size, firstClear: S.firstClear, lang: lang(),
      onNext: startStage, onRetry: function () { startStage(S.stage); }, onMap: openJourney
    });
  }

  /* ---------- 진입 ---------- */

  function offerStreakRestore() {
    var si = log.streakInfo(S.now);
    if (si.state !== 'restorable' || !Gate.available(APP, 'streak_restore', 1)) { return null; }
    return {
      label: tr('ad.streak'),
      fn: function () {
        pauseTimer();
        Gate.offer({
          app: APP, placement: 'streak_restore', limit: 1,
          give: { ko: t('ad.streakGive'), en: t('ad.streakGive') },
          onReward: function () { log.restoreStreak(S.now); renderStat(); }
        }).then(function () { stashDaily(); route(); });
      }
    };
  }

  function route() {
    pauseTimer(); /* 풀던 판의 시계가 저장된 결과 위에서 계속 돌지 않게 */
    S.now = Date.now();
    hideBanner();
    if (Habit && S.pack) { Habit.refresh(); }
    renderJourneyEntry();
    if (S.loadError || !S.pack) {
      setPlayVisible(false); $('result').hidden = true;
      showBanner(tr('banner.load'), tr('btn.retry'), function () { init(); });
      $('statline').hidden = true;
      return;
    }
    $('statline').hidden = false;
    var params = new URLSearchParams(window.location.search);
    var pick = pickBoard(S.pack, S.now, params);
    /* 도전 링크(1223-4 규격 + h·m·r): t는 친구가 푼 시간(초). 링크가 가리킨 바로 그 판에만 건다 */
    var dare = Share.parseDare(params);
    if (dare && !pick.lost && pick.puzzle) {
      if (!S.dare || S.dare.id !== pick.puzzle.id) { track('challenge_open', { app_id: APP, reply: dare.reply ? 1 : 0, newcomer: firstRun() ? 1 : 0 }); }
      dare.id = pick.puzzle.id; S.dare = dare;
    }
    /* 도착 안내: 창 없이 판 위 두세 줄. 다른 안내가 없을 때만 */
    var dareLine = function () {
      var f = friendNow();
      if (!f || S.over || !$('banner').hidden) { return; }
      showBanner(function () {
        var L = lang();
        return Share.tr(L, f.reply ? 'dare.replyHead' : 'dare.head', { time: fmtTime(f.time) }) + '\n' + Share.tr(L, 'dare.ask') +
          (firstRun() ? '\n' + Share.tr(L, 'dare.rule') : '');
      });
      $('banner').classList.add('q-dare');
    };
    if (pick.mode === 'past') {
      setPlayVisible(false); $('result').hidden = true;
      showBanner(tr('banner.past'), tr('btn.today'), goToday);
      renderStat();
      return;
    }
    if (pick.mode === 'archive') { startArchive(pick.date); dareLine(); return; }
    if (pick.mode === 'shared') { S.level = levelOf(pick.puzzle.size); startPuzzle(pick.puzzle, 'practice'); dareLine(); return; }
    if (pick.mode === 'done') {
      pauseTimer(); S.level = 'daily';
      S.puzzle = pick.puzzle; S.mode = 'daily'; S.over = true; S.bankNote = null; S.reward = null; S.jigsaw = null;
      useSavedDaily();
      showResult(true); /* 이미 푼 사람이 친구 링크로 오면 결과 카드의 맞대결이 두 기록을 나란히 보여 준다 */
      return;
    }
    if (pick.mode === 'out') {
      showBanner(tr('banner.out'));
      $('bannerBtn').hidden = true; S.banner[1] = null; S.level = levelOf(pick.puzzle.size);
      startPuzzle(pick.puzzle, 'practice');
      return;
    }
    var restore = offerStreakRestore();
    if (restore) { showBanner(function () { return t('stat.streak', { n: log.streakInfo(S.now).count }); }, null, null, restore); }
    else if (pick.lost) { showBanner(tr('banner.lost')); }
    startPuzzle(pick.puzzle, 'daily');
    unstash();
    dareLine();
  }

  function init() {
    if (!S.pack) { S.loading = true; setPlayVisible(false); showBanner(tr('banner.loading')); }
    loadPack().then(function (p) {
      S.loading = false;
      if (p.error) { S.loadError = true; S.pack = null; track('load_error', { app_id: APP }); } else { S.loadError = false; S.pack = p; }
      route();
    });
  }

  function practiceNow(lv) {
    if (!S.pack) { return; }
    window.clearInterval(S.countdown);
    hideBanner();
    S.level = LEVELS[lv] ? lv : (LEVELS[S.level] ? S.level : levelOf(S.puzzle.size));
    startPuzzle(nextPractice(S.pack, S.level), 'practice');
  }

  /* 첫 방문 한 번만 3컷 튜토리얼. 규칙 창은 언제든 「? 규칙」으로 연다(열려 있는 동안 시간 멈춤) */
  function maybeTour() {
    /* 도전 링크로 온 사람은 창 없이 바로 판부터(규칙은 도착 안내 한 줄과 「? 규칙」) */
    if (Share.parseDare(new URLSearchParams(window.location.search))) { return; }
    if (store('tour') || log.plays() > 0) { return; }
    store('tour', 1);
    /* 첫 방문에 오늘 판이 6×6 이상이면 쉬운 판부터 시작하는 길을 함께 준다 */
    UI.openTour(t, null, S.mode === 'daily' && S.puzzle.size > 5 ? function () { goLevel('easy'); } : null);
  }

  /* ---------- 이벤트 ---------- */

  if (Habit) {
    Habit.init({
      log: log, lang: lang, goal: UI.goal, dayKey: function () { return Kit.dayKeyKST(Date.now()); },
      sizeOf: function (d) { var p = S.pack && S.pack.byDate[d]; return p ? p.size : null; },
      bankAdd: bankAdd, bankCount: function () { return bankGet().n; },
      onBank: function () { if (S.puzzle && S.grid) { renderTools(); } },
      pause: pauseTimer
    });
  }

  $('crownIcon').innerHTML = UI.crownSvg();
  Comfort.mount({ t: t, get: function (r, c) { return S.grid && S.grid.get(r, c); }, say: function (m) { say(m); }, pause: pauseTimer });
  $('cxBtn').addEventListener('click', cancelMistake);
  $('outCx').addEventListener('click', cancelMistake);
  $('outGo').addEventListener('click', continueBoard);
  $('outReset').addEventListener('click', restartBoard);
  $('chips').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) { return; }
    if (b.id === 'zenBtn') { toggleZen(); return; }
    setMode(b.getAttribute('data-mode'));
  });
  /* 데스크톱 오른쪽 클릭: 빈칸 ↔ × 바로 바꾸기(왕관은 그대로). 브라우저 메뉴는 판 위에서만 막는다.
     손가락으로 길게 누를 때 뜨는 메뉴도 막지만 칸은 바꾸지 않는다(끌기·탭과 겹치지 않게) */
  $('board').addEventListener('contextmenu', function (e) {
    e.preventDefault();
    if (e.pointerType && e.pointerType !== 'mouse') { return; }
    var el = e.target.closest && e.target.closest('.mmg-cell');
    if (!el || !S.grid || S.over || S.grid.isLocked()) { return; }
    var r = +el.getAttribute('data-r'), c = +el.getAttribute('data-c'), now = S.grid.get(r, c);
    if (now === 'place') { return; }
    S.grid.set(r, c, now === 'mark' ? 'empty' : 'mark', 'tap');
  });
  $('levels').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) { goLevel(b.getAttribute('data-lv')); }
  });
  $('rulesBtn').addEventListener('click', function () { pauseTimer(); UI.openRules(t); });
  $('helpDlg').addEventListener('close', resumeTimer);
  function renderSound() { $('sndBtn').setAttribute('aria-pressed', UI.soundOn() ? 'true' : 'false'); }
  $('sndBtn').addEventListener('click', function () { UI.setSound(!UI.soundOn()); if (window.QueenAudio) { QueenAudio.setEnabled(UI.soundOn()); } renderSound(); UI.play('crown'); });
  renderSound();
  S.auto = store('auto') !== 0; renderAuto();
  S.inMode = UI.modeOf(store('mode')); S.zen = store('zen') === 1;
  $('autoBtn').addEventListener('click', toggleAuto);
  $('archBtn').addEventListener('click', showArchive);
  if (Dex) { $('dexBtn').addEventListener('click', function () { pauseTimer(); Dex.openBook(lang(), resumeTimer); }); }
  if (Jz) { $('jigsawBtn').addEventListener('click', function () { pauseTimer(); Jz.openGallery(lang(), resumeTimer); }); }
  $('archBtn2').addEventListener('click', showArchive);
  $('saveBtn').addEventListener('click', saveImage);
  $('shareBtn').addEventListener('click', shareResult);
  $('copyBtn').addEventListener('click', copyResult);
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
  $('journeyBtn').addEventListener('click', openJourney);
  $('ghostBar').addEventListener('click', function () { store('ghostOff', store('ghostOff') ? 0 : 1); renderGhost(); });
  if (Dex) { $('dexPill').addEventListener('click', function () { pauseTimer(); Dex.openBook(lang(), resumeTimer); }); }
  if (Habit) { $('streakPill').addEventListener('click', function () { Habit.open(); }); }

  /* 메뉴: 내 기록·도감·지난 판·편의 설정 버튼을 한 창에 모은다. 버튼 요소를 옮기기만 해서 각 파일의 동작은 그대로다.
     창을 먼저 닫고(capture) 항목을 실행해야 다음 창을 닫았을 때 초점이 메뉴 버튼으로 돌아온다 */
  function mountMenu() {
    var d = $('menuDlg'), before = d.querySelector('#dexBtn'), end = d.querySelector('.q-btns');
    function adopt(id, key, at) {
      var b = $(id);
      if (!b) { return; }
      b.className = 'q-item'; b.removeAttribute('title'); b.setAttribute('aria-describedby', id + 'Desc');
      b.insertAdjacentHTML('beforeend', '<span><b data-i18n="menu.' + key + '">' + t('menu.' + key) + '</b><small id="' + id + 'Desc" data-i18n="menu.' + key + 'Note">' + t('menu.' + key + 'Note') + '</small></span>');
      at.parentNode.insertBefore(b, at);
    }
    adopt('habitBtn', 'habit', before); adopt('cfBtn', 'cf', end);
    Array.prototype.forEach.call(d.querySelectorAll('[data-i18n$="Note"]'), function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $('menuJourney').insertAdjacentHTML('afterbegin', UI.crownSvg());
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('button')) { d.close(); } }, true);
    /* 고른 항목이 다른 창을 열었으면 시간은 계속 멈춰 둔다 */
    d.addEventListener('close', function () { if (!document.querySelector('dialog[open]')) { resumeTimer(); } });
    $('menuBtn').addEventListener('click', function () { pauseTimer(); d.showModal(); $('menuTitle').focus({ preventScroll: true }); });
    $('menuJourney').addEventListener('click', openJourney);
  }
  mountMenu();

  document.addEventListener('monomint:langchange', function () {
    if (S.loading) { showBanner(tr('banner.loading')); return; }
    if ($('helpDlg').open) { $('helpDlg').close(); }
    if ($('jyDlg') && $('jyDlg').open) { $('jyDlg').close(); }
    if ($('jzDlg') && $('jzDlg').open) { $('jzDlg').close(); }
    if (S.grid && !S.over) {
      /* 설명을 보던 중이면 새 언어로 다시 말해 준다 */
      var keep = S.ctx && S.ctx.stage === 1 ? S.ctx : null;
      buildGrid(S.grid.snapshot()); clearHint();
      if (keep) { S.ctx = keep; decorate(); say(reasonText(keep.h)); }
      if (!S.started) { firstGuide(); }
    }
    if (!$('banner').hidden && S.banner) {
      var dare = $('banner').classList.contains('q-dare');
      showBanner.apply(null, S.banner);
      $('banner').classList.toggle('q-dare', dare);
    }
    renderStat(); renderTools();
    if (S.grid && !S.over) { mountHud(); }
    if (!$('result').hidden && S.puzzle) { showResult(S.mode === 'daily' && log.daily(S.now).done); }
  });

  if (Growth) { Growth.init({ lang: lang, dayKey: function () { return Kit.dayKeyKST(Date.now()); }, base: BASE_URL, portal: P, legacy: !firstRun() }); }

  /* 테스트·QA용 읽기 전용 손잡이 */
  window.QueenrageDebug = { state: function () { return S; }, pickBoard: pickBoard };

  init();
})();
