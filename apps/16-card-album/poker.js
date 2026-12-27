/* MonoMint · NO.16 세계 신화 카드 — 족보 배틀 (v2.6.0)
   A one-player hand battle with the cards you own. Each round a monster from
   one region stands in front of you with a pool of health. You hold 8 cards,
   play 1–5 of them as a hand, and the hand's score hits the monster. Four
   plays and three swaps a round; bring its health to zero to win.

   Every one of the 400 cards can be played: a card's rarity is its rank,
   its element and its region are its suits, its skill becomes a scoring
   bonus, and every copy you own levels it up. Cards you don't own yet can
   still turn up as borrowed cards (half chips) so a small album can play.

   Score = chips × mult. Only the cards that make the hand score chips; their
   skills then add chips or mult. Pure logic, no DOM: game.js draws it and
   tools/monomint/tests check it in node. */
(function (root) {
  'use strict';
  var NODE = typeof module === 'object' && module.exports;
  var C = NODE ? require('./cards.js') : root.MMCards;

  var HAND_SIZE = 8, PLAYS = 4, SWAPS = 3, MAX_PLAY = 5, DECK_MIN = 30, STAGES = 30;
  var CYCLE = ['water', 'fire', 'spirit', 'earth', 'storm'];   /* each beats the next */
  var TIER_CHIPS = [10, 18, 30, 50, 80, 130];

  /* the hands, weakest first; mult is the hand's base multiplier */
  var HANDS = [
    { id: 'high',  mult: 1,  ko: '하이 카드',     en: 'High card',        kd: '가장 높은 등급 1장',            ed: 'Your best card alone' },
    { id: 'pair',  mult: 2,  ko: '페어',          en: 'Pair',             kd: '같은 등급 2장',                 ed: 'Two of one rarity' },
    { id: 'two',   mult: 3,  ko: '투 페어',       en: 'Two pairs',        kd: '같은 등급 2장 + 2장',           ed: 'Two pairs of rarities' },
    { id: 'kin3',  mult: 3,  ko: '같은 고향',     en: 'Kinfolk',          kd: '같은 지역 3장',                 ed: 'Three from one region' },
    { id: 'trip',  mult: 4,  ko: '트리플',        en: 'Three of a kind',  kd: '같은 등급 3장',                 ed: 'Three of one rarity' },
    { id: 'chain', mult: 5,  ko: '상성 사슬',     en: 'Element chain',    kd: '서로 다른 속성 4장',            ed: 'Four different elements' },
    { id: 'flush', mult: 6,  ko: '한 속성',       en: 'One element',      kd: '같은 속성 5장',                 ed: 'Five of one element' },
    { id: 'full',  mult: 7,  ko: '풀 하우스',     en: 'Full house',       kd: '같은 등급 3장 + 2장',           ed: 'Three and two of rarities' },
    { id: 'kin5',  mult: 8,  ko: '고향 잔치',     en: 'Homecoming',       kd: '같은 지역 5장',                 ed: 'Five from one region' },
    { id: 'cycle', mult: 9,  ko: '오행 순환',     en: 'Full cycle',       kd: '다섯 속성이 모두 1장씩',        ed: 'One of each element' },
    { id: 'stair', mult: 10, ko: '등급 계단',     en: 'Rarity stairs',    kd: '이어지는 등급 5장',             ed: 'Five rarities in a row' },
    { id: 'quad',  mult: 12, ko: '포 카드',       en: 'Four of a kind',   kd: '같은 등급 4장',                 ed: 'Four of one rarity' },
    { id: 'royal', mult: 20, ko: '신화의 연회',   en: 'Mythic feast',     kd: '같은 속성 5장, 모두 영웅 이상', ed: 'Five of one element, all Super Rare or higher' }
  ];
  var HAND = {}; HANDS.forEach(function (x, i) { x.rank = i; HAND[x.id] = x; });

  /* the skill each card already has, read as a scoring bonus */
  var EFFECTS = {
    blast:   { ko: '칩 +30',                          en: '+30 chips' },
    pierce:  { ko: '배수 +2, 상성 불리 무시',          en: '+2 mult, ignores a bad matchup' },
    multi:   { ko: '이 카드 칩을 두 번 셈',            en: 'Counts its chips twice' },
    execute: { ko: '상대 체력 40% 아래면 배수 ×1.5',   en: '×1.5 mult when the foe is under 40%' },
    burn:    { ko: '낸 불 카드마다 배수 +1',           en: '+1 mult for each fire card played' },
    poison:  { ko: '낸 카드마다 칩 +12',               en: '+12 chips for each card played' },
    stun:    { ko: '배수 +2',                          en: '+2 mult' },
    curse:   { ko: '배수 ×1.2',                        en: '×1.2 mult' },
    drain:   { ko: '남은 교체마다 칩 +10',             en: '+10 chips for each swap left' },
    rage:    { ko: '배수 +4',                          en: '+4 mult' },
    dodge:   { ko: '칩 +25',                           en: '+25 chips' },
    shield:  { ko: '하이 카드일 때 배수 ×2',           en: '×2 mult on a high card' },
    heal:    { ko: '교체 +1',                          en: '+1 swap' },
    reflect: { ko: '가장 센 다른 카드 칩의 절반 +',    en: '+half the chips of your strongest other card' },
    revive:  { ko: '라운드에 한 번 내기 +1',           en: '+1 play, once a round' }
  };

  /* boss rounds every fifth stage */
  var RULES = {
    5:  { id: 'noSwap', ko: '교체 없음',                     en: 'No swaps' },
    10: { id: 'hand7',  ko: '손패 7장',                      en: '7 cards in hand' },
    15: { id: 'same',   ko: '상대와 같은 속성은 칩 절반',     en: 'Cards of the foe’s element score half' },
    20: { id: 'play3',  ko: '내기 3번',                      en: '3 plays' },
    25: { id: 'small',  ko: '하이 카드·페어는 배수 1',        en: 'High card and pair score ×1' },
    30: { id: 'final',  ko: '손패 7장 · 내기 3번',            en: '7 cards in hand · 3 plays' }
  };

  function round10(n) { return Math.round(n / 10) * 10; }
  function target(n) { return round10(260 * Math.pow(1.18, n - 1)); }
  function reward(n, first) { var r = 30 + n * 6; return first ? r : Math.ceil(r / 3); }
  function ruleOf(n) { return RULES[n] || null; }

  /* the monster of stage n: regions take turns, rarer foes later, bosses on every fifth */
  function foeOf(n) {
    var reg = C.REGIONS[(n - 1) % C.REGIONS.length].id, list = C.cardsOf(reg);
    var tier = n === STAGES ? 5 : n % 5 === 0 ? Math.min(4, 2 + Math.floor(n / 10)) : Math.min(3, Math.floor((n - 1) / 7));
    var pool = list.filter(function (c) { return c.tier === tier; });
    return pool[(n * 7) % pool.length];
  }

  function level(st, id) { return Math.min(8, Math.max(0, (st.owned[id] || 0) - 1)); }
  function regionDone(st, reg) { return !!(st.done && st.done[reg]); }

  /* your deck: every card you own once (copies level it up), topped up with borrowed cards */
  function buildDeck(st, rnd, n, reg) {
    var deck = [], have = {};
    C.ALL.forEach(function (c) { if (!c.keep && st.owned[c.id] > 0) { deck.push({ id: c.id, lent: false }); have[c.id] = 1; } });
    var foeReg = reg || foeOf(n).reg, pool = C.ALL.filter(function (c) { return !c.keep && !have[c.id] && c.tier <= 2; });
    var near = pool.filter(function (c) { return c.reg === foeReg; });
    while (deck.length < DECK_MIN && pool.length) {
      var from = near.length && rnd() < 0.4 ? near : pool, c = from[Math.floor(rnd() * from.length) % from.length];
      deck.push({ id: c.id, lent: true }); have[c.id] = 1;
      pool = pool.filter(function (x) { return x.id !== c.id; }); near = near.filter(function (x) { return x.id !== c.id; });
    }
    for (var i = deck.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    return deck;
  }

  /* opt (from an expedition): foe, rule, hpMul, relics, plusPlay, plusSwap */
  function newRound(st, rnd, n, opt) {
    opt = opt || {};
    var rule = opt.rule !== undefined ? (opt.rule ? { id: opt.rule } : null) : ruleOf(n);
    var foe = opt.foe ? C.BY_ID[opt.foe] : foeOf(n), hp = round10(target(n) * (opt.hpMul || 1));
    var relics = opt.relics || [], has = function (id) { return relics.indexOf(id) >= 0; };
    var r = {
      n: n, foe: foe.id, hp: hp, maxHp: hp, rule: rule ? rule.id : null, relics: relics.slice(),
      handSize: (rule && (rule.id === 'hand7' || rule.id === 'final') ? 7 : HAND_SIZE) + (has('pouch') ? 1 : 0),
      plays: (rule && (rule.id === 'play3' || rule.id === 'final') ? 3 : PLAYS) + (has('robe') ? 1 : 0) + (opt.plusPlay || 0),
      swaps: (rule && rule.id === 'noSwap' ? 0 : SWAPS) + (has('bell') ? 1 : 0) + (opt.plusSwap || 0),
      chipBoost: opt.chipBoost || 1,
      deck: buildDeck(st, rnd, n, foe.reg), hand: [], used: [], revived: false, log: [], over: null
    };
    draw(r);
    return r;
  }
  function draw(r) { while (r.hand.length < r.handSize && r.deck.length) r.hand.push(r.deck.shift()); }

  /* which hand do these cards make, and which of them score? */
  function judge(cards) {
    var n = cards.length, byTier = {}, byEl = {}, byReg = {};
    cards.forEach(function (c) {
      (byTier[c.tier] = byTier[c.tier] || []).push(c);
      (byEl[c.el] = byEl[c.el] || []).push(c);
      (byReg[c.reg] = byReg[c.reg] || []).push(c);
    });
    function groups(m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.length - a.length || b[0].tier - a[0].tier; }); }
    var gt = groups(byTier), ge = groups(byEl), gr = groups(byReg);
    var best = null;
    function take(id, list) { if (!best || HAND[id].rank > HAND[best.id].rank) best = { id: id, cards: list }; }
    if (!n) return { id: 'high', cards: [] };
    var top = cards.slice().sort(function (a, b) { return b.tier - a.tier || b.atk - a.atk; })[0];
    take('high', [top]);
    if (gt[0].length >= 2) take('pair', gt[0].slice(0, 2));
    if (gt.length > 1 && gt[0].length >= 2 && gt[1].length >= 2) take('two', gt[0].slice(0, 2).concat(gt[1].slice(0, 2)));
    if (gr[0].length >= 3) take('kin3', gr[0].slice(0, gr[0].length >= 5 ? 5 : gr[0].length));
    if (gt[0].length >= 3) take('trip', gt[0].slice(0, 3));
    if (ge.length >= 4) take('chain', ge.slice(0, 4).map(function (g) { return g[0]; }));
    if (n === 5 && ge[0].length === 5) take('flush', cards.slice());
    if (gt.length > 1 && gt[0].length >= 3 && gt[1].length >= 2) take('full', gt[0].slice(0, 3).concat(gt[1].slice(0, 2)));
    if (n === 5 && gr[0].length === 5) take('kin5', cards.slice());
    if (n === 5 && ge.length === 5) take('cycle', cards.slice());
    if (n === 5 && gt.length === 5) {
      var ts = cards.map(function (c) { return c.tier; }).sort();
      if (ts[4] - ts[0] === 4) take('stair', cards.slice());
    }
    if (gt[0].length >= 4) take('quad', gt[0].slice(0, 4));
    if (n === 5 && ge[0].length === 5 && cards.every(function (c) { return c.tier >= 3; })) take('royal', cards.slice());
    return best;
  }

  /* the whole score of a play, step by step so the page can count it up */
  function score(st, r, picks) {
    var cards = picks.map(function (p) { return C.BY_ID[p.id]; }), lent = {};
    picks.forEach(function (p) { lent[p.id] = p.lent; });
    var j = judge(cards), H = HAND[j.id], foe = C.BY_ID[r.foe];
    var mult = H.mult, rel = r.relics || [], has = function (id) { return rel.indexOf(id) >= 0; };
    if (r.rule === 'small' && (j.id === 'high' || j.id === 'pair')) mult = 1;
    var collected = st.owned ? Object.keys(st.owned).filter(function (k) { return C.BY_ID[k] && !C.BY_ID[k].keep; }).length : 0;
    var albumBoost = 1 + Math.floor(collected / 4) / 100;   /* +1% chips for every 4 cards in the album */
    var steps = [], chips = 0, adds = 0, times = 1, perCard = {};
    var fireN = cards.filter(function (c) { return c.el === 'fire'; }).length;
    j.cards.forEach(function (c) {
      var base = TIER_CHIPS[c.tier] * (1 + 0.25 * level(st, c.id)) * (lent[c.id] ? 0.5 : 1);
      if (!lent[c.id] && st.owned) base *= 1 + C.setBonus(st, c.reg).chip;   /* 지역 세트 효과 */
      var m = C.matchup(c.el, foe.el), why = '';
      if (m < 1 && c.skill === 'pierce') m = 1;
      if (r.rule === 'same' && c.el === foe.el) m *= 0.5;
      if (m > 1 && has('feather')) m *= 1.5;
      var v = Math.round(base * m * albumBoost * (r.chipBoost || 1));
      if (c.skill === 'multi') v *= 2;
      perCard[c.id] = v; chips += v;
      if (m > 1) why = 'adv'; else if (m < 1) why = 'weak';
      steps.push({ kind: 'card', id: c.id, chips: v, why: why });
    });
    /* skills of the scoring cards */
    j.cards.forEach(function (c) {
      var s = c.skill, add = 0, x = 1;
      if (s === 'blast') add = 30;
      else if (s === 'dodge') add = 25;
      else if (s === 'poison') add = 12 * cards.length;
      else if (s === 'drain') add = 10 * r.swaps;
      else if (s === 'reflect') { var others = j.cards.filter(function (o) { return o.id !== c.id; }).map(function (o) { return perCard[o.id]; }); add = others.length ? Math.round(Math.max.apply(null, others) / 2) : 0; }
      var am = 0;
      if (s === 'pierce' || s === 'stun') am = 2;
      else if (s === 'rage') am = 4;
      else if (s === 'burn') am = fireN;
      if (s === 'curse') x = 1.2;
      else if (s === 'execute' && r.hp < r.maxHp * 0.4) x = 1.5;
      else if (s === 'shield' && j.id === 'high') x = 2;
      if (regionDone(st, c.reg)) am += 2;   /* a finished album lifts its own cards */
      chips += add; adds += am; times *= x;
      if (add || am || x !== 1 || s === 'heal' || s === 'revive') steps.push({ kind: 'skill', id: c.id, skill: s, chips: add, mult: am, times: x });
    });
    /* charms carried on an expedition */
    if (has('club')) { chips += 25; steps.push({ kind: 'relic', relic: 'club', chips: 25 }); }
    if (has('pearl')) { adds += 2; steps.push({ kind: 'relic', relic: 'pearl', mult: 2 }); }
    if (has('map') && (j.id === 'kin3' || j.id === 'kin5')) { adds += 3; steps.push({ kind: 'relic', relic: 'map', mult: 3 }); }
    if (has('scale') && (j.id === 'flush' || j.id === 'cycle' || j.id === 'royal' || j.id === 'chain')) { adds += 4; steps.push({ kind: 'relic', relic: 'scale', mult: 4 }); }
    if (has('ledger') && (j.id === 'high' || j.id === 'pair')) { times *= 3; steps.push({ kind: 'relic', relic: 'ledger', times: 3 }); }
    var total = Math.round(chips * (mult + adds) * times);
    return { hand: j.id, cards: j.cards.map(function (c) { return c.id; }), chips: chips, mult: Math.round((mult + adds) * times * 10) / 10, total: total, steps: steps };
  }

  /* play the picked hand positions: hit the foe, draw back up, maybe end the round */
  function play(st, r, idx) {
    if (r.over || !idx.length || idx.length > MAX_PLAY || r.plays < 1) return null;
    var picks = idx.map(function (i) { return r.hand[i]; }).filter(Boolean);
    var res = score(st, r, picks);
    r.plays -= 1;
    res.cards.forEach(function (id) {
      var c = C.BY_ID[id];
      if (c.skill === 'heal') r.swaps += 1;
      if (c.skill === 'revive' && !r.revived) { r.revived = true; r.plays += 1; }
    });
    r.hp = Math.max(0, r.hp - res.total);
    r.hand = r.hand.filter(function (_, i) { return idx.indexOf(i) < 0; });
    r.used = r.used.concat(picks);
    draw(r);
    r.log.push(res);
    if (r.hp <= 0) r.over = 'win';
    else if (r.plays < 1 || !r.hand.length) r.over = 'lose';
    return res;
  }
  function swap(r, idx) {
    if (r.over || r.swaps < 1 || !idx.length || idx.length > MAX_PLAY) return false;
    r.swaps -= 1;
    var out = idx.map(function (i) { return r.hand[i]; });
    r.hand = r.hand.filter(function (_, i) { return idx.indexOf(i) < 0; });
    r.used = r.used.concat(out);
    draw(r);
    return true;
  }
  /* bank the outcome: first clear pays full, a repeat a third, a loss nothing */
  function settle(st, r) {
    if (r.over !== 'win') { st.pokerPlays = (st.pokerPlays || 0) + 1; return 0; }
    var first = r.n > (st.pokerStage || 0), got = reward(r.n, first);
    if (first) st.pokerStage = r.n;
    st.coins += got; st.pokerPlays = (st.pokerPlays || 0) + 1;
    var best = r.log.reduce(function (m, x) { return Math.max(m, x.total); }, 0);
    st.pokerBest = Math.max(st.pokerBest || 0, best);
    return got;
  }

  /* ---------- 신화 원정: a branching map of one region ---------- */
  var RELICS = {
    club:    { price: 45, ko: '도깨비 방망이', en: 'Goblin Club',      kd: '낼 때마다 칩 +25',                 ed: '+25 chips on every play' },
    pearl:   { price: 60, ko: '여의주',        en: 'Wish Pearl',       kd: '배수 +2',                          ed: '+2 mult' },
    bell:    { price: 40, ko: '해태 방울',     en: 'Haetae Bell',      kd: '전투마다 교체 +1',                 ed: '+1 swap every battle' },
    robe:    { price: 65, ko: '날개옷',        en: 'Feather Robe',     kd: '전투마다 내기 +1',                 ed: '+1 play every battle' },
    pouch:   { price: 55, ko: '복주머니',      en: 'Lucky Pouch',      kd: '손패 +1장',                        ed: '+1 card in hand' },
    map:     { price: 40, ko: '고향 지도',     en: 'Homeland Map',     kd: '같은 고향·고향 잔치 배수 +3',     ed: '+3 mult on Kinfolk and Homecoming' },
    scale:   { price: 50, ko: '무지개 비늘',   en: 'Rainbow Scale',    kd: '속성 족보 배수 +4',                ed: '+4 mult on element hands' },
    ledger:  { price: 45, ko: '저승 명부',     en: 'Underworld Ledger', kd: '하이 카드·페어 배수 ×3',          ed: '×3 mult on high card and pair' },
    feather: { price: 55, ko: '불새 깃털',     en: 'Firebird Feather', kd: '상성 유리 카드 칩 ×1.5',           ed: '×1.5 chips on cards with the edge' },
    purse:   { price: 35, ko: '엽전 꾸러미',   en: 'Coin Purse',       kd: '전투에서 이기면 엽전 +15',         ed: '+15 coins of the road per win' }
  };
  var RELIC_IDS = Object.keys(RELICS);
  /* events: two choices each, written as plain effects */
  var EVENTS = {
    goblin: { a: { relic: 1, hpMul: 1.15 }, b: { gold: -15, plusPlay: 1 } },
    fox:    { a: { gold: -20, relic: 1 }, b: { gold: 15 } },
    well:   { a: { gold: -30, relic: 1 }, b: { plusSwap: 2 } },
    elder:  { a: { gold: 25 }, b: { chipBoost: 1.2 } },
    pass:   { a: { gold: -10 }, b: { gold: 40, hpMul: 1.25 } }
  };
  var EVENT_IDS = Object.keys(EVENTS);
  var ROWS = 6;   /* rows 0..5, then the boss */

  function runDiff(st, reg) { return Math.min(9, (st.runClear && st.runClear[reg]) || 0); }
  function runReward(d, first) { return 100 + 25 * d + (first ? 80 : 0); }
  function makeMap(rnd) {
    var rows = [];
    for (var k = 0; k < ROWS; k++) {
      var w = k === 0 ? 1 : 2 + (rnd() < 0.5 ? 1 : 0), row = [];
      for (var i = 0; i < w; i++) {
        var t = 'fight';
        if (k > 0) { var x = rnd(); t = x < 0.48 ? 'fight' : x < 0.72 ? 'event' : x < 0.88 ? 'shop' : 'spring'; }
        row.push({ t: t, next: [] });
      }
      rows.push(row);
    }
    if (!rows[3].some(function (n) { return n.t === 'shop'; })) rows[3][rows[3].length - 1].t = 'shop';
    if (!rows[ROWS - 1].some(function (n) { return n.t === 'fight'; })) rows[ROWS - 1][0].t = 'fight';
    rows.push([{ t: 'boss', next: [] }]);
    /* each node links to the one or two nearest nodes of the next row, and every node is reachable */
    for (var r = 0; r < rows.length - 1; r++) {
      var a = rows[r], b = rows[r + 1];
      a.forEach(function (node, i) {
        var pos = a.length === 1 ? (b.length - 1) / 2 : i * (b.length - 1) / (a.length - 1);
        var lo = Math.floor(pos), hi = Math.ceil(pos);
        node.next = lo === hi ? [lo] : [lo, hi];
        if (b.length > a.length && rnd() < 0.5 && hi + 1 < b.length && a.length > 1) node.next.push(hi + 1);
      });
      b.forEach(function (_, j) { if (!a.some(function (n) { return n.next.indexOf(j) >= 0; })) a[Math.min(a.length - 1, Math.round(j * (a.length - 1) / Math.max(1, b.length - 1)))].next.push(j); });
      a.forEach(function (n) { n.next = n.next.filter(function (x, i, arr) { return arr.indexOf(x) === i; }).sort(); });
    }
    return rows;
  }
  /* ---------- 오늘의 원정: the same map, foes and boss for everyone on a date ---------- */
  var DAILY_D = 2, DAILY_COINS = 150;
  function hashStr(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function dailyPlan(date) {
    var h = hashStr('monomint-daily-' + date), reg = C.REGIONS[h % C.REGIONS.length].id;
    var pool = C.cardsOf(reg).filter(function (c) { return c.tier >= 2 && c.tier <= 4; });
    return { date: date, reg: reg, boss: pool[(h >>> 7) % pool.length].id, seed: h, d: DAILY_D, coins: DAILY_COINS };
  }
  /* one try a day: starting it uses the day's try, win or lose */
  function dailyOpen(st, date) { return !(st.daily && st.daily.date === date); }
  function newDailyRun(st, date) {
    if (!dailyOpen(st, date)) return null;
    var p = dailyPlan(date);
    st.daily = { date: date, best: 0, won: false };
    return { v: 1, reg: p.reg, d: p.d, map: makeMap(C.mulberry32(p.seed)), row: -1, col: 0, gold: 20, relics: [], next: {}, over: null, shop: null, event: null, fights: 0,
      daily: date, boss: p.boss, seed: p.seed };
  }
  /* ---------- 주말 보스: on Saturday and Sunday a harder road to a region's 신화, one try a day ---------- */
  var WEEKEND_D = 4, WEEKEND_TRIES = 2;
  function ymd(t) { return new Date(t).toISOString().slice(0, 10); }
  function dayParts(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return { t: t, dow: new Date(t).getUTCDay() };
  }
  /* the Saturday of the weekend that date is in, or null on a weekday */
  function weekendKey(date) {
    var p = dayParts(date);
    if (!p || (p.dow !== 6 && p.dow !== 0)) return null;
    return ymd(p.t - (p.dow === 0 ? 86400000 : 0));
  }
  /* the Saturday of this weekend, or of the coming one on a weekday */
  function nextWeekend(date) {
    var p = dayParts(date);
    if (!p) return null;
    return weekendKey(date) || ymd(p.t + (6 - p.dow) * 86400000);
  }
  function weekendPlan(wk) {
    var h = hashStr('monomint-weekend-' + wk), reg = C.REGIONS[h % C.REGIONS.length].id;
    var top = C.cardsOf(reg).filter(function (c) { return c.tier === 5; });
    return { wk: wk, reg: reg, boss: top[top.length - 1].id, seed: h, d: WEEKEND_D };
  }
  /* open on a weekend day, until the boss falls, once a day (so two tries a weekend) */
  function weekendOpen(st, date) {
    var wk = weekendKey(date), w = st.weekend;
    if (!wk) return false;
    if (!w || w.wk !== wk) return true;
    return !w.won && w.last !== date && (w.tries || 0) < WEEKEND_TRIES;
  }
  function newWeekendRun(st, date) {
    if (!weekendOpen(st, date)) return null;
    var wk = weekendKey(date), p = weekendPlan(wk), w = st.weekend && st.weekend.wk === wk ? st.weekend : null;
    st.weekend = { wk: wk, tries: (w ? w.tries || 0 : 0) + 1, last: date, won: false };
    return { v: 1, reg: p.reg, d: p.d, map: makeMap(C.mulberry32(p.seed)), row: -1, col: 0, gold: 20, relics: [], next: {}, over: null, shop: null, event: null, fights: 0,
      weekend: wk, boss: p.boss, seed: p.seed };
  }
  function newRun(st, rnd, reg) {
    var d = runDiff(st, reg);
    return { v: 1, reg: reg, d: d, map: makeMap(rnd), row: -1, col: 0, gold: 20, relics: [], next: {}, over: null, shop: null, event: null, fights: 0 };
  }
  /* the nodes you may step onto now */
  function choices(run) {
    if (run.row < 0) return [0];
    var node = run.map[run.row][run.col];
    return node ? node.next.slice() : [];
  }
  /* the battle number of a row: deeper rows and harder runs hit harder */
  function fightN(run, row) { return Math.min(STAGES, 1 + row * 2 + run.d * 2); }
  function bossN(run) { return Math.min(STAGES, 13 + run.d * 2); }
  function foeFor(run, row, rnd) {
    var list = C.cardsOf(run.reg);
    if (row >= ROWS) return run.boss && C.BY_ID[run.boss] ? run.boss : list[list.length - 1].id;   /* the boss is the region's 신화 card (the day's pick on 오늘의 원정) */
    var tier = Math.min(3, Math.floor(row / 2) + (run.d >= 3 ? 1 : 0)), pool = list.filter(function (c) { return c.tier === tier; });
    return pool[Math.floor(rnd() * pool.length) % pool.length].id;
  }
  function bossRule(run) { var keys = [5, 10, 15, 20, 25, 30]; return RULES[keys[Math.min(5, run.d)]].id; }
  /* step onto node col of the next row; a fight or the boss returns its round */
  function step(st, run, col, rnd) {
    if (run.over || choices(run).indexOf(col) < 0) return null;
    run.row += 1; run.col = col;
    if (run.daily || run.weekend) rnd = C.mulberry32((run.seed + run.row * 101 + col * 7) >>> 0);   /* same foes, shops and events for everyone today (or this weekend) */
    var node = run.map[run.row][col];
    node.seen = 1;
    if (node.t === 'fight' || node.t === 'boss') {
      run.fight = { foe: foeFor(run, run.row, rnd), next: run.next || {} };
      run.next = {};
      return { kind: 'fight', round: fightRound(st, run, rnd) };
    }
    if (node.t === 'shop') {
      var pool = RELIC_IDS.filter(function (id) { return run.relics.indexOf(id) < 0; }), offer = [];
      while (offer.length < 3 && pool.length) offer.push(pool.splice(Math.floor(rnd() * pool.length) % pool.length, 1)[0]);
      run.shop = offer;
      return { kind: 'shop', offer: offer };
    }
    if (node.t === 'event') { run.event = EVENT_IDS[Math.floor(rnd() * EVENT_IDS.length) % EVENT_IDS.length]; return { kind: 'event', id: run.event }; }
    return { kind: 'spring' };
  }
  /* the battle on the current node; also rebuilds it when a saved run is opened mid-fight,
     so leaving the page never skips a battle */
  function fightRound(st, run, rnd) {
    var node = run.map[run.row][run.col], boss = node.t === 'boss', f = run.fight, nx = f.next || {};
    var r = newRound(st, rnd, boss ? bossN(run) : fightN(run, run.row), { foe: f.foe, rule: boss ? bossRule(run) : null, relics: run.relics,
      hpMul: nx.hpMul || 1, plusPlay: nx.plusPlay || 0, plusSwap: nx.plusSwap || 0, chipBoost: nx.chipBoost || 1 });
    r.boss = boss;
    return r;
  }
  function giveRelic(run, rnd) {
    var pool = RELIC_IDS.filter(function (id) { return run.relics.indexOf(id) < 0; });
    if (!pool.length) { run.gold += 30; return null; }
    var id = pool[Math.floor(rnd() * pool.length) % pool.length]; run.relics.push(id); return id;
  }
  /* apply an event or spring choice ('a' or 'b'); a choice you can't pay for does nothing */
  function choose(run, which, rnd) {
    var fx = run.event ? EVENTS[run.event][which] : (which === 'a' ? { plusPlay: 1 } : { gold: 20 });
    if (!fx) return null;
    if (fx.gold < 0 && run.gold + fx.gold < 0) return { ok: false };
    var out = { ok: true };
    if (fx.gold) run.gold += fx.gold;
    if (fx.relic) out.relic = giveRelic(run, rnd);
    ['hpMul', 'plusPlay', 'plusSwap', 'chipBoost'].forEach(function (k) { if (fx[k]) run.next[k] = fx[k]; });
    run.event = null;
    return out;
  }
  function buy(run, id) {
    if (!run.shop || run.shop.indexOf(id) < 0 || run.relics.indexOf(id) >= 0) return false;
    var p = RELICS[id].price;
    if (run.gold < p) return false;
    run.gold -= p; run.relics.push(id); run.shop = run.shop.filter(function (x) { return x !== id; });
    return true;
  }
  function leaveShop(run) { run.shop = null; }
  /* after a fight: a win pays coins of the road and goes on, a loss ends the run with nothing */
  function afterFight(st, run, r, rnd) {
    run.fights += 1; run.fight = null;
    if (r.over !== 'win') {
      run.over = 'lose'; st.runs = (st.runs || 0) + 1;
      if (run.daily && st.daily && st.daily.date === run.daily) st.daily.best = Math.max(st.daily.best || 0, r.log.reduce(function (m, x) { return Math.max(m, x.total); }, 0));
      return { lost: true, coins: 0 };
    }
    var g = 20 + r.plays * 10 + (run.relics.indexOf('purse') >= 0 ? 15 : 0);
    run.gold += g;
    var best = r.log.reduce(function (m, x) { return Math.max(m, x.total); }, 0);
    st.pokerBest = Math.max(st.pokerBest || 0, best);
    if (run.daily && st.daily && st.daily.date === run.daily) st.daily.best = Math.max(st.daily.best || 0, best);
    if (!r.boss) return { gold: g };
    run.over = 'win';
    if (run.weekend) {
      /* 주말 보스: a free 황금 팩 of the boss's region, once a weekend */
      var w = st.weekend && st.weekend.wk === run.weekend ? st.weekend : null, pk = null;
      st.runs = (st.runs || 0) + 1;
      if (!(w && w.won)) {
        if (w) w.won = true;
        st.weekendWins = (st.weekendWins || 0) + 1;
        pk = C.openPack(st, rnd || Math.random, run.reg, 'premium', (w && w.last) || run.weekend, true);
      }
      return { gold: g, weekend: true, pack: pk };
    }
    if (run.daily) {
      var dc = DAILY_COINS, got = null;
      st.coins += dc; st.runs = (st.runs || 0) + 1;
      if (st.daily && st.daily.date === run.daily && !st.daily.won) { st.daily.won = true; st.dailyWins = (st.dailyWins || 0) + 1; }
      got = C.giveCard(st, run.boss, run.daily);
      return { gold: g, coins: dc, daily: true, card: got };
    }
    st.runClear = st.runClear || {};
    var first = !st.runClear[run.reg], coins = runReward(run.d, first);
    st.runClear[run.reg] = Math.min(9, (st.runClear[run.reg] || 0) + 1);
    st.coins += coins; st.runs = (st.runs || 0) + 1;
    return { gold: g, coins: coins, first: first };
  }
  /* a saved run comes back only if every part of it still makes sense */
  function checkRun(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== 1 || !C.REG[raw.reg] || !Array.isArray(raw.map) || raw.map.length !== ROWS + 1) return null;
    if (typeof raw.row !== 'number' || raw.row < -1 || raw.row > ROWS || typeof raw.gold !== 'number' || raw.over) return null;
    if (!Array.isArray(raw.relics) || raw.relics.some(function (id) { return !RELICS[id]; })) return null;
    if (raw.fight && (!raw.map[raw.row] || !C.BY_ID[raw.fight.foe])) return null;
    if (raw.weekend && (typeof raw.weekend !== 'string' || !C.BY_ID[raw.boss] || typeof raw.seed !== 'number')) return null;
    if (raw.daily && (typeof raw.daily !== 'string' || !C.BY_ID[raw.boss] || typeof raw.seed !== 'number')) return null;
    return raw;
  }

  var API = {
    RELICS: RELICS, RELIC_IDS: RELIC_IDS, EVENTS: EVENTS, ROWS: ROWS,
    runDiff: runDiff, runReward: runReward, dailyPlan: dailyPlan, dailyOpen: dailyOpen, newDailyRun: newDailyRun, DAILY_COINS: DAILY_COINS,
    WEEKEND_D: WEEKEND_D, WEEKEND_TRIES: WEEKEND_TRIES, weekendKey: weekendKey, nextWeekend: nextWeekend, weekendPlan: weekendPlan, weekendOpen: weekendOpen, newWeekendRun: newWeekendRun, makeMap: makeMap, newRun: newRun, choices: choices, step: step, choose: choose,
    buy: buy, leaveShop: leaveShop, afterFight: afterFight, fightRound: fightRound, checkRun: checkRun, fightN: fightN, bossN: bossN,
    HANDS: HANDS, HAND: HAND, EFFECTS: EFFECTS, RULES: RULES, TIER_CHIPS: TIER_CHIPS, CYCLE: CYCLE,
    HAND_SIZE: HAND_SIZE, PLAYS: PLAYS, SWAPS: SWAPS, MAX_PLAY: MAX_PLAY, STAGES: STAGES,
    target: target, reward: reward, ruleOf: ruleOf, foeOf: foeOf, buildDeck: buildDeck, level: level,
    newRound: newRound, judge: judge, score: score, play: play, swap: swap, settle: settle
  };
  if (NODE) module.exports = API; else root.MMPoker = API;
})(typeof window !== 'undefined' ? window : this);
