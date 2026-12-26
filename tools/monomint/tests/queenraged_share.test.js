'use strict';
/* apps/19-queenraged/share.js — 공유 글이 왕관 자리를 드러내지 않는지, 도전 링크 읽기·맞대결 판정, KO/EN 짝.
   실행: node --test tools/monomint/tests/queenraged_share.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const S = require(path.join(APP, 'share.js'));
const pack = require(path.join(APP, 'puzzles.json'));

const base = (o) => Object.assign({
  lang: 'ko', n: 5, name: '12월 26일', time: 42, hints: 0, mistakes: 0, streak: 5, grade: 'gm', gradeName: '그랜드마스터',
  regions: pack.puzzles[0].regions, hintRows: {}, url: 'https://example.test/?d=2026-12-26&t=42'
}, o);

test('the emoji grid is the region colours only: every cell has a square, no crown', () => {
  for (const p of pack.puzzles) {
    const rows = S.emojiGrid(p.regions, {}).split('\n');
    assert.equal(rows.length, p.size);
    rows.forEach((r, i) => assert.equal(Array.from(r).length, p.regions[i].length, p.id));
    assert.ok(!rows.join('').includes('👑'), p.id);
  }
});

test('share text carries the record, badges, title and link; the answer never changes it', () => {
  const p = pack.puzzles[0];
  const a = S.text(base({ solution: p.solution }));
  assert.equal(a, S.text(base({ solution: p.solution.slice().reverse() })));
  for (const part of ['0:42', '그랜드마스터', '노힌트', '노실수', '5일 연속', '왕관이 알아서', '내 기록 깰 수 있음?', 'https://example.test/']) {
    assert.ok(a.includes(part), part);
  }
  const b = S.text(base({ hints: 2, mistakes: 1, streak: 0, hintRows: { 1: true }, url: '' }));
  assert.ok(b.includes('힌트 2') && b.includes('실수 1') && b.includes('💡') && !b.includes('연속') && !b.includes('http'));
});

test('title follows the record', () => {
  const k = (o) => S.nickKey(base(o));
  assert.equal(k({}), 'gm');
  assert.equal(k({ grade: 's' }), 'clean');
  assert.equal(k({ grade: 'c' }), 'slow');
  assert.equal(k({ mistakes: 3, hints: 3 }), 'thrower');
  assert.equal(k({ hints: 2 }), 'regular');
  assert.equal(k({ hints: 1 }), 'chance');
  assert.equal(k({ mistakes: 1 }), 'slip');
});

test('challenge link round-trips; old t-only links still work; junk is ignored', () => {
  const url = S.link('https://example.test/', { board: 'b=q5-0001', time: 75, hints: 1, mistakes: 0, reply: true });
  assert.deepEqual(S.parseDare(new URL(url).searchParams), { time: 75, hints: 1, mistakes: 0, reply: true });
  assert.deepEqual(S.parseDare(new URLSearchParams('t=9')), { time: 9, hints: null, mistakes: null, reply: false });
  for (const q of ['', 't=0', 't=abc', 't=-3', 't=123456']) { assert.equal(S.parseDare(new URLSearchParams(q)), null, q); }
});

test('head-to-head verdict and reply text', () => {
  assert.deepEqual(S.verdict(40, 60), { k: 'win', diff: 20 });
  assert.deepEqual(S.verdict(61, 60), { k: 'lose', diff: 1 });
  assert.deepEqual(S.verdict(60, 60), { k: 'tie', diff: 0 });
  assert.ok(S.text(base({ friend: { time: 60 } })).includes('되갚았다! 나 0:42 · 너 1:00'));
  assert.ok(S.text(base({ friend: { time: 30 } })).includes('이번 판은 네 승. 너 0:30 · 나 0:42'));
});

test('KO and EN share strings have the same keys and placeholders', () => {
  const holes = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
  assert.deepEqual(Object.keys(S.STR.ko).sort(), Object.keys(S.STR.en).sort());
  Object.keys(S.STR.ko).forEach((k) => assert.equal(holes(S.STR.ko[k]), holes(S.STR.en[k]), k));
});
