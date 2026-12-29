'use strict';
// 15 삼국 대행진 v1.17.0 — ×2 speed, auto battle, today's missions and the share card.
// Checks the mission pool and its day pick, mission progress, the auto bot on my side, and the KO/EN words.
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

function day(i) { const d = new Date(Date.UTC(2027, 0, 1) + i * 864e5); return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); }

test('missions: the same three for a day, all different, the first is a win mission', () => {
  const seen = {};
  for (let i = 0; i < 365; i++) {
    const a = E.missionsFor(day(i)), b = E.missionsFor(day(i));
    assert.deepStrictEqual(a, b, 'same day, same missions');
    assert.strictEqual(a.length, E.MISSION_N);
    assert.strictEqual(new Set(a).size, a.length, 'no mission twice');
    assert.ok(a[0] === 'win' || a[0] === 'star3', day(i) + ' first ' + a[0]);
    a.forEach((id) => { assert.ok(E.MISSION_BY[id], id); seen[id] = (seen[id] || 0) + 1; });
  }
  E.MISSIONS.forEach((m) => assert.ok(seen[m.id] > 20, m.id + ' comes up over a year: ' + seen[m.id]));
});

test('missions: a battle moves the counts, a retreat moves nothing, pay is 40 each and 80 for all', () => {
  assert.strictEqual(E.MISSION_COIN, 40);
  assert.strictEqual(E.MISSION_ALL, 80);
  const res = { won: true, stars: 3, deployed: 12, kills: 9, cannons: 2, specials: 1, schemes: 2, farm: E.FARM_MAX };
  assert.strictEqual(E.missionStep('win', res), 1);
  assert.strictEqual(E.missionStep('star3', res), 1);
  assert.strictEqual(E.missionStep('star3', Object.assign({}, res, { stars: 2 })), 0);
  assert.strictEqual(E.missionStep('deploy', res), 12);
  assert.strictEqual(E.missionStep('kill', res), 9);
  assert.strictEqual(E.missionStep('cannon', res), 2);
  assert.strictEqual(E.missionStep('special', res), 1);
  assert.strictEqual(E.missionStep('scheme', res), 2);
  assert.strictEqual(E.missionStep('farm', res), 1);
  assert.strictEqual(E.missionStep('farm', Object.assign({}, res, { farm: E.FARM_MAX - 1 })), 0);
  assert.strictEqual(E.missionStep('recruit', { recruit: 10 }), 10);
  for (const m of E.MISSIONS) assert.strictEqual(E.missionStep(m.id, Object.assign({}, res, { quit: true, recruit: 1 })), 0, m.id + ' on retreat');
  assert.strictEqual(E.missionStep('win', { won: false }), 0);
});

test('auto: switching it on gives my side the bot, and the bot plays the battle out', () => {
  const b = new E.Battle({ seed: 3, mine: ['guanyu', 'zhangfei', 'spear', 'archer', 'cavalry'], theirs: ['spear', 'archer', 'cavalry'], specials: true });
  assert.strictEqual(b.isAuto(0), false);
  for (let i = 0; i < 300; i++) b.step(1 / 30);
  assert.strictEqual(b.sides[0].deployed, 0, 'nobody taps, nothing goes out');
  assert.ok(b.setAuto(0, true));
  assert.strictEqual(b.isAuto(0), true);
  let guard = 0;
  while (!b.over && guard++ < 30 * 200) b.step(1 / 30);
  assert.ok(b.over, 'the battle ends');
  assert.ok(b.sides[0].deployed > 5, 'the bot sent units: ' + b.sides[0].deployed);
  assert.ok(b.sides[0].farm > 1 || b.sides[0].cannons > 0, 'the bot used the farm or the cannon');
  assert.strictEqual(b.setAuto(0, false), false, 'no change once it is over');
  const c = new E.Battle({ seed: 3, mine: ['spear'], theirs: ['spear'] });
  c.setAuto(0, true); c.setAuto(0, false);
  assert.strictEqual(c.isAuto(0), false);
});

test('cannon count: firing the cannon adds one to cannons', () => {
  const b = new E.Battle({ seed: 2, mine: ['spear'], theirs: ['spear'] });
  const s = b.sides[0];
  assert.strictEqual(s.cannons, 0);
  for (let i = 0; i < 30 * 40 && b.sides[0].cannon < 1; i++) b.step(1 / 30);
  assert.ok(b.sides[0].cannon >= 1, 'the cannon fills');
  b.fireCannon(0);
  assert.strictEqual(s.cannons, 1);
});

test('screen: speed and auto chips, the missions box, the share button and the words in both languages', () => {
  for (const id of ['spdBtn', 'autoBtn', 'dmBox', 'dmList', 'dmAll', 'resultDm', 'shareBtn', 'shareMsg']) assert.ok(H.includes('id="' + id + '"'), id);
  assert.ok(/acc \+= dt \* rec\.spd/.test(G), 'speed scales the step clock');
  assert.ok(/spd: r\.spd === 2 \? 2 : 1, auto: !!r\.auto, dm: dmRead\(r\.dm\)/.test(G), 'saved fields read back safely');
  assert.ok(/function autoOpen\(\) \{ return !!ADMIN \|\| !!\(stage && ch1Done\(\) && rec\.stars\[stage\.n\]\); \}/.test(G), 'auto only on a cleared place (v1.31.0: and after chapter 1)');
  const keys = ['auto', 'a11y.spd', 'a11y.autoOn', 'a11y.autoOff', 'a11y.autoLocked', 'autoLocked', 'autoOnMsg', 'autoOffMsg',
    'dm.title', 'dm.coin', 'dm.paid', 'dm.allReward', 'dm.allDone', 'dm.got', 'dm.gotAll',
    'share', 'share.win', 'share.lose', 'share.cardSub', 'share.year', 'share.yearOnly', 'share.sent', 'share.kills', 'share.time',
    'share.sent2', 'share.copied', 'share.saved', 'share.savedCopied', 'share.fail'].concat(E.MISSIONS.map((m) => 'dm.' + m.id));
  for (const lang of ['ko', 'en']) for (const k of keys) assert.ok(D[lang][k], lang + ' ' + k);
  assert.match(E.VERSION, /^1\.\d+\.\d+$/); // the exact number is checked by the newest version's test file
});
