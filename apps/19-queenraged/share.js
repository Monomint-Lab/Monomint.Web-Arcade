/* MonoMint · NO.19 킹받는 퀸 — share.js (v1.8.0)
   공유 글·공유 카드(1080 PNG)·도전 링크·맞대결 판정·복사 대비책.
   왕관 자리(정답)는 어디에도 받지 않는다: 입력은 구역 색과 기록 숫자뿐이다. 서버·외부 요청 없음. */
(function (root) {
  'use strict';

  var STR = {
    ko: {
      app: '킹받는 퀸',
      'nick.gm': '왕관이 알아서 기어들어옴',
      'nick.clean': '얄밉게 한 번도 안 틀림',
      'nick.slow': '느긋한데 안 틀려서 더 킹받음',
      'nick.thrower': '왕관 투척 국가대표',
      'nick.regular': '힌트 버튼 VIP',
      'nick.chance': '찬스 쓰고 당당한 폐하',
      'nick.slip': '삐끗했지만 모르는 척',
      noHint: '노힌트', noMiss: '노실수', hints: '힌트 {n}', misses: '실수 {n}', streak: '{n}일 연속',
      head: '👑 킹받는 퀸 · {name} · {n}×{n}',
      ask: '내 기록 깰 수 있음?',
      'reply.win': '되갚았다! 나 {mine} · 너 {theirs}. 또 덤벼 봐',
      'reply.lose': '이번 판은 네 승. 너 {theirs} · 나 {mine}. 다음엔 안 봐줌',
      'reply.tie': '{mine} 동점?! 이건 승부를 더 봐야겠는데',
      'vs.win': '이겼다! {d} 빨랐어요', 'vs.lose': '아깝다! {d} 늦었어요', 'vs.tie': '동점! 이게 된다고?',
      'vs.me': '나', 'vs.friend': '친구',
      'card.win': '{mine} vs {theirs} · 내가 이김', 'card.lose': '{mine} vs {theirs} · 다음엔 안 짐', 'card.tie': '{mine} 동점 · 결판 내자',
      'dare.head': '⚔️ 친구의 도전장 · {time}',
      'dare.replyHead': '⚔️ 친구의 답장 도착 · {time}',
      'dare.ask': '내 기록 깰 수 있음?',
      'dare.rule': '줄·열·색마다 👑 하나 · 붙으면 땡',
      send: '결과 공유 · 도전장 보내기', revenge: '되갚아주기 ⚔️',
      shared: '보냈어요', copied: '복사했어요. 붙여 넣어 보내세요', manual: '아래 글을 길게 눌러 복사하세요', manualLabel: '공유할 글'
    },
    en: {
      app: 'Queenraged',
      'nick.gm': 'Crowns walk in on their own',
      'nick.clean': 'Annoyingly flawless',
      'nick.slow': 'Slow, flawless, infuriating',
      'nick.thrower': 'Olympic crown thrower',
      'nick.regular': 'Hint button VIP',
      'nick.chance': 'Used a lifeline, zero shame',
      'nick.slip': 'Tripped, acting natural',
      noHint: 'No hints', noMiss: 'No mistakes', hints: 'Hints {n}', misses: 'Mistakes {n}', streak: '{n}-day streak',
      head: '👑 Queenraged · {name} · {n}×{n}',
      ask: 'Can you beat my time?',
      'reply.win': 'Payback! Me {mine} · you {theirs}. Try again',
      'reply.lose': 'This one is yours. You {theirs} · me {mine}. Not next time',
      'reply.tie': '{mine}, a tie?! We are not done',
      'vs.win': 'You won by {d}!', 'vs.lose': 'So close! {d} behind', 'vs.tie': 'A tie! Seriously?',
      'vs.me': 'Me', 'vs.friend': 'Friend',
      'card.win': '{mine} vs {theirs} · I win', 'card.lose': '{mine} vs {theirs} · rematch', 'card.tie': '{mine} tie · settle it',
      'dare.head': '⚔️ Friend challenge · {time}',
      'dare.replyHead': '⚔️ Your friend replied · {time}',
      'dare.ask': 'Can you beat my time?',
      'dare.rule': '1 👑 per row, column, color · no touching',
      send: 'Share & challenge', revenge: 'Payback ⚔️',
      shared: 'Sent', copied: 'Copied. Paste it to a friend', manual: 'Press and hold the text below to copy', manualLabel: 'Text to share'
    }
  };
  function tr(lang, key, vars) {
    var s = (STR[lang] || STR.en)[key];
    return String(s == null ? key : s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }
  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
  }

  /* 기록에 맞는 킹받는 칭호 */
  function nickKey(o) {
    if (o.mistakes >= 3) { return 'thrower'; }
    if (o.hints >= 2) { return 'regular'; }
    if (o.hints === 1) { return 'chance'; }
    if (o.mistakes >= 1) { return 'slip'; }
    return o.grade === 'gm' ? 'gm' : o.grade === 'c' ? 'slow' : 'clean';
  }
  function nick(o) { return tr(o.lang, 'nick.' + nickKey(o)); }

  /* 배지: [{ icon, label, good }] */
  function badges(o) {
    var out = [
      o.hints ? { icon: '💡', label: tr(o.lang, 'hints', { n: o.hints }), good: false } : { icon: '🧠', label: tr(o.lang, 'noHint'), good: true },
      o.mistakes ? { icon: '💥', label: tr(o.lang, 'misses', { n: o.mistakes }), good: false } : { icon: '🎯', label: tr(o.lang, 'noMiss'), good: true }
    ];
    if (o.streak > 0) { out.push({ icon: '🔥', label: tr(o.lang, 'streak', { n: o.streak }), good: true }); }
    return out;
  }

  /* 구역 색 그대로의 이모지 판. 왕관 자리는 받지도 않는다. 힌트가 짚은 줄 끝에만 💡 */
  var EMOJI = ['🟥', '🟧', '🟩', '🟦', '🟪', '⬜', '🟫', '🟨'];
  function emojiGrid(regions, hintRows) {
    return regions.map(function (row, r) {
      return row.split('').map(function (ch) { return EMOJI[(ch.charCodeAt(0) - 65) % 8]; }).join('') + (hintRows && hintRows[r] ? '💡' : '');
    }).join('\n');
  }

  /* 도전 링크의 친구 기록. t(초)가 없거나 이상하면 null. h·m(힌트·실수)은 옛 링크에는 없다 */
  function parseDare(params) {
    function num(k, re) { var v = params.get(k) || ''; return re.test(v) ? Number(v) : null; }
    var time = num('t', /^\d{1,5}$/);
    if (!time) { return null; }
    return { time: time, hints: num('h', /^\d{1,3}$/), mistakes: num('m', /^\d{1,3}$/), reply: params.get('r') === '1' };
  }

  /* o.board = 'd=2026-12-26' | 'b=q6-0001' */
  function link(base, o) {
    return base + '?' + o.board + '&t=' + Math.max(1, Math.round(o.time)) + '&h=' + o.hints + '&m=' + o.mistakes + (o.reply ? '&r=1' : '');
  }

  function verdict(mine, theirs) {
    return { k: mine < theirs ? 'win' : mine > theirs ? 'lose' : 'tie', diff: Math.abs(mine - theirs) };
  }

  /* 공유 글. o.friend 가 있으면 되갚아주기(답장) 글 */
  function text(o) {
    var lang = o.lang, v = o.friend ? verdict(o.time, o.friend.time) : null;
    var lines = [tr(lang, 'head', { name: o.name, n: o.n })];
    if (v) { lines.push(tr(lang, 'reply.' + v.k, { mine: fmt(o.time), theirs: fmt(o.friend.time) })); }
    lines.push('「' + nick(o) + '」');
    lines.push('⏱ ' + fmt(o.time) + ' · ' + o.gradeName);
    lines.push(badges(o).map(function (b) { return b.icon + ' ' + b.label; }).join(' · '));
    lines.push(emojiGrid(o.regions, o.hintRows));
    lines.push(tr(lang, 'ask') + (o.url ? ' 👇\n' + o.url : ''));
    return lines.join('\n');
  }

  /* ---------- 카드 (1080 × 1080) ---------- */

  var FONT = '"Trebuchet MS", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, -apple-system, "Segoe UI", sans-serif';
  var INK = '#2b1d12', RED = '#c93a27', RED_SH = '#8e2a1d', PAPER_BG = '#f3dfb8', CREAM = '#fff8ea', SH = '#b89a66', GREEN = '#2f6b3a';

  /* art: { PAPER, CROWN, sym(ch) } — ui.js 의 색종이 색과 왕관 경로 */
  function drawCard(canvas, o, art) {
    var W = 1080, n = o.regions.length, ctx;
    canvas.width = W; canvas.height = W;
    ctx = canvas.getContext('2d');
    if (!ctx) { return canvas; }
    function rr(x, y, w, h, r) {
      ctx.beginPath(); ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function sheet(x, y, w, h, r, fill, shadow, dy) {
      rr(x + 2, y + dy, w, h, r); ctx.fillStyle = shadow; ctx.fill();
      rr(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
    }
    function fit(str, size, weight, maxW) {
      do { ctx.font = weight + ' ' + size + 'px ' + FONT; size -= 2; } while (ctx.measureText(str).width > maxW && size > 18);
      return ctx.measureText(str).width;
    }
    function write(str, x, y, size, weight, color, align, maxW) {
      fit(str, size, weight, maxW);
      ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(str, x, y);
    }
    function crown(x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.strokeStyle = '#3a2410'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      art.CROWN.forEach(function (c) { var p = new root.Path2D(c[2]); ctx.fillStyle = c[0]; ctx.lineWidth = c[1]; if (c[0] !== 'none') { ctx.fill(p); } ctx.stroke(p); });
      ctx.restore();
    }

    ctx.fillStyle = PAPER_BG; ctx.fillRect(0, 0, W, W);
    /* 머리: 빨간 이름표 · 날짜 */
    ctx.save(); ctx.translate(60, 44); ctx.rotate(-0.035);
    var tw = fit(tr(o.lang, 'app'), 56, 900, 440);
    sheet(0, 0, tw + 64, 96, 20, RED, RED_SH, 10);
    write(tr(o.lang, 'app'), 32, 68, 56, 900, '#fff', 'left', 440);
    ctx.restore();
    write(o.name + ' · ' + n + '×' + n, W - 70, 112, 38, 700, '#5c462c', 'right', 420);
    /* 칭호 */
    write('「' + nick(o) + '」', W / 2, 228, 68, 900, INK, 'center', W - 110);
    /* 왼쪽: 구역 색 판(왕관 없음) */
    var B = 500, bx = 60, by = 276, cell = (B - 28) / n;
    sheet(bx, by, B, B, 30, CREAM, SH, 14);
    o.regions.forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        sheet(bx + 16 + c * cell, by + 16 + r * cell, cell - 6, cell - 7, 12, art.PAPER[(ch.charCodeAt(0) - 65) % art.PAPER.length], 'rgba(70,45,20,.38)', 4);
      });
    });
    /* 오른쪽: 시간 · 등급 · 배지 */
    var cx = 806, rw = 420;
    crown(cx - 48, 270, 4);
    write(fmt(o.time), cx, 470, 150, 900, INK, 'center', rw);
    var gw = fit(o.gradeName, 42, 900, rw - 60) + 60;
    sheet(cx - gw / 2, 500, gw, 66, 33, GREEN, '#1f4a28', 6);
    write(o.gradeName, cx, 547, 42, 900, '#fff', 'center', rw - 60);
    badges(o).forEach(function (b, i) {
      var y = 592 + i * 68, label = (b.good ? '✓ ' : '') + b.label, w = fit(label, 34, 800, rw - 60) + 56;
      sheet(cx - w / 2, y, w, 54, 27, b.good ? '#ffd36b' : CREAM, SH, 5);
      write(label, cx, y + 39, 34, 800, INK, 'center', rw - 60);
    });
    /* 아래: 도전장 */
    sheet(60, 834, W - 120, 138, 30, RED, RED_SH, 12);
    var v = o.friend ? verdict(o.time, o.friend.time) : null;
    write(v ? tr(o.lang, 'card.' + v.k, { mine: fmt(o.time), theirs: fmt(o.friend.time) }) : tr(o.lang, 'ask'),
      W / 2, 925, 66, 900, '#fff', 'center', W - 190);
    write(o.site || '', W / 2, 1042, 26, 600, '#5c462c', 'center', W - 120);
    return canvas;
  }

  /* ---------- 복사: clipboard → execCommand → 실패(false) ---------- */

  function legacyCopy(str) {
    var d = root.document, a, ok = false;
    if (!d || !d.execCommand) { return false; }
    a = d.createElement('textarea');
    a.value = str; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    d.body.appendChild(a); a.select();
    try { ok = d.execCommand('copy'); } catch (e) { ok = false; }
    d.body.removeChild(a);
    return ok;
  }
  function copy(str) {
    var c = root.navigator && root.navigator.clipboard;
    if (c && c.writeText) { return c.writeText(str).then(function () { return true; }, function () { return legacyCopy(str); }); }
    return Promise.resolve(legacyCopy(str));
  }

  var api = {
    STR: STR, tr: tr, fmt: fmt, nickKey: nickKey, nick: nick, badges: badges, emojiGrid: emojiGrid,
    parseDare: parseDare, link: link, verdict: verdict, text: text, drawCard: drawCard, copy: copy
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.QueenShare = api;
})(typeof window !== 'undefined' ? window : globalThis);
