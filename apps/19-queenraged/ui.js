/* MonoMint · NO.19 킹받는 퀸 — ui.js v1.4.0 (1222-33·34·48 · 1224 규칙 도해 · 1227 일체형 구역 보드)
   퀸 전용 화면 부품: 색종이 구역색·모서리 기호, 왕관 그림, 3컷 튜토리얼, O/X 규칙 창, 지난 판 창, 효과음, 등급, 색종이(공유 카드·글은 share.js).
   외부 라이브러리·이미지 없음(SVG·WebAudio). 규칙 판정은 engine.js, 큰 판은 assets/mm-grid.js가 맡는다. */
(function (root) {
  'use strict';

  /* mm-grid의 구역 이름(분홍·모래·연두·하늘·보라·장미·청록·올리브) 순서를 그대로 따른다 */
  /* 1.10.0 차분한 과슈 톤 8색 — 이웃해도 구분되게 밝기·색상을 고르게 벌렸다 */
  /* 2.1.0 더 밝고 산뜻한 사탕 과슈 톤 — 종이 위에서 한층 화사하게, 잉크 글자 대비는 그대로 */
  var PAPER = ['#ffb3a2', '#ffe08a', '#b8e59c', '#a6d6f7', '#d4baff', '#ffb0d2', '#8ee2d1', '#edd7a6'];
  var INK = '#2b1d12', EDGE = '#3a2410';
  /* 색을 구별하기 어려워도 모서리 기호로 구역이 갈린다 */
  var SYM = [
    '<circle cx="8" cy="8" r="5"/>', '<path d="M8 2l6 6-6 6-6-6z"/>', '<path d="M8 2.5l6 11H2z"/>', '<path d="M3 3h10v10H3z"/>',
    '<path d="M6.2 2h3.6v4.2H14v3.6H9.8V14H6.2V9.8H2V6.2h4.2z"/>', '<circle cx="8" cy="8" r="4.4" fill="none" stroke="#2b1d12" stroke-width="2.4"/>',
    '<path d="M2 5.8h12v4.4H2z"/>', '<path d="M8 1.6l1.9 4.3 4.6.5-3.4 3.1.9 4.6L8 11.8l-4 2.3.9-4.6L1.5 6.4l4.6-.5z"/>'
  ];
  /* 오려 붙인 왕관: [칠할 색, 선 굵기, 경로]. 선은 모두 EDGE. 화면(SVG)과 결과 이미지(Canvas)가 같은 경로를 쓴다 */
  var CROWN = [
    ['#ffd21f', 1.6, 'M3 18L2 7l6 4 4-7 4 7 6-4-1 11z'],
    ['none', 2.4, 'M4 21h16']
  ];
  var CROWN_PATHS = CROWN.map(function (x) {
    return '<path fill="' + x[0] + '" stroke="' + EDGE + '" stroke-width="' + x[1] + '" stroke-linejoin="round" stroke-linecap="round" d="' + x[2] + '"/>';
  }).join('');

  function idx(ch) { return Math.max(0, String(ch).charCodeAt(0) - 65) % PAPER.length; }
  function symSvg(ch) { return '<svg class="q-sym" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="' + INK + '">' + SYM[idx(ch)] + '</svg>'; }
  /* 색별 진행 칩: 구역 기호 모양 그대로(색약 보조 기호와 같은 도형) */
  function symPath(i) { return SYM[Math.max(0, i) % SYM.length]; }
  /* 판의 구역 글자(A부터) 순서대로 [{ ch, i }] */
  function colorList(regions) {
    var seen = {}, out = [];
    (regions || []).forEach(function (row) {
      String(row).split('').forEach(function (ch) { if (!seen[ch]) { seen[ch] = 1; out.push(ch); } });
    });
    return out.sort().map(function (ch) { return { ch: ch, i: idx(ch) }; });
  }
  /* 색별 진행: [{ ch, i, done }] — 그 색 구역에 왕관이 하나라도 놓였으면 done */
  function progress(regions, state) {
    var done = {};
    (regions || []).forEach(function (row, r) {
      String(row).split('').forEach(function (ch, c) { if (state && state[r] && state[r][c] === 'place') { done[ch] = true; } });
    });
    return colorList(regions).map(function (x) { return { ch: x.ch, i: x.i, done: !!done[x.ch] }; });
  }
  function crownSvg(cls) { return '<svg class="' + (cls || 'q-crown') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + CROWN_PATHS + '</svg>'; }
  function markSvg(cls) { return '<svg class="' + (cls || 'q-x') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>'; }

  /* ---------- 미니 도해 ---------- */

  var DEMO = ['AABB', 'CABB', 'CCDB', 'CDDD'];
  var DEMO_SOL = [[0, 1], [1, 3], [2, 0], [3, 2]];

  /* 3×3 도해: L자 구역(A) 하나와 나머지 두 색 */
  var DEMO3 = ['ABB', 'ACB', 'AAA'];

  function miniSvg(crowns, bad) {
    var s = '<svg class="q-mini' + (bad ? ' is-bad' : '') + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">', r, c;
    for (r = 0; r < 3; r++) {
      for (c = 0; c < 3; c++) {
        s += '<rect x="' + (c * 33.3 + 1.5) + '" y="' + (r * 33.3 + 1.5) + '" width="30" height="30" rx="6" fill="' + PAPER[idx(DEMO3[r].charAt(c))] + '"/>';
      }
    }
    crowns.forEach(function (p) {
      var x = p[1] * 33.3, y = p[0] * 33.3;
      if (bad) { s += '<rect x="' + (x + 3.5) + '" y="' + (y + 3.5) + '" width="26" height="26" rx="5" fill="none" stroke="#8a1006" stroke-width="3"/>'; }
      s += '<g transform="translate(' + (x + 9.3) + ' ' + (y + 9.3) + ') scale(.6)">' + CROWN_PATHS + '</g>';
    });
    return s + '</svg>';
  }

  function figure(crowns, bad, caption) {
    return '<figure class="q-fig ' + (bad ? 'bad' : 'good') + '">' + miniSvg(crowns, bad) +
      '<figcaption><b aria-hidden="true">' + (bad ? '✕' : '○') + '</b> ' + caption + '</figcaption></figure>';
  }

  /* 3×3 도해: 가운데 왕관(좌) 주변 8칸에 ✕ / 두 모서리 왕관(우) 사이는 한 칸 띄움 */
  function ringFig(crowns, xs, bad, caption) {
    var s = '<svg class="q-mini' + (bad ? ' is-bad' : '') + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">', r, c, cx, cy;
    for (r = 0; r < 3; r++) {
      for (c = 0; c < 3; c++) {
        s += '<rect x="' + (c * 33.3 + 1.5) + '" y="' + (r * 33.3 + 1.5) + '" width="30" height="30" rx="6" fill="#f3e6cf"/>';
      }
    }
    xs.forEach(function (p) {
      cx = p[1] * 33.3 + 16.5; cy = p[0] * 33.3 + 16.5;
      s += '<path d="M' + (cx - 6) + ' ' + (cy - 6) + 'l12 12M' + (cx + 6) + ' ' + (cy - 6) + 'l-12 12" fill="none" stroke="#8a1006" stroke-width="3" stroke-linecap="round"/>';
    });
    crowns.forEach(function (p) {
      cx = p[1] * 33.3 + 16.5; cy = p[0] * 33.3 + 16.5;
      if (bad) { s += '<rect x="' + (p[1] * 33.3 + 3.5) + '" y="' + (p[0] * 33.3 + 3.5) + '" width="26" height="26" rx="5" fill="none" stroke="#8a1006" stroke-width="3"/>'; }
      s += '<g transform="translate(' + (cx - 7.2) + ' ' + (cy - 7.2) + ') scale(.6)">' + CROWN_PATHS + '</g>';
    });
    return '<figure class="q-fig ' + (bad ? 'bad' : 'good') + '">' + s + '</svg>' +
      '<figcaption><b aria-hidden="true">' + (bad ? '✕' : '○') + '</b> ' + caption + '</figcaption></figure>';
  }

  function tapOrder(t) {
    return '<ol class="q-taps">' +
      '<li><i>1</i>' + markSvg() + '<span>' + t('chip.mark') + '</span></li>' +
      '<li><i>2</i>' + crownSvg() + '<span>' + t('chip.crown') + '</span></li>' +
      '<li><i>3</i><em class="q-empty" aria-hidden="true"></em><span>' + t('chip.empty') + '</span></li></ol>';
  }

  /* ---------- 튜토리얼 · 규칙 창 ---------- */

  function dialog() {
    var d = document.getElementById('helpDlg');
    if (!d.getAttribute('data-ready')) {
      d.setAttribute('data-ready', '1');
      d.addEventListener('click', function (e) { if (e.target === d) { d.close(); } });
    }
    return d;
  }
  function show(d) {
    if (!d.open) { d.showModal(); }
    d.scrollTop = 0;
    var h = d.querySelector('h2'); if (h) { h.focus({ preventScroll: true }); }
  }

  function openRules(t) {
    var d = dialog();
    d.innerHTML = '<div class="q-sheet"><h2 id="helpTitle" tabindex="-1">' + t('rules.title') + '</h2>' +
      '<h3>1. ' + t('rules.one') + '</h3><div class="q-figs three">' +
        figure([[0, 1], [2, 0]], false, t('fig.ok')) + figure([[0, 0], [0, 2]], true, t('fig.row')) + figure([[0, 0], [2, 2]], true, t('fig.region')) + '</div>' +
      '<h3>2. ' + t('rules.touch') + '</h3><div class="q-figs">' +
        ringFig([[1, 1]], [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]], true, t('fig.ring')) +
        ringFig([[0, 0], [2, 2]], [], false, t('fig.far')) + '</div>' +
      '<h3>3. ' + t('rules.tap') + '</h3>' + tapOrder(t) + '<p class="q-note">' + t('rules.drag') + '</p>' +
      '<div class="q-btns"><button class="mm-btn" type="button" data-q="close">' + t('btn.close') + '</button></div></div>';
    d.querySelector('[data-q="close"]').addEventListener('click', function () { d.close(); });
    show(d);
  }

  function openTour(t, onEnd, onEasy) {
    var d = dialog(), step = 0;
    if (onEnd) { d.addEventListener('close', onEnd, { once: true }); }

    function frame(body, last) {
      d.innerHTML = '<div class="q-sheet"><div class="q-top"><p class="q-step" aria-label="' + (step + 1) + ' / 3">' +
        [0, 1, 2].map(function (i) { return '<i' + (i === step ? ' class="on"' : '') + '></i>'; }).join('') + '</p>' +
        '<button class="q-skip" type="button" data-q="skip">' + t('btn.skip') + '</button></div>' + body +
        '<div class="q-btns">' + (step ? '<button class="mm-btn mm-btn--ghost" type="button" data-q="prev">' + t('btn.prev') + '</button>' : '') +
        '<button class="mm-btn" type="button" data-q="next">' + t(last ? 'btn.start' : 'btn.next') + '</button></div>' +
        (last && onEasy ? '<div class="q-btns"><button class="mm-btn mm-btn--ghost q-line" type="button" data-q="easy">' + t('btn.easyFirst') + '</button></div>' : '') + '</div>';
      var easy = d.querySelector('[data-q="easy"]');
      if (easy) { easy.addEventListener('click', function () { d.close(); onEasy(); }); }
      d.querySelector('[data-q="skip"]').addEventListener('click', function () { d.close(); });
      d.querySelector('[data-q="next"]').addEventListener('click', function () { if (last) { d.close(); } else { step += 1; draw(); } });
      var p = d.querySelector('[data-q="prev"]');
      if (p) { p.addEventListener('click', function () { step -= 1; draw(); }); }
      show(d);
    }
    function title(k) { return '<h2 id="helpTitle" tabindex="-1">' + t(k) + '</h2>'; }

    function draw() {
      if (step === 0) {
        frame(title('tour.1') + '<div class="q-figs three">' + figure([[0, 1], [2, 0]], false, t('fig.ok')) +
          figure([[0, 0], [0, 2]], true, t('fig.row')) + figure([[0, 0], [2, 2]], true, t('fig.region')) + '</div>');
      } else if (step === 1) {
        frame(title('tour.2') + '<div class="q-figs">' +
          ringFig([[1, 1]], [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]], true, t('fig.ring')) +
          ringFig([[0, 0], [2, 2]], [], false, t('fig.far')) + '</div>');
      } else {
        frame(title('tour.3') + tapOrder(t) + '<div class="q-try" role="group" aria-label="' + t('tour.board') + '"></div>' +
          '<p class="q-say" role="status">' + t('tour.try') + '</p>', true);
        practice(d.querySelector('.q-try'), d.querySelector('.q-say'), t);
      }
    }
    draw();
  }

  /* 왕관 3개가 놓인 4×4에서 마지막 하나를 직접 놓아 보는 칸. 큰 판과 탭 순서가 같다 */
  function practice(box, sayEl, t) {
    var E = root.QueenEngine, order = ['empty', 'mark', 'place'], st = [], r;
    for (r = 0; r < 4; r++) { st.push(['empty', 'empty', 'empty', 'empty']); }
    DEMO_SOL.slice(0, 3).forEach(function (p) { st[p[0]][p[1]] = 'place'; });
    function paint(b, r, c, fixed) {
      var s = st[r][c];
      b.innerHTML = symSvg(DEMO[r].charAt(c)) + (s === 'place' ? crownSvg() : s === 'mark' ? markSvg() : '');
      b.setAttribute('aria-label', t('tour.cell', { r: r + 1, c: c + 1, s: t('chip.' + (s === 'place' ? 'crown' : s)) }));
      if (fixed) { b.disabled = true; }
    }
    st.forEach(function (row, r) {
      row.forEach(function (s, c) {
        var b = document.createElement('button');
        b.type = 'button'; b.style.background = PAPER[idx(DEMO[r].charAt(c))];
        paint(b, r, c, s === 'place');
        if (r === 3 && c === 2) { b.className = 'q-pulse'; }
        b.addEventListener('click', function () {
          st[r][c] = order[(order.indexOf(st[r][c]) + 1) % 3];
          b.classList.remove('q-pulse');
          paint(b, r, c);
          sayEl.className = 'q-say';
          if (E.solved(DEMO, st)) { sayEl.textContent = t('tour.done'); sayEl.classList.add('ok'); play('win'); }
          else if (st[r][c] === 'place') {
            var why = clashReason(DEMO, st, r, c);
            sayEl.textContent = why ? t('why.' + why) : t('tour.try');
            if (why) { sayEl.classList.add('warn'); }
            play(why ? 'bad' : 'crown');
          } else { sayEl.textContent = t(st[r][c] === 'mark' ? 'tour.again' : 'tour.try'); play('mark'); }
        });
        box.appendChild(b);
      });
    });
  }

  /* 방금 놓은 왕관이 부딪히는 이유 1개: touch → row → col → region (눈으로 찾기 쉬운 순서). 없으면 null */
  function clashReason(reg, state, r, c) {
    var hit = {}, n = reg.length, x, y;
    for (x = 0; x < n; x++) {
      for (y = 0; y < n; y++) {
        if ((x === r && y === c) || state[x][y] !== 'place') { continue; }
        if (Math.abs(x - r) === 1 && Math.abs(y - c) === 1) { hit.diag = true; }
        if (x === r) { hit.row = true; }
        if (y === c) { hit.col = true; }
        if (reg[x].charAt(y) === reg[r].charAt(c)) { hit.region = true; }
      }
    }
    return ['diag', 'row', 'col', 'region'].filter(function (k) { return hit[k]; })[0] || null;
  }

  /* ---------- 큰 판 꾸미기 ---------- */

  /* 칸마다 위·오른쪽·아래·왼쪽이 어떤 선인지: 다른 구역이면 't'·'r'·'b'·'l', 판 끝이면 'ot'·'or'·'ob'·'ol',
     같은 구역이면 아무것도 적지 않는다(얇은 안쪽 선). 화면은 data-b 로 굵은 잉크 선을 그린다 */
  function edges(regions) {
    var n = regions.length;
    return regions.map(function (row, r) {
      return row.split('').map(function (ch, c) {
        var out = [];
        [['t', r - 1, c], ['r', r, c + 1], ['b', r + 1, c], ['l', r, c - 1]].forEach(function (s) {
          var rr = s[1], cc = s[2];
          if (rr < 0 || cc < 0 || rr >= n || cc >= regions[rr].length) { out.push('o' + s[0]); }
          else if (regions[rr].charAt(cc) !== ch) { out.push(s[0]); }
        });
        return out.join(' ');
      });
    });
  }

  function dressBoard(grid, regions) {
    var b = edges(regions);
    regions.forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        var el = grid.cellEl(r, c);
        el.style.setProperty('--mmg-bg', PAPER[idx(ch)]);
        el.setAttribute('data-reg', idx(ch));
        el.setAttribute('data-b', b[r][c]);
        el.insertAdjacentHTML('beforeend', symSvg(ch));
      });
    });
  }

  /* 왕관이 (충돌 없이) 들어간 행·열·구역의 나머지 칸 — 화면은 조금 어둡게 눌러 둔다 */
  function settled(regions, state) {
    var E = root.QueenEngine, n = regions.length, bad = {}, rows = {}, cols = {}, regs = {}, out = [];
    (E.conflicts(regions, state) || []).forEach(function (p) { bad[p[0] * 64 + p[1]] = 1; });
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (state[r][c] === 'place' && !bad[r * 64 + c]) { rows[r] = 1; cols[c] = 1; regs[regions[r].charAt(c)] = 1; }
      }
    }
    for (r = 0; r < n; r++) {
      out.push([]);
      for (c = 0; c < n; c++) {
        out[r].push(state[r][c] !== 'place' && !!(rows[r] || cols[c] || regs[regions[r].charAt(c)]));
      }
    }
    return out;
  }

  /* 십자 안내: 손가락·마우스·키보드가 있는 칸의 행·열(q-gl)과 같은 구역(q-gr)을 옅게 밝힌다.
     격자 모듈이 포인터를 붙잡아도 좌표로 칸을 찾으므로 끌기 중에도 따라간다 */
  function guide(grid, regions, board) {
    if (board._qGuide) { board._qGuide(); }
    var n = regions.length, at = null;
    function paint(rc) {
      if (rc && at && rc[0] === at[0] && rc[1] === at[1]) { return; }
      at = rc;
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          var el = grid.cellEl(r, c); if (!el) { continue; }
          var line = !!rc && (r === rc[0] || c === rc[1]) && !(r === rc[0] && c === rc[1]);
          var reg = !!rc && regions[r].charAt(c) === regions[rc[0]].charAt(rc[1]);
          el.classList.toggle('q-gl', line);
          el.classList.toggle('q-gr', reg);
        }
      }
    }
    function cellOf(el) { var b = el && el.closest && el.closest('.mmg-cell'); return b && board.contains(b) ? [+b.getAttribute('data-r'), +b.getAttribute('data-c')] : null; }
    function move(e) {
      var doc = board.ownerDocument, hit = doc.elementFromPoint ? doc.elementFromPoint(e.clientX, e.clientY) : e.target;
      paint(cellOf(hit));
    }
    function off() { paint(null); }
    function touchEnd(e) { if (e.pointerType !== 'mouse') { off(); } }
    function focus(e) { paint(cellOf(e.target)); }
    var on = [['pointermove', move], ['pointerdown', move], ['pointerleave', off], ['pointerup', touchEnd], ['pointercancel', off], ['focusin', focus], ['focusout', off]];
    on.forEach(function (p) { board.addEventListener(p[0], p[1]); });
    board._qGuide = function () { on.forEach(function (p) { board.removeEventListener(p[0], p[1]); }); board._qGuide = null; };
  }

  /* 격자 모듈이 그린 왕관을 우리 왕관으로 바꾸고, 자동 ×를 다시 그린다.
     자동 ×는 칸 상태가 아니라 놓인 왕관에서 매번 계산하는 표시라서 되돌리기·끄기와 어긋날 수 없다 */
  function decorate(grid, regions, state, auto, word) {
    var E = root.QueenEngine, dim = settled(regions, state);
    regions.forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        var el = grid.cellEl(r, c), g = el.querySelector('.mmg-glyph'), x = el.querySelector('.q-auto');
        if (state[r][c] === 'place' && g && !g.getAttribute('data-q')) { g.setAttribute('data-q', '1'); g.innerHTML = CROWN_PATHS; }
        var want = auto && state[r][c] === 'empty' && E.clashes(regions, state, r, c);
        if (want && !x) { el.insertAdjacentHTML('beforeend', markSvg('q-auto')); }
        if (!want && x) { x.parentNode.removeChild(x); }
        el.classList.toggle('q-dim', !!dim[r][c]);
        var label = el.getAttribute('aria-label'), tail = ', ' + word;
        if (label.slice(-tail.length) === tail) { label = label.slice(0, -tail.length); }
        el.setAttribute('aria-label', want ? label + tail : label);
      });
    });
  }

  /* ---------- 1.13.0 힌트 1단계: 왜 그런지 판 위에 그린다 ----------
     hintPlan(h) → { focus{"r,c":true}, roles{"r,c":[역할…]}, edge{"r,c":"t r b l"}, rule }
     역할: grp(살펴볼 묶음) · block(닫은 왕관) · keep(왕관이 몰린 칸) · extra(× 칠 칸) · ghost(두면 안 되는 칸) · dead(자리가 없어지는 묶음) · fix(틀린 칸)
     focus 밖의 칸은 50% 흐리게, edge는 굵은 테두리를 그릴 묶음의 바깥 변 */
  function hintKey(p) { return p[0] + ',' + p[1]; }
  function outline(list) {
    var on = {}, out = {};
    (list || []).forEach(function (p) { on[hintKey(p)] = true; });
    (list || []).forEach(function (p) {
      var r = p[0], c = p[1], side = [];
      if (!on[(r - 1) + ',' + c]) { side.push('t'); }
      if (!on[r + ',' + (c + 1)]) { side.push('r'); }
      if (!on[(r + 1) + ',' + c]) { side.push('b'); }
      if (!on[r + ',' + (c - 1)]) { side.push('l'); }
      out[hintKey(p)] = side.join(' ');
    });
    return out;
  }
  function hintPlan(h) {
    var focus = {}, roles = {}, line = [], rule = 'fix';
    function add(list, role) {
      (list || []).forEach(function (p) {
        var k = hintKey(p); focus[k] = true;
        if (role && (roles[k] = roles[k] || []).indexOf(role) < 0) { roles[k].push(role); }
      });
    }
    if (!h) { return null; }
    if (h.type === 'fix') { add(h.cells, 'fix'); }
    else {
      var e = h.step.explain || {};
      rule = h.step.rule;
      if (rule === 'R1') { add(e.group || h.step.group, 'grp'); add(e.blockers, 'block'); line = e.group || h.step.group; }
      else if (rule === 'R2') { add(e.srcGroup || h.step.group); add(e.targetGroup); add(e.keep, 'keep'); add(e.extra || h.step.cells, 'extra'); line = e.targetGroup || []; }
      else { add([e.cell || h.step.cells[0]], 'ghost'); add(e.deadGroup, 'dead'); line = e.deadGroup || []; }
    }
    return { rule: rule, focus: focus, roles: roles, edge: outline(line) };
  }
  /* 1단계를 본 뒤 손으로 그 한 걸음을 마쳤는지: 'done' | 'part'(그 칸들을 만지는 중) | null(딴 데를 만짐) */
  function hintProgress(h, state, r, c) {
    if (!h) { return null; }
    var cells = h.type === 'fix' ? h.cells : h.step.cells;
    var want = h.type === 'fix' ? (h.why === 'wrongCrown' ? 'notPlace' : 'notMark') : h.step.act === 'place' ? 'place' : 'mark';
    var ok = cells.every(function (p) {
      var v = state[p[0]][p[1]];
      return want === 'notPlace' ? v !== 'place' : want === 'notMark' ? v !== 'mark' : v === want;
    });
    if (ok) { return 'done'; }
    return cells.some(function (p) { return p[0] === r && p[1] === c; }) ? 'part' : null;
  }
  var HINT_CLS = ['q-hoff', 'q-hgrp', 'q-hblock', 'q-hkeep', 'q-hextra', 'q-hghost', 'q-hdead', 'q-hfix'];
  function paintHint(grid, n, plan) {
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var el = grid.cellEl(r, c), k = r + ',' + c, gh = el.querySelector('.q-ghost');
        if (!el) { continue; }
        HINT_CLS.forEach(function (x) { el.classList.remove(x); });
        el.removeAttribute('data-hg');
        if (gh && !(plan && (plan.roles[k] || []).indexOf('ghost') >= 0)) { gh.parentNode.removeChild(gh); }
        if (!plan) { continue; }
        if (!plan.focus[k]) { el.classList.add('q-hoff'); }
        (plan.roles[k] || []).forEach(function (x) { el.classList.add('q-h' + x); });
        if (plan.edge[k]) { el.setAttribute('data-hg', plan.edge[k]); }
        if ((plan.roles[k] || []).indexOf('ghost') >= 0 && !gh) {
          el.insertAdjacentHTML('beforeend', '<svg class="q-ghost" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + CROWN_PATHS + '</svg>');
        }
      }
    }
  }

  /* 한 칸짜리 구역 = 첫 수가 확정된 칸 */
  function singles(regions) {
    var at = {};
    regions.forEach(function (row, r) { row.split('').forEach(function (ch, c) { (at[ch] = at[ch] || []).push([r, c]); }); });
    return Object.keys(at).filter(function (k) { return at[k].length === 1; }).map(function (k) { return at[k][0]; });
  }
  /* 2.1.0 시작점 안내: 한 칸짜리 색이 먼저. 없으면 엔진의 첫 논리 걸음(R1 → 없으면 R2·R3)이 가리키는 칸을 가장 쉬운 시작점으로 */
  function startCells(regions) {
    var one = singles(regions);
    if (one.length) { return { cells: one, kind: 'single' }; }
    var Eng = root.QueenEngine;
    if (!Eng && typeof require === 'function') { try { Eng = require('./engine.js'); } catch (e) { Eng = null; } }
    try {
      if (Eng && Eng.Board) {
        var b = new Eng.Board(regions), s = b.step(1) || (Eng.nextStep ? Eng.nextStep(b) : null);
        if (s && s.cells && s.cells.length) { return { cells: [s.cells[0]], kind: 'easy' }; }
      }
    } catch (e) { /* 시작점 계산을 못 해도 판은 그대로 */ }
    return { cells: [], kind: 'none' };
  }

  /* ---------- 등급 ---------- */

  /* 크기마다 목표 시간(초). 제목 아래 도발 문구와 같은 값 */
  var GOAL = { 5: 30, 6: 60, 7: 120, 8: 180 };
  /* 목표 안·실수 0 = 그랜드마스터, 2배 안·실수 1까지 = S, 4배 안·실수 3까지 = A, 그 밖 = 클리어 */
  function grade(size, time, mistakes, canceled) {
    var g = GOAL[size] || 180;
    if (time <= g && mistakes === 0) { return canceled ? 's' : 'gm'; }   /* 실수 취소를 쓴 판은 S까지 */
    if (time <= g * 2 && mistakes <= 1) { return 's'; }
    if (time <= g * 4 && mistakes <= 3) { return 'a'; }
    return 'c';
  }
  /* 1.12.0 입력 방식: 한 번 눌렀을 때 바뀌는 차례. 순환은 예전 그대로(빈칸 → × → 왕관 → 빈칸).
     ×만은 빈칸·왕관 → ×, × → 빈칸 / 왕관만은 빈칸·× → 왕관, 왕관 → 빈칸 (mm-grid: 차례에 없는 칸은 첫 칸으로) */
  var MODES = { mark: ['mark', 'empty'], crown: ['place', 'empty'], cycle: ['empty', 'mark', 'place'] };
  function modeOf(v) { return Object.prototype.hasOwnProperty.call(MODES, v) ? v : 'cycle'; }
  function cycleFor(mode) { return MODES[modeOf(mode)].slice(); }
  /* 젠 모드(하트가 줄지 않음): 연습 판과 여정의 보스가 아닌 판만. 오늘의 판·지난 판·보스전은 하트 3개 규칙 그대로 */
  function zenAllowed(mode, boss) { return mode === 'practice' || (mode === 'journey' && !boss); }
  /* 등급 상한: 하트를 다시 채워 이어 푼 판은 「클리어」만, 젠 모드는 S까지(그랜드마스터는 하트 규칙 안에서만) */
  function capGrade(g, o) {
    if (o && o.assist) { return 'c'; }
    if (o && o.zen && g === 'gm') { return 's'; }
    return g;
  }
  function flameSvg() {
    return '<svg class="q-flame" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#c93a27" d="M12.6 2c.6 3.6 5.9 6 5.9 12A6.5 6.5 0 0 1 5.5 14c0-2.7 1.4-4.4 2.6-6 .3 1.5.9 2.3 1.9 2.8C9.7 7.4 10.600 4.200 12.600 2z"/><path fill="#ffd21f" d="M12.300 11.500c.3 1.900 2.700 2.800 2.700 5.300a3 3 0 0 1-6 0c0-1.300.6-2.100 1.200-2.900.2.700.5 1 .9 1.200-.1-1.300.3-2.600 1.200-3.600z"/></svg>';
  }

  /* ---------- 지난 판 창 ---------- */

  /* items: [{ date, label, size, done: null | { time:'0:23', grade:'S' } }] 최신이 앞 */
  function openArchive(t, items, onPick) {
    var d = dialog();
    d.innerHTML = '<div class="q-sheet"><h2 id="helpTitle" tabindex="-1">' + t('arch.title') + '</h2>' +
      '<p class="q-note">' + t(items.length ? 'arch.note' : 'arch.none') + '</p><div class="q-days">' +
      items.map(function (x) {
        return '<button type="button" data-d="' + x.date + '"' + (x.done ? ' class="on"' : '') + '><b>' + x.label + '</b><span>' + x.size + '×' + x.size + '</span><em>' +
          (x.done ? x.done.grade + ' · ' + x.done.time : t('arch.open')) + '</em></button>';
      }).join('') + '</div><div class="q-btns"><button class="mm-btn" type="button" data-q="close">' + t('btn.shut') + '</button></div></div>';
    d.querySelector('[data-q="close"]').addEventListener('click', function () { d.close(); });
    d.querySelector('.q-days').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) { d.close(); onPick(b.getAttribute('data-d')); }
    });
    show(d);
  }

  /* ---------- 완성 색종이 (SVG 조각, 움직임 줄이기면 없음) ---------- */

  function confetti() {
    var doc = root.document, box, s = '', i;
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
    for (i = 0; i < 36; i++) {
      var col = i % 3 ? ['', '#c93a27', '#ffd21f'][i % 3] : PAPER[i % 8];
      s += '<svg viewBox="0 0 10 10" style="left:' + (4 + (i * 37) % 92) + '%;--x:' + (((i * 53) % 120) - 60) + 'px;--r:' + (180 + (i * 97) % 540) + 'deg;animation-delay:' + (i * 29) % 420 + 'ms">' +
        (i % 2 ? '<path fill="' + col + '" d="M0 2h10v6H0z"/>' : '<circle fill="' + col + '" cx="5" cy="5" r="4"/>') + '</svg>';
    }
    box = doc.createElement('div');
    box.className = 'q-confetti'; box.setAttribute('aria-hidden', 'true'); box.innerHTML = s;
    doc.body.appendChild(box);
    root.setTimeout(function () { if (box.parentNode) { box.parentNode.removeChild(box); } }, 2600);
  }

  /* ---------- 효과음 (누른 뒤에만, 기본 켬) ---------- */

  var SKEY = 'mm.kit.19-queenraged.snd', ac = null, on = true;
  try { on = root.localStorage.getItem(SKEY) !== '0'; } catch (e) { on = true; }
  function setSound(v) { on = !!v; try { root.localStorage.setItem(SKEY, on ? '1' : '0'); } catch (e) { /* 저장 못 해도 이번 판은 적용 */ } }
  /* 모든 효과음은 한 출구(압축기 → 0.8)를 지난다: 여러 음이 겹쳐도 찢어지지 않게 (1.11.0) */
  var bus = null;
  function audio() {
    ac = ac || new (root.AudioContext || root.webkitAudioContext)();
    if (ac.state === 'suspended') { ac.resume(); }
    if (!bus) {
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
      bus = ac.createGain(); bus.gain.value = 0.8; bus.connect(comp); comp.connect(ac.destination);
    }
    return { ac: ac, out: bus };
  }
  function tone(f0, f1, at, len, type, vol) {
    var o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + len);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
    o.connect(g); g.connect(bus); o.start(s); o.stop(s + len + 0.02);
  }
  /* 왕관을 놓을 때마다 한 음씩 올라간다: 도 레 미 솔 라 도 레 미 */
  var SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];
  /* kind: mark(연필 톡) · erase(지우개: 낮게 거꾸로 올라가는 음) · crown(종) · bad(둔탁한 쿵) · win */
  function play(kind, nth) {
    if (!on) { return; }
    try {
      if (window.QueenAudio) { QueenAudio.sting(kind, nth); } /* 궁정 미뉴에트 위 스팅·덕킹 (audio.js) */
      audio();
      if (kind === 'mark') { tone(2600, 1700, 0, 0.018, 'square', 0.016); tone(520, 360, 0.004, 0.045, 'triangle', 0.045); }
      else if (kind === 'erase') { tone(300, 460, 0, 0.07, 'triangle', 0.045); tone(1400, 2100, 0.012, 0.03, 'square', 0.01); }
      else if (kind === 'crown') {
        var f = SCALE[Math.min(Math.max(nth || 1, 1), 8) - 1];
        tone(f, f, 0, 0.24, 'triangle', 0.12); tone(f * 1.5, f * 1.5, 0.012, 0.2, 'sine', 0.05); tone(f * 2, f * 2, 0.02, 0.12, 'sine', 0.03);
      }
      else if (kind === 'bad') { tone(150, 62, 0, 0.17, 'triangle', 0.2); tone(90, 50, 0, 0.12, 'sine', 0.12); }
      else if (kind === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.12 + i * 0.09, 0.32, 'triangle', 0.1); tone(f * 1.5, f * 1.5, 0.12 + i * 0.09, 0.26, 'sine', 0.04); }); }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  /* 1.14.0 빠른 리본: 첫 판 전에는 「오늘의 판 먼저!」 한 줄만, 첫 판을 깨면 여정·도감·연속 알약이 열린다.
     연속이 0일이면 그 알약은 숨기고, 끊길 참이면(atRisk) 표시만 바꾼다 */
  function ribbon(o) {
    if (o.first) { return { state: 'first', items: [] }; }
    function n(v) { return typeof v === 'number' && v > 0 && isFinite(v) ? Math.floor(v) : 0; }
    var items = [{ k: 'jy', a: Math.min(n(o.jy), n(o.jyAll)), b: n(o.jyAll) }, { k: 'dex', a: Math.min(n(o.dex), n(o.dexAll)), b: n(o.dexAll) }];
    if (n(o.streak)) { items.push({ k: 'st', a: n(o.streak), risk: !!o.risk }); }
    return { state: 'full', items: items };
  }
  /* 결과 보상 카드: 여왕 반응(등급마다 얼굴·한마디) + 진행 막대(오늘 임무 · 여정 · 도감) */
  var REACT = { gm: 'win', s: 'combo', a: 'danger', c: 'miss' };
  function reward(o) {
    function row(k, a, b) { a = Math.max(0, Math.min(a || 0, b || 0)); return { k: k, a: a, b: b || 0, p: b ? Math.round(a / b * 100) : 0 }; }
    var rows = [];
    if (o.quests && o.quests.length) { rows.push(row('q', o.quests.filter(function (x) { return x.done; }).length, o.quests.length)); }
    rows.push(row('jy', o.jy, o.jyAll));
    rows.push(row('dex', o.dex, o.dexAll));
    return { mood: REACT[o.grade] || 'win', say: 'rw.' + (REACT[o.grade] ? o.grade : 'c'), rows: rows };
  }

  var UI = {
    openRules: openRules, openTour: openTour, clashReason: clashReason, dressBoard: dressBoard, singles: singles, crownSvg: crownSvg,
    decorate: decorate, edges: edges, hintPlan: hintPlan, hintProgress: hintProgress, paintHint: paintHint, settled: settled, guide: guide, grade: grade, ribbon: ribbon, reward: reward, cycleFor: cycleFor, modeOf: modeOf, zenAllowed: zenAllowed, capGrade: capGrade, goal: GOAL, flameSvg: flameSvg, openArchive: openArchive, art: { PAPER: PAPER, CROWN: CROWN }, confetti: confetti,
    play: play, audio: audio, setSound: setSound, soundOn: function () { return on; }, symPath: symPath, colorList: colorList, progress: progress, startCells: startCells, _demo: { regions: DEMO, solution: DEMO_SOL }
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = UI; }
  root.QueenUI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
