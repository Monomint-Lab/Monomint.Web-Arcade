// node --test tools/monomint/tests/cards_sim.test.js
// 16 세계 신화 카드 (v2.0.0): loads apps/16-card-album/cards.js (the same file
// the page runs) and checks what the page and guide promise without a
// browser: 400 complete cards, 10 regions with the same count and rarity
// split, every card with a picture, a story, a skill and stats, the printed
// odds and sale prices, packs of the chosen region, the 10-pack guarantee,
// duplicates only (never the last copy) can be sold, 전설·신화 are left out of
// bulk selling, one keepsake per region, and an old v1 album turned into coins.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));
const SPLIT = { common: 15, shiny: 11, rare: 7, hero: 4, legend: 2, rainbow: 1 };

test('400 cards: 10 regions × 40, unique ids and names, same rarity split everywhere', () => {
  assert.strictEqual(C.ALL.length, 400);
  assert.strictEqual(C.REGIONS.length, 10);
  assert.strictEqual(new Set(C.ALL.map((c) => c.id)).size, 400);
  assert.strictEqual(new Set(C.ALL.map((c) => c.ko)).size, 400, 'Korean names are all different');
  assert.strictEqual(new Set(C.ALL.map((c) => c.en)).size, 400, 'English names are all different');
  C.REGIONS.forEach((r) => {
    const list = C.cardsOf(r.id);
    assert.strictEqual(list.length, 40, r.id);
    const count = {};
    list.forEach((c, i) => {
      count[c.r] = (count[c.r] || 0) + 1;
      assert.strictEqual(c.n, i + 1);
      assert.strictEqual(c.id, r.id + String(i + 1).padStart(2, '0'));
    });
    assert.deepStrictEqual(count, SPLIT, r.id);
  });
  assert.deepStrictEqual(C.ALL.map((c) => c.no), C.ALL.map((_, i) => i + 1));
});

test('every card is complete: names, a 2–3 sentence story, an element, a skill, stats', () => {
  C.ALL.forEach((c) => {
    assert.ok(c.ko && c.en, c.id + ' names');
    assert.ok(c.dko.length >= 30 && c.den.length >= 40, c.id + ' story');
    const sentences = c.dko.split(/[.!?]\s|[.!?]$/).filter((s) => s.trim()).length;
    assert.ok(sentences >= 2 && sentences <= 3, c.id + ' story has 2–3 sentences (' + sentences + ')');
    assert.ok(C.ELEMENTS[c.el], c.id + ' element');
    assert.ok(C.SKILLS[c.skill], c.id + ' skill');
    assert.ok(c.sko && c.sen, c.id + ' skill names');
    assert.ok(c.atk > 0 && c.hp > 0, c.id + ' stats');
    assert.ok(!/TODO|TBD|xxx|\?\?/i.test(c.ko + c.en + c.dko + c.den + c.sko + c.sen), c.id + ' no placeholder');
  });
});

test('higher rarity means a bigger stat budget on average', () => {
  const avg = C.RARITIES.map((r) => {
    const l = C.ALL.filter((c) => c.r === r.id);
    return l.reduce((s, c) => s + c.atk + c.hp, 0) / l.length;
  });
  for (let i = 1; i < avg.length; i++) assert.ok(avg[i] > avg[i - 1], 'tier ' + i);
});

test('every card is its own inline SVG picture (no image files)', () => {
  const arts = C.ALL.map((c) => C.art(c.id));
  arts.forEach((a, i) => {
    assert.match(a, /^<svg /);
    assert.ok(a.length > 900, C.ALL[i].id + ' is a real drawing');
    assert.ok(!/<image|href=|url\(http/.test(a), 'inline only');
  });
  assert.strictEqual(new Set(arts).size, 400);
  assert.match(C.back(), /^<svg /);
});

test('elements: a five-step cycle, each beats one and loses to one', () => {
  const ids = Object.keys(C.ELEMENTS);
  assert.strictEqual(ids.length, 5);
  ids.forEach((a) => {
    const wins = ids.filter((d) => C.matchup(a, d) > 1), loses = ids.filter((d) => C.matchup(a, d) < 1);
    assert.strictEqual(wins.length, 1, a);
    assert.strictEqual(loses.length, 1, a);
    assert.strictEqual(C.matchup(a, a), 1);
  });
  assert.strictEqual(C.matchup('water', 'fire'), C.ADVANTAGE);
  assert.strictEqual(C.matchup('fire', 'water'), C.DISADVANTAGE);
});

test('odds add up to 100% and match the page; selling a pack never pays for a pack', () => {
  const basic = C.RARITIES.reduce((s, r) => s + r.rate, 0), prem = C.RARITIES.reduce((s, r) => s + r.prem, 0);
  assert.ok(Math.abs(basic - 100) < 1e-9 && Math.abs(prem - 100) < 1e-9);
  assert.deepStrictEqual(C.RARITIES.map((r) => r.rate), [68, 22, 7, 2.4, 0.5, 0.1]);
  assert.deepStrictEqual(C.RARITIES.map((r) => r.prem), [40, 30, 17, 9, 3.2, 0.8]);
  assert.deepStrictEqual(C.RARITIES.map((r) => r.sell), [5, 12, 30, 80, 250, 800]);
  const ev = (f) => C.PACK_SIZE * C.RARITIES.reduce((s, r) => s + r[f] / 100 * r.sell, 0);
  assert.ok(ev('rate') < C.PACK_PRICE, 'basic pack resale ' + ev('rate'));
  assert.ok(ev('prem') < C.PREMIUM_PRICE, 'gold pack resale ' + ev('prem'));
  const rnd = C.mulberry32(7), n = 200000, hits = {};
  for (let i = 0; i < n; i++) { const r = C.rollRarity(rnd, false); hits[r] = (hits[r] || 0) + 1; }
  C.RARITIES.forEach((r) => assert.ok(Math.abs(hits[r.id] / n * 100 - r.rate) < Math.max(0.15, r.rate * 0.05), r.id));
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8') + fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
  ['68%', '22%', '2.4%', '0.1%', '0.8%'].forEach((p) => assert.ok(html.includes(p), 'guide/page shows ' + p));
});

test('a pack: 100 coins, 5 cards of the chosen region, rarest last', () => {
  const s = C.newState();
  assert.strictEqual(s.coins, 200);
  C.setRegion(s, 'gr');
  const res = C.openPack(s, C.mulberry32(3));
  assert.strictEqual(s.coins, 100);
  assert.strictEqual(res.cards.length, 5);
  assert.ok(res.cards.every((x) => x.id.startsWith('gr')));
  const tiers = res.cards.map((x) => C.BY_ID[x.id].tier);
  assert.deepStrictEqual(tiers, tiers.slice().sort((a, b) => a - b));
  const jp = C.openPack(s, C.mulberry32(4), 'jp');
  assert.ok(jp.cards.every((x) => x.id.startsWith('jp')));
  assert.strictEqual(C.openPack(s, C.mulberry32(5)), null, 'no coins, no pack');
});

test('gold pack costs 300 and pulls rarer cards', () => {
  const tally = (kind) => {
    const s = C.newState(); let sum = 0, n = 0;
    for (let i = 0; i < 400; i++) { s.coins = 1000; const r = C.openPack(s, C.mulberry32(i + 1), 'kr', kind); r.cards.forEach((x) => { sum += C.BY_ID[x.id].tier; n++; }); }
    return sum / n;
  };
  const s = C.newState(); s.coins = 300;
  assert.ok(C.openPack(s, C.mulberry32(1), 'kr', 'premium'));
  assert.strictEqual(s.coins, 0);
  assert.ok(tally('premium') > tally('basic') + 0.4);
});

test('10-pack guarantee: the 10th pack in a row with nothing new holds a missing card', () => {
  const s = C.newState();
  C.cardsOf('kr').forEach((c, i) => { if (i !== 39) s.owned[c.id] = 1; });
  s.sinceNew.kr = C.GUARANTEE_EVERY - 1; s.coins = 100;
  const res = C.openPack(s, C.mulberry32(9), 'kr');
  assert.ok(res.guaranteed);
  assert.ok(res.cards.some((x) => x.id === 'kr40' && x.isNew));
  assert.strictEqual(s.sinceNew.kr, 0);
  assert.strictEqual(s.sinceNew.jp, 0, 'counted per region');
});

test('completion: 500 coins once and the region keepsake, never in packs or sold', () => {
  const s = C.newState();
  C.cardsOf('nor').forEach((c, i) => { if (i) s.owned[c.id] = 1; });
  s.sinceNew.nor = 9; s.coins = 100;
  const res = C.openPack(s, C.mulberry32(2), 'nor', 'basic', '2026-12-24');
  assert.ok(res.completed);
  assert.strictEqual(res.bonus, 500);
  assert.strictEqual(res.keepsake, 'knor');
  assert.strictEqual(s.done.nor, '2026-12-24');
  assert.strictEqual(s.owned.knor, 1);
  assert.strictEqual(s.coins, 500);
  s.coins = 100;
  assert.ok(!C.openPack(s, C.mulberry32(3), 'nor').completed, 'paid once');
  assert.strictEqual(C.sellOne(s, 'knor'), 0);
  assert.strictEqual(C.KEEPSAKES.length, 10);
  assert.ok(C.ALL.every((c) => !c.keep), 'keepsakes are not pack cards');
});

test('selling: duplicates only, bulk keeps 전설·신화', () => {
  const s = C.newState();
  s.owned.kr01 = 3; s.owned.kr38 = 2; s.owned.kr40 = 2; s.owned.kr02 = 1;
  assert.strictEqual(C.sellOne(s, 'kr02'), 0, 'last copy stays');
  const pre = C.bulkPreview(s, 'kr');
  assert.deepStrictEqual(pre, { coins: 2 * 5, cards: 2 });
  C.sellAllDupes(s, 'kr');
  assert.strictEqual(s.owned.kr01, 1);
  assert.strictEqual(s.owned.kr38, 2, 'legend kept');
  assert.strictEqual(s.owned.kr40, 2, 'secret kept');
  assert.strictEqual(C.sellOne(s, 'kr40'), 800);
});

test('sanitize: bad data cannot add coins, cards or keepsakes', () => {
  const s = C.sanitize({ coins: -5, owned: { kr01: 2, zz99: 4, kkr: 1 }, done: { kr: '2026-01-01' }, region: 'mars', sinceNew: { kr: 99 } });
  assert.strictEqual(s.coins, 0);
  assert.deepStrictEqual(s.owned, { kr01: 2 });
  assert.deepStrictEqual(s.done, {}, 'no completion stamp without 40 cards');
  assert.strictEqual(s.region, 'kr');
  assert.strictEqual(s.sinceNew.kr, 9);
});

test('v1 album → coins: old coins plus every old copy at its old price', () => {
  const s = C.migrate({ coins: 50, owned: { f01: 3, f15: 1, f36: 1, o34: 1, k1: 1, nope: 9 }, plays: 4 });
  assert.strictEqual(s.refund, 3 * 10 + 30 + 2000 + 600 + 500);
  assert.strictEqual(s.coins, 50 + s.refund);
  assert.strictEqual(C.ownedCount(s), 0);
  assert.strictEqual(s.plays, 4);
});

test('every card has a myth note in Korean and English', () => {
  const missing = C.ALL.filter((c) => !c.lko || !c.len).map((c) => c.id);
  assert.deepStrictEqual(missing, []);
});

test('mini game reward table', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map((h) => C.miniReward(h).coins), [0, 0, 10, 15, 20, 25]);   // 0–1 points pay nothing
});

test('versions agree: cards.js, page pill and ?v= queries', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const pill = html.match(/class="mm-pill">v([0-9.]+)</)[1];
  assert.strictEqual(pill, C.VERSION);
  ['style.css', 'art.js', 'cards-data.js', 'cards.js', 'battle.js', 'game.js', 'audio.js', 'i18n.js'].forEach((f) => {
    assert.strictEqual(html.match(new RegExp(f.replace(/[.-]/g, '\\$&') + '\\?v=([0-9.]+)'))[1], pill, f);
  });
  assert.match(fs.readFileSync(path.join(APP, 'game.js'), 'utf8'), new RegExp("VERSION = '" + pill + "'"));
  const guide = fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
  assert.match(guide, new RegExp('class="mm-pill">v' + pill.replace(/\./g, '\\.') + '<'));
});

test('KO and EN dictionaries have the same keys and the wallet label has no raw placeholder', () => {
  global.window = {};
  require(path.join(APP, 'i18n.js'));
  const d = global.window.MM_I18N;
  assert.deepStrictEqual(Object.keys(d.ko).sort(), Object.keys(d.en).sort());
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(!/data-i18n-aria-label="a11y\.wallet"/.test(html), 'wallet label is set by game.js with the number');
});
