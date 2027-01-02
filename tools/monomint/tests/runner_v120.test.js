// node --test tools/monomint/tests/runner_v120.test.js
// 09 민트 러너 v1.2.0 — 민트빛 새벽 언덕 오프닝 · 경쾌한 루프 BGM · 글래스 디자인 고도화.
// 규칙·물리·장애물·속도·점수·저장 키는 v1.1.0 그대로인지, 오프닝·BGM·소리 가드가 약속대로 도는지 본다.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '09-mint-runner');
const read = (f) => fs.readFileSync(path.join(APP, f), 'utf8');
const HTML = read('index.html');
const GUIDE = read('guide.html');
const GAME = read('game.js');
const AUDIO_SRC = read('audio.js');
const OPENING_SRC = read('opening.js');
const OPENING_CSS = read('opening.css');
const STYLE = read('style.css');

function dict() {
  const box = { window: {} };
  vm.runInNewContext(read('i18n.js'), box);
  return box.window.MM_I18N;
}

/* ---------- 1. 버전·문서 ---------- */
test('v1.2.1: pill·?v=·가이드·CHANGELOG가 같은 버전을 말한다', () => {
  assert.match(HTML, /<span class="mm-pill hud-pill">v1\.2\.1<\/span>/);
  for (const f of ['style.css', 'opening.css', 'game.js', 'audio.js', 'opening.js', 'i18n.js']) {
    assert.match(HTML, new RegExp(f.replace('.', '\\.') + '\\?v=1\\.2\\.1'), f);
  }
  assert.match(GUIDE, /<span class="mm-pill">v1\.2\.1<\/span>/);
  assert.match(GUIDE, /민트 러너 GUIDE v1\.2\.1/);
  assert.match(read('CHANGELOG.md'), /^# 민트 러너 CHANGELOG\n\n## v1\.2\.1 \(2027-01-02\)/);
});

test('v1.2.1: 카운트다운 중에도 포커스를 잃으면 멈추고 예약된 시작을 지운다', () => {
  const src = GAME.match(/  function pauseGame\(\) \{[\s\S]*?\n  \}/)[0];
  for (const [from, to] of [['countdown', 'paused'], ['run', 'paused'], ['idle', 'idle'], ['over', 'over']]) {
    let cleared = 0;
    const S = { state: from };
    const noop = () => {};
    vm.runInNewContext(src + '\npauseGame();', {
      S, Sfx: null, boardPtr: null, clearCd: () => { cleared += 1; }, stopLoop: noop,
      showOnly: noop, renderHud: noop, pauseBtn: { setAttribute: noop },
    });
    assert.strictEqual(S.state, to, from);
    assert.strictEqual(cleared, to === 'paused' ? 1 : 0, from);
  }
  assert.match(GAME, /addEventListener\('blur', pauseGame\)/);
  assert.match(GAME, /if \(document\.hidden\) pauseGame\(\);/);
});

test('v1.2.0: 오프닝·BGM·디자인 고도화가 가이드와 대응한다', () => {
  assert.match(GUIDE, /오프닝/);
  assert.match(GUIDE, /배경 음악/);
  assert.match(GUIDE, /다시 안 보기/);
  assert.match(GUIDE, /건너뛰기/);
  assert.match(STYLE, /v1\.2\.0 — 글래스 민트 디자인 고도화/);
  // 가이드 FAQ(본문 details)와 JSON-LD FAQPage 문항 수가 같다
  const details = (GUIDE.match(/<details>/g) || []).length;
  const ld = JSON.parse(GUIDE.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = ld['@graph'].find((g) => g['@type'] === 'FAQPage');
  assert.strictEqual(details, 10);
  assert.strictEqual(faq.mainEntity.length, details);
});

/* ---------- 2. 오프닝 마크업 ---------- */
test('v1.2.0: 오프닝 마크업 — 전체 화면 대화상자·타이틀·시작하기·건너뛰기·다시 안 보기', () => {
  assert.match(HTML, /<section class="opening" id="opening" role="dialog" aria-modal="true" aria-labelledby="opTitle"/);
  for (const id of ['opFx', 'opTitle', 'opStart', 'opSkip', 'opNever']) {
    const hits = HTML.match(new RegExp('id="' + id + '"', 'g')) || [];
    assert.strictEqual(hits.length, 1, id);
  }
  assert.match(HTML, /id="opStart"[^>]*data-i18n="open\.start">시작하기</);
  assert.match(HTML, /id="opSkip"[^>]*data-i18n="open\.skip">건너뛰기</);
  assert.match(HTML, /id="opNever"[^>]*>.*data-i18n="open\.never">다시 안 보기</);
  assert.match(HTML, /id="opening"[^>]*\bhidden\b/);
  // 오프닝 제목은 h2 — 게임의 h1("뛰고, 한 번 더 뛰고, 미끄러진다.")은 하나만 남는다
  assert.strictEqual((HTML.match(/<h1\b/g) || []).length, 1);
  assert.match(HTML, /<h2 class="op-title" id="opTitle" data-i18n="open\.title">민트 러너<\/h2>/);
  // 새 이미지·음원 파일 0장 — 오프닝은 캔버스 코드와 CSS만 쓴다
  assert.doesNotMatch(OPENING_CSS, /url\(/);
  assert.doesNotMatch(OPENING_SRC, /\.(png|jpe?g|webp|gif|mp3|wav|ogg)/i);
});

test('v1.2.0: KO/EN 사전에 오프닝 문구가 같은 키로 들어 있다', () => {
  const d = dict();
  assert.deepStrictEqual(Object.keys(d.ko).sort(), Object.keys(d.en).sort());
  for (const k of ['open.label', 'open.eyebrow', 'open.title', 'open.sub', 'open.lead', 'open.badge', 'open.start', 'open.skip', 'open.never', 'open.foot']) {
    assert.ok(d.ko[k], 'ko ' + k);
    assert.ok(d.en[k], 'en ' + k);
    assert.doesNotMatch(d.en[k], /[\uac00-\ud7a3]/, 'en has Hangul: ' + k);
  }
  assert.strictEqual(d.ko['open.title'], '민트 러너');
  assert.strictEqual(d.en['open.title'], 'Mint Runner');
  assert.strictEqual(d.ko['open.start'], '시작하기');
  assert.strictEqual(d.en['open.start'], 'Start');
  assert.strictEqual(d.ko['open.skip'], '건너뛰기');
  assert.strictEqual(d.en['open.skip'], 'Skip');
  assert.strictEqual(d.ko['open.never'], '다시 안 보기');
});

/* ---------- 3. opening.js — 가짜 DOM에서 첫 진입·건너뛰기·다시 안 보기·시작하기 ---------- */
function fakeClassList() {
  const set = new Set();
  return {
    add: (...c) => c.forEach((x) => set.add(x)),
    remove: (...c) => c.forEach((x) => set.delete(x)),
    toggle: (c, on) => { if (on === undefined) on = !set.has(c); if (on) set.add(c); else set.delete(c); return on; },
    contains: (c) => set.has(c),
  };
}

function fakeCtx() {
  const grad = () => ({ addColorStop() {} });
  return new Proxy({}, {
    get: (t, k) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return grad;
      if (k === 'canvas') return { width: 390, height: 844 };
      return () => {};
    },
    set: () => true,
  });
}

function fakeEl(id) {
  const listeners = {};
  const attrs = {};
  const el = {
    id, hidden: false, checked: false, width: 0, height: 0, textContent: '',
    attrs,
    classList: fakeClassList(),
    setAttribute: (k, v) => { attrs[k] = String(v); },
    removeAttribute: (k) => { delete attrs[k]; },
    hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire: (ev, e) => (listeners[ev] || []).forEach((fn) => fn(e || { preventDefault() {} })),
    focus: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
    getContext: () => fakeCtx(),
  };
  return el;
}

function bootOpening(opts) {
  opts = opts || {};
  const els = {
    opening: fakeEl('opening'), opFx: fakeEl('opFx'), opTitle: fakeEl('opTitle'),
    opStart: fakeEl('opStart'), opSkip: fakeEl('opSkip'), opNever: fakeEl('opNever'),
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
    hidden: false,
    activeElement: null,
    documentElement: { classList: fakeClassList() },
    getElementById: (id) => els[id] || null,
    querySelector: (sel) => (sel === '.app' ? app : null),
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    dispatchEvent: (ev) => { events.push(ev); (docListeners[ev.type] || []).forEach((fn) => fn(ev)); return true; },
    createElement: () => fakeEl('canvas'),
    createEvent: () => ({ initCustomEvent(type, b, c, detail) { this.type = type; this.detail = detail; } }),
  };
  const mediaReduce = !!opts.reduced;
  const win = {
    document: doc,
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 1,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    sessionStorage: { getItem: (k) => (k in sess ? sess[k] : null), setItem: (k, v) => { sess[k] = String(v); } },
    matchMedia: () => ({ matches: mediaReduce }),
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init && init.detail; },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => { win.rafCalls = (win.rafCalls || 0) + 1; win.lastFrame = fn; return 1; },
    cancelAnimationFrame: () => {},
    RunnerAudio: {
      unlock: () => { (win.audioCalls = win.audioCalls || []).push('unlock'); },
      bgm: (on) => { (win.bgmCalls = win.bgmCalls || []).concat([]); win.bgmCalls = (win.bgmCalls || []).concat([on]); return on; },
      isMuted: () => !!win.muted,
    },
    audioCalls: [], bgmCalls: [], muted: false,
  };
  win.window = win;
  vm.runInNewContext(OPENING_SRC, win);
  return { win, doc, docListeners, els, app, store, sess, timers, events, RO: win.RunnerOpening };
}

test('v1.2.0: 첫 진입에 오프닝이 뜨고 별 64·반딧불 22·구름 6·나무 9를 만들며 스크롤을 잠근다', () => {
  const t = bootOpening();
  assert.strictEqual(t.RO.isOpen(), true);
  assert.strictEqual(t.els.opening.hidden, false);
  assert.strictEqual(t.RO.stars, 64);
  assert.strictEqual(t.RO.dust, 22);
  assert.strictEqual(t.RO.clouds, 6);
  assert.strictEqual(t.RO.trees, 9);
  assert.strictEqual(t.RO.KEY_NEVER, 'monomint.runner.open');
  assert.strictEqual(t.sess['monomint.runner.opSess'], '1');
  assert.strictEqual(t.doc.documentElement.classList.contains('rn-open-lock'), true);
  assert.strictEqual(t.app.hasAttribute('inert'), true);
  assert.strictEqual(t.RO.alive, true, 'the parallax loop is running');
  assert.ok(t.win.rafCalls >= 1);
  assert.strictEqual(t.els.opFx.width, 390);
  assert.strictEqual(t.els.opFx.height, 844);
});

test('v1.2.0: 같은 세션에서는 다시 뜨지 않고, 다시 안 보기는 새 키 monomint.runner.open=0 으로 남는다', () => {
  const t = bootOpening({ session: { 'monomint.runner.opSess': '1' } });
  assert.strictEqual(t.RO.isOpen(), false);
  assert.strictEqual(t.els.opening.hidden, true);

  const t2 = bootOpening({ local: { 'monomint.runner.open': '0' } });
  assert.strictEqual(t2.RO.isOpen(), false);

  const t3 = bootOpening();
  t3.els.opNever.checked = true;
  t3.els.opSkip.fire('click');
  assert.strictEqual(t3.els.opening.classList.contains('is-out'), true);
  assert.strictEqual(t3.doc.documentElement.classList.contains('rn-open-lock'), false);
  assert.strictEqual(t3.store['monomint.runner.open'], '0');
  assert.strictEqual((t3.win.bgmCalls || []).length, 0, 'skip does not start the music');
  t3.timers[t3.timers.length - 1].fn();
  assert.strictEqual(t3.els.opening.hidden, true);
  assert.strictEqual(t3.app.hasAttribute('inert'), false);
  assert.strictEqual(t3.events[0].type, 'runner:opening-closed');
  assert.strictEqual(t3.events[0].detail.reason, 'skip');
  assert.strictEqual(t3.events[0].detail.never, true);
  assert.strictEqual(t3.RO.isOpen(), false);
  assert.strictEqual(t3.store['monomint.runner.v1'], undefined, '기존 저장 키는 건드리지 않는다');
});

test('v1.2.0: 시작하기는 BGM과 unlock을 켜고 start 이벤트를 보내며, 음소거면 소리를 건드리지 않는다', () => {
  const t = bootOpening();
  t.els.opStart.fire('click');
  assert.deepStrictEqual(t.win.bgmCalls, [true]);
  assert.deepStrictEqual(t.win.audioCalls, ['unlock']);
  t.timers[t.timers.length - 1].fn();
  assert.strictEqual(t.events[0].detail.reason, 'start');
  assert.strictEqual(t.events[0].detail.never, false);
  assert.strictEqual(t.store['monomint.runner.open'], undefined);

  const m = bootOpening();
  m.win.muted = true;
  m.els.opStart.fire('click');
  assert.strictEqual((m.win.bgmCalls || []).length, 0, 'muted start must not call bgm');
  assert.strictEqual((m.win.audioCalls || []).length, 0, 'muted start must not unlock audio');

  const t2 = bootOpening();
  let prevented = false;
  const kd = t2.docListeners.keydown || [];
  assert.ok(kd.length >= 1, 'document keydown listener registered');
  kd[0]({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.strictEqual(prevented, true);
  t2.timers[t2.timers.length - 1].fn();
  assert.strictEqual(t2.events[0].detail.reason, 'skip');
  assert.strictEqual(t2.els.opening.hidden, true);
  // 포커스는 오프닝 안에서만 돈다: Tab을 누르면 오프닝 버튼 안에서 순환한다
  const t3 = bootOpening();
  const tab = t3.docListeners.keydown[0];
  t3.doc.activeElement = t3.els.opSkip;
  let tabbed = false;
  tab({ key: 'Tab', preventDefault() { tabbed = true; } });
  assert.strictEqual(tabbed, true);
});

test('v1.2.0: 움직임 줄이기에서는 루프를 돌리지 않고 지연 없이 바로 닫힌다', () => {
  const t = bootOpening({ reduced: true });
  assert.strictEqual(t.RO.alive, false);
  assert.strictEqual(t.win.rafCalls || 0, 0);
  t.els.opSkip.fire('click');
  assert.strictEqual(t.timers[t.timers.length - 1].ms, 0);
  t.timers[t.timers.length - 1].fn();
  assert.strictEqual(t.els.opening.hidden, true);
});

/* ---------- 4. audio.js — BGM 악보·소리 가드 ---------- */
function fakeAudioContext(counter) {
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), type: '', start() {}, stop() {} });
  return function FakeAudioContext() {
    counter.n += 1;
    this.currentTime = 0;
    this.state = 'running';
    this.destination = {};
    this.createGain = () => node();
    this.createOscillator = () => node();
    this.resume = () => { this.state = 'running'; return Promise.resolve(); };
    this.suspend = () => { this.state = 'suspended'; return Promise.resolve(); };
  };
}

function freshAudio(counter) {
  const savedWindow = global.window;
  const savedSetInterval = global.setInterval;
  const savedClearInterval = global.clearInterval;
  const timers = new Map();
  const docListeners = {};
  let nextId = 1;
  global.setInterval = (fn, ms) => { const id = nextId++; timers.set(id, fn); return id; };
  global.clearInterval = (id) => { timers.delete(id); };
  global.window = {
    AudioContext: fakeAudioContext(counter),
    document: {
      hidden: false,
      addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    },
  };
  delete require.cache[require.resolve(path.join(APP, 'audio.js'))];
  const Sfx = require(path.join(APP, 'audio.js'));
  return {
    Sfx, timers, docListeners,
    restore() {
      delete require.cache[require.resolve(path.join(APP, 'audio.js'))];
      if (savedWindow === undefined) delete global.window; else global.window = savedWindow;
      global.setInterval = savedSetInterval;
      global.clearInterval = savedClearInterval;
    },
  };
}

test('v1.2.0: BGM은 120 BPM · 8마디(32박 = 16초) 무한 루프이고 리드·아르페지오·베이스·킥·틱이 들어 있다', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  assert.strictEqual(Sfx.BGM.BPM, 120);
  assert.strictEqual(Sfx.BGM.BARS, 8);
  assert.strictEqual(Sfx.BGM.BEATS, 32);
  assert.strictEqual(Sfx.BGM.LOOP_SEC, 16);
  const score = Sfx.bgmScore();
  assert.ok(score.length > 120, 'score has ' + score.length + ' events');
  const voices = new Set(score.map((e) => e.voice));
  for (const v of ['m', 'a', 'b', 'k', 'h']) assert.ok(voices.has(v), 'voice ' + v);
  for (const e of score) {
    assert.ok(e.beat >= 0 && e.beat < 32, 'beat ' + e.beat);
    assert.ok(e.f > 30 && e.f < 12000, 'freq ' + e.f);
    assert.ok(e.len > 0 && e.len <= 2, 'len ' + e.len);
  }
  // 멜로디는 마지막 마디의 쉼표로 끝나 처음(G)으로 자연스럽게 돌아온다
  const lastMelody = score.filter((e) => e.voice === 'm').pop();
  assert.ok(lastMelody.beat < 31.1);
  a.restore();
});

test('v1.2.0: 음소거면 어떤 소리 호출도 AudioContext를 만들지 않는다(생성 0회)', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  Sfx.setMuted(true);
  Sfx.unlock();
  Sfx.jump(); Sfx.djump(); Sfx.land(); Sfx.slide(); Sfx.coin(false); Sfx.coin(true);
  Sfx.fever(); Sfx.smash(); Sfx.nearMiss(); Sfx.combo(10); Sfx.newBest(); Sfx.zone(); Sfx.count(false); Sfx.count(true); Sfx.crash();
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
  // 음소거하면 루프를 멈추고, 다시 켜면 같은 컨텍스트를 재사용한다
  Sfx.setMuted(true);
  assert.strictEqual(Sfx.isBgm(), false);
  assert.strictEqual(a.timers.size, 0);
  Sfx.setMuted(false);
  Sfx.unlock();
  assert.strictEqual(Sfx.bgm(true), true);
  assert.strictEqual(c.n, 1, 'context is reused, never rebuilt');
  Sfx.bgm(false);
  assert.strictEqual(Sfx.isBgm(), false);
  assert.strictEqual(a.timers.size, 0);
  a.restore();
});

test('v1.2.0: 탭이 숨겨지면 BGM 예약을 멈추고(context suspend), 돌아오면 다시 깨워 이어 간다', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  Sfx.unlock();
  Sfx.bgm(true);
  assert.strictEqual(a.timers.size, 1);
  const fire = (hidden) => {
    global.window.document.hidden = hidden;
    (a.docListeners.visibilitychange || []).forEach((fn) => fn());
  };
  fire(true);
  assert.strictEqual(a.timers.size, 0, 'hidden tab stops the scheduler');
  fire(false);
  assert.strictEqual(a.timers.size, 1, 'visible tab resumes the scheduler');
  assert.strictEqual(Sfx.isBgm(), true);
  assert.strictEqual(c.n, 1, 'no new context on resume');
  a.restore();
});

test('v1.2.0: 효과음 API 이름은 v1.1.0 그대로이고, 모든 효과음은 muted 검사를 먼저 한다', () => {
  const a = freshAudio({ n: 0 });
  for (const k of ['unlock', 'setMuted', 'isMuted', 'jump', 'djump', 'land', 'slide', 'coin', 'fever', 'smash', 'nearMiss', 'combo', 'newBest', 'zone', 'count', 'crash', 'bgm', 'isBgm']) {
    assert.strictEqual(typeof a.Sfx[k], 'function', k);
  }
  for (const k of ['jump', 'djump', 'land', 'slide', 'coin', 'fever', 'smash', 'nearMiss', 'combo', 'newBest', 'zone', 'count', 'crash']) {
    const body = AUDIO_SRC.slice(AUDIO_SRC.indexOf(k + ': function'));
    const chunk = body.slice(0, body.indexOf('\n    },') + 1);
    assert.ok(chunk.indexOf('if (muted) return') >= 0 && chunk.indexOf('if (muted) return') < chunk.indexOf('unlock()'), k + ': muted guard order');
  }
  a.restore();
});

/* ---------- 5. v1.1.0 규칙·물리·저장 키 보존 ---------- */
test('v1.2.0: 물리·장애물·속도·점수·FEVER·저장 키는 v1.1.0 그대로다', () => {
  assert.match(GAME, /var STORE = 'monomint\.runner\.v1'/);
  for (const line of [
    'var H = 300;', 'var GY = 236;', 'var X0 = 64;', 'var STEP = 1 / 60;',
    'var GRAVITY = 2200;', 'var JUMP_V = 720;', 'var DJUMP_V = 620;', 'var DIVE_V = 760;',
    'var COYOTE = 0.09;', 'var BUFFER = 0.12;', 'var RUN_W = 26, RUN_H = 34;', 'var SLIDE_W = 34, SLIDE_H = 16;',
    'var SPEED_BASE = 260, SPEED_STEP = 30, SPEED_EVERY = 15, SPEED_MAX = 560;',
    'var SPIKE_ONLY_FOR = 10;', 'var DOUBLE_FROM = 25;', 'var COIN_PTS = 10;',
    'var FEVER_AT = 30;', 'var FEVER_FOR = 6;', 'var FEVER_SPEED = 1.3;',
    'var SMASH_PTS = 20;', 'var NEAR_PTS = 15;', 'var NEAR_GAP = 14;', 'var NEAR_BAR_GAP = 14;', 'var NEAR_PIT_GAP = 18;',
    'var COMBO_WINDOW = 1.8;', 'var COMBO_GIFT = 8;', 'var COMBO_POP = 5;', 'var FEVER_DIST_MULT = 2;',
    'var ZONE_AT = [0, 220, 520];', 'var ZONE_BLEND = 40;', 'var COUNT_STEP = 1000;', 'var CARD_TAP_MS = 600;',
    'var SPIKE = { w: 24, h: 22 };', 'var BAR_GAP = 24;', 'var BAR_W = 56;', 'var DOUBLE = { w: 28, h: 128 };', 'var PIT_MIN = 72;'
  ]) assert.ok(GAME.includes(line), line);
  // save()는 v1.1.0과 같은 네 필드만 쓴다
  assert.match(GAME, /localStorage\.setItem\(STORE, JSON\.stringify\(\{ best: S\.best, dist: S\.bestDist, plays: S\.plays, muted: S\.muted \}\)\);/);
  // 오프닝이 걷히면 start 이벤트에만 첫 판을 시작한다
  assert.match(GAME, /runner:opening-closed/);
  assert.match(GAME, /d\.reason === 'start' && S\.state === 'idle'/);
  // BGM 은 시작·계속하기에서 켜고, 일시정지·충돌·음소거에서 멈춘다
  assert.match(GAME, /if \(Sfx\) \{ Sfx\.unlock\(\); if \(Sfx\.bgm\) Sfx\.bgm\(true\); \}/);
  assert.match(GAME, /if \(Sfx && Sfx\.bgm\) Sfx\.bgm\(false\);/);
  assert.match(GAME, /if \(Sfx\) \{ Sfx\.crash\(\); if \(Sfx\.bgm\) Sfx\.bgm\(false\); \}/);
  // 오프닝 전용 저장 키는 게임 저장소(monomint.runner.v1)와 분리된 새 키 하나뿐
  assert.match(OPENING_SRC, /var KEY_NEVER = 'monomint\.runner\.open'/);
  assert.strictEqual((OPENING_SRC.match(/localStorage\.setItem/g) || []).length, 1);
});
