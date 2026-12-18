/* MonoMint · NO.15 삼국 대행진 — Units: pixel art + numbers (v1.1.0)
   v1.1.0 (작업 1218-29): every character redrawn by hand as a cute chibi —
   big round head, big eyes, rosy cheeks, tiny body — on a 24×24 grid facing
   right, one letter = one pixel. Nothing is copied from another game; only
   well-known traits of the historical people are used (Guan Yu's red face
   and long beard, Zhang Fei's bristling beard, Xiahou Dun's eye patch, Sun
   Quan's purple beard, Huang Zhong's white hair…).

   `art` is the body, `wpn` the weapon layer (digits) drawn over it from row
   `wy` down. The attack frame moves the weapon by `hit` [dx, dy]; walking
   bobs the body and steps the feet. Capital A / a / L are the nation's
   colours, so the same rule paints Shu green, Wei blue and Wu red.

   Numbers: hp, atk (per hit), range (px), rate (seconds between attacks),
   speed (px/s), cost (food), cd (seconds before the same unit can go out
   again). They are written for the old 242px lane; the engine scales
   distance by LANE_K for the taller vertical lane so balance stays the same.
   main / sub are the special moves (see EFFECT below). UMD, so the node
   balance test reads exactly this file. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SamgukUnits = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PALETTE = {
    k: '#2B2118', s: '#F7CFA6', S: '#E2A97E', e: '#1E1712', w: '#FFFFFF', p: '#F2928A',
    h: '#2E2622', H: '#5A4A40', y: '#F0C040', Y: '#B8862B', m: '#D5DCE3', M: '#8B96A3',
    b: '#9A6332', B: '#63401E', r: '#C8473A', R: '#8E2A22', g: '#E6E2DA', G: '#A9A49A',
    n: '#7A55A8', N: '#4E3478', f: '#FF8A2A', F: '#FFD24A', W: '#F4F1E8', V: '#C9C2B0',
    t: '#C98B5E', T: '#A06A42', c: '#3FB58A',
    '0': '#FFFFFF', '1': '#E6ECF2', '2': '#9AA6B4', '3': '#A8743E', '4': '#6E4824',
    '5': '#F0C040', '6': '#2B2118', '8': '#FF8A2A', '9': '#FFD24A'
  };

  /* nation colours: 촉 초록 · 위 파랑 · 오 붉은색 (plan 12-18) */
  var NATIONS = {
    shu: { ko: '촉', en: 'Shu', A: '#3E9E5A', a: '#276B3D', L: '#9ADBA8', '7': '#276B3D', ui: '#2E7D4F' },
    wei: { ko: '위', en: 'Wei', A: '#3F72C8', a: '#26497F', L: '#A6C3F2', '7': '#26497F', ui: '#2F5E9E' },
    wu:  { ko: '오', en: 'Wu',  A: '#D2432F', a: '#93281C', L: '#F4A595', '7': '#93281C', ui: '#A8321F' }
  };

  var TIERS = {
    legend:  { ko: '전설', en: 'Legend', color: '#C98A12' },
    hero:    { ko: '영웅', en: 'Hero', color: '#7A55A8' },
    soldier: { ko: '병사', en: 'Soldier', color: '#6B5B4B' }
  };

  /* class counters: 창(보병) > 기병 > 궁병 > 창, 책사 > 근위, 기병 > 책사 */
  var CLASSES = {
    inf:   { ko: '보병', en: 'Infantry' },
    cav:   { ko: '기병', en: 'Cavalry' },
    bow:   { ko: '궁병', en: 'Archer' },
    strat: { ko: '책사', en: 'Strategist' },
    guard: { ko: '근위', en: 'Guard' }
  };
  var COUNTER = { inf: { cav: 1.5 }, cav: { bow: 1.5, strat: 1.3 }, bow: { inf: 1.5 }, strat: { guard: 1.3 }, guard: {} };
  function classMult(att, def) { return (COUNTER[att] && COUNTER[att][def]) || 1; }

  /* 나라 조합: 3 heroes of one nation in the five slots */
  var NATION_BONUS = {
    shu: { need: 3, hp: 0.12, ko: '촉 3명: 체력 +12%', en: 'Shu ×3: HP +12%' },
    wei: { need: 3, atk: 0.10, ko: '위 3명: 공격력 +10%', en: 'Wei ×3: ATK +10%' },
    wu:  { need: 3, cd: 0.20, ko: '오 3명: 재출격 대기 -20%', en: 'Wu ×3: cooldown -20%' }
  };

  /* main / sub move types and the plan's words for them */
  var EFFECT = {
    melee:  { ko: '근접', en: 'Melee' },
    ranged: { ko: '원거리', en: 'Ranged' },
    aoe:    { ko: '범위', en: 'Area' },
    multi:  { ko: '연속 공격', en: 'Multi-hit' },
    stun:   { ko: '기절', en: 'Stun' },
    kb:     { ko: '넉백', en: 'Knockback' },
    buff:   { ko: '버프', en: 'Buff' },
    debuff: { ko: '디버프', en: 'Debuff' },
    burn:   { ko: '디버프(화상)', en: 'Debuff (burn)' },
    heal:   { ko: '회복', en: 'Heal' },
    leech:  { ko: '회복(흡혈)', en: 'Heal (drain)' }
  };

  var UNITS = [
  {
    id: 'guanyu', ko: '관우', en: 'Guan Yu', nation: 'shu', tier: 'legend', cls: 'inf',
    hp: 1600, atk: 115, range: 30, rate: 1.6, speed: 24, cost: 520, cd: 34,
    main: { t: 'aoe', r: 40 }, sub: { t: 'kb', px: 26 },
    tagKo: '청룡언월도 휩쓸기', tagEn: 'Dragon blade sweep',
    hit: [3, 2], wy: 0,
    art: [
      '........................',
      '........................',
      '.........kkkkk..........',
      '........kALLLAk.........',
      '......kkAAAAAAAkk.......',
      '.....kAAAAAAAAAAAk......',
      '....kAAAAAAAAAAAAAk.....',
      '....kaaaaaaaaaaaaak.....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhrrrrrrrrrhk...',
      '...khhhhhrrrrrrrrrrrk...',
      '...khhhhrrrrwerrrwerk...',
      '...khhhhrrrreerrreerk...',
      '...khhhRrrhhhrrrhhhrk...',
      '....khhRhhhhhhhhhhhk....',
      '.....khhhhhhhhhhhhk.....',
      '......khhhhhhhhhhk......',
      '.......kkhhhhhhkk.......',
      '......ksAAhhhhAAsk......',
      '......ksALAhhAAAsk......',
      '.......kaaayyaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '..................666...',
      '.................61116..',
      '.................611126.',
      '..................61126.',
      '..................6116..',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................666...'
    ]
  },
  {
    id: 'zhugeliang', ko: '제갈량', en: 'Zhuge Liang', nation: 'shu', tier: 'legend', cls: 'strat',
    hp: 800, atk: 105, range: 140, rate: 1.9, speed: 20, cost: 440, cd: 36,
    main: { t: 'aoe', r: 55 }, sub: { t: 'debuff', atk: 0, slow: 0.35, s: 3 },
    tagKo: '깃털 부채 화계', tagEn: 'Feather-fan fire plan',
    hit: [2, -2], wy: 9,
    art: [
      '........................',
      '.........kkkkkk.........',
      '.........khHHhk.........',
      '.........khhhhk.........',
      '........kkhhhhkk........',
      '.......khhhhhhhhk.......',
      '......kkhhhhhhhhkk......',
      '.....khhhhhhhhhhhhk.....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhhhssssssssssssk...',
      '...khhhhsssskksssskkk...',
      '...khhhSsspssssssspsk...',
      '....khhSssssssshhssk....',
      '.....khhSSsssshhssk.....',
      '......kkkkkkkkkkkk......',
      '......kWWWWAAWWWWk......',
      '.....ksWWWWAAWWWWsk.....',
      '.....kWWWWWAAWWWWWk.....',
      '.....kVVVVVVVVVVVVk.....',
      '......kkkkkkkkkkkk......',
      '.......kbbk..kbbk.......'
    ],
    wpn: [
      '..................666...',
      '.................60006..',
      '................600006..',
      '................600006..',
      '................600006..',
      '.................6006...',
      '..................66....',
      '..................56....',
      '..................56....',
      '..................56....'
    ]
  },
  {
    id: 'caocao', ko: '조조', en: 'Cao Cao', nation: 'wei', tier: 'legend', cls: 'inf',
    hp: 1300, atk: 72, range: 24, rate: 1.2, speed: 26, cost: 460, cd: 30,
    main: { t: 'buff', r: 120, atk: 0.25 }, sub: { t: 'stun', s: 0.6 },
    tagKo: '패도 호령', tagEn: 'Warlord\u2019s command',
    pal: {'n':'#5B3A8C'},
    hit: [2, 3], wy: 12,
    art: [
      '........................',
      '........................',
      '..........kkkk..........',
      '.........kyFFyk.........',
      '........kayyyyak........',
      '.......kkaaaaaakk.......',
      '......kkhhhhhhhhkk......',
      '.....khhhhhhhhhhhhk.....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhhhsssskksssskkk...',
      '...khhhhsssseessseesk...',
      '...khhhSsspssssssspsk...',
      '....khhSssssshhhhssk....',
      '.....khhSSsssshhssk.....',
      '......kkkkkkkkkkkk......',
      '....knnkAAAAAAAAk.......',
      '...knnksAALAAAAAsk......',
      '...knnksAAyyyyAAsk......',
      '...knnnkaaaaaaaak.......',
      '....kkkkBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '......................6.',
      '.....................616',
      '....................616.',
      '...................616..',
      '..................616...',
      '.................616....',
      '................55......',
      '...............55.......'
    ]
  },
  {
    id: 'simayi', ko: '사마의', en: 'Sima Yi', nation: 'wei', tier: 'legend', cls: 'strat',
    hp: 850, atk: 70, range: 130, rate: 1.6, speed: 22, cost: 440, cd: 34,
    main: { t: 'debuff', atk: 0.3, slow: 0.4, s: 4 }, sub: { t: 'aoe', r: 45 },
    tagKo: '검은 부채 계략', tagEn: 'Black-fan scheme',
    pal: {'a':'#2A2C3E','N':'#4A3270'},
    hit: [2, -2], wy: 9,
    art: [
      '........................',
      '........................',
      '........................',
      '.......kkkkkkkkkk.......',
      '.......kNNNNNNNNk.......',
      '......kkkkkkkkkkkk......',
      '......khhhhhhhhhhk......',
      '.....khhhhhhhhhhhhk.....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhhhsssskkksskkkk...',
      '...khhhhssssSesssSesk...',
      '...khhhSsspssssssspsk...',
      '....khhSssssshssshsk....',
      '.....khhSSssshhhssk.....',
      '......kkkkkkkhhkkkk.....',
      '......kNNNNNkhhNNNk.....',
      '.....ksNNNNNkhhNNNsk....',
      '.....kNNNyyykhhyyNNk....',
      '.....kNNNNNNNNNNNNNk....',
      '......kkkkkkkkkkkkk.....',
      '.......kbbk...kbbk......'
    ],
    wpn: [
      '..................666...',
      '.................62626..',
      '................626266..',
      '................662626..',
      '................626266..',
      '.................6266...',
      '..................66....',
      '..................56....',
      '..................56....',
      '..................56....'
    ]
  },
  {
    id: 'zhouyu', ko: '주유', en: 'Zhou Yu', nation: 'wu', tier: 'legend', cls: 'strat',
    hp: 820, atk: 120, range: 120, rate: 1.8, speed: 24, cost: 450, cd: 38,
    main: { t: 'aoe', r: 65 }, sub: { t: 'burn', dps: 12, s: 4 },
    tagKo: '적벽 화공', tagEn: 'Red Cliffs fire',
    hit: [2, -2], wy: 5,
    art: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........kkkkkkkk........',
      '......kkhhhhhhhhkk......',
      '.....khhhhhhhhhhhhk.....',
      '....kAAAAAAAAAAAAAAk....',
      '...kLhhhhhhhhhhhhhhk....',
      '..kLLhhhhhhhhhhhhhhk....',
      '..kLkhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '..khhhhhsssswessswesk...',
      '..khhhhhsssseessseesk...',
      '..khhhhSsspssssssspsk...',
      '..khhhkSsssssskssssk....',
      '..khhhkhSSssssssssk.....',
      '..khhhkkkkkkkkkkkkk.....',
      '..khhkkAAAAAAAAk........',
      '...kk.ksALAAAAAAsk......',
      '......ksAAyyyyAAsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '...................9....',
      '..................898...',
      '..................898...',
      '.................89998..',
      '..................888...',
      '..................565...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................666...'
    ]
  },
  {
    id: 'liubei', ko: '유비', en: 'Liu Bei', nation: 'shu', tier: 'hero', cls: 'guard',
    hp: 950, atk: 38, range: 22, rate: 1.1, speed: 24, cost: 300, cd: 18,
    main: { t: 'heal', r: 110, hp: 40, every: 3 }, sub: { t: 'buff', r: 110, atk: 0.1 },
    tagKo: '쌍고검 인덕', tagEn: 'Twin swords of virtue',
    hit: [3, -1], wy: 13,
    art: [
      '........................',
      '........................',
      '........................',
      '..........kkk...........',
      '.........kyyyk..........',
      '........kkyyykk.........',
      '......kkhhhhhhhhkk......',
      '.....khhhhhhhhhhhhk.....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhkSsssswessswesk...',
      '...khhkSsssseessseesk...',
      '...khhkSsppssssssppsk...',
      '....khhSsssssskksssk....',
      '.....khhSSssshhhsssk....',
      '......kkkkkkkkkkkkkk....',
      '.......kAAAAAAAAk.......',
      '......ksALAAAAAAsk......',
      '......ksAAyyyyAAsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '......................6.',
      '.6...................616',
      '616.................616.',
      '.616...............616..',
      '..616.............55....',
      '....55...........55.....',
      '.....55.................'
    ]
  },
  {
    id: 'zhangfei', ko: '장비', en: 'Zhang Fei', nation: 'shu', tier: 'hero', cls: 'guard',
    hp: 1300, atk: 46, range: 24, rate: 1.5, speed: 20, cost: 320, cd: 20,
    main: { t: 'stun', s: 1 }, sub: { t: 'kb', px: 18 },
    tagKo: '장판교 호통', tagEn: 'Bridge roar',
    hit: [3, 1], wy: 1,
    art: [
      '........................',
      '........................',
      '........................',
      '........k.k.k.k.........',
      '.......khkhkhkhkk.......',
      '......kkhhhhhhhhkk......',
      '.....khhhhhhhhhhhhk.....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhskksssssskkksk..',
      '...khhhhsssswessswesk...',
      '...khhhhsssseessseesk...',
      '...khhhhhhssssssshhhhk..',
      '...khhhhhhhhRRhhhhhhhk..',
      '....khhhhhhhhhhhhhhhk...',
      '....khkhhkhhkhhkhhk.....',
      '.......kAAAAAAAAk.......',
      '......ksALAAAAAAsk......',
      '......ksAAyyyyAAsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '...................6....',
      '..................616...',
      '..................6116..',
      '...................6116.',
      '..................6116..',
      '..................616...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................666...'
    ]
  },
  {
    id: 'zhaoyun', ko: '조운', en: 'Zhao Yun', nation: 'shu', tier: 'hero', cls: 'cav',
    hp: 720, atk: 27, range: 22, rate: 0.7, speed: 46, cost: 300, cd: 16,
    main: { t: 'multi', n: 2 }, sub: { t: 'kb', px: 10 },
    tagKo: '백마 창 연격', tagEn: 'White spear flurry',
    hit: [3, 0], wpnBack: true, wy: 0,
    art: [
      '...........r............',
      '..........rrk...........',
      '........kkkmkkkk........',
      '......kkmmmmmmmmkk......',
      '.....kmmmmmmmmmmmmk.....',
      '....kMMMMMMMMMMMMMMk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhhhsssswessswesk...',
      '...khhhhsssseessseesk...',
      '...khhhSsspssssssspsk...',
      '....khhSsssssskssssk....',
      '.....khhSSssssssssk.....',
      '......kkkkkkkkkkkk..kk..',
      '......kWAAmmmmmWk.kWWk..',
      '.....ksWmLmmmmWskkWWWek.',
      '..kk.kWWWWWWWWWWWWWWWWk.',
      '.kWWkWWWWWWWWWWWWWWkkk..',
      '.kWkWWWWWWWWWWWWWWWk....',
      '..k.kWWWkkkkkkkkWWWk....',
      '....kVVk........kVVk....',
      '....kVVk........kVVk....',
      '....kkkk........kkkk....'
    ],
    wpn: [
      '...................1....',
      '..................121...',
      '..................121...',
      '..................626...',
      '..................rrr...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................666...'
    ]
  },
  {
    id: 'machao', ko: '마초', en: 'Ma Chao', nation: 'shu', tier: 'hero', cls: 'cav',
    hp: 820, atk: 70, range: 24, rate: 1.4, speed: 52, cost: 340, cd: 20,
    main: { t: 'kb', px: 34 }, sub: { t: 'aoe', r: 28 },
    tagKo: '사자 투구 돌격', tagEn: 'Lion-helm charge',
    hit: [4, 1], wpnBack: true, wy: 0,
    art: [
      '........................',
      '.......k.k.k.k.k........',
      '......kykykykykyk.......',
      '.....kyyyyyyyyyyyk......',
      '....kyyYyyyyyyyyyyk.....',
      '....kyYmmmmmmmmmmmyk....',
      '....kyYMMMMMMMMMMMMk....',
      '...kyyhhhhssssssssshk...',
      '...kyyhhhsssssssssssk...',
      '...kyYhhsssswessswesk...',
      '...kyyhhsssseessseesk...',
      '...kyYhSsspssssssspsk...',
      '....kyhSsssssskssssk....',
      '.....khhSSssssssssk.....',
      '......kkkkkkkkkkkk..kk..',
      '......kmAAmmmmmmk.kbbk..',
      '.....ksmmLmmmmmskkbbbek.',
      '..kk.kbbbbbbbbbbbbbbbbk.',
      '.kbbkbbbbbbbbbbbbbbkkk..',
      '.kbkbbbbbbbbbbbbbbbk....',
      '..k.kbbbkkkkkkkkbbbk....',
      '....kBBk........kBBk....',
      '....kBBk........kBBk....',
      '....kkkk........kkkk....'
    ],
    wpn: [
      '..................6.....',
      '.................616....',
      '.................626....',
      '..................6.....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................676....',
      '.................666....'
    ]
  },
  {
    id: 'huangzhong', ko: '황충', en: 'Huang Zhong', nation: 'shu', tier: 'hero', cls: 'bow',
    hp: 580, atk: 80, range: 160, rate: 1.9, speed: 20, cost: 320, cd: 20,
    main: { t: 'ranged' }, sub: { t: 'stun', s: 0.4 },
    tagKo: '노장의 명궁', tagEn: 'Veteran\u2019s long bow',
    hit: [-2, 0], wy: 9,
    art: [
      '........................',
      '........................',
      '........................',
      '..........kkk...........',
      '.........kgggk..........',
      '........kkgggkk.........',
      '......kkggggggggkk......',
      '.....kggggggggggggk.....',
      '....kgggggggggggggGk....',
      '....kggggggggggggggk....',
      '...kggggGGsssssssssgk...',
      '...kgggGssggsssssgggk...',
      '...kgggGsssskessskesk...',
      '...kgggSsssseessseesk...',
      '...kgggSsspggggggggpk...',
      '....kggSgggggggggggk....',
      '.....kgggggggggggggk....',
      '......kgggggggggggk.....',
      '.......kAAAgggggAk......',
      '......ksALAAgggAAsk.....',
      '......ksAAyyyyAAsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.................43.....',
      '.................1.43...',
      '.................1..43..',
      '.................1...43.',
      '.................1...43.',
      '.................1....43',
      '.................1....43',
      '.................1....43',
      '.................1...43.',
      '.................1...43.',
      '.................1..43..',
      '.................1.43...',
      '.................43.....'
    ]
  },
  {
    id: 'xiahoudun', ko: '하후돈', en: 'Xiahou Dun', nation: 'wei', tier: 'hero', cls: 'inf',
    hp: 980, atk: 54, range: 24, rate: 1.2, speed: 28, cost: 300, cd: 17,
    main: { t: 'melee' }, sub: { t: 'leech', pct: 0.25 },
    tagKo: '외눈 대도', tagEn: 'One-eyed broadsword',
    hit: [3, 2], wy: 8,
    art: [
      '........................',
      '........................',
      '..........kkkk..........',
      '.........kaLLak.........',
      '.......kkaAAAAakk.......',
      '......kAAAAAAAAAAk......',
      '.....kAAAAAAAAAAAAk.....',
      '....kaaaaaaaaaaaaaak....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhskkkkskkkkhk...',
      '...khhhhssskkkkssweskk..',
      '...khhhhssskkkksseesk...',
      '...khhhSssskksssssspk...',
      '....khhSsssssskkkssk....',
      '.....khhSSssshhhssk.....',
      '......kkkkkkkkkkkk......',
      '.......kAAAAAAAAk.......',
      '......ksALAAAAAAsk......',
      '......ksAAyyyyAAsk......',
      '.......kaaaaaaaak.......',
      '.......kMMk..kMMk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.....................66.',
      '....................6116',
      '...................61116',
      '..................61116.',
      '.................61116..',
      '................61116...',
      '...............61116....',
      '..............6116......',
      '.............5556.......',
      '..............55........',
      '.............55.........'
    ]
  },
  {
    id: 'zhangliao', ko: '장료', en: 'Zhang Liao', nation: 'wei', tier: 'hero', cls: 'cav',
    hp: 800, atk: 56, range: 24, rate: 1.1, speed: 50, cost: 330, cd: 18,
    main: { t: 'aoe', r: 34 }, sub: { t: 'debuff', atk: 0.2, slow: 0, s: 3 },
    tagKo: '월아극 기습', tagEn: 'Crescent raid',
    pal: {'B':'#3A2614'},
    hit: [4, 1], wpnBack: true, wy: 0,
    art: [
      '..........AA............',
      '..........LAk...........',
      '........kkkakkkk........',
      '......kkaaaaaaaakk......',
      '.....kaaaaaaaaaaaak.....',
      '....kMMMMMMMMMMMMMMk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhhhsssskessskesk...',
      '...khhhhsssseessseesk...',
      '...khhhSsspssssssspsk...',
      '....khhSssssshhhhssk....',
      '.....khhSSsssshhssk.....',
      '......kkkkkkkkkkkk..kk..',
      '......kAAAAAAAAAk.kBBk..',
      '.....ksAALAAAAAskkBBBek.',
      '..kk.kBBBBBBBBBBBBBBBBk.',
      '.kBBkBBBBBBBBBBBBBBkkk..',
      '.kBkBBBBBBBBBBBBBBBk....',
      '..k.kBBBkkkkkkkkBBBk....',
      '....kbbk........kbbk....',
      '....kbbk........kbbk....',
      '....kkkk........kkkk....'
    ],
    wpn: [
      '................66......',
      '...............6116.66..',
      '...............61116116.',
      '................6111116.',
      '.................6676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................676...',
      '..................666...'
    ]
  },
  {
    id: 'xuchu', ko: '허저', en: 'Xu Chu', nation: 'wei', tier: 'hero', cls: 'guard',
    hp: 1600, atk: 50, range: 22, rate: 1.6, speed: 18, cost: 340, cd: 22,
    main: { t: 'kb', px: 30 }, sub: { t: 'aoe', r: 26 },
    tagKo: '철퇴 호위', tagEn: 'Iron-mace guard',
    hit: [2, 4], wy: 3,
    art: [
      '........................',
      '........................',
      '..........kkk...........',
      '.........khhhk..........',
      '..........khk...........',
      '.......kkkkkkkkkk.......',
      '.....kksssssssssskk.....',
      '....ksssssssssssssssk...',
      '...kssssssssssssssssk...',
      '...kssssssssssssssssk...',
      '..ksssssssssssssssssk...',
      '..kSssssswesssssweesk...',
      '..kSssssseesssssseesk...',
      '..kSsspppssssssspppsk...',
      '..kSSssssssskkssssssk...',
      '...kSSssssssssssssssk...',
      '....kkSSSSSSSSSSSSkk....',
      '....kAkkkkkkkkkkkkAk....',
      '...kAAssssssssssssAAk...',
      '...ksAsssSssssSsssAsk...',
      '...ksAAyyyyyyyyyyAAsk...',
      '....kaaaaaaaaaaaaaak....',
      '......kBBBk..kBBBk......',
      '......kkkkk..kkkkk......'
    ],
    wpn: [
      '...................666..',
      '..................62226.',
      '.................6222226',
      '.................6222226',
      '.................6222226',
      '..................62226.',
      '...................646..',
      '...................646..',
      '...................646..',
      '...................646..',
      '...................646..',
      '...................646..',
      '...................646..',
      '..................5555..',
      '...................646..',
      '...................666..'
    ]
  },
  {
    id: 'dianwei', ko: '전위', en: 'Dian Wei', nation: 'wei', tier: 'hero', cls: 'inf',
    hp: 900, atk: 24, range: 22, rate: 0.55, speed: 26, cost: 320, cd: 18,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.25, s: 2 },
    tagKo: '쌍극 난타', tagEn: 'Twin-halberd frenzy',
    hit: [2, 2], wy: 8,
    art: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........kkkkkkkk........',
      '......kkhhhhhhhhkk......',
      '.....khhhhhhhhhhhhk.....',
      '....khhhhhhhhhhhhhhk....',
      '....kyyyyyyyyyyyyyyk....',
      '....kYYYYYYYYYYYYYYk....',
      '...khhhhhhssssssssshk...',
      '...khhhhSkkkssssskkkk...',
      '...khhhhsssswessswesk...',
      '...khhhhsssseessseesk...',
      '...khhhSsssHsHsHsHssk...',
      '....khhSssHsHsHsHsk.....',
      '.....khhSSsHsHsssk......',
      '......kkkkkkkkkkkk......',
      '......kAAAAkkAAAAk......',
      '.....ksAALAAAAAAAsk.....',
      '.....ksAAAyyyyAAAsk.....',
      '......kaaaaaaaaaak......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.6..................66..',
      '616................6116.',
      '6116..............61116.',
      '.6116............61116..',
      '..6156..........6516....',
      '...55............55.....',
      '..55..............55....'
    ]
  },
  {
    id: 'xiahouyuan', ko: '하후연', en: 'Xiahou Yuan', nation: 'wei', tier: 'hero', cls: 'bow',
    hp: 480, atk: 30, range: 120, rate: 0.9, speed: 30, cost: 280, cd: 15,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '속사 화살', tagEn: 'Rapid arrows',
    hit: [-2, 0], wy: 9,
    art: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........kkkkkkkk........',
      '......kkhhhhhhhhkk......',
      '..kk.khhhhhhhhhhhhk.....',
      '.khhkhhhhhhhhhhhhhhk....',
      '.khhhhhhhhhhhhhhhhhk....',
      '..khhhhhhhhhhhhhhhhk....',
      '..kkhhhhhhssssssssshk...',
      '....khhhhsssssssssssk...',
      '...khhhhsssswessswesk...',
      '...khhhhsssseessseesk...',
      '...khhhSsspssssssspsk...',
      '....khhSsssshhshhssk....',
      '.....khhSSssssssssk.....',
      '......kkkkkkkkkkkk......',
      '.......kAAAAAAAAk.......',
      '......ksALAAAAAAsk......',
      '......ksAAyyyyAAsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.................43.....',
      '.................1.43...',
      '.................1..43..',
      '.................1...43.',
      '.................1...43.',
      '.................1....43',
      '.................1....43',
      '.................1....43',
      '.................1...43.',
      '.................1...43.',
      '.................1..43..',
      '.................1.43...',
      '.................43.....'
    ]
  },
  {
    id: 'sunquan', ko: '손권', en: 'Sun Quan', nation: 'wu', tier: 'hero', cls: 'guard',
    hp: 1150, atk: 40, range: 22, rate: 1.2, speed: 22, cost: 320, cd: 19,
    main: { t: 'buff', r: 130, atk: 0.2 }, sub: { t: 'heal', r: 130, hp: 25, every: 3 },
    tagKo: '자색 수염 군주', tagEn: 'Purple-beard lord',
    pal: {'N':'#6B3FA0'},
    hit: [2, 1], wy: 11,
    art: [
      '........................',
      '........................',
      '.........kkkkkk.........',
      '........kyAAAAyk........',
      '........kyyyyyyk........',
      '......kkkkkkkkkkkk......',
      '.....khhhhhhhhhhhhk.....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhhhsssswcsssswck...',
      '...khhhhssssecsssseck...',
      '...khhhNsspssssssspsk...',
      '....khhNnnssnnnnsnnk....',
      '.....khNnnnnnnnnnnnk....',
      '......kkNnnnnnnnnnk.....',
      '.......kAAnnnnnnAk......',
      '......ksALAAnnAAAsk.....',
      '......ksAAyyyyAAsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.....................66.',
      '....................6106',
      '...................6106.',
      '..................6106..',
      '.................6106...',
      '................6106....',
      '...............5556.....',
      '................55......',
      '...............55.......'
    ]
  },
  {
    id: 'ganning', ko: '감녕', en: 'Gan Ning', nation: 'wu', tier: 'hero', cls: 'cav',
    hp: 680, atk: 15, range: 20, rate: 0.5, speed: 54, cost: 290, cd: 15,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '방울 습격', tagEn: 'Bell raider',
    hit: [3, 1], wy: 9,
    art: [
      '.......y....y...........',
      '......yFy..yFy..........',
      '.......y.kkky...........',
      '........kkhhhkk.........',
      '......kkhhhhhhhkk.......',
      '.....khhhhhhhhhhhk......',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhskkksssskkkk...',
      '...khhhhsssswessswesk...',
      '...khhhhsssseessseesk...',
      '...khhhSsspssssssspsk...',
      '....khhSsssssskssssk....',
      '.....khhSSssssssssk.....',
      '......kkkkkkkkkkkk..kk..',
      '......ksAAAyAAAsk.kttk..',
      '.....ksysLAAAAyskkttttk.',
      '..kk.ktttttttttttttttek.',
      '.kttktttttttttttttttkk..',
      '.ktkttttttttttttttttk...',
      '..k.ktttkkkkkkkktttk....',
      '....kTTk........kTTk....',
      '....kTTk........kTTk....',
      '....kkkk........kkkk....'
    ],
    wpn: [
      '.....................6..',
      '....................616.',
      '...................616..',
      '..................616...',
      '.................616....',
      '................55......',
      '...............55.......'
    ]
  },
  {
    id: 'taishici', ko: '태사자', en: 'Taishi Ci', nation: 'wu', tier: 'hero', cls: 'bow',
    hp: 660, atk: 64, range: 140, rate: 1.6, speed: 24, cost: 300, cd: 18,
    main: { t: 'kb', px: 14 }, sub: { t: 'aoe', r: 20 },
    tagKo: '붉은 띠 강궁', tagEn: 'Red-band strong bow',
    pal: {'G':'#B08A5A'},
    hit: [-2, 0], wy: 9,
    art: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........kkkkkkkk........',
      '......kkhhhhhhhhkk......',
      '.....khhhhhhhhhhhhk.....',
      '..kk.kAAAAAAAAAAAAAk....',
      '.kAAkAAAAAAAAAAAAAAk....',
      '.kAkkhhhhhhhhhhhhhhk....',
      '..kAkhhhhhssssssssshk...',
      '...kkhhhhsssssssssssk...',
      '...khhhhsssswessswesk...',
      '...khhhhsssseessseesk...',
      '...khhhSsspssssssspsk...',
      '....khhSsssssskssssk....',
      '.....khhSSssHHHsssk.....',
      '......kkkkkkkkkkkk......',
      '.......kGGGGGGGGk.......',
      '......ksGAAGGAAGsk......',
      '......ksGGyyyyGGsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.................43.....',
      '.................1.43...',
      '.................1..43..',
      '.................1...43.',
      '.................1...43.',
      '.................1....43',
      '.................1....43',
      '.................1....43',
      '.................1...43.',
      '.................1...43.',
      '.................1..43..',
      '.................1.43...',
      '.................43.....'
    ]
  },
  {
    id: 'lumeng', ko: '여몽', en: 'Lu Meng', nation: 'wu', tier: 'hero', cls: 'inf',
    hp: 860, atk: 42, range: 24, rate: 1.3, speed: 32, cost: 300, cd: 17,
    main: { t: 'stun', s: 0.8 }, sub: { t: 'debuff', atk: 0.2, slow: 0, s: 3 },
    tagKo: '흰 옷 기습', tagEn: 'White-robe ambush',
    hit: [3, 0], wy: 12,
    art: [
      '........................',
      '........................',
      '..........kkkk..........',
      '.........kmmmmk.........',
      '.......kkmmmmmmkk.......',
      '......kmmmmmmmmmmk......',
      '.....kMMMMMMMMMMMMk.....',
      '....kWWWWWWWWWWWWWWk....',
      '...kWWhhhhhhhhhhhhhk....',
      '...kWhhhhhhhhhhhhhhk....',
      '...kWhhhhhssssssssshk...',
      '...kWhhhhsssssssssssk...',
      '...kWhhhsssswessswesk...',
      '...kWhhhsssseessseesk...',
      '...kWhhSsspssssssspsk...',
      '...kWkhSsssssskssssk....',
      '...kWWkhSSssssssssk.....',
      '...kWWWkkkkkkkkkkkk.....',
      '...kWWWkAAAAAAAAk.......',
      '...kWWksALAAAAAAsk......',
      '...kVVksAAyyyyAAsk......',
      '....kkkkaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.....................6..',
      '....................616.',
      '...................616..',
      '..................616...',
      '.................616....',
      '................55......',
      '...............55.......'
    ]
  },
  {
    id: 'huanggai', ko: '황개', en: 'Huang Gai', nation: 'wu', tier: 'hero', cls: 'guard',
    hp: 1450, atk: 34, range: 24, rate: 1.4, speed: 18, cost: 330, cd: 21,
    main: { t: 'aoe', r: 30 }, sub: { t: 'burn', dps: 15, s: 4 },
    tagKo: '쇠채찍 고육계', tagEn: 'Iron-whip gambit',
    hit: [2, 3], wy: 4,
    art: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........kkkkkkkk........',
      '......kkssssssssk.......',
      '.....kssssssssssssk.....',
      '....kGsssssssssssssk....',
      '....kGGsssssssssssssk...',
      '....kGGGssssssssssssk...',
      '...kGGGGsssssssssssk....',
      '...kGGGSskkksssskkkk....',
      '...kGGGSssswessswesk....',
      '...kGGGSssseessseesk....',
      '...kGGGSsRsggggggggk....',
      '....kGGSgggggggggggk....',
      '.....kGgggggggggggk.....',
      '......kkggggggggkk......',
      '......kAAkggggkAAk......',
      '.....ksAALAggAAAsk......',
      '.....ksAAyyyyyyAAsk.....',
      '......kaaaaaaaaaak......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '....................6...',
      '...................626..',
      '....................6...',
      '...................626..',
      '....................6...',
      '...................626..',
      '....................6...',
      '...................626..',
      '....................6...',
      '...................626..',
      '....................6...',
      '...................626..',
      '...................646..',
      '...................646..',
      '...................555..',
      '...................646..'
    ]
  },
  {
    id: 'spear', ko: '창병', en: 'Spearman', nation: 'any', tier: 'soldier', cls: 'inf',
    hp: 160, atk: 18, range: 18, rate: 1, speed: 26, cost: 50, cd: 2,
    main: { t: 'melee' }, sub: null,
    tagKo: '싸고 빠른 앞줄', tagEn: 'Cheap front line',
    hit: [3, 0], wy: 0,
    art: [
      '........................',
      '........................',
      '........................',
      '...........k............',
      '..........kbk...........',
      '.........kbbbk..........',
      '.......kkbbbbbkk........',
      '.....kkbbbbbbbbbkk......',
      '....kBBBBBBBBBBBBBBk....',
      '.....kkhhhhhhhhhhkk.....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhsssssssssssk....',
      '...khhhhsssswessswek....',
      '...khhhhsssseessseek....',
      '...khhhSsspssssssspk....',
      '....khhSssssskksssk.....',
      '.....kkkkkkkkkkkkk......',
      '.......kAAAAAAAAk.......',
      '......ksALAAAAAAsk......',
      '......ksAAAbbAAAsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '........................',
      '........................',
      '...................6....',
      '..................616...',
      '..................626...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................646...',
      '..................666...'
    ]
  },
  {
    id: 'archer', ko: '궁병', en: 'Archer', nation: 'any', tier: 'soldier', cls: 'bow',
    hp: 90, atk: 16, range: 110, rate: 1.3, speed: 22, cost: 75, cd: 3,
    main: { t: 'ranged' }, sub: null,
    tagKo: '뒤에서 쏘는 화살', tagEn: 'Arrows from behind',
    hit: [-2, 0], wy: 10,
    art: [
      '........................',
      '........................',
      '........................',
      '........................',
      '........kkkkkkkk........',
      '......kkAAAAAAAAkk......',
      '.....kAAAAAAAAAAAAk.....',
      '....kAAAAAAAAAAAAAAk....',
      '....kAAAAAAAAAAAAAAk....',
      '...kAAAAaaaaaaaaaaaAk...',
      '...kAAAahhhhsssssssak...',
      '...kAAAhhhsssssssssak...',
      '...kAAAhsssswessswesk...',
      '...kAAAhsssseessseesk...',
      '...kAAASsspssssssspsk...',
      '....kAASsssssskssssk....',
      '.....kAAsSssssssssk.....',
      '......kkkkkkkkkkkk......',
      '.......kbbbbbbbbk.......',
      '......ksbAbbbbbbsk......',
      '......ksbbyyyybbsk......',
      '.......kaaaaaaaak.......',
      '.......kBBk..kBBk.......',
      '.......kkkk..kkkk.......'
    ],
    wpn: [
      '.................43.....',
      '.................1.43...',
      '.................1..43..',
      '.................1...43.',
      '.................1...43.',
      '.................1...43.',
      '.................1...43.',
      '.................1..43..',
      '.................1.43...',
      '.................43.....'
    ]
  },
  {
    id: 'cavalry', ko: '기병', en: 'Cavalry', nation: 'any', tier: 'soldier', cls: 'cav',
    hp: 220, atk: 26, range: 20, rate: 1.1, speed: 44, cost: 120, cd: 5,
    main: { t: 'melee' }, sub: { t: 'kb', px: 8 },
    tagKo: '빠른 말 돌진', tagEn: 'Fast horse rush',
    hit: [3, 1], wpnBack: true, wy: 3,
    art: [
      '........................',
      '..........kkkk..........',
      '.........kMmmMk.........',
      '.......kkMmmmmMkk.......',
      '......kMmmmmmmmmMk......',
      '.....kMMMMMMMMMMMMk.....',
      '....khhhhhhhhhhhhhhk....',
      '...khhhhhhssssssssshk...',
      '...khhhhhsssssssssssk...',
      '...khhhhsssswessswesk...',
      '...khhhhsssseessseesk...',
      '...khhhSsspssssssspsk...',
      '....khhSsssssskssssk....',
      '.....khhSSssssssssk.....',
      '......kkkkkkkkkkkk..kk..',
      '......kAAAAAAAAAk.kbbk..',
      '.....ksAALAAAAAskkbbbek.',
      '..kk.kbbbbbbbbbbbbbbbbk.',
      '.kbbkbbbbbbbbbbbbbbkkk..',
      '.kbkbbbbbbbbbbbbbbbk....',
      '..k.kbbbkkkkkkkkbbbk....',
      '....kBBk........kBBk....',
      '....kBBk........kBBk....',
      '....kkkk........kkkk....'
    ],
    wpn: [
      '......................6.',
      '.....................616',
      '....................646.',
      '...................646..',
      '..................646...',
      '.................646....',
      '................646.....',
      '...............646......',
      '..............646.......',
      '.............646........',
      '............666.........'
    ]
  }
  ];

  var BY_ID = {};
  for (var i = 0; i < UNITS.length; i++) BY_ID[UNITS[i].id] = UNITS[i];

  /* ---------- pixel frames ---------- */
  var W = 24, H = 24, PAD_X = 5, PAD_Y = 4;   // frames are 34×28 so a swung weapon is never clipped
  var FW = W + PAD_X * 2, FH = H + PAD_Y;

  function colourOf(ch, nation, pal) {
    if (ch === '.') return null;
    if (pal && pal[ch]) return pal[ch];
    var n = NATIONS[nation];
    if (n && n[ch]) return n[ch];
    return PALETTE[ch] || null;
  }

  function blank() {
    var g = [];
    for (var y = 0; y < FH; y++) { var row = []; for (var x = 0; x < FW; x++) row.push(null); g.push(row); }
    return g;
  }

  /* one frame: body moved by (bx, by), weapon by (wx, wy) */
  function compose(u, nation, bx, by, wx, wy, step) {
    var g = blank(), x, y, c;
    var stretch = by < 0;   // walking: the body bobs up, the feet stay on the ground
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        c = colourOf(u.art[y].charAt(x), nation, u.pal);
        if (!c) continue;
        var X = x + PAD_X + bx + (step && y >= H - 2 ? (y === H - 1 ? 1 : -1) : 0);
        var Y = y + PAD_Y + (stretch && y >= H - 3 ? 0 : by);
        if (X >= 0 && X < FW && Y >= 0 && Y < FH) g[Y][X] = c;
      }
    }
    if (stretch) {   // fill the gap the bob leaves above the feet
      for (x = 0; x < W; x++) {
        c = colourOf(u.art[H - 4].charAt(x), nation, u.pal);
        if (c && !g[PAD_Y + H - 4][x + PAD_X + bx]) g[PAD_Y + H - 4][x + PAD_X + bx] = c;
      }
    }
    for (y = 0; y < u.wpn.length; y++) {
      for (x = 0; x < W; x++) {
        c = colourOf(u.wpn[y].charAt(x), nation, u.pal);
        if (!c) continue;
        var WX = x + PAD_X + wx, WY = y + (u.wy || 0) + PAD_Y + wy;
        if (WX < 0 || WX >= FW || WY < 0 || WY >= FH) continue;
        if (u.wpnBack && g[WY][WX]) continue;
        g[WY][WX] = c;
      }
    }
    return g;
  }

  /* idle, walk (one-pixel bob), walk2 (feet apart), attack (weapon moved by u.hit) */
  function buildFrames(u, nation) {
    var nat = u.nation === 'any' ? (nation || 'shu') : u.nation;
    return {
      w: FW, h: FH,
      idle: compose(u, nat, 0, 0, 0, 0),
      walk: compose(u, nat, 0, -1, 0, -1),
      walk2: compose(u, nat, 0, 0, 0, 0, true),
      attack: compose(u, nat, 0, 0, u.hit[0], u.hit[1])
    };
  }

  /* the plan's two words for each unit: main move and sub move */
  function moves(u) {
    var out = [u.main.t];
    if (u.sub) out.push(u.sub.t);
    return out;
  }

  /* damage per second against a neutral target (multi-hit counted) */
  function dps(u) {
    var hits = (u.main.t === 'multi' ? u.main.n : 1) * (u.sub && u.sub.t === 'multi' ? u.sub.n : 1);
    return (u.atk * hits) / u.rate;
  }

  return {
    VERSION: '1.1.0',
    PALETTE: PALETTE, NATIONS: NATIONS, TIERS: TIERS, CLASSES: CLASSES, COUNTER: COUNTER,
    NATION_BONUS: NATION_BONUS, EFFECT: EFFECT, UNITS: UNITS, BY_ID: BY_ID,
    classMult: classMult, buildFrames: buildFrames, moves: moves, dps: dps,
    FRAME_W: FW, FRAME_H: FH
  };
});
