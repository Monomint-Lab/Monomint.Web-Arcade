'use strict';
// 15 삼국 대행진 v1.19.0 — history map chapter 2 「한중에서 이릉으로」 (215-222, stages 13-24).
// Checks the chapter table, its own map, the chapter buttons, KO/EN words and that the starter team can win
// every place at the enemy's level, getting harder along the road.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
const GUIDE = fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
const STAGES = Function('"use strict"; return ' + G.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
const CHAPTERS = Function('"use strict"; return ' + G.match(/var CHAPTERS = (\[[\s\S]*?\]);/)[1])();
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;
const CH2 = STAGES.filter((st) => st.ch === 2);
const T5 = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];

function run(cfg) {
  const b = new E.Battle(Object.assign({ aiMine: true }, cfg));
  let n = 0;
  while (!b.over && n < 20000) { b.step(1 / 20); n++; }
  return b;
}

test('ch2: chapter 2 runs 215-222 over stages 13-24', () => {
  // v1.20.0: the exact version lives in the newest test (samguk_ch3)
  assert.ok(/^1\.(19|[2-9]\d)\./.test(E.VERSION) && E.VERSION === U.VERSION);
  assert.deepStrictEqual(CHAPTERS[1], { n: 2, from: 215, to: 222, first: 13, last: 24 });
  assert.deepStrictEqual(CH2.map((st) => st.n), [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
  assert.ok(CH2.every((st) => st.lv >= 4 && st.lv <= 6), 'enemy Lv 4-6, above chapter 1');
  assert.ok(CH2.every((st) => Number.isInteger(st.look) && st.look >= 1 && st.look <= 10), 'every foe keep has its own look');
  assert.strictEqual(CH2[11].castle, 'yiling', 'the chapter ends in the fire at Yiling');
  assert.ok(E.FIELD_IDS.every((f) => CH2.some((st) => st.field === f)), 'every battlefield is used in chapter 2 too');
});

test('ch2: its own map of the Han and the upper Yangtze, drawn in code; 세력 사건 keeps the chapter-1 map', () => {
  assert.ok(/var MAP2 = \{/.test(G) && /var MAPS = \{ 1: MAP1, 2: MAP2[,\s]/.test(G));
  assert.ok(/var m = MAPS\[mapKey \|\| ch\] \|\| MAP1;/.test(G), 'a 위·오 chapter names its map, anything else falls back to MAP1');
  const names = G.match(/names: \[\['river\.han'[^\n]*/)[0];
  for (const k of ['river.han', 'river.jialing', 'river.jiang', 'mount.qinling']) assert.ok(names.includes("'" + k + "'"), k);
  assert.ok(!/\.(png|jpe?g|webp|gif)/.test(G.slice(G.indexOf('var MAP2 = {'), G.indexOf('var MAPS = {'))), 'no picture files');
});

test('ch2: chapter buttons, 44px, the next one opens after the last place of the chapter before', () => {
  for (const id of ['chNav', 'chPrev', 'chNext']) assert.ok(H.includes('id="' + id + '"'), id);
  assert.ok(/\.ch-btn \{[^}]*min-height: 44px;/.test(C), '44px');
  assert.ok(/\.ch-btn \{[^}]*font-size: 16px;/.test(C), '16px');
  assert.ok(/var open = !!next && unlocked\(next\.first\);/.test(G), 'next chapter opens with its first place');
  assert.ok(/if \(!to \|\| !unlocked\(to\.first\)\) return;/.test(G), 'a locked chapter cannot be opened');
  assert.ok(/renderChNav\(picking \? null : chap\);/.test(G), 'v1.36.0: the 위·오 stories have chapter buttons too');
});

test('ch2: KO/EN for every place, castle, chapter button and the map labels', () => {
  for (const lang of ['ko', 'en']) {
    for (const st of CH2) {
      for (const k of ['stage.' + st.n, 'stage.' + st.n + '.foe', 'stage.' + st.n + '.note', 'castle.' + st.castle]) assert.ok(D[lang][k], lang + ' ' + k);
    }
    for (const k of ['chapter.2', 'chPrev', 'chNext', 'chLock', 'allClear', 'allClearNext', 'a11y.chNav', 'a11y.chGo', 'a11y.chLock', 'river.jialing', 'mount.qinling']) {
      assert.ok(D[lang][k], lang + ' ' + k);
    }
    assert.ok(D[lang].allClear.includes('{n}') && D[lang].allClear.includes('{m}'), lang + ' allClear names the chapters');
    assert.ok(/\{n\}/.test(D[lang].chLock) && /\{name\}/.test(D[lang].chLock), lang + ' chLock');
  }
});

test('ch2: the guide lists all twelve places', () => {
  assert.ok(GUIDE.includes('한중에서 이릉으로'));
  for (const st of CH2) assert.ok(GUIDE.includes(D.ko['stage.' + st.n]), 'guide ' + st.n + ' ' + D.ko['stage.' + st.n]);
});

test('ch2: the starter team wins every place at the enemy level, and the road gets harder', () => {
  const rate = [];
  for (const st of CH2) {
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
