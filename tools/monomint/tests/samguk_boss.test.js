'use strict';
// 15 삼국 대행진 v1.27.0 — 대장전: on a chapter's last place the enemy commander is a boss with a roar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const E = require(path.join(APP, 'engine.js'));
const U = require(path.join(APP, 'units.js'));
const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
global.window = global.window || {};
require(path.join(APP, 'i18n.js'));
const D = global.window.MM_I18N;

test('v1.27.0 or later', () => { assert.ok(/^1\.(2[7-9]|[3-9]\d)\.\d+$/.test(E.VERSION)); assert.ok(H.includes('<span class="mm-pill">v' + E.VERSION + '</span>')); });

test('a boss battle makes the commander tougher and it roars, shoving my front back', () => {
  const plain = new E.Battle({ seed: 1, mine: ['spear', 'archer'], theirs: ['caocao', 'spear'] });
  const boss = new E.Battle({ seed: 1, boss: 'caocao', mine: ['spear', 'archer'], theirs: ['caocao', 'spear'] });
  for (const b of [plain, boss]) { b.sides[0].food = b.sides[1].food = 9999; }
  const p = plain.deploy(1, 0), q = boss.deploy(1, 0);
  assert.ok(!p.boss && q.boss && q.maxHp === Math.round(p.maxHp * E.BOSS_HP));
  assert.ok(boss.events.some((e) => e.k === 'bossIn' && e.id === 'caocao'));
  assert.strictEqual(plain.bossUid, undefined, 'no boss without cfg.boss');
  for (let i = 0; i < 4; i++) boss.deploy(0, 0);
  let roars = 0, downs = 0;
  for (let i = 0; i < 1200 && !boss.over; i++) { boss.step(1 / 20); roars += boss.events.filter((e) => e.k === 'bossRoar').length; downs += boss.events.filter((e) => e.k === 'bossDown').length; boss.events.length = 0; }
  assert.ok(roars >= 1, 'the boss roars');
  assert.ok(downs <= 1);
  const two = new E.Battle({ seed: 1, boss: 'caocao', mine: ['spear'], theirs: ['caocao'] });
  two.sides[1].food = 9999; two.deploy(1, 0); two.sides[1].slots[0].ready = 0; const second = two.deploy(1, 0);
  assert.ok(second, 'a second one could go out');
  assert.ok(!second.boss, 'only the first one out is the boss');
});

test('the page starts boss battles only on last places, with a cut-in and a health bar, in both languages', () => {
  assert.ok(G.includes("boss: isBossStage(stage.n) ? pickBoss(stage.theirs) : null"));
  assert.ok(/function isBossStage\(n\)/.test(G));
  assert.ok(H.includes('id="bossBar"') && H.includes('id="bossCut"'));
  for (const k of ['bossFight', 'bossRoar', 'bossDown', 'bossBar', 'bossCutTag']) assert.ok(D.ko[k] && D.en[k], k);
});

test('장수 진화: stars past Lv10 raise my hero only, cost shards and coins, and show next to the level', () => {
  assert.deepStrictEqual(E.starCost(0), { shards: 10, coins: 600 });
  assert.deepStrictEqual(E.starCost(2), { shards: 30, coins: 2400 });
  const a = new E.Battle({ seed: 1, mine: ['guanyu'], theirs: ['guanyu'], myLevels: { guanyu: 10 } });
  const b = new E.Battle({ seed: 1, mine: ['guanyu'], theirs: ['guanyu'], myLevels: { guanyu: 10 }, myStars: { guanyu: 3 } });
  for (const x of [a, b]) x.sides[0].food = x.sides[1].food = 9999;
  const ua = a.deploy(0, 0), ub = b.deploy(0, 0);
  assert.ok(Math.abs(ub.maxHp - ua.maxHp * (1 + E.STAR_STEP * 3)) <= 2, ub.maxHp + ' vs ' + ua.maxHp);
  assert.ok(ub.maxHp > ua.maxHp && ub.star === 3 && !ua.star);
  assert.strictEqual(b.deploy(1, 0).maxHp, a.deploy(1, 0).maxHp, 'the enemy gets nothing');
  assert.ok(/function lvTxt\(id\) \{ var n = starOf\(id\); return t\('lv', \{ n: lvOf\(id\) \}\)/.test(G), 'the level label adds stars without calling itself');
  assert.ok(G.includes('myStars: rec.star') && /function starUp\(id\)/.test(G));
  for (const k of ['starTitle', 'starUp', 'starDone', 'starShard', 'starNeedLv']) assert.ok(D.ko[k] && D.en[k], k);
});

test('처음 3판: stage 3 opens gentler than 4, and after-win tips point at 모집 · 편성 · 군영 once each', () => {
  const p1 = E.paceFor({ n: 1 }), p3 = E.paceFor({ n: 3 }), p4 = E.paceFor({ n: 4 });
  assert.ok(p3.vanguard < p1.vanguard && p3.vanguard > p4.vanguard, 'stage 3 sits between');
  assert.ok(p3.sally > p1.sally && p3.sally < p4.sally);
  assert.ok(H.includes('id="navTip"') && H.includes('id="navTipOk"'));
  assert.ok(/var NAV_TIPS = \[\{ st: 1, id: 'gachaBtn'/.test(G) && G.includes("id: 'hubTeam'") && G.includes("id: 'keepTile'"));
  assert.ok(G.includes('guide: Math.max(0, Math.min(3,'), 'the record keeps how many tips were seen');
  for (const k of ['navTip.recruit', 'navTip.team', 'navTip.camp', 'navTip.ok']) assert.ok(D.ko[k] && D.en[k], k);
});

test('v1.28.0 고칠 곳: troop colours, fixed wide menu, folded treasures, stats that grow, strengthen after a win, tuned stratagems', () => {
  const T = fs.readFileSync(path.join(APP, 'toon.js'), 'utf8'), C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  assert.ok(/^1\.(2[89]|[3-9]\d)\.\d+$/.test(E.VERSION));
  assert.ok(/var TROOP_TONE = \{/.test(T) && T.includes("robe: lt(NAT[nat].A, TROOP_TONE[id] || 1), hat: 'helm', hc: NAT[nat].A"), 'v1.29.0: a side wears its nation colour, each troop a shade of it');
  assert.ok(!T.includes('rx="6" ry="3.6" fill="\' + lt(P[1], .85)'), 'no ink-ringed road stones');
  assert.ok(C.includes('.stages .stage-btn.is-on.is-clear { background: url('), 'a picked cleared place keeps its banner');
  assert.ok(C.includes('.stages .stage-btn.is-locked.is-far::before'), 'far locks are smaller');
  assert.ok(H.includes('id="tresTile"') && H.includes('<div class="sub-pan" id="panTres" hidden>'), 'treasures have their own page (v1.33.2; before, a fold)');
  assert.ok(/function statNow\(k, d, mul\)/.test(G) && G.includes("el('i', 'hc-pot')"), 'stat bars follow the level');
  assert.ok(G.includes("$('strengthenBtn').hidden = false;"), 'strengthen shows after a win too');
  assert.strictEqual(E.SCHEMES.empty.stun, 5); assert.strictEqual(E.SCHEMES.chain.s, 12); assert.strictEqual(E.SCHEMES.morale.atk, 0.35);
  assert.ok(E.SCHEMES.supply.food < 35, 'the free one is the lightest');
  for (const k of ['tres.sum', 'strengthenN']) assert.ok(D.ko[k] && D.en[k], k);
});

test('v1.28.0 밸런스: levels are needed after the first three places, Guan Yu is no longer a team on his own, bonds are lighter', () => {
  const STAGES = Function('"use strict"; return ' + G.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
  const lv = (n) => STAGES.find((s) => s.n === n).lv;
  assert.strictEqual(E.LV_STEP, 0.1);
  assert.deepStrictEqual([1, 3, 4, 6, 8, 11, 12, 16, 24].map(lv), [1, 1, 2, 3, 4, 5, 5, 6, 6]);
  assert.ok(U.BY_ID.guanyu.hp <= 1700 && U.BY_ID.guanyu.atk <= 120, 'guan yu brought down to the other legends');
  assert.strictEqual(E.BONDS.find((b) => b.id === 'oath').atk, 0.1);
  const GD = fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
  for (const d of U.UNITS.filter((u) => u.tier !== 'soldier')) assert.ok(GD.includes('<b>' + d.ko + '</b></td>') && new RegExp('<b>' + d.ko + '</b></td>(?:<td>[^<]*</td>){3}<td>' + d.hp + '</td><td>' + d.atk + '</td>').test(GD), d.id + ' guide row matches');
  /* an unlevelled starter side stalls from place 8, the levelled one does not */
  const team = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer', 'cavalry'];
  const st = STAGES.find((s) => s.n === 8);
  const play = (l) => { let w = 0; for (let s = 1; s <= 20; s++) { const pace = E.paceFor(st), my = {}; team.forEach((id) => { my[id] = l; });
    const b = new E.Battle({ seed: s * 7 + 8, aiMine: true, bounty: true, mine: team, theirs: st.theirs, enemyNation: st.nation, vanguard: pace.vanguard, foeVanguard: pace.foeVanguard, sally: pace.sally,
      enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, myLevels: my, field: st.field, specials: true, bonds: true, schemes: ['supply'] });
    while (!b.over && b.t < 240) b.step(1 / 20); if (b.winner === 0) w++; } return w; };
  const w1 = play(1), wl = play(st.lv);
  assert.ok(w1 <= 6 && wl >= w1 + 4, 'place 8: Lv1 won ' + w1 + ' of 20, Lv' + st.lv + ' won ' + wl);
});

test('v1.29.0: motion follows the in-game switch, one colour per side, centred menu, 군량밭, three new fields in every chapter, stories', () => {
  const T = fs.readFileSync(path.join(APP, 'toon.js'), 'utf8'), C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D2 = window.MM_I18N;
  assert.ok(/^1\.(29|[3-9]\d)\.\d+$/.test(E.VERSION));
  assert.ok(G.includes("var OS_CALM = !!(window.matchMedia") && G.includes('var REDUCED = false, NOSHAKE = OS_CALM;') && G.includes('setCalm(rec.calm);'), 'the phone setting alone does not make the game still');
  assert.ok(G.includes('function kick(n) { if (!NOSHAKE)') && G.includes('if (flash > 0 && !NOSHAKE)'), 'but it does stop shakes and flashes');
  assert.ok(H.includes('id="pCalmBtn"') && D2.ko.calmLabel && D2.en.calmLabel, 'an in-game 움직임 줄이기 switch');
  assert.ok(C.includes('html.mm-calm .gm-roll') && !/@media \(prefers-reduced-motion: reduce\)/.test(C), 'game motion CSS follows the switch');
  assert.ok(G.includes("k: 'slash'") && G.includes("k: 'kring'"), 'slash crescent and fall ring');
  assert.ok(/var TROOP_TONE = \{/.test(T) && !/robe: '#/.test(T.slice(T.indexOf('var SOLDIER = {'), T.indexOf('var TROOP_TONE'))), 'no soldier overrides its side colour');
  assert.ok(C.includes('.app .bnav-item { grid-template-columns: minmax(0, 1fr);'), 'menu lines centre in the tile');
  assert.ok(!/둔전|군량밭/.test(D2.ko.farmTile) && D2.ko.farmTile.includes('군량창고') && !fs.readFileSync(path.join(APP, 'index.html'), 'utf8').includes('둔전'), '둔전 is now 군량밭');
  const STAGES = Function('"use strict"; return ' + G.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
  for (const f of ['plain', 'forest', 'marsh']) {
    assert.ok(E.FIELD_IDS.includes(f) && D2.ko['field.' + f] && D2.en['field.' + f + '.desc'], f);
    for (let ch = 1; ch <= 5; ch++) assert.ok(STAGES.some((s) => s.ch === ch && s.field === f), f + ' in chapter ' + ch);
  }
  for (let n = 1; n <= 24; n++) assert.ok(D2.ko['story.' + n + '.1'] && D2.en['story.' + n + '.2'], 'story ' + n);
  for (const u of U.UNITS.filter((x) => x.tier !== 'soldier')) assert.ok(D2.ko['bio.' + u.id] && D2.en['bio.' + u.id], 'bio ' + u.id);
  const GD = fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
  for (const st of STAGES) assert.ok(new RegExp('<tr><td>' + st.n + ' [^<]*</td><td>' + st.year + '</td><td>' + D2.ko['field.' + st.field] + '</td>(?:<td>[^<]*</td>){2}<td>' + st.lv + '</td></tr>').test(GD), 'guide row ' + st.n);
});

test('v1.30.0: every stat bar is the printed number out of the game-wide top, one grade scale; 군량창고', () => {
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D2 = window.MM_I18N;
  assert.ok(E.VERSION >= '1.30.0');
  assert.ok(!/function statRank|STAT_OF|U\.dps\(d\)/.test(G), 'no second scale left (rank or damage per second)');
  assert.ok(/function statNow\(k, d, mul\) \{\s*var grow = STAT_GROWS\[k\] \? GROW_MAX : 1/.test(G), 'one rule for all four bars');
  assert.ok(G.includes("[['hp', Math.round(d.hp * mul).toLocaleString()], ['atk', String(Math.round(d.atk * mul))]"), 'the bar and the printed number are the same value');
  for (const k of ['farmTile', 'farm', 'farmMax', 'coach.2', 'dm.farm']) {
    assert.ok(!/군량밭|둔전/.test(D2.ko[k]) && D2.ko[k].includes('군량창고'), 'ko ' + k);
    assert.ok(!/[Ff]arm/.test(D2.en[k]) && /[Gg]ranary/.test(D2.en[k]), 'en ' + k);
  }
  assert.ok(!fs.readFileSync(path.join(APP, 'index.html'), 'utf8').includes('군량밭'));
});

test('v1.31.0: the next-place ring traces the shield, full screen toggle, top bar stays with the back button', () => {
  assert.ok(E.VERSION >= '1.31.0');
  const CSS = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  const HTML = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');

  const ring = CSS.slice(CSS.indexOf('.stages .stage-btn.is-next:not(.is-locked)::after { inset: -6px'));
  assert.ok(ring.length && /border-radius: 0;[\s\S]*M1\.5 -1\.5H42\.5V37\.95L22 57\.17L1\.5 37\.95Z/.test(ring.slice(0, 700)), 'ring is the shield outline, not a circle');
  assert.ok(CSS.includes('.stages .stage-btn:focus-visible { outline: none; }'), 'no square focus box on the map');
  assert.ok(/id="fsBtn"/.test(HTML) && /id="pFsBtn"/.test(HTML), 'both full screen buttons');
  assert.ok(/requestFullscreen \|\| DOCEL\.webkitRequestFullscreen/.test(G) && G.includes("mapToast(t('fsHint'))"), 'API with fallback');
  assert.ok(/\.screen--roster > \.bar[^{]*\{ position: sticky; top: 0;/.test(CSS), 'back button bar stays');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D2 = window.MM_I18N;
  for (const k of ['a11y.fsOn', 'a11y.fsOff', 'fsHint', 'fsLabel']) assert.ok(D2.ko[k] && D2.en[k], k);

});

test('v1.31.0: each hero its own final form, grade-graded awakening, soldier lines evolve, admin stays, ten at once', () => {
  global.SamgukUnits = U;
  delete require.cache[require.resolve(path.join(APP, 'toon.js'))];
  const T = require(path.join(APP, 'toon.js'));
  const heroes = U.UNITS.filter((d) => d.tier !== 'soldier');
  const chars = heroes.map((d) => { assert.ok(T.EVO[d.id], 'evo ' + d.id); return T.EVO[d.id][0]; });
  assert.strictEqual(new Set(chars).size, heroes.length, 'every hero has its own banner character');
  for (const d of heroes) assert.ok(['flame', 'bolt', 'star', 'petal', 'wave'].includes(T.EVO[d.id][2]) && /^#[0-9A-F]{6}$/i.test(T.EVO[d.id][1]), d.id);
  const a = T.unitSvg('guanyu', 'shu', 5), b = T.unitSvg('zhangfei', 'shu', 5);
  assert.ok(a.includes('關') && b.includes('飛') && !a.includes('飛'), 'the banner shows the hero’s own character');
  assert.notStrictEqual(T.unitSvg('guanyu', 'shu', 4), T.unitSvg('zhangfei', 'shu', 4).replace(/zhangfei/g, 'guanyu'), 'awakened looks differ by hero');
  assert.ok(T.unitSvg('guanyu', 'shu', 4).includes('id="awr"') && !T.unitSvg('wangping', 'shu', 4).includes('id="awr"'), 'a legend’s awakening has the sun rays, a common one does not');
  assert.ok(/function lookOf\(lv, star\) \{ return lv >= E\.LV_MAX \? \(star >= E\.STAR_MAX \? 5 : 4\)/.test(G), 'look 5 at Lv10 ★3');
  assert.ok(G.includes('function lineFix(r)') && G.includes('lineCard(x.d)') && G.includes('setLineStage(id);'), 'one soldier per line, evolving takes its place');
  assert.ok(/function awake\(id\) \{ return lvOf\(id\) >= E\.LV_MAX && lastStage\(id\); \}/.test(G), 'only the last stage awakens');
  assert.ok(G.includes("ADMIN_FLAG = 'monomint.samguk.adminOn'") && G.includes('adminFill(') && G.includes('ADMIN_SHARDS'), 'admin mode stays and fills');
  assert.ok(G.includes('function gachaMulti(') && G.includes('G_MULTI_STEP = 110'), 'ten recruits on one board');
  assert.ok(G.includes("e.k === 'hit' && e.burn") && /if \(this\.burning\) ev\.burn = true;/.test(fs.readFileSync(path.join(APP, 'engine.js'), 'utf8')), 'burn ticks are drawn quietly');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D2 = window.MM_I18N;
  for (const k of ['evoTitle', 'evoSub', 'castTotal', 'lineOn', 'lineChosen', 'gachaTen', 'admin.leaveSure', 'admin.maxAll', 'admin.fresh', 'autoLockedCh1']) assert.ok(D2.ko[k] && D2.en[k], k);
});

test('v1.32.0: an opening and an ending of four scenes each, once, and again from the start screen', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D2 = window.MM_I18N;
  for (const p of ['op', 'ed']) for (let i = 1; i <= 4; i++) for (const k of ['k', 't', 'x']) assert.ok(D2.ko[p + '.' + i + '.' + k] && D2.en[p + '.' + i + '.' + k], p + '.' + i + '.' + k);
  for (const k of ['scene.next', 'scene.skip', 'scene.start', 'scene.end', 'scene.opAgain', 'scene.edAgain']) assert.ok(D2.ko[k] && D2.en[k], k);
  assert.ok(/opening: \[\{ art: 'chaos'[\s\S]*?\],\s*ending: \[\{ art: 'unity'/.test(G), 'four scenes each');
  /* v1.35.0: the MonoMint logo plays first, then the opening only if it has not been seen (nor in admin); page checks skip both */
  assert.ok(G.includes('function firstScreen() { if (!rec.opSeen && !ADMIN) showOpening(); }'), 'the opening plays once (v1.37.0: the video, the drawn scenes as its fallback)');
  assert.ok(/if \(!navigator\.webdriver\) \{\s*if \(window\.MonoMint\) window\.MonoMint\.play\(\{ sound: !rec\.muted && !document\.hidden \}\)\.then\(firstScreen\);\s*else firstScreen\(\);\s*\}/.test(G), 'after the logo; test browsers skip both');
  assert.ok(G.includes("if (won && first && !rt && stage.n === LAST) setTimeout(function () { if (current === 'result') showScenes('ending'); }"), 'the ending after the first win at the last place');
  assert.ok(G.includes('opSeen: !!r.opSeen, edSeen: !!r.edSeen'), 'both are remembered');
  assert.ok(H.includes('id="sceneOv"') && H.includes('id="opAgain"') && H.includes('id="edAgain"'), 'overlay and replay buttons');
  assert.ok(!/<img[^>]+src="[^"d]/.test(G.slice(G.indexOf('function sceneArt'), G.indexOf('var sceneOn'))), 'scenes are drawn in code');
});

test('v1.32.0: awakened flames and wings in the hero’s colour, soldier stages add gear, the opening shows final forms', () => {
  global.SamgukUnits = U;
  delete require.cache[require.resolve(path.join(APP, 'toon.js'))];
  const T = require(path.join(APP, 'toon.js'));
  const g = T.unitSvg('guanyu', 'shu', 4), f = T.unitSvg('zhugeliang', 'shu', 4);
  const flame = (svg) => (svg.match(/opacity="\.75" stroke="#FFF2B0"/) ? svg.match(/fill="(#[0-9a-f]{6})" opacity="\.75" stroke="#FFF2B0"/i)[1] : '');
  assert.ok(flame(g) && flame(f) && flame(g) !== flame(f), 'two legends burn in their own colours');
  const st = ['archer', 'crossbow', 'repeater', 'firearrow'].map((id) => T.unitSvg(id, 'shu', 1));
  assert.strictEqual(new Set(st).size, 4, 'each stage of a line looks different');
  assert.ok(st[3].includes('>蜀</text>') && !st[0].includes('>蜀</text>'), 'the last stage carries the nation banner');
  assert.ok(T.unitSvg('firearrow', 'shu', 4) !== T.unitSvg('halberdier', 'shu', 4).replace(/halberdier/g, 'firearrow'), 'last-stage soldiers awaken in their own colour');
  assert.ok(G.includes("sc.team ? lookFor(id, lvOf(id), starOf(id)) : 5));"), 'the opening shows final forms');
});

test('v1.33.0: an awakened hero is that hero’s own drawing made grander, with no shared horns or wings', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  global.SamgukUnits = U;
  delete require.cache[require.resolve(path.join(APP, 'toon.js'))];
  const T = require(path.join(APP, 'toon.js'));
  const src = fs.readFileSync(path.join(APP, 'toon.js'), 'utf8');
  assert.ok(!/var WING = \{|function tEvo\(|horn = 'M34 42/.test(src), 'the shared wing and horn templates are gone');
  const HOOD = 'M19 60 Q13 8 60 6 Q107 8 101 60', CAP = 'M36 37 Q32 6 44 -5 L76 -5', HELM = 'M21 50 Q20 6 60 4 Q100 6 99 50Z';
  for (const lk of [3, 4, 5]) {
    assert.ok(T.unitSvg('guanyu', 'shu', lk).includes(HOOD), 'Guan Yu keeps his hood at look ' + lk);
    assert.ok(T.unitSvg('zhugeliang', 'shu', lk).includes(CAP), 'Zhuge Liang keeps his scholar cap at look ' + lk);
    assert.ok(T.unitSvg('zhangfei', 'shu', lk).includes(HELM), 'Zhang Fei keeps his helmet at look ' + lk);
  }
  const zf = T.unitSvg('zhangfei', 'shu', 5);
  assert.ok(zf.includes('fill="#D23A2E"'), 'Zhang Fei keeps his own red plume when awakened');
  // the same headgear and weapon, two heroes: still two different drawings
  const a = T.unitSvg('zhugeliang', 'shu', 5), b = T.unitSvg('simayi', 'wei', 5);
  assert.notStrictEqual(a.replace(/[a-z]+\d+/g, ''), b.replace(/[a-z]+\d+/g, ''), 'two scholars differ');
  // scholars get no gold shoulders; the armoured do
  assert.ok(T.unitSvg('zhugeliang', 'shu', 4).split('<path').length < T.unitSvg('zhugeliang', 'shu', 5).split('<path').length, 'look 5 adds to look 4');
  assert.ok(src.includes("pd = d.awake ? (gen && !d.arm ? 0 : 'gold')"), 'only the armoured take gold shoulders');
  assert.ok(zf.includes('stroke="#F0C040"'), 'gold trim');
});

test('v1.33.0: 강화 and 설정 screens, the bottom menu, the phone back button, no battlefield preview', () => {
  const H2 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), G2 = fs.readFileSync(path.join(APP, 'game.js'), 'utf8'), C2 = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  const nav = H2.slice(H2.indexOf('<nav class="bnav"'), H2.indexOf('</nav>'));
  const order = ['gachaBtn', 'hubTeam', 'startBtn', 'keepTile', 'setBtn'].map((id) => nav.indexOf('id="' + id + '"'));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), 'bottom menu: 모집 · 편성 · 출진 · 강화 · 설정');
  assert.ok(!nav.includes('id="schemeBtn"'), '계략 left the bottom menu');
  const camp = H2.slice(H2.indexOf('id="campScreen"'), H2.indexOf('id="setScreen"'));
  assert.ok(camp.includes('id="campBox"') && camp.includes('id="schemeBtn"') && camp.includes('id="campBack"'), '강화 holds the camp, treasures and 계략');
  const set = H2.slice(H2.indexOf('id="setScreen"'), H2.indexOf('<!-- v1.12.0 출전 준비'));
  for (const id of ['soundBtn', 'vibeBtn', 'fsBtn', 'opAgain', 'edAgain', 'setBack']) assert.ok(set.includes('id="' + id + '"'), id + ' in 설정');
  assert.ok(set.includes('data-lang-slot'), 'language in 설정');
  const bar = H2.slice(H2.indexOf('id="startScreen"'), H2.indexOf('</div>', H2.indexOf('class="title"')));
  assert.ok(!/soundBtn|vibeBtn|fsBtn|data-lang-slot/.test(bar), 'the start screen top bar is the title alone');
  assert.ok(/\.screen--start \.bar \.brand \.title \{ white-space: nowrap;/.test(C2), 'the title stays on one line');
  assert.ok(!H2.includes('id="previewBox"') && !H2.includes('id="lbPrepTab"'), 'no battlefield preview, no camp tab in the lobby');
  assert.ok(G2.includes("$('keepTile').addEventListener('click', function () { show('camp'); });") && G2.includes("$('setBtn').addEventListener('click', function () { show('set'); });"), 'the menu opens the screens');
  assert.ok(G2.includes("window.addEventListener('popstate'") && G2.includes('function goBack()') && G2.includes('histSync();'), 'the phone back button goes back a screen');
  assert.ok(/\.detail \{ position: static; scroll-margin-top:/.test(C2), 'the codex detail is not pinned to the bottom');
  assert.ok(/#stageList \.stage-btn\.is-on:not\(\.is-locked\) \{/.test(C2), 'the chosen place stands out');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D3 = window.MM_I18N;
  for (const k of ['nav.set', 'nav.setSub', 'campTitle', 'setTitle', 'set.lang', 'set.sound', 'set.vibe', 'set.fs']) assert.ok(D3.ko[k] && D3.en[k], k);
  assert.strictEqual(D3.ko['nav.camp'], '강화');
});

test('v1.33.1: 장수 강화 inside 강화, reached from 편성', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const H2 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), G2 = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const camp = H2.slice(H2.indexOf('id="campScreen"'), H2.indexOf('id="setScreen"'));
  assert.ok(camp.indexOf('id="upBtn"') > 0 && camp.indexOf('id="upBtn"') < camp.indexOf('id="schemeBtn"'), '장수 강화 first in 강화');
  const prep = H2.slice(H2.indexOf('id="prepScreen"'), H2.indexOf('id="rosterScreen"'));
  assert.ok(prep.includes('id="prepUp"'), 'a 장수 강화 link in 편성');
  assert.ok(G2.includes("more.addEventListener('click', function () { popClose(); openUp(id, 'prep'); });"), 'the hero bubble in 편성 goes to 장수 강화');
  assert.ok(G2.includes("$('upBtn').addEventListener('click', function () { openUp(null, 'camp'); });") && G2.includes("else if (rosterFrom === 'camp') show('camp');"), '강화 opens it and back returns there');
  assert.ok(G2.includes("(where !== 'codex' || rosterMode !== 'up' || rec.owned[x.d.id])"), 'only held heroes in 장수 강화');
  assert.ok(G2.includes("if (have && canUp(d.id))") && G2.includes('function canUp(id)'), 'a mark on who can go up now');
  assert.ok(/function drawMap\(dt\) \{\n    if \(!mapCv\) return;/.test(G2), 'no preview canvas, no error on resize');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D4 = window.MM_I18N;
  for (const k of ['upTitle', 'upHint', 'upCan', 'upLine', 'upNone', 'ppUp', 'prepUp']) assert.ok(D4.ko[k] && D4.en[k], k);
});

test('v1.33.2: 강화 is a menu of five tiles, and 성채 · 군영 강화 · 보물 open pages of one shape', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const H2 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), G2 = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const camp = H2.slice(H2.indexOf('id="campScreen"'), H2.indexOf('id="subScreen"'));
  const tiles = ['upBtn', 'keepTile2', 'campTile', 'tresTile', 'schemeBtn'].map((id) => camp.indexOf('id="' + id + '"'));
  assert.ok(tiles.every((x, i) => x > 0 && (i === 0 || x > tiles[i - 1])), 'five tiles in order');
  assert.strictEqual((camp.match(/class="camp-tile[ "]/g) || []).length, 5, 'all five are the same kind of tile');
  assert.ok(!camp.includes('id="campList"') && !camp.includes('id="keepBtn"') && !camp.includes('id="tresList"'), 'the menu holds no upgrade rows itself');
  const sub = H2.slice(H2.indexOf('id="subScreen"'), H2.indexOf('id="setScreen"'));
  for (const id of ['subBack', 'subTitle', 'subCoins', 'panKeep', 'panCamp', 'panTres', 'keepBtn', 'keepPic', 'campList', 'tresList']) assert.ok(sub.includes('id="' + id + '"'), id + ' in the page');
  assert.strictEqual((sub.match(/<p class="sub-lead"/g) || []).length, 3, 'each page leads with one line');
  assert.strictEqual((sub.match(/class="sub-card/g) || []).length, 3, 'and one card');
  assert.ok(G2.includes("function openSub(k)") && G2.includes("$('subBack').addEventListener('click', function () { show('camp'); });") && G2.includes("sub: 'subBack'"), 'back returns to the menu');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D5 = window.MM_I18N;
  for (const k of ['keep.title', 'keep.d', 'keepTileLine', 'camp.lead', 'camp.start.s', 'camp.rate.s', 'camp.cannon.s']) assert.ok(D5.ko[k] && D5.en[k], k);
});

test('v1.33.2: an awakened treasure can be strengthened with coins, Lv0-5, a fifth more of its step each', () => {
  assert.strictEqual(E.TRES_UP_MAX, 5);
  assert.deepStrictEqual(E.treasureFx({ 1: 3 }), E.treasureFx({ 1: 3 }, {}), 'no upgrades, no change');
  assert.strictEqual(E.treasureFx({ 1: 3 }, { 1: 5 }).atk, 0.12, 'Lv5 doubles step 3 (6% → 12%)');
  assert.strictEqual(E.treasureFx({ 5: 1 }, { 5: 2 }).food, 14, 'food rounds to whole numbers');
  assert.strictEqual(E.treasureFx({ 4: 0 }, { 4: 5 }).castle, 0, 'a sleeping treasure gives nothing, upgraded or not');
  assert.deepStrictEqual(E.tresUpOf({ 1: 9, 2: -1, 3: '2' }), { 1: 5, 2: 0, 3: 2, 4: 0, 5: 0 }, 'levels are clamped');
  assert.strictEqual(E.tresUpCost(0), 300); assert.strictEqual(E.tresUpCost(4), 1500);
  const G2 = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  assert.ok(G2.includes('tresUp: E.tresUpOf(r.tresUp),') && G2.includes('myTresUp: rec.tresUp,') && G2.includes('function tresUp(tr)'), 'kept in the record, used in battle, bought on the page');
  assert.ok(G2.includes("ub.disabled = !lv || up >= E.TRES_UP_MAX;"), 'only an awakened treasure can be upgraded');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D6 = window.MM_I18N;
  for (const k of ['tres.upLv', 'tres.upBtn', 'tres.upMax', 'tres.upSleep', 'tres.upDone', 'tres.upSum']) assert.ok(D6.ko[k] && D6.en[k], k);
});

test('v1.33.3: evolution backgrounds by step and grade; flames behind an awakening only for 전설', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const G2 = fs.readFileSync(path.join(APP, 'game.js'), 'utf8'), C2 = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  assert.ok(G2.includes('function evoN(id)') && G2.includes("return n ? ' evo-' + n + ' evo-t-' + U.BY_ID[id].tier : '';"), 'step and grade as card classes');
  assert.ok((G2.match(/evoCls\((id|d\.id)\)/g) || []).length >= 5, 'on the codex, bench, both slot rows and the portrait');
  for (const n of [1, 2, 3]) assert.ok(new RegExp('\\.evo-' + n + ' \\{ --e1: #[0-9A-F]{6}; --e2: #[0-9A-F]{6};').test(C2), 'a colour for step ' + n);
  const cols = [1, 2, 3].map((n) => C2.match(new RegExp('\\.evo-' + n + ' \\{ --e1: (#[0-9A-F]{6}); --e2: (#[0-9A-F]{6})'))[2]);
  assert.strictEqual(new Set(cols).size, 3, 'three different colours');
  assert.ok(/\.app \.u-card\.evo-t-hero[^{]*\{\s*background: radial-gradient/.test(C2) && /\.app \.u-card\.evo-t-legend[^{]*\{\s*background:\s*radial-gradient/.test(C2), 'a soft light from 영웅, sparkles and more for 전설 (v1.33.4: no rays)');
  global.SamgukUnits = U;
  delete require.cache[require.resolve(path.join(APP, 'toon.js'))];
  const T = require(path.join(APP, 'toon.js'));
  const FL = 'M-27 74 Q-42 52 -30 30';
  assert.ok(T.unitSvg('caocao', 'wei', 4).includes(FL), '전설 keeps its flames');
  for (const id of ['huangzhong', 'pangtong', 'liaohua', 'firearrow']) for (const lk of [4, 5]) assert.ok(!T.unitSvg(id, 'shu', lk).includes(FL), id + ' ' + lk + ' has no flame behind');
  assert.ok(T.unitSvg('liaohua', 'shu', 4) !== T.unitSvg('pangtong', 'shu', 4).replace(/pangtong/g, 'liaohua'), '일반 and 희귀 differ');
});

test('v1.33.4: no ray fans or stripes on evolution and awakening (대표님), and the slot colour fills the slot', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const C2 = fs.readFileSync(path.join(APP, 'style.css'), 'utf8'), T2 = fs.readFileSync(path.join(APP, 'toon.js'), 'utf8');
  const evo = C2.slice(C2.indexOf('/* ---------- v1.33.3 진화 배경'));
  assert.ok(!/conic-gradient/.test(evo), 'no conic rays in the evolution backgrounds');
  assert.ok(/\.app \.slot\[class\*="evo-t-"\] \.art \{ background: transparent; \}/.test(C2), 'the slot picture panel is cleared');
  assert.ok(/\.evo-3 \{ --e1: #FFF8DC; --e2: #F2C55A;/.test(C2), 'step 3 is gold, not red');
  const last = (sel) => { const all = [...C2.matchAll(new RegExp('^' + sel.replace(/[.]/g, '\\.') + ' \\{[^}]*\\}', 'gm'))]; return all.length ? all[all.length - 1][0] : ''; };
  assert.ok(last('.aw-rays') && !/conic/.test(last('.aw-rays')), 'the awakening window has no spinning ray fan');
  assert.ok(last('.g-rays') && !/conic/.test(last('.g-rays')) && /animation: none/.test(last('.g-rays')), 'nor the recruit reveal');
  assert.ok(!/rays \+= 'M0 30 L'/.test(T2), 'no sun rays behind awakened figures');
});

test('v1.33.5: 전설 more dazzling (대표님) without rays: gold frame, gems, clouds, sheen, a jewelled crown and a gold awakening window', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const C2 = fs.readFileSync(path.join(APP, 'style.css'), 'utf8'), T2 = fs.readFileSync(path.join(APP, 'toon.js'), 'utf8'), G2 = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const blk = C2.slice(C2.indexOf('/* ---------- v1.33.5 전설 더 화려하게'));
  assert.ok(blk.length > 100 && !/conic-gradient/.test(blk), 'a 전설 block with no conic rays');
  assert.ok(/linear-gradient\(135deg, #FFF6C0[^)]*\) border-box/.test(blk), 'a gold gradient frame in the border');
  assert.ok(/\.aw-card\.aw-t-legend/.test(blk) && /'aw-card aw-t-' \+ U\.BY_ID\[id\]\.tier/.test(G2), 'the awakening window dresses by grade');
  assert.ok(/function tLegendCrown/.test(T2) && /sparks \+ tLegendCrown\(oc\)/.test(T2) && /if \(big\) o \+= tLegendCrown\(c\)/.test(T2), 'the jewelled crown and clouds on both 전설 looks');
  global.SamgukUnits = U;
  delete require.cache[require.resolve(path.join(APP, 'toon.js'))];
  const T = require(path.join(APP, 'toon.js')), cloud = 'Q-30 6 -28 -2';
  assert.ok(T.unitSvg('caocao', 'wei', 4).includes(cloud) && T.unitSvg('caocao', 'wei', 5).includes(cloud), '전설 clouds at looks 4 and 5');
  assert.ok(!T.unitSvg('zhangfei', 'shu', 4).includes(cloud) && !T.unitSvg('zhangfei', 'shu', 5).includes(cloud), 'not for 영웅');
});

test('v1.34.0: 대표님 seven fixes: treasure gauges, 장착, bond line-up, ten marbles, a smaller place card, a corner level, stronger effects', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8'), C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8'), I = fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8');
  // 1 보물: a labelled 강화 gauge whose five pips all fill at 강화 최대
  assert.ok(/tres-gauge--up' \+ \(up >= E\.TRES_UP_MAX \? ' is-max' : ''\)/.test(G) && /k < up \? 'is-on'/.test(G), 'the 강화 gauge');
  assert.ok(/\.tres-gauge--up\.is-max \.tres-pips i \{ background: linear-gradient/.test(C), 'gold at the top');
  // 2 계략: 장착, no 챙기기 left in Korean
  const ko = I.slice(0, I.indexOf("'schemeTake': 'Take'"));
  assert.ok(!/챙/.test(ko) && /'schemeTake': '장착하기'/.test(I), 'no 챙기기');
  // 3 인연: a tap lines the bond up
  assert.ok(/row\.addEventListener\('click', function \(\) \{ bondApply\(bd\); \}\)/.test(G) && /function bondApply\(bd\)/.test(G), 'bond tap');
  // 4 모집: ten marbles roll out, one per pull, in the grade's colour
  assert.ok(/el\('i', 'g-orb tier-' \+ r\.tier\)/.test(G) && /@keyframes g-orb-roll/.test(C) && /\.g-orb\.tier-legend/.test(C), 'marbles');
  // 5 지역 카드: narrower, the field's name only
  assert.ok(/\.map-peek \{ width: min\(230px/.test(C), 'smaller card (v1.34.1 changes its rows)');
  // 7 이펙트
  assert.ok(/var FX_BOOST = 1\.6/.test(G) && /n = Math\.round\(n \* FX_BOOST\)/.test(G) && /var FX_MAX = 240/.test(G), 'stronger effects');
});

test('v1.34.1: level beside the name, a place card with the story and the foe\'s generals only, treasure steps 1 → 2 → 3', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8'), C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  const D = { ko: {}, en: {} }; global.window = {}; delete require.cache[require.resolve(path.join(APP, 'i18n.js'))];
  const I = fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8');
  // 출전 카드: no badge on the picture, the level and stars in the name band
  assert.ok(!/className = 'lv'; lvl/.test(G) && /el\('i', 'd-lvs', 'Lv' \+ lvOf\(sl\.id\)\)/.test(G) && /'★'\.repeat\(starOf\(sl\.id\)\)/.test(G), 'level beside the name');
  // 지역 카드: no 지금 위치 or 전장 rows; every stage has a second sentence in both languages; the foe is nation + generals
  assert.ok(!/row\(t\('peek\.now'\)/.test(G) && !/row\(t\('peek\.field'\)/.test(G), 'no location or field rows');
  for (let n = 1; n <= 60; n++) assert.strictEqual((I.match(new RegExp("'stage\\." + n + "\\.more': '", 'g')) || []).length, 2, 'more ' + n);
  assert.ok(/t\('stage\.' \+ st\.n \+ '\.more'\)/.test(G) && /function foeGenerals\(n\)/.test(G), 'story and generals');
  const ko41 = /'stage\.41\.foe': '([^']*)'/.exec(I)[1], gen = /^(.+?)의 /.exec(ko41)[1];
  assert.strictEqual(gen, '이전·문빙');
  // 보물: three steps, the one it is at lit, the stars still needed
  assert.ok(/'tres-step' \+ \(lv === si \+ 1 \? ' is-now'/.test(G) && /t\('tres\.left'/.test(G) && /\.tres-step\.is-now \{/.test(C), 'treasure steps');
});

test('v1.34.2: the 전설 cards are back to the v1.33.4 look (대표님 "당초가 더 나은 듯"), the awakening window and crown stay', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8'), T = fs.readFileSync(path.join(APP, 'toon.js'), 'utf8');
  assert.ok(!/evo-t-legend::after/.test(C) && !/#3FD39A/.test(C), 'no corner gems');
  assert.ok(!/\.app \.u-card\.evo-t-legend, \.app \.slot\.evo-t-legend, \.app \.hc\.evo-t-legend \.hc-art \{\s*border: 3px solid transparent/.test(C), 'no gold-gradient border');
  assert.ok(/repeating-linear-gradient\(45deg, rgba\(255, 255, 255, \.22\)/.test(C) && /inset 0 0 0 6px #FFF6D2/.test(C), 'the v1.33.4 lattice and double gold frame');
  assert.ok(/\.aw-card\.aw-t-legend/.test(C) && /function tLegendCrown/.test(T), 'the window and crown stay');
  // 이름표 everywhere (대표님 "편성에서나 강화에서도, 국가별 색상과 함께"), and the hero card's level in its nation's colour, Lv over ★
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  assert.ok(/function nameTag\(id, have\)/.test(G) && (G.match(/appendChild\(nameTag\(/g) || []).length >= 4, 'slots, prep slots, codex/강화 and bench use the name tag');
  assert.ok(!/className = 'slot-lv'/.test(G) && !/el\('i', 'slot-lv'/.test(G), 'no level badge on the slot picture');
  assert.ok(/\.nat-shu \.nm-tag \{ background: #2F6B3A; \}/.test(C) && /\.nat-wu \.hc-lv \{ background: #9A2F25; \}/.test(C), 'nation colours');
  assert.ok(/el\('em', 'hc-lv', 'Lv' \+ lv\)/.test(G) && /\.hc-lv i \{ display: block;/.test(C), 'Lv over the stars');
});

test('v1.35.0: a hero in several bonds takes only the strongest (대표님 "중복이면 제일 센 거 하나만")', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const team = ['liubei', 'guanyu', 'zhangfei', 'zhaoyun', 'guanping', 'guanxing'];
  const act = E.bondsActive(team), by = (id) => act.find((x) => x.id === id);
  assert.ok(by('oath').on && by('tigers').on && by('guanclan').on, 'all three reached and each used by someone');
  assert.deepStrictEqual(by('oath').users.sort(), ['guanyu', 'liubei', 'zhangfei'], 'guan yu and zhang fei take the oath (+20%) over three tigers (+10%)');
  assert.deepStrictEqual(by('tigers').users, ['zhaoyun']);
  const b = new E.Battle({ seed: 3, mine: team, theirs: ['spear'] }), s = b.sides[0];
  assert.strictEqual(s.bondHp.guanyu, 0.1); assert.strictEqual(s.bondAtk.guanyu, 0.1);   // was hp 0.18, atk 0.25 stacked
  assert.strictEqual(s.bondAtk.zhaoyun, 0.1); assert.strictEqual(s.bondHp.guanping, 0.08);
  // a bond outshone for every member gives nothing, not even its team-wide part
  const t2 = ['zhugeliang', 'pangtong', 'simayi'], a2 = E.bondsActive(t2);
  assert.ok(a2.find((x) => x.id === 'rivals').on && a2.find((x) => x.id === 'phoenix').on, 'pang tong still uses phoenix');
  assert.deepStrictEqual(a2.find((x) => x.id === 'phoenix').users, ['pangtong']);
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  assert.ok(/E\.bondsActive\(rec\.team\)\.forEach/.test(G) && /' is-off'/.test(G) && /' is-other'/.test(G), 'cards show on, outshone and faded faces');
  assert.ok(H.includes('data-i18n="bondRule"'), 'the rule under the title');
});

test('v1.36.0: opening speech bubbles for all 180 battles, a mood for each kingdom, and the names Koreans and English readers use', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D3 = window.MM_I18N;
  const ST = Function('"use strict"; return ' + G.match(/var STORY = (\{[^\n]*\});/)[1])();
  const ALL = Function('"use strict"; return ' + G.match(/var STAGES = (\[[\s\S]*?\]);/)[1])()
    .concat(Function('"use strict"; return ' + G.match(/var EV_STAGES = (\[[\s\S]*?\]);/)[1])());
  assert.strictEqual(ALL.length, 180);
  for (const st of ALL) {
    const who = ST[st.n];
    assert.ok(who && U.BY_ID[who[0]] && U.BY_ID[who[1]], st.n + ' two speakers');
    assert.ok(st.theirs.includes(who[1]), st.n + ' the enemy speaker is in the enemy army');
    if (st.ev) assert.strictEqual(U.BY_ID[who[0]].nation, st.ev, st.n + ' our speaker is ' + st.ev);
    for (const lang of ['ko', 'en']) for (let k = 1; k <= 3; k++) assert.ok(D3[lang]['story.' + st.n + '.' + k], lang + ' story.' + st.n + '.' + k);
  }
  assert.ok(/function talkRow\(id, side, key\)/.test(G) && /rec\.talk\[n\] = 1/.test(G), 'bubbles, seen once per battle');
  const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8'), T = fs.readFileSync(path.join(APP, 'toon.js'), 'utf8');
  assert.ok(/\.st-bub\.is-foe \{ flex-direction: row-reverse;/.test(C) && /html\.mm-calm \.st-bub \{ animation: none; \}/.test(C), 'enemy on the right, still when calm');
  assert.ok(/var REALM = \{\n    shu:/.test(T) && /function realmMood\(realm, W, H\)/.test(T), 'a mood per kingdom');
  assert.ok(/function realmOf\(\) \{ return stage && stage\.ev \? stage\.ev : 'shu'; \}/.test(G), 'the story picks the mood');
  // words: 황건적의 난, 삼고초려, 북벌, 초선차전 … and Yellow Turban Rebellion, Peach Garden Oath, Chain Stratagem
  const ko = JSON.stringify(D3.ko), en = JSON.stringify(D3.en);
  assert.ok(!/누런 두건|노란 ?두건|북쪽 정벌|작은 패왕|짙은 안개 짚배|원융노/.test(ko), 'no word-for-word Korean');
  assert.ok(D3.ko['op.1.x'].includes('황건적의 난') && D3.ko['bio.zhugeliang'].includes('삼고초려') && D3.ko['combo.strawboats'] === '초선차전');
  assert.ok(D3.en['op.1.x'].includes('Yellow Turban Rebellion') && D3.en['op.2.t'] === 'The Peach Garden Oath' && D3.en['scheme.chain'] === 'Chain Stratagem');
});

test('v1.37.0: the opening is the 24-second video (대표님 "오프닝 교체야"), with skip, sound and the drawn scenes as a fallback', () => {
  assert.strictEqual(typeof E.VERSION, 'string');
  const V = path.join(APP, 'opening.mp4'), buf = fs.readFileSync(V);
  assert.ok(buf.length > 1e6 && buf.length < 8e6, 'one small video file: ' + buf.length);
  assert.strictEqual(buf.toString('latin1', 4, 8), 'ftyp');
  assert.ok(buf.indexOf('moov') < buf.indexOf('mdat'), 'moov first, so it starts while it loads');
  assert.ok(H.includes('id="opVideoOv"') && /<video class="opv-video" id="opVideo" playsinline webkit-playsinline preload="none"/.test(H), 'inline, loads only when opened');
  assert.ok(H.includes('id="opvSkip"') && H.includes('id="opvSound"'));
  assert.ok(/function showOpening\(done\)/.test(G) && /function firstScreen\(\) \{ if \(!rec\.opSeen && !ADMIN\) showOpening\(\); \}/.test(G), 'first run plays the video');
  assert.ok(/\$\('opAgain'\)\.addEventListener\('click', function \(\) \{ showOpening\(\); \}\);/.test(G), 'watch again plays the video');
  assert.ok(/function fallback\(\) \{[^}]*showScenes\('opening', done\)/.test(G), 'the drawn scenes if the video cannot play');
  assert.ok(/v\.muted = true; soundBtn\(\);/.test(G), 'muted with a sound button when the phone blocks sound');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D4 = window.MM_I18N;
  for (const k of ['opv.label', 'opv.soundOn', 'opv.soundOff']) assert.ok(D4.ko[k] && D4.en[k], k);
});

test('v1.38.0: three story tabs, 촉 · 위 · 오, on the start screen (대표님 "촉, 위 오로만 구분해서 메인 메뉴판에")', () => {
  assert.strictEqual(E.VERSION, '1.38.0');
  const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  const tabs = H.slice(H.indexOf('<div class="ev-tabs ev-tabs--3"'), H.indexOf('</div>', H.indexOf('<div class="ev-tabs ev-tabs--3"')));
  assert.deepStrictEqual((tabs.match(/id="tab(?:Main|Wei|Wu)"/g) || []), ['id="tabMain"', 'id="tabWei"', 'id="tabWu"'], 'exactly three tabs, in order');
  assert.ok(!H.includes('id="facPick"') && !H.includes('id="facSwap"'), 'no side-pick cards or swap link');
  assert.ok(/\.ev-tabs--3 \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/.test(C));
  assert.ok(/function renderEvTabs\(\) \{/.test(G) && /setFac\(f\); \}\); \}\);/.test(G), 'a 위·오 tab opens its story straight away');
  global.window = global.window || {}; require(path.join(APP, 'i18n.js')); const D5 = window.MM_I18N;
  assert.strictEqual(D5.ko['ev.tabMain'], '촉 이야기'); assert.strictEqual(D5.ko['ev.tabWei'], '위 이야기'); assert.strictEqual(D5.ko['ev.tabWu'], '오 이야기');
  assert.strictEqual(D5.en['ev.tabMain'], 'Shu story'); assert.ok(D5.en['ev.tabSub'].includes('{n}'));
});
