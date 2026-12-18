/* MonoMint · NO.15 삼국 대행진 — Battle engine (v1.1.0)
   Pure logic, no DOM: the page draws what this file decides, and the node
   balance test (tools/monomint/tests/samguk_sim.test.js) runs the very same
   battles headless.

   One lane, 390 units long. Side 0 (you) holds the castle at the high end
   and marches toward 0; side 1 holds the castle at the low end. Since
   v1.1.0 the page draws this lane top to bottom (enemy castle on top, yours
   at the bottom); the numbers here did not change, so balance stays.
   Food fills every second; a unit goes out when you can pay for it and its
   cooldown is over. Units walk until something of the other side is in
   range, then fight. Reaching the enemy castle, they hit the castle.

   Class counters (units.js COUNTER), nation bonus with three heroes of one
   nation, and every main / sub move (area, multi-hit, stun, knockback, buff,
   debuff, burn, heal, drain) are applied here. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./units.js'));
  else root.SamgukEngine = factory(root.SamgukUnits);
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  /* ---------- tuning ---------- */
  var FIELD_W = 390;
  var CASTLE_W = 70;
  var LEFT_FRONT = 4 + CASTLE_W;          // enemy castle's front edge
  var RIGHT_FRONT = 390 - 4 - CASTLE_W;   // your castle's front edge
  var SPAWN_GAP = 10;
  var BODY = 9;                           // half body width used for "in range"
  var ROUND_S = 180;                      // 3 minutes
  var FOOD_START = 50;
  var FOOD_RATE = 11;                     // per second at farm level 1
  var FARM_MAX = 5;
  var CANNON_S = 40;                      // seconds to charge
  var CANNON_DMG = 140;
  var CANNON_KB = 30;
  var PROJ_SPEED = 320;                   // px per second
  var RANGED = 60;                        // range at or above this shoots a projectile
  var CASTLE_HP = 3000;

  function farmRate(lv) { return FOOD_RATE * (1 + 0.2 * (lv - 1)); }
  function farmCost(lv) { return 40 * lv; }          // Lv2 → 3 costs 80 (plan mockup)
  function foodCap(lv) { return 300 + 150 * lv; }

  /* the plan's stars: what is left of your castle */
  function starsFor(hpPct) { return hpPct >= 0.7 ? 3 : (hpPct >= 0.35 ? 2 : 1); }

  /* mulberry32: same seed → same battle */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* which nation gets its bonus with these five slots (null if none) */
  function bonusNation(ids) {
    var count = { shu: 0, wei: 0, wu: 0 };
    for (var i = 0; i < ids.length; i++) {
      var d = U.BY_ID[ids[i]];
      if (d && d.tier !== 'soldier' && count[d.nation] !== undefined) count[d.nation]++;
    }
    for (var n in count) if (count[n] >= U.NATION_BONUS[n].need) return n;
    return null;
  }

  /* soldiers wear the colour most of the heroes in the line-up wear */
  function soldierNation(ids, fallback) {
    var count = { shu: 0, wei: 0, wu: 0 }, best = fallback || 'shu', top = 0;
    for (var i = 0; i < ids.length; i++) {
      var d = U.BY_ID[ids[i]];
      if (d && d.tier !== 'soldier') count[d.nation]++;
    }
    for (var n in count) if (count[n] > top) { top = count[n]; best = n; }
    return best;
  }

  function makeSide(idx, ids, opts) {
    var bn = bonusNation(ids);
    var slots = [];
    for (var i = 0; i < ids.length; i++) {
      var d = U.BY_ID[ids[i]];
      if (!d) continue;
      var nation = d.nation === 'any' ? soldierNation(ids, opts.nation) : d.nation;
      var cdMul = (bn === 'wu' && d.nation === 'wu') ? (1 - U.NATION_BONUS.wu.cd) : 1;
      slots.push({ id: d.id, def: d, nation: nation, cd: d.cd * cdMul, ready: 0 });
    }
    return {
      idx: idx, slots: slots, bonus: bn,
      food: FOOD_START, farm: 1, foodMul: opts.foodMul || 1,
      castle: opts.castleHp || CASTLE_HP, castleMax: opts.castleHp || CASTLE_HP,
      cannon: 0, deployed: 0, kills: 0
    };
  }

  /* ---------- battle ---------- */
  function Battle(cfg) {
    this.cfg = cfg;
    this.t = 0;
    this.over = false;
    this.winner = -1;
    this.endCause = '';
    this.rand = rng(cfg.seed || 1);
    this.sides = [
      makeSide(0, cfg.mine || [], { nation: 'shu', castleHp: cfg.myCastle }),
      makeSide(1, cfg.theirs || [], { nation: cfg.enemyNation || 'wei', foodMul: cfg.enemyFoodMul, castleHp: cfg.enemyCastle })
    ];
    this.units = [];
    this.shots = [];
    this.events = [];   // what the page draws: hits, numbers, cannon, deaths
    this.nextId = 1;
    this.ai = [cfg.aiMine ? newAi(this, 0) : null, newAi(this, 1)];
    this.roundS = cfg.roundS || ROUND_S;
  }

  Battle.prototype.emit = function (e) { if (this.events.length < 400) this.events.push(e); };

  Battle.prototype.canDeploy = function (side, i) {
    var s = this.sides[side], sl = s.slots[i];
    return !!sl && !this.over && sl.ready <= 0 && s.food >= sl.def.cost;
  };

  Battle.prototype.deploy = function (side, i) {
    if (!this.canDeploy(side, i)) return null;
    var s = this.sides[side], sl = s.slots[i], d = sl.def;
    s.food -= d.cost;
    sl.ready = sl.cd;
    var hpMul = (s.bonus === 'shu' && d.nation === 'shu') ? 1 + U.NATION_BONUS.shu.hp : 1;
    var atkMul = (s.bonus === 'wei' && d.nation === 'wei') ? 1 + U.NATION_BONUS.wei.atk : 1;
    var u = {
      uid: this.nextId++, side: side, def: d, nation: sl.nation,
      x: side === 0 ? RIGHT_FRONT - SPAWN_GAP : LEFT_FRONT + SPAWN_GAP,
      lane: Math.floor(this.rand() * 5),
      hp: Math.round(d.hp * hpMul), maxHp: Math.round(d.hp * hpMul), atkMul: atkMul,
      cool: 0.35, atkAnim: 0, hurt: 0, stun: 0, kb: 0, buff: 0,
      slow: 0, weak: 0, debT: 0, burn: 0, burnT: 0, healT: 0, walkT: 0, dead: false
    };
    this.units.push(u);
    s.deployed++;
    this.emit({ k: 'spawn', side: side, x: u.x, id: d.id, lane: u.lane, uid: u.uid });
    return u;
  };

  Battle.prototype.upgradeFarm = function (side) {
    var s = this.sides[side];
    if (this.over || s.farm >= FARM_MAX || s.food < farmCost(s.farm)) return false;
    s.food -= farmCost(s.farm);
    s.farm++;
    return true;
  };

  Battle.prototype.fireCannon = function (side) {
    var s = this.sides[side];
    if (this.over || s.cannon < 1) return false;
    s.cannon = 0;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead || u.side === side) continue;
      this.damage(null, u, CANNON_DMG, side);
      this.knock(u, CANNON_KB);
    }
    this.emit({ k: 'cannon', side: side });
    return true;
  };

  function dir(side) { return side === 0 ? -1 : 1; }

  /* distance from a unit's front to a target (unit or castle) */
  Battle.prototype.frontTarget = function (u) {
    var best = null, bestD = Infinity, d = dir(u.side);
    for (var i = 0; i < this.units.length; i++) {
      var o = this.units[i];
      if (o.dead || o.side === u.side) continue;
      var gap = (o.x - u.x) * d;            // > 0 means ahead
      if (gap < -BODY) continue;
      if (gap < bestD) { bestD = gap; best = o; }
    }
    var castleGap = u.side === 0 ? (u.x - LEFT_FRONT) : (RIGHT_FRONT - u.x);
    if (best && bestD - BODY * 2 <= castleGap) return { unit: best, gap: Math.max(0, bestD - BODY * 2) };
    return { unit: null, gap: Math.max(0, castleGap) };
  };

  Battle.prototype.knock = function (u, px) {
    if (!px || u.dead) return;
    u.kb = Math.max(u.kb, px);
  };

  Battle.prototype.damage = function (from, to, amount, bySide) {
    if (to.dead) return 0;
    var dmg = Math.max(1, Math.round(amount));
    to.hp -= dmg;
    to.hurt = 0.12;
    this.emit({ k: 'hit', side: to.side, x: to.x, lane: to.lane, n: dmg, uid: to.uid });
    if (dmg >= to.maxHp * 0.15) this.knock(to, 6);   // the plan's small knockback when hit hard
    if (to.hp <= 0) {
      to.dead = true;
      to.deadT = 0;
      this.sides[bySide].kills++;
      this.emit({ k: 'down', side: to.side, x: to.x, lane: to.lane, uid: to.uid });
    }
    return dmg;
  };

  Battle.prototype.applyMove = function (u, fx, target, dealt) {
    if (!fx) return;
    switch (fx.t) {
      case 'kb': this.knock(target, fx.px); break;
      case 'stun': target.stun = Math.max(target.stun, fx.s); this.emit({ k: 'stun', x: target.x, lane: target.lane }); break;
      case 'debuff':
        target.weak = Math.max(target.weak, fx.atk || 0);
        target.slow = Math.max(target.slow, fx.slow || 0);
        target.debT = Math.max(target.debT, fx.s);
        break;
      case 'burn': target.burn = Math.max(target.burn, fx.dps); target.burnT = Math.max(target.burnT, fx.s); break;
      case 'leech':
        if (dealt) { u.hp = Math.min(u.maxHp, u.hp + Math.round(dealt * fx.pct)); }
        break;
      default: break;
    }
  };

  /* one blow (or one landed projectile) from u onto target */
  Battle.prototype.strike = function (u, target) {
    var d = u.def;
    var hits = (d.main.t === 'multi' ? d.main.n : 1) * (d.sub && d.sub.t === 'multi' ? d.sub.n : 1);
    var area = (d.main.t === 'aoe' ? d.main.r : 0) || (d.sub && d.sub.t === 'aoe' ? d.sub.r : 0);
    var mul = u.atkMul * (1 + u.buff) * (1 - u.weak);
    if (!target) {   // the castle
      var cs = this.sides[1 - u.side];
      var cd = Math.round(d.atk * hits * mul);
      cs.castle = Math.max(0, cs.castle - cd);
      this.emit({ k: 'castle', side: 1 - u.side, n: cd });
      return;
    }
    var victims = [target];
    if (area) {
      for (var i = 0; i < this.units.length; i++) {
        var o = this.units[i];
        if (o === target || o.dead || o.side === u.side) continue;
        if (Math.abs(o.x - target.x) <= area) victims.push(o);
      }
      this.emit({ k: 'area', x: target.x, r: area, side: u.side, fire: d.sub && d.sub.t === 'burn' || d.id === 'zhugeliang' });
    }
    for (var v = 0; v < victims.length; v++) {
      var t = victims[v];
      var dealt = 0;
      for (var h = 0; h < hits; h++) dealt += this.damage(u, t, d.atk * mul * U.classMult(d.cls, t.def.cls), u.side);
      if (t.dead && v > 0) continue;
      this.applyMove(u, d.main, t, dealt);
      this.applyMove(u, d.sub, t, dealt);
    }
  };

  Battle.prototype.stepUnits = function (dt) {
    var i, u, d;
    /* auras first: buff and heal */
    for (i = 0; i < this.units.length; i++) this.units[i].buff = 0;
    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) continue;
      d = u.def;
      var moves = [d.main, d.sub];
      for (var m = 0; m < 2; m++) {
        var fx = moves[m];
        if (!fx) continue;
        if (fx.t === 'buff') {
          for (var j = 0; j < this.units.length; j++) {
            var a = this.units[j];
            if (a.dead || a.side !== u.side || Math.abs(a.x - u.x) > fx.r) continue;
            a.buff = Math.max(a.buff, fx.atk);
          }
        } else if (fx.t === 'heal') {
          u.healT += dt;
          if (u.healT >= fx.every) {
            u.healT -= fx.every;
            for (var k = 0; k < this.units.length; k++) {
              var b = this.units[k];
              if (b.dead || b.side !== u.side || Math.abs(b.x - u.x) > fx.r || b.hp >= b.maxHp) continue;
              b.hp = Math.min(b.maxHp, b.hp + fx.hp);
              this.emit({ k: 'heal', x: b.x, lane: b.lane, n: fx.hp, side: b.side });
            }
          }
        }
      }
    }

    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) { u.deadT += dt; continue; }
      d = u.def;
      if (u.hurt > 0) u.hurt -= dt;
      if (u.atkAnim > 0) u.atkAnim -= dt;
      if (u.debT > 0) { u.debT -= dt; if (u.debT <= 0) { u.weak = 0; u.slow = 0; } }
      if (u.burnT > 0) {
        u.burnT -= dt;
        u.burnAcc = (u.burnAcc || 0) + u.burn * dt;
        if (u.burnAcc >= 1) { var bd = Math.floor(u.burnAcc); u.burnAcc -= bd; this.damage(null, u, bd, 1 - u.side); }
        if (u.burnT <= 0) u.burn = 0;
        if (u.dead) continue;
      }
      if (u.kb > 0) {   // pushed back toward its own castle
        var step = Math.min(u.kb, 150 * dt);
        u.x -= dir(u.side) * step;
        u.kb -= step;
        u.x = Math.max(LEFT_FRONT + 2, Math.min(RIGHT_FRONT - 2, u.x));
        continue;
      }
      if (u.stun > 0) { u.stun -= dt; continue; }

      var ft = this.frontTarget(u);
      u.cool -= dt;
      if (ft.gap <= d.range) {
        if (u.cool <= 0) {
          u.cool = d.rate;
          u.atkAnim = 0.22;
          if (d.range >= RANGED) {
            var tx = ft.unit ? ft.unit.x : (u.side === 0 ? LEFT_FRONT : RIGHT_FRONT);
            this.shots.push({ from: u, target: ft.unit, x: u.x, x0: u.x, tx: tx, side: u.side, lane: u.lane,
              kind: d.cls === 'strat' ? 'orb' : 'arrow', fire: d.id === 'zhouyu' || d.id === 'zhugeliang' });
            this.emit({ k: 'shot', side: u.side, orb: d.cls === 'strat' });
          } else {
            this.strike(u, ft.unit);
            this.emit({ k: 'swing', x: u.x, lane: u.lane, side: u.side, id: d.id });
          }
        }
      } else {
        u.walkT += dt;
        u.x += dir(u.side) * d.speed * (1 - u.slow) * dt;
      }
    }

    /* projectiles */
    for (i = this.shots.length - 1; i >= 0; i--) {
      var s = this.shots[i];
      if (s.target && !s.target.dead) s.tx = s.target.x;
      var dx = s.tx - s.x, mv = PROJ_SPEED * dt;
      if (Math.abs(dx) <= mv) {
        this.shots.splice(i, 1);
        if (s.from.dead && !s.target) continue;
        if (s.target && s.target.dead) continue;
        this.strike(s.from, s.target && !s.target.dead ? s.target : null);
      } else {
        s.x += dx > 0 ? mv : -mv;
      }
    }

    /* forget the fallen once their fall is drawn */
    for (i = this.units.length - 1; i >= 0; i--) if (this.units[i].dead && this.units[i].deadT > 0.8) this.units.splice(i, 1);
  };

  Battle.prototype.step = function (dt) {
    if (this.over) return;
    this.t += dt;
    for (var k = 0; k < 2; k++) {
      var s = this.sides[k];
      s.food = Math.min(foodCap(s.farm), s.food + farmRate(s.farm) * s.foodMul * dt);
      s.cannon = Math.min(1, s.cannon + dt / CANNON_S);
      for (var i = 0; i < s.slots.length; i++) if (s.slots[i].ready > 0) s.slots[i].ready = Math.max(0, s.slots[i].ready - dt);
      if (this.ai[k]) this.ai[k].think(dt);
    }
    this.stepUnits(dt);

    var mine = this.sides[0], theirs = this.sides[1];
    if (theirs.castle <= 0) this.finish(0, 'castle');
    else if (mine.castle <= 0) this.finish(1, 'castle');
    else if (this.t >= this.roundS) {
      /* time up: the castle with more of its strength left wins */
      var a = mine.castle / mine.castleMax, b = theirs.castle / theirs.castleMax;
      this.finish(a > b ? 0 : 1, 'time');
    }
  };

  Battle.prototype.finish = function (winner, cause) {
    this.over = true;
    this.winner = winner;
    this.endCause = cause;
  };

  Battle.prototype.stars = function () {
    if (this.winner !== 0) return 0;
    var s = this.sides[0];
    return starsFor(s.castle / s.castleMax);
  };

  /* ---------- the other side's commander (also used for both sides in tests) ---------- */
  function newAi(battle, side) {
    var wait = 0, goal = -1, goalUntil = 0;
    return {
      think: function (dt) {
        wait -= dt;
        if (wait > 0) return;
        wait = 0.5;
        var s = battle.sides[side], r = battle.rand;
        /* cannon when the other side crowds our gate */
        if (s.cannon >= 1) {
          var near = 0;
          for (var i = 0; i < battle.units.length; i++) {
            var u = battle.units[i];
            if (u.dead || u.side === side) continue;
            var dist = side === 0 ? RIGHT_FRONT - u.x : u.x - LEFT_FRONT;
            if (dist < 140) near++;
          }
          if (near >= 3) battle.fireCannon(side);
        }
        /* a little farming early, like a careful player */
        if (s.farm < 3 && battle.t < 70 && s.food >= farmCost(s.farm) + 20) { battle.upgradeFarm(side); return; }
        if (s.farm < FARM_MAX && s.food >= foodCap(s.farm) * 0.9) { battle.upgradeFarm(side); return; }
        /* pick a goal among ready slots, then save for it */
        if (goal < 0 || battle.t > goalUntil || s.slots[goal].ready > 0) {
          var ready = [];
          for (var j = 0; j < s.slots.length; j++) if (s.slots[j].ready <= 0) ready.push(j);
          if (!ready.length) { goal = -1; return; }
          goal = ready[Math.floor(r() * ready.length)];
          var need = Math.max(0, s.slots[goal].def.cost - s.food) / (farmRate(s.farm) * s.foodMul);
          goalUntil = battle.t + need + 6;
        }
        if (battle.canDeploy(side, goal)) { battle.deploy(side, goal); goal = -1; return; }
        /* while saving, a soldier may still go out if there is spare food */
        for (var k = 0; k < s.slots.length; k++) {
          var sl = s.slots[k];
          if (k !== goal && sl.def.tier === 'soldier' && battle.canDeploy(side, k) &&
              s.food - sl.def.cost >= 0 && r() < 0.25) { battle.deploy(side, k); return; }
        }
      }
    };
  }

  return {
    VERSION: '1.1.0',
    Battle: Battle,
    rng: rng,
    bonusNation: bonusNation,
    soldierNation: soldierNation,
    farmRate: farmRate, farmCost: farmCost, foodCap: foodCap, starsFor: starsFor,
    FIELD_W: FIELD_W, LEFT_FRONT: LEFT_FRONT, RIGHT_FRONT: RIGHT_FRONT, CASTLE_W: CASTLE_W,
    ROUND_S: ROUND_S, CANNON_S: CANNON_S, FARM_MAX: FARM_MAX, CASTLE_HP: CASTLE_HP
  };
});
