// node --test tools/monomint/tests/samguk_soldiers.test.js
// 15 삼국 대행진 v1.15.0: 병사 20종 · 병과 5계통. The lines, the training rules, soldier levels
// paid in coins only, the rattan armour's weakness to fire, and a win band for every soldier.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));
const SOLDIERS = U.UNITS.filter((u) => u.tier === 'soldier');
const HEROES = U.UNITS.filter((u) => u.tier !== 'soldier').map((u) => u.id);

test('soldiers: 20 in 5 lines of 4, each line led by its own class', () => {
  assert.strictEqual(SOLDIERS.length, 20);
  assert.deepStrictEqual(U.LINE_IDS, ['inf', 'bow', 'cav', 'strat', 'guard']);
  const seen = new Set();
  for (const line of U.LINE_IDS) {
    assert.strictEqual(U.LINES[line].length, 4, line);
    U.LINES[line].forEach((id, step) => {
      const d = U.BY_ID[id];
      assert.ok(d, id);
      assert.strictEqual(d.tier, 'soldier', id);
      assert.strictEqual(d.cls, line, id + ' belongs to its line class');
      assert.strictEqual(d.nation, 'any', id);
      assert.ok(d.ko && d.en && d.tagKo && d.tagEn, id + ' has KO/EN name and tag');
      assert.deepStrictEqual(U.lineOf(id), { line, step });
      seen.add(id);
    });
  }
  assert.strictEqual(seen.size, 20, 'every soldier sits in exactly one line');
  assert.strictEqual(U.lineOf('guanyu'), null);
});

test('soldiers: never from the recruit draw', () => {
  const r = E.rng(5), st = { owned: {}, shards: {} };
  for (let i = 0; i < 600; i++) assert.notStrictEqual(U.BY_ID[E.pull(r, st).id].tier, 'soldier');
});

test('training: step by step along the line, the step before at Lv 3, coins in hand', () => {
  const st = (owned, lv, coins) => ({ owned, lv, coins });
  assert.strictEqual(E.trainCost('swordsman'), U.TRAIN[1]);
  assert.strictEqual(E.trainCost('rattan'), U.TRAIN[3]);
  assert.strictEqual(E.trainCost('drummer'), U.LINE_BASE_COST, 'the 책사 and 근위 lines start with a paid base');
  assert.strictEqual(E.trainCost('shieldman'), U.LINE_BASE_COST);
  assert.strictEqual(E.trainCheck('spear', st({ spear: true }, {}, 0)).why, 'owned');
  assert.strictEqual(E.trainCheck('guanyu', st({}, {}, 9999)).why, 'none');
  assert.strictEqual(E.trainCheck('pikeman', st({ spear: true }, {}, 9999)).why, 'prev');
  assert.strictEqual(E.trainCheck('swordsman', st({ spear: true }, { spear: 2 }, 9999)).why, 'prevLv');
  const c = E.trainCheck('swordsman', st({ spear: true }, { spear: U.LINE_NEED }, 10));
  assert.strictEqual(c.why, 'coins');
  assert.strictEqual(c.prev, 'spear');
  const ok = E.trainCheck('swordsman', st({ spear: true }, { spear: U.LINE_NEED }, 9999));
  assert.ok(ok.ok);
  assert.strictEqual(ok.cost, U.TRAIN[1]);
  assert.ok(E.trainCheck('drummer', st({}, {}, 9999)).ok, 'a line base needs no step before it');
});

test('soldier levels: coins only, so a soldier is never stuck waiting for shards it cannot get', () => {
  for (let lv = 1; lv < E.LV_MAX; lv++) {
    const c = E.levelCost(lv, 'soldier');
    assert.strictEqual(c.shards, 0, 'Lv ' + lv);
    assert.ok(c.coins > 0);
  }
  assert.deepStrictEqual(E.levelCost(6), { coins: 240, shards: 3 }, 'heroes keep their shard cost');
});

test('rattan armour: tough, but fire burns it twice as hard', () => {
  assert.strictEqual(U.BY_ID.rattan.fireWeak, 2);
  const tgt = (def) => ({ def, burn: 0 });
  const a = tgt(U.BY_ID.rattan), b = tgt(U.BY_ID.spear);
  const fx = U.BY_ID.firearrow.sub;
  assert.strictEqual(fx.t, 'burn');
  a.burn = Math.max(a.burn, fx.dps * (a.def.fireWeak || 1));
  b.burn = Math.max(b.burn, fx.dps * (b.def.fireWeak || 1));
  assert.strictEqual(a.burn, b.burn * 2);
});

test('balance: every soldier wins 40-60% in seeded mixed battles (2 soldiers + 3 heroes a side)', () => {
  const r = E.rng(91);
  const sol = SOLDIERS.map((u) => u.id);
  const w = {}, g = {};
  const team = () => {
    const s = new Set(), h = new Set();
    while (s.size < 2) s.add(sol[Math.floor(r() * sol.length)]);
    while (h.size < 3) h.add(HEROES[Math.floor(r() * HEROES.length)]);
    return [...s, ...h];
  };
  for (let i = 0; i < 1500; i++) {
    const a = team(), b = team();
    for (const swap of [0, 1]) {
      const m = swap ? b : a, t = swap ? a : b;
      const bt = new E.Battle({ aiMine: true, seed: 5000 + i * 2 + swap, mine: m, theirs: t });
      let n = 0;
      while (!bt.over && n < 20000) { bt.step(1 / 20); n++; }
      for (const s of m.slice(0, 2)) g[s] = (g[s] || 0) + 1;
      for (const s of t.slice(0, 2)) g[s] = (g[s] || 0) + 1;
      for (const s of (bt.winner === 0 ? m : t).slice(0, 2)) w[s] = (w[s] || 0) + 1;
    }
  }
  for (const s of sol) {
    const p = (w[s] || 0) / g[s];
    assert.ok(p >= 0.40 && p <= 0.60, s + ' wins ' + (p * 100).toFixed(1) + '% of ' + g[s]);
  }
});
