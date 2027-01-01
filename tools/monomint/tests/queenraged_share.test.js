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

/* 1.14.0: 짧은 공유 글 · 고스트 막대 · 구역 실루엣 카드 */
test('share text is 4 lines + link, carries no board picture', () => {
  const a = S.text(base({}));
  const lines = a.split('\n');
  assert.equal(lines.length, 5);
  assert.equal(lines[4], 'https://example.test/?d=2026-12-26&t=42');
  for (const sq of ['🟥', '🟧', '🟩', '🟦', '🟪', '🟫', '🟨']) { assert.ok(!a.includes(sq), sq); }
  assert.equal(S.text(base({ url: '' })).split('\n').length, 4);
  const r = S.text(base({ friend: { time: 60 } })).split('\n');
  assert.equal(r.length, 5); assert.ok(r[1].startsWith('되갚았다'));
});
test('ghost bar counts down to the friend time, then counts over', () => {
  assert.deepEqual(S.ghost(24, 42), { left: 18, over: 0, p: 43 });
  assert.deepEqual(S.ghost(0, 42), { left: 42, over: 0, p: 100 });
  assert.deepEqual(S.ghost(47, 42), { left: 0, over: 5, p: 0 });
  assert.deepEqual(S.ghost(3, 0), { left: 0, over: 2, p: 0 }, 'friend time floors at 1s');
});
test('card draws a region silhouette only: no colour sheets, no crown on the board, text kept inside 60px margins', () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k === 'measureText') { return (str) => ({ width: Array.from(String(str)).length * (parseInt(String(t.font || '40px').match(/(\d+)px/)[1], 10) * 0.55) }); }
      if (k in t) { return t[k]; }
      return (...args) => { calls.push([k, ...args]); };
    },
    set(t, k, v) { t[k] = v; if (k === 'fillStyle') { calls.push(['fillStyle', v]); } return true; }
  });
  const canvas = { getContext: () => ctx };
  globalThis.Path2D = function () {};
  const art = { CROWN: [['#ffd36b', 2, 'M0 0']], PAPER: ['#ff0000', '#00ff00'] };
  for (const p of [pack.puzzles[0], pack.puzzles[pack.puzzles.length - 1]]) {
    for (const lang of ['ko', 'en']) {
      calls.length = 0;
      S.drawCard(canvas, base({ lang, n: p.size, regions: p.regions, friend: lang === 'en' ? { time: 99 } : null }), art);
      assert.equal(canvas.width, 1080); assert.equal(canvas.height, 1080);
      assert.ok(!calls.some((c) => c[0] === 'fillStyle' && art.PAPER.includes(c[1])), 'no region colours');
      const texts = calls.filter((c) => c[0] === 'fillText');
      assert.ok(texts.length >= 8);
      texts.forEach(([, , x, y, maxW]) => {
        assert.ok(typeof maxW === 'number' && maxW > 0);
        assert.ok(y > 40 && y < 1040, 'y in safe area ' + y);
      });
      assert.ok(texts.some((c) => String(c[1]).includes('example.test')), 'dare link text printed');
    }
  }
});
