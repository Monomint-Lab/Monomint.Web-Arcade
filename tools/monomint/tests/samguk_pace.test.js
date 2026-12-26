// node --test tools/monomint/tests/samguk_pace.test.js
// 15 삼국 대행진: the opening and the siege as the page plays them (E.paceFor): four free soldiers at once,
// a first fall inside 15 s on stage 1, and one sally when the enemy castle is down to half.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const E = require(path.join(APP, 'engine.js'));
const src = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const STAGES = Function('"use strict"; return ' + src.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
const TEAM = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer', 'cavalry'];

function make(st, seed, extra) {
  return new E.Battle(Object.assign({ seed: seed, mine: TEAM, theirs: st.theirs, enemyNation: st.nation,
    enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, field: st.field,
    specials: true, wxShift: true, lightning: true }, E.paceFor(st), extra));
}

test('vanguard: four free soldiers inside the first second, then they cost food again', () => {
  const b = make(STAGES[0], 1);
  let sent = 0;
  for (let n = 0; n < 20; n++) {
    for (let i = 0; i < TEAM.length; i++) if (b.deploy(0, i)) sent++;
    b.step(1 / 20);
  }
  assert.strictEqual(sent, 4);
  assert.strictEqual(b.sides[0].van, 0);
  assert.strictEqual(b.isFree(0, 3), false);
  assert.ok(b.sides[0].food >= 50, 'no food was spent');
});

test('first 15 seconds: somebody falls on stage 1, and the win rate stays high', () => {
  let wins = 0;
  for (let i = 0; i < 40; i++) {
    const b = make(STAGES[0], 100 + i, { aiMine: true });
    let first = 0;
    while (!b.over) {
      b.step(1 / 20);
      if (!first && b.sides[0].kills + b.sides[1].kills > 0) first = b.t;
    }
    assert.ok(first > 0 && first <= 15, 'seed ' + (100 + i) + ' first fall at ' + first.toFixed(1) + 's');
    if (b.winner === 0) wins++;
  }
  assert.ok(wins >= 30, 'stage 1 won ' + wins + ' of 40');
});

test('sally: once, at half castle, the strongest enemy hero and a soldier; never without the flag', () => {
  for (const sally of [0.6, 0]) {
    const b = make(STAGES[0], 3, { sally: sally, foeVanguard: 0 });
    b.sides[1].castle = b.sides[1].castleMax * 0.51;
    b.step(1 / 20);
    assert.strictEqual(b.units.length, 0);
    b.sides[1].castle = b.sides[1].castleMax * 0.5;
    b.step(1 / 20);
    const ev = b.events.filter((e) => e.k === 'sally');
    b.step(1 / 20);
    assert.strictEqual(ev.length, sally ? 1 : 0);
    assert.strictEqual(b.units.length, sally ? 2 : 0);
    if (sally) {
      assert.strictEqual(ev[0].id, 'xuchu');
      assert.strictEqual(b.events.filter((e) => e.k === 'sally').length, 1);
    }
  }
});
