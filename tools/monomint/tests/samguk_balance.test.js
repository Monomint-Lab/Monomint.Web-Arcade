// node --test tools/monomint/tests/samguk_balance.test.js
// 15 삼국 대행진 v1.14.0: the slow win-band checks, in a file of their own so node --test
// runs them beside samguk_sim and samguk_fields. 87 heroes now, so each runs 3000 rounds:
// about 200 battles per hero, enough that a fair hero does not leave 38-62% on noise alone.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));
const HEROES = U.UNITS.filter((u) => u.tier !== 'soldier');
const FUN = { specials: true, wxShift: true };

function run(cfg, dt) {
  const b = new E.Battle(Object.assign({ aiMine: true }, cfg));
  let n = 0;
  while (!b.over && n < 20000) { b.step(dt || 1 / 20); n++; }
  return b;
}

test('balance: every hero and legend wins 38-62% in seeded mixed battles', () => {
  const r = E.rng(77);
  const ids = HEROES.map((u) => u.id);
  const w = {}, g = {};
  ids.forEach((h) => { w[h] = 0; g[h] = 0; });
  const team = () => { const s = new Set(); while (s.size < 3) s.add(ids[Math.floor(r() * ids.length)]); return ['spear', 'archer', ...s]; };
  for (let i = 0; i < 3000; i++) {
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

test('balance with specials and weather shift: every hero 38-62%, stages clear, legends still lose to the combo', () => {
  const r = E.rng(77);
  const ids = HEROES.map((u) => u.id);
  const w = {}, g = {};
  ids.forEach((h) => { w[h] = 0; g[h] = 0; });
  const team = () => { const s = new Set(); while (s.size < 3) s.add(ids[Math.floor(r() * ids.length)]); return ['spear', 'archer', ...s]; };
  for (let i = 0; i < 3000; i++) {
    const a = team(), b = team();
    for (const swap of [0, 1]) {
      const m = swap ? b : a, t = swap ? a : b;
      const bt = run(Object.assign({ seed: 1000 + i * 2 + swap, mine: m, theirs: t }, FUN));
      for (const h of m.slice(2)) g[h]++;
      for (const h of t.slice(2)) g[h]++;
      for (const h of (bt.winner === 0 ? m : t).slice(2)) w[h]++;
    }
  }
  for (const h of ids) {
    const pct = (w[h] / g[h]) * 100;
    assert.ok(pct >= 38 && pct <= 62, h + ' wins ' + pct.toFixed(1) + '% with specials');
  }
  const legends = ['guanyu', 'zhugeliang', 'caocao', 'simayi', 'zhouyu'];   // v1.14.0: the first five legends (nine now, one line-up holds six)
  const combo = ['taishici', 'lumeng', 'huangzhong', 'ganning', 'zhangfei'];   // v1.14.0: 조운 is a legend now; 감녕's cavalry with 장비·여몽·황충's stuns
  let lw = 0;
  for (let i = 0; i < 100; i++) {
    const swap = i % 2;
    const bt = run(Object.assign({ seed: 500 + i, mine: swap ? combo : legends, theirs: swap ? legends : combo }, FUN));
    if (bt.winner === (swap ? 1 : 0)) lw++;
  }
  assert.ok(lw < 40, 'legends won ' + lw + ' of 100 with specials');
  const src = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const STAGES = Function('"use strict"; return ' + src.match(/var STAGES = (\[[\s\S]*?\]);/)[1])().filter((st) => st.ch === 1);   // v1.19.0: chapter 2 is in samguk_ch2
  const t5 = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];
  for (const st of STAGES) {
    let wins = 0;
    for (let i = 0; i < 40; i++) {
      const lv = st.lv, myLevels = {};   // v1.28.0: stages need levels now, so the side is levelled to the stage
      t5.forEach((id) => { myLevels[id] = lv; });
      const bt = run(Object.assign({ seed: 9000 + st.n * 100 + i, mine: t5, theirs: st.theirs, enemyNation: st.nation,
        enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, myLevels: myLevels }, FUN));
      if (bt.winner === 0) wins++;
    }
    assert.ok(wins >= 8, 'stage ' + st.n + ' won ' + wins + ' of 40 with specials');
  }
});
