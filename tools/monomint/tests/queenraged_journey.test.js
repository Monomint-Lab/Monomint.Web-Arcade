'use strict';
/* apps/19-queenraged/journey.js — 스테이지 목록(데일리 아님·난이도 오름차순), 별·잠금·기록, 보스 조건, KO/EN 짝.
   실행: node --test tools/monomint/tests/queenraged_journey.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const E = require(path.join(APP, 'engine.js'));
const J = require(path.join(APP, 'journey.js'));
const pack = require(path.join(APP, 'puzzles.json'));
const byId = new Map(pack.puzzles.map((p) => [p.id, p]));
const dailyIds = new Set(pack.daily.map((d) => d.id));

/* 뒤집기·돌리기·색 이름만 다른 판은 같은 판으로 본다 */
function shape(reg) {
  const n = reg.length, out = [];
  for (let t = 0; t < 8; t++) {
    const seen = {};
    let s = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let a = t & 1 ? n - 1 - r : r, b = t & 2 ? n - 1 - c : c;
        if (t & 4) { [a, b] = [b, a]; }
        const ch = reg[a][b];
        if (!(ch in seen)) { seen[ch] = Object.keys(seen).length; }
        s += seen[ch];
      }
    }
    out.push(s);
  }
  return out.sort()[0];
}

test('no stage uses a daily board (past or future), even rotated or mirrored', () => {
  const daily = new Set([...dailyIds].map((id) => shape(byId.get(id).regions)));
  for (const st of J.STAGES) {
    assert.ok(byId.has(st.id), st.id);
    assert.ok(!dailyIds.has(st.id), `${st.label} ${st.id} is a daily board`);
    assert.ok(!daily.has(shape(byId.get(st.id).regions)), `${st.label} ${st.id} copies a daily board`);
  }
  assert.equal(new Set(J.STAGES.map((s) => shape(byId.get(s.id).regions))).size, J.STAGES.length);
});

test('6 chapters of 12, boss last, difficulty never goes down', () => {
  assert.equal(J.STAGES.length, J.CHAPTERS.length * J.PER);
  assert.deepEqual(J.STAGES.filter((s) => s.boss).map((s) => s.label), ['1-12', '2-12', '3-12', '4-12', '5-12', '6-12']);
  let last = -1;
  for (const st of J.STAGES) {
    const d = J.difficulty(byId.get(st.id), E);
    assert.ok(d >= last, `${st.label} got easier: ${d} < ${last}`);
    last = d;
  }
});

test('the first five stages are 5×5 boards solvable by one-spot moves only', () => {
  for (const st of J.STAGES.slice(0, 5)) {
    const p = byId.get(st.id);
    assert.equal(p.size, 5);
    assert.ok(E.hintsFromEmpty(p.regions).every((h) => h[0] === 'R1'), st.id);
  }
});

test('every stage board is finished by the hint engine and matches its answer', () => {
  for (const st of J.STAGES) {
    const p = byId.get(st.id), placed = E.hintsFromEmpty(p.regions).filter((h) => h[1] === 'place');
    assert.equal(placed.length, p.size, st.id);
    placed.forEach((h) => assert.equal(p.solution[h[2][0][0]], h[2][0][1], st.id));
  }
});

test('only bosses change the conditions', () => {
  for (const st of J.STAGES) {
    const r = J.rules(st);
    if (!st.boss) { assert.deepEqual(r, { hearts: 3, noHint: false, noAuto: false, boss: false }); }
    else { assert.ok(r.hearts < 3 || r.noHint || r.noAuto, st.label); assert.ok(r.hearts >= 1 && r.hearts <= 3); }
  }
});

test('stars: clear, clean, fast are counted separately', () => {
  assert.equal(J.starMarks({ time: 10, mistakes: 0, hints: 0 }, 5).n, 3);
  assert.equal(J.starMarks({ time: 61, mistakes: 0, hints: 0 }, 5).n, 2);
  assert.equal(J.starMarks({ time: 10, mistakes: 1, hints: 0 }, 5).n, 2);
  assert.equal(J.starMarks({ time: 999, mistakes: 0, hints: 1 }, 5).n, 1);
});

test('stages unlock one by one and the best result is kept', () => {
  let pr = J.clean(null);
  assert.equal(J.unlocked(pr, 1), true);
  assert.equal(J.unlocked(pr, 2), false);
  assert.equal(J.current(pr).no, 1);
  pr = J.record(pr, 1, 2, 40);
  assert.equal(J.unlocked(pr, 2), true);
  assert.equal(J.unlocked(pr, 3), false);
  assert.equal(J.current(pr).no, 2);
  pr = J.record(pr, 1, 1, 20);
  assert.deepEqual(pr.s[1], { st: 2, t: 20 });
  assert.equal(J.total(pr), 2);
  assert.deepEqual(J.clean({ s: { 1: { st: 9 }, 999: { st: 3 } } }), { s: {} });
});

test('after clearing everything, the first stage short of 3 stars is next', () => {
  let pr = J.clean(null);
  J.STAGES.forEach((s) => { pr = J.record(pr, s.no, s.no === 4 ? 1 : 3, 30); });
  assert.equal(J.current(pr).no, 4);
});

test('KO and EN texts have the same keys and placeholders', () => {
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  assert.deepEqual(Object.keys(J.TEXT.en).sort(), Object.keys(J.TEXT.ko).sort());
  for (const k of Object.keys(J.TEXT.ko)) { assert.equal(holes(J.TEXT.en[k]), holes(J.TEXT.ko[k]), k); }
  for (const c of J.CHAPTERS) { assert.deepEqual(Object.keys(c.en).sort(), Object.keys(c.ko).sort()); }
});

test('the current stage button on the map stops moving (no endless animation)', () => {
  const css = require('node:fs').readFileSync(path.join(APP, 'journey.css'), 'utf8');
  assert.ok(!/\.jy-node[^{}]*\{[^}]*animation[^;}]*infinite/.test(css));
});

test('a canceled mistake does not earn the no-miss star', () => {
  const got = J.starMarks({ time: 10, mistakes: 0, hints: 0, canceled: true }, 5);
  assert.deepEqual(got.marks, [true, false, true]);
});

test('picking the stage being played resumes it instead of restarting', () => {
  const st = J.stage(3);
  assert.equal(J.resumes({ mode: 'journey', over: false, stage: st }, st), true);
  assert.equal(J.resumes({ mode: 'journey', over: true, stage: st }, st), false);
  assert.equal(J.resumes({ mode: 'daily', over: false, stage: st }, st), false);
  assert.equal(J.resumes({ mode: 'journey', over: false, stage: st }, J.stage(4)), false);
});
