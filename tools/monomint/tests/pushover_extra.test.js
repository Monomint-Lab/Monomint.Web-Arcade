/* 밀당 v1.10.0 손맛·도감·출석·도전장 — node --test tools/monomint/tests/pushover_extra.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const app = path.join(__dirname, '../../../apps/20-pushover');
const E = require(path.join(app, 'engine.js'));
const A = require(path.join(app, 'album.js'));
const Fx = require(path.join(app, 'fx.js'));
const Share = require(path.join(app, 'share.js'));
const daily = require(path.join(app, 'puzzles.json'));
const base = require(path.join(app, 'boards.json'));

test('album: 12 friends and 8 endings with unique ids and KO+EN text', () => {
  assert.strictEqual(A.FRIENDS.length, 12);
  assert.strictEqual(A.ENDINGS.length, 8);
  assert.strictEqual(new Set(A.FRIENDS.concat(A.ENDINGS).map(x => x[0])).size, A.TOTAL);
  for (const f of A.FRIENDS) { for (let i = 2; i <= 7; i++) { assert.ok(f[i], f[0] + ' ' + i); } }
  for (const e of A.ENDINGS) { for (let i = 1; i <= 5; i++) { assert.ok(e[i], e[0] + ' ' + i); } }
});

test('album: analysing turns does not change the state and matches real solutions', () => {
  let sent = 0, pond = 0;
  for (const p of daily.puzzles) {
    let s = E.create(p);
    for (const act of p.solution) {
      const before = JSON.stringify(s), out = E.turn(s, act);
      const x = A.analyze(E, s, act, out, []);
      assert.strictEqual(JSON.stringify(s), before);
      sent += x.sent; pond += x.pond;
      s = out.state;
      if (out.result) break;
    }
  }
  assert.ok(sent > 0 && pond > 0);
});

test('album: every turn friend is reachable on the shipped boards', () => {
  const seen = new Set();
  for (const p of daily.puzzles.concat(base.boards)) {
    const s = E.create(p);
    for (const act of E.actions(s, 'shove')) {
      const walls = E.changes(s, act).filter(m => {
        if (!m.hurt || m.id !== act.t || (act.a !== 'push' && act.a !== 'shove')) return false;
        const r = m.to[0] + E.DV[act.d][0], c = m.to[1] + E.DV[act.d][1];
        return r >= 0 && c >= 0 && r < s.size && c < s.size && s.board[r].charAt(c) === 'X';
      }).map(m => m.id);
      const x = A.analyze(E, s, act, E.turn(s, act), walls);
      A.friendsForTurn(x, A.nextCombo(0, x)).forEach(id => seen.add(id));
    }
  }
  assert.deepStrictEqual([...seen].sort(), ['basic', 'clash', 'combo', 'friendly', 'pond', 'swap', 'wall']);
});

test('album: finish → friends and ending', () => {
  assert.deepStrictEqual(A.forFinish({ mode: 'daily', result: 'win', rank: 'ace', turn: 3, turns: 3, hour: 2 }), { friends: ['last', 'night'], ending: 'ace' });
  assert.deepStrictEqual(A.forFinish({ mode: 'base', result: 'win', rank: 'iron', turn: 5, turns: 5, hour: 12 }), { friends: ['survive'], ending: 'iron' });
  assert.deepStrictEqual(A.forFinish({ mode: 'daily', result: 'lose', cause: 'fall' }), { friends: [], ending: 'fall' });
  assert.deepStrictEqual(A.forFinish({ mode: 'tutorial', result: 'win', rank: '' }), { friends: [], ending: '' });
  assert.deepStrictEqual(A.friendsForStreak(2), []);
  assert.deepStrictEqual(A.friendsForStreak(7), ['streak3', 'streak7']);
});

test('calendar: month grid and week strip', () => {
  const g = A.monthGrid(2026, 12, { '2026-12-25': 1 }, '2026-12-26');
  assert.strictEqual(g.length, 2 + 31);          /* 2026-12-01 is a Tuesday */
  assert.strictEqual(g[2 + 24].done, true);
  assert.strictEqual(g[2 + 25].today, true);
  assert.strictEqual(g[2 + 26].future, true);
  const w = A.week({ '2025-12-31': 1 }, '2026-01-02');
  assert.deepStrictEqual([w[0].key, w[4].done, w[6].today], ['2025-12-27', true, true]);
});

test('fx: moods and combo labels', () => {
  const x = { pond: 0, wall: 0, friendly: 0, clash: 0 };
  assert.strictEqual(Fx.mood(x, 'shove', false), 'push');
  assert.strictEqual(Fx.mood({ ...x, pond: 1 }, 'pull', false), 'pond');
  assert.strictEqual(Fx.mood(x, 'pull', true), 'hurt');
  assert.strictEqual(Fx.mood(x, 'wait', false), '');
  assert.strictEqual(Fx.comboLabel(1, 'ko'), '');
  assert.match(Fx.comboLabel(2, 'en'), /^COMBO ×2 /);
  for (const list of Object.values(Fx.LINES)) { for (const l of list) { assert.ok(l[0] && l[1]); } }
});

test('share: challenge text keeps the link and never names the solution', () => {
  const o = { mode: 'daily', en: false, date: '2026-12-26', turns: 2, par: 3, undos: 0, rank: '되감기 장인', ending: '⏪', streak: 3, found: 5, total: 20, url: 'https://x.test/?d=2026-12-26&t=2' };
  const t = Share.text(o);
  assert.match(t, /💗💗🤍 2\/3턴/);
  assert.match(t, /연속 3일/);
  assert.ok(t.endsWith(o.url));
  assert.doesNotMatch(t, /밀기|당기기|바꾸기/);
  assert.match(Share.text({ ...o, en: true }), /Can you beat me/);
  assert.match(Share.text({ ...o, mode: 'base', board: 4, par: 5 }), /기본 판 4/);
  assert.match(Share.verdict(1, 2, false), /이겼다/);
  assert.match(Share.verdict(2, 2, true), /tie/);
  assert.match(Share.verdict(3, 2, false), /친구가 더 빨랐/);
});
