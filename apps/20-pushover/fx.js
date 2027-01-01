/* MonoMint · NO.20 썸 밀당 — 손맛 연출: 말풍선 대사 · 콤보 · 먼지·물보라·별 · 흔들림 · 성공 색종이
   v1.17.0: 결과 카드 축포(심쿵 하트·반짝이 양쪽 캐논) · 완벽 클리어 금빛 축하 · 실패는 말풍선만.
   game.js가 보내는 pushover:* 이벤트만 듣는다. 규칙·판은 건드리지 않는다. 모션 줄이기면 글자만 남긴다. */
(function (root) {
  'use strict';

  /* [ko, en] */
  var LINES = {
    pick: [['나 불렀어? 눈치 챙길게(아님 ㅋ)', 'You called? I will behave (not)'], ['둘이 뭐 해? 나도 낄래!', 'What are you two up to? Me too!'], ['나 지금 방해 아니지?', 'Not interrupting, right?'], ['같이 가~ 나 심심해', 'Wait for meee']],
    push: [['어어? 밀지 마!', 'Hey, no pushing!'], ['아직 할 말 남았는데!', 'I was not done talking!'], ['알았어, 갈게… 흥', 'Fine, I am going… hmph']],
    pull: [['왜 이리 끌어당겨~', 'Why are you pulling me~'], ['혹시 나한테 관심 있어? ㅋ', 'So you DO like me?'], ['엇, 거긴 안 돼!', 'No no, not there!']],
    swap: [['자리 바꾸기 있기 없기?', 'Is seat swapping even allowed?'], ['어? 내가 왜 여기?', 'Huh? Why am I here?'], ['순간이동!?', 'Teleport!?']],
    pond: [['어푸푸! 물 차가워!', 'Blub blub! So cold!'], ['어장에 내가 잡혔어!', 'I am the fish now!'], ['수영 못 한다고…!', 'I can’t swim…!']],
    wall: [['아야! 진짜 철벽이네', 'Ouch! A real iron wall'], ['별이 보여…', 'I see stars…'], ['도도하기는…', 'So snooty…']],
    friendly: [['야! 나야 나!', 'Hey! It is ME!'], ['친구끼리 이러기야?', 'Is this how you treat a friend?']],
    clash: [['아야, 앞 좀 봐!', 'Ow, watch it!'], ['머리 박았어', 'Bonked my head']],
    guard: [['내 썸은 내가 지켜!', 'I guard my own crush!']],
    turn: [['어디 보고 있는 거야?', 'Where am I looking?']],
    hurt: [['힝… 들켰다', 'Aww… busted'], ['눈치 좀 챙겨!', 'Read the room!']],
    ally: [['나만 봐줘…♡', 'Eyes on me… ♡'], ['저 친구 좀 치워 줘!', 'Please move that friend!'], ['오늘은 둘이 있고 싶어', 'I want just us today'], ['빗금 칸은 피해 줘!', 'Keep me off the stripes!'], ['심장이 먼저 눌렀어…', 'My heart tapped first…'], ['눈치 게임 시작! ㅋ', 'Room-reading game on!']],
    wait: [['기다리는 것도 밀당이지', 'Waiting is part of the game'], ['숨 고르고… 눈치 보기', 'Breathe… read the room'], ['지금은 가만히!', 'Stay still for now!']],
    undo: [['방금 건 없던 일로!', 'Pretend that never happened!'], ['시간을 되돌렸어…♡', 'We rewound time… ♡'], ['다시, 더 설레게!', 'Again, but cuter!']],
    hint: [['힌트야, 눈치 챙겨!', 'Hint time — read the room!'], ['점선을 잘 봐!', 'Watch the dashed preview!'], ['이 수, 느낌 왔어?', 'Feel this move?']],
    idle: [['…뭐 해? 빗금 봐봐', '…Hey, check the stripes'], ['고민 중? 힌트도 있어 ㅋ', 'Stuck? There is a hint'], ['저 친구가 끼어들려고 해!', 'That friend is coming!'], ['내 말부터 눌러 봐', 'Tap my piece first']],
    near: [['휴, 아슬아슬했다!', 'Phew, that was close!'], ['빗금 바로 옆이었어!', 'Right next to the stripes!'], ['심장 쫄깃…♡', 'My heart is racing… ♡']],
    combo2: [['오, 눈치 좀 있는데?', 'Ooh, you read the room!'], ['연속으로 보내네!', 'Back to back!']],
    combo3: [['썸 폭발 직전!', 'Crush about to explode!'], ['친구들 줄줄이 퇴장!', 'Meddlers leaving in a line!']],
    replyPond: [['어푸… 다음엔 눈치 챙길게', 'Blub… I will behave next time'], ['물고기랑 친해졌어', 'I made fish friends']],
    replyWall: [['철벽은 원래 도도해', 'The wall is just snooty'], ['흥! (철벽)', 'Hmph! (the wall)']],
    replyWin: [['이제 방해꾼 없어…♡', 'No more meddlers… ♡'], ['고백, 받아줄게', 'I accept your confession']],
    win: [['둘만 남았네…♡', 'Just the two of us… ♡'], ['오늘부터 1일!', 'Day one starts now!']],
    lose: [['다음엔 꼭… 둘이서', 'Next time… just us'], ['눈치 승… 친구 승…', 'The nosy friend wins…']]
  };
  var COMBO = [['좋아!', 'Nice!'], ['눈치 격파!', 'Room read!'], ['썸 폭발!', 'Crush blast!']];

  function pick(list, seed, lang) {
    var l = list[Math.abs(Math.floor(seed)) % list.length];
    return l[lang === 'en' ? 1 : 0];
  }
  /* 턴 결과에서 대사 종류 하나 */
  function mood(x, act, allyHurt) {
    if (allyHurt) { return 'hurt'; }
    if (x.pond) { return 'pond'; }
    if (x.wall) { return 'wall'; }
    if (x.friendly) { return 'friendly'; }
    if (x.clash) { return 'clash'; }
    return act === 'shove' ? 'push' : LINES[act] ? act : '';
  }
  function comboLabel(n, lang) { return n < 2 ? '' : (lang === 'en' ? 'COMBO ×' : '콤보 ×') + n + ' ' + pick(COMBO, Math.min(n, 4) - 2, lang); }

  /* 말 위에 띄운 말풍선(높이 h)이 판 윗변(edge)을 넘는가 */
  function flips(top, h, edge) { return top - h * 1.05 < edge; }

  var api = { flips: flips, LINES: LINES, mood: mood, comboLabel: comboLabel, pick: pick };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.PushFx = api;

  var doc = root.document;
  function lang() { return root.MonoMintI18n && root.MonoMintI18n.lang === 'en' ? 'en' : 'ko'; }
  function calm() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function later(node, ms) { root.setTimeout(function () { node.remove(); }, ms); }
  var seq = Math.floor(Math.random() * 100), run = 0;

  /* 판 위에 덧그리는 층(화면 고정·넘치는 부분은 잘라 가로 스크롤이 안 생긴다). 가운데는 화면 안으로 좁힌다 */
  var layer = null;
  function put(cls, rect, text, ms) {
    var n = doc.createElement('div');
    n.className = cls; n.setAttribute('aria-hidden', 'true'); n.textContent = text || '';
    if (!layer) { layer = doc.createElement('div'); layer.className = 'po-fxlayer'; layer.setAttribute('aria-hidden', 'true'); doc.body.appendChild(layer); }
    layer.appendChild(n);
    var vw = doc.documentElement.clientWidth, half = n.offsetWidth / 2 + 4;
    var x = Math.max(half, Math.min(vw - half, rect.left + rect.width / 2));
    n.style.left = x + 'px';
    n.style.top = rect.top + 'px';
    /* 맨 윗줄 말풍선이 판 위 안내 글을 덮지 않게, 판 밖으로 나가면 말 아래에 붙인다 */
    var board = doc.getElementById('board');
    if (cls === 'po-say' && board && rect.height && flips(rect.top, n.offsetHeight, board.getBoundingClientRect().top)) {
      n.className += ' po-say--below';
      n.style.top = rect.top + rect.height + 'px';
    }
    later(n, ms);
    return n;
  }
  function clear() { run += 1; Array.prototype.forEach.call(doc.querySelectorAll('.po-say, .po-combo, .po-burst, .po-confetti, .po-fete'), function (n) { n.remove(); }); }
  var TONE = { ally: 'heart', pull: 'heart', win: 'heart', replyWin: 'heart', pond: 'splash', replyPond: 'splash', wall: 'bump', replyWall: 'bump', hurt: 'danger', idle: 'think', hint: 'think', undo: 'think', near: 'danger', combo2: 'combo', combo3: 'combo' };
  function say(rect, kind, keep) {
    if (!LINES[kind]) { return; }
    if (!keep) { Array.prototype.forEach.call(doc.querySelectorAll('.po-say'), function (n) { n.remove(); }); }
    var n = put('po-say po-say--' + (TONE[kind] || 'talk'), rect, pick(LINES[kind], seq++, lang()), kind === 'idle' ? 2200 : 1700);
    n.dataset.kind = kind;
    return n;
  }
  function reply(rect, kind, mine) {
    root.setTimeout(function () { if (mine === run) { say(rect, kind, true); } }, calm() ? 0 : 720);
  }
  function burst(rect, kind) {
    if (calm()) { return; }
    var n = put('po-burst po-burst--' + kind, { height: 0, left: rect.left, width: rect.width, top: rect.top + rect.height / 2 }, '', 700);
    var glyph = { push: '💨', pull: '💗', swap: '✨', pond: '💧', wall: '⭐', friendly: '💢', clash: '💥', guard: '🛡️', turn: '🌀' }[kind] || '✨';
    for (var i = 0; i < 8; i++) {
      var p = doc.createElement('i'), a = Math.PI * 2 * i / 8, r = kind === 'pond' || kind === 'wall' ? 52 : 36;
      p.textContent = glyph;
      p.style.setProperty('--dx', Math.round(Math.cos(a) * r) + 'px');
      p.style.setProperty('--dy', Math.round(Math.sin(a) * r) + 'px');
      n.appendChild(p);
    }
  }
  /* v1.16.0: 반짝이 ✦ — 내 말을 고르거나 친구를 보내면 머리 위로 톡톡 */
  function sparkles(rect) {
    if (calm()) { return; }
    var n = put('po-burst po-burst--spark', { height: 0, left: rect.left, width: rect.width, top: rect.top + rect.height / 2 }, '', 900);
    for (var i = 0; i < 6; i++) {
      var p = doc.createElement('i'); p.textContent = i % 2 ? '✦' : '✧';
      p.style.setProperty('--dx', Math.round((i % 2 ? 1 : -1) * (12 + (i % 3) * 9)) + 'px');
      p.style.setProperty('--dy', (-20 - (i % 3) * 12) + 'px');
      p.style.fontSize = (11 + (i % 3) * 4) + 'px';
      p.style.animationDelay = (i * 45) + 'ms';
      n.appendChild(p);
    }
  }
  function shake(node) {
    if (calm() || !node.animate) { return; }
    node.animate([{ transform: 'none' }, { transform: 'translate(-6px,2px)' }, { transform: 'translate(5px,-2px)' }, { transform: 'translate(-3px,1px)' }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
  }
  function confetti(perfect) {
    if (calm()) { return; }
    var box = doc.createElement('div');
    box.className = 'po-confetti' + (perfect ? ' po-confetti--perfect' : ''); box.setAttribute('aria-hidden', 'true');
    var glyph = perfect ? ['💖', '💘', '💗', '💕', '✨', '🌟', '🎀'] : ['💗', '💕', '✨', '🌸'];
    var count = perfect ? 48 : 28;
    for (var i = 0; i < count; i++) {
      var p = doc.createElement('i');
      p.textContent = glyph[i % glyph.length];
      p.style.left = ((i * 37) % 100) + '%';
      p.style.animationDelay = ((i % 7) * 0.08) + 's';
      if (perfect) { p.style.fontSize = (20 + (i % 3) * 7) + 'px'; }
      box.appendChild(p);
    }
    doc.body.appendChild(box);
    later(box, perfect ? 2600 : 2200);
  }
  /* v1.17.0: 결과 카드가 뜰 때 양쪽 아래에서 하트 캐논이 퐁퐁 — 카드 글자를 가리지 않게 화면 가장자리에서 쏘아 올린다.
     perfect(완벽 클리어·무피해)면 두 배로 풍성하고 금빛 반짝이까지. 모션 줄이기면 아무것도 그리지 않는다(금빛 뱃지는 CSS 색만) */
  function celebrate(perfect) {
    if (calm()) { return; }
    var box = doc.createElement('div');
    box.className = 'po-fete' + (perfect ? ' po-fete--perfect' : '');
    box.setAttribute('aria-hidden', 'true');
    var glyphs = perfect ? ['💖', '💘', '💕', '✨', '🌟', '🎀'] : ['💗', '💕', '✨', '🌸'];
    var n = perfect ? 20 : 11;
    for (var side = 0; side < 2; side++) {
      for (var i = 0; i < n; i++) {
        var p = doc.createElement('i');
        p.textContent = glyphs[i % glyphs.length];
        var ang = (16 + (i / n) * 62) * Math.PI / 180;
        var dist = (perfect ? 230 : 170) + (i % 4) * 26;
        p.style.left = side ? 'auto' : '0';
        p.style.right = side ? '0' : 'auto';
        p.style.bottom = (perfect ? 34 : 56) + (i % 3) * 14 + 'px';
        p.style.setProperty('--dx', Math.round((side ? -1 : 1) * Math.cos(ang) * dist) + 'px');
        p.style.setProperty('--dy', Math.round(-Math.sin(ang) * dist) + 'px');
        p.style.setProperty('--rot', ((side ? -1 : 1) * (70 + i * 23)) + 'deg');
        p.style.animationDelay = (i * 16) + 'ms';
        p.style.fontSize = (16 + (i % 3) * 6) + 'px';
        box.appendChild(p);
      }
    }
    doc.body.appendChild(box);
    later(box, perfect ? 2300 : 1800);
  }

  var idleTimer = 0;
  function armIdle() {
    root.clearTimeout(idleTimer);
    idleTimer = root.setTimeout(function () {
      var board = doc.getElementById('board'), play = doc.getElementById('play');
      if (!board || !play || play.hidden || doc.hidden) { return; }
      var br = board.getBoundingClientRect();
      if (br.width) { say({ left: br.left, width: br.width, top: br.top + br.height * 0.18, height: 0 }, 'idle'); }
    }, 14000);
  }
  ['pointerdown', 'keydown'].forEach(function (ev) { doc.addEventListener(ev, armIdle, { passive: true }); });
  doc.addEventListener('pushover:start', function () { clear(); armIdle(); });
  /* 결과 카드가 뜨면 색종이·말풍선이 글자와 버튼을 덮지 않게 걷고, 방금 이긴 판이면 양쪽 캐논 축포를 새로 쏜다 */
  doc.addEventListener('pushover:result', function (e) {
    clear();
    var d = e.detail || {};
    if (d.fresh && d.info) { celebrate(!!d.perfect); }
  });
  doc.addEventListener('pushover:pick', function (e) { say(e.detail.cell.getBoundingClientRect(), 'pick'); });
  doc.addEventListener('pushover:ally', function (e) { say(e.detail.cell.getBoundingClientRect(), 'ally'); burst(e.detail.cell.getBoundingClientRect(), 'pull'); sparkles(e.detail.cell.getBoundingClientRect()); });
  ['undo', 'hint'].forEach(function (kind) {
    doc.addEventListener('pushover:' + kind, function () {
      var board = doc.getElementById('board'); if (!board) { return; }
      var br = board.getBoundingClientRect();
      say({ left: br.left, width: br.width, top: br.top + br.height * 0.18, height: 0 }, kind);
    });
  });
  doc.addEventListener('pushover:turn', function (e) {
    var d = e.detail, mine = run, kind = mood(d.info, d.act.a, d.allyHurt);
    var act = d.act.a === 'shove' ? 'push' : d.act.a;
    if (d.targetCell && LINES[act]) { burst(d.targetCell.getBoundingClientRect(), act); }
    /* 말이 도착할 즈음(game.js 이동 260ms)에 반응 */
    root.setTimeout(function () {
      if (mine !== run) { return; }
      var board = doc.getElementById('board'), br = board.getBoundingClientRect();
      var at = (d.endCell || d.targetCell || board).getBoundingClientRect();
      if (kind && kind !== act) { burst(at, kind); }
      if (d.info.sent && !d.allyHurt) { sparkles(at); }
      if (d.info.wall || d.info.pond || d.allyHurt) { shake(board); }
      if (kind) { say(at, kind); }
      if (d.info.pond) { reply(at, 'replyPond', mine); }
      else if (d.info.wall) { reply(at, 'replyWall', mine); }
      else if (d.combo >= 3) { reply(at, 'combo3', mine); }
      else if (d.combo === 2) { reply(at, 'combo2', mine); }
      else if (d.nearMiss && !d.allyHurt) { reply(at, 'near', mine); }
      var label = comboLabel(d.combo, lang());
      if (label) { put('po-combo', { left: br.left, width: br.width, top: br.top + br.height * 0.4 }, label, 1100); if (d.play) { d.play('combo'); } }
    }, calm() ? 0 : 200);
  });
  doc.addEventListener('pushover:finish', function (e) {
    var board = doc.getElementById('board'), br = board.getBoundingClientRect();
    if (e.detail.result === 'win') { confetti(e.detail.rank === 'ace' || e.detail.rank === 'iron'); }
    var at = { left: br.left, width: br.width, top: br.top + br.height * 0.16, height: 0 };
    say(at, e.detail.result === 'win' ? 'win' : 'lose');
    if (e.detail.result === 'win') { reply(at, 'replyWin', run); }
  });
})(typeof window !== 'undefined' ? window : this);
