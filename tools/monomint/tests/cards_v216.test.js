// node --test tools/monomint/tests/cards_v216.test.js
// 16 세계 신화 카드 v2.16.0: 10팩 연속 개봉, 세트 효과, 4주 시즌 길, 목표 모두 받기,
// 대결 보상 1회 지급, 기절, 덱 코드, 카드와 정보 칸의 수치 일치.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));
global.window = global.window || {};
const B = require(path.join(APP, 'battle.js'));

const DECK = ['kr01', 'kr02', 'kr03', 'kr04', 'kr05'];
const own = (s, ids, n) => ids.forEach((id) => { s.owned[id] = n || 1; });
const rich = (coins) => { const s = C.newState(); s.coins = coins; return s; };

test('openTen is exactly ten openPack calls: same cards, same price, same guarantee', () => {
  const a = rich(1500), b = rich(1500);
  const ten = C.openTen(a, C.mulberry32(7), 'kr', '2026-12-27');
  const rnd = C.mulberry32(7), one = [];
  for (let i = 0; i < 10; i++) one.push(C.openPack(b, rnd, 'kr', 'basic', '2026-12-27'));
  assert.deepStrictEqual(ten, one);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.coins, 500);
  assert.strictEqual(a.packs, 10);
});

test('openTen needs all 1,000 coins up front and changes nothing otherwise', () => {
  const s = rich(999), before = JSON.stringify(s);
  assert.strictEqual(C.openTen(s, C.mulberry32(1), 'kr', '2026-12-27'), null);
  assert.strictEqual(JSON.stringify(s), before);
});

test('the 10-pack guarantee still fires inside openTen', () => {
  const s = rich(1000);
  C.cardsOf('kr').slice(0, 39).forEach((c) => { s.owned[c.id] = 1; });
  const missing = C.cardsOf('kr')[39].id;
  const ten = C.openTen(s, () => 0, 'kr', '2026-12-27');
  assert.strictEqual(ten.length, 10);
  assert.ok(s.owned[missing] > 0);
  assert.ok(ten.some((p) => p.guaranteed));
});

test('set effect: a tier per 10 different cards, small lift for your own duel cards only', () => {
  const s = C.newState();
  own(s, C.cardsOf('kr').slice(0, 9).map((c) => c.id));
  assert.strictEqual(C.setBonus(s, 'kr').tier, 0);
  own(s, C.cardsOf('kr').slice(0, 20).map((c) => c.id), 3);
  const got = C.setBonus(s, 'kr');
  assert.strictEqual(got.tier, 2);
  assert.strictEqual(got.next, 30);
  const plain = B.newBattle(DECK, 1), lifted = B.newBattle(DECK, 1, { st: s });
  lifted.p.team.forEach((u, i) => {
    assert.strictEqual(u.atk, Math.round(C.BY_ID[DECK[i]].atk * (1 + got.duel)));
    assert.ok(u.hp >= plain.p.team[i].hp);
  });
  assert.deepStrictEqual(lifted.e, plain.e, 'the opponent is not changed');
});

test('a unit keeps the numbers the card and the info box both show (scaled stage)', () => {
  const b = B.newBattle(DECK, 1), sg = B.stage(1);
  b.e.team.forEach((u, i) => {
    assert.strictEqual(u.atk, Math.round(C.BY_ID[sg.ids[i]].atk * sg.mult));
    assert.strictEqual(u.max, u.hp);
    assert.strictEqual(u.hp, Math.round(C.BY_ID[sg.ids[i]].hp * sg.mult));
  });
});

test('a finished duel is paid once, however many times it is settled', () => {
  const s = C.newState(), b = B.newBattle(DECK, 1), coins = s.coins;
  assert.strictEqual(B.settleFight(s, b), null, 'not over yet');
  b.over = 'win';
  assert.strictEqual(B.settleFight(s, b).got, B.reward(1, true));
  assert.strictEqual(B.settleFight(s, b), null);
  assert.strictEqual(s.coins, coins + B.reward(1, true));
  assert.strictEqual(s.wins, 1);
  assert.strictEqual(s.stage, 1);
});

test('a deck-code duel pays nothing and does not move the stages', () => {
  const s = C.newState(), before = JSON.stringify(s);
  const b = B.newCodeBattle(DECK, ['gr01', 'gr02', 'gr03', 'gr04', 'gr05']);
  b.over = 'win';
  assert.strictEqual(B.settleFight(s, b).got, 0);
  assert.strictEqual(B.settleFight(s, b), null);
  assert.strictEqual(JSON.stringify(s), before);
});

test('stun is reported for the front card and auto play does not pick a skill then', () => {
  const b = B.newBattle(DECK, 1);
  assert.strictEqual(B.stunned(b), false);
  B.front(b.p).stun = 1;
  assert.strictEqual(B.stunned(b), true);
  assert.strictEqual(B.autoMove(b), 'attack');
});

test('deck code: round trip, tamper and junk are rejected', () => {
  const s = C.newState();
  own(s, DECK, 2);
  const code = B.encodeDeck(s.owned, DECK);
  assert.match(code, /^MT1-[0-9A-Z]{15}-[0-9A-Z]{2}$/);
  assert.deepStrictEqual(B.decodeDeck(code), { ids: DECK, levels: [2, 2, 2, 2, 2] });
  assert.deepStrictEqual(B.decodeDeck('  ' + code.toLowerCase() + '\n').ids, DECK);
  const last = code.slice(-1) === '0' ? '1' : '0';
  [code.slice(0, -1) + last, 'MT2' + code.slice(3), code.slice(0, -4), '<img src=x onerror=alert(1)>', 'x'.repeat(5000), '', null]
    .forEach((bad) => assert.strictEqual(B.decodeDeck(bad), null, String(bad).slice(0, 30)));
  assert.strictEqual(B.encodeDeck(s.owned, DECK.slice(0, 4)), '', 'needs five owned cards');
});

test('season: old saves have none, bad values are clamped', () => {
  assert.strictEqual(C.sanitize({ v: 2, coins: 10 }).season, null);
  const s = C.sanitize({ season: { id: '3', stars: 1e9, claimed: -5, day: 20261227, today: 99, junk: 1 } });
  assert.deepStrictEqual(s.season, { id: 3, stars: C.SEASON_TIERS * C.SEASON_PER_TIER, claimed: 0, day: '', today: C.SEASON_DAY_CAP });
});

test('season: daily star cap, steps claimed once, clock set back gives nothing again', () => {
  const s = C.newState(), coins = s.coins;
  assert.strictEqual(C.addStars(s, 10, '2026-12-27'), C.SEASON_DAY_CAP);
  assert.strictEqual(C.addStars(s, 1, '2026-12-27'), 0);
  assert.strictEqual(C.seasonReady(s, '2026-12-27'), 2);
  const got = C.claimSeason(s, C.mulberry32(1), '2026-12-27');
  assert.strictEqual(got.steps, 2);
  assert.strictEqual(s.coins, coins + got.coins);
  assert.strictEqual(s.shards, got.shards);
  assert.strictEqual(C.claimSeason(s, C.mulberry32(1), '2026-12-27'), null);
  assert.strictEqual(C.addStars(s, 3, '2026-12-26'), 0, 'yesterday after today');
  assert.strictEqual(C.claimSeason(s, C.mulberry32(1), '2026-10-01'), null, 'clock set back a season');
  assert.strictEqual(s.season.claimed, 2);
});

test('season: the printed totals of all 30 steps', () => {
  let coins = 0, shards = 0, packs = 0;
  for (let i = 1; i <= C.SEASON_TIERS; i++) {
    const w = C.seasonReward(i);
    coins += w.coins || 0; shards += w.shards || 0; packs += w.pack || 0;
  }
  assert.deepStrictEqual([coins, shards, packs], [390, 140, 1]);
});

test('goal counts stop at each goal’s own need, and 모두 받기 pays each goal once', () => {
  const s = C.newState();
  s.packs = 2;
  assert.deepStrictEqual(C.goalProgress(s, 'p1'), { have: 1, need: 1, done: true });
  assert.deepStrictEqual(C.goalProgress(s, 'p10'), { have: 2, need: 10, done: false });
  const coins = s.coins, all = C.claimAllGoals(s, '2026-12-27');
  assert.ok(all.ids.includes('p1'));
  assert.strictEqual(s.coins, coins + all.coins);
  assert.deepStrictEqual(C.claimAllGoals(s, '2026-12-27'), { ids: [], coins: 0 });
});

test('QA helpers that fill the album or jump stages do not raise goal toasts', () => {
  const src = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  ['fillRegion', 'stageTo', 'devPack', 'devFillAll', 'devDuel'].forEach((name) => {
    const at = src.search(new RegExp('(function ' + name + '\\b|\\b' + name + ': function)'));
    assert.ok(at >= 0, name);
    assert.ok(src.slice(at, at + 900).includes('quietGoals()'), name + ' calls quietGoals');
  });
});

test('preview against a dodging card: 연타 still shows its other two hits', () => {
  const C2 = C.ALL.find((c) => c.skill === 'multi');
  const b = B.newBattle([C2.id, ...DECK.filter((id) => id !== C2.id).slice(0, 4)], 1);
  B.front(b.e).dodge = true;
  assert.strictEqual(B.preview(b, 'attack').dmg, 0);
  const shown = B.preview(b, 'skill').dmg;
  assert.ok(shown > 0);
  const ev = B.playerTurn(b, 'skill', () => 0.5);
  assert.strictEqual(ev.filter((e) => e.t === 'hit').reduce((n, e) => n + e.amt, 0), shown);
});
