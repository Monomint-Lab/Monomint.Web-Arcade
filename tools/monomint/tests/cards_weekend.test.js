// NO.16 세계 신화 카드 — 주말 보스: a harder road on Saturday and Sunday, a free gold pack once a weekend.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));
const P = require(path.join(APP, 'poker.js'));

function winBoss(s, run) {
  run.row = P.ROWS; run.col = 0; run.fight = null;
  return P.afterFight(s, run, { over: 'win', boss: true, plays: 1, log: [{ total: 500 }] }, C.mulberry32(7));
}

test('weekendKey is the Saturday on Sat and Sun, null on weekdays, across month and year ends', () => {
  assert.strictEqual(P.weekendKey('2026-12-26'), '2026-12-26');
  assert.strictEqual(P.weekendKey('2026-12-27'), '2026-12-26');
  assert.strictEqual(P.weekendKey('2027-01-02'), '2027-01-02');
  assert.strictEqual(P.weekendKey('2027-01-03'), '2027-01-02');
  assert.strictEqual(P.weekendKey('2027-05-01'), '2027-05-01');
  assert.strictEqual(P.weekendKey('2027-05-02'), '2027-05-01');
  assert.strictEqual(P.weekendKey('2026-02-01'), '2026-01-31', 'Sunday in a new month belongs to the Saturday before');
  ['2026-12-28', '2026-12-30', '2027-01-01', '2026-12-25'].forEach((d) => assert.strictEqual(P.weekendKey(d), null, d));
  assert.strictEqual(P.weekendKey('nope'), null);
  assert.strictEqual(P.nextWeekend('2026-12-28'), '2027-01-02');
  assert.strictEqual(P.nextWeekend('2027-01-01'), '2027-01-02');
  assert.strictEqual(P.nextWeekend('2027-01-03'), '2027-01-02');
});

test('the plan is the same all weekend and the boss is its region\'s 신화', () => {
  const a = P.weekendPlan('2027-01-02'), b = P.weekendPlan(P.weekendKey('2027-01-03'));
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.d, P.WEEKEND_D);
  assert.ok(P.WEEKEND_D > 2);
  const regs = new Set();
  for (let i = 0; i < 20; i++) {
    const wk = new Date(Date.UTC(2027, 0, 2 + i * 7)).toISOString().slice(0, 10), p = P.weekendPlan(wk), c = C.BY_ID[p.boss];
    regs.add(p.reg);
    assert.strictEqual(c.tier, 5); assert.strictEqual(c.reg, p.reg); assert.ok(!c.keep);
    assert.strictEqual(p.boss, C.cardsOf(p.reg)[C.REGION_SIZE - 1].id);
  }
  assert.ok(regs.size >= 5, 'regions rotate by weekend');
  const r1 = P.newWeekendRun(C.newState(), '2027-01-02'), r2 = P.newWeekendRun(C.newState(), '2027-01-03');
  assert.deepStrictEqual(r1.map, r2.map);
  assert.strictEqual(r1.boss, a.boss); assert.strictEqual(r1.d, P.WEEKEND_D); assert.strictEqual(r1.weekend, '2027-01-02');
});

test('one try a day, two a weekend; weekdays closed', () => {
  const s = C.newState();
  assert.strictEqual(P.weekendOpen(s, '2027-01-01'), false);
  assert.strictEqual(P.newWeekendRun(s, '2027-01-01'), null);
  assert.ok(P.newWeekendRun(s, '2027-01-02'));
  assert.deepStrictEqual(s.weekend, { wk: '2027-01-02', tries: 1, last: '2027-01-02', won: false });
  assert.strictEqual(P.weekendOpen(s, '2027-01-02'), false);
  assert.strictEqual(P.newWeekendRun(s, '2027-01-02'), null);
  assert.strictEqual(P.weekendOpen(s, '2027-01-03'), true);
  const r = P.newWeekendRun(s, '2027-01-03');
  assert.ok(r); assert.strictEqual(s.weekend.tries, 2);
  assert.strictEqual(P.weekendOpen(s, '2027-01-03'), false);
  assert.strictEqual(P.weekendOpen(s, '2027-01-04'), false);
  assert.strictEqual(P.weekendOpen(s, '2027-01-09'), true, 'a new weekend opens again');
  const back = C.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(back.weekend, s.weekend);
  assert.strictEqual(P.weekendOpen(back, '2027-01-03'), false);
});

test('foes are the same for everyone this weekend; a saved run passes checkRun', () => {
  const s1 = C.newState(), s2 = C.newState();
  const r1 = P.newWeekendRun(s1, '2027-01-02'), r2 = P.newWeekendRun(s2, '2027-01-02');
  P.step(s1, r1, 0, Math.random); P.step(s2, r2, 0, () => 0.99);
  assert.strictEqual(r1.fight.foe, r2.fight.foe);
  const saved = JSON.parse(JSON.stringify(r1));
  assert.ok(P.checkRun(saved));
  assert.strictEqual(P.checkRun(Object.assign({}, saved, { weekend: 5 })), null);
  assert.strictEqual(P.checkRun(Object.assign({}, saved, { boss: 'zz99' })), null);
  assert.strictEqual(P.checkRun(Object.assign({}, saved, { seed: 'x' })), null);
});

test('a win pays a free gold pack once, counts the win and closes the weekend', () => {
  const s = C.newState(), run = P.newWeekendRun(s, '2027-01-02');
  const coins = s.coins, owned = Object.values(s.owned).reduce((a, b) => a + b, 0), runs = s.runs || 0, packs = s.packs;
  const out = winBoss(s, run);
  assert.strictEqual(out.weekend, true);
  assert.ok(out.pack && out.pack.kind === 'premium' && out.pack.cards.length === C.PACK_SIZE);
  assert.strictEqual(out.pack.reg, run.reg);
  assert.strictEqual(s.coins, coins + (out.pack.bonus || 0), 'the gold pack is free');
  assert.strictEqual(Object.values(s.owned).reduce((a, b) => a + b, 0), owned + C.PACK_SIZE + (out.pack.keepsake ? 1 : 0));
  assert.strictEqual(s.packs, packs + 1);
  assert.strictEqual(s.weekendWins, 1); assert.strictEqual(s.runs, runs + 1);
  assert.strictEqual(s.weekend.won, true);
  assert.ok(!s.runClear[run.reg], 'the region level does not rise');
  assert.strictEqual(P.weekendOpen(s, '2027-01-03'), false, 'no try after a win');
  assert.strictEqual(P.newWeekendRun(s, '2027-01-03'), null);
});

test('a weekend loss is like any lost run; daily and normal runs are unchanged', () => {
  const s = C.newState(), run = P.newWeekendRun(s, '2027-01-02');
  run.row = 0; run.col = 0;
  const out = P.afterFight(s, run, { over: 'lose', log: [{ total: 10 }] });
  assert.deepStrictEqual(out, { lost: true, coins: 0 });
  assert.strictEqual(run.over, 'lose'); assert.strictEqual(s.weekendWins, 0); assert.strictEqual(s.weekend.won, false);
  assert.strictEqual(P.weekendOpen(s, '2027-01-03'), true);
  const d = P.newDailyRun(s, '2027-01-02');
  assert.ok(!d.weekend && d.daily === '2027-01-02');
  const n = P.newRun(s, Math.random, 'gr');
  assert.ok(!n.weekend && !n.daily);
});
