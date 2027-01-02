// node --test tools/monomint/tests/dodgerush_v150.test.js
// 08 닷지 러시 v1.5.0 — 네온 레인 오프닝 · 드라이빙 루프 BGM · 디자인 고도화.
// 규칙·속도·스폰·히트박스·판정·점수·저장 키는 v1.4.0 그대로인지, 오프닝·BGM·소리 가드가 약속대로 도는지 본다.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '08-dodge-rush');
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
test('v1.5.1: pill·?v=·가이드·CHANGELOG가 같은 버전을 말한다', () => {
  assert.match(HTML, /<span class="mm-pill hud-pill">v1\.5\.1<\/span>/);
  for (const f of ['style.css', 'opening.css', 'game.js', 'audio.js', 'opening.js', 'i18n.js']) {
    assert.match(HTML, new RegExp(f.replace('.', '\\.') + '\\?v=1\\.5\\.1'), f);
  }
  assert.match(GUIDE, /<span class="mm-pill">v1\.5\.1<\/span>/);
  assert.match(GUIDE, /닷지 러시 GUIDE v1\.5\.1/);
  assert.match(read('CHANGELOG.md'), /^# 닷지 러시 CHANGELOG\n\n## v1\.5\.1 \(2027-01-02\)/);
});

test('v1.5.1: 카운트다운 중에도 포커스를 잃으면 멈추고 예약된 시작을 지운다', () => {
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

test('v1.5.0: 오프닝·BGM·디자인 고도화가 가이드와 대응한다', () => {
  assert.match(GUIDE, /오프닝/);
  assert.match(GUIDE, /배경 음악/);
  assert.match(GUIDE, /다시 안 보기/);
  assert.match(GUIDE, /건너뛰기/);
  assert.match(read('style.css'), /v1\.5\.0 — 깊이감 있는 레인\/속도선\/유리 HUD\/버튼 베벨 디자인 고도화/);
});

/* ---------- 2. 오프닝 마크업 ---------- */
test('v1.5.0: 오프닝 마크업 — 전체 화면 대화상자·타이틀·시작하기·건너뛰기·다시 안 보기', () => {
  assert.match(HTML, /<section class="dr-open" id="opening" role="dialog" aria-modal="true" aria-labelledby="openTitle"/);
  for (const id of ['openStars', 'openTitle', 'openStart', 'openSkip', 'openNever']) {
    const hits = HTML.match(new RegExp('id="' + id + '"', 'g')) || [];
    assert.strictEqual(hits.length, 1, id);
  }
  assert.match(HTML, /id="openStart"[^>]*data-i18n="open\.start">시작하기</);
  assert.match(HTML, /id="openSkip"[^>]*data-i18n="open\.skip">건너뛰기</);
  assert.match(HTML, /id="openNever"[^>]*>.*data-i18n="open\.never">다시 안 보기</);
  assert.match(HTML, /id="opening"[^>]*\bhidden\b/);
  // 오프닝 제목은 h2 — 게임의 h1("차선은 늘고, 속도는 빨라진다.")은 하나만 남는다
  assert.strictEqual((HTML.match(/<h1\b/g) || []).length, 1);
  assert.match(HTML, /<h2 class="dr-open-title" id="openTitle" data-i18n="open\.title">닷지 러시<\/h2>/);
  // 새 이미지 파일 0장 — 오프닝은 CSS·SVG만 쓴다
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
  assert.strictEqual(d.ko['open.title'], '닷지 러시');
  assert.strictEqual(d.en['open.title'], 'Dodge Rush');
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

function fakeEl(id) {
  const listeners = {};
  const attrs = {};
  const el = {
    id, hidden: false, checked: false, children: [], textContent: '',
    attrs,
    setAttribute: (k, v) => { attrs[k] = String(v); },
    removeAttribute: (k) => { delete attrs[k]; },
    hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire: (ev, e) => (listeners[ev] || []).forEach((fn) => fn(e || { preventDefault() {} })),
    focus: () => {},
  };
  el.classList = fakeClassList();
  let html = '';
  Object.defineProperty(el, 'innerHTML', {
    get: () => html,
    set: (v) => { html = String(v); el.children = new Array((html.match(/class="dr-star"/g) || []).length); },
  });
  return el;
}

function bootOpening(opts) {
  opts = opts || {};
  const els = {
    opening: fakeEl('opening'), openStars: fakeEl('openStars'),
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
    DodgeAudio: { bgm: (on) => { win.bgmCalls = (win.bgmCalls || []).concat([on]); return on; } },
    bgmCalls: [],
  };
  win.window = win;
  vm.runInNewContext(OPENING_SRC, win);
  return { win, doc, docListeners, els, app, store, sess, timers, events, DO: win.DodgeOpening };
}

test('v1.5.0: 첫 진입에 오프닝이 뜨고 별빛 28점을 만들며 스크롤을 잠근다', () => {
  const t = bootOpening();
  assert.strictEqual(t.DO.isOpen(), true);
  assert.strictEqual(t.els.opening.hidden, false);
  assert.strictEqual(t.DO.stars, 28);
  assert.strictEqual(t.DO.KEY_NEVER, 'monomint.dodgerush.open');
  assert.strictEqual(t.sess['monomint.dodgerush.opSess'], '1');
  assert.strictEqual(t.doc.documentElement.classList.contains('dr-open-lock'), true);
  assert.strictEqual(t.app.hasAttribute('inert'), true);
  assert.strictEqual((t.els.openStars.innerHTML.match(/class="dr-star"/g) || []).length, 28);
});

test('v1.5.0: 같은 세션에서는 다시 뜨지 않고, 다시 안 보기는 새 키 monomint.dodgerush.open=0 으로 남는다', () => {
  const t = bootOpening({ session: { 'monomint.dodgerush.opSess': '1' } });
  assert.strictEqual(t.DO.isOpen(), false);
  assert.strictEqual(t.els.opening.hidden, true);

  const t2 = bootOpening({ local: { 'monomint.dodgerush.open': '0' } });
  assert.strictEqual(t2.DO.isOpen(), false);

  const t3 = bootOpening();
  t3.els.openNever.checked = true;
  t3.els.openSkip.fire('click');
  assert.strictEqual(t3.els.opening.classList.contains('is-out'), true);
  assert.strictEqual(t3.doc.documentElement.classList.contains('dr-open-lock'), false);
  assert.strictEqual(t3.store['monomint.dodgerush.open'], '0');
  assert.strictEqual(t3.win.bgmCalls.length, 0);
  t3.timers[t3.timers.length - 1].fn();
  assert.strictEqual(t3.els.opening.hidden, true);
  assert.strictEqual(t3.app.hasAttribute('inert'), false);
  assert.strictEqual(t3.events[0].type, 'dodgerush:opening-closed');
  assert.strictEqual(t3.events[0].detail.reason, 'skip');
  assert.strictEqual(t3.events[0].detail.never, true);
  assert.strictEqual(t3.DO.isOpen(), false);
  assert.strictEqual(t3.store['monomint.dodgerush.v1'], undefined, '기존 저장 키는 건드리지 않는다');
});

test('v1.5.0: 시작하기는 BGM을 켜고 start 이벤트를 보내며, Esc는 건너뛰기로 닫는다', () => {
  const t = bootOpening();
  t.els.openStart.fire('click');
  assert.deepStrictEqual(t.win.bgmCalls, [true]);
  t.timers[t.timers.length - 1].fn();
  assert.strictEqual(t.events[0].detail.reason, 'start');
  assert.strictEqual(t.events[0].detail.never, false);
  assert.strictEqual(t.store['monomint.dodgerush.open'], undefined);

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
    this.sampleRate = 44100;
    this.createGain = () => node();
    this.createOscillator = () => node();
    this.createBiquadFilter = () => node();
    this.createBuffer = (ch, len) => ({ getChannelData: () => new Float32Array(len) });
    this.createBufferSource = () => node();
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

test('v1.5.0: BGM은 128 BPM · 8마디(32박 = 15초) 무한 루프이고 베이스·아르페지오·리드·킥·햇이 들어 있다', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  assert.strictEqual(Sfx.BGM.BPM, 128);
  assert.strictEqual(Sfx.BGM.BARS, 8);
  assert.strictEqual(Sfx.BGM.BEATS, 32);
  assert.strictEqual(Sfx.BGM.LOOP_SEC, 15);
  const score = Sfx.bgmScore();
  assert.ok(score.length > 200, 'score has ' + score.length + ' events');
  const voices = new Set(score.map((e) => e.voice));
  for (const v of ['m', 'a', 'b', 'k', 'h']) assert.ok(voices.has(v), 'voice ' + v);
  for (const e of score) {
    assert.ok(e.beat >= 0 && e.beat < 32, 'beat ' + e.beat);
    assert.ok(e.f > 30 && e.f < 12000, 'freq ' + e.f);
    assert.ok(e.len > 0 && e.len <= 4, 'len ' + e.len);
  }
  a.restore();
});

test('v1.5.0: 음소거면 어떤 소리 호출도 AudioContext를 만들지 않는다(생성 0회)', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  Sfx.setMuted(true);
  Sfx.unlock();
  Sfx.whoosh();
  Sfx.graze(3, false);
  Sfx.orb(false);
  Sfx.shield();
  Sfx.block();
  Sfx.smash();
  Sfx.combo(4);
  Sfx.fever();
  Sfx.feverEnd();
  Sfx.newBest();
  Sfx.stage();
  Sfx.count(false);
  Sfx.crash();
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

test('v1.5.0: 효과음 API 이름은 v1.4.0 그대로이고, 모든 효과음이 muted 검사를 unlock보다 먼저 한다', () => {
  const a = freshAudio({ n: 0 });
  const names = ['unlock', 'setMuted', 'isMuted', 'orb', 'shield', 'block', 'smash', 'graze', 'combo',
    'fever', 'feverEnd', 'newBest', 'stage', 'count', 'crash', 'whoosh', 'bgm', 'isBgm'];
  for (const k of names) {
    assert.strictEqual(typeof a.Sfx[k], 'function', k);
  }
  const fx = ['orb', 'shield', 'block', 'smash', 'graze', 'combo', 'fever', 'feverEnd', 'newBest', 'stage', 'count', 'crash', 'whoosh'];
  for (const k of fx) {
    const body = AUDIO_SRC.slice(AUDIO_SRC.indexOf('    ' + k + ': function'));
    const chunk = body.slice(0, body.indexOf('\n    },') + 1);
    assert.ok(chunk.indexOf('if (muted) return') >= 0 && chunk.indexOf('if (muted) return') < chunk.indexOf('unlock()'), k + ': muted guard order');
  }
  a.restore();
});

/* ---------- 5. v1.4.0 규칙·저장 키 보존 ---------- */
test('v1.5.0: 규칙·속도·스폰·히트박스·점수·저장 키는 v1.4.0 그대로다', () => {
  assert.match(GAME, /var STORE = 'monomint\.dodgerush\.v1'/);
  for (const line of [
    'var LANES_BY_STAGE = [3, 4, 5];', 'var STAGE_AFTER_MS = 20000;', 'var STAGE_SPEED = 55;',
    'var SPAWN_BASE = 900, SPAWN_MIN = 360, SPAWN_STEP = 60, SPAWN_EVERY = 8;',
    'var SPEED_BASE = 360, SPEED_MAX = 760, SPEED_STEP = 25, SPEED_EVERY = 5;',
    'var ORB_EVERY = 2600;', 'var SHIELD_CHANCE = 0.08;', 'var INVINCIBLE_MS = 1000;',
    'var BAR_H = 18;', 'var PLAYER_FROM_BOTTOM = 0.15;', 'var HIT_BAND = 14;',
    'var PTS_GRAZE = 5;', 'var PTS_ORB = 3;', 'var FEVER_CHAIN = 8;', 'var FEVER_MS = 5000;',
  ]) assert.ok(GAME.includes(line), line);
  // save()는 v1.4.0과 같은 네 필드만 쓴다
  assert.match(GAME, /localStorage\.setItem\(STORE, JSON\.stringify\(\{ best: S\.best, stage: S\.bestStage, plays: S\.plays, muted: S\.muted \}\)\)/);
  // 오프닝이 걷히면 start 이벤트에만 첫 판을 시작한다
  assert.match(GAME, /dodgerush:opening-closed/);
  assert.match(GAME, /d\.reason === 'start' && S\.state === 'idle'/);
  // 시작할 때 BGM을 켜는 곳은 startRun
  assert.match(GAME, /if \(Sfx\) \{ Sfx\.unlock\(\); if \(Sfx\.bgm\) Sfx\.bgm\(true\); \}/);
  // 오프닝 전용 저장 키는 게임 저장소(monomint.dodgerush.v1)와 분리된 새 키 하나뿐
  assert.match(OPENING_SRC, /var KEY_NEVER = 'monomint\.dodgerush\.open'/);
  assert.strictEqual((OPENING_SRC.match(/localStorage\.setItem/g) || []).length, 1);
});
