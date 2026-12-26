'use strict';
/* apps/19-queenraged/collection.js — 여왕 그림이 서로 다른지, 보상 규칙(오늘 판 새 여왕·중복 조각·안전한 저장)이 맞는지 확인.
   실행: node --test tools/monomint/tests/queenraged_collection.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const D = require(path.join(__dirname, '../../../apps/19-queenraged/collection.js'));

const store = (init) => {
  const m = new Map(init === undefined ? [] : [[D.KEY, init]]);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const solve = (s, i, extra) => D.claim(Object.assign({ id: 'q-' + i, daily: false, day: '2027-01-01', mistakes: 0, hints: 0 }, extra), s);

test('at least 40 queens in four tiers with unique KO/EN names and quotes', () => {
  assert.ok(D.QUEENS.length >= 40);
  for (const k of ['id', 'ko', 'en', 'qko', 'qen']) {
    assert.equal(new Set(D.QUEENS.map((q) => q[k])).size, D.QUEENS.length, k);
    assert.ok(D.QUEENS.every((q) => q[k]), k);
  }
  for (const t of D.TIERS) { assert.ok(D.QUEENS.some((q) => q.tier === t.id), t.id); }
  for (const odds of D.ODDS) { assert.equal(Object.values(odds).reduce((a, b) => a + b), 100); }
});

test('distinct art: every queen differs in shape, not only in colour', () => {
  const shapes = D.QUEENS.map((q) => {
    const svg = D.art(q, { bg: false });
    assert.ok(!/undefined|NaN|\[object/.test(svg), q.id);
    return svg.replace(/#[0-9a-f]{3,6}\b/gi, '#');
  });
  assert.equal(new Set(shapes).size, D.QUEENS.length);
  /* 얼굴·머리·눈·입·왕관·소품 중 적어도 둘은 다르다 */
  const keys = ['face', 'hair', 'eyes', 'mouth', 'crown', 'prop'];
  D.QUEENS.forEach((a, i) => D.QUEENS.slice(i + 1).forEach((b) => {
    assert.ok(keys.filter((k) => a.art[k] !== b.art[k]).length >= 2, a.id + ' ' + b.id);
  }));
});

test('same state gives the same queen, and a board pays once a day', () => {
  const a = store(), b = store();
  assert.equal(solve(a, 1).queen.id, solve(b, 1).queen.id);
  const again = solve(a, 1);
  assert.equal(again.again, true);
  assert.equal(Object.values(D.load(a).owned).reduce((x, y) => x + y), 1);
  assert.equal(solve(a, 1, { day: '2027-01-02' }).again, false);
});

test('the daily board always brings a new queen until the book is full', () => {
  const s = store();
  for (let i = 0; i < D.QUEENS.length; i++) {
    const day = 'day-' + i;
    assert.equal(solve(s, i, { daily: true, day, mistakes: i % 2, hints: i % 3 }).isNew, true, day);
  }
  assert.equal(Object.keys(D.load(s).owned).length, D.QUEENS.length);
  assert.equal(solve(s, 99, { daily: true, day: 'full' }).isNew, false);
});

test('duplicates leave shards and enough shards buy a new queen', () => {
  const s = store();
  let dups = 0, pity = 0;
  for (let i = 0; i < 400; i++) {
    const before = D.load(s).shards;
    const r = solve(s, i, { mistakes: 1, hints: 1 });
    if (!r.isNew) { dups += 1; assert.ok(r.shards > 0); }
    if (before >= D.SHARD_GOAL && Object.keys(D.load(s).owned).length < D.QUEENS.length) { assert.equal(r.isNew, true); }
    if (r.pity) { pity += 1; }
  }
  assert.ok(dups > 0 && pity > 0);
  assert.equal(Object.keys(D.load(s).owned).length, D.QUEENS.length);
});

test('a clean solve meets rarer queens more often', () => {
  const rare = (extra) => {
    let n = 0;
    for (let i = 0; i < 600; i++) { if (solve(store(), i, extra).queen.tier !== 'c') { n += 1; } }
    return n;
  };
  assert.ok(rare({}) > rare({ mistakes: 1, hints: 1 }) + 100);
});

test('broken or hostile storage is read as an empty book', () => {
  for (const bad of ['{', 'null', '7', '"x"', '{"owned":{"__proto__":3,"nobody":2,"hmph":-1},"shards":"9","got":{"p:x":{"q":"nobody"}}}']) {
    const st = D.load(store(bad));
    assert.deepEqual(Object.keys(st.owned), [], bad);
    assert.equal(st.shards, 0);
    assert.deepEqual(Object.keys(st.got), []);
  }
  const blocked = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
  assert.ok(solve(blocked, 1).queen);
});
