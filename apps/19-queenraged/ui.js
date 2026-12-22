/* MonoMint · NO.19 킹받는 퀸 — ui.js v1.1.0 (1222-33·34)
   퀸 전용 화면 부품: 보석 톤 구역색·모서리 기호, 왕관 그림, 3컷 튜토리얼, O/X 규칙 창, 지난 판 창, 효과음, 등급, 결과 이미지, 색종이.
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
  /* 왕관: [칠할 색, 경로] 순서대로 겹쳐 그린다. 화면(SVG)과 결과 이미지(Canvas)가 같은 경로를 쓴다 */
  var CROWN = [
    ['#2a1c02', 'M4 21.6a1.6 1.6 0 0 1-1.6-1.4L1.3 9.3A2.3 2.3 0 1 1 5 8.2l2.6 1.7 2.5-4.3a2.4 2.4 0 1 1 3.8 0l2.5 4.3L19 8.2a2.3 2.3 0 1 1 3.7 1.1l-1.1 10.9a1.6 1.6 0 0 1-1.6 1.4z'],
    ['#ffd35c', 'M4.4 17.1 3.3 8.9l4.7 3.1L12 5.2l4 6.8 4.7-3.1-1.1 8.2z'],
    ['#eda92a', 'M12 5.2l4 6.8 4.7-3.1-1.1 8.2H12z'],
    ['#fff0bd', 'M4.6 18.2h14.8l-.3 2.2H4.9z'],
    ['#ffe08a', 'M3.2 6a1.2 1.2 0 1 0 .01 0zM12 2.6a1.3 1.3 0 1 0 .01 0zM20.8 6a1.2 1.2 0 1 0 .01 0z'],
    ['#fff7de', 'M12 11.4l1.7 2.2-1.7 2.2-1.7-2.2z']
  ];
  var CROWN_PATHS = CROWN.map(function (x) { return '<path fill="' + x[0] + '" d="' + x[1] + '"/>'; }).join('');

  function idx(ch) { return Math.max(0, String(ch).charCodeAt(0) - 65) % JEWEL.length; }
  function symSvg(ch) { return '<svg class="q-sym" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="#fff">' + SYM[idx(ch)] + '</svg>'; }
  function crownSvg(cls) { return '<svg class="' + (cls || 'q-crown') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + CROWN_PATHS + '</svg>'; }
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
      s += '<g transform="translate(' + (x + 4) + ' ' + (y + 4) + ') scale(.7)">' + CROWN_PATHS + '</g>';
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

  /* 격자 모듈이 그린 왕관을 우리 왕관으로 바꾸고, 자동 ×를 다시 그린다.
     자동 ×는 칸 상태가 아니라 놓인 왕관에서 매번 계산하는 표시라서 되돌리기·끄기와 어긋날 수 없다 */
  function decorate(grid, regions, state, auto, word) {
    var E = root.QueenEngine;
    regions.forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        var el = grid.cellEl(r, c), g = el.querySelector('.mmg-glyph'), x = el.querySelector('.q-auto');
        if (state[r][c] === 'place' && g && !g.getAttribute('data-q')) { g.setAttribute('data-q', '1'); g.innerHTML = CROWN_PATHS; }
        var want = auto && state[r][c] === 'empty' && E.clashes(regions, state, r, c);
        if (want && !x) { el.insertAdjacentHTML('beforeend', markSvg('q-auto')); }
        if (!want && x) { x.parentNode.removeChild(x); }
        var label = el.getAttribute('aria-label'), tail = ', ' + word;
        if (label.slice(-tail.length) === tail) { label = label.slice(0, -tail.length); }
        el.setAttribute('aria-label', want ? label + tail : label);
      });
    });
  }

  /* 한 칸짜리 구역 = 첫 수가 확정된 칸 */
  function singles(regions) {
    var at = {};
    regions.forEach(function (row, r) { row.split('').forEach(function (ch, c) { (at[ch] = at[ch] || []).push([r, c]); }); });
    return Object.keys(at).filter(function (k) { return at[k].length === 1; }).map(function (k) { return at[k][0]; });
  }

  /* ---------- 등급 ---------- */

  /* 크기마다 목표 시간(초). 제목 아래 도발 문구와 같은 값 */
  var GOAL = { 5: 30, 6: 60, 7: 120, 8: 180 };
  /* 목표 안·실수 0 = 그랜드마스터, 2배 안·실수 1까지 = S, 4배 안·실수 3까지 = A, 그 밖 = 클리어 */
  function grade(size, time, mistakes) {
    var g = GOAL[size] || 180;
    if (time <= g && mistakes === 0) { return 'gm'; }
    if (time <= g * 2 && mistakes <= 1) { return 's'; }
    if (time <= g * 4 && mistakes <= 3) { return 'a'; }
    return 'c';
  }
  function flameSvg() {
    return '<svg class="q-flame" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="#ff9b4a" d="M12.6 2c.6 3.6 5.9 6 5.9 12A6.5 6.5 0 0 1 5.5 14c0-2.7 1.4-4.4 2.6-6 .3 1.5.9 2.3 1.9 2.8C9.7 7.4 10.600 4.200 12.600 2z"/><path fill="#ffe08a" d="M12.300 11.500c.3 1.900 2.700 2.800 2.700 5.300a3 3 0 0 1-6 0c0-1.300.6-2.100 1.200-2.900.2.700.5 1 .9 1.200-.1-1.300.3-2.600 1.200-3.600z"/></svg>';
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

  /* ---------- 결과 이미지 (정사각 1080 PNG, 왕관 자리는 넣지 않음) ---------- */

  var FONT = '"Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, -apple-system, "Segoe UI", sans-serif';
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function text(ctx, str, x, y, size, weight, color, align, maxW) {
    do { ctx.font = weight + ' ' + size + 'px ' + FONT; size -= 2; } while (ctx.measureText(str).width > maxW && size > 18);
    ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(str, x, y);
  }
  /* o: { app, sub, grade, time, line, url, regions } */
  function drawResult(canvas, o) {
    var W = 1080, ctx, g, n = o.regions.length, B = 460, bx = (W - B) / 2, by = 176, cell = (B - 28) / n;
    canvas.width = W; canvas.height = W;
    ctx = canvas.getContext('2d');
    if (!ctx) { return canvas; }
    g = ctx.createLinearGradient(0, 0, 0, W); g.addColorStop(0, '#16222a'); g.addColorStop(1, '#060809');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, W);
    text(ctx, o.app, 80, 128, 60, 800, '#f0f4f2', 'left', 520);
    text(ctx, o.sub, W - 80, 126, 38, 600, '#b6c1be', 'right', 380);
    rr(ctx, bx, by, B, B, 36); ctx.fillStyle = '#1b2830'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; ctx.stroke();
    o.regions.forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        rr(ctx, bx + 14 + c * cell + 3, by + 14 + r * cell + 3, cell - 6, cell - 6, 14);
        ctx.fillStyle = JEWEL[idx(ch)]; ctx.fill();
      });
    });
    ctx.save(); ctx.translate(W / 2 - 60, by + B + 10); ctx.scale(5, 5);
    CROWN.forEach(function (x) { ctx.fillStyle = x[0]; ctx.fill(new root.Path2D(x[1])); });
    ctx.restore();
    text(ctx, o.grade, W / 2, 826, 54, 800, '#ffd35c', 'center', W - 160);
    text(ctx, o.time, W / 2, 940, 128, 900, '#38f2c7', 'center', W - 160);
    text(ctx, o.line, W / 2, 995, 36, 600, '#f0f4f2', 'center', W - 160);
    text(ctx, o.url, W / 2, 1046, 26, 500, '#9aa6a3', 'center', W - 120);
    return canvas;
  }

  /* ---------- 완성 색종이 (SVG 조각, 움직임 줄이기면 없음) ---------- */

  function confetti() {
    var doc = root.document, box, s = '', i;
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
    for (i = 0; i < 36; i++) {
      var col = i % 3 ? ['#ffd35c', '#fff0bd', '#38f2c7'][i % 3] : JEWEL[i % 8];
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
  function tone(f0, f1, at, len, type, vol) {
    var o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + len);
    g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
    o.connect(g); g.connect(ac.destination); o.start(s); o.stop(s + len + 0.02);
  }
  /* 왕관을 놓을 때마다 한 음씩 올라간다: 도 레 미 솔 라 도 레 미 */
  var SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];
  function play(kind, nth) {
    if (!on) { return; }
    try {
      ac = ac || new (root.AudioContext || root.webkitAudioContext)();
      if (ac.state === 'suspended') { ac.resume(); }
      if (kind === 'mark') { tone(420, 300, 0, 0.05, 'triangle', 0.05); }
      else if (kind === 'crown') {
        var f = SCALE[Math.min(Math.max(nth || 1, 1), 8) - 1];
        tone(f, f, 0, 0.24, 'triangle', 0.12); tone(f * 1.5, f * 1.5, 0.012, 0.2, 'sine', 0.05); tone(f * 2, f * 2, 0.02, 0.12, 'sine', 0.03);
      }
      else if (kind === 'bad') { tone(150, 62, 0, 0.17, 'triangle', 0.2); }
      else if (kind === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.12 + i * 0.09, 0.32, 'triangle', 0.1); tone(f * 1.5, f * 1.5, 0.12 + i * 0.09, 0.26, 'sine', 0.04); }); }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  var UI = {
    openRules: openRules, openTour: openTour, clashReason: clashReason, dressBoard: dressBoard, singles: singles, crownSvg: crownSvg,
    decorate: decorate, grade: grade, goal: GOAL, flameSvg: flameSvg, openArchive: openArchive, drawResult: drawResult, confetti: confetti,
    play: play, setSound: setSound, soundOn: function () { return on; }, _demo: { regions: DEMO, solution: DEMO_SOL }
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = UI; }
  root.QueenUI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
