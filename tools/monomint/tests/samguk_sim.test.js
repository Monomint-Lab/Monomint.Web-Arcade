// node --test tools/monomint/tests/samguk_sim.test.js
// 15 삼국 대행진: loads apps/15-samguk-march/units.js and engine.js (the same
// files the page runs) and checks what the guide promises without a browser:
// every character is a real pixel sprite of its own, no unit in a tier is
// simply better than another on every stat, counters and nation bonuses work,
// seeded AI-vs-AI battles keep every hero in a fair win band, a team of only
// legends loses to a counter combo, and the three stages can be cleared.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));

const HEROES = U.UNITS.filter((u) => u.tier !== 'soldier');
const STATS = ['hp', 'atk', 'range', 'rate', 'speed', 'cost', 'cd'];
// for rate, cost and cd lower is better
const LOWER = new Set(['rate', 'cost', 'cd']);

function run(cfg, dt) {
  const b = new E.Battle(Object.assign({ aiMine: true }, cfg));
  let n = 0;
  while (!b.over && n < 20000) { b.step(dt || 1 / 20); n++; }
  return b;
}

test('roster: 5 legends, 15 heroes, 3 soldiers, every hero with a nation', () => {
  const count = (t) => U.UNITS.filter((u) => u.tier === t).length;
  assert.strictEqual(count('legend'), 5);
  assert.strictEqual(count('hero'), 15);
  assert.strictEqual(count('soldier'), 3);
  for (const u of HEROES) assert.ok(['shu', 'wei', 'wu'].includes(u.nation), u.id);
  assert.strictEqual(new Set(U.UNITS.map((u) => u.id)).size, U.UNITS.length);
});

test('sprites: 24x24 art, 34x28 frames, only palette colours, each one different', () => {
  const seen = new Map();
  for (const u of U.UNITS) {
    assert.strictEqual(u.art.length, 24, u.id);
    for (const row of u.art) assert.strictEqual(row.length, 24, u.id);
    const nat = u.nation === 'any' ? 'shu' : u.nation;
    const f = U.buildFrames(u, nat);
    for (const k of ['idle', 'walk', 'attack']) {
      assert.strictEqual(f[k].length, U.FRAME_H, u.id + ' ' + k);
      for (const row of f[k]) {
        assert.strictEqual(row.length, U.FRAME_W, u.id + ' ' + k);
        for (const c of row) assert.ok(c === null || /^#[0-9A-F]{6}$/i.test(c), u.id + ' colour ' + c);
      }
    }
    const filled = f.idle.flat().filter(Boolean).length;
    assert.ok(filled > 150, u.id + ' sprite too empty (' + filled + ')');
    const key = JSON.stringify(f.idle);
    assert.ok(!seen.has(key), u.id + ' draws the same as ' + seen.get(key));
    seen.set(key, u.id);
  }
});

test('nation colours: the same hero art takes its own nation colour', () => {
  const s = U.UNITS.find((u) => u.id === 'spear');
  assert.notStrictEqual(JSON.stringify(U.buildFrames(s, 'shu').idle), JSON.stringify(U.buildFrames(s, 'wu').idle));
});

test('no unit in the same tier beats another on every stat', () => {
  for (const tier of ['legend', 'hero', 'soldier']) {
    const list = U.UNITS.filter((u) => u.tier === tier);
    for (const a of list) {
      for (const b of list) {
        if (a === b) continue;
        const better = STATS.every((k) => (LOWER.has(k) ? a[k] <= b[k] : a[k] >= b[k]));
        assert.ok(!better, a.id + ' dominates ' + b.id);
      }
    }
  }
});

test('every unit differs in attack type or range, speed, HP, attack, cost', () => {
  const sig = new Set(HEROES.map((u) => [u.main.type || u.main, u.range, u.speed, u.hp, u.atk, u.cost].join('|')));
  assert.strictEqual(sig.size, HEROES.length);
});

test('counters: infantry>cavalry>archers>infantry, cavalry and strategists bonuses', () => {
  assert.strictEqual(U.classMult('inf', 'cav'), 1.5);
  assert.strictEqual(U.classMult('cav', 'bow'), 1.5);
  assert.strictEqual(U.classMult('bow', 'inf'), 1.5);
  assert.strictEqual(U.classMult('cav', 'strat'), 1.3);
  assert.strictEqual(U.classMult('strat', 'guard'), 1.3);
  assert.strictEqual(U.classMult('inf', 'inf'), 1);
});

test('nation bonus needs three heroes of one nation', () => {
  assert.strictEqual(E.bonusNation(['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer']), 'shu');
  assert.strictEqual(E.bonusNation(['guanyu', 'zhangfei', 'caocao', 'spear', 'archer']), null);
});

test('economy: farm rate, cost and cap grow by level', () => {
  assert.ok(E.farmRate(2) > E.farmRate(1));
  assert.ok(E.foodCap(2) > E.foodCap(1));
  assert.strictEqual(E.farmCost(1), 40);
  assert.strictEqual(E.starsFor(0.8), 3);
  assert.strictEqual(E.starsFor(0.5), 2);
  assert.strictEqual(E.starsFor(0.1), 1);
});

test('same seed, same battle', () => {
  const cfg = { seed: 42, mine: ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'], theirs: ['caocao', 'xuchu', 'dianwei', 'spear', 'archer'] };
  const a = run(cfg), b = run(cfg);
  assert.deepStrictEqual([a.winner, a.t, a.sides[0].castle, a.sides[1].castle], [b.winner, b.t, b.sides[0].castle, b.sides[1].castle]);
});

test('balance: every hero and legend wins 38-62% in seeded mixed battles', () => {
  const r = E.rng(77);
  const ids = HEROES.map((u) => u.id);
  const w = {}, g = {};
  ids.forEach((h) => { w[h] = 0; g[h] = 0; });
  const team = () => { const s = new Set(); while (s.size < 3) s.add(ids[Math.floor(r() * ids.length)]); return ['spear', 'archer', ...s]; };
  for (let i = 0; i < 300; i++) {
    const a = team(), b = team();
    for (const swap of [0, 1]) {
      const m = swap ? b : a, t = swap ? a : b;
      const bt = run({ seed: 1000 + i * 2 + swap, mine: m, theirs: t });
      for (const h of m.slice(2)) g[h]++;
      for (const h of t.slice(2)) g[h]++;
      for (const h of (bt.winner === 0 ? m : t).slice(2)) w[h]++;
    }
  }
  for (const h of ids) {
    const pct = (w[h] / g[h]) * 100;
    assert.ok(pct >= 38 && pct <= 62, h + ' wins ' + pct.toFixed(1) + '% of ' + g[h]);
  }
});

test('tier is not everything: five legends lose to a cavalry and stun combo', () => {
  const legends = HEROES.filter((u) => u.tier === 'legend').map((u) => u.id);
  const combo = ['zhaoyun', 'ganning', 'zhangfei', 'lumeng', 'xiahouyuan'];
  let wins = 0;
  const N = 100;
  for (let i = 0; i < N; i++) {
    const swap = i % 2;
    const bt = run({ seed: 500 + i, mine: swap ? combo : legends, theirs: swap ? legends : combo });
    if (bt.winner === (swap ? 1 : 0)) wins++;
  }
  assert.ok(wins / N < 0.4, 'legends won ' + wins + ' of ' + N);
});

test('stages: the default team can clear all three', () => {
  const src = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const m = src.match(/var STAGES = (\[[\s\S]*?\]);/);
  assert.ok(m, 'STAGES not found');
  const STAGES = Function('"use strict"; return ' + m[1])();
  const team = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];
  assert.strictEqual(STAGES.length, 3);
  for (const st of STAGES) {
    let wins = 0;
    for (let i = 0; i < 40; i++) {
      const bt = run({ seed: 9000 + st.n * 100 + i, mine: team, theirs: st.theirs, enemyNation: st.nation,
        enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle });
      if (bt.winner === 0) wins++;
    }
    assert.ok(wins >= 8, 'stage ' + st.n + ' won ' + wins + ' of 40');
  }
});

test('versions agree: units, engine, page pill and ?v=', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.strictEqual(U.VERSION, E.VERSION);
  assert.ok(html.includes('v' + U.VERSION + '<'), 'pill');
  assert.ok(html.includes('units.js?v=' + U.VERSION) && html.includes('engine.js?v=' + U.VERSION), '?v=');
});
