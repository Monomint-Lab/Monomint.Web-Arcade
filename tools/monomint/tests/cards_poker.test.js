// NO.16 세계 신화 카드 — 족보 배틀 and 신화 원정 (apps/16-card-album/poker.js):
// hand judging, scoring, deck building with borrowed cards, the run map and its rewards.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));
const P = require(path.join(APP, 'poker.js'));

const pick = (pred) => C.ALL.filter((c) => !c.keep && pred(c));

test('hands are judged from rarity, element and region', () => {
  const commons = pick((c) => c.tier === 0);
  const pair = [commons[0], commons[1]];
  assert.strictEqual(P.judge(pair).id, 'pair');
  const five = ['water', 'fire', 'spirit', 'earth', 'storm'].map((el, i) => pick((c) => c.el === el && c.tier === i % 2)[0]);
  assert.strictEqual(P.judge(five).id, 'cycle');
  const kin = C.cardsOf('jp').slice(0, 5);
  assert.ok(['kin5', 'full', 'quad'].includes(P.judge(kin).id));
  const stair = [0, 1, 2, 3, 4].map((t) => pick((c) => c.tier === t && c.reg === 'gr')[0]);
  assert.strictEqual(P.judge(stair).id, ['stair', 'kin5'].includes(P.judge(stair).id) ? P.judge(stair).id : 'stair');
  const royalEl = pick((c) => c.el === 'fire' && c.tier >= 3).slice(0, 5);
  if (royalEl.length === 5) assert.strictEqual(P.judge(royalEl).id, 'royal');
});

test('only the cards that make the hand score chips', () => {
  const st = C.newState();
  const r = P.newRound(st, C.mulberry32(1), 1);
  const a = pick((c) => c.tier === 0 && c.reg === 'kr')[0], b = pick((c) => c.tier === 0 && c.reg === 'jp' && c.el !== a.el)[0];
  const third = pick((c) => c.tier === 2 && c.reg === 'gr' && c.el !== a.el && c.el !== b.el)[0];
  const res = P.score(st, r, [{ id: a.id, lent: false }, { id: b.id, lent: false }, { id: third.id, lent: false }]);
  assert.strictEqual(res.hand, 'pair');
  assert.strictEqual(res.cards.length, 2);
  assert.ok(res.total > 0);
});

test('borrowed cards score half, and copies level a card up', () => {
  const st = C.newState();
  const r = P.newRound(st, C.mulberry32(2), 1);
  const c = pick((x) => x.skill === 'stun' && x.tier === 1)[0];
  const lent = P.score(st, r, [{ id: c.id, lent: true }]).chips;
  const own = P.score(st, r, [{ id: c.id, lent: false }]).chips;
  st.owned[c.id] = 5;
  const lv = P.score(st, r, [{ id: c.id, lent: false }]).chips;
  assert.ok(lent < own && own < lv, [lent, own, lv].join(' '));
});

test('a small album is topped up to a full deck, and owned cards are never lent', () => {
  const st = C.newState();
  st.owned.kr01 = 2; st.owned.jp05 = 1;
  const deck = P.buildDeck(st, C.mulberry32(3), 1);
  assert.ok(deck.length >= 30);
  assert.ok(deck.some((p) => p.id === 'kr01' && !p.lent));
  assert.strictEqual(new Set(deck.map((p) => p.id)).size, deck.length);
});

test('a round ends in a win when the foe falls, a loss when plays run out', () => {
  const st = C.newState();
  const r = P.newRound(st, C.mulberry32(4), 1);
  assert.strictEqual(r.hand.length, P.HAND_SIZE);
  r.hp = 1;
  P.play(st, r, [0]);
  assert.strictEqual(r.over, 'win');
  const r2 = P.newRound(st, C.mulberry32(5), 1);
  r2.hp = 1e9;
  while (!r2.over) P.play(st, r2, [0]);
  assert.strictEqual(r2.over, 'lose');
});

test('the expedition map always reaches the boss, and a loss pays nothing', () => {
  for (let seed = 1; seed < 40; seed++) {
    const rows = P.makeMap(C.mulberry32(seed));
    assert.strictEqual(rows.length, P.ROWS + 1);
    assert.strictEqual(rows[rows.length - 1][0].t, 'boss');
    for (let r = 0; r < rows.length - 1; r++) {
      rows[r].forEach((n) => assert.ok(n.next.length >= 1));
      rows[r + 1].forEach((_, j) => assert.ok(rows[r].some((n) => n.next.includes(j)), `seed ${seed} row ${r + 1} node ${j} unreachable`));
    }
  }
  const st = C.newState();
  const run = P.newRun(st, C.mulberry32(9), 'kr');
  const res = P.step(st, run, 0, C.mulberry32(9));
  assert.strictEqual(res.kind, 'fight');
  const coins = st.coins;
  res.round.over = 'lose';
  const out = P.afterFight(st, run, res.round);
  assert.strictEqual(out.coins, 0);
  assert.strictEqual(st.coins, coins);
  assert.strictEqual(run.over, 'lose');
});

test('beating the boss pays coins once and raises that region’s level', () => {
  const st = C.newState();
  const run = P.newRun(st, C.mulberry32(10), 'gr');
  const r = P.newRound(st, C.mulberry32(10), 13, { foe: 'gr40', rule: null });
  r.boss = true; r.over = 'win';
  const before = st.coins;
  const out = P.afterFight(st, run, r);
  assert.strictEqual(out.coins, P.runReward(0, true));
  assert.strictEqual(st.coins, before + out.coins);
  assert.strictEqual(st.runClear.gr, 1);
  assert.strictEqual(P.newRun(st, C.mulberry32(11), 'gr').d, 1);
});

test('charms change the score, and the trader only sells what you can pay for', () => {
  const st = C.newState();
  const c = pick((x) => x.skill === 'stun' && x.tier === 0)[0];
  const plain = P.score(st, P.newRound(st, C.mulberry32(12), 1), [{ id: c.id, lent: false }]).total;
  const withPearl = P.score(st, P.newRound(st, C.mulberry32(12), 1, { relics: ['pearl'] }), [{ id: c.id, lent: false }]).total;
  assert.ok(withPearl > plain);
  const run = P.newRun(st, C.mulberry32(13), 'kr');
  run.shop = ['robe']; run.gold = 10;
  assert.strictEqual(P.buy(run, 'robe'), false);
  run.gold = 100;
  assert.strictEqual(P.buy(run, 'robe'), true);
  assert.deepStrictEqual(run.relics, ['robe']);
});

test('a saved run is only taken back when it still makes sense', () => {
  const st = C.newState();
  const run = P.newRun(st, C.mulberry32(14), 'sla');
  assert.ok(P.checkRun(JSON.parse(JSON.stringify(run))));
  assert.strictEqual(P.checkRun({ ...run, reg: 'xx' }), null);
  assert.strictEqual(P.checkRun({ ...run, relics: ['nope'] }), null);
  assert.strictEqual(P.checkRun(null), null);
});
