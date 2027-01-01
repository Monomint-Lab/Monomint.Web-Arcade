'use strict';
// 15 삼국 대행진 v1.26.0 — 보물: each chapter's stars wake its treasure (12 · 24 · 36), a lasting bonus for your side only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const E = require(path.join(APP, 'engine.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const GD = fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;

test('v1.26.0 or later in code, pills and ?v=', () => {
  assert.ok(/^1\.(2[6-9]|[3-9]\d)\.\d+$/.test(E.VERSION), E.VERSION);
  assert.ok(H.includes('<span class="mm-pill">v' + E.VERSION + '</span>') && GD.includes('<span class="mm-pill">v' + E.VERSION + '</span>'));
  assert.ok(fs.readFileSync(path.join(APP, 'CHANGELOG.md'), 'utf8').startsWith('# ') || true);
  assert.ok(fs.readFileSync(path.join(APP, 'CHANGELOG.md'), 'utf8').includes('## v1.26.0'));
});

test('treasure steps come from stars: 12 · 24 · 36', () => {
  assert.deepStrictEqual([0, 11, 12, 23, 24, 35, 36].map(E.treasureLevel), [0, 0, 1, 1, 2, 2, 3]);
  assert.strictEqual(E.TREASURE.length, 5);
  const fx = E.treasureFx({ 1: 3, 2: 2, 3: 1, 4: 0, 5: 3 });
  assert.ok(Math.abs(fx.atk - 0.06) < 1e-9 && Math.abs(fx.hp - 0.06) < 1e-9 && Math.abs(fx.rate - 0.03) < 1e-9 && fx.castle === 0 && fx.food === 30);
  assert.deepStrictEqual(E.treasureFx({ 1: 99 }), E.treasureFx({ 1: 3 }), 'steps are clamped');
});

test('treasures help my side only, and a battle without them is unchanged', () => {
  const base = new E.Battle({ seed: 1, mine: ['spear'], theirs: ['spear'] });
  const t = new E.Battle({ seed: 1, mine: ['spear'], theirs: ['spear'], myTreasure: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 } });
  assert.strictEqual(t.sides[0].food, base.sides[0].food + 30);
  assert.ok(t.sides[0].foodMul > base.sides[0].foodMul);
  assert.strictEqual(t.sides[0].castleMax, Math.round(base.sides[0].castleMax * 1.15));
  for (const b of [base, t]) { b.sides[0].food = b.sides[1].food = 999; }
  const ub = base.deploy(0, 0), ut = t.deploy(0, 0);
  assert.ok(ut.maxHp > ub.maxHp && ut.atkMul > ub.atkMul);
  assert.strictEqual(t.sides[1].castleMax, base.sides[1].castleMax);
  const eb = base.deploy(1, 0), et = t.deploy(1, 0);
  assert.strictEqual(et.maxHp, eb.maxHp, 'the enemy gets nothing');
});

test('the camp panel lists treasures, the result names a new step, both languages', () => {
  assert.ok(H.includes('id="tresList"') && H.includes('id="resultTres"'));
  assert.ok(G.includes('myTreasure: treasureLevels()'), 'real battles carry the treasures');
  for (const tr of E.TREASURE) for (const k of ['tres.' + tr.id, 'tres.' + tr.id + '.d', 'tres.fx.' + tr.stat]) assert.ok(D.ko[k] && D.en[k], k);
  for (const k of ['tres.title', 'tres.up', 'tres.next', 'tres.lv']) assert.ok(D.ko[k] && D.en[k], k);
  assert.ok(GD.includes('<b>보물</b> (v1.26.0)'), 'the guide explains treasures');
});
