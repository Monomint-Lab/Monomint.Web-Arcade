'use strict';
/* apps/19-queenraged/engine.js — 힌트 단계기가 저장된 hints[]와 725판 모두 같고, 규칙 검사가 맞는지 확인.
   실행: node --test tools/monomint/tests/queenraged_engine.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', '..', '..', 'apps', '19-queenraged');
const E = require(path.join(dir, 'engine.js'));
const pack = JSON.parse(fs.readFileSync(path.join(dir, 'puzzles.json'), 'utf8'));
const empty = n => Array.from({ length: n }, () => Array(n).fill('empty'));

test('hint stepper on an empty board reproduces hints[] for every puzzle', () => {
  assert.equal(pack.puzzles.length, 725);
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

/* 1.13.0 리뉴얼 Phase 4 — step()의 explain: 예전 필드는 그대로 두고 「왜」만 덧붙인다 */
const inside = (list, p) => list.some(q => q[0] === p[0] && q[1] === p[1]);
test('explain metadata matches the step for every puzzle (R1 · R2 · R3)', () => {
  const seen = { R1: 0, R2: 0, R3: 0 };
  for (const p of pack.puzzles) {
    const b = new E.Board(p.regions), n = p.size;
    let s;
    while (Object.keys(b.q).length < n && (s = E.nextStep(b))) {
      const e = s.explain;
      assert.ok(e && e.rule === s.rule, p.id);
      seen[s.rule] += 1;
      if (s.rule === 'R1') {
        assert.deepEqual(e.group, s.group, p.id);
        assert.ok(inside(e.group, e.cell) && inside(s.cells, e.cell), p.id);
        assert.equal(e.closed.length, e.group.length - 1, p.id);
        /* 닫은 왕관은 실제로 놓인 왕관이고, 그 묶음의 닫힌 칸 하나 이상과 부딪힌다 */
        e.blockers.forEach(q => {
          assert.ok(b.q[q[0] * 64 + q[1]], p.id);
          const st = empty(n); st[q[0]][q[1]] = 'place';
          assert.ok(e.closed.some(c => E.clashes(p.regions, st, c[0], c[1])), p.id);
        });
      } else if (s.rule === 'R2') {
        assert.deepEqual(e.srcGroup, s.group, p.id);
        assert.deepEqual(e.extra, s.cells, p.id);
        assert.ok(e.keep.length > 0 && e.keep.every(c => inside(e.targetGroup, c) && inside(e.srcGroup, c)), p.id);
        assert.ok(e.extra.every(c => inside(e.targetGroup, c) && !inside(e.keep, c)), p.id);
      } else {
        assert.deepEqual([e.cell], s.cells, p.id);
        /* 그 칸에 두면 deadGroup에는 왕관도 후보도 남지 않는다 */
        const t = new E.Board(p.regions);
        t.cand = Object.assign({}, b.cand); t.q = Object.assign({}, b.q);
        t.place(e.cell);
        assert.ok(e.deadGroup.length > 0 && !t.has(e.deadGroup) && t.candIn(e.deadGroup).length === 0, p.id);
      }
      b.apply(s);
    }
  }
  assert.ok(seen.R1 > 0 && seen.R2 > 0 && seen.R3 > 0, JSON.stringify(seen));
});

test('deadGroup() and dead() agree, and hint() steps from the board carry explain', () => {
  const p = pack.puzzles.find(q => q.size === 8);
  const b = new E.Board(p.regions);
  assert.equal(b.deadGroup(), null);
  assert.equal(b.dead(), false);
  const h = E.hint(p.regions, empty(p.size), p.solution);
  assert.equal(h.type, 'step');
  assert.ok(h.step.explain && h.step.explain.rule === h.step.rule);
});
