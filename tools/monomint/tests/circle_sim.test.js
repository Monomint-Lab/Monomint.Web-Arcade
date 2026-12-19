// node --test tools/monomint/tests/circle_sim.test.js
// 10 완벽한 원 그리기: runs apps/10-perfect-circle/game.js against a tiny fake
// DOM and checks the scoring and fail rules the guide promises, without a
// browser. Rendering calls go to a no-op canvas.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '10-perfect-circle');
const SRC = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const DICT = (() => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8'), box);
  return box.window.MM_I18N;
})();

function fakeEl(id) {
  const classes = new Set();
  return {
    id, textContent: '', hidden: false, disabled: false, style: { setProperty() {} },
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, on) => { if (on === undefined) on = !classes.has(c); if (on) classes.add(c); else classes.delete(c); return on; },
      contains: (c) => classes.has(c),
    },
    setAttribute() {}, addEventListener() {}, appendChild() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 400 }),
    getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }),
  };
}

function boot(opts) {
  opts = opts || {};
  const els = {};
  const store = opts.store || {};
  const win = {
    devicePixelRatio: 1, addEventListener() {},
    location: { origin: 'https://x', pathname: '/apps/10-perfect-circle/', search: opts.search || '' },
    MM_I18N: DICT,
  };
  const ctx = {
    window: win,
    document: {
      getElementById: (id) => (els[id] = els[id] || fakeEl(id)),
      // 1219-52: v1.2.0 reads the .app wrapper once at boot (document.querySelector).
      querySelector: (sel) => (els[sel] = els[sel] || fakeEl(sel)),
      createElement: () => fakeEl('x'), body: { appendChild() {}, removeChild() {} },
    },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    navigator: {}, performance: { now: () => 0 },
    requestAnimationFrame: () => 1,
    setTimeout: () => 1, clearTimeout() {},
    Date, Math, JSON, parseInt, Number, isNaN, String,
  };
  vm.runInNewContext(SRC, ctx);
  const C = win.__circle;
  assert.strictEqual(C.state, 'idle');
  C.ready();
  return { C, store, els };
}

test('a clean machine circle scores at least 99.5% and closes at 360°', () => {
  const { C } = boot();
  const r = C.circle({ r: 300 });
  assert.strictEqual(r.state, 'over');
  assert.strictEqual(r.reason, 'done');
  assert.ok(r.score >= 99.5, 'score ' + r.score);
  assert.strictEqual(C.turn, 360);
  assert.ok(Math.abs(C.radius - 300) <= 2);
});

test('either direction and any start angle score the same', () => {
  const a = boot().C.circle({ r: 260, dir: 1 }).score;
  const b = boot().C.circle({ r: 260, dir: -1, a0: 2.1 }).score;
  assert.ok(Math.abs(a - b) < 0.2, a + ' vs ' + b);
});

test('rounder beats rougher: ellipses and noise lose points in order', () => {
  const e105 = boot().C.circle({ r: 300, sx: 1.05 }).score;
  const e120 = boot().C.circle({ r: 300, sx: 1.2 }).score;
  const n03 = boot().C.circle({ r: 300, noise: 0.03 }).score;
  const n10 = boot().C.circle({ r: 300, noise: 0.10 }).score;
  assert.ok(e105 > e120, e105 + ' > ' + e120);
  assert.ok(e105 > 90 && e105 < 99, 'ellipse 1.05 ' + e105);
  assert.ok(e120 > 60 && e120 < 85, 'ellipse 1.2 ' + e120);
  assert.ok(n03 > n10, n03 + ' > ' + n10);
});

test('a circle drawn off-centre is judged around the dot, not its own centre', () => {
  const centred = boot().C.circle({ r: 300 }).score;
  const off = boot().C.circle({ r: 300, cx: 560 }).score;
  assert.ok(off < centred - 5, off + ' vs ' + centred);
});

test('the fail rules: close, short, back, slow (no size rule since v1.1.0)', () => {
  // 1219-52: v1.1.0 shrank the dot zone from 70 to 30 and dropped the
  // 'too small' rule, so only a line through the dot fails as 'close'.
  let C = boot().C;
  assert.strictEqual(C.circle({ r: 20 }).reason, 'close');

  C = boot().C;
  assert.strictEqual(C.circle({ r: 300, turns: 0.6 }).reason, 'short');

  C = boot().C;
  const fwd = C.points3({ r: 300, turns: 0.5, n: 60 });
  const back = C.points3({ r: 300, turns: 0.3, n: 40, dir: -1, a0: Math.PI }).map((p) => [p[0], p[1], 400 + p[2]]);
  assert.strictEqual(C.stroke(fwd.concat(back)), 'over');
  assert.strictEqual(C.reason, 'back');

  C = boot().C;
  assert.strictEqual(C.circle({ r: 300, ms: 12000 }).reason, 'slow');

  // small and very small circles are scored, not failed
  C = boot().C;
  assert.strictEqual(C.circle({ r: 110 }).reason, 'done');
  C = boot().C;
  assert.strictEqual(C.circle({ r: 40 }).reason, 'done');
});

test('a quick tap is not a try and does not count', () => {
  const { C } = boot();
  C.stroke([[200, 200, 0], [205, 203, 10]]);
  assert.strictEqual(C.state, 'ready');
  assert.strictEqual(C.plays, 0);
});

test('a finished try counts, keeps the best and the 90%+ count', () => {
  const { C, store } = boot();
  C.circle({ r: 300, sx: 1.2 });
  const low = C.score;
  assert.strictEqual(C.plays, 1);
  assert.strictEqual(C.best, low);
  assert.strictEqual(C.n90, 0);
  C.ready();
  C.circle({ r: 300 });
  assert.strictEqual(C.plays, 2);
  assert.strictEqual(C.newBest, true);
  assert.strictEqual(C.n90, 1);
  const rec = JSON.parse(store['monomint.circle.v1']);
  assert.strictEqual(rec.best, Math.round(C.best * 10));
  assert.strictEqual(rec.plays, 2);
  // a failed try changes neither plays nor best
  C.ready();
  C.circle({ r: 20 });
  assert.strictEqual(C.plays, 2);
  // and it all comes back on the next visit
  const again = boot({ store }).C;
  assert.strictEqual(again.best, C.best);
  assert.strictEqual(again.plays, 2);
});

test('?vs= reads a friend\'s score and ignores junk', () => {
  assert.strictEqual(boot({ search: '?vs=942' }).C.vs, 94.2);
  assert.strictEqual(boot({ search: '?vs=abc' }).C.vs, 0);
  assert.strictEqual(boot({ search: '?vs=5000' }).C.vs, 0);
  assert.strictEqual(boot({ search: '' }).C.vs, 0);
});

test('the score never runs past 100 or below 0', () => {
  for (const o of [{ r: 300 }, { r: 480 }, { r: 300, sx: 1.9 }, { r: 300, noise: 0.5 }]) {
    const s = boot().C.circle(o).score;
    if (s !== null) assert.ok(s >= 0 && s <= 100, JSON.stringify(o) + ' ' + s);
  }
});

test('KO and EN dictionaries have the same keys', () => {
  assert.deepStrictEqual(Object.keys(DICT.ko).sort(), Object.keys(DICT.en).sort());
});
