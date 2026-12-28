'use strict';
/* 킹받는 퀸 v2.0.0 (리뉴얼 Phase 7): v1.9.0에서 쓰던 저장 데이터가 새 모듈에서 그대로 읽히는지.
   화면 쪽(빈 저장소·v1.9.0 저장으로 열기, 360px, 드래그, 하트 0, 색약, 움직임 줄이기)은 tools/qa.py의 QUEEN 단계가 본다. */
const test = require('node:test');
const assert = require('node:assert');
const H = require('../../../apps/19-queenraged/habit.js');
const Dex = require('../../../apps/19-queenraged/collection.js');
const J = require('../../../apps/19-queenraged/journey.js');
const G = require('../../../apps/19-queenraged/growth.js');

/* v1.9.0이 실제로 쓰던 모양 (tools/qa.py QUEEN_V190과 같은 값) */
const V190 = {
  dex: { v: 1, owned: { cat: 1, final: 1 }, shards: 0, day: '2026-12-26', got: {} },
  journey: { s: { 1: { st: 3, t: 40 }, 2: { st: 2, t: 61 } } },
  habit: {
    v: 1, days: { '2026-12-24': 'on', '2026-12-25': 'on', '2026-12-26': 'on' },
    sizes: { 5: { n: 1, sum: 40, best: 40, nh: 1 }, 8: { n: 1, sum: 95, best: 95, nh: 1 } },
    wk: { '2026-12-21': 3 }, q: { date: '2026-12-26', games: 2, nohint: 1, clean: 0, fast: 1 }, claimed: {}, owed: 0
  },
  growth: { v: 1, first: '2026-12-24', last: '2026-12-26', old: false, tap: true, solve: true, share: false, solves: 4, no: 0, until: '', installed: false }
};
const box = init => { const m = new Map(Object.entries(init || {})); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };

test('v1.9.0 도감은 모은 여왕을 그대로 두고, 오늘 판 보상을 이어 받는다', () => {
  const s = box({ [Dex.KEY]: JSON.stringify(V190.dex) });
  assert.deepEqual(Object.keys(Dex.load(s).owned).sort(), ['cat', 'final']);
  const got = Dex.claim({ id: 'd-2026-12-27', daily: true, day: '2026-12-27', mistakes: 0, hints: 0 }, s);
  assert.equal(got.again, false);
  assert.equal(got.isNew, true);
  assert.equal(Object.keys(Dex.load(s).owned).length, 3);
});

test('v1.9.0 여정 기록은 별과 시간을 잃지 않는다', () => {
  const pr = J.clean(V190.journey);
  assert.deepEqual(pr.s, { 1: { st: 3, t: 40 }, 2: { st: 2, t: 61 } });
  assert.equal(J.total(pr), 5);
  assert.equal(J.current(pr).no, 3);
});

test('v1.9.0 습관 기록은 도장·크기별 통계·퀘스트가 그대로 이어진다', () => {
  const s = H.normalize(JSON.parse(JSON.stringify(V190.habit)));
  assert.equal(s.days['2026-12-26'], 'on');
  assert.deepEqual(s.sizes[8], { n: 1, sum: 95, best: 95, nh: 1 });
  assert.equal(H.record(s, { mode: 'daily', date: '2026-12-27', size: 8, time: 80, hints: 0, mistakes: 0, goal: 120 }), true);
  assert.equal(s.days['2026-12-27'], 'on');
  assert.deepEqual(s.sizes[8], { n: 2, sum: 175, best: 80, nh: 2 });
});

test('v1.9.0 성장 단계는 다시 처음부터 보내지 않는다', () => {
  const s = G.normalize(V190.growth);
  assert.equal(s.first, '2026-12-24');
  assert.equal(s.solve, true);
  assert.equal(s.solves, 4);
});

test('빈 저장소와 망가진 저장값은 기본값으로 연다', () => {
  assert.deepEqual(Object.keys(Dex.load(box()).owned), []);
  assert.deepEqual(Object.keys(Dex.load(box({ [Dex.KEY]: '{oops' })).owned), []);
  assert.deepEqual(J.clean(null).s, {});
  assert.deepEqual(J.clean({ s: { 1: { st: 9 }, 2: 'x' } }).s, {});
  assert.equal(H.normalize('nope').owed, 0);
  assert.equal(G.normalize(undefined).first, '');
});
