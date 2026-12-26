// NO.16 세계 신화 카드 — sound module (apps/16-card-album/audio.js):
// loads in Node without an AudioContext, keeps its API, and every sound runs
// against a fake Web Audio graph (with and without StereoPannerNode, with and
// without a delay node) with finite values, short lengths and nothing while muted.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const FILE = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album', 'audio.js');

const API = ['unlock', 'isMuted', 'setMuted', 'crinkle', 'tear', 'slide', 'tell', 'flip', 'coin', 'note', 'boom', 'hit', 'miss', 'fanfare'];

function fresh() { delete require.cache[require.resolve(FILE)]; return require(FILE); }

function fakeAudio(opts) {
  const log = { nodes: 0, maxEnd: 0, bad: [] };
  function param(v) {
    const p = { value: v };
    const chk = (name, x, t, pos) => {
      if (!Number.isFinite(x) || !Number.isFinite(t) || (pos && x <= 0)) log.bad.push(name + ' ' + x + '@' + t);
      log.maxEnd = Math.max(log.maxEnd, t);
    };
    p.setValueAtTime = (x, t) => { chk('set', x, t); p.value = x; return p; };
    p.linearRampToValueAtTime = (x, t) => { chk('lin', x, t); return p; };
    p.exponentialRampToValueAtTime = (x, t) => { chk('exp', x, t, true); return p; };
    p.setTargetAtTime = (x, t) => { chk('target', x, t); return p; };
    p.cancelScheduledValues = () => p;
    return p;
  }
  function node(extra) {
    log.nodes++;
    return Object.assign({ connect(n) { return n; }, disconnect() {} }, extra);
  }
  function src(extra) {
    return node(Object.assign({
      start(t, off) { if (!Number.isFinite(t) || (off !== undefined && !Number.isFinite(off))) log.bad.push('start'); },
      stop(t) { if (!Number.isFinite(t)) log.bad.push('stop'); }
    }, extra));
  }
  class Ctx {
    constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.destination = node(); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createOscillator() { return src({ type: 'sine', frequency: param(440), detune: param(0) }); }
    createGain() { return node({ gain: param(1) }); }
    createBiquadFilter() { return node({ type: 'lowpass', frequency: param(350), Q: param(1) }); }
    createBufferSource() { return src({ buffer: null }); }
    createBuffer(ch, n) { const d = new Float32Array(n); return { length: n, getChannelData: () => d }; }
    createDynamicsCompressor() { return node(); }
  }
  if (!opts.noDelay) Ctx.prototype.createDelay = function () { return node({ delayTime: param(0) }); };
  if (!opts.noPan) Ctx.prototype.createStereoPanner = function () { return node({ pan: param(0) }); };
  global.window = { AudioContext: Ctx };
  return log;
}

function play(A, name) {
  const calls = {
    crinkle: [[]], tear: [[]], slide: [[]], coin: [[]], hit: [[]], miss: [[]], fanfare: [[]],
    tell: [[0], [1], [2], [3], [4], [5], [9], [undefined]],
    flip: [[0], [1], [2], [3], [4], [5], [NaN]],
    note: [[0, 'ch'], [5, 'mu'], [10, 'tm'], [12, ''], [-1, 'tm'], [3, undefined]],
    boom: [[false], [true]]
  };
  return calls[name] || [[]];
}

test('loads in Node without touching AudioContext and keeps every name', () => {
  delete global.window;
  const A = fresh();
  assert.deepStrictEqual(Object.keys(A).sort(), API.slice().sort());
  A.unlock(); A.flip(3); A.note(2, 'ch');   // no AudioContext: silently nothing
  assert.strictEqual(A.isMuted(), false);
});

[{}, { noPan: true }, { noDelay: true }, { noPan: true, noDelay: true }].forEach((opts) => {
  test('every sound runs on a fake graph ' + JSON.stringify(opts), () => {
    const log = fakeAudio(opts);
    const A = fresh();
    A.unlock();
    ['crinkle', 'tear', 'slide', 'tell', 'flip', 'coin', 'note', 'boom', 'hit', 'miss', 'fanfare'].forEach((name) => {
      play(A, name).forEach((args) => {
        log.maxEnd = 0;
        A[name].apply(null, args);
        assert.deepStrictEqual(log.bad, [], name + ' ' + JSON.stringify(args));
        assert.ok(log.maxEnd <= (name === 'fanfare' ? 2 : 1.2), name + ' ' + JSON.stringify(args) + ' lasts ' + log.maxEnd);
      });
    });
    delete global.window;
  });
});

test('muted: no nodes are made for sounds', () => {
  const log = fakeAudio({});
  const A = fresh();
  A.unlock();
  assert.strictEqual(A.setMuted(true), true);
  const before = log.nodes;
  ['crinkle', 'tear', 'slide', 'coin', 'hit', 'miss', 'fanfare'].forEach((n) => A[n]());
  A.tell(4); A.flip(5); A.note(3, 'tm'); A.boom(true);
  assert.strictEqual(log.nodes, before);
  assert.strictEqual(A.setMuted(false), false);
  A.hit();
  assert.ok(log.nodes > before);
  delete global.window;
});
