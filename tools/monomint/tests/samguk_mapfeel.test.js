'use strict';
// 15 삼국 대행진 v1.25.0 — the map answers one tap, locked places speak, the map is drawn richer.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;

test('v1.25.0 or later: version in code, page pill and every ?v= agree', () => {
  assert.ok(/^1\.(2[5-9]|[3-9]\d)\.\d+$/.test(E.VERSION), E.VERSION);
  assert.strictEqual(U.VERSION, E.VERSION);
  assert.ok(H.includes('<span class="mm-pill">v' + E.VERSION + '</span>'));
  const vs = (H.match(/(?:src|href)="[a-z0-9]+\.(?:js|css)\?v=[^"]+/g) || []);
  assert.ok(vs.length >= 7 && vs.every((s) => s.endsWith('?v=' + E.VERSION)), vs.join(' '));
});

test('one tap: a pressed map button keeps its centring, so the release lands on the same button', () => {
  // the shared press style sets transform: translateY(2px); on a map button that dropped translate(-50%, -50%)
  // and moved the button ~22px under the finger, so a tap needed a second try
  const rules = C.match(/\.stages \.stage-btn[^{]*:active[^{]*\{[^}]*\}/g) || [];
  assert.ok(rules.length >= 2, 'map buttons have their own press rules');
  rules.forEach((r) => assert.ok(/transform:\s*translate\(-50%, -50%\)/.test(r), r));
  assert.ok(/\.stages \.stage-btn\.is-on \{[^}]*transform: translate\(-50%, -50%\)/.test(C), 'the picked button stays centred');
});

test('locked places answer a tap and tell which place opens them (KO/EN)', () => {
  assert.ok(!/b\.disabled = !open/.test(G), 'locked map buttons are not disabled');
  assert.ok(G.includes("b.setAttribute('aria-disabled', open ? 'false' : 'true')"));
  assert.ok(G.includes('function mapLocked(') && G.includes("t('mapLocked'"));
  assert.ok(H.includes('id="mapToast"') && H.includes('id="ctaPick"') && H.includes('id="chProg"'));
  for (const k of ['mapLocked', 'ctaPick']) {
    assert.ok(D.ko[k] && D.en[k], k);
    assert.ok(D.ko[k].includes('{name}') && D.en[k].includes('{name}'), k);
  }
});

test('tap near a place on the map picks the nearest open one', () => {
  assert.ok(/\$\('histMap'\)\.addEventListener\('click'/.test(G));
  assert.ok(G.includes('function pickStage('));
});

test('richer map drawn in code: fields, ranges, forests, fog, land colours, our flag', () => {
  const body = G.slice(G.indexOf('function mpDefs('), G.indexOf('function renderStart('));
  for (const fn of ['mpFarm', 'mpMount', 'mpForests', 'mpCloud', 'mpBanner']) assert.ok(body.includes('function ' + fn + '('), fn);
  assert.ok(body.includes("id: 'mapTerr'") && body.includes("id: 'mapFog'"));
  assert.ok(!/\.(png|jpe?g|webp|gif)/.test(body), 'no picture files');
});

test('only two loops: the next-place pulse and the 출진 sheen (owner asked for bling), both off with reduced motion', () => {
  const block = C.slice(C.indexOf('v1.25.0 지도 새 단장'));
  const loops = (block.match(/animation:[^;]*infinite/g) || []).map((x) => x.split(' ')[1]).sort();
  assert.deepStrictEqual(loops, ['bmSheen', 'sbPulse'], loops.join(' | '));
  assert.ok(/not \(prefers-reduced-motion: no-preference\)[\s\S]*is-next::after/.test(block), 'the pulse stops with reduced motion');
  assert.ok(/not \(prefers-reduced-motion: no-preference\) \{ \.btn-main::after \{ animation: none;/.test(block), 'the sheen stops with reduced motion');
});

test('노획: with bounty on, felling a foe feeds the player (capped); off, nothing; foes never get it', () => {
  for (const on of [true, false]) {
    const b = new E.Battle({ seed: 1, bounty: on, mine: ['spear', 'archer'], theirs: ['spear', 'archer'] });
    b.sides[0].food = 100; b.sides[1].food = 100;
    const foe = b.deploy(1, 0), mine = b.deploy(0, 0);
    const f0 = b.sides[0].food, f1 = b.sides[1].food;
    b.damage(mine, foe, 1e6, 0);
    const got = b.sides[0].food - f0;
    if (on) { assert.ok(got > 0 && got <= 12, 'player got ' + got); assert.ok(b.events.some((e) => e.k === 'bounty' && e.side === 0 && e.n === got)); }
    else assert.strictEqual(got, 0);
    b.damage(foe, mine, 1e6, 1);
    assert.strictEqual(b.sides[1].food, f1, 'the enemy side gets no bounty');
  }
  assert.ok(D.ko.loot.includes('{n}') && D.en.loot.includes('{n}'));
});

test('군영 강화: camp levels raise start food, food speed and cannon charge for my side only, clamped', () => {
  const base = new E.Battle({ seed: 1, mine: ['spear'], theirs: ['spear'] });
  const up = new E.Battle({ seed: 1, mine: ['spear'], theirs: ['spear'], myCamp: { start: 2, rate: 5, cannon: 99 } });
  assert.strictEqual(up.sides[0].food - base.sides[0].food, 2 * E.CAMP.start.per);
  assert.ok(up.sides[0].foodMul > base.sides[0].foodMul);
  assert.ok(up.sides[0].cannonS < base.sides[0].cannonS);
  assert.strictEqual(E.campOf({ cannon: 99 }).cannon, E.CAMP.cannon.max);
  assert.strictEqual(up.sides[1].food, base.sides[1].food, 'the enemy side is untouched');
  assert.strictEqual(up.sides[1].cannonS, base.sides[1].cannonS);
  assert.strictEqual(E.campCost(0), 60);
  for (const k of ['camp.title', 'camp.start', 'camp.rate', 'camp.cannon', 'camp.up', 'camp.done']) assert.ok(D.ko[k] && D.en[k], k);
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(html.includes('id="campList"') && html.includes('id="campBox"'));
});

test('피해 숫자: hits on one soldier close together merge into one number', () => {
  assert.ok(/o\.k === 'num' && o\.uid === e\.uid/.test(G) && /near\.n \+= e\.n/.test(G));
});

test('지역 설명: holding a flag shows a place card, a long press does not pick, reduced motion still gets a reveal', () => {
  const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(H.includes('id="mapPeek"'));
  assert.ok(/function mapPeekShow\(/.test(G) && /if \(b\.peeked\) \{ b\.peeked = false; return; \}/.test(G));
  for (const k of ['peek.field', 'peek.foe', 'peek.now', 'peek.stars', 'peek.lock']) assert.ok(D.ko[k] && D.en[k], k);
  assert.ok(G.includes("' is-calm'") && C.includes('.g-reveal.is-calm'), 'a still reveal when motion is reduced');
  assert.ok(!/한 줄로만/.test(D.ko['field.canyon.desc']), 'the canyon is three files now');
});
