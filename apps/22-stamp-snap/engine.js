/* 도장 쾅! — 규칙: 서류 뽑기·점수·콤보·피버·황금 티켓·시간 (화면 없음, node로도 검사 가능) */
(function (root) {
  'use strict';
  var LIMIT = 30000, PENALTY = 2000, FEVER = 5, TUTORIAL = 5, MIXED = 10, GOLD_EVERY = 10, GOLD_WAVE = 3;
  var TYPES = ['passport', 'cat', 'parcel']; /* 황금 티켓(gold)은 보너스 때만 나온다 */
  var VALUES = {
    pic: [0, 1, 2, 3],
    color: [0, 1, 2, 3],
    date: ['12.03', '12.11', '12.24', '12.27', '01.05', '08.19'],
    seal: ['ok', 'broken'],
    mark: ['up', 'flip'],
    water: [true, false]
  };
  var KEYS = ['pic', 'color', 'date', 'code', 'seal', 'mark', 'water'];
  var BADGES = [5, 10, 15, 20, 30]; /* 최고 연속 도장 수 */

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }
  function other(list, not, rnd) { return pick(list.filter(function (v) { return v !== not; }), rnd); }

  function makeCode(rnd) {
    var d = function () { return Math.floor(rnd() * 10); };
    return pick(['A', 'K', 'M', 'R'], rnd) + d() + '-' + d() + d();
  }
  /* 숫자 하나만, 한눈에 모양이 다른 숫자로 바꾼다 */
  var SWAP = ['7', '4', '7', '1', '1', '4', '1', '0', '1', '4'];
  function forgeCode(code, rnd) {
    var at = pick([1, 3, 4], rnd);
    return code.slice(0, at) + SWAP[+code.charAt(at)] + code.slice(at + 1);
  }

  /* n번째(0부터) 서류에 나올 수 있는 종류와 함정 */
  function stage(n) {
    if (n < TUTORIAL) return { types: ['cat'], traps: ['pic', 'color'] };
    if (n < MIXED) return { types: TYPES, traps: ['pic', 'color', 'mark', 'seal'] };
    return { types: TYPES, traps: KEYS };
  }

  /* 위조는 항상 정확히 한 가지만 다르다. 첫 장은 진짜, 둘째 장은 가짜로 두 답을 먼저 보여 준다. */
  function round(rnd, n, gold) {
    rnd = rnd || Math.random;
    n = n || 0;
    var s = stage(n), type = gold ? 'gold' : pick(s.types, rnd);
    var ref = {
      type: type, pic: pick(VALUES.pic, rnd), color: pick(VALUES.color, rnd),
      date: pick(VALUES.date, rnd), code: makeCode(rnd), seal: 'ok', mark: 'up', water: true
    };
    var ticket = {}, diff = null, fake = rnd() < 0.5;
    Object.keys(ref).forEach(function (k) { ticket[k] = ref[k]; });
    if (n === 0) fake = false;
    if (n === 1) fake = true;
    if (fake) {
      diff = n === 1 ? 'pic' : pick(s.traps, rnd);
      ticket[diff] = diff === 'code' ? forgeCode(ref.code, rnd) : other(VALUES[diff], ref[diff], rnd);
    }
    return { type: type, ref: ref, ticket: ticket, diff: diff, gold: !!gold, n: n };
  }

  function start(now) {
    return { score: 0, combo: 0, maxCombo: 0, tries: 0, hits: 0, dealt: 0, gold: 0, goldHits: 0, endAt: now + LIMIT };
  }
  function deal(s, rnd) {
    var gold = s.gold > 0;
    if (gold) s.gold -= 1;
    var r = round(rnd, s.dealt, gold);
    s.dealt += 1;
    return r;
  }
  function left(s, now) { return Math.max(0, s.endAt - now); }

  /* 도장 한 번. 시간이 다 됐으면 아무것도 바꾸지 않는다. */
  function judge(s, ok, r, now) {
    var res = { right: false, over: false, points: 0, feverStart: false, goldStart: false };
    if (!left(s, now)) { res.over = true; return res; }
    s.tries += 1;
    res.right = ok === (r.diff === null);
    if (res.right) {
      s.hits += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      res.points = (s.combo >= FEVER ? 2 : 1) * (r.gold ? 2 : 1);
      s.score += res.points;
      if (r.gold) s.goldHits += 1;
      res.feverStart = s.combo === FEVER;
      if (s.combo % GOLD_EVERY === 0) { s.gold = GOLD_WAVE; res.goldStart = true; }
    } else {
      s.combo = 0;
      s.gold = 0;
      s.endAt -= PENALTY;
      res.over = !left(s, now);
    }
    return res;
  }

  function rate(s) { return s.tries ? Math.round(s.hits / s.tries * 100) : 0; }
  function badges(bestCombo) { return BADGES.map(function (n) { return { at: n, on: bestCombo >= n }; }); }

  var api = {
    LIMIT: LIMIT, PENALTY: PENALTY, FEVER: FEVER, TUTORIAL: TUTORIAL, MIXED: MIXED,
    GOLD_EVERY: GOLD_EVERY, GOLD_WAVE: GOLD_WAVE, TYPES: TYPES, KEYS: KEYS, VALUES: VALUES, BADGES: BADGES,
    stage: stage, round: round, start: start, deal: deal, left: left, judge: judge, rate: rate, badges: badges
  };
  if (typeof module !== 'undefined') module.exports = api;
  root.Stamp = api;
})(this);
