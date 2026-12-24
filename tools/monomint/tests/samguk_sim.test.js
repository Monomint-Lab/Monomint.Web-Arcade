// node --test tools/monomint/tests/samguk_sim.test.js
// 15 삼국 대행진: loads apps/15-samguk-march/units.js and engine.js (the same
// files the page runs) and checks what the guide promises without a browser:
// every character is a real pixel sprite of its own, no unit in a tier is
// simply better than another on every stat, counters and nation bonuses work,
// seeded AI-vs-AI battles keep every hero in a fair win band, a team of only
// legends loses to a counter combo, and the three stages can be cleared.
// v1.1.0: weather keeps every nation in a fair band, battle events fire on
// time and help the side behind, levels add +8% each, and 장수 모집 (recruit)
// keeps its printed rates, its 10-pull and 50-pull promises.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..', '..', '..', 'apps', '15-samguk-march');
const U = require(path.join(APP, 'units.js'));
const E = require(path.join(APP, 'engine.js'));

const HEROES = U.UNITS.filter((u) => u.tier !== 'soldier');
const STATS = ['hp', 'atk', 'range', 'rate', 'speed', 'cost', 'cd'];
// for rate, cost and cd lower is better
const LOWER = new Set(['rate', 'cost', 'cd']);

function run(cfg, dt) {
  const b = new E.Battle(Object.assign({ aiMine: true }, cfg));
  let n = 0;
  while (!b.over && n < 20000) { b.step(dt || 1 / 20); n++; }
  return b;
}

test('roster: 5 legends, 19 heroes, 3 soldiers, every hero with a nation', () => {
  const count = (t) => U.UNITS.filter((u) => u.tier === t).length;
  assert.strictEqual(count('legend'), 5);
  assert.strictEqual(count('hero'), 19);
  assert.strictEqual(count('soldier'), 3);
  for (const u of HEROES) assert.ok(['shu', 'wei', 'wu'].includes(u.nation), u.id);
  assert.strictEqual(new Set(U.UNITS.map((u) => u.id)).size, U.UNITS.length);
});

test('sprites: 96x68 HD frames, a look for each unit, outlined, cavalry on horses, each one different', () => {
  const seen = new Map();
  assert.strictEqual(U.FRAME_W, 96);
  assert.strictEqual(U.FRAME_H, 68);
  for (const u of U.UNITS) {
    assert.ok(u.look && u.look.wpn && u.look.wpn.t, u.id + ' look');
    assert.strictEqual(!!u.look.horse, u.cls === 'cav', u.id + ' horse only for cavalry');
    const nat = u.nation === 'any' ? 'shu' : u.nation;
    const f = U.buildFrames(u, nat);
    for (const k of ['idle', 'walk', 'walk2', 'attack']) {
      assert.strictEqual(f[k].length, U.FRAME_H, u.id + ' ' + k);
      for (const row of f[k]) {
        assert.strictEqual(row.length, U.FRAME_W, u.id + ' ' + k);
        for (const c of row) assert.ok(c === null || /^#[0-9A-F]{6}$/i.test(c), u.id + ' colour ' + c);
      }
      /* feet stand on the same row in every frame, so units never float */
      let low = -1;
      f[k].forEach((row, y) => { if (row.some(Boolean)) low = y; });
      assert.ok(low >= 62 && low <= 66, u.id + ' ' + k + ' feet at ' + low);
    }
    const filled = f.idle.flat().filter(Boolean).length;
    assert.ok(filled > 900, u.id + ' sprite too empty (' + filled + ')');
    const tones = new Set(f.idle.flat().filter(Boolean)).size;
    assert.ok(tones >= 20, u.id + ' too few shades (' + tones + ')');
    const key = JSON.stringify(f.idle);
    assert.ok(!seen.has(key), u.id + ' draws the same as ' + seen.get(key));
    seen.set(key, u.id);
    assert.notStrictEqual(JSON.stringify(f.attack), JSON.stringify(f.idle), u.id + ' attack frame');
  }
});

test('nation colours: the same hero art takes its own nation colour', () => {
  const s = U.UNITS.find((u) => u.id === 'spear');
  assert.notStrictEqual(JSON.stringify(U.buildFrames(s, 'shu').idle), JSON.stringify(U.buildFrames(s, 'wu').idle));
});

test('no unit in the same tier beats another on every stat', () => {
  for (const tier of ['legend', 'hero', 'soldier']) {
    const list = U.UNITS.filter((u) => u.tier === tier);
    for (const a of list) {
      for (const b of list) {
        if (a === b) continue;
        const better = STATS.every((k) => (LOWER.has(k) ? a[k] <= b[k] : a[k] >= b[k]));
        assert.ok(!better, a.id + ' dominates ' + b.id);
      }
    }
  }
});

test('every unit differs in attack type or range, speed, HP, attack, cost', () => {
  const sig = new Set(HEROES.map((u) => [u.main.type || u.main, u.range, u.speed, u.hp, u.atk, u.cost].join('|')));
  assert.strictEqual(sig.size, HEROES.length);
});

test('counters: infantry>cavalry>archers>infantry, cavalry and strategists bonuses', () => {
  assert.strictEqual(U.classMult('inf', 'cav'), 1.5);
  assert.strictEqual(U.classMult('cav', 'bow'), 1.5);
  assert.strictEqual(U.classMult('bow', 'inf'), 1.5);
  assert.strictEqual(U.classMult('cav', 'strat'), 1.3);
  assert.strictEqual(U.classMult('strat', 'guard'), 1.3);
  assert.strictEqual(U.classMult('inf', 'inf'), 1);
});

test('nation bonus needs three heroes of one nation', () => {
  assert.strictEqual(E.bonusNation(['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer']), 'shu');
  assert.strictEqual(E.bonusNation(['guanyu', 'zhangfei', 'caocao', 'spear', 'archer']), null);
});

test('economy: farm rate, cost and cap grow by level', () => {
  assert.ok(E.farmRate(2) > E.farmRate(1));
  assert.ok(E.foodCap(2) > E.foodCap(1));
  assert.strictEqual(E.farmCost(1), 40);
  assert.strictEqual(E.starsFor(0.8), 3);
  assert.strictEqual(E.starsFor(0.5), 2);
  assert.strictEqual(E.starsFor(0.1), 1);
});

test('same seed, same battle', () => {
  const cfg = { seed: 42, mine: ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'], theirs: ['caocao', 'xuchu', 'dianwei', 'spear', 'archer'] };
  const a = run(cfg), b = run(cfg);
  assert.deepStrictEqual([a.winner, a.t, a.sides[0].castle, a.sides[1].castle], [b.winner, b.t, b.sides[0].castle, b.sides[1].castle]);
});

test('balance: every hero and legend wins 38-62% in seeded mixed battles', () => {
  const r = E.rng(77);
  const ids = HEROES.map((u) => u.id);
  const w = {}, g = {};
  ids.forEach((h) => { w[h] = 0; g[h] = 0; });
  const team = () => { const s = new Set(); while (s.size < 3) s.add(ids[Math.floor(r() * ids.length)]); return ['spear', 'archer', ...s]; };
  for (let i = 0; i < 300; i++) {
    const a = team(), b = team();
    for (const swap of [0, 1]) {
      const m = swap ? b : a, t = swap ? a : b;
      const bt = run({ seed: 1000 + i * 2 + swap, mine: m, theirs: t });
      for (const h of m.slice(2)) g[h]++;
      for (const h of t.slice(2)) g[h]++;
      for (const h of (bt.winner === 0 ? m : t).slice(2)) w[h]++;
    }
  }
  for (const h of ids) {
    const pct = (w[h] / g[h]) * 100;
    assert.ok(pct >= 38 && pct <= 62, h + ' wins ' + pct.toFixed(1) + '% of ' + g[h]);
  }
});

test('tier is not everything: five legends lose to a cavalry and stun combo', () => {
  const legends = HEROES.filter((u) => u.tier === 'legend').map((u) => u.id);
  const combo = ['zhaoyun', 'ganning', 'zhangfei', 'lumeng', 'xiahouyuan'];
  let wins = 0;
  const N = 100;
  for (let i = 0; i < N; i++) {
    const swap = i % 2;
    const bt = run({ seed: 500 + i, mine: swap ? combo : legends, theirs: swap ? legends : combo });
    if (bt.winner === (swap ? 1 : 0)) wins++;
  }
  assert.ok(wins / N < 0.4, 'legends won ' + wins + ' of ' + N);
});

test('stages: the default team clears 1-2 at Lv1 and stages 3-5 after Lv3', () => {
  const src = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const m = src.match(/var STAGES = (\[[\s\S]*?\]);/);
  assert.ok(m, 'STAGES not found');
  const STAGES = Function('"use strict"; return ' + m[1])();
  const team = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];
  assert.strictEqual(STAGES.length, 5);
  assert.deepStrictEqual(STAGES.map((st) => st.field), E.FIELD_IDS, 'one battlefield for each stage');
  for (const st of STAGES) {
    let wins = 0;
    for (let i = 0; i < 40; i++) {
      const lv = st.lv > 1 ? 3 : 1, myLevels = {};
      team.forEach((id) => { myLevels[id] = lv; });
      const bt = run({ seed: 9000 + st.n * 100 + i, mine: team, theirs: st.theirs, enemyNation: st.nation,
        enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, myLevels: myLevels });
      if (bt.winner === 0) wins++;
    }
    assert.ok(wins >= 8, 'stage ' + st.n + ' won ' + wins + ' of 40');
  }
});

test('versions agree: units, engine, page pill and ?v=', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.strictEqual(U.VERSION, E.VERSION);
  assert.ok(html.includes('v' + U.VERSION + '<'), 'pill');
  assert.ok(html.includes('units.js?v=' + U.VERSION) && html.includes('engine.js?v=' + U.VERSION) && html.includes('toon.js?v=' + U.VERSION), '?v=');
});

test('weather: every nation stays in a 35-65% band in every weather', () => {
  for (const w of E.WEATHER_ALL) {
    for (const n of ['shu', 'wei', 'wu']) {
      const r = E.rng(31);
      const mine = HEROES.filter((u) => u.nation === n).map((u) => u.id);
      const others = HEROES.filter((u) => u.nation !== n).map((u) => u.id);
      const pick = (arr) => { const s = new Set(); while (s.size < 3) s.add(arr[Math.floor(r() * arr.length)]); return [...s]; };
      let win = 0, N = 0;
      for (let i = 0; i < 80; i++) {
        const a = ['spear', 'archer', ...pick(mine)], b = ['spear', 'archer', ...pick(others)];
        for (const sw of [0, 1]) {
          const bt = run({ seed: 300 + i * 2 + sw, mine: sw ? b : a, theirs: sw ? a : b, weather: w, windSide: i % 2 });
          N++; if (bt.winner === (sw ? 1 : 0)) win++;
        }
      }
      const pct = (win / N) * 100;
      assert.ok(pct >= 35 && pct <= 65, w + ' ' + n + ' wins ' + pct.toFixed(1) + '%');
    }
  }
});

test('weather changes the numbers it promises', () => {
  const mk = (w, side) => { const b = new E.Battle({ seed: 1, mine: ['zhouyu', 'cavalry', 'archer', 'spear', 'guanyu'], theirs: ['spear'], weather: w, windSide: side || 0 }); return b; };
  let b = mk('snow'); b.sides[0].food = 9999; const cav = b.deploy(0, 1);
  assert.strictEqual(b.speedMul(cav), 0.7);
  b = mk('rain'); b.sides[0].food = 9999; const zy = b.deploy(0, 0);
  assert.strictEqual(b.atkMulNow(zy), 0.85);
  b = mk('wind', 0); b.sides[0].food = 9999; const ar = b.deploy(0, 2);
  assert.strictEqual(b.rangeOf(ar), U.BY_ID.archer.range * 1.25);
  b = mk('wind', 1); b.sides[0].food = 9999; const ar2 = b.deploy(0, 2);
  assert.strictEqual(b.rangeOf(ar2), U.BY_ID.archer.range * 0.85);
  b = mk('clear'); b.sides[0].food = 9999;
  const gy = b.deploy(0, 4);
  assert.strictEqual(b.speedMul(gy), 1); assert.strictEqual(b.atkMulNow(gy), 1);
});

test('events: first at 25 s, then every 30 s for 12 s, good ones to the side behind', () => {
  const b = new E.Battle({ seed: 5, mine: ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'], theirs: ['spear', 'archer', 'cavalry', 'xuchu', 'xiahoudun'], aiMine: true });
  const seen = [];
  while (!b.over) {
    const before = [b.sides[0].castle / b.sides[0].castleMax, b.sides[1].castle / b.sides[1].castleMax];
    b.step(1 / 20);
    for (const e of b.events) if (e.k === 'event') seen.push({ t: b.t, e, before });
    b.events.length = 0;
    if (b.event) assert.ok(b.event.until - b.t <= E.EVENT_S + 1e-9);
  }
  /* v1.8.0: the enemy now brings out heroes and legends, so battles end sooner (about 2 minutes) */
  assert.ok(seen.length >= 3, 'events ' + seen.length);
  seen.forEach((s, i) => {
    assert.ok(Math.abs(s.t - (25 + 30 * i)) < 0.1, 'event ' + i + ' at ' + s.t);
    const [a, c] = s.before;
    if (a !== c) {
      const behind = a < c ? 0 : 1;
      assert.strictEqual(s.e.side, E.EVENTS[s.e.type].good ? behind : 1 - behind, s.e.type);
    }
  });
  const off = new E.Battle({ seed: 5, mine: ['spear'], theirs: ['spear'], events: false });
  for (let i = 0; i < 2000; i++) off.step(1 / 20);
  assert.strictEqual(off.eventCount, 0);
});

test('levels: +8% hp and attack per level, capped at 10', () => {
  const b = new E.Battle({ seed: 1, mine: ['guanyu'], theirs: ['guanyu'], myLevels: { guanyu: 5 }, enemyLevel: 99 });
  b.sides[0].food = b.sides[1].food = 9999;
  const a = b.deploy(0, 0), c = b.deploy(1, 0);
  assert.strictEqual(a.maxHp, Math.round(U.BY_ID.guanyu.hp * 1.32));
  assert.strictEqual(c.lv, 10);
  assert.deepStrictEqual(E.levelCost(1), { coins: 40, shards: 0 });
  assert.deepStrictEqual(E.levelCost(6), { coins: 240, shards: 3 });
  assert.strictEqual(E.coinsFor(true, 3, true), 340);
  assert.strictEqual(E.coinsFor(false, 0, false), 30);
});

test('recruit: printed rates, a hero in every ten, no sure legend, a 영웅 이상 ticket every 30 pulls', () => {
  const r = E.rng(2026);
  const st = { pity: 0, tickets: 0, owned: {}, shards: {} };
  const n = { common: 0, rare: 0, hero: 0, legend: 0 };
  const N = 30000;
  let earned = 0;
  for (let i = 0; i < N; i++) {
    const p = E.pull(r, st);
    n[p.tier]++;
    if (p.earned) earned++;
    assert.ok(U.BY_ID[p.id], p.id);
    if (p.tier === 'common') assert.strictEqual(U.BY_ID[p.id].tier, 'soldier');
  }
  assert.strictEqual(E.PITY_LEGEND, undefined, 'no legend promised by count any more');
  assert.strictEqual(earned, Math.floor(N / E.TICKET_EVERY), 'one ticket every ' + E.TICKET_EVERY + ' pulls');
  assert.strictEqual(st.tickets, earned);
  assert.ok(Math.abs(n.common / N - 0.60) < 0.02, 'common ' + n.common);
  assert.ok(Math.abs(n.rare / N - 0.30) < 0.02, 'rare ' + n.rare);
  assert.ok(Math.abs(n.hero / N - 0.094) < 0.012, 'hero ' + n.hero);
  assert.ok(n.legend / N >= 0.003 && n.legend / N < 0.01, 'legend is rare: ' + n.legend);
  // spending the tickets: hero for sure, legend at a low rate, and a ticket pull earns no new ticket
  const t = { hero: 0, legend: 0 };
  const before = st.pity, spend = st.tickets;
  for (let i = 0; i < spend; i++) { const p = E.pullTicket(r, st); assert.ok(p.ticket); t[p.tier]++; }
  assert.strictEqual(st.tickets, 0);
  assert.strictEqual(st.pity, before, 'ticket pulls do not count toward the next ticket');
  assert.strictEqual(t.hero + t.legend, spend, 'a ticket is always a hero or better');
  assert.ok(t.legend / spend > 0.01 && t.legend / spend < 0.11, 'ticket legend ' + t.legend + '/' + spend);
  assert.strictEqual(E.pullTicket(r, st), null, 'no ticket, no pull');
  for (let k = 0; k < 300; k++) {
    const ten = E.pullMany(r, { pity: 0, tickets: 0, owned: {}, shards: {} }, 10);
    assert.strictEqual(ten.length, 10);
    assert.ok(ten.some((p) => p.tier === 'hero' || p.tier === 'legend'), 'ten without a hero');
  }
  // printed text matches the numbers
  const I18N = fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8');
  assert.ok(I18N.includes('전설 0.6%') && I18N.includes('30회마다'), 'KO rates text');
  assert.ok(I18N.includes('Legend 0.6%') || I18N.includes('legend 0.6%'), 'EN rates text');
  const own = { pity: 0, tickets: 0, owned: {}, shards: {} };
  const first = E.pull(() => 0.003, own);
  assert.ok(first.isNew && own.owned[first.id] && first.tier === 'legend');
  const again = E.pull(() => 0.003, own);
  if (again.id === first.id) { assert.strictEqual(again.shard, E.SHARDS.legend); assert.strictEqual(own.shards[first.id], E.SHARDS.legend); }
});

// ---------- v1.4.0: toon clay art, lead hero special, weather affinity, weather shift ----------
const T = require(path.join(APP, 'toon.js'));
const FUN = { specials: true, wxShift: true };

test('toon art: same version, a toon for every unit in every nation, three castle levels, five grounds', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.strictEqual(T.VERSION, U.VERSION);
  assert.ok(html.includes('toon.js?v=' + U.VERSION), 'toon.js ?v=');
  for (const u of U.UNITS) {
    for (const nat of ['shu', 'wei', 'wu']) {
      const svg = T.unitSvg(u.id, nat, 3);
      assert.ok(/^<svg[\s\S]*<\/svg>$/.test(svg), u.id + ' ' + nat);
      assert.ok(!/<image|href=/.test(svg), u.id + ' uses no image files');
    }
  }
  for (const h of HEROES) assert.ok(T.HEROES[h.id], h.id + ' has its own toon');
  const castles = [1, 2, 3].map((lv) => T.castleSvg(lv, 'wei', 0));
  assert.strictEqual(new Set(castles).size, 3, 'Lv1, Lv2 and Lv3 castles differ');
  assert.notStrictEqual(T.castleSvg(2, 'wei', 0), T.castleSvg(2, 'wei', 2), 'damage shows on the castle');
  const grounds = ['gate', 'canyon', 'night', 'snow', 'sea'].map((f) => T.groundSvg(f, 390, 470));
  assert.strictEqual(new Set(grounds).size, 5);
  assert.ok(grounds.every((g) => !/<image|href=/.test(g)), 'grounds use no image files');
});

test('special: the first hero leads, the gauge fills in 55 s, fires once, and only when the page turns it on', () => {
  assert.strictEqual(E.leadOf(['spear', 'archer', 'zhaoyun', 'guanyu']), 'zhaoyun');
  assert.strictEqual(E.leadOf(['spear', 'archer', 'cavalry']), null);
  for (const h of HEROES) assert.ok(E.SPECIALS[h.id] && E.WEATHER[E.SPECIALS[h.id].wx], h.id + ' has a special and a weather');
  const off = new E.Battle({ seed: 3, mine: ['guanyu', 'spear'], theirs: ['caocao', 'spear'] });
  off.sides[0].special = 1;
  assert.strictEqual(off.useSpecial(0), false, 'off unless cfg.specials');
  const b = new E.Battle(Object.assign({ seed: 3, mine: ['guanyu', 'spear'], theirs: ['caocao', 'spear'] }, { specials: true }));
  for (let i = 0; i < 22 * 20; i++) b.step(1 / 20);   // no units of ours on the field, so no kills
  assert.strictEqual(b.sides[0].kills, 0);
  assert.ok(Math.abs(b.sides[0].special - 22 / 55) < 0.01, 'gauge ' + b.sides[0].special);
  b.sides[0].special = 1;
  assert.ok(b.useSpecial(0));
  assert.strictEqual(b.sides[0].special, 0);
  assert.strictEqual(b.useSpecial(0), false, 'needs a full gauge again');
  assert.ok(b.events.some((e) => e.k === 'special' && e.side === 0 && e.id === 'guanyu'));
});

test('special: the right weather doubles it', () => {
  const hit = (weather) => {
    const b = new E.Battle({ seed: 5, mine: ['guanyu', 'spear'], theirs: ['xuchu', 'spear'], specials: true, weather: weather });
    b.sides[1].food = 9999;
    const foe = b.deploy(1, 1);
    foe.hp = foe.maxHp = 100000;
    b.sides[0].special = 1;
    b.useSpecial(0);
    return 100000 - foe.hp;
  };
  const dry = hit('clear'), wet = hit('rain');   // 관우 청룡참 loves the rain
  assert.ok(dry > 0, 'the special hits');
  assert.strictEqual(wet, dry * 2, 'rain ' + wet + ' vs clear ' + dry);
});

test('weather shift: once, between 80 and 100 s, to another weather, the same for the same seed', () => {
  const cfg = { seed: 21, mine: ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'], theirs: ['caocao', 'xuchu', 'dianwei', 'spear', 'archer'], weather: 'clear' };
  const seen = [];
  for (const c of [Object.assign({}, cfg, FUN), Object.assign({}, cfg, FUN)]) {
    const b = new E.Battle(Object.assign({ aiMine: true }, c));
    let shiftAt = null, shifts = 0;
    while (!b.over && b.t < 120) {
      b.step(1 / 20);
      for (const e of b.events) if (e.k === 'wx') { shifts++; shiftAt = b.t; assert.notStrictEqual(e.id, 'clear'); }
      b.events.length = 0;
    }
    if (b.t >= 100) { assert.strictEqual(shifts, 1); assert.ok(shiftAt >= 80 && shiftAt <= 100.1, 'at ' + shiftAt); }
    seen.push([b.weather, shiftAt]);
  }
  assert.deepStrictEqual(seen[0], seen[1]);
  const plain = new E.Battle(cfg);
  assert.strictEqual(plain.wxShiftAt, Infinity, 'off unless cfg.wxShift');
});

test('counter: a class-advantage blow is marked for the big gold number', () => {
  const b = new E.Battle({ seed: 8, mine: ['spear', 'archer'], theirs: ['cavalry', 'archer'], aiMine: true });
  let counter = 0, plain = 0;
  for (let i = 0; i < 60 * 20 && !b.over; i++) {
    b.step(1 / 20);
    for (const e of b.events) if (e.k === 'hit') { if (e.counter) counter++; else plain++; }
    b.events.length = 0;
  }
  assert.ok(counter > 0 && plain > 0, 'counter ' + counter + ' plain ' + plain);
});

test('balance with specials and weather shift: every hero 38-62%, stages clear, legends still lose to the combo', () => {
  const r = E.rng(77);
  const ids = HEROES.map((u) => u.id);
  const w = {}, g = {};
  ids.forEach((h) => { w[h] = 0; g[h] = 0; });
  const team = () => { const s = new Set(); while (s.size < 3) s.add(ids[Math.floor(r() * ids.length)]); return ['spear', 'archer', ...s]; };
  for (let i = 0; i < 300; i++) {
    const a = team(), b = team();
    for (const swap of [0, 1]) {
      const m = swap ? b : a, t = swap ? a : b;
      const bt = run(Object.assign({ seed: 1000 + i * 2 + swap, mine: m, theirs: t }, FUN));
      for (const h of m.slice(2)) g[h]++;
      for (const h of t.slice(2)) g[h]++;
      for (const h of (bt.winner === 0 ? m : t).slice(2)) w[h]++;
    }
  }
  for (const h of ids) {
    const pct = (w[h] / g[h]) * 100;
    assert.ok(pct >= 38 && pct <= 62, h + ' wins ' + pct.toFixed(1) + '% with specials');
  }
  const legends = HEROES.filter((u) => u.tier === 'legend').map((u) => u.id);
  const combo = ['zhaoyun', 'ganning', 'zhangfei', 'lumeng', 'xiahouyuan'];
  let lw = 0;
  for (let i = 0; i < 100; i++) {
    const swap = i % 2;
    const bt = run(Object.assign({ seed: 500 + i, mine: swap ? combo : legends, theirs: swap ? legends : combo }, FUN));
    if (bt.winner === (swap ? 1 : 0)) lw++;
  }
  assert.ok(lw < 40, 'legends won ' + lw + ' of 100 with specials');
  const src = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const STAGES = Function('"use strict"; return ' + src.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
  const t5 = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];
  for (const st of STAGES) {
    let wins = 0;
    for (let i = 0; i < 40; i++) {
      const lv = st.lv > 1 ? 3 : 1, myLevels = {};
      t5.forEach((id) => { myLevels[id] = lv; });
      const bt = run(Object.assign({ seed: 9000 + st.n * 100 + i, mine: t5, theirs: st.theirs, enemyNation: st.nation,
        enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, myLevels: myLevels }, FUN));
      if (bt.winner === 0) wins++;
    }
    assert.ok(wins >= 8, 'stage ' + st.n + ' won ' + wins + ' of 40 with specials');
  }
});

// v1.5.0: battlefields and named weather-on-field mixes
const T5 = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];
const FOE = ['spear', 'archer', 'cavalry', 'xuchu', 'xiahoudun'];

test('fields: off unless cfg.field, so older seeds replay the same', () => {
  const cfg = { seed: 44, mine: T5, theirs: FOE, weather: 'rain' };
  const a = run(cfg), b = run(Object.assign({ field: 'nowhere' }, cfg));
  assert.strictEqual(a.field, ''); assert.strictEqual(b.field, '');
  assert.deepStrictEqual([a.winner, a.t, a.sides[0].castle, a.sides[1].castle], [b.winner, b.t, b.sides[0].castle, b.sides[1].castle]);
  assert.strictEqual(a.comboId, '');
});

test('fields change the numbers the guide promises', () => {
  const mk = (field, w, side) => { const b = new E.Battle({ seed: 1, mine: ['zhouyu', 'cavalry', 'archer', 'spear', 'guanyu'], theirs: ['spear'], weather: w || 'clear', windSide: side || 0, field: field }); b.sides[0].food = 99999; return b; };
  let b = mk('gate'); const gc = b.deploy(0, 1);
  assert.ok(Math.abs(b.atkMulNow(gc) - 1.1) < 1e-9, 'gate cavalry +10%');
  assert.strictEqual(E.TERRAIN.gate.wall, 1.2);
  b = mk('canyon'); const cc = b.deploy(0, 1), ca = b.deploy(0, 2);
  assert.ok(Math.abs(b.atkMulNow(cc) - 0.8) < 1e-9, 'canyon cavalry -20%');
  assert.ok(Math.abs(b.rangeOf(ca) - U.BY_ID.archer.range * 1.15) < 1e-9, 'canyon archer range +15%');
  assert.strictEqual(b.rockEvery(), 30);
  b = mk('night'); assert.ok(Math.abs(b.arrowMiss() - 0.1) < 1e-9, 'night arrows miss 10%');
  b = mk('snowfield'); const sg = b.deploy(0, 4);
  assert.ok(Math.abs(b.speedMul(sg) - 0.8) < 1e-9, 'snow road move -20%');
  assert.ok(Math.abs(b.fireMul(0) - 0.7) < 1e-9, 'snow road fire -30%');
  assert.strictEqual(b.chillEvery(), 10);
  b = mk('sea'); const zy = b.deploy(0, 0), sc = b.deploy(0, 1);
  assert.ok(Math.abs(b.atkMulNow(sc) - 0.75) < 1e-9, 'sea cavalry -25%');
  assert.ok(Math.abs(b.atkMulNow(zy) - 1.5 * 1.2) < 1e-9, 'sea: Zhou Yu fire +50% and navy +20%');
});

test('combos: six named mixes, set at the start and again when the weather turns', () => {
  const want = { 'rain|canyon': 'landslide', 'snow|snowfield': 'blizzard', 'fog|night': 'pitch', 'fog|sea': 'strawboats', 'wind|sea': 'eastwind', 'rain|sea': 'storm', 'lightning|sea': 'tempest' };
  for (const k of Object.keys(want)) {
    const [w, f] = k.split('|');
    const b = new E.Battle({ seed: 2, mine: T5, theirs: FOE, weather: w, windSide: 0, field: f });
    assert.strictEqual(b.comboId, want[k], k);
  }
  assert.deepStrictEqual(E.COMBO_IDS.slice().sort(), Object.values(want).concat(['thunder']).sort());
  assert.strictEqual(new E.Battle({ seed: 2, mine: T5, theirs: FOE, weather: 'clear', field: 'sea' }).comboId, '');
  let b = new E.Battle({ seed: 2, mine: T5, theirs: FOE, weather: 'rain', field: 'canyon' });
  assert.strictEqual(b.rockEvery(), 15, 'landslide: rocks twice as often');
  b = new E.Battle({ seed: 2, mine: T5, theirs: FOE, weather: 'snow', field: 'snowfield' });
  assert.strictEqual(b.chillEvery(), 5, 'blizzard: cold twice as often');
  b = new E.Battle({ seed: 2, mine: T5, theirs: FOE, weather: 'wind', windSide: 1, field: 'sea' });
  assert.ok(Math.abs(b.fireMul(1) - 3) < 1e-9 && Math.abs(b.fireMul(0) - 1.5) < 1e-9, 'east wind doubles fire for the side the wind is behind');
  let found = 0;
  for (let seed = 1; seed < 60 && !found; seed++) {
    b = new E.Battle(Object.assign({ aiMine: true, seed, mine: T5, theirs: FOE, weather: 'clear', field: 'sea' }, FUN));
    while (!b.over && !b.wxShifted) b.step(1 / 20);
    if (b.wxShifted) {
      const e = b.events.find((x) => x.k === 'wx');
      const exp = want[b.weather + '|sea'] || '';
      assert.strictEqual(b.comboId, exp); if (e) assert.strictEqual(e.combo, exp);
      if (exp) found++;
    }
  }
  assert.ok(found > 0, 'a turn in the weather can make a mix');
});

test('field events: rocks every 30 s (15 s in a landslide) and the cold every 10 s', () => {
  const count = (w, f, upto) => {
    const b = new E.Battle({ aiMine: true, seed: 3, mine: T5, theirs: FOE, weather: w, field: f });
    const seen = { rock: [], chill: [], ambush: 0 };
    while (!b.over && b.t < upto) {
      b.step(1 / 20);
      for (const e of b.events) { if (e.k === 'rock' || e.k === 'chill') seen[e.k].push(Math.round(b.t)); if (e.k === 'ambush') seen.ambush++; }
      b.events.length = 0;
    }
    return seen;
  };
  let s = count('clear', 'canyon', 95);
  assert.deepStrictEqual(s.rock, [30, 60, 90]);
  s = count('rain', 'canyon', 95);
  assert.deepStrictEqual(s.rock, [15, 30, 45, 60, 75, 90]);
  s = count('clear', 'snowfield', 41);
  assert.deepStrictEqual(s.chill, [10, 20, 30, 40]);
  s = count('clear', 'night', 60);
  assert.ok(s.ambush > 0, 'ambushes at night');
  assert.strictEqual(count('clear', 'gate', 60).ambush, 0, 'no ambush by day');
});

test('v1.6.0 lightning: a bolt every 10 s, heroes hit about twice as often as soldiers', () => {
  const b = new E.Battle({ aiMine: true, seed: 5, mine: T5, theirs: FOE, weather: 'lightning' });
  const at = [];
  while (!b.over && b.t < 55) {
    b.step(1 / 20);
    for (const e of b.events) if (e.k === 'bolt') at.push(Math.round(b.t));
    b.events.length = 0;
  }
  assert.deepStrictEqual(at, [10, 20, 30, 40, 50]);
  assert.strictEqual(E.WEATHER.lightning.boltDmg, 60);
  /* one hero and one soldier on the field: the sky picks the hero about 2 in 3 */
  const t = new E.Battle({ seed: 9, mine: ['guanyu', 'spear'], theirs: ['spear'], weather: 'lightning' });
  t.sides[0].food = 99999;
  const h = t.deploy(0, 0), s = t.deploy(0, 1);
  let hero = 0;
  for (let i = 0; i < 900; i++) {
    t.events.length = 0;
    t.stepSky(10);
    const e = t.events.find((x) => x.k === 'bolt');
    if (e.uid === h.uid) hero++;
    h.hp = h.maxHp; s.hp = s.maxHp;
  }
  const share = hero / 900;
  assert.ok(share > 0.6 && share < 0.73, 'hero share ' + share.toFixed(2));
});

test('v1.6.0: without cfg.lightning a turn in the weather picks as it always did', () => {
  for (let seed = 1; seed < 40; seed++) {
    const cfg = { seed, mine: T5, theirs: FOE, weather: 'clear', specials: true, wxShift: true };
    const a = new E.Battle(cfg), b = new E.Battle(Object.assign({ lightning: true }, cfg));
    assert.ok(E.WEATHER_IDS.includes(a.wxNext) && a.wxNext !== 'lightning');
    assert.ok(E.WEATHER_ALL.includes(b.wxNext));
  }
  let seen = 0;
  for (let seed = 1; seed < 80; seed++) if (new E.Battle({ seed, mine: T5, theirs: FOE, weather: 'rain', wxShift: true, lightning: true }).wxNext === 'lightning') seen++;
  assert.ok(seen > 0, 'with cfg.lightning the sky can turn to lightning');
});

test('v1.6.0 thunderstorm: rain meeting lightning bolts every 5 s and seals fire', () => {
  let b = null;
  for (let seed = 1; seed < 200; seed++) {
    const t = new E.Battle(Object.assign({ aiMine: true, seed, mine: T5, theirs: FOE, weather: 'rain', lightning: true }, FUN));
    if (t.wxNext === 'lightning') { b = t; break; }
  }
  assert.ok(b, 'a seed where the rain turns to lightning');
  let e = null;
  while (!b.over && !b.wxShifted) { b.events.length = 0; b.step(1 / 20); }
  e = b.events.find((x) => x.k === 'wx');
  assert.strictEqual(b.comboId, 'thunder');
  assert.strictEqual(b.boltEvery(), 5);
  assert.strictEqual(b.burnMul(), 0, 'no burns in the thunderstorm');
  assert.strictEqual(e.combo, 'thunder');
  /* and the other way: lightning turning to rain */
  for (let seed = 1; seed < 200; seed++) {
    const t = new E.Battle(Object.assign({ aiMine: true, seed, mine: T5, theirs: FOE, weather: 'lightning', lightning: true }, FUN));
    if (t.wxNext !== 'rain') continue;
    while (!t.over && !t.wxShifted) t.step(1 / 20);
    assert.strictEqual(t.comboId, 'thunder'); assert.strictEqual(t.boltEvery(), 5);
    break;
  }
  const s = new E.Battle({ seed: 2, mine: T5, theirs: FOE, weather: 'lightning', field: 'sea' });
  assert.strictEqual(s.comboId, 'tempest'); assert.ok(Math.abs(s.arrowMiss() - 0.2) < 1e-9, 'storm at sea: arrows miss 20%');
});

test('v1.6.0 canyon single file and night sight', () => {
  const b = new E.Battle({ aiMine: true, seed: 4, mine: T5, theirs: FOE, weather: 'clear', field: 'canyon' });
  let waits = 0, cut = 0;
  const F = E.TERRAIN.canyon.file;
  while (!b.over && b.t < 90) {
    const before = new Map(b.units.filter((u) => !u.dead).map((u) => [u, { x: u.x, kb: u.kb, stun: u.stun }]));
    b.step(1 / 20);
    for (const [u, p] of before) {
      assert.strictEqual(u.lane, 2, 'one file on the canyon road');
      if (u.dead) continue;
      const d = u.side === 0 ? -1 : 1, fwd = (u.x - p.x) * d;
      if (fwd <= 0) { if (p.kb <= 0 && p.stun <= 0 && b.queued(u)) waits++; continue; }
      /* a unit that walked this step ends no closer than the file gap (less one step) to the friend ahead */
      for (const o of b.units) {
        if (o === u || o.dead || o.side !== u.side) continue;
        const gap = (o.x - u.x) * d;
        /* v1.8.0: a friend knocked back into us this step was pushed, nobody walked through it */
        const po = before.get(o);
        if (po && (o.x - po.x) * d < 0) continue;
        if (gap > 0 && gap < F - 3) cut++;
      }
    }
    b.events.length = 0;
  }
  assert.ok(waits > 0, 'some wait their turn in the file');
  assert.strictEqual(cut, 0, 'nobody walks through the friend in front');
  const mk = (w, f) => { const t = new E.Battle({ seed: 1, mine: ['archer', 'spear'], theirs: ['spear'], weather: w, field: f }); t.sides[0].food = 9999; return t; };
  let t = mk('clear', 'night'); let a = t.deploy(0, 0), sp = t.deploy(0, 1);
  assert.ok(Math.abs(t.rangeOf(a) - U.BY_ID.archer.range * 0.7) < 1e-9, 'night: archers see 30% less far');
  assert.strictEqual(t.rangeOf(sp), U.BY_ID.spear.range, 'night: blades unchanged');
  t = mk('fog', 'night'); a = t.deploy(0, 0);
  assert.ok(Math.abs(t.rangeOf(a) - U.BY_ID.archer.range * 0.5) < 1e-9, 'pitch dark: half');
});

test('straw boats: an arrow lost in the fog feeds the side it missed', () => {
  const b = new E.Battle({ aiMine: true, seed: 8, mine: ['spear', 'archer', 'huangzhong', 'taishici', 'xiahouyuan'], theirs: FOE, weather: 'fog', field: 'sea' });
  let fed = 0;
  const orig = b.emit.bind(b);
  b.emit = (e) => { if (e.k === 'miss') fed++; return orig(e); };
  while (!b.over && b.t < 90) { b.step(1 / 20); b.events.length = 0; }
  assert.ok(fed > 0, 'some arrows miss');
  assert.strictEqual(b.combo.food, 4);
});

test('fields keep every hero in a 35-65% band, with specials and weather on', () => {
  const ids = HEROES.map((u) => u.id);
  for (const f of E.FIELD_IDS) {
    const r = E.rng(77), w = {}, g = {};
    ids.forEach((h) => { w[h] = 0; g[h] = 0; });
    const team = () => { const s = new Set(); while (s.size < 3) s.add(ids[Math.floor(r() * ids.length)]); return ['spear', 'archer', ...s]; };
    for (let i = 0; i < 600; i++) {   // v1.12.0: 600 rounds; at 200 one hero could sit past 65% on noise alone (main did too at 600)
      const a = team(), b = team();
      for (const swap of [0, 1]) {
        const m = swap ? b : a, t = swap ? a : b;
        const bt = run(Object.assign({ seed: 1000 + i * 2 + swap, mine: m, theirs: t, field: f, weather: E.WEATHER_IDS[i % 5], windSide: i % 2, myStyle: 'balanced', enemyStyle: 'balanced' }, FUN));   // v1.12.0: a hero test, so both sides think alike
        for (const h of m.slice(2)) g[h]++;
        for (const h of t.slice(2)) g[h]++;
        for (const h of (bt.winner === 0 ? m : t).slice(2)) w[h]++;
      }
    }
    for (const h of ids) {
      const pct = (w[h] / g[h]) * 100;
      assert.ok(pct >= 35 && pct <= 65, f + ' ' + h + ' wins ' + pct.toFixed(1) + '%');
    }
  }
});

test('stages on their fields: the default team clears all five with specials on', () => {
  const src = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const STAGES = Function('"use strict"; return ' + src.match(/var STAGES = (\[[\s\S]*?\]);/)[1])();
  for (const st of STAGES) {
    let wins = 0;
    for (let i = 0; i < 40; i++) {
      const lv = st.lv > 1 ? 3 : 1, myLevels = {};
      T5.forEach((id) => { myLevels[id] = lv; });
      const bt = run(Object.assign({ seed: 9000 + st.n * 100 + i, mine: T5, theirs: st.theirs, enemyNation: st.nation, field: st.field,
        enemyFoodMul: st.foodMul, enemyCastle: st.enemyCastle, enemyLevel: st.lv, myLevels: myLevels }, FUN));
      if (bt.winner === 0) wins++;
    }
    assert.ok(wins >= 8, 'stage ' + st.n + ' (' + st.field + ') won ' + wins + ' of 40');
  }
});

// v1.6.0: the keep (성채) makes my wall stronger and shoots from Lv2; the field holds at most 10 of mine
test('keep: every level raises the wall, archers from Lv4 shoot the nearest enemy, Lv1-3 never shoot', () => {
  assert.strictEqual(E.KEEP_MAX, 10);
  assert.strictEqual(E.keepCost(10), 0);
  for (const lv of [1, 2, 3, 4, 7, 10]) {
    const b = new E.Battle({ seed: 5, mine: T5, theirs: T5, myKeep: lv });
    assert.strictEqual(b.sides[0].castleMax, Math.round(E.CASTLE_HP * E.KEEP[lv].hp));
    assert.strictEqual(b.sides[1].castleMax, E.CASTLE_HP);
    let shots = 0;
    for (let i = 0; i < 30 * 40 && !b.over; i++) {
      if (i % 30 === 0) { b.sides[1].food = 999; b.deploy(1, 0); }
      b.step(1 / 30);
      shots += b.events.filter(e => e.k === 'keep' && e.side === 0).length;
      assert.ok(!b.events.some(e => e.k === 'keep' && e.side === 1), 'the enemy has no keep archers');
    }
    if (lv <= 3) assert.strictEqual(shots, 0);
    else assert.ok(shots > 0, 'Lv' + lv + ' shot ' + shots);
  }
});

test('field cap: no side ever has more than FIELD_CAP alive at once', () => {
  assert.strictEqual(E.FIELD_CAP, 10);
  const b = new E.Battle({ seed: 8, mine: T5, theirs: T5 });
  let peak = 0, refused = false;
  for (let i = 0; i < 30 * 60 && !b.over; i++) {
    b.sides[0].food = 999;
    for (let s = 0; s < 5; s++) { b.sides[0].slots[s].ready = 0; if (!b.deploy(0, s) && b.onField(0) >= 10) refused = true; }
    b.step(1 / 30);
    peak = Math.max(peak, b.onField(0));
  }
  assert.ok(peak <= 10, 'peak ' + peak);
  assert.ok(refused, 'a deploy at the cap was refused');
});

// ---------- v1.7.0: 계략 (stratagems bought and used like skills) and 인연 (bonds) ----------
test('schemes: six to buy, one 대표 계략 carried, off unless the page turns them on, ready after 8 s, again after its cooldown', () => {
  assert.deepStrictEqual(E.SCHEME_IDS, ['supply', 'morale', 'feint', 'chain', 'discord', 'empty']);
  assert.strictEqual(E.SCHEME_SLOTS, 1);
  for (const id of E.SCHEME_IDS) assert.ok(E.SCHEMES[id].cd >= 20, id + ' has a cooldown');
  assert.strictEqual(E.SCHEMES.supply.cost, 0, 'supply is free so everyone starts with one');
  const off = new E.Battle({ seed: 4, mine: ['guanyu', 'spear'], theirs: ['caocao', 'spear'] });
  for (let i = 0; i < 200; i++) off.step(1 / 20);
  assert.strictEqual(off.useScheme(0, 0), false, 'no schemes without cfg.schemes');
  const b = new E.Battle({ seed: 4, mine: ['guanyu', 'spear'], theirs: ['caocao', 'spear'], schemes: ['supply', 'empty', 'chain'], myCastle: 1e6 });
  assert.strictEqual(b.sides[0].schemes.length, 1, 'only one slot');
  assert.strictEqual(b.nextEvent, Infinity, 'schemes replace the random events');
  assert.strictEqual(b.useScheme(0, 0), false, 'not before 8 s');
  for (let i = 0; i < 9 * 20; i++) b.step(1 / 20);
  b.sides[0].food = 0;
  assert.ok(b.useScheme(0, 0), 'supply fires');
  assert.ok(b.sides[0].food >= E.SCHEMES.supply.food, 'supply adds food');
  assert.strictEqual(b.useScheme(0, 0), false, 'not again while it cools down');
  for (let i = 0; i < (E.SCHEMES.supply.cd - 1) * 20; i++) b.step(1 / 20);
  assert.strictEqual(b.useScheme(0, 0), false, 'still cooling one second before');
  for (let i = 0; i < 2 * 20; i++) b.step(1 / 20);
  assert.ok(b.useScheme(0, 0), 'ready again after the cooldown');
  assert.strictEqual(b.sides[0].schemes[0].uses, 2);
});

test('schemes do what the shop says: empty fort stops every foe, chain slows every foe', () => {
  const mk = (sc) => {
    const b = new E.Battle({ seed: 6, mine: ['zhugeliang', 'spear'], theirs: ['spear', 'archer'], schemes: [sc], aiMine: false });
    for (let i = 0; i < 9 * 20; i++) b.step(1 / 20);
    b.sides[1].food = 9999;
    b.deploy(1, 0); b.deploy(1, 1);
    return b;
  };
  let b = mk('empty');
  assert.ok(b.useScheme(0, 0));
  const foes = b.units.filter((u) => u.side === 1 && !u.dead);
  assert.ok(foes.length >= 2 && foes.every((u) => u.stun >= E.SCHEMES.empty.stun - 1e-9), 'every foe stopped');
  b = mk('chain');
  assert.ok(b.useScheme(0, 0));
  assert.ok(b.units.filter((u) => u.side === 1 && !u.dead).every((u) => u.slow >= E.SCHEMES.chain.slow - 1e-9), 'every foe slowed');
});

test('bonds: the right line-ups make them, members get the bonus, every bond has a name in both languages', () => {
  const ids = (b) => E.bondsOf(b).map((x) => x.id).sort();
  assert.deepStrictEqual(ids(['liubei', 'guanyu', 'zhangfei', 'spear', 'archer']), ['oath']);
  assert.deepStrictEqual(ids(['guanyu', 'zhangfei', 'zhaoyun', 'spear']), ['tigers']);
  assert.deepStrictEqual(ids(['guanyu', 'zhaoyun', 'spear', 'archer']), [], 'tigers need three');
  assert.deepStrictEqual(ids(['zhugeliang', 'pangtong', 'spear']), ['phoenix']);
  assert.deepStrictEqual(ids(['sunquan', 'luxun', 'lumeng']), ['jiangdong']);
  const b = new E.Battle({ seed: 2, mine: ['liubei', 'guanyu', 'zhangfei', 'spear', 'archer'], theirs: ['spear'] });
  b.sides[0].food = 9999;
  const gy = b.deploy(0, 1);
  const base = U.BY_ID.guanyu.hp;
  assert.strictEqual(gy.maxHp, Math.round(base * (1 + U.NATION_BONUS.shu.hp) * 1.15), 'oath +15% HP on top of the Shu bonus');
  const I18N = fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8');
  const guide = fs.readFileSync(path.join(APP, 'guide.html'), 'utf8');
  for (const bd of E.BONDS) {
    assert.strictEqual((I18N.match(new RegExp("'bond\\." + bd.id + "':", 'g')) || []).length, 2, bd.id + ' KO and EN name');
    for (const id of bd.ids) assert.ok(U.BY_ID[id], bd.id + ' names a real hero: ' + id);
  }
  for (const id of E.SCHEME_IDS) assert.strictEqual((I18N.match(new RegExp("'scheme\\." + id + "':", 'g')) || []).length, 2, id + ' KO and EN name');
  for (const id of ['supply', 'chain', 'feint', 'empty']) assert.ok(guide.includes(E.SCHEMES[id].cost + ''), 'guide lists ' + id + ' price');
  assert.ok(guide.includes('와룡봉추') && guide.includes('도원결의'), 'guide lists the bonds');
});

test('v1.8.0 enemy AI: both sides bring out heroes and legends, not only soldiers', () => {
  const teams = [T5, FOE, ['spear', 'archer', 'caocao', 'xuchu', 'xiahouyuan'], ['spear', 'archer', 'ganning', 'taishici', 'zhouyu']];
  const n = [{}, {}];
  for (let seed = 1; seed <= 20; seed++) {
    for (let a = 0; a < teams.length; a++) {
      const b = new E.Battle({ aiMine: true, seed, mine: teams[a], theirs: teams[(a + 1) % teams.length] });
      const dep = b.deploy.bind(b);
      b.deploy = (side, k) => { const t = b.sides[side].slots[k].def.tier; n[side][t] = (n[side][t] || 0) + 1; return dep(side, k); };
      let i = 0;
      while (!b.over && i < 20000) { b.step(1 / 20); i++; }
    }
  }
  for (const side of [0, 1]) {
    assert.ok((n[side].hero || 0) >= 80, 'side ' + side + ' heroes ' + n[side].hero);
    assert.ok((n[side].legend || 0) >= 20, 'side ' + side + ' legends ' + n[side].legend);
  }
});

// ---------- v1.10.0: bonds grow with members, castle names, admin mode never saves ----------
test('v1.10.0 bonds grow with members; every stage names its castle; admin mode writes nothing', () => {
  const T = E.BONDS.find((b) => b.id === 'tigers');
  assert.strictEqual(E.bondAt(T, 2), null, 'two of the tigers is not a bond yet');
  const t3 = E.bondAt(T, 3), t5 = E.bondAt(T, 5);
  assert.ok(t5.atk > t3.atk && (t5.hp || 0) > (t3.hp || 0), 'five tigers beat three');
  const all = ['guanyu', 'zhangfei', 'zhaoyun', 'machao', 'huangzhong'].filter((id) => U.BY_ID[id]);
  if (all.length === 5) assert.strictEqual(E.bondsOf(all)[0].bond.n, 5);
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const I18N = fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8');
  const castles = [...G.matchAll(/\{ n: \d+, castle: '([a-z]+)'/g)].map((m) => m[1]);
  assert.ok(castles.length >= 5, 'stages carry a castle name');
  for (const c of castles) assert.strictEqual((I18N.match(new RegExp("'castle\\." + c + "':", 'g')) || []).length, 2, c + ' KO and EN');
  assert.ok(/function saveRec\(\) \{\s*if \(ADMIN\) return;/.test(G), 'saveRec stops in admin mode');
  assert.ok(G.includes("admin=mintgm"), 'hidden admin door');
  for (const k of ['admin.badge', 'admin.note', 'admin.leave']) assert.strictEqual((I18N.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length, 2, k);
});

// ---------- v1.11.0: vibration has its own switch, two new sounds, auto quality, admin frame meter ----------
test('v1.11.0 vibration switch apart from sound; tap and coin sounds; auto quality steps down; admin meter', () => {
  const A = require(path.join(APP, 'audio.js'));
  for (const k of ['tap', 'coin']) assert.strictEqual(typeof A[k], 'function', 'sound ' + k);
  A.setMuted(true);
  assert.doesNotThrow(() => { A.tap(); A.coin(); }, 'muted sounds stay quiet without an audio context');
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const I18N = fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8');
  assert.ok(H.includes('id="vibeBtn"') && H.includes('id="admFps"'), 'vibration button and admin meter in the page');
  assert.ok(/buzzOff: !!r\.buzzOff/.test(G), 'the switch is kept in the same record');
  assert.ok(/function buzz\(ms\) \{\s*if \(rec\.buzzOff \|\| REDUCED \|\| !CAN_BUZZ\) return;/.test(G), 'buzz follows its own switch, not the mute');
  assert.ok(/qCap = qCap > 2 \? 2 : 1\.5/.test(G) && /function fieldDpr\(\) \{ return Math\.min\(dpr\(\), qCap\); \}/.test(G), 'quality steps ×3 → ×2 → ×1.5');
  assert.ok(/var k = fieldDpr\(\);/.test(G), 'the field is sized by the capped ratio');
  for (const k of ['admin.fps', 'a11y.vibeOff', 'a11y.vibeOn']) assert.strictEqual((I18N.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length, 2, k);
});

// ---------- v1.11.0: the cannon blast lands when the shells do; the gacha plays in five steps ----------
test('v1.11.0 cannon: shells fly CANNON_FLY seconds, the damage lands with them, then cannonLand names who was hit', () => {
  assert.ok(E.CANNON_FLY >= 0.5, 'shells stay in the air long enough to be seen');
  const b = new E.Battle({ seed: 3, mine: ['spear'], theirs: ['spear'] });
  b.sides[1].food = 9999; const foe = b.deploy(1, 0);
  const hp0 = foe.hp;
  b.sides[0].cannon = 1;
  assert.ok(b.fireCannon(0), 'fires when full');
  const shot = b.events.find((e) => e.k === 'cannon');
  assert.ok(shot && shot.aims.includes(foe.uid), 'the shot names its targets');
  assert.strictEqual(foe.hp, hp0, 'nothing is hurt while the shells are in the air');
  let land = null, t = 0;
  while (!land && t < 2) { b.events.length = 0; b.step(1 / 20); t += 1 / 20; land = b.events.find((e) => e.k === 'cannonLand'); }
  assert.ok(land && t >= E.CANNON_FLY - 0.06, 'the blast comes when the shells land');
  assert.ok(land.hit.includes(foe.uid) && (foe.hp < hp0 || foe.dead), 'the target takes the blast');
  assert.ok(!b.fireCannon(0), 'empty again after a shot');
});

test('v1.11.0 gacha film: lever, roll, grade steps, pop, entrance; capsule sounds; every legend has a line', () => {
  const A = require(path.join(APP, 'audio.js'));
  for (const k of ['capDrop', 'capUp', 'capPop']) assert.strictEqual(typeof A[k], 'function', 'sound ' + k);
  A.setMuted(true);
  assert.doesNotThrow(() => { A.capDrop(); A.capUp(3); A.capPop('legend'); });
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  assert.ok(/function gOpenAt\(tier\) \{ return G_LAND \+ 50 \+ TIERS\.indexOf\(tier\) \* G_STEP; \}/.test(G), 'higher grades open later, one step a grade');
  assert.ok(G.includes("m.classList.add('lv' + s)") && G.includes("m.classList.add('is-open')"), 'grade steps and the pop');
  assert.ok(G.includes("'g-pillar'") && G.includes("'g-line'"), 'pillar of light and the legend line');
  assert.ok(G.includes("capsuleEl('gc-cap')"), '10-pull capsules drop into the grid');
  assert.ok(G.includes("$('gGrid').addEventListener('click'"), 'a tap on the grid skips the drops too');
  assert.ok(/if \(REDUCED\) \{ reveal\(\); return; \}/.test(G), 'reduced motion goes straight to the result');
  for (const k of ['@keyframes gm-roll', '@keyframes gm-ring', '@keyframes g-pillar', '@keyframes gc-drop']) assert.ok(C.includes(k), k);
  const tail = C.slice(C.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  assert.ok(tail.includes('.gm-roll') && tail.includes('.gc-cap'), 'reduced motion stops the film');
  for (const u of U.UNITS.filter((x) => x.tier === 'legend')) assert.ok(u.lineKo && u.lineEn, u.id + ' has a line in both languages');
});

// ---------- v1.11.1: the admin bar follows the KO/EN switch ----------
test('v1.11.1 admin bar is rebuilt in the new language when KO/EN changes', () => {
  const g = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const fn = g.slice(g.indexOf('function renderAdmin'), g.indexOf('function renderStart'));
  assert.match(fn, /data-lang/, 'remembers the language it was built in');
  assert.match(fn, /getAttribute\('data-lang'\) !== lang\(\)/, 'rebuilds when the language differs');
  assert.match(fn, /\$\('admField'\)\.value = ADMIN\.field/, 'keeps the picked field after a rebuild');
  const r = g.slice(g.indexOf('function relabel'), g.indexOf('function relabel') + 400);
  assert.match(r, /renderStart\(\)/, 'relabel redraws the start screen, which redraws the admin bar');
});

test('v1.12.0 line-up of up to six, two hero skills with their own gauges', () => {
  assert.strictEqual(E.TEAM_MAX, 6);
  assert.strictEqual(E.SKILL_SLOTS, 2);
  const six = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer', 'cavalry'];
  const b = new E.Battle({ seed: 3, mine: six, theirs: ['caocao', 'spear'], specials: true, leads: ['zhaoyun', 'guanyu'], myCastle: 1e6 });
  assert.strictEqual(b.sides[0].slots.length, 6, 'six deploy buttons');
  assert.deepStrictEqual(b.sides[0].leads, ['zhaoyun', 'guanyu'], 'the picked order is kept');
  assert.strictEqual(b.sides[0].gauges.length, 2, 'one gauge each');
  assert.deepStrictEqual(E.leadsOf(six, ['spear', 'caocao', 'zhangfei', 'guanyu', 'zhaoyun']), ['zhangfei', 'guanyu'], 'only line-up heroes with a special, two at most');
  assert.deepStrictEqual(E.leadsOf(['spear', 'archer'], ['guanyu']), [], 'a hero not going out cannot bring a skill');
  b.sides[0].gauges[1] = 1;
  assert.strictEqual(b.canSpecial(0, 0), false, 'the first gauge is still empty');
  assert.ok(b.useSpecial(0, 1), 'the second skill fires on its own gauge');
  assert.ok(b.sides[0].gauges[1] < 0.2 && b.sides[0].gauges[0] < 1, 'only that gauge is spent');
  const one = new E.Battle({ seed: 3, mine: ['spear'], theirs: ['caocao'] });
  assert.strictEqual(one.sides[0].slots.length, 1, 'one hero is enough to march');
});

test('v1.12.0 enemy temperaments: nine, picked by the seed, can be set, food tuned per temperament', () => {
  assert.strictEqual(E.STYLE_IDS.length, 9);
  for (const id of E.STYLE_IDS) { assert.ok(E.STYLES[id], id); assert.ok(E.STYLES[id].eco >= 0.95 && E.STYLES[id].eco <= 1.35, id + ' eco'); }
  assert.strictEqual(E.pickStyle(42), E.pickStyle(42), 'the same seed gives the same temperament');
  const seen = new Set();
  for (let s = 1; s < 200; s++) seen.add(E.pickStyle(s));
  assert.strictEqual(seen.size, 9, 'all nine come up');
  const b = new E.Battle({ seed: 5, mine: ['spear'], theirs: ['spear'], enemyStyle: 'rush', enemyFoodMul: 1 });
  assert.strictEqual(b.enemyStyle, 'rush');
  assert.ok(Math.abs(b.sides[1].foodMul - E.STYLES.rush.eco) < 1e-9, 'the temperament food is applied');
  global.window = {};
  require(path.join(APP, 'i18n.js'));
  const D = global.window.MM_I18N;
  for (const lang of ['ko', 'en']) for (const id of E.STYLE_IDS) { assert.ok(D[lang]['style.' + id], lang + ' ' + id); assert.ok(D[lang]['style.' + id + '.desc'], lang + ' ' + id + ' desc'); }
});

test('v1.12.0 battle prep: one screen with hero, skill and stratagem slots; tap popup and drag; codex only looks', () => {
  const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  for (const id of ['prepScreen', 'prepSlots', 'prepBench', 'prepSkills', 'prepSkillList', 'prepScheme', 'prepSchemeList', 'prepDone', 'spZone', 'schemeZone', 'foeChip']) assert.ok(H.includes('id="' + id + '"'), id);
  assert.ok(!H.includes('id="rosterSlots"'), 'the codex has no line-up slots any more');
  assert.ok(G.includes("function popHero(") && G.includes("'ppAct'"), 'a tap opens 넣기·빼기 right there');
  assert.ok(G.includes("document.elementFromPoint(") && G.includes("data-drop"), 'drag finds its drop target');
  assert.ok(G.includes("{ passive: false }"), 'a finger drag does not scroll the page');
  assert.ok(!G.includes("className = 'd-act"), 'no add or remove button under the codex card');
  const stages = G.match(/theirs: \[[^\]]*\]/g);
  assert.ok(stages.length >= 5);
  for (const s of stages.slice(0, 5)) assert.strictEqual(s.split(',').length, 6, 'enemy line-ups are six: ' + s);
  assert.ok(/for \(var sn = 1; sn <= STAGES\.length; sn\+\+\)/.test(G), 'stars of every stage are kept on load');
});

test('v1.12.1 battle weather and enemy chips: pressable, shown only while held, hidden on release', () => {
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const C = fs.readFileSync(path.join(APP, 'style.css'), 'utf8');
  const last = C.slice(C.lastIndexOf('.wx-chip {'));
  assert.ok(/pointer-events: auto/.test(last), 'the chips take a press (they were pointer-events: none)');
  assert.ok(/min-height: 44px/.test(last), 'the press area is 44px tall');
  assert.ok(G.includes("if (id === 'wxChip') n._hold = true") && G.includes('n._hold = true; })();'), 'weather and enemy chips are hold chips');
  assert.ok(G.includes('if (el && el._hold)') && G.includes('tipShow(el); buzz(6);'), 'a press shows the bubble at once');
  assert.ok(/addEventListener\('pointerup', function \(\) \{ if \(tipLetGo\(\)\) return;/.test(G), 'letting go hides it');
  assert.ok(/addEventListener\('pointercancel', function \(\) \{ if \(tipLetGo\(\)\) return;/.test(G), 'a cancelled press hides it');
  assert.ok(G.includes('el === tipFor || el._hold) return;'), 'hover alone does not open a hold chip');
  assert.ok(!/\$\('(wx|foe)Chip'\)\.textContent =/.test(G), 'chip text goes through setChip');
});

test('v1.12.1 a flurry of blows no longer keeps the target solid white', () => {
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  const src = G.slice(G.indexOf('  var HIT_WHITE'), G.indexOf('  function dpr()'));
  const make = new Function('battle', src + '; return hitTone;');
  const battle = { t: 0 };
  const hitTone = make(battle);
  const run = (every) => {
    const u = { hurt: 0 }; let w = 0, r = 0, old = 0, n = 0, next = 0;
    for (battle.t = 0; battle.t < 3; battle.t += 1 / 60) {
      if (battle.t >= next) { u.hurt = 0.12; next += every; }   // a blow (the engine sets hurt to 0.12)
      if (u.hurt > 0) old++;
      const k = hitTone(u); if (k === 'w') w++; if (k === 'r') r++; n++;
      u.hurt = Math.max(0, u.hurt - 1 / 60);
    }
    return { old: old / n, white: w / n, red: r / n };
  };
  const flurry = run(0.1);   // 황개's whip + a burn ticking: a blow every 0.1 s
  assert.ok(flurry.old > 0.95, 'the old blink stayed white nearly all the time');
  assert.ok(flurry.white < 0.25, 'now white at most about a fifth of the time: ' + flurry.white.toFixed(2));
  assert.ok(flurry.red > 0.2, 'the blows in between show a light red tint');
  const single = run(2);     // one slow blow now and then still gets its white blink
  assert.ok(single.white > 0.02 && single.red === 0, 'a lone blow still blinks white');
  assert.ok(G.includes("var fk = hitTone(u);") && G.includes("'rgba(255, 92, 60, .42)'"), 'drawing uses the throttled tone');
});

// v1.13.0: 성채 10단계 — ten shapes, old records keep their strength and the coins they spent
test('v1.13.0 keep has ten levels with ten castle shapes; an old Lv2/Lv3 becomes Lv4/Lv7 with the same numbers', () => {
  const ids = Object.keys(E.KEEP).map(k => E.KEEP[k].id);
  assert.deepStrictEqual(ids, ['palisade', 'earth', 'stone', 'tower', 'gate', 'double', 'moat', 'pavilion', 'grand', 'imperial']);
  for (let lv = 2; lv <= 10; lv++) {
    assert.ok(E.KEEP[lv].hp > E.KEEP[lv - 1].hp, 'wall grows at Lv' + lv);
    if (E.KEEP[lv - 1].every) assert.ok(E.KEEP[lv].every <= E.KEEP[lv - 1].every && E.KEEP[lv].dmg >= E.KEEP[lv - 1].dmg, 'archers never get weaker at Lv' + lv);
  }
  const spent = n => { let c = 0; for (let l = 1; l < n; l++) c += E.keepCost(l); return c; };
  assert.strictEqual(spent(4), 300, 'old Lv2 cost 300');
  assert.strictEqual(spent(7), 900, 'old Lv3 cost 300 + 600');
  assert.deepStrictEqual([1, 2, 3, undefined, 0].map(E.keepFromOld), [1, 4, 7, 1, 1]);
  assert.deepStrictEqual([E.KEEP[4].hp, E.KEEP[4].every, E.KEEP[4].dmg, E.KEEP[4].range], [1.2, 3, 30, 110], 'old Lv2 numbers');
  assert.deepStrictEqual([E.KEEP[7].hp, E.KEEP[7].every, E.KEEP[7].dmg, E.KEEP[7].range], [1.4, 2, 40, 130], 'old Lv3 numbers');
  const T = require(path.resolve(APP, 'toon.js'));
  const svgs = [];
  for (let lv = 1; lv <= 10; lv++) svgs.push(T.castleSvg(lv, 'shu', 0).replace(/id="[a-z]\d+"|url\(#[a-z]\d+\)/g, ''));
  assert.strictEqual(new Set(svgs).size, 10, 'each level draws its own castle');
  const G = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  assert.ok(G.includes("r.keepV === 2 ? (+r.keep || 1) : E.keepFromOld(r.keep)") && G.includes('keepV: 2'), 'old records are moved over once');
  assert.ok(G.includes("TOON.castleSvg(lv,") && G.includes("'is-grow'"), 'the prep card shows the castle and grows it on a level-up');
  const H = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(/<img class="keep-pic" id="keepPic"/.test(H));
  const I = fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8');
  for (const id of ids) assert.strictEqual((I.match(new RegExp("'keep\\." + id + "'", 'g')) || []).length, 2, 'KO and EN name for ' + id);
});
