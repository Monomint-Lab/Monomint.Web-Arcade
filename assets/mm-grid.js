/* MonoMint 격자 모듈 — mm-grid.js v1.0.1 (1221-54 §1 · 킹받는 퀸이 먼저 쓰고 밀당이 재사용)
   외부 라이브러리·외부 요청 0건. 칸마다 <button> 1개(CSS Grid)라 키보드·읽기 도구·대비가 그대로 됩니다.
   판정(충돌·완료)은 격자가 하지 않고 게임이 규칙으로 계산해 flag/done으로 넘깁니다.

     var g = MMGrid.create(el, {
       rows: 6, cols: 6,
       regions: ['ABBCCC', ...],            // 있으면 구역 색·무늬, 없으면 바닥만
       cycle: ['empty', 'mark', 'place'],   // 탭 순환. null이면 탭 = 고르기만(onSelect)
       drag: 'mark',                        // 드래그로 칠할 상태. null이면 드래그 없음
       onChange: function (r, c, from, to, how) {},   // how: tap | drag | undo | hint | api
       onSelect: function (r, c) {}
     });
     g.get(r, c) · g.set(r, c, state, how) · g.flag(cells, kind) · g.clearFlags(kind)
     g.overlay(cells, kind) · g.clearOverlay(kind) · g.done(cells) · g.undo() · g.lock(on)
     g.snapshot() · g.restore(snap) · g.destroy()
   flag 종류: conflict | hint.  overlay 종류: arrow:N|E|S|W · hatch · dash · fall · unit:me · unit:foe */
(function (root) {
  'use strict';

  var VERSION = '1.0.1';
  var STATES = ['empty', 'mark', 'place'];

  /* 구역색 파스텔 8색 + 무늬 4종(없음·점·가로줄·빗금). 색을 못 구별해도 무늬로 갈린다 */
  var SWATCH = ['#f4b6b0', '#f6d6a0', '#bfe3b4', '#a9d8ec', '#cdb9ec', '#f2c6e0', '#b8e6d9', '#d9d9a6'];
  var NAMES = {
    ko: ['분홍', '모래', '연두', '하늘', '보라', '장미', '청록', '올리브'],
    en: ['coral', 'sand', 'green', 'sky', 'lilac', 'rose', 'aqua', 'olive']
  };
  var TEXT = {
    ko: {
      cell: '{r}행 {c}열, {state}{region}', empty: '빈칸', mark: '× 표시', place: '왕관', conflict: '격침', hint: '힌트',
      region: ', {name} 구역', solved: '완성', board: '퍼즐 판'
    },
    en: {
      cell: 'Row {r} col {c}, {state}{region}', empty: 'empty', mark: 'marked', place: 'crown', conflict: 'conflict', hint: 'hint',
      region: ', {name} region', solved: 'Solved', board: 'Puzzle board'
    }
  };

  var CSS = [
    '.mmg{position:relative;display:grid;width:min(100%,480px);aspect-ratio:1/1;margin:0 auto;gap:0;touch-action:none;',
    'user-select:none;-webkit-user-select:none;background:var(--mm-bg,#060809);border:2px solid var(--mm-line-2,rgba(255,255,255,.15));border-radius:12px;overflow:hidden}',
    '.mmg-cell{all:unset;box-sizing:border-box;position:relative;display:flex;align-items:center;justify-content:center;cursor:pointer;',
    'background-color:var(--mmg-bg,#1b2321);color:#0b0f10;border:1px solid rgba(0,0,0,.16);-webkit-tap-highlight-color:transparent}',
    '.mmg-cell:focus-visible{outline:3px solid var(--mm-mint,#38f2c7);outline-offset:-3px;z-index:2}',
    '.mmg-cell:active::after,.mmg-cell.mmg-press::after{content:"";position:absolute;inset:0;background:rgba(255,255,255,.08)}',
    '.mmg-cell.b-t{border-top:3px solid var(--mm-bg,#060809)}.mmg-cell.b-r{border-right:3px solid var(--mm-bg,#060809)}',
    '.mmg-cell.b-b{border-bottom:3px solid var(--mm-bg,#060809)}.mmg-cell.b-l{border-left:3px solid var(--mm-bg,#060809)}',
    '.mmg-p1{background-image:radial-gradient(rgba(0,0,0,.2) 1.4px,transparent 1.6px);background-size:9px 9px}',
    '.mmg-p2{background-image:repeating-linear-gradient(0deg,rgba(0,0,0,.14) 0 2px,transparent 2px 7px)}',
    '.mmg-p3{background-image:repeating-linear-gradient(45deg,rgba(0,0,0,.14) 0 2px,transparent 2px 7px)}',
    '.mmg-glyph{width:64%;height:64%;display:block;pointer-events:none}',
    '.mmg-glyph.mmg-x{width:40%;height:40%}',
    '.mmg-cell.mmg-conflict{box-shadow:inset 0 0 0 2px var(--mm-coral,#ff7a6b);background-image:repeating-linear-gradient(135deg,rgba(255,122,107,.55) 0 3px,transparent 3px 8px)}',
    '.mmg-cell.mmg-conflict.mmg-s-place::before{content:"!";position:absolute;top:1px;right:3px;font:800 14px/1 system-ui,sans-serif;color:#7a1d12;background:#ffd9d3;border-radius:8px;padding:2px 4px;z-index:1}',
    '.mmg-cell.mmg-hint{outline:2px dashed var(--mm-mint,#38f2c7);outline-offset:-3px;animation:mmg-hint .3s ease-out}',
    '.mmg-cell.mmg-hint::after{content:"";position:absolute;inset:0;background:rgba(56,242,199,.30)}',
    '.mmg-cell.mmg-s-mark .mmg-glyph{animation:mmg-pop .12s ease-out}',
    '.mmg-cell.mmg-s-place .mmg-glyph{animation:mmg-squish .18s ease-out}',
    '.mmg-cell.mmg-conflict{animation:mmg-shake .2s ease-out}',
    '.mmg.mmg-done{border-color:var(--mm-mint,#38f2c7)}',
    '.mmg.mmg-done .mmg-cell.mmg-s-place .mmg-glyph{animation:mmg-win .5s ease-out both;animation-delay:var(--mmg-d,0ms);filter:drop-shadow(0 0 4px #ffd54a)}',
    '.mmg-ov{position:absolute;inset:0;pointer-events:none;display:flex;align-items:center;justify-content:center;font:800 18px/1 system-ui,sans-serif}',
    '.mmg-ov-dash{outline:2px dashed var(--mm-mint,#38f2c7);outline-offset:-3px}',
    '.mmg-ov-hatch{background-image:repeating-linear-gradient(135deg,rgba(255,122,107,.6) 0 3px,transparent 3px 8px)}',
    '.mmg-ov-fall{background:rgba(0,0,0,.45)}',
    '.mmg-mag{position:fixed;z-index:50;width:56px;height:56px;margin:-84px 0 0 -28px;border-radius:12px;border:2px solid var(--mm-mint,#38f2c7);',
    'background:var(--mm-bg-2,#0b0f10);display:flex;align-items:center;justify-content:center;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.5)}',
    '.mmg-mag .mmg-glyph{width:60%;height:60%}',
    '@keyframes mmg-pop{from{transform:scale(.8)}to{transform:scale(1)}}',
    '@keyframes mmg-squish{from{transform:scale(1.15)}to{transform:scale(1)}}',
    '@keyframes mmg-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}',
    '@keyframes mmg-hint{from{opacity:.4}to{opacity:1}}',
    '@keyframes mmg-win{0%{transform:scale(1)}40%{transform:scale(1.22)}100%{transform:scale(1)}}',
    '@media (prefers-reduced-motion:reduce){.mmg *,.mmg-cell{animation:none!important;transition:none!important}}'
  ].join('');

  var SVG = {
    crown: '<svg class="mmg-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 18.5h18M4 17l-1-9 5 4 4-7 4 7 5-4-1 9z" fill="#0b0f10" stroke="#38f2c7" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    mark: '<svg class="mmg-glyph mmg-x" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="#1e2926" stroke-width="3.4" stroke-linecap="round"/></svg>'
  };

  function injectCss() {
    var doc = root.document;
    if (!doc || doc.getElementById('mmg-css')) { return; }
    var st = doc.createElement('style');
    st.id = 'mmg-css';
    st.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function lang() {
    var doc = root.document;
    return doc && /^en/i.test(doc.documentElement.getAttribute('lang') || '') ? 'en' : 'ko';
  }
  function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] == null ? m : o[k]; }); }
  function key(r, c) { return r + ',' + c; }

  /* 구역 글자 → 색·무늬 번호. 글자 순서(A부터) 그대로 번호를 줘서 판이 달라도 같은 글자는 같은 색 */
  function regionIndex(ch) { return Math.max(0, String(ch).charCodeAt(0) - 65); }

  function create(el, opts) {
    var o = opts || {};
    var rows = o.rows | 0, cols = o.cols | 0;
    if (!el || rows < 1 || cols < 1) { throw new Error('MMGrid: rows/cols/el required'); }
    var cycle = o.cycle === undefined ? STATES.slice() : o.cycle;
    var dragState = o.drag === undefined ? 'mark' : o.drag;
    var regions = o.regions || null;
    var T = TEXT[lang()], NM = NAMES[lang()];
    injectCss();

    var state = [], i, j;
    for (i = 0; i < rows; i++) { state.push([]); for (j = 0; j < cols; j++) { state[i].push('empty'); } }
    var flags = { conflict: {}, hint: {} };
    var overlays = {};         /* kind → { 'r,c': element } */
    var cells = [];
    var undoStack = [];
    var gesture = null;        /* 드래그 한 번 = 한 묶음 */
    var locked = false;
    var destroyed = false;
    var mag = null;

    el.classList.add('mmg');
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', o.label || T.board);
    el.style.gridTemplateColumns = 'repeat(' + cols + ',1fr)';
    el.style.gridTemplateRows = 'repeat(' + rows + ',1fr)';
    el.style.aspectRatio = cols + ' / ' + rows;
    el.textContent = '';

    function regionAt(r, c) { return regions && regions[r] ? regions[r].charAt(c) : null; }

    function build() {
      for (var r = 0; r < rows; r++) {
        cells.push([]);
        for (var c = 0; c < cols; c++) {
          var b = root.document.createElement('button');
          b.type = 'button';
          b.className = 'mmg-cell';
          b.setAttribute('data-r', r); b.setAttribute('data-c', c);
          b.tabIndex = (r === 0 && c === 0) ? 0 : -1;
          var rg = regionAt(r, c);
          if (rg) {
            var idx = regionIndex(rg);
            b.style.setProperty('--mmg-bg', SWATCH[idx % SWATCH.length]);
            var pat = idx % 4;
            if (pat) { b.classList.add('mmg-p' + pat); }
            if (regionAt(r - 1, c) !== rg) { b.classList.add('b-t'); }
            if (regionAt(r + 1, c) !== rg) { b.classList.add('b-b'); }
            if (regionAt(r, c - 1) !== rg) { b.classList.add('b-l'); }
            if (regionAt(r, c + 1) !== rg) { b.classList.add('b-r'); }
          }
          el.appendChild(b);
          cells[r].push(b);
          paint(r, c);
        }
      }
    }

    function labelOf(r, c) {
      var st = flags.conflict[key(r, c)] ? T.conflict : state[r][c] === 'place' ? T.place : state[r][c] === 'mark' ? T.mark : T.empty;
      if (flags.hint[key(r, c)]) { st += ', ' + T.hint; }
      var rg = regionAt(r, c);
      return fmt(T.cell, { r: r + 1, c: c + 1, state: st, region: rg ? fmt(T.region, { name: NM[regionIndex(rg) % NM.length] }) : '' });
    }

    function paint(r, c) {
      var b = cells[r][c], s = state[r][c];
      b.classList.remove('mmg-s-empty', 'mmg-s-mark', 'mmg-s-place');
      b.classList.add('mmg-s-' + s);
      b.classList.toggle('mmg-conflict', !!flags.conflict[key(r, c)]);
      b.classList.toggle('mmg-hint', !!flags.hint[key(r, c)]);
      var glyph = b.querySelector('.mmg-glyph');
      var want = s === 'place' ? SVG.crown : s === 'mark' ? SVG.mark : '';
      var cur = b.getAttribute('data-glyph') || '';
      if (cur !== s) {
        if (glyph) { glyph.parentNode.removeChild(glyph); }
        if (want) { b.insertAdjacentHTML('afterbegin', want); }
        b.setAttribute('data-glyph', s);
      }
      b.setAttribute('aria-label', labelOf(r, c));
    }

    function set(r, c, to, how) {
      if (!cells[r] || !cells[r][c] || STATES.indexOf(to) < 0) { return false; }
      var from = state[r][c];
      if (from === to) { return false; }
      state[r][c] = to;
      paint(r, c);
      if (how !== 'undo' && how !== 'api') {
        var entry = { r: r, c: c, from: from, to: to };
        if (gesture) { gesture.push(entry); } else { undoStack.push([entry]); }
      }
      if (typeof o.onChange === 'function') { o.onChange(r, c, from, to, how || 'api'); }
      return true;
    }

    function tap(r, c) {
      if (locked) { return; }
      if (!cycle) { if (typeof o.onSelect === 'function') { o.onSelect(r, c); } return; }
      var at = cycle.indexOf(state[r][c]);
      set(r, c, cycle[(at + 1) % cycle.length], 'tap');
    }

    function undo() {
      if (locked) { return false; }
      var group = undoStack.pop();
      if (!group) { return false; }
      for (var k = group.length - 1; k >= 0; k--) {
        var e = group[k];
        state[e.r][e.c] = e.from;
        paint(e.r, e.c);
        if (typeof o.onChange === 'function') { o.onChange(e.r, e.c, e.to, e.from, 'undo'); }
      }
      return true;
    }

    /* 손가락 위치 → 가장 가까운 칸 중심(= 칸 안쪽 좌표). 판 밖이면 null */
    function cellAt(x, y) {
      var rect = el.getBoundingClientRect();
      var bw = el.clientLeft || 0;
      var w = (rect.width - bw * 2) / cols, h = (rect.height - bw * 2) / rows;
      var c = Math.floor((x - rect.left - bw) / w), r = Math.floor((y - rect.top - bw) / h);
      if (r < 0 || c < 0 || r >= rows || c >= cols) { return null; }
      return { r: r, c: c, small: Math.min(w, h) < 44 };
    }

    function showMag(x, y, hit) {
      if (!hit || !hit.small) { hideMag(); return; }
      if (!mag) { mag = root.document.createElement('div'); mag.className = 'mmg-mag'; mag.setAttribute('aria-hidden', 'true'); root.document.body.appendChild(mag); }
      var s = state[hit.r][hit.c];
      mag.innerHTML = s === 'place' ? SVG.crown : s === 'mark' ? SVG.mark : '';
      mag.style.left = x + 'px'; mag.style.top = y + 'px';
      mag.style.backgroundColor = SWATCH[regionIndex(regionAt(hit.r, hit.c) || 'A') % SWATCH.length];
    }
    function hideMag() { if (mag && mag.parentNode) { mag.parentNode.removeChild(mag); } mag = null; }

    var down = null;           /* { r, c, moved } */
    function onDown(e) {
      if (locked || (e.button != null && e.button > 0)) { return; }
      var hit = cellAt(e.clientX, e.clientY);
      if (!hit) { return; }
      down = { r: hit.r, c: hit.c, x: e.clientX, y: e.clientY, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      showMag(e.clientX, e.clientY, hit);
      e.preventDefault();
    }
    function onMove(e) {
      if (!down) { return; }
      var hit = cellAt(e.clientX, e.clientY);
      showMag(e.clientX, e.clientY, hit);
      /* 빠르게 그으면 이벤트 사이 칸이 빠진다 → 직전 점부터 칸 크기의 1/4 간격으로 따라간다 */
      var x0 = down.x, y0 = down.y, dx = e.clientX - x0, dy = e.clientY - y0;
      down.x = e.clientX; down.y = e.clientY;
      if (!dragState || !cycle || locked) { return; }
      var step = Math.max(1, el.getBoundingClientRect().width / cols / 4);
      var n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / step));
      for (var k = 1; k <= n; k++) { sweep(cellAt(x0 + dx * k / n, y0 + dy * k / n)); }
    }
    /* 빈칸에서 시작한 드래그는 채우고, × 에서 시작한 드래그는 지운다. 왕관은 안 건드림 */
    function sweep(hit) {
      if (!hit || (hit.r === down.r && hit.c === down.c && !down.moved)) { return; }
      if (!down.moved) {
        down.moved = true; gesture = [];
        down.erase = state[down.r][down.c] === dragState;
        paintDrag(down.r, down.c);
      }
      paintDrag(hit.r, hit.c);
    }
    function paintDrag(r, c) {
      if (state[r][c] === (down.erase ? dragState : 'empty')) { set(r, c, down.erase ? 'empty' : dragState, 'drag'); }
    }
    function onUp(e) {
      if (!down) { return; }
      var d = down; down = null; hideMag();
      if (d.moved) {
        if (gesture && gesture.length) { undoStack.push(gesture); }
        gesture = null;
      } else {
        var hit = cellAt(e.clientX, e.clientY);
        if (hit && hit.r === d.r && hit.c === d.c) { tap(d.r, d.c); }
      }
      cells[d.r][d.c].focus({ preventScroll: true });
    }
    function onCancel() { down = null; hideMag(); if (gesture && gesture.length) { undoStack.push(gesture); } gesture = null; }

    function onKey(e) {
      var t = e.target;
      if (!t || !t.getAttribute || t.getAttribute('data-r') == null) { return; }
      var r = +t.getAttribute('data-r'), c = +t.getAttribute('data-c'), nr = r, nc = c, k = e.key;
      if (k === 'ArrowUp') { nr = Math.max(0, r - 1); }
      else if (k === 'ArrowDown') { nr = Math.min(rows - 1, r + 1); }
      else if (k === 'ArrowLeft') { nc = Math.max(0, c - 1); }
      else if (k === 'ArrowRight') { nc = Math.min(cols - 1, c + 1); }
      else if (k === 'Enter' || k === ' ' || k === 'Spacebar') { e.preventDefault(); tap(r, c); return; }
      else if (k === 'x' || k === 'X') {
        e.preventDefault();
        if (!locked && cycle) { set(r, c, state[r][c] === 'mark' ? 'empty' : state[r][c] === 'empty' ? 'mark' : state[r][c], 'tap'); }
        return;
      }
      else if (k === 'z' || k === 'Z') { e.preventDefault(); undo(); return; }
      else { return; }
      e.preventDefault();
      cells[r][c].tabIndex = -1; cells[nr][nc].tabIndex = 0; cells[nr][nc].focus();
    }

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('keydown', onKey);
    el.addEventListener('click', function (e) { e.preventDefault(); });   /* 클릭은 위 포인터·키 처리가 대신함 */

    build();

    function eachCell(list, fn) { (list || []).forEach(function (p) { if (cells[p[0]] && cells[p[0]][p[1]]) { fn(p[0], p[1]); } }); }

    var api = {
      version: VERSION,
      get: function (r, c) { return state[r] && state[r][c]; },
      set: set,
      flag: function (list, kind) {
        if (!flags[kind]) { return; }
        eachCell(list, function (r, c) { flags[kind][key(r, c)] = true; paint(r, c); });
      },
      clearFlags: function (kind) {
        var kinds = kind ? [kind] : Object.keys(flags);
        kinds.forEach(function (kd) {
          var was = Object.keys(flags[kd] || {});
          flags[kd] = {};
          was.forEach(function (k) { var p = k.split(','); paint(+p[0], +p[1]); });
        });
      },
      overlay: function (list, kind) {
        var kd = String(kind);
        overlays[kd] = overlays[kd] || {};
        eachCell(list, function (r, c) {
          var k = key(r, c);
          if (overlays[kd][k]) { return; }
          var d = root.document.createElement('span');
          var base = kd.split(':')[0];
          d.className = 'mmg-ov mmg-ov-' + base;
          d.setAttribute('aria-hidden', 'true');
          if (base === 'arrow') { d.textContent = { N: '↑', E: '→', S: '↓', W: '←' }[kd.split(':')[1]] || '•'; d.style.color = '#7a1d12'; }
          else if (base === 'unit') { d.textContent = kd.split(':')[1] === 'me' ? '●' : '▲'; d.style.color = kd.split(':')[1] === 'me' ? '#0b4a3b' : '#7a1d12'; }
          cells[r][c].appendChild(d);
          overlays[kd][k] = d;
        });
      },
      clearOverlay: function (kind) {
        Object.keys(overlays).forEach(function (kd) {
          if (kind && kd !== kind) { return; }
          Object.keys(overlays[kd]).forEach(function (k) { var d = overlays[kd][k]; if (d.parentNode) { d.parentNode.removeChild(d); } });
          overlays[kd] = {};
        });
      },
      done: function (list) {
        locked = true;
        el.classList.add('mmg-done');
        var n = 0;
        eachCell(list || [], function (r, c) { cells[r][c].style.setProperty('--mmg-d', (n * 40) + 'ms'); n += 1; });
        el.setAttribute('aria-label', (o.label || T.board) + ' — ' + T.solved);
      },
      undo: undo,
      canUndo: function () { return undoStack.length > 0; },
      lock: function (on) { locked = !!on; },
      isLocked: function () { return locked; },
      snapshot: function () { return { s: state.map(function (row) { return row.slice(); }), u: undoStack.map(function (g) { return g.slice(); }) }; },
      restore: function (snap) {
        if (!snap || !snap.s) { return; }
        for (var r = 0; r < rows; r++) { for (var c = 0; c < cols; c++) { state[r][c] = snap.s[r][c]; paint(r, c); } }
        undoStack = (snap.u || []).map(function (g) { return g.slice(); });
        el.classList.remove('mmg-done');
        locked = false;
      },
      clear: function () {
        for (var r = 0; r < rows; r++) { for (var c = 0; c < cols; c++) { state[r][c] = 'empty'; } }
        undoStack = []; flags = { conflict: {}, hint: {} };
        this.clearOverlay();
        el.classList.remove('mmg-done'); locked = false;
        for (r = 0; r < rows; r++) { for (c = 0; c < cols; c++) { paint(r, c); } }
      },
      cellEl: function (r, c) { return cells[r] && cells[r][c]; },
      destroy: function () {
        if (destroyed) { return; }
        destroyed = true; hideMag();
        el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onCancel);
        el.removeEventListener('keydown', onKey);
        el.textContent = ''; el.classList.remove('mmg', 'mmg-done');
      }
    };
    return api;
  }

  var MMGrid = { VERSION: VERSION, create: create, _pure: { regionIndex: regionIndex, fmt: fmt } };
  if (typeof module !== 'undefined' && module.exports) { module.exports = MMGrid; }
  root.MMGrid = MMGrid;
})(typeof window !== 'undefined' ? window : globalThis);
