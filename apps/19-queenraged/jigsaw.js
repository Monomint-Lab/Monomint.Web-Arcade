/* MonoMint · NO.19 킹받는 퀸 — jigsaw.js v2.2.0 「모찌 흰냥 여왕 직소 8장」
   판을 깰 때마다 지금 모으는 직소 카드의 안 열린 칸 1개가 랜덤으로 열린다(중복 없음).
   3×3 = 9조각 × 8장 = 딱 72판. 9칸이 다 열리면 자동 완성 → 다음 카드로.
   저장은 이 기기 localStorage 한 칸(mm.kit.19-queenraged.jigsaw). 다른 기록 키는 건드리지 않는다. 결제·광고 없음. */
(function (root) {
  'use strict';

  var KEY = 'mm.kit.19-queenraged.jigsaw';
  var N = 9;                 /* 3×3 조각 */
  var AVATAR = 'img/mochi-queen-avatar.webp';

  /* id | 그림 | 이름 KO | 이름 EN | 한마디 KO | 한마디 EN */
  var DATA = [
    'picnic|img/jigsaw/01-picnic.webp|햇살 소풍|Sunny Picnic|햇살 좋은 날엔 소풍이지 냠냠 ㅋ|Sunny day? Picnic day. Snack time~',
    'dessert|img/jigsaw/02-dessert.webp|디저트 뷔페|Dessert Buffet|마카롱은 못 참지! 딱 하나만… 아니 셋 ㅋ|Macarons? Can\'t resist. Just one... okay, three.',
    'pajama|img/jigsaw/03-pajama.webp|잠옷 파티|Pajama Party|잠옷 입고 별이랑 노는 중~|Pajamas on, cuddling a star.',
    'rainy|img/jigsaw/04-rainy.webp|비 오는 창가|Rainy Window|비 오는 날엔 창가에서 따뜻한 한 잔 ㅎ|Rainy days call for a warm cup by the window.',
    'gaming|img/jigsaw/05-gaming.webp|밤샘 게임|Late-Night Gaming|밤새 게임? 컨트롤러가 손에 안 떨어져 ㅋ|All-night gaming? The controller won\'t leave my paws.',
    'selfie|img/jigsaw/06-selfie.webp|셀카 왕국|Selfie Kingdom|윙크 한 방이면 왕국도 내 거 ㅋ|One wink and the kingdom is mine.',
    'sakura|img/jigsaw/07-sakura.webp|벚꽃 산책|Cherry Blossom Walk|벚꽃길 산책은 사랑과 평화지~|A stroll under cherry blossoms. Peace and love~',
    'throne|img/jigsaw/08-throne.webp|왕좌 정복|Throne Victory|왕좌는 원래 모찌 여왕 자리야!|The throne was always Mochi Queen\'s seat!'
  ];
  var CARDS = DATA.map(function (line) {
    var f = line.split('|');
    return { id: f[0], src: f[1], ko: f[2], en: f[3], qko: f[4], qen: f[5] };
  });

  /* ---------- 저장 ---------- */

  function num(v) {
    if (typeof v === 'number' && isFinite(v)) { return Math.floor(v); }
    if (typeof v === 'string' && /^\d+$/.test(v)) { return +v; }
    return null;
  }
  function empty() { return { cardIdx: 0, revealed: {}, completed: [] }; }

  /* 저장값을 읽어 안전한 모양으로: { cardIdx, revealed: { "0": [칸...] }, completed: [카드...] } */
  function clean(raw) {
    var st = empty(), comp = {}, i, k, idx, arr, seen, vals;
    if (!raw || typeof raw !== 'object') { return st; }
    if (Array.isArray(raw.completed)) {
      for (i = 0; i < raw.completed.length; i++) {
        idx = num(raw.completed[i]);
        if (idx != null && idx >= 0 && idx < CARDS.length) { comp[idx] = 1; }
      }
    }
    for (i = 0; i < CARDS.length; i++) { if (comp[i]) { st.completed.push(i); } }
    if (raw.revealed && typeof raw.revealed === 'object') {
      for (k in raw.revealed) {
        if (!Object.prototype.hasOwnProperty.call(raw.revealed, k)) { continue; }
        idx = num(k);
        if (idx == null || idx < 0 || idx >= CARDS.length) { continue; }
        arr = raw.revealed[k]; if (!Array.isArray(arr)) { continue; }
        seen = {}; vals = [];
        for (i = 0; i < arr.length; i++) {
          var c = num(arr[i]);
          if (c != null && c >= 0 && c < N && !seen[c]) { seen[c] = 1; vals.push(c); }
        }
        vals.sort(function (a, b) { return a - b; });
        if (vals.length) { st.revealed[String(idx)] = vals; }
      }
    }
    /* 완성된 카드는 9칸이 다 열린 것으로 본다 */
    st.completed.forEach(function (ci) { st.revealed[String(ci)] = [0, 1, 2, 3, 4, 5, 6, 7, 8]; });
    /* 지금 모으는 카드 = 아직 완성 안 된 첫 장(다 모았으면 마지막 장) */
    st.cardIdx = 0;
    while (st.cardIdx < CARDS.length && comp[st.cardIdx]) { st.cardIdx += 1; }
    if (st.cardIdx >= CARDS.length) { st.cardIdx = CARDS.length - 1; }
    return st;
  }

  var mem = null;
  function storageOf(s) { if (s) { return s; } try { return root.localStorage || null; } catch (err) { return null; } }
  function load(s) {
    if (!s && mem) { return clean(mem); }
    var box = storageOf(s);
    try { return clean(JSON.parse(box.getItem(KEY) || 'null')); } catch (err) { return empty(); }
  }
  function save(st, s) {
    var box = storageOf(s);
    try { box.setItem(KEY, JSON.stringify(st)); if (!s) { mem = null; } } catch (err) { if (!s) { mem = st; } }
  }

  /* ---------- 규칙 (순수 함수) ---------- */

  function allDone(st) { return st.completed.length >= CARDS.length; }

  /* 지금 카드의 안 열린 칸 하나를 랜덤으로 연다. st는 바꾸지 않고 새 상태를 돌려준다.
     rnd: 0 이상 1 미만을 돌려주는 함수(테스트용, 기본 Math.random) */
  function reveal(st, rnd) {
    var cur = clean(st), idx = cur.cardIdx, have = cur.revealed[String(idx)] || [], pool = [], c;
    if (allDone(cur)) {
      return { state: cur, cardIdx: cur.cardIdx, cell: -1, count: N, completedNow: false, allDone: true };
    }
    for (c = 0; c < N; c++) { if (have.indexOf(c) < 0) { pool.push(c); } }
    var r = typeof rnd === 'function' ? rnd() : Math.random();
    if (typeof r !== 'number' || !isFinite(r) || r < 0) { r = 0; }
    if (r >= 1) { r = 0.999999; }
    var cell = pool[Math.floor(r * pool.length)];
    var list = have.concat([cell]).sort(function (a, b) { return a - b; });
    cur.revealed[String(idx)] = list;
    var count = list.length, completedNow = false;
    if (count >= N) {
      completedNow = true;
      if (cur.completed.indexOf(idx) < 0) { cur.completed.push(idx); }
      cur.completed.sort(function (a, b) { return a - b; });
      cur.cardIdx = 0;
      while (cur.cardIdx < CARDS.length && cur.completed.indexOf(cur.cardIdx) >= 0) { cur.cardIdx += 1; }
      if (cur.cardIdx >= CARDS.length) { cur.cardIdx = CARDS.length - 1; }
    }
    return { state: cur, cardIdx: idx, cell: cell, count: count, completedNow: completedNow, allDone: allDone(cur) };
  }

  /* 판 하나를 깼을 때: 저장된 상태에서 한 칸 열고 저장한다 */
  function claim(s, rnd) {
    var res = reveal(load(s), rnd);
    save(res.state, s);
    return res;
  }

  function progress(st) {
    var s = st || load(), pieces = 0, i;
    for (i = 0; i < CARDS.length; i++) {
      if (s.completed.indexOf(i) >= 0) { pieces += N; }
      else { pieces += (s.revealed[String(i)] || []).length; }
    }
    if (pieces > CARDS.length * N) { pieces = CARDS.length * N; }
    return { pieces: pieces, total: CARDS.length * N, cards: s.completed.length, allCards: CARDS.length, allDone: s.completed.length >= CARDS.length };
  }

  /* ---------- 문구 (KO/EN 캐주얼 반말) ---------- */

  var TEXT = {
    ko: {
      title: '모찌 여왕 직소', btn: '모찌 여왕 직소', btnAria: '모찌 여왕 직소 도감 열기',
      progressLine: '조각 {a}/{b} · 완성 {c}/{d}장', piecesLine: '조각 {a}/{b}',
      how: '판을 깰 때마다 지금 카드의 안 열린 조각 1칸이 랜덤으로 열려! 같은 칸은 두 번 안 나와.',
      how2: '8장 × 9조각 = 딱 72판. 8장을 다 모으면 전설의 모찌 여왕 직소 올클리어!',
      doneTag: '완성!', nowTag: '모으는 중', cardAria: '{name}, 9조각 중 {n}조각',
      fresh: '직소 조각 +1!', revisit: '직소 조각 {n}/9',
      complete: '직소 완성! 축하해 ㅋ', next: '다음 카드: {name}',
      allDone: '전설의 모찌 여왕 직소 올클리어!', allDoneSub: '8장 · 72조각 다 모았어!',
      open: '직소 도감 보기', close: '닫기', back: '목록으로',
      detailDone: '완성! 전설의 모찌 여왕이야 ㅋ', detailNow: '지금 모으는 카드야! · {n}/9',
      detailLeft: '{n}조각 남았어!', detailZero: '아직 한 조각도 없어 ㅋ 판을 깨고 모아 와!',
      allDoneNote: '8장 모두 영구히 감상할 수 있어 ㅎ', lockedCard: '아직 못 모은 카드'
    },
    en: {
      title: 'Mochi Queen Jigsaw', btn: 'Mochi Queen Jigsaw', btnAria: 'Open the Mochi Queen jigsaw book',
      progressLine: 'Pieces {a}/{b} · Cards {c}/{d}', piecesLine: 'Pieces {a}/{b}',
      how: 'Every clear unlocks one random piece on your current card! No piece repeats.',
      how2: '8 cards × 9 pieces = 72 boards. Collect all 8 for the Legendary Mochi Queen Jigsaw!',
      doneTag: 'Done!', nowTag: 'Collecting', cardAria: '{name}, {n} of 9 pieces',
      fresh: 'Jigsaw piece +1!', revisit: 'Jigsaw pieces {n}/9',
      complete: 'Jigsaw complete! Woo~', next: 'Next card: {name}',
      allDone: 'Legendary Mochi Queen Jigsaw — all cleared!', allDoneSub: 'All 8 cards · 72 pieces collected!',
      open: 'Open jigsaw book', close: 'Close', back: 'Back',
      detailDone: 'Complete! The legendary Mochi Queen.', detailNow: 'Your current card! · {n}/9',
      detailLeft: '{n} pieces to go!', detailZero: 'No pieces yet. Go clear a board!',
      allDoneNote: 'All 8 are yours to enjoy forever.', lockedCard: 'Card not collected yet'
    }
  };
  function tr(lang, k, v) {
    var s = TEXT[lang === 'en' ? 'en' : 'ko'][k];
    return String(s).replace(/\{(\w+)\}/g, function (m, n) { return v && v[n] != null ? v[n] : m; });
  }
  function cardName(card, lang) { return lang === 'en' ? card.en : card.ko; }
  function cardQuote(card, lang) { return lang === 'en' ? card.qen : card.qko; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* ---------- 화면: 3×3 조각 격자 ---------- */

  /* cardIdx 카드의 그림을 9칸으로 자른다. open: 열린 칸 배열, fresh: 방금 열린 칸(없으면 -1)
     안 열린 칸은 흐린 실루엣, 열린 칸만 그림이 보인다 */
  function gridHtml(cardIdx, open, fresh, cls) {
    var card = CARDS[cardIdx], has = {}, i, s = '';
    if (!card) { return ''; }
    (open || []).forEach(function (c) { has[c] = 1; });
    for (i = 0; i < N; i++) {
      s += '<i class="jz-cell' + (has[i] ? ' is-open' : '') + (fresh === i ? ' is-new' : '') +
        '" style="--jx:' + (i % 3) + ';--jy:' + Math.floor(i / 3) + '"></i>';
    }
    return '<span class="jz-grid' + (cls ? ' ' + cls : '') + '" style="--jz-img:url(\'' + card.src + '\')" aria-hidden="true">' + s + '</span>';
  }
  function fullImg(cardIdx, cls) {
    var card = CARDS[cardIdx];
    if (!card) { return ''; }
    return '<img class="jz-full' + (cls ? ' ' + cls : '') + '" src="' + card.src + '" alt="" aria-hidden="true" loading="lazy" decoding="async" width="512" height="512">';
  }

  /* ---------- 화면: 결과 카드 속 직소 프리뷰 ---------- */

  /* res: claim()이 돌려준 결과. null이면(이미 푼 오늘 판 다시 보기) 지금 진행만 보여 준다 */
  function showReward(el, res, lang) {
    if (!el) { return; }
    lang = lang === 'en' ? 'en' : 'ko';
    var st = res && res.state ? res.state : load(), done = allDone(st), ci, head, sub, rev, art, cls;
    if (res && res.cardIdx >= 0) {
      ci = res.cardIdx;
      if (res.allDone) {
        cls = ' is-legend'; head = tr(lang, 'allDone'); sub = tr(lang, 'allDoneSub');
        art = (res.completedNow || res.cell < 0) ? fullImg(ci, 'jz-rw-art') : gridHtml(ci, st.revealed[String(ci)], res.cell, 'jz-grid--mini');
      } else if (res.completedNow) {
        cls = ' is-complete'; head = tr(lang, 'complete'); sub = tr(lang, 'next', { name: cardName(CARDS[st.cardIdx], lang) });
        art = fullImg(ci, 'jz-rw-art');
      } else {
        head = tr(lang, 'fresh'); sub = cardName(CARDS[ci], lang) + ' · ' + res.count + '/' + N;
        art = gridHtml(ci, st.revealed[String(ci)], res.cell, 'jz-grid--mini');
      }
    } else if (done) {
      ci = CARDS.length - 1; cls = ' is-legend'; head = tr(lang, 'allDone'); sub = tr(lang, 'allDoneSub');
      art = fullImg(ci, 'jz-rw-art');
    } else {
      ci = st.cardIdx; rev = st.revealed[String(ci)] || [];
      if (!rev.length) { el.hidden = true; el.innerHTML = ''; return; }
      head = tr(lang, 'revisit', { n: rev.length }); sub = cardName(CARDS[ci], lang);
      art = gridHtml(ci, rev, -1, 'jz-grid--mini');
    }
    el.className = 'jz-reward' + (cls || '');
    el.innerHTML = art +
      '<p class="jz-rw-head">' + esc(head) + '</p>' +
      '<p class="jz-rw-sub">' + esc(sub) + '</p>' +
      '<button class="mm-btn mm-btn--ghost jz-rw-btn" type="button">' + esc(tr(lang, 'open')) + '</button>';
    el.querySelector('button').addEventListener('click', function () { openGallery(lang); });
    el.hidden = false;
  }

  /* ---------- 화면: 8장 직소 갤러리 ---------- */

  var onShut = null;
  function dialog() {
    var d = root.document.getElementById('jzDlg');
    if (d) { return d; }
    d = root.document.createElement('dialog');
    d.id = 'jzDlg'; d.className = 'jz-dlg'; d.setAttribute('aria-labelledby', 'jzTitle');
    root.document.body.appendChild(d);
    d.addEventListener('click', function (ev) { if (ev.target === d) { d.close(); } });
    d.addEventListener('close', function () { var f = onShut; onShut = null; if (f) { f(); } });
    return d;
  }

  function openGallery(lang, onClose) {
    lang = lang === 'en' ? 'en' : 'ko';
    var d = dialog(), st = load(), pr = progress(st), done = pr.allDone, cur = st.cardIdx;
    var cards = CARDS.map(function (c, i) {
      var ok = st.completed.indexOf(i) >= 0, rev = st.revealed[String(i)] || [], n = ok ? N : rev.length;
      var art = ok ? fullImg(i) : gridHtml(i, rev, -1, 'jz-grid--tile');
      var label = tr(lang, 'cardAria', { name: cardName(c, lang), n: n });
      return '<button type="button" class="jz-card' + (ok ? ' is-done' : '') + (i === cur && !done ? ' is-now' : '') +
        '" data-c="' + i + '" aria-label="' + esc(label) + '">' + art +
        '<span class="jz-card-name">' + esc(cardName(c, lang)) + '</span>' +
        '<span class="jz-card-n">' + (ok ? '<b class="jz-done-tag">' + esc(tr(lang, 'doneTag')) + '</b>' : (n ? n + '/' + N : '0/' + N)) + '</span></button>';
    }).join('');
    d.innerHTML = '<div class="jz-sheet"><div class="jz-top"><h2 id="jzTitle" tabindex="-1">' + esc(tr(lang, 'title')) + '</h2>' +
      '<button type="button" class="jz-x" data-x aria-label="' + esc(tr(lang, 'close')) + '">✕</button></div>' +
      '<div class="jz-list">' +
      (done ? '<p class="jz-legend"><b>' + esc(tr(lang, 'allDone')) + '</b><small>' + esc(tr(lang, 'allDoneSub')) + '</small></p>' : '') +
      '<p class="jz-prog"><b>' + esc(tr(lang, 'progressLine', { a: pr.pieces, b: pr.total, c: pr.cards, d: pr.allCards })) + '</b></p>' +
      '<div class="jz-bar" aria-hidden="true"><i style="width:' + Math.round(pr.pieces / pr.total * 100) + '%"></i></div>' +
      '<p class="jz-note">' + esc(tr(lang, 'how')) + '</p>' +
      '<div class="jz-cards">' + cards + '</div>' +
      '<p class="jz-note">' + esc(done ? tr(lang, 'allDoneNote') : tr(lang, 'how2')) + '</p>' +
      '</div><div class="jz-one" hidden></div></div>';

    var list = d.querySelector('.jz-list'), one = d.querySelector('.jz-one'), back = 0;
    d.querySelector('[data-x]').addEventListener('click', function () { d.close(); });
    list.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-c]');
      if (!b) { return; }
      var i = +b.getAttribute('data-c'), c = CARDS[i], ok = st.completed.indexOf(i) >= 0, rev = st.revealed[String(i)] || [];
      var n = ok ? N : rev.length, status;
      if (ok) { status = tr(lang, 'detailDone'); }
      else if (!n) { status = tr(lang, 'detailZero'); }
      else if (i === cur) { status = tr(lang, 'detailNow', { n: n }); }
      else { status = tr(lang, 'detailLeft', { n: N - n }); }
      back = d.scrollTop;
      one.innerHTML = '<div class="jz-stage">' + (ok ? fullImg(i) : gridHtml(i, rev, -1, 'jz-grid--big')) + '</div>' +
        '<p class="jz-one-name">' + esc(cardName(c, lang)) + '</p>' +
        '<p class="jz-quote">“' + esc(cardQuote(c, lang)) + '”</p>' +
        '<p class="jz-note">' + esc(status) + '</p>' +
        '<button type="button" class="mm-btn jz-back">' + esc(tr(lang, 'back')) + '</button>';
      one.querySelector('.jz-back').addEventListener('click', function () { one.hidden = true; list.hidden = false; d.scrollTop = back; b.focus({ preventScroll: true }); });
      list.hidden = true; one.hidden = false; d.scrollTop = 0; one.querySelector('.jz-back').focus({ preventScroll: true });
    });
    if (onClose) { onShut = onClose; }
    if (!d.open) { d.showModal(); }
    d.scrollTop = 0;
    d.querySelector('#jzTitle').focus({ preventScroll: true });
  }

  var api = {
    KEY: KEY, N: N, CARDS: CARDS, AVATAR: AVATAR, TEXT: TEXT,
    clean: clean, load: load, save: save, reveal: reveal, claim: claim, progress: progress,
    gridHtml: gridHtml, showReward: showReward, openGallery: openGallery, tr: tr
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.QueenJigsaw = api;

  if (root.document) {
    var label = function () {
      var b = root.document.getElementById('jigsawBtn');
      if (b) { b.setAttribute('aria-label', tr(root.MonoMintI18n ? root.MonoMintI18n.lang : 'ko', 'btnAria')); }
    };
    root.document.addEventListener('monomint:langchange', function () {
      var d = root.document.getElementById('jzDlg');
      if (d && d.open) { d.close(); }
      label();
    });
    label();
  }
})(typeof window !== 'undefined' ? window : globalThis);
