/* MonoMint · NO.20 썸 밀당 — 손맛 연출: 말풍선 대사 · 콤보 · 먼지·물보라·별 · 흔들림 · 성공 색종이.
   game.js가 보내는 pushover:* 이벤트만 듣는다. 규칙·판은 건드리지 않는다. 모션 줄이기면 글자만 남긴다. */
(function (root) {
  'use strict';

  /* [ko, en] */
  var LINES = {
    pick: [['나 불렀어? 눈치 챙길게(아님)', 'You called? I will behave (no)'], ['둘이 뭐 해? 나도!', 'What are you two doing? Me too!'], ['나 지금 방해 아니지?', 'I am not interrupting, right?'], ['같이 가~', 'Wait for meee']],
    push: [['어어? 밀지 마!', 'Hey, no pushing!'], ['아직 할 말 남았는데!', 'I was not done talking!'], ['알았어 갈게…', 'Fine, I am going…']],
    pull: [['왜 이리 끌어당겨~', 'Why are you pulling me~'], ['설마 나한테 관심 있어?', 'Wait, do you like me?'], ['엇, 거긴 안 돼!', 'No no, not there!']],
    swap: [['자리 바꾸기 있기 없기?', 'Is seat swapping even allowed?'], ['어? 내가 왜 여기?', 'Huh? Why am I here?'], ['순간이동!?', 'Teleport!?']],
    pond: [['어푸푸! 물 차가워!', 'Blub blub! So cold!'], ['어장에 내가 잡혔어!', 'I am the fish now!'], ['수영 못 한다고…!', 'I can’t swim…!']],
    wall: [['아야! 진짜 철벽이네', 'Ouch! A real iron wall'], ['별이 보여…', 'I see stars…'], ['도도하기는…', 'So snooty…']],
    friendly: [['야! 나야 나!', 'Hey! It is ME!'], ['친구끼리 이러기야?', 'Is this how you treat a friend?']],
    clash: [['아야, 앞 좀 봐!', 'Ow, watch it!'], ['머리 박았어', 'Bonked my head']],
    guard: [['내 썸은 내가 지켜!', 'I guard my own crush!']],
    turn: [['어디 보고 있는 거야?', 'Where am I looking?']],
    hurt: [['힝… 들켰다', 'Aww… busted'], ['눈치 좀 챙겨!', 'Read the room!']],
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
  function clear() { run += 1; Array.prototype.forEach.call(doc.querySelectorAll('.po-say, .po-combo, .po-burst, .po-confetti'), function (n) { n.remove(); }); }
  function say(rect, kind) {
    if (!LINES[kind]) { return; }
    Array.prototype.forEach.call(doc.querySelectorAll('.po-say'), function (n) { n.remove(); });
    put('po-say', rect, pick(LINES[kind], seq++, lang()), 1500);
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
  function shake(node) {
    if (calm() || !node.animate) { return; }
    node.animate([{ transform: 'none' }, { transform: 'translate(-6px,2px)' }, { transform: 'translate(5px,-2px)' }, { transform: 'translate(-3px,1px)' }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
  }
  function confetti() {
    if (calm()) { return; }
    var box = doc.createElement('div');
    box.className = 'po-confetti'; box.setAttribute('aria-hidden', 'true');
    var glyph = ['💗', '💕', '✨', '🌸'];
    for (var i = 0; i < 28; i++) {
      var p = doc.createElement('i');
      p.textContent = glyph[i % 4];
      p.style.left = ((i * 37) % 100) + '%';
      p.style.animationDelay = ((i % 7) * 0.08) + 's';
      box.appendChild(p);
    }
    doc.body.appendChild(box);
    later(box, 2200);
  }

  doc.addEventListener('pushover:start', clear);
  /* 결과 카드가 뜨면 색종이·말풍선이 글자와 버튼을 덮지 않게 걷는다 */
  doc.addEventListener('pushover:result', clear);
  doc.addEventListener('pushover:pick', function (e) { say(e.detail.cell.getBoundingClientRect(), 'pick'); });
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
      if (d.info.wall || d.info.pond || d.allyHurt) { shake(board); }
      if (kind) { say(at, kind); }
      var label = comboLabel(d.combo, lang());
      if (label) { put('po-combo', { left: br.left, width: br.width, top: br.top + br.height * 0.4 }, label, 1100); if (d.play) { d.play('combo'); } }
    }, calm() ? 0 : 200);
  });
  doc.addEventListener('pushover:finish', function (e) {
    var board = doc.getElementById('board'), br = board.getBoundingClientRect();
    if (e.detail.result === 'win') { confetti(); }
    say({ left: br.left, width: br.width, top: br.top + br.height * 0.16 }, e.detail.result === 'win' ? 'win' : 'lose');
  });
})(typeof window !== 'undefined' ? window : this);
