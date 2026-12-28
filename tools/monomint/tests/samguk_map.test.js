'use strict';
// 15 삼국 대행진 v1.16.0 — the history map campaign (chapter 1, stages 1-12).
// Checks the STAGES table, the map spots, old-save star moves and the KO/EN words for every place.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const STAGES = Function('"use strict"; return ' + G.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
const STAR_MOVE = Function('"use strict"; return ' + G.match(/var STAR_MOVE = (\{[^}]*\});/)[1])();
const CHAPTERS = Function('"use strict"; return ' + G.match(/var CHAPTERS = (\[[\s\S]*?\]);/)[1])();
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;

test('map: 12 places per chapter, numbered in order, years inside the chapter, no two on one spot', () => {
  // v1.19.0: chapter 2 (13-24) has its own map, so spots only have to be apart inside one chapter
  assert.strictEqual(STAGES.length, 12 * CHAPTERS.length);
  assert.deepStrictEqual(CHAPTERS.map((c) => c.n), CHAPTERS.map((c, i) => i + 1));
  STAGES.forEach((st, i) => assert.strictEqual(st.n, i + 1));
  for (const ch of CHAPTERS) {
    const mine = STAGES.filter((st) => st.ch === ch.n);
    assert.strictEqual(mine.length, 12, 'chapter ' + ch.n);
    assert.strictEqual(mine[0].n, ch.first);
    assert.strictEqual(mine[11].n, ch.last);
    const spots = new Set();
    mine.forEach((st, i) => {
      assert.ok(st.year >= ch.from && st.year <= ch.to, st.n + ' year ' + st.year);
      if (i) assert.ok(st.year >= mine[i - 1].year, 'years never go back: ' + st.n);
      const [x, y] = st.at;
      assert.ok(x >= 22 && x <= 338 && y >= 22 && y <= 358, st.n + ' spot inside the map with room for a 44px button');
      for (const o of mine) if (o !== st) assert.ok(Math.hypot(o.at[0] - x, o.at[1] - y) >= 52, st.n + ' and ' + o.n + ' do not touch');
      spots.add(x + ',' + y);
      assert.ok(['wei', 'wu'].includes(st.nation), st.n);
      assert.ok(st.theirs.length === 6 && st.theirs.every((id) => U.BY_ID[id]), st.n + ' foe line-up');
      assert.ok(st.lv >= 1 && st.lv <= 10 && Number.isInteger(st.lv), st.n + ' lv');
      assert.ok(st.foodMul >= 0.8 && st.foodMul <= 1.2 && st.enemyCastle >= 2400 && st.enemyCastle <= 5000, st.n);
      assert.ok(st.schemes.every((id) => E.SCHEMES && E.SCHEMES[id] || /^[a-z]+$/.test(id)), st.n + ' schemes');
    });
    assert.strictEqual(spots.size, 12);
  }
  STAGES.filter((st) => st.ch === 1).forEach((st) => assert.ok(st.lv >= 1 && st.lv <= 5, st.n + ' chapter 1 stays Lv1-5'));   // v1.28.0: the curve climbs faster
  for (let i = 1; i < STAGES.length; i++) assert.ok(STAGES[i].lv >= STAGES[i - 1].lv, 'enemy level never drops along the route');
  for (let i = 1; i < CHAPTERS.length; i++) assert.ok(CHAPTERS[i].from >= CHAPTERS[i - 1].to, 'chapters run on in time');
});

test('map: the five older stages keep their stars on the new map (once, marked with mapV 1)', () => {
  assert.deepStrictEqual(Object.keys(STAR_MOVE).map(Number), [1, 2, 3, 4, 5]);
  const to = Object.values(STAR_MOVE);
  assert.strictEqual(new Set(to).size, 5, 'no two old stages land on one place');
  to.forEach((n) => assert.ok(n >= 1 && n <= 12));
  assert.ok(/r\.mapV !== 1/.test(G) && /mapV: 1/.test(G), 'moved once, then saved with mapV 1');
  assert.ok(/function unlocked\(n\) \{[\s\S]*?return n === 1 \|\| rec\.stars\[n - 1\] > 0 \|\| rec\.stars\[n\] > 0;/.test(G), 'a cleared place stays open');
});

test('map: every place has a KO/EN name, foe line, one-line history and castle name', () => {
  for (const lang of ['ko', 'en']) {
    for (const st of STAGES) {
      for (const k of ['stage.' + st.n, 'stage.' + st.n + '.foe', 'stage.' + st.n + '.note', 'castle.' + st.castle]) assert.ok(D[lang][k], lang + ' ' + k);
    }
    for (const k of ['chapter', ...CHAPTERS.map((c) => 'chapter.' + c.n), 'mapNote', 'a11y.map', 'river.he', 'river.huai', 'river.han', 'river.jiang']) assert.ok(D[lang][k], lang + ' ' + k);
  }
  assert.ok(/Ch(apter)? \{n\}|\{n\}/.test(D.en.chapter));
});

test('map: the start screen draws an SVG history map with one 44px button per place, no picture files', () => {
  const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  for (const id of ['mapCh', 'histMap', 'mapSvg', 'stageList', 'mapNote', 'mapScene']) assert.ok(H.includes('id="' + id + '"'), id);
  assert.ok(/<svg class="hmap-svg"[^>]*viewBox="0 0 360 380"/.test(H));
  assert.ok(G.includes('function drawHistMap(') && G.includes("createElementNS(SVGNS"), 'map drawn in code');
  assert.ok(/\.stage-btn \{[^}]*width: 44px;[^}]*height: 44px;/.test(C), '44px round buttons');
  assert.ok(!/\.(png|jpe?g|webp|gif)/.test(G.slice(G.indexOf('function drawHistMap('), G.indexOf('function renderStart('))), 'no picture files');
});
