/* MonoMint · NO.18 시그널 경매전 (Signal Auction) — rules engine v1.0.0
   No DOM here: the page (game.js) and the node tests
   (tools/monomint/tests/signal_auction_sim.test.js) load this same file.

   Rules (planning doc 1218-34, confirmed 12-20):
   - 4 seats (me + 3 bots, or 2 people + 2 bots), 100 coins each, 5 rounds,
     no coins added between rounds.
   - Each round 4 signal cards are shown (4 colours x 1..9, some carry +5).
   - Everyone bids in secret (0 allowed). A bid of 0 means "skip this round".
   - Highest bid takes 1 card first and pays the whole bid. Second takes 1 of
     the remaining cards and pays half the bid (rounded down). 3rd/4th get no
     card and pay nothing. The 2 cards left are thrown away.
   - Ties: the seat that had fewer coins when the round started goes first,
     then the seat order fixed by the seed.
   - Score: card numbers + same colour 3 cards +15 (4 or more +25)
     + 3 numbers in a row +12 + each bonus card +5 + 1 point per 5 coins left. */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var START_COINS = 100;
  var ROUNDS = 5;
  var SHOW = 4;
  var COLORS = ['mint', 'coral', 'lav', 'amber'];
  var BONUS_CARDS = 8;               /* of the 36 cards, this many carry +5 */
  var SCORE = { color3: 15, color4: 25, run3: 12, bonus: 5, coinsPerPoint: 5 };

  /* Bot personality table (values, not just dice). k = coins per point of
     card value the bot is willing to pay; aggr = share of coins the
     aggressive bot throws at a card it wants; bluff = the bluffer's big bid
     share on a weak round, every `every` rounds on average. */
  var BOTS = {
    fire: { id: 'fire', color: 'coral', aggrMin: 0.24, aggrMax: 0.40, want: 6 },
    rock: { id: 'rock', color: 'mint', k: 2.4 },
    fox:  { id: 'fox', color: 'lav', k: 2.3, bluffMin: 0.30, bluffMax: 0.45, every: 4 }
  };
  var BOT_ORDER = ['fire', 'rock', 'fox'];
  var BOTS_2P = ['rock', 'fox'];

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash(n, salt) {
    var h = (n >>> 0) ^ Math.imul(salt + 0x9E3779B1, 0x85EBCA77);
    h = Math.imul(h ^ (h >>> 16), 0x7FEB352D);
    h = Math.imul(h ^ (h >>> 15), 0x846CA68B);
    return (h ^ (h >>> 16)) >>> 0;
  }

  /* Today's seed: the local date as 20261220. Label shown: #1220. */
  function daySeed(d) {
    d = d || new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
  function seedLabel(seed) {
    var s = String(seed);
    return '#' + (s.length === 8 ? s.slice(4) : s.slice(-4));
  }

  function shuffle(list, rnd) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function buildDeck(seed) {
    var rnd = mulberry32(hash(seed, 1));
    var cards = [];
    COLORS.forEach(function (c) {
      for (var n = 1; n <= 9; n++) cards.push({ id: c + n, color: c, n: n, bonus: false });
    });
    shuffle(cards.map(function (_, i) { return i; }), rnd).slice(0, BONUS_CARDS)
      .forEach(function (i) { cards[i].bonus = true; });
    return shuffle(cards, rnd).slice(0, ROUNDS * SHOW);
  }

  /* Score of a hand of cards plus coins left, with the parts for the
     result screen. */
  function score(hand, coins) {
    var sum = 0, bonus = 0, byColor = {}, nums = {};
    hand.forEach(function (c) {
      sum += c.n;
      if (c.bonus) bonus += SCORE.bonus;
      byColor[c.color] = (byColor[c.color] || 0) + 1;
      nums[c.n] = true;
    });
    var color = 0, colorOf = null, colorCount = 0;
    COLORS.forEach(function (c) {
      var k = byColor[c] || 0;
      var v = k >= 4 ? SCORE.color4 : (k >= 3 ? SCORE.color3 : 0);
      if (v > 0) { color += v; if (k > colorCount) { colorOf = c; colorCount = k; } }
    });
    var run = 0;
    for (var n = 1; n <= 7; n++) {
      if (nums[n] && nums[n + 1] && nums[n + 2]) { run = SCORE.run3; break; }
    }
    var coinPts = Math.floor(Math.max(0, coins || 0) / SCORE.coinsPerPoint);
    return {
      total: sum + color + run + bonus + coinPts,
      sum: sum, color: color, colorOf: colorOf, colorCount: colorCount,
      run: run, bonus: bonus, coins: coinPts
    };
  }

  function handScore(hand) { return score(hand, 0).total; }

  /* What a card adds to this hand right now, plus a small share for a pair
     that could become a set later (only while rounds are left). */
  function cardValue(hand, card, roundsLeft) {
    var gain = handScore(hand.concat([card])) - handScore(hand);
    if (roundsLeft > 0) {
      var same = hand.filter(function (c) { return c.color === card.color; }).length;
      if (same === 1) gain += 3;
      var near = hand.some(function (c) { return Math.abs(c.n - card.n) <= 2 && c.n !== card.n; });
      if (near) gain += 1.5;
    }
    return gain;
  }

  function bestCard(hand, cards, roundsLeft) {
    var best = null, bv = -1;
    cards.forEach(function (c) {
      var v = cardValue(hand, c, roundsLeft);
      if (v > bv) { bv = v; best = c; }
    });
    return { card: best, value: bv };
  }

  function clampBid(b, coins) {
    b = Math.round(Number(b) || 0);
    return Math.max(0, Math.min(coins, b));
  }

  /* A bot's secret bid. rnd is the bot's own stream for this round, so the
     human's choices never shift what a bot does with the same seed. */
  function botBid(kind, seat, cards, round, rnd, personal) {
    var p = BOTS[kind];
    var left = ROUNDS - 1 - round;
    var b = bestCard(seat.hand, cards, left);
    var v = b.value;
    var bid = 0;
    if (kind === 'fire') {
      if (v >= p.want - (personal || 0)) bid = seat.coins * (p.aggrMin + rnd() * (p.aggrMax - p.aggrMin));
      else bid = v * 1.2;
    } else if (kind === 'rock') {
      bid = v * (p.k + (personal || 0));
    } else {
      var weak = v < 7;
      if (weak && rnd() < 1 / p.every * 2) {
        bid = seat.coins * (p.bluffMin + rnd() * (p.bluffMax - p.bluffMin));
      } else {
        bid = v * (p.k + (personal || 0));
      }
    }
    /* last round: coins left are worth only 1 point per 5, so spend more */
    if (left === 0) bid = Math.max(bid, Math.min(seat.coins, v * 4));
    return clampBid(bid, seat.coins);
  }

  /* ---- game ---- */
  function newGame(opts) {
    opts = opts || {};
    var seed = (opts.seed >>> 0) || 1;
    var humans = opts.humans === 2 ? 2 : (opts.humans === 0 ? 0 : 1);
    var kinds = humans === 2 ? BOTS_2P.slice() : BOT_ORDER.slice();
    var seats = [];
    var i;
    for (i = 0; i < humans; i++) seats.push({ kind: 'human', idx: i });
    if (humans === 0) kinds = (opts.bots || ['base'].concat(BOT_ORDER)).slice();
    kinds.forEach(function (k) { seats.push({ kind: k }); });
    var prnd = mulberry32(hash(seed, 7));
    seats.forEach(function (s, n) {
      s.seat = n;
      s.coins = START_COINS;
      s.hand = [];
      s.paid = 0;
      /* per-game personality nudge (seeded): rock/fox k ±0.4, fire want ±1 */
      s.personal = (prnd() - 0.5) * 0.8;
    });
    var order = shuffle(seats.map(function (s) { return s.seat; }), mulberry32(hash(seed, 3)));
    return {
      v: VERSION, seed: seed, humans: humans, seats: seats, deck: buildDeck(seed),
      order: order, round: 0, log: [], done: false
    };
  }

  function roundCards(g, r) {
    r = r === undefined ? g.round : r;
    return g.deck.slice(r * SHOW, r * SHOW + SHOW);
  }

  function botBids(g) {
    var cards = roundCards(g);
    return g.seats.map(function (s) {
      if (s.kind === 'human') return null;
      var rnd = mulberry32(hash(g.seed, 100 + g.round * 10 + s.seat));
      if (s.kind === 'base') {
        var b = bestCard(s.hand, cards, ROUNDS - 1 - g.round);
        return clampBid(b.value * (2 + rnd() * 0.8), s.coins);
      }
      return botBid(s.kind, s, cards, g.round, rnd, s.kind === 'fire' ? s.personal * 2.5 : s.personal);
    });
  }

  /* Order of seats for this round's bids: higher bid first; ties go to the
     seat with fewer coins at round start, then the seed order. */
  function rank(g, bids) {
    var pos = {};
    g.order.forEach(function (s, i) { pos[s] = i; });
    return g.seats.map(function (s) { return s.seat; }).sort(function (a, b) {
      if (bids[b] !== bids[a]) return bids[b] - bids[a];
      if (g.seats[a].coins !== g.seats[b].coins) return g.seats[a].coins - g.seats[b].coins;
      return pos[a] - pos[b];
    });
  }

  function pickFor(g, seat, cards, wish) {
    if (wish) {
      var w = cards.filter(function (c) { return c.id === wish; })[0];
      if (w) return w;
    }
    return bestCard(g.seats[seat].hand, cards, ROUNDS - 1 - g.round).card;
  }

  /* bids: one number per seat (bots' entries may be null → filled in).
     wishes: { seat: cardId } — the card a human marked. */
  function playRound(g, bids, wishes) {
    if (g.done) return null;
    var auto = botBids(g);
    var b = g.seats.map(function (s, i) {
      var v = (bids && bids[i] !== null && bids[i] !== undefined && s.kind === 'human') ? bids[i] : auto[i];
      return clampBid(v, s.coins);
    });
    var cards = roundCards(g).slice();
    var ranked = rank(g, b);
    var startCoins = g.seats.map(function (s) { return s.coins; });
    var wins = [];
    for (var place = 0; place < 2; place++) {
      var seat = ranked[place];
      if (b[seat] <= 0 || !cards.length) continue;
      var before = handScore(g.seats[seat].hand);
      var card = pickFor(g, seat, cards, wishes && wishes[seat]);
      cards.splice(cards.indexOf(card), 1);
      var pay = place === 0 ? b[seat] : Math.floor(b[seat] / 2);
      var s = g.seats[seat];
      s.coins -= pay;
      s.paid += pay;
      s.hand.push(card);
      wins.push({ seat: seat, place: place + 1, card: card, bid: b[seat], pay: pay, gain: handScore(s.hand) - before });
    }
    var entry = { round: g.round, cards: roundCards(g), bids: b, ranked: ranked, wins: wins, startCoins: startCoins };
    g.log.push(entry);
    g.round += 1;
    if (g.round >= ROUNDS) g.done = true;
    return entry;
  }

  function standings(g) {
    return g.seats.map(function (s) {
      var sc = score(s.hand, s.coins);
      return { seat: s.seat, kind: s.kind, idx: s.idx, score: sc, coins: s.coins, cards: s.hand.length };
    }).sort(function (a, b) {
      if (b.score.total !== a.score.total) return b.score.total - a.score.total;
      if (b.coins !== a.coins) return b.coins - a.coins;
      return a.seat - b.seat;
    });
  }

  /* The round that mattered most for a seat (for the result screen line). */
  function keyMoment(g, seat) {
    var best = null;
    g.log.forEach(function (e) {
      e.wins.forEach(function (w) {
        if (w.seat === seat && (!best || w.gain > best.win.gain)) best = { entry: e, win: w, mine: true };
      });
    });
    if (best) {
      var rival = null;
      best.entry.ranked.forEach(function (s) {
        if (s !== seat && (!rival || best.entry.bids[s] > best.entry.bids[rival])) rival = s;
      });
      best.rival = rival;
      best.rivalBid = rival === null ? 0 : best.entry.bids[rival];
      return best;
    }
    var lost = null;
    g.log.forEach(function (e) {
      e.wins.forEach(function (w) {
        if (w.place === 1 && (!lost || w.gain > lost.win.gain)) lost = { entry: e, win: w, mine: false };
      });
    });
    return lost;
  }

  /* Full bot-only game (tests and the 1,000-game balance check). */
  function simulate(seed, bots) {
    var g = newGame({ seed: seed, humans: 0, bots: bots });
    while (!g.done) playRound(g, null, null);
    return g;
  }

  var API = {
    VERSION: VERSION, START_COINS: START_COINS, ROUNDS: ROUNDS, SHOW: SHOW, COLORS: COLORS,
    BONUS_CARDS: BONUS_CARDS, SCORE: SCORE, BOTS: BOTS, BOT_ORDER: BOT_ORDER, BOTS_2P: BOTS_2P,
    mulberry32: mulberry32, hash: hash, daySeed: daySeed, seedLabel: seedLabel, buildDeck: buildDeck,
    score: score, cardValue: cardValue, bestCard: bestCard, clampBid: clampBid, botBid: botBid,
    newGame: newGame, roundCards: roundCards, botBids: botBids, rank: rank, playRound: playRound,
    standings: standings, keyMoment: keyMoment, simulate: simulate
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.MMSignal = API;
})(typeof window !== 'undefined' ? window : this);
