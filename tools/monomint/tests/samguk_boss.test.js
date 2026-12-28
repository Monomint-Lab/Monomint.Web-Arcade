'use strict';
// 15 삼국 대행진 v1.27.0 — 대장전: on a chapter's last place the enemy commander is a boss with a roar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const E = require(path.join(APP, 'engine.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;

test('v1.27.0', () => { assert.strictEqual(E.VERSION, '1.27.0'); assert.ok(H.includes('<span class="mm-pill">v1.27.0</span>')); });

test('a boss battle makes the commander tougher and it roars, shoving my front back', () => {
  const plain = new E.Battle({ seed: 1, mine: ['spear', 'archer'], theirs: ['caocao', 'spear'] });
  const boss = new E.Battle({ seed: 1, boss: 'caocao', mine: ['spear', 'archer'], theirs: ['caocao', 'spear'] });
  for (const b of [plain, boss]) { b.sides[0].food = b.sides[1].food = 9999; }
  const p = plain.deploy(1, 0), q = boss.deploy(1, 0);
  assert.ok(!p.boss && q.boss && q.maxHp === Math.round(p.maxHp * E.BOSS_HP));
  assert.ok(boss.events.some((e) => e.k === 'bossIn' && e.id === 'caocao'));
  assert.strictEqual(plain.bossUid, undefined, 'no boss without cfg.boss');
  for (let i = 0; i < 4; i++) boss.deploy(0, 0);
  let roars = 0, downs = 0;
  for (let i = 0; i < 1200 && !boss.over; i++) { boss.step(1 / 20); roars += boss.events.filter((e) => e.k === 'bossRoar').length; downs += boss.events.filter((e) => e.k === 'bossDown').length; boss.events.length = 0; }
  assert.ok(roars >= 1, 'the boss roars');
  assert.ok(downs <= 1);
  const two = new E.Battle({ seed: 1, boss: 'caocao', mine: ['spear'], theirs: ['caocao'] });
  two.sides[1].food = 9999; two.deploy(1, 0); two.sides[1].slots[0].ready = 0; const second = two.deploy(1, 0);
  assert.ok(second, 'a second one could go out');
  assert.ok(!second.boss, 'only the first one out is the boss');
});

test('the page starts boss battles only on last places, with a cut-in and a health bar, in both languages', () => {
  assert.ok(G.includes("boss: isBossStage(stage.n) ? pickBoss(stage.theirs) : null"));
  assert.ok(/function isBossStage\(n\)/.test(G));
  assert.ok(H.includes('id="bossBar"') && H.includes('id="bossCut"'));
  for (const k of ['bossFight', 'bossRoar', 'bossDown', 'bossBar', 'bossCutTag']) assert.ok(D.ko[k] && D.en[k], k);
});
