// 별수없다(01) 핵심 회귀: 점수·콤보·위험선 판정. node --test tools/monomint/tests/orbit_rules.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const app = path.join(__dirname, '../../../apps/01-orbit-merge');
const R = require(path.join(app, 'rules.js'));

test('합체 점수: 등급·콤보·FEVER', () => {
  assert.deepStrictEqual([1, 2, 3, 4, 5].map((l) => R.mergePoints(l, 1, false)), [10, 16, 24, 37, 58]);
  assert.strictEqual(R.mergePoints(2, 3, false), 48);
  assert.strictEqual(R.mergePoints(2, 3, true), 96);
});

test('콤보 배수는 5에서 멈춘다', () => {
  assert.strictEqual(R.comboMult(5, false), 5);
  assert.strictEqual(R.comboMult(12, false), 5);
  assert.strictEqual(R.comboMult(12, true), 10);
});

test('6+6 폭발과 동시 합체 점수', () => {
  assert.strictEqual(R.burstPoints(1, false), 600);
  assert.strictEqual(R.burstPoints(9, true), 6000);
  assert.deepStrictEqual(R.multiPoints(1, 2, false), { kind: 'double', pts: 15 });
  assert.deepStrictEqual(R.multiPoints(1, 3, true), { kind: 'triple', pts: 40 });
});

test('위험선: 열 판정과 보드 단계', () => {
  assert.deepStrictEqual([6, 7, 8].map((h) => R.columnDanger(h, 8, 7)), [0, 1, 2]);
  assert.strictEqual(R.dangerStage(0, 0, 1), 0);
  assert.strictEqual(R.dangerStage(1, 0, 5), 1);
  assert.strictEqual(R.dangerStage(0, 1, 5), 1);
  assert.strictEqual(R.dangerStage(1, 1, 5), 2);
  assert.strictEqual(R.dangerStage(0, 1, 1), 2);
});

test('임팩트: 1연쇄는 없음, 히트스톱은 80ms를 넘지 않는다', () => {
  assert.strictEqual(R.impact('chain', 1), null);
  for (const fx of [R.impact('chain', 2), R.impact('chain', 99), R.impact('multi', 3), R.impact('burst')]) {
    assert.ok(fx.stopMs > 0 && fx.stopMs <= 80);
  }
});

test('게임이 이 모듈을 game.js보다 먼저 읽고 실제로 쓴다', () => {
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const game = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  assert.ok(html.indexOf('rules.js?v=') > 0 && html.indexOf('rules.js?v=') < html.indexOf('game.js?v='));
  for (const name of ['mergePoints', 'burstPoints', 'multiPoints', 'columnDanger', 'dangerStage', 'impact']) {
    assert.ok(game.includes('Rules.' + name), name);
  }
});

test('itch 패키징 목록에 rules.js가 있다', () => {
  /* zip을 실제로 만들어 내용·스크립트 순서를 보는 검사는 itch_pack.test.js */
  const packer = fs.readFileSync(path.join(__dirname, '../../itch_pack.py'), 'utf8');
  const list = packer.match(/"dir": "01-orbit-merge"[\s\S]*?"app": \[([^\]]*)\]/);
  assert.ok(list && list[1].includes('"rules.js"'), 'itch_pack.py GAMES 01에 rules.js 없음');
});

test('1223-33 연속 기록: 같은 날·다음 날·하루 건너뜀', () => {
  assert.deepStrictEqual(R.streakAfter(null, '2026-12-23'), { last: '2026-12-23', count: 1 });
  assert.deepStrictEqual(R.streakAfter({ last: '2026-12-23', count: 3 }, '2026-12-23'), { last: '2026-12-23', count: 3 });
  assert.deepStrictEqual(R.streakAfter({ last: '2026-12-22', count: 3 }, '2026-12-23'), { last: '2026-12-23', count: 4 });
  assert.deepStrictEqual(R.streakAfter({ last: '2026-12-21', count: 3 }, '2026-12-23'), { last: '2026-12-23', count: 1 });
});

test('1223-33 연속 기록: 달·해가 바뀌어도 이어지고, 판 날짜 기준이라 자정을 넘겨 끝낸 판도 이어진다', () => {
  assert.strictEqual(R.dayBefore('2027-01-01'), '2026-12-31');
  assert.strictEqual(R.dayBefore('2027-03-01'), '2027-02-28');
  assert.strictEqual(R.dayBefore('2028-03-01'), '2028-02-29');
  // 12-23 23:59에 시작해 12-24 00:01에 깬 판: 판 날짜는 12-23, 어제(12-22) 기록이 이어져야 한다.
  assert.deepStrictEqual(R.streakAfter({ last: '2026-12-22', count: 5 }, '2026-12-23'), { last: '2026-12-23', count: 6 });
});

test('1223-33 사흘 연속 깨고 하루 쉬면 다시 1부터', () => {
  let st = null;
  for (const d of ['2026-12-30', '2026-12-31', '2027-01-01']) st = R.streakAfter(st, d);
  assert.deepStrictEqual(st, { last: '2027-01-01', count: 3 });
  assert.deepStrictEqual(R.streakAfter(st, '2027-01-03'), { last: '2027-01-03', count: 1 });
});

test('경계: 콤보 0은 0점, 5연쇄 FEVER가 배수 상한이다', () => {
  assert.strictEqual(R.mergePoints(5, 0, false), 0);
  assert.strictEqual(R.mergePoints(5, 5, true), 580);
  assert.strictEqual(R.mergePoints(5, 6, true), 580);
});

test('경계: 동시 합체는 4개 이상도 TRIPLE, 반올림은 배수를 곱한 뒤 한다', () => {
  assert.deepStrictEqual(R.multiPoints(1, 4, false), R.multiPoints(1, 3, false));
  assert.deepStrictEqual(R.multiPoints(2, 2, false), { kind: 'double', pts: 23 });
  assert.deepStrictEqual(R.multiPoints(2, 2, true), { kind: 'double', pts: 47 });
});

test('게임오버 직전 경계: 넘친 열도 2, 밀어올리기는 1회 남았을 때부터 매치포인트', () => {
  assert.strictEqual(R.columnDanger(9, 8, 7), 2);
  assert.strictEqual(R.columnDanger(0, 8, 7), 0);
  assert.strictEqual(R.dangerStage(0, 1, 0), 2);
  assert.strictEqual(R.dangerStage(0, 1, 2), 1);
  assert.strictEqual(R.dangerStage(3, 0, 1), 1);
});

test('임팩트 경계값: 2연쇄부터, 5연쇄에서 멈추고 폭발이 가장 세다', () => {
  assert.deepStrictEqual(R.impact('chain', 2), { stopMs: 40, shake: 6.2, stars: 10 });
  assert.deepStrictEqual(R.impact('chain', 5), R.impact('chain', 99));
  assert.deepStrictEqual(R.impact('multi', 2), { stopMs: 45, shake: 8, stars: 12 });
  assert.deepStrictEqual(R.impact('multi', 3), { stopMs: 65, shake: 11, stars: 18 });
  assert.deepStrictEqual(R.impact('burst'), { stopMs: 80, shake: 14, stars: 26 });
});
