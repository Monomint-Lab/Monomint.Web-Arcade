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
  assert.equal(JSON.parse(store.get('mm.kit.09-demo')).v, 1);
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
