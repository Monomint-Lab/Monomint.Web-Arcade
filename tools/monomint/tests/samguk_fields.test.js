// node --test tools/monomint/tests/samguk_fields.test.js
// 15 삼국 대행진 v1.14.0: every hero stays in a 35-65% band on each of the five fields.
// 2000 rounds per field (about 280 battles per hero), in a file of its own so it runs in parallel.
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

test('fields keep every hero in a 35-65% band, with specials and weather on', () => {
  const ids = HEROES.map((u) => u.id);
  for (const f of E.FIELD_IDS) {
    const r = E.rng(77), w = {}, g = {};
    ids.forEach((h) => { w[h] = 0; g[h] = 0; });
    const team = () => { const s = new Set(); while (s.size < 3) s.add(ids[Math.floor(r() * ids.length)]); return ['spear', 'archer', ...s]; };
    for (let i = 0; i < 2000; i++) {   // v1.14.0: 87 heroes, so 2000 rounds per field
      const a = team(), b = team();
      for (const swap of [0, 1]) {
        const m = swap ? b : a, t = swap ? a : b;
        const bt = run(Object.assign({ seed: 1000 + i * 2 + swap, mine: m, theirs: t, field: f, weather: E.WEATHER_IDS[i % 5], windSide: i % 2, myStyle: 'balanced', enemyStyle: 'balanced' }, FUN));   // v1.12.0: a hero test, so both sides think alike
        for (const h of m.slice(2)) g[h]++;
        for (const h of t.slice(2)) g[h]++;
        for (const h of (bt.winner === 0 ? m : t).slice(2)) w[h]++;
      }
    }
    for (const h of ids) {
      const pct = (w[h] / g[h]) * 100;
      assert.ok(pct >= 35 && pct <= 65, f + ' ' + h + ' wins ' + pct.toFixed(1) + '%');
    }
  }
});
