// node --test tools/monomint/tests/runner_sim.test.js
// 09 민트 러너: runs apps/09-mint-runner/game.js against a tiny fake DOM and
// checks the rules the guide promises (jump arcs, the 4 obstacles, FEVER),
// without a browser. Rendering calls go to a no-op canvas.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'apps', '09-mint-runner', 'game.js'), 'utf8');
const KO = (() => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'apps', '09-mint-runner', 'i18n.js'), 'utf8'), box);
  return box.window.MM_I18N;
})();

function fakeEl(id) {
  const classes = new Set(id === 'ovResult' || id === 'ovCount' || id === 'ovPause' ? ['hidden'] : []);
  return {
    id, textContent: '', hidden: false, disabled: false, style: { setProperty() {} },
    className: '',
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, on) => { if (on === undefined) on = !classes.has(c); if (on) classes.add(c); else classes.delete(c); return on; },
      contains: (c) => classes.has(c),
    },
    setAttribute() {}, addEventListener() {}, querySelector: () => fakeEl('q'),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    get offsetWidth() { return 0; },
    getContext: () => new Proxy({}, {
      get: (t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}),
      set: () => true,
    }),
  };
}

// The game's own startRun is private; the start button's click listener is the
// way in, so the harness records listeners on that one element.
function bootRunning(seed) {
  const listeners = {};
  const els = {};
  const store = {};
  const win = {
    devicePixelRatio: 1, addEventListener() {},
    location: { origin: 'https://x', pathname: '/apps/09-mint-runner/' }, MM_I18N: KO,
  };
  const mk = (id) => {
    const e = fakeEl(id);
    e.addEventListener = (type, fn) => { (listeners[id + ':' + type] = listeners[id + ':' + type] || []).push(fn); };
    return e;
  };
  const ctx = {
    window: win,
    document: {
      getElementById: (id) => (els[id] = els[id] || mk(id)),
      addEventListener() {}, createElement: () => fakeEl('x'), body: { appendChild() {}, removeChild() {} },
    },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    navigator: {}, performance: { now: () => 0 },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout: (fn) => { fn(); return 1; }, clearTimeout() {},
    Date, Math, JSON, parseInt, Number, isNaN, String,
  };
  vm.runInNewContext(SRC, ctx);
  const R = win.__runner;
  if (seed) R.setSeed(seed);
  listeners['startBtn:click'][0]();
  assert.strictEqual(R.state, 'run');
  R.clear();
  return { R, store };
}

test('starts in run on the ground at speed 260', () => {
  const { R } = bootRunning(7);
  assert.strictEqual(R.onGround, true);
  assert.strictEqual(R.speed, 260);
  assert.strictEqual(R.y, R.ground);
});

test('one jump rises ~118 units and lands in about 0.65 s', () => {
  const { R } = bootRunning(7);
  R.jump();
  let top = R.y, t = 0;
  while (t < 2000) { R.tick(1000 / 60); t += 1000 / 60; top = Math.min(top, R.y); if (R.onGround && t > 50) break; }
  assert.ok(R.ground - top > 110 && R.ground - top < 125, 'apex ' + (R.ground - top));
  assert.ok(t > 580 && t < 720, 'airtime ' + t);
});

test('a tap in the air is the double jump, a third tap does nothing', () => {
  const { R } = bootRunning(7);
  R.jump(); R.tick(200);
  assert.strictEqual(R.jumps, 1);
  R.jump(); R.tick(20);
  assert.strictEqual(R.jumps, 2);
  const y = R.y;
  R.tick(150);
  R.jump(); R.tick(20);
  assert.strictEqual(R.jumps, 2);
  assert.ok(R.y > y - 200);
});

function survive(R, ms) {
  R.tick(ms, true);
  return R.state;
}

test('standing still, each obstacle except the bar kills; pits swallow', () => {
  for (const kind of ['spike', 'double', 'pit']) {
    const { R } = bootRunning(3);
    R.spawn(kind, 60);
    assert.strictEqual(survive(R, 1500), 'over', kind);
    assert.strictEqual(R.cause, kind);
  }
  const { R } = bootRunning(3);
  R.spawn('bar', 60);
  assert.strictEqual(survive(R, 1500), 'over', 'bar while standing');
});

test('one jump clears a low spike and a pit', () => {
  for (const kind of ['spike', 'pit']) {
    const { R } = bootRunning(3);
    R.spawn(kind, 60);
    R.tick(60, true);
    R.jump();
    assert.strictEqual(survive(R, 1500), 'run', kind);
  }
});

test('the 2-tier spike cannot be cleared by one jump at any timing', () => {
  for (let lead = 0; lead <= 400; lead += 20) {
    const { R } = bootRunning(3);
    R.spawn('double', 200);
    R.tick(lead, true);
    R.jump();
    assert.strictEqual(survive(R, 1600), 'over', 'single jump at ' + lead + 'ms');
  }
});

test('jump + a second tap near the top clears the 2-tier spike', () => {
  const { R } = bootRunning(3);
  R.spawn('double', 200);
  R.tick(350, true);
  R.jump();
  R.tick(200, true);
  R.jump();
  assert.strictEqual(survive(R, 1500), 'run');
});

test('holding slide passes under the hanging bar', () => {
  const { R } = bootRunning(3);
  R.spawn('bar', 80);
  R.slide(true);
  R.tick(30, true);
  assert.strictEqual(R.sliding, true);
  assert.strictEqual(survive(R, 1200), 'run');
  R.slide(false);
});

test('speed steps +30 every 15 s and stops at 560', () => {
  const { R } = bootRunning(3);
  R.tick(15100);
  assert.strictEqual(R.speed, 290);
  R.tick(200000);
  assert.strictEqual(R.speedLevel, 11);
  assert.strictEqual(R.speed, R.fever ? Math.round(560 * 1.3) : 560);
});

test('the first 10 s spawn only low spikes', () => {
  const { R } = bootRunning(11);
  const seen = new Set();
  for (let i = 0; i < 9; i++) { R.tick(1000); R.obstacles.forEach((o) => seen.add(o.type)); }
  assert.deepStrictEqual([...seen], ['spike']);
});

test('30 coins start a 6 s FEVER: x1.3 speed, coins x2, obstacles break', () => {
  const { R } = bootRunning(3);
  R.spawn('fever', 20);
  R.tick(300);
  assert.strictEqual(R.fever, true);
  assert.strictEqual(R.speed, Math.round(260 * 1.3));
  const before = R.score;
  R.spawn('coins', 10);
  R.tick(300);
  assert.ok(R.score - before >= 100, 'coins worth 20 each in FEVER');
  R.spawn('double', 40);
  assert.strictEqual(survive(R, 800), 'run', 'FEVER breaks the 2-tier spike');
  R.spawn('pit', 30);
  assert.strictEqual(survive(R, 800), 'run', 'FEVER bridges a pit');
  R.tick(6000);
  assert.strictEqual(R.fever, false);
});

test('a crash saves the best score to monomint.runner.v1', () => {
  const { R, store } = bootRunning(3);
  R.tick(3000);
  R.spawn('spike', 40);
  survive(R, 1000);
  assert.strictEqual(R.state, 'over');
  const rec = JSON.parse(store['monomint.runner.v1']);
  assert.ok(rec.best > 0 && rec.best === R.best);
  assert.ok(rec.dist >= 1);
});

test('KO and EN dictionaries have the same keys', () => {
  assert.deepStrictEqual(Object.keys(KO.ko).sort(), Object.keys(KO.en).sort());
});

test('the qa.py RUNNER sequence holds after FEVER and a 30 s fast-forward', () => {
  const { R } = bootRunning(3);
  R.clear();
  R.spawn('fever', 0);
  R.tick(400);
  assert.strictEqual(R.fever, true);
  R.tick(7000);
  R.clear();
  R.tick(30500);
  assert.ok(R.speedLevel >= 3);
  for (let i = 0; i < 40 && R.fever; i++) R.tick(250);
  assert.strictEqual(R.fever, false);
  R.clear();
  R.spawn('double', 200);
  R.tick(200, true);
  R.jump();
  R.tick(1600, true);
  assert.strictEqual(R.state, 'over');
  assert.strictEqual(R.cause, 'double');
});
