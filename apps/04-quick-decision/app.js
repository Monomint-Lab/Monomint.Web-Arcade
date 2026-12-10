/* 1초 결정기 — 룰렛 · 동전 · 주사위 · 제비뽑기
   외부 라이브러리 없음. 무작위는 crypto.getRandomValues, 저장은 이 기기의
   localStorage 한 곳(quickdecision.v1)뿐입니다. 서버로 보내는 값은 없습니다. */
(function () {
  'use strict';

  var LS_KEY = 'quickdecision.v1';
  var MODE_LABEL = { roulette: '룰렛', coin: '동전', dice: '주사위', lots: '제비뽑기' };
  var MODE_ACTION = {
    roulette: '룰렛 돌리기',
    coin: '동전 던지기',
    dice: '주사위 굴리기',
    lots: '제비뽑기'
  };
  var PRESETS = {
    lunch: ['김치찌개', '된장찌개', '제육볶음', '김밥', '파스타', '샐러드'],
    weekend: ['등산', '영화', '집에서 휴식', '카페 투어', '드라이브', '전시회'],
    work: ['긴급 메일 답장', '보고서 마감', '회의 준비', '자료 조사', '정리·문서화', '내일 할 일']
  };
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
    coinDeg: 0,
    heads: 0,
    tails: 0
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
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        items: state.items, mode: state.mode, sides: state.sides, count: state.count
      }));
    } catch (e) { /* 저장이 막힌 브라우저는 이번 판만 */ }
  }

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!raw || typeof raw !== 'object') { return; }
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
    } catch (e) { /* 깨진 저장값은 무시하고 기본값으로 */ }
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

  function spinRoulette() {
    if (state.busy) { return; }
    if (state.items.length < 2) { toast('항목을 2개 이상 넣어 주세요'); return; }
    var n = state.items.length;
    var seg = 360 / n;
    var idx = randInt(n);
    var current = ((state.angle % 360) + 360) % 360;
    var need = ((-(idx * seg + seg / 2) - current) % 360 + 360) % 360;
    var total = 360 * 4 + need;
    var from = state.angle;

    state.busy = true;
    setAction(false);

    if (reduceMotion()) {
      state.angle = (from + total) % 360;
      drawWheel();
      state.busy = false;
      setAction(true);
      showResult(MODE_LABEL.roulette, state.items[idx]);
      return;
    }

    var start = 0;
    function frame(now) {
      if (!start) { start = now; }
      var t = clamp((now - start) / 3000, 0, 1);
      var ease = 1 - Math.pow(1 - t, 3);
      state.angle = from + total * ease;
      drawWheel();
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        state.angle = (from + total) % 360;
        state.busy = false;
        setAction(true);
        showResult(MODE_LABEL.roulette, state.items[idx]);
      }
    }
    requestAnimationFrame(frame);
  }

  /* ---------- 동전 ---------- */
  function flipCoin() {
    if (state.busy) { return; }
    var back = randInt(2) === 1;
    var cur = state.coinDeg;
    var base = Math.round(cur / 360) * 360 + 360 * 5;
    var target = base + (back ? 180 : 0);
    state.coinDeg = target;
    state.busy = true;
    setAction(false);

    var coin = el('coin');
    if (coin) {
      coin.style.transitionDuration = reduceMotion() ? '1ms' : '1150ms';
      coin.style.transform = 'rotateY(' + target + 'deg)';
    }

    setTimeout(function () {
      state.busy = false;
      setAction(true);
      if (back) { state.tails += 1; } else { state.heads += 1; }
      var h = el('coinHeads');
      var t = el('coinTails');
      if (h) { h.textContent = String(state.heads); }
      if (t) { t.textContent = String(state.tails); }
      showResult(MODE_LABEL.coin, back ? '뒷면' : '앞면');
    }, reduceMotion() ? 60 : 1180);
  }

  /* ---------- 주사위 ---------- */
  function renderDice(values) {
    var host = el('diceRow');
    if (!host) { return; }
    host.innerHTML = '';
    values.forEach(function (v) {
      var die = document.createElement('div');
      die.className = 'die';
      if (state.sides === 6 && PIPS[v]) {
        die.classList.add('die--pips');
        PIPS[v].forEach(function (pos) {
          var pip = document.createElement('span');
          pip.className = 'pip';
          pip.style.gridRow = String(Math.ceil(pos / 3));
          pip.style.gridColumn = String(((pos - 1) % 3) + 1);
          die.appendChild(pip);
        });
        die.setAttribute('aria-label', v + '');
      } else {
        var num = document.createElement('span');
        num.className = 'die-num';
        num.textContent = String(v);
        die.appendChild(num);
      }
      host.appendChild(die);
    });
  }

  function rollDice() {
    if (state.busy) { return; }
    state.busy = true;
    setAction(false);
    var host = el('diceRow');
    if (host) { host.classList.add('is-rolling'); }

    var values = [];
    for (var i = 0; i < state.count; i++) { values.push(randInt(state.sides) + 1); }

    setTimeout(function () {
      if (host) { host.classList.remove('is-rolling'); }
      renderDice(values);
      state.busy = false;
      setAction(true);
      var sum = values.reduce(function (a, b) { return a + b; }, 0);
      var value = state.count === 1 ? values[0] + ' (' + state.sides + '면)' : values.join(' + ') + ' = ' + sum;
      showResult(MODE_LABEL.dice, value);
    }, reduceMotion() ? 40 : 620);
  }

  /* ---------- 제비뽑기 ---------- */
  function drawLots() {
    if (state.busy) { return; }
    var totalEl = el('lotTotal');
    var pickEl = el('lotPick');
    var total = clamp(parseInt(totalEl ? totalEl.value : 10, 10) || 10, 2, 30);
    var pick = clamp(parseInt(pickEl ? pickEl.value : 1, 10) || 1, 1, Math.min(5, total));
    if (totalEl) { totalEl.value = String(total); }
    if (pickEl) { pickEl.value = String(pick); }

    var host = el('lotsGrid');
    if (!host) { return; }
    host.innerHTML = '';
    var cards = [];
    for (var i = 1; i <= total; i++) {
      var card = document.createElement('div');
      card.className = 'lot';
      card.textContent = String(i);
      host.appendChild(card);
      cards.push(card);
    }

    var pool = [];
    for (var j = 0; j < total; j++) { pool.push(j); }
    var wins = [];
    for (var k = 0; k < pick; k++) { wins.push(pool.splice(randInt(pool.length), 1)[0]); }

    state.busy = true;
    setAction(false);
    var step = 0;
    var gap = reduceMotion() ? 100 : 420;

    function reveal() {
      if (step < wins.length) {
        var card = cards[wins[step]];
        if (card) { card.classList.add('lot--win'); }
        step += 1;
        setTimeout(reveal, gap);
        return;
      }
      for (var m = 0; m < cards.length; m++) {
        if (wins.indexOf(m) < 0) { cards[m].classList.add('lot--out'); }
      }
      state.busy = false;
      setAction(true);
      var nums = wins.map(function (x) { return x + 1; }).sort(function (a, b) { return a - b; });
      showResult(MODE_LABEL.lots + ' (당첨 번호)', nums.join(', ') + '번');
    }
    setTimeout(reveal, reduceMotion() ? 40 : 240);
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
    load();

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
        renderDice([state.sides]);
        save();
      }
    });
    bindChips(null, 'data-count', function (v) {
      var n = parseInt(v, 10);
      if (n === 1 || n === 2) {
        state.count = n;
        renderDice([1]);
        save();
      }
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
    renderDice([1]);
    drawWheel();
    setMode(state.mode);
    track('decide_open', { mode: state.mode });
  }

  function focusTab(m) {
    var tab = el('tab-' + m);
    if (tab) { tab.focus(); }
  }

  // 검증용 읽기 전용 창구 (tools/qa.py)
  window.quickDecisionSnapshot = function () {
    return {
      mode: state.mode,
      busy: state.busy,
      last: state.last,
      items: state.items.slice(),
      heads: state.heads,
      tails: state.tails
    };
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
