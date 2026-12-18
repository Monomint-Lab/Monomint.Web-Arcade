// node --test tools/monomint/tests/moment_sim.test.js
// 14 딱 맞는 순간: runs apps/14-perfect-moment/game.js against a tiny fake DOM
// and checks the rules the guide promises (zone edges count as inside, the
// combo multiplier, faster dot and narrower zone per hit, judging by the time
// of the tap, three misses or 60 s end a round, pause, daily challenge and
// streak, save, ?vs), without a browser.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '14-perfect-moment');
const SRC = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const DICT = (() => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8'), box);
  return box.window.MM_I18N;
})();

function fakeEl(id) {
  const classes = new Set();
  const listeners = {};
  const attrs = {};
  return {
    id, textContent: '', hidden: false, disabled: false, value: '', className: '', offsetWidth: 1,
    style: {}, attrs, parentNode: null, tagName: 'DIV',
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
    location: { origin: 'https://x', pathname: '/apps/14-perfect-moment/', search: opts.search || '' },
    MM_I18N: DICT,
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
  const M = win.__moment;
  assert.strictEqual(M.state, 'idle');
  const docFire = (ev, e) => (docListeners[ev] || []).forEach((fn) => fn(e));
  const key = (k, ts) => docFire('keydown', { key: k, code: k === ' ' ? 'Space' : k, timeStamp: ts, preventDefault() {} });
  return { M, store, els, key, doc, docFire, advance: (ms) => { clock += ms; }, now: () => clock };
}

function dayKey(d) {
  const p = (n) => (n < 10 ? '0' + n : String(n));
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

test('start opens a fresh round with a zone well ahead of the dot', () => {
  const { M, els } = boot();
  M.setSeed(7);
  assert.strictEqual(M.start(), 'play');
  assert.strictEqual(M.hearts, 3);
  assert.strictEqual(M.score, 0);
  assert.strictEqual(M.angle, 0);
  assert.ok(M.zone >= 120 && M.zone <= 270, 'zone ' + M.zone);
  assert.strictEqual(M.good, M.GOOD_H0);
  assert.strictEqual(els.playScreen.hidden, false);
  assert.strictEqual(els.startScreen.hidden, true);
  assert.ok(String(els.zoneGood.getAttribute('d')).startsWith('M'));
});

test('zone edges count as inside; one step past is outside', () => {
  const { M } = boot();
  const g = 24, p = 8;
  assert.strictEqual(M.judge(0, g, p), 'perfect');
  assert.strictEqual(M.judge(p, g, p), 'perfect');
  assert.strictEqual(M.judge(-p, g, p), 'perfect');
  assert.strictEqual(M.judge(p + 0.01, g, p), 'good');
  assert.strictEqual(M.judge(g, g, p), 'good');
  assert.strictEqual(M.judge(-g, g, p), 'good');
  assert.strictEqual(M.judge(g + 0.01, g, p), 'miss');
  assert.strictEqual(M.angDiff(5, 355), 10, 'the shortest way across 0°');
  assert.strictEqual(M.angDiff(355, 5), -10);
});

test('the same edges hold in a live round', () => {
  const { M } = boot();
  M.start();
  assert.strictEqual(M.tapAt(M.perfect), 'perfect');
  assert.strictEqual(M.tapAt(-M.good), 'good');
  assert.strictEqual(M.tapAt(M.good + 0.05), 'miss');
  assert.strictEqual(M.hearts, 2);
  assert.strictEqual(M.combo, 0, 'a miss breaks the combo');
});

test('points: 120 / 50, ×1.5 from combo 5, ×2 from combo 10', () => {
  const { M } = boot();
  M.start();
  for (let i = 0; i < 10; i++) assert.strictEqual(M.perfectTap(), 'perfect');
  assert.strictEqual(M.score, 4 * 120 + 5 * 180 + 240);
  assert.strictEqual(M.combo, 10);
  assert.strictEqual(M.tapAt(M.good - 0.1), 'good');
  assert.strictEqual(M.score, 1620 + 100);
  assert.strictEqual(M.multFor(4), 1);
  assert.strictEqual(M.multFor(5), 1.5);
  assert.strictEqual(M.multFor(9), 1.5);
  assert.strictEqual(M.multFor(10), 2);
});

test('each hit speeds the dot and narrows the zone, down to the floors', () => {
  const { M } = boot();
  M.start();
  assert.strictEqual(M.speed, 150);
  M.perfectTap();
  assert.strictEqual(M.speed, 156);
  assert.ok(Math.abs(M.good - 23.2) < 1e-9);
  const z = M.zone;
  M.tapAt(M.good + 5);           // a miss changes neither
  assert.strictEqual(M.speed, 156);
  assert.strictEqual(M.zone, z, 'a miss leaves the zone where it is');
  for (let i = 0; i < 40; i++) M.perfectTap();
  assert.strictEqual(M.speed, 330);
  assert.strictEqual(M.good, 12);
  assert.strictEqual(M.perfect, 4);
});

test('judging uses the time of the tap, not the last frame', () => {
  const { M, key, advance, now } = boot();
  M.setSeed(3);
  M.start();
  const ms = M.zone / 150 * 1000;
  M.tick(ms - 80);               // the dot is 12° short of the centre at the last step
  advance(80);                   // the finger lands 80 ms later (clamped to 50 ms → 7.5°)
  key(' ', now());
  assert.strictEqual(M.perfects, 1, 'judged where the dot was at the tap (−4.5°), not at the frame (−12°)');
});

test('three misses end the round, show the result and save', () => {
  const { M, els, store } = boot();
  M.start();
  M.perfectTap();
  M.perfectTap();
  for (let i = 0; i < 3; i++) M.tapAt(90);
  assert.strictEqual(M.state, 'over');
  assert.strictEqual(M.endCause, 'hearts');
  assert.strictEqual(els.resultPanel.hidden, false);
  assert.strictEqual(els.resultScore.textContent, '240');
  const rec = JSON.parse(store['monomint.moment.v1']);
  assert.strictEqual(rec.best, 240);
  assert.strictEqual(rec.plays, 1);
  assert.strictEqual(rec.perfects, 2);
  assert.strictEqual(M.tapAt(0), 'ignored', 'no taps after the end');
});

test('60 seconds end the round; pause stops the clock', () => {
  const { M, els, docFire, doc } = boot();
  M.start();
  M.tick(10000);
  assert.strictEqual(M.timeLeft, 50000);
  assert.ok(M.pause());
  M.tick(20000);
  assert.strictEqual(M.timeLeft, 50000, 'paused time does not count');
  assert.strictEqual(els.pauseOv.hidden, false);
  assert.ok(M.resume());
  doc.hidden = true;
  docFire('visibilitychange', {});
  assert.strictEqual(M.state, 'paused', 'leaving the tab pauses');
  doc.hidden = false;
  M.resume();
  M.tick(50000);
  assert.strictEqual(M.state, 'over');
  assert.strictEqual(M.endCause, 'time');
  assert.strictEqual(M.timeLeft, 0);
});

test('a second tap within 80 ms is the same finger', () => {
  const { M, key, now, advance } = boot();
  M.start();
  M.tick(0);
  key(' ', now());
  advance(40);
  key(' ', now());
  assert.strictEqual(M.misses + M.hits, 1);
  advance(60);
  key(' ', now());
  assert.strictEqual(M.misses + M.hits, 2);
});

test('the daily challenge clears with enough PERFECTs and grows the streak', () => {
  const y = new Date(); y.setDate(y.getDate() - 1);
  const store = { 'monomint.moment.v1': JSON.stringify({ best: 0, plays: 0, perfects: 0, streak: { count: 4, last: dayKey(y) } }) };
  const { M } = boot({ store });
  assert.strictEqual(M.streak, 4, 'yesterday\'s streak still counts today');
  const target = M.dailyTarget;
  assert.ok([6, 8, 10, 12].includes(target));
  M.start();
  for (let i = 0; i < target; i++) M.perfectTap();
  for (let i = 0; i < 3; i++) M.tapAt(90);
  assert.strictEqual(M.dailyCleared, true);
  assert.strictEqual(M.streak, 5);
  const rec = JSON.parse(store['monomint.moment.v1']);
  assert.strictEqual(rec.daily.date, dayKey(new Date()));
  M.start();
  for (let i = 0; i < target; i++) M.perfectTap();
  M.tick(60000);
  assert.strictEqual(M.streak, 5, 'a second clear the same day does not count twice');
});

test('a broken streak starts again from 1', () => {
  const store = { 'monomint.moment.v1': JSON.stringify({ streak: { count: 9, last: '2020-01-01' } }) };
  const { M } = boot({ store });
  assert.strictEqual(M.streak, 0);
  M.start();
  for (let i = 0; i < 12; i++) M.perfectTap();
  M.tick(60000);
  assert.strictEqual(M.streak, 1);
});

test('?vs= shows a dare and the result compares', () => {
  const { M, els } = boot({ search: '?vs=200' });
  assert.strictEqual(M.vs, 200);
  assert.strictEqual(els.vsBanner.hidden, false);
  M.start();
  M.perfectTap(); M.perfectTap();
  M.tick(60000);
  assert.strictEqual(els.resultVs.hidden, false);
  assert.match(els.resultVs.textContent, /200/);
  assert.ok(els.resultVs.classList.contains('is-win'));
});

test('the share grid marks PERFECT, GOOD and MISS', () => {
  const { M } = boot();
  M.start();
  M.perfectTap();
  M.tapAt(M.good - 0.1);
  M.tapAt(90);
  assert.strictEqual(M.grid, '⬜🟩🟥');
});

test('KO and EN dictionaries have the same keys', () => {
  assert.deepStrictEqual(Object.keys(DICT.ko).sort(), Object.keys(DICT.en).sort());
});
