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

  var mode, st, P, placed, order, sel, flagged, softUsed, bigUsed, tookBack, started, won, runKey, mute = !!store.mute;
  /* 플레이 시간(ms): 실제로 풀 때만 쌓는다. 탭이 숨겨졌거나 힌트 창이 열린 동안은 멈춘다 */
  var played = 0, clockAt = 0, live = false;
  var winMeta = null, justPlaced = -1, freshWin = false, dealPending = false;
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function bump(el) { if (!el || calm()) { return; } el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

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
      placed = run.placed; order = run.order; softUsed = run.soft; bigUsed = run.big; tookBack = run.tb || 0; started = run.started; won = run.won; played = run.played || 0;
      run.shapes.forEach(function (s, i) { P[i].shape = s; });
    } else {
      placed = P.map(function () { return null; }); order = []; softUsed = 0; bigUsed = 0; tookBack = 0; started = 0; won = 0; played = 0;
    }
    sel = null; flagged = -1; justPlaced = -1; freshWin = false; dealPending = true;
    winMeta = won ? { badge: E.badge(softUsed + bigUsed, tookBack), newBest: false, prevBest: log.best() } : null;
    closeSheets();
    if (Ad) { Ad.resetRound(APP); }
    render();
    if (won) { showWin(); }
  }
  function save() {
    accrue();
    store.run[mode] = { key: runKey, placed: placed, order: order, soft: softUsed, big: bigUsed, tb: tookBack, started: started, won: won, played: Math.round(played), shapes: P.map(function (p) { return p.shape; }) };
    persist();
  }

  /* ---------- 그리기 ---------- */
  function cellSize() {
    var w = (Math.min(window.innerWidth, 390) - 48) / st.W;
    var h = (window.innerHeight * (window.innerHeight < 700 ? 0.38 : 0.42)) / st.H;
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
    decorate();

    var rest = placed.filter(function (c) { return !c; }).length;
    var streak = log.streak();
    var statTx = t('left', { n: rest }) + (mode === 0 && streak ? ' · ' + t('streak', { n: streak }) : '');
    if ($('stat').textContent !== statTx) { $('stat').textContent = statTx; bump($('stat')); }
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
  /* 방금 놓인 고양이만 톡 튀고, 다 찬 순간엔 모두 함께 폴짝. 남는 반짝임은 CSS가 맡는다 */
  function decorate() {
    var board = $('board'), g;
    if (justPlaced >= 0) {
      g = board.querySelector('[data-p="' + justPlaced + '"] .cat');
      if (g) { g.classList.add('land'); }
    }
    if (freshWin) {
      Array.prototype.forEach.call(board.querySelectorAll('[data-p]'), function (p, k) {
        var c = p.querySelector('.cat');
        if (c) { c.style.setProperty('--d', (k * 55) + 'ms'); c.classList.add('yay'); }
      });
    }
    justPlaced = -1; freshWin = false;
    clearPre();
    refreshCan();
    updateCoach();
  }
  function cellEl(x, y) { return $('board').querySelector('.cell[data-x="' + x + '"][data-y="' + y + '"]'); }
  function clearPre() {
    Array.prototype.forEach.call($('board').querySelectorAll('.cell.pre, .cell.bad'), function (c) { c.classList.remove('pre'); c.classList.remove('bad'); });
  }
  /* 고른 고양이를 누르면 들어가는 칸을 밝힌다 */
  function refreshCan() {
    var on = sel !== null && !won && !drag;
    Array.prototype.forEach.call($('board').querySelectorAll('.cell'), function (c) {
      if (!on) { c.classList.remove('can'); return; }
      var ok = !!E.fitAt(st.W, st.H, placed, P[sel].shape, +c.getAttribute('data-x'), +c.getAttribute('data-y'), null);
      c.classList.toggle('can', ok);
    });
  }
  function showPre(cells) {
    clearPre();
    if (!cells) { return; }
    cells.forEach(function (p) { var el = cellEl(p[0], p[1]); if (el) { el.classList.add('pre'); } });
  }
  function updateCoach() {
    var c = $('coach'); if (!c) { return; }
    c.classList.toggle('is-off', !!won || order.length > 0 || !!drag);
    c.classList.toggle('is-sel', sel !== null && !won && order.length === 0 && !drag);
    $('coachTitle').textContent = t(sel === null ? 'coach.title' : 'coach.titleSel');
    $('coachSub').textContent = t(sel === null ? 'coach.sub' : 'coach.subSel');
  }
  function bounds(shape) {
    return { w: Math.max.apply(null, shape.map(function (c) { return c[0]; })) + 1, h: Math.max.apply(null, shape.map(function (c) { return c[1]; })) + 1 };
  }
  function catSvg(i, m, mood, cls, delay) {
    var b = bounds(P[i].shape);
    return '<svg' + (cls ? ' class="' + cls + '"' : '') + (delay ? ' style="animation-delay:' + delay + 'ms"' : '') + ' width="' + b.w * m + '" height="' + b.h * m + '" aria-hidden="true">' + C.draw(P[i].shape, m, C.FUR[i % C.FUR.length], i, mood) + '</svg>';
  }
  var trayM = 30;
  function renderTray(idle) {
    var tray = $('tray');
    function fill(m, dealing) {
      tray.innerHTML = P.map(function (p, i) {
        if (placed[i]) { return ''; }
        var mood = sel === i ? 'wow' : (idle && idle.i === i ? idle.mood : 'wait');
        return '<button type="button" class="pc' + (dealing ? ' deal' : '') + '" data-i="' + i + '" aria-pressed="' + (sel === i) + '" aria-label="' + t('cat', { n: i + 1, s: p.shape.length }) + '">' + catSvg(i, m, mood, '', dealing ? i * 34 : 0) + '</button>';
      }).join('');
    }
    /* 남은 고양이가 첫 화면에 다 들어가는 가장 큰 크기. 칸(tray)은 늘어나므로 내용 높이를 잰다 */
    var foot = document.querySelector('.foot');
    var footH = foot ? foot.getBoundingClientRect().height : 0;
    var room = window.innerHeight - footH - 20 - tray.getBoundingClientRect().top;
    var dealing = dealPending;
    dealPending = false;
    if (dealing) { setTimeout(function () { Array.prototype.forEach.call(tray.querySelectorAll('.pc.deal'), function (b) { b.classList.remove('deal'); }); }, 950); }
    for (trayM = 30; trayM > 12; trayM -= 2) {
      fill(trayM, dealing);
      var list = tray.children;
      if (!list.length) { return; }
      /* offset 높이로 잰다: 등장 애니메이션의 transform에 영향받지 않는다 */
      var top = Infinity, bottom = 0;
      for (var i = 0; i < list.length; i++) { top = Math.min(top, list[i].offsetTop); bottom = Math.max(bottom, list[i].offsetTop + list[i].offsetHeight); }
      if (bottom - top <= room) { return; }
    }
    fill(trayM, dealing);
  }

  /* ---------- 효과 ---------- */
  var ac;
  /* 음소거일 때는 AudioContext를 아예 만들지 않는다 */
  function ctx() {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended' && ac.resume) { ac.resume(); }
    return ac;
  }
  function tone(a, f0, f1, d, type, at, vol) {
    var o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + at;
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + d);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
    o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + d);
  }
  function sound(f0, f1, d, type) {
    if (mute) { return; }
    try { tone(ctx(), f0, f1, d, type, 0, 0.12); } catch (e) { /* 소리 없이 진행 */ }
  }
  /* 짧은 아르페지오: 골골 만족·클리어 팡파르 */
  function arp(list, step, d, type) {
    if (mute) { return; }
    try { var a = ctx(); list.forEach(function (f, i) { tone(a, f, f * 1.01, d, type, i * step, 0.1); }); } catch (e) { /* 소리 없이 진행 */ }
  }
  function buzz(p) { if (!mute && navigator.vibrate) { navigator.vibrate(p); } }
  /* 놓았을 때 발밑에 톡 퍼지는 먼지 동그라미 */
  function puff(x, y) {
    if (calm()) { return; }
    for (var i = 0; i < 5; i++) {
      var s = document.createElement('i');
      s.className = 'puff'; s.setAttribute('aria-hidden', 'true');
      s.style.left = x + 'px'; s.style.top = y + 'px';
      s.style.setProperty('--dx', ((i - 2) * 15) + 'px');
      s.style.setProperty('--dy', (-7 - (i % 3) * 5) + 'px');
      document.body.appendChild(s);
      setTimeout(s.remove.bind(s), 540);
    }
  }
  /* 클리어 축포: 양쪽 아래에서 하트·별·발바닥이 터지고, 위에서도 반짝이가 쏟아진다 */
  function celebrate() {
    if (calm()) { return; }
    var W = window.innerWidth, H = window.innerHeight, glyphs = ['♥', '✦', '🐾', '★', '✨'];
    function shoot(x0, y0, ang, count, pow) {
      for (var i = 0; i < count; i++) {
        var s = document.createElement('i');
        s.className = 'fete'; s.setAttribute('aria-hidden', 'true');
        s.textContent = glyphs[i % glyphs.length];
        var a = ang + (Math.random() - 0.5) * 0.9, r = pow * (0.55 + Math.random() * 0.55);
        s.style.left = x0 + 'px'; s.style.top = y0 + 'px';
        s.style.fontSize = (16 + Math.random() * 16) + 'px';
        s.style.setProperty('--dx', (Math.cos(a) * r) + 'px');
        s.style.setProperty('--dy', (Math.sin(a) * r) + 'px');
        s.style.setProperty('--rot', ((Math.random() - 0.5) * 540) + 'deg');
        s.style.setProperty('--dur', (0.95 + Math.random() * 0.7) + 's');
        s.style.animationDelay = (Math.random() * 120) + 'ms';
        document.body.appendChild(s);
        setTimeout(s.remove.bind(s), 1950);
      }
    }
    shoot(W * 0.06, H * 0.94, -Math.PI / 3, 14, H * 0.62);
    shoot(W * 0.94, H * 0.94, -Math.PI * 2 / 3, 14, H * 0.62);
    shoot(W * 0.5, H * 0.08, Math.PI / 2, 12, H * 0.5);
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
    s.style.top = Math.max(20, y) + 'px';
    document.body.appendChild(s);
    /* 말풍선이 화면 밖으로 나가지 않게 실제 폭을 재서 가운데를 맞춘다 */
    var half = s.offsetWidth / 2;
    s.style.left = Math.max(half + 6, Math.min(window.innerWidth - half - 6, x)) + 'px';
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
    if (m === 'love' || m === 'corner') { arp([523, 659], 0.06, 0.22); }
    else if (m === 'lonely') { sound(600, 380, 0.3); }
    else if (m === 'squish') { sound(520, 430, 0.16, 'sine'); }
    else { sound(420, 520, 0.18); }
  }
  function refuse(x, y) {
    clearPre();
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
    justPlaced = i;
    finishOrSave();
    if (!won) { react(i); landFx(i); }
  }
  function landFx(i) {
    var b = catBox(i);
    puff(b.x, b.cy + 18);
  }
  function take(i) {
    if (!placed[i]) { return; }
    var b = catBox(i);
    placed[i] = null; order = order.filter(function (j) { return j !== i; }); sel = i; flagged = -1; tookBack++;
    clearPre(); puff(b.x, b.cy + 12); sound(560, 380, 0.14); buzz(8);
    save(); render();
  }
  function finishOrSave() {
    if (placed.every(Boolean)) {
      accrue();
      won = Math.max(1, Math.round(played / 1000));
      syncLive();
      var prevBest = log.best(), newBest = false;
      if (mode === 0) { newBest = log.add(won) && prevBest !== null && won < prevBest; }
      winMeta = { badge: E.badge(softUsed + bigUsed, tookBack), newBest: newBest, prevBest: prevBest };
      freshWin = true;
      track('game_over', { app_id: APP, mode: mode ? 'practice' : 'daily', stage: st.id, hints: softUsed + bigUsed });
    }
    save(); render();
    if (won) { winFx(); showWin(); }
  }
  function winFx() {
    arp([523.25, 659.25, 783.99, 1046.5], 0.085, 0.34);
    burst(window.innerWidth / 2, window.innerHeight / 3, ['♥', '✨', '🐾']);
    buzz([30, 40, 30]);
    celebrate();
  }
  function timeText(sec) { return t('time', { m: sec / 60 | 0, s: sec % 60 }); }
  function showWin() {
    $('winLine').textContent = t('win.line', { n: P.length, t: timeText(won) });
    var bd = $('winBadge'), kind = winMeta ? winMeta.badge : '';
    bd.hidden = !kind;
    if (kind) {
      $('winBadgeTitle').textContent = t('badge.' + kind);
      $('winBadgeSub').textContent = t('badge.' + kind + 'Sub');
      bd.className = 'cb-badge ' + (kind === 'perfect' ? 'is-gold' : 'is-clean');
    }
    var bestEl = $('winBest'), bestNow = log.best();
    if (mode === 0 && winMeta && bestNow != null) {
      bestEl.hidden = false;
      bestEl.className = 'cb-best' + (winMeta.newBest ? ' is-new' : '');
      bestEl.textContent = winMeta.newBest && winMeta.prevBest != null
        ? t('best.new', { t: timeText(winMeta.prevBest) })
        : t('best.line', { t: timeText(bestNow) });
    } else { bestEl.hidden = true; }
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
    var sheet = $('win');
    sheet.hidden = false;
    if (!calm()) { sheet.classList.remove('win-in'); void sheet.offsetWidth; sheet.classList.add('win-in'); }
    $('winTitle').focus();
  }
  /* 결과 이미지: 방금 담은 상자를 그대로 캔버스에 그린다(정답 자리는 담지 않음) */
  function drawShare(cv) {
    cv.width = cv.height = 1080;
    var c = cv.getContext('2d'), W = st.W, H = st.H, FONT = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    function rr(x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    c.fillStyle = '#f7e7d3'; c.fillRect(0, 0, 1080, 1080);
    c.textAlign = 'center'; c.fillStyle = '#3a2417';
    c.font = '800 84px ' + FONT; c.fillText(t('h1'), 540, 136);
    c.font = '700 32px ' + FONT; c.fillStyle = '#6b5444';
    c.fillText(mode ? t('tab.stage', { n: mode }) : t('tab.daily') + ' · ' + runKey.slice(1), 540, 188);
    var bx = 120, by = 226, bw = 840, bh = 520;
    c.fillStyle = '#c48a4f'; rr(bx, by, bw, bh + 30, 36); c.fill();
    c.fillStyle = '#8a5a2f'; rr(bx + 36, by + 30, bw - 72, bh - 42, 22); c.fill();
    var n = Math.floor(Math.min((bw - 108) / W, (bh - 100) / H));
    var gw = W * n, gh = H * n, ox = (1080 - gw) / 2, oy = by + 12 + (bh - 24 - gh) / 2;
    c.fillStyle = 'rgba(255,255,255,.07)';
    for (var y = 0; y < H; y++) { for (var x = 0; x < W; x++) { rr(ox + x * n + 2, oy + y * n + 2, n - 4, n - 4, 8); c.fill(); } }
    placed.forEach(function (cells, i) {
      if (!cells) { return; }
      var fur = C.FUR[i % C.FUR.length], F = fur[0], D = fur[1], u = n / 100;
      cells.forEach(function (p) {
        c.fillStyle = F; rr(ox + p[0] * n + 3, oy + p[1] * n + 3, n - 6, n - 6, n * 0.32); c.fill();
        c.strokeStyle = D; c.lineWidth = 3; c.stroke();
      });
      var hx = ox + cells[0][0] * n + n / 2, hy = oy + cells[0][1] * n + n / 2;
      c.fillStyle = F; c.strokeStyle = D; c.lineWidth = Math.max(1.5, 3 * u); c.lineJoin = 'round';
      [-1, 1].forEach(function (sx) {
        c.beginPath(); c.moveTo(hx + sx * 34 * u, hy - 4 * u); c.lineTo(hx + sx * 30 * u, hy - 42 * u); c.lineTo(hx + sx * 8 * u, hy - 26 * u); c.closePath(); c.fill(); c.stroke();
      });
      c.fillStyle = '#2b1d18';
      c.beginPath(); c.arc(hx - 14 * u, hy, Math.max(1.4, 6 * u), 0, Math.PI * 2); c.arc(hx + 14 * u, hy, Math.max(1.4, 6 * u), 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e8607a';
      c.beginPath(); c.moveTo(hx - 5 * u, hy + 10 * u); c.lineTo(hx + 5 * u, hy + 10 * u); c.lineTo(hx, hy + 16 * u); c.closePath(); c.fill();
    });
    var ry = 866, kind = winMeta ? winMeta.badge : '';
    if (kind) {
      var label = t('badge.' + kind);
      c.font = '800 44px ' + FONT;
      var tw = c.measureText(label).width + 88;
      c.fillStyle = kind === 'perfect' ? '#ffd56b' : '#fff3d6';
      rr(540 - tw / 2, ry - 54, tw, 78, 39); c.fill();
      c.strokeStyle = kind === 'perfect' ? '#b97d00' : '#c48a4f'; c.lineWidth = 5; c.stroke();
      c.fillStyle = '#3a2417'; c.textBaseline = 'middle'; c.fillText(label, 540, ry - 14); c.textBaseline = 'alphabetic';
      ry += 74;
    }
    c.fillStyle = '#3a2417'; c.font = '800 50px ' + FONT;
    c.fillText(t('win.line', { n: P.length, t: timeText(won) }), 540, ry + 12);
    c.font = '600 28px ' + FONT; c.fillStyle = '#6b5444';
    c.fillText('MonoMint', 540, 1052);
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
    placed[k] = full[k]; P[k].shape = E.norm(full[k]); order.push(k); sel = null; flagged = -1; justPlaced = k;
    finishOrSave();
    if (!won) { var p = catBox(k); say(t('say.seat'), p.x, p.y - 20); burst(p.x, p.cy, ['♥', '✨']); arp([523, 784], 0.07, 0.24); landFx(k); }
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
    clearPre(); refreshCan(); updateCoach();
  });
  /* 상자 안 고양이도 끌어서 꺼낸다. 10px 전에 놓으면 탭(click)으로 꺼낸다 */
  $('board').addEventListener('pointerdown', function (e) {
    var g = e.target.closest && e.target.closest('[data-p]');
    if (!g || won || drag || !e.isPrimary) { return; }
    drag = { i: +g.getAttribute('data-p'), x: e.clientX, y: e.clientY, grab: 0, ghost: null, id: e.pointerId, fromBoard: true };
    clearPre(); refreshCan(); updateCoach();
  });
  /* 끌고 다니는 동안 놓일 자리를 미리 밝힌다 */
  function dragPreview(cx, cy) {
    var at = cellUnder(cx, cy), p2 = placed.slice();
    if (drag && drag.fromBoard) { p2[drag.i] = null; }
    var fit = at ? E.fitAt(st.W, st.H, p2, P[drag.i].shape, at[0], at[1], drag.grab) : null;
    if (fit) { showPre(fit); return; }
    clearPre();
    if (at) { var el = cellEl(at[0], at[1]); if (el) { el.classList.add('bad'); } }
  }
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
    dragPreview(e.clientX, e.clientY - 40);
  });
  /* 마우스 호버: 고른 고양이가 들어갈 자리를 미리 보여 준다 */
  $('board').addEventListener('pointermove', function (e) {
    if (drag || sel === null || won || e.pointerType === 'touch') { return; }
    var cell = e.target.closest && e.target.closest('.cell');
    if (!cell) { clearPre(); return; }
    var x = +cell.getAttribute('data-x'), y = +cell.getAttribute('data-y');
    var fit = E.fitAt(st.W, st.H, placed, P[sel].shape, x, y, null);
    if (fit) { showPre(fit); } else { clearPre(); cell.classList.add('bad'); }
  });
  $('board').addEventListener('pointerleave', function () { if (!drag) { clearPre(); } });
  function cancelDrag() {
    if (!drag) { return; }
    var d = drag; drag = null;
    clearPre(); refreshCan(); updateCoach();
    if (d.ghost) { d.ghost.remove(); skipClick = true; setTimeout(function () { skipClick = false; }, 50); }
  }
  function drop(e) {
    if (!drag || e.pointerId !== drag.id) { return; }
    var d = drag; drag = null;
    clearPre(); updateCoach();
    if (!d.ghost) { refreshCan(); return; }
    d.ghost.remove(); skipClick = true; setTimeout(function () { skipClick = false; }, 50);
    /* 취소(pointercancel)는 아무것도 바꾸지 않는다 */
    if (e.type !== 'pointerup') { refreshCan(); return; }
    var at = cellUnder(e.clientX, e.clientY - 40);
    if (!d.fromBoard) { if (at) { put(d.i, at[0], at[1], d.grab, e.clientX, e.clientY - 40); } else { refreshCan(); } return; }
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
    if (b.classList.contains('pc')) {
      var pi = +b.getAttribute('data-i');
      sel = sel === pi ? null : pi;
      clearPre(); renderTray(); refreshCan(); updateCoach(); sound(700, 950, 0.12);
    }
    else if (b.id === 'dayBtn') { load(0); persist(); sound(520, 700, 0.1); }
    else if (b.id === 'outBtn') { if (order.length) { take(order[order.length - 1]); } }
    else if (b.id === 'restartBtn') { placed = P.map(function () { return null; }); order = []; sel = null; flagged = -1; tookBack = 0; won = 0; started = 0; justPlaced = -1; freshWin = false; dealPending = true; winMeta = null; resetClock(); closeSheets(); sound(420, 300, 0.18); save(); render(); }
    else if (b.id === 'turnBtn') { if (sel !== null) { P[sel].shape = E.rot(P[sel].shape); save(); renderTray(); refreshCan(); sound(640, 820, 0.1); } }
    else if (b.id === 'hintBtn') { openHints(); }
    else if (b.id === 'softBtn') { smallHint(); }
    else if (b.id === 'bigBtn') { bigHint(); }
    else if (b.id === 'closeBtn') { closeSheets(); }
    else if (b.id === 'winClose') { $('win').hidden = true; }
    else if (b.id === 'nextBtn') { sound(520, 780, 0.18); store.n[mode] = (store.n[mode] || 0) + 1; load(mode); save(); }
    else if (b.id === 'stageBtn') { sound(520, 780, 0.18); load(mode + 1); persist(); }
    else if (b.id === 'sndBtn') { mute = !mute; store.mute = mute; persist(); render(); if (!mute) { sound(660, 880, 0.12); } }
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
