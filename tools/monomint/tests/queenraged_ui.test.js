'use strict';
/* apps/19-queenraged/ui.js·i18n.js — 부딪힌 이유 문구가 실수 판정과 같은지, 튜토리얼 판이 규칙에 맞는지, KO/EN 짝이 맞는지 확인.
   실행: node --test tools/monomint/tests/queenraged_ui.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const E = require(path.join(APP, 'engine.js'));
const UI = require(path.join(APP, 'ui.js'));
const pack = require(path.join(APP, 'puzzles.json'));

const blank = (n) => Array.from({ length: n }, () => Array(n).fill('empty'));

test('clashReason agrees with engine.clashes for every pair of cells', () => {
  for (const id of ['q5-0001', 'q8-0001']) {
    const reg = pack.puzzles.find((p) => p.id === id).regions, n = reg.length;
    for (let a = 0; a < n * n; a++) {
      const st = blank(n);
      st[Math.floor(a / n)][a % n] = 'place';
      for (let b = 0; b < n * n; b++) {
        if (a === b) { continue; }
        const r = Math.floor(b / n), c = b % n;
        assert.equal(!!UI.clashReason(reg, st, r, c), E.clashes(reg, st, r, c), `${id} ${a} ${b}`);
      }
    }
  }
});

test('the tutorial board is solved by its own answer', () => {
  const st = blank(4);
  UI._demo.solution.forEach(([r, c]) => { st[r][c] = 'place'; });
  assert.equal(E.solved(UI._demo.regions, st), true);
});

test('every difficulty has practice boards that are not daily boards', () => {
  const daily = new Set(pack.daily.map((d) => d.id));
  const left = pack.puzzles.filter((p) => !daily.has(p.id)).map((p) => p.size);
  for (const sizes of [[5], [6], [7, 8]]) { assert.ok(left.filter((s) => sizes.includes(s)).length >= 7); }
});

test('KO and EN share the same keys and placeholders', () => {
  global.window = {};
  require(path.join(APP, 'i18n.js'));
  const { ko, en } = global.window.MM_I18N;
  delete global.window;
  const holes = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
  assert.deepEqual(Object.keys(ko).sort(), Object.keys(en).sort());
  Object.keys(ko).forEach((k) => assert.equal(holes(ko[k]), holes(en[k]), k));
});

test('grade follows the goal time and mistakes at every size', () => {
  for (const [n, g] of Object.entries(UI.goal)) {
    const size = Number(n);
    assert.equal(UI.grade(size, g, 0), 'gm');
    assert.equal(UI.grade(size, g, 1), 's');
    assert.equal(UI.grade(size, g + 1, 0), 's');
    assert.equal(UI.grade(size, g * 2 + 1, 0), 'a');
    assert.equal(UI.grade(size, g, 2), 'a');
    assert.equal(UI.grade(size, g * 4 + 1, 0), 'c');
    assert.equal(UI.grade(size, g, 4), 'c');
  }
});

test('auto × (empty cells that clash) never covers an answer cell while the crowns are right', () => {
  for (const p of pack.puzzles) {
    const st = blank(p.size);
    p.solution.forEach((c, r) => {
      st[r][c] = 'place';
      for (let x = r + 1; x < p.size; x++) { assert.equal(E.clashes(p.regions, st, x, p.solution[x]), false, p.id); }
    });
  }
});

test('edges(): ink line only where the region changes, outer edge marked separately', () => {
  const reg = ['AAB', 'ABB', 'CCB'];
  const e = UI.edges(reg);
  assert.equal(e[0][0], 'ot ol');          // corner, same region right and below
  assert.equal(e[0][1], 'ot r b');         // B on the right, B below
  assert.equal(e[1][1], 't b l');          // B cell: A above, C below, A left
  assert.equal(e[2][2], 'or ob l');        // B corner, C on the left
  for (const p of pack.puzzles) {
    const g = UI.edges(p.regions), n = p.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const has = (s) => g[r][c].split(' ').includes(s);
        if (c + 1 < n) { assert.equal(has('r'), p.regions[r][c] !== p.regions[r][c + 1], p.id); assert.equal(has('r'), g[r][c + 1].split(' ').includes('l'), p.id); }
        if (r + 1 < n) { assert.equal(has('b'), g[r + 1][c].split(' ').includes('t'), p.id); }
        assert.equal(has('ot'), r === 0); assert.equal(has('ol'), c === 0);
        assert.equal(has('ob'), r === n - 1); assert.equal(has('or'), c === n - 1);
      }
    }
  }
});

test('settled(): a right crown dims its row, column and region, a clashing one does not', () => {
  const p = pack.puzzles[0], n = p.size, st = blank(n);
  const r0 = 0, c0 = p.solution[0];
  st[r0][c0] = 'place';
  let d = UI.settled(p.regions, st);
  assert.equal(d[r0][c0], false);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (r === r0 && c === c0) { continue; }
      assert.equal(d[r][c], r === r0 || c === c0 || p.regions[r][c] === p.regions[r0][c0]);
    }
  }
  st[r0][(c0 + 1) % n] = 'place';               // two crowns in one row clash
  d = UI.settled(p.regions, st);
  assert.ok(d.every((row) => row.every((v) => v === false)));
});
