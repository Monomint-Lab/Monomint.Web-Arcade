'use strict';
/* apps/19-queenraged/engine.js — 힌트 단계기가 저장된 hints[]와 144판 모두 같고, 규칙 검사가 맞는지 확인.
   실행: node --test tools/monomint/tests/queenraged_engine.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', '..', '..', 'apps', '19-queenraged');
const E = require(path.join(dir, 'engine.js'));
const pack = JSON.parse(fs.readFileSync(path.join(dir, 'puzzles.json'), 'utf8'));
const empty = n => Array.from({ length: n }, () => Array(n).fill('empty'));

test('hint stepper on an empty board reproduces hints[] for all 60 puzzles', () => {
  assert.equal(pack.puzzles.length, 144);
  for (const p of pack.puzzles) {
    assert.deepEqual(E.hintsFromEmpty(p.regions), p.hints, p.id);
  }
});

test('placing every solution crown is solved with no conflicts', () => {
  for (const p of pack.puzzles) {
    const s = empty(p.size);
    p.solution.forEach((c, r) => { s[r][c] = 'place'; });
    assert.equal(E.solved(p.regions, s), true, p.id);
    assert.equal(E.conflicts(p.regions, s).length, 0, p.id);
  }
});

test('conflicts catch same row, column, region and diagonal neighbours', () => {
  const p = pack.puzzles[0], n = p.size, reg = p.regions;
  const s = empty(n);
  s[0][1] = 'place'; s[0][3] = 'place';                         /* 같은 행 */
  assert.equal(E.conflicts(reg, s).length, 2);
  const t = empty(n); t[0][1] = 'place'; t[1][2] = 'place';     /* 대각 이웃 */
  assert.equal(E.clashes(reg, t, 1, 2), true);
  const u = empty(n); u[0][1] = 'place'; u[2][3] = 'place';
  assert.equal(E.conflicts(reg, u).length, p.regions[0][1] === p.regions[2][3] ? 2 : 0);
});

test('hint(): a wrong crown or a cross on a solution cell is pointed at first', () => {
  const p = pack.puzzles[0], s = empty(p.size);
  s[0][0] = 'place';                                            /* 해는 (0,1) */
  assert.deepEqual(E.hint(p.regions, s, p.solution), { type: 'fix', why: 'wrongCrown', cells: [[0, 0]] });
  const t = empty(p.size); t[0][1] = 'mark';
  assert.equal(E.hint(p.regions, t, p.solution).why, 'wrongMark');
});

test('hint(): from a half-solved board the next step is still a legal solution move', () => {
  for (const p of pack.puzzles) {
    const s = empty(p.size);
    for (let r = 0; r < 2; r++) s[r][p.solution[r]] = 'place';
    const h = E.hint(p.regions, s, p.solution);
    assert.ok(h && h.type === 'step', p.id);
    const sol = new Set(p.solution.map((c, r) => r + ',' + c));
    if (h.step.act === 'place') assert.ok(sol.has(h.step.cells[0].join(',')), p.id);
    else h.step.cells.forEach(c => assert.ok(!sol.has(c.join(',')), p.id));
  }
});
