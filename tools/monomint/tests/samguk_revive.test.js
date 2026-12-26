// 부활 (Battle.prototype.revive): node tools/monomint/tests/samguk_revive.test.js
var assert = require('assert');
var E = require('../../../apps/15-samguk-march/engine.js');

function lost(foeLeft, cause) {
  var b = new E.Battle({ seed: 7, mine: ['spear', 'archer', 'cavalry'], theirs: ['spear', 'archer', 'cavalry'] });
  for (var i = 0; i < 200; i++) b.step(0.05);
  b.sides[1].castle = Math.round(b.sides[1].castleMax * foeLeft);
  b.sides[0].castle = 0;
  b.finish(1, cause || 'castle');
  return b;
}

assert.strictEqual(lost(0.31).revive(), false, 'too far from the enemy castle');
assert.strictEqual(lost(0.2, 'quit').revive(), false, 'a retreat cannot be revived');

var b = lost(0.3);
assert.strictEqual(b.revive(), true);
assert.strictEqual(b.over, false);
assert.strictEqual(b.sides[0].castle, Math.round(b.sides[0].castleMax * 0.5));
assert.strictEqual(b.sides[0].food, E.foodCap(b.sides[0].farm));
assert.ok(b.roundS - b.t >= E.REVIVE_S);
b.finish(1, 'castle');
assert.strictEqual(b.revive(), false, 'once per battle');

var late = lost(0.1, 'time');
late.t = late.roundS;
assert.strictEqual(late.revive(), true);
late.step(0.05);
assert.strictEqual(late.over, false, 'a time-up defeat gets more time');

function replay() {
  var x = lost(0.2);
  x.revive();
  for (var i = 0; i < 1200 && !x.over; i++) x.step(0.05);
  return JSON.stringify([x.t, x.winner, x.sides[0].castle, x.sides[1].castle, x.units.map(function (u) { return [u.uid, u.x, u.hp]; })]);
}
assert.strictEqual(replay(), replay(), 'same seed, same battle after a revive');
console.log('samguk_revive: ok');
