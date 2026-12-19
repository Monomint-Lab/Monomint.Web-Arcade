// node --test tools/monomint/tests/cards_sim.test.js
// 16 숲속 카드 앨범: loads apps/16-card-album/cards.js (the same file the page
// runs) and checks what the page and guide promise without a browser: 36
// different cards, the printed odds and sale prices, a pack costs 100 and
// gives 5 cards, the "new card by the 10th pack" guarantee, duplicates only
// (never the last copy) can be sold, 전설·무지개 are left out of "sell all",
// the completion bonus is paid once, and the mini game reward table.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));

test('36 cards, unique ids, the planned rarity split', () => {
  assert.strictEqual(C.CARDS.length, 36);
  assert.strictEqual(new Set(C.CARDS.map((c) => c.id)).size, 36);
  const count = {};
  C.CARDS.forEach((c) => { count[c.r] = (count[c.r] || 0) + 1; });
  assert.deepStrictEqual(count, { common: 14, shiny: 10, rare: 6, hero: 3, legend: 2, rainbow: 1 });
  C.CARDS.forEach((c, i) => {
    assert.strictEqual(c.no, i + 1);
    assert.ok(c.ko && c.en && c.dko && c.den, 'KO/EN name and line for ' + c.id);
  });
});

test('every card is its own picture (inline SVG, no image files)', () => {
  const arts = C.CARDS.map((c) => C.art(c.id));
  assert.strictEqual(new Set(arts).size, 36);
  arts.forEach((a) => {
    assert.match(a, /^<svg class="mc-svg" viewBox="0 0 120 120"/);
    assert.doesNotMatch(a, /<image|href=|url\(http/);
  });
  // the not-collected silhouette has no background
  assert.doesNotMatch(C.art('f01', true), /<rect/);
});

test('odds add up to 100% and sale prices match the plan', () => {
  const sum = C.RARITIES.reduce((s, r) => s + r.rate, 0);
  assert.ok(Math.abs(sum - 100) < 1e-9, 'sum ' + sum);
  assert.deepStrictEqual(C.RARITIES.map((r) => r.sell), [10, 30, 80, 200, 600, 2000]);
  assert.strictEqual(C.PACK_PRICE, 100);
  assert.strictEqual(C.PACK_SIZE, 5);
});

test('rolled rarities follow the printed odds (200k rolls)', () => {
  const rnd = C.mulberry32(42), n = 200000, got = {};
  for (let i = 0; i < n; i++) { const r = C.rollRarity(rnd); got[r] = (got[r] || 0) + 1; }
  C.RARITIES.forEach((r) => {
    const pct = (got[r.id] || 0) / n * 100;
    assert.ok(Math.abs(pct - r.rate) < Math.max(0.15, r.rate * 0.05), r.id + ' ' + pct.toFixed(2) + '% vs ' + r.rate + '%');
  });
});

test('selling a pack of five duplicates returns less than the pack price on average', () => {
  const perCard = C.RARITIES.reduce((s, r) => s + r.rate / 100 * r.sell, 0);
  assert.ok(perCard * C.PACK_SIZE < C.PACK_PRICE * 0.9, 'expected return ' + (perCard * C.PACK_SIZE).toFixed(1));
});

test('a pack costs 100 and gives 5 cards; no coins, no pack', () => {
  const s = C.newState();
  assert.strictEqual(s.coins, 200);
  const res = C.openPack(s, C.mulberry32(1));
  assert.strictEqual(res.cards.length, 5);
  assert.strictEqual(s.coins, 100);
  assert.strictEqual(s.packs, 1);
  C.openPack(s, C.mulberry32(2));
  assert.strictEqual(s.coins, 0);
  assert.strictEqual(C.openPack(s, C.mulberry32(3)), null);
  assert.strictEqual(s.packs, 2);
});

test('10th pack in a row without a new card always brings one', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const rnd = C.mulberry32(seed);
    const s = C.newState();
    // own everything but one card, so new cards are rare
    C.CARDS.forEach((c) => { s.owned[c.id] = 1; });
    const missing = C.CARDS[seed % 36].id;
    delete s.owned[missing];
    let dry = 0, got = false;
    for (let i = 0; i < 10 && !got; i++) {
      s.coins = 100;
      const res = C.openPack(s, rnd);
      if (res.cards.some((x) => x.isNew)) { got = true; assert.ok(res.cards.find((x) => x.id === missing)); }
      else dry++;
    }
    assert.ok(got, 'seed ' + seed + ' never got the missing card');
    assert.ok(dry <= 9);
    assert.ok(s.done, 'completing the set marks it done');
  }
});

test('the guarantee counter shown on the page counts down and resets', () => {
  const s = C.newState();
  assert.strictEqual(C.packsToGuarantee(s), 10);
  C.CARDS.forEach((c) => { s.owned[c.id] = 1; });
  delete s.owned.f36;
  const rnd = () => 0.0; // always the first common → never new
  s.coins = 100; C.openPack(s, rnd);
  assert.strictEqual(C.packsToGuarantee(s), 9);
});

test('sell: only duplicates, the last copy stays; sell-all skips 전설·무지개', () => {
  const s = C.newState();
  s.owned = { f01: 3, f15: 2, f25: 1, f31: 2, f34: 3, f36: 2 };
  assert.strictEqual(C.sellOne(s, 'f25'), 0);
  assert.strictEqual(C.sellOne(s, 'f01'), 10);
  assert.strictEqual(s.owned.f01, 2);
  const prev = C.bulkPreview(s);
  assert.deepStrictEqual(prev, { coins: 10 + 30 + 200, cards: 3 });
  const before = s.coins;
  C.sellAllDupes(s);
  assert.strictEqual(s.coins, before + 240);
  assert.deepStrictEqual([s.owned.f01, s.owned.f15, s.owned.f31], [1, 1, 1]);
  assert.strictEqual(s.owned.f34, 3, 'legend kept for one-by-one sale');
  assert.strictEqual(s.owned.f36, 2, 'rainbow kept for one-by-one sale');
  assert.strictEqual(C.sellOne(s, 'f36'), 2000);
  assert.strictEqual(C.sellOne(s, 'f36'), 0);
});

test('completion bonus is paid exactly once', () => {
  const s = C.newState();
  C.CARDS.forEach((c) => { s.owned[c.id] = 1; });
  delete s.owned.f02;
  s.coins = 100;
  const rnd = () => 0.0; // first common = f01, already owned → guarantee needed
  s.sinceNew = 9;
  const res = C.openPack(s, rnd);
  assert.ok(res.completed);
  assert.strictEqual(s.coins, 500);
  s.coins = 100;
  const again = C.openPack(s, rnd);
  assert.ok(!again.completed);
  assert.strictEqual(s.coins, 0);
});

test('mini game reward table: 0–1 hits 5, 2 → 10, 3 → 15, 4 → 20, 5 → 25', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map((h) => C.miniReward(h).coins), [5, 5, 10, 15, 20, 25]);
  assert.strictEqual(C.miniReward(9).coins, 25);
  assert.strictEqual(C.miniReward(-2).coins, 5);
});

test('a full album is reachable: seeded players finish within 150 packs', () => {
  const packs = [];
  for (let seed = 1; seed <= 30; seed++) {
    const rnd = C.mulberry32(seed * 101), s = C.newState();
    while (!s.done && s.packs < 400) { s.coins += 100; C.openPack(s, rnd); }
    assert.ok(s.done, 'seed ' + seed);
    packs.push(s.packs);
  }
  const avg = packs.reduce((a, b) => a + b, 0) / packs.length;
  assert.ok(Math.max(...packs) <= 150, 'max ' + Math.max(...packs));
  assert.ok(avg >= 20, 'not too quick either: avg ' + avg.toFixed(1));
});

test('saved data is cleaned on load', () => {
  const s = C.sanitize({ coins: -5, owned: { f01: 2, zz: 9, f02: 'x' }, sinceNew: 99, done: 1, doneAt: '2026-12-19T00:00' });
  assert.strictEqual(s.coins, 0);
  assert.deepStrictEqual(s.owned, { f01: 2 });
  assert.strictEqual(s.sinceNew, 9);
  assert.strictEqual(s.doneAt, '2026-12-19');
  assert.strictEqual(C.sanitize(null).coins, 200);
});

test('versions agree: cards.js, page pill and ?v= queries', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const pill = html.match(/class="mm-pill">v([0-9.]+)</)[1];
  assert.strictEqual(pill, C.VERSION);
  ['style.css', 'cards.js', 'game.js', 'audio.js', 'i18n.js'].forEach((f) => {
    assert.strictEqual(html.match(new RegExp(f.replace('.', '\\.') + '\\?v=([0-9.]+)'))[1], pill, f);
  });
  assert.match(fs.readFileSync(path.join(APP, 'game.js'), 'utf8'), new RegExp("VERSION = '" + pill + "'"));
});

/* ---------- v1.1.0 · 2단계 바다 친구들 ---------- */

test('set 2: 36 more cards, same rarity split, all pictures differ from set 1', () => {
  assert.strictEqual(C.SEA.length, 36);
  assert.strictEqual(C.ALL.length, 72);
  assert.strictEqual(new Set(C.ALL.map((c) => c.id)).size, 72);
  const count = {};
  C.SEA.forEach((c) => { count[c.r] = (count[c.r] || 0) + 1; });
  assert.deepStrictEqual(count, { common: 14, shiny: 10, rare: 6, hero: 3, legend: 2, rainbow: 1 });
  C.SEA.forEach((c, i) => {
    assert.strictEqual(c.id, 'o' + String(i + 1).padStart(2, '0'));
    assert.strictEqual(c.n, i + 1);
    assert.ok(c.ko && c.en && c.dko && c.den, c.id + ' has names');
  });
  assert.strictEqual(new Set(C.ALL.map((c) => C.art(c.id))).size, 72);
  assert.ok(C.SEA.every((c) => !/<image|href=/.test(C.art(c.id))), 'inline SVG only, no image files');
});

test('set 2 stays locked until set 1 is complete', () => {
  const s = C.newState();
  s.coins = 1000;
  assert.strictEqual(C.unlocked(s, 2), false);
  assert.strictEqual(C.openPack(s, Math.random, 2), null);
  assert.strictEqual(C.setActive(s, 2), false);
  assert.strictEqual(C.activeSet(s), 1);
  assert.strictEqual(s.coins, 1000, 'a locked pack costs nothing');
});

test('completing set 1 opens set 2, next pack is a sea pack, set 2 pays its own bonus once', () => {
  const s = C.newState();
  C.CARDS.forEach((c) => { s.owned[c.id] = 1; });
  delete s.owned.f02;
  s.coins = 100; s.sinceNew = 9;
  const res = C.openPack(s, () => 0.0);
  assert.ok(res.completed); assert.strictEqual(res.set, 1); assert.strictEqual(res.bonus, 500);
  assert.strictEqual(C.activeSet(s), 2);
  s.coins = 100;
  const sea = C.openPack(s, C.mulberry32(7));
  assert.strictEqual(sea.set, 2);
  assert.ok(sea.cards.every((x) => /^o\d\d$/.test(x.id)));
  assert.strictEqual(C.ownedCount(s, 1), 36);
  // finish set 2
  C.SEA.forEach((c) => { s.owned[c.id] = 1; });
  delete s.owned.o05;
  s.coins = 100; s.sinceNew2 = 9;
  const fin = C.openPack(s, () => 0.0);
  assert.ok(fin.completed); assert.strictEqual(fin.set, 2);
  assert.ok(s.done2);
  assert.strictEqual(s.coins, 500);
  s.coins = 100;
  assert.ok(!C.openPack(s, () => 0.0).completed);
  assert.strictEqual(s.coins, 0);
});

test('guarantee and "sell all" count per set', () => {
  const s = C.newState();
  C.CARDS.forEach((c) => { s.owned[c.id] = 1; });
  s.done = true; s.set = 2;
  s.owned.f01 = 3;           // set 1 duplicate
  s.owned.o01 = 2;           // set 2 duplicate
  assert.deepStrictEqual(C.bulkPreview(s, 2), { coins: 10, cards: 1 });
  assert.deepStrictEqual(C.bulkPreview(s, 1), { coins: 20, cards: 2 });
  C.sellAllDupes(s, 2);
  assert.strictEqual(s.owned.o01, 1); assert.strictEqual(s.owned.f01, 3, 'set 1 untouched');
  s.sinceNew = 4; s.sinceNew2 = 7;
  assert.strictEqual(C.packsToGuarantee(s, 1), 6);
  assert.strictEqual(C.packsToGuarantee(s, 2), 3);
});

test('v1.0.0 saves keep working and v1.1.0 saves are cleaned', () => {
  const old = C.sanitize({ coins: 340, owned: { f01: 2, f36: 1 }, packs: 12, sinceNew: 3, done: true, doneAt: '2026-12-19' });
  assert.strictEqual(old.set, 1); assert.strictEqual(old.done2, false); assert.strictEqual(old.sinceNew2, 0);
  assert.strictEqual(C.activeSet(old), 1);
  assert.ok(C.unlocked(old, 2));
  const cheat = C.sanitize({ set: 2, done: false, done2: true, owned: { o01: 4, f01: 1 } });
  assert.strictEqual(cheat.set, 1, 'set 2 only when set 1 is done');
  assert.strictEqual(cheat.done2, false);
  assert.strictEqual(cheat.owned.o01, 4);
  const ok = C.sanitize({ set: 2, done: true, done2: true, doneAt2: '2026-12-20T01:00', sinceNew2: 50 });
  assert.strictEqual(C.activeSet(ok), 2); assert.strictEqual(ok.doneAt2, '2026-12-20'); assert.strictEqual(ok.sinceNew2, 9);
});

test('a full sea album is reachable too', () => {
  const packs = [];
  for (let seed = 1; seed <= 20; seed++) {
    const rnd = C.mulberry32(seed * 313), s = C.newState();
    s.done = true; s.set = 2;
    while (!s.done2 && s.packs < 400) { s.coins += 100; C.openPack(s, rnd); }
    assert.ok(s.done2, 'seed ' + seed);
    packs.push(s.packs);
  }
  assert.ok(Math.max(...packs) <= 150, 'max ' + Math.max(...packs));
});

test('the {n} wallet label is filled by the game, not left to the i18n applier', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const tag = html.match(/<span class="wallet" id="walletHome"[^>]*>/)[0];
  assert.ok(!/data-i18n-aria-label/.test(tag), tag);
  assert.ok(!/\{n\}/.test(tag));
});
