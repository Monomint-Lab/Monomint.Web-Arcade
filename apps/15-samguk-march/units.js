/* MonoMint · NO.15 삼국 대행진 — Units: HD pixel art + numbers (v1.23.0)
   v1.3.0 (작업 1218-29, 대표님 12-19 "돗트스탈버리고 아예 싹 새로"): every
   general is redrawn as HD pixel art on a 96×68 frame — a 2.5-head chibi
   with a dark coloured outline, three to four shades per material lit from
   the top left, metal and cloth highlights, weapon and armour detail, and a
   horse under every cavalry unit. Only the style idea came from the
   reference sheet the team was given; no character, weapon or logo from any
   other game is traced or copied. Well-known traits of the historical people
   are kept (Guan Yu's red face and long beard, Zhang Fei's bristling beard,
   Xiahou Dun's eye patch, Sun Quan's purple beard, Huang Zhong's white
   hair, Zhao Yun's white horse…).

   `look` says what each unit wears and holds; the painter below turns it
   into idle / walk / walk2 / attack frames. Nation colours A / a / L paint
   Shu green, Wei blue and Wu red, so soldiers change colour with the side.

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
    rare:    { ko: '희귀', en: 'Rare', color: '#2F6FB0' },
    common:  { ko: '일반', en: 'Common', color: '#5E6B78' },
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
    hp: 1650, atk: 116, range: 30, rate: 1.6, speed: 24, cost: 500, cd: 34,
    main: { t: 'aoe', r: 40 }, sub: { t: 'kb', px: 26 },
    tagKo: '청룡언월도 휩쓸기', tagEn: 'Dragon blade sweep',
    lineKo: '내 청룡도 앞에서 길을 비켜라!', lineEn: 'Clear the road before my blade!',
    look: {skin: 'red', hair: 'short', beard: 'long', beardC: '#2A2024', eyes: 'fierce', hat: 'scarf', hatT: 'gold', chest: 'A', plate: 'steel', pauldron: 'a', sleeve: 'A', robe: 'A', long: true, tasset: 'a', cape: 'a', wpn: {t: 'polearm', kind: 'guandao'}, tipM: 'steel', shaftM: 'a'}
  },
  {
    id: 'zhugeliang', ko: '제갈량', en: 'Zhuge Liang', nation: 'shu', tier: 'legend', cls: 'strat',
    hp: 820, atk: 111, range: 140, rate: 1.9, speed: 20, cost: 420, cd: 36,
    main: { t: 'aoe', r: 55 }, sub: { t: 'debuff', atk: 0, slow: 0.35, s: 3 },
    tagKo: '깃털 부채 화계', tagEn: 'Feather-fan fire plan',
    lineKo: '바람이 갈 길은 이미 읽어 두었소.', lineEn: 'I have already read where the wind will go.',
    look: {hair: 'short', hat: 'scholar', eyes: 'calm', beard: 'goatee', chest: 'white', robe: 'white', long: true, sleeve: 'white', collar: 'A', skirtTrim: 'A', belt: 'A', wpn: {t: 'fan'}}
  },
  {
    id: 'caocao', ko: '조조', en: 'Cao Cao', nation: 'wei', tier: 'legend', cls: 'inf',
    hp: 1570, atk: 85, range: 24, rate: 1.2, speed: 26, cost: 460, cd: 30,
    main: { t: 'buff', r: 120, atk: 0.25 }, sub: { t: 'stun', s: 0.6 },
    tagKo: '패도 호령', tagEn: 'Warlord\u2019s command',
    lineKo: '천하는 먼저 움직이는 자의 것이다!', lineEn: 'The land belongs to whoever moves first!',
    look: {hair: 'short', beard: 'short', eyes: 'fierce', hat: 'crown', gem: 'jade', chest: 'A', plate: 'black', pauldron: 'black', tasset: 'black', cape: 'red', sleeve: 'a', wpn: {t: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'simayi', ko: '사마의', en: 'Sima Yi', nation: 'wei', tier: 'legend', cls: 'strat',
    hp: 830, atk: 78, range: 130, rate: 1.6, speed: 22, cost: 410, cd: 34,
    main: { t: 'debuff', atk: 0.3, slow: 0.4, s: 4 }, sub: { t: 'aoe', r: 45 },
    tagKo: '검은 부채 계략', tagEn: 'Black-fan scheme',
    lineKo: '기다림도 칼이 된다.', lineEn: 'Waiting can be a blade too.',
    look: {hair: 'long', hairBack: 'long', beard: 'goatee', eyes: 'calm', hat: 'scholar', hatT: 'a', gem: 'purple', chest: 'black', robe: 'black', long: true, sleeve: 'black', collar: 'A', skirtTrim: 'A', fanC: '#5A4A6A', wpn: {t: 'fan'}}
  },
  {
    id: 'zhouyu', ko: '주유', en: 'Zhou Yu', nation: 'wu', tier: 'legend', cls: 'strat',
    hp: 820, atk: 109, range: 120, rate: 1.8, speed: 24, cost: 400, cd: 38,
    main: { t: 'aoe', r: 65 }, sub: { t: 'burn', dps: 12, s: 4 },
    tagKo: '적벽 화공', tagEn: 'Red Cliffs fire',
    lineKo: '장강의 불길로 길을 열겠다!', lineEn: 'I will open the way with fire on the river!',
    look: {hair: 'long', hairBack: 'long', hairC: '#4A3024', eyes: 'normal', hat: 'band', bandM: 'gold', bandGem: 'jade', chest: 'A', robe: 'white', long: true, sleeve: 'white', collar: 'gold', sash: 'A', wpn: {t: 'sword'}, swordTassel: 'red', hiltM: 'A'}
  },
  {
    id: 'liubei', ko: '유비', en: 'Liu Bei', nation: 'shu', tier: 'hero', cls: 'guard',
    hp: 970, atk: 41, range: 22, rate: 1.1, speed: 24, cost: 300, cd: 18,
    main: { t: 'heal', r: 110, hp: 40, every: 3 }, sub: { t: 'buff', r: 110, atk: 0.1 },
    tagKo: '쌍고검 인덕', tagEn: 'Twin swords of virtue',
    look: {hair: 'short', beard: 'short', hat: 'crown', chest: 'A', plate: 'steel', robe: 'L', long: true, sleeve: 'A', pauldron: 'steel', cape: 'L', wpn: {t: 'sword', twin: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'zhangfei', ko: '장비', en: 'Zhang Fei', nation: 'shu', tier: 'hero', cls: 'guard',
    hp: 1320, atk: 47, range: 24, rate: 1.5, speed: 20, cost: 320, cd: 20,
    main: { t: 'stun', s: 1 }, sub: { t: 'kb', px: 18 },
    tagKo: '장판교 호통', tagEn: 'Bridge roar',
    look: {skin: 'tan', hair: 'spiky', beard: 'bristle', beardC: '#1E1818', eyes: 'fierce', grin: true, chest: 'black', plate: 'iron', pauldron: 'iron', tasset: 'iron', sleeve: 'a', wide: 1, wpn: {t: 'polearm', kind: 'snake'}, shaftM: 'black'}
  },
  {
    id: 'zhaoyun', ko: '조운', en: 'Zhao Yun', nation: 'shu', tier: 'legend', cls: 'cav',
    hp: 1200, atk: 48, range: 22, rate: 0.7, speed: 48, cost: 430, cd: 30,
    main: { t: 'multi', n: 2 }, sub: { t: 'kb', px: 12 },
    tagKo: '백마 창 연격', tagEn: 'White spear flurry',
    lineKo: '이 창이 닿는 곳까지 주군을 지킨다!', lineEn: 'My spear guards my lord as far as it reaches!',
    look: {horse: '#EEEAE2', mane: '#BDB6A8', hair: 'short', eyes: 'normal', hat: 'helm', helmM: 'steel', helmT: 'A', crest: 'tassel', plumeM: 'white', chest: 'white', plate: 'steel', pauldron: 'steel', tasset: 'steel', sleeve: 'A', cape: 'white', wpn: {t: 'polearm', kind: 'spear'}, tassel: 'white'}
  },
  {
    id: 'machao', ko: '마초', en: 'Ma Chao', nation: 'shu', tier: 'hero', cls: 'cav',
    hp: 880, atk: 76, range: 24, rate: 1.4, speed: 52, cost: 340, cd: 20,
    main: { t: 'kb', px: 34 }, sub: { t: 'aoe', r: 28 },
    tagKo: '사자 투구 돌격', tagEn: 'Lion-helm charge',
    look: {horse: '#6A4E3C', mane: '#2E2220', hair: 'long', hairBack: 'tail', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'gold', crest: 'lion', chest: 'steel', plate: 'white', pauldron: 'steel', tasset: 'steel', sleeve: 'A', cape: 'A', wpn: {t: 'polearm', kind: 'spear'}, tassel: 'A'}
  },
  {
    id: 'huangzhong', ko: '황충', en: 'Huang Zhong', nation: 'shu', tier: 'hero', cls: 'bow',
    hp: 570, atk: 79, range: 160, rate: 1.9, speed: 20, cost: 320, cd: 20,
    main: { t: 'ranged' }, sub: { t: 'stun', s: 0.4 },
    tagKo: '노장의 명궁', tagEn: 'Veteran\u2019s long bow',
    look: {hair: 'short', hairC: '#E8E4DC', beard: 'long', beardC: '#EDEAE2', browM: 'beard', eyes: 'calm', hat: 'band', bandM: 'A', chest: 'A', plate: 'steel', pauldron: 'a', sleeve: 'a', quiver: true, wpn: {t: 'bow'}, bowM: 'gold'}
  },
  {
    id: 'xiahoudun', ko: '하후돈', en: 'Xiahou Dun', nation: 'wei', tier: 'hero', cls: 'inf',
    hp: 1080, atk: 61, range: 24, rate: 1.2, speed: 28, cost: 300, cd: 17,
    main: { t: 'melee' }, sub: { t: 'leech', pct: 0.25 },
    tagKo: '외눈 대도', tagEn: 'One-eyed broadsword',
    look: {hair: 'short', beard: 'short', eyes: 'patch', hat: 'helm', helmM: 'iron', crest: 'spike', chest: 'A', plate: 'iron', pauldron: 'iron', tasset: 'a', sleeve: 'a', cape: 'a', wpn: {t: 'saber'}}
  },
  {
    id: 'zhangliao', ko: '장료', en: 'Zhang Liao', nation: 'wei', tier: 'legend', cls: 'cav',
    hp: 1150, atk: 83, range: 24, rate: 1.1, speed: 50, cost: 440, cd: 32,
    main: { t: 'aoe', r: 40 }, sub: { t: 'debuff', atk: 0.25, slow: 0, s: 3 },
    tagKo: '월아극 기습', tagEn: 'Crescent raid',
    lineKo: '장료가 왔다, 물러서라!', lineEn: 'Zhang Liao is here. Fall back!',
    look: {horse: '#45404A', mane: '#1E1A1C', hair: 'short', beard: 'mustache', eyes: 'fierce', hat: 'helm', helmM: 'A', crest: 'horn', chest: 'a', plate: 'steel', pauldron: 'steel', tasset: 'steel', sleeve: 'a', cape: 'a', wpn: {t: 'polearm', kind: 'halberd'}}
  },
  {
    id: 'xuchu', ko: '허저', en: 'Xu Chu', nation: 'wei', tier: 'hero', cls: 'guard',
    hp: 1490, atk: 48, range: 22, rate: 1.6, speed: 18, cost: 340, cd: 22,
    main: { t: 'kb', px: 30 }, sub: { t: 'aoe', r: 26 },
    tagKo: '철퇴 호위', tagEn: 'Iron-mace guard',
    look: {skin: 'tan', hair: 'topknot', beard: 'short', eyes: 'normal', grin: true, chest: 'fur', plate: 'iron', pauldron: 'fur', sleeve: 'skin', wide: 2, tasset: 'iron', wpn: {t: 'mace'}}
  },
  {
    id: 'dianwei', ko: '전위', en: 'Dian Wei', nation: 'wei', tier: 'hero', cls: 'inf',
    hp: 890, atk: 24, range: 22, rate: 0.6, speed: 26, cost: 320, cd: 18,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.25, s: 2 },
    tagKo: '쌍극 난타', tagEn: 'Twin-halberd frenzy',
    look: {skin: 'dark', hair: 'spiky', beard: 'short', eyes: 'fierce', hat: 'band', bandM: 'A', chest: 'a', plate: 'iron', pauldron: 'iron', sleeve: 'skin', wide: 1, wpn: {t: 'polearm', kind: 'ji', twin: 'polearm'}}
  },
  {
    id: 'xiahouyuan', ko: '하후연', en: 'Xiahou Yuan', nation: 'wei', tier: 'hero', cls: 'bow',
    hp: 620, atk: 37, range: 120, rate: 0.9, speed: 30, cost: 280, cd: 15,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '속사 화살', tagEn: 'Rapid arrows',
    look: {hair: 'short', beard: 'mustache', eyes: 'normal', hat: 'helm', helmM: 'A', crest: 'plume', plumeM: 'red', chest: 'A', plate: 'steel', pauldron: 'steel', sleeve: 'a', quiver: true, wpn: {t: 'bow'}}
  },
  {
    id: 'sunquan', ko: '손권', en: 'Sun Quan', nation: 'wu', tier: 'hero', cls: 'guard',
    hp: 1260, atk: 43, range: 22, rate: 1.2, speed: 22, cost: 320, cd: 19,
    main: { t: 'buff', r: 130, atk: 0.2 }, sub: { t: 'heal', r: 130, hp: 25, every: 3 },
    tagKo: '자색 수염 군주', tagEn: 'Purple-beard lord',
    look: {hair: 'short', hairC: '#5A3A5A', beard: 'short', beardC: '#7A4A9A', eyeC: '#3A8A9A', hat: 'crown', gem: 'jade', chest: 'A', plate: 'gold', robe: 'A', long: true, sleeve: 'A', pauldron: 'a', cape: 'purple', wpn: {t: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'ganning', ko: '감녕', en: 'Gan Ning', nation: 'wu', tier: 'hero', cls: 'cav',
    hp: 910, atk: 21, range: 20, rate: 0.5, speed: 54, cost: 290, cd: 15,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '방울 습격', tagEn: 'Bell raider',
    look: {horse: '#A0582E', mane: '#4A2A18', skin: 'tan', hair: 'spiky', hairC: '#5A3424', eyes: 'fierce', grin: true, hat: 'feather', bandM: 'A', chest: 'A', sash: 'gold', sleeve: 'skin', tasset: 'leather', wpn: {t: 'saber'}, bells: true}
  },
  {
    id: 'taishici', ko: '태사자', en: 'Taishi Ci', nation: 'wu', tier: 'hero', cls: 'bow',
    hp: 650, atk: 53, range: 140, rate: 1.6, speed: 24, cost: 310, cd: 18,
    main: { t: 'kb', px: 14 }, sub: { t: 'aoe', r: 20 },
    tagKo: '붉은 띠 강궁', tagEn: 'Red-band strong bow',
    look: {hair: 'long', hairBack: 'tail', eyes: 'fierce', hat: 'band', bandM: 'red', chest: 'a', plate: 'steel', pauldron: 'steel', sleeve: 'A', quiver: true, wpn: {t: 'bow'}, bowM: 'black'}
  },
  {
    id: 'lumeng', ko: '여몽', en: 'Lu Meng', nation: 'wu', tier: 'hero', cls: 'inf',
    hp: 950, atk: 46, range: 24, rate: 1.3, speed: 32, cost: 300, cd: 17,
    main: { t: 'stun', s: 0.8 }, sub: { t: 'debuff', atk: 0.2, slow: 0, s: 3 },
    tagKo: '백의도강 기습', tagEn: 'White-robed crossing',
    look: {hair: 'short', beard: 'mustache', eyes: 'normal', hat: 'hood', hoodM: 'white', chest: 'white', robe: 'white', sleeve: 'white', plate: 'steel', sash: 'A', wpn: {t: 'sword'}, hiltM: 'A'}
  },
  {
    id: 'huanggai', ko: '황개', en: 'Huang Gai', nation: 'wu', tier: 'hero', cls: 'guard',
    hp: 1340, atk: 33, range: 24, rate: 1.4, speed: 18, cost: 330, cd: 21,
    main: { t: 'aoe', r: 30 }, sub: { t: 'burn', dps: 15, s: 4 },
    tagKo: '쇠채찍 고육계', tagEn: 'Iron-whip self-torture ruse',
    look: {hair: 'short', hairC: '#9A948C', beard: 'long', beardC: '#B8B2AA', eyes: 'fierce', hat: 'helm', helmM: 'iron', helmT: 'A', crest: 'spike', chest: 'A', plate: 'iron', pauldron: 'iron', tasset: 'iron', sleeve: 'a', wpn: {t: 'whip'}}
  },
  {
    id: 'weiyan', ko: '위연', en: 'Wei Yan', nation: 'shu', tier: 'rare', cls: 'inf',
    hp: 860, atk: 38, range: 24, rate: 1.3, speed: 30, cost: 265, cd: 15,
    main: { t: 'aoe', r: 26 }, sub: { t: 'kb', px: 14 },
    tagKo: '자오곡 기습 대도', tagEn: 'Ziwu Valley raid blade',
    look: {skin: 'tan', hair: 'short', beard: 'mustache', eyes: 'fierce', grin: true, hat: 'helm', helmM: 'black', crest: 'spike', chest: 'A', plate: 'black', pauldron: 'black', tasset: 'a', sleeve: 'a', cape: 'red', wpn: {t: 'saber'}}
  },
  {
    id: 'luxun', ko: '육손', en: 'Lu Xun', nation: 'wu', tier: 'legend', cls: 'strat',
    hp: 910, atk: 110, range: 130, rate: 1.8, speed: 24, cost: 420, cd: 36,
    main: { t: 'aoe', r: 55 }, sub: { t: 'burn', dps: 12, s: 4 },
    tagKo: '이릉 연영 화공', tagEn: 'Yiling camp fire',
    lineKo: '불은 기다린 자의 편이다.', lineEn: 'Fire sides with the one who waited.',
    look: {hair: 'short', eyes: 'normal', hat: 'scholar', hatT: 'A', chest: 'A', robe: 'white', long: true, sleeve: 'A', collar: 'gold', belt: 'A', wpn: {t: 'fan'}, fanC: '#C8473A'}
  },
  {
    id: 'xuhuang', ko: '서황', en: 'Xu Huang', nation: 'wei', tier: 'hero', cls: 'inf',
    hp: 990, atk: 66, range: 26, rate: 1.5, speed: 24, cost: 320, cd: 19,
    main: { t: 'aoe', r: 30 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '큰 도끼 포위 돌파', tagEn: 'Great-axe siege breaker',
    look: {hair: 'short', beard: 'goatee', eyes: 'normal', hat: 'helm', helmM: 'steel', helmT: 'A', crest: 'plume', plumeM: 'gold', chest: 'A', plate: 'steel', pauldron: 'a', tasset: 'steel', sleeve: 'a', cape: 'a', wpn: {t: 'polearm', kind: 'halberd'}, shaftM: 'black'}
  },
  {
    id: 'pangtong', ko: '방통', en: 'Pang Tong', nation: 'shu', tier: 'hero', cls: 'strat',
    hp: 760, atk: 48, range: 120, rate: 1.6, speed: 22, cost: 320, cd: 21,
    main: { t: 'debuff', atk: 0.2, slow: 0.35, s: 3 }, sub: { t: 'aoe', r: 34 },
    tagKo: '봉추의 연환계', tagEn: 'Young Phoenix chain stratagem',
    look: {skin: 'tan', hair: 'spiky', beard: 'bristle', beardC: '#2A2018', eyes: 'normal', grin: true, hat: 'hood', hoodM: 'black', chest: 'black', robe: 'black', long: true, sleeve: 'a', sash: 'A', wpn: {t: 'fan'}, fanC: '#6A5A3A'}
  },
  /* ---------- v1.14.0: 나라마다 30명 (전설 3 · 영웅 5 · 희귀 6 · 일반 16), 여성 장수 9명 ---------- */
  {
    id: 'guanping', ko: '관평', en: 'Guan Ping', nation: 'shu', tier: 'rare', cls: 'guard',
    hp: 860, atk: 35, range: 21, rate: 1.06, speed: 22, cost: 255, cd: 14,
    main: { t: 'aoe', r: 26 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '부친의 방패', tagEn: 'Shield for his father',
    look: {skin: 'tan', hair: 'long', hairBack: 'long', hairC: '#1E1818', eyes: 'fierce', hat: 'helm', helmM: 'a', helmT: 'a', crest: 'spike', chest: 'a', plate: 'steel', pauldron: 'fur', tasset: 'leather', sleeve: 'skin', wide: 1, wpn: {t: 'polearm', kind: 'ji'}, shaftM: 'wood'}
  },
  {
    id: 'jiangwei', ko: '강유', en: 'Jiang Wei', nation: 'shu', tier: 'rare', cls: 'cav',
    hp: 760, atk: 19, range: 22, rate: 0.51, speed: 52, cost: 245, cd: 12,
    main: { t: 'multi', n: 2 }, sub: { t: 'kb', px: 10 },
    tagKo: '기린아 돌격', tagEn: 'Young qilin charge',
    look: {skin: 'tan', hair: 'spiky', hairC: '#4A3024', beard: 'goatee', eyes: 'normal', hat: 'band', bandM: 'gold', chest: 'steel', plate: 'gold', pauldron: 'black', tasset: 'steel', sleeve: 'A', cape: 'red', wpn: {t: 'polearm', kind: 'ji'}, horse: '#EEEAE2', mane: '#BDB6A8'}
  },
  {
    id: 'yanyan', ko: '엄안', en: 'Yan Yan', nation: 'shu', tier: 'rare', cls: 'bow',
    hp: 440, atk: 65, range: 160, rate: 1.98, speed: 21, cost: 270, cd: 16,
    main: { t: 'kb', px: 12 }, sub: { t: 'aoe', r: 18 },
    tagKo: '노장의 강궁', tagEn: 'Veteran longbow',
    look: {skin: 'dark', hair: 'spiky', hairC: '#9A948C', beard: 'goatee', beardC: '#9A948C', eyes: 'calm', hat: 'hood', hoodM: 'a', chest: 'steel', plate: 'steel', pauldron: 'steel', sleeve: 'black', cape: 'black', quiver: true, wpn: {t: 'bow'}, bowM: 'gold'}
  },
  {
    id: 'fazheng', ko: '법정', en: 'Fa Zheng', nation: 'shu', tier: 'rare', cls: 'strat',
    hp: 600, atk: 66, range: 133, rate: 1.84, speed: 22, cost: 290, cd: 18,
    main: { t: 'aoe', r: 36 }, sub: { t: 'debuff', atk: 0, slow: 0.3, s: 3 },
    tagKo: '정군산 계책', tagEn: 'Mount Dingjun plan',
    look: {skin: 'fair', hair: 'short', hairC: '#2A2024', eyes: 'calm', hat: 'scholar', hatT: 'A', gem: 'purple', chest: 'a', robe: 'white', long: true, sleeve: 'black', collar: 'A', sash: 'A', wpn: {t: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'huangyueying', ko: '황월영', en: 'Huang Yueying', nation: 'shu', tier: 'rare', cls: 'strat', female: true,
    hp: 560, atk: 58, range: 128, rate: 1.8, speed: 26, cost: 290, cd: 18,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0, slow: 0.25, s: 2 },
    tagKo: '연노 장치', tagEn: 'Repeating crossbow device',
    look: {hair: 'long', hairBack: 'long', hairC: '#4A3024', hat: 'pin', pinM: 'gold', gem: 'jade', eyes: 'calm', chest: 'A', robe: 'white', long: true, sleeve: 'white', collar: 'gold', sash: 'A', wpn: {t: 'fan'}, fanC: '#C9962E'}
  },
  {
    id: 'wangping', ko: '왕평', en: 'Wang Ping', nation: 'shu', tier: 'common', cls: 'guard',
    hp: 730, atk: 23, range: 24, rate: 1.15, speed: 23, cost: 220, cd: 11,
    main: { t: 'kb', px: 24 }, sub: { t: 'aoe', r: 22 },
    tagKo: '가정의 진지', tagEn: 'Jieting camp',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', eyes: 'fierce', hat: 'helm', helmM: 'a', helmT: 'a', chest: 'fur', plate: 'leather', pauldron: 'A', tasset: 'leather', sleeve: 'skin', cape: 'A', wide: 2, wpn: {t: 'mace'}}
  },
  {
    id: 'liyan', ko: '이엄', en: 'Li Yan', nation: 'shu', tier: 'common', cls: 'guard',
    hp: 950, atk: 20, range: 25, rate: 1.34, speed: 18, cost: 225, cd: 14,
    main: { t: 'aoe', r: 26 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '군량 호위', tagEn: 'Supply guard',
    look: {skin: 'tan', hair: 'topknot', hairC: '#7A746C', beard: 'mustache', beardC: '#7A746C', eyes: 'fierce', hat: 'helm', helmM: 'a', helmT: 'a', crest: 'horn', chest: 'fur', plate: 'steel', pauldron: 'A', sleeve: 'skin', cape: 'a', wide: 1, wpn: {t: 'saber'}}
  },
  {
    id: 'wuyi', ko: '오의', en: 'Wu Yi', nation: 'shu', tier: 'common', cls: 'guard',
    hp: 660, atk: 28, range: 21, rate: 1.06, speed: 24, cost: 205, cd: 12,
    main: { t: 'stun', s: 0.8 }, sub: { t: 'kb', px: 14 },
    tagKo: '성도 수비', tagEn: 'Chengdu guard',
    look: {skin: 'dark', hair: 'short', hairC: '#B8B2AA', beard: 'short', beardC: '#B8B2AA', eyes: 'normal', hat: 'helm', helmM: 'steel', helmT: 'steel', crest: 'plume', plumeM: 'red', chest: 'A', plate: 'iron', pauldron: 'black', sleeve: 'A', cape: 'a', wide: 2, wpn: {t: 'sword'}}
  },
  {
    id: 'guanyinping', ko: '관은병', en: 'Guan Yinping', nation: 'shu', tier: 'common', cls: 'inf', female: true,
    hp: 700, atk: 44, range: 24, rate: 1.5, speed: 26, cost: 220, cd: 12,
    main: { t: 'stun', s: 0.6 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '호랑이 딸의 쌍검', tagEn: 'Tiger daughter twin swords',
    look: {hair: 'long', hairBack: 'tail', hairC: '#2A2024', hat: 'twin', tie: 'A', eyes: 'fierce', chest: 'A', plate: 'steel', pauldron: 'steel', tasset: 'steel', sleeve: 'A', robe: 'A', long: true, cape: 'a', wpn: {t: 'sword', twin: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'zhangyi', ko: '장익', en: 'Zhang Yi', nation: 'shu', tier: 'common', cls: 'inf',
    hp: 680, atk: 43, range: 26, rate: 1.47, speed: 25, cost: 220, cd: 11,
    main: { t: 'aoe', r: 28 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '끈질긴 보병', tagEn: 'Steady infantry',
    look: {skin: 'tan', hair: 'short', hairC: '#B8B2AA', beard: 'short', beardC: '#B8B2AA', eyes: 'normal', hat: 'helm', helmM: 'a', helmT: 'steel', crest: 'spike', chest: 'A', plate: 'iron', pauldron: 'a', tasset: 'steel', sleeve: 'A', cape: 'white', wpn: {t: 'sword', twin: 'sword'}}
  },
  {
    id: 'liaohua', ko: '요화', en: 'Liao Hua', nation: 'shu', tier: 'common', cls: 'inf',
    hp: 760, atk: 38, range: 22, rate: 1.35, speed: 32, cost: 210, cd: 12,
    main: { t: 'stun', s: 0.6 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '선봉 칼날', tagEn: 'Vanguard blade',
    look: {skin: 'fair', hair: 'long', hairBack: 'long', hairC: '#3A2C28', beard: 'long', eyes: 'fierce', grin: true, hat: 'band', bandM: 'a', bandGem: 'jade', chest: 'fur', plate: 'leather', pauldron: 'iron', sleeve: 'a', wpn: {t: 'whip'}}
  },
  {
    id: 'fuqian', ko: '부첨', en: 'Fu Qian', nation: 'shu', tier: 'common', cls: 'inf',
    hp: 740, atk: 21, range: 23, rate: 0.62, speed: 28, cost: 220, cd: 12,
    main: { t: 'aoe', r: 28 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '최후의 분전', tagEn: 'Last stand',
    look: {skin: 'dark', hair: 'short', hairC: '#5A3A2A', beard: 'bristle', eyes: 'calm', hat: 'helm', helmM: 'iron', helmT: 'A', crest: 'horn', chest: 'steel', plate: 'iron', pauldron: 'steel', tasset: 'a', sleeve: 'black', cape: 'A', wpn: {t: 'polearm', kind: 'guandao'}}
  },
  {
    id: 'madai', ko: '마대', en: 'Ma Dai', nation: 'shu', tier: 'common', cls: 'cav',
    hp: 580, atk: 13, range: 18, rate: 0.5, speed: 53, cost: 195, cd: 10,
    main: { t: 'multi', n: 2 }, sub: { t: 'kb', px: 10 },
    tagKo: '서량 기마', tagEn: 'Xiliang rider',
    look: {skin: 'dark', hair: 'short', hairC: '#5A3A2A', beard: 'goatee', eyes: 'normal', hat: 'band', bandM: 'A', chest: 'A', plate: 'gold', pauldron: 'black', tasset: 'steel', sleeve: 'A', wpn: {t: 'polearm', kind: 'snake'}, horse: '#6A4E3C', mane: '#2E2220'}
  },
  {
    id: 'guanxing', ko: '관흥', en: 'Guan Xing', nation: 'shu', tier: 'common', cls: 'cav',
    hp: 550, atk: 21, range: 22, rate: 0.67, speed: 46, cost: 205, cd: 9,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '아버지의 언월도', tagEn: 'Father’s crescent blade',
    look: {skin: 'fair', hair: 'topknot', hairC: '#2A2024', eyes: 'fierce', hat: 'scarf', hatM: 'a', hatT: 'A', chest: 'a', plate: 'black', pauldron: 'A', tasset: 'leather', sleeve: 'skin', cape: 'red', wpn: {t: 'polearm', kind: 'snake'}, horse: '#45404A', mane: '#1E1A1C', shaftM: 'a'}
  },
  {
    id: 'zhangbao', ko: '장포', en: 'Zhang Bao', nation: 'shu', tier: 'common', cls: 'cav',
    hp: 700, atk: 63, range: 23, rate: 1.43, speed: 52, cost: 230, cd: 13,
    main: { t: 'aoe', r: 30 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '장팔사모 돌파', tagEn: 'Serpent spear dash',
    look: {skin: 'tan', hair: 'short', hairC: '#4A3024', beard: 'bristle', eyes: 'calm', hat: 'band', bandM: 'gold', chest: 'steel', plate: 'gold', pauldron: 'black', sleeve: 'black', cape: 'a', wpn: {t: 'polearm', kind: 'ji'}, horse: '#A0582E', mane: '#4A2A18'}
  },
  {
    id: 'huangquan', ko: '황권', en: 'Huang Quan', nation: 'shu', tier: 'common', cls: 'bow',
    hp: 330, atk: 18, range: 119, rate: 0.9, speed: 30, cost: 190, cd: 10,
    main: { t: 'ranged' }, sub: { t: 'stun', s: 0.35 },
    tagKo: '산길 궁수', tagEn: 'Mountain archers',
    look: {skin: 'tan', hair: 'spiky', hairC: '#B8B2AA', beard: 'short', beardC: '#B8B2AA', eyes: 'normal', hat: 'band', bandM: 'a', chest: 'A', plate: 'leather', pauldron: 'black', sleeve: 'A', cape: 'a', quiver: true, wpn: {t: 'bow'}, bowM: 'wood'}
  },
  {
    id: 'chendao', ko: '진도', en: 'Chen Dao', nation: 'shu', tier: 'common', cls: 'bow',
    hp: 390, atk: 42, range: 141, rate: 1.57, speed: 26, cost: 210, cd: 12,
    main: { t: 'ranged' }, sub: { t: 'stun', s: 0.35 },
    tagKo: '백이병 사격', tagEn: 'White Ear volley',
    look: {skin: 'fair', hair: 'short', hairC: '#5A3A2A', beard: 'short', eyes: 'normal', hat: 'band', bandM: 'a', chest: 'A', plate: 'leather', pauldron: 'a', tasset: 'steel', sleeve: 'A', cape: 'a', quiver: true, wpn: {t: 'bow'}, bowM: 'wood'}
  },
  {
    id: 'wuban', ko: '오반', en: 'Wu Ban', nation: 'shu', tier: 'common', cls: 'bow',
    hp: 450, atk: 21, range: 119, rate: 0.85, speed: 28, cost: 190, cd: 10,
    main: { t: 'ranged' }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 2 },
    tagKo: '매복 화살', tagEn: 'Ambush arrows',
    look: {skin: 'fair', hair: 'long', hairBack: 'long', hairC: '#3A2C28', eyes: 'fierce', hat: 'band', bandM: 'red', bandGem: 'jade', chest: 'black', plate: 'leather', tasset: 'leather', sleeve: 'skin', quiver: true, wpn: {t: 'bow'}, bowM: 'A'}
  },
  {
    id: 'masu', ko: '마속', en: 'Ma Su', nation: 'shu', tier: 'common', cls: 'strat',
    hp: 500, atk: 34, range: 118, rate: 1.66, speed: 21, cost: 220, cd: 14,
    main: { t: 'aoe', r: 34 }, sub: { t: 'debuff', atk: 0, slow: 0.25, s: 3 },
    tagKo: '산 위의 진', tagEn: 'Hilltop camp',
    look: {skin: 'dark', hair: 'short', hairC: '#5A3A2A', beard: 'goatee', eyes: 'calm', hat: 'scholar', hatT: 'a', gem: 'purple', chest: 'A', robe: 'L', long: true, sleeve: 'white', collar: 'a', belt: 'gold', wpn: {t: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'maliang', ko: '마량', en: 'Ma Liang', nation: 'shu', tier: 'common', cls: 'strat',
    hp: 420, atk: 43, range: 129, rate: 1.8, speed: 22, cost: 230, cd: 13,
    main: { t: 'debuff', atk: 0.18, slow: 0.3, s: 3 }, sub: { t: 'aoe', r: 30 },
    tagKo: '백미 책략', tagEn: 'White Brows plan',
    look: {skin: 'fair', hair: 'topknot', hairC: '#7A746C', beard: 'long', beardC: '#7A746C', eyes: 'calm', grin: true, hat: 'band', bandM: 'A', chest: 'white', robe: 'black', long: true, sleeve: 'A', collar: 'gold', sash: 'a', wpn: {t: 'fan'}, fanC: '#C8473A'}
  },
  {
    id: 'jiangwan', ko: '장완', en: 'Jiang Wan', nation: 'shu', tier: 'common', cls: 'strat',
    hp: 440, atk: 53, range: 129, rate: 1.91, speed: 22, cost: 230, cd: 14,
    main: { t: 'aoe', r: 36 }, sub: { t: 'debuff', atk: 0, slow: 0.3, s: 3 },
    tagKo: '후방 정비', tagEn: 'Rear supply',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', eyes: 'calm', hat: 'scholar', hatT: 'a', gem: 'red', chest: 'a', robe: 'white', long: true, sleeve: 'black', collar: 'gold', sash: 'gold', wpn: {t: 'fan'}, fanC: '#C9962E'}
  },
  {
    id: 'guojia', ko: '곽가', en: 'Guo Jia', nation: 'wei', tier: 'rare', cls: 'strat',
    hp: 540, atk: 57, range: 132, rate: 1.8, speed: 25, cost: 290, cd: 18,
    main: { t: 'debuff', atk: 0.2, slow: 0.3, s: 3 }, sub: { t: 'aoe', r: 34 },
    tagKo: '십승십패', tagEn: 'Ten wins, ten losses',
    look: {skin: 'tan', hair: 'short', hairC: '#1E1818', beard: 'mustache', eyes: 'calm', hat: 'scholar', hatT: 'black', gem: 'jade', chest: 'a', robe: 'white', long: true, sleeve: 'black', collar: 'gold', sash: 'A', wpn: {t: 'fan'}, fanC: '#C9962E'}
  },
  {
    id: 'xunyu', ko: '순욱', en: 'Xun Yu', nation: 'wei', tier: 'rare', cls: 'strat',
    hp: 590, atk: 62, range: 130, rate: 1.8, speed: 23, cost: 290, cd: 17,
    main: { t: 'heal', r: 120, hp: 32, every: 3 }, sub: { t: 'buff', r: 120, atk: 0.12 },
    tagKo: '왕좌지재', tagEn: 'Talent to aid a king',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', eyes: 'calm', hat: 'scholar', hatT: 'a', gem: 'red', chest: 'a', robe: 'white', long: true, sleeve: 'black', collar: 'gold', sash: 'gold', wpn: {t: 'fan'}, fanC: '#C9962E'}
  },
  {
    id: 'caoren', ko: '조인', en: 'Cao Ren', nation: 'wei', tier: 'rare', cls: 'guard',
    hp: 1190, atk: 35, range: 23, rate: 1.54, speed: 20, cost: 290, cd: 18,
    main: { t: 'kb', px: 22 }, sub: { t: 'aoe', r: 24 },
    tagKo: '번성 철벽', tagEn: 'Fancheng wall',
    look: {skin: 'tan', hair: 'short', hairC: '#5A3A2A', beard: 'short', eyes: 'normal', hat: 'scarf', hatM: 'a', hatT: 'A', chest: 'steel', plate: 'iron', pauldron: 'a', sleeve: 'A', cape: 'black', wide: 2, wpn: {t: 'saber'}}
  },
  {
    id: 'zhanghe', ko: '장합', en: 'Zhang He', nation: 'wei', tier: 'rare', cls: 'cav',
    hp: 590, atk: 25, range: 24, rate: 0.7, speed: 47, cost: 255, cd: 13,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '교묘한 기습', tagEn: 'Clever raid',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', eyes: 'fierce', hat: 'scarf', hatM: 'a', hatT: 'white', chest: 'a', plate: 'steel', pauldron: 'fur', tasset: 'leather', sleeve: 'skin', cape: 'A', wpn: {t: 'polearm', kind: 'spear'}, horse: '#3A2C22', mane: '#1E1712', shaftM: 'a'}
  },
  {
    id: 'pangde', ko: '방덕', en: 'Pang De', nation: 'wei', tier: 'rare', cls: 'inf',
    hp: 810, atk: 41, range: 23, rate: 1.35, speed: 28, cost: 265, cd: 15,
    main: { t: 'aoe', r: 30 }, sub: { t: 'kb', px: 16 },
    tagKo: '관을 메고 출진', tagEn: 'Into battle with his coffin',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', beard: 'mustache', eyes: 'fierce', hat: 'helm', helmM: 'black', helmT: 'a', crest: 'plume', plumeM: 'gold', chest: 'black', plate: 'leather', pauldron: 'iron', tasset: 'leather', sleeve: 'skin', cape: 'red', wpn: {t: 'mace'}}
  },
  {
    id: 'wangyi', ko: '왕이', en: 'Wang Yi', nation: 'wei', tier: 'rare', cls: 'bow', female: true,
    hp: 620, atk: 47, range: 142, rate: 1.57, speed: 25, cost: 265, cd: 15,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '기성 수비 화살', tagEn: 'Jicheng defence arrows',
    look: {hair: 'long', hairBack: 'tail', hairC: '#3A2C28', hat: 'pin', pinM: 'steel', gem: 'red', eyes: 'fierce', chest: 'a', plate: 'leather', pauldron: 'a', sleeve: 'A', robe: 'A', long: true, quiver: true, wpn: {t: 'bow'}, bowM: 'black'}
  },
  {
    id: 'caohong', ko: '조홍', en: 'Cao Hong', nation: 'wei', tier: 'common', cls: 'guard',
    hp: 750, atk: 29, range: 20, rate: 1.25, speed: 24, cost: 220, cd: 12,
    main: { t: 'stun', s: 0.8 }, sub: { t: 'kb', px: 14 },
    tagKo: '주군을 업고', tagEn: 'Carrying his lord',
    look: {skin: 'tan', hair: 'topknot', hairC: '#3A2C28', beard: 'short', eyes: 'fierce', grin: true, hat: 'scarf', hatM: 'A', hatT: 'gold', chest: 'a', plate: 'leather', pauldron: 'fur', tasset: 'iron', sleeve: 'a', cape: 'a', wide: 2, wpn: {t: 'saber'}}
  },
  {
    id: 'lidian', ko: '이전', en: 'Li Dian', nation: 'wei', tier: 'common', cls: 'guard',
    hp: 710, atk: 27, range: 26, rate: 1.5, speed: 21, cost: 220, cd: 13,
    main: { t: 'heal', r: 100, hp: 30, every: 3 }, sub: { t: 'buff', r: 100, atk: 0.1 },
    tagKo: '합비 방진', tagEn: 'Hefei square',
    look: {skin: 'tan', hair: 'short', hairC: '#2A2024', beard: 'mustache', eyes: 'fierce', hat: 'helm', helmM: 'a', helmT: 'a', crest: 'lion', chest: 'fur', plate: 'leather', pauldron: 'iron', tasset: 'leather', sleeve: 'skin', cape: 'red', wide: 1, wpn: {t: 'mace'}}
  },
  {
    id: 'manchong', ko: '만총', en: 'Man Chong', nation: 'wei', tier: 'common', cls: 'guard',
    hp: 790, atk: 24, range: 24, rate: 1.13, speed: 23, cost: 220, cd: 12,
    main: { t: 'heal', r: 100, hp: 30, every: 3 }, sub: { t: 'buff', r: 100, atk: 0.1 },
    tagKo: '굳은 수성', tagEn: 'Firm siege defence',
    look: {skin: 'tan', hair: 'topknot', hairC: '#2A2024', beard: 'mustache', eyes: 'fierce', hat: 'helm', helmM: 'black', helmT: 'a', crest: 'tassel', plumeM: 'gold', chest: 'fur', plate: 'steel', pauldron: 'A', sleeve: 'skin', cape: 'A', wide: 1, wpn: {t: 'mace'}}
  },
  {
    id: 'yujin', ko: '우금', en: 'Yu Jin', nation: 'wei', tier: 'common', cls: 'inf',
    hp: 750, atk: 42, range: 25, rate: 1.35, speed: 32, cost: 205, cd: 11,
    main: { t: 'stun', s: 0.6 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '엄한 군율', tagEn: 'Strict discipline',
    look: {skin: 'tan', hair: 'short', hairC: '#2A2024', beard: 'short', eyes: 'fierce', grin: true, hat: 'band', bandM: 'red', bandGem: 'jade', chest: 'a', plate: 'steel', pauldron: 'fur', tasset: 'iron', sleeve: 'a', cape: 'red', wpn: {t: 'sword', twin: 'sword'}}
  },
  {
    id: 'yuejin', ko: '악진', en: 'Yue Jin', nation: 'wei', tier: 'common', cls: 'inf',
    hp: 740, atk: 43, range: 25, rate: 1.38, speed: 34, cost: 205, cd: 11,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '먼저 오르는 자', tagEn: 'First up the wall',
    look: {skin: 'tan', hair: 'spiky', hairC: '#4A3024', beard: 'goatee', eyes: 'normal', hat: 'helm', helmM: 'steel', helmT: 'steel', crest: 'lion', chest: 'A', plate: 'steel', pauldron: 'a', sleeve: 'A', cape: 'white', wpn: {t: 'saber'}}
  },
  {
    id: 'caozhang', ko: '조창', en: 'Cao Zhang', nation: 'wei', tier: 'common', cls: 'inf',
    hp: 1090, atk: 27, range: 20, rate: 0.6, speed: 28, cost: 220, cd: 12,
    main: { t: 'melee' }, sub: { t: 'kb', px: 10 },
    tagKo: '황수아 맹공', tagEn: 'Yellow-beard assault',
    look: {skin: 'fair', hair: 'topknot', hairC: '#2A2024', beard: 'short', eyes: 'fierce', grin: true, hat: 'band', bandM: 'red', bandGem: 'jade', chest: 'black', plate: 'steel', pauldron: 'iron', tasset: 'iron', sleeve: 'a', cape: 'a', wpn: {t: 'whip'}}
  },
  {
    id: 'wenpin', ko: '문빙', en: 'Wen Pin', nation: 'wei', tier: 'common', cls: 'inf',
    hp: 740, atk: 36, range: 25, rate: 1.22, speed: 30, cost: 210, cd: 12,
    main: { t: 'aoe', r: 26 }, sub: { t: 'kb', px: 12 },
    tagKo: '강하 수비', tagEn: 'Jiangxia guard',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', beard: 'long', eyes: 'fierce', grin: true, hat: 'helm', helmM: 'steel', helmT: 'gold', chest: 'black', plate: 'leather', pauldron: 'A', sleeve: 'a', wpn: {t: 'mace'}}
  },
  {
    id: 'caochun', ko: '조순', en: 'Cao Chun', nation: 'wei', tier: 'common', cls: 'cav',
    hp: 460, atk: 22, range: 20, rate: 0.74, speed: 48, cost: 205, cd: 10,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '호표기', tagEn: 'Tiger-leopard riders',
    look: {skin: 'fair', hair: 'topknot', hairC: '#3A2C28', beard: 'mustache', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'a', crest: 'plume', plumeM: 'gold', chest: 'fur', plate: 'black', pauldron: 'iron', tasset: 'leather', sleeve: 'skin', cape: 'a', wpn: {t: 'polearm', kind: 'ji'}, horse: '#45404A', mane: '#1E1A1C', shaftM: 'a'}
  },
  {
    id: 'xiahouba', ko: '하후패', en: 'Xiahou Ba', nation: 'wei', tier: 'common', cls: 'cav',
    hp: 490, atk: 22, range: 21, rate: 0.71, speed: 44, cost: 205, cd: 10,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '질풍 창', tagEn: 'Gale spear',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', beard: 'mustache', eyes: 'fierce', hat: 'helm', helmM: 'iron', helmT: 'a', chest: 'black', plate: 'leather', pauldron: 'iron', tasset: 'leather', sleeve: 'skin', cape: 'A', wpn: {t: 'polearm', kind: 'spear'}, horse: '#C9A27A', mane: '#6B4A2A', shaftM: 'black'}
  },
  {
    id: 'caoxiu', ko: '조휴', en: 'Cao Xiu', nation: 'wei', tier: 'common', cls: 'cav',
    hp: 640, atk: 39, range: 22, rate: 1.03, speed: 52, cost: 225, cd: 12,
    main: { t: 'kb', px: 28 }, sub: { t: 'aoe', r: 24 },
    tagKo: '천리구', tagEn: 'Thousand-li colt',
    look: {skin: 'tan', hair: 'topknot', hairC: '#2A2024', beard: 'short', eyes: 'fierce', grin: true, hat: 'scarf', hatM: 'A', hatT: 'white', chest: 'black', plate: 'steel', pauldron: 'iron', sleeve: 'a', wpn: {t: 'saber'}, horse: '#6A4E3C', mane: '#2E2220'}
  },
  {
    id: 'haozhao', ko: '학소', en: 'Hao Zhao', nation: 'wei', tier: 'common', cls: 'bow',
    hp: 360, atk: 30, range: 140, rate: 1.6, speed: 25, cost: 210, cd: 11,
    main: { t: 'kb', px: 12 }, sub: { t: 'aoe', r: 18 },
    tagKo: '진창 수비', tagEn: 'Chencang defence',
    look: {skin: 'dark', hair: 'short', hairC: '#5A3A2A', beard: 'goatee', eyes: 'calm', hat: 'hood', hoodM: 'a', chest: 'A', plate: 'steel', pauldron: 'steel', tasset: 'a', sleeve: 'black', quiver: true, wpn: {t: 'bow'}, bowM: 'gold'}
  },
  {
    id: 'caopi', ko: '조비', en: 'Cao Pi', nation: 'wei', tier: 'common', cls: 'bow',
    hp: 240, atk: 16, range: 120, rate: 0.88, speed: 31, cost: 190, cd: 10,
    main: { t: 'kb', px: 12 }, sub: { t: 'aoe', r: 18 },
    tagKo: '시인의 활', tagEn: 'Poet’s bow',
    look: {skin: 'dark', hair: 'short', hairC: '#4A3024', beard: 'bristle', eyes: 'calm', hat: 'hood', hoodM: 'a', chest: 'A', plate: 'steel', pauldron: 'steel', tasset: 'a', sleeve: 'black', cape: 'a', quiver: true, wpn: {t: 'bow'}, bowM: 'gold'}
  },
  {
    id: 'chentai', ko: '진태', en: 'Chen Tai', nation: 'wei', tier: 'common', cls: 'bow',
    hp: 330, atk: 30, range: 142, rate: 1.66, speed: 22, cost: 210, cd: 12,
    main: { t: 'kb', px: 12 }, sub: { t: 'aoe', r: 18 },
    tagKo: '변방 궁기', tagEn: 'Frontier archers',
    look: {skin: 'fair', hair: 'short', hairC: '#5A3A2A', beard: 'bristle', eyes: 'calm', hat: 'hood', hoodM: 'a', chest: 'A', plate: 'steel', pauldron: 'a', tasset: 'a', sleeve: 'black', cape: 'black', quiver: true, wpn: {t: 'bow'}, bowM: 'gold'}
  },
  {
    id: 'zhenji', ko: '견희', en: 'Zhen Ji', nation: 'wei', tier: 'common', cls: 'strat', female: true,
    hp: 400, atk: 27, range: 122, rate: 1.63, speed: 20, cost: 220, cd: 13,
    main: { t: 'debuff', atk: 0.18, slow: 0.3, s: 3 }, sub: { t: 'aoe', r: 30 },
    tagKo: '낙신의 노래', tagEn: 'Song of the Luo goddess',
    look: {hair: 'long', hairBack: 'long', hairC: '#2A2024', hat: 'pin', pinM: 'gold', gem: 'purple', eyes: 'calm', chest: 'white', robe: 'purple', long: true, sleeve: 'white', collar: 'gold', sash: 'gold', wpn: {t: 'fan'}, fanC: '#E8DCC0'}
  },
  {
    id: 'caiwenji', ko: '채문희', en: 'Cai Wenji', nation: 'wei', tier: 'common', cls: 'strat', female: true,
    hp: 440, atk: 29, range: 120, rate: 1.6, speed: 23, cost: 220, cd: 14,
    main: { t: 'heal', r: 110, hp: 26, every: 3 }, sub: { t: 'buff', r: 110, atk: 0.08 },
    tagKo: '호가 십팔박', tagEn: 'Eighteen songs',
    look: {hair: 'long', hairBack: 'long', hairC: '#3A2C28', hat: 'twin', tie: 'gold', eyes: 'calm', chest: 'A', robe: 'cream', long: true, sleeve: 'A', collar: 'a', belt: 'gold', wpn: {t: 'fan'}, fanC: '#6A5A3A'}
  },
  {
    id: 'jiaxu', ko: '가후', en: 'Jia Xu', nation: 'wei', tier: 'common', cls: 'strat',
    hp: 500, atk: 46, range: 131, rate: 1.73, speed: 24, cost: 230, cd: 14,
    main: { t: 'debuff', atk: 0.25, slow: 0.2, s: 3 }, sub: { t: 'burn', dps: 8, s: 4 },
    tagKo: '독한 계책', tagEn: 'Poison plan',
    look: {skin: 'tan', hair: 'short', hairC: '#2A2024', beard: 'short', eyes: 'normal', grin: true, hat: 'band', bandM: 'gold', chest: 'white', robe: 'black', long: true, sleeve: 'A', collar: 'gold', sash: 'a', wpn: {t: 'fan'}, fanC: '#C9962E'}
  },
  {
    id: 'sunce', ko: '손책', en: 'Sun Ce', nation: 'wu', tier: 'legend', cls: 'cav',
    hp: 1000, atk: 53, range: 24, rate: 1, speed: 52, cost: 450, cd: 32,
    main: { t: 'aoe', r: 36 }, sub: { t: 'stun', s: 0.6 },
    tagKo: '소패왕 돌격', tagEn: 'Little Conqueror charge',
    lineKo: '강동은 내 창 끝에서 시작된다!', lineEn: 'Jiangdong begins at the tip of my spear!',
    look: {hair: 'long', hairBack: 'tail', hairC: '#3A2C28', eyes: 'fierce', grin: true, hat: 'helm', helmM: 'A', helmT: 'gold', crest: 'plume', plumeM: 'red', chest: 'A', plate: 'gold', pauldron: 'steel', tasset: 'steel', sleeve: 'A', cape: 'red', wpn: {t: 'polearm', kind: 'spear'}, tassel: 'red', horse: '#A0582E', mane: '#4A2A18'}
  },
  {
    id: 'lusu', ko: '노숙', en: 'Lu Su', nation: 'wu', tier: 'rare', cls: 'strat',
    hp: 620, atk: 64, range: 130, rate: 1.8, speed: 23, cost: 290, cd: 18,
    main: { t: 'buff', r: 120, atk: 0.15 }, sub: { t: 'heal', r: 120, hp: 24, every: 3 },
    tagKo: '천하삼분 맹약', tagEn: 'Pact of three realms',
    look: {skin: 'fair', hair: 'topknot', hairC: '#3A2C28', eyes: 'normal', hat: 'scholar', hatT: 'a', gem: 'red', chest: 'a', robe: 'white', long: true, sleeve: 'black', collar: 'A', sash: 'gold', wpn: {t: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'sunjian', ko: '손견', en: 'Sun Jian', nation: 'wu', tier: 'rare', cls: 'inf',
    hp: 910, atk: 50, range: 24, rate: 1.38, speed: 31, cost: 265, cd: 15,
    main: { t: 'stun', s: 0.7 }, sub: { t: 'kb', px: 12 },
    tagKo: '강동의 호랑이', tagEn: 'Tiger of Jiangdong',
    look: {skin: 'tan', hair: 'spiky', hairC: '#3A2C28', beard: 'goatee', eyes: 'normal', hat: 'helm', helmM: 'A', helmT: 'steel', crest: 'plume', plumeM: 'red', chest: 'A', plate: 'iron', pauldron: 'a', tasset: 'steel', sleeve: 'A', wpn: {t: 'polearm', kind: 'guandao'}}
  },
  {
    id: 'zhoutai', ko: '주태', en: 'Zhou Tai', nation: 'wu', tier: 'rare', cls: 'guard',
    hp: 1040, atk: 39, range: 23, rate: 1.06, speed: 26, cost: 255, cd: 15,
    main: { t: 'melee' }, sub: { t: 'leech', pct: 0.3 },
    tagKo: '온몸의 흉터', tagEn: 'Scars of loyalty',
    look: {skin: 'dark', hair: 'spiky', hairC: '#4A3024', beard: 'short', eyes: 'normal', hat: 'helm', helmM: 'A', helmT: 'steel', chest: 'A', plate: 'steel', pauldron: 'steel', tasset: 'steel', sleeve: 'A', cape: 'a', wide: 2, wpn: {t: 'sword'}}
  },
  {
    id: 'chengpu', ko: '정보', en: 'Cheng Pu', nation: 'wu', tier: 'rare', cls: 'cav',
    hp: 800, atk: 69, range: 24, rate: 1.4, speed: 53, cost: 290, cd: 16,
    main: { t: 'aoe', r: 30 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '철척사모 돌진', tagEn: 'Iron spine spear',
    look: {skin: 'dark', hair: 'short', hairC: '#B8B2AA', beard: 'bristle', beardC: '#B8B2AA', eyes: 'calm', hat: 'helm', helmM: 'A', helmT: 'A', crest: 'plume', plumeM: 'white', chest: 'steel', plate: 'gold', pauldron: 'steel', sleeve: 'black', wpn: {t: 'polearm', kind: 'ji'}, horse: '#C9A27A', mane: '#6B4A2A'}
  },
  {
    id: 'sunshangxiang', ko: '손상향', en: 'Sun Shangxiang', nation: 'wu', tier: 'rare', cls: 'bow', female: true,
    hp: 620, atk: 56, range: 140, rate: 1.66, speed: 25, cost: 265, cd: 15,
    main: { t: 'ranged' }, sub: { t: 'stun', s: 0.35 },
    tagKo: '궁요희의 활', tagEn: 'Bow princess',
    look: {hair: 'long', hairBack: 'tail', hairC: '#4A3024', hat: 'band', bandM: 'red', bandGem: 'jade', eyes: 'fierce', chest: 'A', plate: 'steel', pauldron: 'steel', sleeve: 'A', robe: 'A', long: true, cape: 'red', quiver: true, wpn: {t: 'bow'}, bowM: 'gold'}
  },
  {
    id: 'daqiao', ko: '대교', en: 'Da Qiao', nation: 'wu', tier: 'rare', cls: 'strat', female: true,
    hp: 600, atk: 66, range: 129, rate: 1.84, speed: 22, cost: 290, cd: 17,
    main: { t: 'heal', r: 110, hp: 30, every: 3 }, sub: { t: 'buff', r: 110, atk: 0.1 },
    tagKo: '강동의 위로', tagEn: 'Comfort of Jiangdong',
    look: {hair: 'long', hairBack: 'long', hairC: '#2A2024', hat: 'pin', pinM: 'gold', gem: 'red', eyes: 'normal', chest: 'A', robe: 'white', long: true, sleeve: 'A', collar: 'gold', sash: 'gold', wpn: {t: 'fan'}, fanC: '#F4F1EA'}
  },
  {
    id: 'handang', ko: '한당', en: 'Han Dang', nation: 'wu', tier: 'common', cls: 'guard',
    hp: 720, atk: 38, range: 20, rate: 1.17, speed: 26, cost: 205, cd: 12,
    main: { t: 'stun', s: 0.8 }, sub: { t: 'kb', px: 14 },
    tagKo: '노장의 방패', tagEn: 'Old shield',
    look: {skin: 'fair', hair: 'topknot', hairC: '#B8B2AA', beard: 'short', beardC: '#B8B2AA', eyes: 'fierce', grin: true, hat: 'helm', helmM: 'iron', helmT: 'gold', crest: 'spike', chest: 'a', plate: 'black', pauldron: 'A', tasset: 'iron', sleeve: 'a', cape: 'white', wide: 1, wpn: {t: 'saber'}}
  },
  {
    id: 'xusheng', ko: '서성', en: 'Xu Sheng', nation: 'wu', tier: 'common', cls: 'guard',
    hp: 990, atk: 34, range: 25, rate: 1.47, speed: 22, cost: 220, cd: 13,
    main: { t: 'buff', r: 110, atk: 0.15 }, sub: { t: 'stun', s: 0.5 },
    tagKo: '가짜 성벽', tagEn: 'False wall',
    look: {skin: 'fair', hair: 'spiky', hairC: '#3A2C28', beard: 'goatee', eyes: 'normal', hat: 'scarf', hatM: 'a', hatT: 'white', chest: 'A', plate: 'iron', pauldron: 'black', tasset: 'steel', sleeve: 'A', wide: 1, wpn: {t: 'polearm', kind: 'ji'}}
  },
  {
    id: 'zhuran', ko: '주연', en: 'Zhu Ran', nation: 'wu', tier: 'common', cls: 'guard',
    hp: 860, atk: 20, range: 25, rate: 1.4, speed: 20, cost: 225, cd: 14,
    main: { t: 'heal', r: 100, hp: 30, every: 3 }, sub: { t: 'buff', r: 100, atk: 0.1 },
    tagKo: '강릉 고수', tagEn: 'Jiangling hold',
    look: {skin: 'tan', hair: 'short', hairC: '#3A2C28', beard: 'short', eyes: 'normal', hat: 'helm', helmM: 'iron', helmT: 'steel', crest: 'plume', plumeM: 'red', chest: 'A', plate: 'iron', pauldron: 'a', sleeve: 'A', cape: 'A', wide: 1, wpn: {t: 'polearm', kind: 'halberd'}}
  },
  {
    id: 'lingtong', ko: '능통', en: 'Ling Tong', nation: 'wu', tier: 'common', cls: 'inf',
    hp: 790, atk: 19, range: 21, rate: 0.59, speed: 26, cost: 220, cd: 12,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '삼절곤 연타', tagEn: 'Three-section staff',
    look: {skin: 'dark', hair: 'spiky', hairC: '#4A3024', beard: 'short', eyes: 'normal', hat: 'helm', helmM: 'black', helmT: 'steel', crest: 'spike', chest: 'steel', plate: 'gold', pauldron: 'steel', tasset: 'steel', sleeve: 'A', cape: 'black', wpn: {t: 'polearm', kind: 'guandao'}}
  },
  {
    id: 'dingfeng', ko: '정봉', en: 'Ding Feng', nation: 'wu', tier: 'common', cls: 'inf',
    hp: 730, atk: 41, range: 22, rate: 1.35, speed: 31, cost: 205, cd: 10,
    main: { t: 'aoe', r: 28 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '눈 속 단병', tagEn: 'Short blades in the snow',
    look: {skin: 'tan', hair: 'spiky', hairC: '#3A2C28', beard: 'short', eyes: 'normal', hat: 'helm', helmM: 'A', helmT: 'steel', chest: 'A', plate: 'gold', pauldron: 'a', tasset: 'steel', sleeve: 'A', cape: 'white', wpn: {t: 'polearm', kind: 'ji'}}
  },
  {
    id: 'panzhang', ko: '반장', en: 'Pan Zhang', nation: 'wu', tier: 'common', cls: 'inf',
    hp: 630, atk: 42, range: 28, rate: 1.47, speed: 25, cost: 220, cd: 12,
    main: { t: 'stun', s: 0.6 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '매복 기습', tagEn: 'Ambush strike',
    look: {skin: 'fair', hair: 'short', hairC: '#2A2024', eyes: 'fierce', hat: 'band', bandM: 'black', bandGem: 'jade', chest: 'fur', plate: 'leather', pauldron: 'A', tasset: 'leather', sleeve: 'skin', cape: 'a', wpn: {t: 'whip'}}
  },
  {
    id: 'sunhuan', ko: '손환', en: 'Sun Huan', nation: 'wu', tier: 'common', cls: 'inf',
    hp: 780, atk: 24, range: 23, rate: 0.64, speed: 28, cost: 220, cd: 11,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '종실 선봉', tagEn: 'Clan vanguard',
    look: {skin: 'dark', hair: 'short', hairC: '#4A3024', beard: 'bristle', eyes: 'calm', hat: 'band', bandM: 'gold', chest: 'A', plate: 'gold', pauldron: 'steel', tasset: 'a', sleeve: 'black', cape: 'white', wpn: {t: 'mace'}}
  },
  {
    id: 'zhuhuan', ko: '주환', en: 'Zhu Huan', nation: 'wu', tier: 'common', cls: 'cav',
    hp: 490, atk: 19, range: 22, rate: 0.66, speed: 45, cost: 205, cd: 10,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '유수구 돌파', tagEn: 'Ruxu breakout',
    look: {skin: 'tan', hair: 'long', hairBack: 'long', hairC: '#3A2C28', beard: 'mustache', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'a', crest: 'spike', chest: 'black', plate: 'leather', pauldron: 'A', sleeve: 'skin', cape: 'black', wpn: {t: 'polearm', kind: 'snake'}, horse: '#45404A', mane: '#1E1A1C', shaftM: 'wood'}
  },
  {
    id: 'chenwu', ko: '진무', en: 'Chen Wu', nation: 'wu', tier: 'common', cls: 'cav',
    hp: 780, atk: 66, range: 22, rate: 1.4, speed: 51, cost: 230, cd: 13,
    main: { t: 'aoe', r: 30 }, sub: { t: 'debuff', atk: 0.15, slow: 0, s: 3 },
    tagKo: '여강 기병', tagEn: 'Lujiang riders',
    look: {skin: 'tan', hair: 'short', hairC: '#5A3A2A', beard: 'goatee', eyes: 'calm', hat: 'band', bandM: 'red', chest: 'A', plate: 'iron', pauldron: 'a', sleeve: 'black', cape: 'white', wpn: {t: 'polearm', kind: 'spear'}, horse: '#45404A', mane: '#1E1A1C', tassel: 'red'}
  },
  {
    id: 'sunshao', ko: '손소', en: 'Sun Shao', nation: 'wu', tier: 'common', cls: 'cav',
    hp: 520, atk: 18, range: 22, rate: 0.66, speed: 45, cost: 205, cd: 10,
    main: { t: 'multi', n: 3 }, sub: { t: 'debuff', atk: 0.12, slow: 0, s: 3 },
    tagKo: '강변 순찰', tagEn: 'River patrol',
    look: {skin: 'fair', hair: 'short', hairC: '#1E1818', eyes: 'fierce', hat: 'scarf', hatM: 'a', hatT: 'white', chest: 'a', plate: 'steel', pauldron: 'fur', tasset: 'leather', sleeve: 'skin', cape: 'A', wpn: {t: 'polearm', kind: 'spear'}, horse: '#6A4E3C', mane: '#2E2220', shaftM: 'black'}
  },
  {
    id: 'jiangqin', ko: '장흠', en: 'Jiang Qin', nation: 'wu', tier: 'common', cls: 'bow',
    hp: 340, atk: 48, range: 158, rate: 1.98, speed: 22, cost: 220, cd: 13,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '수군 궁수', tagEn: 'Navy archers',
    look: {skin: 'fair', hair: 'topknot', hairC: '#2A2024', beard: 'long', eyes: 'fierce', grin: true, hat: 'helm', helmM: 'steel', helmT: 'gold', crest: 'plume', plumeM: 'A', chest: 'a', plate: 'iron', tasset: 'iron', sleeve: 'a', cape: 'black', quiver: true, wpn: {t: 'bow'}, bowM: 'black'}
  },
  {
    id: 'zhuzhi', ko: '주치', en: 'Zhu Zhi', nation: 'wu', tier: 'common', cls: 'bow',
    hp: 350, atk: 21, range: 119, rate: 0.92, speed: 30, cost: 190, cd: 10,
    main: { t: 'ranged' }, sub: { t: 'stun', s: 0.35 },
    tagKo: '원로의 활', tagEn: 'Elder’s bow',
    look: {skin: 'tan', hair: 'short', hairC: '#B8B2AA', beard: 'goatee', beardC: '#B8B2AA', eyes: 'normal', hat: 'band', bandM: 'gold', chest: 'steel', plate: 'leather', pauldron: 'black', sleeve: 'A', cape: 'white', quiver: true, wpn: {t: 'bow'}, bowM: 'wood'}
  },
  {
    id: 'dongxi', ko: '동습', en: 'Dong Xi', nation: 'wu', tier: 'common', cls: 'bow',
    hp: 350, atk: 35, range: 141, rate: 1.7, speed: 24, cost: 210, cd: 11,
    main: { t: 'multi', n: 2 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '누선 사격', tagEn: 'Tower ship volley',
    look: {skin: 'fair', hair: 'short', hairC: '#2A2024', beard: 'short', eyes: 'fierce', grin: true, hat: 'helm', helmM: 'a', helmT: 'gold', chest: 'black', plate: 'iron', sleeve: 'a', quiver: true, wpn: {t: 'bow'}, bowM: 'black'}
  },
  {
    id: 'xiaoqiao', ko: '소교', en: 'Xiao Qiao', nation: 'wu', tier: 'common', cls: 'strat', female: true,
    hp: 390, atk: 47, range: 132, rate: 1.87, speed: 25, cost: 230, cd: 14,
    main: { t: 'aoe', r: 36 }, sub: { t: 'burn', dps: 8, s: 4 },
    tagKo: '연꽃 거문고', tagEn: 'Lotus zither',
    look: {hair: 'long', hairBack: 'long', hairC: '#3A2C28', hat: 'twin', tie: 'red', eyes: 'normal', chest: 'white', robe: 'A', long: true, sleeve: 'white', collar: 'gold', sash: 'A', wpn: {t: 'fan'}, fanC: '#C8473A'}
  },
  {
    id: 'bulianshi', ko: '보련사', en: 'Lady Bu', nation: 'wu', tier: 'common', cls: 'strat', female: true,
    hp: 470, atk: 50, range: 130, rate: 1.8, speed: 23, cost: 230, cd: 14,
    main: { t: 'heal', r: 100, hp: 24, every: 3 }, sub: { t: 'debuff', atk: 0, slow: 0.2, s: 2 },
    tagKo: '후궁의 덕', tagEn: 'Gentle care',
    look: {hair: 'long', hairBack: 'long', hairC: '#4A3024', hat: 'pin', pinM: 'gold', gem: 'jade', eyes: 'calm', chest: 'a', robe: 'cream', long: true, sleeve: 'a', collar: 'gold', belt: 'A', wpn: {t: 'fan'}, fanC: '#56B98A'}
  },
  {
    id: 'zhangzhao', ko: '장소', en: 'Zhang Zhao', nation: 'wu', tier: 'common', cls: 'strat',
    hp: 510, atk: 33, range: 122, rate: 1.63, speed: 20, cost: 220, cd: 14,
    main: { t: 'aoe', r: 40 }, sub: { t: 'burn', dps: 8, s: 4 },
    tagKo: '내정의 기둥', tagEn: 'Pillar of the court',
    look: {skin: 'fair', hair: 'short', hairC: '#7A746C', beard: 'short', beardC: '#7A746C', eyes: 'calm', hat: 'scholar', hatT: 'A', gem: 'jade', chest: 'A', robe: 'L', long: true, sleeve: 'white', collar: 'gold', belt: 'gold', wpn: {t: 'sword'}, hiltM: 'gold'}
  },
  {
    id: 'spear', ko: '창병', en: 'Spearman', nation: 'any', tier: 'soldier', cls: 'inf',
    hp: 145, atk: 17, range: 18, rate: 1, speed: 26, cost: 75, cd: 2,
    main: { t: 'melee' }, sub: null,
    tagKo: '싸고 빠른 앞줄', tagEn: 'Cheap front line',
    look: {hair: 'short', eyes: 'normal', hat: 'helm', helmM: 'iron', helmT: 'a', chest: 'A', plate: 'leather', sleeve: 'a', wpn: {t: 'polearm', kind: 'spear'}}
  },
  {
    id: 'archer', ko: '궁병', en: 'Archer', nation: 'any', tier: 'soldier', cls: 'bow',
    hp: 90, atk: 16, range: 110, rate: 1.3, speed: 22, cost: 80, cd: 3,
    main: { t: 'ranged' }, sub: null,
    tagKo: '뒤에서 쏘는 화살', tagEn: 'Arrows from behind',
    look: {hair: 'short', eyes: 'normal', hat: 'hood', hoodM: 'A', chest: 'a', sleeve: 'A', quiver: true, wpn: {t: 'bow'}}
  },
  {
    id: 'cavalry', ko: '기병', en: 'Cavalry', nation: 'any', tier: 'soldier', cls: 'cav',
    hp: 215, atk: 26, range: 20, rate: 1.1, speed: 44, cost: 120, cd: 5,
    main: { t: 'melee' }, sub: { t: 'kb', px: 8 },
    tagKo: '빠른 말 돌진', tagEn: 'Fast horse rush',
    look: {horse: '#8A5A34', mane: '#3A2416', hair: 'short', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'a', crest: 'tassel', plumeM: 'A', chest: 'A', plate: 'steel', pauldron: 'steel', tasset: 'steel', sleeve: 'a', wpn: {t: 'polearm', kind: 'spear'}, tassel: 'A'}
  },
  {
    id: 'swordsman', ko: '도부수', en: 'Sword & Shield', nation: 'any', tier: 'soldier', cls: 'inf',
    hp: 220, atk: 22, range: 18, rate: 1, speed: 22, cost: 110, cd: 3,
    main: { t: 'melee' }, sub: null,
    tagKo: '칼과 방패로 버티기', tagEn: 'Sword and shield',
    look: {hair: 'short', eyes: 'normal', hat: 'helm', helmM: 'iron', helmT: 'a', chest: 'A', plate: 'leather', sleeve: 'a', wpn: {t: 'saber'}}
  },
  {
    id: 'pikeman', ko: '장창병', en: 'Pikeman', nation: 'any', tier: 'soldier', cls: 'inf',
    hp: 170, atk: 20, range: 34, rate: 1.2, speed: 24, cost: 90, cd: 4,
    main: { t: 'melee' }, sub: { t: 'kb', px: 6 },
    tagKo: '긴 창으로 말 막기', tagEn: 'Long pike stops horses',
    look: {hair: 'short', eyes: 'normal', hat: 'helm', helmM: 'iron', helmT: 'a', chest: 'A', plate: 'leather', sleeve: 'a', wpn: {t: 'polearm', kind: 'ji'}}
  },
  {
    id: 'rattan', ko: '등갑병', en: 'Rattan Guard', nation: 'any', tier: 'soldier', cls: 'inf',
    hp: 400, atk: 16, range: 18, rate: 1.2, speed: 16, cost: 130, cd: 6, fireWeak: 2,
    main: { t: 'melee' }, sub: null,
    tagKo: '단단한 등나무 갑옷 (불에 약함)', tagEn: 'Tough rattan armour (fire burns it)',
    look: {hair: 'short', eyes: 'fierce', hat: 'band', chest: 'A', plate: 'leather', sleeve: 'a', wpn: {t: 'saber'}}
  },
  {
    id: 'crossbow', ko: '노병', en: 'Crossbowman', nation: 'any', tier: 'soldier', cls: 'bow',
    hp: 110, atk: 32, range: 125, rate: 2.2, speed: 20, cost: 110, cd: 4,
    main: { t: 'ranged' }, sub: null,
    tagKo: '느리지만 묵직한 쇠뇌', tagEn: 'Slow, heavy crossbow',
    look: {hair: 'short', eyes: 'normal', hat: 'helm', helmM: 'iron', helmT: 'a', chest: 'a', sleeve: 'A', quiver: true, wpn: {t: 'bow'}}
  },
  {
    id: 'repeater', ko: '연노병', en: 'Repeater', nation: 'any', tier: 'soldier', cls: 'bow',
    hp: 100, atk: 8, range: 95, rate: 1.4, speed: 22, cost: 110, cd: 4,
    main: { t: 'multi', n: 3 }, sub: null,
    tagKo: '세 발씩 쏘는 연노', tagEn: 'Three bolts at a time',
    look: {hair: 'short', eyes: 'normal', hat: 'band', chest: 'a', sleeve: 'A', quiver: true, wpn: {t: 'bow'}}
  },
  {
    id: 'firearrow', ko: '화전병', en: 'Fire Archer', nation: 'any', tier: 'soldier', cls: 'bow',
    hp: 95, atk: 14, range: 110, rate: 1.5, speed: 22, cost: 110, cd: 5,
    main: { t: 'ranged' }, sub: { t: 'burn', dps: 6, s: 4 },
    tagKo: '불화살', tagEn: 'Fire arrows',
    look: {hair: 'short', eyes: 'fierce', hat: 'hood', hoodM: 'A', chest: 'a', sleeve: 'A', quiver: true, wpn: {t: 'bow'}}
  },
  {
    id: 'lightcav', ko: '경기병', en: 'Light Horse', nation: 'any', tier: 'soldier', cls: 'cav',
    hp: 150, atk: 18, range: 20, rate: 0.9, speed: 62, cost: 85, cd: 4,
    main: { t: 'melee' }, sub: null,
    tagKo: '가장 빠른 말', tagEn: 'The fastest horse',
    look: {horse: '#B07A45', mane: '#3A2416', hair: 'short', eyes: 'normal', hat: 'band', chest: 'A', plate: 'leather', sleeve: 'a', wpn: {t: 'saber'}}
  },
  {
    id: 'horsearcher', ko: '궁기병', en: 'Horse Archer', nation: 'any', tier: 'soldier', cls: 'cav',
    hp: 180, atk: 18, range: 85, rate: 1.3, speed: 40, cost: 120, cd: 6,
    main: { t: 'ranged' }, sub: null,
    tagKo: '말 위에서 쏘기', tagEn: 'Shoots from the saddle',
    look: {horse: '#6A4E3C', mane: '#2E2220', hair: 'short', eyes: 'normal', hat: 'hood', hoodM: 'A', chest: 'a', sleeve: 'A', quiver: true, wpn: {t: 'bow'}}
  },
  {
    id: 'ironcav', ko: '철기병', en: 'Iron Cavalry', nation: 'any', tier: 'soldier', cls: 'cav',
    hp: 420, atk: 30, range: 20, rate: 1.3, speed: 34, cost: 200, cd: 8,
    main: { t: 'melee' }, sub: { t: 'stun', s: 0.5 },
    tagKo: '쇠 갑옷 말 돌격', tagEn: 'Armoured horse charge',
    look: {horse: '#45404A', mane: '#1E1A1C', hair: 'short', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'a', crest: 'tassel', plumeM: 'A', chest: 'A', plate: 'steel', pauldron: 'steel', tasset: 'steel', sleeve: 'a', wpn: {t: 'polearm', kind: 'halberd'}, tassel: 'A'}
  },
  {
    id: 'drummer', ko: '고수', en: 'Drummer', nation: 'any', tier: 'soldier', cls: 'strat',
    hp: 150, atk: 8, range: 20, rate: 1.2, speed: 22, cost: 75, cd: 5,
    main: { t: 'melee' }, sub: { t: 'buff', r: 60, atk: 0.15 },
    tagKo: '북소리로 공격 올리기', tagEn: 'Drums raise attack',
    look: {hair: 'short', eyes: 'normal', hat: 'band', chest: 'A', sleeve: 'a', wpn: {t: 'mace'}}
  },
  {
    id: 'medic', ko: '의원', en: 'Medic', nation: 'any', tier: 'soldier', cls: 'strat',
    hp: 130, atk: 8, range: 70, rate: 1.5, speed: 22, cost: 100, cd: 5,
    main: { t: 'ranged' }, sub: { t: 'heal', r: 60, hp: 20, every: 3 },
    tagKo: '다친 병사 치료', tagEn: 'Heals the wounded',
    look: {hair: 'short', eyes: 'calm', hat: 'scholar', hatT: 'A', chest: 'A', robe: 'L', long: true, sleeve: 'white', wpn: {t: 'fan'}}
  },
  {
    id: 'taoist', ko: '도사', en: 'Taoist', nation: 'any', tier: 'soldier', cls: 'strat',
    hp: 140, atk: 12, range: 105, rate: 1.6, speed: 20, cost: 90, cd: 5,
    main: { t: 'ranged' }, sub: { t: 'debuff', atk: 0.15, slow: 0.25, s: 3 },
    tagKo: '부적으로 느리게', tagEn: 'Charms slow the foe',
    look: {hair: 'long', eyes: 'calm', hat: 'pin', pinM: 'steel', chest: 'A', robe: 'L', long: true, sleeve: 'white', wpn: {t: 'fan'}}
  },
  {
    id: 'fireman', ko: '화공병', en: 'Fire Crew', nation: 'any', tier: 'soldier', cls: 'strat',
    hp: 145, atk: 16, range: 90, rate: 2, speed: 20, cost: 145, cd: 7,
    main: { t: 'aoe', r: 30 }, sub: { t: 'burn', dps: 6, s: 3 },
    tagKo: '기름 단지 화공', tagEn: 'Oil-pot fire attack',
    look: {hair: 'short', eyes: 'fierce', hat: 'band', chest: 'a', sleeve: 'A', wpn: {t: 'mace'}}
  },
  {
    id: 'shieldman', ko: '방패병', en: 'Shieldman', nation: 'any', tier: 'soldier', cls: 'guard',
    hp: 285, atk: 10, range: 18, rate: 1.2, speed: 20, cost: 95, cd: 3,
    main: { t: 'melee' }, sub: null,
    tagKo: '싸게 버티는 방패', tagEn: 'Cheap shield wall',
    look: {hair: 'short', eyes: 'normal', hat: 'helm', helmM: 'iron', helmT: 'a', chest: 'A', plate: 'leather', sleeve: 'a', wpn: {t: 'sword'}}
  },
  {
    id: 'bigshield', ko: '대방패병', en: 'Tower Shield', nation: 'any', tier: 'soldier', cls: 'guard',
    hp: 455, atk: 12, range: 18, rate: 1.4, speed: 16, cost: 130, cd: 6,
    main: { t: 'melee' }, sub: { t: 'kb', px: 10 },
    tagKo: '큰 방패로 밀어내기', tagEn: 'Pushes back with a big shield',
    look: {hair: 'short', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'a', chest: 'A', plate: 'steel', pauldron: 'steel', sleeve: 'a', wpn: {t: 'sword'}}
  },
  {
    id: 'bodyguard', ko: '호위병', en: 'Bodyguard', nation: 'any', tier: 'soldier', cls: 'guard',
    hp: 260, atk: 22, range: 20, rate: 1, speed: 24, cost: 140, cd: 5,
    main: { t: 'melee' }, sub: { t: 'leech', pct: 0.35 },
    tagKo: '베면서 버티기', tagEn: 'Heals by striking',
    look: {hair: 'short', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'a', crest: 'tassel', plumeM: 'A', chest: 'A', plate: 'steel', sleeve: 'a', wpn: {t: 'sword'}}
  },
  {
    id: 'halberdier', ko: '함진병', en: 'Halberd Guard', nation: 'any', tier: 'soldier', cls: 'guard',
    hp: 300, atk: 26, range: 26, rate: 1.4, speed: 22, cost: 160, cd: 7,
    main: { t: 'melee' }, sub: { t: 'stun', s: 0.4 },
    tagKo: '진을 깨는 극', tagEn: 'Ji that breaks a line',
    look: {hair: 'short', eyes: 'fierce', hat: 'helm', helmM: 'steel', helmT: 'a', chest: 'A', plate: 'steel', pauldron: 'steel', tasset: 'steel', sleeve: 'a', wpn: {t: 'polearm', kind: 'ji'}}
  }
  ];

  /* v1.15.0 병과 계통: five lines of four soldiers. The first of each line is the base; each next one is
     trained with coins once the one before it is held at Lv LINE_NEED. Steps are side-grades, not
     upgrades: each trades something (cost, speed, reach, hp) for its own job. */
  var LINES = {
    inf:   ['spear', 'swordsman', 'pikeman', 'rattan'],
    bow:   ['archer', 'crossbow', 'repeater', 'firearrow'],
    cav:   ['cavalry', 'lightcav', 'horsearcher', 'ironcav'],
    strat: ['drummer', 'medic', 'taoist', 'fireman'],
    guard: ['shieldman', 'bigshield', 'bodyguard', 'halberdier']
  };
  var LINE_IDS = ['inf', 'bow', 'cav', 'strat', 'guard'];
  var TRAIN = [0, 300, 500, 800];        // coins for step 1..4 of a line (the inf/bow/cav bases come free)
  var LINE_BASE_COST = 200;              // strategist and guard bases are trained too
  var LINE_NEED = 3;                     // the step before must be at this level
  function lineOf(id) {
    for (var k in LINES) { var i = LINES[k].indexOf(id); if (i >= 0) return { line: k, step: i }; }
    return null;
  }
  var BY_ID = {};
  for (var i = 0; i < UNITS.length; i++) BY_ID[UNITS[i].id] = UNITS[i];

  /* ---------- HD pixel frames (v1.3.0) ----------
     Each general is painted from shapes (ellipses, polygons, capsules) on a
     96×68 grid: a light from the top left picks one of four shades per
     material (highlights lean warm, shadows lean cool), parts that meet get a
     dark seam, and the whole figure gets a coloured outline. The look of a
     unit (hair, beard, hat, armour, weapon…) is its `look` object above.
     Only the style idea (2.5-head chibi, dark outline, 3–4 step shading) was
     taken from the reference sheet; no character, weapon or logo from any
     other game is traced or copied. */
  var PAINT = (function () {
    var FW = 96, FH = 68, OX = 8, OY = 8;

    /* ---------- colour ---------- */
    function h2r(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
    function r2h(r) { return '#' + r.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase(); }
    function r2hsl(c) {
      var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
      if (d) {
        s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h *= 60;
      }
      return [h, s, l];
    }
    function hsl2r(h, s, l) {
      h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
      var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r, g, b;
      if (h < 60) { r = c; g = x; b = 0; } else if (h < 120) { r = x; g = c; b = 0; } else if (h < 180) { r = 0; g = c; b = x; }
      else if (h < 240) { r = 0; g = x; b = c; } else if (h < 300) { r = x; g = 0; b = c; } else { r = c; g = 0; b = x; }
      return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
    }
    function toward(h, target, amt) { var d = ((target - h + 540) % 360) - 180; return h + Math.max(-amt, Math.min(amt, d)); }
    /* hi, base, shadow, deep, outline — highlights lean warm, shadows lean cool (hue shifting) */
    function ramp(hex) {
      var q = r2hsl(h2r(hex)), h = q[0], s = q[1], l = q[2];
      var grey = s < 0.08;
      function at(dl, dh, ds, tgt) { return r2h(hsl2r(grey ? h : toward(h, tgt, dh), s + ds, l + dl)); }
      return [
        at(Math.min(0.16, (1 - l) * 0.6), 8, -0.02, 55),
        hex,
        at(-0.13, 10, 0.04, 245),
        at(-0.25, 18, 0.06, 250),
        at(-Math.min(0.62, l - 0.07), 24, -0.05, 255)
      ];
    }

    /* ---------- painter ---------- */
    var LX = -0.45, LY = -0.62, LZ = 0.64;
    (function () { var n = Math.sqrt(LX * LX + LY * LY + LZ * LZ); LX /= n; LY /= n; LZ /= n; })();
    function P() {
      this.m = []; this.s = []; this.g = [];
      for (var i = 0; i < FW * FH; i++) { this.m.push(null); this.s.push(0); this.g.push(-1); }
      this.gid = 0;
    }
    function level(nx, ny) {
      var q = nx * nx + ny * ny, nz = Math.sqrt(Math.max(0, 1 - Math.min(1, q)));
      var I = nx * LX + ny * LY + nz * LZ;
      return I > 0.82 ? 0 : I > 0.36 ? 1 : I > -0.05 ? 2 : 3;
    }
    P.prototype.put = function (list, m, o) {
      o = o || {};
      var id = this.gid++, own = {}, k, i, p;
      for (i = 0; i < list.length; i++) {
        p = [list[i][0] + OX, list[i][1] + OY, list[i][2], list[i][3]];
        if (p[0] < 0 || p[0] >= FW || p[1] < 0 || p[1] >= FH) continue;
        k = p[1] * FW + p[0];
        if (o.behind && this.m[k]) continue;
        if (o.clip && !o.clip(p[0], p[1], this.m[k])) continue;
        this.m[k] = m;
        this.s[k] = o.shade != null ? o.shade : level(p[2] * (o.round == null ? 1 : o.round), p[3] * (o.round == null ? 1 : o.round)) + (o.dark || 0);
        if (this.s[k] > 3) this.s[k] = 3;
        if (this.s[k] < 0) this.s[k] = 0;
        this.g[k] = id; own[k] = 1;
      }
      if (o.line !== false) {   // dark seam where this part meets another one
        for (k in own) {
          k = +k;
          var x = k % FW, y = (k - x) / FW, n = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (var j = 0; j < 4; j++) {
            var X = x + n[j][0], Y = y + n[j][1];
            if (X < 0 || Y < 0 || X >= FW || Y >= FH) continue;
            var kk = Y * FW + X;
            if (this.m[kk] && this.g[kk] !== id && this.m[kk] !== m) { this.s[k] = Math.max(this.s[k], o.seam != null ? o.seam : 3); break; }
          }
        }
      }
      return this;
    };
    P.prototype.ell = function (cx, cy, rx, ry, m, o) {
      var L = [];
      for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          var dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
          if (dx * dx + dy * dy <= 1) L.push([x, y, dx, dy]);
        }
      return this.put(L, m, o);
    };
    function inPoly(px, py, pts) {
      var c = false;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) c = !c;
      }
      return c;
    }
    P.prototype.poly = function (pts, m, o) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
      for (i = 0; i < pts.length; i++) { x0 = Math.min(x0, pts[i][0]); x1 = Math.max(x1, pts[i][0]); y0 = Math.min(y0, pts[i][1]); y1 = Math.max(y1, pts[i][1]); }
      var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max(1, (x1 - x0) / 2), hh = Math.max(1, (y1 - y0) / 2), L = [];
      for (var y = Math.floor(y0); y <= Math.ceil(y1); y++)
        for (var x = Math.floor(x0); x <= Math.ceil(x1); x++)
          if (inPoly(x + 0.5, y + 0.5, pts)) L.push([x, y, (x + 0.5 - cx) / hw * 0.85, (y + 0.5 - cy) / hh * 0.85]);
      return this.put(L, m, o);
    };
    /* capsule from (x0,y0) to (x1,y1), radius r; shaded like a cylinder */
    P.prototype.cap = function (x0, y0, x1, y1, r, m, o) {
      var dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1, L = [];
      var len = Math.sqrt(len2), px = -dy / len, py = dx / len;
      for (var y = Math.floor(Math.min(y0, y1) - r - 1); y <= Math.ceil(Math.max(y0, y1) + r + 1); y++)
        for (var x = Math.floor(Math.min(x0, x1) - r - 1); x <= Math.ceil(Math.max(x0, x1) + r + 1); x++) {
          var cx = x + 0.5, cy = y + 0.5, t = ((cx - x0) * dx + (cy - y0) * dy) / len2;
          t = Math.max(0, Math.min(1, t));
          var ex = cx - (x0 + dx * t), ey = cy - (y0 + dy * t), d2 = ex * ex + ey * ey;
          if (d2 <= r * r + 0.01) { var side = (ex * px + ey * py) / Math.max(0.5, r); L.push([x, y, px * side, py * side]); }
        }
      return this.put(L, m, o);
    };
    P.prototype.dot = function (x, y, m, s) {
      x = Math.round(x) + OX; y = Math.round(y) + OY;
      if (x < 0 || y < 0 || x >= FW || y >= FH) return this;
      var k = y * FW + x; this.m[k] = m; this.s[k] = s == null ? 1 : s; this.g[k] = -2; return this;
    };
    P.prototype.row = function (x, y, n, m, s) { for (var i = 0; i < n; i++) this.dot(x + i, y, m, s); return this; };
    P.prototype.has = function (x, y) { x += OX; y += OY; return x >= 0 && y >= 0 && x < FW && y < FH && !!this.m[y * FW + x]; };
    P.prototype.mat = function (x, y) { return this.has(x, y) ? this.m[(y + OY) * FW + x + OX] : null; };
    /* local frame on a pivot turned by angle a: u along, v across */
    function rot(px, py, a) { var c = Math.cos(a), s = Math.sin(a); return function (u, v) { return [px + u * c - v * s, py + u * s + v * c]; }; }
    function rpoly(T, pts) { return pts.map(function (p) { return T(p[0], p[1]); }); }

    /* final colours: ramp per material, plus the outside outline */
    P.prototype.colours = function (pal) {
      var out = [], y, x, k;
      for (y = 0; y < FH; y++) { var row = []; for (x = 0; x < FW; x++) row.push(null); out.push(row); }
      for (k = 0; k < FW * FH; k++) {
        if (!this.m[k]) continue;
        var r = pal[this.m[k]];
        if (!r) throw new Error('no material ' + this.m[k]);
        out[(k - k % FW) / FW][k % FW] = r[this.s[k]];
      }
      for (y = 0; y < FH; y++) for (x = 0; x < FW; x++) {
        if (this.m[y * FW + x]) continue;
        var best = null, bl = 2;
        var nb = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        for (var j = 0; j < 4; j++) {
          var X = x + nb[j][0], Y = y + nb[j][1];
          if (X < 0 || Y < 0 || X >= FW || Y >= FH) continue;
          var mm = this.m[Y * FW + X];
          if (!mm || (pal[mm].noOutline)) continue;
          var c = pal[mm][4], L = r2hsl(h2r(c))[2];
          if (L < bl) { bl = L; best = c; }
        }
        if (best) out[y][x] = best;
      }
      return out;
    };

    var BX = 40;

    var SKIN = {
      fair: ['#FFE6CC', '#F8D0AA', '#EBAE8A', '#CC8A6C', '#6A3A2E'],
      tan: ['#F2C69E', '#E2AA7C', '#C98A62', '#A86C4A', '#5A3424'],
      red: ['#E87458', '#CF5440', '#AE3E32', '#8A2E28', '#40150F'],
      dark: ['#DEA87E', '#C98E62', '#AC7048', '#8A5636', '#46281A']
    };

    function fixed(a) { var r = a.slice(); r.noOutline = false; return r; }
    function palette(look, nat) {
      var p = {
        skin: fixed(SKIN[look.skin || 'fair']),
        hair: ramp(look.hairC || '#3A2C28'),
        A: ramp(nat.A), a: ramp(nat.a), L: ramp(nat.L),
        steel: ramp('#B9C4CF'), iron: ramp('#6F7A86'), gold: ramp('#E2B23C'),
        leather: ramp('#8A5A34'), boot: ramp('#5A3E2C'), wood: ramp('#9C6B3C'),
        white: ramp('#EEE9DD'), cream: ramp('#E8DCC0'), black: ramp('#3C3540'), purple: ramp('#6B4A9A'),
        red: ramp('#C8402E'), jade: ramp('#56B98A'), fur: ramp('#C9A27A'), feather: ramp('#F4F1EA'),
        beard: ramp(look.beardC || look.hairC || '#3A2C28'),
        ink: fixed(['#5A3A30', '#3A2420', '#2A1A18', '#1E1210', '#140C0A']),
        eyeW: fixed(['#FFFFFF', '#FFFFFF', '#E8E4EC', '#C8C0D0', '#3A2420']),
        iris: fixed(['#FFFFFF', look.eyeC || '#4A3426', '#2E2018', '#1C120E', '#140C0A']),
        cheek: fixed(['#F7A7A0', '#F09A90', '#E08880', '#D07870', '#5A3A30']),
        mouth: fixed(['#D06A5E', '#B8504A', '#8A3A36', '#6A2A28', '#3A2420']),
        smear: fixed(['#FFFFFF', '#FFF6D8', '#FFE8A0', '#FFD86A', '#FFFFFF']),
        fire: fixed(['#FFF3B0', '#FFC94A', '#FF8A2A', '#E0502A', '#7A2410']),
        fan: ramp(look.fanC || '#F4F1EA'),
        horse: ramp(look.horse || '#8A5A34'), mane: ramp(look.mane || '#3A2416'), hoof: ramp('#3A3034')
      };
      p.smear.noOutline = true;
      if (look.pal) for (var k in look.pal) p[k] = ramp(look.pal[k]);
      return p;
    }

    /* ---------- body parts ---------- */
    function legs(c, pose, L) {
      var by = pose.bob, f = pose.stepF || 0, b = pose.stepB || 0;
      var pants = L.pants || 'a', boot = L.boot || 'boot';
      c.cap(36 + b, 44 + by, 35 + b, 53, 2.2, pants);                         // back leg
      c.poly([[33 + b, 51], [38 + b, 51], [39 + b, 57], [32 + b, 57]], boot, { dark: 1 });
      c.cap(43 + f, 44 + by, 44 + f, 53, 2.3, pants);                         // front leg
      c.poly([[41 + f, 51], [46 + f, 51], [48 + f, 55], [48 + f, 57], [41 + f, 57]], boot);
      c.row(41 + f, 51, 6, L.bootTop || 'leather', 1).dot(46 + f, 55, boot, 0);
      if (L.greave) { c.poly([[40 + f, 51], [45 + f, 51], [45 + f, 54], [40 + f, 54]], L.greave, { line: false }); }
    }
    function torso(c, pose, L) {
      var by = pose.bob, w = L.wide || 0;
      var lower = L.robe || 'A';
      // skirt / lower robe
      var sk = L.long ? 52 : 46;
      c.poly([[34 - w, 38 + by], [46 + w, 38 + by], [48 + w, sk], [43, sk + 1], [37, sk + 1], [32 - w, sk]], lower);
      if (L.skirtTrim) c.poly([[32 - w, sk - 2], [48 + w, sk - 2], [48 + w, sk], [32 - w, sk]], L.skirtTrim, { line: false, round: 0.4 });
      for (var fx = 36; fx <= 45; fx += 3) c.cap(fx, 42, fx + (fx > 40 ? 1 : -1), sk - 1, 0.4, lower, { shade: 2, line: false });   // folds
      if (L.tasset) {   // armour plates hanging over the skirt
        c.poly([[34 - w, 39 + by], [40, 39 + by], [39, 46 + by], [33 - w, 46 + by]], L.tasset);
        c.poly([[41, 39 + by], [46 + w, 39 + by], [47 + w, 46 + by], [41, 46 + by]], L.tasset);
        c.row(34 - w, 42 + by, 6, L.tasset, 3).row(42, 42 + by, 5 + w, L.tasset, 3);
        c.row(33 - w, 45 + by, 6, L.trim || 'gold', 1).row(42, 45 + by, 6 + w, L.trim || 'gold', 1);
      }
      // chest
      c.poly([[34 - w, 28 + by], [46 + w, 28 + by], [46 + w, 33 + by], [45 + w, 40 + by], [35 - w, 40 + by], [34 - w, 33 + by]], L.chest || 'A');
      if (L.plate) {   // breastplate
        c.poly([[36 - w, 30 + by], [46 + w, 30 + by], [45 + w, 37 + by], [37 - w, 37 + by]], L.plate);
        for (var ry = 32; ry <= 36; ry += 2) { c.row(37 - w, ry + by, 9 + 2 * w, L.plate, 2); for (var rx = 38 + (ry % 4 ? 1 : 0); rx <= 45; rx += 3) c.dot(rx, ry + by - 1, L.plate, 0); }
        c.row(37, 30 + by, 8, L.plate, 0);
        c.row(36 - w, 37 + by, 10 + 2 * w, L.trim || 'gold', 1);
      }

      if (L.collar) c.poly([[37, 28 + by], [44, 28 + by], [42, 32 + by], [40, 33 + by], [38, 31 + by]], L.collar, { round: 0.5 });
      if (L.sash) c.poly([[34 - w, 33 + by], [36 - w, 31 + by], [47 + w, 38 + by], [46 + w, 40 + by]], L.sash, { round: 0.5 });
      // belt
      c.poly([[33 - w, 38 + by], [47 + w, 38 + by], [47 + w, 40 + by], [33 - w, 40 + by]], L.belt || 'leather', { round: 0.3 });
      c.poly([[39, 37 + by], [42, 37 + by], [42, 41 + by], [39, 41 + by]], L.buckle || 'gold', { round: 0.6 });
    }
    function backArm(c, pose, L) {
      var by = pose.bob, sw = pose.swing || 0;
      c.cap(35, 30 + by, 33 - sw, 37 + by, 2.3, L.sleeve || L.chest || 'A', { dark: 1 });
      c.ell(33 - sw, 38 + by, 2, 2, 'skin', { dark: 1, round: 0.5 });
    }
    function frontArm(c, pose, L) {
      var by = pose.bob, hx = pose.hx, hy = pose.hy;
      var ex = 46 + (hx - 50) * 0.4, ey = 34 + by + (hy - 35) * 0.5;
      var sl = L.sleeve || L.chest || 'A';
      c.cap(45, 30 + by, ex, ey, 2.5, sl);
      c.cap(ex, ey, hx - 1.5, hy, 2.2, sl);
      if (L.cuff !== false) c.cap(hx - 2.6, hy, hx - 1.8, hy, 2.3, L.cuff || L.trim || 'gold', { line: false, round: 0.5 });
      if (L.pauldron) {   // layered shoulder guard
        c.poly([[41, 28 + by], [47, 27 + by], [50, 29 + by], [49, 33 + by], [43, 32 + by], [41, 30 + by]], L.pauldron);
        c.row(43, 30 + by, 6, L.pauldron, 3);
        c.row(43, 32 + by, 6, L.trim || 'gold', 1);
      }
    }
    function hand(c, pose) { c.ell(pose.hx, pose.hy, 2.4, 2.3, 'skin', { round: 0.5 }); c.dot(pose.hx - 1, pose.hy - 1, 'skin', 0); }

    function head(c, pose, L) {
      var by = pose.bob, cy = 18 + by;
      // hair behind the head
      if (L.hairBack === 'long') c.poly([[29, cy - 4], [37, cy - 6], [38, cy + 14], [30, cy + 16], [27, cy + 8]], 'hair');
      if (L.hairBack === 'tail') c.poly([[28, cy - 2], [33, cy - 3], [33, cy + 10], [29, cy + 12]], 'hair');
      c.ell(40, cy, 10.5, 10, 'skin', { round: 0.55 });
      // ear
      c.ell(35, cy + 2, 1.8, 2.4, 'skin', { dark: 1 });
      face(c, pose, L);
      hair(c, pose, L);
      if (L.beard) beard(c, pose, L);
      if (L.hat) hats[L.hat](c, pose, L);
    }
    function eye(c, x, y, w, kind) {
      if (kind === 'closed') { c.row(x, y + 3, w, 'ink', 2); return; }
      if (kind === 'patch') {
        c.cap(x - 8, y - 3, x + w + 6, y - 2, 0.5, 'black', { shade: 1, line: false });
        c.ell(x + 1.5, y + 2, 2.8, 2.8, 'black', { round: 0.6 }); c.dot(x, y + 1, 'black', 0); return;
      }
      var calm = kind === 'calm', fierce = kind === 'fierce';
      if (calm) {   // narrow, half-closed
        c.row(x - 1, y + 2, w + 1, 'ink', 1);
        for (var j = 0; j < w; j++) c.dot(x + j, y + 3, 'iris', j === 0 ? 1 : 2);
        return;
      }
      c.row(x - 1, y, w + 1, 'ink', 1);              // upper lash
      if (fierce) c.dot(x + w - 1, y - 1, 'ink', 1);
      for (var i = 0; i < w; i++) {
        c.dot(x + i, y + 1, 'iris', i === 0 ? 0 : 3);  // white catch-light in the corner
        c.dot(x + i, y + 2, 'iris', 2);
        c.dot(x + i, y + 3, 'iris', 1);
      }
      if (w > 2) c.dot(x - 1, y + 1, 'ink', 2);
    }
    function face(c, pose, L) {
      var y = 16 + pose.bob, k = L.eyes || 'normal';
      if (k === 'patch') { eye(c, 41, y, 3, 'patch'); eye(c, 47, y, 2, 'fierce'); }
      else { eye(c, 41, y, 3, k); eye(c, 47, y, 2, k); }
      if (L.brow !== false) {
        var bc = L.browM || 'hair';
        if (k === 'fierce' || k === 'patch') { c.dot(40, y - 3, bc, 3).dot(41, y - 3, bc, 3).dot(42, y - 2, bc, 3).dot(43, y - 2, bc, 3); c.dot(47, y - 2, bc, 3).dot(48, y - 3, bc, 3); }
        else { c.row(41, y - 2, 3, bc, 3); c.row(47, y - 2, 2, bc, 3); }
      }
      if (!L.noCheek) { c.dot(40, y + 5, 'cheek', 1).dot(41, y + 5, 'cheek', 0); c.dot(48, y + 5, 'cheek', 1); }
      c.dot(51, y + 3, 'skin', 2);   // nose tip on the profile
      c.dot(45, y + 6, 'mouth', 2).dot(46, y + 6, 'mouth', 1);
      if (L.grin) c.row(44, y + 6, 4, 'mouth', 3).row(45, y + 7, 2, 'mouth', 1);
    }
    function hair(c, pose, L) {
      var by = pose.bob, cy = 18 + by, st = L.hair || 'short';
      if (st === 'none') return;
      var hr = { round: 0.9 };
      if (st === 'long') c.poly([[29, cy + 1], [35, cy + 2], [36, cy + 13], [33, cy + 17], [28, cy + 13], [27, cy + 6]], 'hair', hr);
      if (st === 'tail') c.poly([[29, cy], [33, cy + 1], [31, cy + 11], [25, cy + 16], [26, cy + 6]], 'hair', hr);
      // main mass: rounded crown, falls to the nape at the back
      c.poly([[29, cy + 4], [28, cy - 4], [31, cy - 9], [36, cy - 12], [43, cy - 12], [48, cy - 10], [51, cy - 7], [52, cy - 4], [36, cy - 5], [35, cy + 2], [33, cy + 7], [30, cy + 7]], 'hair', hr);
      // locks pointing back give the hair a direction
      c.poly([[30, cy - 8], [25, cy - 7], [29, cy - 4]], 'hair', hr);
      c.poly([[29, cy - 2], [25, cy + 1], [29, cy + 3]], 'hair', hr);
      // bangs: separate points over the forehead, skin shows between them
      c.poly([[36, cy - 6], [41, cy - 6], [38, cy - 1]], 'hair', { round: 0.6 });
      c.poly([[40, cy - 6], [46, cy - 6], [43, cy - 2]], 'hair', { round: 0.6 });
      c.poly([[45, cy - 6], [51, cy - 6], [49, cy - 3]], 'hair', { round: 0.6 });
      c.poly([[50, cy - 6], [53, cy - 5], [53, cy - 1]], 'hair', { round: 0.6 });
      // thin side lock in front of the ear
      // shine: a short bright arc across the crown
      c.row(35, cy - 10, 5, 'hair', 0).row(33, cy - 9, 2, 'hair', 0).row(40, cy - 11, 3, 'hair', 0);
      if (st === 'spiky') {
        c.poly([[31, cy - 8], [25, cy - 14], [36, cy - 11]], 'hair');
        c.poly([[36, cy - 11], [36, cy - 18], [42, cy - 12]], 'hair');
        c.poly([[43, cy - 12], [50, cy - 16], [49, cy - 9]], 'hair');
        c.poly([[50, cy - 8], [57, cy - 9], [52, cy - 4]], 'hair');
        c.poly([[28, cy - 3], [22, cy - 4], [28, cy + 3]], 'hair');
      }
      if (st === 'bun') { c.ell(37, cy - 12, 3.4, 3, 'hair'); c.row(35, cy - 10, 5, L.tie || 'A', 1); }
      if (st === 'topknot') { c.ell(36, cy - 14, 3, 3, 'hair'); c.poly([[34, cy - 12], [39, cy - 12], [38, cy - 10], [35, cy - 10]], L.tie || 'gold'); }
    }
    function beard(c, pose, L) {
      var by = pose.bob, y = 23 + by, t = L.beard;
      if (t === 'long') {
        c.poly([[40, y], [50, y - 1], [49, y + 4], [47, y + 12], [44, y + 18], [42, y + 13], [40, y + 5]], 'beard');
        c.cap(44, y + 4, 44, y + 14, 0.4, 'beard', { shade: 0, line: false });
        c.dot(45, y + 1, 'mouth', 2).dot(46, y + 1, 'mouth', 2);
        c.poly([[43, y - 1], [50, y - 2], [51, y], [44, y + 1]], 'beard', { line: false });
      } else if (t === 'bristle') {
        c.poly([[36, y - 3], [51, y - 2], [53, y + 2], [50, y + 5], [47, y + 8], [43, y + 8], [39, y + 6], [36, y + 2]], 'beard');
        for (var i = 0; i < 5; i++) c.dot(39 + i * 3, y + 7 + (i % 2), 'beard', 2);
        c.poly([[52, y + 1], [56, y], [53, y + 3]], 'beard');
        c.dot(45, y + 1, 'mouth', 2).dot(46, y + 1, 'mouth', 1).dot(47, y + 1, 'mouth', 2);
      } else if (t === 'short') {
        c.poly([[37, y - 2], [39, y - 2], [41, y + 2], [45, y + 3], [49, y + 1], [50, y + 2], [47, y + 6], [43, y + 6], [39, y + 3]], 'beard');
        c.poly([[43, y - 1], [49, y - 2], [50, y], [47, y], [44, y + 1]], 'beard');
      } else if (t === 'goatee') {
        c.poly([[43, y + 1], [47, y + 1], [46, y + 6], [44, y + 6]], 'beard');
        c.row(44, y - 1, 5, 'beard', 2);
      } else if (t === 'mustache') {
        c.poly([[42, y - 1], [49, y - 2], [51, y + 1], [47, y], [43, y + 1]], 'beard');
      }
    }

    /* ---------- hats & helmets ---------- */
    var hats = {
      scarf: function (c, pose, L) {   // cloth hood tied at the back (Guan Yu)
        var cy = 18 + pose.bob;
        c.poly([[29, cy], [30, cy - 8], [36, cy - 12], [44, cy - 12], [50, cy - 8], [51, cy - 4], [33, cy - 3], [32, cy + 3]], L.hatM || 'A');
        c.poly([[31, cy - 4], [52, cy - 5], [52, cy - 2], [31, cy - 1]], L.hatT || 'gold', { round: 0.4 });
        c.poly([[29, cy - 2], [24, cy + 6], [26, cy + 8], [31, cy + 1]], L.hatM || 'A', { dark: 1 });
      },
      scholar: function (c, pose, L) {   // tall lacquered cap (strategist)
        var cy = 18 + pose.bob;
        c.poly([[33, cy - 7], [47, cy - 7], [46, cy - 17], [34, cy - 17]], 'black');
        c.poly([[31, cy - 7], [49, cy - 7], [49, cy - 4], [31, cy - 4]], L.hatT || 'black', { round: 0.4 });
        c.row(35, cy - 15, 10, 'black', 0);
        c.poly([[38, cy - 17], [42, cy - 17], [42, cy - 13], [38, cy - 13]], L.gem || 'jade', { round: 0.5 });
      },
      crown: function (c, pose, L) {   // small gold crown on a top knot (lords)
        var cy = 18 + pose.bob;
        c.ell(39, cy - 11, 4, 3, 'hair');
        c.poly([[34, cy - 10], [44, cy - 10], [45, cy - 16], [42, cy - 13], [39, cy - 18], [36, cy - 13], [33, cy - 16]], 'gold');
        c.dot(39, cy - 13, L.gem || 'red', 1).dot(39, cy - 12, L.gem || 'red', 2);
        c.cap(30, cy - 12, 48, cy - 12, 0.6, 'gold', { line: false });
      },
      helm: function (c, pose, L) {   // round helmet with brim and crest
        var cy = 18 + pose.bob, m = L.helmM || 'steel';
        c.poly([[29, cy - 1], [29, cy - 8], [34, cy - 13], [41, cy - 14], [48, cy - 12], [52, cy - 6], [52, cy - 3], [34, cy - 3], [33, cy + 6], [29, cy + 6]], m);
        c.poly([[30, cy - 4], [53, cy - 5], [54, cy - 2], [31, cy - 1]], L.helmT || 'gold', { round: 0.4 });
        if (L.crest === 'plume') c.poly([[37, cy - 13], [33, cy - 20], [27, cy - 22], [31, cy - 17], [27, cy - 15], [34, cy - 12]], L.plumeM || 'red');
        if (L.crest === 'horn') { c.poly([[44, cy - 12], [48, cy - 20], [51, cy - 22], [49, cy - 16], [47, cy - 11]], 'gold'); c.poly([[36, cy - 12], [34, cy - 20], [31, cy - 22], [33, cy - 15]], 'gold', { dark: 1 }); }
        if (L.crest === 'tassel') { c.cap(40, cy - 14, 40, cy - 18, 1, 'gold'); c.poly([[39, cy - 20], [42, cy - 19], [38, cy - 15], [33, cy - 12], [28, cy - 6], [27, cy - 10], [31, cy - 16]], L.plumeM || 'red'); }
        if (L.crest === 'spike') c.poly([[39, cy - 14], [42, cy - 14], [41, cy - 21]], 'gold');
        if (L.crest === 'lion') {   // lion mane helmet
          c.poly([[26, cy - 6], [30, cy - 16], [37, cy - 19], [45, cy - 19], [50, cy - 14], [44, cy - 13], [36, cy - 12], [31, cy - 6], [30, cy + 6], [26, cy + 8], [24, cy + 2]], 'gold');
          c.ell(48, cy - 11, 3, 2.5, m); c.dot(49, cy - 12, 'ink', 1).dot(51, cy - 10, 'ink', 1);
        }
      },
      band: function (c, pose, L) {   // headband with tails
        var cy = 18 + pose.bob, m = L.bandM || 'red';
        c.poly([[30, cy - 6], [51, cy - 7], [52, cy - 4], [31, cy - 3]], m, { round: 0.4 });
        c.poly([[30, cy - 5], [22, cy - 1], [19, cy + 6], [24, cy + 3], [31, cy - 2]], m, { dark: 1 });
        if (L.bandGem) c.dot(49, cy - 5, L.bandGem, 0).dot(49, cy - 4, L.bandGem, 2);
      },
      hood: function (c, pose, L) {   // cloth hood (white robe, archer)
        var cy = 18 + pose.bob, m = L.hoodM || 'white';
        c.poly([[27, cy + 9], [27, cy - 6], [33, cy - 13], [42, cy - 14], [49, cy - 11], [53, cy - 5], [52, cy - 2], [46, cy - 6], [38, cy - 6], [34, cy - 2], [33, cy + 6], [36, cy + 12], [30, cy + 12]], m);
      },
      pin: function (c, pose, L) {   // v1.14.0: hair pinned up in a bun with a hairpin and an ornament (women)
        var cy = 18 + pose.bob, m = L.pinM || 'gold';
        c.ell(35, cy - 11, 5, 4.2, 'hair', { round: 0.9 });
        c.row(32, cy - 13, 4, 'hair', 0);
        c.cap(27, cy - 15, 45, cy - 9, 0.7, m, { line: false });
        c.ell(45, cy - 9, 1.8, 1.8, L.gem || 'jade', { round: 0.6 });
        c.dot(46, cy - 7, L.gem || 'jade', 1).dot(46, cy - 6, m, 0);
      },
      twin: function (c, pose, L) {   // v1.14.0: two buns tied with ribbons (women)
        var cy = 18 + pose.bob, t = L.tie || 'A';
        c.ell(33, cy - 11, 3.6, 3.4, 'hair', { round: 0.9 });
        c.ell(45, cy - 13, 3.6, 3.4, 'hair', { round: 0.9 });
        c.row(31, cy - 9, 5, t, 1).row(43, cy - 11, 5, t, 1);
        c.poly([[30, cy - 9], [26, cy - 4], [28, cy - 3], [32, cy - 8]], t, { dark: 1 });
      },
      feather: function (c, pose, L) {   // pheasant feathers in a headband (Gan Ning)
        var cy = 18 + pose.bob;
        hats.band(c, pose, L);
        c.cap(36, cy - 6, 24, cy - 20, 1.4, 'feather');
        c.cap(39, cy - 6, 31, cy - 22, 1.4, 'gold');
        for (var i = 0; i < 4; i++) c.dot(26 + i * 2, cy - 18 + i * 2 - i, 'ink', 2);
      }
    };

    /* ---------- weapons (drawn in the front hand, angle a) ---------- */
    var weapons = {
      polearm: function (c, x, y, a, L, kind) {
        var T = rot(x, y, a), b = T(-12, 0), t = T(30, 0);
        c.cap(b[0], b[1], t[0], t[1], 1.1, L.shaftM || 'wood');
        var tip = L.tipM || 'steel';
        if (kind === 'spear') {
          c.poly(rpoly(T, [[30, -2.6], [39, 0], [30, 2.6], [28, 0]]), tip);
          c.poly(rpoly(T, [[26, -2], [29, -2], [29, 2], [26, 2]]), 'gold');
          if (L.tassel) c.poly(rpoly(T, [[26, 1], [21, 5], [18, 4], [24, 1]]), L.tassel);
        } else if (kind === 'snake') {
          c.poly(rpoly(T, [[29, -2], [32, 1], [35, -2], [38, 1], [42, 0], [37, 3], [34, 1], [31, 3], [28, 2]]), tip);
          c.poly(rpoly(T, [[26, -2], [29, -2], [29, 2], [26, 2]]), 'gold');
        } else if (kind === 'guandao') {
          c.poly(rpoly(T, [[22, -1], [38, -2], [42, 1], [37, 6], [28, 8], [24, 4]]), tip);
          c.poly(rpoly(T, [[23, 2], [33, 3], [30, 5]]), 'gold', { line: false });
          c.poly(rpoly(T, [[20, -2], [24, -2], [24, 2], [20, 2]]), 'gold');
          c.poly(rpoly(T, [[39, 0], [43, -3], [41, 1]]), tip);
        } else if (kind === 'halberd') {   // 월아극: spear point with a crescent blade
          c.poly(rpoly(T, [[30, -2], [39, 0], [30, 2]]), tip);
          c.poly(rpoly(T, [[24, 1], [26, 1], [31, 6], [29, 9], [25, 9], [27, 6]]), tip);
          c.poly(rpoly(T, [[22, -2], [25, -2], [25, 2], [22, 2]]), 'gold');
        } else if (kind === 'ji') {
          c.poly(rpoly(T, [[26, -1], [34, 0], [26, 1]]), tip);
          c.poly(rpoly(T, [[21, 1], [24, 1], [27, 7], [22, 6]]), tip);
        }
      },
      sword: function (c, x, y, a, L) {
        var T = rot(x, y, a);
        c.poly(rpoly(T, [[2, -1.6], [21, -1.2], [24, 0], [21, 1.2], [2, 1.6]]), L.bladeM || 'steel');
        c.poly(rpoly(T, [[0, -3.5], [2, -3.5], [2, 3.5], [0, 3.5]]), 'gold');
        var p = T(-3, 0); c.cap(x, y, p[0], p[1], 1, L.hiltM || 'red');
        if (L.swordTassel) c.poly(rpoly(T, [[-3, 0], [-6, 4], [-8, 3], [-4, 0]]), L.swordTassel);
      },
      saber: function (c, x, y, a, L) {   // broad curved blade
        var T = rot(x, y, a);
        c.poly(rpoly(T, [[2, -1.5], [16, -2.5], [24, -4], [26, -2], [22, 2.6], [12, 3], [2, 2]]), L.bladeM || 'steel');
        c.poly(rpoly(T, [[0, -3.5], [2, -3.5], [2, 3.5], [0, 3.5]]), 'gold');
        var p = T(-4, 0); c.cap(x, y, p[0], p[1], 1.1, 'leather');
      },
      fan: function (c, x, y, a, L) {   // feather fan
        var T = rot(x, y, a);
        var p = T(6, 0); c.cap(x, y, p[0], p[1], 1, 'wood');
        c.poly(rpoly(T, [[6, 0], [10, -7], [16, -8], [20, -4], [21, 1], [19, 6], [14, 8], [9, 6]]), 'fan');
        for (var i = 0; i < 4; i++) { var q = T(7, 0), r = T(19 - Math.abs(i - 1.5), -6 + i * 4); c.cap(q[0], q[1], r[0], r[1], 0.4, 'fan', { shade: 3, line: false }); }
        var e = T(20, -1); c.dot(e[0], e[1], 'fan', 0); var e2 = T(17, -6); c.dot(e2[0], e2[1], 'fan', 0);
      },
      bow: function (c, x, y, a, L, drawn) {
        var T = rot(x, y, -Math.PI / 2);
        var pts = [], i;
        for (i = -12; i <= 12; i += 2) pts.push(T(i, (drawn ? 7 : 5) - (i * i) / (drawn ? 22 : 30)));
        for (i = 0; i < pts.length - 1; i++) c.cap(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 1.1, L.bowM || 'wood');
        var top = pts[0], bot = pts[pts.length - 1], sx = drawn ? x - 6 : x - 1;
        c.cap(top[0], top[1], sx, y, 0.3, 'white', { shade: 0, line: false });
        c.cap(sx, y, bot[0], bot[1], 0.3, 'white', { shade: 0, line: false });
        c.poly([[x - 1, y - 2], [x + 2, y - 2], [x + 2, y + 2], [x - 1, y + 2]], 'leather');
        if (drawn) { c.cap(x - 6, y, x + 12, y, 0.5, 'wood', { shade: 1 }); c.poly([[x + 12, y - 2], [x + 16, y], [x + 12, y + 2]], 'steel'); }
      },
      mace: function (c, x, y, a, L) {
        var T = rot(x, y, a), t = T(16, 0), b = T(-4, 0);
        c.cap(b[0], b[1], t[0], t[1], 1.2, 'wood');
        var hd = T(19, 0); c.ell(hd[0], hd[1], 5, 5, L.headM || 'iron');
        for (var i = 0; i < 6; i++) { var k = T(19 + Math.cos(i) * 6, Math.sin(i) * 6); c.dot(k[0], k[1], 'steel', 1); }
      },
      whip: function (c, x, y, a, L) {   // segmented iron whip
        var T = rot(x, y, a), prev = T(-2, 0);
        for (var i = 0; i < 7; i++) { var q = T(2 + i * 3.4, Math.sin(i * 0.9) * 0.8); c.ell(q[0], q[1], 1.9, 1.9, 'iron', { line: false }); c.dot(q[0] - 0.5, q[1] - 1, 'iron', 0); }
        c.cap(x, y, prev[0], prev[1], 1.2, 'leather');
      }
    };

    /* ---------- one frame ---------- */
    function frame(look, nat, pose) {
      var c = new P(), L = look;
      var pal = palette(L, nat);
      var wp = L.wpn;
      if (L.cape) c.poly([[34, 29 + pose.bob], [44, 29 + pose.bob], [36, 53], [24 - (pose.cape || 0), 55], [27, 40]], L.cape, { dark: 1 });
      if (L.quiver) { c.poly([[29, 24 + pose.bob], [33, 23 + pose.bob], [36, 38 + pose.bob], [32, 39 + pose.bob]], 'leather'); for (var i = 0; i < 3; i++) c.poly([[28 + i * 2, 20 + pose.bob], [30 + i * 2, 20 + pose.bob], [30 + i * 2, 24 + pose.bob]], 'feather'); }
      if (wp.twin) weapons[wp.twin](c, 31 - (pose.swing || 0), 38 + pose.bob, pose.backA != null ? pose.backA : -1.9, L, wp.kind);
      if (L.horse) { horseBack(c, pose, L); horseBody(c, pose, L); }
      backArm(c, pose, L);
      if (!L.horse) legs(c, pose, L);
      torso(c, pose, L);
      if (L.horse) { riderLeg(c, pose, L); horseFront(c, pose, L); }
      head(c, pose, L);
      if (pose.smear) pose.smear(c);
      var drawn = pose.attack && wp.t === 'bow';
      if (wp.t === 'bow') weapons.bow(c, pose.hx, pose.hy, 0, L, drawn);
      else weapons[wp.t](c, pose.hx, pose.hy, pose.a, L, wp.kind);
      frontArm(c, pose, L);
      hand(c, pose);
      if (L.bells) { c.ell(36, 42 + pose.bob, 1.6, 1.6, 'gold'); c.ell(46, 42 + pose.bob, 1.6, 1.6, 'gold'); }
      return c.colours(pal);
    }

    /* a chibi horse for the cavalry class: the rider sits on it, one leg showing */
    function horseBack(c, pose, L) {
      var by = pose.bob, g = pose.gait || 0, h = pose.rear || 0;
      c.poly([[25, 43 + by], [21, 46 + by], [18 - g, 54], [22 - g, 55], [24, 50 + by], [27, 46 + by]], 'mane');   // tail
      c.cap(30 + g, 50 + by, 29 + g, 56, 1.7, 'horse', { dark: 1 });   // far legs
      c.cap(47 - g, 50 + by - h, 49 - g + h, 56 - h, 1.7, 'horse', { dark: 1 });
      c.row(27 + g, 56, 4, 'hoof', 2).row(46 - g + h, 56 - h, 4, 'hoof', 2);
    }
    function horseBody(c, pose, L) {
      var by = pose.bob, h = pose.rear || 0;
      c.ell(39, 48 + by, 14.5, 5.8, 'horse', { round: 0.7 });
      c.poly([[46, 47 + by], [52, 38 + by - h], [58, 33 + by - h], [61, 37 + by - h], [55, 44 + by], [51, 50 + by]], 'horse');   // neck
      c.ell(61, 34 + by - h, 4.8, 3.4, 'horse', { round: 0.6 });                          // head
      c.poly([[60, 34 + by - h], [67, 35 + by - h], [67, 38 + by - h], [61, 38 + by - h]], 'horse');   // muzzle
      c.dot(66, 37 + by - h, 'horse', 3).dot(61, 33 + by - h, 'ink', 0).dot(62, 33 + by - h, 'ink', 0);
      c.poly([[58, 30 + by - h], [60, 27 + by - h], [61, 31 + by - h]], 'horse');         // ear
      c.poly([[47, 43 + by], [52, 36 + by - h], [57, 31 + by - h], [59, 32 + by - h], [54, 39 + by - h], [49, 45 + by]], 'mane');   // mane
      c.row(34, 52 + by, 9, 'horse', 2);
      c.poly([[33, 42 + by], [44, 42 + by], [45, 49 + by], [32, 49 + by]], L.saddle || 'A', { round: 0.3 });   // saddle cloth
      c.row(32, 48 + by, 14, L.saddleT || 'gold', 1).row(33, 42 + by, 11, 'leather', 1);
      c.cap(60, 36 + by - h, 46, 41 + by, 0.4, 'leather', { shade: 2, line: false });     // rein
    }
    function horseFront(c, pose, L) {
      var by = pose.bob, g = pose.gait || 0, h = pose.rear || 0;
      c.cap(33 - g, 51 + by, 33 - g, 56, 1.8, 'horse');
      c.cap(50 + g, 50 + by - h, 51 + g + h * 2, 56 - h * 2, 1.8, 'horse');
      c.row(31 - g, 56, 4, 'hoof', 3).row(49 + g + h * 2, 56 - h * 2, 4, 'hoof', 3);
      c.dot(32 - g, 53, 'horse', 0).dot(49 + g + h, 52 - h, 'horse', 0);
    }
    function riderLeg(c, pose, L) {
      var by = pose.bob, pants = L.pants || 'a', boot = L.boot || 'boot';
      c.cap(42, 45 + by, 43, 51 + by, 2.2, pants);
      c.poly([[40, 50 + by], [45, 50 + by], [47, 53 + by], [47, 55 + by], [40, 55 + by]], boot);
      c.row(40, 50 + by, 6, L.bootTop || 'leather', 1).cap(43, 55 + by, 43, 56 + by, 0.5, 'gold', { line: false });
    }

    /* idle / walk / walk2 / attack */
    function poses(look) {
      var w = look.wpn, long = w.t === 'polearm';
      var idleA = long ? -1.42 : w.t === 'fan' ? -1.0 : w.t === 'bow' ? 0 : w.t === 'whip' ? 0.9 : -0.85;
      var hitA = long ? -0.45 : w.t === 'fan' ? -0.2 : w.t === 'whip' ? -0.1 : 0.35;
      var base = { bob: 0, hx: 51, hy: 37, a: idleA };
      function m(o) { var r = {}; for (var k in base) r[k] = base[k]; for (k in o) r[k] = o[k]; return r; }
      return {
        idle: m({}),
        walk: m({ bob: -1, stepF: 1, stepB: -1, swing: 1, hy: 36, cape: 2, gait: 2 }),
        walk2: m({ bob: 0, stepF: -1, stepB: 1, swing: -1, hy: 37, gait: -2 }),
        attack: m({ bob: 0, hx: 53, hy: 33, a: hitA, stepF: 2, stepB: -1, attack: true, backA: -2.4, cape: 3, rear: look.horse ? 2 : 0,
          smear: w.t === 'bow' || w.t === 'fan' ? null : function (c) {
            for (var t = -1.5; t <= hitA - 0.1; t += 0.06) {
              var r = long ? 33 : w.t === 'mace' ? 22 : 24;
              var px = 53 + Math.cos(t) * r, py = 33 + Math.sin(t) * r;
              c.dot(px, py, 'smear', t < -1.0 ? 3 : 2);
              c.dot(px - Math.cos(t), py - Math.sin(t), 'smear', 1);
              c.dot(px - 2 * Math.cos(t), py - 2 * Math.sin(t), 'smear', 0);
            }
          } })
      };
    }

    function build(look, nat) {
      var ps = poses(look), out = {};
      for (var k in ps) out[k] = frame(look, nat, ps[k]);
      return out;
    }

    return { build: build, FW: FW, FH: FH };
  })();
  var FW = PAINT.FW, FH = PAINT.FH;

  /* idle, walk (bob + step), walk2 (other step), attack (swing + smear) */
  function buildFrames(u, nation) {
    var nat = u.nation === 'any' ? (nation || 'shu') : u.nation;
    var f = PAINT.build(u.look, NATIONS[nat]);
    f.w = FW; f.h = FH;
    return f;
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
    VERSION: '1.38.0',
    PALETTE: PALETTE, NATIONS: NATIONS, TIERS: TIERS, CLASSES: CLASSES, COUNTER: COUNTER,
    NATION_BONUS: NATION_BONUS, EFFECT: EFFECT, UNITS: UNITS, BY_ID: BY_ID,
    classMult: classMult, buildFrames: buildFrames, moves: moves, dps: dps,
    FRAME_W: FW, FRAME_H: FH,
    LINES: LINES, LINE_IDS: LINE_IDS, TRAIN: TRAIN, LINE_BASE_COST: LINE_BASE_COST, LINE_NEED: LINE_NEED, lineOf: lineOf
  };
});
