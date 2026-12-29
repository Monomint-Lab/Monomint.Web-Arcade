/* MonoMint · NO.21 고양이 상자 — 화면·입력·저장. 규칙은 engine.js, 그림은 chars.js */
(function () {
  'use strict';
  var E = window.CatBox, C = window.CatChars, Kit = window.MMKit, Ad = window.MMAdGate;
  var APP = '21-cat-box', SAVE = 'mm.catbox.v1';
  var $ = function (id) { return document.getElementById(id); };
  var log = Kit.log(APP, { tz: 'KST', lowerIsBetter: true });

  function t(key, vars) {
    var lang = window.MonoMintI18n ? window.MonoMintI18n.lang : 'ko';
    var dict = window.MM_I18N[lang] || window.MM_I18N.ko;
    return String(dict[key] || window.MM_I18N.ko[key] || key).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }
  function track(name, params) { try { if (window.gtag) { window.gtag('event', name, params); } } catch (e) { /* 무시 */ } }

  var store = {};
  try { store = JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch (e) { store = {}; }
  if (!store.n) { store.n = {}; }
  if (!store.run) { store.run = {}; }
  function persist() { try { localStorage.setItem(SAVE, JSON.stringify(store)); } catch (e) { /* 저장 불가여도 진행 */ } }

  var mode, st, P, placed, order, sel, flagged, softUsed, bigUsed, started, won, runKey, mute = !!store.mute;
  /* 플레이 시간(ms): 실제로 풀 때만 쌓는다. 탭이 숨겨졌거나 힌트 창이 열린 동안은 멈춘다 */
  var played = 0, clockAt = 0, live = false;

  function puzzle() {
    if (mode === 0) { var day = Kit.dayKeyKST(); var d = E.daily(day); return { stage: d.stage, seed: d.seed, key: 'd' + day }; }
    var p = E.practice(mode, store.n[mode] || 0);
    return { stage: p.stage, seed: p.seed, key: 'p' + mode + ':' + (store.n[mode] || 0) };
  }
  function load(next) {
    if (placed) { accrue(); live = false; save(); }
    mode = next; store.mode = mode;
    var pz = puzzle(); runKey = pz.key; st = E.STAGES[pz.stage - 1];
    P = E.make(st.id, pz.seed);
    var run = store.run[mode];
    if (run && run.key === runKey && run.placed.length === P.length) {
      placed = run.placed; order = run.order; softUsed = run.soft; bigUsed = run.big; started = run.started; won = run.won; played = run.played || 0;
      run.shapes.forEach(function (s, i) { P[i].shape = s; });
    } else {
      placed = P.map(function () { return null; }); order = []; softUsed = 0; bigUsed = 0; started = 0; won = 0; played = 0;
    }
    sel = null; flagged = -1;
    closeSheets();
    if (Ad) { Ad.resetRound(APP); }
    render();
    if (won) { showWin(); }
  }
  function save() {
    accrue();
    store.run[mode] = { key: runKey, placed: placed, order: order, soft: softUsed, big: bigUsed, started: started, won: won, played: Math.round(played), shapes: P.map(function (p) { return p.shape; }) };
    persist();
  }

  /* ---------- 그리기 ---------- */
  function cellSize() {
    var w = (Math.min(window.innerWidth, 390) - 48) / st.W;
    var h = (window.innerHeight * (window.innerHeight < 700 ? 0.42 : 0.45)) / st.H;
    return Math.floor(Math.max(24, Math.min(56, w, h)));
  }
  function spot(x, y) { return t('cell', { r: y + 1, c: x + 1 }); }
  function render() {
    var n = cellSize(), md = E.moods(st.W, st.H, placed), x, y;
    var s = '<svg width="' + st.W * n + '" height="' + st.H * n + '" role="group" aria-label="' + t('a11y.board') + '">';
    for (y = 0; y < st.H; y++) {
      for (x = 0; x < st.W; x++) {
        s += '<rect class="cell" tabindex="0" role="button" aria-label="' + spot(x, y) + '" data-x="' + x + '" data-y="' + y + '" x="' + (x * n + 2) + '" y="' + (y * n + 2) + '" width="' + (n - 4) + '" height="' + (n - 4) + '" rx="7"/>';
      }
    }
    placed.forEach(function (c, i) {
      if (c) { s += '<g data-p="' + i + '">' + C.draw(c, n, C.FUR[i % C.FUR.length], i, won ? 'love' : (i === flagged ? 'grumpy' : md[i])) + '</g>'; }
    });
    $('board').innerHTML = s + '</svg>';

    var rest = placed.filter(function (c) { return !c; }).length;
    var streak = log.streak();
    $('stat').textContent = t('left', { n: rest }) + (mode === 0 && streak ? ' · ' + t('streak', { n: streak }) : '');
    $('turnBtn').hidden = !st.rotate;
    $('dayBtn').setAttribute('aria-pressed', mode === 0);
    $('stageSel').innerHTML = [0].concat(E.STAGES.map(function (s) { return s.id; })).map(function (m) {
      return '<option value="' + m + '"' + (m === mode ? ' selected' : '') + (m ? '' : ' disabled') + '>' + (m ? t('tab.stage', { n: m }) : t('tab.pick')) + '</option>';
    }).join('');
    $('outBtn').disabled = !order.length || !!won;
    $('restartBtn').disabled = !order.length;
    $('hintBtn').disabled = !!won;
    $('sndBtn').textContent = mute ? '✕' : '♪';
    $('sndBtn').setAttribute('aria-pressed', !mute);
    renderTray();
  }
  function bounds(shape) {
    return { w: Math.max.apply(null, shape.map(function (c) { return c[0]; })) + 1, h: Math.max.apply(null, shape.map(function (c) { return c[1]; })) + 1 };
  }
  function catSvg(i, m, mood, cls) {
    var b = bounds(P[i].shape);
    return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' width="' + b.w * m + '" height="' + b.h * m + '" aria-hidden="true">' + C.draw(P[i].shape, m, C.FUR[i % C.FUR.length], i, mood) + '</svg>';
  }
  var trayM = 30;
  function renderTray(idle) {
    var tray = $('tray');
    function fill(m) {
      tray.innerHTML = P.map(function (p, i) {
        if (placed[i]) { return ''; }
        var mood = sel === i ? 'wow' : (idle && idle.i === i ? idle.mood : 'wait');
        return '<button type="button" class="pc" data-i="' + i + '" aria-pressed="' + (sel === i) + '" aria-label="' + t('cat', { n: i + 1, s: p.shape.length }) + '">' + catSvg(i, m, mood) + '</button>';
      }).join('');
    }
    /* 남은 고양이가 첫 화면에 다 들어가는 가장 큰 크기. 칸(tray)은 늘어나므로 내용 높이를 잰다 */
    var room = window.innerHeight - tray.getBoundingClientRect().top - window.pageYOffset - 6;
    for (trayM = 30; trayM > 12; trayM -= 2) {
      fill(trayM);
      var list = tray.children;
      if (!list.length) { return; }
      var top = Infinity, bottom = 0;
      for (var i = 0; i < list.length; i++) { var r = list[i].getBoundingClientRect(); top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); }
      if (bottom - top <= room) { return; }
    }
    fill(trayM);
  }

  /* ---------- 효과 ---------- */
  var ac;
  function sound(f0, f1, d, type) {
    if (mute) { return; }
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), g = ac.createGain(), now = ac.currentTime;
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + d);
      g.gain.setValueAtTime(0.12, now); g.gain.exponentialRampToValueAtTime(0.001, now + d);
      o.connect(g).connect(ac.destination); o.start(now); o.stop(now + d);
    } catch (e) { /* 소리 없이 진행 */ }
  }
  function buzz(p) { if (!mute && navigator.vibrate) { navigator.vibrate(p); } }
  function burst(x, y, list) {
    for (var i = 0; i < 10; i++) {
      var s = document.createElement('i');
      s.className = 'bit'; s.setAttribute('aria-hidden', 'true'); s.textContent = list[i % list.length];
      s.style.left = x + 'px'; s.style.top = y + 'px';
      s.style.setProperty('--x', Math.cos(i * 0.63) * (40 + i % 3 * 18) + 'px');
      s.style.setProperty('--y', Math.sin(i * 0.63) * (40 + i % 3 * 18) + 'px');
      document.body.appendChild(s);
      setTimeout(s.remove.bind(s), 700);
    }
  }
  function say(text, x, y) {
    Array.prototype.forEach.call(document.querySelectorAll('.say'), function (e) { e.remove(); });
    var s = document.createElement('b');
    s.className = 'say'; s.setAttribute('role', 'status'); s.textContent = text;
    s.style.left = Math.max(70, Math.min(window.innerWidth - 70, x)) + 'px'; s.style.top = Math.max(20, y) + 'px';
    document.body.appendChild(s);
    setTimeout(s.remove.bind(s), 900);
  }
  function catBox(i) {
    var el = $('board').querySelector('[data-p="' + i + '"]');
    var r = (el || $('board')).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top, cy: r.top + r.height / 2 };
  }
  function react(i) {
    var m = E.moods(st.W, st.H, placed)[i], p = catBox(i), lines = t('mood.' + m).split('|');
    say(lines[Math.random() * lines.length | 0], p.x, p.y - 30);
    burst(p.x, p.cy, m === 'love' || m === 'corner' ? ['♥', '✨'] : m === 'lonely' ? ['💧'] : ['🐾', '✨']);
    if (m === 'love' || m === 'corner') { sound(500, 800, 0.25); } else if (m === 'lonely') { sound(600, 380, 0.3); } else { sound(420, 520, 0.18); }
  }
  function refuse(x, y) {
    say(t('say.no'), x, y - 40); burst(x, y, ['💨']); sound(220, 90, 0.25, 'sawtooth'); buzz([30, 30, 30]);
    var b = $('board'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
  }

  /* ---------- 행동 ---------- */
  /* 플레이 시간 계산: live인 동안의 경과만 더한다. 상태가 바뀌기 전에 accrue, 바뀐 뒤 syncLive */
  function accrue() { var now = Date.now(); if (live) { played += now - clockAt; } clockAt = now; }
  function wantLive() { return !!started && !won && !document.hidden && $('hsheet').hidden; }
  function syncLive() { accrue(); live = wantLive(); }
  function resetClock() { live = false; played = 0; clockAt = Date.now(); }
  function begin() {
    if (!started) { started = 1; syncLive(); track('game_start', { app_id: APP, mode: mode ? 'practice' : 'daily' }); }
  }
  function put(i, x, y, grab, px, py) {
    var cells = E.fitAt(st.W, st.H, placed, P[i].shape, x, y, grab);
    if (!cells) { refuse(px, py); return; }
    begin();
    placed[i] = cells; order.push(i); sel = null; flagged = -1; buzz(15);
    finishOrSave();
    if (!won) { react(i); }
  }
  function take(i) {
    placed[i] = null; order = order.filter(function (j) { return j !== i; }); sel = i; flagged = -1;
    save(); render();
  }
  function finishOrSave() {
    if (placed.every(Boolean)) {
      accrue();
      won = Math.max(1, Math.round(played / 1000));
      syncLive();
      if (mode === 0) { log.add(won); }
      track('game_over', { app_id: APP, mode: mode ? 'practice' : 'daily', stage: st.id, hints: softUsed + bigUsed });
    }
    save(); render();
    if (won) { sound(500, 900, 0.5); buzz([30, 40, 30]); burst(window.innerWidth / 2, window.innerHeight / 3, ['♥', '✨', '🐾']); showWin(); }
  }
  function timeText(sec) { return t('time', { m: sec / 60 | 0, s: sec % 60 }); }
  function showWin() {
    $('winLine').textContent = t('win.line', { n: P.length, t: timeText(won) });
    $('nextBtn').hidden = mode === 0;
    $('nextBtn').textContent = t('win.next');
    $('stageBtn').hidden = mode === E.STAGES.length;
    $('stageBtn').textContent = t('win.stage');
    Kit.shareBar($('shareBar'), function () {
      var name = mode ? t('tab.stage', { n: mode }) : t('tab.daily') + ' ' + runKey.slice(1);
      var url = location.href.replace(/[?#].*$/, '');
      var text = t('share.text', { name: name, n: P.length, t: timeText(won) });
      return { id: APP, app: t('h1'), title: t('h1'), url: url, lines: [name, t('win.line', { n: P.length, t: timeText(won) })], shareText: text + ' ' + url, draw: drawShare };
    }, { copy: true });
    $('win').hidden = false;
    $('winTitle').focus();
  }
  /* 결과 이미지: 상자 색으로 직접 그린다(정답 자리는 담지 않음) */
  function drawShare(cv) {
    cv.width = cv.height = 1080;
    var c = cv.getContext('2d');
    c.fillStyle = '#f7e7d3'; c.fillRect(0, 0, 1080, 1080);
    c.fillStyle = '#c48a4f'; c.fillRect(140, 300, 800, 520);
    c.fillStyle = '#8a5a2f'; c.fillRect(180, 340, 720, 440);
    c.textAlign = 'center'; c.fillStyle = '#3a2417';
    c.font = '800 80px sans-serif'; c.fillText(t('h1'), 540, 180);
    c.font = '150px sans-serif'; c.fillText('🐱📦', 540, 610);
    c.font = '700 48px sans-serif'; c.fillText(t('win.line', { n: P.length, t: timeText(won) }), 540, 920);
    c.font = '500 34px sans-serif'; c.fillText('MonoMint', 540, 1010);
  }

  /* ---------- 힌트 ---------- */
  function closeSheets() { $('hsheet').hidden = true; $('win').hidden = true; syncLive(); }
  function softLeft() { return st.soft < 0 ? Infinity : st.soft - softUsed; }
  function openHints() {
    var soft = softLeft(), big = st.big - bigUsed;
    $('softLeft').textContent = st.soft < 0 ? t('h.free') : t('h.left', { n: soft });
    $('softBtn').disabled = soft <= 0;
    /* 광고 공급자가 없으면 큰 힌트는 숨긴다(가짜 광고 화면 없음) */
    $('bigBtn').hidden = !(Ad && big > 0 && Ad.available(APP, 'hint_big', st.big));
    $('bigLeft').textContent = t('h.left', { n: big });
    $('hsheet').hidden = false;
    syncLive();
  }
  function smallHint() {
    closeSheets();
    if (softLeft() <= 0) { return; }
    begin(); softUsed++;
    var w = E.wrong(st.id, P, placed, order);
    if (w.bad.length) {
      flagged = w.bad[w.bad.length - 1]; save(); render();
      var p = catBox(flagged);
      say(t('say.tight'), p.x, p.y - 20); burst(p.x, p.cy, ['💢', '💨']); sound(260, 110, 0.3, 'sawtooth');
    } else {
      var rest = P.map(function (x, i) { return i; }).filter(function (i) { return !placed[i]; })
        .sort(function (a, b) { return P[b].shape.length - P[a].shape.length; });
      sel = rest[0]; save(); render();
      var el = $('tray').querySelector('[data-i="' + sel + '"]').getBoundingClientRect();
      say(t('say.first'), el.left + el.width / 2, el.top - 10); sound(500, 800, 0.25);
    }
  }
  function seatOne() {
    var w = E.wrong(st.id, P, placed, order), full = E.solve(st.id, P, w.base);
    if (!full) { return; }
    begin(); bigUsed++;
    w.bad.forEach(function (i) { placed[i] = null; });
    order = order.filter(function (i) { return w.bad.indexOf(i) < 0; });
    var k = sel !== null && !placed[sel] ? sel : P.map(function (x, i) { return i; }).filter(function (i) { return !placed[i]; })
      .sort(function (a, b) { return P[b].shape.length - P[a].shape.length; })[0];
    placed[k] = full[k]; P[k].shape = E.norm(full[k]); order.push(k); sel = null; flagged = -1;
    finishOrSave();
    if (!won) { var p = catBox(k); say(t('say.seat'), p.x, p.y - 20); burst(p.x, p.cy, ['♥', '✨']); sound(500, 900, 0.35); }
  }
  function bigHint() {
    closeSheets();
    if (!Ad || bigUsed >= st.big) { return; }
    Ad.offer({ app: APP, placement: 'hint_big', limit: st.big, give: { ko: window.MM_I18N.ko['h.give'], en: window.MM_I18N.en['h.give'] }, onReward: seatOne });
  }

  /* ---------- 입력 ---------- */
  var drag = null, skipClick = false;
  function cellUnder(x, y) {
    var el = document.elementFromPoint(x, y);
    if (el && el.closest && el.closest('#board')) {
      var r = $('board').querySelector('svg').getBoundingClientRect(), n = r.width / st.W;
      var cx = Math.floor((x - r.left) / n), cy = Math.floor((y - r.top) / n);
      if (cx >= 0 && cx < st.W && cy >= 0 && cy < st.H) { return [cx, cy]; }
    }
    return null;
  }
  $('tray').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.pc');
    if (!b || won || drag || !e.isPrimary) { return; }
    var i = +b.getAttribute('data-i'), r = b.querySelector('svg').getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left) / trayM), gy = Math.floor((e.clientY - r.top) / trayM), grab = null;
    P[i].shape.forEach(function (c, k) { if (c[0] === gx && c[1] === gy) { grab = k; } });
    drag = { i: i, x: e.clientX, y: e.clientY, grab: grab == null ? 0 : grab, ghost: null, id: e.pointerId, fromBoard: false };
  });
  /* 상자 안 고양이도 끌어서 꺼낸다. 10px 전에 놓으면 탭(click)으로 꺼낸다 */
  $('board').addEventListener('pointerdown', function (e) {
    var g = e.target.closest && e.target.closest('[data-p]');
    if (!g || won || drag || !e.isPrimary) { return; }
    drag = { i: +g.getAttribute('data-p'), x: e.clientX, y: e.clientY, grab: 0, ghost: null, id: e.pointerId, fromBoard: true };
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) { return; }
    if (!drag.ghost) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 10) { return; }
      var holder = document.createElement('div');
      holder.innerHTML = catSvg(drag.i, cellSize(), 'wow', 'ghost');
      drag.ghost = holder.firstChild; document.body.appendChild(drag.ghost);
    }
    var n = cellSize(), c = P[drag.i].shape[drag.grab];
    drag.ghost.style.left = (e.clientX - (c[0] + 0.5) * n) + 'px';
    drag.ghost.style.top = (e.clientY - (c[1] + 0.5) * n - 40) + 'px';
  });
  function cancelDrag() {
    if (!drag) { return; }
    var d = drag; drag = null;
    if (d.ghost) { d.ghost.remove(); skipClick = true; setTimeout(function () { skipClick = false; }, 50); }
  }
  function drop(e) {
    if (!drag || e.pointerId !== drag.id) { return; }
    var d = drag; drag = null;
    if (!d.ghost) { return; }
    d.ghost.remove(); skipClick = true; setTimeout(function () { skipClick = false; }, 50);
    /* 취소(pointercancel)는 아무것도 바꾸지 않는다 */
    if (e.type !== 'pointerup') { return; }
    var at = cellUnder(e.clientX, e.clientY - 40);
    if (!d.fromBoard) { if (at) { put(d.i, at[0], at[1], d.grab, e.clientX, e.clientY - 40); } return; }
    /* 상자 안 고양이: 먼저 빼 두고, 놓을 자리가 안 맞으면 원래 자리로 되돌린다 */
    var keep = placed[d.i], keepOrder = order.slice();
    placed[d.i] = null; order = order.filter(function (j) { return j !== d.i; });
    if (at && E.fitAt(st.W, st.H, placed, P[d.i].shape, at[0], at[1], d.grab)) { put(d.i, at[0], at[1], d.grab, e.clientX, e.clientY - 40); return; }
    if (at) { placed[d.i] = keep; order = keepOrder; refuse(e.clientX, e.clientY - 40); render(); return; }
    /* 상자 밖에 놓으면 바구니로 나와 선택된다 */
    sel = d.i; flagged = -1; save(); render();
  }
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
  /* 끄는 중 앱 전환·Esc: 놓지 않은 것으로 되돌린다 */
  window.addEventListener('blur', cancelDrag);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { cancelDrag(); } syncLive(); save(); });

  function onCell(el, px, py) {
    if (sel === null || won) { return; }
    put(sel, +el.getAttribute('data-x'), +el.getAttribute('data-y'), null, px, py);
  }
  document.addEventListener('click', function (e) {
    if (skipClick) { return; }
    var el = e.target, b = el.closest && el.closest('button');
    var cat = el.closest && el.closest('#board [data-p]');
    if (cat) { if (!won) { take(+cat.getAttribute('data-p')); } return; }
    if (el.classList.contains('cell')) { onCell(el, e.clientX, e.clientY); return; }
    if (!b) { return; }
    if (b.classList.contains('pc')) { sel = +b.getAttribute('data-i'); renderTray(); sound(700, 950, 0.12); }
    else if (b.id === 'dayBtn') { load(0); persist(); }
    else if (b.id === 'outBtn') { if (order.length) { take(order[order.length - 1]); } }
    else if (b.id === 'restartBtn') { placed = P.map(function () { return null; }); order = []; sel = null; flagged = -1; won = 0; started = 0; resetClock(); closeSheets(); save(); render(); }
    else if (b.id === 'turnBtn') { if (sel !== null) { P[sel].shape = E.rot(P[sel].shape); save(); renderTray(); } }
    else if (b.id === 'hintBtn') { openHints(); }
    else if (b.id === 'softBtn') { smallHint(); }
    else if (b.id === 'bigBtn') { bigHint(); }
    else if (b.id === 'closeBtn') { closeSheets(); }
    else if (b.id === 'winClose') { $('win').hidden = true; }
    else if (b.id === 'nextBtn') { store.n[mode] = (store.n[mode] || 0) + 1; load(mode); save(); }
    else if (b.id === 'stageBtn') { load(mode + 1); persist(); }
    else if (b.id === 'sndBtn') { mute = !mute; store.mute = mute; persist(); render(); }
  });
  $('stageSel').addEventListener('change', function (e) { load(+e.target.value); persist(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { cancelDrag(); closeSheets(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('cell')) {
      e.preventDefault();
      var r = e.target.getBoundingClientRect();
      onCell(e.target, r.left + r.width / 2, r.top + r.height / 2);
    }
  });

  /* 기다리는 고양이가 가끔 하품·윙크 */
  setInterval(function () {
    if (drag || won || document.hidden || !$('hsheet').hidden || $('tray').contains(document.activeElement)) { return; }
    var rest = P.map(function (x, i) { return i; }).filter(function (i) { return !placed[i] && i !== sel; });
    if (rest.length) { renderTray({ i: rest[Math.random() * rest.length | 0], mood: Math.random() < 0.5 ? 'yawn' : 'wink' }); }
  }, 2600);

  var timer;
  window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(render, 100); });
  /* 열려 있는 결과·힌트 창과 말풍선도 새 언어로 다시 그린다 */
  window.addEventListener('monomint:langchange', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.say'), function (e) { e.remove(); });
    render();
    if (won && !$('win').hidden) { showWin(); }
    if (!$('hsheet').hidden) { openHints(); }
  });
  load(typeof store.mode === 'number' && store.mode >= 0 && store.mode <= E.STAGES.length ? store.mode : 0);
}());
