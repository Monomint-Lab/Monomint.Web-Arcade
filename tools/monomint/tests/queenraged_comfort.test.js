'use strict';
/* apps/19-queenraged/comfort.js — 백업 코드·실수 방지 탭·등급 상한, 그리고 「추측 필요 없음 · 유일해」 배지의 근거.
   실행: node --test tools/monomint/tests/queenraged_comfort.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const E = require(path.join(APP, 'engine.js'));
const UI = require(path.join(APP, 'ui.js'));
const C = require(path.join(APP, 'comfort.js'));
const pack = require(path.join(APP, 'puzzles.json'));

/* 모든 해를 센다(2개면 중단). 판정은 engine.clashes·solved 그대로 */
function solutions(reg) {
  const n = reg.length, st = Array.from({ length: n }, () => Array(n).fill('empty')), out = [];
  (function go(r) {
    if (out.length > 1) { return; }
    if (r === n) { assert.ok(E.solved(reg, st)); out.push(st.map((row) => row.indexOf('place'))); return; }
    for (let c = 0; c < n; c++) {
      if (E.clashes(reg, st, r, c)) { continue; }
      st[r][c] = 'place'; go(r + 1); st[r][c] = 'empty';
    }
  })(0);
  return out;
}

test('badge: every puzzle has exactly one solution, equal to the stored one', () => {
  for (const p of pack.puzzles) { assert.deepStrictEqual(solutions(p.regions), [p.solution], p.id); }
});

test('badge: every puzzle is finished by deduction alone (engine R1–R3, no guessing)', () => {
  for (const p of pack.puzzles) {
    const b = new E.Board(p.regions);
    let placed = 0, s;
    while (placed < p.size && (s = E.nextStep(b))) {
      for (const [r, c] of s.cells) { assert.equal(p.solution[r] === c, s.act === 'place', `${p.id} ${s.rule} ${r},${c}`); }
      if (s.act === 'place') { placed += 1; }
      b.apply(s);
    }
    assert.equal(placed, p.size, p.id);
  }
});

test('a canceled mistake caps the grade at S and changes nothing else', () => {
  assert.equal(UI.grade(5, 10, 0), 'gm');
  assert.equal(UI.grade(5, 10, 0, true), 's');
  assert.equal(UI.grade(5, 100, 0, true), 'a');
  assert.equal(UI.grade(5, 999, 0, true), 'c');
});

test('tap guard: bounce is always ignored, safe tap waits 500ms, other cells and states pass', () => {
  C.reset(); C.marked(1, 2, 1000);
  assert.equal(C.blocks(1, 2, 'mark', 1050, false), true);
  assert.equal(C.blocks(1, 2, 'mark', 1150, false), false);
  assert.equal(C.blocks(1, 2, 'mark', 1400, true), true);
  assert.equal(C.blocks(1, 2, 'mark', 1500, true), false);
  assert.equal(C.blocks(1, 3, 'mark', 1001, true), false);
  assert.equal(C.blocks(1, 2, 'empty', 1001, true), false);
});

function fakeStore(init, failAt) {
  const m = new Map(Object.entries(init || {}));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (k === failAt) { throw new Error('quota'); } m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    dump: () => Object.fromEntries(m)
  };
}
const MINE = {
  'mm.kit.19-queenraged': '{"v":2,"plays":3,"note":"한글 👑"}',
  'mm.kit.19-queenraged.snd': '0',
  'mm.kit.19-queenraged.someFutureThing': '{"a":1}',
  'mm.queen.stats': '[1]'
};

test('backup: round trip keeps every queen key (unknown ones too) and nothing else', () => {
  const from = fakeStore({ ...MINE, 'monomint.lang': 'en', 'mm.kit.20-pushover': '{}', 'mm.kit.19-queenragedX': '1' });
  const data = C.parseCode('  ' + C.exportCode(from).replace(/(.{40})/g, '$1\n'));
  assert.deepStrictEqual(data, MINE);
  const to = fakeStore({ 'mm.kit.19-queenraged.old': '1', 'monomint.lang': 'ko' });
  assert.equal(C.applyData(to, data), true);
  assert.deepStrictEqual(to.dump(), { ...MINE, 'monomint.lang': 'ko' });
});

test('backup: broken, truncated, foreign or forged codes are rejected', () => {
  const ok = C.exportCode(fakeStore(MINE));
  const forge = (obj) => {
    const body = Buffer.from(JSON.stringify(obj)).toString('base64');
    let h = 2166136261;
    for (let i = 0; i < body.length; i++) { h = Math.imul(h ^ body.charCodeAt(i), 16777619) >>> 0; }
    return 'QR1.' + body + '.' + h.toString(16).padStart(8, '0');
  };
  for (const bad of ['', 'hello', ok.slice(0, -1), ok.slice(0, 30) + ok.slice(31),
    forge({ app: 'other', data: MINE }),
    forge({ app: '19-queenraged', data: { 'monomint.lang': 'en' } }),
    forge({ app: '19-queenraged', data: { 'mm.kit.19-queenraged': 'not json' } }),
    forge({ app: '19-queenraged', data: { 'mm.kit.19-queenraged.snd': 1 } }),
    forge({ app: '19-queenraged', data: {} })]) {
    assert.equal(C.parseCode(bad), null, bad.slice(0, 40));
  }
});

test('backup: a failed write restores the old records', () => {
  const to = fakeStore({ 'mm.kit.19-queenraged': '{"plays":9}' }, 'mm.kit.19-queenraged.snd');
  assert.equal(C.applyData(to, MINE), false);
  assert.deepStrictEqual(to.dump(), { 'mm.kit.19-queenraged': '{"plays":9}' });
});

test('comfort strings: KO and EN share keys', () => {
  assert.deepStrictEqual(Object.keys(C.TEXT.ko).sort(), Object.keys(C.TEXT.en).sort());
});
