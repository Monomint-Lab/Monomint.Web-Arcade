// node --test tools/monomint/tests/signal_auction_sim.test.js
// 18 시그널 경매전: loads apps/18-signal-auction/engine.js (the same file the
// page runs) and checks the rules the page and guide promise without a
// browser: 1st pays the whole bid and 2nd half (rounded down), 3rd/4th pay
// nothing, a 0 bid gets no card, the tie rules, the six score parts, the
// deck, and the 1,000-game bot balance (no bot over 45%, same seed = same game).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '18-signal-auction');
const E = require(path.join(APP, 'engine.js'));

const c = (color, n, bonus) => ({ id: color + n, color, n, bonus: !!bonus });

test('deck: 20 cards from 4 colours x 1..9, no repeats, same seed same deck', () => {
  const d = E.buildDeck(20261220);
  assert.strictEqual(d.length, E.ROUNDS * E.SHOW);
  assert.strictEqual(new Set(d.map((x) => x.id)).size, d.length);
  d.forEach((x) => {
    assert.ok(E.COLORS.includes(x.color));
    assert.ok(x.n >= 1 && x.n <= 9);
  });
  assert.deepStrictEqual(E.buildDeck(20261220), d);
  assert.notDeepStrictEqual(E.buildDeck(20261221), d);
});

test('1st pays the whole bid, 2nd pays half rounded down, 3rd/4th pay nothing', () => {
  const g = E.newGame({ seed: 5, humans: 1 });
  const e = E.playRound(g, [21, null, null, null], {});
  const first = e.ranked[0], second = e.ranked[1];
  const bids = e.bids;
  assert.strictEqual(g.seats[first].coins, 100 - bids[first]);
  if (bids[second] > 0) {
    assert.strictEqual(g.seats[second].coins, 100 - Math.floor(bids[second] / 2));
    assert.strictEqual(g.seats[second].hand.length, 1);
  }
  e.ranked.slice(2).forEach((s) => {
    assert.strictEqual(g.seats[s].coins, 100);
    assert.strictEqual(g.seats[s].hand.length, 0);
  });
  assert.strictEqual(g.seats[first].hand.length, 1);
});

test('half price is rounded down (odd bid)', () => {
  const g = E.newGame({ seed: 9, humans: 2 });
  /* two people bid 41 and 31; bots then bid what they bid */
  const e = E.playRound(g, [41, 31, null, null], {});
  const me2 = e.wins.find((w) => w.seat === 1);
  if (me2 && me2.place === 2) assert.strictEqual(me2.pay, 15);
  const me1 = e.wins.find((w) => w.seat === 0);
  if (me1 && me1.place === 1) assert.strictEqual(me1.pay, 41);
});

test('a 0 bid gets no card even in 2nd place', () => {
  const g = E.newGame({ seed: 11, humans: 2 });
  /* force the bots to 0 by giving them no coins */
  g.seats[2].coins = 0; g.seats[3].coins = 0;
  const e = E.playRound(g, [10, 0, null, null], {});
  assert.strictEqual(e.wins.length, 1);
  assert.strictEqual(e.wins[0].seat, 0);
  assert.strictEqual(g.seats[1].hand.length, 0);
});

test('the marked card is the one a winner takes', () => {
  const g = E.newGame({ seed: 77, humans: 1 });
  const want = E.roundCards(g)[3].id;
  const e = E.playRound(g, [100, null, null, null], { 0: want });
  assert.strictEqual(e.wins[0].seat, 0);
  assert.strictEqual(e.wins[0].card.id, want);
  assert.strictEqual(g.seats[0].coins, 0);
});

test('ties: fewer coins at round start goes first, then seed order', () => {
  const g = E.newGame({ seed: 3, humans: 2 });
  g.seats[0].coins = 80; g.seats[1].coins = 60;
  const r = E.rank(g, [20, 20, 0, 0]);
  assert.deepStrictEqual(r.slice(0, 2), [1, 0]);
  g.seats[0].coins = 60;
  const pos = (s) => g.order.indexOf(s);
  const r2 = E.rank(g, [20, 20, 0, 0]);
  assert.strictEqual(r2[0], pos(0) < pos(1) ? 0 : 1);
});

test('score parts: sum, same colour 3 (+15) and 4 (+25), run of 3 (+12), bonus +5, coins / 5', () => {
  assert.strictEqual(E.score([c('mint', 4), c('mint', 6), c('mint', 7)], 0).total, 17 + 15);
  assert.strictEqual(E.score([c('mint', 1), c('mint', 3), c('mint', 5), c('mint', 9)], 0).total, 18 + 25);
  assert.strictEqual(E.score([c('mint', 2), c('coral', 3), c('lav', 4)], 0).total, 9 + 12);
  assert.strictEqual(E.score([c('mint', 5, true)], 0).total, 5 + 5);
  assert.strictEqual(E.score([], 24).total, 4);
  assert.strictEqual(E.score([], 25).total, 5);
  const s = E.score([c('mint', 4), c('mint', 5), c('mint', 6, true)], 37);
  assert.deepStrictEqual([s.sum, s.color, s.run, s.bonus, s.coins, s.total], [15, 15, 12, 5, 7, 54]);
  assert.strictEqual(s.colorOf, 'mint');
});

test('a game is 5 rounds and ends; coins never go below 0', () => {
  const g = E.newGame({ seed: 1234, humans: 1 });
  for (let r = 0; r < E.ROUNDS; r++) {
    assert.strictEqual(g.done, false);
    E.playRound(g, [100, null, null, null], {});
    g.seats.forEach((s) => assert.ok(s.coins >= 0));
  }
  assert.strictEqual(g.done, true);
  assert.strictEqual(E.playRound(g, [1, null, null, null], {}), null);
  assert.strictEqual(E.standings(g).length, 4);
});

test('same seed and same human bids give the same game', () => {
  const play = () => {
    const g = E.newGame({ seed: 20261220, humans: 1 });
    [12, 0, 30, 5, 40].forEach((b) => E.playRound(g, [b, null, null, null], {}));
    return E.standings(g).map((x) => [x.kind, x.score.total, x.coins]);
  };
  assert.deepStrictEqual(play(), play());
});

test('bot balance: 1,000 games, no bot wins over 45%', () => {
  const wins = {};
  for (let s = 1; s <= 1000; s++) {
    const g = E.simulate(s * 7919 + 13, ['base', 'fire', 'rock', 'fox']);
    const k = E.standings(g)[0].kind;
    wins[k] = (wins[k] || 0) + 1;
  }
  ['fire', 'rock', 'fox'].forEach((k) => {
    assert.ok((wins[k] || 0) / 1000 <= 0.45, k + ' wins ' + (wins[k] || 0) / 10 + '%');
  });
  assert.deepStrictEqual(
    E.standings(E.simulate(99, ['base', 'fire', 'rock', 'fox'])),
    E.standings(E.simulate(99, ['base', 'fire', 'rock', 'fox']))
  );
});

test('seed label and day seed', () => {
  assert.strictEqual(E.daySeed(new Date(2026, 11, 19)), 20261219);
  assert.strictEqual(E.seedLabel(20261219), '#1219');
});
