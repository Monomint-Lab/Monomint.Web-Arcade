'use strict';
/* assets/mm-kit.js — 리텐션(최근 기록·연속 사용)과 결과 카드 그리기.
   실행: node --test tools/monomint/tests/mm_kit.test.js  (pytest test_shell_kit.py가 함께 돌린다) */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function fresh() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const file = path.join(__dirname, '..', '..', '..', 'assets', 'mm-kit.js');
  delete require.cache[require.resolve(file)];
  return { kit: require(file), store };
}
const day = s => new Date(s + 'T12:00:00');

test('dayGap and nextStreak follow calendar days', () => {
  const { kit } = fresh();
  const P = kit._pure;
  assert.equal(P.dayGap('2026-12-31', '2027-01-01'), 1);
  assert.equal(P.dayGap('2026-02-28', '2026-03-01'), 1);
  assert.ok(Number.isNaN(P.dayGap('bad', '2026-01-01')));
  assert.deepEqual(P.nextStreak(null, '2026-12-13'), { last: '2026-12-13', count: 1 });
  assert.deepEqual(P.nextStreak({ last: '2026-12-12', count: 4 }, '2026-12-13'), { last: '2026-12-13', count: 5 });
  assert.deepEqual(P.nextStreak({ last: '2026-12-13', count: 5 }, '2026-12-13'), { last: '2026-12-13', count: 5 });
  assert.deepEqual(P.nextStreak({ last: '2026-12-10', count: 9 }, '2026-12-13'), { last: '2026-12-13', count: 1 });
  assert.equal(P.liveStreak({ last: '2026-12-12', count: 3 }, '2026-12-13'), 3, 'yesterday still counts');
  assert.equal(P.liveStreak({ last: '2026-12-11', count: 3 }, '2026-12-13'), 0, 'a missed day shows 0');
});

test('log keeps recent (newest first, max 10), best, plays and streak in one key', () => {
  const { kit, store } = fresh();
  const log = kit.log('09-demo');
  assert.equal(log.best(), null);
  for (let i = 1; i <= 12; i++) log.add(i * 10, day('2026-12-01'));
  assert.equal(log.recent().length, 10);
  assert.equal(log.recent(1)[0].s, 120);
  assert.equal(log.best(), 120);
  assert.equal(log.plays(), 12);
  assert.equal(log.add(5, day('2026-12-02')), false, 'lower score is not a new best');
  assert.equal(log.streak(day('2026-12-02')), 2, 'two days in a row');
  log.add(50, day('2026-12-04'));
  assert.equal(log.streak(day('2026-12-04')), 1, 'a skipped day restarts the streak');
  log.add(60, day('2026-12-05'));
  assert.equal(log.streak(day('2026-12-05')), 2);
  assert.equal(log.streak(day('2026-12-07')), 0);
  assert.deepEqual([...store.keys()], ['mm.kit.09-demo']);
  assert.equal(JSON.parse(store.get('mm.kit.09-demo')).v, 2);
});

test('lowerIsBetter, visit, and broken saves', () => {
  const { kit, store } = fresh();
  const t = kit.log('03-time', { lowerIsBetter: true });
  t.add(120, day('2026-12-01')); t.add(80, day('2026-12-01')); t.add(95, day('2026-12-01'));
  assert.equal(t.best(), 80);
  store.set('mm.kit.04-tool', '{not json');
  const tool = kit.log('04-tool');
  assert.equal(tool.recent().length, 0);
  assert.equal(tool.visit(day('2026-12-01')), 1);
  assert.equal(tool.visit(day('2026-12-02')), 2);
  assert.equal(kit.log('x').add('abc'), false, 'non-numbers are ignored');
});

test('drawCard paints a 1080 square with the watermark and page address', () => {
  const { kit } = fresh();
  const texts = [];
  const ctx = new Proxy({ measureText: s => ({ width: String(s).length * 10 }), fillText: (s) => texts.push(String(s)) },
    { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true });
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  kit.drawCard(canvas, { app: 'Demo', title: '오늘의 기록', big: '1,234점', lines: ['최고 2,000점', '3일 연속', 'a', 'b'],
    url: 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/09-demo/index.html?x=1#y' });
  assert.equal(canvas.width, 1080); assert.equal(canvas.height, 1080);
  assert.ok(texts.includes('MonoMint'), 'watermark');
  assert.ok(texts.includes('monomint-lab.github.io/Monomint.Web-Arcade/apps/09-demo/'), 'address without query');
  assert.ok(texts.includes('1,234점'));
  assert.equal(texts.filter(t => ['최고 2,000점', '3일 연속', 'a', 'b'].includes(t)).length, 3, 'at most 3 lines');
  assert.equal(kit._pure.fileName('09 Demo!'), '09-demo-result.png');
});

/* ---- v1.1.0 (1221-54 §2): 한국 시간 날짜 · 데일리 · 스트릭 복구 ---- */
const at = iso => Date.parse(iso);

test('dayKeyKST flips at 15:00 UTC (00:00 KST)', () => {
  const { kit } = fresh();
  assert.equal(kit.dayKeyKST(new Date('2026-12-21T14:59:59Z')), '2026-12-21');
  assert.equal(kit.dayKeyKST(new Date('2026-12-21T15:00:00Z')), '2026-12-22');
  assert.equal(kit.dayKeyKST(at('2026-12-31T15:00:00Z')), '2027-01-01');
});

test('v1 saves are read as-is and gain an empty daily map', () => {
  const { kit, store } = fresh();
  store.set('mm.kit.19-queenraged', JSON.stringify({ v: 1, recent: [{ d: '2026-12-01', s: 5 }], best: 5, plays: 1, streak: { last: '2026-12-01', count: 2 } }));
  const log = kit.log('19-queenraged', { lowerIsBetter: true, tz: 'KST' });
  assert.equal(log.best(), 5);
  assert.equal(log.daily(at('2026-12-22T03:00:00Z')).done, false);
});

test('finishDaily counts once a day and extends the streak', () => {
  const { kit } = fresh();
  const log = kit.log('19-queenraged', { lowerIsBetter: true, tz: 'KST' });
  const d1 = at('2026-12-22T03:00:00Z'), d2 = at('2026-12-23T03:00:00Z');
  assert.equal(log.finishDaily({ time: 42, hints: 1 }, d1), true);
  assert.equal(log.finishDaily({ time: 10, hints: 0 }, d1), false, 'second finish the same day is ignored');
  assert.deepEqual(log.daily(d1), { key: '2026-12-22', done: true, time: 42, hints: 1, mistakes: 0, hintRows: [] });
  assert.equal(log.best(), 42);
  assert.equal(log.streakInfo(d1).state, 'alive');
  assert.equal(log.streakInfo(d2).state, 'atRisk');
  log.finishDaily({ time: 30 }, d2);
  assert.equal(log.streakInfo(d2).count, 2);
  assert.equal(log.streakInfo(d2).best, 2);
});

test('daily mistakes and hint rows survive a reload; older saves read as 0 and []', () => {
  const now = at('2026-12-22T03:00:00Z');
  const { kit, store } = fresh();
  kit.log('19-queenraged', { lowerIsBetter: true, tz: 'KST' })
    .finishDaily({ time: 42, hints: 3, mistakes: 2, hintRows: [4, 1, 4, -1, 1.5, 'x'] }, now);
  const want = { key: '2026-12-22', done: true, time: 42, hints: 3, mistakes: 2, hintRows: [1, 4] };
  /* 새 log = 새로고침: 메모리 없이 저장소에서 다시 읽는다 */
  assert.deepEqual(kit.log('19-queenraged', { lowerIsBetter: true, tz: 'KST' }).daily(now), want);
  store.set('mm.kit.19-queenraged', JSON.stringify({ v: 2, daily: { '2026-12-22': { time: 42, hints: 1 } } }));
  assert.deepEqual(kit.log('19-queenraged', { lowerIsBetter: true, tz: 'KST' }).daily(now),
    { key: '2026-12-22', done: true, time: 42, hints: 1, mistakes: 0, hintRows: [] });
});

test('streak states: restorable after exactly one missed day, once per 7 days', () => {
  const { kit } = fresh();
  const log = kit.log('19-queenraged', { lowerIsBetter: true, tz: 'KST' });
  const day = n => at('2026-12-' + String(10 + n).padStart(2, '0') + 'T03:00:00Z');
  log.finishDaily({ time: 50 }, day(0)); log.finishDaily({ time: 50 }, day(1));
  assert.equal(log.streakInfo(day(3)).state, 'restorable');
  assert.equal(log.streakInfo(day(3)).missed, 1);
  assert.equal(log.streakInfo(day(4)).state, 'broken', 'two missed days cannot be restored');
  assert.equal(log.restoreStreak(day(4)), false);
  assert.equal(log.restoreStreak(day(3)), true);
  assert.equal(log.streakInfo(day(3)).state, 'atRisk', 'the missed day counts, today is still to do');
  assert.equal(log.streakInfo(day(3)).count, 3);
  log.finishDaily({ time: 50 }, day(3));
  assert.equal(log.streakInfo(day(3)).count, 4);
  /* 같은 7일 안에 또 하루 빠지면 복구 불가 */
  assert.equal(log.streakInfo(day(5)).state, 'broken', 'second restore inside 7 days is refused');
  assert.equal(log.restoreStreak(day(5)), false);
});
