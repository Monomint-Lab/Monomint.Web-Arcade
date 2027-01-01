/* MonoMint · NO.20 썸 밀당 — 도감(눈치 없는 친구 12 · 엔딩 8)과 출석 달력. 그림은 chars.js 얼굴에 SVG 소품을 얹어 만든다(이미지 파일 없음).
   앞부분은 DOM 없는 규칙이라 node 테스트(pushover_extra.test.js)가 그대로 읽는다. 퍼즐 판·규칙은 건드리지 않는다. */
(function (root) {
  'use strict';

  var LOG_KEY = 'mm.kit.20-pushover', KEY = LOG_KEY + '.album';

  /* [id, 소품 SVG(100×100 얼굴 위에 덧그림), 이름 ko, en, 만나는 법 ko, en, 대사 ko, en] */
  var FRIENDS = [
    ['basic', '', '그냥 눈치 없는 친구', 'Plain nosy friend', '친구를 처음으로 내보내기', 'Send a friend away once', '“둘만 노는 거야? 나도 낄래!”', '“Just you two? Count me in!”'],
    ['pond', '<path d="M22 30a28 24 0 0 1 56 0z" fill="#8fd0ff" opacity=".75"/><path d="M62 10q14 2 10 18" fill="none" stroke="#2f6c9e" stroke-width="5" stroke-linecap="round"/>', '어푸 친구', 'Splashy friend', '친구를 어장에 빠뜨리기', 'Drop a friend in the pond', '“나 여기 어장이었어?!”', '“This was a fish pond?!”'],
    ['wall', '<path d="M28 22l18 14M46 22L28 36" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="74" cy="22" r="11" fill="#ffd76a"/><path d="M74 15v14M67 22h14" stroke="#5a1836" stroke-width="3"/>', '쿵 친구', 'Bonk friend', '친구를 철벽에 박기', 'Slam a friend into the wall', '“철벽이 진짜 벽이네…!”', '“Okay, that wall is real…!”'],
    ['swap', '<path d="M18 16h22l-6-7m6 7l-6 7M82 30H60l6-7m-6 7l6 7" fill="none" stroke="#c92a5c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>', '자리 뺏긴 친구', 'Seat-swapped friend', '친구와 자리 바꾸기', 'Swap places with a friend', '“어? 내 자리 어디 갔어?!”', '“Hey, where is my seat?!”'],
    ['friendly', '<path d="M24 6l8 14-6 1 10 15-20-18 7-1-9-9z" fill="#ffd76a" stroke="#5a1836" stroke-width="2"/>', '팀킬 친구', 'Friendly-fire friend', '친구 공격이 친구한테 맞게 하기', 'Make friends hit each other', '“야 나도 친구잖아!”', '“Hey, I am on your side!”'],
    ['clash', '<circle cx="66" cy="20" r="10" fill="#ff7a6b"/><circle cx="66" cy="17" r="4" fill="#fff" opacity=".7"/>', '박치기 친구', 'Headbutt friend', '친구를 다른 말에 부딪히기', 'Bump a friend into someone', '“혹 났어, 책임져!”', '“You owe me for this bump”'],
    ['combo', '<path d="M20 20l8-16 8 11 6-13 8 13 8-11 6 13 8-9-2 19H22z" fill="#ffd76a" stroke="#5a1836" stroke-width="2.4" stroke-linejoin="round"/>', '연속 당한 친구', 'Combo-struck friend', '2콤보 만들기', 'Make a 2x combo', '“또 나야? 또?!”', '“Me again? AGAIN?!”'],
    ['survive', '<path d="M16 34q34-16 68 0l-3 9q-31-13-62 0z" fill="#fff" stroke="#5a1836" stroke-width="2"/><circle cx="50" cy="31" r="5" fill="#e0396b"/>', '끈질긴 친구', 'Clingy friend', '기본 판 5턴 버티기', 'Hold out on a survival board', '“아직 안 갔어~”', '“Still here~”'],
    ['last', '<circle cx="76" cy="24" r="15" fill="#fff" stroke="#5a1836" stroke-width="3"/><path d="M76 15v10l7 4" fill="none" stroke="#c92a5c" stroke-width="3.4" stroke-linecap="round"/>', '막차 친구', 'Last-train friend', '마지막 턴에 성공하기', 'Win on the very last turn', '“막차 끊길 때까지 있을게”', '“I will stay till the last train”'],
    ['night', '<path d="M70 4a18 18 0 1 0 22 24 14 14 0 0 1-22-24z" fill="#ffd76a" stroke="#5a1836" stroke-width="2"/><text x="10" y="26" font-size="18" font-weight="900" fill="#5a1836">z</text>', '새벽 톡 친구', 'Midnight-text friend', '새벽(0~5시)에 성공하기', 'Win between midnight and 5 a.m.', '“자니…?”', '“u up…?”'],
    ['streak3', '<path d="M22 26q4-22 28-20t30 18l-58 8z" fill="#38b98f" stroke="#5a1836" stroke-width="2.4"/><path d="M20 30q-14 2-12 10 14 0 22-8z" fill="#2a8a6a"/>', '단골 친구', 'Regular friend', '3일 연속 출석', '3-day streak', '“오늘도 왔네? 나도!”', '“You came again? Me too!”'],
    ['streak7', '<path d="M50 2l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#ffd76a" stroke="#b07a10" stroke-width="2.4" stroke-linejoin="round"/>', '개근 친구', 'Perfect-attendance friend', '7일 연속 출석', '7-day streak', '“우리 이 정도면 가족이야”', '“We are basically family now”']
  ];
  /* [id, 그림 글자, 이름 ko, en, 조건 ko, en] */
  var ENDINGS = [
    ['ace', '👑', '눈치 만렙 연애 설계자', 'Mastermind of romance', '되돌리기 없이 성공', 'Win without undo'],
    ['retry', '⏪', '되감기 장인', 'Rewind artisan', '되돌리고 성공', 'Win after an undo'],
    ['slow', '🐢', '돌고 돌아 고백러', 'Scenic-route confessor', '턴을 넘겨 성공', 'Win in extra turns'],
    ['iron', '🛡️', '철벽 수비대장', 'Untouchable guard', '기본 판을 안 맞고 성공', 'Clear a board unhurt'],
    ['tough', '🩹', '맷집형 순정파', 'Bruised romantic', '맞고도 기본 판 성공!', 'Clear a board after a hit'],
    ['fall', '🐟', '어장 관리 당함', 'Caught in the pond', '우리 편이 어장에 빠지기', 'Fall in the pond'],
    ['hit', '🙈', '딱 걸린 썸', 'Busted mid-flirt', '친구한테 딱 걸리기', 'Get caught by a friend'],
    ['turns', '⌛', '고백 타이밍 놓침', 'Missed the moment', '턴을 다 쓰고 실패', 'Run out of turns']
  ];
  var TOTAL = FRIENDS.length + ENDINGS.length;

  /* 한 턴에 친구에게 일어난 일. walls = 철벽에 박힌 친구 id 목록(game.js wallDir) */
  function analyze(E, from, act, out, walls) {
    var mid = E.apply(from, act), moves = E.changes(from, act), after = out.state;
    var foe = function (id) { return !E.isAlly(id); };
    var x = { pond: 0, wall: (walls || []).filter(foe).length, clash: 0, friendly: 0, sent: 0, hits: 0, swap: act.a === 'swap' && foe(act.t) };
    var bumped = moves.filter(function (m) { return m.hurt; });
    moves.forEach(function (m) {
      if (!foe(m.id)) { return; }
      if (m.fell) { x.pond += 1; x.hits += 1; } else if (m.hurt) { x.hits += 1; }
    });
    if (bumped.length > 1) { x.clash = bumped.filter(function (m) { return foe(m.id); }).length; }
    E.ids(mid, false).forEach(function (id) {
      var b = after.units[id];
      if (!b || b.hp < mid.units[id].hp) { x.friendly += 1; x.hits += 1; }
    });
    x.sent = E.ids(from, false).filter(function (id) { return !after.units[id]; }).length;
    return x;
  }
  /* 콤보: 친구를 연속 턴에 때리면 쌓이고, 빈 턴이면 0 */
  function nextCombo(combo, x) { return x.hits ? (combo || 0) + x.hits : 0; }

  function friendsForTurn(x, combo) {
    var out = [];
    if (x.sent) { out.push('basic'); }
    if (x.pond) { out.push('pond'); }
    if (x.wall) { out.push('wall'); }
    if (x.swap) { out.push('swap'); }
    if (x.friendly) { out.push('friendly'); }
    if (x.clash) { out.push('clash'); }
    if (combo >= 2) { out.push('combo'); }
    return out;
  }
  /* f: { mode, result, cause, rank, turn, turns, hour(KST) } → 새로 볼 [친구…], 엔딩 id 또는 '' */
  function forFinish(f) {
    var friends = [], ending = '';
    var scored = f.mode === 'daily' || f.mode === 'past' || f.mode === 'base';
    if (f.result === 'win') {
      if (f.mode === 'base') { friends.push('survive'); }
      if (scored && f.turns > 1 && f.turn >= f.turns && f.mode !== 'base') { friends.push('last'); }
      if (scored && f.hour >= 0 && f.hour < 5) { friends.push('night'); }
      if (scored) { ending = f.rank; }
    } else if (scored) { ending = f.cause; }
    return { friends: friends, ending: ENDINGS.some(function (e) { return e[0] === ending; }) ? ending : '' };
  }
  function friendsForStreak(n) { return n >= 7 ? ['streak3', 'streak7'] : n >= 3 ? ['streak3'] : []; }
  /* 결과 카드의 「다음에 만날 친구」: 아직 못 만난 친구 중 지금 노려 보기 쉬운 순서. 다 모았으면 '' */
  var NEXT_ORDER = ['wall', 'pond', 'swap', 'friendly', 'clash', 'combo', 'survive', 'last', 'streak3', 'streak7', 'night', 'basic'];
  function nextTarget(got) { return NEXT_ORDER.filter(function (id) { return !got[id]; })[0] || ''; }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function shiftKey(key, days) {
    var p = key.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + days));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* 한 달 달력: 앞 빈칸은 null, 날마다 { d, key, done, today, future }. month = 1~12, 일요일 시작 */
  function monthGrid(year, month, done, today) {
    var out = [], first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(), len = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (var i = 0; i < first; i++) { out.push(null); }
    for (var d = 1; d <= len; d++) {
      var k = year + '-' + pad(month) + '-' + pad(d);
      out.push({ d: d, key: k, done: !!done[k], today: k === today, future: k > today });
    }
    return out;
  }
  function week(done, today) {
    var out = [];
    for (var i = -6; i <= 0; i++) { var k = shiftKey(today, i); out.push({ key: k, done: !!done[k], today: i === 0 }); }
    return out;
  }

  /* ---------- 저장 ---------- */
  function read(key) { try { return JSON.parse(root.localStorage.getItem(key)) || {}; } catch (e) { return {}; } }
  var mem = null;
  function book() {
    if (!mem) { var raw = read(KEY); mem = { f: raw.f || {}, e: raw.e || {} }; }
    return mem;
  }
  /* 새로 모은 것만 돌려준다 */
  function collect(kind, ids) {
    var b = book(), fresh = ids.filter(function (id) { return id && !b[kind][id]; });
    fresh.forEach(function (id) { b[kind][id] = 1; });
    if (fresh.length) { try { root.localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) { /* 저장 못 해도 계속 */ } }
    return fresh;
  }
  function count() {
    var b = book();
    return FRIENDS.filter(function (f) { return b.f[f[0]]; }).length + ENDINGS.filter(function (e) { return b.e[e[0]]; }).length;
  }

  var api = {
    FRIENDS: FRIENDS, ENDINGS: ENDINGS, TOTAL: TOTAL, analyze: analyze, nextCombo: nextCombo, friendsForTurn: friendsForTurn,
    forFinish: forFinish, friendsForStreak: friendsForStreak, nextTarget: nextTarget, monthGrid: monthGrid, week: week, shiftKey: shiftKey, count: count
  };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.PushAlbum = api;

  /* ---------- 화면 ---------- */

  var doc = root.document, Kit = root.MMKit, Chars = root.PushChars;
  var TEXT = {
    ko: { album: '도감', cal: '출석', friends: '친구', endings: '엔딩', title: '나의 썸 기록', close: '닫기', locked: '아직 몰라', found: '도감에 새로 담겼다!', more: '외 {n}', target: '다음에 만날 친구 ???',
      streak: '연속', best: '최고', total: '이번 달', day: '일', next: '{n}일만 더 오면 「{f}」 등장', all: '출석 친구를 다 만났다! ㅋ', prev: '이전 달', nextM: '다음 달',
      week: '이번 주 출석 · 달력 보기', sun: '일,월,화,수,목,금,토', done: '성공', ym: '{y}년 {m}월' },
    en: { album: 'Album', cal: 'Streak', friends: 'Friends', endings: 'Endings', title: 'My crush log', close: 'Close', locked: 'Not met yet', found: 'New in your album!', more: '+{n}', target: 'Next friend to meet: ???',
      streak: 'Streak', best: 'Best', total: 'This month', day: 'd', next: '{n} more days to meet “{f}”', all: "You've met every streak friend!", prev: 'Previous month', nextM: 'Next month',
      week: 'This week · open calendar', sun: 'Su,Mo,Tu,We,Th,Fr,Sa', done: 'cleared', ym: '{m}/{y}' }
  };
  function en() { return !!(root.MonoMintI18n && root.MonoMintI18n.lang === 'en'); }
  function w(k, v) { return (en() ? TEXT.en : TEXT.ko)[k].replace(/\{(\w+)\}/g, function (m, n) { return v && v[n] != null ? v[n] : m; }); }
  function $(id) { return doc.getElementById(id); }

  var END_ICON = { ace: 'crown', retry: 'rewind', slow: 'turtle', iron: 'guard', tough: 'bandaid', fall: 'fish', hit: 'shy', turns: 'hourglass' };
  function face(id) {
    var f = FRIENDS.filter(function (x) { return x[0] === id; })[0];
    return Chars.svg('bug').replace('</svg>', (f ? f[1] : '') + '</svg>');
  }
  api.face = face;

  function logData() { var d = read(LOG_KEY); return { daily: d.daily || {}, best: d.bestStreak || 0 }; }
  function today() { return Kit.dayKeyKST(Date.now()); }
  function streak() { return Kit.log('20-pushover', { tz: 'KST' }).streak(Date.now()); }
  api.streak = streak;

  var tab = 'friends', ym = null, dlg, bar, weekBtn, fresh = [], told = false, where = '';

  /* 판 중에는 팝업을 띄우지 않고 모아 뒀다가, 결과 카드·실패 버튼 밑에 한 번에 보여 준다 */
  function add(kind, ids) {
    collect(kind, ids).forEach(function (id) { fresh.push({ kind: kind, id: id }); });
    renderBar();
  }
  function def(n) { return (n.kind === 'f' ? FRIENDS : ENDINGS).filter(function (x) { return x[0] === n.id; })[0]; }
  function dropNews() { Array.prototype.forEach.call(doc.querySelectorAll('.po-news, .po-next-friend'), function (n) { n.remove(); }); }
  function news() {
    dropNews();
    if (!where) { return; }
    var box = $(where), before = where === 'result' ? $('nextBtn') : null;
    if (!box) { return; }
    if (fresh.length) {
      told = true;
      var names = fresh.map(function (n) { return def(n)[en() ? 3 : 2]; });
      var p = doc.createElement('p');
      p.className = 'po-news'; p.setAttribute('role', 'status');
      p.innerHTML = '<b></b><span></span>';
      p.firstChild.innerHTML = Chars.icon('book', 'po-ic--sm') + '<span>' + w('found') + '</span>';
      p.lastChild.textContent = names.slice(0, 2).join(' · ') + (names.length > 2 ? ' ' + w('more', { n: names.length - 2 }) : '');
      box.insertBefore(p, before);
    }
    var next = where === 'result' ? nextTarget(book().f) : '';
    if (next) {
      var how = FRIENDS.filter(function (f) { return f[0] === next; })[0][en() ? 5 : 4];
      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'po-next-friend'; b.setAttribute('aria-haspopup', 'dialog');
      b.innerHTML = face(next) + '<span><b></b><small></small></span>';
      b.querySelector('b').textContent = w('target');
      b.querySelector('small').textContent = how;
      b.addEventListener('click', function () { open('friends'); });
      box.insertBefore(b, before);
    }
  }

  function renderBar() {
    if (!bar) { return; }
    $('albumOpen').innerHTML = Chars.icon('book') + '<span>' + w('album') + ' ' + count() + '/' + TOTAL + '</span>';
    var n = streak();
    $('calOpen').innerHTML = Chars.icon('cal') + '<span>' + w('cal') + ' ' + n + (en() ? 'd' : '일') + '</span>' + (n >= 2 ? Chars.icon('flame', 'po-ic--flame') : '');
    var done = logData().daily;
    weekBtn.innerHTML = week(done, today()).map(function (d) {
      return '<i class="' + (d.done ? 'on' : '') + (d.today ? ' today' : '') + '">' + (d.done ? Chars.icon('heart', 'po-ic--wk') : +d.key.slice(8)) + '</i>';
    }).join('');
    weekBtn.setAttribute('aria-label', w('week'));
  }

  function cards(kind) {
    var b = book(), list = kind === 'f' ? FRIENDS : ENDINGS;
    return '<ul class="po-cards po-cards--' + kind + '">' + list.map(function (x) {
      var got = !!b[kind][x[0]], l = en() ? 1 : 0;
      var pic = kind === 'f' ? face(x[0]) : '<span class="po-emoji" aria-hidden="true">' + Chars.icon(got ? END_ICON[x[0]] : 'lock', 'po-endic') + '</span>';
      var name = got ? x[2 + l] : w('locked');
      var sub = kind === 'f' ? (got ? x[6 + l] : x[4 + l]) : x[4 + l];
      return '<li class="po-card' + (got ? ' got' : '') + '">' + pic + '<b>' + name + '</b><small>' + sub + '</small></li>';
    }).join('') + '</ul>';
  }
  function calendar() {
    var t = today(), data = logData(), y = ym[0], m = ym[1];
    var grid = monthGrid(y, m, data.daily, t), n = streak();
    var monthN = grid.filter(function (d) { return d && d.done; }).length;
    var nextAt = n < 3 ? 3 : n < 7 ? 7 : 0;
    var goal = nextAt ? w('next', { n: nextAt - n, f: FRIENDS.filter(function (f) { return f[0] === 'streak' + nextAt; })[0][en() ? 3 : 2] }) : w('all');
    return '<div class="po-stats"><p><small>' + w('streak') + '</small><b>' + n + w('day') + '</b></p><p><small>' + w('best') + '</small><b>' + Math.max(data.best, n) + w('day') + '</b></p><p><small>' + w('total') + '</small><b>' + monthN + w('day') + '</b></p></div>' +
      '<div class="po-month"><button type="button" data-month="-1" aria-label="' + w('prev') + '">‹</button><strong>' + w('ym', { y: y, m: m }) + '</strong><button type="button" data-month="1" aria-label="' + w('nextM') + '">›</button></div>' +
      '<div class="po-cal">' + w('sun').split(',').map(function (s) { return '<em>' + s + '</em>'; }).join('') + grid.map(function (d) {
        if (!d) { return '<span></span>'; }
        return '<span class="d' + (d.done ? ' on' : '') + (d.today ? ' today' : '') + (d.future ? ' future' : '') + '"' + (d.done ? ' role="img" aria-label="' + d.d + ' ' + w('done') + '"' : '') + '>' + d.d + (d.done ? '<i aria-hidden="true">♥</i>' : '') + '</span>';
      }).join('') + '</div><p class="po-goal">' + goal + '</p>';
  }
  function renderDialog() {
    $('albumTitle').textContent = w('title') + ' ' + count() + '/' + TOTAL;
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-tab]'), function (b) {
      var k = b.getAttribute('data-tab');
      b.textContent = w(k === 'cal' ? 'cal' : k);
      b.setAttribute('aria-pressed', k === tab ? 'true' : 'false');
    });
    $('albumBody').innerHTML = tab === 'cal' ? calendar() : cards(tab === 'friends' ? 'f' : 'e');
    $('albumClose').textContent = w('close');
  }
  function open(which) {
    var p = today().split('-');
    tab = which; ym = [+p[0], +p[1]];
    add('f', friendsForStreak(streak()));
    renderDialog();
    doc.dispatchEvent(new root.CustomEvent('pushover:pause'));
    dlg.showModal();
  }
  api.open = open;

  function build() {
    var main = doc.querySelector('.main');
    if (!main) { return; }
    bar = doc.createElement('div');
    bar.className = 'po-meta';
    bar.innerHTML = '<div class="po-meta-row"><button type="button" id="albumOpen" aria-haspopup="dialog"></button><button type="button" id="calOpen" aria-haspopup="dialog"></button></div><button type="button" class="po-week" id="weekOpen" aria-haspopup="dialog"></button>';
    main.appendChild(bar);
    weekBtn = $('weekOpen');
    dlg = doc.createElement('dialog');
    dlg.className = 'help po-album'; dlg.id = 'albumDlg'; dlg.setAttribute('aria-labelledby', 'albumTitle');
    dlg.innerHTML = '<h2 id="albumTitle"></h2><div class="po-tabs"><button type="button" data-tab="friends"></button><button type="button" data-tab="endings"></button><button type="button" data-tab="cal"></button></div><div id="albumBody"></div><form method="dialog"><button class="mm-btn" type="submit" id="albumClose"></button></form>';
    doc.body.appendChild(dlg);
    $('albumOpen').addEventListener('click', function () { open('friends'); });
    $('calOpen').addEventListener('click', function () { open('cal'); });
    weekBtn.addEventListener('click', function () { open('cal'); });
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) { dlg.close(); return; }
      var t = e.target.closest('[data-tab]'), mv = e.target.closest('[data-month]');
      if (t) { tab = t.getAttribute('data-tab'); renderDialog(); }
      if (mv) {
        var d = new Date(Date.UTC(ym[0], ym[1] - 1 + Number(mv.getAttribute('data-month')), 1));
        ym = [d.getUTCFullYear(), d.getUTCMonth() + 1];
        renderDialog();
        dlg.querySelector('[data-month="' + mv.getAttribute('data-month') + '"]').focus();
      }
    });
    dlg.addEventListener('close', function () { doc.dispatchEvent(new root.CustomEvent('pushover:resume')); });
    renderBar();
  }

  doc.addEventListener('pushover:turn', function (e) { add('f', friendsForTurn(e.detail.info, e.detail.combo)); });
  doc.addEventListener('pushover:finish', function (e) {
    var d = e.detail, got = forFinish(d);
    add('f', got.friends.concat(friendsForStreak(streak())));
    if (got.ending) { add('e', [got.ending]); }
    if (d.result === 'lose') { where = 'lose'; news(); }
  });
  doc.addEventListener('pushover:start', function () {
    if (told) { fresh = []; told = false; }
    where = ''; dropNews(); renderBar();
  });
  doc.addEventListener('pushover:result', function () { where = 'result'; news(); renderBar(); });
  doc.addEventListener('monomint:langchange', function () { renderBar(); news(); if (dlg && dlg.open) { renderDialog(); } });
  build();
})(typeof window !== 'undefined' ? window : this);
