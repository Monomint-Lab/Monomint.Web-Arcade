'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('../../../apps/19-queenraged/habit.js');

const ev = (date, extra) => Object.assign({ mode: 'daily', date, size: 6, time: 40, hints: 0, mistakes: 0, goal: 60 }, extra);

test('데일리는 하루 한 번만 기록하고 크기별 통계를 쌓는다', () => {
  const s = H.normalize(null);
  assert.equal(H.record(s, ev('2026-12-26')), true);
  assert.equal(H.record(s, ev('2026-12-26')), false);
  H.record(s, ev('2026-12-26', { mode: 'practice', time: 20, hints: 1 }));
  assert.deepEqual(s.sizes[6], { n: 2, sum: 60, best: 20, nh: 1 });
  assert.deepEqual(H.totals(s), { n: 2, nh: 1 });
  assert.equal(H.week(s, '2026-12-26').now, 2);
});

test('지난 판은 다시 푼 도장이고 그날 푼 도장을 덮지 않는다', () => {
  const s = H.normalize(null);
  H.record(s, ev('2026-12-26', { mode: 'archive', puzzleDate: '2026-12-23' }));
  assert.equal(s.days['2026-12-23'], 'late');
  H.record(s, ev('2026-12-27'));
  H.record(s, ev('2026-12-27', { mode: 'archive', puzzleDate: '2026-12-27' }));
  assert.equal(s.days['2026-12-27'], 'on');
});

test('옛 기록은 한 번만 옮긴다', () => {
  const s = H.normalize(null), size = () => 5;
  const daily = { '2026-12-22': { time: 30, hints: 0 } }, arch = { '2026-12-23': { time: 50 } };
  assert.equal(H.merge(s, daily, arch, size), true);
  assert.equal(H.merge(s, daily, arch, size), false);
  assert.deepEqual(s.days, { '2026-12-22': 'on', '2026-12-23': 'late' });
  assert.deepEqual(H.totals(s), { n: 2, nh: 1 });
});

test('임무 3개: 첫째는 오늘 판, 날짜마다 정해지고 겹치지 않는다', () => {
  for (let i = 0; i < 60; i++) {
    const d = H.addDays('2026-12-22', i), q = H.questsFor(d);
    assert.equal(q[0], 'daily');
    assert.equal(new Set(q).size, 3);
    assert.deepEqual(q, H.questsFor(d));
  }
});

test('임무를 모두 하면 힌트 1개를 한 번만 준다', () => {
  const s = H.normalize(null), d = '2026-12-26';
  H.record(s, ev(d));
  H.record(s, ev(d, { mode: 'practice' }));
  H.record(s, ev(d, { mode: 'archive', puzzleDate: '2026-12-23' }));
  assert.ok(H.questStatus(s, d).every((x) => x.done));
  assert.deepEqual(H.settle(s, d, 1), [{ type: 'quests', r: 1 }]);
  assert.deepEqual(H.settle(s, d, 1), []);
  assert.equal(s.owed, 1);
  assert.ok(H.questStatus(s, '2026-12-27').every((x) => !x.done));
});

test('연속 기록 칭호와 보상, 저금통이 차면 남겨 둔다', () => {
  const s = H.normalize(null);
  assert.deepEqual(H.settle(s, '2026-12-26', 7).map((x) => x.d), [3, 7]);
  assert.equal(s.owed, 2);
  assert.equal(H.titleDays(s), 7);
  assert.equal(H.nextMilestone(s, 7).d, 14);
  assert.equal(H.pay(s, () => 0), 0);
  assert.equal(s.owed, 2);
  assert.equal(H.pay(s, (k) => Math.min(k, 1)), 1);
  assert.equal(s.owed, 1);
});

test('달력 칸과 달 넘기기', () => {
  const c = H.monthCells('2026-12');
  assert.equal(c.filter(Boolean).length, 31);
  assert.equal(c.indexOf('2026-12-01'), 2);
  assert.equal(H.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(H.shiftMonth('2027-01', -1), '2026-12');
});

test('KO/EN 문구 키가 같고, 새 파일을 페이지가 부른다', () => {
  assert.deepEqual(Object.keys(H.TXT.ko).sort(), Object.keys(H.TXT.en).sort());
  const html = fs.readFileSync(path.join(__dirname, '../../../apps/19-queenraged/index.html'), 'utf8');
  assert.ok(html.indexOf('habit.js?v=1.8.0') < html.indexOf('game.js?v='));
  assert.ok(html.includes('habit.css?v=1.8.0'));
});
