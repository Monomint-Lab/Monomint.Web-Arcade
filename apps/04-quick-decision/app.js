/* 1초 결정기 — 룰렛 · 동전 · 주사위 · 제비뽑기
   외부 라이브러리 없음. 무작위는 crypto.getRandomValues, 저장은 이 기기의
   localStorage 한 곳(quickdecision.v1)뿐이고, 프리셋 랜딩 페이지는 아무것도 저장하지 않습니다. 서버로 보내는 값은 없습니다. */
(function () {
  'use strict';

  var MODE_LABEL = { roulette: '룰렛', coin: '동전', dice: '주사위', lots: '제비뽑기' };
  var MODE_ACTION = {
    roulette: '룰렛 돌리기',
    coin: '동전 던지기',
    dice: '주사위 굴리기',
    lots: '제비뽑기'
  };
  /* 예시 항목과 프리셋 랜딩은 presets.js(window.QD_CONFIG) 한 곳에서 읽습니다.
     그 파일이 없거나 값이 깨졌을 때만 아래 기본값을 씁니다. */
  var CONFIG = (window.QD_CONFIG && typeof window.QD_CONFIG === 'object') ? window.QD_CONFIG : {};
  var DEFAULT_ROULETTE = {
    lunch: ['김치찌개', '된장찌개', '제육볶음', '김밥', '파스타', '샐러드'],
    weekend: ['등산', '영화', '집에서 휴식', '카페 투어', '드라이브', '전시회'],
    work: ['긴급 메일 답장', '보고서 마감', '회의 준비', '자료 조사', '정리·문서화', '내일 할 일']
  };
  var DEFAULT_COIN = {
    food: ['김치찌개', '된장찌개'],
    yesno: ['한다', '안 한다'],
    nowlater: ['지금', '나중에']
  };

  function cleanList(list, max, chars) {
    var out = [];
    if (!Array.isArray(list)) { return out; }
    for (var i = 0; i < list.length && out.length < max; i++) {
      if (typeof list[i] === 'string' && list[i].trim()) { out.push(list[i].trim().slice(0, chars)); }
    }
    return out;
  }

  function readSets(src, field, fallback, max, chars) {
    var out = {};
    var k;
    for (k in fallback) { if (Object.prototype.hasOwnProperty.call(fallback, k)) { out[k] = fallback[k].slice(); } }
    if (!src || typeof src !== 'object') { return out; }
    for (k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k) || !src[k]) { continue; }
      var list = cleanList(src[k][field], max, chars);
      if (list.length >= 2) { out[k] = list; }
    }
    return out;
  }

  var PRESETS = readSets(CONFIG.roulette, 'items', DEFAULT_ROULETTE, 12, 20);
  var COIN_PRESETS = readSets(CONFIG.coin, 'pair', DEFAULT_COIN, 2, 14);

  /* 프리셋 랜딩(예: lunch-roulette/)은 <body data-qd-landing="slug">로 자기를 알립니다.
     랜딩은 열 때마다 그 랜딩의 방식·항목으로 시작하고 저장하지 않으므로,
     본 도구에서 쓰던 항목(quickdecision.v1)을 건드리지 않습니다. */
  function findLanding(slug) {
    if (!slug || !Array.isArray(CONFIG.landings)) { return null; }
    for (var i = 0; i < CONFIG.landings.length; i++) {
      var L = CONFIG.landings[i];
      if (!L || L.slug !== slug) { continue; }
      if (L.mode === 'roulette' && PRESETS[L.preset]) { return L; }
      if (L.mode === 'coin' && COIN_PRESETS[L.coin]) { return L; }
    }
    return null;
  }

  var LANDING = findLanding(document.body ? document.body.getAttribute('data-qd-landing') : '');
  var LS_KEY = 'quickdecision.v1';

  var WHEEL_COLORS = [
    { bg: '#38f2c7', fg: '#04120e' },
    { bg: '#0f1f1b', fg: '#e8f6f2' },
    { bg: '#1fcfa6', fg: '#04120e' },
    { bg: '#152a25', fg: '#e8f6f2' }
  ];
  var PIPS = {
    1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9]
  };

  var state = {
    mode: 'roulette',
    items: PRESETS.lunch.slice(),
    sides: 6,
    count: 1,
    busy: false,
    last: null,
    angle: 0,
    wheelWin: -1,
    fxBursts: 0,
    coinDeg: 0,
    coinX: 0,
    coinA: '',
    coinB: '',
    heads: 0,
    tails: 0,
    dieTurn: [0, 0],
    dice: [1],
    lotTotal: 10,
    lotPick: 1,
    lotNames: [],
    lotScans: 0
  };

  var toastTimer = 0;

  function el(id) { return document.getElementById(id); }

  function reduceMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function randInt(n) {
    if (n <= 0) { return 0; }
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        var buf = new Uint32Array(1);
        // 편향을 줄이려고 n으로 나눠떨어지는 구간만 씁니다.
        var limit = Math.floor(4294967296 / n) * n;
        for (var i = 0; i < 8; i++) {
          window.crypto.getRandomValues(buf);
          if (buf[0] < limit) { return buf[0] % n; }
        }
      }
    } catch (e) { /* 아래로 */ }
    return Math.floor(Math.random() * n);
  }

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  /* ---------- 결과 연출 (v1.4.0) ----------
     No image files: the sparks are small CSS dots flung out of the stage, the
     card pops once, and Android phones get one short buzz (iPhone has no
     vibration API, so it relies on the visual pop alone). Reduced motion keeps
     only the static highlight. */
  var SPARK_COLORS = ['#38f2c7', '#4dffdb', '#f1f5f9', '#ffd166', '#9fe9d9'];

  function restartClass(node, cls) {
    if (!node) { return; }
    node.classList.remove(cls);
    void node.offsetWidth;   // reflow so the animation plays again
    node.classList.add(cls);
  }

  function burst(host) {
    if (!host || reduceMotion()) { return; }
    state.fxBursts += 1;
    var n = 18;
    for (var i = 0; i < n; i++) {
      var sp = document.createElement('span');
      sp.className = 'qd-spark';
      sp.setAttribute('aria-hidden', 'true');
      var ang = (i / n) * Math.PI * 2 + (randInt(100) / 100) * 0.35;
      var dist = 70 + randInt(60);
      sp.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      sp.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
      sp.style.background = SPARK_COLORS[i % SPARK_COLORS.length];
      sp.style.animationDelay = (randInt(60)) + 'ms';
      host.appendChild(sp);
      (function (node) {
        setTimeout(function () { if (node.parentNode) { node.parentNode.removeChild(node); } }, 900);
      })(sp);
    }
  }

  function buzz(pattern) {
    try {
      if (navigator.vibrate && !reduceMotion()) { navigator.vibrate(pattern); }
    } catch (e) { /* 진동이 없는 기기 */ }
  }

  function celebrate(host) {
    burst(host);
    restartClass(el('resultCard'), 'result-card--pop');
    buzz([18, 40, 26]);
  }

  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') { window.gtag('event', name, params || {}); }
    } catch (e) { /* 분석이 막혀도 동작은 그대로 */ }
  }

  function toast(msg) {
    var t = el('toast');
    if (!t) { return; }
    t.textContent = msg;
    t.classList.add('toast--show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('toast--show'); }, 2400);
  }

  /* ---------- 저장 ---------- */
  function save() {
    if (LANDING) { return; }
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        items: state.items, mode: state.mode, sides: state.sides, count: state.count,
        coinA: state.coinA, coinB: state.coinB,
        lotTotal: state.lotTotal, lotPick: state.lotPick, lotNames: state.lotNames
      }));
    } catch (e) { /* 저장이 막힌 브라우저는 이번 판만 */ }
  }

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!raw || typeof raw !== 'object') { return false; }
      if (Array.isArray(raw.items)) {
        var items = [];
        for (var i = 0; i < raw.items.length && items.length < 12; i++) {
          var s = raw.items[i];
          if (typeof s === 'string' && s.trim()) { items.push(s.trim().slice(0, 20)); }
        }
        if (items.length >= 2) { state.items = items; }
      }
      if (raw.mode && MODE_LABEL[raw.mode]) { state.mode = raw.mode; }
      if (raw.sides === 6 || raw.sides === 12 || raw.sides === 20) { state.sides = raw.sides; }
      if (raw.count === 1 || raw.count === 2) { state.count = raw.count; }
      if (typeof raw.coinA === 'string') { state.coinA = raw.coinA.slice(0, 14); }
      if (typeof raw.coinB === 'string') { state.coinB = raw.coinB.slice(0, 14); }
      if (raw.lotTotal >= 1 && raw.lotTotal <= 10) { state.lotTotal = raw.lotTotal; }
      if (raw.lotPick >= 1 && raw.lotPick <= 5) { state.lotPick = raw.lotPick; }
      if (Array.isArray(raw.lotNames)) {
        state.lotNames = raw.lotNames.slice(0, 10).map(function (x) {
          return typeof x === 'string' ? x.slice(0, 14) : '';
        });
      }
    } catch (e) { /* 깨진 저장값은 무시하고 기본값으로 */ return false; }
    return true;
  }

  /* 랜딩 페이지는 저장값을 읽지 않고 그 랜딩의 방식·항목으로 시작합니다. */
  function applyLanding() {
    if (!LANDING) { return; }
    state.mode = LANDING.mode;
    if (LANDING.mode === 'roulette') { state.items = PRESETS[LANDING.preset].slice(); }
    if (LANDING.mode === 'coin') {
      state.coinA = COIN_PRESETS[LANDING.coin][0];
      state.coinB = COIN_PRESETS[LANDING.coin][1];
    }
  }

  /* ---------- 결과 ---------- */
  function showResult(label, value) {
    state.last = { label: label, value: String(value), mode: state.mode };
    var text = el('resultText');
    if (text) { text.textContent = String(value); }
    var lab = el('resultLabel');
    if (lab) { lab.textContent = label; }
    var card = el('resultCard');
    if (card) { card.classList.add('result-card--on'); }
    var copy = el('copyBtn');
    if (copy) { copy.disabled = false; }
    track('decide_result', { mode: state.mode });
  }

  function copyResult() {
    if (!state.last) { return; }
    var text = '1초 결정기 — ' + state.last.label + ': ' + state.last.value;
    function done() { toast('결과를 복사했습니다'); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) { done(); } else { toast('복사가 막혀 있습니다. 길게 눌러 선택하세요'); }
      } catch (e) {
        toast('복사가 막혀 있습니다. 길게 눌러 선택하세요');
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
        return;
      }
    } catch (e) { /* 아래 fallback */ }
    fallback();
  }

  /* ---------- 룰렛 ---------- */
  function trim(txt, max) {
    var s = String(txt);
    return s.length > max ? s.slice(0, max) + '…' : s;
  }

  function drawWheel() {
    var canvas = el('wheel');
    if (!canvas) { return; }
    var ctx = canvas.getContext('2d');
    if (!ctx) { return; }
    var W = canvas.width;
    var cx = W / 2;
    var cy = W / 2;
    var r = W / 2 - 6;
    ctx.clearRect(0, 0, W, W);

    var n = state.items.length || 1;
    var seg = 360 / n;
    var base = -90 + state.angle;
    var fontSize = clamp(150 / n + 7, 10, 15);

    for (var i = 0; i < n; i++) {
      var a0 = (base + i * seg) * Math.PI / 180;
      var a1 = (base + (i + 1) * seg) * Math.PI / 180;
      var col = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = col.bg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(6,8,9,.6)';
      ctx.stroke();
      if (state.wheelWin >= 0 && i !== state.wheelWin) {
        ctx.fillStyle = 'rgba(6,8,9,.42)';   // dim the losers so the winner stands out
        ctx.fill();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((base + i * seg + seg / 2) * Math.PI / 180);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = col.fg;
      ctx.font = '700 ' + Math.round(fontSize) + 'px ui-sans-serif, system-ui, -apple-system, "Noto Sans KR", sans-serif';
      ctx.fillText(trim(state.items[i] || '', n > 8 ? 5 : 7), r - 14, 0);
      ctx.restore();
    }

    if (state.wheelWin >= 0 && state.wheelWin < n) {
      var w0 = (base + state.wheelWin * seg) * Math.PI / 180;
      var w1 = (base + (state.wheelWin + 1) * seg) * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r - 2, w0, w1);
      ctx.closePath();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#f1f5f9';
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#060809';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#38f2c7';
    ctx.stroke();
    ctx.fillStyle = '#38f2c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('1초', cx, cy);
  }

  function renderItems() {
    var host = el('rouletteItems');
    if (!host) { return; }
    state.wheelWin = -1;   // the list changed, so the last winner no longer applies
    var wrapped = document.querySelector('.wheel-wrap');
    if (wrapped) { wrapped.classList.remove('is-win'); }
    host.innerHTML = '';
    state.items.forEach(function (name, idx) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item';
      btn.setAttribute('aria-label', name + ' 빼기');
      var label = document.createElement('span');
      label.textContent = name;
      var mark = document.createElement('span');
      mark.className = 'item-x';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = '×';
      btn.appendChild(label);
      btn.appendChild(mark);
      btn.addEventListener('click', function () {
        if (state.busy) { return; }
        state.items.splice(idx, 1);
        renderItems();
        drawWheel();
        save();
      });
      li.appendChild(btn);
      host.appendChild(li);
    });
    var note = el('rouletteNote');
    if (note) {
      note.textContent = state.items.length < 2
        ? '항목이 ' + state.items.length + '개입니다. 돌리려면 2개 이상 넣어 주세요.'
        : '항목 ' + state.items.length + '개 · 항목을 누르면 뺍니다 (최대 12개)';
    }
  }

  function addItem(raw) {
    var value = String(raw || '').trim().slice(0, 20);
    if (!value) { return false; }
    if (state.items.length >= 12) { toast('항목은 12개까지 넣을 수 있습니다'); return false; }
    if (state.items.indexOf(value) >= 0) { toast('이미 있는 항목입니다'); return false; }
    state.items.push(value);
    renderItems();
    drawWheel();
    save();
    return true;
  }

  /* which item sits under the pin at the top for a given wheel angle */
  function pointerIndex(angle, n) {
    var seg = 360 / n;
    var off = (((-angle) % 360) + 360) % 360;
    return Math.floor(off / seg) % n;
  }

  function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }
  function easeInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }

  /* v1.4.0 spin: five turns, a long tense slow-down, a small overshoot past the
     winner's centre and a spring back onto it. The overshoot is under a quarter
     of a slice, so the pin never leaves the winning slice. The pin flicks on
     every slice it passes, and the winner lights up when the wheel settles. */
  var SPIN_MS = 4200;
  var SETTLE_AT = 0.86;

  function spinRoulette() {
    if (state.busy) { return; }
    if (state.items.length < 2) { toast('항목을 2개 이상 넣어 주세요'); return; }
    var n = state.items.length;
    var seg = 360 / n;
    var idx = randInt(n);
    var current = ((state.angle % 360) + 360) % 360;
    var need = ((-(idx * seg + seg / 2) - current) % 360 + 360) % 360;
    var total = 360 * 5 + need;
    var from = state.angle;
    var over = Math.min(seg * 0.22, 7);
    var wrap = document.querySelector('.wheel-wrap');
    var pin = document.querySelector('.wheel-pin');

    state.busy = true;
    state.wheelWin = -1;
    setAction(false);
    if (wrap) { wrap.classList.remove('is-win'); wrap.classList.add('is-spinning'); }

    function done() {
      state.angle = (from + total) % 360;
      state.wheelWin = idx;
      drawWheel();
      if (wrap) { wrap.classList.remove('is-spinning'); restartClass(wrap, 'is-win'); }
      state.busy = false;
      setAction(true);
      showResult(MODE_LABEL.roulette, state.items[idx]);
      celebrate(wrap);
    }

    if (reduceMotion()) { done(); return; }

    var start = 0;
    var lastSlice = pointerIndex(from, n);
    var lastTick = 0;
    function frame(now) {
      if (!start) { start = now; }
      var t = clamp((now - start) / SPIN_MS, 0, 1);
      if (t < SETTLE_AT) {
        state.angle = from + (total + over) * easeOutQuint(t / SETTLE_AT);
      } else {
        state.angle = from + total + over * (1 - easeInOutSine((t - SETTLE_AT) / (1 - SETTLE_AT)));
      }
      drawWheel();
      var slice = pointerIndex(state.angle, n);
      if (slice !== lastSlice) {
        lastSlice = slice;
        if (now - lastTick > 45) { lastTick = now; restartClass(pin, 'is-tick'); }
      }
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        done();
      }
    }
    requestAnimationFrame(frame);
  }

  /* ---------- 동전 ---------- */
  /* The two faces carry the player's own two options. Empty options fall back
     to 앞면/뒷면, so the flip still reads correctly for someone who just wants
     a plain coin toss. */
  function coinText(side) {
    var raw = side === 'heads' ? state.coinA : state.coinB;
    var fallback = side === 'heads' ? '앞면' : '뒷면';
    return (raw || '').trim() || fallback;
  }

  function paintCoinFaces() {
    var a = el('coinHeadFace');
    var b = el('coinTailFace');
    if (a) { a.textContent = coinText('heads'); }
    if (b) { b.textContent = coinText('tails'); }
  }

  function readCoinInputs() {
    var a = el('coinOptA');
    var b = el('coinOptB');
    state.coinA = a ? a.value.trim().slice(0, 14) : state.coinA;
    state.coinB = b ? b.value.trim().slice(0, 14) : state.coinB;
    paintCoinFaces();
    save();
  }

  function flipCoin() {
    if (state.busy) { return; }
    readCoinInputs();
    var back = randInt(2) === 1;
    var cur = Math.abs(state.coinDeg);
    var base = Math.round(cur / 360) * 360 + 360 * 6;
    var target = base + (back ? 180 : 0);
    state.coinDeg = target;
    state.coinX = state.coinX === 0 ? 7 : 0;   // a little tilt so it reads as 3D
    state.busy = true;
    setAction(false);

    var coin = el('coin');
    var stage = document.querySelector('.coin-stage');
    if (coin) {
      coin.classList.remove('is-landed');
      coin.style.transitionDuration = reduceMotion() ? '1ms' : '1250ms';
      coin.style.transform = 'rotateX(' + state.coinX + 'deg) rotateY(' + target + 'deg)';
    }
    // v1.4.0: the coin is thrown up and falls back while it turns (CSS
    // `translate`/`scale`, separate from the turning `transform`), its shadow
    // shrinks while it is high, and a sheen runs over the faces.
    if (stage && !reduceMotion()) { stage.classList.remove('is-landed'); restartClass(stage, 'is-tossing'); }

    setTimeout(function () {
      if (coin) { restartClass(coin, 'is-landed'); }
      if (stage) { stage.classList.remove('is-tossing'); restartClass(stage, 'is-landed'); }
      state.busy = false;
      setAction(true);
      if (back) { state.tails += 1; } else { state.heads += 1; }
      var h = el('coinHeads');
      var t = el('coinTails');
      if (h) { h.textContent = String(state.heads); }
      if (t) { t.textContent = String(state.tails); }
      showResult(MODE_LABEL.coin + ' (' + (back ? '뒷면' : '앞면') + ')', coinText(back ? 'tails' : 'heads'));
      celebrate(stage);
    }, reduceMotion() ? 60 : 1280);
  }

  /* ---------- 주사위 ---------- */
  /* 6면은 진짜 주사위입니다: 여섯 면에 1~6 눈금을 그린 정육면체를 CSS 3D로
     세워 두고, 굴릴 때마다 목표 면이 앞을 보도록 통째로 회전시킵니다.
     12·20면은 눈금을 그릴 수 없어 숫자 카드로 보여 줍니다. */
  var DIE_ROT = {
    1: 'rotateY(0deg)',
    6: 'rotateY(180deg)',
    3: 'rotateY(90deg)',
    4: 'rotateY(-90deg)',
    2: 'rotateX(90deg)',
    5: 'rotateX(-90deg)'
  };
  /* which cube rotation brings face n to the front */
  var DIE_LAND = {
    1: { x: 0, y: 0 },
    2: { x: -90, y: 0 },
    3: { x: 0, y: -90 },
    4: { x: 0, y: 90 },
    5: { x: 90, y: 0 },
    6: { x: 0, y: 180 }
  };
  var DIE_HALF = 42;   // half the cube's edge (84px)

  function pipCells(v) {
    var out = '';
    for (var i = 1; i <= 9; i++) {
      out += '<i class="pip' + (PIPS[v].indexOf(i) >= 0 ? '' : ' pip--off') + '"></i>';
    }
    return out;
  }

  function dieFaceHTML(v) {
    return '<span class="df" style="transform:' + DIE_ROT[v] + ' translateZ(' + DIE_HALF + 'px)">'
      + '<span class="df-grid">' + pipCells(v) + '</span></span>';
  }

  function buildDice(n) {
    var host = el('diceRow');
    if (!host) { return; }
    var html = '';
    for (var d = 0; d < n; d++) {
      var faces = '';
      for (var v = 1; v <= 6; v++) { faces += dieFaceHTML(v); }
      html += '<div class="die3d"><div class="die3d-inner">' + faces + '</div></div>';
    }
    host.innerHTML = html;
  }

  /* n full tumbles per roll, then the landing rotation for the rolled face */
  function landTransform(v, spin) {
    var l = DIE_LAND[v] || DIE_LAND[1];
    var turns = 3 + (spin % 3);
    return 'rotateX(' + (360 * turns + l.x) + 'deg) rotateY(' + (360 * (turns + 1) + l.y) + 'deg)';
  }

  function setDiceFaces(values, animate) {
    var inners = document.querySelectorAll('.die3d-inner');
    for (var i = 0; i < inners.length; i++) {
      var v = values[i] || 1;
      state.dieTurn[i] = (state.dieTurn[i] || 0) + 1;
      inners[i].style.transitionDuration = animate ? (reduceMotion() ? '1ms' : '1150ms') : '0ms';
      inners[i].style.transform = landTransform(v, state.dieTurn[i] + i);
    }
  }

  function renderDice(values) {
    var host = el('diceRow');
    if (!host) { return; }
    state.dice = values.slice();
    if (state.sides === 6) {
      if (host.querySelectorAll('.die3d').length !== state.count) { buildDice(state.count); }
      setDiceFaces(values, false);
      return;
    }
    host.innerHTML = '';
    values.forEach(function (v) {
      var die = document.createElement('div');
      die.className = 'die';
      var num = document.createElement('span');
      num.className = 'die-num';
      num.textContent = String(v);
      die.appendChild(num);
      die.setAttribute('aria-label', v + '');
      host.appendChild(die);
    });
  }

  function rollDice() {
    if (state.busy) { return; }
    state.busy = true;
    setAction(false);
    var host = el('diceRow');

    var values = [];
    for (var i = 0; i < state.count; i++) { values.push(randInt(state.sides) + 1); }

    if (state.sides === 6) {
      if (host && host.querySelectorAll('.die3d').length !== state.count) { buildDice(state.count); }
      setDiceFaces(values, true);
    } else if (host) {
      host.classList.add('is-rolling');
    }

    setTimeout(function () {
      if (host) { host.classList.remove('is-rolling'); }
      if (state.sides !== 6) { renderDice(values); }
      else { state.dice = values.slice(); }
      state.busy = false;
      setAction(true);
      var sum = values.reduce(function (a, b) { return a + b; }, 0);
      var value = state.count === 1
        ? values[0] + ' (' + state.sides + '면)'
        : values.join(' + ') + ' = ' + sum;
      showResult(MODE_LABEL.dice, value);
    }, reduceMotion() ? 40 : 1220);
  }

  /* ---------- 제비뽑기 ---------- */
  function lotNamesFromInput() {
    var box = el('lotNames');
    var lines = box ? box.value.split('\n') : [];
    var out = [];
    for (var i = 0; i < state.lotTotal; i++) {
      out.push((lines[i] || '').trim().slice(0, 14));
    }
    state.lotNames = out;
    return out;
  }

  function readLotSettings() {
    var totalEl = el('lotTotal');
    var pickEl = el('lotPick');
    var total = clamp(parseInt(totalEl ? totalEl.value : state.lotTotal, 10) || state.lotTotal, 1, 10);
    var pick = clamp(parseInt(pickEl ? pickEl.value : state.lotPick, 10) || 1, 1, Math.min(5, total));
    state.lotTotal = total;
    state.lotPick = pick;
    if (totalEl) { totalEl.value = String(total); }
    if (pickEl) { pickEl.value = String(pick); }
    return { total: total, pick: pick, names: lotNamesFromInput() };
  }

  function buildLotCards(cfg) {
    var host = el('lotsGrid');
    if (!host) { return []; }
    host.innerHTML = '';
    var cards = [];
    for (var i = 0; i < cfg.total; i++) {
      var card = document.createElement('div');
      card.className = 'lot';
      var num = document.createElement('b');
      num.className = 'lot-n';
      num.textContent = String(i + 1);
      card.appendChild(num);
      if (cfg.names[i]) {
        var nm = document.createElement('span');
        nm.className = 'lot-name';
        nm.textContent = cfg.names[i];
        card.appendChild(nm);
      }
      host.appendChild(card);
      cards.push(card);
    }
    return cards;
  }

  function drawLots() {
    if (state.busy) { return; }
    var cfg = readLotSettings();
    var cards = buildLotCards(cfg);
    if (!cards.length) { return; }

    var pool = [];
    for (var j = 0; j < cfg.total; j++) { pool.push(j); }
    var wins = [];
    for (var k = 0; k < cfg.pick; k++) { wins.push(pool.splice(randInt(pool.length), 1)[0]); }

    state.busy = true;
    setAction(false);

    function highlight(idx) {
      for (var c = 0; c < cards.length; c++) { cards[c].classList.remove('lot--scan'); }
      if (cards[idx]) { cards[idx].classList.add('lot--scan'); }
      state.lotScans += 1;
    }

    function finish() {
      for (var c = 0; c < cards.length; c++) {
        cards[c].classList.remove('lot--scan');
        if (wins.indexOf(c) < 0) { cards[c].classList.add('lot--out'); }
      }
      var delay = 0;
      wins.forEach(function (w) {
        setTimeout(function () {
          if (cards[w]) { cards[w].classList.add('lot--win'); }
        }, delay);
        delay += 240;
      });
      setTimeout(function () {
        state.busy = false;
        setAction(true);
        var nums = wins.map(function (x) { return x + 1; }).sort(function (a, b) { return a - b; });
        var labels = nums.map(function (n) {
          var nm = cfg.names[n - 1];
          return nm ? n + '번 ' + nm : n + '번';
        });
        showResult(MODE_LABEL.lots + ' (당첨 번호)', labels.join(', '));
      }, delay);
    }

    if (reduceMotion() || cfg.total < 2) {
      highlight(wins[0]);
      finish();
      return;
    }

    /* The highlight runs across 1~N fast, then each step is a little longer, and
       the number of steps is chosen so it happens to stop on the winner. */
    var steps = cfg.total + 6;
    steps += ((wins[0] - (steps % cfg.total)) + cfg.total) % cfg.total;
    var step = 0;
    var lastShown = -1;
    function scan() {
      var idx = step % cfg.total;
      if (idx !== lastShown) { highlight(idx); lastShown = idx; }
      if (step >= steps) {
        highlight(wins[0]);
        finish();
        return;
      }
      var p = step / steps;
      step += 1;
      setTimeout(scan, 55 + Math.pow(p, 2.7) * 330);
    }
    scan();
  }

  /* ---------- 화면 ---------- */
  function setAction(on) {
    var btn = el('actionBtn');
    if (btn) { btn.disabled = !on; }
  }

  function setMode(mode) {
    if (state.busy || !MODE_LABEL[mode]) { return; }
    state.mode = mode;
    ['roulette', 'coin', 'dice', 'lots'].forEach(function (m) {
      var tab = el('tab-' + m);
      var panel = el('panel-' + m);
      var on = m === mode;
      if (tab) {
        tab.classList.toggle('chip--on', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.setAttribute('tabindex', on ? '0' : '-1');
      }
      if (panel) { panel.classList.toggle('hidden', !on); }
    });
    var btn = el('actionBtn');
    if (btn) { btn.textContent = MODE_ACTION[mode]; }
    if (mode === 'roulette') { drawWheel(); }
    if (mode === 'coin') {
      var ca = el('coinOptA');
      var cb = el('coinOptB');
      if (ca) { ca.value = state.coinA; }
      if (cb) { cb.value = state.coinB; }
      paintCoinFaces();
    }
    if (mode === 'dice') { renderDice(state.dice.length ? state.dice : [1]); }
    if (mode === 'lots') { buildLotCards(readLotSettings()); }
    save();
    track('decide_mode', { mode: mode });
  }

  function act() {
    if (state.mode === 'roulette') { spinRoulette(); }
    else if (state.mode === 'coin') { flipCoin(); }
    else if (state.mode === 'dice') { rollDice(); }
    else { drawLots(); }
  }

  function bindChips(group, attr, apply) {
    var nodes = document.querySelectorAll('[' + attr + ']');
    for (var i = 0; i < nodes.length; i++) {
      (function (node) {
        node.addEventListener('click', function () {
          if (state.busy) { return; }
          var siblings = document.querySelectorAll('[' + attr + ']');
          for (var s = 0; s < siblings.length; s++) { siblings[s].classList.remove('chip--on'); }
          node.classList.add('chip--on');
          apply(node.getAttribute(attr));
        });
      })(nodes[i]);
    }
  }

  function init() {
    if (LANDING) { applyLanding(); } else { load(); }

    var tabs = ['roulette', 'coin', 'dice', 'lots'];
    tabs.forEach(function (m) {
      var tab = el('tab-' + m);
      if (!tab) { return; }
      tab.addEventListener('click', function () { setMode(m); });
      tab.addEventListener('keydown', function (ev) {
        var at = tabs.indexOf(m);
        if (ev.key === 'ArrowRight') { ev.preventDefault(); setMode(tabs[(at + 1) % tabs.length]); focusTab(tabs[(at + 1) % tabs.length]); }
        if (ev.key === 'ArrowLeft') { ev.preventDefault(); setMode(tabs[(at + tabs.length - 1) % tabs.length]); focusTab(tabs[(at + tabs.length - 1) % tabs.length]); }
      });
    });

    var action = el('actionBtn');
    if (action) { action.addEventListener('click', act); }

    var input = el('rouletteInput');
    var addBtn = el('rouletteAdd');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        if (input && addItem(input.value)) { input.value = ''; input.focus(); }
      });
    }
    if (input) {
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          if (addItem(input.value)) { input.value = ''; }
        }
      });
    }

    var presets = document.querySelectorAll('[data-preset]');
    for (var p = 0; p < presets.length; p++) {
      (function (node) {
        node.addEventListener('click', function () {
          if (state.busy) { return; }
          var set = PRESETS[node.getAttribute('data-preset')];
          if (!set) { return; }
          state.items = set.slice();
          renderItems();
          drawWheel();
          save();
          toast('예시 항목을 채웠습니다');
        });
      })(presets[p]);
    }

    bindChips(null, 'data-sides', function (v) {
      var n = parseInt(v, 10);
      if (n === 6 || n === 12 || n === 20) {
        state.sides = n;
        state.dice = [1];
        state.dieTurn = [0, 0];
        renderDice(state.count === 1 ? [1] : [1, 1]);
        save();
      }
    });
    bindChips(null, 'data-count', function (v) {
      var n = parseInt(v, 10);
      if (n === 1 || n === 2) {
        state.count = n;
        state.dieTurn = [0, 0];
        renderDice(n === 1 ? [1] : [1, 1]);
        save();
      }
    });

    /* 동전 선택지 — 화면의 앞뒤 글자가 입력한 값을 그대로 따라갑니다 */
    ['coinOptA', 'coinOptB'].forEach(function (id) {
      var input = el(id);
      if (!input) { return; }
      input.addEventListener('input', readCoinInputs);
      input.addEventListener('change', readCoinInputs);
    });
    var coinPresets = document.querySelectorAll('[data-coin-preset]');
    for (var cp = 0; cp < coinPresets.length; cp++) {
      (function (node) {
        node.addEventListener('click', function () {
          if (state.busy) { return; }
          var pair = COIN_PRESETS[node.getAttribute('data-coin-preset')];
          if (!pair) { return; }
          var a = el('coinOptA');
          var b = el('coinOptB');
          if (a) { a.value = pair[0]; }
          if (b) { b.value = pair[1]; }
          readCoinInputs();
          toast('선택지를 채웠습니다');
        });
      })(coinPresets[cp]);
    }

    /* 제비뽑기 — 개수·항목을 바꾸면 카드가 바로 다시 그려집니다 */
    ['lotTotal', 'lotPick', 'lotNames'].forEach(function (id) {
      var input = el(id);
      if (!input) { return; }
      var onChange = function () {
        if (state.busy) { return; }
        buildLotCards(readLotSettings());
        save();
      };
      input.addEventListener('change', onChange);
      if (id === 'lotNames') { input.addEventListener('input', onChange); }
    });

    var copy = el('copyBtn');
    if (copy) {
      copy.disabled = true;
      copy.addEventListener('click', copyResult);
    }

    // 저장된 선택을 화면에 반영
    var sideChips = document.querySelectorAll('[data-sides]');
    for (var s = 0; s < sideChips.length; s++) {
      sideChips[s].classList.toggle('chip--on', parseInt(sideChips[s].getAttribute('data-sides'), 10) === state.sides);
    }
    var countChips = document.querySelectorAll('[data-count]');
    for (var c = 0; c < countChips.length; c++) {
      countChips[c].classList.toggle('chip--on', parseInt(countChips[c].getAttribute('data-count'), 10) === state.count);
    }

    renderItems();
    renderDice(state.count === 1 ? [1] : [1, 1]);
    drawWheel();
    var ca = el('coinOptA');
    var cb = el('coinOptB');
    if (ca) { ca.value = state.coinA; }
    if (cb) { cb.value = state.coinB; }
    paintCoinFaces();
    var lt = el('lotTotal');
    var lp = el('lotPick');
    if (lt) { lt.value = String(state.lotTotal); }
    if (lp) { lp.value = String(state.lotPick); }
    buildLotCards(readLotSettings());
    setMode(state.mode);
    track('decide_open', LANDING ? { mode: state.mode, landing: LANDING.slug } : { mode: state.mode });
  }

  function focusTab(m) {
    var tab = el('tab-' + m);
    if (tab) { tab.focus(); }
  }

  // 검증용 읽기 전용 창구 (tools/qa.py)
  window.quickDecisionSnapshot = function () {
    return {
      mode: state.mode,
      landing: LANDING ? LANDING.slug : '',
      presetKeys: Object.keys(PRESETS),
      busy: state.busy,
      last: state.last,
      items: state.items.slice(),
      heads: state.heads,
      tails: state.tails,
      coinFaces: [coinText('heads'), coinText('tails')],
      coinDeg: state.coinDeg,
      wheelWin: state.wheelWin,
      wheelPointer: state.items.length ? pointerIndex(state.angle, state.items.length) : -1,
      fxBursts: state.fxBursts,
      dice: state.dice.slice(),
      diceCubes: document.querySelectorAll('.die3d').length,
      dicePips: document.querySelectorAll('.die3d .df .pip:not(.pip--off)').length,
      lotTotal: state.lotTotal,
      lotPick: state.lotPick,
      lotCards: document.querySelectorAll('#lotsGrid .lot').length,
      lotWins: document.querySelectorAll('#lotsGrid .lot--win').length,
      lotScan: document.querySelectorAll('#lotsGrid .lot--scan').length,
      lotScans: state.lotScans,
      lotNames: state.lotNames.slice()
    };
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
