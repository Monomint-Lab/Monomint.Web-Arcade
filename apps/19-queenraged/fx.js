/* MonoMint · NO.19 킹받는 퀸 — fx.js (v1.9.0) 손맛 연출 · 1.11.0 라이브 여왕 HUD
   왕관 착지·줄/열/색 휩쓸기·콤보·하트 깨짐·얄미운 여왕 반응·완성 축하. 판정은 하지 않고 game.js가 알려 준 일만 보여 준다.
   모든 연출은 pointer-events 없음·한 번만 재생. 움직임 줄이기면 움직이는 조각은 만들지 않고, 소리는 소리 버튼을 따른다. */
(function (root) {
  'use strict';

  /* ---------- 순수 로직 (node 테스트 대상) ---------- */

  /* 왕관 (r,c)가 채운 가로줄·세로줄·색 구역의 칸. d = 왕관에서 떨어진 칸 수(물결 지연) */
  function unitCells(regions, r, c) {
    var out = [], n = regions.length, x, y, id = regions[r].charAt(c);
    for (x = 0; x < n; x++) {
      for (y = 0; y < n; y++) {
        if (x === r || y === c || regions[x].charAt(y) === id) {
          out.push({ r: x, c: y, d: Math.max(Math.abs(x - r), Math.abs(y - c)), own: regions[x].charAt(y) === id });
        }
      }
    }
    return out;
  }

  /* 연달아 맞힌 수 → 연출 세기 0~3 */
  function comboTier(n) { return n >= 5 ? 3 : n >= 3 ? 2 : n >= 2 ? 1 : 0; }

  /* 콤보가 길수록 음이 높고 많아진다 */
  function comboNotes(n) {
    var tier = comboTier(n), base = [1047, 1319, 1568, 2093], out = [], i, lift;
    if (!tier) { return out; }
    lift = Math.pow(2, Math.min(n - 2, 6) / 12);
    for (i = 0; i <= tier; i++) { out.push(Math.round(base[i] * lift)); }
    return out;
  }

  /* 여왕이 끼어들 순간인지. 없으면 null */
  function queenMoment(e) {
    if (e.bad) { return e.hearts > 0 ? 'miss' : 'out'; }
    if (e.left === 1) { return 'last'; }
    if (e.combo === 3 || e.combo === 5 || e.combo === 7) { return 'combo'; }
    return null;
  }

  /* 라이브 여왕 HUD 표정 상태 8가지(1.11.0). e: { won, bad, act, combo, hearts, idle(ms) }
     우선순위: 완성 > 실수 > 콤보 > 위기(하트 1) > 망설임(12초) > 왕관 > × > 평소 */
  var HUD_IDLE = 12000;
  function hudMood(e) {
    if (e.won) { return 'win'; }
    if (e.bad) { return 'miss'; }
    if (e.act === 'place' && e.combo >= 3) { return 'combo'; }
    if (e.hearts === 1) { return 'danger'; }
    if (e.idle >= HUD_IDLE) { return 'hesitate'; }
    if (e.act === 'place') { return 'place'; }
    if (e.act === 'mark') { return 'mark'; }
    return 'idle';
  }

  function winTier(mistakes, hints) { return !mistakes && !hints ? 'perfect' : !mistakes ? 'clean' : 'done'; }

  var LINES = {
    ko: {
      miss: ['풉, 거길? ㅋㅋ', '어이, 손이 미끄러졌나 봐~', '난 거기 안 살거든?', '귀엽긴 한데... 틀렸어 ㅋ', '그 칸이 뭘 잘못했길래?', '하트 하나 냠냠 ㅋ'],
      out: ['하트 다 먹었네~ 처음부터 어때?', '하트 리필은 셀프야 ㅋㅋ'],
      combo: ['어? 잠깐, 왜 잘해?', '흥, 운 좋은 거지 뭐.', '누가 답 알려줬어?!', '그만 맞혀, 킹받게 ㅋㅋ'],
      last: ['설마… 진짜 다 푸는 거야?', '마지막 칸, 손 떨리지?', '거기 말고 딴 데 둬. 제발 ㅋ'],
      hint: ['어머, 도와 달라고~? ㅋ', '혼자선 좀 힘들었나 봐?'],
      perfect: ['완벽하다니… 진짜 분해!', '실수도 힌트도 없어? 말도 안 돼 ㅋ'],
      clean: ['실수는 없었네… 힌트 덕이지!', '흥, 힌트는 좀 썼네 ㅋ'],
      done: ['풀긴 풀었네. 겨우 ㅋ', '이번만 왕관 줄게.'],
      idle: ['오늘 판 쉽다고? 응~ 착각이야.', '한번 둬 봐 ㅋ', '나? 그냥 구경만 할 건데? 진짜로.'],
      hesitate: ['…자고 있어?', '고민 길면 왕관 녹아 ㅋ', '시계는 안 멈춘다구~'],
      mark: ['× 치는 건 쉽지 ㅋ', '지우개 준비해 둘게.', '흠, 조심스러운데?'],
      place: ['어머, 거기? ㅋ', '…운 좋았네.', '왕관은 좀 어울리네.'],
      danger: ['하트 하나 남았다? 두근두근~', '한 번만 더 틀려 봐 ㅋ', '마지막 하트, 냠냠할까?'],
      tip: ['팁: 줄·열·색마다 왕관은 딱 하나!', '팁: 왕관끼리 대각선으로 붙어도 안 돼!', '팁: 칸 적은 색 구역부터 보면 편해.', '팁: 빈칸 끌면 ×가 한 번에 그어져!', '팁: 한 색이 한 줄에만 있으면 그 줄 나머지는 ×!'],
      head: { perfect: '퍼펙트 대관식!', clean: '무실수 클리어!', done: '왕관 겟!' },
      combo_word: ['', '', '좋아!', '미쳤다!']
    },
    en: {
      miss: ['Pfft. There? LOL', 'Oops, slippery finger~', 'Yeah, I don\'t live there.', 'Cute... but wrong.', 'What did that square ever do to you?', 'Snack time — thanks for the heart.'],
      out: ['All hearts eaten~ Wanna go from the top?', 'Heart refills are self-service, hon.'],
      combo: ['Wait — why are you good at this?', 'Hmph. Pure luck.', 'Who leaked the answers?!', 'Stop being right. So rude.'],
      last: ['No way... you\'re actually finishing?', 'Last square. Hands shaking yet?', 'Put it somewhere else. Please.'],
      hint: ['Oh, need a little help~?', 'Too tough all by yourself, huh.'],
      perfect: ['PERFECT?! I am SO mad.', 'No mistakes and no hints? That\'s illegal.'],
      clean: ['No mistakes... must be the hints!', 'Hmph. Good thing you had hints.'],
      done: ['You finished. Barely.', 'Fine, here\'s your crown. Just this once.'],
      idle: ['Think today\'s easy? Cute.', 'Go on, make a move.', 'Me? Just watching. Really.'],
      hesitate: ['...Sleeping on me?', 'Think too long and the crown melts~', 'Tick tock, the clock won\'t stop~'],
      mark: ['Marking × is the easy part.', 'Eraser\'s at the ready.', 'Hmm, careful little thing, aren\'t you?'],
      place: ['Oh? There? Pfft.', '...Lucky guess.', 'Okay, the crown kind of suits you.'],
      danger: ['One heart left. Exciting~', 'Miss once more. Go on.', 'Ooh, that last heart looks tasty.'],
      tip: ['Tip: one crown per row, column and color!', 'Tip: crowns can\'t touch, not even diagonally!', 'Tip: start with the smallest color region.', 'Tip: drag across empty cells to mark × in one go!', 'Tip: color stuck in one row? × the rest of that row!'],
      head: { perfect: 'PERFECT CORONATION!', clean: 'NO-MISS CLEAR!', done: 'CROWNED!' },
      combo_word: ['', '', 'Nice!', 'Insane!']
    }
  };

  /* 같은 말을 두 번 잇따라 하지 않는다 */
  var lastIdx = {};
  function quip(kind, lang, rnd) {
    var list = (LINES[lang] || LINES.ko)[kind], i = Math.floor((rnd == null ? Math.random() : rnd) * list.length) % list.length;
    if (i === lastIdx[kind] && list.length > 1) { i = (i + 1) % list.length; }
    lastIdx[kind] = i;
    return list[i];
  }

  /* ---------- 화면 ---------- */

  var swept = {}, live = [], timers = [], queenEl = null, comboEl = null, ac = null;

  function calm() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function soundOn() { return !!(root.QueenUI && root.QueenUI.soundOn()); }
  function crown(cls) { return root.QueenUI ? root.QueenUI.crownSvg(cls) : ''; }

  function tones(list, gap, type, vol, len, delay) {
    if (!soundOn()) { return; }
    try {
      /* 효과음과 같은 출구(압축기)를 써서 콤보 음이 겹쳐도 찢어지지 않게 */
      var a = root.QueenUI && root.QueenUI.audio ? root.QueenUI.audio() : null, out;
      if (a) { ac = a.ac; out = a.out; } else { ac = ac || new (root.AudioContext || root.webkitAudioContext)(); out = ac.destination; }
      if (ac.state === 'suspended') { ac.resume(); }
      list.forEach(function (f, i) {
        var o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + (delay || 0) + i * gap;
        o.type = type; o.frequency.setValueAtTime(f, s);
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
        o.connect(g); g.connect(out); o.start(s); o.stop(s + len + 0.02);
      });
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  function later(el, ms) {
    live.push(el);
    timers.push(root.setTimeout(function () {
      if (el.parentNode) { el.parentNode.removeChild(el); }
      var i = live.indexOf(el); if (i >= 0) { live.splice(i, 1); }
    }, ms));
  }
  function make(parent, cls, html, ms) {
    var el = root.document.createElement('div');
    el.className = cls; el.setAttribute('aria-hidden', 'true'); el.innerHTML = html || '';
    parent.appendChild(el);
    later(el, ms);
    return el;
  }
  function center(el) { var b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, top: b.top }; }

  /* 오려 붙인 종이 여왕 얼굴(우리 게임만의 캐릭터). 표정: smug | laugh | shock | pout | bored | grin */
  function face(mood) {
    var ink = '#2b1d12', line = function (d) { return '<path d="' + d + '" fill="none" stroke="' + ink + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'; };
    var eyes = {
      smug: line('M15 27h7M26 27h7M14 22l8 2M34 20l-8 3') + '<circle cx="19.500" cy="28.500" r="1.700"/><circle cx="30.500" cy="28.500" r="1.700"/>',
      laugh: line('M14 28q4-5 8 0M26 28q4-5 8 0'),
      shock: '<circle cx="18" cy="27" r="4" fill="#fff" stroke="' + ink + '" stroke-width="2"/><circle cx="30" cy="27" r="4" fill="#fff" stroke="' + ink + '" stroke-width="2"/><circle cx="18" cy="27" r="1.300"/><circle cx="30" cy="27" r="1.300"/>',
      pout: line('M14 24l8 4M34 24l-8 4') + '<circle cx="18" cy="30" r="1.800"/><circle cx="30" cy="30" r="1.800"/><path d="M36 30q4 6 0 8-4-2 0-8z" fill="#8fc3f0"/>',
      bored: line('M14 27h8M26 27h8') + '<path d="M15 27.500q3.500 3 7 0z"/><path d="M27 27.500q3.500 3 7 0z"/>',
      grin: line('M14 22l8 3M34 22l-8 3') + '<circle cx="19" cy="28" r="1.800"/><circle cx="29" cy="28" r="1.800"/>'
    };
    var mouth = {
      smug: line('M19 36q7 3 12-3'),
      laugh: '<path d="M17 33h14q-2 10-7 10t-7-10z" fill="#8e2a1d" stroke="' + ink + '" stroke-width="1.800" stroke-linejoin="round"/><path d="M20 40q4-3 8 0-4 4-8 0z" fill="#ff9e8a"/>',
      shock: '<ellipse cx="24" cy="38" rx="3.500" ry="4.500" fill="#8e2a1d" stroke="' + ink + '" stroke-width="1.800"/>',
      pout: line('M19 39q5-5 10 0'),
      bored: line('M20 38h8'),
      grin: '<path d="M15 33q9 9 18 0z" fill="#fff" stroke="' + ink + '" stroke-width="1.800" stroke-linejoin="round"/>' + line('M19 34.500v3M24 35.500v4M29 34.500v3')
    };
    return '<svg class="fx-face" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      '<circle cx="8" cy="31" r="6" fill="#c93a27"/><circle cx="40" cy="31" r="6" fill="#c93a27"/>' +
      '<circle cx="24" cy="28" r="17" fill="#c93a27"/><ellipse cx="24" cy="30" rx="14.500" ry="14" fill="#ffe0c2"/>' +
      '<path d="M9.500 24q3-11 17-10 10 1 12 10-9 1-14-6-4 6-15 6z" fill="#c93a27"/>' +
      '<path transform="rotate(-12 24 10)" d="M15 16l-2-12 6 5 5-8 5 8 6-5-2 12z" fill="#ffd21f" stroke="#3a2410" stroke-width="1.800" stroke-linejoin="round"/>' +
      '<circle cx="14" cy="34" r="2.600" fill="#ff9e8a"/><circle cx="34" cy="34" r="2.600" fill="#ff9e8a"/>' +
      '<g fill="' + ink + '">' + (eyes[mood] || eyes.smug) + (mouth[mood] || mouth.smug) + '</g></svg>';
  }

  var MOOD = { miss: 'laugh', out: 'laugh', combo: 'shock', last: 'shock', hint: 'smug' };

  /* 2.2.0 모찌 흰냥 여왕(코랄 망토 · 윙크): 말풍선 옆 아바타·축하 카드·도발 말풍선에 쓰는 그림.
     기존 빨간 얼굴 SVG(face)는 여정 왕국 여왕이 없을 때의 대비용으로만 남긴다 */
  var MOCHI = 'img/mochi-queen-avatar.webp';
  function mochi(mood) {
    return '<img class="fx-face q-face-img" src="' + MOCHI + '" alt="" aria-hidden="true" draggable="false" width="192" height="192"' +
      (mood ? ' data-mood="' + mood + '"' : '') + '>';
  }

  /* 판 바로 위에 잠깐 튀어나오는 말풍선. 한 번에 하나 */
  function queen(kind, lang) {
    var doc = root.document, board = doc.getElementById('board'), box;
    if (!board || hud.el) { return; }  /* 라이브 HUD가 있으면 HUD가 말한다(1.11.0) */
    if (queenEl && queenEl.parentNode) { queenEl.parentNode.removeChild(queenEl); }
    queenEl = make(doc.body, 'fx-queen', mochi(MOOD[kind]) + '<p></p>', 1800);
    queenEl.lastChild.textContent = quip(kind, lang);
    /* 난이도 탭·여정 버튼·상태줄은 가리지 않는다: 탭 위(제목 줄)에서 말한다. 탭을 접은 화면은 상태줄 위 */
    var above = doc.getElementById('levels');
    if (!above || !above.offsetHeight) { above = doc.getElementById('statline'); }
    box = (above && above.offsetHeight ? above : board.parentNode).getBoundingClientRect();
    queenEl.style.top = Math.max(4, box.top - queenEl.offsetHeight - 2) + 'px';
  }

  function burst(x, y, count, spread) {
    var s = '', i, a, d;
    for (i = 0; i < count; i++) {
      a = (i / count) * Math.PI * 2; d = spread * (i % 2 ? 1 : 0.65);
      s += '<span style="--x:' + Math.round(Math.cos(a) * d) + 'px;--y:' + Math.round(Math.sin(a) * d) + 'px;--r:' + (i % 2 ? 140 : -140) + 'deg">' + crown('fx-bit') + '</span>';
    }
    var el = make(root.document.body, 'fx-burst', s + '<i></i>', 800);
    el.style.left = x + 'px'; el.style.top = y + 'px';
  }

  function sweep(grid, regions, r, c) {
    unitCells(regions, r, c).forEach(function (p) {
      var w = make(grid.cellEl(p.r, p.c), 'fx-wave' + (p.own ? ' fx-own' : ''), '', 360 + p.d * 45 + 120);
      w.style.animationDelay = (p.d * 45) + 'ms';
    });
  }

  /* 맞는 자리에 놓았을 때. o: { grid, regions, r, c, combo, left, lang } */
  function correct(o) {
    var tier = comboTier(o.combo), cell = o.grid.cellEl(o.r, o.c), at = center(cell), moment;
    var first = !swept[o.r];
    swept[o.r] = true;
    if (!calm()) {
      if (first) { sweep(o.grid, o.regions, o.r, o.c); }
      burst(at.x, at.y, [4, 6, 9, 14][tier], [34, 44, 58, 80][tier]);
    }
    if (tier) {
      var word = (LINES[o.lang] || LINES.ko).combo_word[tier];
      /* 빠르게 이어 놓아도 콤보 글자는 하나만 */
      if (comboEl && comboEl.parentNode) { comboEl.parentNode.removeChild(comboEl); }
      var b = comboEl = make(root.document.body, 'q-combo fx-combo fx-t' + tier, '', 900);
      b.textContent = '👑×' + o.combo + (word ? ' ' + word : '');
      /* 가장자리 칸에서도 화면 밖으로 안 나가게 */
      var half = b.offsetWidth * 0.65, vw = root.document.documentElement.clientWidth;
      b.style.left = Math.min(Math.max(at.x, half), vw - half) + 'px'; b.style.top = at.top + 'px';
      tones(comboNotes(o.combo), 0.055, 'sine', 0.05 + tier * 0.012, 0.14, 0.09);
    }
    if (!calm()) { autoWave(o.grid, o.regions, o.r, o.c); }
    moment = queenMoment({ combo: o.combo, left: o.left });
    if (moment) { queen(moment, o.lang); }
    hudEvent({ act: 'place', combo: o.combo, lang: o.lang, kind: o.left === 1 ? 'last' : null });
  }

  /* 왕관이 새로 만든 자동 ×가 왕관에서 멀어지는 순서로 물결처럼 내려앉는다 */
  function autoWave(grid, regions, r, c) {
    unitCells(regions, r, c).forEach(function (p) {
      var x = grid.cellEl(p.r, p.c).querySelector('.q-auto');
      if (!x || x.getAttribute('data-fx')) { return; }
      x.setAttribute('data-fx', '1');
      x.style.setProperty('--fx-d', (p.d * 45) + 'ms');
      x.classList.add('fx-xin');
    });
  }

  /* 틀린 자리. o: { cell, lang, hearts } */
  function mistake(o) {
    var doc = root.document, hearts = doc.getElementById('missVal'), at = center(hearts && hearts.offsetWidth ? hearts : o.cell);
    if (!calm()) {
      var half = 'M12 21C5 16 2 12.500 2 8.500A5 5 0 0 1 12 6.500';
      var el = make(doc.body, 'fx-heart', '<svg viewBox="0 0 24 24"><path class="l" d="' + half + 'l-2.500 4 4 3.500-2.500 3z"/><path class="r" d="M12 6.500a5 5 0 0 1 10 2c0 4-3 7.500-10 12.500l1-4 2.500-3-4-3.500z"/></svg>', 850);
      el.style.left = at.x + 'px'; el.style.top = at.y + 'px';
      if (hearts) { hearts.classList.remove('fx-hit'); void hearts.offsetWidth; hearts.classList.add('fx-hit'); }
    }
    tones([392, 311, 233], 0.09, 'square', 0.035, 0.12, 0.1);
    queen(queenMoment({ bad: true, hearts: o.hearts }), o.lang);
    hudEvent({ act: 'miss', hearts: o.hearts, lang: o.lang, kind: o.hearts > 0 ? 'miss' : 'out' });
  }

  /* 완성 축하: 왕관 비 + 분해하는 여왕. o: { lang, mistakes, hints } */
  function win(o) {
    var tier = winTier(o.mistakes, o.hints), L = LINES[o.lang] || LINES.ko, s = '', i, n;
    reset(true);
    if (!calm()) {
      n = tier === 'perfect' ? 44 : tier === 'clean' ? 32 : 22;
      var colors = ['#ffd21f', '#c93a27', '#4dbfae', '#f77fb8', '#8fc3f0'];
      for (i = 0; i < n; i++) {
        s += '<span style="left:' + (2 + (i * 37) % 94) + '%;--x:' + (((i * 53) % 110) - 55) + 'px;--r:' + (((i * 97) % 720) - 360) + 'deg;--s:' + (14 + (i * 7) % 16) + 'px;--c:' +
          colors[i % (tier === 'perfect' ? 2 : 5)] + ';animation-delay:' + (i * 31) % 300 + 'ms">' + crown('fx-bit') + '</span>';
      }
      make(root.document.body, 'fx-rain', s, 1600);
    }
    var card = make(root.document.body, 'fx-win fx-win--' + tier, (hud.who && hud.who.face ? hud.who.face('win') : mochi('win')) + '<b></b><p></p>', 1500);
    card.childNodes[1].textContent = L.head[tier];
    card.childNodes[2].textContent = quip(tier, o.lang);
    if (tier === 'perfect') { tones([1047, 1319, 1568, 2093, 1568, 2093], 0.08, 'sine', 0.06, 0.22, 0.55); }
    hudEvent({ act: 'win', lang: o.lang, kind: tier });
  }

  /* 완성 연출 건너뛰기: 왕관 비·축하 카드를 바로 걷는다 */
  function skip() { reset(true); }

  function hint(lang) { queen('hint', lang); hudEvent({ act: 'hint', lang: lang, kind: 'hint' }); }

  /* ---------- 라이브 여왕 HUD (1.11.0) ----------
     상태줄 아래 작은 얼굴 + 한 줄 말풍선. 말풍선만 누를 수 있고(농담 ↔ 팁), 판 입력은 막지 않는다.
     mount({ el, lang, hearts, who }) — who: { face(mood) → svg, lines: { kind: [문장] } } (여정 여왕) */
  var hud = { el: null, lang: 'ko', who: null, act: null, kind: null, bad: false, won: false, hearts: 3, combo: 0, idle: 0, tip: false, tipN: 0, mood: '', tSettle: 0, tIdle: 0, bound: false };
  var FACE = { idle: 'smug', hesitate: 'bored', mark: 'smug', place: 'shock', combo: 'shock', danger: 'grin', miss: 'laugh', win: 'pout' };

  function hudLine(kind) {
    var own = hud.who && hud.who.lines && hud.who.lines[kind];
    if (own && own.length) { return own[Math.floor(Math.random() * own.length)]; }
    return quip((LINES[hud.lang] || LINES.ko)[kind] ? kind : 'idle', hud.lang);
  }
  function hudDraw(fresh) {
    if (!hud.el) { return; }
    var mood = hudMood(hud), faceEl = hud.el.querySelector('.q-hud-face'), say = hud.el.querySelector('.q-hud-say');
    if (!fresh && mood === hud.mood) { return; }
    var kind = hud.kind && (hud.act || hud.bad || hud.won) ? hud.kind : mood;
    if (mood === 'win' && !hud.kind) { kind = 'done'; }
    hud.mood = mood;
    hud.el.setAttribute('data-mood', mood);
    faceEl.innerHTML = hud.who && hud.who.face ? hud.who.face(mood) : mochi(FACE[mood]);
    faceEl.classList.toggle('q-face-mochi', !(hud.who && hud.who.face));
    /* 2.1.0 말풍선 짝대기(꼬리)를 위해 글자는 안쪽 span에. span이 없으면 그대로 버튼에 */
    var inner = say.querySelector('.q-hud-t');
    var line = hud.tip ? (LINES[hud.lang] || LINES.ko).tip[hud.tipN % 5] : hudLine(kind);
    if (inner) { inner.textContent = line; } else { say.textContent = line; }
    say.setAttribute('aria-pressed', hud.tip ? 'true' : 'false');
    if (!calm()) { hud.el.classList.remove('q-hud--bump'); void hud.el.offsetWidth; hud.el.classList.add('q-hud--bump'); }
  }
  function hudPing() {
    root.clearTimeout(hud.tIdle);
    if (hud.won || !hud.el) { return; }
    hud.tIdle = root.setTimeout(function () { hud.idle = HUD_IDLE; hudDraw(); }, HUD_IDLE);
  }
  function hudToggle() {
    if (!hud.el) { return; }
    if (hud.tip) { hud.tip = false; } else { hud.tip = true; hud.tipN += 1; }
    hudDraw(true); hudPing();
  }
  function hudMount(o) {
    var el = o && o.el;
    if (!el) { return; }
    hud.el = el; hud.lang = o.lang || 'ko'; hud.who = o.who || null; hud.hearts = o.hearts == null ? 3 : o.hearts;
    hud.act = null; hud.kind = null; hud.bad = false; hud.won = false; hud.combo = 0; hud.idle = 0; hud.tip = false; hud.mood = '';
    root.clearTimeout(hud.tSettle);
    if (!hud.bound) {
      hud.bound = true;
      var sayBtn = el.querySelector('.q-hud-say');
      if (sayBtn && !sayBtn.querySelector('.q-hud-t')) { sayBtn.innerHTML = '<span class="q-hud-t"></span>'; }
      sayBtn.addEventListener('click', hudToggle);
      /* 판을 만지기만 해도 망설임은 풀린다 */
      root.document.addEventListener('pointerdown', function () { if (hud.idle) { hud.idle = 0; hudDraw(); } hudPing(); }, true);
    }
    hudPing(); hudDraw(true);
  }
  /* e: { act: mark|erase|place|miss|hint|win|null, hearts, combo, lang, kind } */
  function hudEvent(e) {
    if (!hud.el) { return; }
    if (e.lang) { hud.lang = e.lang; }
    if (e.hearts != null) { hud.hearts = e.hearts; }
    if (e.combo != null) { hud.combo = e.combo; }
    if (e.act === undefined) { hudDraw(true); return; }
    hud.won = e.act === 'win'; hud.bad = e.act === 'miss';
    hud.act = e.act === 'erase' || e.act === 'hint' ? null : e.act;
    var wasTip = hud.tip;
    hud.kind = e.kind || null; hud.idle = 0; hud.tip = false;
    if (e.act === 'hint') { hud.act = 'mark'; }
    root.clearTimeout(hud.tSettle);
    if (!hud.won) { hud.tSettle = root.setTimeout(function () { hud.act = null; hud.kind = null; hud.bad = false; hudDraw(); }, hud.bad ? 3200 : 2400); }
    /* ×를 칠 때마다 말을 바꾸면 시끄럽다: 같은 표정이면 문장은 그대로 */
    hudDraw(wasTip || (e.act !== 'mark' && e.act !== 'erase'));
    hudPing();
  }

  /* 새 판·리필: 남은 연출을 치우고 휩쓸기 기록도 비운다. keepSwept면 화면만 */
  function reset(keepSwept) {
    timers.forEach(function (id) { root.clearTimeout(id); });
    live.forEach(function (el) { if (el.parentNode) { el.parentNode.removeChild(el); } });
    timers = []; live = []; queenEl = null; comboEl = null;
    if (!keepSwept) { swept = {}; }
  }

  var FX = {
    correct: correct, mistake: mistake, win: win, hint: hint, reset: reset, skip: skip, face: face, mochi: mochi, MOCHI: MOCHI,
    hudMount: hudMount, hud: hudEvent, hudMood: hudMood, HUD_IDLE: HUD_IDLE,
    unitCells: unitCells, comboTier: comboTier, comboNotes: comboNotes, queenMoment: queenMoment, winTier: winTier, quip: quip, lines: LINES
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = FX; }
  root.QueenFX = FX;
})(typeof window !== 'undefined' ? window : globalThis);
