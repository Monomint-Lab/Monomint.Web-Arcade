/* MonoMint · 밀당 (Pushover) — rules engine
   No DOM here: the page and the node test
   (tools/monomint/tests/pushover_engine.test.js) load this same file.
   The rules must stay equal to tools/verify_packs.py (m_* daily, b_* base).

   Two modes:
   - daily 5x5 : one hit on an ally loses, enemies never move, goal clear|survive
   - base  6x6 : allies have 2 hp, survive 5 turns, melee enemies step closer and
                 every enemy re-aims after attacking; one skill is drawn per turn

   turn() never changes the state it is given, so keeping the previous state is
   all that undo needs. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PushoverEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DIRS = ['N', 'E', 'S', 'W'];
  var DV = { N: [-1, 0], S: [1, 0], W: [0, -1], E: [0, 1] };
  var REACH = { melee: 1, line: 4 };
  var POOL = { 1: ['shove', 'guard'], 2: ['shove', 'guard', 'turn'] };
  var WAIT = { u: '-', a: 'wait' };

  function isAlly(id) { return id.charAt(0) === 'a'; }

  function create(puzzle) {
    var mode = puzzle.size === 6 ? 'base' : 'daily';
    var units = {};
    var order = [];
    puzzle.units.forEach(function (u) {
      order.push(u.id);
      units[u.id] = {
        r: u.r, c: u.c,
        hp: u.hp || 1,
        atk: u.atk ? { type: u.atk.type, dir: u.atk.dir } : null
      };
    });
    return {
      id: puzzle.id, mode: mode, size: puzzle.size, board: puzzle.board,
      goal: puzzle.goal, turns: puzzle.turns, turn: 0,
      allies: order.filter(isAlly).length,
      order: order, units: units, guard: {}
    };
  }

  function clone(s) {
    var t = {}, k;
    for (k in s) t[k] = s[k];
    t.units = {};
    t.guard = {};
    for (k in s.guard) t.guard[k] = true;
    for (k in s.units) {
      var u = s.units[k];
      t.units[k] = { r: u.r, c: u.c, hp: u.hp, atk: u.atk ? { type: u.atk.type, dir: u.atk.dir } : null };
    }
    return t;
  }

  function ids(s, ally) {
    return s.order.filter(function (id) { return s.units[id] && isAlly(id) === ally; });
  }

  function inBoard(s, r, c) { return r >= 0 && r < s.size && c >= 0 && c < s.size; }
  function cell(s, r, c) { return s.board[r].charAt(c); }

  function unitAt(s, r, c) {
    for (var i = 0; i < s.order.length; i++) {
      var u = s.units[s.order[i]];
      if (u && u.r === r && u.c === c) return s.order[i];
    }
    return null;
  }

  /* first unit in a straight line, rocks block the view */
  function scan(s, r, c, d, max) {
    for (var i = 1; i <= max; i++) {
      var rr = r + DV[d][0] * i, cc = c + DV[d][1] * i;
      if (!inBoard(s, rr, cc) || cell(s, rr, cc) === 'X') return null;
      var id = unitAt(s, rr, cc);
      if (id) return { id: id, dist: i };
    }
    return null;
  }

  function damage(s, id) {
    if (isAlly(id) && s.guard[id]) { delete s.guard[id]; return; }
    s.units[id].hp -= 1;
    if (s.units[id].hp <= 0) delete s.units[id];
  }

  function push(s, id, d, steps) {
    for (var i = 0; i < steps; i++) {
      var u = s.units[id];
      if (!u) return;
      var r = u.r + DV[d][0], c = u.c + DV[d][1];
      if (!inBoard(s, r, c) || cell(s, r, c) === 'X') { damage(s, id); return; }
      var other = unitAt(s, r, c);
      if (other) { damage(s, id); damage(s, other); return; }
      if (cell(s, r, c) === 'O') { delete s.units[id]; return; }
      u.r = r; u.c = c;
    }
  }

  /* every legal action. skill: 'shove' | 'guard' | 'turn' | undefined (base only) */
  function actions(s, skill) {
    var out = [];
    ids(s, true).slice().sort().forEach(function (a) {
      var me = s.units[a];
      DIRS.forEach(function (d) {
        var h = scan(s, me.r, me.c, d, 1);
        if (h) out.push({ u: a, a: 'push', t: h.id, d: d });
        if (h && skill === 'shove') out.push({ u: a, a: 'shove', t: h.id, d: d });
        h = scan(s, me.r, me.c, d, 4);
        if (h && h.dist >= 2) out.push({ u: a, a: 'pull', t: h.id, d: d });
        h = scan(s, me.r, me.c, d, 3);
        if (h) out.push({ u: a, a: 'swap', t: h.id, d: d });
        if (skill === 'turn' && h && !isAlly(h.id)) {
          DIRS.forEach(function (nd) {
            /* d = new attack direction of the target */
            if (nd !== s.units[h.id].atk.dir) out.push({ u: a, a: 'turn', t: h.id, d: nd });
          });
        }
      });
      if (skill === 'guard') out.push({ u: a, a: 'guard', t: a });
    });
    out.push({ u: '-', a: 'wait' });
    return out;
  }

  function same(x, y) { return x.u === y.u && x.a === y.a && x.t === y.t && x.d === y.d; }

  /* the player's action only (this is also the dashed preview) */
  function apply(s, act) {
    var n = clone(s);
    if (act.a === 'wait') return n;
    if (act.a === 'guard') { n.guard[act.u] = true; return n; }
    if (act.a === 'turn') { n.units[act.t].atk.dir = act.d; return n; }
    if (act.a === 'push') { push(n, act.t, act.d, 1); return n; }
    if (act.a === 'shove') { push(n, act.t, act.d, 2); return n; }
    var target = n.units[act.t];
    if (act.a === 'pull') {
      var r = target.r - DV[act.d][0], c = target.c - DV[act.d][1];
      if (cell(n, r, c) === 'O') delete n.units[act.t];
      else { target.r = r; target.c = c; }
    } else { /* swap */
      var me = n.units[act.u];
      var mr = me.r, mc = me.c;
      me.r = target.r; me.c = target.c;
      target.r = mr; target.c = mc;
    }
    return n;
  }

  /* what apply() does to each unit, for the dashed preview and the animation:
     [{ id, from, to, fell, hurt, dead }] — only units that something happens to */
  function changes(s, act) {
    var n = apply(s, act), out = [];
    s.order.forEach(function (id) {
      var b = s.units[id], a = n.units[id];
      if (!b) return;
      var to = a ? [a.r, a.c] : [b.r, b.c], fell = false;
      if (!a && act.t === id) {
        var back = act.a === 'pull', steps = act.a === 'shove' ? 2 : 1;
        for (var i = 1; i <= steps; i++) {
          var r = b.r + DV[act.d][0] * (back ? -i : i), c = b.c + DV[act.d][1] * (back ? -i : i);
          if (!inBoard(s, r, c) || cell(s, r, c) === 'X' || unitAt(s, r, c)) break;
          to = [r, c];
          if (cell(s, r, c) === 'O') { fell = true; break; }
        }
      }
      var hurt = a ? a.hp < b.hp : !fell;
      if (hurt || fell || to[0] !== b.r || to[1] !== b.c) {
        out.push({ id: id, from: [b.r, b.c], to: to, fell: fell, hurt: hurt, dead: !a });
      }
    });
    return out;
  }

  /* cells an enemy is about to hit, and the unit it would hit (or null) */
  function telegraph(s, id) {
    var e = s.units[id], cells = [], hit = null;
    for (var i = 1; i <= REACH[e.atk.type]; i++) {
      var r = e.r + DV[e.atk.dir][0] * i, c = e.c + DV[e.atk.dir][1] * i;
      if (!inBoard(s, r, c) || cell(s, r, c) === 'X') break;
      cells.push([r, c]);
      hit = unitAt(s, r, c);
      if (hit) break;
    }
    return { cells: cells, hit: hit };
  }

  function dist(a, b) { return Math.abs(a.r - b.r) + Math.abs(a.c - b.c); }

  function nearestAlly(s, e) {
    var best = null;
    ids(s, true).forEach(function (id) {
      if (!best || dist(s.units[id], e) < dist(best, e)) best = s.units[id];
    });
    return best;
  }

  function face(s, id) {
    var e = s.units[id], t = nearestAlly(s, e);
    if (!t) return;
    var dr = t.r - e.r, dc = t.c - e.c;
    e.atk.dir = Math.abs(dr) >= Math.abs(dc) ? (dr > 0 ? 'S' : 'N') : (dc > 0 ? 'E' : 'W');
  }

  function stepCloser(s, id) {
    var e = s.units[id], t = nearestAlly(s, e);
    if (!t) return;
    var best = null;
    DIRS.forEach(function (d) {
      var r = e.r + DV[d][0], c = e.c + DV[d][1];
      if (!inBoard(s, r, c) || cell(s, r, c) !== '.' || unitAt(s, r, c)) return;
      var v = dist(t, { r: r, c: c });
      if (v >= 1 && (!best || v < best.v)) best = { v: v, r: r, c: c };
    });
    if (best && best.v < dist(t, e)) { e.r = best.r; e.c = best.c; }
  }

  function enemyPhase(s) {
    var n = clone(s);
    ids(n, false).slice().sort().forEach(function (id) {
      if (!n.units[id]) return;
      var t = telegraph(n, id);
      if (t.hit) damage(n, t.hit);
    });
    if (n.mode === 'base') {
      ids(n, false).slice().sort().forEach(function (id) {
        if (!n.units[id]) return;
        if (n.units[id].atk.type === 'melee') stepCloser(n, id);
        face(n, id);
      });
    }
    n.guard = {};
    return n;
  }

  function lost(s) {
    var left = ids(s, true).length;
    return s.mode === 'daily' ? left < s.allies : left === 0;
  }

  function cleared(s) { return ids(s, false).length === 0; }

  /* one full turn: action, then enemies. result: 'win' | 'lose' | null */
  function turn(s, act) {
    var n = apply(s, act);
    n.turn = s.turn + 1;
    if (lost(n)) return { state: n, result: 'lose' };
    var goalMetByClearing = n.goal === 'clear' || n.mode === 'base';
    if (goalMetByClearing && cleared(n)) return { state: n, result: 'win' };
    n = enemyPhase(n);
    if (lost(n)) return { state: n, result: 'lose' };
    if (goalMetByClearing && cleared(n)) return { state: n, result: 'win' };
    /* last turn: surviving wins, a clear goal with enemies left loses */
    if (n.turn >= n.turns) return { state: n, result: n.goal === 'survive' ? 'win' : 'lose' };
    return { state: n, result: null };
  }

  /* daily hint: shortest winning line from here, or null. Never used on 6x6. */
  function solve(s) {
    var best = null;
    if (s.turn >= s.turns) return null;
    var list = actions(s);
    for (var i = 0; i < list.length; i++) {
      var out = turn(s, list[i]), line = null;
      if (out.result === 'win') line = [list[i]];
      else if (!out.result) {
        var rest = solve(out.state);
        if (rest) line = [list[i]].concat(rest);
      }
      if (line && (!best || line.length < best.length)) best = line;
      if (best && best.length === 1) break;
    }
    return best;
  }

  /* skill draw: fixed by board id + turn, so undo/revive cannot fish for one */
  function hash(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    /* final mix so neighbouring turns do not alternate */
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function skillFor(s, pool) {
    var list = pool || POOL[s.allies];
    return list[hash(s.id + ':' + (s.turn + 1)) % list.length];
  }

  function rerollSkill(s, current, pool) {
    var list = (pool || POOL[s.allies]).filter(function (k) { return k !== current; });
    if (!list.length) return current;
    return list[hash(s.id + ':' + (s.turn + 1) + ':r') % list.length];
  }

  return {
    DIRS: DIRS, DV: DV, POOL: POOL, WAIT: WAIT,
    create: create, clone: clone, isAlly: isAlly, ids: ids, unitAt: unitAt, scan: scan,
    actions: actions, same: same, apply: apply, changes: changes, telegraph: telegraph,
    enemyPhase: enemyPhase, turn: turn, lost: lost, cleared: cleared,
    solve: solve, skillFor: skillFor, rerollSkill: rerollSkill
  };
});
