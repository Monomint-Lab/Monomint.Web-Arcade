'use strict';
// 15 삼국 대행진 v1.22.0 — history map chapter 5 「삼국의 끝」 (264-280, stages 49-60).
// Checks the chapter table, its own map of the Yangtze, KO/EN words, the guide, and that the
// starter team can win every place at the enemy's level, getting harder along the road.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const GUIDE = fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
const STAGES = Function('"use strict"; return ' + G.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
const CHAPTERS = Function('"use strict"; return ' + G.match(/var CHAPTERS = (\[[\s\S]*?\]);/)[1])();
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;
const CH5 = STAGES.filter((st) => st.ch === 5);
const T5 = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];

function run(cfg) {
  const b = new E.Battle(Object.assign({ aiMine: true }, cfg));
  let n = 0;
  while (!b.over && n < 20000) { b.step(1 / 20); n++; }
  return b;
}

test('ch5: version 1.22.0 and chapter 5 runs 264-280 over stages 49-60', () => {
  assert.ok(/^1\.(2[2-9]|[3-9]\d)\./.test(E.VERSION), 'v1.22.0 or later');
  assert.strictEqual(U.VERSION, E.VERSION);
  assert.deepStrictEqual(CHAPTERS[4], { n: 5, from: 264, to: 280, first: 49, last: 60 });
  assert.strictEqual(CHAPTERS.length, 5, 'the story ends in 280, so chapter 5 is the last');
  assert.deepStrictEqual(CH5.map((st) => st.n), [49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60]);
  assert.ok(CH5.every((st) => st.lv === 10), 'enemy Lv 10, the top level, all through the last chapter');
  assert.ok(CH5.every((st) => st.year >= 264 && st.year <= 280), 'every place inside the chapter years');
  assert.ok(CH5.every((st, i) => i === 0 || st.year >= CH5[i - 1].year), 'years run forward');
  assert.ok(CH5.every((st) => st.nation === 'wu'), 'the last chapter is fought against Wu');
  assert.ok(CH5.every((st) => st.foodMul >= 0.8 && st.foodMul <= 1.2 && st.enemyCastle <= 5000), 'numbers inside the usual range');
  assert.ok(CH5.every((st) => Number.isInteger(st.look) && st.look >= 1 && st.look <= 10), 'every foe keep has its own look');
  assert.strictEqual(CH5[11].look, 10, 'the last camp is the biggest keep');
  assert.ok(E.FIELD_IDS.every((f) => CH5.some((st) => st.field === f)), 'every battlefield is used in chapter 4 too');
});

test('ch5: its own map of the Yangtze, drawn in code, and no route line crosses another place', () => {
  assert.ok(/var MAP5 = \{/.test(G) && /var MAPS = \{ 1: MAP1, 2: MAP2, 3: MAP3, 4: MAP4, 5: MAP5[,\s}]/.test(G));
  const names = G.match(/names: \[\['river\.jiang', \d+[^\n]*/)[0];
  for (const k of ['river.jiang', 'river.han', 'mount.wushan', 'lake.dongting']) assert.ok(names.includes("'" + k + "'"), k);
  assert.ok(!/\.(png|jpe?g|webp|gif)/.test(G.slice(G.indexOf('var MAP5 = {'), G.indexOf('var MAPS = {'))), 'no picture files');
  for (const st of CH5) assert.ok(st.at[0] >= 22 && st.at[0] <= 338 && st.at[1] >= 22 && st.at[1] <= 358, st.n + ' inside the map');
  for (const a of CH5) for (const b of CH5) if (a.n < b.n) assert.ok(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) >= 52, a.n + '-' + b.n + ' apart');
  const seg = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
  };
  // v1.23.0: the road runs between the real castles (each map's own projection), and no button sits on it
  const MAP = Function('"use strict"; return ' + G.match(/var MAP5 = (\{[\s\S]*?\n  \});/)[1])();
  const GEO = Function('"use strict"; return ' + G.match(/var GEO = (\{[\s\S]*?\});/)[1])();
  const spot = (st) => { const g = GEO[st.castle], p = MAP.proj; return [180 + (g[1] - p.lon) * p.k * Math.cos(p.lat * Math.PI / 180), 190 - (g[0] - p.lat) * p.k]; };
  for (let i = 1; i < CH5.length; i++) {
    for (const o of CH5) assert.ok(seg(o.at, spot(CH5[i - 1]), spot(CH5[i])) >= 26, 'route ' + CH5[i - 1].n + '-' + CH5[i].n + ' passes clear of button ' + o.n);
  }
});

test('ch5: KO/EN for every place, castle and map label', () => {
  for (const lang of ['ko', 'en']) {
    for (const st of CH5) {
      for (const k of ['stage.' + st.n, 'stage.' + st.n + '.foe', 'stage.' + st.n + '.note', 'castle.' + st.castle]) assert.ok(D[lang][k], lang + ' ' + k);
    }
    for (const k of ['chapter.5', 'mount.wushan', 'lake.dongting', 'allClearEnd']) assert.ok(D[lang][k], lang + ' ' + k);
  }
  for (const st of CH5) {
    for (const id of st.theirs) assert.ok(U.BY_ID[id], st.n + ' ' + id);
    const heads = st.theirs.filter((id) => U.BY_ID[id].tier !== 'soldier');
    assert.strictEqual(heads.length, 3, st.n + ' three Wu generals');
    assert.ok(heads.every((id) => U.BY_ID[id].nation === 'wu'), st.n + ' all Wu');
  }
});

test('ch5: the guide lists all twelve places', () => {
  assert.ok(GUIDE.includes('삼국의 끝'));
  for (const st of CH5) assert.ok(GUIDE.includes(D.ko['stage.' + st.n]), 'guide ' + st.n + ' ' + D.ko['stage.' + st.n]);
});

test('ch5: the starter team wins every place at the enemy level, and the road gets harder', () => {
  const rate = [];
  for (const st of CH5) {
    const myLevels = {};
    T5.forEach((id) => { myLevels[id] = st.lv; });
    for (const mode of [{}, { field: st.field }, { field: st.field, specials: true, wxShift: true }]) {
      let wins = 0;
      for (let i = 0; i < 40; i++) {
        const bt = run(Object.assign({ seed: 9000 + st.n * 100 + i, mine: T5, theirs: st.theirs, enemyNation: st.nation,
          enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, myLevels: myLevels }, mode));
        if (bt.winner === 0) wins++;
      }
      assert.ok(wins >= 8, 'stage ' + st.n + ' ' + JSON.stringify(mode) + ' won ' + wins + ' of 40');
      if (!mode.field) rate.push(wins);
    }
  }
  const head = rate.slice(0, 4).reduce((a, b) => a + b, 0), tail = rate.slice(8).reduce((a, b) => a + b, 0);
  assert.ok(head > tail, 'first four places are easier than the last four (' + head + ' vs ' + tail + ')');
});
