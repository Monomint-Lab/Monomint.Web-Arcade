// 22 도장 쾅! 규칙 검사 — node --test tools/monomint/tests/stamp_snap_engine.test.js
const test = require('node:test');
const assert = require('node:assert');
const S = require('../../../apps/22-stamp-snap/engine.js');
const Art = require('../../../apps/22-stamp-snap/art.js');

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const REAL = { diff: null, gold: false };
const FAKE = { diff: 'seal', gold: false };
const GOLD = { diff: null, gold: true };
const right = (s, n, now = 0) => { for (let i = 0; i < n; i++) S.judge(s, true, REAL, now); };

test('첫 장은 진짜, 둘째 장은 그림이 다른 가짜 냥이 검표증', () => {
  for (let i = 0; i < 200; i++) {
    const rnd = seeded(i);
    assert.strictEqual(S.round(rnd, 0).diff, null);
    const second = S.round(rnd, 1);
    assert.strictEqual(second.diff, 'pic');
    assert.strictEqual(second.type, 'cat');
  }
});

test('난이도: 함정과 서류 종류가 5장·10장 경계에서 늘어난다', () => {
  assert.deepStrictEqual(S.stage(4), { types: ['cat'], traps: ['pic', 'color'] });
  assert.deepStrictEqual(S.stage(5).traps, ['pic', 'color', 'mark', 'seal']);
  assert.deepStrictEqual(S.stage(9).traps, S.stage(5).traps);
  assert.deepStrictEqual(S.stage(10).traps, S.KEYS);
  assert.deepStrictEqual(S.stage(5).types, ['passport', 'cat', 'parcel']);
});

test('가짜는 정확히 한 곳(diff)만 다르고 진짜는 0곳, 비율은 약 반반', () => {
  const rnd = seeded(7);
  let fakes = 0;
  for (let i = 0; i < 20000; i++) {
    const r = S.round(rnd, 12);
    const changed = Object.keys(r.ref).filter((k) => r.ref[k] !== r.ticket[k]);
    assert.deepStrictEqual(changed, r.diff ? [r.diff] : []);
    if (r.diff) fakes++;
    if (r.diff === 'code') {
      assert.strictEqual([...r.ref.code].filter((c, j) => c !== r.ticket.code[j]).length, 1);
    }
  }
  assert.ok(fakes > 9600 && fakes < 10400, String(fakes));
});

test('그림: 어떤 함정이든 진짜와 가짜의 SVG가 다르다 (4종 × 7함정)', () => {
  const rnd = seeded(3);
  for (const type of ['passport', 'cat', 'parcel', 'gold']) {
    for (const key of S.KEYS) {
      let r;
      do { r = S.round(rnd, 12, type === 'gold'); } while (r.type !== type || r.diff !== key);
      for (const lang of ['ko', 'en']) assert.notStrictEqual(Art.doc(r.ref, lang), Art.doc(r.ticket, lang), type + ' ' + key);
    }
  }
});

test('그림: 값이 다르면 그림도 다르다 (그림·색 4종씩)', () => {
  for (const type of ['passport', 'cat', 'parcel', 'gold']) {
    const base = { type, pic: 0, color: 0, date: '12.24', code: 'K7-42', seal: 'ok', mark: 'up', water: true };
    for (const key of ['pic', 'color']) {
      assert.strictEqual(new Set([0, 1, 2, 3].map((v) => Art.doc({ ...base, [key]: v }, 'ko'))).size, 4);
    }
    assert.ok(!/undefined|NaN/.test(Art.doc(base, 'en')));
  }
});

test('정답: 진짜에 ◯, 가짜에 ✕ — 1점씩', () => {
  const s = S.start(0);
  assert.strictEqual(S.judge(s, true, REAL, 0).right, true);
  assert.strictEqual(S.judge(s, false, FAKE, 0).right, true);
  assert.deepStrictEqual([s.score, s.hits, s.combo, s.tries], [2, 2, 2, 2]);
});

test('오답: 점수 그대로, 콤보 0, 2초 감점', () => {
  const s = S.start(0);
  S.judge(s, false, REAL, 0);
  S.judge(s, true, FAKE, 0);
  assert.deepStrictEqual([s.score, s.hits, s.tries, s.combo, s.endAt], [0, 0, 2, 0, 26000]);
});

test('피버: 4연속 4점, 5번째부터 2점, 10연속 16점', () => {
  const s = S.start(0);
  right(s, 4);
  assert.strictEqual(s.score, 4);
  const fifth = S.judge(s, true, REAL, 0);
  assert.deepStrictEqual([fifth.points, fifth.feverStart, s.score], [2, true, 6]);
  right(s, 5);
  assert.deepStrictEqual([s.score, s.combo], [16, 10]);
});

test('피버 끊김: 오답 뒤 정답은 1점, 최고 연속은 남는다', () => {
  const s = S.start(0);
  right(s, 10);
  S.judge(s, false, REAL, 0);
  right(s, 1);
  assert.deepStrictEqual([s.score, s.combo, s.maxCombo], [17, 1, 10]);
});

test('황금 티켓: 10연속마다 3장, 점수 두 배', () => {
  const s = S.start(0);
  right(s, 9);
  assert.strictEqual(S.judge(s, true, REAL, 0).goldStart, true);
  const cards = [S.deal(s), S.deal(s), S.deal(s), S.deal(s)];
  assert.deepStrictEqual(cards.map((c) => c.gold), [true, true, true, false]);
  assert.deepStrictEqual(cards.map((c) => c.type === 'gold'), [true, true, true, false]);
  const res = S.judge(s, true, GOLD, 0);
  assert.deepStrictEqual([res.points, s.goldHits, s.score], [4, 1, 20]);
});

test('황금 티켓: 틀리면 남은 보너스가 끊긴다', () => {
  const s = S.start(0);
  right(s, 10);
  S.deal(s);
  S.judge(s, false, GOLD, 0);
  assert.strictEqual(s.gold, 0);
  assert.strictEqual(S.deal(s).gold, false);
});

test('시간 경계: endAt-1은 인정, endAt은 아무것도 바꾸지 않는다', () => {
  const s = S.start(1000);
  assert.strictEqual(s.endAt, 31000);
  assert.strictEqual(S.judge(s, true, REAL, 30999).over, false);
  assert.strictEqual(S.left(s, 30999), 1);
  const before = { ...s };
  assert.strictEqual(S.judge(s, true, REAL, 31000).over, true);
  assert.deepStrictEqual(s, before);
});

test('감점 종료: 남은 2000ms 오답은 끝, 2001ms는 계속', () => {
  const a = S.start(0);
  assert.strictEqual(S.judge(a, false, REAL, 28000).over, true);
  const b = S.start(0);
  assert.strictEqual(S.judge(b, false, REAL, 27999).over, false);
  assert.strictEqual(S.left(b, 27999), 1);
});

test('감점 하한: 남은 시간은 음수가 되지 않는다', () => {
  const s = S.start(0);
  S.judge(s, false, REAL, 29500);
  assert.deepStrictEqual([S.left(s, 29500), s.tries], [0, 1]);
});

test('정확도와 연속 도장 뱃지 경계', () => {
  assert.strictEqual(S.rate(S.start(0)), 0);
  assert.strictEqual(S.rate({ tries: 7, hits: 6 }), 86);
  assert.deepStrictEqual(S.badges(4).filter((b) => b.on), []);
  assert.deepStrictEqual(S.badges(10).filter((b) => b.on).map((b) => b.at), [5, 10]);
});
