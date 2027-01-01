// node --test tools/monomint/tests/seqmem_v150.test.js
// 07 순서 기억 v1.5.0 — 몽환 글래스 프리즘 오프닝 · 마림바 루프 BGM · 디자인 고도화.
// 규칙·판정·점등 시간·저장 키는 v1.4.0 그대로인지, 오프닝·BGM·소리 가드가 약속대로 도는지 본다.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '07-sequence-memory');
const read = (f) => fs.readFileSync(path.join(APP, f), 'utf8');
const HTML = read('index.html');
const GUIDE = read('guide.html');
const GAME = read('game.js');
const AUDIO_SRC = read('audio.js');
const OPENING_SRC = read('opening.js');

function dict() {
  const box = { window: {} };
  vm.runInNewContext(read('i18n.js'), box);
  return box.window.MM_I18N;
}

/* ---------- 1. 버전·문서 ---------- */
test('v1.5.0: pill·?v=·가이드·CHANGELOG가 같은 버전을 말한다', () => {
  assert.match(HTML, /<span class="mm-pill hud-pill">v1\.5\.0<\/span>/);
  for (const f of ['style.css', 'opening.css', 'game.js', 'audio.js', 'opening.js', 'i18n.js']) {
    assert.match(HTML, new RegExp(f.replace('.', '\\.') + '\\?v=1\\.5\\.0'), f);
  }
  assert.match(GUIDE, /<span class="mm-pill">v1\.5\.0<\/span>/);
  assert.match(GUIDE, /순서 기억 GUIDE v1\.5\.0/);
  assert.match(read('CHANGELOG.md'), /^# 순서 기억 CHANGELOG\n\n## v1\.5\.0 \(2026-12-31\)/);
});

test('v1.5.0: 오프닝·BGM·디자인 고도화가 가이드와 대응한다', () => {
  assert.match(GUIDE, /오프닝/);
  assert.match(GUIDE, /배경 음악/);
  assert.match(GUIDE, /다시 안 보기/);
  assert.match(GUIDE, /건너뛰기/);
  assert.match(read('style.css'), /v1\.5\.0 — 글래스 프리즘 디자인 고도화/);
});

/* ---------- 2. 오프닝 마크업 ---------- */
test('v1.5.0: 오프닝 마크업 — 전체 화면 대화상자·타이틀·시작하기·건너뛰기·다시 안 보기', () => {
  assert.match(HTML, /<section class="so-open" id="opening" role="dialog" aria-modal="true" aria-labelledby="openTitle"/);
  for (const id of ['openTiles', 'openDust', 'openTitle', 'openStart', 'openSkip', 'openNever']) {
    const hits = HTML.match(new RegExp('id="' + id + '"', 'g')) || [];
    assert.strictEqual(hits.length, 1, id);
  }
  assert.match(HTML, /id="openStart"[^>]*data-i18n="open\.start">시작하기</);
  assert.match(HTML, /id="openSkip"[^>]*data-i18n="open\.skip">건너뛰기</);
  assert.match(HTML, /id="openNever"[^>]*>.*data-i18n="open\.never">다시 안 보기</);
  assert.match(HTML, /id="opening"[^>]*\bhidden\b/);
  // 오프닝 제목은 h2 — 게임의 h1("켜진 순서를, 그대로.")은 하나만 남는다
  assert.strictEqual((HTML.match(/<h1\b/g) || []).length, 1);
  assert.match(HTML, /<h2 class="so-open-title" id="openTitle" data-i18n="open\.title">순서 기억<\/h2>/);
  // 새 이미지 파일 0장 — 오프닝은 CSS만 쓴다
  assert.doesNotMatch(read('opening.css'), /url\(/);
  assert.doesNotMatch(OPENING_SRC, /\.(png|jpe?g|webp|gif|mp3|wav|ogg)/i);
});

test('v1.5.0: KO/EN 사전에 오프닝 문구가 같은 키로 들어 있다', () => {
  const d = dict();
  assert.deepStrictEqual(Object.keys(d.ko).sort(), Object.keys(d.en).sort());
  for (const k of ['open.label', 'open.title', 'open.sub', 'open.note', 'open.start', 'open.never', 'open.skip']) {
    assert.ok(d.ko[k], 'ko ' + k);
    assert.ok(d.en[k], 'en ' + k);
    assert.doesNotMatch(d.en[k], /[\uac00-\ud7a3]/, 'en has Hangul: ' + k);
  }
  assert.strictEqual(d.ko['open.title'], '순서 기억');
  assert.strictEqual(d.en['open.title'], 'Sequence Memory');
  assert.strictEqual(d.ko['open.start'], '시작하기');
  assert.strictEqual(d.en['open.start'], 'Start');
  assert.strictEqual(d.ko['open.skip'], '건너뛰기');
  assert.strictEqual(d.en['open.skip'], 'Skip');
  assert.strictEqual(d.ko['open.never'], '다시 안 보기');
});

/* ---------- 3. opening.js — 가짜 DOM에서 첫 진입·건너뛰기·다시 안 보기·시작하기 ---------- */
function fakeClassList(el) {
  const set = new Set();
  return {
    add: (...c) => c.forEach((x) => set.add(x)),
    remove: (...c) => c.forEach((x) => set.delete(x)),
    toggle: (c, on) => { if (on === undefined) on = !set.has(c); if (on) set.add(c); else set.delete(c); return on; },
    contains: (c) => set.has(c),
  };
}

function fakeEl(id) {
  const listeners = {};
  const attrs = {};
  const el = {
    id, hidden: false, checked: false, children: [], innerHTML: '', textContent: '',
    attrs,
    setAttribute: (k, v) => { attrs[k] = String(v); },
    removeAttribute: (k) => { delete attrs[k]; },
    hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire: (ev, e) => (listeners[ev] || []).forEach((fn) => fn(e || { preventDefault() {} })),
    focus: () => {},
  };
  el.classList = fakeClassList(el);
  let html = '';
  Object.defineProperty(el, 'innerHTML', {
    get: () => html,
    set: (v) => { html = String(v); el.children = new Array((html.match(/class="so-(tile|mote)"/g) || []).length); },
  });
  return el;
}

function bootOpening(opts) {
  opts = opts || {};
  const els = {
    opening: fakeEl('opening'), openTiles: fakeEl('openTiles'), openDust: fakeEl('openDust'),
    openStart: fakeEl('openStart'), openSkip: fakeEl('openSkip'), openNever: fakeEl('openNever'),
    startBtn: fakeEl('startBtn'),
  };
  els.opening.hidden = true;
  const app = fakeEl('app');
  const docListeners = {};
  const store = Object.assign({}, opts.local || {});
  const sess = Object.assign({}, opts.session || {});
  const timers = [];
  const events = [];
  const doc = {
    readyState: 'complete',
    activeElement: null,
    documentElement: { classList: fakeClassList() },
    getElementById: (id) => els[id] || null,
    querySelector: (sel) => (sel === '.app' ? app : null),
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    dispatchEvent: (ev) => { events.push(ev); (docListeners[ev.type] || []).forEach((fn) => fn(ev)); return true; },
    createEvent: () => ({ initCustomEvent(type, b, c, detail) { this.type = type; this.detail = detail; } }),
  };
  let mediaReduce = !!opts.reduced;
  const win = {
    document: doc,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    sessionStorage: { getItem: (k) => (k in sess ? sess[k] : null), setItem: (k, v) => { sess[k] = String(v); } },
    matchMedia: () => ({ matches: mediaReduce }),
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init && init.detail; },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => { fn(); return 1; },
    SeqMemAudio: { bgm: (on) => { win.bgmCalls = (win.bgmCalls || []).concat([on]); return on; } },
    bgmCalls: [],
  };
  win.window = win;
  vm.runInNewContext(OPENING_SRC, win);
  return { win, doc, docListeners, els, app, store, sess, timers, events, SO: win.SeqMemOpening };
}

test('v1.5.0: 첫 진입에 오프닝이 뜨고 타일 25·빛가루 22점을 만들며 스크롤을 잠근다', () => {
  const t = bootOpening();
  assert.strictEqual(t.SO.isOpen(), true);
  assert.strictEqual(t.els.opening.hidden, false);
  assert.strictEqual(t.SO.tiles, 25);
  assert.strictEqual(t.SO.dust, 22);
  assert.strictEqual(t.SO.KEY_NEVER, 'monomint.seqmem.open');
  assert.strictEqual(t.sess['monomint.seqmem.opSess'], '1');
  assert.strictEqual(t.doc.documentElement.classList.contains('so-open-lock'), true);
  assert.strictEqual(t.app.hasAttribute('inert'), true);
  assert.strictEqual((t.els.openTiles.innerHTML.match(/class="so-tile"/g) || []).length, 25);
  assert.strictEqual((t.els.openDust.innerHTML.match(/class="so-mote"/g) || []).length, 22);
});

test('v1.5.0: 같은 세션에서는 다시 뜨지 않고, 다시 안 보기는 새 키 monomint.seqmem.open=0 으로 남는다', () => {
  const t = bootOpening({ session: { 'monomint.seqmem.opSess': '1' } });
  assert.strictEqual(t.SO.isOpen(), false);
  assert.strictEqual(t.els.opening.hidden, true);

  const t2 = bootOpening({ local: { 'monomint.seqmem.open': '0' } });
  assert.strictEqual(t2.SO.isOpen(), false);

  const t3 = bootOpening();
  t3.els.openNever.checked = true;
  t3.els.openSkip.fire('click');
  assert.strictEqual(t3.els.opening.classList.contains('is-out'), true);
  assert.strictEqual(t3.doc.documentElement.classList.contains('so-open-lock'), false);
  assert.strictEqual(t3.store['monomint.seqmem.open'], '0');
  assert.strictEqual(t3.win.bgmCalls.length, 0);
  t3.timers[t3.timers.length - 1].fn();
  assert.strictEqual(t3.els.opening.hidden, true);
  assert.strictEqual(t3.app.hasAttribute('inert'), false);
  assert.strictEqual(t3.events[0].type, 'seqmem:opening-closed');
  assert.strictEqual(t3.events[0].detail.reason, 'skip');
  assert.strictEqual(t3.events[0].detail.never, true);
  assert.strictEqual(t3.SO.isOpen(), false);
  assert.strictEqual(t3.store['monomint.seqmem.v1'], undefined, '기존 저장 키는 건드리지 않는다');
});

test('v1.5.0: 시작하기는 BGM을 켜고 start 이벤트를 보내며, Esc는 건너뛰기로 닫는다', () => {
  const t = bootOpening();
  t.els.openStart.fire('click');
  assert.deepStrictEqual(t.win.bgmCalls, [true]);
  t.timers[t.timers.length - 1].fn();
  assert.strictEqual(t.events[0].detail.reason, 'start');
  assert.strictEqual(t.events[0].detail.never, false);
  assert.strictEqual(t.store['monomint.seqmem.open'], undefined);

  const t2 = bootOpening();
  let prevented = false;
  const kd = t2.docListeners.keydown || [];
  assert.ok(kd.length >= 1, 'document keydown listener registered');
  kd[0]({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.strictEqual(prevented, true);
  t2.timers[t2.timers.length - 1].fn();
  assert.strictEqual(t2.events[0].detail.reason, 'skip');
  assert.strictEqual(t2.els.opening.hidden, true);
  // 포커스는 오프닝 안에서만 돈다: Tab을 누르면 시작하기로 돌아온다
  const t3 = bootOpening();
  const tab = t3.docListeners.keydown[0];
  t3.doc.activeElement = t3.els.openSkip;
  let tabbed = false;
  tab({ key: 'Tab', preventDefault() { tabbed = true; } });
  assert.strictEqual(tabbed, true);
});

test('v1.5.0: 움직임 줄이기에서는 닫는 지연 없이 바로 닫힌다', () => {
  const t = bootOpening({ reduced: true });
  t.els.openSkip.fire('click');
  assert.strictEqual(t.timers[t.timers.length - 1].ms, 0);
  t.timers[t.timers.length - 1].fn();
  assert.strictEqual(t.els.opening.hidden, true);
});

/* ---------- 4. audio.js — BGM 악보·소리 가드 ---------- */
function fakeAudioContext(counter) {
  const node = () => ({
    connect() {}, disconnect() {},
    gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    start() {}, stop() {},
  });
  return function FakeAudioContext() {
    counter.n += 1;
    this.currentTime = 0;
    this.state = 'running';
    this.destination = {};
    this.createGain = () => node();
    this.createOscillator = () => node();
    this.resume = () => Promise.resolve();
  };
}

function freshAudio(counter) {
  const savedWindow = global.window;
  const savedSetInterval = global.setInterval;
  const savedClearInterval = global.clearInterval;
  const timers = new Map();
  let nextId = 1;
  global.setInterval = (fn, ms) => { const id = nextId++; timers.set(id, fn); return id; };
  global.clearInterval = (id) => { timers.delete(id); };
  global.window = { AudioContext: fakeAudioContext(counter) };
  delete require.cache[require.resolve(path.join(APP, 'audio.js'))];
  const Sfx = require(path.join(APP, 'audio.js'));
  return {
    Sfx, timers,
    restore() {
      delete require.cache[require.resolve(path.join(APP, 'audio.js'))];
      if (savedWindow === undefined) delete global.window; else global.window = savedWindow;
      global.setInterval = savedSetInterval;
      global.clearInterval = savedClearInterval;
    },
  };
}

test('v1.5.0: BGM은 80 BPM · 12마디(48박 = 36초) 무한 루프이고 마림바·아르페지오·베이스·패드가 들어 있다', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  assert.strictEqual(Sfx.BGM.BPM, 80);
  assert.strictEqual(Sfx.BGM.BARS, 12);
  assert.strictEqual(Sfx.BGM.BEATS, 48);
  assert.strictEqual(Sfx.BGM.LOOP_SEC, 36);
  const score = Sfx.bgmScore();
  assert.ok(score.length > 100, 'score has ' + score.length + ' events');
  const voices = new Set(score.map((e) => e.voice));
  for (const v of ['m', 'a', 'b', 'p']) assert.ok(voices.has(v), 'voice ' + v);
  for (const e of score) {
    assert.ok(e.beat >= 0 && e.beat < 48, 'beat ' + e.beat);
    assert.ok(e.f > 30 && e.f < 4200, 'freq ' + e.f);
    assert.ok(e.len > 0 && e.len <= 4, 'len ' + e.len);
  }
  // 마지막 멜로디는 4박째 쉼표로 끝나 다음 마디(C)로 자연스럽게 돌아온다
  const lastMelody = score.filter((e) => e.voice === 'm').pop();
  assert.ok(lastMelody.beat < 47.1);
  a.restore();
});

test('v1.5.0: 음소거면 어떤 소리 호출도 AudioContext를 만들지 않는다(생성 0회)', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  Sfx.setMuted(true);
  Sfx.unlock();
  Sfx.tile(3, false);
  Sfx.tile(3, true);
  Sfx.clear();
  Sfx.fail();
  Sfx.fever();
  Sfx.newBest();
  assert.strictEqual(Sfx.bgm(true), false);
  assert.strictEqual(Sfx.isBgm(), false);
  assert.strictEqual(c.n, 0, 'muted audio created ' + c.n + ' AudioContext(s)');
  assert.strictEqual(a.timers.size, 0);
  // 음소거 해제만으로는 컨텍스트를 만들지 않는다 — 다음 사용자 동작(unlock)에서 한 번만
  Sfx.setMuted(false);
  assert.strictEqual(c.n, 0);
  Sfx.unlock();
  assert.strictEqual(c.n, 1);
  assert.strictEqual(Sfx.bgm(true), true);
  assert.strictEqual(Sfx.isBgm(), true);
  assert.strictEqual(a.timers.size, 1);
  Sfx.bgm(false);
  assert.strictEqual(Sfx.isBgm(), false);
  assert.strictEqual(a.timers.size, 0);
  Sfx.setMuted(true);
  assert.strictEqual(c.n, 1, 'context is reused, never rebuilt');
  a.restore();
});

test('v1.5.0: 효과음 API 이름은 v1.4.0 그대로다 (tile·clear·fail·fever·newBest·unlock·setMuted·isMuted)', () => {
  const a = freshAudio({ n: 0 });
  for (const k of ['unlock', 'setMuted', 'isMuted', 'tile', 'clear', 'fail', 'fever', 'newBest', 'bgm', 'isBgm']) {
    assert.strictEqual(typeof a.Sfx[k], 'function', k);
  }
  const tiles = ['tile', 'clear', 'fail', 'fever', 'newBest'];
  for (const k of tiles) {
    // 음소거 검사가 AudioContext 만들기(unlock)보다 먼저 와야 한다
    const body = AUDIO_SRC.slice(AUDIO_SRC.indexOf(k + ': function'));
    const chunk = body.slice(0, body.indexOf('\n    },') + 1);
    assert.ok(chunk.indexOf('if (muted) return') >= 0 && chunk.indexOf('if (muted) return') < chunk.indexOf('unlock()'), k + ': muted guard order');
  }
  a.restore();
});

/* ---------- 5. v1.4.0 규칙·저장 키 보존 ---------- */
test('v1.5.0: 규칙·판정·점등 시간·저장 키는 v1.4.0 그대로다', () => {
  assert.match(GAME, /var STORE = 'monomint\.seqmem\.v1'/);
  for (const line of [
    'var START_LEN = 3;', 'var LEN_MAX = 25;', 'var GRID_4_AT = 7;', 'var GRID_5_AT = 14;',
    'var LEAD_MS = 900;', 'var EASY_UNTIL = 5;', 'var FEVER_AT = 5;',
    'var ON_BASE = 650;', 'var ON_STEP = 20;', 'var ON_MIN = 320;',
    'var GAP_BASE = 300;', 'var GAP_STEP = 10;', 'var GAP_MIN = 210;',
  ]) assert.ok(GAME.includes(line), line);
  // save()는 v1.4.0과 같은 네 필드만 쓴다(새 키를 이 저장소에 섞지 않는다)
  assert.match(GAME, /localStorage\.setItem\(STORE, JSON\.stringify\(\{\s*\n\s*best: S\.best, plays: S\.plays, clears: S\.clears, muted: S\.muted\s*\n\s*\}\)\);/);
  // 오프닝이 걷히면 start 이벤트에만 첫 판을 시작한다
  assert.match(GAME, /seqmem:opening-closed/);
  assert.match(GAME, /d\.reason === 'start' && S\.phase === 'idle'/);
  // 시작할 때 BGM을 켜는 곳은 startRun 한 곳
  assert.match(GAME, /if \(Sfx\) \{ Sfx\.unlock\(\); if \(Sfx\.bgm\) Sfx\.bgm\(true\); \}/);
  // 오프닝 전용 저장 키는 게임 저장소(monomint.seqmem.v1)와 분리된 새 키 하나뿐
  assert.match(OPENING_SRC, /var KEY_NEVER = 'monomint\.seqmem\.open'/);
  assert.strictEqual((OPENING_SRC.match(/localStorage\.setItem/g) || []).length, 1);
});
