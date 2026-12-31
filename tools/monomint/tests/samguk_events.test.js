'use strict';
// 15 삼국 대행진 v1.18.0 — 세력 사건 (faction events): the Wei road and the Wu road, seven places each.
// Checks the EV_STAGES table, the opening rule, the side colour, the save fields, KO/EN words and that
// every place can be won with the starter team at the level a chapter-1 player has.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const EV = Function('"use strict"; return ' + G.match(/var EV_STAGES = (\[[\s\S]*?\]);/)[1])();
const STAGES = Function('"use strict"; return ' + G.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;

test('events: v1.36.0 two roads of sixty in five chapters of twelve, numbered 501-560 and 601-660, years in order', () => {
  assert.ok(/^1\.(1[89]|[2-9]\d)\./.test(E.VERSION), 'v1.18.0 or later');
  assert.strictEqual(EV.length, 120);
  for (const [fac, base] of [['wei', 500], ['wu', 600]]) {
    const road = EV.filter((st) => st.ev === fac);
    assert.strictEqual(road.length, 60, fac);
    road.forEach((st, i) => {
      assert.strictEqual(st.n, base + i + 1, fac + ' numbering');
      assert.strictEqual(st.i, i + 1, fac + ' place number');
      assert.strictEqual(st.ch, Math.floor(i / 12) + 1, st.n + ' chapter');
      if (i) assert.ok(st.year >= road[i - 1].year, st.n + ' year after the one before');
      if (i) assert.ok(st.lv >= road[i - 1].lv, st.n + ' level never drops');
      assert.ok(st.at[0] >= 22 && st.at[0] <= 338 && st.at[1] >= 22 && st.at[1] <= 358, st.n + ' spot on the map');
      for (let j = 0; j < i; j++) {
        if (road[j].ch !== st.ch) continue;
        const d = Math.hypot(st.at[0] - road[j].at[0], st.at[1] - road[j].at[1]);
        assert.ok(d >= 52, st.n + ' and ' + road[j].n + ' too close: ' + d.toFixed(1));
      }
    });
    // the difficulty of place i follows 촉 battle i, so all three stories climb the same way
    road.forEach((st, i) => {
      const m = STAGES[i];
      assert.strictEqual(st.lv, m.lv, st.n + ' level as 촉 ' + m.n);
      assert.strictEqual(st.enemyCastle, m.enemyCastle, st.n + ' castle as 촉 ' + m.n);
    });
    const R = Function('"use strict"; return ' + G.match(/var ROUTES = (\{[\s\S]*?\} \});/)[1])()[fac];
    assert.strictEqual(R.first, base + 1); assert.strictEqual(R.last, base + 60);
    assert.strictEqual(R.chapters.length, 5, fac + ' five chapters');
    R.chapters.forEach((c, k) => { assert.strictEqual(c.first, base + k * 12 + 1); assert.strictEqual(c.last, base + k * 12 + 12); });
  }
  // no key is shared with the campaign, now or when it reaches 100 places
  EV.forEach((st) => assert.ok(st.n > 100 && !STAGES.some((m) => m.n === st.n)));
});

test('events: each foe is an army of one other nation, with real units, a field and stratagems', () => {
  for (const st of EV) {
    assert.ok(st.nation !== st.ev, st.n + ' fights another nation');
    assert.strictEqual(st.theirs.length, 6, st.n + ' six units');
    const heroes = st.theirs.filter((id) => U.BY_ID[id] && U.BY_ID[id].tier !== 'soldier');
    assert.strictEqual(heroes.length, 3, st.n + ' three generals');
    st.theirs.forEach((id) => assert.ok(U.BY_ID[id], st.n + ' unknown ' + id));
    heroes.forEach((id) => assert.strictEqual(U.BY_ID[id].nation, st.nation, st.n + ' ' + id + ' is ' + st.nation));
    assert.ok(E.FIELD_IDS.includes(st.field), st.n + ' field');   // v1.36.0: any of the eight fields
    assert.ok(st.look >= 1 && st.look <= 10, st.n + ' castle look');
  }
});

test('events: they open after Hefei, keep their own stars, and the chosen side colours my castle', () => {
  assert.ok(/var EV_OPEN_AT = 12;/.test(G), 'opens after place 12 (합비)');
  assert.ok(/function evOpen\(\) \{ return \(rec\.stars\[EV_OPEN_AT\] \|\| 0\) > 0; \}/.test(G));
  assert.ok(/if \(isEv\(n\)\) return evOpen\(\) && \(n === routeOf\(n\)\.first \|\| rec\.stars\[n - 1\] > 0 \|\| rec\.stars\[n\] > 0\);/.test(G), 'a road opens one place at a time');
  assert.ok(/EV_STAGES\.forEach\(function \(e\) \{ st\[e\.n\] =/.test(G), 'event stars survive a reload');
  assert.ok(/fac: r\.fac === 'wei' \|\| r\.fac === 'wu' \? r\.fac : ''/.test(G), 'only wei or wu is kept as the side');
  assert.ok(/myNation: stage\.ev \|\| 'shu'/.test(G), 'the battle gets the side');
  assert.ok(/castleNation\(side\) \{ return side === 1 \? stage\.nation : stage\.ev \|\|/.test(G), 'my castle wears the side');
  assert.ok(/gift = !!\(first && rt && stage\.n === rt\.last\)/.test(G) && /rec\.tickets = \(rec\.tickets \|\| 0\) \+ 1/.test(G), 'the last place gives one ticket, once');
  // engine: myNation is the soldiers' fallback colour, so a team with no heroes wears the side
  const b = new E.Battle({ seed: 3, mine: ['spear', 'archer'], theirs: ['spear'], myNation: 'wu' });
  b.sides[0].food = 999; b.sides[0].slots[0].ready = 0; b.deploy(0, 0);
  const mine = b.units.filter((u) => u.side === 0);
  assert.ok(mine.length && mine.every((u) => u.nation === 'wu'), 'soldiers wear wu');
  const c = new E.Battle({ seed: 3, mine: ['spear', 'archer'], theirs: ['spear'] });
  c.sides[0].food = 999; c.sides[0].slots[0].ready = 0; c.deploy(0, 0);
  assert.ok(c.units.filter((u) => u.side === 0).every((u) => u.nation === 'shu'), 'campaign default stays shu');
});

test('events: tabs, side cards and swap button are 44px and every place has KO/EN words', () => {
  for (const id of ['tabMain', 'tabWei', 'tabWu', 'resultGift']) assert.ok(H.includes('id="' + id + '"'), id);   // v1.38.0 three kingdom tabs, no pick cards
  for (const id of ['tabEv', 'facPick', 'facSwap']) assert.ok(!H.includes('id="' + id + '"'), 'gone: ' + id);
  const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  assert.ok(/\.ev-tab \{[^}]*min-height: 48px;/.test(C) && /\.ev-tabs--3 \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/.test(C));
  for (const lang of ['ko', 'en']) {
    for (const st of EV) for (const k of ['stage.' + st.n, 'stage.' + st.n + '.foe', 'stage.' + st.n + '.note', 'stage.' + st.n + '.more', 'castle.' + st.castle,
      'story.' + st.n + '.1', 'story.' + st.n + '.2', 'story.' + st.n + '.3']) assert.ok(D[lang][k], lang + ' ' + k);
    for (const f of ['wei', 'wu']) for (let c = 1; c <= 5; c++) assert.ok(D[lang]['evch.' + f + '.' + c], lang + ' evch.' + f + '.' + c);
    for (const k of ['ev.tabMain', 'ev.tabWei', 'ev.tabWu', 'ev.tabSub', 'ev.lockShort', 'ev.locked', 'ev.route.wei', 'ev.route.wu',
      'ev.title', 'ev.next', 'ev.gift', 'evNo', 'evAllClear', 'a11y.evTabs']) assert.ok(D[lang][k], lang + ' ' + k);
  }
});

test('events: every place is winnable (at least 8 of 40) with the starter team at the enemy level', () => {
  const t5 = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];
  for (const st of EV) {
    const myLevels = {};
    t5.forEach((id) => { myLevels[id] = st.lv; });   // v1.36.0: like the 촉 chapters, the side is levelled to the place
    let wins = 0;
    for (let i = 0; i < 40; i++) {
      const b = new E.Battle({ aiMine: true, seed: 9000 + st.n * 100 + i, mine: t5, theirs: st.theirs, enemyNation: st.nation,
        enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, myLevels: myLevels, specials: true, wxShift: true, myNation: st.ev, field: st.field });
      let n = 0;
      while (!b.over && n < 20000) { b.step(1 / 20); n++; }
      if (b.winner === 0) wins++;
    }
    assert.ok(wins >= 8, st.n + ' won ' + wins + ' of 40');
  }
});
