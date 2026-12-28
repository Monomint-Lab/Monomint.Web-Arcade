// NO.16 세계 신화 카드 — 도감 목표: 30 goals, a badge and 50–300 coins each.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));

function dict() {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8'), box);
  return box.window.MM_I18N;
}

test('exactly 30 goals with unique short ids and 50–300 coins', () => {
  assert.strictEqual(C.GOALS.length, 30);
  const ids = new Set(C.GOALS.map((g) => g.id));
  assert.strictEqual(ids.size, 30);
  C.GOALS.forEach((g) => {
    assert.match(g.id, /^[a-z0-9_]{1,24}$/, g.id);
    assert.ok(g.coins >= 50 && g.coins <= 300, g.id + ' coins');
    assert.ok(g.need >= 1, g.id + ' need');
    assert.ok(typeof g.group === 'string' && g.group, g.id + ' group');
  });
  // a harder goal of the same kind never pays less
  const byKind = {};
  C.GOALS.forEach((g) => { (byKind[g.k + (g.tier || '')] = byKind[g.k + (g.tier || '')] || []).push(g); });
  Object.values(byKind).forEach((list) => {
    list.sort((a, b) => a.need - b.need);
    for (let i = 1; i < list.length; i++) assert.ok(list[i].coins >= list[i - 1].coins, list[i].id);
  });
});

test('every goal and group has a KO and EN label', () => {
  const d = dict();
  const groups = new Set(C.GOALS.map((g) => g.group));
  ['ko', 'en'].forEach((l) => {
    C.GOALS.forEach((g) => assert.ok(d[l]['goal.' + g.id], l + ' goal.' + g.id));
    groups.forEach((k) => assert.ok(d[l]['goal.g.' + k], l + ' goal.g.' + k));
  });
});

test('progress reads the save; a goal is claimed once and only when done', () => {
  const s = C.newState();
  assert.deepStrictEqual(C.goalsReady(s), []);
  assert.strictEqual(C.claimGoal(s, 'p1', '2026-12-26'), 0, 'not done yet');
  assert.deepStrictEqual(C.goalProgress(s, C.GOAL.p10), { have: 0, need: 10, done: false });
  const coins = s.coins;
  C.openPack(s, C.mulberry32(5), 'kr', 'basic', '2026-12-26');
  assert.ok(C.goalsReady(s).includes('p1'));
  assert.strictEqual(C.claimGoal(s, 'p1', '2026-12-26'), 50);
  assert.strictEqual(s.coins, coins - C.PACK_PRICE + 50);
  assert.strictEqual(s.ach.p1, '2026-12-26');
  assert.strictEqual(C.claimGoal(s, 'p1', '2026-12-27'), 0, 'twice');
  assert.strictEqual(s.coins, coins - C.PACK_PRICE + 50);
  assert.ok(!C.goalsReady(s).includes('p1'));
  assert.strictEqual(C.goalsClaimed(s), 1);
  assert.strictEqual(C.claimGoal(s, 'nope', '2026-12-26'), 0);
});

test('each kind of count moves its goal', () => {
  const s = C.newState();
  s.stage = 30; s.dailyWins = 7; s.weekendWins = 1; s.crafted = 1; s.plays = 10;
  s.runClear = { kr: 2, jp: 1, cn: 1, sea: 1, gr: 1 };
  C.cardsOf('kr').forEach((c) => { s.owned[c.id] = 1; });
  s.done.kr = '2026-12-26';
  const ready = C.goalsReady(s);
  ['duel1', 'duel10', 'duel20', 'duel30', 'day1', 'day7', 'wk1', 'craft1', 'mini10', 'run1', 'run5', 'own10', 'rare1', 'hero1', 'legend1', 'myth1', 'reg1']
    .forEach((id) => assert.ok(ready.includes(id), id));
  ['run10', 'reg3', 'own50', 'p1'].forEach((id) => assert.ok(!ready.includes(id), id));
  assert.deepStrictEqual(C.goalProgress(s, 'run10'), { have: 5, need: 10, done: false });
  // keepsakes do not count as a 신화 card
  const k = C.newState(); k.owned.kkr = 1;
  assert.strictEqual(C.goalProgress(k, 'myth1').have, 0);
});

test('sanitize keeps claimed goals and drops junk', () => {
  const s = C.newState();
  s.packs = 1; C.claimGoal(s, 'p1', '2026-12-26');
  const back = C.sanitize(JSON.parse(JSON.stringify(Object.assign({}, s, { ach: Object.assign({ 'BAD KEY': 'x', n: 3 }, s.ach) }))));
  assert.deepStrictEqual(back.ach, { p1: '2026-12-26' });
  assert.strictEqual(C.claimGoal(back, 'p1', '2026-12-27'), 0);
});
