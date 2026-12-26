'use strict';
/* apps/19-queenraged/fx.js — 손맛 연출의 순수 로직. 실행: node --test tools/monomint/tests/queenraged_fx.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const FX = require(path.join(APP, 'fx.js'));
const pack = require(path.join(APP, 'puzzles.json'));

test('unitCells is exactly the row, column and color region of the crown', () => {
  for (const p of pack.puzzles.slice(0, 20)) {
    const reg = p.regions, n = reg.length;
    for (let r = 0; r < n; r++) {
      const c = p.solution[r], got = FX.unitCells(reg, r, c);
      const keys = new Set(got.map((x) => x.r + ',' + x.c));
      assert.equal(keys.size, got.length);
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          assert.equal(keys.has(x + ',' + y), x === r || y === c || reg[x][y] === reg[r][c]);
        }
      }
      assert.equal(got.find((x) => x.r === r && x.c === c).d, 0);
    }
  }
});

test('combo effects and notes escalate', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(FX.comboTier), [0, 0, 1, 2, 2, 3, 3]);
  assert.equal(FX.comboNotes(1).length, 0);
  let count = 0, top = 0;
  for (let n = 2; n <= 8; n++) {
    const notes = FX.comboNotes(n);
    assert.ok(notes.length >= count && notes[notes.length - 1] >= top);
    count = notes.length; top = notes[notes.length - 1];
  }
});

test('the queen only butts in at the right moments', () => {
  assert.equal(FX.queenMoment({ bad: true, hearts: 2 }), 'miss');
  assert.equal(FX.queenMoment({ bad: true, hearts: 0 }), 'out');
  assert.equal(FX.queenMoment({ combo: 4, left: 1 }), 'last');
  assert.equal(FX.queenMoment({ combo: 3, left: 4 }), 'combo');
  assert.equal(FX.queenMoment({ combo: 2, left: 4 }), null);
  assert.equal(FX.queenMoment({ combo: 0, left: 0 }), null);
});

test('win tier', () => {
  assert.equal(FX.winTier(0, 0), 'perfect');
  assert.equal(FX.winTier(0, 2), 'clean');
  assert.equal(FX.winTier(1, 0), 'done');
});

test('KO and EN lines match and a line is not repeated back to back', () => {
  const { ko, en } = FX.lines;
  assert.deepEqual(Object.keys(ko), Object.keys(en));
  for (const k of Object.keys(ko)) {
    assert.deepEqual(Object.keys(ko[k]), Object.keys(en[k]), k);
  }
  assert.notEqual(FX.quip('miss', 'ko', 0), FX.quip('miss', 'ko', 0));
});
