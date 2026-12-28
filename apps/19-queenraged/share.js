/* MonoMint · NO.19 킹받는 퀸 — share.js (v1.14.0)
   공유 글(4~5줄)·공유 카드(1080 PNG, 구역 실루엣)·도전 링크·고스트 막대·맞대결 판정·복사 대비책.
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
      'reply.win': '되갚았다! 나 {mine} · 너 {theirs}. 또 덤벼 봐 ㅋ',
      'reply.lose': '이번 판은 네 승. 너 {theirs} · 나 {mine}. 다음엔 안 봐줌 ㅋ',
      'reply.tie': '{mine} 동점?! 이건 승부를 더 봐야겠는데',
      'vs.win': '친구보다 {d} 빠르게 컷!', 'vs.lose': '{d} 차이! 아깝다', 'vs.tie': '동점! 이게 된다고?',
      'again.win': '역도전장 보내기 ⚔️', 'again.lose': '한 판 더 설욕하기', 'again.tie': '결판 도전장 보내기 ⚔️',
      'taunt.gm': '…인정. 오늘은 네가 여왕.', 'taunt.s': '흥, 꽤 하네? 넌 이거 깰 수 있어?',
      'taunt.a': '이 정도는 너도 하겠지?', 'taunt.c': '느려도 왕관은 왕관이지 뭐.',
      'card.link': '링크로 도전',
      'vs.me': '나', 'vs.friend': '친구',
      'card.win': '{mine} vs {theirs} · 내가 이김', 'card.lose': '{mine} vs {theirs} · 다음엔 안 짐', 'card.tie': '{mine} 동점 · 결판 내자',
      'dare.head': '⚔️ 친구의 도전장 · {time}',
      'dare.replyHead': '⚔️ 친구의 답장 도착 · {time}',
      'dare.ask': '내 기록 깰 수 있음?',
      'dare.rule': '줄·열·색마다 👑 하나 · 붙으면 땡',
      send: '결과 공유 · 도전장 보내기', sendShort: '결과 공유', revenge: '되갚아주기 ⚔️',
      shared: '보냈어!', copied: '복사 완료! 붙여넣어 보내 봐', manual: '아래 글을 길게 눌러서 복사해!', manualLabel: '공유할 글'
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
      'vs.win': 'Beat your friend by {d}!', 'vs.lose': 'Only {d} off! So close', 'vs.tie': 'A tie! Seriously?',
      'again.win': 'Send a counter-challenge ⚔️', 'again.lose': 'Rematch for revenge', 'again.tie': 'Send a tiebreaker ⚔️',
      'taunt.gm': '…Fine. Queen for today.', 'taunt.s': 'Hmph, not bad. Can you beat it?',
      'taunt.a': 'Surely you can do this much?', 'taunt.c': 'Slow, but a crown is a crown.',
      'card.link': 'Take the challenge',
      'vs.me': 'Me', 'vs.friend': 'Friend',
      'card.win': '{mine} vs {theirs} · I win', 'card.lose': '{mine} vs {theirs} · rematch', 'card.tie': '{mine} tie · settle it',
      'dare.head': '⚔️ Friend challenge · {time}',
      'dare.replyHead': '⚔️ Your friend replied · {time}',
      'dare.ask': 'Can you beat my time?',
      'dare.rule': '1 👑 per row, column, color · no touching',
      send: 'Share & challenge', sendShort: 'Share result', revenge: 'Payback ⚔️',
      shared: 'Sent!', copied: 'Copied! Paste it and send it off', manual: 'Press and hold the text below to copy!', manualLabel: 'Text to share'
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

  /* 공유 글(1.14.0): 메신저 한 화면에 들어가게 4줄 + 링크 1줄. 판 그림(이모지 격자)은 카드에만 맡긴다.
     o.friend 가 있으면 칭호 줄 대신 되갚아주기(답장) 줄 */
  function text(o) {
    var lang = o.lang, v = o.friend ? verdict(o.time, o.friend.time) : null;
    var lines = [tr(lang, 'head', { name: o.name, n: o.n })];
    lines.push(v ? tr(lang, 'reply.' + v.k, { mine: fmt(o.time), theirs: fmt(o.friend.time) }) : '「' + nick(o) + '」');
    lines.push('⏱ ' + fmt(o.time) + ' · ' + o.gradeName + ' · ' + badges(o).map(function (b) { return b.icon + b.label; }).join(' '));
    lines.push(tr(lang, 'ask') + (o.url ? ' 👇' : ''));
    if (o.url) { lines.push(o.url); }
    return lines.join('\n');
  }

  /* 고스트 막대(1.14.0): 친구 기록까지 남은 시간. 친구 시간을 넘기면 over 로 바뀐다 */
  function ghost(mine, theirs) {
    mine = Math.max(0, Math.floor(mine || 0)); theirs = Math.max(1, Math.floor(theirs || 0));
    var left = theirs - mine;
    return { left: Math.max(0, left), over: Math.max(0, -left), p: Math.max(0, Math.min(100, Math.round(left / theirs * 100))) };
  }

  /* ---------- 카드 (1080 × 1080) ---------- */

  var FONT = '"Trebuchet MS", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, -apple-system, "Segoe UI", sans-serif';
  var INK = '#2b1d12', RED = '#c93a27', RED_SH = '#8e2a1d', PAPER_BG = '#f3dfb8', CREAM = '#fff8ea', SH = '#b89a66', GREEN = '#2f6b3a';

  /* art: { CROWN } — ui.js 의 왕관 경로(색종이 색은 1.14.0부터 카드에 쓰지 않는다: 구역 실루엣) */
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
      ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(str, x, y, maxW); /* 가장 작은 글자로도 길면 폭에 맞춰 눌러 담는다 */
    }
    function crown(x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.strokeStyle = '#3a2410'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      art.CROWN.forEach(function (c) { var p = new root.Path2D(c[2]); ctx.fillStyle = c[0]; ctx.lineWidth = c[1]; if (c[0] !== 'none') { ctx.fill(p); } ctx.stroke(p); });
      ctx.restore();
    }

    /* 성깔 여왕 얼굴(그림 파일 없이 도형만): 반쯤 감은 눈 + 비웃는 입 + 왕관 */
    function queen(x, y, r) {
      ctx.save(); ctx.lineWidth = 6; ctx.strokeStyle = '#3a2410'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y + 6, r + 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fillStyle = '#7a3b1e'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#ffe0bd'; ctx.fill(); ctx.stroke();
      [-1, 1].forEach(function (k) {
        ctx.beginPath(); ctx.moveTo(x + k * r * 0.52, y - r * 0.08); ctx.lineTo(x + k * r * 0.2, y - r * 0.02); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + k * r * 0.56, y - r * 0.3); ctx.lineTo(x + k * r * 0.18, y - r * 0.38 + (k > 0 ? -6 : 4)); ctx.stroke();
      });
      ctx.beginPath(); ctx.moveTo(x - r * 0.3, y + r * 0.42); ctx.quadraticCurveTo(x + r * 0.1, y + r * 0.5, x + r * 0.42, y + r * 0.26); ctx.stroke();
      ctx.fillStyle = 'rgba(201,58,39,.28)';
      ctx.beginPath(); ctx.arc(x - r * 0.55, y + r * 0.22, r * 0.16, 0, Math.PI * 2); ctx.arc(x + r * 0.55, y + r * 0.22, r * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      crown(x - 36, y - r - 50, 3);
    }

    ctx.fillStyle = PAPER_BG; ctx.fillRect(0, 0, W, W);
    /* 1.14.0 카드: 1:1, 가장자리 60px 안전 여백. 정답(왕관 자리)·구역 색은 넣지 않고 구역 모양(실루엣)만 */
    ctx.save(); ctx.translate(60, 44); ctx.rotate(-0.035);
    var tw = fit(tr(o.lang, 'app'), 52, 900, 420);
    sheet(0, 0, tw + 60, 88, 20, RED, RED_SH, 10);
    write(tr(o.lang, 'app'), 30, 62, 52, 900, '#fff', 'left', 420);
    ctx.restore();
    write(o.name + ' · ' + n + '×' + n, W - 64, 104, 36, 700, '#5c462c', 'right', 440);
    /* 여왕 얼굴 + 말풍선 도발 */
    queen(150, 246, 58);
    sheet(244, 176, W - 304, 116, 34, CREAM, SH, 8);
    ctx.beginPath(); ctx.moveTo(248, 214); ctx.lineTo(222, 236); ctx.lineTo(252, 246); ctx.closePath(); ctx.fillStyle = CREAM; ctx.fill();
    write('“' + tr(o.lang, 'taunt.' + (STR.ko['taunt.' + o.grade] ? o.grade : 'c')) + '”', 244 + (W - 304) / 2, 250, 44, 900, INK, 'center', W - 360);
    /* 왼쪽: 구역 실루엣 — 같은 바탕에 구역 경계만 굵게 */
    var B = 460, bx = 60, by = 330, pad = 18, cell = (B - pad * 2) / n, gx = bx + pad, gy = by + pad;
    sheet(bx, by, B, B, 30, CREAM, SH, 14);
    ctx.fillStyle = '#ecd6a8'; ctx.fillRect(gx, gy, cell * n, cell * n);
    ctx.strokeStyle = 'rgba(58,36,16,.18)'; ctx.lineWidth = 2;
    for (var k = 1; k < n; k++) {
      ctx.beginPath(); ctx.moveTo(gx + k * cell, gy); ctx.lineTo(gx + k * cell, gy + cell * n); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(gx, gy + k * cell); ctx.lineTo(gx + cell * n, gy + k * cell); ctx.stroke();
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineCap = 'round';
    o.regions.forEach(function (row, r) {
      for (var c = 0; c < n; c++) {
        if (c < n - 1 && row[c] !== row[c + 1]) { ctx.beginPath(); ctx.moveTo(gx + (c + 1) * cell, gy + r * cell); ctx.lineTo(gx + (c + 1) * cell, gy + (r + 1) * cell); ctx.stroke(); }
        if (r < n - 1 && row[c] !== o.regions[r + 1][c]) { ctx.beginPath(); ctx.moveTo(gx + c * cell, gy + (r + 1) * cell); ctx.lineTo(gx + (c + 1) * cell, gy + (r + 1) * cell); ctx.stroke(); }
      }
    });
    ctx.lineWidth = 8; ctx.strokeRect(gx, gy, cell * n, cell * n);
    /* 오른쪽: 시간 · 등급 · 칭호 · 배지 */
    var cx = 790, rw = 420;
    write(fmt(o.time), cx, 470, 150, 900, INK, 'center', rw);
    var gw = fit(o.gradeName, 40, 900, rw - 60) + 60;
    sheet(cx - gw / 2, 494, gw, 62, 31, GREEN, '#1f4a28', 6);
    write(o.gradeName, cx, 538, 40, 900, '#fff', 'center', rw - 60);
    write('「' + nick(o) + '」', cx, 606, 34, 900, INK, 'center', rw);
    badges(o).slice(0, 2).forEach(function (b, i) {
      var y = 634 + i * 66, label = (b.good ? '✓ ' : '') + b.label, w = fit(label, 32, 800, rw - 60) + 56;
      sheet(cx - w / 2, y, w, 52, 26, b.good ? '#ffd36b' : CREAM, SH, 5);
      write(label, cx, y + 37, 32, 800, INK, 'center', rw - 60);
    });
    /* 아래: 도전장 + 링크 글자(QR 대신) */
    sheet(60, 830, W - 120, 124, 30, RED, RED_SH, 12);
    var v = o.friend ? verdict(o.time, o.friend.time) : null;
    write(v ? tr(o.lang, 'card.' + v.k, { mine: fmt(o.time), theirs: fmt(o.friend.time) }) : tr(o.lang, 'ask'),
      W / 2, 914, 62, 900, '#fff', 'center', W - 190);
    var url = String(o.url || o.site || '').replace(/^https?:\/\//, '');
    if (url) { write('🔗 ' + tr(o.lang, 'card.link') + ' · ' + url, W / 2, 1018, 28, 700, '#5c462c', 'center', W - 120); }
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
    parseDare: parseDare, link: link, verdict: verdict, ghost: ghost, text: text, drawCard: drawCard, copy: copy
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.QueenShare = api;
})(typeof window !== 'undefined' ? window : globalThis);
