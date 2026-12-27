/* MonoMint · NO.16 세계 신화 카드 — battle rules (v2.1.0)
   A light turn-based duel: your deck of 5 cards against a stage's 5. One
   card of each side is in front; on your turn you Attack or use the card's
   Skill (cooldown 3 turns), then the opponent does the same. A card that
   falls is replaced by the next. Element matchups (cards.js) multiply damage
   ×1.5 / ×0.7. Pure functions, seeded random: the page (game.js) and the
   node test (tools/monomint/tests/cards_battle.test.js) run this file. */
(function (root) {
  'use strict';
  var NODE = typeof module === 'object' && module.exports;
  var C = NODE ? require('./cards.js') : root.MMCards;

  var DECK = 5;
  var STAGES = 30;
  var COOLDOWN = C.SKILL_COOLDOWN;
  var JITTER = 0.08;                       // ±8% on every hit
  /* stage n: enemies come from region (n-1) % 10, rarer and stronger as n grows */
  var TIER_BY_BAND = [[0, 0, 0, 1, 1], [0, 0, 1, 1, 2], [0, 1, 1, 2, 2], [1, 1, 2, 2, 3], [1, 2, 2, 3, 3], [2, 2, 3, 4, 5]];

  function stage(n) {
    n = Math.max(1, Math.min(STAGES, Math.floor(n) || 1));
    var reg = C.REGIONS[(n - 1) % C.REGIONS.length].id;
    var band = TIER_BY_BAND[Math.min(TIER_BY_BAND.length - 1, Math.floor((n - 1) / 5))];
    var rnd = C.mulberry32(9000 + n * 131), list = C.cardsOf(reg), used = {}, ids = [];
    band.forEach(function (tier) {
      var pool = list.filter(function (c) { return c.tier === tier && !used[c.id]; });
      if (!pool.length) pool = list.filter(function (c) { return !used[c.id]; });
      var c = pool[Math.floor(rnd() * pool.length) % pool.length];
      used[c.id] = 1; ids.push(c.id);
    });
    return { n: n, reg: reg, ids: ids, mult: +(0.86 + (n - 1) * 0.012).toFixed(3), boss: n % 5 === 0 };
  }
  /* coins for a win: first clear 50 + 10·n (+100 on every 5th stage), a replay 20 */
  function reward(n, first) { return first ? 50 + 10 * n + (n % 5 === 0 ? 100 : 0) : 20; }

  function unit(id, mult) {
    var c = C.BY_ID[id];
    var hp = Math.round(c.hp * (mult || 1)), atk = Math.round(c.atk * (mult || 1));
    return { id: id, el: c.el, skill: c.skill, atk: atk, hp: hp, max: hp, cd: 0,
      burn: 0, poison: 0, stun: 0, curse: 0, rage: 0, shield: 0, dodge: false, reflect: false, revived: false };
  }
  /* opt.st lifts your cards by their region's set effect (cards.js setBonus) */
  function mine(id, st) { return unit(id, st ? 1 + C.setBonus(st, C.BY_ID[id].reg).duel : 1); }
  function newBattle(deck, n, opt) {
    var sg = stage(n);
    return {
      stage: sg.n, reg: sg.reg, turn: 1, over: null, ended: false, code: false,
      p: { team: deck.slice(0, DECK).map(function (id) { return mine(id, opt && opt.st); }), i: 0 },
      e: { team: sg.ids.map(function (id) { return unit(id, sg.mult); }), i: 0 }
    };
  }
  /* a friend's deck from a code: card numbers as printed, no set effects on either side,
     no stage progress and no coins */
  function newCodeBattle(deck, foeIds) {
    return {
      stage: 0, reg: C.BY_ID[foeIds[0]].reg, turn: 1, over: null, ended: false, code: true,
      p: { team: deck.slice(0, DECK).map(function (id) { return unit(id, 1); }), i: 0 },
      e: { team: foeIds.slice(0, DECK).map(function (id) { return unit(id, 1); }), i: 0 }
    };
  }
  /* bank a finished duel, exactly once: a second call (a late animation timer,
     auto play, ×2 speed) returns null and pays nothing */
  function settleFight(st, b) {
    if (!b || b.ended || !b.over) return null;
    b.ended = true;
    var win = b.over === 'win';
    if (b.code) return { win: win, code: true, got: 0, first: false };
    var first = win && b.stage > st.stage, got = 0;
    if (win) {
      got = reward(b.stage, first);
      st.coins += got; st.wins += 1;
      if (first) st.stage = b.stage;
    }
    return { win: win, code: false, got: got, first: first };
  }
  /* your front card can't act this turn */
  function stunned(b, who) { var u = b && front(b[who || 'p']); return !!u && u.stun > 0; }
  /* 자동 진행: the same choice the computer makes, for your side */
  function autoMove(b) {
    var a = front(b.p), d = front(b.e);
    if (!canSkill(a) || stunned(b)) return 'attack';
    if (a.skill === 'heal') return a.hp < a.max * 0.6 ? 'skill' : 'attack';
    if (a.skill === 'execute') return d.hp < d.max * 0.4 ? 'skill' : 'attack';
    return 'skill';
  }
  /* what a move would do to the card in front, without the ±8% spread */
  function preview(b, move) {
    var a = front(b.p), d = front(b.e);
    if (!a || !d) return null;
    var skill = move === 'skill' ? a.skill : '', m = C.matchup(a.el, d.el), pierce = skill === 'pierce';
    if (pierce && m < 1) m = 1;
    var mul = { blast: 1.8, pierce: 1.5, multi: 1.95, execute: d.hp < d.max * 0.4 ? 2.5 : 1, burn: 1, stun: 0.8, curse: 0.6, drain: 1.2 }[skill];
    if (move !== 'skill') mul = 1;
    var dmg = mul ? Math.max(1, Math.round(atkOf(a) * mul * m * (d.shield > 0 && !pierce ? 0.5 : 1))) : 0;
    /* a dodge takes one hit: 연타 still lands its other two */
    if (d.dodge) dmg = skill === 'multi' ? Math.max(1, Math.round(atkOf(a) * 0.65 * m * (d.shield > 0 ? 0.5 : 1))) * 2 : 0;
    var out = { dmg: dmg, cd: move === 'skill' ? COOLDOWN : 0, heal: 0, poison: 0 };
    if (skill === 'heal') out.heal = Math.min(a.max - a.hp, Math.round(a.max * 0.35));
    if (skill === 'drain') out.heal = Math.min(a.max - a.hp, Math.round(dmg / 2));
    if (skill === 'poison') out.poison = Math.max(1, Math.round(d.max * 0.1));
    return out;
  }

  /* ---------- 덱 코드: MT1-(card number 2 + copies 1)×5-checksum, all base 36 ---------- */
  var CODE_RE = /^MT1-([0-9A-Z]{15})-([0-9A-Z]{2})$/;
  function checksum(body) {
    var h = 2166136261, s = 'MT1' + body;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ('0' + ((h >>> 0) % 1296).toString(36)).slice(-2).toUpperCase();
  }
  function encodeDeck(owned, deck) {
    if (!validDeck(owned, deck)) return '';
    var body = deck.map(function (id) {
      return ('0' + C.BY_ID[id].no.toString(36)).slice(-2) + Math.max(1, Math.min(9, owned[id]));
    }).join('').toUpperCase();
    return 'MT1-' + body + '-' + checksum(body);
  }
  /* {ids, levels} or null. Only card ids from the game's own list ever come out. */
  function decodeDeck(text) {
    if (typeof text !== 'string' || text.length > 64) return null;
    var m = CODE_RE.exec(text.replace(/\s+/g, '').toUpperCase());
    if (!m || checksum(m[1]) !== m[2]) return null;
    var ids = [], levels = [], seen = {};
    for (var i = 0; i < DECK; i++) {
      var no = parseInt(m[1].substr(i * 3, 2), 36), lv = parseInt(m[1].charAt(i * 3 + 2), 36), c = C.ALL[no - 1];
      if (!c || c.no !== no || !(lv >= 1 && lv <= 9) || seen[c.id]) return null;
      seen[c.id] = 1; ids.push(c.id); levels.push(lv);
    }
    return { ids: ids, levels: levels };
  }
  function front(side) { return side.team[side.i] || null; }
  function alive(side) { return side.team.filter(function (u) { return u.hp > 0; }).length; }
  function atkOf(u) { var a = u.atk; if (u.rage > 0) a *= 1.4; if (u.curse > 0) a *= 0.7; return a; }

  /* one hit from a to d; returns the damage done (0 on a dodge) */
  function hit(b, ev, who, a, d, mul, rnd, opt) {
    opt = opt || {};
    var tag = who === 'p' ? 'e' : 'p';
    if (d.dodge) { d.dodge = false; ev.push({ t: 'miss', who: tag }); return 0; }
    var m = C.matchup(a.el, d.el);
    if (opt.pierce && m < 1) m = 1;
    var dmg = atkOf(a) * mul * m * (1 - JITTER + rnd() * JITTER * 2);
    if (d.shield > 0 && !opt.pierce) dmg *= 0.5;
    dmg = Math.max(1, Math.round(dmg));
    d.hp = Math.max(0, d.hp - dmg);
    ev.push({ t: 'hit', who: tag, amt: dmg, adv: m > 1 ? 1 : m < 1 ? -1 : 0 });
    if (d.reflect && d.hp > 0) {
      d.reflect = false;
      var back = Math.max(1, Math.round(dmg * 0.6));
      a.hp = Math.max(0, a.hp - back);
      ev.push({ t: 'reflect', who: who, amt: back });
    }
    return dmg;
  }
  function heal(ev, who, u, amt) {
    amt = Math.max(0, Math.min(u.max - u.hp, Math.round(amt)));
    u.hp += amt;
    ev.push({ t: 'heal', who: who, amt: amt });
  }
  /* a fallen card may rise once (revive); otherwise the next card comes in */
  function settle(b, ev) {
    ['p', 'e'].forEach(function (k) {
      var s = b[k], u = front(s);
      if (!u || u.hp > 0) return;
      if (u.skill === 'revive' && !u.revived) {
        u.revived = true; u.hp = Math.round(u.max * 0.3);
        ev.push({ t: 'revive', who: k, amt: u.hp });
        return;
      }
      ev.push({ t: 'ko', who: k, id: u.id });
      while (s.i < s.team.length && s.team[s.i].hp <= 0) s.i++;
      if (front(s)) ev.push({ t: 'enter', who: k, id: front(s).id });
    });
    if (!alive(b.e)) b.over = 'win';
    else if (!alive(b.p)) b.over = 'lose';
  }
  function canSkill(u) { return !!u && u.cd === 0 && u.skill !== 'revive'; }

  function act(b, who, move, rnd, ev) {
    var me = b[who], foe = b[who === 'p' ? 'e' : 'p'], a = front(me), d = front(foe);
    if (!a || !d || b.over) return;
    if (a.stun > 0) { a.stun = 0; ev.push({ t: 'stunned', who: who }); return; }
    if (move !== 'skill' || !canSkill(a)) {
      ev.push({ t: 'attack', who: who, id: a.id });
      hit(b, ev, who, a, d, 1, rnd);
      return;
    }
    ev.push({ t: 'skill', who: who, id: a.id, skill: a.skill });
    a.cd = COOLDOWN;
    var dmg;
    switch (a.skill) {
      case 'blast': hit(b, ev, who, a, d, 1.8, rnd); break;
      case 'pierce': hit(b, ev, who, a, d, 1.5, rnd, { pierce: true }); break;
      case 'multi': for (var i = 0; i < 3 && d.hp > 0; i++) hit(b, ev, who, a, d, 0.65, rnd); break;
      case 'execute': hit(b, ev, who, a, d, d.hp < d.max * 0.4 ? 2.5 : 1, rnd); break;
      case 'burn': if (hit(b, ev, who, a, d, 1, rnd)) { d.burn = 2; ev.push({ t: 'status', who: who === 'p' ? 'e' : 'p', s: 'burn' }); } break;
      case 'poison': d.poison = 3; ev.push({ t: 'status', who: who === 'p' ? 'e' : 'p', s: 'poison' }); break;
      case 'stun': if (hit(b, ev, who, a, d, 0.8, rnd)) { d.stun = 1; ev.push({ t: 'status', who: who === 'p' ? 'e' : 'p', s: 'stun' }); } break;
      case 'curse': if (hit(b, ev, who, a, d, 0.6, rnd)) { d.curse = 3; ev.push({ t: 'status', who: who === 'p' ? 'e' : 'p', s: 'curse' }); } break;
      case 'drain': dmg = hit(b, ev, who, a, d, 1.2, rnd); if (dmg) heal(ev, who, a, dmg / 2); break;
      case 'rage': a.rage = 3; ev.push({ t: 'status', who: who, s: 'rage' }); break;
      case 'dodge': a.dodge = true; ev.push({ t: 'status', who: who, s: 'dodge' }); break;
      case 'shield': a.shield = 2; ev.push({ t: 'status', who: who, s: 'shield' }); break;
      case 'heal': heal(ev, who, a, a.max * 0.35); break;
      case 'reflect': a.reflect = true; ev.push({ t: 'status', who: who, s: 'reflect' }); break;
      default: hit(b, ev, who, a, d, 1, rnd);
    }
  }
  /* end of a side's turn: its front card's timers tick, damage over time lands */
  function tick(b, who, ev) {
    var u = front(b[who]);
    if (!u || u.hp <= 0) return;
    if (u.cd > 0) u.cd--;
    if (u.burn > 0) { var bd = Math.max(1, Math.round(u.max * 0.08)); u.hp = Math.max(0, u.hp - bd); u.burn--; ev.push({ t: 'dot', who: who, s: 'burn', amt: bd }); }
    if (u.poison > 0) { var pd = Math.max(1, Math.round(u.max * 0.1)); u.hp = Math.max(0, u.hp - pd); u.poison--; ev.push({ t: 'dot', who: who, s: 'poison', amt: pd }); }
    ['rage', 'curse', 'shield'].forEach(function (k) { if (u[k] > 0) u[k]--; });
  }
  /* the computer: skill when it helps, otherwise attack */
  function aiMove(b) {
    var a = front(b.e), d = front(b.p);
    if (!canSkill(a)) return 'attack';
    if (a.skill === 'heal') return a.hp < a.max * 0.6 ? 'skill' : 'attack';
    if (a.skill === 'execute') return d.hp < d.max * 0.4 ? 'skill' : 'attack';
    return 'skill';
  }
  /* one full round: your move, then the opponent's. Returns the events. */
  function playerTurn(b, move, rnd) {
    var ev = [];
    if (b.over) return ev;
    act(b, 'p', move, rnd, ev); settle(b, ev);
    if (!b.over) { tick(b, 'p', ev); settle(b, ev); }
    if (b.over) b.turn++;
    return ev;
  }
  function enemyTurn(b, rnd) {
    var ev = [];
    if (b.over) return ev;
    act(b, 'e', aiMove(b), rnd, ev); settle(b, ev);
    if (!b.over) { tick(b, 'e', ev); settle(b, ev); }
    b.turn++;
    return ev;
  }
  function round(b, move, rnd) {
    var ev = playerTurn(b, move, rnd);
    return b.over ? ev : ev.concat(enemyTurn(b, rnd));
  }
  /* the five strongest cards you own, one of each kind, for 자동 편성 */
  function bestDeck(owned) {
    return C.ALL.filter(function (c) { return owned[c.id] > 0; })
      .sort(function (x, y) { return (y.atk * 2 + y.hp) - (x.atk * 2 + x.hp) || x.no - y.no; })
      .slice(0, DECK).map(function (c) { return c.id; });
  }
  function validDeck(owned, deck) {
    if (!deck || deck.length !== DECK) return false;
    var seen = {};
    return deck.every(function (id) { if (seen[id] || !(owned[id] > 0) || !C.BY_ID[id] || C.BY_ID[id].keep) return false; seen[id] = 1; return true; });
  }

  var API = { newCodeBattle: newCodeBattle, settleFight: settleFight, stunned: stunned, autoMove: autoMove, preview: preview, encodeDeck: encodeDeck, decodeDeck: decodeDeck,
    DECK: DECK, STAGES: STAGES, stage: stage, reward: reward, newBattle: newBattle, round: round, playerTurn: playerTurn, enemyTurn: enemyTurn, front: front,
    alive: alive, aiMove: aiMove, canSkill: canSkill, bestDeck: bestDeck, validDeck: validDeck, atkOf: atkOf };
  if (NODE) module.exports = API;
  else root.MMBattle = API;
})(typeof window !== 'undefined' ? window : this);
