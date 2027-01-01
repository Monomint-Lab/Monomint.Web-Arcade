// node --test tools/monomint/tests/chosung_v120.test.js
// 11 초성 스피드 60초 v1.2.0 — 몽환 초성 자모 카드 오프닝 · 퀴즈쇼 루프 BGM · 디자인 고도화.
// 규칙·판정·타이머·점수·저장 키는 v1.1.0 그대로인지, 오프닝·BGM·소리 가드가 약속대로 도는지 본다.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '11-chosung-speed');
const read = (f) => fs.readFileSync(path.join(APP, f), 'utf8');
const HTML = read('index.html');
const GUIDE = read('guide.html');
const GAME = read('game.js');
const AUDIO_SRC = read('audio.js');
const OPENING_SRC = read('opening.js');
const STYLE = read('style.css');
const OPENING_CSS = read('opening.css');

function dict() {
  const box = { window: {} };
  vm.runInNewContext(read('i18n.js'), box);
  return box.window.MM_I18N;
}

/* ---------- 1. 버전·문서 ---------- */
test('v1.2.0: pill·?v=·가이드·CHANGELOG가 같은 버전을 말한다', () => {
  assert.match(HTML, /<span class="mm-pill hud-pill">v1\.2\.0<\/span>/);
  for (const f of ['style.css', 'opening.css', 'game.js', 'audio.js', 'opening.js', 'i18n.js', 'words.js']) {
    assert.match(HTML, new RegExp(f.replace('.', '\\.') + '\\?v=1\\.2\\.0'), f);
  }
  assert.match(GUIDE, /<span class="mm-pill">v1\.2\.0<\/span>/);
  assert.match(GUIDE, /초성 스피드 60초 GUIDE v1\.2\.0/);
  assert.match(read('CHANGELOG.md'), /^# 초성 스피드 60초 CHANGELOG\n\n## v1\.2\.0 \(2026-12-31\)/);
});

test('v1.2.0: 오프닝·BGM·디자인 고도화가 가이드와 대응한다', () => {
  assert.match(GUIDE, /오프닝/);
  assert.match(GUIDE, /배경 음악/);
  assert.match(GUIDE, /다시 안 보기/);
  assert.match(GUIDE, /건너뛰기/);
  assert.match(STYLE, /v1\.2\.0 — 에나멜 자모 타일 · 광택 타이머 링 · 유리 HUD\/입력 카드 · 결과 메달 카드/);
  for (const cls of ['.clock::before', '.tile::before', '.answer {', '.result-top::before', '.chip::before', '.hud {']) {
    assert.ok(STYLE.includes(cls), cls);
  }
});

/* ---------- 2. 오프닝 마크업 ---------- */
test('v1.2.0: 오프닝 마크업 — 전체 화면 대화상자·타이틀·시작하기·건너뛰기·다시 안 보기', () => {
  assert.match(HTML, /<section class="cs-open" id="opening" role="dialog" aria-modal="true" aria-labelledby="openTitle"/);
  for (const id of ['openCards', 'openDust', 'openTitle', 'openStart', 'openSkip', 'openNever']) {
    const hits = HTML.match(new RegExp('id="' + id + '"', 'g')) || [];
    assert.strictEqual(hits.length, 1, id);
  }
  assert.match(HTML, /id="openStart"[^>]*data-i18n="open\.start">시작하기</);
  assert.match(HTML, /id="openSkip"[^>]*data-i18n="open\.skip">건너뛰기</);
  assert.match(HTML, /id="openNever"[^>]*>.*data-i18n="open\.never">다시 안 보기</);
  assert.match(HTML, /id="opening"[^>]*\bhidden\b/);
  // 오프닝 제목은 h2 — 게임의 h1("초성 스피드 60초")은 하나만 남는다
  assert.strictEqual((HTML.match(/<h1\b/g) || []).length, 1);
  assert.match(HTML, /<h2 class="cs-open-title" id="openTitle" data-i18n="open\.title">초성 스피드 60초<\/h2>/);
  // 새 이미지 파일 0장 — 오프닝은 CSS만 쓴다
  assert.doesNotMatch(OPENING_CSS, /url\(/);
  assert.doesNotMatch(OPENING_SRC, /\.(png|jpe?g|webp|gif|mp3|wav|ogg)/i);
});

test('v1.2.0: KO/EN 사전에 오프닝 문구가 같은 키로 들어 있다', () => {
  const d = dict();
  assert.deepStrictEqual(Object.keys(d.ko).sort(), Object.keys(d.en).sort());
  for (const k of ['open.label', 'open.title', 'open.sub', 'open.note', 'open.start', 'open.never', 'open.skip']) {
    assert.ok(d.ko[k], 'ko ' + k);
    assert.ok(d.en[k], 'en ' + k);
    assert.doesNotMatch(d.en[k], /[\uac00-\ud7a3]/, 'en has Hangul: ' + k);
  }
  assert.strictEqual(d.ko['open.title'], '초성 스피드 60초');
  assert.strictEqual(d.en['open.title'], 'Chosung Speed 60');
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
    id, hidden: false, checked: false, children: [], innerHTML: '', textContent: '',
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
    set: (v) => { html = String(v); el.children = new Array((html.match(/class="cs-(card|mote)/g) || []).length); },
  });
  return el;
}

function bootOpening(opts) {
  opts = opts || {};
  const els = {
    opening: fakeEl('opening'), openCards: fakeEl('openCards'), openDust: fakeEl('openDust'),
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
  const mediaReduce = !!opts.reduced;
  const win = {
    document: doc,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    sessionStorage: { getItem: (k) => (k in sess ? sess[k] : null), setItem: (k, v) => { sess[k] = String(v); } },
    matchMedia: () => ({ matches: mediaReduce }),
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init && init.detail; },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => { fn(); return 1; },
    ChosungAudio: { bgm: (on) => { win.bgmCalls = (win.bgmCalls || []).concat([on]); return on; } },
    bgmCalls: [],
  };
  win.window = win;
  vm.runInNewContext(OPENING_SRC, win);
  return { win, doc, docListeners, els, app, store, sess, timers, events, CO: win.ChosungOpening };
}

test('v1.2.0: 첫 진입에 오프닝이 뜨고 자모 카드 8장·빛가루 20점을 만들며 스크롤을 잠근다', () => {
  const t = bootOpening();
  assert.strictEqual(t.CO.isOpen(), true);
  assert.strictEqual(t.els.opening.hidden, false);
  assert.strictEqual(t.CO.cards, 8);
  assert.strictEqual(t.CO.dust, 20);
  assert.strictEqual(t.CO.KEY_NEVER, 'monomint.chosung.open');
  assert.strictEqual(t.sess['monomint.chosung.opSess'], '1');
  assert.strictEqual(t.doc.documentElement.classList.contains('cs-open-lock'), true);
  assert.strictEqual(t.app.hasAttribute('inert'), true);
  const cardsHtml = t.els.openCards.innerHTML;
  assert.strictEqual((cardsHtml.match(/class="cs-card /g) || []).length, 8);
  assert.strictEqual((t.els.openDust.innerHTML.match(/class="cs-mote"/g) || []).length, 20);
  // 히어로 자모 ㅊ·ㅅ이 들어가고 민트/골드 두 빛이 섞인다
  assert.match(cardsHtml, />ㅊ</);
  assert.match(cardsHtml, />ㅅ</);
  assert.match(cardsHtml, /cs-card--mint/);
  assert.match(cardsHtml, /cs-card--gold/);
});

test('v1.2.0: 같은 세션에서는 다시 뜨지 않고, 다시 안 보기는 새 키 monomint.chosung.open=0 으로 남는다', () => {
  const t = bootOpening({ session: { 'monomint.chosung.opSess': '1' } });
  assert.strictEqual(t.CO.isOpen(), false);
  assert.strictEqual(t.els.opening.hidden, true);

  const t2 = bootOpening({ local: { 'monomint.chosung.open': '0' } });
  assert.strictEqual(t2.CO.isOpen(), false);

  const t3 = bootOpening();
  t3.els.openNever.checked = true;
  t3.els.openSkip.fire('click');
  assert.strictEqual(t3.els.opening.classList.contains('is-out'), true);
  assert.strictEqual(t3.doc.documentElement.classList.contains('cs-open-lock'), false);
  assert.strictEqual(t3.app.hasAttribute('inert'), false);
  assert.strictEqual(t3.store['monomint.chosung.open'], '0');
  assert.strictEqual(t3.win.bgmCalls.length, 0);
  assert.strictEqual(t3.events[0].type, 'chosung:opening-closed');
  assert.strictEqual(t3.events[0].detail.reason, 'skip');
  assert.strictEqual(t3.events[0].detail.never, true);
  t3.timers[t3.timers.length - 1].fn();
  assert.strictEqual(t3.els.opening.hidden, true);
  assert.strictEqual(t3.CO.isOpen(), false);
  assert.strictEqual(t3.store['monomint.chosung.v1'], undefined, '기존 저장 키는 건드리지 않는다');
  // 오프닝 전용 새 키는 하나뿐
  assert.match(OPENING_SRC, /var KEY_NEVER = 'monomint\.chosung\.open'/);
  assert.strictEqual((OPENING_SRC.match(/localStorage\.setItem/g) || []).length, 1);
});

test('v1.2.0: 시작하기는 BGM을 켜고 같은 클릭 안에서 start 이벤트를 보내며, Esc는 건너뛰기로 닫는다', () => {
  const t = bootOpening();
  t.els.openStart.fire('click');
  assert.deepStrictEqual(t.win.bgmCalls, [true]);
  assert.strictEqual(t.events[0].detail.reason, 'start');
  assert.strictEqual(t.events[0].detail.never, false);
  assert.strictEqual(t.events[0].type, 'chosung:opening-closed');
  assert.strictEqual(t.store['monomint.chosung.open'], undefined);
  t.timers[t.timers.length - 1].fn();
  assert.strictEqual(t.els.opening.hidden, true);
  assert.strictEqual(t.CO.isOpen(), false);

  const t2 = bootOpening();
  let prevented = false;
  const kd = t2.docListeners.keydown || [];
  assert.ok(kd.length >= 1, 'document keydown listener registered');
  kd[0]({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.strictEqual(prevented, true);
  assert.strictEqual(t2.events[0].detail.reason, 'skip');
  t2.timers[t2.timers.length - 1].fn();
  assert.strictEqual(t2.els.opening.hidden, true);
  // 포커스는 오프닝 안에서만 돈다: Tab을 누르면 오프닝 컨트롤 안에서 움직인다
  const t3 = bootOpening();
  const tab = t3.docListeners.keydown[0];
  t3.doc.activeElement = t3.els.openSkip;
  let tabbed = false;
  tab({ key: 'Tab', preventDefault() { tabbed = true; } });
  assert.strictEqual(tabbed, true);
  // 두 번째 닫기 호출은 무시한다
  t3.events.length = 0;
  t3.els.openSkip.fire('click');
  t3.els.openStart.fire('click');
  assert.strictEqual(t3.events.length, 1);
});

test('v1.2.0: 움직임 줄이기에서는 닫는 지연 없이 바로 닫힌다', () => {
  const t = bootOpening({ reduced: true });
  t.els.openSkip.fire('click');
  assert.strictEqual(t.timers[t.timers.length - 1].ms, 0);
  t.timers[t.timers.length - 1].fn();
  assert.strictEqual(t.els.opening.hidden, true);
});

/* ---------- 4. audio.js — BGM 악보·소리 가드 ---------- */
function fakeAudioContext(counter) {
  const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param(), start() {}, stop() {} });
  return function FakeAudioContext() {
    counter.n += 1;
    this.currentTime = 0;
    this.state = 'running';
    this.destination = {};
    this.sampleRate = 8000;
    this.createGain = () => node();
    this.createOscillator = () => node();
    this.createBuffer = (ch, len) => ({ getChannelData: () => new Float32Array(len) });
    this.createBufferSource = () => node();
    this.createBiquadFilter = () => node();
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

test('v1.2.0: BGM은 124 BPM · 16마디(64박 ≈ 31초) 무한 루프이고 리드·스타브·베이스·킥·스네어·셰이커가 들어 있다', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  assert.strictEqual(Sfx.BGM.BPM, 124);
  assert.strictEqual(Sfx.BGM.BARS, 16);
  assert.strictEqual(Sfx.BGM.BEATS, 64);
  assert.ok(Math.abs(Sfx.BGM.LOOP_SEC - 64 * 60 / 124) < 0.001);
  assert.ok(Sfx.BGM.LOOP_SEC > 30 && Sfx.BGM.LOOP_SEC < 32);
  const score = Sfx.bgmScore();
  assert.ok(score.length > 300, 'score has ' + score.length + ' events');
  const voices = new Set(score.map((e) => e.voice));
  for (const v of ['lead', 'chord', 'bass', 'kick', 'snare', 'hat']) assert.ok(voices.has(v), 'voice ' + v);
  for (const e of score) {
    assert.ok(e.beat >= 0 && e.beat < 64, 'beat ' + e.beat);
    assert.ok(e.len > 0 && e.len <= 2, 'len ' + e.len);
    if (e.voice === 'lead' || e.voice === 'chord' || e.voice === 'bass') {
      assert.ok(e.f > 30 && e.f < 4200, 'freq ' + e.f);
    }
  }
  // 멜로디는 마디마다 정확히 4박 — 16마디가 64박에 빈틈없이 붙는다
  const lead = score.filter((e) => e.voice === 'lead');
  let expectBeat = 0;
  for (const e of lead) {
    assert.ok(Math.abs(e.beat - expectBeat) < 1e-9, 'lead gap at ' + e.beat + ' expected ' + expectBeat);
    expectBeat += e.len;
  }
  assert.strictEqual(expectBeat, 64);
  // 마지막 박은 다음 루프 첫 박(0박)으로 이어진다
  assert.ok(lead[lead.length - 1].beat + lead[lead.length - 1].len <= 64 + 1e-9);
  a.restore();
});

test('v1.2.0: 음소거면 어떤 소리 호출도 AudioContext를 만들지 않는다(생성 0회)', () => {
  const c = { n: 0 };
  const a = freshAudio(c);
  const Sfx = a.Sfx;
  Sfx.setMuted(true);
  Sfx.unlock();
  Sfx.count(); Sfx.go();
  Sfx.correct(1, false); Sfx.correct(6, true);
  Sfx.bonus(); Sfx.fever(); Sfx.hint(); Sfx.key(); Sfx.typo();
  Sfx.pass(); Sfx.wrong(); Sfx.tick(); Sfx.newBest(); Sfx.fanfare(); Sfx.end();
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
  // 예약 콜백을 한 번 돌려도 오류 없이 다음 음을 잡는다
  a.timers.get(1)();
  // 음소거하면 루프를 멈추고(재생 중 아님), 풀면 같은 컨텍스트로 이어서 울린다
  Sfx.setMuted(true);
  assert.strictEqual(Sfx.isBgm(), false);
  assert.strictEqual(a.timers.size, 0);
  assert.strictEqual(c.n, 1, 'muting never creates a context');
  Sfx.setMuted(false);
  assert.strictEqual(Sfx.isBgm(), true);
  assert.strictEqual(a.timers.size, 1);
  Sfx.bgm(false);
  assert.strictEqual(Sfx.isBgm(), false);
  assert.strictEqual(a.timers.size, 0);
  Sfx.setMuted(true);
  assert.strictEqual(Sfx.bgm(true), false);
  assert.strictEqual(c.n, 1, 'context is reused, never rebuilt');
  a.restore();
});

test('v1.2.0: 효과음 API 이름은 v1.1.0 그대로이고, 음소거 검사가 컨텍스트 생성보다 먼저다', () => {
  const a = freshAudio({ n: 0 });
  for (const k of ['unlock', 'setMuted', 'isMuted', 'bgm', 'isBgm', 'count', 'go', 'correct', 'bonus', 'fever', 'hint', 'key', 'typo', 'pass', 'wrong', 'tick', 'newBest', 'fanfare', 'end']) {
    assert.strictEqual(typeof a.Sfx[k], 'function', k);
  }
  assert.match(AUDIO_SRC, /function unlock\(\) \{\n\s*if \(muted\) return null;\n\s*var c = getContext\(\);/);
  assert.match(AUDIO_SRC, /function tone\(freq, duration, type, gain, rampTo, delay\) \{\n\s*if \(muted\) return;\n\s*var c = getContext\(\);/);
  assert.match(AUDIO_SRC, /if \(!bgmOn \|\| muted\) return false;/, 'startLoop stops before making a context');
  assert.match(AUDIO_SRC, /if \(muted\) \{ bgmOn = false; return false; \}/, 'bgm(true) stops when muted');
  a.restore();
});

/* ---------- 5. v1.1.0 규칙·저장 키 보존 ---------- */
test('v1.2.0: 규칙·타이머·점수·저장 키는 v1.1.0 그대로다', () => {
  assert.match(GAME, /var STORE = 'monomint\.chosung\.v1'/);
  for (const line of [
    'var LIMIT = 60000;', 'var COUNT_MS = 3000;', 'var PASS_COST = 3000;', 'var BONUS_EVERY = 5;',
    'var BONUS = 3000;', 'var FEVER_AT = BONUS_EVERY;', 'var FEVER_BONUS = 1;', 'var HINT_MS = 6000;',
    'var HURRY_MS = 5000;', 'var GUARD_MS = 260;', 'var AGAIN_MS = 450;', 'var MISSED_MAX = 8;',
  ]) assert.ok(GAME.includes(line), line);
  // save()는 v1.1.0과 같은 네 필드만 쓴다(새 키를 이 저장소에 섞지 않는다)
  assert.match(GAME, /localStorage\.setItem\(STORE, JSON\.stringify\(\{ best: S\.best, plays: S\.plays, total: S\.total, muted: S\.muted \}\)\);/);
  // 오프닝이 걷히면 start 이벤트에만 판을 시작한다
  assert.match(GAME, /chosung:opening-closed/);
  assert.match(GAME, /d\.reason === 'start' && S\.state === 'idle'/);
  // 판을 시작할 때 BGM을 켜는 곳은 startRound 한 곳
  assert.match(GAME, /if \(Sfx\) \{ Sfx\.unlock\(\); if \(Sfx\.bgm\) Sfx\.bgm\(true\); \}/);
  // 스피커 버튼은 끌 때 먼저 음소거한다(음소거 상태에서 컨텍스트를 만들지 않는다)
  assert.match(GAME, /Sfx\.setMuted\(S\.muted\);\s+\/\* 끌 때는 먼저/);
  // 타이머 링은 renderClock이 --p만 갱신한다
  assert.match(GAME, /clockEl\.style\.setProperty\('--p', pct\.toFixed\(1\)\)/);
  assert.match(STYLE, /conic-gradient\(from -90deg, var\(--ring\) calc\(var\(--p\) \* 1%\)/);
});
