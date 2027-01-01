'use strict';
// 15 삼국 대행진 v1.23.0 — soldiers no longer stop in the middle of the field, and the history maps put every
// place where it really is: a small castle on the real spot, the road from castle to castle, a pin to the button,
// and today's place name under the map.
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
const EV = Function('"use strict"; return ' + G.match(/var EV_STAGES = (\[[\s\S]*?\]);/)[1])();
const GEO = Function('"use strict"; return ' + G.match(/var GEO = (\{[\s\S]*?\});/)[1])();
const mapVar = (v) => Function('"use strict"; return ' + G.match(new RegExp('var ' + v + ' = (\\{[\\s\\S]*?\\n  \\});'))[1])();
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;
const MAPS = { 1: 'MAP1', 2: 'MAP2', 3: 'MAP3', 4: 'MAP4', 5: 'MAP5', evwei: 'MAPEW', evwu: 'MAPEU' };
const ROUTES = Function('"use strict"; return ' + G.match(/var ROUTES = (\{[\s\S]*?\} \});/)[1])();
// v1.36.0: each 촉 chapter and each 위·오 chapter is one map view; a 위·오 chapter names the map it uses
const GROUPS = [1, 2, 3, 4, 5].map((c) => ({ id: String(c), map: String(c), list: STAGES.filter((st) => st.ch === c) }))
  .concat(['wei', 'wu'].reduce((a, f) => a.concat(ROUTES[f].chapters.map((c) => ({ id: f + c.n, map: c.map, list: EV.filter((st) => st.ev === f && st.ch === c.n) }))), []));
const spot = (m, st) => { const g = GEO[st.castle], p = m.proj; return [180 + (g[1] - p.lon) * p.k * Math.cos(p.lat * Math.PI / 180), 190 - (g[0] - p.lat) * p.k]; };
const seg = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
};

test('v1.24.0 or later: version', () => {
  assert.ok(/^1\.(2[4-9]|[3-9]\d)\./.test(E.VERSION), 'v1.24.0 or later: ' + E.VERSION);
  assert.strictEqual(U.VERSION, E.VERSION);
});

test('march: a bow walks up to the wall before it shoots the castle, it does not stop mid-field', () => {
  const b = new E.Battle({ seed: 3, mine: ['archer', 'swordsman'], theirs: ['spear'], weather: 'clear', field: 'gate' });
  b.sides[0].food = 9999;
  const ar = b.deploy(0, 0);
  let last = ar.x, still = 0;
  for (let n = 0; n < 4000 && still < 40; n++) { b.sides[1].food = 0; b.step(1 / 20); still = Math.abs(ar.x - last) < 0.01 ? still + 1 : 0; last = ar.x; }
  const gap = ar.x - 74;   // the enemy castle's front edge
  assert.ok(gap <= 72, 'stops at most 70 from the wall, not at its full range 110: ' + gap.toFixed(1));
  assert.ok(gap >= 40, 'still shoots from a little way off: ' + gap.toFixed(1));
  assert.ok(/var SIEGE = 70;/.test(fs.readFileSync(path.join(APP, 'engine.js'), 'utf8')));
  assert.ok(/ft\.gap <= this\.reachOf\(u, ft\)/.test(fs.readFileSync(path.join(APP, 'engine.js'), 'utf8')));
});

test('march: a bow still shoots a soldier from its full range', () => {
  const b = new E.Battle({ seed: 3, mine: ['archer'], theirs: ['spear'], weather: 'clear', field: 'gate' });
  b.sides[0].food = 9999;
  const ar = b.deploy(0, 0);
  const ft = { unit: { x: 0 }, gap: 100 };
  assert.ok(b.reachOf(ar, ft) >= U.BY_ID.archer.range, 'range against soldiers unchanged');
  assert.strictEqual(b.reachOf(ar, { unit: null, gap: 100 }), 70, 'against the castle: 70');
});

test('march: in the canyon a sword walks past a bow standing to shoot', () => {
  const b = new E.Battle({ seed: 3, mine: ['archer', 'swordsman'], theirs: ['spear'], weather: 'clear', field: 'canyon' });
  b.sides[0].food = 9999;
  const ar = b.deploy(0, 0);
  for (let n = 0; n < 600; n++) { b.sides[1].food = 0; b.step(1 / 20); }
  const sw = b.deploy(0, 1);
  for (let n = 0; n < 1200; n++) { b.sides[1].food = 0; b.step(1 / 20); }
  assert.ok(sw.x < ar.x - 10, 'the sword got in front of the bow: sword ' + sw.x.toFixed(0) + ', bow ' + ar.x.toFixed(0));
});

test('map: every place has a real spot, a KO/EN name for today, and each map has its own projection', () => {
  for (const st of STAGES.concat(EV)) {
    const g = GEO[st.castle];
    assert.ok(g && g[0] > 25 && g[0] < 40 && g[1] > 100 && g[1] < 122, st.castle + ' lat/lon in China');
    for (const lang of ['ko', 'en']) assert.ok(D[lang]['real.' + st.castle], lang + ' real.' + st.castle);
  }
  assert.ok(D.ko.mapReal.includes('{p}') && D.en.mapReal.includes('{p}'));
  assert.ok(/var MAPS = \{ 1: MAP1, 2: MAP2, 3: MAP3, 4: MAP4, 5: MAP5, evwei: MAPEW, evwu: MAPEU \};/.test(G), 'both 세력 사건 roads have their own map');
  for (const id of Object.keys(MAPS)) { const m = mapVar(MAPS[id]); assert.ok(m.proj && m.proj.k > 10 && m.proj.k < 200, id + ' projection'); }
  for (const G0 of GROUPS) {
    const id = G0.id, m = mapVar(MAPS[G0.map]);
    for (const st of G0.list) {
      const p = spot(m, st);
      assert.ok(p[0] >= 8 && p[0] <= 352 && p[1] >= 8 && p[1] <= 372, id + ' ' + st.n + ' castle on the map');
    }
  }
  assert.ok(!/\.(png|jpe?g|webp|gif)/.test(G.slice(G.indexOf('var MAP1 = {'), G.indexOf('function spot('))), 'no picture files');
});

test('map: buttons sit near their own castle on a short pin, off the road, off other castles and off each other', () => {
  for (const G0 of GROUPS) {
    const id = G0.id, m = mapVar(MAPS[G0.map]), list = G0.list, R = list.map((st) => spot(m, st));
    list.forEach((st, i) => {
      const pin = Math.hypot(st.at[0] - R[i][0], st.at[1] - R[i][1]);
      assert.ok(pin >= 26 && pin <= 100, id + ' ' + st.n + ' pin ' + pin.toFixed(0) + ' (the castle shows beside the button)');
      assert.ok(st.at[0] >= 22 && st.at[0] <= 338 && st.at[1] >= 22 && st.at[1] <= 358, id + ' ' + st.n + ' button inside');
      list.forEach((o, j) => {
        if (j === i) return;
        assert.ok(Math.hypot(st.at[0] - R[j][0], st.at[1] - R[j][1]) >= 26, id + ' button ' + st.n + ' leaves castle ' + o.n + ' visible');
        if (j > i) assert.ok(Math.hypot(st.at[0] - o.at[0], st.at[1] - o.at[1]) >= 52, id + ' ' + st.n + '-' + o.n + ' apart');
      });
      for (let s = 1; s < list.length; s++) assert.ok(seg(st.at, R[s - 1], R[s]) >= 26, id + ' button ' + st.n + ' off road ' + list[s - 1].n + '-' + list[s].n);
    });
  }
});

test('map: drawn with castles on the real spots, pins and today\'s name under the map; the share card uses the real road', () => {
  assert.ok(/var m = MAPS\[mapKey \|\| ch\] \|\| MAP1;/.test(G));
  assert.ok(/var real = on\.map\(function \(st\) \{ return spot\(m, st\); \}\);/.test(G), 'the road joins the real castles');
  assert.ok(/function castleIcon\(p, done, on\)/.test(G) && /castleIcon\(real\[j\]/.test(G), 'a small castle on each spot');
  assert.ok(/x2: st\.at\[0\], y2: st\.at\[1\]/.test(G), 'a pin from the castle to the button');
  assert.ok(/t\('mapReal', \{ p: t\('real\.' \+ sel\.castle\) \}\)/.test(G), 'today\'s place under the map');
  assert.ok(/sp = chap\.map\(function \(q\) \{ return spot\(sm, q\); \}\)/.test(G), 'share card road');
  assert.ok(/실제 위치/.test(GUIDE) && /지금의/.test(GUIDE), 'guide explains the real map');
  assert.ok(/성 앞까지|성벽 앞/.test(GUIDE), 'guide explains shooters walk up to the wall');
});
