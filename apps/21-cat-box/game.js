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

  var mode, st, P, placed, order, sel, flagged, softUsed, bigUsed, started, won, runKey, combo = 0, guide = null, mute = !!store.mute;

  /* 도전 링크 ?vs=초&p=판. 형식이 틀리거나 지난 날짜의 오늘 상자면 무시한다 */
  var chal = (function () {
    var q = new URLSearchParams(location.search), vs = q.get('vs') || '', p = q.get('p') || '';
    var m = /^(?:d(\d{4}-\d{2}-\d{2})|p([1-9]\d?):(\d{1,4}))$/.exec(p);
    if (!/^[1-9]\d{0,4}$/.test(vs) || !m) { return null; }
    if (m[1]) { return m[1] === Kit.dayKeyKST() ? { vs: +vs, key: p, mode: 0 } : null; }
    return +m[2] <= E.STAGES.length ? { vs: +vs, key: p, mode: +m[2], n: +m[3] } : null;
  }());
  function facing() { return chal && chal.key === runKey; }

  function puzzle() {
    if (mode === 0) { var day = Kit.dayKeyKST(); var d = E.daily(day); return { stage: d.stage, seed: d.seed, key: 'd' + day }; }
    var p = E.practice(mode, store.n[mode] || 0);
    return { stage: p.stage, seed: p.seed, key: 'p' + mode + ':' + (store.n[mode] || 0) };
  }
  function load(next) {
    mode = next; store.mode = mode;
    var pz = puzzle(); runKey = pz.key; st = E.STAGES[pz.stage - 1];
    P = E.make(st.id, pz.seed);
    var run = store.run[mode];
    if (run && run.key === runKey && run.placed.length === P.length) {
      placed = run.placed; order = run.order; softUsed = run.soft; bigUsed = run.big; started = run.started; won = run.won;
      run.shapes.forEach(function (s, i) { P[i].shape = s; });
    } else {
      placed = P.map(function () { return null; }); order = []; softUsed = 0; bigUsed = 0; started = 0; won = 0;
    }
    sel = null; flagged = -1; combo = 0; guide = null;
    /* 첫 방문: 글 없이 고양이 하나와 들어갈 칸을 짚어 준다(돌리지 않아도 되는 조각만) */
    if (!store.seen && !order.length && !won) {
      var full = E.solve(st.id, P, placed);
      P.some(function (p, i) {
        if (full && String(E.norm(full[i])) === String(E.norm(p.shape))) { guide = { i: i, cells: full[i] }; }
        return !!guide;
      });
    }
    closeSheets();$('board').classList.remove('cheer', 'shake');
    if (Ad) { Ad.resetRound(APP); }
    render();
    if (won) { $('board').classList.remove('shake'); $('board').classList.add('cheer'); showWin(); }
  }
  function save() {
    store.run[mode] = { key: runKey, placed: placed, order: order, soft: softUsed, big: bigUsed, started: started, won: won, shapes: P.map(function (p) { return p.shape; }) };
    persist();
  }

  /* ---------- 그리기 ---------- */
  function cellSize() {
    var w = (Math.min(window.innerWidth, 390) - 48) / st.W;
    var h = (window.innerHeight * (window.innerHeight < 700 ? (st.H > 6 ? 0.32 : 0.4) : 0.45)) / st.H;
    return Math.floor(Math.max(24, Math.min(56, w, h)));
  }
  function spot(x, y) { return t('cell', { r: y + 1, c: x + 1 }); }
  function render() {
    var n = cellSize(), md = E.moods(st.W, st.H, placed), x, y;
    var s = '<svg width="' + st.W * n + '" height="' + st.H * n + '" role="group" aria-label="' + t('a11y.board') + '">';
    for (y = 0; y < st.H; y++) {
      for (x = 0; x < st.W; x++) {
        var goal = guide && guide.cells.some(function (c) { return c[0] === x && c[1] === y; });
        s += '<rect class="cell' + (goal ? ' goal' : '') + '" tabindex="0" role="button" aria-label="' + spot(x, y) + '" data-x="' + x + '" data-y="' + y + '" x="' + (x * n + 2) + '" y="' + (y * n + 2) + '" width="' + (n - 4) + '" height="' + (n - 4) + '" rx="7"/>';
      }
    }
    placed.forEach(function (c, i) {
      if (c) { s += '<g data-p="' + i + '">' + C.draw(c, n, C.FUR[i % C.FUR.length], i, won ? C.win(c) : (i === flagged ? 'grumpy' : md[i])) + '</g>'; }
    });
    $('board').innerHTML = s + '</svg>';

    var rest = placed.filter(function (c) { return !c; }).length;
    var streak = window.CatMeta.streakText();
    $('stat').textContent = t('left', { n: rest }) + (facing() && !won ? ' · ' + t('vs.go', { t: timeText(chal.vs) }) : (mode === 0 && streak ? ' · ' + streak : ''));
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
    if (guide) { var hint = $('tray').querySelector('[data-i="' + guide.i + '"]'); if (hint) { hint.classList.add('nudge'); } }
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
        var mood = idle && idle.i === i ? idle.mood : (sel === i ? 'wow' : 'wait');
        return '<button type="button" class="pc" data-i="' + i + '" aria-pressed="' + (sel === i) + '" aria-label="' + t('cat', { n: i + 1, s: p.shape.length }) + '">' + catSvg(i, m, mood) + '</button>';
      }).join('');
    }
    /* 남은 고양이가 첫 화면에 다 들어가는 가장 큰 크기. 칸(tray)은 늘어나므로 내용 높이를 잰다 */
    var room = window.innerHeight - tray.getBoundingClientRect().top - window.pageYOffset - document.querySelector('.foot').offsetHeight - 6;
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
  /* 첫 터치에서 오디오를 연다(모바일 자동재생 제한). 음소거면 만들지 않는다 */
  function unlock() {
    if (mute) { return; }
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') { ac.resume(); }
    } catch (e) { /* 소리 없이 진행 */ }
  }
  function ring(x, y) {
    var r = document.createElement('i');
    r.className = 'ring'; r.setAttribute('aria-hidden', 'true'); r.style.left = x + 'px'; r.style.top = y + 'px';
    document.body.appendChild(r);
    setTimeout(r.remove.bind(r), 350);
  }
  function sound(f0, f1, d, type) {
    if (mute) { return; }
    try {
      unlock();
      var o = ac.createOscillator(), g = ac.createGain(), now = ac.currentTime;
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + d);
      g.gain.setValueAtTime(0.12, now); g.gain.exponentialRampToValueAtTime(0.001, now + d);
      o.connect(g).connect(ac.destination); o.start(now); o.stop(now + d);
    } catch (e) { /* 소리 없이 진행 */ }
  }
  function buzz(p) { try { if (!mute && navigator.vibrate) { navigator.vibrate(p); } } catch (e) { /* 진동 없이 진행 */ } }
  function tok() { sound(700, 950, 0.06); buzz(8); }
  function thud() { sound(180, 60, 0.14, 'sine'); }
  function ting() { sound(1760, 1650, 0.22); }
  function later(ms, fn) { setTimeout(fn, ms); }
  /* 완성: 골골송(낮은 떨림 세 마디) 뒤에 뚜껑 퍽! sound()가 매번 음소거를 확인한다 */
  function finale() {
    [98, 131, 110].forEach(function (f, n) {
      for (var k = 0; k < 4; k++) { later(n * 240 + k * 55, sound.bind(null, f, f * 0.85, 0.05, 'sawtooth')); }
    });
    later(800, function () { thud(); sound(320, 70, 0.1, 'square'); buzz(40); });
  }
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
  /* 3연속 스냅: 골골 + 반짝. 못 놓거나 꺼내면 다시 센다 */
  function purr() {
    var b = $('board'), p = b.getBoundingClientRect(), x = p.left + p.width / 2;
    b.classList.remove('purr'); void b.offsetWidth; b.classList.add('purr');
    burst(x, p.top + p.height / 2, ['✨', '✦', '♥']); say(t('say.purr'), x, p.top);
    [0, 90, 180, 270].forEach(function (ms) { setTimeout(function () { sound(130, 90, 0.08, 'sawtooth'); }, ms); });
    buzz([20, 30, 40]);
  }
  function refuse(x, y) {
    combo = 0;
    say(t('say.no'), x, y - 40); burst(x, y, ['💨']); ting(); buzz([30, 30, 30]);
    if (sel !== null) { renderTray({ i: sel, mood: 'grumpy' }); }
    var b = $('board'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
  }

  /* ---------- 행동 ---------- */
  function begin() {
    if (!started) { started = Date.now(); track('game_start', { app_id: APP, mode: mode ? 'practice' : 'daily' }); }
  }
  function put(i, x, y, grab, px, py) {
    var cells = E.fitAt(st.W, st.H, placed, P[i].shape, x, y, grab);
    if (!cells) { refuse(px, py); return; }
    begin();
    placed[i] = cells; order.push(i); sel = null; flagged = -1; buzz(15); thud();
    guide = null; store.seen = 1; combo++;
    finishOrSave();
    var seated = $('board').querySelector('[data-p="' + i + '"]');
    if (seated) { seated.classList.add('snap'); }
    if (!won) { react(i); if (combo % 3 === 0) { purr(); } }
  }
  function take(i) {
    combo = 0;
    placed[i] = null; order = order.filter(function (j) { return j !== i; }); sel = i; flagged = -1;
    save(); render();
  }
  function finishOrSave() {
    if (placed.every(Boolean)) {
      won = Math.max(1, Math.round((Date.now() - started) / 1000));
      if (mode === 0) { log.add(won); }
      var mood = E.moods(st.W, st.H, placed);
      var fresh = window.CatMeta.win(runKey, placed.map(function (c, i) { return { kind: E.kind(c), mood: mood[i] }; }), Kit.dayKeyKST());
      $('winNew').textContent = fresh.length ? '📖 ' + fresh.join(', ') + ' +' : '';
      track('game_over', { app_id: APP, mode: mode ? 'practice' : 'daily', stage: st.id, hints: softUsed + bigUsed });
    }
    save(); render();
    if (won) { var box = $('board'); box.classList.remove('shake', 'purr', 'cheer'); void box.offsetWidth; box.classList.add('cheer'); finale(); buzz([30, 40, 30]); burst(window.innerWidth / 2, window.innerHeight / 3, ['♥', '✨', '🐾']); showWin(); }
  }
  function timeText(sec) { return t(sec < 60 ? 'time.s' : 'time', { m: sec / 60 | 0, s: sec % 60 }); }
  function showWin() {
    $('winLine').textContent = t('win.line', { n: P.length, t: timeText(won) }) +
      (facing() ? ' · ' + t(won < chal.vs ? 'vs.win' : won > chal.vs ? 'vs.lose' : 'vs.tie', { t: timeText(chal.vs) }) : '');
    $('nextBtn').hidden = mode === 0;
    $('nextBtn').textContent = t('win.next');
    $('stageBtn').hidden = mode === E.STAGES.length;
    $('stageBtn').textContent = t('win.stage');
    Kit.shareBar($('shareBar'), function () {
      var name = mode ? t('tab.stage', { n: mode }) : t('tab.daily') + ' ' + runKey.slice(1);
      var url = location.href.replace(/[?#].*$/, '') + '?vs=' + won + '&p=' + runKey;
      var text = t('share.text', { name: name, n: P.length, t: timeText(won) });
      return { id: APP, app: t('h1'), title: t('h1'), url: url, lines: [name, t('win.line', { n: P.length, t: timeText(won) })], shareText: text + ' ' + url, draw: drawShare };
    }, { copy: true });
    $('win').hidden = false;
    $('winTitle').focus();
  }
  /* 결과 이미지: 상자 색으로 직접 그린다(정답 자리는 담지 않음) */
  function css(name) { return getComputedStyle(document.body).getPropertyValue(name).trim(); }
  function drawShare(cv) {
    cv.width = cv.height = 1080;
    var c = cv.getContext('2d');
    c.fillStyle = css('--cb-bg'); c.fillRect(0, 0, 1080, 1080);
    c.fillStyle = css('--cb-box'); c.fillRect(140, 300, 800, 520);
    c.fillStyle = css('--cb-hole'); c.fillRect(180, 340, 720, 440);
    c.textAlign = 'center'; c.fillStyle = '#3a2417';
    c.font = '800 80px sans-serif'; c.fillText(t('h1'), 540, 180);
    c.font = '150px sans-serif'; c.fillText('🐱📦', 540, 610);
    c.font = '700 48px sans-serif'; c.fillText(t('win.line', { n: P.length, t: timeText(won) }), 540, 920);
    c.font = '500 34px sans-serif'; c.fillText('MonoMint', 540, 1010);
  }

  /* ---------- 힌트 ---------- */
  function closeSheets() { $('hsheet').hidden = true; $('win').hidden = true; }
  function softLeft() { return st.soft < 0 ? Infinity : st.soft - softUsed; }
  function openHints() {
    var soft = softLeft(), big = st.big - bigUsed;
    $('softLeft').textContent = st.soft < 0 ? t('h.free') : t('h.left', { n: soft });
    $('softBtn').disabled = soft <= 0;
    /* 광고 공급자가 없으면 큰 힌트는 숨긴다(가짜 광고 화면 없음) */
    $('bigBtn').hidden = !(Ad && big > 0 && Ad.available(APP, 'hint_big', st.big));
    $('bigLeft').textContent = t('h.left', { n: big });
    $('hsheet').hidden = false;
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
  document.addEventListener('pointerdown', function (e) {
    unlock();
    if (e.target.closest && e.target.closest('button, .cell, #board [data-p]')) { ring(e.clientX, e.clientY); }
  }, true);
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
    if (!b || won) { return; }
    var i = +b.getAttribute('data-i'), r = b.querySelector('svg').getBoundingClientRect();
    var gx = Math.floor((e.clientX - r.left) / trayM), gy = Math.floor((e.clientY - r.top) / trayM), grab = null;
    P[i].shape.forEach(function (c, k) { if (c[0] === gx && c[1] === gy) { grab = k; } });
    drag = { i: i, x: e.clientX, y: e.clientY, grab: grab == null ? 0 : grab, ghost: null, id: e.pointerId };
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) { return; }
    if (!drag.ghost) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 10) { return; }
      var holder = document.createElement('div');
      holder.innerHTML = catSvg(drag.i, cellSize(), 'wow', 'ghost');
      drag.ghost = holder.firstChild; document.body.appendChild(drag.ghost); tok();
    }
    var n = cellSize(), c = P[drag.i].shape[drag.grab];
    drag.ghost.style.left = (e.clientX - (c[0] + 0.5) * n) + 'px';
    drag.ghost.style.top = (e.clientY - (c[1] + 0.5) * n - 40) + 'px';
  });
  function drop(e) {
    if (!drag || e.pointerId !== drag.id) { return; }
    var d = drag; drag = null;
    if (!d.ghost) { return; }
    d.ghost.remove(); skipClick = true; setTimeout(function () { skipClick = false; }, 50);
    var at = e.type === 'pointerup' && cellUnder(e.clientX, e.clientY - 40);
    if (at) { put(d.i, at[0], at[1], d.grab, e.clientX, e.clientY - 40); }
  }
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);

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
    if (b.classList.contains('pc')) { sel = +b.getAttribute('data-i'); renderTray(); tok(); }
    else if (b.id === 'dayBtn') { load(0); persist(); }
    else if (b.id === 'outBtn') { if (order.length) { take(order[order.length - 1]); } }
    else if (b.id === 'restartBtn') { placed = P.map(function () { return null; }); order = []; sel = null; flagged = -1; won = 0; started = 0; closeSheets(); save(); render(); }
    else if (b.id === 'turnBtn') { if (sel !== null) { P[sel].shape = E.rot(P[sel].shape); save(); renderTray(); sound(1000, 700, 0.05); buzz(8); } }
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
    if (e.key === 'Escape') { closeSheets(); return; }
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
  window.addEventListener('monomint:langchange', render);
  window.CatMeta.init(log);
  if (chal && chal.mode) { store.n[chal.mode] = chal.n; }
  load(chal ? chal.mode : typeof store.mode === 'number' && store.mode >= 0 && store.mode <= E.STAGES.length ? store.mode : 0);
}());
