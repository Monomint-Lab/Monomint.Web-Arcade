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
