/* MonoMint · NO.16 숲속 카드 앨범 — cards, art and pack rules (v1.0.0)
   Pure data + pure functions: the page (game.js) and the node test
   (tools/monomint/tests/cards_sim.test.js) load this same file.

   - 36 original chibi characters for collection 1 「숲속 친구들」, every one
     drawn here as inline SVG from simple parts (no image files).
   - Pack odds, duplicate sale prices and the "new card guarantee" are the
     numbers printed on the page and in guide.html — change them together. */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';

  /* ---------- rarity ---------- */
  var RARITIES = [
    { id: 'common',  ko: '일반',   en: 'Common',  sell: 10,   rate: 86 },
    { id: 'shiny',   ko: '반짝',   en: 'Shiny',   sell: 30,   rate: 10 },
    { id: 'rare',    ko: '희귀',   en: 'Rare',    sell: 80,   rate: 3 },
    { id: 'hero',    ko: '영웅',   en: 'Hero',    sell: 200,  rate: 0.8 },
    { id: 'legend',  ko: '전설',   en: 'Legend',  sell: 600,  rate: 0.17 },
    { id: 'rainbow', ko: '무지개', en: 'Rainbow', sell: 2000, rate: 0.03 }
  ];
  var R_INDEX = {};
  RARITIES.forEach(function (r, i) { R_INDEX[r.id] = i; });

  var PACK_PRICE = 100;
  var PACK_SIZE = 5;
  var START_COINS = 200;          // first visit gift: two packs right away
  var GUARANTEE_EVERY = 10;       // 10th pack in a row without a new card → 1 new card
  var COMPLETE_BONUS = 500;
  /* mini game reward by hits out of 5 (plan: 실패 5 · 보통 10 · 잘함 15 · 아주 잘함 20 · 완벽 25) */
  var MINI_REWARD = [5, 5, 10, 15, 20, 25];
  var MINI_GRADE = ['fail', 'fail', 'ok', 'good', 'great', 'perfect'];

  /* ---------- palette (sage · sand · pastel) ---------- */
  var INK = '#3a2f2a';
  var BLUSH = '#f4a7a0';

  /* ---------- the 36 cards ----------
     sp: species shape · c: main colour · c2: belly/muzzle · c3: accent
     acc: accessory · bg: two background colours                           */
  var CARDS = [
    // 일반 14
    { no: 1,  r: 'common', sp: 'squirrel', c: '#c98a5a', c2: '#f6e3cc', c3: '#8a5a36', acc: 'acorn',   bg: ['#eef3df', '#d7e6c3'], ko: '도토리 다람쥐', en: 'Acorn Squirrel', dko: '볼 가득 도토리를 숨겨 둬요', den: 'Keeps acorns in both cheeks' },
    { no: 2,  r: 'common', sp: 'rabbit',   c: '#f3ead9', c2: '#fbf6ee', c3: '#f2b8b0', acc: 'leafhat', bg: ['#eef3df', '#d5e8c9'], ko: '새싹 토끼', en: 'Sprout Bunny', dko: '머리 위 새싹이 자라는 중', den: 'A sprout grows on its head' },
    { no: 3,  r: 'common', sp: 'bear',     c: '#a8754f', c2: '#e9cfae', c3: '#e07a5f', acc: 'scarf',   bg: ['#f3ecdc', '#e2d3b5'], ko: '꼬마 곰', en: 'Little Bear', dko: '목도리를 매면 용감해져요', den: 'Brave once the scarf is on' },
    { no: 4,  r: 'common', sp: 'hedgehog', c: '#efd9bd', c2: '#fbefdf', c3: '#8c6a4f', acc: 'berry',   bg: ['#f4eee0', '#e5dcc4'], ko: '동글 고슴도치', en: 'Round Hedgehog', dko: '가시는 사실 말랑해요', den: 'The spikes are secretly soft' },
    { no: 5,  r: 'common', sp: 'frog',     c: '#8fc46f', c2: '#e6f2c9', c3: '#5f9a4a', acc: 'none',    bg: ['#e6f1e0', '#c9e2c0'], ko: '이끼 개구리', en: 'Moss Frog', dko: '비 오는 날이 제일 좋아', den: 'Loves a rainy day' },
    { no: 6,  r: 'common', sp: 'snail',    c: '#f2e2c4', c2: '#fbf3e3', c3: '#d79a6a', acc: 'none',    bg: ['#eef3df', '#d9e7c6'], ko: '느림보 달팽이', en: 'Slowpoke Snail', dko: '천천히 가도 꼭 도착해요', den: 'Slow, but always arrives' },
    { no: 7,  r: 'common', sp: 'ladybug',  c: '#f3e6d3', c2: '#fbf4ea', c3: '#e2574c', acc: 'none',    bg: ['#f2efe0', '#dfe8c8'], ko: '점박이 무당벌레', en: 'Dotty Ladybug', dko: '점이 일곱 개, 행운도 일곱 개', den: 'Seven dots, seven lucks' },
    { no: 8,  r: 'common', sp: 'mouse',    c: '#c9c2bb', c2: '#f3ede6', c3: '#f2b8b0', acc: 'flower',  bg: ['#f1ede4', '#e0dbcd'], ko: '들꽃 생쥐', en: 'Wildflower Mouse', dko: '꽃 한 송이면 하루가 행복', den: 'One flower makes its day' },
    { no: 9,  r: 'common', sp: 'duck',     c: '#ffe08a', c2: '#fff3c4', c3: '#f2a33a', acc: 'none',    bg: ['#eef4e4', '#d3e7d9'], ko: '아기 오리', en: 'Duckling', dko: '웅덩이만 보면 첨벙', den: 'Splashes in every puddle' },
    { no: 10, r: 'common', sp: 'acorn',    c: '#d9a066', c2: '#f3d6ae', c3: '#8a5a36', acc: 'none',    bg: ['#f3ecdc', '#e3d6b8'], ko: '도토리 꼬마', en: 'Acorn Kid', dko: '모자는 절대 안 벗어요', den: 'Never takes off its cap' },
    { no: 11, r: 'common', sp: 'mushroom', c: '#fbefe0', c2: '#fff8ef', c3: '#e2675a', acc: 'none',    bg: ['#eef3df', '#d6e5c4'], ko: '버섯 꼬마', en: 'Mushroom Kid', dko: '비 온 다음 날 쏙 나와요', den: 'Pops up after the rain' },
    { no: 12, r: 'common', sp: 'bee',      c: '#ffd55c', c2: '#fff0b8', c3: '#4a3b33', acc: 'none',    bg: ['#f4f1dc', '#e6e8c2'], ko: '꿀벌 붕붕', en: 'Buzzy Bee', dko: '꽃마다 인사하느라 바빠요', den: 'Busy saying hi to every flower' },
    { no: 13, r: 'common', sp: 'mole',     c: '#7d6a63', c2: '#c9b8ad', c3: '#f2a0a8', acc: 'flower',  bg: ['#efe8da', '#ddd0b8'], ko: '꼬마 두더지', en: 'Little Mole', dko: '땅속에서 꽃을 키워요', den: 'Grows flowers underground' },
    { no: 14, r: 'common', sp: 'sparrow',  c: '#b98c66', c2: '#f3e3cf', c3: '#7a5a42', acc: 'none',    bg: ['#eef2e2', '#d8e4cc'], ko: '아기 참새', en: 'Baby Sparrow', dko: '아침마다 노래 연습', den: 'Practises a song every morning' },
    // 반짝 10
    { no: 15, r: 'shiny', sp: 'deer',      c: '#d6a274', c2: '#f6e6d2', c3: '#fff7ec', acc: 'none',    bg: ['#eaf3ea', '#cfe5d3'], ko: '꽃사슴', en: 'Spotted Fawn', dko: '등의 점은 별자리 모양', den: 'Its spots form a constellation' },
    { no: 16, r: 'shiny', sp: 'fox',       c: '#f0a066', c2: '#fff4e6', c3: '#5b4a42', acc: 'none',    bg: ['#f4eedf', '#ead8bd'], ko: '아기 여우', en: 'Fox Kit', dko: '꼬리가 몸보다 커요', den: 'Its tail is bigger than it is' },
    { no: 17, r: 'shiny', sp: 'raccoon',   c: '#a9a39c', c2: '#efe9e1', c3: '#5c534d', acc: 'none',    bg: ['#eceee3', '#d6dccb'], ko: '장난꾸러기 너구리', en: 'Cheeky Raccoon', dko: '눈가 무늬는 타고난 가면', den: 'Born with a little mask' },
    { no: 18, r: 'shiny', sp: 'otter',     c: '#9c7a5e', c2: '#eadbc8', c3: '#7fc3d8', acc: 'shell',   bg: ['#e4f1ef', '#c6e3e0'], ko: '개울 수달', en: 'Brook Otter', dko: '제일 예쁜 조개를 아껴요', den: 'Treasures its prettiest shell' },
    { no: 19, r: 'shiny', sp: 'butterfly', c: '#fbe9f0', c2: '#fff7fa', c3: '#b9a2e8', acc: 'none',    bg: ['#f1eef6', '#e0d9ee'], ko: '라일락 나비', en: 'Lilac Butterfly', dko: '날개에서 꽃향기가 나요', den: 'Its wings smell of flowers' },
    { no: 20, r: 'shiny', sp: 'firefly',   c: '#5d6b7a', c2: '#cfd8e1', c3: '#fff27a', acc: 'none',    bg: ['#2f3d48', '#4b5d5a'], ko: '반딧불이', en: 'Firefly', dko: '밤길을 살짝 밝혀 줘요', den: 'Lights the path at night' },
    { no: 21, r: 'shiny', sp: 'owl',       c: '#b08c6e', c2: '#f1e2cf', c3: '#f2b33a', acc: 'glasses', bg: ['#efeadb', '#dcd2b9'], ko: '책벌레 부엉이', en: 'Bookworm Owl', dko: '안경을 쓰면 박사님', den: 'A professor with glasses on' },
    { no: 22, r: 'shiny', sp: 'rabbit',    c: '#cfeedd', c2: '#f2fbf6', c3: '#f2b8b0', acc: 'clover',  bg: ['#e7f4e9', '#c8e6cf'], ko: '네잎 토끼', en: 'Clover Bunny', dko: '네잎클로버를 찾았어요', den: 'Found a four-leaf clover' },
    { no: 23, r: 'shiny', sp: 'bear',      c: '#f1b7b9', c2: '#fbe3e1', c3: '#d94f5c', acc: 'berry',   bg: ['#f7ece9', '#f0d6d3'], ko: '산딸기 곰', en: 'Berry Bear', dko: '산딸기잼을 제일 잘 만들어요', den: 'Makes the best berry jam' },
    { no: 24, r: 'shiny', sp: 'frog',      c: '#9ed4e6', c2: '#e3f4f8', c3: '#5ea9c4', acc: 'dew',     bg: ['#e3f1f3', '#c5e2e8'], ko: '이슬 개구리', en: 'Dewdrop Frog', dko: '이슬 한 방울을 보물처럼', den: 'Holds a dewdrop like treasure' },
    // 희귀 6
    { no: 25, r: 'rare', sp: 'owl',        c: '#5d6a9c', c2: '#dfe3f3', c3: '#ffe27a', acc: 'moon',    bg: ['#2e3657', '#55608f'], ko: '달빛 부엉이', en: 'Moonlight Owl', dko: '달님과 밤새 이야기해요', den: 'Chats with the moon all night' },
    { no: 26, r: 'rare', sp: 'fox',        c: '#e2704f', c2: '#fff1e4', c3: '#5b4a42', acc: 'maple',   bg: ['#f6e6d4', '#efcfae'], ko: '단풍 여우', en: 'Maple Fox', dko: '가을을 데려오는 여우', den: 'The fox who brings autumn' },
    { no: 27, r: 'rare', sp: 'deer',       c: '#e8c7a2', c2: '#fbf1e4', c3: '#fff7ec', acc: 'flowercrown', bg: ['#f3ecf2', '#e2d6e6'], ko: '꽃관 사슴', en: 'Flower-Crown Deer', dko: '봄꽃으로 왕관을 엮어요', den: 'Weaves crowns from spring flowers' },
    { no: 28, r: 'rare', sp: 'raccoon',    c: '#8f8a86', c2: '#ece6de', c3: '#4f4844', acc: 'lantern', bg: ['#33403d', '#56665c'], ko: '등불 너구리', en: 'Lantern Raccoon', dko: '길 잃은 친구를 찾아 줘요', den: 'Finds friends who got lost' },
    { no: 29, r: 'rare', sp: 'squirrel',   c: '#b8785a', c2: '#f4e0cc', c3: '#7c9a6a', acc: 'letter',  bg: ['#eef0e2', '#d8dfc4'], ko: '우체부 다람쥐', en: 'Postman Squirrel', dko: '숲속 편지는 내가 배달', den: 'Delivers every forest letter' },
    { no: 30, r: 'rare', sp: 'sheep',      c: '#ffffff', c2: '#f3e9de', c3: '#7d6a63', acc: 'bell',    bg: ['#e6eef6', '#cddcec'], ko: '구름 양', en: 'Cloud Sheep', dko: '털이 구름처럼 폭신해요', den: 'Wool as soft as a cloud' },
    // 영웅 3
    { no: 31, r: 'hero', sp: 'bear',       c: '#7d5a40', c2: '#e1c6a3', c3: '#5f8f4e', acc: 'cape',    bg: ['#dfe9d3', '#a9c79a'], ko: '숲지기 곰', en: 'Forest Keeper Bear', dko: '숲을 지키는 든든한 대장', den: 'The trusty keeper of the woods' },
    { no: 32, r: 'hero', sp: 'deer',       c: '#f4f1ff', c2: '#ffffff', c3: '#c9b8ff', acc: 'stars',   bg: ['#353a6b', '#6b6fb0'], ko: '별빛 사슴', en: 'Starlight Deer', dko: '뿔 끝에서 별이 반짝여요', den: 'Stars twinkle on its antlers' },
    { no: 33, r: 'hero', sp: 'fairy',      c: '#ffe7ef', c2: '#fff8fb', c3: '#9fd8c4', acc: 'wand',    bg: ['#f4e6f0', '#d9eee6'], ko: '꽃바람 요정', en: 'Petal Breeze Fairy', dko: '바람에 꽃잎을 실어 보내요', den: 'Sends petals on the breeze' },
    // 전설 2
    { no: 34, r: 'legend', sp: 'spirit',   c: '#9cc58a', c2: '#e8f3dc', c3: '#7a5a3c', acc: 'none',    bg: ['#24412f', '#5f8f5a'], ko: '고목 정령', en: 'Old Tree Spirit', dko: '천 년 동안 숲을 지켜 왔어요', den: 'Has watched the woods for a thousand years' },
    { no: 35, r: 'legend', sp: 'squirrel', c: '#f2c14e', c2: '#fff2c7', c3: '#c48a1c', acc: 'crown',   bg: ['#4a3a1c', '#a07a2a'], ko: '황금 도토리 다람쥐', en: 'Golden Acorn Squirrel', dko: '황금 도토리의 주인', den: 'Keeper of the golden acorn' },
    // 무지개 1
    { no: 36, r: 'rainbow', sp: 'fox',     c: '#fff6fb', c2: '#ffffff', c3: '#8a7bd8', acc: 'star',    bg: ['#2b2f5c', '#7b5aa8'], ko: '무지개 여우', en: 'Rainbow Fox', dko: '꼬리 끝에 무지개가 걸려요', den: 'A rainbow hangs from its tail' }
  ];
  CARDS.forEach(function (c) { c.id = 'f' + (c.no < 10 ? '0' : '') + c.no; });
  var BY_ID = {};
  CARDS.forEach(function (c) { BY_ID[c.id] = c; });

  var COLLECTION = { id: 1, ko: '숲속 친구들', en: 'Forest Friends', size: CARDS.length };

  /* ---------- random ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function rollRarity(rnd) {
    var x = rnd() * 100, acc = 0;
    for (var i = 0; i < RARITIES.length; i++) {
      acc += RARITIES[i].rate;
      if (x < acc) return RARITIES[i].id;
    }
    return RARITIES[0].id;
  }

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  /* ---------- state ---------- */
  function newState() {
    return { v: 1, coins: START_COINS, owned: {}, packs: 0, sinceNew: 0, plays: 0,
             sold: 0, done: false, doneAt: null, seen: {} };
  }

  function sanitize(raw) {
    var s = newState();
    if (!raw || typeof raw !== 'object') return s;
    var n = function (v) { v = Number(v); return isFinite(v) && v > 0 ? Math.floor(v) : 0; };
    s.coins = raw.coins === undefined ? START_COINS : n(raw.coins);
    s.packs = n(raw.packs); s.sinceNew = Math.min(GUARANTEE_EVERY - 1, n(raw.sinceNew));
    s.plays = n(raw.plays); s.sold = n(raw.sold);
    s.done = !!raw.done; s.doneAt = typeof raw.doneAt === 'string' ? raw.doneAt.slice(0, 10) : null;
    if (raw.owned && typeof raw.owned === 'object') {
      for (var k in raw.owned) { if (BY_ID[k] && n(raw.owned[k]) > 0) s.owned[k] = Math.min(999, n(raw.owned[k])); }
    }
    if (raw.seen && typeof raw.seen === 'object') {
      for (var j in raw.seen) { if (BY_ID[j] && raw.seen[j]) s.seen[j] = 1; }
    }
    return s;
  }

  function ownedCount(s) { var n = 0; for (var k in s.owned) { if (s.owned[k] > 0) n++; } return n; }
  function dupes(s, id) { return Math.max(0, (s.owned[id] || 0) - 1); }
  function packsToGuarantee(s) { return GUARANTEE_EVERY - s.sinceNew; }

  /* Open one pack. Returns {cards:[{id,isNew,guaranteed}], guaranteed, completed}
     or null when there are not enough coins. Mutates s. */
  function openPack(s, rnd) {
    rnd = rnd || Math.random;
    if (s.coins < PACK_PRICE) return null;
    s.coins -= PACK_PRICE;
    var ids = [];
    for (var i = 0; i < PACK_SIZE; i++) {
      var r = rollRarity(rnd);
      var pool = CARDS.filter(function (c) { return c.r === r; });
      ids.push(pick(pool, rnd).id);
    }
    var missing = CARDS.filter(function (c) { return !s.owned[c.id]; });
    var anyNew = ids.some(function (id) { return !s.owned[id]; });
    var guaranteed = false;
    if (!anyNew && missing.length && s.sinceNew >= GUARANTEE_EVERY - 1) {
      ids[PACK_SIZE - 1] = pick(missing, rnd).id;
      guaranteed = true;
    }
    var out = [], gotNew = false;
    ids.forEach(function (id, idx) {
      var isNew = !s.owned[id];
      if (isNew) gotNew = true;
      s.owned[id] = Math.min(999, (s.owned[id] || 0) + 1);
      out.push({ id: id, isNew: isNew, guaranteed: guaranteed && idx === PACK_SIZE - 1 });
    });
    s.packs += 1;
    s.sinceNew = gotNew ? 0 : Math.min(GUARANTEE_EVERY - 1, s.sinceNew + 1);
    var completed = false;
    if (!s.done && ownedCount(s) === CARDS.length) {
      s.done = true; completed = true; s.coins += COMPLETE_BONUS;
    }
    return { cards: out, guaranteed: guaranteed, completed: completed };
  }

  function sellPrice(id) { return RARITIES[R_INDEX[BY_ID[id].r]].sell; }

  /* Sell one duplicate (never the last copy). Returns coins gained or 0. */
  function sellOne(s, id) {
    if (!BY_ID[id] || dupes(s, id) < 1) return 0;
    s.owned[id] -= 1;
    var p = sellPrice(id);
    s.coins += p; s.sold += 1;
    return p;
  }

  /* Sell every duplicate up to and including 영웅. 전설·무지개 are sold one by
     one with a confirm, so a mis-tap can never lose them. */
  function bulkPreview(s) {
    var coins = 0, cards = 0;
    CARDS.forEach(function (c) {
      if (R_INDEX[c.r] > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      coins += d * sellPrice(c.id); cards += d;
    });
    return { coins: coins, cards: cards };
  }
  function sellAllDupes(s) {
    var got = bulkPreview(s);
    CARDS.forEach(function (c) {
      if (R_INDEX[c.r] > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      if (d > 0) { s.owned[c.id] -= d; s.sold += d; }
    });
    s.coins += got.coins;
    return got;
  }

  function miniReward(hits) {
    hits = Math.max(0, Math.min(5, Math.floor(hits) || 0));
    return { coins: MINI_REWARD[hits], grade: MINI_GRADE[hits] };
  }

  /* ======================= art ======================= */
  function h(n) { return Math.round(n * 10) / 10; }

  function eyes(x1, x2, y, big) {
    var rx = big ? 5.6 : 4.4, ry = big ? 6.4 : 5.4, s = '';
    [x1, x2].forEach(function (x) {
      s += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + INK + '"/>' +
           '<circle cx="' + h(x - rx * 0.32) + '" cy="' + h(y - ry * 0.38) + '" r="' + h(rx * 0.42) + '" fill="#fff"/>' +
           '<circle cx="' + h(x + rx * 0.35) + '" cy="' + h(y + ry * 0.3) + '" r="' + h(rx * 0.2) + '" fill="#fff" opacity=".8"/>';
    });
    return s;
  }
  function cheeks(y, op) {
    return '<ellipse cx="40" cy="' + y + '" rx="6.5" ry="4" fill="' + BLUSH + '" opacity="' + (op || 0.6) + '"/>' +
           '<ellipse cx="80" cy="' + y + '" rx="6.5" ry="4" fill="' + BLUSH + '" opacity="' + (op || 0.6) + '"/>';
  }
  function mouth(y, kind) {
    if (kind === 'beak') return '<path d="M55 ' + y + ' Q60 ' + (y - 3) + ' 65 ' + y + ' Q60 ' + (y + 6) + ' 55 ' + y + 'Z" fill="#f2a33a" stroke="#d9872a" stroke-width="1"/>';
    if (kind === 'wide') return '<path d="M50 ' + y + ' Q60 ' + (y + 7) + ' 70 ' + y + '" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/>';
    return '<path d="M55.5 ' + y + ' Q57.8 ' + (y + 3.2) + ' 60 ' + y + ' Q62.2 ' + (y + 3.2) + ' 64.5 ' + y + '" fill="none" stroke="' + INK + '" stroke-width="1.9" stroke-linecap="round"/>';
  }
  function nose(y, col) { return '<ellipse cx="60" cy="' + y + '" rx="3.2" ry="2.3" fill="' + (col || INK) + '"/>'; }

  function bodyBase(c, opt) {
    opt = opt || {};
    var s = '';
    // feet + body + arms
    s += '<ellipse cx="49" cy="111" rx="8" ry="5" fill="' + (opt.feet || c.c) + '" stroke="rgba(58,47,42,.18)"/>';
    s += '<ellipse cx="71" cy="111" rx="8" ry="5" fill="' + (opt.feet || c.c) + '" stroke="rgba(58,47,42,.18)"/>';
    s += '<ellipse cx="60" cy="95" rx="23" ry="18" fill="' + (opt.body || c.c) + '"/>';
    if (!opt.noBelly) s += '<ellipse cx="60" cy="98" rx="13" ry="11" fill="' + c.c2 + '"/>';
    s += '<ellipse cx="38.5" cy="94" rx="6" ry="8" fill="' + (opt.body || c.c) + '" transform="rotate(20 38.5 94)"/>';
    s += '<ellipse cx="81.5" cy="94" rx="6" ry="8" fill="' + (opt.body || c.c) + '" transform="rotate(-20 81.5 94)"/>';
    return s;
  }
  function head(c, col) {
    return '<circle cx="60" cy="56" r="33" fill="' + (col || c.c) + '"/>' +
           '<ellipse cx="50" cy="38" rx="12" ry="6" fill="#fff" opacity=".22" transform="rotate(-20 50 38)"/>';
  }

  /* behind-the-body parts */
  function back(c) {
    switch (c.sp) {
      case 'squirrel':
        return '<path d="M84 104 C112 102 112 58 94 50 C106 66 98 82 86 84 Z" fill="' + c.c + '"/>' +
               '<path d="M88 96 C104 92 104 70 97 62 C101 76 96 86 88 88 Z" fill="' + c.c2 + '" opacity=".55"/>';
      case 'fox':
        return '<path d="M82 104 C114 104 116 70 100 60 C104 78 96 92 84 92 Z" fill="' + c.c + '"/>' +
               '<path d="M98 64 C104 70 106 80 103 88 C99 82 98 74 98 64 Z" fill="' + c.c2 + '"/>' +
               (c.r === 'rainbow' ? '<path d="M100 60 C108 66 112 76 110 88" fill="none" stroke="url(#rb' + c.id + ')" stroke-width="5" stroke-linecap="round"/>' : '');
      case 'raccoon':
        return '<path d="M82 106 C104 108 110 90 104 80 C100 92 94 98 84 98 Z" fill="' + c.c + '"/>' +
               '<path d="M96 101 L100 93 M101 96 L104 88" stroke="' + c.c3 + '" stroke-width="3" stroke-linecap="round"/>';
      case 'hedgehog':
        var sp = '';
        for (var i = 0; i < 9; i++) {
          var a = (-160 + i * 17.5) * Math.PI / 180, x = 60 + Math.cos(a) * 36, y = 58 + Math.sin(a) * 36,
              x2 = 60 + Math.cos(a) * 47, y2 = 58 + Math.sin(a) * 47;
          sp += '<path d="M' + h(x - 6 * Math.sin(a)) + ' ' + h(y + 6 * Math.cos(a)) + ' L' + h(x2) + ' ' + h(y2) + ' L' + h(x + 6 * Math.sin(a)) + ' ' + h(y - 6 * Math.cos(a)) + ' Z" fill="' + c.c3 + '"/>';
        }
        return sp;
      case 'butterfly': case 'fairy':
        return '<ellipse cx="34" cy="62" rx="22" ry="27" fill="' + c.c3 + '" opacity=".85" transform="rotate(-25 34 62)"/>' +
               '<ellipse cx="86" cy="62" rx="22" ry="27" fill="' + c.c3 + '" opacity=".85" transform="rotate(25 86 62)"/>' +
               '<ellipse cx="38" cy="92" rx="13" ry="15" fill="' + c.c3 + '" opacity=".7" transform="rotate(30 38 92)"/>' +
               '<ellipse cx="82" cy="92" rx="13" ry="15" fill="' + c.c3 + '" opacity=".7" transform="rotate(-30 82 92)"/>' +
               '<circle cx="30" cy="58" r="5" fill="#fff" opacity=".6"/><circle cx="90" cy="58" r="5" fill="#fff" opacity=".6"/>';
      case 'bee': case 'firefly':
        return '<ellipse cx="38" cy="78" rx="13" ry="9" fill="#fff" opacity=".75" transform="rotate(-35 38 78)"/>' +
               '<ellipse cx="82" cy="78" rx="13" ry="9" fill="#fff" opacity=".75" transform="rotate(35 82 78)"/>';
      case 'snail':
        return '<circle cx="84" cy="86" r="22" fill="' + c.c3 + '"/>' +
               '<path d="M84 86 m0 -14 a14 14 0 1 1 -13 9 a9 9 0 1 1 9 -5 a4 4 0 1 1 -1 4" fill="none" stroke="#fff4e6" stroke-width="3" stroke-linecap="round"/>';
      case 'ladybug':
        return '<ellipse cx="60" cy="92" rx="30" ry="22" fill="' + c.c3 + '"/>' +
               '<path d="M60 70 V114" stroke="' + INK + '" stroke-width="2"/>' +
               '<circle cx="46" cy="88" r="4.5" fill="' + INK + '"/><circle cx="74" cy="88" r="4.5" fill="' + INK + '"/>' +
               '<circle cx="44" cy="102" r="3.6" fill="' + INK + '"/><circle cx="76" cy="102" r="3.6" fill="' + INK + '"/>' +
               '<circle cx="53" cy="110" r="3" fill="' + INK + '"/><circle cx="67" cy="110" r="3" fill="' + INK + '"/>';
      case 'spirit':
        return '<path d="M20 70 C10 40 40 10 60 16 C80 10 110 40 100 70 C96 58 88 52 80 52 C70 40 50 40 40 52 C32 52 24 58 20 70 Z" fill="#5f8f4e"/>' +
               '<circle cx="28" cy="46" r="10" fill="#7fb06a"/><circle cx="92" cy="46" r="10" fill="#7fb06a"/><circle cx="60" cy="18" r="11" fill="#7fb06a"/>';
      case 'sparrow': case 'duck': case 'owl':
        return '<ellipse cx="36" cy="92" rx="9" ry="14" fill="' + c.c3 + '" transform="rotate(30 36 92)"/>' +
               '<ellipse cx="84" cy="92" rx="9" ry="14" fill="' + c.c3 + '" transform="rotate(-30 84 92)"/>';
      default: return '';
    }
  }

  /* ears / top of head, drawn before the head so they tuck in */
  function ears(c) {
    switch (c.sp) {
      case 'bear': case 'raccoon': case 'mole':
        if (c.sp === 'mole') return '';
        return '<circle cx="34" cy="30" r="11" fill="' + c.c + '"/><circle cx="34" cy="30" r="6" fill="' + c.c2 + '"/>' +
               '<circle cx="86" cy="30" r="11" fill="' + c.c + '"/><circle cx="86" cy="30" r="6" fill="' + c.c2 + '"/>';
      case 'mouse':
        return '<circle cx="31" cy="30" r="15" fill="' + c.c + '"/><circle cx="31" cy="30" r="9" fill="' + c.c3 + '"/>' +
               '<circle cx="89" cy="30" r="15" fill="' + c.c + '"/><circle cx="89" cy="30" r="9" fill="' + c.c3 + '"/>';
      case 'rabbit':
        return '<ellipse cx="46" cy="18" rx="8.5" ry="21" fill="' + c.c + '" transform="rotate(-10 46 18)"/><ellipse cx="46" cy="19" rx="4.5" ry="15" fill="' + c.c3 + '" transform="rotate(-10 46 19)"/>' +
               '<ellipse cx="74" cy="18" rx="8.5" ry="21" fill="' + c.c + '" transform="rotate(10 74 18)"/><ellipse cx="74" cy="19" rx="4.5" ry="15" fill="' + c.c3 + '" transform="rotate(10 74 19)"/>';
      case 'fox': case 'squirrel':
        var inner = c.sp === 'fox' ? c.c3 : c.c2;
        return '<path d="M30 40 L32 10 L52 28 Z" fill="' + c.c + '"/><path d="M34 34 L35 18 L46 28 Z" fill="' + inner + '"/>' +
               '<path d="M90 40 L88 10 L68 28 Z" fill="' + c.c + '"/><path d="M86 34 L85 18 L74 28 Z" fill="' + inner + '"/>';
      case 'deer':
        var ant = c.r === 'hero' ? '#e9e0ff' : '#b98a5e';
        return '<path d="M44 28 C40 16 36 10 30 6 M38 16 L30 18 M80 28 C84 16 88 10 94 6 M86 16 L94 18" stroke="' + ant + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
               '<ellipse cx="26" cy="44" rx="11" ry="6" fill="' + c.c + '" transform="rotate(25 26 44)"/>' +
               '<ellipse cx="94" cy="44" rx="11" ry="6" fill="' + c.c + '" transform="rotate(-25 94 44)"/>';
      case 'hedgehog': case 'otter':
        return '<circle cx="36" cy="32" r="7" fill="' + c.c + '"/><circle cx="84" cy="32" r="7" fill="' + c.c + '"/>';
      case 'owl':
        return '<path d="M30 34 L30 16 L46 28 Z" fill="' + c.c + '"/><path d="M90 34 L90 16 L74 28 Z" fill="' + c.c + '"/>';
      case 'sheep':
        return '<ellipse cx="24" cy="54" rx="10" ry="6" fill="#e9d9c8" transform="rotate(20 24 54)"/><ellipse cx="96" cy="54" rx="10" ry="6" fill="#e9d9c8" transform="rotate(-20 96 54)"/>';
      case 'bee': case 'firefly': case 'butterfly': case 'fairy': case 'ladybug':
        var tip = c.sp === 'firefly' ? c.c3 : (c.sp === 'bee' ? INK : c.c3);
        return '<path d="M50 28 Q44 12 38 10 M70 28 Q76 12 82 10" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
               '<circle cx="38" cy="10" r="4" fill="' + tip + '"/><circle cx="82" cy="10" r="4" fill="' + tip + '"/>';
      default: return '';
    }
  }

  /* face patterns + face */
  function face(c) {
    var s = '';
    switch (c.sp) {
      case 'frog':
        return '<circle cx="44" cy="30" r="12" fill="' + c.c + '"/><circle cx="76" cy="30" r="12" fill="' + c.c + '"/>' +
               '<circle cx="44" cy="30" r="8" fill="#fff"/><circle cx="76" cy="30" r="8" fill="#fff"/>' +
               eyes(44, 76, 31, false) + cheeks(62) + mouth(60, 'wide');
      case 'duck': case 'sparrow':
        return eyes(47, 73, 54, true) + cheeks(64) + mouth(62, 'beak') +
               (c.sp === 'duck' ? '<path d="M58 24 Q60 14 64 20 Q62 16 66 18" fill="none" stroke="' + c.c3 + '" stroke-width="2.5" stroke-linecap="round"/>' : '');
      case 'owl':
        s += '<circle cx="46" cy="54" r="11" fill="' + c.c2 + '"/><circle cx="74" cy="54" r="11" fill="' + c.c2 + '"/>';
        return s + eyes(46, 74, 54, true) + cheeks(68, 0.5) + mouth(64, 'beak');
      case 'raccoon':
        s += '<path d="M30 52 Q46 40 56 54 Q46 64 30 58 Z" fill="' + c.c3 + '"/><path d="M90 52 Q74 40 64 54 Q74 64 90 58 Z" fill="' + c.c3 + '"/>';
        s += '<ellipse cx="60" cy="68" rx="13" ry="9" fill="' + c.c2 + '"/>';
        return s + eyes(47, 73, 54, false) + nose(64) + mouth(68) + cheeks(66, 0.45);
      case 'fox':
        s += '<path d="M60 52 C50 58 36 62 30 60 C36 76 50 80 60 80 C70 80 84 76 90 60 C84 62 70 58 60 52 Z" fill="' + c.c2 + '"/>';
        return s + eyes(46, 74, 56, false) + nose(66) + mouth(69) + cheeks(66, 0.5);
      case 'bear': case 'hedgehog': case 'otter': case 'mouse': case 'mole': case 'sheep': case 'deer': case 'squirrel': case 'rabbit':
        if (c.sp === 'sheep') s += '<g fill="#fff">' + [[36, 30], [48, 22], [60, 20], [72, 22], [84, 30], [30, 44], [90, 44]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="11"/>'; }).join('') + '</g>';
        if (c.sp === 'deer') s += '<circle cx="42" cy="38" r="2.6" fill="' + c.c3 + '"/><circle cx="78" cy="36" r="2.2" fill="' + c.c3 + '"/><circle cx="70" cy="30" r="1.8" fill="' + c.c3 + '"/>';
        var muz = (c.sp === 'bear' || c.sp === 'otter' || c.sp === 'hedgehog' || c.sp === 'mole' || c.sp === 'deer');
        if (muz) s += '<ellipse cx="60" cy="68" rx="12" ry="8.5" fill="' + c.c2 + '"/>';
        s += eyes(47, 73, 55, c.sp === 'mouse' || c.sp === 'rabbit');
        s += nose(c.sp === 'mole' ? 65 : 64, c.sp === 'mole' ? '#f2a0a8' : (c.sp === 'rabbit' || c.sp === 'mouse' ? '#e98f8a' : INK));
        if (c.sp === 'otter' || c.sp === 'mouse') s += '<path d="M44 66 H34 M44 70 L35 73 M76 66 H86 M76 70 L85 73" stroke="' + INK + '" stroke-width="1.2" opacity=".5" stroke-linecap="round"/>';
        return s + mouth(67) + cheeks(65);
      case 'mushroom':
        return '<path d="M18 52 C18 18 102 18 102 52 C102 60 18 60 18 52 Z" fill="' + c.c3 + '"/>' +
               '<circle cx="38" cy="36" r="6" fill="#fff8ef"/><circle cx="62" cy="28" r="7" fill="#fff8ef"/><circle cx="84" cy="40" r="5" fill="#fff8ef"/>' +
               eyes(48, 72, 66, false) + cheeks(74) + mouth(76);
      case 'acorn':
        return '<path d="M22 50 C22 22 98 22 98 50 Z" fill="' + c.c3 + '"/>' +
               '<path d="M30 40 L90 40 M26 47 L94 47 M40 30 L80 30" stroke="#6f4826" stroke-width="2" opacity=".6"/>' +
               '<path d="M60 24 Q62 12 70 10" stroke="#6f4826" stroke-width="4" fill="none" stroke-linecap="round"/>' +
               eyes(48, 72, 64, false) + cheeks(72) + mouth(74);
      case 'spirit':
        s += '<path d="M44 52 Q48 62 44 74 M76 52 Q72 62 76 74 M54 80 Q60 86 66 80" stroke="' + c.c3 + '" stroke-width="2" fill="none" opacity=".45"/>';
        return s + eyes(48, 72, 58, false) + cheeks(66) + mouth(68);
      default:
        return eyes(47, 73, 55, false) + cheeks(65) + mouth(66);
    }
  }

  function bodyFor(c) {
    switch (c.sp) {
      case 'snail':
        return '<path d="M20 112 C22 96 40 92 60 98 L96 106 C100 112 96 114 88 114 L24 114 Z" fill="' + c.c + '"/>';
      case 'ladybug':
        return '<ellipse cx="49" cy="113" rx="7" ry="4" fill="' + INK + '"/><ellipse cx="71" cy="113" rx="7" ry="4" fill="' + INK + '"/>';
      case 'bee':
        return bodyBase(c, { noBelly: true }) + '<path d="M40 92 H80 M40 102 H80" stroke="' + c.c3 + '" stroke-width="5" opacity=".85"/>';
      case 'firefly':
        return bodyBase(c, { noBelly: true }) + '<ellipse cx="60" cy="104" rx="16" ry="10" fill="' + c.c3 + '"/><ellipse cx="60" cy="104" rx="24" ry="16" fill="' + c.c3 + '" opacity=".25"/>';
      case 'spirit':
        return '<path d="M38 118 C40 100 42 86 46 80 L74 80 C78 86 80 100 82 118 Z" fill="#8a6a48"/>' +
               '<path d="M50 118 Q52 100 54 88 M66 118 Q66 104 70 90" stroke="#6f5236" stroke-width="2" fill="none"/>' +
               '<path d="M38 118 Q30 116 26 118 M82 118 Q90 116 94 118" stroke="#8a6a48" stroke-width="5" stroke-linecap="round"/>';
      case 'mushroom':
        return bodyBase(c, { body: c.c2 });
      case 'sheep':
        return bodyBase(c, { feet: '#7d6a63' });
      default: return bodyBase(c);
    }
  }

  function headFor(c) {
    if (c.sp === 'snail' || c.sp === 'ladybug') return head(c);
    if (c.sp === 'spirit') return '<circle cx="60" cy="60" r="27" fill="' + c.c + '"/>';
    if (c.sp === 'sheep') return head(c, '#f3e9de');
    if (c.sp === 'mushroom' || c.sp === 'acorn') return '<ellipse cx="60" cy="62" rx="30" ry="27" fill="' + c.c + '"/>';
    return head(c);
  }

  /* accessories in front */
  function acc(c) {
    switch (c.acc) {
      case 'acorn':
        return '<ellipse cx="60" cy="94" rx="8" ry="9" fill="#c98a4a"/><path d="M51 90 C51 82 69 82 69 90 Z" fill="#7a5032"/>';
      case 'leafhat':
        return '<path d="M60 26 C48 8 30 14 34 24 C42 28 54 28 60 26 Z" fill="#7fbf6a"/><path d="M60 26 C70 6 88 10 86 20 C78 26 66 28 60 26 Z" fill="#9ad07f"/><path d="M60 26 V20" stroke="#5f9a4a" stroke-width="2.5"/>';
      case 'scarf':
        return '<path d="M36 82 Q60 92 84 82 L84 88 Q60 98 36 88 Z" fill="' + c.c3 + '"/><path d="M70 88 L76 106 L68 104 L64 90 Z" fill="' + c.c3 + '"/>';
      case 'berry':
        return '<circle cx="82" cy="90" r="7" fill="#d94f5c"/><circle cx="80" cy="87" r="1.8" fill="#fff" opacity=".7"/><path d="M80 83 L84 80 L86 84" fill="#5f9a4a"/>';
      case 'flower':
        return '<g transform="translate(83 30)">' + [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="0" cy="-5" rx="3.6" ry="5" fill="' + c.c3 + '" transform="rotate(' + a + ')"/>'; }).join('') + '<circle r="3" fill="#ffd55c"/></g>';
      case 'shell':
        return '<path d="M52 96 L60 84 L68 96 Z" fill="#f7c9b6"/><path d="M56 96 L60 86 M64 96 L60 86" stroke="#e7a58e" stroke-width="1.2"/>';
      case 'glasses':
        return '<circle cx="46" cy="54" r="9" fill="none" stroke="' + INK + '" stroke-width="2"/><circle cx="74" cy="54" r="9" fill="none" stroke="' + INK + '" stroke-width="2"/><path d="M55 54 H65" stroke="' + INK + '" stroke-width="2"/>';
      case 'clover':
        return '<g transform="translate(84 92)">' + [0, 90, 180, 270].map(function (a) { return '<circle cx="0" cy="-4.5" r="4.6" fill="#5fae6a" transform="rotate(' + (a + 45) + ')"/>'; }).join('') + '<path d="M0 0 L3 10" stroke="#4d8f57" stroke-width="2"/></g>';
      case 'dew':
        return '<path d="M60 84 C54 92 54 98 60 100 C66 98 66 92 60 84 Z" fill="#bfe8f5" stroke="#7fc3d8"/><circle cx="58" cy="94" r="1.6" fill="#fff"/>';
      case 'moon':
        return '<path d="M94 14 A12 12 0 1 0 104 30 A9 9 0 1 1 94 14 Z" fill="' + c.c3 + '"/>';
      case 'maple':
        return '<path d="M82 22 l3 6 6 -2 -3 6 6 3 -7 2 1 6 -6 -4 -6 4 1 -6 -7 -2 6 -3 -3 -6 6 2 Z" fill="#e2704f" stroke="#c4553a" stroke-width=".8"/>';
      case 'flowercrown':
        return [[38, 30, '#f2a0b8'], [50, 24, '#ffe08a'], [60, 22, '#b9a2e8'], [70, 24, '#f2a0b8'], [82, 30, '#ffe08a']].map(function (p) {
          return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5.5" fill="' + p[2] + '"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="2" fill="#fff8ef"/>';
        }).join('');
      case 'lantern':
        return '<path d="M84 76 V84" stroke="' + INK + '" stroke-width="1.5"/><rect x="77" y="84" width="14" height="16" rx="5" fill="#ffd27a"/><rect x="77" y="84" width="14" height="16" rx="5" fill="#ffe9a8" opacity=".6"/><circle cx="84" cy="92" r="14" fill="#ffe27a" opacity=".25"/>';
      case 'letter':
        return '<rect x="48" y="88" width="24" height="16" rx="2" fill="#fffaf0" stroke="#d8c4a8"/><path d="M48 89 L60 98 L72 89" fill="none" stroke="#d8c4a8"/><circle cx="60" cy="98" r="2.6" fill="#e2574c"/>' +
               '<path d="M34 80 Q60 88 86 80" stroke="' + c.c3 + '" stroke-width="3" fill="none"/>';
      case 'bell':
        return '<path d="M40 82 Q60 90 80 82" stroke="#e07a5f" stroke-width="4" fill="none"/><circle cx="60" cy="90" r="5" fill="#ffd55c" stroke="#d9a53a"/>';
      case 'cape':
        return '<path d="M34 84 Q60 96 86 84 L90 110 Q60 104 30 110 Z" fill="' + c.c3 + '" opacity=".92"/>' +
               '<path d="M94 50 V114" stroke="#8a6a48" stroke-width="4" stroke-linecap="round"/><circle cx="94" cy="48" r="6" fill="#9ad07f"/>' +
               '<path d="M42 30 Q50 20 60 28 Q70 20 78 30" fill="#7fbf6a"/>';
      case 'stars':
        return '<path d="M30 6 l2 5 5 0 -4 3 2 5 -5 -3 -5 3 2 -5 -4 -3 5 0 Z" fill="#fff6b0"/><path d="M90 6 l2 5 5 0 -4 3 2 5 -5 -3 -5 3 2 -5 -4 -3 5 0 Z" fill="#fff6b0"/><circle cx="60" cy="34" r="3" fill="#fff6b0"/>';
      case 'wand':
        return '<path d="M84 100 L98 72" stroke="#c9a46a" stroke-width="3" stroke-linecap="round"/><path d="M98 64 l2.6 5.4 5.8.8 -4.2 4 1 5.8 -5.2 -2.8 -5.2 2.8 1 -5.8 -4.2 -4 5.8 -.8 Z" fill="#ffe27a"/>' +
               [[46, 28, '#f2a0b8'], [60, 24, '#9fd8c4'], [74, 28, '#f2a0b8']].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" fill="' + p[2] + '"/>'; }).join('');
      case 'crown':
        return '<path d="M42 28 L46 12 L54 22 L60 8 L66 22 L74 12 L78 28 Z" fill="#ffd84d" stroke="#c48a1c" stroke-width="1.5"/><circle cx="60" cy="20" r="2.6" fill="#e2574c"/>' +
               '<ellipse cx="60" cy="94" rx="9" ry="10" fill="#ffd84d" stroke="#c48a1c"/><path d="M50 90 C50 80 70 80 70 90 Z" fill="#c48a1c"/>';
      case 'star':
        return '<path d="M60 10 l3.5 7.2 7.8 1.1 -5.6 5.4 1.3 7.8 -7 -3.7 -7 3.7 1.3 -7.8 -5.6 -5.4 7.8 -1.1 Z" fill="#ffe27a" stroke="#f2b33a"/>';
      default: return '';
    }
  }

  /* background: soft gradient + little forest decor seeded by card number */
  function backdrop(c) {
    var g = '<defs><radialGradient id="bg' + c.id + '" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="' + c.bg[0] + '"/><stop offset="1" stop-color="' + c.bg[1] + '"/></radialGradient>' +
            (c.r === 'rainbow' ? '<linearGradient id="rb' + c.id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8fa3"/><stop offset=".25" stop-color="#ffd27a"/><stop offset=".5" stop-color="#9be3a8"/><stop offset=".75" stop-color="#8fc8ff"/><stop offset="1" stop-color="#c3a3ff"/></linearGradient>' : '') +
            '</defs><rect width="120" height="120" fill="url(#bg' + c.id + ')"/>';
    var rnd = mulberry32(c.no * 7919), s = '';
    var dark = /^#[0-5]/.test(c.bg[0]);
    var leaf = dark ? 'rgba(255,255,255,.18)' : 'rgba(95,140,80,.22)';
    for (var i = 0; i < 5; i++) {
      var x = h(8 + rnd() * 104), y = h(8 + rnd() * 50), a = Math.round(rnd() * 360);
      s += '<ellipse cx="' + x + '" cy="' + y + '" rx="5" ry="2.4" fill="' + leaf + '" transform="rotate(' + a + ' ' + x + ' ' + y + ')"/>';
    }
    if (R_INDEX[c.r] >= R_INDEX.shiny || dark) {
      for (var j = 0; j < 4 + R_INDEX[c.r]; j++) {
        var sx = h(6 + rnd() * 108), sy = h(6 + rnd() * 70), r = h(0.8 + rnd() * 1.6);
        s += '<circle cx="' + sx + '" cy="' + sy + '" r="' + r + '" fill="#fff" opacity="' + (dark ? 0.85 : 0.75) + '"/>';
      }
    }
    // ground
    s += '<ellipse cx="60" cy="118" rx="48" ry="9" fill="' + (dark ? 'rgba(0,0,0,.22)' : 'rgba(95,125,80,.18)') + '"/>';
    if (c.r === 'rainbow') s += '<path d="M8 70 A52 52 0 0 1 112 70" fill="none" stroke="url(#rb' + c.id + ')" stroke-width="7" opacity=".55"/>';
    return g + s;
  }

  /* art(id) → full card picture; art(id, true) → character only (for the
     album's not-collected silhouette, which CSS paints one flat colour). */
  function art(id, bare) {
    var c = BY_ID[id];
    if (!c) return '';
    return '<svg class="mc-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      (bare ? (c.r === 'rainbow' ? backdrop(c).replace(/<rect[^>]*\/>[\s\S]*$/, '') : '') : backdrop(c)) +
      back(c) + ears(c) + bodyFor(c) + headFor(c) + face(c) + acc(c) + '</svg>';
  }

  var API = {
    VERSION: VERSION, RARITIES: RARITIES, R_INDEX: R_INDEX, CARDS: CARDS, BY_ID: BY_ID, COLLECTION: COLLECTION,
    PACK_PRICE: PACK_PRICE, PACK_SIZE: PACK_SIZE, START_COINS: START_COINS, GUARANTEE_EVERY: GUARANTEE_EVERY,
    COMPLETE_BONUS: COMPLETE_BONUS, MINI_REWARD: MINI_REWARD,
    mulberry32: mulberry32, rollRarity: rollRarity, newState: newState, sanitize: sanitize,
    ownedCount: ownedCount, dupes: dupes, packsToGuarantee: packsToGuarantee, openPack: openPack,
    sellPrice: sellPrice, sellOne: sellOne, bulkPreview: bulkPreview, sellAllDupes: sellAllDupes,
    miniReward: miniReward, art: art
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.MMCards = API;
})(typeof window !== 'undefined' ? window : this);
