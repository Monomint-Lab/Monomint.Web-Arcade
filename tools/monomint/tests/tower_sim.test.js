// node --test tools/monomint/tests/tower_sim.test.js
// 13 퍼펙트 타워: runs apps/13-perfect-tower/game.js against a tiny fake DOM and
// canvas and checks the rules the guide promises (a drop within 6 units is a
// PERFECT that keeps the width, an overhang is sliced off, three perfects in a
// row widen the slab, no overlap ends the round, the slab speeds up with
// height, save, ?vs), without a browser.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '13-perfect-tower');
const SRC = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const DICT = (() => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8'), box);
  return box.window.MM_I18N;
})();

function fakeCtx() {
  const noop = () => {};
  return new Proxy({}, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'createLinearGradient') return () => ({ addColorStop: noop });
      return noop;
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
}

function fakeEl(id) {
  const classes = new Set();
  const listeners = {};
  const attrs = {};
  const ctx2d = fakeCtx();
  return {
    id, textContent: '', hidden: false, disabled: false, value: '', className: '', offsetWidth: 1,
    width: 300, height: 400,
    style: { setProperty() {} }, attrs, parentNode: null,
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, on) => { if (on === undefined) on = !classes.has(c); if (on) classes.add(c); else classes.delete(c); return on; },
      contains: (c) => classes.has(c),
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire: (ev, e) => (listeners[ev] || []).forEach((fn) => fn(e || { preventDefault() {} })),
    getContext: () => ctx2d,
    getBoundingClientRect: () => ({ width: 360, height: 480 }),
    appendChild() {}, focus() {}, blur() {}, select() {}, scrollIntoView() {},
  };
}

function boot(opts) {
  opts = opts || {};
  const els = {};
  const store = opts.store || {};
  const docListeners = {};
  const win = {
    addEventListener() {},
    location: { origin: 'https://x', pathname: '/apps/13-perfect-tower/', search: opts.search || '' },
    MM_I18N: DICT,
    devicePixelRatio: 2,
  };
  let clock = 1000;
  win.performance = { now: () => clock };
  const doc = {
    getElementById: (id) => (els[id] = els[id] || fakeEl(id)),
    createElement: () => fakeEl('x'), body: { appendChild() {}, removeChild() {} },
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    hidden: false,
  };
  const ctx = {
    window: win, document: doc,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    navigator: {}, performance: { now: () => clock },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout: () => 1, clearTimeout() {},
    Date, Math, JSON, parseInt, Number, isNaN, String,
  };
  vm.runInNewContext(SRC, ctx);
  const T = win.__tower;
  assert.strictEqual(T.state, 'idle');
  const key = (k) => (docListeners.keydown || []).forEach((fn) => fn({ key: k, code: k === ' ' ? 'Space' : k, preventDefault() {} }));
  return { T, store, els, key, advance: (ms) => { clock += ms; } };
}

test('start builds a base and a full-width slab', () => {
  const { T, els } = boot();
  T.setSeed(7);
  assert.strictEqual(T.start(), 'play');
  assert.strictEqual(T.floors, 0);
  assert.strictEqual(T.width, T.BASE_W);
  assert.ok(els.ovStart.classList.contains('hidden'));
  assert.strictEqual(els.resultPanel.hidden, true);
});

test('a drop within 6 units is a PERFECT and keeps the width', () => {
  const { T } = boot();
  T.start();
  assert.strictEqual(T.PERFECT_TOL, 6);
  const x0 = T.topX;
  assert.strictEqual(T.dropAt(5.5), 'perfect');
  assert.strictEqual(T.floors, 1);
  assert.strictEqual(T.topW, T.BASE_W);
  assert.strictEqual(T.topX, x0, 'a perfect snaps into line');
  assert.strictEqual(T.perfects, 1);
  assert.strictEqual(T.combo, 1);
  assert.strictEqual(T.dropAt(-6), 'perfect');
  assert.strictEqual(T.combo, 2);
  assert.strictEqual(T.dropAt(6.5), 'cut', 'just past the window is a cut');
  assert.strictEqual(T.topW, T.BASE_W - 6.5);
});

test('an overhang is sliced off on its own side', () => {
  const { T } = boot();
  T.start();
  const x0 = T.topX;
  assert.strictEqual(T.dropAt(30), 'cut');
  assert.strictEqual(T.topW, T.BASE_W - 30);
  assert.strictEqual(T.topX, x0 + 30);
  assert.strictEqual(T.debris, 1, 'the cut piece falls');
  assert.strictEqual(T.combo, 0);
  const x1 = T.topX;
  assert.strictEqual(T.dropAt(-20), 'cut');
  assert.strictEqual(T.topW, T.BASE_W - 50);
  assert.strictEqual(T.topX, x1);
  assert.strictEqual(T.width, T.BASE_W - 50, 'the next slab has the new width');
});

test('three perfects in a row widen a narrowed slab, up to the base width', () => {
  const { T } = boot();
  T.start();
  T.dropAt(40);
  const w = T.topW;
  T.perfect(); T.perfect();
  assert.strictEqual(T.topW, w);
  T.perfect();
  assert.strictEqual(T.topW, w + 10);
  T.perfect(); T.perfect(); T.perfect();
  assert.strictEqual(T.topW, w + 20);
  for (let i = 0; i < 30; i++) T.perfect();
  assert.strictEqual(T.topW, T.BASE_W, 'never wider than the first slab');
  assert.strictEqual(T.bestCombo, 36);
});

test('a slab with nothing under it ends the round and saves', () => {
  const { T, els, store } = boot();
  T.start();
  T.perfect(); T.dropAt(10); T.perfect();
  assert.strictEqual(T.dropAt(T.topW + 5), 'miss');
  assert.strictEqual(T.state, 'over');
  assert.strictEqual(T.score, 3);
  assert.strictEqual(els.resultPanel.hidden, false);
  assert.strictEqual(els.resultScore.textContent, '3층');
  assert.ok(els.resultStats.textContent.indexOf('PERFECT 2번') === 0);
  const saved = JSON.parse(store['monomint.tower.v1']);
  assert.deepStrictEqual({ ...saved }, { best: 3, plays: 1, perfects: 2, muted: false });
  assert.strictEqual(T.dropAt(0), 'ignored', 'no drops after the end');
  assert.strictEqual(T.newBest, true);
});

test('the slab slides, bounces past the edges and speeds up with height', () => {
  const { T } = boot();
  T.start();
  const a = T.moverX;
  T.tick(100);
  assert.ok(Math.abs(T.moverX - a - T.speed * 0.1) < 0.01, 'moves at its speed');
  assert.ok(T.speed >= 135 && T.speed < 145, 'about 139 units/s near the ground');
  T.tick(10000);
  assert.ok(T.moverX >= -40 - 1e-6 && T.moverX <= 300 + 40 - T.width + 1e-6, 'stays inside the overshoot');
  assert.ok(T.speedFor(1) < T.speedFor(20));
  assert.strictEqual(T.speedFor(1000), 330, 'capped');
  assert.strictEqual(T.speedFor(48), 327, 'still climbing on floor 48');
  assert.strictEqual(T.speedFor(49), 330, 'top speed from floor 49');
  assert.strictEqual(T.speedFor(20), 215, 'matches the guide table');
});

test('a tap anywhere on the stage drops, buttons inside it do not', () => {
  const { T, els, advance } = boot();
  T.start();
  const down = (target) => els.stage.fire('pointerdown', { target, preventDefault() {} });
  down({ tagName: 'BUTTON', parentNode: els.stage });
  assert.strictEqual(T.floors, 0, 'a button inside the stage keeps its own job');
  assert.strictEqual(T.state, 'play');
  advance(200);
  down({ tagName: 'SPAN', parentNode: { tagName: 'DIV', parentNode: els.stage } });
  assert.ok(T.floors === 1 || T.state === 'over', 'a press on the score still drops');
});

test('the slab alternates the side it comes from', () => {
  const { T } = boot();
  T.start();
  const first = T.moverX;
  T.perfect();
  const second = T.moverX;
  assert.ok(first < 0, 'floor 1 starts on the left');
  assert.ok(second > 300 - T.width, 'floor 2 starts on the right');
});

test('a second drop in the same instant is ignored, Space drops', () => {
  const { T, key, advance } = boot();
  T.start();
  key(' ');
  const after = T.floors + (T.state === 'over' ? 1 : 0);
  assert.strictEqual(after, 1, 'space dropped once (cut or perfect or miss)');
  if (T.state === 'play') {
    key(' ');
    assert.strictEqual(T.floors, 1, 'guard swallows a double tap');
    advance(200);
    key('Enter');
    assert.ok(T.floors === 2 || T.state === 'over');
  }
});

test('the camera climbs with the tower', () => {
  const { T } = boot();
  T.start();
  for (let i = 0; i < 20; i++) T.perfect();
  assert.ok(T.camTarget > 0);
  T.tick(3000);
  assert.ok(Math.abs(T.cam - T.camTarget) < 1);
});

test('best survives, plays and perfects add up, ?vs dare', () => {
  const store = { 'monomint.tower.v1': JSON.stringify({ best: 40, plays: 5, perfects: 12, muted: true }) };
  const { T, els } = boot({ store, search: '?vs=25' });
  assert.strictEqual(T.vs, 25);
  assert.strictEqual(els.vsBanner.hidden, false);
  assert.strictEqual(els.bestVal.textContent, '40');
  T.start();
  T.perfect();
  T.dropAt(999);
  const saved = JSON.parse(store['monomint.tower.v1']);
  assert.deepStrictEqual({ ...saved }, { best: 40, plays: 6, perfects: 13, muted: true });
  assert.ok(els.resultVs.textContent.indexOf('24층') > 0);
});

test('a broken record falls back to zero', () => {
  const store = { 'monomint.tower.v1': '{nope' };
  const { T } = boot({ store });
  assert.strictEqual(T.best, 0);
  assert.strictEqual(T.plays, 0);
});

test('KO and EN dictionaries have the same keys', () => {
  assert.deepStrictEqual(Object.keys(DICT.ko).sort(), Object.keys(DICT.en).sort());
});
