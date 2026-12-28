// NO.16 세계 신화 카드 — 오늘의 원정 and the 7-day check-in (v2.10.0).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));
const P = require(path.join(APP, 'poker.js'));

test('today\'s expedition is the same for everyone on a date and changes by day', () => {
  const a = P.newDailyRun(C.newState(), '2026-12-26'), b = P.newDailyRun(C.newState(), '2026-12-26');
  assert.deepStrictEqual(a.map, b.map);
  assert.strictEqual(a.boss, b.boss);
  const regs = new Set(), bosses = new Set();
  for (let d = 1; d <= 28; d++) { const p = P.dailyPlan('2027-02-' + String(d).padStart(2, '0')); regs.add(p.reg); bosses.add(p.boss); assert.ok(C.BY_ID[p.boss].tier >= 2 && C.BY_ID[p.boss].tier <= 4); }
  assert.ok(regs.size >= 6, 'regions rotate'); assert.ok(bosses.size >= 20, 'bosses vary');
});

test('one try a day; foes on each node are the same for everyone', () => {
  const s1 = C.newState(), s2 = C.newState(), date = '2026-12-26';
  const r1 = P.newDailyRun(s1, date), r2 = P.newDailyRun(s2, date);
  assert.strictEqual(P.dailyOpen(s1, date), false);
  assert.strictEqual(P.newDailyRun(s1, date), null);
  assert.strictEqual(P.dailyOpen(s1, '2026-12-27'), true);
  const x = P.step(s1, r1, 0, Math.random), y = P.step(s2, r2, 0, () => 0.99);
  assert.strictEqual(r1.fight.foe, r2.fight.foe);
  assert.ok(x && y);
  assert.ok(P.checkRun(JSON.parse(JSON.stringify(r1))));
});

test('clearing today\'s boss pays 150 coins and the boss card, not the region\'s level', () => {
  const s = C.newState(), date = '2026-12-26', run = P.newDailyRun(s, date);
  run.row = P.ROWS; run.col = 0; run.fight = null;
  const coins = s.coins;
  const out = P.afterFight(s, run, { over: 'win', boss: true, plays: 1, log: [{ total: 999 }] });
  assert.strictEqual(out.daily, true);
  assert.strictEqual(s.coins, coins + P.DAILY_COINS);
  assert.strictEqual(s.owned[run.boss], 1);
  assert.strictEqual(s.daily.won, true);
  assert.strictEqual(s.daily.best, 999);
  assert.ok(!s.runClear[run.reg]);
  const back = C.sanitize(JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(back.daily, { date: date, best: 999, won: true });
});

test('check-in: one claim a day, days need not be in a row, day 7 is a free gold pack', () => {
  const s = C.newState(); s.coins = 0;
  const days = ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-09', '2026-12-10', '2026-12-11'];
  days.forEach((d, i) => { const r = C.attend(s, Math.random, d); assert.strictEqual(r.day, i + 1); assert.strictEqual(r.coins, C.ATT_COINS[i]); });
  assert.strictEqual(C.attend(s, Math.random, '2026-12-11'), null);
  assert.strictEqual(s.coins, C.ATT_COINS.reduce((a, b) => a + b, 0));
  const before = s.coins, r7 = C.attend(s, Math.random, '2026-12-12');
  assert.strictEqual(r7.day, 7); assert.ok(r7.pack && r7.pack.cards.length === C.PACK_SIZE);
  assert.strictEqual(s.coins, before + (r7.pack.bonus || 0), 'the gold pack is free');
  assert.strictEqual(s.att.n, 0);
  assert.deepStrictEqual(C.sanitize(JSON.parse(JSON.stringify(s))).att, s.att);
});
