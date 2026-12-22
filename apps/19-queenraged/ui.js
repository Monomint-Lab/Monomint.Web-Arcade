/* MonoMint · NO.19 킹받는 퀸 — ui.js v1.1.0 (1222-33)
   퀸 전용 화면 부품: 보석 톤 구역색·모서리 기호, 왕관 그림, 3컷 튜토리얼, O/X 규칙 창, 효과음.
   외부 라이브러리·이미지 없음(SVG·WebAudio). 규칙 판정은 engine.js, 큰 판은 assets/mm-grid.js가 맡는다. */
(function (root) {
  'use strict';

  /* mm-grid의 구역 이름(분홍·모래·연두·하늘·보라·장미·청록·올리브) 순서를 그대로 따른다 */
  var JEWEL = ['#a8435a', '#8f5f1c', '#39793a', '#2369a0', '#6a48b0', '#9b3686', '#17766f', '#666a1e'];
  /* 색을 구별하기 어려워도 모서리 기호로 구역이 갈린다 */
  var SYM = [
    '<circle cx="8" cy="8" r="5"/>', '<path d="M8 2l6 6-6 6-6-6z"/>', '<path d="M8 2.5l6 11H2z"/>', '<path d="M3 3h10v10H3z"/>',
    '<path d="M6.2 2h3.6v4.2H14v3.6H9.8V14H6.2V9.8H2V6.2h4.2z"/>', '<circle cx="8" cy="8" r="4.4" fill="none" stroke="#fff" stroke-width="2.4"/>',
    '<path d="M2 5.8h12v4.4H2z"/>', '<path d="M8 1.6l1.9 4.3 4.6.5-3.4 3.1.9 4.6L8 11.8l-4 2.3.9-4.6L1.5 6.4l4.6-.5z"/>'
  ];
  var CROWN = 'M3 18.5h18M4 17l-1-9 5 4 4-7 4 7 5-4-1 9z';

  function idx(ch) { return Math.max(0, String(ch).charCodeAt(0) - 65) % JEWEL.length; }
  function symSvg(ch) { return '<svg class="q-sym" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="#fff">' + SYM[idx(ch)] + '</svg>'; }
  function crownSvg(cls) { return '<svg class="' + (cls || 'q-crown') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + CROWN + '"/></svg>'; }
  function markSvg(cls) { return '<svg class="' + (cls || 'q-x') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>'; }

  /* ---------- 미니 도해 ---------- */

  var DEMO = ['AABB', 'CABB', 'CCDB', 'CDDD'];
  var DEMO_SOL = [[0, 1], [1, 3], [2, 0], [3, 2]];

  function miniSvg(crowns, bad) {
    var s = '<svg class="q-mini' + (bad ? ' is-bad' : '') + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">', r, c;
    for (r = 0; r < 4; r++) {
      for (c = 0; c < 4; c++) {
        s += '<rect x="' + (c * 25 + 1.5) + '" y="' + (r * 25 + 1.5) + '" width="22" height="22" rx="5" fill="' + JEWEL[idx(DEMO[r].charAt(c))] + '"/>';
      }
    }
    crowns.forEach(function (p) {
      var x = p[1] * 25, y = p[0] * 25;
      if (bad) { s += '<rect x="' + (x + 2.5) + '" y="' + (y + 2.5) + '" width="20" height="20" rx="4" fill="none" stroke="#ffd3cc" stroke-width="2.6"/>'; }
      s += '<g transform="translate(' + (x + 4) + ' ' + (y + 4) + ') scale(.7)"><path class="q-mini-crown" d="' + CROWN + '"/></g>';
    });
    return s + '</svg>';
  }

  function figure(crowns, bad, caption) {
    return '<figure class="q-fig ' + (bad ? 'bad' : 'good') + '">' + miniSvg(crowns, bad) +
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
        figure(DEMO_SOL, false, t('fig.ok')) + figure([[0, 0], [0, 3]], true, t('fig.row')) + figure([[0, 2], [2, 3]], true, t('fig.region')) + '</div>' +
      '<h3>2. ' + t('rules.touch') + '</h3><div class="q-figs">' +
        figure([[0, 1], [1, 3]], false, t('fig.apart')) + figure([[0, 1], [1, 2]], true, t('fig.diag')) + '</div>' +
      '<h3>3. ' + t('rules.tap') + '</h3>' + tapOrder(t) + '<p class="q-note">' + t('rules.drag') + '</p>' +
      '<div class="q-btns"><button class="mm-btn" type="button" data-q="close">' + t('btn.close') + '</button></div></div>';
    d.querySelector('[data-q="close"]').addEventListener('click', function () { d.close(); });
    show(d);
  }

  function openTour(t, onEnd) {
    var d = dialog(), step = 0;
    if (onEnd) { d.addEventListener('close', onEnd, { once: true }); }

    function frame(body, last) {
      d.innerHTML = '<div class="q-sheet"><div class="q-top"><p class="q-step" aria-label="' + (step + 1) + ' / 3">' +
        [0, 1, 2].map(function (i) { return '<i' + (i === step ? ' class="on"' : '') + '></i>'; }).join('') + '</p>' +
        '<button class="q-skip" type="button" data-q="skip">' + t('btn.skip') + '</button></div>' + body +
        '<div class="q-btns">' + (step ? '<button class="mm-btn mm-btn--ghost" type="button" data-q="prev">' + t('btn.prev') + '</button>' : '') +
        '<button class="mm-btn" type="button" data-q="next">' + t(last ? 'btn.start' : 'btn.next') + '</button></div></div>';
      d.querySelector('[data-q="skip"]').addEventListener('click', function () { d.close(); });
      d.querySelector('[data-q="next"]').addEventListener('click', function () { if (last) { d.close(); } else { step += 1; draw(); } });
      var p = d.querySelector('[data-q="prev"]');
      if (p) { p.addEventListener('click', function () { step -= 1; draw(); }); }
      show(d);
    }
    function title(k) { return '<h2 id="helpTitle" tabindex="-1">' + t(k) + '</h2>'; }

    function draw() {
      if (step === 0) {
        frame(title('tour.1') + '<div class="q-figs three">' + figure(DEMO_SOL, false, t('fig.ok')) +
          figure([[0, 0], [0, 3]], true, t('fig.row')) + figure([[0, 2], [2, 3]], true, t('fig.region')) + '</div>');
      } else if (step === 1) {
        frame(title('tour.2') + '<div class="q-figs">' + figure([[0, 1], [1, 3]], false, t('fig.apart')) +
          figure([[0, 1], [1, 2]], true, t('fig.diag')) + '</div>');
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
        b.type = 'button'; b.style.background = JEWEL[idx(DEMO[r].charAt(c))];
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

  function dressBoard(grid, regions) {
    regions.forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        var el = grid.cellEl(r, c);
        el.style.setProperty('--mmg-bg', JEWEL[idx(ch)]);
        el.insertAdjacentHTML('beforeend', symSvg(ch));
      });
    });
  }

  /* 한 칸짜리 구역 = 첫 수가 확정된 칸 */
  function singles(regions) {
    var at = {};
    regions.forEach(function (row, r) { row.split('').forEach(function (ch, c) { (at[ch] = at[ch] || []).push([r, c]); }); });
    return Object.keys(at).filter(function (k) { return at[k].length === 1; }).map(function (k) { return at[k][0]; });
  }

  /* ---------- 효과음 (누른 뒤에만, 기본 켬) ---------- */

  var SKEY = 'mm.kit.19-queenraged.snd', ac = null, on = true;
  try { on = root.localStorage.getItem(SKEY) !== '0'; } catch (e) { on = true; }
  function setSound(v) { on = !!v; try { root.localStorage.setItem(SKEY, on ? '1' : '0'); } catch (e) { /* 저장 못 해도 이번 판은 적용 */ } }
  function tone(f0, f1, at, len, type, vol) {
    var o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + len);
    g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
    o.connect(g); g.connect(ac.destination); o.start(s); o.stop(s + len + 0.02);
  }
  function play(kind) {
    if (!on) { return; }
    try {
      ac = ac || new (root.AudioContext || root.webkitAudioContext)();
      if (ac.state === 'suspended') { ac.resume(); }
      if (kind === 'mark') { tone(420, 300, 0, 0.05, 'triangle', 0.05); }
      else if (kind === 'crown') { tone(520, 880, 0, 0.09, 'sine', 0.13); }
      else if (kind === 'bad') { tone(210, 130, 0, 0.16, 'square', 0.04); }
      else if (kind === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, i * 0.08, 0.2, 'sine', 0.1); }); }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  var UI = {
    openRules: openRules, openTour: openTour, clashReason: clashReason, dressBoard: dressBoard, singles: singles, crownSvg: crownSvg,
    play: play, setSound: setSound, soundOn: function () { return on; }, _demo: { regions: DEMO, solution: DEMO_SOL }
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = UI; }
  root.QueenUI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
