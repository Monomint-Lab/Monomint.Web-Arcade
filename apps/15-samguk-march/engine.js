/* MonoMint · NO.15 삼국 대행진 — Battle engine (v1.23.0)
   Pure logic, no DOM: the page draws what this file decides, and the node
   balance test (tools/monomint/tests/samguk_sim.test.js) runs the very same
   battles headless.

   One lane, 390 units wide. Side 0 (you) holds the castle on the right and
   marches left; side 1 holds the castle on the left and marches right.
   Food fills every second; a unit goes out when you can pay for it and its
   cooldown is over. Units walk until something of the other side is in
   range, then fight. Reaching the enemy castle, they hit the castle.

   Class counters (units.js COUNTER), nation bonus with three heroes of one
   nation, and every main / sub move (area, multi-hit, stun, knockback, buff,
   debuff, burn, heal, drain) are applied here.

   v1.1.0: the page now draws this lane top to bottom (enemy castle on top),
   stretched to fit the taller screen; the numbers here stay as they were so
   the balance does not move. New: weather (cfg.weather), random battle
   events every 30 s that help the side behind or slow the side ahead
   (cfg.events = false turns them off), and hero levels (cfg.myLevels,
   cfg.enemyLevel: +8% hp and atk per level).

   v1.5.0: battlefields (cfg.field: gate, canyon, night, snowfield, sea) with
   their own effects, and six named weather-on-field mixes (COMBOS).

   v1.6.0: lightning weather (a bolt every 10 s, heroes in iron drawn to it), the
   thunderstorm when rain and lightning meet (bolts every 5 s, fire sealed), the storm at
   sea (lightning on the sea), single file in the canyon and short sight at night.
   cfg.lightning lets a turn in the weather bring lightning; without it the old seeds
   turn the same way they always did. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./units.js'));
  else root.SamgukEngine = factory(root.SamgukUnits);
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  /* ---------- tuning ---------- */
  var FIELD_W = 390;
  var CASTLE_W = 70;
  var LEFT_FRONT = 4 + CASTLE_W;          // enemy castle's front edge
  var RIGHT_FRONT = 390 - 4 - CASTLE_W;   // your castle's front edge
  var SPAWN_GAP = 10;
  /* 첫 15초와 공성 (page flags, off unless asked so older seeds replay the same):
     cfg.vanguard — my first N soldiers go out free, with only a short wait between taps;
     cfg.foeVanguard — the other side opens with N soldiers already marching;
     cfg.sally — once, when the enemy castle falls to SALLY_AT, its strongest hero and a soldier come out;
       the number is the hero's share of full health and attack.
     The page takes all three from paceFor(stage). */
  var VANGUARD_CD = 0.25;
  var SALLY_AT = 0.5;
  /* numbers set with bot battles (all 65 places): four free soldiers swung later places to 0% or near 100%, so
     only the two opening places get the full rush; elsewhere one soldier is free and the enemy opens as before */
  function paceFor(st) {
    if (st.n <= 2) return { vanguard: 4, foeVanguard: 2, sally: 0.35 };
    if (st.n === 3) return { vanguard: 3, foeVanguard: 1, sally: 0.6 };   /* v1.27.0 처음 3판: a step between the two, so stage 3 is not a wall */
    return { vanguard: 1, foeVanguard: 0, sally: 1 };
  }
  var SEP_GAP = 0.8, SEP_SPEED = 1.6, LANE_W = 64, CROWD = 40, STICK = 10;   /* sideways spread: lanes, lanes/s, px */
  var BODY = 9;                           // half body width used for "in range"
  var ROUND_S = 180;                      // 3 minutes
  var FOOD_START = 50;
  var FOOD_RATE = 11;                     // per second at farm level 1
  var FARM_MAX = 5;
  var CANNON_S = 40;                      // seconds to charge
  var CANNON_DMG = 140;
  var CANNON_KB = 30;
  var CANNON_FLY = 0.7;                   // v1.11.0: seconds the shells fly; the blast lands when they do, not when the gun fires
  /* 영웅 위기 넉백: the first time a hero (not a soldier) drops to half HP it is pushed back and cannot be hurt for a moment.
     Two marks (2/3, 1/3) with a longer push lifted the five-legend team's win rate against the combo by about 6 points. */
  var HERO_BRACE = [0.5], BRACE_KB = 8, BRACE_S = 0.4;
  /* 결사의 충격파: once a battle, when a castle first drops to 30%, every foe on the field is pushed back (no damage) */
  var LAST_STAND_AT = 0.3, LAST_STAND_KB = 70, LAST_STAND_SIDES = [0, 1];
  var PROJ_SPEED = 320;                   // px per second
  var RANGED = 60;                        // range at or above this shoots a projectile
  /* v1.23.0: against a castle a shooter walks up to SIEGE before it shoots. Before, a bow (range 110) stopped
     at the middle of the field with nobody in front of it and shot the wall from there: it looked stuck. */
  var SIEGE = 70;
  var CASTLE_HP = 3000;
  /* v1.6.0 keep (성채) in the middle of each castle, raised with coins between battles.
     v1.13.0: ten levels, each with its own castle shape: 목책 → 토성 → 돌성 → 망루 → 성문 → 이중 성벽 → 해자 → 누각 → 대성 → 황성.
     Archers stand on the keep from Lv4 망루. The old Lv2 is now Lv4 and the old Lv3 is Lv7 with the same numbers and the
     same coins spent to reach them (300 and 900), so an old record keeps its strength (keepFromOld). No dice. */
  var KEEP = {
    1:  { id: 'palisade', hp: 1,    every: 0,   dmg: 0,  range: 0,   cost: 100 },
    2:  { id: 'earth',    hp: 1.07, every: 0,   dmg: 0,  range: 0,   cost: 100 },
    3:  { id: 'stone',    hp: 1.13, every: 0,   dmg: 0,  range: 0,   cost: 100 },
    4:  { id: 'tower',    hp: 1.2,  every: 3,   dmg: 30, range: 110, cost: 200 },
    5:  { id: 'gate',     hp: 1.27, every: 2.7, dmg: 32, range: 115, cost: 200 },
    6:  { id: 'double',   hp: 1.33, every: 2.4, dmg: 35, range: 120, cost: 200 },
    7:  { id: 'moat',     hp: 1.4,  every: 2,   dmg: 40, range: 130, cost: 400 },
    8:  { id: 'pavilion', hp: 1.45, every: 2,   dmg: 42, range: 132, cost: 500 },
    9:  { id: 'grand',    hp: 1.5,  every: 1.9, dmg: 43, range: 136, cost: 600 },
    10: { id: 'imperial', hp: 1.55, every: 1.8, dmg: 44, range: 140, cost: 0 }
  };
  var KEEP_MAX = 10;
  function keepCost(lv) { return lv >= KEEP_MAX || !KEEP[lv] ? 0 : KEEP[lv].cost; }
  function keepFromOld(lv) { lv = +lv || 1; return lv >= 3 ? 7 : lv === 2 ? 4 : 1; }
  var LV_STEP = 0.1;                      // +10% hp and atk per level (v1.28.0: was 8%, so a level is felt)
  var EVENT_FIRST = 25, EVENT_EVERY = 30, EVENT_S = 12;
  /* v1.4.0 fun loop (both off unless the page asks, so older seeds replay the same):
     cfg.specials — the first hero of a line-up is its lead; a gauge fills with time and
     kills, and when full the lead's special can be fired once per fill. Each special
     has a weather it loves: under that sky it works twice as hard.
     cfg.wxShift — one seeded change of weather somewhere between 80 and 100 s. */
  var SPECIAL_FILL = 1 / 55;              // gauge per second (full in 55 s without kills)
  var SPECIAL_KILL = 0.06;                // extra gauge for each kill
  /* v1.25.0 군영 강화: three lasting upgrades bought with coins on the start screen (your side only) */
  var CAMP = { start: { per: 15, max: 10 }, rate: { per: 0.03, max: 10 }, cannon: { per: 0.04, max: 10 } };
  function campCost(lv) { return 60 * (lv + 1); }
  function campOf(c) { c = c || {}; var o = {}; for (var k in CAMP) o[k] = Math.max(0, Math.min(CAMP[k].max, Math.floor(+c[k] || 0))); return o; }
  /* v1.25.0 보물: one treasure per chapter. Its stars (out of 36) open three steps at 12 · 24 · 36, each a lasting bonus for
     your side only. The record keeps nothing new: the steps come from the stars you already have. */
  var TREASURE = [
    { ch: 1, id: 'qinggang', stat: 'atk', steps: [0.02, 0.04, 0.06] },
    { ch: 2, id: 'bazhen', stat: 'hp', steps: [0.03, 0.06, 0.09] },
    { ch: 3, id: 'muniu', stat: 'rate', steps: [0.03, 0.06, 0.10] },
    { ch: 4, id: 'liannu', stat: 'castle', steps: [0.05, 0.10, 0.15] },
    { ch: 5, id: 'yuxi', stat: 'food', steps: [10, 20, 30] }
  ];
  var TREASURE_AT = [12, 24, 36];
  function treasureLevel(stars) { var n = 0; for (var i = 0; i < TREASURE_AT.length; i++) if ((stars || 0) >= TREASURE_AT[i]) n = i + 1; return n; }
  /* v1.33.2 보물 강화 (대표님 "보물도 레벨업하게"): an awakened treasure can also be strengthened with coins, Lv0-5,
     each level adding a fifth of what its awakened step gives (Lv5 doubles it). Stars still decide the step. */
  var TRES_UP_MAX = 5, TRES_UP_STEP = 0.2;
  function tresUpCost(lv) { return 300 * (lv + 1); }
  function tresUpOf(u) { u = u || {}; var o = {}; TREASURE.forEach(function (tr) { o[tr.ch] = Math.max(0, Math.min(TRES_UP_MAX, Math.floor(+u[tr.ch] || 0))); }); return o; }
  function tresValue(tr, step, up) {
    if (!step) return 0;
    var v = tr.steps[step - 1] * (1 + TRES_UP_STEP * (up || 0));
    return tr.stat === 'food' ? Math.round(v) : Math.round(v * 1000) / 1000;
  }
  /* levels: { ch: step 0-3 }, ups (optional): { ch: Lv 0-5 } → { atk, hp, rate, castle, food } */
  function treasureFx(levels, ups) {
    var o = { atk: 0, hp: 0, rate: 0, castle: 0, food: 0 };
    levels = levels || {}; ups = tresUpOf(ups);
    TREASURE.forEach(function (tr) { var lv = Math.max(0, Math.min(3, Math.floor(+levels[tr.ch] || 0))); if (lv) o[tr.stat] += tresValue(tr, lv, ups[tr.ch]); });
    return o;
  }
  /* v1.27.0 대장전: on the last place of a chapter or road the enemy commander is a boss: half again as tough, and every
     few seconds a roar that shoves back the soldiers in front of it. Only a battle given cfg.boss (the page, on those
     places) has one; the AI-versus-AI balance runs never do. */
  /* v1.27.0 장수 진화: a hero or legend at Lv10 can be raised to ★1·★2·★3 with shards and coins; each star adds
     STAR_STEP to its health and attack, on your side only (cfg.myStars). */
  var STAR_MAX = 3, STAR_STEP = 0.05;
  function starCost(n) { return { shards: 10 * (n + 1), coins: 600 * Math.pow(2, n) }; }
  var BOSS_HP = 1.5, BOSS_ROAR = 9, BOSS_ROAR_FIRST = 4, BOSS_ROAR_R = 70, BOSS_KB = 26;
  var KILL_BOUNTY = 0.25;                 // v1.25.0 노획: a fallen foe feeds the side that felled it (a quarter of its food cost)
  var KILL_CAP = 12;                      // ...but never more than this, so felling a costly legend is no windfall
  var SPECIAL_WX_MUL = 2;
  var WX_SHIFT_FROM = 80, WX_SHIFT_SPAN = 20;
  /* kind: strike (n nearest foes), roar (stun n nearest), charge (all foes pushed back),
     fire (burn every foe), volley (every foe), rally (your side hits harder for s),
     guard (heal your units, mend your castle; rally heals a little too), slow (every foe slower and weaker for s) */
  var SPECIALS = {
    guanyu: { kind: 'strike', n: 3, dmg: 150, wx: 'rain' },
    zhangfei: { kind: 'roar', n: 5, stun: 3, dmg: 45, wx: 'snow' },
    zhaoyun: { kind: 'charge', kb: 45, dmg: 70, wx: 'fog' },
    zhugeliang: { kind: 'fire', dps: 14, s: 6, dmg: 40, wx: 'wind' },
    liubei: { kind: 'guard', hp: 120, castle: 150, wx: 'clear' },
    machao: { kind: 'charge', kb: 40, dmg: 80, wx: 'wind' },
    huangzhong: { kind: 'strike', n: 2, dmg: 220, wx: 'clear' },
    caocao: { kind: 'rally', atk: 0.4, s: 14, hp: 60, wx: 'clear' },
    simayi: { kind: 'slow', slow: 0.5, weak: 0.35, s: 10, dmg: 40, wx: 'fog' },
    xiahoudun: { kind: 'guard', hp: 160, castle: 60, wx: 'snow' },
    zhangliao: { kind: 'strike', n: 4, dmg: 100, wx: 'snow' },
    xuchu: { kind: 'guard', hp: 90, castle: 200, wx: 'rain' },
    dianwei: { kind: 'strike', n: 3, dmg: 115, wx: 'rain' },
    xiahouyuan: { kind: 'volley', dmg: 60, wx: 'wind' },
    sunquan: { kind: 'rally', atk: 0.35, s: 15, hp: 80, wx: 'rain' },
    zhouyu: { kind: 'fire', dps: 16, s: 6, dmg: 30, wx: 'wind' },
    ganning: { kind: 'strike', n: 4, dmg: 80, wx: 'fog' },
    taishici: { kind: 'volley', dmg: 70, wx: 'wind' },
    lumeng: { kind: 'slow', slow: 0.45, weak: 0.4, s: 10, dmg: 40, wx: 'fog' },
    huanggai: { kind: 'fire', dps: 18, s: 5, dmg: 35, wx: 'wind' },
    weiyan: { kind: 'strike', n: 3, dmg: 120, wx: 'fog' },
    xuhuang: { kind: 'strike', n: 2, dmg: 170, wx: 'rain' },
    luxun: { kind: 'fire', dps: 15, s: 6, dmg: 30, wx: 'wind' },
    pangtong: { kind: 'slow', slow: 0.45, weak: 0.3, s: 10, dmg: 40, wx: 'fog' },
    /* v1.14.0: the new legend and every 희귀 (rare) carry a special too; 일반 (common) heroes do not */
    sunce: { kind: 'charge', kb: 50, dmg: 90, wx: 'clear' },
    guanping: { kind: 'guard', hp: 100, castle: 120, wx: 'rain' },
    jiangwei: { kind: 'strike', n: 3, dmg: 110, wx: 'snow' },
    yanyan: { kind: 'volley', dmg: 55, wx: 'clear' },
    fazheng: { kind: 'slow', slow: 0.4, weak: 0.3, s: 9, dmg: 35, wx: 'fog' },
    huangyueying: { kind: 'volley', dmg: 60, wx: 'wind' },
    guojia: { kind: 'rally', atk: 0.3, s: 12, hp: 40, wx: 'clear' },
    xunyu: { kind: 'guard', hp: 110, castle: 160, wx: 'clear' },
    caoren: { kind: 'guard', hp: 140, castle: 120, wx: 'snow' },
    zhanghe: { kind: 'strike', n: 4, dmg: 85, wx: 'snow' },
    pangde: { kind: 'strike', n: 2, dmg: 180, wx: 'rain' },
    wangyi: { kind: 'volley', dmg: 55, wx: 'fog' },
    lusu: { kind: 'rally', atk: 0.3, s: 12, hp: 50, wx: 'rain' },
    sunjian: { kind: 'roar', n: 4, stun: 2.5, dmg: 50, wx: 'rain' },
    zhoutai: { kind: 'guard', hp: 150, castle: 80, wx: 'rain' },
    chengpu: { kind: 'charge', kb: 35, dmg: 70, wx: 'snow' },
    sunshangxiang: { kind: 'volley', dmg: 65, wx: 'wind' },
    daqiao: { kind: 'guard', hp: 130, castle: 80, wx: 'clear' }
  };
  function leadOf(ids) {
    for (var i = 0; i < ids.length; i++) if (SPECIALS[ids[i]]) return ids[i];
    return null;
  }
  /* v1.12.0 장수 스킬: a side carries up to SKILL_SLOTS specials, picked from its own line-up's heroes.
     want = the player's pick (heroes not in the line-up or without a special are dropped);
     with no pick, only the first hero with a special goes, as before.
     Two specials share the work: each gauge fills at SKILL2_FILL of the speed of a lone one. */
  var SKILL_SLOTS = 2, SKILL2_FILL = 0.75, TEAM_MAX = 6;
  function leadsOf(ids, want) {
    if (!Array.isArray(want)) { var one = leadOf(ids); return one ? [one] : []; }
    var out = [];
    for (var i = 0; i < want.length && out.length < SKILL_SLOTS; i++) {
      var id = want[i];
      if (SPECIALS[id] && ids.indexOf(id) >= 0 && out.indexOf(id) < 0) out.push(id);
    }
    return out;
  }

  /* weather: what it does, in numbers the page also shows */
  var WEATHER = {
    clear: {},
    rain: { burn: 0.5, fire: 0.85, nation: 'wu', speed: 1.1 },   // fire moves weaker, Wu boats faster
    snow: { speed: 0.8, cav: 0.7, nation: 'wei', home: 0.9 },  // all slower, horses most; Wei, used to the north, less
    wind: { bowUp: 1.25, bowDown: 0.85 },                        // the side with the wind behind it shoots further
    fog: { miss: 0.2, nation: 'shu', atk: 1.05 },                // shots miss; Shu knows ambush
    lightning: { boltEvery: 10, boltDmg: 60, stun: 0.6, hero: 2 } // v1.6.0: a bolt from the sky; heroes in iron are hit twice as often
  };
  var WEATHER_IDS = ['clear', 'rain', 'snow', 'wind', 'fog'];   // the v1.5.0 set: a turn in the weather picks from these unless cfg.lightning
  var WEATHER_ALL = WEATHER_IDS.concat(['lightning']);
  var FIRE = { zhouyu: 1, zhugeliang: 1, huanggai: 1, luxun: 1 };
  /* v1.5.0 battlefields (cfg.field): each one plays a little differently.
     With no cfg.field nothing here applies, so older seeds and tests stay the same. */
  var TERRAIN = {
    gate: { cav: 1.1, wall: 1.2 },                                    // horses charge the open road; blows on the gate land harder
    canyon: { cav: 0.8, bowRange: 1.15, rockEvery: 30, rockDmg: 70, rockR: 26, file: 16 }, // a narrow road in single file, archers on the cliffs, falling rocks
    night: { ambush: 1.5, arrowMiss: 0.1, sight: 0.7 },               // each unit's first blow is a surprise; arrows fly blind; shooters see 30% less far
    snowfield: { speed: 0.8, fire: 0.7, chillEvery: 10, chill: 0.03 },// deep snow, smothered fire, cold bites the soldiers
    sea: { cav: 0.75, fire: 1.5, naval: 1.2 },                        // horses stand on boats, fire jumps ship to ship, Wu admirals at home
    /* v1.29.0 three more battlefields */
    plain: { cav: 1.1, bowRange: 1.1 },                               // open fields: horses charge freely, shooters see far
    forest: { ambush: 1.3, bowRange: 0.85, fire: 1.3 },               // trees hide the first blow, block arrows, and catch fire
    marsh: { speed: 0.85, cav: 0.75, fire: 0.8 }                      // mud slows everyone, horses sink, wet reeds damp fire
  };
  var FIELD_IDS = ['gate', 'canyon', 'night', 'snowfield', 'sea', 'plain', 'forest', 'marsh'];
  var NAVAL = { zhouyu: 1, ganning: 1, huanggai: 1, luxun: 1 };
  /* weather on a field: six named mixes, each one makes one thing stronger */
  var COMBOS = {
    'rain|canyon': { id: 'landslide', rockEvery: 15 },          // rocks fall twice as often
    'snow|snowfield': { id: 'blizzard', speed: 0.85, chillEvery: 5 }, // slower still, cold twice as often
    'fog|night': { id: 'pitch', ambush: 2, sight: 0.5 },        // the first blow lands ×2, shooters see half as far
    'fog|sea': { id: 'strawboats', food: 4 },                   // each arrow lost in the fog feeds the side it missed
    'wind|sea': { id: 'eastwind', fire: 2 },                    // fire ×2 for the side with the wind behind it
    'rain|sea': { id: 'storm', arrowMiss: 0.15 },               // arrows miss in the rain at sea
    'lightning|sea': { id: 'tempest', arrowMiss: 0.2 }          // v1.6.0 the storm at sea: arrows miss 20%
  };
  /* v1.6.0: when rain and lightning meet (one turns into the other), on any field */
  var THUNDER = { id: 'thunder', boltEvery: 5, seal: true };    // bolts every 5 s, fire sealed (no burns, fire specials halved)
  var COMBO_IDS = ['landslide', 'blizzard', 'pitch', 'strawboats', 'eastwind', 'storm', 'tempest', 'thunder'];
  var NONE = {};
  /* random events: good ones go to the side behind, bad ones to the side ahead */
  var EVENTS = {
    morale: { good: true, atk: 0.2 },
    supply: { good: true, food: 80, rate: 0.3 },
    plague: { good: false, speed: 0.25 },
    feint: { good: false, atk: -0.15 }
  };
  var EVENT_IDS = ['morale', 'supply', 'plague', 'feint'];

  /* v1.7.0 계략 (stratagems): bought once in the shop with coins and kept. v1.12.0: one 대표 계략 is
     carried into a battle and can be used again and again: first after SCHEME_READY seconds, then each
     time its own cooldown (cd, seconds) runs out. The cooldowns were set with the bot battles in the test. With cfg.schemes on, the old random
     events stop: what used to happen by luck (supply, morale) is now the player's own call.
     cost: coins in the shop · s: how long it lasts */
  var SCHEMES = {
    /* v1.28.0 계략 조정: each one worth about what it costs (simulated: free supply the least, 공성계 the most) */
    supply:  { cost: 0,   cd: 60, food: 30, rate: 0.15, s: 10 },  // 군량보급: +30 food now, food +15% for 10 s
    morale:  { cost: 200, cd: 30, atk: 0.35, s: 12 },              // 사기진작: own attack +35% for 12 s
    feint:   { cost: 300, cd: 30, back: 40, amb: 0.45, s: 8 },     // 거짓퇴각: own units step back, foes take +45% for 8 s
    chain:   { cost: 400, cd: 30, slow: 0.55, weak: 0.35, fire: 0.6, s: 12 }, // 연환계: foes chained (slow 55%, hit 35% softer), fire on them +60%
    discord: { cost: 500, cd: 55, stun: 4, weak: 0.3, s: 10 },     // 이간계: the strongest foe stops 4 s, then hits 30% softer
    empty:   { cost: 600, cd: 40, stun: 5 }                        // 공성계: every foe on the field stops 5 s
  };
  var SCHEME_IDS = ['supply', 'morale', 'feint', 'chain', 'discord', 'empty'];
  var SCHEME_SLOTS = 1, SCHEME_READY = 8;

  /* v1.7.0 인연 (bonds): heroes with a story together. When every name (or `need` of them) is in
     the line-up, those heroes get the bonus; food/fire/sp bonuses are for the whole side. */
  /* v1.10.0: the more heroes a bond needs, the bigger it gets. Two-hero bonds stay small and narrow;
     the big ones grow by `steps` (3 → 4 → 5 members), so 오호대장 with all five tops every pair. */
  /* v1.14.0: every nation has its own bonds (Shu 5, Wei 5, Wu 5) and two cross the lines. */
  /* v1.28.0: hp and atk from bonds are 70% of what they were, so friends help without carrying an unlevelled team. */
  var BONDS = [
    /* 촉 */
    { id: 'oath',    ids: ['liubei', 'guanyu', 'zhangfei'], hp: 0.1, atk: 0.1 },          // 도원결의
    { id: 'tigers',  ids: ['guanyu', 'zhangfei', 'zhaoyun', 'machao', 'huangzhong'], need: 3,   // 오호대장
      steps: [{ n: 3, atk: 0.1 }, { n: 4, atk: 0.15, hp: 0.05 }, { n: 5, atk: 0.21, hp: 0.1 }] },
    { id: 'fishwater', ids: ['liubei', 'zhugeliang'], food: 0.12 },                        // 수어지교
    { id: 'phoenix', ids: ['zhugeliang', 'pangtong'], atk: 0.05, sp: 0.1 },                // 와룡봉추
    { id: 'guanclan', ids: ['guanyu', 'guanping', 'guanxing', 'guanyinping'], need: 2,      // 관씨 일가
      steps: [{ n: 2, hp: 0.05 }, { n: 3, hp: 0.08, atk: 0.05 }, { n: 4, hp: 0.11, atk: 0.09 }] },
    /* 위 */
    { id: 'clan',    ids: ['caocao', 'xiahoudun', 'xiahouyuan', 'caoren', 'caohong', 'caochun', 'caoxiu', 'caozhang'], need: 2,  // 조씨·하후씨 일가
      steps: [{ n: 2, hp: 0.05, atk: 0.05 }, { n: 3, hp: 0.11, atk: 0.11 }, { n: 4, hp: 0.14, atk: 0.14 }] },
    { id: 'guards',  ids: ['xuchu', 'dianwei'], hp: 0.1 },                               // 호위 쌍벽
    { id: 'fivegen', ids: ['zhangliao', 'yujin', 'yuejin', 'zhanghe', 'xuhuang'], need: 3,  // 오자양장
      steps: [{ n: 3, atk: 0.08, hp: 0.03 }, { n: 4, atk: 0.14, hp: 0.05 }, { n: 5, atk: 0.19, hp: 0.08 }] },
    { id: 'advisors', ids: ['guojia', 'xunyu', 'jiaxu'], need: 2,                          // 위의 모사
      steps: [{ n: 2, sp: 0.12 }, { n: 3, sp: 0.2, food: 0.06 }] },
    { id: 'jianan',  ids: ['caopi', 'caiwenji', 'zhenji'], need: 2, food: 0.1 },           // 건안 문인
    /* 오 */
    { id: 'ruse',    ids: ['zhouyu', 'huanggai'], fire: 0.2 },                             // 고육지계
    { id: 'jiangdong', ids: ['sunquan', 'ganning', 'taishici', 'lumeng', 'luxun'], need: 3,  // 강동의 호걸
      steps: [{ n: 3, atk: 0.08, food: 0.06 }, { n: 4, atk: 0.14, food: 0.1 }, { n: 5, atk: 0.19, hp: 0.08, food: 0.12 }] },
    { id: 'sunclan', ids: ['sunjian', 'sunce', 'sunquan', 'sunshangxiang', 'sunhuan', 'sunshao'], need: 2,  // 손씨 일가
      steps: [{ n: 2, hp: 0.04, atk: 0.04 }, { n: 3, hp: 0.08, atk: 0.08 }, { n: 4, hp: 0.11, atk: 0.12 }] },
    { id: 'qiao',    ids: ['sunce', 'daqiao', 'zhouyu', 'xiaoqiao'], need: 2,               // 강동이교
      steps: [{ n: 2, atk: 0.04, sp: 0.06 }, { n: 4, atk: 0.08, sp: 0.15 }] },
    { id: 'oldguard', ids: ['sunjian', 'chengpu', 'huanggai', 'handang'], need: 3,         // 손견의 숙장
      steps: [{ n: 3, hp: 0.08 }, { n: 4, hp: 0.12, atk: 0.05 }] },
    /* 나라를 넘어 */
    { id: 'rivals',  ids: ['zhugeliang', 'simayi'], sp: 0.2 },                             // 필생의 맞수
    { id: 'redcliff', ids: ['zhugeliang', 'zhouyu', 'lusu'], need: 2, fire: 0.15 }         // 적벽 연합
  ];
  var BOND_FX = ['hp', 'atk', 'food', 'fire', 'sp'];
  /* the effect a bond gives with n members (the last step it reaches) */
  function bondAt(bd, n) {
    var fx = { id: bd.id, ids: bd.ids, need: bd.need, n: n }, src = bd, i;
    if (bd.steps) { src = null; for (i = 0; i < bd.steps.length; i++) if (n >= bd.steps[i].n) src = bd.steps[i]; if (!src) return null; }
    else if (n < (bd.need || bd.ids.length)) return null;
    for (i = 0; i < BOND_FX.length; i++) if (src[BOND_FX[i]]) fx[BOND_FX[i]] = src[BOND_FX[i]];
    return fx;
  }
  /* the bonds a line-up makes, each with the members it counts and the step it reached */
  function bondsOf(ids) {
    var out = [];
    for (var b = 0; b < BONDS.length; b++) {
      var bd = BONDS[b], have = [];
      for (var i = 0; i < bd.ids.length; i++) if (ids.indexOf(bd.ids[i]) >= 0) have.push(bd.ids[i]);
      var fx = bondAt(bd, have.length);
      if (fx) out.push({ id: bd.id, bond: fx, def: bd, members: have });
    }
    return out;
  }

  /* v1.35.0 (대표님 "중복이면 그중 제일 센 거 하나만"): a hero in several bonds takes only the strongest of them
     (hp + atk + food + fire + sp, ties to the bigger bond, then the first listed). A bond is on when it is the
     strongest for at least one of its members; its team-wide part (food, fire, special charge) counts once then, and
     its hp and atk go only to the members that took it. Each reached bond comes back with on and users. */
  function bondPower(fx) { var p = 0; for (var i = 0; i < BOND_FX.length; i++) p += fx[BOND_FX[i]] || 0; return p; }
  function bondsActive(ids) {
    var all = bondsOf(ids), best = {};
    for (var b = 0; b < all.length; b++) {
      all[b].users = []; all[b].on = false;
      for (var m = 0; m < all[b].members.length; m++) {
        var id = all[b].members[m], cur = best[id];
        if (!cur || bondPower(all[b].bond) > bondPower(cur.bond) + 1e-9 || (Math.abs(bondPower(all[b].bond) - bondPower(cur.bond)) < 1e-9 && all[b].members.length > cur.members.length)) best[id] = all[b];
      }
    }
    for (var h in best) { best[h].users.push(h); best[h].on = true; }
    return all;
  }

  var REVIVE_AT = 0.3, REVIVE_S = 60;
  function farmRate(lv) { return FOOD_RATE * (1 + 0.2 * (lv - 1)); }
  function farmCost(lv) { return 40 * lv; }          // Lv2 → 3 costs 80 (plan mockup)
  function foodCap(lv) { return 300 + 150 * lv; }

  /* the plan's stars: what is left of your castle */
  function starsFor(hpPct) { return hpPct >= 0.7 ? 3 : (hpPct >= 0.35 ? 2 : 1); }

  /* mulberry32: same seed → same battle */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* which nation gets its bonus with these five slots (null if none) */
  function bonusNation(ids) {
    var count = { shu: 0, wei: 0, wu: 0 };
    for (var i = 0; i < ids.length; i++) {
      var d = U.BY_ID[ids[i]];
      if (d && d.tier !== 'soldier' && count[d.nation] !== undefined) count[d.nation]++;
    }
    for (var n in count) if (count[n] >= U.NATION_BONUS[n].need) return n;
    return null;
  }

  /* soldiers wear the colour most of the heroes in the line-up wear */
  function soldierNation(ids, fallback) {
    var count = { shu: 0, wei: 0, wu: 0 }, best = fallback || 'shu', top = 0;
    for (var i = 0; i < ids.length; i++) {
      var d = U.BY_ID[ids[i]];
      if (d && d.tier !== 'soldier') count[d.nation]++;
    }
    for (var n in count) if (count[n] > top) { top = count[n]; best = n; }
    return best;
  }

  function makeSide(idx, ids, opts) {
    var bn = bonusNation(ids);
    var slots = [];
    for (var i = 0; i < ids.length; i++) {
      var d = U.BY_ID[ids[i]];
      if (!d) continue;
      var nation = d.nation === 'any' ? soldierNation(ids, opts.nation) : d.nation;
      var cdMul = (bn === 'wu' && d.nation === 'wu') ? (1 - U.NATION_BONUS.wu.cd) : 1;
      slots.push({ id: d.id, def: d, nation: nation, cd: d.cd * cdMul, ready: 0 });
    }
    opts.keep = KEEP[opts.keep] ? opts.keep : 1;
    var bonds = bondsActive(ids).filter(function (x) { return x.on; }), bHp = {}, bAtk = {}, food = 0, fire = 0, spB = 0;
    for (var b = 0; b < bonds.length; b++) {
      var bd = bonds[b].bond;
      for (var m = 0; m < bonds[b].users.length; m++) {   /* v1.35.0: only the members that took this bond */
        var id = bonds[b].users[m];
        bHp[id] = (bHp[id] || 0) + (bd.hp || 0); bAtk[id] = (bAtk[id] || 0) + (bd.atk || 0);
      }
      food += bd.food || 0; fire += bd.fire || 0; spB += bd.sp || 0;
    }
    var schemes = [];
    var want = opts.schemes || [];
    for (var q = 0; q < want.length && schemes.length < SCHEME_SLOTS; q++) {
      if (SCHEMES[want[q]] && !schemes.some(function (x) { return x.id === want[q]; })) schemes.push({ id: want[q], cdT: 0, uses: 0 });
    }
    var leads = leadsOf(ids, opts.leads);
    var side = {
      bonds: bonds, bondHp: bHp, bondAtk: bAtk, bondFood: food, bondFire: fire, bondSp: spB,
      schemes: schemes, supT: 0, morT: 0, schemesUsed: 0,
      idx: idx, slots: slots, bonus: bn,
      food: FOOD_START + CAMP.start.per * (opts.camp ? opts.camp.start : 0) + (opts.treasure ? opts.treasure.food : 0), farm: 1,
      foodMul: (opts.foodMul || 1) * (1 + CAMP.rate.per * (opts.camp ? opts.camp.rate : 0)) * (1 + (opts.treasure ? opts.treasure.rate : 0)),
      tres: opts.treasure || null,
      cannonS: CANNON_S * (1 - CAMP.cannon.per * (opts.camp ? opts.camp.cannon : 0)),
      castle: Math.round((opts.castleHp || CASTLE_HP) * KEEP[opts.keep].hp * (1 + (opts.treasure ? opts.treasure.castle : 0))),
      castleMax: Math.round((opts.castleHp || CASTLE_HP) * KEEP[opts.keep].hp * (1 + (opts.treasure ? opts.treasure.castle : 0))),
      keep: opts.keep, keepT: KEEP[opts.keep].every,
      cannon: 0, deployed: 0, kills: 0, cannons: 0,   // v1.17.0: cannons fired, for the daily missions
      leads: leads, gauges: leads.map(function () { return 0; }), fillMul: leads.length > 1 ? SKILL2_FILL : 1,
      specials: 0, rallyT: 0, rallyAtk: 0
    };
    /* the first carried special keeps its old names (lead, special), so older code and tests read the same */
    Object.defineProperty(side, 'lead', { enumerable: true, get: function () { return this.leads[0] || null; } });
    Object.defineProperty(side, 'special', { enumerable: true,
      get: function () { return this.gauges.length ? this.gauges[0] : 0; },
      set: function (v) { if (this.gauges.length) this.gauges[0] = v; } });
    return side;
  }

  /* ---------- battle ---------- */
  function Battle(cfg) {
    this.cfg = cfg;
    this.t = 0;
    this.over = false;
    this.winner = -1;
    this.endCause = '';
    this.rand = rng(cfg.seed || 1);
    this.enemyStyle = STYLES[cfg.enemyStyle] ? cfg.enemyStyle : pickStyle(cfg.seed);
    this.sides = [
      makeSide(0, cfg.mine || [], { nation: cfg.myNation || 'shu', castleHp: cfg.myCastle, keep: cfg.myKeep, camp: cfg.myCamp ? campOf(cfg.myCamp) : null, treasure: cfg.myTreasure ? treasureFx(cfg.myTreasure, cfg.myTresUp) : null, schemes: cfg.schemes, leads: cfg.leads }),
      makeSide(1, cfg.theirs || [], { nation: cfg.enemyNation || 'wei', foodMul: cfg.enemyFoodMul, castleHp: cfg.enemyCastle, keep: cfg.enemyKeep, schemes: cfg.enemySchemes, leads: cfg.enemyLeads })
    ];
    this.sides[1].foodMul *= STYLES[this.enemyStyle].eco;   /* each temperament's food is set so they all win about as often */
    this.units = [];
    this.shots = [];
    this.events = [];   // what the page draws: hits, numbers, cannon, deaths
    this.nextId = 1;
    this.sides[0].van = Math.max(0, cfg.vanguard || 0);
    this.sallied = false;
    this.ai = [cfg.aiMine ? newAi(this, 0, cfg.myStyle, cfg.seed) : null, newAi(this, 1, this.enemyStyle, cfg.seed)];
    this.roundS = cfg.roundS || ROUND_S;
    this.weather = WEATHER[cfg.weather] ? cfg.weather : 'clear';
    this.wx = WEATHER[this.weather];
    this.windSide = this.weather === 'wind' ? (cfg.windSide === 1 ? 1 : 0) : -1;
    this.field = TERRAIN[cfg.field] ? cfg.field : '';
    this.terr = this.field ? TERRAIN[this.field] : NONE;
    this.tr = rng(((cfg.seed || 1) * 13 + 5) >>> 0);   /* the field's own dice (rocks), so the main dice stay as they were */
    this.rockT = 0; this.chillT = 0;
    this.sr = rng(((cfg.seed || 1) * 17 + 9) >>> 0);   /* the sky's own dice (bolts) */
    this.boltT = 0;
    this.thunder = false;
    this.setCombo();
    this.event = null;                 // { type, side, until }
    this.schemesOn = !!cfg.schemes;     /* v1.7.0: stratagems replace the random events */
    this.nextEvent = cfg.events === false || this.schemesOn ? Infinity : EVENT_FIRST;
    this.eventCount = 0;
    this.specialsOn = !!cfg.specials;
    this.wxShiftAt = Infinity;
    this.wxShifted = false;
    if (cfg.wxShift) {   /* its own dice, so the main dice (lanes, events) stay as they were */
      var wr = rng(((cfg.seed || 1) * 7 + 3) >>> 0);
      this.wxShiftAt = WX_SHIFT_FROM + wr() * WX_SHIFT_SPAN;
      var pool = cfg.lightning ? WEATHER_ALL : WEATHER_IDS;
      this.wxNext = pool.filter(function (id) { return id !== this.weather; }, this)[Math.floor(wr() * (pool.length - 1))];
      this.wxNextSide = wr() < 0.5 ? 0 : 1;
    }
    var foot = this.sides[1].slots.filter(function (sl) { return sl.def.tier === 'soldier'; });
    for (var f = 0; foot.length && f < (cfg.foeVanguard || 0); f++) this.spawn(1, foot[f % foot.length]);
  }

  /* the sally: the strongest hero of the enemy line-up (by cost) leads a soldier out of the gate, free and past the field cap */
  Battle.prototype.stepSally = function () {
    var s = this.sides[1];
    if (this.sallied || s.castle <= 0 || s.castle > s.castleMax * SALLY_AT) return;
    this.sallied = true;
    var boss = null, foot = null;
    for (var i = 0; i < s.slots.length; i++) {
      var sl = s.slots[i];
      if (sl.def.tier === 'soldier') foot = foot || sl;
      else if (!boss || sl.def.cost > boss.def.cost) boss = sl;
    }
    if (boss) {
      var u = this.spawn(1, boss);
      u.hp = u.maxHp = Math.round(u.maxHp * this.cfg.sally);
      u.atkMul *= this.cfg.sally;
    }
    if (foot) this.spawn(1, foot);
    this.emit({ k: 'sally', id: boss ? boss.id : '' });
  };

  Battle.prototype.shiftWeather = function () {
    this.wxShifted = true;
    this.wxShiftAt = Infinity;
    var from = this.weather;
    this.weather = this.wxNext;
    this.wx = WEATHER[this.weather];
    this.windSide = this.weather === 'wind' ? this.wxNextSide : -1;
    if ((from === 'rain' && this.weather === 'lightning') || (from === 'lightning' && this.weather === 'rain')) this.thunder = true;
    this.setCombo();
    this.emit({ k: 'wx', from: from, id: this.weather, side: this.windSide, combo: this.comboId });
  };

  /* the named mix of this weather on this field, if there is one */
  Battle.prototype.setCombo = function () {
    var c = this.thunder ? THUNDER : (this.field ? COMBOS[this.weather + '|' + this.field] : null);
    this.combo = c || NONE;
    this.comboId = c ? c.id : '';
  };
  /* fire: smothered in snow, spread at sea, doubled by the east wind */
  Battle.prototype.fireMul = function (side) {
    var m = this.terr.fire || 1;
    if (this.combo.fire && side === this.windSide) m *= this.combo.fire;
    if (side === 0 || side === 1) m *= 1 + this.sides[side].bondFire;   /* v1.7.0 bond 고육지계 */
    return m;
  };
  Battle.prototype.rockEvery = function () { return this.combo.rockEvery || this.terr.rockEvery || 0; };
  Battle.prototype.chillEvery = function () { return this.combo.chillEvery || this.terr.chillEvery || 0; };
  Battle.prototype.boltEvery = function () { return this.combo.boltEvery || this.wx.boltEvery || 0; };
  Battle.prototype.sealed = function () { return !!this.combo.seal; };
  Battle.prototype.burnMul = function () {
    if (this.combo.seal) return 0;
    return (this.weather === 'rain' ? this.wx.burn : 1) * (this.terr.fire || 1);
  };
  /* v1.6.0 lightning: a bolt every so often onto one unit, chosen by the sky's own dice */
  Battle.prototype.stepSky = function (dt) {
    var every = this.boltEvery();
    if (!every) return;
    this.boltT += dt;
    if (this.boltT < every) return;
    this.boltT -= every;
    var L = WEATHER.lightning, live = [], sum = 0, i, u;
    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) continue;
      var w = u.def.tier === 'soldier' ? 1 : L.hero;
      live.push([u, w]); sum += w;
    }
    var roll = this.sr() * sum;
    if (!live.length) { this.emit({ k: 'bolt', x: null, lane: 2 }); return; }
    for (i = 0; i < live.length; i++) { roll -= live[i][1]; if (roll < 0 || i === live.length - 1) break; }
    u = live[i][0];
    this.emit({ k: 'bolt', x: u.x, lane: u.lane, side: u.side, uid: u.uid });
    this.damage(null, u, L.boltDmg, 1 - u.side);
    if (!u.dead) u.stun = Math.max(u.stun, L.stun);
  };
  Battle.prototype.arrowMiss = function () {
    return (this.weather === 'fog' ? this.wx.miss : 0) + (this.terr.arrowMiss || 0) + (this.combo.arrowMiss || 0);
  };
  /* the field acting on its own: rocks off the cliffs, the cold of the snow */
  Battle.prototype.stepField = function (dt) {
    var i, u, every = this.rockEvery();
    if (every) {
      this.rockT += dt;
      if (this.rockT >= every) {
        this.rockT -= every;
        /* v1.6.0: the road is one file wide, so a rock lands on a stretch of it */
        var rx = LEFT_FRONT + this.tr() * (RIGHT_FRONT - LEFT_FRONT), rr = this.terr.rockR;
        this.emit({ k: 'rock', lane: 2, x: rx });
        for (i = 0; i < this.units.length; i++) {
          u = this.units[i];
          if (!u.dead && Math.abs(u.x - rx) <= rr) this.damage(null, u, this.terr.rockDmg, 1 - u.side);
        }
      }
    }
    every = this.chillEvery();
    if (every) {
      this.chillT += dt;
      if (this.chillT >= every) {
        this.chillT -= every;
        this.emit({ k: 'chill' });
        for (i = 0; i < this.units.length; i++) {
          u = this.units[i];
          if (!u.dead && u.def.tier === 'soldier') this.damage(null, u, Math.max(1, u.maxHp * this.terr.chill), 1 - u.side);
        }
      }
    }
  };

  /* ---------- lead hero special ---------- */
  /* k: which carried special (0 or 1), 0 when left out */
  Battle.prototype.specialOf = function (side, k) {
    var id = this.sides[side].leads[k || 0];
    return id ? SPECIALS[id] : null;
  };
  Battle.prototype.canSpecial = function (side, k) {
    var s = this.sides[side]; k = k || 0;
    return this.specialsOn && !this.over && !!s.leads[k] && s.gauges[k] >= 1;
  };
  /* foes, nearest to this side's castle first */
  Battle.prototype.foesByThreat = function (side) {
    var out = [];
    for (var i = 0; i < this.units.length; i++) { var u = this.units[i]; if (!u.dead && u.side !== side) out.push(u); }
    out.sort(function (a, b) { return side === 0 ? b.x - a.x : a.x - b.x; });
    return out;
  };
  Battle.prototype.useSpecial = function (side, k) {
    k = k || 0;
    if (!this.canSpecial(side, k)) return false;
    var s = this.sides[side], sid = s.leads[k], sp = SPECIALS[sid], boost = sp.wx === this.weather;
    var m = boost ? SPECIAL_WX_MUL : 1, foes = this.foesByThreat(side), i, u, own = [];
    /* v1.28.0: a special hits and heals as hard as its hero's level (the enemy's at the stage level), so levelling is felt here too */
    var lm = 1 + LV_STEP * (this.levelOf(side, U.BY_ID[sid] || { id: sid }) - 1);
    s.gauges[k] = 0;
    s.specials++;
    for (i = 0; i < this.units.length; i++) if (!this.units[i].dead && this.units[i].side === side) own.push(this.units[i]);
    this.emit({ k: 'special', side: side, id: sid, slot: k, kind: sp.kind, boost: boost });
    switch (sp.kind) {
      case 'strike':
        for (i = 0; i < Math.min(sp.n, foes.length); i++) this.damage(null, foes[i], sp.dmg * m * lm, side, true);
        break;
      case 'roar':
        for (i = 0; i < Math.min(sp.n, foes.length); i++) {
          u = foes[i]; this.damage(null, u, sp.dmg * m * lm, side, true);
          if (!u.dead) { u.stun = Math.max(u.stun, sp.stun * m); this.emit({ k: 'stun', x: u.x, lane: u.lane, uid: u.uid }); }
        }
        break;
      case 'charge':
        for (i = 0; i < foes.length; i++) { this.damage(null, foes[i], sp.dmg * m * lm, side, true); this.knock(foes[i], sp.kb * m); }
        break;
      case 'fire':
        var fm = m * this.fireMul(side), seal = this.sealed();
        if (seal) fm *= 0.5;   /* thunderstorm: fire is sealed, the special lands at half and lights nothing */
        for (i = 0; i < foes.length; i++) {
          u = foes[i]; this.damage(null, u, sp.dmg * fm * lm, side, true);
          if (!u.dead && !seal) { u.burn = Math.max(u.burn, sp.dps * fm * lm); u.burnT = Math.max(u.burnT, sp.s); }
        }
        break;
      case 'volley':
        for (i = 0; i < foes.length; i++) this.damage(null, foes[i], sp.dmg * m * lm, side, true);
        break;
      case 'rally':
        s.rallyT = sp.s * m; s.rallyAtk = sp.atk;
        /* falls through: a rallying cry also patches your units up */
      case 'guard':
        for (i = 0; i < own.length; i++) {
          u = own[i]; var hp = Math.min(u.maxHp - u.hp, Math.round(sp.hp * m * lm));
          if (hp > 0) { u.hp += hp; this.emit({ k: 'heal', x: u.x, lane: u.lane, uid: u.uid, n: hp, side: side }); }
        }
        var mend = Math.min(s.castleMax - s.castle, Math.round((sp.castle || 0) * m * lm));
        if (mend > 0) { s.castle += mend; this.emit({ k: 'mend', side: side, n: mend }); }
        break;
      case 'slow':
        for (i = 0; i < foes.length; i++) {
          u = foes[i]; if (sp.dmg) this.damage(null, u, sp.dmg * m * lm, side, true);
          if (u.dead) continue;
          u.slow = Math.max(u.slow, sp.slow); u.weak = Math.max(u.weak, sp.weak); u.debT = Math.max(u.debT, sp.s * m);
        }
        break;
      default: break;
    }
    return true;
  };

  /* weather and the current event, folded into one number per unit */
  Battle.prototype.speedMul = function (u) {
    var m = 1, w = this.wx, d = u.def;
    if (w.speed && (!w.nation || w.nation === u.nation) && this.weather === 'rain') m *= w.speed;
    if (this.weather === 'snow') m *= u.nation === w.nation ? w.home : (d.cls === 'cav' ? w.cav : w.speed);
    if (this.terr.speed) m *= this.terr.speed;
    if (this.combo.speed) m *= this.combo.speed;
    var e = this.event;
    if (e && e.side === u.side && EVENTS[e.type].speed) m *= 1 - EVENTS[e.type].speed;
    return m;
  };
  Battle.prototype.atkMulNow = function (u) {
    var m = 1, w = this.wx;
    if (this.weather === 'rain' && FIRE[u.def.id]) m *= w.fire;
    if (this.weather === 'fog' && u.nation === w.nation) m *= w.atk;
    var tr = this.terr;
    if (tr.cav && u.def.cls === 'cav') m *= tr.cav;
    if (FIRE[u.def.id]) m *= this.fireMul(u.side);
    if (tr.naval && NAVAL[u.def.id]) m *= tr.naval;
    var e = this.event;
    if (e && e.side === u.side && EVENTS[e.type].atk) m *= 1 + EVENTS[e.type].atk;
    var sd = this.sides[u.side];
    if (sd.rallyT > 0) m *= 1 + sd.rallyAtk;
    if (sd.morT > 0) m *= 1 + SCHEMES.morale.atk;   /* v1.7.0 사기진작 */
    return m;
  };
  Battle.prototype.rangeOf = function (u) {
    var r = u.def.range;
    if (this.weather === 'wind' && u.def.cls === 'bow') r *= u.side === this.windSide ? this.wx.bowUp : this.wx.bowDown;
    if (this.terr.bowRange && u.def.cls === 'bow') r *= this.terr.bowRange;
    var sight = this.combo.sight || this.terr.sight;
    if (sight && u.def.range >= RANGED) r *= sight;   /* v1.6.0 night: shooters see less far */
    return r;
  };
  Battle.prototype.foodMulNow = function (k) {
    var e = this.event, s = this.sides[k], m = s.foodMul * (1 + s.bondFood);
    if (e && e.side === k && EVENTS[e.type].rate) m *= 1 + EVENTS[e.type].rate;
    if (s.supT > 0) m *= 1 + SCHEMES.supply.rate;   /* v1.7.0 군량보급 */
    return m;
  };

  /* ---------- v1.7.0 계략 ---------- */
  Battle.prototype.canScheme = function (side, i) {
    var sc = this.sides[side].schemes[i];
    return this.schemesOn && !this.over && !!sc && sc.cdT <= 0 && this.t >= SCHEME_READY;
  };
  Battle.prototype.useScheme = function (side, i) {
    if (!this.canScheme(side, i)) return false;
    var s = this.sides[side], sc = s.schemes[i], def = SCHEMES[sc.id], foes = this.foesByThreat(side), k, u;
    sc.cdT = def.cd;
    sc.uses++;
    s.schemesUsed++;
    var ev = { k: 'scheme', side: side, id: sc.id, n: 0 };
    switch (sc.id) {
      case 'supply':
        s.food = Math.min(foodCap(s.farm), s.food + def.food);
        s.supT = def.s;
        break;
      case 'morale':
        s.morT = def.s;
        break;
      case 'feint':
        for (k = 0; k < this.units.length; k++) {
          u = this.units[k];
          if (u.dead) continue;
          if (u.side === side) this.knock(u, def.back);
          else { u.ambT = def.s; ev.n++; }
        }
        break;
      case 'chain':
        for (k = 0; k < foes.length; k++) {
          u = foes[k];
          u.slow = Math.max(u.slow, def.slow); u.weak = Math.max(u.weak, def.weak || 0); u.debT = Math.max(u.debT, def.s); u.chainT = def.s; ev.n++;
        }
        break;
      case 'discord':
        var best = null;
        for (k = 0; k < foes.length; k++) {
          u = foes[k];
          var score = (u.def.tier === 'soldier' ? 0 : 1e5) + u.hp;
          if (!best || score > best.score) best = { u: u, score: score };
        }
        if (best) {
          u = best.u;
          u.stun = Math.max(u.stun, def.stun);
          u.weak = Math.max(u.weak, def.weak); u.debT = Math.max(u.debT, def.s);
          ev.uid = u.uid; ev.x = u.x; ev.lane = u.lane; ev.n = 1;
          this.emit({ k: 'stun', x: u.x, lane: u.lane, uid: u.uid });
        }
        break;
      case 'empty':
        for (k = 0; k < foes.length; k++) { u = foes[k]; u.stun = Math.max(u.stun, def.stun); ev.n++; }
        break;
      default: break;
    }
    this.emit(ev);
    return true;
  };
  /* the enemy's stratagems: a plain rule for each, no dice, so seeds replay the same */
  Battle.prototype.thinkScheme = function (side) {
    var s = this.sides[side];
    if (!s.schemes.length || this.t < SCHEME_READY) return;
    var own = 0, foes = 0, near = 0;
    for (var q = 0; q < this.units.length; q++) {
      var u = this.units[q];
      if (u.dead) continue;
      if (u.side === side) own++;
      else {
        foes++;
        var dist = side === 0 ? RIGHT_FRONT - u.x : u.x - LEFT_FRONT;
        if (dist < 160) near++;
      }
    }
    for (var i = 0; i < s.schemes.length; i++) {
      var sc = s.schemes[i];
      if (sc.cdT > 0) continue;
      var go = sc.id === 'supply' ? s.food < 40 && this.t > 20
        : sc.id === 'morale' ? own >= 3
        : sc.id === 'feint' || sc.id === 'empty' ? near >= 2
        : sc.id === 'chain' ? foes >= 3
        : sc.id === 'discord' ? foes >= 2 : false;
      if (go) { this.useScheme(side, i); return; }
    }
  };

  Battle.prototype.rollEvent = function () {
    this.nextEvent += EVENT_EVERY;
    var type = EVENT_IDS[Math.floor(this.rand() * EVENT_IDS.length)], ev = EVENTS[type];
    var a = this.sides[0].castle / this.sides[0].castleMax, b = this.sides[1].castle / this.sides[1].castleMax;
    var behind = a < b ? 0 : (b < a ? 1 : this.eventCount % 2);
    var side = ev.good ? behind : 1 - behind;
    this.eventCount++;
    this.event = { type: type, side: side, until: this.t + EVENT_S };
    if (ev.food) this.sides[side].food = Math.min(foodCap(this.sides[side].farm), this.sides[side].food + ev.food);
    this.emit({ k: 'event', type: type, side: side });
  };

  Battle.prototype.emit = function (e) { if (this.events.length < 400) this.events.push(e); };

  /* v1.6.0 field cap: at most FIELD_CAP of one side's units on the field at once, so banked food
     can't flood the road. Most battles never reach it (in 300 bot battles the busiest moment of half
     of them was 7 units, 9 in 10 stayed at 12 or under). */
  var FIELD_CAP = 10;
  Battle.prototype.onField = function (side) {
    var n = 0;
    for (var i = 0; i < this.units.length; i++) if (!this.units[i].dead && this.units[i].side === side) n++;
    return n;
  };
  Battle.prototype.fieldCap = function () { return this.cfg.cap || FIELD_CAP; };
  Battle.prototype.canDeploy = function (side, i) {
    var s = this.sides[side], sl = s.slots[i];
    return !!sl && !this.over && sl.ready <= 0 && (this.isFree(side, i) || s.food >= sl.def.cost) && this.onField(side) < this.fieldCap();
  };
  /* a vanguard soldier: no food needed */
  Battle.prototype.isFree = function (side, i) {
    var s = this.sides[side], sl = s.slots[i];
    return s.van > 0 && !!sl && sl.def.tier === 'soldier';
  };

  Battle.prototype.deploy = function (side, i) {
    if (!this.canDeploy(side, i)) return null;
    var s = this.sides[side], sl = s.slots[i];
    if (this.isFree(side, i)) { s.van--; sl.ready = VANGUARD_CD; }
    else { s.food -= sl.def.cost; sl.ready = sl.cd; }
    return this.spawn(side, sl);
  };

  /* put one of this slot's unit out at its gate */
  Battle.prototype.spawn = function (side, sl) {
    var s = this.sides[side], d = sl.def;
    var lv = this.levelOf(side, d);
    var lvMul = 1 + LV_STEP * (lv - 1);
    var hpMul = ((s.bonus === 'shu' && d.nation === 'shu') ? 1 + U.NATION_BONUS.shu.hp : 1) * lvMul;
    var atkMul = ((s.bonus === 'wei' && d.nation === 'wei') ? 1 + U.NATION_BONUS.wei.atk : 1) * lvMul;
    hpMul *= 1 + (s.bondHp[d.id] || 0); atkMul *= 1 + (s.bondAtk[d.id] || 0);   /* v1.7.0 인연 */
    var own = side === 0 ? Math.max(0, Math.min(COLLECT_MAX, this.cfg.myBonus || 0)) : 0;   /* 도감 모음 보너스 */
    hpMul *= 1 + own; atkMul *= 1 + own;
    if (s.tres) { hpMul *= 1 + s.tres.hp; atkMul *= 1 + s.tres.atk; }   /* v1.25.0 보물 */
    var star = side === 0 && this.cfg.myStars ? Math.max(0, Math.min(STAR_MAX, Math.floor(+this.cfg.myStars[d.id] || 0))) : 0;
    if (star) { hpMul *= 1 + STAR_STEP * star; atkMul *= 1 + STAR_STEP * star; }   /* v1.27.0 장수 진화 */
    var u = {
      uid: this.nextId++, side: side, def: d, nation: sl.nation, lv: lv,
      x: side === 0 ? RIGHT_FRONT - SPAWN_GAP : LEFT_FRONT + SPAWN_GAP,
      lane: Math.floor(this.rand() * 5),   /* the dice still roll in the canyon, so the rest of the battle stays the same */
      hp: Math.round(d.hp * hpMul), maxHp: Math.round(d.hp * hpMul), atkMul: atkMul,
      cool: 0.35, atkAnim: 0, hurt: 0, stun: 0, kb: 0, buff: 0,
      slow: 0, weak: 0, debT: 0, burn: 0, burnT: 0, healT: 0, walkT: 0, ambT: 0, chainT: 0, invT: 0, braced: 0, dead: false
    };
    /* v1.23.1: the die above is only kept so later rolls do not move; the column comes from the muster order.
       Swords fill from the middle, shooters from the wings. The canyon road keeps to its middle band. */
    var rear = d.range >= RANGED ? 1 : 0, nth = (s.mustered || (s.mustered = [0, 0]))[rear]++;
    /* v1.25.0: the canyon road takes three files (lanes 1·2·3), each one queued on its own, instead of a single line */
    u.lane = this.terr.file ? (rear ? [1, 3, 2] : [2, 1, 3])[nth % 3] : (rear ? [0, 4, 1, 3, 2] : [2, 1, 3, 0, 4])[nth % 5];
    if (side === 1 && this.cfg.boss && d.id === this.cfg.boss && !this.bossUid) {   /* v1.27.0 대장전 */
      u.boss = true; u.hp = u.maxHp = Math.round(u.maxHp * BOSS_HP); u.roarT = BOSS_ROAR_FIRST; this.bossUid = u.uid;
      this.emit({ k: 'bossIn', uid: u.uid, id: d.id, x: u.x, lane: u.lane });
    }
    u.star = star;
    this.units.push(u);
    s.deployed++;
    (s.byCls || (s.byCls = {}))[d.cls] = (s.byCls[d.cls] || 0) + 1;   // for the defeat tip
    this.emit({ k: 'spawn', side: side, x: u.x, lane: u.lane, uid: u.uid, id: d.id, tier: d.tier });
    return u;
  };

  Battle.prototype.levelOf = function (side, d) {
    var lv = side === 0 ? (this.cfg.myLevels && this.cfg.myLevels[d.id]) : this.cfg.enemyLevel;
    return Math.max(1, Math.min(10, lv || 1));
  };

  Battle.prototype.upgradeFarm = function (side) {
    var s = this.sides[side];
    if (this.over || s.farm >= FARM_MAX || s.food < farmCost(s.farm)) return false;
    s.food -= farmCost(s.farm);
    s.farm++;
    return true;
  };

  /* v1.17.0 자동: the same bot that plays the enemy plays my side until it is turned off again. The player's own
     taps still work while it runs; the bot only acts on its half-second thinks. */
  Battle.prototype.setAuto = function (side, on) {
    if (this.over) return false;
    if (!on) { this.ai[side] = null; return true; }
    if (!this.ai[side]) this.ai[side] = newAi(this, side, 'balanced', (this.t * 1000 | 0) + 1);
    return true;
  };
  Battle.prototype.isAuto = function (side) { return !!this.ai[side]; };

  Battle.prototype.fireCannon = function (side) {
    var s = this.sides[side];
    if (this.over || s.cannon < 1) return false;
    s.cannon = 0;
    s.cannons++;
    /* v1.11.0: the shells are in the air for CANNON_FLY seconds; foes on the field when they land take the blast */
    var aims = [];
    for (var i = 0; i < this.units.length; i++) if (!this.units[i].dead && this.units[i].side !== side) aims.push(this.units[i].uid);
    (this.shellsDue || (this.shellsDue = [])).push({ side: side, at: this.t + CANNON_FLY });
    this.emit({ k: 'cannon', side: side, aims: aims, fly: CANNON_FLY });
    return true;
  };
  Battle.prototype.landShells = function () {
    for (var q = this.shellsDue.length - 1; q >= 0; q--) {
      var sh = this.shellsDue[q];
      if (this.t < sh.at) continue;
      this.shellsDue.splice(q, 1);
      var hit = [];
      for (var i = 0; i < this.units.length; i++) {
        var u = this.units[i];
        if (u.dead || u.side === sh.side) continue;
        hit.push(u.uid);
        this.damage(null, u, CANNON_DMG, sh.side);
        this.knock(u, CANNON_KB);
      }
      this.emit({ k: 'cannonLand', side: sh.side, hit: hit });
    }
  };

  function dir(side) { return side === 0 ? -1 : 1; }

  /* distance from a unit's front to a target (unit or castle) */
  Battle.prototype.frontTarget = function (u) {
    var best = null, bestD = Infinity, d = dir(u.side);
    for (var i = 0; i < this.units.length; i++) {
      var o = this.units[i];
      if (o.dead || o.side === u.side) continue;
      var gap = (o.x - u.x) * d;            // > 0 means ahead
      if (gap < -BODY) continue;
      if (gap < bestD) { bestD = gap; best = o; }
    }
    var castleGap = u.side === 0 ? (u.x - LEFT_FRONT) : (RIGHT_FRONT - u.x);
    if (best && bestD - BODY * 2 <= castleGap) return { unit: best, gap: Math.max(0, bestD - BODY * 2) };
    return { unit: null, gap: Math.max(0, castleGap) };
  };

  /* v1.23.1 sideways only: friends at the same depth push apart. Depth (x) is never touched, so march times stay. */
  Battle.prototype.separate = function (dt) {
    if (this.terr.file) return;   /* v1.6.0: the canyon files keep their lanes (v1.25.0: three files) */
    var lo = 0, hi = 4, list = this.units, step = SEP_SPEED * dt;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead) continue;
      for (var j = i + 1; j < list.length; j++) {
        var b = list[j];
        if (b.dead || b.side !== a.side || Math.abs(a.x - b.x) >= BODY * 2) continue;
        var diff = a.lane - b.lane;
        if (Math.abs(diff) >= SEP_GAP) continue;
        var way = diff > 0 || (diff === 0 && a.uid > b.uid) ? 1 : -1;
        a.lane = Math.max(lo, Math.min(hi, a.lane + way * step));
        b.lane = Math.max(lo, Math.min(hi, b.lane - way * step));
      }
    }
  };

  /* v1.23.1: among the foes already within reach, take the closest on the field (depth and side), leaning away
     from ones that friends are already on. Reach and marching still come from frontTarget. */
  Battle.prototype.pickTarget = function (u, ft) {
    if (!ft.unit) return null;
    var reach = this.reachOf(u, ft), d = dir(u.side), best = ft.unit, bestS = Infinity;
    for (var i = 0; i < this.units.length; i++) {
      var o = this.units[i];
      if (o.dead || o.side === u.side) continue;
      var ahead = (o.x - u.x) * d;
      if (ahead < -BODY || ahead - BODY * 2 > reach) continue;
      var score = Math.hypot(ahead, (o.lane - u.lane) * LANE_W) - (o.uid === u.tgt ? STICK : 0);
      for (var j = 0; j < this.units.length; j++) {
        var f = this.units[j];
        if (f !== u && !f.dead && f.side === u.side && f.tgt === o.uid) score += CROWD;
      }
      if (score < bestS) { bestS = score; best = o; }
    }
    u.tgt = best.uid;
    return best;
  };

  /* v1.23.0 how close u must be to hit what is in front: its range for a soldier, at most SIEGE for a castle */
  Battle.prototype.reachOf = function (u, ft) {
    var r = this.rangeOf(u);
    return ft.unit ? r : Math.min(r, SIEGE);
  };

  /* v1.6.0 canyon: is a friend standing just ahead on the one-file road? */
  Battle.prototype.queued = function (u) {
    var d = dir(u.side), gapMax = this.terr.file;
    for (var i = 0; i < this.units.length; i++) {
      var o = this.units[i];
      if (o === u || o.dead || o.side !== u.side) continue;
      /* v1.23.0: a shooter standing to shoot steps aside for a sword behind it; before, the sword waited behind it */
      if (o.def.range >= RANGED && u.def.range < RANGED) continue;
      if (Math.abs(o.lane - u.lane) > 0.5) continue;   /* v1.25.0: only the friend ahead in the same file */
      var gap = (o.x - u.x) * d;
      if (gap > 0 && gap < gapMax) return true;
      if (gap === 0 && o.uid < u.uid) return true;
    }
    return false;
  };

  /* v1.27.0 the boss's roar: the soldiers close in front of it are shoved back toward their own castle */
  Battle.prototype.stepBoss = function (dt) {
    var b = null;
    for (var i = 0; i < this.units.length; i++) if (this.units[i].uid === this.bossUid) { b = this.units[i]; break; }
    if (!b || b.dead) return;
    if (b.stun > 0) return;
    b.roarT -= dt;
    if (b.roarT > 0) return;
    b.roarT = BOSS_ROAR;
    var hit = 0;
    for (var j = 0; j < this.units.length; j++) {
      var u = this.units[j];
      if (u.dead || u.side === b.side || Math.abs(u.x - b.x) > BOSS_ROAR_R) continue;
      this.knock(u, BOSS_KB); hit++;
    }
    this.emit({ k: 'bossRoar', uid: b.uid, id: b.def.id, x: b.x, lane: b.lane, n: hit });
  };
  Battle.prototype.knock = function (u, px) {
    if (!px || u.dead) return;
    u.kb = Math.max(u.kb, px);
  };

  /* counter: the blow had the class advantage (the page draws it big and gold); sp: from a special */
  Battle.prototype.damage = function (from, to, amount, bySide, sp, counter) {
    if (to.dead || to.invT > 0) return 0;
    if (to.ambT > 0) amount *= 1 + SCHEMES.feint.amb;   /* v1.7.0 거짓퇴각: caught chasing */
    var dmg = Math.max(1, Math.round(amount));
    to.hp -= dmg;
    to.hurt = 0.12;
    var ev = { k: 'hit', side: to.side, x: to.x, lane: to.lane, n: dmg, uid: to.uid, cls: to.def.cls };
    if (counter) ev.counter = true;
    if (sp) ev.sp = true;
    if (this.burning) ev.burn = true;   // v1.32.0: a burn tick, so the page draws it as a quiet flame, not a blow
    this.emit(ev);
    if (dmg >= to.maxHp * 0.15) this.knock(to, 6);   // the plan's small knockback when hit hard
    if (to.hp <= 0) {
      to.dead = true;
      to.deadT = 0;
      this.sides[bySide].kills++;
      this.emit({ k: 'down', side: to.side, x: to.x, lane: to.lane, uid: to.uid });
      if (to.boss) this.emit({ k: 'bossDown', uid: to.uid, id: to.def.id, x: to.x, lane: to.lane });
      var bs = this.sides[bySide], loot = Math.min(KILL_CAP, Math.round((to.def.cost || 0) * KILL_BOUNTY));
      if (this.cfg.bounty && bySide === 0 && bs && loot > 0 && to.side === 1) {   // only the player's side, like a war chest; AI-vs-AI checks run without it
        var room = foodCap(bs.farm) - bs.food, got = Math.max(0, Math.min(loot, Math.floor(room)));
        if (got > 0) { bs.food += got; this.emit({ k: 'bounty', side: bySide, n: got, x: to.x, lane: to.lane }); }
      }
    } else if (to.def.tier !== 'soldier') this.brace(to);
    return dmg;
  };

  /* one push for each mark crossed; a blow that crosses several spends them all at once */
  Battle.prototype.brace = function (u) {
    var n = u.braced || 0, was = n;
    while (n < HERO_BRACE.length && u.hp <= u.maxHp * HERO_BRACE[n]) n++;
    if (n === was) return;
    u.braced = n;
    u.invT = BRACE_S;
    this.knock(u, BRACE_KB);
    this.emit({ k: 'brace', side: u.side, x: u.x, lane: u.lane, uid: u.uid });
  };

  Battle.prototype.lastStand = function () {
    for (var q = 0; q < LAST_STAND_SIDES.length; q++) {
      var k = LAST_STAND_SIDES[q], s = this.sides[k];
      if (s.stood || s.castle <= 0 || s.castle > s.castleMax * LAST_STAND_AT) continue;
      s.stood = true;
      for (var i = 0; i < this.units.length; i++) {
        var u = this.units[i];
        if (!u.dead && u.side !== k) this.knock(u, LAST_STAND_KB);
      }
      this.emit({ k: 'lastStand', side: k });
    }
  };

  Battle.prototype.applyMove = function (u, fx, target, dealt) {
    if (!fx) return;
    switch (fx.t) {
      case 'kb': this.knock(target, fx.px); break;
      case 'stun': target.stun = Math.max(target.stun, fx.s); this.emit({ k: 'stun', x: target.x, lane: target.lane, uid: target.uid }); break;
      case 'debuff':
        target.weak = Math.max(target.weak, fx.atk || 0);
        target.slow = Math.max(target.slow, fx.slow || 0);
        target.debT = Math.max(target.debT, fx.s);
        break;
      /* v1.15.0: 등갑병's rattan armour burns twice as hot (fireWeak) */
      case 'burn': target.burn = Math.max(target.burn, fx.dps * (target.def.fireWeak || 1)); target.burnT = Math.max(target.burnT, fx.s); break;
      case 'leech':
        if (dealt) { u.hp = Math.min(u.maxHp, u.hp + Math.round(dealt * fx.pct)); }
        break;
      default: break;
    }
  };

  /* one blow (or one landed projectile) from u onto target */
  Battle.prototype.strike = function (u, target) {
    var d = u.def;
    var hits = (d.main.t === 'multi' ? d.main.n : 1) * (d.sub && d.sub.t === 'multi' ? d.sub.n : 1);
    var area = (d.main.t === 'aoe' ? d.main.r : 0) || (d.sub && d.sub.t === 'aoe' ? d.sub.r : 0);
    var mul = u.atkMul * (1 + u.buff) * (1 - u.weak) * this.atkMulNow(u);
    var amb = this.combo.ambush || this.terr.ambush;
    if (amb && !u.struck) { mul *= amb; this.emit({ k: 'ambush', x: u.x, lane: u.lane, uid: u.uid, side: u.side }); }
    u.struck = true;
    if (!target) {   // the castle
      var cs = this.sides[1 - u.side];
      var cd = Math.round(d.atk * hits * mul * (this.terr.wall || 1));
      cs.castle = Math.max(0, cs.castle - cd);
      this.emit({ k: 'castle', side: 1 - u.side, n: cd, lane: u.lane });
      return;
    }
    var victims = [target];
    if (area) {
      for (var i = 0; i < this.units.length; i++) {
        var o = this.units[i];
        if (o === target || o.dead || o.side === u.side) continue;
        if (Math.abs(o.x - target.x) <= area) victims.push(o);
      }
      this.emit({ k: 'area', x: target.x, r: area, side: u.side, tier: d.tier, fire: d.sub && d.sub.t === 'burn' || d.id === 'zhugeliang' });
    }
    for (var v = 0; v < victims.length; v++) {
      var t = victims[v];
      var dealt = 0;
      var cm = U.classMult(d.cls, t.def.cls);
      var chm = t.chainT > 0 && FIRE[d.id] ? 1 + SCHEMES.chain.fire : 1;   /* v1.7.0 연환계: chained ships burn */
      for (var h = 0; h < hits; h++) dealt += this.damage(u, t, d.atk * mul * cm * chm, u.side, false, cm > 1);
      if (t.dead && v > 0) continue;
      this.applyMove(u, d.main, t, dealt);
      this.applyMove(u, d.sub, t, dealt);
    }
  };

  Battle.prototype.stepUnits = function (dt) {
    var i, u, d;
    /* auras first: buff and heal */
    for (i = 0; i < this.units.length; i++) this.units[i].buff = 0;
    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) continue;
      d = u.def;
      var moves = [d.main, d.sub];
      for (var m = 0; m < 2; m++) {
        var fx = moves[m];
        if (!fx) continue;
        if (fx.t === 'buff') {
          for (var j = 0; j < this.units.length; j++) {
            var a = this.units[j];
            if (a.dead || a.side !== u.side || Math.abs(a.x - u.x) > fx.r) continue;
            a.buff = Math.max(a.buff, fx.atk);
          }
        } else if (fx.t === 'heal') {
          u.healT += dt;
          if (u.healT >= fx.every) {
            u.healT -= fx.every;
            for (var k = 0; k < this.units.length; k++) {
              var b = this.units[k];
              if (b.dead || b.side !== u.side || Math.abs(b.x - u.x) > fx.r || b.hp >= b.maxHp) continue;
              b.hp = Math.min(b.maxHp, b.hp + fx.hp);
              this.emit({ k: 'heal', x: b.x, lane: b.lane, uid: b.uid, n: fx.hp, side: b.side });
            }
          }
        }
      }
    }

    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) { u.deadT += dt; continue; }
      d = u.def;
      if (u.hurt > 0) u.hurt -= dt;
      if (u.invT > 0) u.invT -= dt;
      if (u.atkAnim > 0) u.atkAnim -= dt;
      if (u.debT > 0) { u.debT -= dt; if (u.debT <= 0) { u.weak = 0; u.slow = 0; } }
      if (u.ambT > 0) u.ambT -= dt;
      if (u.chainT > 0) u.chainT -= dt;
      if (u.burnT > 0) {
        u.burnT -= dt;
        u.burnAcc = (u.burnAcc || 0) + u.burn * this.burnMul() * dt;
        if (u.burnAcc >= 1) { var bd = Math.floor(u.burnAcc); u.burnAcc -= bd; this.burning = true; this.damage(null, u, bd, 1 - u.side); this.burning = false; }
        if (u.burnT <= 0) u.burn = 0;
        if (u.dead) continue;
      }
      if (u.kb > 0) {   // pushed back toward its own castle
        var step = Math.min(u.kb, 150 * dt);
        u.x -= dir(u.side) * step;
        u.kb -= step;
        u.x = Math.max(LEFT_FRONT + 2, Math.min(RIGHT_FRONT - 2, u.x));
        continue;
      }
      if (u.stun > 0) { u.stun -= dt; continue; }

      var ft = this.frontTarget(u);
      u.cool -= dt;
      if (ft.gap <= this.reachOf(u, ft)) {
        var foe = this.pickTarget(u, ft);
        /* a sword closes in sideways on the one it is fighting */
        if (foe && d.range < RANGED && Math.abs(foe.lane - u.lane) > SEP_GAP) u.lane += (foe.lane > u.lane ? 1 : -1) * SEP_SPEED * dt;
        if (u.cool <= 0) {
          u.cool = d.rate;
          u.atkAnim = 0.22;
          if (d.range >= RANGED) {
            var tx = foe ? foe.x : (u.side === 0 ? LEFT_FRONT : RIGHT_FRONT);
            this.shots.push({ from: u, target: foe, x: u.x, x0: u.x, tx: tx, side: u.side, lane: u.lane,
              kind: d.cls === 'strat' ? 'orb' : 'arrow', fire: d.id === 'zhouyu' || d.id === 'zhugeliang' });
            /* v1.6.0: the page draws the bow or fan going off, aimed at the target's column */
            this.emit({ k: 'shoot', x: u.x, lane: u.lane, uid: u.uid, side: u.side, id: d.id, tl: foe ? foe.lane : u.lane });
          } else {
            this.strike(u, foe);
            this.emit({ k: 'swing', x: u.x, lane: u.lane, uid: u.uid, side: u.side, id: d.id, tl: foe ? foe.lane : u.lane });
          }
        }
      } else if (this.terr.file && this.queued(u)) {
        u.walkT = 0;   /* single file: wait behind the one in front */
      } else {
        u.walkT += dt;
        u.x += dir(u.side) * d.speed * (1 - u.slow) * this.speedMul(u) * dt;
      }
    }

    this.separate(dt);

    /* projectiles */
    for (i = this.shots.length - 1; i >= 0; i--) {
      var s = this.shots[i];
      if (s.target && !s.target.dead) s.tx = s.target.x;
      var dx = s.tx - s.x, mv = PROJ_SPEED * dt;
      if (Math.abs(dx) <= mv) {
        this.shots.splice(i, 1);
        if (s.from.dead && !s.target) continue;
        if (s.target && s.target.dead) continue;
        var miss = s.target ? this.arrowMiss() : 0;
        if (miss > 0 && this.rand() < miss) {
          this.emit({ k: 'miss', x: s.tx, lane: s.lane, side: s.side });
          if (this.combo.food) {   /* straw boats: the side shot at keeps the arrows */
            var ks = this.sides[s.target.side];
            ks.food = Math.min(foodCap(ks.farm), ks.food + this.combo.food);
          }
          continue;
        }
        this.strike(s.from, s.target && !s.target.dead ? s.target : null);
      } else {
        s.x += dx > 0 ? mv : -mv;
      }
    }

    /* forget the fallen once their fall is drawn */
    for (i = this.units.length - 1; i >= 0; i--) if (this.units[i].dead && this.units[i].deadT > 0.8) this.units.splice(i, 1);
  };

  /* v1.6.0: the keep's archers shoot the nearest foe within range of their own gate */
  Battle.prototype.stepKeep = function (dt) {
    for (var k = 0; k < 2; k++) {
      var s = this.sides[k], kp = KEEP[s.keep];
      if (!kp.every) continue;
      s.keepT -= dt;
      if (s.keepT > 0) continue;
      var front = k === 0 ? RIGHT_FRONT : LEFT_FRONT, best = null, bd = kp.range;
      for (var i = 0; i < this.units.length; i++) {
        var u = this.units[i];
        if (u.dead || u.side === k) continue;
        var dd = Math.abs(front - u.x);
        if (dd <= bd) { bd = dd; best = u; }
      }
      if (!best) { s.keepT = 0.2; continue; }   // nobody near: look again soon
      s.keepT = kp.every;
      this.emit({ k: 'keep', side: k, lane: best.lane, x: best.x, lv: s.keep });
      this.damage(null, best, kp.dmg, k);
    }
  };

  Battle.prototype.step = function (dt) {
    if (this.over) return;
    this.t += dt;
    if (this.event && this.t >= this.event.until) this.event = null;
    if (this.t >= this.nextEvent) this.rollEvent();
    if (this.t >= this.wxShiftAt) this.shiftWeather();
    for (var k = 0; k < 2; k++) {
      var s = this.sides[k];
      if (this.specialsOn && s.leads.length) {
        var kd = s.kills - (s.killsSeen || 0), gain = (dt * SPECIAL_FILL + kd * SPECIAL_KILL) * (1 + s.bondSp) * s.fillMul;
        s.killsSeen = s.kills;
        for (var gk = 0; gk < s.gauges.length; gk++) s.gauges[gk] = Math.min(1, s.gauges[gk] + gain);
      }
      for (var sk = 0; sk < s.schemes.length; sk++) if (s.schemes[sk].cdT > 0) s.schemes[sk].cdT = Math.max(0, s.schemes[sk].cdT - dt);
      if (s.rallyT > 0) s.rallyT = Math.max(0, s.rallyT - dt);
      if (s.supT > 0) s.supT = Math.max(0, s.supT - dt);
      if (s.morT > 0) s.morT = Math.max(0, s.morT - dt);
      if (this.schemesOn && this.ai[k]) this.thinkScheme(k);   /* v1.12.0: a bot playing my side uses my stratagem too */
      s.food = Math.min(foodCap(s.farm), s.food + farmRate(s.farm) * this.foodMulNow(k) * dt);
      s.cannon = Math.min(1, s.cannon + dt / (s.cannonS || CANNON_S));
      for (var i = 0; i < s.slots.length; i++) if (s.slots[i].ready > 0) s.slots[i].ready = Math.max(0, s.slots[i].ready - dt);
      if (this.ai[k]) this.ai[k].think(dt);
    }
    if (this.field) this.stepField(dt);
    this.stepSky(dt);
    this.stepKeep(dt);
    if (this.shellsDue && this.shellsDue.length) this.landShells();
    this.stepUnits(dt);
    this.lastStand();
    if (this.cfg.sally) this.stepSally();
    if (this.bossUid) this.stepBoss(dt);

    var mine = this.sides[0], theirs = this.sides[1];
    if (theirs.castle <= 0) this.finish(0, 'castle');
    else if (mine.castle <= 0) this.finish(1, 'castle');
    else if (this.t >= this.roundS) {
      /* time up: the castle with more of its strength left wins */
      var a = mine.castle / mine.castleMax, b = theirs.castle / theirs.castleMax;
      this.finish(a > b ? 0 : 1, 'time');
    }
  };

  /* 부활: once per battle, after a defeat that left the enemy castle at REVIVE_AT or less. My castle goes back to half,
     food fills up, and there is at least REVIVE_S more on the clock. No die is rolled, so a seed still replays the same. */
  Battle.prototype.canRevive = function () {
    var foe = this.sides[1];
    return this.over && this.winner === 1 && this.endCause !== 'quit' && !this.revived && foe.castle / foe.castleMax <= REVIVE_AT;
  };
  Battle.prototype.revive = function () {
    if (!this.canRevive()) return false;
    var me = this.sides[0];
    me.castle = Math.round(me.castleMax * 0.5);
    me.food = foodCap(me.farm);
    this.roundS = Math.max(this.roundS, this.t + REVIVE_S);
    this.over = false; this.winner = -1; this.endCause = ''; this.revived = true;
    return true;
  };

  Battle.prototype.finish = function (winner, cause) {
    this.over = true;
    this.winner = winner;
    this.endCause = cause;
  };

  Battle.prototype.stars = function () {
    if (this.winner !== 0) return 0;
    var s = this.sides[0];
    return starsFor(s.castle / s.castleMax);
  };

  /* ---------- the other side's commander (also used for both sides in tests) ---------- */
  /* v1.12.0 적 성향: the enemy's line-up stays the same (the same strength budget), but each battle it
     plays one of these, picked by the battle's seed, so who comes out first, how fast and how often
     changes from one battle to the next. The numbers were set with the bot battles in the test so every
     temperament wins about as often as the others.
       farm/farmT  farm up to this level before this second      soldier  chance a spare soldier goes out
       keep        how much of the saved-for hero's cost it keeps  w        goal weight by kind (soldier, ranged, hero)
       open        seconds of calm at the start                    guard    soldiers only when the gate is pressed
       eco         its food speed, the one number tuned so every temperament wins about as often */
  var STYLES = {
    balanced: { eco: 1.01, farm: 3, farmT: 70, soldier: 0.25, keep: 1,   w: {},                                   open: 0 },
    rush:     { eco: 1.27, farm: 2, farmT: 40, soldier: 0.5,  keep: 0.5, w: { foot: 2, cav: 2 },                  open: 0 },
    hold:     { eco: 1.08, farm: 4, farmT: 90, soldier: 0.15, keep: 1,   w: { ranged: 1.5, hero: 1.5 },           open: 6, guard: true },
    archer:   { eco: 1.00, farm: 3, farmT: 70, soldier: 0.3,  keep: 1,   w: { ranged: 4 },                        open: 0 },
    hero:     { eco: 1.02, farm: 3, farmT: 60, soldier: 0.15, keep: 1.2, w: { foot: 0.4, cav: 0.4, hero: 3 },     open: 0 },
    swarm:    { eco: 1.10, farm: 4, farmT: 80, soldier: 0.6,  keep: 0.4, w: { foot: 3, cav: 1.5, hero: 0.6 },     open: 0 },
    cavalry:  { eco: 1.08, farm: 2, farmT: 60, soldier: 0.35, keep: 0.8, w: { cav: 4 },                           open: 0 },
    wave:     { eco: 1.03, farm: 3, farmT: 70, soldier: 0.1,  keep: 1,   w: {},                                   open: 4, wave: 0.85 },
    late:     { eco: 1.10, farm: 4, farmT: 95, soldier: 0.2, keep: 1,   w: { hero: 2 },                          open: 8, guard: true }
  };
  var STYLE_IDS = ['balanced', 'rush', 'hold', 'archer', 'hero', 'swarm', 'cavalry', 'wave', 'late'];
  function pickStyle(seed) { return STYLE_IDS[Math.floor(rng((seed || 1) ^ 0x51a7)() * STYLE_IDS.length)]; }
  /* what a slot is to a temperament: foot soldier, horse, ranged (bows, strategists who shoot far) or hero */
  function kindOf(def) {
    if (def.main.t === 'ranged' || def.range >= 100) return 'ranged';
    if (def.tier === 'soldier') return def.cls === 'cav' ? 'cav' : 'foot';
    return def.cls === 'cav' ? 'cav' : 'hero';
  }
  /* inside one temperament each battle still plays a little differently: its numbers are nudged by up to
     about a sixth, from the battle's seed, so two battles against the same temperament do not repeat */
  function styleFor(id, seed) {
    var base = STYLES[id] || STYLES.balanced, r = rng(((seed || 1) ^ 0x2b3c) >>> 0), j = function (v, k) { return v * (1 + (r() * 2 - 1) * k); };
    var w = { foot: 1, cav: 1, ranged: 1, hero: 1 };
    for (var key in base.w) w[key] = base.w[key];
    for (key in w) w[key] = j(w[key], 0.25);
    return { id: id, farm: base.farm, farmT: j(base.farmT, 0.15), soldier: j(base.soldier, 0.2), keep: j(base.keep, 0.15),
      w: w, open: base.open ? j(base.open, 0.4) : r() * 2, guard: !!base.guard, wave: base.wave || 0 };
  }

  function newAi(battle, side, styleId, seed) {
    var st = styleFor(styleId, (seed || 1) + side * 7919);
    var wait = st.open, goal = -1, goalUntil = 0, burstT = 0;
    return {
      think: function (dt) {
        /* the free vanguard goes out at once (only my side ever has one) */
        for (var fv = 0; fv < battle.sides[side].slots.length; fv++)
          if (battle.isFree(side, fv) && battle.deploy(side, fv)) return;
        wait -= dt;
        if (wait > 0) return;
        wait = 0.5;
        var s = battle.sides[side], r = battle.rand;
        /* 몰아치기 (wave): it holds back until the granary is nearly full, then sends what it can for a few seconds */
        if (st.wave) {
          if (burstT > 0) burstT -= 0.5;
          else if (s.food >= foodCap(s.farm) * st.wave) burstT = 6;
        }
        /* the lead's special when it would do something worth it */
        for (var sk = 0; sk < s.leads.length; sk++) if (battle.canSpecial(side, sk)) {
          var sp = SPECIALS[s.leads[sk]], foesN = 0, ownN = 0, hurt = 0;
          for (var q = 0; q < battle.units.length; q++) {
            var uq = battle.units[q];
            if (uq.dead) continue;
            if (uq.side === side) { ownN++; if (uq.hp < uq.maxHp * 0.6) hurt++; } else foesN++;
          }
          var go = sp.kind === 'guard' ? (hurt >= 2 || s.castle < s.castleMax * 0.6)
            : sp.kind === 'rally' ? ownN >= 3 : foesN >= 3;
          if (go) { battle.useSpecial(side, sk); break; }
        }
        /* cannon when the other side crowds our gate */
        if (s.cannon >= 1) {
          var near = 0;
          for (var i = 0; i < battle.units.length; i++) {
            var u = battle.units[i];
            if (u.dead || u.side === side) continue;
            var dist = side === 0 ? RIGHT_FRONT - u.x : u.x - LEFT_FRONT;
            if (dist < 140) near++;
          }
          if (near >= 3) battle.fireCannon(side);
        }
        /* a little farming early, like a careful player */
        if (s.farm < st.farm && battle.t < st.farmT && s.food >= farmCost(s.farm) + 20) { battle.upgradeFarm(side); return; }
        if (s.farm < FARM_MAX && s.food >= foodCap(s.farm) * 0.9) { battle.upgradeFarm(side); return; }
        /* pick a goal among ready slots, then save for it */
        if (goal < 0 || battle.t > goalUntil || s.slots[goal].ready > 0) {
          var ready = [];
          for (var j = 0; j < s.slots.length; j++) if (s.slots[j].ready <= 0) ready.push(j);
          if (!ready.length) { goal = -1; return; }
          var tw = 0, wts = [];
          for (var jw = 0; jw < ready.length; jw++) { var ww = st.w[kindOf(s.slots[ready[jw]].def)]; wts.push(ww); tw += ww; }
          var pick = r() * tw;
          goal = ready[ready.length - 1];
          for (jw = 0; jw < ready.length; jw++) { pick -= wts[jw]; if (pick < 0) { goal = ready[jw]; break; } }
          var need = Math.max(0, s.slots[goal].def.cost - s.food) / (farmRate(s.farm) * battle.foodMulNow(side));
          goalUntil = battle.t + need + 6;
        }
        if (battle.canDeploy(side, goal)) { battle.deploy(side, goal); goal = -1; return; }
        /* while saving, a soldier goes out only with truly spare food (v1.8.0: before, a soldier
           went out every second or so and a hero or legend was never reached), or when foes press
           the gate and few of ours stand there */
        var keep = burstT > 0 ? 0 : goal >= 0 && s.slots[goal].def.tier !== 'soldier' ? s.slots[goal].def.cost * st.keep : 0;
        var press = 0, guard = 0;
        for (var g = 0; g < battle.units.length; g++) {
          var ug = battle.units[g];
          if (ug.dead) continue;
          var gd = side === 0 ? RIGHT_FRONT - ug.x : ug.x - LEFT_FRONT;
          if (gd < 220) { if (ug.side === side) guard++; else press++; }
        }
        var danger = press >= 2 && guard < press;
        for (var k = 0; k < s.slots.length; k++) {
          var sl = s.slots[k];
          if (k !== goal && sl.def.tier === 'soldier' && battle.canDeploy(side, k) &&
              (danger || burstT > 0 || (!st.guard && !st.wave && s.food - sl.def.cost >= keep)) && r() < (burstT > 0 ? 1 : st.soldier)) { battle.deploy(side, k); return; }
        }
      }
    };
  }

  /* ---------- recruiting (장수 모집) and levels: rules only, the page keeps the record ---------- */
  /* v1.10.0: legends are rarer (1% → 0.6%) and there is no sure legend after 50 pulls any more.
     Instead every 30 pulls earn a 영웅 이상 뽑기권 (ticket): a hero for sure, a legend at 5%. */
  var RATES = { legend: 0.006, hero: 0.094, rare: 0.30 };   // the rest (60%) is common
  var TICKET_EVERY = 30, TICKET_LEGEND = 0.05, PULL_COST = 100, PULL10_COST = 900;
  var SHARDS = { common: 1, rare: 2, hero: 5, legend: 10 };  // what a pull gives when it is not a new face
  var RECRUIT = { common: 3, rare: 6, hero: 10, legend: 20 }; // shards that recruit someone you do not have yet
  var LV_MAX = 10;
  /* 도감 모음 보너스: every COLLECT_EVERY units held give my side COLLECT_STEP more 체력·공격, up to COLLECT_MAX.
     Only a battle given cfg.myBonus has it; the enemy never does. */
  var COLLECT_EVERY = 20, COLLECT_STEP = 0.01, COLLECT_MAX = 0.05;
  function collectBonus(held) { return Math.min(Math.round(COLLECT_MAX / COLLECT_STEP), Math.floor((held || 0) / COLLECT_EVERY)) * COLLECT_STEP; }
  /* v1.15.0: soldiers never come from 장수 모집, so they level with coins only (before, a soldier stopped at Lv4
     because Lv5 asked for shards no pull could give). A soldier step costs a little more coin instead. */
  function levelCost(lv, tier) {
    if (tier === 'soldier') return { coins: 60 * lv, shards: 0 };
    return { coins: 40 * lv, shards: lv >= 5 ? lv - 3 : 0 };
  }
  /* v1.15.0 병과 계통: can this soldier be trained now? st = { owned, lv, coins } */
  function trainCost(id) {
    var at = U.lineOf(id);
    if (!at) return null;
    if (at.step === 0) return (U.BY_ID[id].cls === 'strat' || U.BY_ID[id].cls === 'guard') ? U.LINE_BASE_COST : 0;
    return U.TRAIN[at.step];
  }
  function trainCheck(id, st) {
    var at = U.lineOf(id);
    if (!at) return { ok: false, why: 'none' };
    if (st.owned[id]) return { ok: false, why: 'owned' };
    var c = trainCost(id), prev = at.step > 0 ? U.LINES[at.line][at.step - 1] : null;
    if (prev) {
      if (!st.owned[prev]) return { ok: false, why: 'prev', prev: prev, cost: c };
      if (((st.lv || {})[prev] || 1) < U.LINE_NEED) return { ok: false, why: 'prevLv', prev: prev, cost: c };
    }
    if ((st.coins || 0) < c) return { ok: false, why: 'coins', prev: prev, cost: c };
    return { ok: true, prev: prev, cost: c };
  }
  function coinsFor(won, stars, first) { return won ? (80 + 30 * stars) * (first ? 2 : 1) : 30; }
  function ofTier(tier) { return U.UNITS.filter(function (d) { return d.tier === tier; }).map(function (d) { return d.id; }); }

  /* one pull. st = { pity, tickets, owned: {id: true}, shards: {id: n} } and is updated.
     pity now counts the pulls toward the next ticket (the field kept its old name in the save).
     v1.14.0: common and rare pulls bring their own heroes (a face you do not have joins you). mode: 'hero' = at least a hero (the 10-pull promise),
     'ticket' = a ticket pull (hero for sure, legend at TICKET_LEGEND, does not count toward the next ticket). */
  function pull(rand, st, mode) {
    var r = rand(), tier;
    if (mode === 'ticket') tier = r < TICKET_LEGEND ? 'legend' : 'hero';
    else {
      st.pity = (st.pity || 0) + 1;
      if (mode === 'legend' || r < RATES.legend) tier = 'legend';
      else if (mode === 'hero' || r < RATES.legend + RATES.hero) tier = 'hero';
      else if (r < RATES.legend + RATES.hero + RATES.rare) tier = 'rare';
      else tier = 'common';
    }
    var pool = ofTier(tier);   // v1.14.0: every grade now has its own faces (rare 18 · common 48)
    /* the promised legend of the first ten is one you do not have yet, while there is one */
    if (mode === 'legend') { var fresh = pool.filter(function (x) { return !st.owned[x]; }); if (fresh.length) pool = fresh; }
    var id = pool[Math.floor(rand() * pool.length)];
    var isNew = !st.owned[id];
    if (isNew) st.owned[id] = true;
    var shard = isNew ? 0 : SHARDS[tier];
    if (shard) st.shards[id] = (st.shards[id] || 0) + shard;
    var out = { tier: tier, id: id, isNew: isNew, shard: shard };
    if (mode === 'ticket') out.ticket = true;
    else if (st.pity >= TICKET_EVERY) { st.pity -= TICKET_EVERY; st.tickets = (st.tickets || 0) + 1; out.earned = true; }
    return out;
  }
  /* n pulls; ten at once always hold at least one hero or legend. The very first ten of a record
     (st.firstTen not set yet) holds a legend for sure, once: the flag is then set for good. */
  function pullMany(rand, st, n) {
    var out = [], good = false, legend = false, first = n >= 10 && !st.firstTen;
    for (var i = 0; i < n; i++) {
      var last = n >= 10 && i === n - 1;
      var res = pull(rand, st, last && first && !legend ? 'legend' : last && !good ? 'hero' : '');
      if (res.tier === 'hero' || res.tier === 'legend') good = true;
      if (res.tier === 'legend') legend = true;
      out.push(res);
    }
    if (first) st.firstTen = true;
    return out;
  }
  /* spend one ticket */
  function pullTicket(rand, st) {
    if (!(st.tickets > 0)) return null;
    st.tickets -= 1;
    return pull(rand, st, 'ticket');
  }

  /* ---------- v1.17.0 일일 임무 (daily missions) ----------
     Three a day, the same three for everyone on that date. Each pays MISSION_COIN once; all three pay MISSION_ALL more.
     what: the battle number each counts (read from the result of one battle), or 'recruit' for a pull. */
  var MISSIONS = [
    { id: 'win', n: 2, what: 'win' },
    { id: 'star3', n: 1, what: 'star3' },
    { id: 'deploy', n: 30, what: 'deployed' },
    { id: 'kill', n: 40, what: 'kills' },
    { id: 'cannon', n: 3, what: 'cannons' },
    { id: 'special', n: 3, what: 'specials' },
    { id: 'scheme', n: 2, what: 'schemes' },
    { id: 'farm', n: 1, what: 'farmMax' },
    { id: 'recruit', n: 1, what: 'recruit' }
  ];
  var MISSION_BY = {}; MISSIONS.forEach(function (m) { MISSION_BY[m.id] = m; });
  var MISSION_COIN = 40, MISSION_ALL = 80, MISSION_N = 3;
  function dayHash(day) {
    var h = 2166136261;
    for (var i = 0; i < day.length; i++) { h ^= day.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  /* the day's three: always one that asks for wins (win or star3), then two others, never the same twice */
  function missionsFor(day) {
    var r = rng(dayHash(String(day)) || 1), first = r() < 0.6 ? 'win' : 'star3', out = [first];
    var rest = MISSIONS.filter(function (m) { return m.id !== 'win' && m.id !== 'star3'; }).map(function (m) { return m.id; });
    while (out.length < MISSION_N) out.push(rest.splice(Math.floor(r() * rest.length), 1)[0]);
    return out;
  }
  /* how far one battle moves each mission: res = { won, stars, quit, deployed, kills, cannons, specials, schemes, farm } */
  function missionStep(id, res) {
    var m = MISSION_BY[id];
    if (!m || res.quit) return 0;
    switch (m.what) {
      case 'win': return res.won ? 1 : 0;
      case 'star3': return res.won && res.stars >= 3 ? 1 : 0;
      case 'farmMax': return res.farm >= FARM_MAX ? 1 : 0;
      case 'recruit': return res.recruit || 0;
      default: return Math.max(0, res[m.what] || 0);
    }
  }

  return {
    VERSION: '1.36.0',
    REVIVE_AT: REVIVE_AT, REVIVE_S: REVIVE_S,
    MISSIONS: MISSIONS, MISSION_BY: MISSION_BY, MISSION_COIN: MISSION_COIN, MISSION_ALL: MISSION_ALL, MISSION_N: MISSION_N,
    missionsFor: missionsFor, missionStep: missionStep,
    pull: pull, pullMany: pullMany, pullTicket: pullTicket, levelCost: levelCost, coinsFor: coinsFor, trainCost: trainCost, trainCheck: trainCheck,
    RATES: RATES, TICKET_EVERY: TICKET_EVERY, TICKET_LEGEND: TICKET_LEGEND, PULL_COST: PULL_COST, PULL10_COST: PULL10_COST,
    SHARDS: SHARDS, RECRUIT: RECRUIT, LV_MAX: LV_MAX,
    collectBonus: collectBonus, COLLECT_EVERY: COLLECT_EVERY, COLLECT_STEP: COLLECT_STEP, COLLECT_MAX: COLLECT_MAX,
    Battle: Battle,
    SPECIALS: SPECIALS, SPECIAL_FILL: SPECIAL_FILL, SPECIAL_KILL: SPECIAL_KILL, KILL_BOUNTY: KILL_BOUNTY, CAMP: CAMP, campCost: campCost, campOf: campOf, TREASURE: TREASURE, STAR_MAX: STAR_MAX, STAR_STEP: STAR_STEP, starCost: starCost, BOSS_HP: BOSS_HP, BOSS_ROAR: BOSS_ROAR, TREASURE_AT: TREASURE_AT, treasureLevel: treasureLevel, treasureFx: treasureFx, TRES_UP_MAX: TRES_UP_MAX, TRES_UP_STEP: TRES_UP_STEP, tresUpCost: tresUpCost, tresUpOf: tresUpOf, tresValue: tresValue, SPECIAL_WX_MUL: SPECIAL_WX_MUL, leadOf: leadOf,
    leadsOf: leadsOf, paceFor: paceFor, STYLES: STYLES, STYLE_IDS: STYLE_IDS, pickStyle: pickStyle, SKILL_SLOTS: SKILL_SLOTS, SKILL2_FILL: SKILL2_FILL, TEAM_MAX: TEAM_MAX,
    WX_SHIFT_FROM: WX_SHIFT_FROM, WX_SHIFT_SPAN: WX_SHIFT_SPAN,
    TERRAIN: TERRAIN, FIELD_IDS: FIELD_IDS, COMBOS: COMBOS, COMBO_IDS: COMBO_IDS, NAVAL: NAVAL,
    WEATHER: WEATHER, WEATHER_IDS: WEATHER_IDS, WEATHER_ALL: WEATHER_ALL, THUNDER: THUNDER, EVENTS: EVENTS, EVENT_IDS: EVENT_IDS,
    EVENT_S: EVENT_S, EVENT_EVERY: EVENT_EVERY, LV_STEP: LV_STEP, FIRE: FIRE,
    rng: rng,
    bonusNation: bonusNation,
    soldierNation: soldierNation,
    farmRate: farmRate, farmCost: farmCost, foodCap: foodCap, starsFor: starsFor,
    FIELD_W: FIELD_W, LEFT_FRONT: LEFT_FRONT, RIGHT_FRONT: RIGHT_FRONT, CASTLE_W: CASTLE_W,
    ROUND_S: ROUND_S, CANNON_S: CANNON_S, CANNON_FLY: CANNON_FLY, FARM_MAX: FARM_MAX, CASTLE_HP: CASTLE_HP,
    KEEP: KEEP, KEEP_MAX: KEEP_MAX, keepCost: keepCost, keepFromOld: keepFromOld, FIELD_CAP: FIELD_CAP,
    SCHEMES: SCHEMES, SCHEME_IDS: SCHEME_IDS, SCHEME_SLOTS: SCHEME_SLOTS, SCHEME_READY: SCHEME_READY,
    BONDS: BONDS, bondsOf: bondsOf, bondsActive: bondsActive, bondPower: bondPower, bondAt: bondAt
  };
});
