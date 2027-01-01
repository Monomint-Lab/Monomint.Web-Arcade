/* 03 5초 감각 챌린지 v1.4.0 — 크로노그래프 디자인 · 오프닝 · 자체 합성 BGM 검사
   node --test tools/monomint/tests/fivesec_v140.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../../..');
const APP = path.join(ROOT, 'apps/03-five-sec');
const read = (f) => fs.readFileSync(path.join(APP, f), 'utf8');
const html = read('index.html');
const css = read('style.css');
const game = read('game.js');
const audio = read('audio.js');
const i18n = read('i18n.js');
const guide = read('guide.html');
const openingJs = read('opening.js');
const openingCss = read('opening.css');
const VER = '1.4.1'; // 2027-01-02: 오프닝 건너뛰기·다시 안 보기 44px 수리로 v1.4.1


test('versions agree: pill, ?v=, snapshot, qa.py, QA.md, guide, CHANGELOG', () => {
  assert.ok(html.includes('<span class="st-ver mm-pill">v' + VER + '</span>'), 'index pill');
  for (const f of ['style.css', 'game.js', 'audio.js', 'i18n.js', 'opening.css', 'opening.js']) {
    assert.ok(html.includes(f + '?v=' + VER), 'cache-buster ' + f);
  }
  assert.ok(game.includes("version: '" + VER + "'"), 'snapshot version');
  assert.ok(guide.includes('<span class="mm-pill">v' + VER + '</span>'), 'guide pill');
  assert.ok(guide.includes('GUIDE v' + VER), 'guide footer');
  const qa = fs.readFileSync(path.join(ROOT, 'tools/qa.py'), 'utf8');
  assert.ok(qa.includes('"path": "apps/03-five-sec/", "label": "/apps/03-five-sec/", "pill": "v' + VER + '"'));
  assert.ok(qa.includes('"path": "apps/03-five-sec/guide.html", "label": "/apps/03-five-sec/guide.html", "pill": "v' + VER + '"'));
  const qmd = fs.readFileSync(path.join(ROOT, 'QA.md'), 'utf8');
  assert.ok(qmd.includes('| 03 앱·03 가이드 pill | `v' + VER + '` |'));
  assert.ok(qmd.includes('`opening.css?v=` · `opening.js?v=`'));
  const ch = read('CHANGELOG.md');
  assert.ok(ch.includes('## v' + VER + ' ('), 'app CHANGELOG section');
});

test('opening markup: dialog, start/skip/never, dial ticks, dust, reduced motion, scroll lock', () => {
  assert.match(html, /<section class="fs-open" id="opening" role="dialog" aria-modal="true"[^>]*hidden>/);
  for (const id of ['openStart', 'openSkip', 'openNever', 'openDust', 'openTicks', 'openTitle']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(html.includes('data-i18n="open.start"') && html.includes('data-i18n="open.never"') && html.includes('data-i18n="open.skip"'));
  assert.ok(/prefers-reduced-motion: reduce/.test(openingCss), 'reduced motion rule');
  assert.ok(/html\.fs-open-lock[^{]*\{[^}]*overflow:\s*hidden/.test(openingCss), 'scroll lock');
  assert.ok(/\.fs-open\[hidden\]\s*\{\s*display:\s*none/.test(openingCss), 'hidden wins over grid');
  assert.ok(/5s linear infinite/.test(openingCss), '5-second infinite sweep');
  assert.ok(/fs-open-mote/.test(openingCss) && /fs-open-spark/.test(openingCss), 'particles & sparks');
});

test('opening.js: own key, skipped for challenge/daily links, Esc/Tab, event', () => {
  assert.ok(openingJs.includes("var KEY = 'fivesec.opening';"));
  const openCode = openingJs.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const k of ['fivesec.best', 'fivesec.stats', 'fivesec.daily', 'fivesec.streak', 'fivesec.a11y', 'fivesec.muted']) {
    assert.ok(!openCode.includes(k), 'must not touch existing key ' + k);
  }
  assert.ok(openingJs.includes("e.key === 'Escape'"), 'Esc closes');
  assert.ok(openingJs.includes("e.key !== 'Tab'"), 'Tab trap');
  assert.ok(openingJs.includes("fivesec:opening-closed"));
  assert.ok(openingJs.includes("param('challenge') !== null") && openingJs.includes("param('mode') === 'daily'"));

  delete require.cache[require.resolve(path.join(APP, 'opening.js'))];
  const FO = require(path.join(APP, 'opening.js'));
  assert.equal(FO.KEY, 'fivesec.opening');
  const store = {};
  globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  globalThis.location = { search: '' };
  assert.equal(FO.shouldShow(), true, 'first visit shows opening');
  globalThis.location = { search: '?challenge=20' };
  assert.equal(FO.shouldShow(), false, 'challenge link skips opening');
  globalThis.location = { search: '?mode=daily' };
  assert.equal(FO.shouldShow(), false, 'daily link skips opening');
  globalThis.location = { search: '' };
  store['fivesec.opening'] = '0';
  assert.equal(FO.shouldShow(), false, '다시 안 보기 hides opening');
  delete globalThis.localStorage; delete globalThis.location;
});

test('audio.js: BGM/opening loops are exactly 5.000s and the muted/gesture guards hold', () => {
  delete require.cache[require.resolve(path.join(APP, 'audio.js'))];
  const Sfx = require(path.join(APP, 'audio.js'));
  for (const fn of ['unlock', 'countdown', 'stopResult', 'heartbeat', 'tick', 'blindNotice', 'exact', 'errorCue', 'newBest', 'fever', 'dailyClear', 'bgmStart', 'bgmStop', 'openingMusic', 'isBgmOn', 'isOpeningMusicOn', 'setMuted', 'isMuted']) {
    assert.equal(typeof Sfx[fn], 'function', fn);
  }
  const bgmStep = Number(audio.match(/var BGM_STEP = ([0-9.]+)/)[1]);
  const bgmSteps = Number(audio.match(/var BGM_STEPS = ([0-9]+)/)[1]);
  assert.ok(Math.abs(bgmStep * bgmSteps - 5) < 1e-9, 'BGM loop = 5.000s');
  const openStep = Number(audio.match(/var OPEN_STEP = ([0-9.]+)/)[1]);
  const openSteps = Number(audio.match(/var OPEN_STEPS = ([0-9]+)/)[1]);
  assert.ok(Math.abs(openStep * openSteps - 5) < 1e-9, 'opening loop = 5.000s');
  /* 음소거 가드: getContext는 음소거일 때 null, unlock은 음소거일 때 곧바로 반환 */
  assert.match(audio, /function getContext\(\) \{\s*if \(isMuted\) return null;/);
  assert.match(audio, /function unlock\(\) \{\s*if \(isMuted\) return;/);
  /* 모듈을 불러오는 것만으로는 AudioContext를 만들지 않는다 */
  assert.ok(!/new AudioCtx\(\)/.test(audio.replace(/ctx = new AudioCtx\(\);/, '')), 'only getContext constructs AudioContext');
  /* node(브라우저 밖)에서 소리 함수를 불러도 던지지 않는다 */
  Sfx.setMuted(true);
  assert.equal(Sfx.isMuted(), true);
  Sfx.bgmStart(); Sfx.openingMusic(true); Sfx.exact(); Sfx.errorCue(-120); Sfx.stopResult('MISS'); Sfx.bgmStop(); Sfx.openingMusic(false);
  assert.equal(Sfx.isBgmOn(), false);
  assert.equal(Sfx.isOpeningMusicOn(), false);
});

test('game.js keeps v1.3.0 timing/rules/keys and wires the v1.4.0 opening + audio', () => {
  for (const line of [
    'var TARGET_TIME_MS = 5000;', 'var BLIND_TIME_MS = 2000;', 'var MAX_TIMEOUT_MS = 9000;',
    'var COUNT_STEP = 620;', 'var FEVER_COMBO = 3;', 'var GOOD_MAX_ERR = 300;',
    "var KEY_BEST = 'fivesec.best';", "var KEY_STATS = 'fivesec.stats';", "var KEY_DAILY = 'fivesec.daily';",
    "var KEY_STREAK = 'fivesec.streak';", "var KEY_A11Y = 'fivesec.a11y';"
  ]) assert.ok(game.includes(line), line);
  assert.ok(game.includes('Sfx.bgmStart()') && game.includes('Sfx.bgmStop()'));
  assert.ok(game.includes('Sfx.exact()') && game.includes('Sfx.errorCue(S.diffMs)'));
  assert.ok(game.includes("fivesec:opening-closed"));
  assert.ok(game.includes('buildDialTicks') && html.includes('id="dialTicks"') && html.includes('class="dial-target"'));
  assert.ok(/\.dial-tick\b/.test(css) && /\.dial-tick--major\b/.test(css));
});

test('i18n: opening keys exist in KO and EN', () => {
  for (const key of ['open.label', 'open.kicker', 'open.sub', 'open.start', 'open.never', 'open.skip']) {
    assert.equal((i18n.match(new RegExp("'" + key.replace('.', '\\.') + "'", 'g')) || []).length, 2, key + ' in ko + en');
  }
});
