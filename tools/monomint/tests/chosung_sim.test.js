// node --test tools/monomint/tests/chosung_sim.test.js
// 11 초성 스피드 60초: runs apps/11-chosung-speed/game.js with words.js against
// a tiny fake DOM and checks the rules the guide promises (60 s clock, any
// word of the topic with the same 초성 counts, pass −3 s, +3 s every 5 in a
// row, first-syllable hint after 6 s, save, ?vs), without a browser.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '11-chosung-speed');
const SRC = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const WORDS = require(path.join(APP, 'words.js'));
const DICT = (() => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8'), box);
  return box.window.MM_I18N;
})();

function fakeEl(id) {
  const classes = new Set();
  const kids = [];
  const listeners = {};
  return {
    id, textContent: '', hidden: false, disabled: false, value: '', className: '', offsetWidth: 1,
    style: { setProperty() {} }, children: kids,
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, on) => { if (on === undefined) on = !classes.has(c); if (on) classes.add(c); else classes.delete(c); return on; },
      contains: (c) => classes.has(c),
    },
    setAttribute() {},
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire: (ev, e) => (listeners[ev] || []).forEach((fn) => fn(e || { preventDefault() {} })),
    appendChild: (c) => { kids.push(c); },
    focus() {}, blur() {}, select() {}, scrollIntoView() {},
  };
}

function boot(opts) {
  opts = opts || {};
  const els = {};
  const store = opts.store || {};
  const win = {
    addEventListener() {},
    location: { origin: 'https://x', pathname: '/apps/11-chosung-speed/', search: opts.search || '' },
    MM_I18N: DICT, ChosungWords: WORDS,
  };
  let clock = 1000;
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
  // textContent = '' on the tiles box must also drop its children
  const tiles = doc.getElementById('tiles');
  let tc = '';
  Object.defineProperty(tiles, 'textContent', {
    get: () => tc, set: (v) => { tc = v; if (v === '') tiles.children.length = 0; },
  });
  vm.runInNewContext(SRC, ctx);
  const C = win.__chosung;
  assert.strictEqual(C.state, 'idle');
  return { C, store, els, advance: (ms) => { clock += ms; } };
}

test('word bank: 13 topics, 400+ words, all 2+ Hangul syllables', () => {
  assert.strictEqual(WORDS.TOPICS.length, 13);
  let n = 0;
  for (const t of WORDS.TOPICS) {
    for (const w of WORDS.words[t]) {
      assert.ok(w.length >= 2, w);
      assert.ok(/^[가-힣]+$/.test(w), w);
      assert.strictEqual(WORDS.chosung(w).length, w.length);
    }
    n += WORDS.words[t].length;
    assert.ok(DICT.ko['topic.' + t] && DICT.en['topic.' + t], 'topic label ' + t);
  }
  assert.ok(n >= 400, 'words ' + n);
  assert.strictEqual(WORDS.chosung('사과'), 'ㅅㄱ');
  assert.strictEqual(WORDS.chosung('짜장면'), 'ㅉㅈㅁ');
  assert.deepStrictEqual(WORDS.answers('fruit', 'ㅅㄱ').sort(), ['사과', '살구'].sort());
});

test('a round lasts 60 s and every right word moves on at once', () => {
  const { C, store } = boot();
  C.setSeed(5);
  C.start();
  assert.strictEqual(C.state, 'play');
  assert.strictEqual(C.left, 60);
  for (let i = 0; i < 4; i++) {
    const w = C.word;
    const r = C.answer();
    assert.strictEqual(r.score, i + 1);
    assert.strictEqual(r.value, '');
    assert.notStrictEqual(C.word, w);
  }
  C.tick(30000);
  assert.strictEqual(C.state, 'play');
  C.tick(30100);
  assert.strictEqual(C.state, 'over');
  const rec = JSON.parse(store['monomint.chosung.v1']);
  assert.deepStrictEqual([rec.best, rec.plays, rec.total], [4, 1, 4]);
});

test('any word of the same topic with the same 초성 counts', () => {
  const { C } = boot();
  C.setSeed(11);
  C.start();
  let found = false;
  for (let i = 0; i < 400 && !found; i++) {
    if (C.answers.length > 1) {
      const other = C.answers.find((w) => w !== C.word);
      const before = C.score;
      C.type(other);
      assert.strictEqual(C.score, before + 1, 'other answer ' + other);
      found = true;
    } else {
      C.pass();
      if (C.state !== 'play') C.start();
    }
  }
  assert.ok(found, 'no question with two answers came up');
});

test('a wrong word or a word of another topic does not count', () => {
  const { C } = boot();
  C.setSeed(3);
  C.start();
  const before = C.score;
  C.type('가나다라마', true);
  assert.strictEqual(C.score, before);
  // same 초성, different topic: find a word elsewhere with this 초성
  const cho = C.cho, topic = C.topic;
  const stranger = WORDS.TOPICS.filter((t) => t !== topic)
    .flatMap((t) => WORDS.words[t]).find((w) => WORDS.chosung(w) === cho && !C.answers.includes(w));
  if (stranger) {
    C.type(stranger, true);
    assert.strictEqual(C.score, before);
  }
  assert.strictEqual(C.state, 'play');
});

test('partial typing lights the tiles it fits, lone consonants included', () => {
  const { C } = boot();
  C.setSeed(9);
  C.start();
  const w = C.word;
  C.type(w.charAt(0));
  assert.strictEqual(C.lit, 1);
  C.type(w.charAt(0) + C.cho.charAt(1));   // e.g. 사ㄱ while composing 과
  assert.strictEqual(C.lit, 2);
  C.type('');
  assert.strictEqual(C.lit, 0);
});

test('a pass costs 3 s, breaks the combo and is listed as missed', () => {
  const { C } = boot();
  C.setSeed(2);
  C.start();
  C.answer(); C.answer();
  assert.strictEqual(C.combo, 2);
  const w = C.word;
  C.pass();
  assert.strictEqual(C.left, 57);
  assert.strictEqual(C.combo, 0);
  assert.deepStrictEqual([...C.missed], [w]);
  assert.strictEqual(C.passes, 1);
});

test('every 5 right in a row gives 3 s back', () => {
  const { C } = boot();
  C.setSeed(4);
  C.start();
  C.tick(10000);
  for (let i = 0; i < 4; i++) C.answer();
  assert.strictEqual(C.left, 50);
  C.answer();
  assert.strictEqual(C.left, 53);
  for (let i = 0; i < 5; i++) C.answer();
  assert.strictEqual(C.left, 56);
});

test('passing the clock to zero ends the round', () => {
  const { C } = boot();
  C.setSeed(6);
  C.start();
  C.tick(58500);
  C.pass();
  assert.strictEqual(C.state, 'over');
  assert.strictEqual(C.left, 0);
});

test('after 6 s on one question the first syllable shows as a hint', () => {
  const { C } = boot();
  C.setSeed(8);
  C.start();
  C.tick(5900);
  assert.strictEqual(C.hintShown, false);
  C.tick(200);
  assert.strictEqual(C.hintShown, true);
  C.answer();
  assert.strictEqual(C.hintShown, false);
});

test('the countdown runs 3 s before the clock starts', () => {
  const { C } = boot();
  C.setSeed(1);
  C.start(false);
  assert.strictEqual(C.state, 'count');
  C.tick(2900);
  assert.strictEqual(C.state, 'count');
  C.tick(200);
  assert.strictEqual(C.state, 'play');
  assert.ok(C.left >= 59.8);
});

test('never the same topic twice in a row', () => {
  const { C } = boot();
  C.setSeed(12);
  C.start();
  let prev = C.topic;
  for (let i = 0; i < 120; i++) {
    C.answer();
    if (C.state !== 'play') break;
    assert.notStrictEqual(C.topic, prev);
    prev = C.topic;
  }
});

test('best, plays and total persist; ?vs is read', () => {
  const store = {};
  let g = boot({ store, search: '?vs=17' });
  assert.strictEqual(g.C.vs, 17);
  g.C.setSeed(7); g.C.start();
  for (let i = 0; i < 6; i++) g.C.answer();
  g.C.tick(70000);
  assert.strictEqual(g.C.best, 6);
  assert.strictEqual(g.C.newBest, true);
  g = boot({ store, search: '?vs=abc' });
  assert.strictEqual(g.C.vs, 0);
  assert.deepStrictEqual([g.C.best, g.C.plays, g.C.total], [6, 1, 6]);
  g.C.setSeed(7); g.C.start();
  for (let i = 0; i < 2; i++) g.C.answer();
  g.C.tick(70000);
  assert.deepStrictEqual([g.C.best, g.C.plays, g.C.total, g.C.newBest], [6, 2, 8, false]);
});

test('KO and EN dictionaries have the same keys', () => {
  assert.deepStrictEqual(Object.keys(DICT.ko).sort(), Object.keys(DICT.en).sort());
});
