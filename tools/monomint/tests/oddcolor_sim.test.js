// node --test tools/monomint/tests/oddcolor_sim.test.js
// 12 다른 색 찾기: runs apps/12-odd-color/game.js against a tiny fake DOM and
// checks the rules the guide promises (60 s clock, the grid grows 2×2 → 7×7,
// waves colour → shape → rotate → face → decoy, the colour gap shrinks
// 22 % → 2 %, exactly one odd tile, a wrong tile −3 s, +3 s every 10 found,
// FEVER +0.5 s from 5 in a row, the pulse hint after 10 s, save, ?vs),
// without a browser.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '12-odd-color');
const SRC = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const DICT = (() => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8'), box);
  return box.window.MM_I18N;
})();

function fakeEl(id) {
  const classes = new Set();
  const kids = [];
  const listeners = {};
  const attrs = {};
  return {
    id, textContent: '', hidden: false, disabled: false, value: '', className: '', offsetWidth: 1,
    style: { setProperty() {} }, children: kids, attrs, parentNode: null,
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
    appendChild: (c) => { kids.push(c); },
    // 1219-52: v1.1.0 places the find burst from the board's on-screen box.
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 360, right: 360, bottom: 360 }),
    focus() {}, blur() {}, select() {}, scrollIntoView() {},
  };
}

function boot(opts) {
  opts = opts || {};
  const els = {};
  const store = opts.store || {};
  const win = {
    addEventListener() {},
    location: { origin: 'https://x', pathname: '/apps/12-odd-color/', search: opts.search || '' },
    MM_I18N: DICT,
  };
  let clock = 1000;
  win.performance = { now: () => clock };
  const doc = {
    getElementById: (id) => (els[id] = els[id] || fakeEl(id)),
    createElement: () => fakeEl('x'), body: { appendChild() {}, removeChild() {} },
    addEventListener() {}, hidden: false,
  };
  const ctx = {
    window: win, document: doc,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    navigator: {}, performance: { now: () => clock },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout: () => 1, clearTimeout() {},
    Date, Math, JSON, parseInt, Number, isNaN, String,
  };
  // textContent = '' on the board must also drop its tiles
  const board = doc.getElementById('board');
  let tc = '';
  Object.defineProperty(board, 'textContent', {
    get: () => tc, set: (v) => { tc = v; if (v === '') board.children.length = 0; },
  });
  vm.runInNewContext(SRC, ctx);
  const C = win.__oddcolor;
  assert.strictEqual(C.state, 'idle');
  return { C, store, els, board, advance: (ms) => { clock += ms; } };
}

/* parse "hsl(h, s%, l%)" → l */
function lightness(css) {
  const m = /hsl\(\s*[\d.]+,\s*[\d.]+%,\s*([\d.]+)%\)/.exec(css);
  return m ? Number(m[1]) : NaN;
}

test('grid size and colour gap follow the guide table', () => {
  const { C } = boot();
  const sizes = [1, 2, 3, 4, 5, 6, 8, 10, 12, 20, 40].map((l) => C.sizeFor(l));
  assert.deepStrictEqual(sizes, [2, 3, 3, 4, 4, 5, 6, 7, 7, 7, 7]);
  assert.strictEqual(C.gapFor(1), 22);
  let prev = Infinity;
  for (let l = 1; l <= 40; l++) {
    const g = C.gapFor(l);
    assert.ok(g <= prev && g >= 2, 'gap ' + l + ' ' + g);
    prev = g;
  }
  assert.ok(Math.abs(C.gapFor(10) - 22 * Math.pow(0.88, 9)) < 1e-9);
  assert.strictEqual(C.gapFor(40), 2);
});

test('each board has n×n tiles and exactly one odd one, in the wave\'s own way', () => {
  const KINDS = ['color', 'shape', 'rotate', 'face', 'decoy'];
  const { C, board } = boot();
  C.setSeed(3);
  C.start();
  for (let k = 0; k < 14; k++) {
    const n = C.n;
    assert.strictEqual(board.children.length, n * n);
    assert.strictEqual(C.kind, KINDS[k % KINDS.length]);
    const ls = [...board.children].map((t) => lightness(t.style.background));
    const arts = [...board.children].map((t) => t.innerHTML);
    const odd = ls[C.odd];
    const rest = ls.filter((l, i) => i !== C.odd);
    const restArt = arts.filter((a, i) => i !== C.odd);
    assert.ok(rest.every((l) => l === rest[0]), 'all but one share a colour');
    assert.ok(restArt.every((a) => a === restArt[0]), 'all but one share a drawing');
    if (C.kind === 'color') {
      assert.strictEqual(arts[C.odd], restArt[0], 'only the colour differs');
      assert.ok(Math.abs(Math.abs(odd - rest[0]) - C.gap) < 0.02, 'gap ' + C.gap);
      assert.ok(odd >= 0 && odd <= 100);
    } else {
      assert.strictEqual(odd, rest[0], 'same colour on a ' + C.kind + ' wave');
      assert.notStrictEqual(arts[C.odd], restArt[0], 'odd drawing differs');
    }
    const decoys = [...board.children].filter((t) => t.className.includes('is-decoy'));
    assert.strictEqual(decoys.length, C.kind === 'decoy' ? n - 1 : 0);
    assert.ok(!board.children[C.odd].className.includes('is-decoy'), 'odd is never a decoy');
    assert.strictEqual(C.hit(), 'found');
  }
  assert.strictEqual(C.score, 14);
  assert.strictEqual(C.level, 15);
  assert.strictEqual(C.n, 7);
});

test('a round lasts 60 s and finds are saved', () => {
  const { C, store } = boot();
  C.setSeed(5);
  C.start();
  assert.strictEqual(C.state, 'play');
  assert.strictEqual(C.left, 60);
  for (let i = 0; i < 4; i++) assert.strictEqual(C.hit(), 'found');
  C.tick(30000);
  assert.strictEqual(C.state, 'play');
  C.tick(30100);
  assert.strictEqual(C.state, 'over');
  const rec = JSON.parse(store['monomint.oddcolor.v1']);
  assert.deepStrictEqual([rec.best, rec.plays, rec.total], [4, 1, 4]);
  assert.strictEqual(C.biggest, 4);
  assert.strictEqual(C.finest, 22, 'only colour waves set the finest gap (level 1 of 1–4)');
  assert.strictEqual(C.tap(0), 'ignored', 'no taps after time up');
});

test('a wrong tile costs 3 s and keeps the board; time can run out on a miss', () => {
  const { C } = boot();
  C.setSeed(9);
  C.start();
  const odd = C.odd;
  assert.strictEqual(C.miss(), 'wrong');
  assert.strictEqual(C.left, 57);
  assert.strictEqual(C.mistakes, 1);
  assert.strictEqual(C.odd, odd, 'same board after a miss');
  assert.strictEqual(C.score, 0);
  C.tick(55500);
  assert.ok(C.left <= 1.6);
  assert.strictEqual(C.miss(), 'wrong');
  assert.strictEqual(C.state, 'over');
});

test('every 10 found gives 3 s back, never past 60 s', () => {
  // 1219-52: since v1.1.0 (FEVER) added time is capped at the 60 s limit, so
  // the bonus is checked after some time has run. Since v2.0.0 FEVER counts
  // finds in a row (not speed), so the 10th and 20th also carry its +0.5 s.
  let C = boot().C;
  C.setSeed(1);
  C.start();
  for (let i = 0; i < 9; i++) { C.tick(2000); C.hit(); }
  C.tick(2000);
  const before = C.left;
  assert.ok(before <= 57, 'clock ran: ' + before);
  C.hit();
  assert.strictEqual(Math.round((C.left - before) * 10) / 10, 3.5);
  const plain = C.left;
  C.hit();
  assert.strictEqual(Math.round((C.left - plain) * 10) / 10, 0.5, 'no bonus on the 11th');
  C = boot().C;
  C.setSeed(1);
  C.start();
  for (let i = 0; i < 10; i++) { C.tick(2000); C.hit(); }
  for (let i = 0; i < 9; i++) { C.tick(2000); C.hit(); }
  C.tick(2000);
  const before20 = C.left;
  C.hit();
  assert.strictEqual(Math.round((C.left - before20) * 10) / 10, 3.5);
  // at a full clock the bonus is cut at the 60 s limit
  C = boot().C;
  C.setSeed(1);
  C.start();
  for (let i = 0; i < 10; i++) C.hit();
  assert.strictEqual(C.left, 60);
});

test('after 10 s on one board the odd tile pulses', () => {
  const { C, board } = boot();
  C.setSeed(2);
  C.start();
  C.tick(9900);
  assert.strictEqual(C.hintShown, false);
  C.tick(200);
  assert.strictEqual(C.hintShown, true);
  assert.ok(board.children[C.odd].classList.contains('is-hint'));
  C.hit();
  assert.strictEqual(C.hintShown, false);
});

test('a tap on the board finds the tile by its data-i; a double tap is ignored', () => {
  const { C, board, advance } = boot();
  C.setSeed(4);
  C.start();
  const odd = board.children[C.odd];
  board.fire('click', { target: odd });
  assert.strictEqual(C.score, 1);
  // the new board was just drawn: a second tap at once is the same finger
  board.fire('click', { target: board.children[0] });
  assert.strictEqual(C.mistakes, 0);
  advance(200);
  const wrongTile = board.children[C.odd === 0 ? 1 : 0];
  board.fire('click', { target: wrongTile });
  assert.strictEqual(C.mistakes, 1);
  assert.ok(wrongTile.classList.contains('is-miss'));
});

test('3·2·1 count before the clock runs', () => {
  const { C } = boot();
  C.setSeed(6);
  C.start(false);
  assert.strictEqual(C.state, 'count');
  assert.strictEqual(C.tap(C.odd), 'ignored');
  C.tick(2900);
  assert.strictEqual(C.state, 'count');
  C.tick(200);
  assert.strictEqual(C.state, 'play');
  assert.ok(C.left >= 59.8 && C.left <= 60, 'left ' + C.left);
});

test('the same seed replays the same boards; hues move on', () => {
  const a = boot().C; a.setSeed(77); a.start();
  const b = boot().C; b.setSeed(77); b.start();
  const seqA = [], seqB = [];
  for (let i = 0; i < 6; i++) {
    seqA.push([a.odd, Math.round(a.base.h)]); a.hit();
    seqB.push([b.odd, Math.round(b.base.h)]); b.hit();
  }
  assert.deepStrictEqual(seqA, seqB);
});

test('the time-up board shows where the odd tile was', () => {
  const { C, board, els } = boot();
  C.setSeed(8);
  C.start();
  C.hit();
  C.tick(61000);
  assert.strictEqual(C.state, 'over');
  assert.ok(board.children[C.odd].classList.contains('is-reveal'));
  assert.strictEqual(els.resultPanel.hidden, false);
  assert.strictEqual(els.resultFinest.hidden, false);
});

test('records persist and ?vs reads a friend\'s count', () => {
  const store = { 'monomint.oddcolor.v1': JSON.stringify({ best: 12, plays: 3, total: 30, muted: true }) };
  const { C } = boot({ store, search: '?vs=21' });
  assert.deepStrictEqual([C.best, C.plays, C.total, C.vs], [12, 3, 30, 21]);
  const bad = boot({ store: { 'monomint.oddcolor.v1': '{"best":"x","plays":-4}' }, search: '?vs=0' }).C;
  assert.deepStrictEqual([bad.best, bad.plays, bad.vs], [0, 0, 0]);
});

test('KO and EN dictionaries have the same keys', () => {
  assert.deepStrictEqual(Object.keys(DICT.ko).sort(), Object.keys(DICT.en).sort());
});
