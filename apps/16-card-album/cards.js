/* MonoMint · NO.16 세계 신화 카드 — cards, odds and pack rules (v2.1.0)
   Pure data + pure functions: the page (game.js) and the node test
   (tools/monomint/tests/cards_sim.test.js) load this same file.

   - 400 cards of myth and folklore: ten regions × 40, every region with the
     same rarity split (15 · 11 · 7 · 4 · 2 · 1). Data rows: cards-data.js.
   - Each card has an element (5, in a cycle of advantage), attack, health
     and one skill drawn from its story. The battle mode uses these numbers.
   - Pack odds, sale prices and the 10-pack "new card guarantee" are the
     numbers printed on the page and in guide.html — change them together.
   - One 완성 기념 카드 per region, given only when that region's album is
     complete (never in a pack, never sold). */
(function (root) {
  'use strict';

  var NODE = typeof module === 'object' && module.exports;
  var DATA = NODE ? require('./cards-data.js') : root.MM_CARD_DATA;
  var LORE = (NODE ? require('./cards-lore.js') : root.MM_CARD_LORE) || {};   /* one more line per card; optional */
  var ART = NODE ? require('./art.js') : root.MMArt;

  var VERSION = '2.16.0';

  /* ---------- rarity ---------- */
  /* rate: 기본 팩 (100) · prem: 황금 팩 (300). Both add up to 100%. Selling a
     whole pack of duplicates brings back far less than its price
     (cards_sim.test.js checks both packs). n: cards per region. */
  var RARITIES = [
    { id: 'common',  ko: '일반', en: 'Common',     code: 'C',   mark: '●',   sell: 5,   rate: 68,  prem: 40,  n: 15 },
    { id: 'shiny',   ko: '고급', en: 'Uncommon',   code: 'U',   mark: '◆',   sell: 12,  rate: 22,  prem: 30,  n: 11 },
    { id: 'rare',    ko: '희귀', en: 'Rare',       code: 'R',   mark: '★',   sell: 30,  rate: 7,   prem: 17,  n: 7 },
    { id: 'hero',    ko: '영웅', en: 'Super Rare', code: 'SR',  mark: '★★',  sell: 80,  rate: 2.4, prem: 9,   n: 4 },
    { id: 'legend',  ko: '전설', en: 'Ultra Rare', code: 'UR',  mark: '★★★', sell: 250, rate: 0.5, prem: 3.2, n: 2 },
    { id: 'rainbow', ko: '신화', en: 'Secret',     code: 'SEC', mark: '✦',   sell: 800, rate: 0.1, prem: 0.8, n: 1 }
  ];
  var R_INDEX = {};
  RARITIES.forEach(function (r, i) { R_INDEX[r.id] = i; });

  /* ---------- elements: 물 > 불 > 영혼 > 땅 > 폭풍 > 물 ---------- */
  var ELEMENTS = {
    water:  { ko: '물',   en: 'Water',  beats: 'fire',   color: '#6fb9e8' },
    fire:   { ko: '불',   en: 'Fire',   beats: 'spirit', color: '#f08a4b' },
    spirit: { ko: '영혼', en: 'Spirit', beats: 'earth',  color: '#b59af0' },
    earth:  { ko: '땅',   en: 'Earth',  beats: 'storm',  color: '#c9a566' },
    storm:  { ko: '폭풍', en: 'Storm',  beats: 'water',  color: '#9fe0d2' }
  };
  var EL_ORDER = ['water', 'fire', 'spirit', 'earth', 'storm'];
  var ADVANTAGE = 1.5, DISADVANTAGE = 0.7;
  function matchup(a, d) {
    if (ELEMENTS[a] && ELEMENTS[a].beats === d) return ADVANTAGE;
    if (ELEMENTS[d] && ELEMENTS[d].beats === a) return DISADVANTAGE;
    return 1;
  }

  /* ---------- skills (one per card; cooldown in turns) ---------- */
  var SKILLS = {
    blast:   { ko: '강한 일격: 공격력의 1.8배', en: 'Heavy blow: 1.8× attack', share: 0.42 },
    pierce:  { ko: '꿰뚫기: 1.5배, 방어와 속성 불리를 무시', en: 'Pierce: 1.5×, ignores guard and bad matchups', share: 0.4 },
    multi:   { ko: '연속 공격: 0.65배로 세 번', en: 'Flurry: three hits of 0.65×', share: 0.4 },
    execute: { ko: '마무리: 상대 체력이 40% 아래면 2.5배', en: 'Finisher: 2.5× if the foe is under 40% health', share: 0.42 },
    burn:    { ko: '불태우기: 1배 + 2턴 화상', en: 'Burn: 1× and burning for 2 turns', share: 0.36 },
    poison:  { ko: '독: 3턴 동안 매 턴 최대 체력의 10%', en: 'Poison: 10% of max health each turn for 3 turns', share: 0.32 },
    stun:    { ko: '기절: 0.8배 + 상대 한 턴 쉼', en: 'Stun: 0.8× and the foe skips a turn', share: 0.32 },
    curse:   { ko: '저주: 0.6배 + 상대 공격력 3턴 -30%', en: 'Curse: 0.6× and foe attack −30% for 3 turns', share: 0.32 },
    drain:   { ko: '흡수: 1.2배, 준 피해의 절반 회복', en: 'Drain: 1.2× and heal half the damage', share: 0.34 },
    rage:    { ko: '분노: 3턴 동안 공격력 +40%', en: 'Rage: attack +40% for 3 turns', share: 0.36 },
    dodge:   { ko: '피하기: 다음 공격을 피함', en: 'Evade: dodge the next attack', share: 0.34 },
    shield:  { ko: '막기: 2턴 동안 받는 피해 절반', en: 'Guard: halve damage taken for 2 turns', share: 0.25 },
    heal:    { ko: '회복: 최대 체력의 35% 회복', en: 'Heal: restore 35% of max health', share: 0.26 },
    reflect: { ko: '되갚기: 다음 받는 피해의 60%를 돌려줌', en: 'Reflect: return 60% of the next damage taken', share: 0.28 },
    revive:  { ko: '부활: 쓰러지면 한 번 체력 30%로 일어남', en: 'Revive: once, rise again with 30% health', share: 0.27 }
  };
  var SKILL_COOLDOWN = 3;
  var BUDGET = [100, 120, 145, 175, 210, 250];

  /* ---------- palettes: [light, dark, accent, eye] ---------- */
  var PAL = {
    ivory: ['#efe6d4', '#7d6e50', '#e2c27a', '#fff1b0'], gold: ['#f6d98a', '#8a5c16', '#ffe9a8', '#fff4c8'],
    jade: ['#8fd0b8', '#1c5446', '#e2c27a', '#e8fff2'], crimson: ['#e2745a', '#5e1712', '#f2c14e', '#ffe0a0'],
    ember: ['#ffb05a', '#9a2c1a', '#ffd27a', '#fff1b0'], ink: ['#62627a', '#101016', '#e2574c', '#ff8a5a'],
    night: ['#5a5a92', '#141430', '#a0b8e8', '#bfe8ff'], frost: ['#d8eef8', '#4f6f90', '#a0d8f0', '#e8fbff'],
    sea: ['#6ab8d0', '#103854', '#e2c27a', '#bff6ff'], moss: ['#9ac07a', '#25431b', '#e2c27a', '#fff1b0'],
    violet: ['#b89ae0', '#341c54', '#f2a0d0', '#ffe0f6'], rose: ['#ecaac0', '#62203c', '#f2c14e', '#ffe0ec'],
    bone: ['#e8e0cc', '#5f5746', '#d8c08a', '#ff8a5a'], sand: ['#ecd29e', '#71521f', '#e2c27a', '#fff1b0'],
    copper: ['#dc9e6c', '#522c14', '#f2c14e', '#ffe9a8'], storm: ['#a0b6ce', '#263046', '#bfe0ff', '#e8f4ff'],
    shadow: ['#4a405e', '#09070e', '#8a5ac8', '#d6a8ff'], ghost: ['#e6e8f2', '#6e7290', '#a0b8e8', '#cfe8ff'],
    blood: ['#d0504e', '#36090c', '#ff8a5a', '#ffd27a'], teal: ['#6ad0c0', '#0c3838', '#e2c27a', '#e0fff8'],
    earth: ['#bf9a6c', '#382814', '#e2c27a', '#ffe9a8'], white: ['#f6f4ee', '#8c8c9c', '#e2c27a', '#fff8e0'],
    swamp: ['#93a45e', '#232c16', '#c8d870', '#e8ff9a']
  };

  /* ---------- regions (albums) ---------- */
  var REGIONS = [
    { id: 'kr',  ko: '한국',         en: 'Korea',              code: 'KOR' },
    { id: 'jp',  ko: '일본',         en: 'Japan',              code: 'JPN' },
    { id: 'cn',  ko: '중국',         en: 'China',              code: 'CHN' },
    { id: 'sea', ko: '동남아시아',   en: 'Southeast Asia',     code: 'SEA' },
    { id: 'gr',  ko: '그리스',       en: 'Greece',             code: 'GRC' },
    { id: 'nor', ko: '북유럽',       en: 'Nordic',             code: 'NOR' },
    { id: 'bri', ko: '영국·아일랜드', en: 'British Isles',     code: 'BRI' },
    { id: 'sla', ko: '슬라브',       en: 'Slavic',             code: 'SLA' },
    { id: 'mid', ko: '이집트·중동',  en: 'Egypt & Middle East', code: 'MID' },
    { id: 'ame', ko: '아메리카',     en: 'Americas',           code: 'AME' }
  ];
  var REG = {};
  REGIONS.forEach(function (r, i) { REG[r.id] = r; r.i = i; });
  var REGION_SIZE = 40;

  function hash(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  function tierOf(i) { var acc = 0; for (var t = 0; t < RARITIES.length; t++) { acc += RARITIES[t].n; if (i < acc) return t; } return 0; }

  var BY_ID = {}, ALL = [], BY_REGION = {};
  REGIONS.forEach(function (rg) {
    var list = BY_REGION[rg.id] = [];
    (DATA[rg.id] || []).forEach(function (row, i) {
      var tier = tierOf(i), sk = row[6], lore = (LORE[rg.id] || [])[i] || ['', ''];
      var id = rg.id + (i < 9 ? '0' : '') + (i + 1);
      var budget = BUDGET[tier] * (0.95 + (hash(id) % 1000) / 1000 * 0.1);
      var atk = Math.round(budget * SKILLS[sk].share);
      var c = {
        id: id, reg: rg.id, n: i + 1, no: rg.i * REGION_SIZE + i + 1, r: RARITIES[tier].id, tier: tier,
        ko: row[0], en: row[1], el: row[2], a: row[3], f: row[4], c: PAL[row[5]] || PAL.ivory, pal: row[5],
        skill: sk, sko: row[7], sen: row[8], dko: row[9], den: row[10], lko: lore[0], len: lore[1],
        atk: atk, hp: Math.round(budget - atk) + 20
      };
      BY_ID[id] = c; list.push(c); ALL.push(c);
    });
  });

  /* 완성 기념 카드: the region's 신화 card drawn again in gold, one per region */
  var KEEPSAKES = REGIONS.map(function (rg, i) {
    var sec = BY_REGION[rg.id][REGION_SIZE - 1];
    var k = {
      id: 'k' + rg.id, reg: rg.id, n: 0, no: 401 + i, r: 'rainbow', tier: 5, keep: true,
      ko: rg.ko + ' 완성 기념', en: rg.en + ' Keepsake', el: sec.el, a: sec.a, f: sec.f + ' glow', c: PAL.gold, pal: 'gold',
      skill: sec.skill, sko: sec.sko, sen: sec.sen, atk: sec.atk, hp: sec.hp,
      dko: rg.ko + ' 모음집 40장을 모두 모은 사람에게만 주는 기념 카드예요. 팩에서는 나오지 않고 팔 수도 없어요.',
      den: 'Given only to those who complete all 40 cards of the ' + rg.en + ' album. Never in packs, never for sale.'
    };
    BY_ID[k.id] = k;
    return k;
  });
  function keepsakeOf(reg) { return BY_ID['k' + reg]; }

  var PACK_PRICE = 100;
  var PREMIUM_PRICE = 300;
  var PACK_SIZE = 5;
  var START_COINS = 200;
  var GUARANTEE_EVERY = 10;      // 10th pack in a row with no new card → 1 new card
  var COMPLETE_BONUS = 500;
  /* v2.3.0: 0–1 of 5 is a miss and pays nothing (it paid 5 before) */
  var MINI_REWARD = [0, 0, 10, 15, 20, 25];
  var MINI_GRADE = ['fail', 'fail', 'ok', 'good', 'great', 'perfect'];
  /* v1 (숲속 카드 앨범) cards are refunded as coins when an old album loads:
     every copy at its old sale price (cards 1–14 common … 36 rainbow, per set),
     and 500 for each old keepsake. */
  var OLD_SELL = [10, 30, 80, 200, 600, 2000];
  function oldPrice(id) {
    if (id === 'k1' || id === 'k2') return 500;
    var m = /^[fo](\d\d)$/.exec(id);
    if (!m) return 0;
    var n = +m[1];
    if (n < 1 || n > 36) return 0;
    return OLD_SELL[n <= 14 ? 0 : n <= 24 ? 1 : n <= 30 ? 2 : n <= 33 ? 3 : n <= 35 ? 4 : 5];
  }

  /* ---------- random ---------- */
  var mulberry32 = ART.mulberry32;
  function rollRarity(rnd, premium) {
    var x = rnd() * 100, acc = 0, f = premium ? 'prem' : 'rate';
    for (var i = 0; i < RARITIES.length; i++) {
      acc += RARITIES[i][f];
      if (x < acc) return RARITIES[i].id;
    }
    return RARITIES[0].id;
  }
  function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  /* ---------- state ---------- */
  function newState() {
    var s = { v: 2, coins: START_COINS, owned: {}, seen: {}, packs: 0, plays: 0, sold: 0, region: 'kr', sinceNew: {}, done: {}, refund: 0,
      stage: 0, wins: 0, battles: 0, deck: [], runClear: {}, runs: 0, pokerBest: 0,
      att: { n: 0, last: '' }, daily: null,
      shards: 0, crafted: 0, ach: {}, weekend: null, weekendWins: 0, dailyWins: 0, season: null };
    REGIONS.forEach(function (r) { s.sinceNew[r.id] = 0; });
    return s;
  }
  function num(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.floor(v) : 0; }
  function sanitize(raw) {
    var s = newState();
    if (!raw || typeof raw !== 'object') return s;
    s.coins = raw.coins === undefined ? START_COINS : num(raw.coins);
    s.packs = num(raw.packs); s.plays = num(raw.plays); s.sold = num(raw.sold); s.refund = num(raw.refund);
    s.region = REG[raw.region] ? raw.region : 'kr';
    s.stage = Math.min(30, num(raw.stage)); s.wins = num(raw.wins); s.battles = num(raw.battles);
    s.runs = num(raw.runs); s.pokerBest = num(raw.pokerBest);
    if (raw.att && typeof raw.att === 'object') s.att = { n: Math.min(ATT_DAYS - 1, num(raw.att.n)), last: typeof raw.att.last === 'string' ? raw.att.last.slice(0, 10) : '' };
    if (raw.daily && typeof raw.daily === 'object' && typeof raw.daily.date === 'string') s.daily = { date: raw.daily.date.slice(0, 10), best: num(raw.daily.best), won: !!raw.daily.won };
    s.shards = Math.min(999999, num(raw.shards)); s.crafted = num(raw.crafted);
    s.weekendWins = num(raw.weekendWins); s.dailyWins = num(raw.dailyWins);
    /* 4주 시즌 길: a new field; old saves simply have none */
    var se = raw.season;
    if (se && typeof se === 'object' && isFinite(Number(se.id))) s.season = {
      id: Math.floor(Number(se.id)), stars: Math.min(SEASON_STARS_MAX, num(se.stars)), claimed: Math.min(SEASON_TIERS, num(se.claimed)),
      day: typeof se.day === 'string' ? se.day.slice(0, 10) : '', today: Math.min(SEASON_DAY_CAP, num(se.today)) };
    /* goals reached: id → the day it was claimed (the goal list itself lives in game rules) */
    if (raw.ach && typeof raw.ach === 'object') Object.keys(raw.ach).slice(0, 80).forEach(function (k) {
      if (/^[a-z0-9_]{1,24}$/.test(k) && typeof raw.ach[k] === 'string') s.ach[k] = raw.ach[k].slice(0, 10);
    });
    /* 주말 보스: wk is that weekend's Saturday, last the day of the latest try */
    if (raw.weekend && typeof raw.weekend === 'object' && typeof raw.weekend.wk === 'string') s.weekend = {
      wk: raw.weekend.wk.slice(0, 10), tries: Math.min(9, num(raw.weekend.tries)),
      last: typeof raw.weekend.last === 'string' ? raw.weekend.last.slice(0, 10) : '', won: !!raw.weekend.won };
    if (raw.runClear && typeof raw.runClear === 'object') REGIONS.forEach(function (r) { var v = Math.min(9, num(raw.runClear[r.id])); if (v) s.runClear[r.id] = v; });
    if (Array.isArray(raw.deck)) raw.deck.slice(0, 5).forEach(function (id) { if (BY_ID[id] && !BY_ID[id].keep && s.deck.indexOf(id) < 0) s.deck.push(id); });
    if (raw.owned && typeof raw.owned === 'object') for (var k in raw.owned) if (BY_ID[k] && !BY_ID[k].keep && num(raw.owned[k]) > 0) s.owned[k] = Math.min(999, num(raw.owned[k]));
    if (raw.seen && typeof raw.seen === 'object') for (var j in raw.seen) if (BY_ID[j] && raw.seen[j]) s.seen[j] = 1;
    REGIONS.forEach(function (r) {
      if (raw.sinceNew && typeof raw.sinceNew === 'object') s.sinceNew[r.id] = Math.min(GUARANTEE_EVERY - 1, num(raw.sinceNew[r.id]));
      var d = raw.done && raw.done[r.id];
      if (typeof d === 'string' && ownedCount(s, r.id) === REGION_SIZE) s.done[r.id] = d.slice(0, 10);
    });
    // keepsakes follow the done list: nobody keeps one for an unfinished album
    REGIONS.forEach(function (r) { if (s.done[r.id]) s.owned['k' + r.id] = 1; });
    s.deck = s.deck.filter(function (id) { return s.owned[id] > 0; });
    return s;
  }
  /* an album saved by v1.x (monomint.cardalbum.v1) → a fresh v2 state with
     the old coins plus every old card refunded as coins */
  function migrate(old) {
    var s = newState();
    if (!old || typeof old !== 'object') return s;
    var refund = 0;
    if (old.owned && typeof old.owned === 'object') for (var k in old.owned) refund += oldPrice(k) * Math.min(999, num(old.owned[k]));
    s.coins = (old.coins === undefined ? START_COINS : num(old.coins)) + refund;
    s.refund = refund;
    s.plays = num(old.plays);
    return s;
  }

  function cardsOf(reg) { return BY_REGION[reg] || BY_REGION.kr; }
  function ownedCount(s, reg) {
    var n = 0, list = reg ? cardsOf(reg) : ALL;
    for (var i = 0; i < list.length; i++) if (s.owned[list[i].id] > 0) n++;
    return n;
  }
  function rarityCount(s, reg, r) {
    var have = 0, all = 0;
    cardsOf(reg).forEach(function (c) { if (c.r === r) { all++; if (s.owned[c.id] > 0) have++; } });
    return { have: have, all: all };
  }
  function isDone(s, reg) { return !!s.done[reg]; }
  function dupes(s, id) { return Math.max(0, (s.owned[id] || 0) - 1); }
  function packsToGuarantee(s, reg) { return GUARANTEE_EVERY - (s.sinceNew[reg || s.region] || 0); }
  function priceOf(kind) { return kind === 'premium' ? PREMIUM_PRICE : PACK_PRICE; }
  function setRegion(s, reg) { if (!REG[reg]) return false; s.region = reg; return true; }

  /* Open one pack of `reg` (default: the chosen region). kind 'premium' is the
     300-coin 황금 팩. Cards come back rarest last, like the back of a real
     pack. Returns {reg, kind, cards:[{id,isNew,guaranteed}], guaranteed,
     completed, bonus, keepsake} or null when coins are short. */
  function openPack(s, rnd, reg, kind, today, free) {
    rnd = rnd || Math.random;
    reg = REG[reg] ? reg : s.region;
    kind = kind === 'premium' ? 'premium' : 'basic';
    var price = free ? 0 : priceOf(kind);
    if (s.coins < price) return null;
    var list = cardsOf(reg);
    s.coins -= price;
    var ids = [];
    for (var i = 0; i < PACK_SIZE; i++) {
      var r = rollRarity(rnd, kind === 'premium');
      ids.push(pick(list.filter(function (c) { return c.r === r; }), rnd).id);
    }
    var missing = list.filter(function (c) { return !s.owned[c.id]; });
    var anyNew = ids.some(function (id) { return !s.owned[id]; });
    var guaranteed = false;
    if (!anyNew && missing.length && s.sinceNew[reg] >= GUARANTEE_EVERY - 1) {
      ids[0] = pick(missing, rnd).id;
      guaranteed = true;
    }
    var gIndex = guaranteed ? ids[0] : null;
    ids.sort(function (a, b) { return BY_ID[a].tier - BY_ID[b].tier || BY_ID[a].n - BY_ID[b].n; });
    var out = [], gotNew = false, seenNow = {};
    ids.forEach(function (id) {
      var isNew = !s.owned[id] && !seenNow[id];
      seenNow[id] = 1;
      if (isNew) gotNew = true;
      out.push({ id: id, isNew: isNew, guaranteed: guaranteed && id === gIndex });
    });
    ids.forEach(function (id) { s.owned[id] = Math.min(999, (s.owned[id] || 0) + 1); });
    s.packs += 1;
    s.sinceNew[reg] = gotNew ? 0 : Math.min(GUARANTEE_EVERY - 1, s.sinceNew[reg] + 1);
    var completed = false, bonus = 0, keepsake = null;
    if (!s.done[reg] && ownedCount(s, reg) === REGION_SIZE) {
      s.done[reg] = (today || new Date().toISOString()).slice(0, 10);
      completed = true; bonus = COMPLETE_BONUS; s.coins += bonus;
      keepsake = 'k' + reg; s.owned[keepsake] = 1;
    }
    return { reg: reg, kind: kind, cards: out, guaranteed: guaranteed, completed: completed, bonus: bonus, keepsake: keepsake };
  }

  /* one card given as a reward (not from a pack): counts toward the album like a pulled card */
  function giveCard(s, id, today) {
    var c = BY_ID[id]; if (!c || c.keep) return null;
    var isNew = !s.owned[id];
    s.owned[id] = Math.min(999, (s.owned[id] || 0) + 1);
    s.seen[id] = 1;
    var reg = c.reg, completed = false;
    if (!s.done[reg] && ownedCount(s, reg) === REGION_SIZE) {
      s.done[reg] = (today || new Date().toISOString()).slice(0, 10);
      completed = true; s.coins += COMPLETE_BONUS; s.owned['k' + reg] = 1;
    }
    return { id: id, isNew: isNew, completed: completed };
  }
  /* 7-day check-in: one claim a day, days need not be in a row; day 7 is a free golden pack */
  var ATT_DAYS = 7, ATT_COINS = [20, 30, 40, 50, 60, 80];
  function canAttend(s, today) { return !s.att || s.att.last !== today; }
  function attend(s, rnd, today) {
    if (!canAttend(s, today)) return null;
    var a = s.att || { n: 0, last: '' }, day = a.n + 1;
    s.att = { n: day % ATT_DAYS, last: today };
    if (day < ATT_DAYS) { s.coins += ATT_COINS[day - 1]; return { day: day, coins: ATT_COINS[day - 1] }; }
    return { day: day, coins: 0, pack: openPack(s, rnd, s.region, 'premium', today, true) };
  }

  function sellPrice(id) { return RARITIES[BY_ID[id].tier].sell; }
  function sellOne(s, id) {
    if (!BY_ID[id] || BY_ID[id].keep || dupes(s, id) < 1) return 0;
    s.owned[id] -= 1;
    var p = sellPrice(id);
    s.coins += p; s.sold += 1;
    return p;
  }
  /* sell every duplicate up to 영웅; 전설·신화 go one by one with a confirm */
  function bulkPreview(s, reg) {
    var coins = 0, cards = 0;
    cardsOf(reg || s.region).forEach(function (c) {
      if (c.tier > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      coins += d * sellPrice(c.id); cards += d;
    });
    return { coins: coins, cards: cards };
  }
  function sellAllDupes(s, reg) {
    reg = reg || s.region;
    var got = bulkPreview(s, reg);
    cardsOf(reg).forEach(function (c) {
      if (c.tier > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      if (d > 0) { s.owned[c.id] -= d; s.sold += d; }
    });
    s.coins += got.coins;
    return got;
  }
  /* 카드 교환소: a duplicate becomes shards, shards make one missing card.
     Up to 영웅 can go in bulk; 전설·신화 one at a time from the card. */
  var SHARD_GET = [1, 3, 8, 20, 60, 200];
  var SHARD_COST = [5, 15, 40, 100, 300, 1000];
  var SHARD_MAX = 999999;
  function toShardOne(s, id) {
    var c = BY_ID[id];
    if (!c || c.keep || dupes(s, id) < 1) return 0;
    s.owned[id] -= 1;
    var n = SHARD_GET[c.tier];
    s.shards = Math.min(SHARD_MAX, (s.shards || 0) + n);
    return n;
  }
  function shardPreview(s, reg) {
    var shards = 0, cards = 0;
    cardsOf(reg || s.region).forEach(function (c) {
      if (c.tier > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      shards += d * SHARD_GET[c.tier]; cards += d;
    });
    return { shards: shards, cards: cards };
  }
  function shardAllDupes(s, reg) {
    reg = reg || s.region;
    var got = shardPreview(s, reg);
    cardsOf(reg).forEach(function (c) {
      if (c.tier > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      if (d > 0) s.owned[c.id] -= d;
    });
    s.shards = Math.min(SHARD_MAX, (s.shards || 0) + got.shards);
    return got;
  }
  function craftCost(id) { var c = BY_ID[id]; return c && !c.keep ? SHARD_COST[c.tier] : 0; }
  function canCraft(s, id) {
    var c = BY_ID[id];
    return !!c && !c.keep && !(s.owned[id] > 0) && (s.shards || 0) >= SHARD_COST[c.tier];
  }
  function craft(s, id, today) {
    if (!canCraft(s, id)) return null;
    s.shards -= SHARD_COST[BY_ID[id].tier];
    s.crafted = (s.crafted || 0) + 1;
    return giveCard(s, id, today);
  }
  function miniReward(hits) {
    hits = Math.max(0, Math.min(5, Math.floor(hits) || 0));
    return { coins: MINI_REWARD[hits], grade: MINI_GRADE[hits] };
  }

  /* ---------- 도감 목표: 30 small goals, each a badge and 50–300 coins ----------
     k says what is counted; every count reads a field the save already keeps.
     Labels live in i18n.js as goal.<id>, group names as goal.g.<group>.
     A claimed goal is s.ach[id] = the day it was claimed. */
  var GOALS = [
    { id: 'p1', group: 'pack', k: 'packs', need: 1, coins: 50 },
    { id: 'p10', group: 'pack', k: 'packs', need: 10, coins: 80 },
    { id: 'p50', group: 'pack', k: 'packs', need: 50, coins: 150 },
    { id: 'p100', group: 'pack', k: 'packs', need: 100, coins: 250 },
    { id: 'own10', group: 'own', k: 'own', need: 10, coins: 50 },
    { id: 'own50', group: 'own', k: 'own', need: 50, coins: 80 },
    { id: 'own100', group: 'own', k: 'own', need: 100, coins: 120 },
    { id: 'own200', group: 'own', k: 'own', need: 200, coins: 180 },
    { id: 'own300', group: 'own', k: 'own', need: 300, coins: 240 },
    { id: 'own400', group: 'own', k: 'own', need: 400, coins: 300 },
    { id: 'rare1', group: 'tier', k: 'tier', tier: 2, need: 1, coins: 50 },
    { id: 'hero1', group: 'tier', k: 'tier', tier: 3, need: 1, coins: 80 },
    { id: 'legend1', group: 'tier', k: 'tier', tier: 4, need: 1, coins: 150 },
    { id: 'myth1', group: 'tier', k: 'tier', tier: 5, need: 1, coins: 250 },
    { id: 'reg1', group: 'album', k: 'done', need: 1, coins: 150 },
    { id: 'reg3', group: 'album', k: 'done', need: 3, coins: 200 },
    { id: 'reg5', group: 'album', k: 'done', need: 5, coins: 250 },
    { id: 'reg10', group: 'album', k: 'done', need: 10, coins: 300 },
    { id: 'duel1', group: 'duel', k: 'stage', need: 1, coins: 50 },
    { id: 'duel10', group: 'duel', k: 'stage', need: 10, coins: 100 },
    { id: 'duel20', group: 'duel', k: 'stage', need: 20, coins: 180 },
    { id: 'duel30', group: 'duel', k: 'stage', need: 30, coins: 300 },
    { id: 'run1', group: 'run', k: 'runReg', need: 1, coins: 80 },
    { id: 'run5', group: 'run', k: 'runReg', need: 5, coins: 180 },
    { id: 'run10', group: 'run', k: 'runReg', need: 10, coins: 300 },
    { id: 'day1', group: 'event', k: 'dailyWins', need: 1, coins: 60 },
    { id: 'day7', group: 'event', k: 'dailyWins', need: 7, coins: 200 },
    { id: 'wk1', group: 'event', k: 'weekendWins', need: 1, coins: 150 },
    { id: 'craft1', group: 'play', k: 'crafted', need: 1, coins: 60 },
    { id: 'mini10', group: 'play', k: 'plays', need: 10, coins: 60 }
  ];
  var GOAL = {};
  GOALS.forEach(function (g) { GOAL[g.id] = g; });
  function goalCount(s, g) {
    switch (g.k) {
      case 'own': return ownedCount(s);
      case 'tier': var n = 0; for (var id in s.owned) if (s.owned[id] > 0 && BY_ID[id] && !BY_ID[id].keep && BY_ID[id].tier === g.tier) n++; return n;
      case 'done': return Object.keys(s.done || {}).length;
      case 'runReg': return Object.keys(s.runClear || {}).filter(function (r) { return s.runClear[r] > 0; }).length;
      default: return num(s[g.k]);
    }
  }
  function goalProgress(s, g) {
    g = typeof g === 'string' ? GOAL[g] : g;
    var have = Math.min(g.need, goalCount(s, g));
    return { have: have, need: g.need, done: have >= g.need };
  }
  function goalClaimed(s, id) { return !!(s.ach && s.ach[id]); }
  function goalsReady(s) {
    return GOALS.filter(function (g) { return !goalClaimed(s, g.id) && goalProgress(s, g).done; }).map(function (g) { return g.id; });
  }
  function goalsClaimed(s) { return GOALS.filter(function (g) { return goalClaimed(s, g.id); }).length; }
  function claimGoal(s, id, today) {
    var g = GOAL[id];
    if (!g || goalClaimed(s, id) || !goalProgress(s, g).done) return 0;
    s.ach = s.ach || {};
    s.ach[id] = (today || new Date().toISOString()).slice(0, 10);
    s.coins += g.coins;
    return g.coins;
  }

  /* ten packs in one go: exactly ten openPack calls, so odds, the 10-pack guarantee,
     the price and the completion bonus are the same as ten single packs */
  var TEN = 10;
  function openTen(s, rnd, reg, today) {
    if (s.coins < PACK_PRICE * TEN) return null;
    var out = [];
    for (var i = 0; i < TEN; i++) {
      var r = openPack(s, rnd, reg, 'basic', today);
      if (!r) break;
      out.push(r);
    }
    return out;
  }

  /* ---------- 지역 세트 효과: 10·20·30·40 different cards of a region ----------
     A small lift for your own cards of that region. Duel: attack and health.
     Hand battle and expeditions: chips. Economy values are not touched. */
  var SET_STEP = 10, SET_DUEL = 0.02, SET_CHIP = 0.03;
  function setTier(s, reg) { return Math.min(4, Math.floor(ownedCount(s, reg) / SET_STEP)); }
  function setBonus(s, reg) {
    if (!REG[reg]) return { tier: 0, duel: 0, chip: 0, have: 0, next: SET_STEP };
    var have = ownedCount(s, reg), tier = Math.min(4, Math.floor(have / SET_STEP));
    return { tier: tier, duel: tier * SET_DUEL, chip: tier * SET_CHIP, have: have, next: tier >= 4 ? 0 : (tier + 1) * SET_STEP };
  }

  /* ---------- 4주 시즌 길: 30 free steps, stars from playing ---------- */
  var SEASON_DAYS = 28, SEASON_TIERS = 30, SEASON_PER_TIER = 3, SEASON_DAY_CAP = 6;
  var SEASON_STARS_MAX = SEASON_TIERS * SEASON_PER_TIER;
  var SEASON_ANCHOR = Date.UTC(2026, 0, 5);   /* a Monday */
  function dayNumber(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || '');
    return m ? Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - SEASON_ANCHOR) / 86400000) : 0;
  }
  function seasonId(date) { return Math.floor(dayNumber(date) / SEASON_DAYS); }
  function seasonDaysLeft(date) { return SEASON_DAYS - (((dayNumber(date) % SEASON_DAYS) + SEASON_DAYS) % SEASON_DAYS); }
  /* the running season. A clock set back keeps the saved one, so steps can't be claimed twice. */
  function season(s, date) {
    var id = seasonId(date), cur = s.season;
    if (!cur || id > cur.id) cur = s.season = { id: id, stars: 0, claimed: 0, day: '', today: 0 };
    return cur;
  }
  function addStars(s, n, date) {
    var se = season(s, date), d = String(date).slice(0, 10);
    if (se.day !== d) { if (d < se.day) return 0; se.day = d; se.today = 0; }
    var got = Math.max(0, Math.min(Math.floor(n) || 0, SEASON_DAY_CAP - se.today, SEASON_STARS_MAX - se.stars));
    se.stars += got; se.today += got;
    return got;
  }
  /* what step i (1..30) gives */
  function seasonReward(i) {
    if (i === SEASON_TIERS) return { pack: 1 };
    if (i % 10 === 0) return { shards: 40 };
    if (i % 5 === 0) return { coins: 50 };
    if (i % 2 === 0) return { coins: 20 };
    return { shards: 5 };
  }
  function seasonReady(s, date) {
    var se = season(s, date);
    return Math.max(0, Math.floor(se.stars / SEASON_PER_TIER) - se.claimed);
  }
  /* claim every step reached; returns the totals (and the free 황금 팩 of step 30) */
  function claimSeason(s, rnd, date) {
    var n = seasonReady(s, date);
    if (!n) return null;
    var se = s.season, out = { steps: n, coins: 0, shards: 0, pack: null };
    for (var k = 0; k < n; k++) {
      var w = seasonReward(++se.claimed);
      if (w.coins) { s.coins += w.coins; out.coins += w.coins; }
      if (w.shards) { s.shards = Math.min(SHARD_MAX, (s.shards || 0) + w.shards); out.shards += w.shards; }
      if (w.pack) out.pack = openPack(s, rnd, s.region, 'premium', date, true);
    }
    return out;
  }

  /* art(id) → full picture; art(id, true) → silhouette only (album).
     Every call gets its own gradient ids: the same card is often on two
     screens at once, and a gradient defined inside a hidden screen
     (display:none) would paint nothing for the visible copy. */
  var UID = 0;
  function uniq(svg) {
    var u = '_' + (++UID).toString(36);
    return svg.replace(/id="(c[a-z0-9]+)"/g, 'id="$1' + u + '"').replace(/url\(#(c[a-z0-9]+)\)/g, 'url(#$1' + u + ')');
  }
  function art(id, bare, style) { var c = BY_ID[id]; return c ? uniq(ART.draw(c, bare, style)) : ''; }
  function frame(id) { var c = BY_ID[id]; return c ? uniq(ART.frame(c)) : ''; }
  function back() { return uniq(ART.back()); }

  function claimAllGoals(s, today) {
    var out = { ids: [], coins: 0 };
    goalsReady(s).forEach(function (id) { var n = claimGoal(s, id, today); if (n) { out.ids.push(id); out.coins += n; } });
    return out;
  }

  var API = {
    TEN: TEN, openTen: openTen, setTier: setTier, setBonus: setBonus, SET_STEP: SET_STEP, claimAllGoals: claimAllGoals,
    SEASON_DAYS: SEASON_DAYS, SEASON_TIERS: SEASON_TIERS, SEASON_PER_TIER: SEASON_PER_TIER, SEASON_DAY_CAP: SEASON_DAY_CAP,
    seasonId: seasonId, seasonDaysLeft: seasonDaysLeft, season: season, addStars: addStars, seasonReward: seasonReward, seasonReady: seasonReady, claimSeason: claimSeason,
    VERSION: VERSION, RARITIES: RARITIES, R_INDEX: R_INDEX, ELEMENTS: ELEMENTS, EL_ORDER: EL_ORDER, ADVANTAGE: ADVANTAGE, DISADVANTAGE: DISADVANTAGE,
    SKILLS: SKILLS, SKILL_COOLDOWN: SKILL_COOLDOWN, REGIONS: REGIONS, REG: REG, REGION_SIZE: REGION_SIZE, PAL: PAL,
    ALL: ALL, BY_ID: BY_ID, BY_REGION: BY_REGION, KEEPSAKES: KEEPSAKES, keepsakeOf: keepsakeOf,
    PACK_PRICE: PACK_PRICE, PREMIUM_PRICE: PREMIUM_PRICE, PACK_SIZE: PACK_SIZE, START_COINS: START_COINS,
    GUARANTEE_EVERY: GUARANTEE_EVERY, COMPLETE_BONUS: COMPLETE_BONUS, MINI_REWARD: MINI_REWARD,
    matchup: matchup, mulberry32: mulberry32, rollRarity: rollRarity, newState: newState, sanitize: sanitize, migrate: migrate, oldPrice: oldPrice,
    cardsOf: cardsOf, ownedCount: ownedCount, rarityCount: rarityCount, isDone: isDone, dupes: dupes, packsToGuarantee: packsToGuarantee,
    priceOf: priceOf, setRegion: setRegion, openPack: openPack, giveCard: giveCard,
    ATT_DAYS: ATT_DAYS, ATT_COINS: ATT_COINS, canAttend: canAttend, attend: attend, sellPrice: sellPrice, sellOne: sellOne,
    bulkPreview: bulkPreview, sellAllDupes: sellAllDupes, miniReward: miniReward,
    SHARD_GET: SHARD_GET, SHARD_COST: SHARD_COST, toShardOne: toShardOne, shardPreview: shardPreview, shardAllDupes: shardAllDupes,
    craftCost: craftCost, canCraft: canCraft, craft: craft, art: art, frame: frame, back: back,
    GOALS: GOALS, GOAL: GOAL, goalProgress: goalProgress, goalsReady: goalsReady, goalsClaimed: goalsClaimed, claimGoal: claimGoal
  };
  if (NODE) module.exports = API;
  else root.MMCards = API;
})(typeof window !== 'undefined' ? window : this);
