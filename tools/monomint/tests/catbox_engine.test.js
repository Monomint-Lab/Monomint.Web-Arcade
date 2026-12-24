'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../../../apps/21-cat-box/engine.js');

const area = (s) => E.STAGES[s - 1].W * E.STAGES[s - 1].H;

test('21: every stage box can be filled, pieces cover it exactly', () => {
  for (const st of E.STAGES) {
    for (let seed = 1; seed <= 60; seed++) {
      const P = E.make(st.id, seed);
      assert.strictEqual(P.reduce((n, p) => n + p.shape.length, 0), area(st.id));
      const g = E.occupancy(st.W, st.H, P.map((p) => p.sol));
      assert.ok(g.every((v) => v >= 0), `stage ${st.id} seed ${seed}`);
    }
    assert.ok(E.solve(st.id, E.make(st.id, 7), E.make(st.id, 7).map(() => null)), `solver stage ${st.id}`);
  }
});

test('21: stages 7-10 stay solvable within the hint solver budget', () => {
  assert.strictEqual(E.STAGES.length, 20);
  for (const id of [7, 8, 9, 10]) {
    for (let n = 0; n < 40; n++) {
      const P = E.make(id, E.practice(id, n).seed);
      assert.ok(E.solve(id, P, P.map(() => null)), `stage ${id} box ${n}`);
    }
  }
});

test('21: daily box is the same for the same date, 60 days solvable', () => {
  for (let i = 0; i < 60; i++) {
    const key = new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10);
    const a = E.daily(key);
    assert.deepStrictEqual(E.make(a.stage, a.seed), E.make(a.stage, E.daily(key).seed));
    assert.strictEqual(a.stage, new Date(key).getUTCDay() === 6 ? 4 : 3);
    assert.ok(E.solve(a.stage, E.make(a.stage, a.seed), E.make(a.stage, a.seed).map(() => null)));
  }
});

test('21: a placement that blocks the box is found by wrong()', () => {
  const P = E.make(3, 1);
  const st = E.STAGES[2];
  const none = P.map(() => null);
  let blocked = null;
  for (let i = 0; i < P.length && !blocked; i++) {
    for (let c = 0; c < st.W * st.H && !blocked; c++) {
      const cells = E.fitAt(st.W, st.H, none, P[i].shape, c % st.W, c / st.W | 0, 0);
      if (!cells) continue;
      const t = none.slice(); t[i] = cells;
      if (!E.solve(3, P, t)) blocked = { i, t };
    }
  }
  assert.ok(blocked);
  const w = E.wrong(3, P, blocked.t, [blocked.i]);
  assert.deepStrictEqual(w.bad, [blocked.i]);
  assert.ok(E.solve(3, P, w.base));
});

test('21: shapes get their own face and corners read as corner', () => {
  assert.strictEqual(E.kind([[0, 0], [1, 0]]), 'baby');
  assert.strictEqual(E.kind([[0, 0], [1, 0], [2, 0]]), 'long');
  assert.strictEqual(E.kind([[0, 0], [1, 0], [0, 1], [1, 1]]), 'chonk');
  assert.strictEqual(E.kind([[0, 0], [1, 0], [2, 0], [0, 1]]), 'diva');
  assert.strictEqual(E.kind([[0, 0], [1, 0], [2, 0], [1, 1]]), 'imp');
  assert.strictEqual(E.kind([[0, 0], [1, 0], [1, 1], [2, 1]]), 'wavy');
  assert.deepStrictEqual(E.moods(5, 5, [[[0, 0], [1, 0]], null]), ['corner', null]);
});
