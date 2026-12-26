// NO.16 세계 신화 카드 — 카드 교환소: duplicates → shards → one missing card.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '..', '..', '..', 'apps', '16-card-album');
const C = require(path.join(APP, 'cards.js'));

const byTier = (reg, tier) => C.cardsOf(reg).filter((c) => c.tier === tier);

test('one duplicate gives the shards of its tier; the last copy stays', () => {
  assert.deepStrictEqual(C.SHARD_GET, [1, 3, 8, 20, 60, 200]);
  assert.deepStrictEqual(C.SHARD_COST, [5, 15, 40, 100, 300, 1000]);
  for (let tier = 0; tier < C.RARITIES.length; tier++) {
    const s = C.newState(), id = byTier('kr', tier)[0].id;
    s.owned[id] = 2;
    assert.strictEqual(C.toShardOne(s, id), C.SHARD_GET[tier]);
    assert.strictEqual(s.shards, C.SHARD_GET[tier]);
    assert.strictEqual(s.owned[id], 1);
    assert.strictEqual(C.toShardOne(s, id), 0, 'no duplicate left');
    assert.strictEqual(s.owned[id], 1);
  }
  const s = C.newState(); s.owned.kkr = 2;
  assert.strictEqual(C.toShardOne(s, 'kkr'), 0, 'keepsakes never turn into shards');
  assert.strictEqual(C.toShardOne(s, 'nope'), 0);
});

test('all to shards: only up to 영웅, never 전설·신화 or keepsakes, only that region', () => {
  const s = C.newState();
  const ids = [0, 1, 2, 3, 4, 5].map((t) => byTier('kr', t)[0].id);
  ids.forEach((id) => { s.owned[id] = 3; });
  s.owned.kkr = 1;
  const other = byTier('jp', 0)[0].id; s.owned[other] = 4;
  const want = (1 + 3 + 8 + 20) * 2;
  assert.deepStrictEqual(C.shardPreview(s, 'kr'), { shards: want, cards: 8 });
  const coins = s.coins, sold = s.sold;
  assert.deepStrictEqual(C.shardAllDupes(s, 'kr'), { shards: want, cards: 8 });
  assert.strictEqual(s.shards, want);
  ids.slice(0, 4).forEach((id) => assert.strictEqual(s.owned[id], 1));
  assert.strictEqual(s.owned[ids[4]], 3, '전설 kept');
  assert.strictEqual(s.owned[ids[5]], 3, '신화 kept');
  assert.strictEqual(s.owned.kkr, 1);
  assert.strictEqual(s.owned[other], 4, 'other regions untouched');
  assert.strictEqual(s.coins, coins, 'no coins'); assert.strictEqual(s.sold, sold);
  assert.deepStrictEqual(C.shardPreview(s, 'kr'), { shards: 0, cards: 0 });
});

test('a card you own, a keepsake, or too few shards cannot be made', () => {
  const s = C.newState(), id = byTier('kr', 2)[0].id;
  assert.strictEqual(C.craftCost(id), 40);
  s.shards = 39;
  assert.strictEqual(C.canCraft(s, id), false);
  assert.strictEqual(C.craft(s, id), null);
  assert.strictEqual(s.shards, 39);
  s.shards = 40;
  assert.strictEqual(C.canCraft(s, id), true);
  s.owned[id] = 1;
  assert.strictEqual(C.canCraft(s, id), false, 'owned');
  assert.strictEqual(C.craft(s, id), null);
  assert.strictEqual(s.shards, 40);
  s.shards = 99999;
  assert.strictEqual(C.canCraft(s, 'kkr'), false, 'keepsake');
  assert.strictEqual(C.craftCost('kkr'), 0);
});

test('making a card spends shards, counts, and marks it owned', () => {
  const s = C.newState(), id = byTier('gr', 1)[2].id;
  s.shards = 20;
  const r = C.craft(s, id, '2026-12-26');
  assert.deepStrictEqual(r, { id: id, isNew: true, completed: false });
  assert.strictEqual(s.shards, 5);
  assert.strictEqual(s.crafted, 1);
  assert.strictEqual(s.owned[id], 1);
  assert.strictEqual(s.seen[id], 1);
});

test('making the last missing card completes the region: bonus and keepsake', () => {
  const s = C.newState(), list = C.cardsOf('nor'), last = list[C.REGION_SIZE - 1];
  list.forEach((c, i) => { if (i < C.REGION_SIZE - 1) s.owned[c.id] = 1; });
  s.shards = C.SHARD_COST[last.tier];
  const coins = s.coins;
  const r = C.craft(s, last.id, '2026-12-26');
  assert.strictEqual(r.completed, true);
  assert.strictEqual(s.done.nor, '2026-12-26');
  assert.strictEqual(s.coins, coins + C.COMPLETE_BONUS);
  assert.strictEqual(s.owned.knor, 1);
  assert.strictEqual(s.shards, 0);
});

test('sanitize keeps shards and the made count', () => {
  const s = C.newState(), id = byTier('kr', 0)[0].id;
  s.owned[id] = 6;
  C.shardAllDupes(s, 'kr');
  s.crafted = 3;
  const back = C.sanitize(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(back.shards, 5);
  assert.strictEqual(back.crafted, 3);
  assert.strictEqual(C.sanitize({ shards: -4 }).shards, 0);
  assert.strictEqual(C.sanitize({ shards: 'x' }).shards, 0);
});
