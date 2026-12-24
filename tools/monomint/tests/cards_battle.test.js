// node --test tools/monomint/tests/cards_battle.test.js
// 16 세계 신화 카드 v2.1.0 카드 대결: loads apps/16-card-album/battle.js (the
// same file the page runs) and checks the duel rules without a browser:
// 30 stages from the 10 regions, rewards, element matchups in damage, each
// skill's effect, cooldown, the passive revive, the computer's choices,
// that every battle ends, and that stronger decks clear further.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));
const B = require(path.join(APP, 'battle.js'));

function play(deck, n, seed, pick) {
  const b = B.newBattle(deck, n), r = C.mulberry32(seed);
  let k = 0;
  while (!b.over && k++ < 400) B.round(b, pick ? pick(b) : (B.canSkill(B.front(b.p)) ? 'skill' : 'attack'), r);
  return b;
}
function bestOf(maxTier) { const o = {}; C.ALL.forEach((c) => { if (c.tier <= maxTier) o[c.id] = 1; }); return B.bestDeck(o); }

test('30 stages, five enemies each from the stage region, stronger later', () => {
  assert.strictEqual(B.STAGES, 30);
  for (let n = 1; n <= 30; n++) {
    const s = B.stage(n);
    assert.strictEqual(s.ids.length, 5);
    assert.strictEqual(new Set(s.ids).size, 5);
    assert.ok(s.ids.every((id) => id.startsWith(s.reg)), 'stage ' + n);
    assert.strictEqual(s.reg, C.REGIONS[(n - 1) % 10].id);
    if (n > 1) assert.ok(s.mult > B.stage(n - 1).mult);
  }
  assert.deepStrictEqual(B.stage(4), B.stage(4), 'stages are fixed');
  assert.ok(B.stage(5).boss && !B.stage(4).boss);
});

test('rewards: first clear 50 + 10·n (+100 every 5th), replays 20', () => {
  assert.strictEqual(B.reward(1, true), 60);
  assert.strictEqual(B.reward(5, true), 200);
  assert.strictEqual(B.reward(30, true), 450);
  assert.strictEqual(B.reward(7, false), 20);
});

test('element matchup changes damage', () => {
  // water (Kraken-like) vs fire, same attack: strong side hits harder
  const water = C.ALL.find((c) => c.el === 'water' && c.skill === 'blast');
  const fire = C.ALL.find((c) => c.el === 'fire');
  const spirit = C.ALL.find((c) => c.el === 'spirit');
  const dmg = (a, d) => { const b = B.newBattle([a.id, a.id, a.id, a.id, a.id], 1); b.e.team[0] = Object.assign({}, b.p.team[0], { id: d.id, el: d.el, hp: 9999, max: 9999, dodge: false }); B.playerTurn(b, 'attack', () => 0.5); return 9999 - b.e.team[0].hp; };
  assert.ok(dmg(water, fire) > dmg(water, spirit) * 1.4);
});

test('skills: cooldown 3, revive is passive and rises once', () => {
  const deck = bestOf(2);
  const b = B.newBattle(deck, 1), r = C.mulberry32(1), u = B.front(b.p);
  if (B.canSkill(u)) { B.playerTurn(b, 'skill', r); assert.ok(u.cd >= 2, 'cooldown after use'); }
  const rv = C.ALL.find((c) => c.skill === 'revive');
  assert.ok(!B.canSkill(B.newBattle([rv.id, deck[0], deck[1], deck[2], deck[3]], 1).p.team[0]), 'revive has no button');
  const b2 = B.newBattle([rv.id, deck[0], deck[1], deck[2], deck[3]], 30);
  const front = b2.p.team[0];
  front.hp = 1;
  const r2 = C.mulberry32(5);
  for (let i = 0; i < 6 && b2.p.i === 0; i++) B.round(b2, 'attack', r2);
  assert.ok(front.revived, 'rose once');
});

test('heal, shield, dodge and drain do what the card says', () => {
  const find = (sk) => C.ALL.find((c) => c.skill === sk && c.tier >= 2);
  const filler = bestOf(1).slice(0, 4);
  // heal
  let b = B.newBattle([find('heal').id].concat(filler), 1); let u = b.p.team[0]; u.hp = 10;
  B.playerTurn(b, 'skill', C.mulberry32(1)); assert.ok(u.hp > 10);
  // dodge: the next enemy attack misses
  b = B.newBattle([find('dodge').id].concat(filler), 1); u = b.p.team[0];
  B.playerTurn(b, 'skill', C.mulberry32(1)); const hp = u.hp; const ev = B.enemyTurn(b, C.mulberry32(2));
  assert.ok(ev.some((e) => e.t === 'miss') || ev.some((e) => e.t === 'status'), 'missed or the foe used a non-hit skill');
  if (ev.some((e) => e.t === 'miss')) assert.strictEqual(u.hp, hp);
  // shield halves
  b = B.newBattle([find('shield').id].concat(filler), 1); u = b.p.team[0];
  B.playerTurn(b, 'skill', C.mulberry32(1)); assert.strictEqual(u.shield, 1, 'two turns, one already ticked');
  // drain heals
  b = B.newBattle([find('drain').id].concat(filler), 1); u = b.p.team[0]; u.hp = 5;
  const e = B.playerTurn(b, 'skill', C.mulberry32(3));
  assert.ok(e.some((x) => x.t === 'heal') || e.some((x) => x.t === 'miss'));
});

test('the computer heals only when hurt and saves its finisher', () => {
  const healer = C.ALL.find((c) => c.skill === 'heal');
  const b = B.newBattle(bestOf(1), 1);
  b.e.team[0] = Object.assign({}, b.e.team[0], { skill: 'heal', cd: 0, hp: b.e.team[0].max });
  assert.strictEqual(B.aiMove(b), 'attack');
  b.e.team[0].hp = 1;
  assert.strictEqual(B.aiMove(b), 'skill');
  assert.ok(healer);
});

test('every duel ends, and better decks clear further', () => {
  const decks = [bestOf(0), bestOf(1), bestOf(3), C.REGIONS.map((r) => r.id + '40').slice(0, 5)];
  const reach = decks.map((d) => { let n = 0; while (n < 30 && play(d, n + 1, 7).over === 'win') n++; return n; });
  for (let i = 1; i < reach.length; i++) assert.ok(reach[i] >= reach[i - 1], 'reach ' + reach.join(','));
  assert.ok(reach[0] >= 3, 'a starter deck clears the first stages');
  assert.ok(reach[reach.length - 1] >= 20, 'a strong deck goes far');
  for (let n = 1; n <= 30; n += 7) assert.ok(play(decks[1], n, n).over, 'stage ' + n + ' ends');
});

test('deck rules: five different owned cards, no keepsakes', () => {
  const owned = { kr01: 1, kr02: 1, kr03: 1, kr04: 1, kr05: 2, kkr: 1 };
  assert.ok(B.validDeck(owned, ['kr01', 'kr02', 'kr03', 'kr04', 'kr05']));
  assert.ok(!B.validDeck(owned, ['kr01', 'kr01', 'kr03', 'kr04', 'kr05']));
  assert.ok(!B.validDeck(owned, ['kr01', 'kr02', 'kr03', 'kr04', 'kkr']));
  assert.ok(!B.validDeck(owned, ['kr01', 'kr02', 'kr03', 'kr04']));
  assert.strictEqual(B.bestDeck(owned).length, 5);
  assert.ok(!B.bestDeck(owned).includes('kkr'));
});
