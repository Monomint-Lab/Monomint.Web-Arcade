/* 밀당 규칙 엔진 — node --test tools/monomint/tests/*.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const app = path.join(__dirname, '../../../apps/20-pushover');
const E = require(path.join(app, 'engine.js'));
const daily = require(path.join(app, 'puzzles.json'));
const base = require(path.join(app, 'boards.json'));

function play(puzzle, line) {
  let s = E.create(puzzle), result = null;
  for (const act of line) {
    assert.ok(E.actions(s).some(a => E.same(a, act)), puzzle.id + ' illegal ' + JSON.stringify(act));
    const before = JSON.stringify(s);
    const out = E.turn(s, act);
    assert.strictEqual(JSON.stringify(s), before, puzzle.id + ' turn() changed its input');
    s = out.state; result = out.result;
    if (result) break;
  }
  return result;
}

test('daily: every solution and hint path wins', () => {
  assert.strictEqual(daily.puzzles.length, 100);
  for (const p of daily.puzzles) {
    assert.strictEqual(play(p, p.solution), 'win', p.id + ' solution');
    assert.strictEqual(play(p, p.hintPath), 'win', p.id + ' hintPath');
  }
});

test('daily: solver finds a win, waiting alone never does', () => {
  for (const p of daily.puzzles) {
    const line = E.solve(E.create(p));
    assert.ok(line, p.id + ' unsolved');
    if (p.goal === 'clear') assert.strictEqual(line.length, p.par, p.id + ' par');
    assert.strictEqual(play(p, line), 'win', p.id);
    assert.notStrictEqual(play(p, Array(p.turns).fill(E.WAIT)), 'win', p.id + ' wait wins');
  }
});

/* same bot as verify_packs.py b_greedy */
function greedy(s) {
  let best = null;
  for (const act of E.actions(s)) {
    const n = E.enemyPhase(E.apply(s, act));
    let v = -1e9;
    if (E.ids(n, true).length) {
      const hp = ally => E.ids(n, ally).reduce((t, id) => t + n.units[id].hp, 0);
      const threats = E.ids(n, false).filter(id => {
        const hit = E.telegraph(n, id).hit;
        return hit && E.isAlly(hit);
      }).length;
      v = hp(true) * 100 - hp(false) * 10 - threats * 60;
    }
    if (!best || v > best.v) best = { v, act };
  }
  return best.act;
}

test('base: the core-actions bot survives all 60 boards', () => {
  assert.strictEqual(base.boards.length, 60);
  for (const p of base.boards) {
    let s = E.create(p), result = null;
    while (!result) ({ state: s, result } = E.turn(s, greedy(s)));
    assert.strictEqual(result, 'win', p.id);
  }
});

const toy = units => E.create({
  id: 'toy', size: 6, turns: 5, goal: 'survive',
  board: ['......', '......', '......', '...O..', '......', '......'], units
});
const ally = (r, c) => ({ id: 'a0', r, c, hp: 2 });
const foe = (r, c, dir) => ({ id: 'e0', r, c, hp: 2, atk: { type: 'line', dir } });

test('guard blocks one attack but not a fall', () => {
  const s = toy([ally(0, 0), foe(0, 3, 'W')]);
  assert.strictEqual(E.turn(s, { u: 'a0', a: 'guard', t: 'a0' }).state.units.a0.hp, 2);
  assert.strictEqual(E.turn(s, E.WAIT).state.units.a0.hp, 1);
  const hole = toy([ally(3, 1), { id: 'a1', r: 3, c: 2, hp: 2 }, foe(0, 0, 'E')]);
  hole.guard.a1 = true;
  assert.strictEqual(E.apply(hole, { u: 'a0', a: 'push', t: 'a1', d: 'E' }).units.a1, undefined);
});

test('shove moves two cells and stops on a hole', () => {
  const s = toy([ally(3, 0), foe(3, 1, 'N')]);
  assert.strictEqual(E.apply(s, { u: 'a0', a: 'shove', t: 'e0', d: 'E' }).units.e0, undefined);
  assert.strictEqual(E.apply(s, { u: 'a0', a: 'push', t: 'e0', d: 'E' }).units.e0.c, 2);
});

test('turn skill changes only this attack direction', () => {
  const s = toy([ally(0, 0), foe(0, 3, 'W')]);
  const act = E.actions(s, 'turn').find(a => a.a === 'turn' && a.d === 'S');
  assert.ok(act);
  assert.ok(!E.actions(s, 'turn').some(a => a.a === 'turn' && a.d === 'W'));
  const out = E.turn(s, act).state;
  assert.strictEqual(out.units.a0.hp, 2);
  assert.strictEqual(out.units.e0.atk.dir, 'W');
});

test('skill draw is fixed per board and turn, reroll gives a different one', () => {
  const s = E.create(base.boards[0]);
  assert.strictEqual(E.skillFor(s), E.skillFor(E.clone(s)));
  assert.notStrictEqual(E.rerollSkill(s, E.skillFor(s)), E.skillFor(s));
  assert.ok(!E.POOL[1].includes('turn'));
});

test('clear goal: running out of turns with enemies left is a loss', () => {
  let seen = 0;
  for (const p of daily.puzzles.filter(x => x.goal === 'clear')) {
    let s = E.create(p), out;
    for (let i = 0; i < p.turns; i++) { out = E.turn(s, E.WAIT); s = out.state; if (out.result) break; }
    assert.strictEqual(out.result, 'lose', p.id);
    if (!E.lost(s)) seen++;
  }
  assert.ok(seen > 0, 'no puzzle reached the out-of-turns case');
});

test('changes(): the dashed preview matches apply() on every legal action', () => {
  let n = 0, falls = 0;
  for (const p of daily.puzzles.concat(base.boards)) {
    const s = E.create(p);
    for (const skill of p.size === 6 ? ['shove', 'guard', 'turn'] : [undefined]) {
      for (const act of E.actions(s, skill)) {
        const after = E.apply(s, act), ch = {};
        E.changes(s, act).forEach(m => { ch[m.id] = m; });
        for (const id of s.order) {
          const b = s.units[id], a = after.units[id], m = ch[id];
          if (!a) {
            assert.ok(m && m.dead, id);
            assert.notStrictEqual(m.fell, m.hurt);
            assert.strictEqual(m.fell, p.board[m.to[0]].charAt(m.to[1]) === 'O', p.id + JSON.stringify(act));
            if (m.fell) falls++;
          } else if (a.r !== b.r || a.c !== b.c || a.hp !== b.hp) {
            assert.deepStrictEqual([m.to, m.hurt, m.dead], [[a.r, a.c], a.hp < b.hp, false]);
          } else assert.ok(!m, p.id + ' ' + id);
          n++;
        }
      }
    }
  }
  assert.ok(n > 1000 && falls > 10);
});
