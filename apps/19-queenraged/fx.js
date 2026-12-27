/* MonoMint · NO.19 킹받는 퀸 — fx.js (v1.8.0) 손맛 연출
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

  function winTier(mistakes, hints) { return !mistakes && !hints ? 'perfect' : !mistakes ? 'clean' : 'done'; }

  var LINES = {
    ko: {
      miss: ['풉, 거길요?', '어머, 손이 미끄러졌나 봐~', '저는 거기 안 살아요.', '괜찮아요, 귀여웠어요. 풉.', '그 칸이 뭘 잘못했길래?', '하트 하나 잘 먹을게요.'],
      out: ['다 드셨네~ 처음부터 모실게요.', '하트 리필은 셀프랍니다.'],
      combo: ['어? 잠깐, 왜 잘해?', '흥, 운이 좋으시네.', '누가 답 알려줬죠?', '그만 맞혀요, 킹받게.'],
      last: ['설마… 설마 다 푸는 거예요?', '마지막 칸, 손 떨리죠?', '거기 말고 딴 데 둬요. 제발.'],
      hint: ['어머, 도와 드려요~?', '혼자서는 좀 힘드셨구나.'],
      perfect: ['완벽하다니… 분해!', '실수도 힌트도 없어? 말도 안 돼.'],
      clean: ['실수는 없었네… 힌트 덕이겠죠!', '흥, 힌트 값은 하셨네.'],
      done: ['풀긴 풀었네요. 겨우.', '이번만 왕관 드릴게요.'],
      head: { perfect: '퍼펙트 대관식!', clean: '무실수 클리어!', done: '왕관 획득!' },
      combo_word: ['', '', '좋아!', '미쳤다!']
    },
    en: {
      miss: ['Pfft. There?', 'Oops, slippery finger~', 'I do not live there.', 'Aww, that was cute.', 'What did that square do to you?', 'Thanks for the heart.'],
      out: ['All hearts eaten~ From the top!', 'Heart refills are self-service.'],
      combo: ['Wait, why are you good?', 'Hmph. Lucky.', 'Who told you the answer?', 'Stop being right. Rude.'],
      last: ['No way... are you finishing?', 'Last one. Hands shaking?', 'Put it anywhere else. Please.'],
      hint: ['Oh, need a hand~?', 'Too hard on your own, huh.'],
      perfect: ['Perfect?! I am SO mad.', 'No mistakes, no hints? Illegal.'],
      clean: ['No mistakes... thanks to hints!', 'Hmph. Hints well spent.'],
      done: ['You solved it. Barely.', 'Fine, take the crown. Once.'],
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
      ac = ac || new (root.AudioContext || root.webkitAudioContext)();
      if (ac.state === 'suspended') { ac.resume(); }
      list.forEach(function (f, i) {
        var o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + (delay || 0) + i * gap;
        o.type = type; o.frequency.setValueAtTime(f, s);
        g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
        o.connect(g); g.connect(ac.destination); o.start(s); o.stop(s + len + 0.02);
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

  /* 오려 붙인 종이 여왕 얼굴(우리 게임만의 캐릭터). 표정: smug | laugh | shock | pout */
  function face(mood) {
    var ink = '#2b1d12', line = function (d) { return '<path d="' + d + '" fill="none" stroke="' + ink + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'; };
    var eyes = {
      smug: line('M15 27h7M26 27h7M14 22l8 2M34 20l-8 3') + '<circle cx="19.500" cy="28.500" r="1.700"/><circle cx="30.500" cy="28.500" r="1.700"/>',
      laugh: line('M14 28q4-5 8 0M26 28q4-5 8 0'),
      shock: '<circle cx="18" cy="27" r="4" fill="#fff" stroke="' + ink + '" stroke-width="2"/><circle cx="30" cy="27" r="4" fill="#fff" stroke="' + ink + '" stroke-width="2"/><circle cx="18" cy="27" r="1.300"/><circle cx="30" cy="27" r="1.300"/>',
      pout: line('M14 24l8 4M34 24l-8 4') + '<circle cx="18" cy="30" r="1.800"/><circle cx="30" cy="30" r="1.800"/><path d="M36 30q4 6 0 8-4-2 0-8z" fill="#8fc3f0"/>'
    };
    var mouth = {
      smug: line('M19 36q7 3 12-3'),
      laugh: '<path d="M17 33h14q-2 10-7 10t-7-10z" fill="#8e2a1d" stroke="' + ink + '" stroke-width="1.800" stroke-linejoin="round"/><path d="M20 40q4-3 8 0-4 4-8 0z" fill="#ff9e8a"/>',
      shock: '<ellipse cx="24" cy="38" rx="3.500" ry="4.500" fill="#8e2a1d" stroke="' + ink + '" stroke-width="1.800"/>',
      pout: line('M19 39q5-5 10 0')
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

  /* 판 바로 위에 잠깐 튀어나오는 말풍선. 한 번에 하나 */
  function queen(kind, lang) {
    var doc = root.document, board = doc.getElementById('board'), box;
    if (!board) { return; }
    if (queenEl && queenEl.parentNode) { queenEl.parentNode.removeChild(queenEl); }
    queenEl = make(doc.body, 'fx-queen', face(MOOD[kind]) + '<p></p>', 1800);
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
    moment = queenMoment({ combo: o.combo, left: o.left });
    if (moment) { queen(moment, o.lang); }
  }

  /* 틀린 자리. o: { cell, lang, hearts } */
  function mistake(o) {
    var doc = root.document, at = center(o.cell), hearts = doc.getElementById('missVal');
    if (!calm()) {
      var half = 'M12 21C5 16 2 12.500 2 8.500A5 5 0 0 1 12 6.500';
      var el = make(doc.body, 'fx-heart', '<svg viewBox="0 0 24 24"><path class="l" d="' + half + 'l-2.500 4 4 3.500-2.500 3z"/><path class="r" d="M12 6.500a5 5 0 0 1 10 2c0 4-3 7.500-10 12.500l1-4 2.500-3-4-3.500z"/></svg>', 850);
      el.style.left = at.x + 'px'; el.style.top = at.y + 'px';
      if (hearts) { hearts.classList.remove('fx-hit'); void hearts.offsetWidth; hearts.classList.add('fx-hit'); }
    }
    tones([392, 311, 233], 0.09, 'square', 0.035, 0.12, 0.1);
    queen(queenMoment({ bad: true, hearts: o.hearts }), o.lang);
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
    var card = make(root.document.body, 'fx-win fx-win--' + tier, face('pout') + '<b></b><p></p>', 1500);
    card.childNodes[1].textContent = L.head[tier];
    card.childNodes[2].textContent = quip(tier, o.lang);
    if (tier === 'perfect') { tones([1047, 1319, 1568, 2093, 1568, 2093], 0.08, 'sine', 0.06, 0.22, 0.55); }
  }

  function hint(lang) { queen('hint', lang); }

  /* 새 판·리필: 남은 연출을 치우고 휩쓸기 기록도 비운다. keepSwept면 화면만 */
  function reset(keepSwept) {
    timers.forEach(function (id) { root.clearTimeout(id); });
    live.forEach(function (el) { if (el.parentNode) { el.parentNode.removeChild(el); } });
    timers = []; live = []; queenEl = null; comboEl = null;
    if (!keepSwept) { swept = {}; }
  }

  var FX = {
    correct: correct, mistake: mistake, win: win, hint: hint, reset: reset,
    unitCells: unitCells, comboTier: comboTier, comboNotes: comboNotes, queenMoment: queenMoment, winTier: winTier, quip: quip, lines: LINES
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = FX; }
  root.QueenFX = FX;
})(typeof window !== 'undefined' ? window : globalThis);
