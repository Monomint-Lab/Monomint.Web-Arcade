/* 고양이 상자 v1.3.0 연출·손맛·마감 — node --test tools/monomint/tests/catbox_v130.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const app = path.join(__dirname, '../../../apps/21-cat-box');
const E = require(path.join(app, 'engine.js'));
const read = (f) => fs.readFileSync(path.join(app, f), 'utf8');

test('v1.3.0: fits() lists exactly the cells a tap would accept', () => {
  const st = E.STAGES[2], P = E.make(3, 9), none = P.map(() => null);
  const shape = P[0].shape;
  const got = E.fits(st.W, st.H, none, shape);
  let brute = 0;
  for (let y = 0; y < st.H; y++) for (let x = 0; x < st.W; x++) {
    const ok = !!E.fitAt(st.W, st.H, none, shape, x, y, null);
    if (ok) brute++;
    assert.strictEqual(got.some((c) => c[0] === x && c[1] === y), ok, x + ',' + y);
  }
  assert.ok(brute > 0 && got.length === brute);
  const full = P.map((p) => p.sol);
  assert.deepStrictEqual(E.fits(st.W, st.H, full, shape), []);
});

test('v1.3.0: badge() gives perfect / clean / none', () => {
  assert.strictEqual(E.badge(0, 0), 'perfect');
  assert.strictEqual(E.badge(undefined, undefined), 'perfect');
  assert.strictEqual(E.badge(0, 1), 'clean');
  assert.strictEqual(E.badge(0, 2), 'clean');
  assert.strictEqual(E.badge(1, 0), '');
  assert.strictEqual(E.badge(2, 1), '');
});

test('v1.3.0: KO and EN dictionaries carry the same keys and the new copy', () => {
  const box = {}; new Function('window', read('i18n.js'))(box);
  const ko = Object.keys(box.MM_I18N.ko).sort(), en = Object.keys(box.MM_I18N.en).sort();
  assert.deepStrictEqual(ko, en);
  for (const k of ['coach.title', 'coach.titleSel', 'coach.sub', 'coach.subSel', 'badge.perfect', 'badge.perfectSub',
    'badge.clean', 'badge.cleanSub', 'best.new', 'best.line', 'g.perfect']) {
    assert.ok(box.MM_I18N.ko[k], 'ko ' + k);
    assert.ok(box.MM_I18N.en[k], 'en ' + k);
  }
  assert.match(box.MM_I18N.ko['share.text'], /🐾/);
  assert.match(box.MM_I18N.en['share.text'], /🐾/);
  assert.strictEqual(box.MM_I18N.ko['badge.perfect'], '완벽 수납!');
  assert.strictEqual(box.MM_I18N.en['badge.perfect'], 'Perfect pack!');
});

test('v1.3.0: first-3-seconds coach, win badge and best line are in the markup', () => {
  const html = read('index.html');
  assert.match(html, /id="coach"/);
  assert.match(html, /id="coachTitle"/);
  assert.match(html, /id="coachSub"/);
  assert.match(html, /id="winBadge"/);
  assert.match(html, /id="winBadgeTitle"/);
  assert.match(html, /id="winBest"/);
  assert.match(html, /id="stat" aria-live="polite"/);
  /* 꼬리말은 main 안으로 들어와 한 화면에 남는다 */
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  assert.match(main, /<footer class="foot">/);
  assert.doesNotMatch(html, /data-i18n="how"/);
  assert.match(read('guide.html'), /data-i18n="g\.perfect"/);
});

test('v1.3.0: v1.3.1 pill and style.css stamp, other files stay 1.3.0, QA rows agree', () => {
  const html = read('index.html'), guide = read('guide.html');
  for (const f of ['style.css?v=1.3.1', 'i18n.js?v=1.3.0', 'engine.js?v=1.3.0', 'chars.js?v=1.3.0', 'game.js?v=1.3.0']) assert.ok(html.includes(f), f);
  assert.ok(html.includes('>v1.3.1<'));
  assert.ok(guide.includes('>v1.3.1<') && guide.includes('style.css?v=1.3.1') && guide.includes('i18n.js?v=1.3.0'));
  assert.doesNotMatch(html + guide, /(?:style|i18n|engine|chars|game)\.js\?v=1\.[0-2]\./);
  assert.doesNotMatch(html + guide, /style\.css\?v=1\.[0-2]\./);
  const qa = fs.readFileSync(path.join(__dirname, '../../../tools/qa.py'), 'utf8');
  const qmd = fs.readFileSync(path.join(__dirname, '../../../QA.md'), 'utf8');
  assert.ok(qa.includes('"path": "apps/21-cat-box/", "label": "/apps/21-cat-box/", "pill": "v1.3.1"'));
  assert.ok(qa.includes('"path": "apps/21-cat-box/guide.html", "label": "/apps/21-cat-box/guide.html", "pill": "v1.3.1"'));
  assert.ok(qmd.includes('| 21 앱·21 가이드 pill | `v1.3.1` |'));
  assert.ok(qmd.includes('| 21 `style.css?v=` | `1.3.1` |'));
  assert.ok(qmd.includes('| 21 `i18n.js?v=` · `engine.js?v=` · `chars.js?v=` · `game.js?v=` | `1.3.0` |'));
  assert.match(read('CHANGELOG.md'), /## 21 고양이 상자 v1\.3\.1 — 2026-12-31/);
  assert.match(read('CHANGELOG.md'), /## 21 고양이 상자 v1\.3\.0 — 2026-12-30/);
});

test('v1.3.0: muting never builds an AudioContext, and all sounds share the guard', () => {
  const js = read('game.js');
  const sound = js.match(/function sound\(f0, f1, d, type\) \{[\s\S]*?\n  \}/)[0];
  const arp = js.match(/function arp\(list, step, d, type\) \{[\s\S]*?\n  \}/)[0];
  assert.ok(sound.indexOf('if (mute) { return; }') >= 0 && sound.indexOf('if (mute) { return; }') < sound.indexOf('ctx()'));
  assert.ok(arp.indexOf('if (mute) { return; }') >= 0 && arp.indexOf('if (mute) { return; }') < arp.indexOf('ctx()'));
  const ctxFn = js.match(/function ctx\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(ctxFn, /new \(window\.AudioContext \|\| window\.webkitAudioContext\)\(\)/);
  assert.strictEqual((js.match(/new \(window\.AudioContext/g) || []).length, 1, 'only ctx() constructs');
});

test('v1.3.0: placement, win and take-out reactions are wired', () => {
  const js = read('game.js');
  assert.match(js, /justPlaced = i;/);
  assert.match(js, /if \(!won\) \{ react\(i\); landFx\(i\); \}/);
  assert.match(js, /freshWin = true;/);
  assert.match(js, /function winFx\(\)/);
  assert.match(js, /celebrate\(\);/);
  assert.match(js, /winMeta = \{ badge: E\.badge\(softUsed \+ bigUsed, tookBack\), newBest: newBest, prevBest: prevBest \};/);
  assert.match(js, /tookBack\+\+;/);
  assert.match(js, /tb: tookBack/);
  assert.match(js, /classList\.add\('win-in'\)/);
  assert.match(js, /function updateCoach\(\)/);
  assert.match(js, /function refreshCan\(\)/);
  assert.match(js, /function dragPreview\(cx, cy\)/);
  assert.match(js, /is-gold/);
  assert.match(js, /best\.new/);
  /* 먼저 놓인 고양이만 튀게: 무한 plop 금지 */
  assert.doesNotMatch(read('style.css'), /#board \.cat \{ animation: plop/);
});

test('v1.3.0: styles keep unique keyframes and honour prefers-reduced-motion', () => {
  const css = read('style.css');
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
  assert.deepStrictEqual(names.filter((n, i) => names.indexOf(n) !== i), [], 'duplicate keyframes');
  for (const n of ['cb-thud', 'cb-yay', 'cb-tail', 'cb-ear', 'cb-puff', 'cb-fete', 'cb-sheet-pop', 'cb-badge-pop', 'cb-bump', 'cb-deal']) {
    assert.ok(names.includes(n), n);
  }
  for (const sel of ['.cb-coach', '.cell.can', '.cell.pre', '.cell.bad', '.cb-badge.is-gold', '.sheet.win-in', '.cb-tail', '.cb-ears']) assert.ok(css.includes(sel), sel);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \* \{ animation: none !important; transition: none !important; \} \.bit, \.puff, \.fete \{ display: none; \} \}/);
  assert.match(css, /\.mm-share button \{ flex: 1 1 100px; width: auto; white-space: nowrap; \}/);
});

test('v1.3.0: cats got a wagging tail, twitching ears and per-cat blink timing (no new image files)', () => {
  const chars = read('chars.js');
  assert.match(chars, /class="cb-tail"/);
  assert.match(chars, /class="cb-ears"/);
  assert.match(chars, /class="eye" style="animation-delay:/);
  assert.deepStrictEqual(fs.readdirSync(app).sort(),
    ['CHANGELOG.md', 'chars.js', 'engine.js', 'game.js', 'guide.html', 'i18n.js', 'index.html', 'style.css']);
});
