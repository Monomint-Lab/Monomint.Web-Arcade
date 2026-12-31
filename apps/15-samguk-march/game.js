/* MonoMint · NO.15 삼국 대행진 — Game (v1.23.0)
   Screens: start (stage map + weather + 5-slot line-up) → line-up / codex
   (levels) → recruit (장수 모집) → battle (vertical) → result. The battle itself is engine.js (pure, also run by the node balance
   test); this file draws it on one <canvas> and wires the buttons.

   Pixel units come from units.js: each one is a 24×24 grid drawn by hand,
   placed on a 34×28 frame (idle / walk / attack). Everything is drawn with
   image smoothing off at two CSS pixels per art pixel, so a hero is about
   48 px tall at 390 px wide. The lane runs top (enemy castle) to bottom (yours).

   Record: localStorage 'monomint.samguk.v1' (line-up, best stars, mute,
   coins, who you have, levels, shards). Saves from v1.0.0 keep every hero
   that was in their line-up.
   KO/EN: every dynamic string goes through the shared switch. */
(function () {
  'use strict';

  var U = window.SamgukUnits;
  var E = window.SamgukEngine;
  var A = window.SamgukAudio || null;
  if (!U || !E) return;

  var I18N = window.MonoMintI18n || null;
  function t(key, vars) {
    var s;
    if (I18N) s = I18N.t(key, vars);
    else {
      var d = window.MM_I18N && window.MM_I18N.ko;
      s = (d && d[key] != null) ? d[key] : key;
    }
    if (vars) {
      s = String(s).replace(/\{(\w+)\}/g, function (m, k) {
        return (vars[k] === undefined || vars[k] === null) ? m : String(vars[k]);
      });
    }
    return s;
  }
  function lang() { return (I18N && I18N.lang === 'en') ? 'en' : 'ko'; }
  function nm(d) { return lang() === 'en' ? d.en : d.ko; }
  function lbl(o) { return lang() === 'en' ? o.en : o.ko; }

  var $ = function (id) { return document.getElementById(id); };
  var app = $('app');
  /* v1.29.0: many Android phones (battery saver, 'remove animations') ask for reduced motion, and the game went still:
     no walking, no recruit film, faint hits. Now the phone setting alone only stops shakes and flashes (OS_CALM);
     the in-game 움직임 줄이기 switch (rec.calm) makes everything still, as REDUCED did before. */
  var OS_CALM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var REDUCED = false, NOSHAKE = OS_CALM;
  function setCalm(on) { REDUCED = !!on; NOSHAKE = REDUCED || OS_CALM; document.documentElement.classList.toggle('mm-calm', REDUCED); }

  /* ---------- stages (plan: 1 Wei soldiers + Xu Chu, 2 Wu, 3 Wei main army;
     v1.5.0: 4 the snow road at Hefei, 5 the fleet at Red Cliffs). field = the battlefield's effects (engine TERRAIN)
     v1.6.0: stage 2 enemy food 0.95 → 0.85, since single file in the canyon slows a blade-heavy line-up */
  var STAGES = [
    /* v1.28.0 레벨이 필요한 곡선: enemy levels in chapters 1-2 climb faster (lv 2 from stage 4, 3 from 6, 4 from 8, 5 from 11, 6 from 16),
       so the first three stages teach and from then on a levelled side clears and an unlevelled one stalls. */
    /* v1.16.0 역사 지도 캠페인: stages follow the years on the map, 12 to a chapter (100 in the end).
       at = where the stage sits on its chapter map (viewBox 0 0 360 380), year = the year of the battle.
       Chapter 1, 중원에서 장강으로 (200-215). The five older stages are 1 허창, 2 관도, 7 장강 나루, 8 적벽, 12 합비 now
       (a record from before has its stars moved with them: STAR_MOVE) */
    { n: 1, ch: 1, year: 200, at: [177, 92], castle: 'xuchang', field: 'plain', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'xuchu', 'xiahoudun', 'dianwei'], foodMul: 0.8, enemyCastle: 2400, lv: 1, schemes: [] },
    { n: 2, ch: 1, year: 200, at: [119, 50], castle: 'guandu', field: 'night', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'yujin', 'yuejin', 'xuhuang'], foodMul: 0.85, enemyCastle: 2600, lv: 1, schemes: ['discord'] },
    { n: 3, ch: 1, year: 201, at: [156, 181], castle: 'runan', field: 'plain', nation: 'wei', theirs: ['swordsman', 'archer', 'cavalry', 'caohong', 'lidian', 'caoren'], foodMul: 0.8, enemyCastle: 2600, lv: 1, schemes: ['supply'] },
    { n: 4, ch: 1, year: 202, at: [107, 111], castle: 'bowang', field: 'forest', nation: 'wei', theirs: ['spear', 'crossbow', 'cavalry', 'xiahoudun', 'yujin', 'lidian'], foodMul: 0.9, enemyCastle: 3000, lv: 2, schemes: ['feint'] },
    { n: 5, ch: 1, year: 208, at: [53, 155], castle: 'xinye', field: 'night', nation: 'wei', theirs: ['pikeman', 'archer', 'lightcav', 'caoren', 'caohong', 'xuchu'], foodMul: 0.9, enemyCastle: 3000, lv: 2, schemes: ['morale'] },
    { n: 6, ch: 1, year: 208, at: [29, 237], castle: 'changban', field: 'gate', nation: 'wei', theirs: ['lightcav', 'horsearcher', 'cavalry', 'caochun', 'xiahouyuan', 'zhangliao'], foodMul: 0.95, enemyCastle: 3000, lv: 3, schemes: ['feint'] },
    { n: 7, ch: 1, year: 208, at: [248, 292], castle: 'chaisang', field: 'canyon', nation: 'wu', theirs: ['spear', 'archer', 'ganning', 'taishici', 'zhouyu', 'huanggai'], foodMul: 1.1, enemyCastle: 3200, lv: 3, schemes: ['supply'] },
    { n: 8, ch: 1, year: 208, at: [137, 331], castle: 'wulin', field: 'sea', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'caocao', 'xuchu', 'xiahouyuan'], foodMul: 1.0, enemyCastle: 3000, lv: 4, schemes: ['morale'] },
    { n: 9, ch: 1, year: 208, at: [81, 331], castle: 'huarong', field: 'marsh', nation: 'wei', theirs: ['shieldman', 'archer', 'cavalry', 'caocao', 'xuchu', 'zhangliao'], foodMul: 0.9, enemyCastle: 2800, lv: 4, schemes: ['feint'] },
    { n: 10, ch: 1, year: 209, at: [41, 292], castle: 'jiangling', field: 'gate', nation: 'wei', theirs: ['bigshield', 'crossbow', 'cavalry', 'caoren', 'caohong', 'manchong'], foodMul: 0.9, enemyCastle: 3000, lv: 4, schemes: ['supply'] },
    { n: 11, ch: 1, year: 213, at: [330, 253], castle: 'ruxu', field: 'sea', nation: 'wu', theirs: ['rattan', 'crossbow', 'horsearcher', 'sunquan', 'lumeng', 'ganning'], foodMul: 0.9, enemyCastle: 3200, lv: 5, schemes: ['discord'] },
    { n: 12, ch: 1, year: 215, at: [251, 200], castle: 'hefei', field: 'snowfield', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'zhangliao', 'xiahoudun', 'xuhuang'], foodMul: 1.15, enemyCastle: 4000, lv: 5, schemes: ['feint'] },
    /* v1.19.0 Chapter 2, 한중에서 이릉으로 (215-222): Liu Bei takes Hanzhong from Cao Cao, Guan Yu goes north to Fancheng
       and falls at Maicheng, and Liu Bei's march on Wu ends in the fire at Yiling. Its own map (MAP2) of the Han and the
       upper Yangtze. Enemy Lv 4 to 6, one step every four places; look = the foe keep's shape, picked for the place (passes get a gatehouse, Fancheng its moat, Yiling the great wall) */
    { n: 13, ch: 2, year: 215, at: [115, 278], castle: 'wakou', field: 'canyon', nation: 'wei', theirs: ['spear', 'archer', 'lightcav', 'caohong', 'xuhuang', 'zhanghe'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['feint'], look: 2 },
    { n: 14, ch: 2, year: 217, at: [88, 117], castle: 'yangping', field: 'gate', nation: 'wei', theirs: ['bigshield', 'crossbow', 'cavalry', 'xiahouba', 'zhanghe', 'xiahouyuan'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['supply'], look: 5 },
    { n: 15, ch: 2, year: 218, at: [64, 66], castle: 'xiabian', field: 'snowfield', nation: 'wei', theirs: ['pikeman', 'horsearcher', 'ironcav', 'caoxiu', 'xuhuang', 'caohong'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['discord'], look: 1 },
    { n: 16, ch: 2, year: 218, at: [26, 107], castle: 'tiandang', field: 'canyon', nation: 'wei', theirs: ['spear', 'firearrow', 'lightcav', 'xiahouba', 'xuhuang', 'zhanghe'], foodMul: 0.95, enemyCastle: 3600, lv: 6, schemes: ['supply'], look: 2 },
    { n: 17, ch: 2, year: 219, at: [58, 176], castle: 'dingjun', field: 'canyon', nation: 'wei', theirs: ['shieldman', 'crossbow', 'cavalry', 'zhanghe', 'xuhuang', 'xiahouyuan'], foodMul: 1.0, enemyCastle: 3800, lv: 6, schemes: ['feint'], look: 4 },
    { n: 18, ch: 2, year: 219, at: [124, 172], castle: 'hanshui', field: 'night', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'xuchu', 'zhanghe', 'caocao'], foodMul: 1.0, enemyCastle: 3800, lv: 6, schemes: ['morale'], look: 6 },
    { n: 19, ch: 2, year: 219, at: [151, 89], castle: 'xiegu', field: 'plain', nation: 'wei', theirs: ['halberdier', 'crossbow', 'ironcav', 'caozhang', 'xuchu', 'caocao'], foodMul: 0.95, enemyCastle: 4000, lv: 6, schemes: ['discord'], look: 5 },
    { n: 20, ch: 2, year: 219, at: [243, 167], castle: 'shangyong', field: 'gate', nation: 'wei', theirs: ['swordsman', 'crossbow', 'lightcav', 'wenpin', 'manchong', 'caoxiu'], foodMul: 0.9, enemyCastle: 3800, lv: 6, schemes: ['supply'], look: 3 },
    { n: 21, ch: 2, year: 219, at: [306, 173], castle: 'fancheng', field: 'sea', nation: 'wei', theirs: ['bigshield', 'crossbow', 'cavalry', 'pangde', 'yujin', 'caoren'], foodMul: 0.95, enemyCastle: 4200, lv: 6, schemes: ['morale'], look: 7 },
    { n: 22, ch: 2, year: 219, at: [328, 264], castle: 'maicheng', field: 'snowfield', nation: 'wu', theirs: ['rattan', 'archer', 'lightcav', 'panzhang', 'zhuran', 'lumeng'], foodMul: 0.95, enemyCastle: 4200, lv: 6, schemes: ['discord'], look: 3 },
    { n: 23, ch: 2, year: 222, at: [262, 300], castle: 'xiaoting', field: 'marsh', nation: 'wu', theirs: ['shieldman', 'crossbow', 'horsearcher', 'sunhuan', 'handang', 'zhoutai'], foodMul: 0.9, enemyCastle: 4000, lv: 6, schemes: ['feint'], look: 4 },
    { n: 24, ch: 2, year: 222, at: [259, 241], castle: 'yiling', field: 'forest', nation: 'wu', theirs: ['rattan', 'firearrow', 'fireman', 'xusheng', 'zhuran', 'luxun'], foodMul: 1.1, enemyCastle: 4800, lv: 6, schemes: ['supply'], look: 9 },
    { n: 25, ch: 3, year: 228, at: [79, 193], castle: 'qishan', field: 'canyon', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'xiahouba', 'wenpin', 'chentai'], foodMul: 0.9, enemyCastle: 4000, lv: 7, schemes: ['feint'], look: 2 },
    { n: 26, ch: 3, year: 228, at: [43, 58], castle: 'nanan', field: 'snowfield', nation: 'wei', theirs: ['shieldman', 'crossbow', 'lightcav', 'chentai', 'wangyi', 'xiahouba'], foodMul: 0.9, enemyCastle: 4000, lv: 7, schemes: ['supply'], look: 3 },
    { n: 27, ch: 3, year: 228, at: [104, 77], castle: 'tianshui', field: 'gate', nation: 'wei', theirs: ['halberdier', 'archer', 'horsearcher', 'wangyi', 'chentai', 'wenpin'], foodMul: 0.85, enemyCastle: 4000, lv: 7, schemes: ['discord'], look: 5 },
    { n: 28, ch: 3, year: 228, at: [155, 52], castle: 'jieting', field: 'canyon', nation: 'wei', theirs: ['spear', 'crossbow', 'ironcav', 'xiahouba', 'wenpin', 'zhanghe'], foodMul: 1.0, enemyCastle: 4200, lv: 7, schemes: ['feint'], look: 1 },
    { n: 29, ch: 3, year: 228, at: [212, 70], castle: 'lieliu', field: 'marsh', nation: 'wei', theirs: ['bigshield', 'archer', 'cavalry', 'wangyi', 'xiahouba', 'zhanghe'], foodMul: 0.9, enemyCastle: 4200, lv: 8, schemes: ['morale'], look: 3 },
    { n: 30, ch: 3, year: 228, at: [333, 173], castle: 'chencang', field: 'snowfield', nation: 'wei', theirs: ['bigshield', 'crossbow', 'firearrow', 'haozhao', 'wangyi', 'chentai'], foodMul: 0.9, enemyCastle: 4400, lv: 8, schemes: ['supply'], look: 6 },
    { n: 31, ch: 3, year: 229, at: [158, 243], castle: 'wudu', field: 'canyon', nation: 'wei', theirs: ['shieldman', 'archer', 'lightcav', 'chentai', 'wenpin', 'xiahouba'], foodMul: 0.85, enemyCastle: 4400, lv: 8, schemes: ['discord'], look: 4 },
    { n: 32, ch: 3, year: 229, at: [27, 310], castle: 'yinping', field: 'snowfield', nation: 'wei', theirs: ['pikeman', 'horsearcher', 'ironcav', 'wangyi', 'chentai', 'haozhao'], foodMul: 1.05, enemyCastle: 4400, lv: 8, schemes: ['feint'], look: 2 },
    { n: 33, ch: 3, year: 231, at: [172, 119], castle: 'shanggui', field: 'plain', nation: 'wei', theirs: ['spear', 'crossbow', 'cavalry', 'zhanghe', 'xiahouba', 'simayi'], foodMul: 1.05, enemyCastle: 4600, lv: 9, schemes: ['morale'], look: 8 },
    { n: 34, ch: 3, year: 231, at: [53, 143], castle: 'mumen', field: 'forest', nation: 'wei', theirs: ['halberdier', 'archer', 'ironcav', 'zhanghe', 'chentai', 'wangyi'], foodMul: 1.0, enemyCastle: 4600, lv: 9, schemes: ['feint'], look: 4 },
    { n: 35, ch: 3, year: 234, at: [280, 191], castle: 'shangfang', field: 'night', nation: 'wei', theirs: ['bigshield', 'firearrow', 'ironcav', 'simayi', 'xiahouba', 'wangyi'], foodMul: 1.05, enemyCastle: 4800, lv: 9, schemes: ['supply'], look: 7 },
    { n: 36, ch: 3, year: 234, at: [294, 131], castle: 'weishui', field: 'sea', nation: 'wei', theirs: ['halberdier', 'repeater', 'ironcav', 'simayi', 'xiahouba', 'chentai'], foodMul: 1.05, enemyCastle: 5000, lv: 9, schemes: ['discord'], look: 10 },
    { n: 37, ch: 4, year: 240, at: [115, 143], castle: 'longxi', field: 'plain', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'chentai', 'wangyi', 'xiahouba'], foodMul: 0.86, enemyCastle: 4400, lv: 9, schemes: ['feint'], look: 3 },
    { n: 38, ch: 4, year: 244, at: [295, 221], castle: 'xingshi', field: 'canyon', nation: 'wei', theirs: ['shieldman', 'crossbow', 'lightcav', 'caohong', 'xiahouba', 'wenpin'], foodMul: 0.8, enemyCastle: 4400, lv: 9, schemes: ['supply'], look: 2 },
    { n: 39, ch: 4, year: 247, at: [33, 82], castle: 'taohe', field: 'snowfield', nation: 'wei', theirs: ['halberdier', 'horsearcher', 'cavalry', 'xiahouba', 'chentai', 'wenpin'], foodMul: 0.81, enemyCastle: 4200, lv: 9, schemes: ['discord'], look: 4 },
    { n: 40, ch: 4, year: 249, at: [75, 182], castle: 'qushan', field: 'snowfield', nation: 'wei', theirs: ['bigshield', 'archer', 'ironcav', 'chentai', 'wangyi', 'manchong'], foodMul: 0.85, enemyCastle: 4600, lv: 9, schemes: ['morale'], look: 6 },
    { n: 41, ch: 4, year: 254, at: [90, 34], castle: 'didao', field: 'gate', nation: 'wei', theirs: ['spear', 'crossbow', 'lightcav', 'lidian', 'wenpin', 'wangyi'], foodMul: 0.96, enemyCastle: 4600, lv: 10, schemes: ['supply'], look: 5 },
    { n: 42, ch: 4, year: 254, at: [139, 63], castle: 'xiangwu', field: 'night', nation: 'wei', theirs: ['pikeman', 'archer', 'cavalry', 'yuejin', 'chentai', 'lidian'], foodMul: 0.9, enemyCastle: 4600, lv: 10, schemes: ['feint'], look: 4 },
    { n: 43, ch: 4, year: 255, at: [35, 26], castle: 'taoxi', field: 'sea', nation: 'wei', theirs: ['halberdier', 'crossbow', 'horsearcher', 'wangyi', 'manchong', 'caohong'], foodMul: 0.9, enemyCastle: 4600, lv: 10, schemes: ['discord'], look: 3 },
    { n: 44, ch: 4, year: 256, at: [190, 87], castle: 'duangu', field: 'forest', nation: 'wei', theirs: ['bigshield', 'firearrow', 'ironcav', 'chentai', 'jiaxu', 'wangyi'], foodMul: 1.0, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 1 },
    { n: 45, ch: 4, year: 257, at: [315, 111], castle: 'changcheng', field: 'night', nation: 'wei', theirs: ['shieldman', 'repeater', 'cavalry', 'chentai', 'caoren', 'wangyi'], foodMul: 0.95, enemyCastle: 4800, lv: 10, schemes: ['supply'], look: 7 },
    { n: 46, ch: 4, year: 262, at: [40, 138], castle: 'houhe', field: 'marsh', nation: 'wei', theirs: ['spear', 'firearrow', 'ironcav', 'xuhuang', 'chentai', 'wangyi'], foodMul: 1.12, enemyCastle: 4800, lv: 10, schemes: ['morale'], look: 8 },
    { n: 47, ch: 4, year: 263, at: [191, 240], castle: 'jiange', field: 'gate', nation: 'wei', theirs: ['bigshield', 'repeater', 'ironcav', 'xuhuang', 'caoren', 'jiaxu'], foodMul: 0.93, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 9 },
    { n: 48, ch: 4, year: 263, at: [69, 328], castle: 'mianzhu', field: 'night', nation: 'wei', theirs: ['halberdier', 'firearrow', 'ironcav', 'xuhuang', 'chentai', 'wangyi'], foodMul: 1.1, enemyCastle: 5000, lv: 10, schemes: ['feint'], look: 10 },
    { n: 49, ch: 5, year: 264, at: [27, 175], castle: 'yongan', field: 'gate', nation: 'wu', theirs: ['spear', 'archer', 'lightcav', 'dingfeng', 'zhuran', 'sunhuan'], foodMul: 0.9, enemyCastle: 4400, lv: 10, schemes: ['supply'], look: 3 },
    { n: 50, ch: 5, year: 272, at: [93, 155], castle: 'xilingwei', field: 'forest', nation: 'wu', theirs: ['shieldman', 'crossbow', 'horsearcher', 'luxun', 'dingfeng', 'zhuhuan'], foodMul: 0.92, enemyCastle: 4600, lv: 10, schemes: ['feint'], look: 2 },
    { n: 51, ch: 5, year: 272, at: [141, 244], castle: 'dadi', field: 'marsh', nation: 'wu', theirs: ['rattan', 'archer', 'cavalry', 'luxun', 'xusheng', 'chenwu'], foodMul: 0.85, enemyCastle: 4600, lv: 10, schemes: ['discord'], look: 7 },
    { n: 52, ch: 5, year: 280, at: [47, 122], castle: 'danyang', field: 'snowfield', nation: 'wu', theirs: ['halberdier', 'crossbow', 'lightcav', 'zhoutai', 'jiangqin', 'sunshao'], foodMul: 0.83, enemyCastle: 4600, lv: 10, schemes: ['morale'], look: 4 },
    { n: 53, ch: 5, year: 280, at: [26, 231], castle: 'tiesuo', field: 'night', nation: 'wu', theirs: ['rattan', 'firearrow', 'fireman', 'lingtong', 'dongxi', 'zhuzhi'], foodMul: 0.92, enemyCastle: 4400, lv: 10, schemes: ['supply'], look: 1 },
    { n: 54, ch: 5, year: 280, at: [82, 234], castle: 'xiling', field: 'canyon', nation: 'wu', theirs: ['bigshield', 'crossbow', 'ironcav', 'zhoutai', 'xusheng', 'panzhang'], foodMul: 0.82, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 6 },
    { n: 55, ch: 5, year: 280, at: [138, 188], castle: 'jingmen', field: 'gate', nation: 'wu', theirs: ['spear', 'repeater', 'cavalry', 'chengpu', 'handang', 'lingtong'], foodMul: 0.96, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 5 },
    { n: 56, ch: 5, year: 280, at: [103, 286], castle: 'lexiang', field: 'night', nation: 'wu', theirs: ['pikeman', 'firearrow', 'horsearcher', 'ganning', 'zhuhuan', 'jiangqin'], foodMul: 1, enemyCastle: 4800, lv: 10, schemes: ['morale'], look: 8 },
    { n: 57, ch: 5, year: 280, at: [197, 243], castle: 'xiakou', field: 'sea', nation: 'wu', theirs: ['rattan', 'repeater', 'lightcav', 'taishici', 'zhoutai', 'dongxi'], foodMul: 0.99, enemyCastle: 4800, lv: 10, schemes: ['supply'], look: 3 },
    { n: 58, ch: 5, year: 280, at: [199, 183], castle: 'wuchang', field: 'snowfield', nation: 'wu', theirs: ['halberdier', 'firearrow', 'ironcav', 'lumeng', 'chengpu', 'xusheng'], foodMul: 1.05, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 9 },
    { n: 59, ch: 5, year: 280, at: [277, 148], castle: 'banqiao', field: 'plain', nation: 'wu', theirs: ['bigshield', 'repeater', 'ironcav', 'zhangzhao', 'huanggai', 'zhoutai'], foodMul: 1.05, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 6 },
    { n: 60, ch: 5, year: 280, at: [333, 143], castle: 'shitou', field: 'sea', nation: 'wu', theirs: ['rattan', 'firearrow', 'ironcav', 'sunquan', 'lumeng', 'ganning'], foodMul: 1.05, enemyCastle: 5000, lv: 10, schemes: ['morale'], look: 10 }
  ];
  /* v1.16.0: where the stars of the five older stages went (old number -> new number); a record with mapV 1 is already moved */
  var STAR_MOVE = { 1: 1, 2: 7, 3: 2, 4: 12, 5: 8 };
  var CHAPTERS = [{ n: 1, from: 200, to: 215, first: 1, last: 12 }, { n: 2, from: 215, to: 222, first: 13, last: 24 }, { n: 3, from: 228, to: 234, first: 25, last: 36 }, { n: 4, from: 240, to: 263, first: 37, last: 48 }, { n: 5, from: 264, to: 280, first: 49, last: 60 }];
  /* v1.18.0 세력 사건: after chapter 1 (합비, stage 12) is won, the 세력 사건 tab opens with two routes of seven
     battles each, told from Wei's or Wu's side (설계서 §9). They sit on the same chapter-1 map, are not counted in the
     100-stage campaign, and keep their stars under 501-507 (Wei) and 601-607 (Wu) so the campaign can grow to 100
     without touching them. The chosen side's colour dresses my castle and soldiers (cfg.myNation); the line-up is
     still the player's own. All foes are Shu, Wei or Wu armies already in the game (원소·오환 need new armies,
     so 관도·업성·백랑산 wait for those). Winning the last battle of a route the first time gives one ticket. */
  /* v1.36.0 위·오 이야기 60판씩 (대표님 12-31 "위나라 오나라 스토리도 짜 기왕 발매할거면 60판으로"). Each road has five
     chapters of twelve, like 촉. A place's difficulty (soldier kinds, enemy level, castle, food, schemes) follows the 촉
     battle with the same number, so the three roads climb the same way; the three heroes and the place follow history. */
  var EV_STAGES = [
    { n: 501, ev: 'wei', ch: 1, i: 1, year: 200, at: [225, 51], castle: 'xuzhou', field: 'plain', nation: 'shu', theirs: ['spear', 'archer', 'cavalry', 'guanyu', 'zhangfei', 'liubei'], foodMul: 0.8, enemyCastle: 2400, lv: 1, schemes: [], look: 1 },
    { n: 502, ev: 'wei', ch: 1, i: 2, year: 200, at: [265, 140], castle: 'xiapi', field: 'night', nation: 'shu', theirs: ['spear', 'archer', 'cavalry', 'zhangfei', 'guanping', 'guanyu'], foodMul: 0.85, enemyCastle: 2600, lv: 1, schemes: ['discord'], look: 1 },
    { n: 503, ev: 'wei', ch: 1, i: 3, year: 201, at: [187, 97], castle: 'runan', field: 'plain', nation: 'shu', theirs: ['swordsman', 'archer', 'cavalry', 'zhaoyun', 'zhangfei', 'liubei'], foodMul: 0.8, enemyCastle: 2600, lv: 1, schemes: ['supply'], look: 1 },
    { n: 504, ev: 'wei', ch: 1, i: 4, year: 202, at: [48, 105], castle: 'bowang', field: 'forest', nation: 'shu', theirs: ['spear', 'crossbow', 'cavalry', 'zhaoyun', 'guanyu', 'zhangfei'], foodMul: 0.9, enemyCastle: 3000, lv: 2, schemes: ['feint'], look: 1 },
    { n: 505, ev: 'wei', ch: 1, i: 5, year: 208, at: [108, 103], castle: 'xinye', field: 'night', nation: 'shu', theirs: ['pikeman', 'archer', 'lightcav', 'zhangfei', 'zhaoyun', 'zhugeliang'], foodMul: 0.9, enemyCastle: 3000, lv: 2, schemes: ['morale'], look: 1 },
    { n: 506, ev: 'wei', ch: 1, i: 6, year: 208, at: [113, 186], castle: 'changban', field: 'gate', nation: 'shu', theirs: ['lightcav', 'horsearcher', 'cavalry', 'zhangfei', 'zhaoyun', 'liubei'], foodMul: 0.95, enemyCastle: 3000, lv: 3, schemes: ['feint'], look: 1 },
    { n: 507, ev: 'wei', ch: 1, i: 7, year: 208, at: [128, 241], castle: 'xiakou', field: 'sea', nation: 'shu', theirs: ['spear', 'archer', 'cavalry', 'zhangfei', 'guanyu', 'liubei'], foodMul: 1.1, enemyCastle: 3200, lv: 3, schemes: ['supply'], look: 2 },
    { n: 508, ev: 'wei', ch: 1, i: 8, year: 208, at: [188, 240], castle: 'wulin', field: 'sea', nation: 'wu', theirs: ['spear', 'archer', 'cavalry', 'ganning', 'huanggai', 'zhouyu'], foodMul: 1.0, enemyCastle: 3000, lv: 4, schemes: ['morale'], look: 2 },
    { n: 509, ev: 'wei', ch: 1, i: 9, year: 208, at: [92, 339], castle: 'chibi', field: 'sea', nation: 'wu', theirs: ['shieldman', 'archer', 'cavalry', 'huanggai', 'chengpu', 'zhouyu'], foodMul: 0.9, enemyCastle: 2800, lv: 4, schemes: ['feint'], look: 2 },
    { n: 510, ev: 'wei', ch: 1, i: 10, year: 208, at: [173, 340], castle: 'huarong', field: 'marsh', nation: 'shu', theirs: ['bigshield', 'crossbow', 'cavalry', 'zhaoyun', 'zhangfei', 'guanyu'], foodMul: 0.9, enemyCastle: 3000, lv: 4, schemes: ['supply'], look: 2 },
    { n: 511, ev: 'wei', ch: 1, i: 11, year: 209, at: [24, 320], castle: 'yiling', field: 'canyon', nation: 'wu', theirs: ['rattan', 'crossbow', 'horsearcher', 'lingtong', 'zhouyu', 'ganning'], foodMul: 0.9, enemyCastle: 3200, lv: 5, schemes: ['discord'], look: 2 },
    { n: 512, ev: 'wei', ch: 1, i: 12, year: 209, at: [25, 215], castle: 'jiangling', field: 'gate', nation: 'wu', theirs: ['spear', 'archer', 'cavalry', 'chengpu', 'ganning', 'zhouyu'], foodMul: 1.15, enemyCastle: 4000, lv: 5, schemes: ['feint'], look: 2 },
    { n: 513, ev: 'wei', ch: 2, i: 13, year: 211, at: [176, 138], castle: 'tongguan', field: 'gate', nation: 'shu', theirs: ['spear', 'archer', 'lightcav', 'madai', 'machao', 'pangtong'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['feint'], look: 2 },
    { n: 514, ev: 'wei', ch: 2, i: 14, year: 211, at: [168, 68], castle: 'weinan', field: 'plain', nation: 'shu', theirs: ['bigshield', 'crossbow', 'cavalry', 'madai', 'pangtong', 'machao'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['supply'], look: 5 },
    { n: 515, ev: 'wei', ch: 2, i: 15, year: 213, at: [32, 204], castle: 'jicheng', field: 'snowfield', nation: 'shu', theirs: ['pikeman', 'horsearcher', 'ironcav', 'madai', 'pangtong', 'machao'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['discord'], look: 1 },
    { n: 516, ev: 'wei', ch: 2, i: 16, year: 213, at: [315, 283], castle: 'ruxu', field: 'sea', nation: 'wu', theirs: ['spear', 'firearrow', 'lightcav', 'ganning', 'lumeng', 'sunquan'], foodMul: 0.95, enemyCastle: 3600, lv: 6, schemes: ['supply'], look: 2 },
    { n: 517, ev: 'wei', ch: 2, i: 17, year: 214, at: [214, 280], castle: 'wancheng', field: 'gate', nation: 'wu', theirs: ['shieldman', 'crossbow', 'cavalry', 'ganning', 'sunquan', 'lumeng'], foodMul: 1.0, enemyCastle: 3800, lv: 6, schemes: ['feint'], look: 4 },
    { n: 518, ev: 'wei', ch: 2, i: 18, year: 215, at: [313, 118], castle: 'hefei', field: 'snowfield', nation: 'wu', theirs: ['spear', 'archer', 'cavalry', 'lingtong', 'ganning', 'sunquan'], foodMul: 1.0, enemyCastle: 3800, lv: 6, schemes: ['morale'], look: 6 },
    { n: 519, ev: 'wei', ch: 2, i: 19, year: 215, at: [336, 212], castle: 'xiaoyao', field: 'gate', nation: 'wu', theirs: ['halberdier', 'crossbow', 'ironcav', 'chenwu', 'lingtong', 'sunquan'], foodMul: 0.95, enemyCastle: 4000, lv: 6, schemes: ['discord'], look: 5 },
    { n: 520, ev: 'wei', ch: 2, i: 20, year: 215, at: [129, 286], castle: 'wakou', field: 'canyon', nation: 'shu', theirs: ['swordsman', 'crossbow', 'lightcav', 'zhangyi', 'wuban', 'zhangfei'], foodMul: 0.9, enemyCastle: 3800, lv: 6, schemes: ['supply'], look: 3 },
    { n: 521, ev: 'wei', ch: 2, i: 21, year: 217, at: [262, 151], castle: 'ruxu', field: 'sea', nation: 'wu', theirs: ['bigshield', 'crossbow', 'cavalry', 'zhoutai', 'lumeng', 'sunquan'], foodMul: 0.95, enemyCastle: 4200, lv: 6, schemes: ['morale'], look: 7 },
    { n: 522, ev: 'wei', ch: 2, i: 22, year: 218, at: [77, 70], castle: 'xiabian', field: 'snowfield', nation: 'shu', theirs: ['rattan', 'archer', 'lightcav', 'zhangfei', 'wuban', 'machao'], foodMul: 0.95, enemyCastle: 4200, lv: 6, schemes: ['discord'], look: 3 },
    { n: 523, ev: 'wei', ch: 2, i: 23, year: 218, at: [30, 97], castle: 'tiandang', field: 'canyon', nation: 'shu', theirs: ['shieldman', 'crossbow', 'horsearcher', 'yanyan', 'fazheng', 'huangzhong'], foodMul: 0.9, enemyCastle: 4000, lv: 6, schemes: ['feint'], look: 4 },
    { n: 524, ev: 'wei', ch: 2, i: 24, year: 218, at: [122, 104], castle: 'yangping', field: 'gate', nation: 'shu', theirs: ['rattan', 'firearrow', 'fireman', 'huangzhong', 'zhaoyun', 'liubei'], foodMul: 1.1, enemyCastle: 4800, lv: 6, schemes: ['supply'], look: 9 },
    { n: 525, ev: 'wei', ch: 3, i: 25, year: 219, at: [35, 211], castle: 'dingjun', field: 'canyon', nation: 'shu', theirs: ['spear', 'archer', 'cavalry', 'fazheng', 'yanyan', 'huangzhong'], foodMul: 0.9, enemyCastle: 4000, lv: 7, schemes: ['feint'], look: 2 },
    { n: 526, ev: 'wei', ch: 3, i: 26, year: 219, at: [35, 88], castle: 'hanshui', field: 'night', nation: 'shu', theirs: ['shieldman', 'crossbow', 'lightcav', 'huangzhong', 'zhangyi', 'zhaoyun'], foodMul: 0.9, enemyCastle: 4000, lv: 7, schemes: ['supply'], look: 3 },
    { n: 527, ev: 'wei', ch: 3, i: 27, year: 219, at: [103, 194], castle: 'xiegu', field: 'canyon', nation: 'shu', theirs: ['halberdier', 'archer', 'horsearcher', 'weiyan', 'zhaoyun', 'liubei'], foodMul: 0.85, enemyCastle: 4000, lv: 7, schemes: ['discord'], look: 5 },
    { n: 528, ev: 'wei', ch: 3, i: 28, year: 219, at: [193, 170], castle: 'xiangyang', field: 'gate', nation: 'shu', theirs: ['spear', 'crossbow', 'ironcav', 'liaohua', 'guanping', 'guanyu'], foodMul: 1.0, enemyCastle: 4200, lv: 7, schemes: ['feint'], look: 1 },
    { n: 529, ev: 'wei', ch: 3, i: 29, year: 219, at: [228, 116], castle: 'fancheng', field: 'sea', nation: 'shu', theirs: ['bigshield', 'archer', 'cavalry', 'guanping', 'liaohua', 'guanyu'], foodMul: 0.9, enemyCastle: 4200, lv: 8, schemes: ['morale'], look: 3 },
    { n: 530, ev: 'wei', ch: 3, i: 30, year: 219, at: [154, 274], castle: 'yancheng', field: 'forest', nation: 'shu', theirs: ['bigshield', 'crossbow', 'firearrow', 'liaohua', 'guanyu', 'guanping'], foodMul: 0.9, enemyCastle: 4400, lv: 8, schemes: ['supply'], look: 6 },
    { n: 531, ev: 'wei', ch: 3, i: 31, year: 219, at: [167, 118], castle: 'sizhong', field: 'gate', nation: 'shu', theirs: ['shieldman', 'archer', 'lightcav', 'guanping', 'liaohua', 'guanyu'], foodMul: 0.85, enemyCastle: 4400, lv: 8, schemes: ['discord'], look: 4 },
    { n: 532, ev: 'wei', ch: 3, i: 32, year: 222, at: [298, 175], castle: 'dongkou', field: 'sea', nation: 'wu', theirs: ['pikeman', 'horsearcher', 'ironcav', 'xusheng', 'zhuhuan', 'lumeng'], foodMul: 1.05, enemyCastle: 4400, lv: 8, schemes: ['feint'], look: 2 },
    { n: 533, ev: 'wei', ch: 3, i: 33, year: 222, at: [247, 264], castle: 'ruxu', field: 'sea', nation: 'wu', theirs: ['spear', 'crossbow', 'cavalry', 'zhoutai', 'dongxi', 'zhuhuan'], foodMul: 1.05, enemyCastle: 4600, lv: 9, schemes: ['morale'], look: 8 },
    { n: 534, ev: 'wei', ch: 3, i: 34, year: 223, at: [214, 333], castle: 'jiangling', field: 'snowfield', nation: 'wu', theirs: ['halberdier', 'archer', 'ironcav', 'panzhang', 'xusheng', 'zhuran'], foodMul: 1.0, enemyCastle: 4600, lv: 9, schemes: ['feint'], look: 4 },
    { n: 535, ev: 'wei', ch: 3, i: 35, year: 224, at: [332, 119], castle: 'guangling', field: 'sea', nation: 'wu', theirs: ['bigshield', 'firearrow', 'ironcav', 'sunshao', 'dingfeng', 'xusheng'], foodMul: 1.05, enemyCastle: 4800, lv: 9, schemes: ['supply'], look: 7 },
    { n: 536, ev: 'wei', ch: 3, i: 36, year: 228, at: [310, 272], castle: 'shiting', field: 'forest', nation: 'wu', theirs: ['halberdier', 'repeater', 'ironcav', 'zhoutai', 'zhuhuan', 'luxun'], foodMul: 1.05, enemyCastle: 5000, lv: 9, schemes: ['discord'], look: 10 },
    { n: 537, ev: 'wei', ch: 4, i: 37, year: 228, at: [97, 183], castle: 'nanan', field: 'canyon', nation: 'shu', theirs: ['spear', 'archer', 'cavalry', 'zhaoyun', 'weiyan', 'zhugeliang'], foodMul: 0.86, enemyCastle: 4400, lv: 9, schemes: ['feint'], look: 3 },
    { n: 538, ev: 'wei', ch: 4, i: 38, year: 228, at: [85, 112], castle: 'tianshui', field: 'snowfield', nation: 'shu', theirs: ['shieldman', 'crossbow', 'lightcav', 'jiangwei', 'zhaoyun', 'zhugeliang'], foodMul: 0.8, enemyCastle: 4400, lv: 9, schemes: ['supply'], look: 2 },
    { n: 539, ev: 'wei', ch: 4, i: 39, year: 228, at: [67, 61], castle: 'jieting', field: 'canyon', nation: 'shu', theirs: ['halberdier', 'horsearcher', 'cavalry', 'wangping', 'masu', 'zhugeliang'], foodMul: 0.81, enemyCastle: 4200, lv: 9, schemes: ['discord'], look: 4 },
    { n: 540, ev: 'wei', ch: 4, i: 40, year: 228, at: [137, 131], castle: 'lieliu', field: 'marsh', nation: 'shu', theirs: ['bigshield', 'archer', 'ironcav', 'weiyan', 'wangping', 'zhugeliang'], foodMul: 0.85, enemyCastle: 4600, lv: 9, schemes: ['morale'], look: 6 },
    { n: 541, ev: 'wei', ch: 4, i: 41, year: 228, at: [152, 200], castle: 'chencang', field: 'snowfield', nation: 'shu', theirs: ['spear', 'crossbow', 'lightcav', 'weiyan', 'huangyueying', 'zhugeliang'], foodMul: 0.96, enemyCastle: 4600, lv: 10, schemes: ['supply'], look: 5 },
    { n: 542, ev: 'wei', ch: 4, i: 42, year: 229, at: [31, 178], castle: 'wudu', field: 'canyon', nation: 'shu', theirs: ['pikeman', 'archer', 'cavalry', 'wangping', 'weiyan', 'zhugeliang'], foodMul: 0.9, enemyCastle: 4600, lv: 10, schemes: ['feint'], look: 4 },
    { n: 543, ev: 'wei', ch: 4, i: 43, year: 231, at: [24, 98], castle: 'qishan', field: 'plain', nation: 'shu', theirs: ['halberdier', 'crossbow', 'horsearcher', 'weiyan', 'jiangwei', 'zhugeliang'], foodMul: 0.9, enemyCastle: 4600, lv: 10, schemes: ['discord'], look: 3 },
    { n: 544, ev: 'wei', ch: 4, i: 44, year: 231, at: [125, 74], castle: 'shanggui', field: 'night', nation: 'shu', theirs: ['bigshield', 'firearrow', 'ironcav', 'jiangwei', 'weiyan', 'zhugeliang'], foodMul: 1.0, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 1 },
    { n: 545, ev: 'wei', ch: 4, i: 45, year: 231, at: [24, 236], castle: 'mumen', field: 'canyon', nation: 'shu', theirs: ['shieldman', 'repeater', 'cavalry', 'weiyan', 'wangping', 'zhugeliang'], foodMul: 0.95, enemyCastle: 4800, lv: 10, schemes: ['supply'], look: 7 },
    { n: 546, ev: 'wei', ch: 4, i: 46, year: 234, at: [336, 198], castle: 'xinchenghf', field: 'gate', nation: 'wu', theirs: ['spear', 'firearrow', 'ironcav', 'zhuran', 'lusu', 'sunquan'], foodMul: 1.12, enemyCastle: 4800, lv: 10, schemes: ['morale'], look: 8 },
    { n: 547, ev: 'wei', ch: 4, i: 47, year: 234, at: [88, 238], castle: 'shangfang', field: 'canyon', nation: 'shu', theirs: ['bigshield', 'repeater', 'ironcav', 'weiyan', 'jiangwei', 'zhugeliang'], foodMul: 0.93, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 9 },
    { n: 548, ev: 'wei', ch: 4, i: 48, year: 234, at: [176, 95], castle: 'weishui', field: 'plain', nation: 'shu', theirs: ['halberdier', 'firearrow', 'ironcav', 'jiangwei', 'weiyan', 'zhugeliang'], foodMul: 1.1, enemyCastle: 5000, lv: 10, schemes: ['feint'], look: 10 },
    { n: 549, ev: 'wei', ch: 5, i: 49, year: 244, at: [308, 201], castle: 'xingshi', field: 'canyon', nation: 'shu', theirs: ['spear', 'archer', 'lightcav', 'wangping', 'liaohua', 'jiangwan'], foodMul: 0.9, enemyCastle: 4400, lv: 10, schemes: ['supply'], look: 3 },
    { n: 550, ev: 'wei', ch: 5, i: 50, year: 249, at: [86, 206], castle: 'qushan', field: 'snowfield', nation: 'shu', theirs: ['shieldman', 'crossbow', 'horsearcher', 'liaohua', 'zhangyi', 'jiangwei'], foodMul: 0.92, enemyCastle: 4600, lv: 10, schemes: ['feint'], look: 2 },
    { n: 551, ev: 'wei', ch: 5, i: 51, year: 254, at: [193, 24], castle: 'xiangwu', field: 'night', nation: 'shu', theirs: ['rattan', 'archer', 'cavalry', 'zhangyi', 'liaohua', 'jiangwei'], foodMul: 0.85, enemyCastle: 4600, lv: 10, schemes: ['discord'], look: 7 },
    { n: 552, ev: 'wei', ch: 5, i: 52, year: 255, at: [30, 68], castle: 'taoxi', field: 'plain', nation: 'shu', theirs: ['halberdier', 'crossbow', 'lightcav', 'zhangyi', 'liaohua', 'jiangwei'], foodMul: 0.83, enemyCastle: 4600, lv: 10, schemes: ['morale'], look: 4 },
    { n: 553, ev: 'wei', ch: 5, i: 53, year: 255, at: [33, 143], castle: 'didao', field: 'gate', nation: 'shu', theirs: ['rattan', 'firearrow', 'fireman', 'zhangyi', 'liaohua', 'jiangwei'], foodMul: 0.92, enemyCastle: 4400, lv: 10, schemes: ['supply'], look: 1 },
    { n: 554, ev: 'wei', ch: 5, i: 54, year: 256, at: [176, 81], castle: 'duangu', field: 'canyon', nation: 'shu', theirs: ['bigshield', 'crossbow', 'ironcav', 'zhangyi', 'liaohua', 'jiangwei'], foodMul: 0.82, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 6 },
    { n: 555, ev: 'wei', ch: 5, i: 55, year: 257, at: [267, 163], castle: 'changcheng', field: 'night', nation: 'shu', theirs: ['spear', 'repeater', 'cavalry', 'zhangyi', 'liaohua', 'jiangwei'], foodMul: 0.96, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 5 },
    { n: 556, ev: 'wei', ch: 5, i: 56, year: 262, at: [26, 199], castle: 'houhe', field: 'forest', nation: 'shu', theirs: ['pikeman', 'firearrow', 'horsearcher', 'zhangyi', 'liaohua', 'jiangwei'], foodMul: 1, enemyCastle: 4800, lv: 10, schemes: ['morale'], look: 8 },
    { n: 557, ev: 'wei', ch: 5, i: 57, year: 263, at: [156, 289], castle: 'jiange', field: 'gate', nation: 'shu', theirs: ['rattan', 'repeater', 'lightcav', 'liaohua', 'zhangyi', 'jiangwei'], foodMul: 0.99, enemyCastle: 4800, lv: 10, schemes: ['supply'], look: 3 },
    { n: 558, ev: 'wei', ch: 5, i: 58, year: 263, at: [190, 231], castle: 'yinping', field: 'snowfield', nation: 'shu', theirs: ['halberdier', 'firearrow', 'ironcav', 'zhangyi', 'liaohua', 'huangquan'], foodMul: 1.05, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 9 },
    { n: 559, ev: 'wei', ch: 5, i: 59, year: 263, at: [66, 333], castle: 'mianzhu', field: 'forest', nation: 'shu', theirs: ['bigshield', 'repeater', 'ironcav', 'huangquan', 'huangyueying', 'zhangbao'], foodMul: 1.05, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 6 },
    { n: 560, ev: 'wei', ch: 5, i: 60, year: 263, at: [133, 351], castle: 'chengdu', field: 'gate', nation: 'shu', theirs: ['rattan', 'firearrow', 'ironcav', 'jiangwan', 'liyan', 'liubei'], foodMul: 1.05, enemyCastle: 5000, lv: 10, schemes: ['morale'], look: 10 },
    { n: 601, ev: 'wu', ch: 1, i: 1, year: 208, at: [254, 346], castle: 'chaisang', field: 'sea', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'caohong', 'yujin', 'wenpin'], foodMul: 0.8, enemyCastle: 2400, lv: 1, schemes: [], look: 1 },
    { n: 602, ev: 'wu', ch: 1, i: 2, year: 208, at: [200, 331], castle: 'xiakou', field: 'sea', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'yujin', 'caochun', 'caohong'], foodMul: 0.85, enemyCastle: 2600, lv: 1, schemes: ['discord'], look: 1 },
    { n: 603, ev: 'wu', ch: 1, i: 3, year: 208, at: [121, 227], castle: 'chibi', field: 'sea', nation: 'wei', theirs: ['swordsman', 'archer', 'cavalry', 'xuchu', 'yujin', 'caocao'], foodMul: 0.8, enemyCastle: 2600, lv: 1, schemes: ['supply'], look: 1 },
    { n: 604, ev: 'wu', ch: 1, i: 4, year: 208, at: [152, 355], castle: 'wulin', field: 'night', nation: 'wei', theirs: ['spear', 'crossbow', 'cavalry', 'yujin', 'xuchu', 'caocao'], foodMul: 0.9, enemyCastle: 3000, lv: 2, schemes: ['feint'], look: 1 },
    { n: 605, ev: 'wu', ch: 1, i: 5, year: 209, at: [63, 245], castle: 'yiling', field: 'canyon', nation: 'wei', theirs: ['pikeman', 'archer', 'lightcav', 'caohong', 'xuhuang', 'caoren'], foodMul: 0.9, enemyCastle: 3000, lv: 2, schemes: ['morale'], look: 1 },
    { n: 606, ev: 'wu', ch: 1, i: 6, year: 209, at: [62, 190], castle: 'jiangling', field: 'gate', nation: 'wei', theirs: ['lightcav', 'horsearcher', 'cavalry', 'caohong', 'xuhuang', 'caoren'], foodMul: 0.95, enemyCastle: 3000, lv: 3, schemes: ['feint'], look: 1 },
    { n: 607, ev: 'wu', ch: 1, i: 7, year: 209, at: [323, 122], castle: 'hefei', field: 'night', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'yuejin', 'lidian', 'zhangliao'], foodMul: 1.1, enemyCastle: 3200, lv: 3, schemes: ['supply'], look: 2 },
    { n: 608, ev: 'wu', ch: 1, i: 8, year: 213, at: [304, 272], castle: 'ruxu', field: 'sea', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'xuchu', 'zhangliao', 'caocao'], foodMul: 1.0, enemyCastle: 3000, lv: 4, schemes: ['morale'], look: 2 },
    { n: 609, ev: 'wu', ch: 1, i: 9, year: 214, at: [303, 188], castle: 'wancheng', field: 'gate', nation: 'wei', theirs: ['shieldman', 'archer', 'cavalry', 'yuejin', 'lidian', 'zhangliao'], foodMul: 0.9, enemyCastle: 2800, lv: 4, schemes: ['feint'], look: 2 },
    { n: 610, ev: 'wu', ch: 1, i: 10, year: 215, at: [80, 324], castle: 'yiyang', field: 'plain', nation: 'shu', theirs: ['bigshield', 'crossbow', 'cavalry', 'guanping', 'liaohua', 'guanyu'], foodMul: 0.9, enemyCastle: 3000, lv: 4, schemes: ['supply'], look: 2 },
    { n: 611, ev: 'wu', ch: 1, i: 11, year: 215, at: [234, 137], castle: 'hefei', field: 'snowfield', nation: 'wei', theirs: ['rattan', 'crossbow', 'horsearcher', 'lidian', 'yuejin', 'zhangliao'], foodMul: 0.9, enemyCastle: 3200, lv: 5, schemes: ['discord'], look: 2 },
    { n: 612, ev: 'wu', ch: 1, i: 12, year: 215, at: [207, 202], castle: 'xiaoyao', field: 'gate', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'lidian', 'yuejin', 'zhangliao'], foodMul: 1.15, enemyCastle: 4000, lv: 5, schemes: ['feint'], look: 2 },
    { n: 613, ev: 'wu', ch: 2, i: 13, year: 217, at: [282, 136], castle: 'ruxu', field: 'sea', nation: 'wei', theirs: ['spear', 'archer', 'lightcav', 'xuchu', 'zhangliao', 'caocao'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['feint'], look: 2 },
    { n: 614, ev: 'wu', ch: 2, i: 14, year: 217, at: [173, 309], castle: 'lukou', field: 'plain', nation: 'shu', theirs: ['bigshield', 'crossbow', 'cavalry', 'liaohua', 'guanping', 'guanyu'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['supply'], look: 5 },
    { n: 615, ev: 'wu', ch: 2, i: 15, year: 219, at: [259, 256], castle: 'xunyang', field: 'night', nation: 'shu', theirs: ['pikeman', 'horsearcher', 'ironcav', 'liaohua', 'guanping', 'fuqian'], foodMul: 0.9, enemyCastle: 3400, lv: 5, schemes: ['discord'], look: 1 },
    { n: 616, ev: 'wu', ch: 2, i: 16, year: 219, at: [98, 318], castle: 'gongan', field: 'night', nation: 'shu', theirs: ['spear', 'firearrow', 'lightcav', 'liaohua', 'fuqian', 'guanping'], foodMul: 0.95, enemyCastle: 3600, lv: 6, schemes: ['supply'], look: 2 },
    { n: 617, ev: 'wu', ch: 2, i: 17, year: 219, at: [183, 255], castle: 'jiangling', field: 'gate', nation: 'shu', theirs: ['shieldman', 'crossbow', 'cavalry', 'fuqian', 'guanping', 'liaohua'], foodMul: 1.0, enemyCastle: 3800, lv: 6, schemes: ['feint'], look: 4 },
    { n: 618, ev: 'wu', ch: 2, i: 18, year: 219, at: [124, 153], castle: 'yidu', field: 'canyon', nation: 'shu', theirs: ['spear', 'archer', 'cavalry', 'huangquan', 'liaohua', 'fuqian'], foodMul: 1.0, enemyCastle: 3800, lv: 6, schemes: ['morale'], look: 6 },
    { n: 619, ev: 'wu', ch: 2, i: 19, year: 219, at: [110, 92], castle: 'fangling', field: 'forest', nation: 'shu', theirs: ['halberdier', 'crossbow', 'ironcav', 'huangquan', 'liaohua', 'guanxing'], foodMul: 0.95, enemyCastle: 4000, lv: 6, schemes: ['discord'], look: 5 },
    { n: 620, ev: 'wu', ch: 2, i: 20, year: 219, at: [38, 222], castle: 'dangyang', field: 'marsh', nation: 'shu', theirs: ['swordsman', 'crossbow', 'lightcav', 'guanping', 'liaohua', 'guanyu'], foodMul: 0.9, enemyCastle: 3800, lv: 6, schemes: ['supply'], look: 3 },
    { n: 621, ev: 'wu', ch: 2, i: 21, year: 219, at: [173, 128], castle: 'maicheng', field: 'snowfield', nation: 'shu', theirs: ['bigshield', 'crossbow', 'cavalry', 'guanping', 'liaohua', 'guanyu'], foodMul: 0.95, enemyCastle: 4200, lv: 6, schemes: ['morale'], look: 7 },
    { n: 622, ev: 'wu', ch: 2, i: 22, year: 219, at: [186, 184], castle: 'zhangxiang', field: 'forest', nation: 'shu', theirs: ['rattan', 'archer', 'lightcav', 'guanping', 'liaohua', 'guanyu'], foodMul: 0.95, enemyCastle: 4200, lv: 6, schemes: ['discord'], look: 3 },
    { n: 623, ev: 'wu', ch: 2, i: 23, year: 221, at: [54, 164], castle: 'wuxian', field: 'canyon', nation: 'shu', theirs: ['shieldman', 'crossbow', 'horsearcher', 'wuban', 'zhangbao', 'guanxing'], foodMul: 0.9, enemyCastle: 4000, lv: 6, schemes: ['feint'], look: 4 },
    { n: 624, ev: 'wu', ch: 2, i: 24, year: 221, at: [87, 250], castle: 'zigui', field: 'canyon', nation: 'shu', theirs: ['rattan', 'firearrow', 'fireman', 'huangquan', 'wuban', 'liubei'], foodMul: 1.1, enemyCastle: 4800, lv: 6, schemes: ['supply'], look: 9 },
    { n: 625, ev: 'wu', ch: 3, i: 25, year: 222, at: [98, 152], castle: 'xiaoting', field: 'marsh', nation: 'shu', theirs: ['spear', 'archer', 'cavalry', 'huangquan', 'wuban', 'liubei'], foodMul: 0.9, enemyCastle: 4000, lv: 7, schemes: ['feint'], look: 2 },
    { n: 626, ev: 'wu', ch: 3, i: 26, year: 222, at: [120, 246], castle: 'yidao', field: 'gate', nation: 'shu', theirs: ['shieldman', 'crossbow', 'lightcav', 'wuban', 'huangquan', 'zhangbao'], foodMul: 0.9, enemyCastle: 4000, lv: 7, schemes: ['supply'], look: 3 },
    { n: 627, ev: 'wu', ch: 3, i: 27, year: 222, at: [42, 166], castle: 'yiling', field: 'forest', nation: 'shu', theirs: ['halberdier', 'archer', 'horsearcher', 'huangquan', 'wuban', 'liubei'], foodMul: 0.85, enemyCastle: 4000, lv: 7, schemes: ['discord'], look: 5 },
    { n: 628, ev: 'wu', ch: 3, i: 28, year: 222, at: [60, 224], castle: 'maanshan', field: 'canyon', nation: 'shu', theirs: ['spear', 'crossbow', 'ironcav', 'fuqian', 'chendao', 'liubei'], foodMul: 1.0, enemyCastle: 4200, lv: 7, schemes: ['feint'], look: 1 },
    { n: 629, ev: 'wu', ch: 3, i: 29, year: 222, at: [47, 94], castle: 'yongan', field: 'gate', nation: 'shu', theirs: ['bigshield', 'archer', 'cavalry', 'zhaoyun', 'chendao', 'liubei'], foodMul: 0.9, enemyCastle: 4200, lv: 8, schemes: ['morale'], look: 3 },
    { n: 630, ev: 'wu', ch: 3, i: 30, year: 222, at: [333, 88], castle: 'dongkou', field: 'sea', nation: 'wei', theirs: ['bigshield', 'crossbow', 'firearrow', 'caoxiu', 'zhangliao', 'xuhuang'], foodMul: 0.9, enemyCastle: 4400, lv: 8, schemes: ['supply'], look: 6 },
    { n: 631, ev: 'wu', ch: 3, i: 31, year: 222, at: [299, 240], castle: 'ruxu', field: 'sea', nation: 'wei', theirs: ['shieldman', 'archer', 'lightcav', 'caoren', 'caohong', 'jiaxu'], foodMul: 0.85, enemyCastle: 4400, lv: 8, schemes: ['discord'], look: 4 },
    { n: 632, ev: 'wu', ch: 3, i: 32, year: 223, at: [144, 295], castle: 'jiangling', field: 'snowfield', nation: 'wei', theirs: ['pikeman', 'horsearcher', 'ironcav', 'xiahouba', 'caoxiu', 'zhanghe'], foodMul: 1.05, enemyCastle: 4400, lv: 8, schemes: ['feint'], look: 2 },
    { n: 633, ev: 'wu', ch: 3, i: 33, year: 223, at: [71, 292], castle: 'zhongzhou', field: 'marsh', nation: 'wei', theirs: ['spear', 'crossbow', 'cavalry', 'zhanghe', 'xiahouba', 'caoxiu'], foodMul: 1.05, enemyCastle: 4600, lv: 9, schemes: ['morale'], look: 8 },
    { n: 634, ev: 'wu', ch: 3, i: 34, year: 224, at: [281, 122], castle: 'guangling', field: 'sea', nation: 'wei', theirs: ['halberdier', 'archer', 'ironcav', 'caopi', 'caoxiu', 'zhangliao'], foodMul: 1.0, enemyCastle: 4600, lv: 9, schemes: ['feint'], look: 4 },
    { n: 635, ev: 'wu', ch: 3, i: 35, year: 225, at: [326, 180], castle: 'guangling', field: 'snowfield', nation: 'wei', theirs: ['bigshield', 'firearrow', 'ironcav', 'caopi', 'caozhang', 'caoxiu'], foodMul: 1.05, enemyCastle: 4800, lv: 9, schemes: ['supply'], look: 7 },
    { n: 636, ev: 'wu', ch: 3, i: 36, year: 226, at: [218, 136], castle: 'jiangxia', field: 'gate', nation: 'wei', theirs: ['halberdier', 'repeater', 'ironcav', 'wenpin', 'manchong', 'caohong'], foodMul: 1.05, enemyCastle: 5000, lv: 9, schemes: ['discord'], look: 10 },
    { n: 637, ev: 'wu', ch: 4, i: 37, year: 228, at: [233, 314], castle: 'shiting', field: 'forest', nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'jiaxu', 'manchong', 'caoxiu'], foodMul: 0.86, enemyCastle: 4400, lv: 9, schemes: ['feint'], look: 3 },
    { n: 638, ev: 'wu', ch: 4, i: 38, year: 229, at: [188, 351], castle: 'wuchang', field: 'plain', nation: 'wei', theirs: ['shieldman', 'crossbow', 'lightcav', 'manchong', 'wenpin', 'caohong'], foodMul: 0.8, enemyCastle: 4400, lv: 9, schemes: ['supply'], look: 2 },
    { n: 639, ev: 'wu', ch: 4, i: 39, year: 233, at: [332, 186], castle: 'xinchenghf', field: 'gate', nation: 'wei', theirs: ['halberdier', 'horsearcher', 'cavalry', 'manchong', 'lidian', 'zhangliao'], foodMul: 0.81, enemyCastle: 4200, lv: 9, schemes: ['discord'], look: 4 },
    { n: 640, ev: 'wu', ch: 4, i: 40, year: 234, at: [247, 113], castle: 'xinchenghf', field: 'night', nation: 'wei', theirs: ['bigshield', 'archer', 'ironcav', 'manchong', 'caopi', 'zhangliao'], foodMul: 0.85, enemyCastle: 4600, lv: 9, schemes: ['morale'], look: 6 },
    { n: 641, ev: 'wu', ch: 4, i: 41, year: 234, at: [31, 189], castle: 'xiangyang', field: 'gate', nation: 'wei', theirs: ['spear', 'crossbow', 'lightcav', 'caoren', 'manchong', 'wenpin'], foodMul: 0.96, enemyCastle: 4600, lv: 10, schemes: ['supply'], look: 5 },
    { n: 642, ev: 'wu', ch: 4, i: 42, year: 241, at: [305, 115], castle: 'quebei', field: 'marsh', nation: 'wei', theirs: ['pikeman', 'archer', 'cavalry', 'wangyi', 'manchong', 'wenpin'], foodMul: 0.9, enemyCastle: 4600, lv: 10, schemes: ['feint'], look: 4 },
    { n: 643, ev: 'wu', ch: 4, i: 43, year: 241, at: [117, 235], castle: 'fancheng', field: 'sea', nation: 'wei', theirs: ['halberdier', 'crossbow', 'horsearcher', 'simayi', 'caoren', 'manchong'], foodMul: 0.9, enemyCastle: 4600, lv: 10, schemes: ['discord'], look: 3 },
    { n: 644, ev: 'wu', ch: 4, i: 44, year: 241, at: [34, 291], castle: 'zuzhong', field: 'forest', nation: 'wei', theirs: ['bigshield', 'firearrow', 'ironcav', 'caohong', 'wenpin', 'manchong'], foodMul: 1.0, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 1 },
    { n: 645, ev: 'wu', ch: 4, i: 45, year: 250, at: [116, 319], castle: 'jiangling', field: 'gate', nation: 'wei', theirs: ['shieldman', 'repeater', 'cavalry', 'wangyi', 'chentai', 'jiaxu'], foodMul: 0.95, enemyCastle: 4800, lv: 10, schemes: ['supply'], look: 7 },
    { n: 646, ev: 'wu', ch: 4, i: 46, year: 252, at: [320, 305], castle: 'dongxing', field: 'snowfield', nation: 'wei', theirs: ['spear', 'firearrow', 'ironcav', 'xiahouba', 'caohong', 'wenpin'], foodMul: 1.12, enemyCastle: 4800, lv: 10, schemes: ['morale'], look: 8 },
    { n: 647, ev: 'wu', ch: 4, i: 47, year: 253, at: [213, 162], castle: 'xinchenghf', field: 'gate', nation: 'wei', theirs: ['bigshield', 'repeater', 'ironcav', 'zhangliao', 'manchong', 'wenpin'], foodMul: 0.93, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 9 },
    { n: 648, ev: 'wu', ch: 4, i: 48, year: 257, at: [301, 249], castle: 'shouchun', field: 'marsh', nation: 'wei', theirs: ['halberdier', 'firearrow', 'ironcav', 'chentai', 'jiaxu', 'xiahouba'], foodMul: 1.1, enemyCastle: 5000, lv: 10, schemes: ['feint'], look: 10 },
    { n: 649, ev: 'wu', ch: 5, i: 49, year: 264, at: [26, 110], castle: 'yongan', field: 'gate', nation: 'shu', theirs: ['spear', 'archer', 'lightcav', 'zhangyi', 'liaohua', 'jiangwei'], foodMul: 0.9, enemyCastle: 4400, lv: 10, schemes: ['supply'], look: 3 },
    { n: 650, ev: 'wu', ch: 5, i: 50, year: 272, at: [95, 241], castle: 'xiling', field: 'gate', nation: 'wei', theirs: ['shieldman', 'crossbow', 'horsearcher', 'chentai', 'wangyi', 'jiaxu'], foodMul: 0.92, enemyCastle: 4600, lv: 10, schemes: ['feint'], look: 2 },
    { n: 651, ev: 'wu', ch: 5, i: 51, year: 272, at: [206, 172], castle: 'dadi', field: 'marsh', nation: 'wei', theirs: ['rattan', 'archer', 'cavalry', 'wangyi', 'chentai', 'jiaxu'], foodMul: 0.85, enemyCastle: 4600, lv: 10, schemes: ['discord'], look: 7 },
    { n: 652, ev: 'wu', ch: 5, i: 52, year: 280, at: [77, 148], castle: 'danyang', field: 'snowfield', nation: 'wei', theirs: ['halberdier', 'crossbow', 'lightcav', 'wangyi', 'chentai', 'xiahouba'], foodMul: 0.83, enemyCastle: 4600, lv: 10, schemes: ['morale'], look: 4 },
    { n: 653, ev: 'wu', ch: 5, i: 53, year: 280, at: [42, 262], castle: 'tiesuo', field: 'night', nation: 'wei', theirs: ['rattan', 'firearrow', 'fireman', 'chentai', 'wangyi', 'jiaxu'], foodMul: 0.92, enemyCastle: 4400, lv: 10, schemes: ['supply'], look: 1 },
    { n: 654, ev: 'wu', ch: 5, i: 54, year: 280, at: [151, 180], castle: 'xiling', field: 'canyon', nation: 'wei', theirs: ['bigshield', 'crossbow', 'ironcav', 'xiahouba', 'wangyi', 'chentai'], foodMul: 0.82, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 6 },
    { n: 655, ev: 'wu', ch: 5, i: 55, year: 280, at: [26, 177], castle: 'jingmen', field: 'gate', nation: 'wei', theirs: ['spear', 'repeater', 'cavalry', 'chentai', 'xiahouba', 'wenpin'], foodMul: 0.96, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 5 },
    { n: 656, ev: 'wu', ch: 5, i: 56, year: 280, at: [139, 310], castle: 'lexiang', field: 'night', nation: 'wei', theirs: ['pikeman', 'firearrow', 'horsearcher', 'wangyi', 'chentai', 'wenpin'], foodMul: 1, enemyCastle: 4800, lv: 10, schemes: ['morale'], look: 8 },
    { n: 657, ev: 'wu', ch: 5, i: 57, year: 280, at: [257, 257], castle: 'xiakou', field: 'sea', nation: 'wei', theirs: ['rattan', 'repeater', 'lightcav', 'chentai', 'xiahouba', 'wangyi'], foodMul: 0.99, enemyCastle: 4800, lv: 10, schemes: ['supply'], look: 3 },
    { n: 658, ev: 'wu', ch: 5, i: 58, year: 280, at: [201, 248], castle: 'wuchang', field: 'snowfield', nation: 'wei', theirs: ['halberdier', 'firearrow', 'ironcav', 'wangyi', 'chentai', 'jiaxu'], foodMul: 1.05, enemyCastle: 4800, lv: 10, schemes: ['feint'], look: 9 },
    { n: 659, ev: 'wu', ch: 5, i: 59, year: 280, at: [322, 111], castle: 'banqiao', field: 'plain', nation: 'wei', theirs: ['bigshield', 'repeater', 'ironcav', 'wenpin', 'manchong', 'chentai'], foodMul: 1.05, enemyCastle: 4800, lv: 10, schemes: ['discord'], look: 6 },
    { n: 660, ev: 'wu', ch: 5, i: 60, year: 280, at: [335, 225], castle: 'shitou', field: 'sea', nation: 'wei', theirs: ['rattan', 'firearrow', 'ironcav', 'xiahouba', 'wangyi', 'chentai'], foodMul: 1.05, enemyCastle: 5000, lv: 10, schemes: ['morale'], look: 10 }
  ];
  var EV_BY = {}; EV_STAGES.forEach(function (st) { EV_BY[st.n] = st; });
  var ROUTES = { wei: { first: 501, last: 560, from: 200, to: 263, lead: 'caocao', chapters: [{ n: 1, from: 200, to: 209, first: 501, last: 512, map: '1' }, { n: 2, from: 211, to: 218, first: 513, last: 524, map: 'evwei' }, { n: 3, from: 219, to: 228, first: 525, last: 536, map: 'evwei' }, { n: 4, from: 228, to: 234, first: 537, last: 548, map: 'evwei' }, { n: 5, from: 244, to: 263, first: 549, last: 560, map: '4' }] },
    wu: { first: 601, last: 660, from: 208, to: 280, lead: 'sunquan', chapters: [{ n: 1, from: 208, to: 215, first: 601, last: 612, map: '1' }, { n: 2, from: 217, to: 221, first: 613, last: 624, map: '5' }, { n: 3, from: 222, to: 226, first: 625, last: 636, map: '5' }, { n: 4, from: 228, to: 257, first: 637, last: 648, map: '1' }, { n: 5, from: 264, to: 280, first: 649, last: 660, map: '5' }] } };
  function routeChap(st) { return ROUTES[st.ev].chapters[st.ch - 1]; }   // v1.36.0
  var EV_OPEN_AT = 12;   // 1장 합비 (the chapter's last place); stays 12 when later chapters are added
  function isEv(n) { return n > 500; }
  function stg(n) { return isEv(n) ? EV_BY[n] : STAGES[n - 1]; }
  function routeOf(n) { return ROUTES[EV_BY[n] ? EV_BY[n].ev : ''] || null; }
  function evOpen() { return (rec.stars[EV_OPEN_AT] || 0) > 0; }
  /* how a stage is named in text: "7" on the campaign, "위 3" / "Wei 3" on a route */
  function stNo(n) { var st = stg(n); return isEv(n) ? t('evNo', { fac: lbl(U.NATIONS[st.ev]), i: st.i }) : String(n); }
  /* v1.7.0: the enemy's stratagems above, one rule each in engine thinkScheme (no dice).
     v1.12.0: six on each side, and the enemy carries one 대표 계략 it uses again after each cooldown, like mine */
  var LAST = STAGES.length;
  var DEFAULT_TEAM = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer', 'cavalry'];   // v1.12.0: six go out
  var STARTERS = DEFAULT_TEAM.slice();   // the rest open one by one through 장수 모집
  var START_COINS = 1000;                             // one ten-pull to begin with
  var FREE_SOLDIERS = ['spear', 'archer', 'cavalry']; // v1.15.0: the other 17 soldiers are trained with coins (병과 계통)

  /* ---------- record ---------- */
  var STORE = 'monomint.samguk.v1';
  /* v1.31.0 병사 진화 단계 (대표님 12-29 "궁병 노병 연노병 이런 식으로", 1번 "계열을 하나로 묶어 진화"): each 병과 line is one
     soldier in the codex and the bench. 진화 (the old 훈련) takes it to the next stage; any stage already reached can be
     chosen to march (rec.lineSel), because each stage keeps its own job. Only the last stage awakens at Lv10.
     A line is in the line-up at most once (an old record that held two stages of one line keeps the first). */
  function loadRec(key) { return lineFix(loadRec0(key)); }
  function lineFix(r) {
    var seen = {}, sel = {};
    for (var k in U.LINES) { var v = r.lineSel && r.lineSel[k]; if (v && U.LINES[k].indexOf(v) >= 0 && r.owned[v]) sel[k] = v; }
    r.team = r.team.filter(function (id) {
      var at = U.lineOf(id); if (!at) return true;
      if (seen[at.line]) return false;
      seen[at.line] = 1; sel[at.line] = id; return true;
    });
    r.leads = r.leads.filter(function (id) { return r.team.indexOf(id) >= 0; });
    r.lineSel = sel;
    return r;
  }
  function loadRec0(key) {
    var r = null;
    try { r = JSON.parse(localStorage.getItem(key || STORE) || 'null'); } catch (e) { r = null; }
    if (!r || typeof r !== 'object') r = {};
    var team = Array.isArray(r.team) ? r.team.filter(function (id, i, a) { return U.BY_ID[id] && a.indexOf(id) === i; }) : [];
    /* v1.12.0: a line-up is 1 to E.TEAM_MAX heroes (an old five stays as it was) */
    team = team.slice(0, E.TEAM_MAX);
    if (!team.length) team = DEFAULT_TEAM.slice();
    var stars = r.stars && typeof r.stars === 'object' ? r.stars : {};
    if (r.mapV !== 1 && r.stars && typeof r.stars === 'object') {   // v1.16.0: the old five stages took their places on the map
      var moved = {};
      for (var on in STAR_MOVE) if (+r.stars[on] > 0) moved[STAR_MOVE[on]] = +r.stars[on];
      stars = moved;
    }
    /* v1.0.0 had no recruiting: keep everyone who was in that line-up */
    var owned = {};
    (Array.isArray(r.owned) ? r.owned : STARTERS.concat(team)).forEach(function (id) { if (U.BY_ID[id]) owned[id] = true; });
    STARTERS.forEach(function (id) { if (U.BY_ID[id] && !Array.isArray(r.owned)) owned[id] = true; });
    /* v1.15.0: the three free bases of the 보병·궁병·기병 lines are always held (an old record kept them anyway) */
    FREE_SOLDIERS.forEach(function (id) { owned[id] = true; });
    team = team.filter(function (id) { return owned[id]; });
    if (!team.length) team = DEFAULT_TEAM.filter(function (id) { return owned[id]; });
    var lv = {}, shards = {}, star = {};
    for (var id in U.BY_ID) {
      lv[id] = Math.max(1, Math.min(E.LV_MAX, (r.lv && +r.lv[id]) || 1));
      var sv0 = Math.max(0, Math.min(E.STAR_MAX, Math.floor((r.star && +r.star[id]) || 0)));   // v1.27.0 장수 진화
      if (sv0 && lv[id] >= E.LV_MAX && U.BY_ID[id].tier !== 'soldier') star[id] = sv0;
      shards[id] = Math.max(0, (r.shards && +r.shards[id]) || 0);
    }
    /* v1.12.0 fix: stars for every stage are read back (it kept only 1-3, so stage 5 locked again after a reload) */
    var st = {}; for (var sn = 1; sn <= STAGES.length; sn++) st[sn] = Math.max(0, Math.min(3, +stars[sn] || 0));
    EV_STAGES.forEach(function (e) { st[e.n] = Math.max(0, Math.min(3, +(r.stars && r.stars[e.n]) || 0)); });   // v1.18.0 세력 사건 stars
    return { team: team, stars: st, mapV: 1, leads: leadPicks(r.leads, team),
      muted: !!r.muted, buzzOff: !!r.buzzOff, calm: !!r.calm, story: (r.story && typeof r.story === 'object') ? r.story : {}, talk: (r.talk && typeof r.talk === 'object') ? r.talk : {}, plays: +r.plays || 0, wins: +r.wins || 0,
      coins: r.coins == null ? START_COINS : Math.max(0, +r.coins || 0), owned: owned, lv: lv, shards: shards, star: star,
      /* v1.10.0: pity counts pulls toward the next 영웅 이상 뽑기권 (every E.TICKET_EVERY pulls); an old
         count past that turns into a ticket, so nobody loses the pulls they made toward the old sure legend */
      pity: Math.max(0, +r.pity || 0) % E.TICKET_EVERY,
      tickets: Math.max(0, +r.tickets || 0) + Math.floor(Math.max(0, +r.pity || 0) / E.TICKET_EVERY),
      perk: perkRead(r.perk),
      pulls: +r.pulls || 0, firstTen: !!r.firstTen, daily: typeof r.daily === 'string' ? r.daily : '',
      /* v1.17.0: battle speed (×1 or ×2), auto battle on cleared places, and today's missions (same key, more fields) */
      spd: r.spd === 2 ? 2 : 1, auto: !!r.auto, dm: dmRead(r.dm),
      /* v1.18.0 세력 사건: the chosen side ('' until picked; it can be changed any time) and which map tab is open */
      fac: r.fac === 'wei' || r.fac === 'wu' ? r.fac : '', tab: r.tab === 'ev' ? 'ev' : 'main',
      opSeen: !!r.opSeen, edSeen: !!r.edSeen,   // v1.32.0 오프닝·엔딩 seen (same key, two more fields)
      coach: !!r.coach,   // v1.5.0: the first-battle guide was seen (same storage key, one more field)
      guide: Math.max(0, Math.min(3, Math.floor(+r.guide || 0))),   // v1.27.0 처음 3판: how many after-win tips were seen
      /* v1.6.0: my keep (성채) level. v1.13.0: ten levels; a record from before (no keepV) had three, and its
         Lv2 and Lv3 become Lv4 and Lv7, which have the same strength and cost the same coins to reach */
      keep: Math.max(1, Math.min(E.KEEP_MAX, r.keepV === 2 ? (+r.keep || 1) : E.keepFromOld(r.keep))), keepV: 2,
      camp: E.campOf(r.camp),   // v1.25.0 군영 강화 (same storage key, one more field)
      tresUp: E.tresUpOf(r.tresUp),   // v1.33.2 보물 강화 Lv0-5 per chapter (same key, one more field)
      /* v1.7.0 계략: owned stratagems and the (up to) two carried into battle. 군량보급 comes free. */
      schemes: schemesOwned(r.schemes), slots: schemeSlots(r.slots, r.schemes),
      lineSel: r.lineSel && typeof r.lineSel === 'object' ? r.lineSel : {} };
  }
  /* v1.12.0 장수 스킬: up to E.SKILL_SLOTS heroes whose special goes into battle; they must be in the line-up.
     An old record has none: the line-up's first heroes with a special fill the slots. */
  function leadPicks(list, team) {
    var out = Array.isArray(list) ? E.leadsOf(team, list) : [];
    if (!Array.isArray(list)) team.forEach(function (id) { if (out.length < E.SKILL_SLOTS && E.SPECIALS[id]) out.push(id); });
    return out;
  }
  /* free revive / double reward used today (only counted while no rewarded-ad provider is registered) */
  function perkRead(p) {
    return { day: p && typeof p.day === 'string' ? p.day : '', revive: Math.max(0, p && +p.revive || 0), double: Math.max(0, p && +p.double || 0) };
  }
  function schemesOwned(list) {
    var o = { supply: true };
    if (Array.isArray(list)) list.forEach(function (id) { if (E.SCHEMES[id]) o[id] = true; });
    return o;
  }
  function schemeSlots(list, owned) {
    var own = schemesOwned(owned);
    if (!Array.isArray(list)) return ['supply'];
    return list.filter(function (id, i, a) { return own[id] && a.indexOf(id) === i; }).slice(0, E.SCHEME_SLOTS);
  }
  var rec = loadRec();
  setCalm(rec.calm);
  /* ---------- v1.10.0 관리자 모드 (admin mode, to try any stage, hero, stratagem, weather and field) ----------
     Hidden door: open the page with ?admin=mintgm, or tap the title emblem 7 times quickly.
     Everything is unlocked and coins and food run free, and NOTHING is written back: saveRec stops,
     so the real record (and any best stars) stays as it was. Leaving reloads the page from the real record. */
  /* v1.31.0 (대표님 12-29 "관리자 모드 유지되게, 아님 저장되게", "다 만땅"): admin mode stays on until 끝내기 is pressed
     twice (a flag in its own key survives reloads and stray taps), and what is done in it is kept in its own record
     (ADMIN_STORE), never in the real one. Each time it opens, every currency is topped up again: coins, 뽑기권, and the
     shards of every hero and soldier. Every hero, soldier, stratagem and place (campaign and both 세력 사건 roads) is open. */
  var ADMIN = null, ADMIN_STORE = 'monomint.samguk.admin.v1', ADMIN_FLAG = 'monomint.samguk.adminOn';
  var ADMIN_COINS = 9999999, ADMIN_TICKETS = 999, ADMIN_SHARDS = 9999;
  function adminFill(r) {
    U.UNITS.forEach(function (d) { r.owned[d.id] = true; r.shards[d.id] = Math.max(r.shards[d.id] || 0, ADMIN_SHARDS); });
    r.coins = Math.max(r.coins, ADMIN_COINS); r.tickets = Math.max(r.tickets || 0, ADMIN_TICKETS);
    E.SCHEME_IDS.forEach(function (id) { r.schemes[id] = true; });
    STAGES.forEach(function (st) { r.stars[st.n] = Math.max(1, r.stars[st.n] || 0); });
    EV_STAGES.forEach(function (st) { r.stars[st.n] = Math.max(1, r.stars[st.n] || 0); });
    r.coach = true; r.guide = 3;
    return r;
  }
  function enterAdmin() {
    if (ADMIN) return;
    ADMIN = { field: '', food: true };
    var had = null; try { had = localStorage.getItem(ADMIN_STORE); } catch (e) { had = null; }
    rec = adminFill(had ? loadRec(ADMIN_STORE) : JSON.parse(JSON.stringify(rec)));
    try { localStorage.setItem(ADMIN_FLAG, '1'); } catch (e) { /* private mode: admin lasts this visit */ }
    saveRec();
  }
  var leaveArm = 0;
  function leaveAdmin() {
    var b = document.querySelector('#adminBar .adm-out');
    if (Date.now() - leaveArm > 3000) {   // a first press only asks; a stray tap does not end admin mode
      leaveArm = Date.now();
      if (b) { b.textContent = t('admin.leaveSure'); setTimeout(function () { if (b.isConnected && Date.now() - leaveArm >= 3000) b.textContent = t('admin.leave'); }, 3100); }
      return;
    }
    try { localStorage.removeItem(ADMIN_FLAG); } catch (e) { /* ignore */ }
    var q = location.search.replace(/[?&]admin=[^&]*/g, '').replace(/^&/, '?');
    location.replace(location.pathname + q + location.hash);
  }
  /* 관리자: every hero to Lv10 ★3, to see each hero's final form and test the top of the growth path */
  function adminMaxAll() {
    U.UNITS.forEach(function (d) { rec.lv[d.id] = E.LV_MAX; if (d.tier !== 'soldier') rec.star[d.id] = E.STAR_MAX; });
    E.TREASURE.forEach(function (tr) { rec.tresUp[tr.ch] = E.TRES_UP_MAX; });
    saveRec(); renderStart();
  }
  function adminFresh() {   // back to the real record's levels, with everything open and full again
    rec = adminFill(JSON.parse(JSON.stringify(loadRec())));
    saveRec(); renderStart();
  }
  function fieldPick(n) { return (ADMIN && ADMIN.field) || stg(n).field; }
  var adminOn = false; try { adminOn = localStorage.getItem(ADMIN_FLAG) === '1'; } catch (e) { adminOn = false; }
  if (adminOn || /[?&]admin=mintgm(?:&|$)/.test(location.search)) enterAdmin();
  function saveRec() {
    var out = {}; for (var k in rec) out[k] = rec[k];
    out.owned = Object.keys(rec.owned).filter(function (id) { return rec.owned[id]; });
    out.schemes = Object.keys(rec.schemes).filter(function (id) { return rec.schemes[id]; });
    try { localStorage.setItem(ADMIN ? ADMIN_STORE : STORE, JSON.stringify(out)); } catch (e) { /* private mode: play on */ }   // admin mode never writes the real record
  }
  function lvOf(id) { return rec.lv[id] || 1; }
  /* the first win of each day pays a little extra: a reason to come back tomorrow */
  var DAILY_BONUS = 100;
  function dayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dailyOpen() { return rec.daily !== dayKey(); }

  /* ---------- v1.17.0 오늘의 임무 (daily missions) ----------
     Three a day from E.missionsFor(the date), the same three for everyone. Each done pays E.MISSION_COIN once,
     and all three pay E.MISSION_ALL more. Progress lives in rec.dm and starts over on a new day. */
  function dmRead(d) {
    if (!d || typeof d.day !== 'string' || !Array.isArray(d.ids)) return null;
    var ids = d.ids.filter(function (id) { return E.MISSION_BY[id]; });
    if (ids.length !== E.MISSION_N) return null;
    var p = {}, got = {};
    ids.forEach(function (id) { p[id] = Math.max(0, Math.min(E.MISSION_BY[id].n, +(d.p && d.p[id]) || 0)); got[id] = !!(d.got && d.got[id]); });
    return { day: d.day, ids: ids, p: p, got: got, all: !!d.all };
  }
  function dmToday() {
    var day = dayKey();
    if (!rec.dm || rec.dm.day !== day) {
      var ids = E.missionsFor(day), p = {}, got = {};
      ids.forEach(function (id) { p[id] = 0; got[id] = false; });
      rec.dm = { day: day, ids: ids, p: p, got: got, all: false };
    }
    return rec.dm;
  }
  /* add one battle (or pulls) to today's missions; returns the coins paid and the missions just done */
  function dmAdd(res) {
    var dm = dmToday(), out = { coins: 0, done: [], all: false };
    dm.ids.forEach(function (id) {
      if (dm.got[id]) return;
      var m = E.MISSION_BY[id];
      dm.p[id] = Math.min(m.n, dm.p[id] + E.missionStep(id, res));
      if (dm.p[id] >= m.n) { dm.got[id] = true; out.coins += E.MISSION_COIN; out.done.push(id); }
    });
    if (!dm.all && dm.ids.every(function (id) { return dm.got[id]; })) { dm.all = true; out.all = true; out.coins += E.MISSION_ALL; }
    rec.coins += out.coins;
    return out;
  }
  function dmText(id) { var m = E.MISSION_BY[id]; return t('dm.' + id, { n: m.n, max: E.FARM_MAX }); }
  function renderMissions() {
    var dm = dmToday(), list = $('dmList');
    list.textContent = '';
    dm.ids.forEach(function (id) {
      var m = E.MISSION_BY[id], done = dm.got[id], li = document.createElement('li');
      if (done) li.className = 'is-done';
      li.appendChild(el('span', '', (done ? '✓ ' : '') + dmText(id)));
      li.appendChild(el('em', '', done ? t('dm.paid', { n: E.MISSION_COIN }) : dm.p[id] + ' / ' + m.n + ' · ' + t('dm.coin', { n: E.MISSION_COIN })));
      var bar = document.createElement('i'), fill = document.createElement('i');
      fill.style.width = Math.round(dm.p[id] / m.n * 100) + '%';
      bar.appendChild(fill); bar.setAttribute('aria-hidden', 'true');
      li.appendChild(bar);
      list.appendChild(li);
    });
    var left = dm.ids.filter(function (id) { return !dm.got[id]; }).length;
    $('dmBadge').hidden = !left; $('dmBadge').textContent = String(left);
    $('dmAll').textContent = dm.all ? t('dm.allDone') : t('dm.allReward', { n: E.MISSION_ALL });
  }

  /* ---------- weather: rolled before a battle, shown on the start card ---------- */
  var WX_ICON = { clear: '☀', rain: '☂', snow: '❄', wind: '≋', fog: '☁', lightning: '⚡' };
  function weatherIcon(id) { return WX_ICON[id] || ''; }
  var FIELD_ICON = { gate: '⛩', canyon: '⛰', night: '☾', snowfield: '❆', sea: '⚓', plain: '❀', forest: '♣', marsh: '≋' };
  var weather = { id: 'clear', wind: 0 };
  function rollWeather(r) {
    r = r || Math.random;
    weather = { id: E.WEATHER_ALL[Math.floor(r() * E.WEATHER_ALL.length)], wind: r() < 0.5 ? 0 : 1 };   // v1.6.0: lightning too
  }
  rollWeather();
  function weatherDesc() {
    var d = t('weather.' + weather.id + '.desc');
    if (weather.id === 'wind') d += ' · ' + t(weather.wind === 0 ? 'windMine' : 'windTheirs');
    return d;
  }
  function eventText(ev) {
    if (!ev) return '';
    return t('event.' + ev.type, { who: t(ev.side === 0 ? 'whoMine' : 'whoTheirs') });
  }
  /* v1.16.0: a stage a record from before already cleared stays open where it now sits on the map */
  function unlocked(n) {
    if (isEv(n)) return evOpen() && (n === routeOf(n).first || rec.stars[n - 1] > 0 || rec.stars[n] > 0);   // v1.18.0
    return n === 1 || rec.stars[n - 1] > 0 || rec.stars[n] > 0;
  }

  /* v1.16.0: open on the first place in route order that is open but not cleared yet (old saves move to new map spots).
     v1.18.0: the campaign and each 세력 사건 route keep their own pick; stageSel is the one the open tab shows */
  function firstOpen(from, to) {
    for (var k = from; k <= to; k++) if (unlocked(k) && !rec.stars[k]) return k;
    for (k = to; k > from; k--) if (unlocked(k)) return k;
    return from;
  }
  var mainSel = firstOpen(1, LAST), stageSel = mainSel;
  var evSel = { wei: firstOpen(ROUTES.wei.first, ROUTES.wei.last), wu: firstOpen(ROUTES.wu.first, ROUTES.wu.last) };
  function evMode() { return rec.tab === 'ev' && evOpen() && !!rec.fac; }
  function syncSel() { stageSel = evMode() ? evSel[rec.fac] : mainSel; }
  function pickSel(n) { if (isEv(n)) evSel[EV_BY[n].ev] = n; else mainSel = n; stageSel = n; }
  syncSel();

  /* ---------- pixel sprites ---------- */
  var FW = U.FRAME_W, FH = U.FRAME_H;   // 96 × 68 (v1.3.0 HD pixel art, 1 art pixel = 1 CSS pixel)
  var frameCache = {};
  function frames(id, nation) {
    var key = id + '|' + nation;
    if (!frameCache[key]) frameCache[key] = U.buildFrames(U.BY_ID[id], nation);
    return frameCache[key];
  }
  var spriteCache = {};
  /* one frame as an offscreen canvas at `px` device pixels per art pixel */
  function sprite(id, nation, kind, flip, px, look) {
    var tc = toonSprite(id, nation, kind, flip, px, look);
    if (tc) return tc;
    var key = id + '|' + nation + '|' + kind + '|' + (flip ? 1 : 0) + '|' + px;
    var c = spriteCache[key];
    if (c) return c;
    var fr = frames(id, nation)[kind];
    c = document.createElement('canvas');
    c.width = FW * px; c.height = FH * px;
    var g = c.getContext('2d');
    for (var y = 0; y < fr.length; y++) {
      var row = fr[y];
      for (var x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        g.fillStyle = row[x];
        g.fillRect((flip ? FW - 1 - x : x) * px, y * px, px, px);
      }
    }
    spriteCache[key] = c;
    return c;
  }
  /* the same frame in solid white: one blink when a unit is hit.
     v1.12.1: tone 'r' is the same frame tinted warm red, kept half see-through so the figure still reads */
  function spriteFlash(id, nation, kind, flip, px, look, tone) {
    var base = sprite(id, nation, kind, flip, px, look);
    var key = (base.toon ? 't|' : '') + id + '|' + nation + '|' + kind + '|' + (flip ? 1 : 0) + '|' + px + '|' + (look || 0) + '|' + (tone === 'r' ? 'r' : 'w');
    var c = spriteCache[key];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = base.width; c.height = base.height;
    var g = c.getContext('2d');
    g.drawImage(base, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = tone === 'r' ? 'rgba(255, 92, 60, .42)' : '#FFFFFF';
    g.fillRect(0, 0, c.width, c.height);
    spriteCache[key] = c;
    return c;
  }
  /* v1.12.1: blows that land again and again (황개's whip, a burn ticking, several foes on one) used to keep the
     target solid white the whole time. Now a unit blinks white at most once every HIT_GAP seconds, for HIT_WHITE
     seconds; a blow in between gives a short, light red tint, so the figure stays readable under a flurry. */
  var HIT_WHITE = 0.08, HIT_GAP = 0.45, HIT_RED = 0.07;
  function hitTone(u) {
    if (u.dead) return null;
    var t = battle ? battle.t : 0, h = u.hurt || 0;
    if (h > (u._hz || 0) + 1e-6) {   // a new blow (hurt jumps back up to full)
      if (t >= (u._hwNext || 0)) { u._hwEnd = t + HIT_WHITE; u._hwNext = t + HIT_GAP; }
      else u._hrEnd = t + HIT_RED;
    }
    u._hz = h;
    if (t < (u._hwEnd || 0)) return 'w';
    if (t < (u._hrEnd || 0)) return 'r';
    return null;
  }
  function dpr() { return Math.max(1, Math.min(3, window.devicePixelRatio || 1)); }

  /* ---------- v1.4.0 toon clay art (toon.js) ----------
     The SVG drawings load as images; until they are ready (or if they fail) the pixel
     sprites above stay on screen, so the game never waits for the art. */
  var TOON = window.SamgukToon || null;
  var TB = TOON ? TOON.UNIT_BOX : null;
  var TK = 0.78, TH = 100, TFEET = 84;  // art scale, frame height, feet line in toon units (v1.5.0: 0.6 → 0.78, bigger on the field)
  /* the art arrives a moment after the page: swap it in wherever pixel art stands in for it */
  function toonArrived() {
    spriteCache = {}; castleC = {}; groundKey = '';
    var olds = document.querySelectorAll('canvas[data-unit]');
    for (var i = 0; i < olds.length; i++) {
      var a = olds[i].getAttribute('data-unit').split('|');
      var nc = unitCanvas(a[0], a[1], a[2], a[3] === '1', +a[4], a[5] === '1');
      if (nc.hasAttribute('data-unit')) continue;   // still loading or failed: keep the pixel one
      olds[i].parentNode.replaceChild(nc, olds[i]);
    }
    var faces = document.querySelectorAll('canvas[data-portrait]');   // a new look (level-up) may still be loading
    for (var j = 0; j < faces.length; j++) {
      var f = faces[j].getAttribute('data-portrait').split('|');
      var nf = portrait(f[0], f[1], +f[2], f[3]);
      if (!nf.hasAttribute('data-portrait')) faces[j].parentNode.replaceChild(nf, faces[j]);
    }
    if (battle) draw();
  }
  function toonPreload() {
    if (!TOON) return;
    U.UNITS.forEach(function (d) {
      var nats = d.nation === 'any' ? ['shu', 'wei', 'wu'] : [d.nation];
      /* v1.15.0: 20 soldiers now, so the three dress-up looks are drawn ahead only for soldiers in hand (the others when first seen) */
      var looks = d.tier !== 'soldier' ? [3] : rec.owned[d.id] || FREE_SOLDIERS.indexOf(d.id) >= 0 ? [1, 2, 3] : [1];
      if (awake(d.id)) looks = d.tier !== 'soldier' ? [4] : looks.concat(4);
      nats.forEach(function (n) { looks.forEach(function (lk) { TOON.unit(d.id, n, lk); }); });
    });
    ['gate', 'canyon', 'night', 'snow'].forEach(function (f) { TOON.ground(f, LW, LH, 'shu'); });
    TOON.onLoad(toonArrived);
  }
  /* soldiers dress up with level (1-3 plain, 4-6 veteran, 7+ elite); heroes always full gear.
     Look 4 is 각성, the max level, for both. */
  /* v1.31.0: look 5 is 진화 완성 (Lv10 and ★3): each hero's own final form (toon.js EVO) */
  function lookOf(lv, star) { return lv >= E.LV_MAX ? (star >= E.STAR_MAX ? 5 : 4) : lv >= 7 ? 3 : lv >= 4 ? 2 : 1; }
  /* v1.33.3 (대표님 "진화하면 배경이라도 바뀌게, 1·2·3단계 다른 색으로, 대신 전설이 더 화려하게 순차적으로"):
     the evolution step of a held unit (★ for heroes, the line step for soldiers) and its grade, as card classes */
  function evoN(id) {
    if (!rec.owned[id]) return 0;
    var d = U.BY_ID[id];
    if (d.tier === 'soldier') { var at = U.lineOf(id); return at ? Math.min(3, at.step) : 0; }
    return starOf(id);
  }
  function evoCls(id) { var n = evoN(id); return n ? ' evo-' + n + ' evo-t-' + U.BY_ID[id].tier : ''; }
  function lastStage(id) { var at = U.lineOf(id); return !at || at.step === U.LINES[at.line].length - 1; }
  function awake(id) { return lvOf(id) >= E.LV_MAX && lastStage(id); }   // v1.31.0: a soldier awakens only at its line's last stage
  function lookFor(id, lv, star) { var lk = lookOf(lv, star); return lk >= 4 && !lastStage(id) ? 3 : lk; }
  function lineHead(line) {   // the stage of this line that marches (and shows in the codex and the bench)
    var L = U.LINES[line], v = rec.lineSel && rec.lineSel[line];
    if (v && rec.owned[v]) return v;
    for (var i = L.length - 1; i >= 0; i--) if (rec.owned[L[i]]) return L[i];
    return L[0];
  }
  function lineCard(d) { var at = d.tier === 'soldier' && U.lineOf(d.id); return !at || lineHead(at.line) === d.id; }
  function setLineStage(id) {   // march with this stage of its line: it takes the place of any other stage in the line-up
    var at = U.lineOf(id); if (!at || !rec.owned[id]) return;
    rec.lineSel[at.line] = id;
    [rec.team, draft].forEach(function (tm) { for (var i = 0; i < tm.length; i++) { var o = U.lineOf(tm[i]); if (o && o.line === at.line && tm[i] !== id) tm[i] = id; } });
    rec.leads = rec.leads.filter(function (x) { return rec.team.indexOf(x) >= 0; });
    saveRec();
  }
  function toonImg(id, nation, look) {
    if (!TOON) return null;
    var d = U.BY_ID[id];
    var lk = look || lookFor(id, lvOf(id), starOf(id));
    if (d.tier !== 'soldier') lk = lk >= 4 ? lk : 3;
    var im = TOON.unit(id, nation, lk);
    return TOON.ready(im) ? im : null;
  }
  /* one battle frame, FW × TH art pixels, feet two pixels above the bottom like the pixel frames */
  function toonSprite(id, nation, kind, flip, px, look) {
    var im = toonImg(id, nation, look);
    if (!im) return null;
    var key = 't|' + id + '|' + nation + '|' + kind + '|' + (flip ? 1 : 0) + '|' + px + '|' + (look || 0);
    var c = spriteCache[key];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = FW * px; c.height = TH * px;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    var k = TK * px, fx0 = FW / 2 * px, fy0 = (TH - 2) * px;
    g.translate(fx0, fy0);
    if (flip) g.scale(-1, 1);
    /* poses without extra drawings: a bob for walking, a lean into the swing */
    if (kind === 'walk') { g.translate(0, -2 * px); g.rotate(0.05); }
    else if (kind === 'walk2') g.rotate(-0.05);
    else if (kind === 'attack') { g.translate(4 * px, 0); g.rotate(0.16); }
    var cx = 32;   // the body's middle in toon units
    g.drawImage(im, (TB.x - cx) * k, (TB.y - TFEET) * k, TB.w * k, TB.h * k);
    c.toon = true;
    spriteCache[key] = c;
    return c;
  }
  /* a DOM canvas showing one unit: the card window (68×56 art pixels around
     the body, so cards keep their size) or the whole 96×68 frame */
  var CARD_WIN = { x: 14, y: 10, w: 68, h: 56 }, WHOLE_WIN = { x: 0, y: 0, w: FW, h: FH };
  function unitCanvas(id, nation, kind, flip, cssPx, whole) {
    var css = cssPx || 1, win = whole ? WHOLE_WIN : CARD_WIN;
    var px = Math.max(1, Math.round(css * dpr()));
    var c = document.createElement('canvas');
    c.width = win.w * px; c.height = win.h * px;
    c.style.width = (win.w * css) + 'px';
    c.style.height = (win.h * css) + 'px';
    c.setAttribute('aria-hidden', 'true');
    var g = c.getContext('2d');
    var im = toonImg(id, nation);
    if (!im && TOON) c.setAttribute('data-unit', [id, nation, kind, flip ? 1 : 0, css, whole ? 1 : 0].join('|'));
    if (im) {
      /* the toon figure from the helmet plume to the base, fitted to the window and stood on its bottom */
      g.imageSmoothingEnabled = true;
      /* v1.5.0: crop to the figure (helmet to belt on cards, plume to base when whole) so it fills the
         window; a long weapon may run off the side, the face and armour are what tell heroes apart */
      var top = whole ? -24 : -12, bot = whole ? 88 : 62, k2 = Math.min(win.w * px / (whole ? TB.w : 60), win.h * px / (bot - top));
      var dw2 = TB.w * k2, dh2 = TB.h * k2;
      g.translate(win.w * px / 2, 0);
      if (flip) g.scale(-1, 1);
      if (kind === 'attack') { g.translate(0, win.h * px); g.rotate(0.12); g.translate(0, -win.h * px); }
      g.drawImage(im, -dw2 / 2, win.h * px - (bot - TB.y) * k2, dw2, dh2);
      return c;
    }
    g.imageSmoothingEnabled = false;
    var sx = flip ? FW - win.x - win.w : win.x;
    g.drawImage(sprite(id, nation, kind, flip, px), sx * px, win.y * px, win.w * px, win.h * px, 0, 0, win.w * px, win.h * px);
    return c;
  }
  /* v1.6.0: a square picture of the whole figure, helmet to boots filling the height (gacha results) */
  function bigCanvas(id, nation, css) {
    var px = Math.max(1, Math.round(css * dpr()));
    var c = document.createElement('canvas');
    c.width = c.height = px;
    c.style.width = c.style.height = css + 'px';
    c.setAttribute('aria-hidden', 'true');
    var im = toonImg(id, nation);
    if (!im) return unitCanvas(id, nation, 'idle', false, css / 68 * 1.4);
    var g = c.getContext('2d'), top = -16, bot = 64, k = px / (bot - top);
    g.imageSmoothingEnabled = true;
    g.drawImage(im, px / 2 - TB.w * k / 2, (TB.y - top) * k, TB.w * k, TB.h * k);
    return c;
  }
  function natOf(id, team) {
    var d = U.BY_ID[id];
    return d.nation === 'any' ? E.soldierNation(team || rec.team, 'shu') : d.nation;
  }

  /* ---------- screens ---------- */
  var screens = { start: $('startScreen'), roster: $('rosterScreen'), prep: $('prepScreen'), gacha: $('gachaScreen'), scheme: $('schemeScreen'), camp: $('campScreen'), sub: $('subScreen'), set: $('setScreen'), play: $('playScreen'), result: $('resultPanel') };
  var current = 'start';
  function show(name) {
    var prev = current;
    current = name;
    for (var k in screens) screens[k].hidden = k !== name;
    app.classList.toggle('is-play', name === 'play');
    ['start', 'result', 'prep', 'roster', 'gacha', 'scheme', 'camp', 'sub', 'set'].forEach(function (k) { app.classList.toggle('is-' + k, name === k); });
    if (name !== 'prep') popClose();
    if (name !== 'start') mapPeekHide();
    if (name === 'start') { renderStart(); startMap(); } else stopMap();
    if (name === 'camp') reflectUp();
    if (name === 'camp' || name === 'sub') reflectCoins();
    if (name !== 'play' && name !== 'result' && name !== prev) sfx('tap');
    if (A) A.music(name === 'play' ? 'battle' : 'lobby', name === 'result' ? 2.2 : 0);
    window.scrollTo(0, 0);
    histSync();
  }

  /* v1.33.0 (대표님 "폰에서 취소 버튼 누르면 게임 안 꺼지고 뒤로 가게"): off the start screen the page holds one history
     entry, so the phone's back button (and the browser's) goes back a screen instead of leaving the game: an open card
     closes first, a battle pauses, any other screen goes back the way its own back button does. */
  var histOn = !!(window.history && history.pushState), histHeld = false, histSkip = false;
  function histPush() { try { history.pushState({ samguk: 1 }, ''); histHeld = true; } catch (e) { histOn = false; } }
  function histSync() {
    if (!histOn) return;
    if (current !== 'start' && !histHeld) histPush();
    else if (current === 'start' && histHeld) { histHeld = false; histSkip = true; try { history.back(); } catch (e) { histSkip = false; } }
  }
  function goBack() {
    var aw = document.querySelector('.aw-ov .aw-ok');
    if (aw) { aw.click(); return; }
    if ($('sceneOv') && !$('sceneOv').hidden) { $('sceneSkip').click(); return; }
    if (opvOn) { $('opvSkip').click(); return; }   // v1.37.0
    if (current === 'play') { if (!paused && battle && !battle.over) setPaused(true); return; }
    var b = { roster: 'rosterBack', gacha: 'gachaBack', prep: 'prepBack', scheme: 'schemeBack', camp: 'campBack', sub: 'subBack', set: 'setBack', result: 'homeBtn' }[current];
    if (b && $(b)) $(b).click(); else show('start');
  }
  window.addEventListener('popstate', function () {
    if (histSkip) { histSkip = false; return; }
    if (!histHeld) return;
    histHeld = false;
    goBack();
    if (current !== 'start' && !histHeld) histPush();
  });

  /* ---------- sound ---------- */
  var soundBtn = $('soundBtn');
  function reflectSound() {
    if (A) A.setMuted(rec.muted);
    soundBtn.classList.toggle('is-muted', rec.muted);
    soundBtn.setAttribute('aria-pressed', rec.muted ? 'false' : 'true');
    soundBtn.setAttribute('aria-label', t(rec.muted ? 'a11y.soundOn' : 'a11y.soundOff'));
    $('pSoundBtn').setAttribute('aria-pressed', rec.muted ? 'false' : 'true');
  }
  soundBtn.addEventListener('click', function () { rec.muted = !rec.muted; saveRec(); reflectSound(); if (A && !rec.muted) { A.unlock(); sfx('tap'); } });
  /* v1.11.0: vibration has its own switch, so a quiet phone can still feel the hits */
  var vibeBtn = $('vibeBtn'), CAN_BUZZ = typeof navigator.vibrate === 'function';
  function reflectVibe() {
    vibeBtn.hidden = !CAN_BUZZ; $('vibeRow').hidden = !CAN_BUZZ;
    vibeBtn.classList.toggle('is-muted', rec.buzzOff);
    vibeBtn.setAttribute('aria-pressed', rec.buzzOff ? 'false' : 'true');
    vibeBtn.setAttribute('aria-label', t(rec.buzzOff ? 'a11y.vibeOn' : 'a11y.vibeOff'));
    $('pVibeBtn').hidden = !CAN_BUZZ;
    $('pVibeBtn').setAttribute('aria-pressed', rec.buzzOff ? 'false' : 'true');
  }
  vibeBtn.addEventListener('click', function () { rec.buzzOff = !rec.buzzOff; saveRec(); reflectVibe(); if (!rec.buzzOff) buzz(20); });
  /* v1.31.0 전체화면: the whole page goes full screen and back (Fullscreen API, webkit prefix for older Android).
     iPhone Safari has no such API: the button stays and says how to open the game edge to edge from the home screen.
     Opened from the home screen (standalone) it is already full screen, so both buttons hide. */
  var fsBtn = $('fsBtn'), pFsBtn = $('pFsBtn'), DOCEL = document.documentElement;
  var FS_API = !!(DOCEL.requestFullscreen || DOCEL.webkitRequestFullscreen) && document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false;
  var STANDALONE = (window.matchMedia && window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) || navigator.standalone === true;
  function fsNow() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function reflectFs() {
    var on = fsNow();
    fsBtn.hidden = STANDALONE && !on; $('fsRow').hidden = fsBtn.hidden;
    pFsBtn.hidden = !FS_API || (STANDALONE && !on);
    fsBtn.classList.toggle('is-muted', on);   // .is-muted swaps to the second icon (shrink)
    fsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    fsBtn.setAttribute('aria-label', t(on ? 'a11y.fsOff' : 'a11y.fsOn'));
    pFsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function toggleFs() {
    if (!FS_API) { mapToast(t('fsHint')); return; }
    try {
      if (fsNow()) { var x = document.exitFullscreen || document.webkitExitFullscreen; if (x) { var r = x.call(document); if (r && r.catch) r.catch(function () {}); } }
      else { var q = DOCEL.requestFullscreen || DOCEL.webkitRequestFullscreen; var p = q.call(DOCEL, { navigationUI: 'hide' }); if (p && p.catch) p.catch(function () { reflectFs(); }); }
    } catch (e) { reflectFs(); }
  }
  fsBtn.addEventListener('click', toggleFs);
  pFsBtn.addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', reflectFs);
  document.addEventListener('webkitfullscreenchange', reflectFs);
  function sfx(name, arg) { if (A && !rec.muted && A[name]) A[name](arg); }

  /* ---------- start ---------- */
  function starText(n) { var s = ''; for (var i = 1; i <= 3; i++) s += i <= n ? '★' : '☆'; return s; }

  function renderSlots(box, team, onTap) {
    box.textContent = '';
    for (var i = 0; i < E.TEAM_MAX; i++) {
      var id = team[i];
      var b = document.createElement('button');
      b.type = 'button';
      if (id) {
        var d = U.BY_ID[id];
        b.className = 'slot nat-' + d.nation + (awake(id) ? ' is-awake' : '') + evoCls(id);
        b.appendChild(framed(unitCanvas(id, natOf(id, team), 'idle', true)));
        b.appendChild(nameTag(id));
        b.setAttribute('aria-label', t('a11y.slot', { n: i + 1, name: nm(d) }));
        (function (uid, tm) { tipOn(b, function () { return unitTip(uid, natOf(uid, tm)); }); })(id, team);
      } else {
        b.className = 'slot slot--empty';
        b.appendChild(el('span', 'slot-plus', '+'));
        b.appendChild(el('b', '', t('slotEmpty')));
        b.setAttribute('aria-label', t('a11y.slotEmpty', { n: i + 1 }));
      }
      (function (idx) { b.addEventListener('click', function () { onTap(idx); }); })(i);
      box.appendChild(b);
    }
  }

  /* 도감 모음 보너스: counted from the units held, so the save keeps no new field */
  function heldCount() { return U.UNITS.filter(function (d) { return rec.owned[d.id]; }).length; }
  function collectPct() { return Math.round(E.collectBonus(heldCount()) * 100); }
  function collectText() {
    var n = heldCount(), pct = collectPct(), max = Math.round(E.COLLECT_MAX * 100);
    if (pct >= max) return t('collectMax', { p: pct });
    return t('collectLine', { p: pct, n: E.COLLECT_EVERY - n % E.COLLECT_EVERY, q: pct + Math.round(E.COLLECT_STEP * 100), max: max });
  }
  /* v1.10.0: the codex line is a progress bar (how many of the cast you hold) with a count per tier */
  function renderCodex() {
    var by = { legend: [0, 0], hero: [0, 0], rare: [0, 0], common: [0, 0], soldier: [0, 0] }, cc = castCount(), got = cc.got;
    U.UNITS.forEach(function (d) {
      var have = !!rec.owned[d.id];   // v1.15.0: soldiers are trained now, so they count only when held
      if (d.tier !== 'soldier' && by[d.tier]) { by[d.tier][1]++; if (have) by[d.tier][0]++; }
    });
    by.soldier = [cc.line, cc.lineAll];   // v1.31.0: a soldier line counts once
    $('codexCount').textContent = got + ' / ' + cc.all;
    $('codexFill').style.width = Math.round(got / cc.all * 100) + '%';
    var tw = $('codexTiers'); tw.textContent = '';
    ['legend', 'hero', 'rare', 'common', 'soldier'].forEach(function (k) {
      var c = el('span', 'cx-t cx-t--' + k);
      c.appendChild(el('i', '', ''));
      c.appendChild(document.createTextNode(lbl(U.TIERS[k]) + ' ' + by[k][0] + '/' + by[k][1]));
      tw.appendChild(c);
    });
    $('codexBonus').textContent = collectText();
    $('codexBtn').setAttribute('aria-label', t('codexAria', { a: got, b: cc.all }) + ' · ' + t('castTotal', { a: cc.hero, b: cc.heroAll, c: cc.line, d: cc.lineAll }) + ' · ' + collectText());
  }
  function renderAdmin() {
    var bar = $('adminBar');
    bar.hidden = !ADMIN;
    if (!ADMIN) return;
    /* v1.11.1: the bar is built in the current language, so rebuild it when KO/EN changes */
    if (bar.firstChild && bar.getAttribute('data-lang') !== lang()) { while (bar.firstChild) bar.removeChild(bar.firstChild); }
    if (!bar.firstChild) {
      bar.setAttribute('data-lang', lang());
      var badge = el('span', 'adm-badge', t('admin.badge')); bar.appendChild(badge);
      bar.appendChild(el('p', 'adm-note', t('admin.note')));
      var row = el('div', 'adm-row');
      var mk = function (id, label, opts, cur, on) {
        var lab = el('label', 'adm-f'); lab.appendChild(el('span', '', label));
        var sel = el('select'); sel.id = id;
        opts.forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; sel.appendChild(op); });
        sel.value = cur; sel.addEventListener('change', function () { on(sel.value); renderStart(); });
        lab.appendChild(sel); row.appendChild(lab);
      };
      mk('admWx', t('admin.wx'), E.WEATHER_ALL.map(function (w) { return [w, weatherIcon(w) + ' ' + t('weather.' + w)]; }), weather.id,
        function (v) { weather = { id: v, wind: 0 }; });
      mk('admField', t('admin.field'), [['', t('admin.stageField')]].concat(E.FIELD_IDS.map(function (f) { return [f, FIELD_ICON[f] + ' ' + t('field.' + f)]; })), ADMIN.field,
        function (v) { ADMIN.field = v; });
      /* v1.13.0: try any of the ten keep shapes (never saved, like everything here) */
      mk('admKeep', t('admin.keep'), Object.keys(E.KEEP).map(function (k) { return [k, 'Lv' + k + ' ' + keepName(+k)]; }), String(rec.keep),
        function (v) { rec.keep = +v; });
      var fl = el('label', 'adm-chk'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = ADMIN.food;
      cb.addEventListener('change', function () { ADMIN.food = cb.checked; });
      fl.appendChild(cb); fl.appendChild(el('span', '', t('admin.food'))); row.appendChild(fl);
      bar.appendChild(row);
      var acts = el('div', 'adm-row');
      var mx = el('button', 'adm-act', t('admin.maxAll')); mx.type = 'button'; mx.addEventListener('click', adminMaxAll); acts.appendChild(mx);
      var fr = el('button', 'adm-act', t('admin.fresh')); fr.type = 'button'; fr.addEventListener('click', adminFresh); acts.appendChild(fr);
      bar.appendChild(acts);
      var out = el('button', 'adm-out', t('admin.leave')); out.type = 'button'; out.addEventListener('click', leaveAdmin);
      bar.appendChild(out);
    }
    $('admWx').value = weather.id;
    $('admField').value = ADMIN.field;
    $('admKeep').value = String(rec.keep);
  }
  /* v1.16.0 역사 지도 (SVG, drawn in code, no picture files): paper, rivers, lakes, hills, and the march route
     (solid where cleared). v1.23.0: every map is a real projection (proj), each place is a small castle on its
     real spot (GEO), the route joins the castles and a dotted pin joins each castle to its button */
  var SVGNS = 'http://www.w3.org/2000/svg', mapDrawn = 0;
  function sv(tag, at) { var e = document.createElementNS(SVGNS, tag); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function smooth(pts) {   // a soft line through the points (Catmull-Rom as cubic Béziers)
    var d = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0] + ' ' + p2[1];
    }
    return d;
  }
  var MAP1 = {   // v1.23.0 chapter 1: the Central Plain from Guandu down to the Yangtze, Chibi and Hefei
    proj: { lon: 114.87, lat: 32.215, k: 49.12 },
    rivers: [
      { w: 7, pts: [[-6, -70], [-2, 4], [-10, 70], [27, 65], [61, 61], [102, 56], [131, 57], [160, 58], [185, 38], [227, 9], [269, -25]] },   // 황하
      { w: 4, pts: [[115, 181], [144, 181], [169, 178], [198, 176], [235, 169], [260, 156], [285, 154], [310, 147], [335, 137], [360, 132]] },   // 회수
      { w: 5, pts: [[-35, 165], [-6, 164], [27, 171], [44, 178], [67, 198], [77, 220], [86, 242], [100, 262], [123, 269], [155, 271]] },   // 한수
      { w: 9, pts: [[-27, 246], [-8, 248], [7, 258], [19, 259], [31, 264], [38, 279], [52, 284], [69, 285], [79, 311], [98, 309], [109, 325], [127, 306], [144, 287], [156, 271], [181, 280], [190, 289], [210, 306], [227, 313], [252, 299], [271, 274], [302, 255], [325, 232], [331, 215], [342, 197], [370, 190]] }    // 장강
    ],
    lakes: [[98, 336, 17, 14], [237, 343, 12, 19], [291, 223, 9, 5]],
    hills: [[27, 117], [61, 124], [102, 176], [119, 188], [165, 220], [169, 232], [202, 245], [221, 250], [239, 255]],
    fields: [[185, 102, 54, 27], [86, 269, 25, 15], [277, 186, 25, 15]],
    names: [['river.he', 235, 26], ['river.huai', 325, 119], ['river.han', 105, 241], ['river.jiang', 330, 196]]
  };
  var MAP2 = {   // v1.23.0 chapter 2: Hanzhong under the Qinling, the Han down to Fancheng, the Yangtze out of the Three Gorges
    proj: { lon: 108.945, lat: 32.315, k: 47.4 },
    rivers: [
      { w: 7, pts: [[238, -56], [242, 15], [234, 79], [270, 75], [302, 70], [342, 65], [370, 67]] },   // 황하
      { w: 4, pts: [[354, 186], [382, 186]] },   // 회수
      { w: 5, pts: [[70, 148], [90, 153], [102, 154], [126, 153], [154, 165], [182, 173], [210, 171], [238, 169], [270, 176], [286, 184], [308, 203], [318, 224], [326, 245], [340, 264], [362, 271], [394, 273]] },   // 한수
      { w: 9, pts: [[6, 357], [38, 352], [62, 328], [84, 321], [118, 313], [142, 286], [158, 262], [182, 252], [202, 251], [218, 249], [236, 251], [250, 260], [262, 261], [274, 267], [280, 281], [294, 286], [310, 286], [320, 312], [338, 309], [348, 325], [366, 307], [382, 288]] },   // 장강
      { w: 6, pts: [[-18, 58], [6, 63], [22, 70], [34, 75], [50, 84], [78, 91], [108, 93], [132, 97], [150, 101], [170, 94], [202, 86], [234, 82]] },   // 위수
      { w: 5, pts: [[82, 108], [78, 129], [68, 142], [60, 165], [55, 185], [54, 191], [59, 218], [62, 226], [66, 262], [73, 300], [84, 321]] },   // 가릉강
      { w: 3, pts: [[30, 101], [42, 115], [52, 128], [68, 142]] },   // 서한수
      { w: 3, pts: [[-22, 110], [-3, 121], [19, 139], [18, 158], [34, 176], [54, 191]] },   // 백룡강
      { w: 3, pts: [[138, 205], [122, 229], [106, 252], [94, 276], [78, 295], [73, 300]] },   // 거강
      { w: 3, pts: [[-18, 319], [6, 357]] },   // 민강
      { w: 3, pts: [[10, 186], [10, 229], [22, 252], [46, 276], [73, 300]] }    // 부강
    ],
    lakes: [[338, 335, 17, 13]],
    hills: [[134, 120], [154, 120], [174, 120], [202, 117], [230, 115], [146, 203], [166, 210], [190, 212], [214, 214], [206, 240], [270, 124], [302, 131], [334, 136], [342, 181], [26, 198]],
    fields: [[326, 271, 24, 14], [166, 90, 28, 8], [-14, 267, 20, 17], [106, 152, 16, 8]],
    names: [['river.han', 182, 197], ['river.jialing', 82, 341], ['river.jiang', 182, 238], ['mount.qinling', 250, 89]]
  };
  var MAP3 = {   // v1.23.0 chapter 3: the Wei River valley from Longxi to Wuzhangyuan, Qishan and the Qinling
    proj: { lon: 106.135, lat: 34, k: 103.97 },
    rivers: [
      { w: 5, pts: [[186, 273], [229, 284], [255, 287], [306, 284], [367, 310], [427, 327]] },   // 한수
      { w: 6, pts: [[-4, 76], [48, 86], [82, 102], [108, 112], [143, 133], [203, 148], [267, 152], [319, 161], [358, 169], [401, 156]] },   // 위수
      { w: 5, pts: [[211, 185], [203, 232], [181, 260], [164, 310], [154, 353], [151, 367], [162, 426]] },   // 가릉강
      { w: 3, pts: [[99, 169], [125, 200], [147, 230], [181, 260]] },   // 서한수
      { w: 3, pts: [[-13, 190], [28, 213], [75, 252], [74, 294], [108, 336], [151, 367]] },   // 백룡강
      { w: 3, pts: [[56, 356], [56, 450]] }    // 부강
    ],
    lakes: [],
    hills: [[48, 190], [115, 190], [137, 190], [160, 190], [186, 197], [211, 204], [237, 211], [324, 211], [345, 211], [220, 356], [242, 362], [263, 367], [285, 372], [13, 356], [190, 34], [137, 368], [160, 362]],
    fields: [[392, 146, 60, 12], [263, 281, 34, 8]],
    names: [['river.wei', 179, 166], ['river.han', 318, 313], ['mount.qishan', 128, 202], ['mount.qinling', 325, 241]]
  };
  var MAP4 = {   // v1.23.0 chapter 4: Longxi and the Tao in the west, Hanzhong in the east, Jiange and Mianzhu in the south
    proj: { lon: 105.775, lat: 33.36, k: 63.2 },
    rivers: [
      { w: 7, pts: [[49, 29], [76, 17], [113, -15]] },   // 황하
      { w: 5, pts: [[202, 200], [229, 206], [245, 208], [276, 206], [313, 222], [350, 233], [387, 230]] },   // 한수
      { w: 9, pts: [[266, 420], [297, 383], [319, 352], [350, 339], [377, 337]] },   // 장강
      { w: 6, pts: [[86, 80], [118, 86], [139, 96], [155, 102], [176, 115], [213, 124], [253, 126], [284, 132], [308, 137], [334, 129], [377, 118]] },   // 위수
      { w: 5, pts: [[218, 146], [213, 175], [200, 192], [189, 222], [183, 249], [181, 257], [188, 293], [192, 304], [197, 352], [206, 402]] },   // 가릉강
      { w: 5, pts: [[44, 112], [65, 118], [88, 122], [86, 93], [81, 71], [79, 61], [60, 39], [49, 29]] },   // 조수
      { w: 3, pts: [[150, 137], [165, 156], [179, 174], [200, 192]] },   // 서한수
      { w: 3, pts: [[81, 150], [106, 163], [135, 187], [134, 213], [155, 238], [181, 257]] },   // 백룡강
      { w: 3, pts: [[292, 276], [271, 308], [250, 339], [234, 371], [213, 396]] },   // 거강
      { w: 3, pts: [[65, 282], [66, 339], [76, 377], [86, 428]] },   // 민강
      { w: 3, pts: [[123, 251], [123, 308], [139, 339], [171, 371], [206, 402]] }    // 부강
    ],
    lakes: [],
    hills: [[164, 150], [187, 150], [210, 156], [234, 162], [260, 162], [287, 162], [313, 162], [340, 162], [224, 251], [250, 257], [276, 263], [303, 273], [329, 282], [81, 219], [97, 251], [205, 55], [144, 266]],
    fields: [[329, 123, 37, 8], [92, 358, 26, 22], [250, 205, 21, 8]],
    names: [['river.tao', 4, 113], ['river.wei', 253, 104], ['river.jialing', 204, 370], ['mount.jianmen', 207, 284]]
  };
  var MAP5 = {   // v1.23.0 chapter 5: the Yangtze from Baidi (Yong'an) down to Jianye
    proj: { lon: 114.16, lat: 31.11, k: 32.57 },
    rivers: [
      { w: 7, pts: [[75, -18], [78, 31], [72, 75], [97, 71], [120, 68], [148, 65], [167, 66], [187, 67], [203, 54], [231, 34], [259, 11]] },   // 황하
      { w: 4, pts: [[156, 148], [176, 148], [192, 146], [212, 145], [237, 140], [254, 132], [270, 130], [287, 125], [304, 119], [321, 115]] },   // 회수
      { w: 5, pts: [[-20, 126], [-3, 125], [17, 133], [36, 139], [56, 138], [75, 137], [97, 141], [109, 146], [124, 159], [131, 174], [136, 189], [146, 202], [162, 207], [183, 208]] },   // 한수
      { w: 9, pts: [[-32, 240], [-9, 235], [8, 216], [19, 200], [36, 194], [50, 193], [61, 191], [74, 193], [84, 199], [92, 199], [100, 203], [104, 213], [114, 216], [125, 217], [132, 234], [145, 233], [152, 243], [164, 231], [176, 218], [184, 208], [201, 214], [206, 220], [220, 231], [231, 235], [248, 226], [261, 210], [282, 197], [297, 182], [301, 171], [309, 159], [328, 154], [351, 161], [371, 169]] },   // 장강
      { w: 6, pts: [[-15, 84], [1, 87], [14, 89], [28, 85], [50, 80], [72, 76]] }    // 위수
    ],
    lakes: [[145, 251, 12, 9], [238, 255, 8, 12], [275, 176, 6, 4]],
    hills: [[70, 99], [58, 168], [97, 106], [120, 111], [142, 114], [148, 145], [170, 161], [240, 197]],
    fields: [[203, 96, 36, 18], [136, 207, 17, 10], [25, 82, 20, 8], [265, 151, 17, 10]],
    names: [['river.jiang', 274, 226], ['river.han', 102, 121], ['mount.wushan', 44, 268], ['lake.dongting', 175, 275]]
  };
  var MAPEW = {   // v1.23.0 Wei's road (세력 사건): Changban, Chibi and Ruxu in the east, Dingjun and Jieting in the west
    proj: { lon: 111.85, lat: 32.465, k: 24.87 },
    rivers: [
      { w: 7, pts: [[1, 105], [11, 100], [26, 87], [57, 65], [99, 52], [150, 65], [152, 102], [147, 136], [166, 133], [183, 131], [204, 128], [219, 129], [234, 129], [246, 119], [267, 105], [288, 87]] },   // 황하
      { w: 4, pts: [[210, 192], [225, 192], [238, 190], [252, 189], [271, 185], [284, 179], [296, 178], [309, 174], [322, 169], [334, 167]] },   // 회수
      { w: 5, pts: [[61, 172], [72, 174], [78, 175], [91, 174], [106, 180], [120, 185], [135, 184], [150, 183], [166, 187], [175, 190], [186, 200], [192, 212], [196, 223], [203, 233], [215, 236], [231, 237]] },   // 한수
      { w: 9, pts: [[28, 281], [45, 279], [57, 266], [69, 262], [87, 258], [99, 244], [108, 231], [120, 226], [131, 226], [139, 225], [149, 226], [156, 230], [162, 231], [168, 234], [172, 241], [179, 244], [187, 244], [193, 258], [202, 256], [207, 264], [217, 255], [225, 245], [231, 237], [244, 242], [248, 246], [259, 255], [267, 258], [280, 251], [289, 239], [305, 229], [317, 218], [320, 209], [325, 200], [339, 196], [357, 202], [372, 208]] },   // 장강
      { w: 6, pts: [[15, 124], [28, 127], [36, 131], [43, 133], [51, 138], [66, 142], [81, 143], [94, 145], [103, 147], [114, 144], [131, 139], [147, 137]] },   // 위수
      { w: 5, pts: [[68, 151], [66, 162], [60, 168], [56, 180], [54, 191], [53, 194], [56, 208], [57, 213], [59, 231], [63, 251], [69, 262]] },   // 가릉강
      { w: 5, pts: [[-2, 137], [7, 139], [16, 141], [15, 129], [13, 121], [12, 117], [5, 108], [1, 105]] },   // 조수
      { w: 3, pts: [[40, 147], [47, 154], [52, 161], [60, 168]] },   // 서한수
      { w: 3, pts: [[13, 152], [23, 157], [35, 167], [34, 177], [43, 187], [53, 194]] },   // 백룡강
      { w: 3, pts: [[97, 202], [89, 214], [80, 226], [74, 239], [66, 249], [63, 251]] },   // 거강
      { w: 3, pts: [[7, 204], [7, 226], [11, 241], [15, 261], [28, 281]] },   // 민강
      { w: 3, pts: [[30, 192], [30, 214], [36, 226], [49, 239], [63, 251]] }    // 부강
    ],
    lakes: [[202, 270, 9, 7], [272, 274, 6, 9], [300, 213, 6, 4]],
    hills: [[74, 157], [95, 157], [116, 157], [145, 154], [70, 192], [91, 197], [112, 204], [137, 207], [152, 212], [221, 202], [236, 212], [238, 218], [254, 224], [273, 229], [19, 192]],
    fields: [[246, 152, 27, 14], [196, 236, 16, 8], [112, 141, 16, 8], [17, 234, 16, 9], [80, 174, 16, 8], [292, 194, 16, 8]],
    names: [['river.jiang', 31, 305], ['river.han', 225, 223], ['river.wei', 131, 117], ['river.huai', 329, 146]]
  };
  var MAPEU = {   // v1.23.0 Wu's road (세력 사건): Chibi, Jiangling, Ruxu, Hefei, Gong'an, Yiling and Shiting
    proj: { lon: 114.615, lat: 30.905, k: 44.73 },
    rivers: [
      { w: 7, pts: [[22, -38], [14, 22], [49, 18], [80, 14], [118, 9], [145, 10], [172, 11], [195, -7], [233, -33]] },   // 황하
      { w: 4, pts: [[130, 123], [156, 123], [179, 121], [206, 119], [241, 112], [264, 101], [287, 99], [310, 92], [333, 83], [356, 78]] },   // 회수
      { w: 5, pts: [[-35, 111], [-9, 109], [18, 107], [49, 114], [64, 121], [85, 139], [95, 159], [103, 179], [116, 197], [137, 204], [167, 205]] },   // 한수
      { w: 9, pts: [[-16, 184], [-1, 183], [16, 184], [30, 193], [41, 194], [52, 199], [59, 213], [72, 217], [87, 218], [97, 242], [114, 239], [124, 254], [141, 237], [156, 219], [168, 205], [191, 213], [199, 222], [218, 237], [233, 243], [256, 230], [273, 208], [302, 190], [324, 170], [329, 154], [340, 138], [366, 131], [398, 141]] },   // 장강
      { w: 6, pts: [[-16, 29], [14, 25]] }    // 위수
    ],
    lakes: [[114, 264, 16, 13], [243, 271, 12, 17], [293, 161, 8, 4]],
    hills: [[49, 65], [80, 72], [110, 76], [118, 119], [133, 130], [149, 141], [176, 159], [179, 170], [210, 181], [245, 190]],
    fields: [[195, 52, 50, 25], [103, 204, 23, 13], [279, 128, 23, 13]],
    names: [['river.jiang', 221, 262], ['river.han', 30, 88], ['river.huai', 190, 106], ['lake.dongting', 144, 288]]
  };
  var MAPS = { 1: MAP1, 2: MAP2, 3: MAP3, 4: MAP4, 5: MAP5, evwei: MAPEW, evwu: MAPEU };
  /* v1.23.0 where each place really is, [latitude, longitude] on today's map. Each map above has its own
     projection (proj: centre and pixels per degree, the same scale both ways), so a castle is drawn where it stood */
  var GEO = {
    xuchang: [34.04, 113.85], guandu: [34.72, 114], runan: [33, 114.36], bowang: [33.22, 113.05], xinye: [32.52, 112.36], changban: [30.82, 111.79],
    chaisang: [29.71, 116], wulin: [29.95, 113.5], huarong: [29.85, 112.9], jiangling: [30.35, 112.19], ruxu: [31.33, 117.95], hefei: [31.86, 117.28],
    wakou: [31, 106.95], yangping: [33.18, 106.5], xiabian: [33.75, 105.75], tiandang: [33, 106.5], dingjun: [33.1, 106.68], hanshui: [33.1, 106.98],
    xiegu: [34.1, 107.6], shangyong: [32.22, 110.23], fancheng: [32.05, 112.14], maicheng: [30.67, 111.88], xiaoting: [30.53, 111.42], yiling: [30.7, 111.28],
    qishan: [34.13, 105.25], nanan: [35, 104.65], tianshui: [34.78, 105.3], jieting: [35.05, 105.75], lieliu: [35, 106.2], chencang: [34.37, 107.15],
    wudu: [33.75, 105.72], yinping: [32.95, 104.68], shanggui: [34.58, 105.72], mumen: [34.38, 105.55], shangfang: [34.25, 107.5], weishui: [34.32, 107.62],
    longxi: [34.95, 104.35], xingshi: [33.22, 107.55], taohe: [35, 103.88], qushan: [34.43, 104.03], didao: [35.38, 103.86], xiangwu: [35, 104.63],
    taoxi: [35.38, 103.62], duangu: [34.72, 104.88], changcheng: [34.15, 108.2], houhe: [34.69, 103.35], jiange: [32.28, 105.52], mianzhu: [31.34, 104.2],
    yongan: [31.04, 109.57], xilingwei: [30.76, 111.24], dadi: [30.35, 112.19], danyang: [30.95, 110.7], tiesuo: [30.85, 111.05], xiling: [30.69, 111.3],
    jingmen: [30.4, 111.45], lexiang: [30.17, 111.76], xiakou: [30.55, 114.27], wuchang: [30.39, 114.89], banqiao: [31.72, 118.37], shitou: [32.05, 118.75],
    chibi: [29.88, 113.62], xiaoyao: [31.87, 117.3], caoying: [31.4, 117.95], gongan: [30.06, 112.23], shiting: [30.6, 116.6],
    /* v1.36.0 places of the 위·오 roads */
    chengdu: [30.66, 104.07], dangyang: [30.95, 112.0], dongkou: [31.55, 118.2], dongxing: [31.6, 117.85], fangling: [32.05, 110.73], guangling: [32.39, 119.42],
    jiangxia: [30.88, 114.38], jicheng: [34.74, 105.25], lukou: [29.98, 113.9], maanshan: [30.75, 111.2], quebei: [32.2, 116.6], shouchun: [32.58, 116.78],
    sizhong: [32.1, 112.2], tongguan: [34.6, 110.3], wancheng: [30.7, 116.45], weinan: [34.5, 109.5], wuxian: [31.07, 109.88], xiangyang: [31.98, 112.1],
    xiapi: [34.32, 117.95], xinchenghf: [31.95, 117.18], xunyang: [29.95, 115.8], xuzhou: [34.26, 117.18], yancheng: [32.2, 112.1], yidao: [30.33, 111.38],
    yidu: [30.65, 111.15], yiyang: [28.55, 112.33], zhangxiang: [30.98, 111.65], zhongzhou: [30.3, 112.25], zigui: [30.83, 110.98], zuzhong: [31.75, 111.85]
  };
  function spot(m, st) {   // the castle's pixel on map m
    var g = GEO[st.castle], p = m.proj;
    return [Math.round(180 + (g[1] - p.lon) * p.k * Math.cos(p.lat * Math.PI / 180)), Math.round(190 - (g[0] - p.lat) * p.k)];
  }
  /* v1.25.0 지도 새 그림: 종이 결, 밭 조각, 3단 명암 산맥, 숲, 물빛 반짝임, 세력 땅 색(깬 곳은 내 색으로 물듦),
     아직 못 가는 땅은 구름(안개)에 가림, 고른 곳에 우리 깃발. 모두 코드로 그림(그림 파일 없음) */
  var MP_INK = '#5A4630';
  function mpDist(px, py, a, b) {   // point to segment
    var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t0 = l ? ((px - a[0]) * dx + (py - a[1]) * dy) / l : 0;
    t0 = Math.max(0, Math.min(1, t0));
    var x = a[0] + dx * t0 - px, y = a[1] + dy * t0 - py;
    return Math.sqrt(x * x + y * y);
  }
  function mpDefs(svg) {
    var d = sv('defs', {});
    var f = sv('filter', { id: 'mpGrain', x: 0, y: 0, width: '100%', height: '100%' });
    f.appendChild(sv('feTurbulence', { type: 'fractalNoise', baseFrequency: '.9', numOctaves: 2, seed: 7 }));
    f.appendChild(sv('feColorMatrix', { type: 'matrix', values: '0 0 0 0 .36  0 0 0 0 .25  0 0 0 0 .12  0 0 0 -1.6 1.05' }));
    d.appendChild(f);
    /* v1.25.0 painted land: a bright meadow that turns sandy toward the edges, rock and water gradients */
    var land = sv('radialGradient', { id: 'mpLand', cx: '50%', cy: '45%', r: '75%' });
    [['0', '#D8EBA6'], ['.55', '#C7E08E'], ['.85', '#B9D27E'], ['1', '#D9C98E']].forEach(function (q) { land.appendChild(sv('stop', { offset: q[0], 'stop-color': q[1] })); });
    d.appendChild(land);
    var rock = sv('linearGradient', { id: 'mpRock', x1: 0, y1: 0, x2: 1, y2: 0 });
    [['0', '#E9DCC0'], ['.48', '#C9B48A'], ['.52', '#9C845E'], ['1', '#7D6747']].forEach(function (q) { rock.appendChild(sv('stop', { offset: q[0], 'stop-color': q[1] })); });
    d.appendChild(rock);
    var lake = sv('radialGradient', { id: 'mpLake', cx: '40%', cy: '35%', r: '70%' });
    [['0', '#BFE7F7'], ['1', '#6FB2D6']].forEach(function (q) { lake.appendChild(sv('stop', { offset: q[0], 'stop-color': q[1] })); });
    d.appendChild(lake);
    var v = sv('radialGradient', { id: 'mpVig', cx: '50%', cy: '48%', r: '72%' });
    v.appendChild(sv('stop', { offset: '.66', 'stop-color': '#2F4A1A', 'stop-opacity': 0 }));
    v.appendChild(sv('stop', { offset: '1', 'stop-color': '#2F4A1A', 'stop-opacity': '.26' }));
    d.appendChild(v);
    ['shu', 'wei', 'wu'].forEach(function (k) {
      var g = sv('radialGradient', { id: 'mpT-' + k });
      g.appendChild(sv('stop', { offset: '0', 'stop-color': U.NATIONS[k].A, 'stop-opacity': '.34' }));
      g.appendChild(sv('stop', { offset: '.7', 'stop-color': U.NATIONS[k].A, 'stop-opacity': '.16' }));
      g.appendChild(sv('stop', { offset: '1', 'stop-color': U.NATIONS[k].A, 'stop-opacity': 0 }));
      d.appendChild(g);
    });
    svg.appendChild(d);
  }
  function mpFarm(svg, b, r) {   // a patchwork of fields instead of one flat blob
    var g = sv('g', { transform: 'rotate(' + (-14 + r() * 28).toFixed(1) + ' ' + b[0] + ' ' + b[1] + ')', opacity: '.92' });
    var cols = ['#F2DE84', '#E8CF6A', '#B9DB7A', '#A8CF6A', '#F4E39C'], cw = 15, ch = 11;
    for (var y = b[1] - b[3]; y < b[1] + b[3]; y += ch + 2) {
      for (var x = b[0] - b[2]; x < b[0] + b[2]; x += cw + 2) {
        var nx = (x + cw / 2 - b[0]) / b[2], ny = (y + ch / 2 - b[1]) / b[3];
        if (nx * nx + ny * ny > 1) continue;
        g.appendChild(sv('rect', { x: x, y: y, width: cw, height: ch, rx: 2, fill: cols[Math.floor(r() * cols.length)], stroke: '#8FA75A', 'stroke-width': '.8' }));
        if (r() < .6) g.appendChild(sv('path', { d: 'M' + (x + 2) + ' ' + (y + 4) + 'h' + (cw - 4) + 'M' + (x + 2) + ' ' + (y + 7.5) + 'h' + (cw - 4), stroke: '#BFA867', 'stroke-width': '.7', opacity: '.55' }));
      }
    }
    svg.appendChild(g);
  }
  /* v1.25.0 a little village of tiled roofs beside a castle, so the land looks lived in */
  function mpVillage(svg, x, y, r) {
    var g = sv('g', { transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')' });
    var n = 2 + Math.floor(r() * 2), roofs = ['#C84A3A', '#3F6FC2', '#5E8A3A'];
    for (var i = 0; i < n; i++) {
      var hx = i * 9 - 6 + r() * 2, hy = (i % 2) * 5;
      g.appendChild(sv('ellipse', { cx: hx + 1, cy: hy + 5, rx: 5.5, ry: 1.6, fill: '#3E5A22', opacity: '.25' }));
      g.appendChild(sv('rect', { x: hx - 3.6, y: hy - 1, width: 7.2, height: 5.6, fill: '#F6EAD0', stroke: '#5A4630', 'stroke-width': .9 }));
      g.appendChild(sv('path', { d: 'M' + (hx - 5.2) + ' ' + (hy - .6) + ' L' + hx + ' ' + (hy - 5.4) + ' L' + (hx + 5.2) + ' ' + (hy - .6) + ' Z', fill: roofs[Math.floor(r() * roofs.length)], stroke: '#3A2A1A', 'stroke-width': .9, 'stroke-linejoin': 'round' }));
      g.appendChild(sv('rect', { x: hx - .9, y: hy + 1.6, width: 1.8, height: 3, fill: '#5A3A1C' }));
    }
    svg.appendChild(g);
  }
  /* v1.25.0 painted ground: soft darker and lighter patches of grass under everything else */
  function mpGround(svg, VW, VH, r) {
    var g = sv('g', { opacity: '.55' });
    for (var i = 0; i < 26; i++) {
      var x = -PAD_X + r() * VW, y = -PAD_Y + r() * VH, light = r() < .5;
      g.appendChild(sv('ellipse', { cx: x, cy: y, rx: 18 + r() * 34, ry: 10 + r() * 18, fill: light ? '#E6F3B8' : '#A9CC74', opacity: light ? '.7' : '.5' }));
    }
    for (var k = 0; k < 60; k++) {   // tiny grass ticks
      var gx = -PAD_X + r() * VW, gy = -PAD_Y + r() * VH;
      g.appendChild(sv('path', { d: 'M' + gx.toFixed(1) + ' ' + gy.toFixed(1) + ' l1.4 -3.4 M' + (gx + 2.4).toFixed(1) + ' ' + gy.toFixed(1) + ' l-.6 -3', stroke: '#6E9A45', 'stroke-width': 1, 'stroke-linecap': 'round' }));
    }
    svg.appendChild(g);
  }
  function mpPeak(g, x, y, s, snow) {
    s *= 1.15;
    var L = x - 13 * s, R = x + 13 * s, T = y - 13 * s, B = y + 7 * s;
    g.appendChild(sv('path', { d: 'M' + L + ' ' + B + ' L' + (x - 3 * s) + ' ' + (y - 6 * s) + ' L' + x + ' ' + T + ' L' + (x + 4 * s) + ' ' + (y - 7 * s) + ' L' + R + ' ' + B + ' Z', fill: 'url(#mpRock)' }));
    g.appendChild(sv('path', { d: 'M' + L + ' ' + B + ' L' + (x - 3 * s) + ' ' + (y - 6 * s) + ' L' + x + ' ' + T + ' L' + (x + 1.5 * s) + ' ' + B + ' Z', fill: '#FFFFFF', opacity: '.22' }));
    g.appendChild(sv('path', { d: 'M' + (L + 3 * s) + ' ' + B + ' q' + (8 * s) + ' ' + (-4 * s) + ' ' + (20 * s) + ' 0', fill: '#8FB46A', opacity: '.7' }));
    g.appendChild(sv('path', { d: 'M' + (x - 6 * s) + ' ' + (y + 1 * s) + ' L' + (x - 2 * s) + ' ' + (y - 3 * s) + 'M' + (x + 5 * s) + ' ' + (y + 2 * s) + ' L' + (x + 8 * s) + ' ' + (y - 1 * s), stroke: '#957A4A', 'stroke-width': 1.1, 'stroke-linecap': 'round' }));
    if (snow) g.appendChild(sv('path', { d: 'M' + (x - 4 * s) + ' ' + (y - 5.5 * s) + ' L' + x + ' ' + T + ' L' + (x + 4 * s) + ' ' + (y - 5.5 * s) + ' L' + (x + 1.6 * s) + ' ' + (y - 6.6 * s) + ' L' + x + ' ' + (y - 5 * s) + ' L' + (x - 1.6 * s) + ' ' + (y - 6.6 * s) + ' Z', fill: '#FFF8E6' }));
    g.appendChild(sv('path', { d: 'M' + L + ' ' + B + ' L' + (x - 3 * s) + ' ' + (y - 6 * s) + ' L' + x + ' ' + T + ' L' + (x + 4 * s) + ' ' + (y - 7 * s) + ' L' + R + ' ' + B, fill: 'none', stroke: '#5E4A30', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }
  function mpMount(svg, h, r) {
    var g = sv('g', {}), x = h[0], y = h[1], snow = r() < .45;
    g.appendChild(sv('ellipse', { cx: x + 4, cy: y + 10, rx: 32, ry: 6.5, fill: '#4F6B2E', opacity: '.28' }));
    mpPeak(g, x - 12, y + 3, .62, false);
    mpPeak(g, x + 11, y + 4, .7, false);
    mpPeak(g, x, y, 1.05, snow);
    svg.appendChild(g);
  }
  function mpTree(g, x, y, s, pine) {
    g.appendChild(sv('ellipse', { cx: x + 1.5 * s, cy: y + 5.6 * s, rx: 4.8 * s, ry: 1.6 * s, fill: '#3E5A22', opacity: '.3' }));
    g.appendChild(sv('rect', { x: x - .9, y: y + 2 * s, width: 1.8, height: 3.4 * s, fill: '#6B4A2A' }));
    if (pine) {
      g.appendChild(sv('path', { d: 'M' + x + ' ' + (y - 7 * s) + ' L' + (x + 5 * s) + ' ' + (y + 3 * s) + ' L' + (x - 5 * s) + ' ' + (y + 3 * s) + ' Z', fill: '#3F8A4A', stroke: '#2A5A32', 'stroke-width': 1, 'stroke-linejoin': 'round' }));
      g.appendChild(sv('path', { d: 'M' + x + ' ' + (y - 7 * s) + ' L' + (x - 2.5 * s) + ' ' + (y - 1 * s) + ' L' + x + ' ' + (y - 1.6 * s) + ' Z', fill: '#7CC07A' }));
      return;
    }
    g.appendChild(sv('circle', { cx: x, cy: y, r: 4.8 * s, fill: '#5FA048', stroke: '#356B2C', 'stroke-width': 1.1 }));
    g.appendChild(sv('circle', { cx: x - 1.5 * s, cy: y - 1.6 * s, r: 2 * s, fill: '#9BD06E' }));
  }
  function mpForests(svg, m, on, r, seed) {
    var placed = [], tries = 0;
    var castles = on.map(function (st) { return spot(m, st); });
    while (placed.length < 20 && tries++ < 400) {
      var x = 8 + r() * 344, y = 10 + r() * 360, ok = true, i, j;
      for (i = 0; ok && i < m.rivers.length; i++) for (j = 0; ok && j < m.rivers[i].pts.length - 1; j++) if (mpDist(x, y, m.rivers[i].pts[j], m.rivers[i].pts[j + 1]) < m.rivers[i].w + 11) ok = false;
      for (i = 0; ok && i < m.hills.length; i++) if (Math.abs(x - m.hills[i][0]) < 30 && Math.abs(y - m.hills[i][1]) < 20) ok = false;
      for (i = 0; ok && i < m.lakes.length; i++) if (Math.abs(x - m.lakes[i][0]) < m.lakes[i][2] + 12 && Math.abs(y - m.lakes[i][1]) < m.lakes[i][3] + 12) ok = false;
      for (i = 0; ok && i < m.fields.length; i++) { var nx = (x - m.fields[i][0]) / (m.fields[i][2] + 10), ny = (y - m.fields[i][1]) / (m.fields[i][3] + 10); if (nx * nx + ny * ny < 1) ok = false; }
      for (i = 0; ok && i < on.length; i++) if (Math.abs(x - on[i].at[0]) < 32 && Math.abs(y - on[i].at[1]) < 32) ok = false;
      for (i = 0; ok && i < castles.length; i++) if (Math.abs(x - castles[i][0]) < 18 && Math.abs(y - castles[i][1]) < 16) ok = false;
      for (i = 0; ok && i < placed.length; i++) if (Math.abs(x - placed[i][0]) < 30 && Math.abs(y - placed[i][1]) < 24) ok = false;
      for (i = 0; ok && i < m.names.length; i++) if (Math.abs(x - m.names[i][1] - 14) < 30 && Math.abs(y - m.names[i][2] + 4) < 12) ok = false;
      if (x > 312 && y < 52) ok = false;   // compass
      if (ok) placed.push([x, y]);
    }
    var g = sv('g', {});
    placed.forEach(function (p) {
      var n = 3 + Math.floor(r() * 2);
      var pine = r() < .4;
      for (var k = 0; k < n; k++) mpTree(g, p[0] + (k % 2 ? 6 : -5) + r() * 4, p[1] + (k > 1 ? 5 : -2) + r() * 3, .9 + r() * .3, pine);
    });
    svg.appendChild(g);
  }
  function mpCloud(g, x, y, s, op) {
    var c = sv('g', { transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + s + ')', opacity: op, class: 'mp-cloud' });
    var puffs = [[-15, 3, 9], [-5, -4, 11.5], [8, -2, 10], [17, 4, 7.5], [1, 5, 10.5], [-11, 8, 7], [12, 9, 7]];
    puffs.forEach(function (q) { c.appendChild(sv('circle', { cx: q[0], cy: q[1] + 2.5, r: q[2], fill: '#C4D3E2' })); });
    puffs.forEach(function (q) { c.appendChild(sv('circle', { cx: q[0], cy: q[1], r: q[2], fill: '#FFFFFF' })); });
    c.appendChild(sv('path', { d: 'M-12 -6 q4 -5 9 -3 M6 -7 q4 -2 7 1', stroke: '#FFFFFF', 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round', opacity: '.9' }));
    g.appendChild(c);
  }
  function mpBanner(p, nat) {   // our army's flag over the picked castle
    var N = U.NATIONS[nat] || U.NATIONS.shu;
    var g = sv('g', { transform: 'translate(' + p[0] + ' ' + (p[1] - 8) + ')', class: 'mp-army' });
    g.appendChild(sv('ellipse', { cx: 0, cy: 9, rx: 7, ry: 2.4, fill: '#2B2118', opacity: '.25' }));
    g.appendChild(sv('rect', { x: -1.2, y: -20, width: 2.4, height: 29, rx: 1, fill: '#5B3A22', stroke: '#2B2118', 'stroke-width': '.8' }));
    g.appendChild(sv('circle', { cx: 0, cy: -21, r: 2.4, fill: '#F0C040', stroke: '#2B2118', 'stroke-width': '.8' }));
    var fl = sv('g', { class: 'mp-flag' });
    fl.appendChild(sv('path', { d: 'M1 -19 h17 l-3.5 6.5 3.5 6.5 h-17 z', fill: N.A, stroke: '#2B2118', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
    var tx = sv('text', { x: 8.5, y: -9.4, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 900, fill: '#FFF8E6' });
    tx.textContent = { shu: '蜀', wei: '魏', wu: '吳' }[nat] || '蜀';
    fl.appendChild(tx);
    g.appendChild(fl);
    return g;
  }
  function drawHistMap(ch, list, color, mapKey) {
    var svg = $('mapSvg');
    var m = MAPS[mapKey || ch] || MAP1;   // v1.36.0: a 위·오 chapter names its map (mapKey)   // v1.23.0: each 세력 사건 road has its own map too (evwei, evwu)
    var on = list || STAGES.filter(function (st) { return st.ch === ch; }), lineC = color || '#C98A12';
    if (mapDrawn !== ch + lang()) {
      mapDrawn = ch + lang();
      svg.textContent = '';
      var VW = 360 + PAD_X * 2, VH = 380 + PAD_Y * 2, r = E.rng(String(ch).length * 97 + (+ch || 7) * 131);
      svg.setAttribute('viewBox', [-PAD_X, -PAD_Y, VW, VH].join(' '));
      mpDefs(svg);
      svg.appendChild(sv('rect', { x: -PAD_X, y: -PAD_Y, width: VW, height: VH, fill: 'url(#mpLand)' }));
      mpGround(svg, VW, VH, r);
      svg.appendChild(sv('rect', { x: -PAD_X, y: -PAD_Y, width: VW, height: VH, filter: 'url(#mpGrain)', opacity: '.18' }));
      svg.appendChild(sv('g', { id: 'mapTerr' }));   // who holds the land, drawn each time
      m.fields.forEach(function (b) { mpFarm(svg, b, r); });
      m.lakes.forEach(function (l) {
        svg.appendChild(sv('ellipse', { cx: l[0], cy: l[1], rx: l[2] + 5, ry: l[3] + 4, fill: '#EBDDA8' }));
        svg.appendChild(sv('ellipse', { cx: l[0], cy: l[1], rx: l[2] + 1.5, ry: l[3] + 1.5, fill: '#3F7FA8' }));
        svg.appendChild(sv('ellipse', { cx: l[0], cy: l[1], rx: l[2], ry: l[3], fill: 'url(#mpLake)' }));
        svg.appendChild(sv('path', { d: 'M' + (l[0] - l[2] * .5) + ' ' + (l[1] - l[3] * .35) + ' q' + (l[2] * .3) + ' ' + (-l[3] * .25) + ' ' + (l[2] * .6) + ' 0', stroke: '#E2F3F9', 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' }));
      });
      m.rivers.forEach(function (rv) {
        var d = smooth(rv.pts);
        svg.appendChild(sv('path', { d: d, fill: 'none', stroke: '#EBDDA8', 'stroke-width': rv.w + 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: '.9' }));   // sandy banks
        svg.appendChild(sv('path', { d: d, fill: 'none', stroke: '#3F7FA8', 'stroke-width': rv.w + 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        svg.appendChild(sv('path', { d: d, fill: 'none', stroke: '#7EC2E6', 'stroke-width': rv.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        svg.appendChild(sv('path', { d: d, fill: 'none', stroke: '#B8E2F4', 'stroke-width': Math.max(1, rv.w * .35), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(-.8 -.8)' }));
        if (rv.w >= 4) svg.appendChild(sv('path', { d: d, fill: 'none', stroke: '#DDF0F7', 'stroke-width': Math.max(1.2, rv.w * .3), 'stroke-linecap': 'round', 'stroke-dasharray': '3 15', class: 'mp-shine' }));
      });
      m.hills.forEach(function (h) { mpMount(svg, h, r); });
      mpForests(svg, m, on, r);
      on.forEach(function (st, j) { var c = spot(m, st), side = j % 2 ? 1 : -1; mpVillage(svg, c[0] + side * 17, c[1] + 9, r); });
      /* river names along the water, so it reads as a map */
      m.names.forEach(function (rn) {
        var hill = rn[0].indexOf('mount.') === 0;
        var tx = sv('text', { x: rn[1], y: rn[2], fill: hill ? '#6B5232' : '#2F5F78', 'font-size': 13, 'font-weight': 800, 'font-style': hill ? 'normal' : 'italic', 'paint-order': 'stroke', stroke: '#F4F8E4', 'stroke-width': 3.5, 'letter-spacing': '.5' });
        tx.textContent = t(rn[0]); svg.appendChild(tx);
      });
      svg.appendChild(sv('g', { id: 'mapRoute' }));
      svg.appendChild(sv('g', { id: 'mapFog' }));
      svg.appendChild(sv('rect', { x: -PAD_X, y: -PAD_Y, width: VW, height: VH, fill: 'url(#mpVig)', 'pointer-events': 'none' }));
      /* a compass rose in the corner: 北 up */
      var cp = sv('g', { transform: 'translate(334 32)' });
      cp.appendChild(sv('circle', { r: 16, fill: '#FFF8E6', stroke: MP_INK, 'stroke-width': 1.6 }));
      cp.appendChild(sv('circle', { r: 12, fill: 'none', stroke: '#C9B27C', 'stroke-width': 1 }));
      cp.appendChild(sv('path', { d: 'M0 -13 L3.6 0 L0 -2.5 L-3.6 0 Z', fill: '#C0392B' }));
      cp.appendChild(sv('path', { d: 'M0 13 L3.6 0 L0 2.5 L-3.6 0 Z', fill: MP_INK }));
      cp.appendChild(sv('path', { d: 'M-13 0 L0 2.2 L13 0 L0 -2.2 Z', fill: '#C9B27C' }));
      var nt = sv('text', { x: 0, y: -18.5, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 900, fill: '#C0392B', 'paint-order': 'stroke', stroke: '#F3E3BE', 'stroke-width': 2.5 });
      nt.textContent = '北'; cp.appendChild(nt);
      svg.appendChild(cp);
    }
    var real = on.map(function (st) { return spot(m, st); });
    var mine = isEv(on[0].n) ? rec.fac : 'shu';
    /* the land around each castle wears its holder's colour; once you take it, it turns yours */
    var tg = svg.querySelector('#mapTerr'); tg.textContent = '';
    on.forEach(function (st, j) {
      var k = rec.stars[st.n] > 0 ? mine : (U.NATIONS[st.nation] ? st.nation : 'wei');
      tg.appendChild(sv('circle', { cx: real[j][0], cy: real[j][1], r: 52, fill: 'url(#mpT-' + k + ')' }));
    });
    var g = svg.querySelector('#mapRoute');
    g.textContent = '';
    /* v1.23.0 the road runs from castle to castle where they really stood; walked roads are solid with a light centre */
    for (var i = 0; i < on.length - 1; i++) {
      var a = real[i], b = real[i + 1], done = (rec.stars[on[i + 1].n] || 0) > 0;
      if (done) {
        g.appendChild(sv('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#3A1A12', 'stroke-width': 6, 'stroke-linecap': 'round', opacity: '.35' }));
        g.appendChild(sv('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: lineC, 'stroke-width': 4, 'stroke-linecap': 'round' }));
        g.appendChild(sv('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#F6D8A8', 'stroke-width': 1.2, 'stroke-dasharray': '3 5', 'stroke-linecap': 'round' }));
      } else {
        g.appendChild(sv('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#7A6444', 'stroke-width': 2.6, 'stroke-dasharray': '6 6', 'stroke-linecap': 'round', opacity: '.6' }));
      }
    }
    /* a thin pin from each castle to its numbered button, then the small castles on top */
    on.forEach(function (st, j) {
      if (!unlocked(st.n)) return;
      g.appendChild(sv('line', { x1: real[j][0], y1: real[j][1], x2: st.at[0], y2: st.at[1], stroke: MP_INK, 'stroke-width': 1.4, 'stroke-dasharray': '2 3', opacity: '.65' }));
    });
    on.forEach(function (st, j) { if (st.n !== stageSel && unlocked(st.n)) g.appendChild(castleIcon(real[j], rec.stars[st.n] > 0, false)); });
    on.forEach(function (st, j) { if (st.n === stageSel) { g.appendChild(castleIcon(real[j], rec.stars[st.n] > 0, true)); g.appendChild(mpBanner(real[j], mine)); } });
    /* fog over the land you cannot reach yet: the next place is only half veiled */
    var fg = svg.querySelector('#mapFog'); fg.textContent = '';
    var firstLock = -1;
    on.forEach(function (st, j) {
      if (unlocked(st.n)) return;
      if (firstLock < 0) firstLock = j;
      var near = j === firstLock, op = near ? '.62' : '.94';
      mpCloud(fg, (real[j][0] + st.at[0]) / 2, (real[j][1] + st.at[1]) / 2 + 2, near ? .95 : 1.25, op);
      if (!near) mpCloud(fg, real[j][0] + (j % 2 ? 14 : -14), real[j][1] - 6, .8, op);
    });
  }
  /* v1.23.0 a small castle (14 x 11) on the place itself: brown until cleared, red once taken, ringed when picked */
  function castleIcon(p, done, on) {
    var c = sv('g', { transform: 'translate(' + p[0] + ' ' + p[1] + ')' });
    c.appendChild(sv('ellipse', { cx: 0, cy: 6, rx: 9, ry: 2.6, fill: '#2B2118', opacity: '.22' }));
    if (on) c.appendChild(sv('circle', { r: 12, fill: '#FFF8E6', stroke: '#F0C040', 'stroke-width': 3, class: 'mp-ring' }));
    c.appendChild(sv('path', { d: 'M-9 6 V-1 H-7 V-3 H-4.5 V-1 H4.5 V-3 H7 V-1 H9 V6 Z', fill: done ? '#F2C24A' : '#D9C7A0', stroke: '#3A2A1A', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
    c.appendChild(sv('path', { d: 'M-5.5 -1 V-5 H5.5 V-1 Z', fill: done ? '#FFE08A' : '#EFE2C2', stroke: '#3A2A1A', 'stroke-width': 1.1 }));
    c.appendChild(sv('path', { d: 'M-7.5 -5 L0 -10.5 L7.5 -5 Z', fill: done ? '#C84A3A' : '#5C7FB8', stroke: '#3A2A1A', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }));
    c.appendChild(sv('path', { d: 'M-2 6 V2.6 A2 2 0 0 1 2 2.6 V6 Z', fill: '#3A2A1A' }));
    return c;
  }
  /* ---------- v1.18.0 세력 사건 tabs and side pick ---------- */
  function setTab(tb) {
    if (tb === 'ev' && !evOpen()) { say(t('ev.locked')); return; }
    rec.tab = tb === 'ev' ? 'ev' : 'main';
    saveRec(); sfx('tap'); renderStart();
  }
  function setFac(f) {
    if (f !== 'wei' && f !== 'wu' && f !== '') return;
    rec.fac = f; if (f) rec.tab = 'ev';
    saveRec(); sfx('tap'); renderStart();
    if (f) { var on = document.querySelector('#stageList .is-on'); if (on) on.focus(); }
  }
  $('tabMain').addEventListener('click', function () { setTab('main'); });
  $('chPrev').addEventListener('click', function () { goChapter(-1); });   // v1.19.0
  $('chNext').addEventListener('click', function () { goChapter(1); });
  $('tabEv').addEventListener('click', function () { setTab('ev'); });
  $('facSwap').addEventListener('click', function () { setFac(''); });
  ['wei', 'wu'].forEach(function (f) { $('fac-' + f).addEventListener('click', function () { setFac(f); }); });
  function renderEvTabs(picking) {
    var open = evOpen(), ev = rec.tab === 'ev' && open;
    [['tabMain', !ev], ['tabEv', ev]].forEach(function (p) {
      var b = $(p[0]); b.classList.toggle('is-on', p[1]); b.setAttribute('aria-selected', p[1] ? 'true' : 'false');
    });
    var te = $('tabEv');
    te.setAttribute('aria-disabled', open ? 'false' : 'true');
    te.classList.toggle('is-locked', !open);
    $('tabMainSub').textContent = t('ev.tabMainSub', { n: stg(mainSel).ch });   // v1.19.0: the chapter you are on
    $('tabEvSub').textContent = open ? (rec.fac ? lbl(U.NATIONS[rec.fac]) : t('ev.pickShort')) : t('ev.lockShort');
    $('facPick').hidden = !picking;
    $('facSwap').hidden = !(ev && rec.fac);
    if (picking) ['wei', 'wu'].forEach(function (f) {
      var r = ROUTES[f], got = EV_STAGES.filter(function (q) { return q.ev === f && rec.stars[q.n]; }).length;
      $('fac-' + f + '-t').textContent = t('ev.route.' + f);
      $('fac-' + f + '-d').textContent = t('ev.card.' + f, { from: r.from, to: r.to });
      var all = EV_STAGES.filter(function (q) { return q.ev === f; }).length;
      $('fac-' + f + '-p').textContent = t('ev.cardProg', { n: got, all: all });
      $('fac-' + f).setAttribute('aria-label', t('ev.route.' + f) + '. ' + t('ev.card.' + f, { from: r.from, to: r.to }) + ' ' + t('ev.cardProg', { n: got, all: all }));
      var face = $('fac-' + f + '-f');
      face.textContent = ''; face.appendChild(faceCanvas(r.lead, f, 52));
    });
  }
  /* v1.19.0: the chapter buttons under the map title. The next chapter opens once the last place of this one is
     cleared (the same rule as every stage: the one before it has a star) */
  function chList() { return evMode() ? ROUTES[rec.fac].chapters : CHAPTERS; }   // v1.36.0
  function chName(f, n) { return t(f ? 'evch.' + f + '.' + n : 'chapter.' + n); }
  function renderChNav(chap) {
    $('chNav').hidden = !chap;
    if (!chap) return;
    var L = chList(), f = evMode() ? rec.fac : '', prev = L[chap.n - 2], next = L[chap.n];
    var bp = $('chPrev'), bn = $('chNext');
    bp.classList.toggle('is-off', !prev);
    bp.disabled = !prev;
    bp.textContent = prev ? t('chPrev', { n: prev.n }) : '';
    bp.setAttribute('aria-label', prev ? t('a11y.chGo', { n: prev.n, name: chName(f, prev.n) }) : '');
    bn.classList.toggle('is-off', !next);
    var open = !!next && unlocked(next.first);
    bn.disabled = !open;
    bn.textContent = !next ? '' : open ? t('chNext', { n: next.n }) : t('chLock', { n: next.n, name: t('stage.' + (next.first - 1)) });
    bn.setAttribute('aria-label', !next ? '' : open ? t('a11y.chGo', { n: next.n, name: chName(f, next.n) })
      : t('a11y.chLock', { n: next.n, name: t('stage.' + (next.first - 1)) }));
  }
  function goChapter(d) {
    var L = chList(), cur = L[stg(stageSel).ch - 1], to = L[cur.n - 1 + d];
    if (!to || !unlocked(to.first)) return;
    pickSel(firstOpen(to.first, to.last));
    sfx('tap');
    renderStart();
  }
  /* lobby tabs; from 960px the line-up leaves its tab and stands above 출진 */
  var PAD_X = 18, PAD_Y = 6;
  var LB = ['Dm', 'Team'], wide = window.matchMedia('(min-width: 960px)');
  function lobbyTab(name) {
    LB.forEach(function (k) {
      var on = k === name;
      $('lb' + k).hidden = !on;
      $('lb' + k + 'Tab').classList.toggle('is-on', on);
      $('lb' + k + 'Tab').setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  LB.forEach(function (k) { $('lb' + k + 'Tab').addEventListener('click', function () { lobbyTab(k); }); });
  var laid = false;
  function lobbyOnce() { if (!laid) { laid = true; lobbyLayout(); } }
  function lobbyLayout() {
    var block = $('teamBlock'), home = wide.matches ? $('teamHome') : $('lbTeam');
    if (block.parentNode !== home) home.insertBefore(block, home.firstChild);
    $('lbTeamLabel').textContent = t(wide.matches ? 'tab.codex' : 'tab.squad');
  }
  if (wide.addEventListener) wide.addEventListener('change', lobbyLayout); else wide.addListener(lobbyLayout);

  /* v1.25.0 one tap picks: the button, or anywhere on the map near an open place */
  var mapPop = 0, mapToastT = 0;
  function pickStage(n) {
    pickSel(n); mapPop = n;
    sfx('tap'); buzz(8);
    renderStart();
  }
  function mapToast(s) {
    var tEl = $('mapToast');
    tEl.textContent = s; tEl.hidden = false;
    tEl.classList.remove('is-in'); void tEl.offsetWidth; tEl.classList.add('is-in');
    clearTimeout(mapToastT);
    mapToastT = setTimeout(function () { tEl.classList.remove('is-in'); tEl.hidden = true; }, 2200);
    say(s);
  }
  /* v1.25.0 지역 설명: hold a flag and a card tells the place's story (year, what happened, the field, the foe, where it is
     today, your stars); let go and it is gone. A quick tap still picks the place as before. */
  /* v1.31.0 (대표님 12-29 "성을 고르면 스토리가 떠 있게, 바깥을 누르면 닫히게"): picking a place opens its card and it
     stays (peekN). Tapping anywhere outside the card closes it; on the map's empty land that tap only closes (it does
     not also jump to the nearest place), while a tap on another flag opens that place's card and buttons such as 출진! work
     as usual. Esc closes it too. A long press still opens the card of a locked place without picking anything. */
  var peekHold = null, peekN = 0, peekEat = false;
  function mapPeekHide() {
    if (peekHold) { clearTimeout(peekHold); peekHold = null; }
    peekN = 0;
    var pk = $('mapPeek'); if (pk && !pk.hidden) { pk.hidden = true; pk.textContent = ''; }
  }
  /* the generals named in a stage's foe line ('이전·문빙의 위나라 군' → '이전·문빙', "Li Dian and Wen Pin's Wei army" →
     'Li Dian and Wen Pin'); a foe line with no name gives none, so only the nation shows */
  var FOE_GEN = { 9: { ko: '조조', en: 'Cao Cao' } };
  function foeGenerals(n) {
    if (FOE_GEN[n]) return FOE_GEN[n][lang()];
    var f = t('stage.' + n + '.foe'), m = lang() === 'en' ? /^(.+?)'s /.exec(f) : /^(.+?)의 /.exec(f);
    return m ? m[1] : '';
  }
  function mapPeekShow(b, st, open, prev, got) {
    var pk = $('mapPeek'), box = $('histMap'); if (!pk || !box) return;
    pk.textContent = '';
    var nat = U.NATIONS[st.nation] || U.NATIONS.wei;
    var hd = el('p', 'pk-head');
    hd.appendChild(el('b', '', stNo(st.n) + '. ' + t('stage.' + st.n)));
    hd.appendChild(el('span', 'pk-year', t('peek.year', { y: st.year })));
    pk.appendChild(hd);
    /* v1.34.1 (대표님 "지금 위치·전장 필요 없고, 설명은 글씨 줄여 내용 더, 적은 나라랑 장군명만"): the story in two
       sentences in small type, and the foe as its nation and generals only */
    pk.appendChild(el('p', 'pk-note', t('stage.' + st.n + '.note') + '. ' + t('stage.' + st.n + '.more')));
    var dl = el('dl', 'pk-rows');
    dl.appendChild(el('dt', '', t('peek.foe'))); var gen = foeGenerals(st.n);
    dl.appendChild(el('dd', '', lbl(nat) + (gen ? ' · ' + gen : '')));
    pk.appendChild(dl);
    pk.appendChild(el('p', 'pk-foot' + (open ? '' : ' is-lock'), open ? t('peek.stars', { n: got }) + ' ' + starText(got) : t('peek.lock', { n: stNo(prev.n), name: t('stage.' + prev.n) })));
    pk.setAttribute('data-nat', st.nation || 'wei');
    pk.hidden = false;
    /* sit above the flag when there is room, else below; stay inside the map */
    var mr = box.getBoundingClientRect(), br = b.getBoundingClientRect(), pw = pk.offsetWidth, ph = pk.offsetHeight;
    var cx = br.left + br.width / 2 - mr.left, left = Math.max(6, Math.min(mr.width - pw - 6, cx - pw / 2));
    var top = br.top - mr.top - ph - 10;
    if (top < 6) top = Math.min(mr.height - ph - 6, br.bottom - mr.top + 10);
    pk.style.left = left + 'px'; pk.style.top = Math.max(6, top) + 'px';
    buzz(8);
  }
  function mapPeekOn(b, st, open, prev, got) {
    b.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      b.peeked = false; mapPeekHide();
      peekHold = setTimeout(function () { peekHold = null; b.peeked = true; mapPeekShow(b, st, open, prev, got); peekN = st.n; }, 380);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { b.addEventListener(ev, function () { if (peekHold) { clearTimeout(peekHold); peekHold = null; } }); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });   // Android: a long press opens no menu
  }
  function mapPeekAgain() {   // after the map is drawn again, put the open card back on its (new) flag
    if (!peekN || current !== 'start') return;
    var shown = $('stageList').children;
    for (var i = 0; i < shown.length; i++) if (shown[i].peekSt && shown[i].peekSt.n === peekN) { var a = shown[i].peekArgs; mapPeekShow(shown[i], a[0], a[1], a[2], a[3]); peekN = a[0].n; return; }
    mapPeekHide();
  }
  document.addEventListener('pointerdown', function (e) {
    var pk = $('mapPeek');
    if (!pk || pk.hidden || !e.target.closest) return;
    if (e.target.closest('#mapPeek') || e.target.closest('#stageList .stage-btn')) return;
    peekEat = !!e.target.closest('#histMap');   // the click that follows on the empty map only closes the card
    mapPeekHide();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && peekN) mapPeekHide(); });
  function mapLocked(b, prev) {
    b.classList.remove('is-shake'); void b.offsetWidth; b.classList.add('is-shake');
    buzz(18);
    mapToast(t('mapLocked', { n: stNo(prev.n), name: t('stage.' + prev.n) }));
  }
  $('histMap').addEventListener('click', function (e) {
    if (peekEat) { peekEat = false; return; }
    if (e.target.closest && e.target.closest('.stage-btn')) return;
    if (e.target.closest && e.target.closest('#mapPeek')) return;
    var box = $('histMap').getBoundingClientRect();
    if (!box.width) return;
    var mx = (e.clientX - box.left) / box.width * (360 + PAD_X * 2) - PAD_X, my = (e.clientY - box.top) / box.height * (380 + PAD_Y * 2) - PAD_Y;
    var ev = evMode(), sel = stg(stageSel);
    var shown = ev ? EV_STAGES.filter(function (st) { return st.ev === rec.fac && st.ch === sel.ch; }) : STAGES.filter(function (st) { return st.ch === sel.ch; });
    var best = null, bd = 38;
    shown.forEach(function (st) {
      var d = Math.sqrt(Math.pow(st.at[0] - mx, 2) + Math.pow(st.at[1] - my, 2));
      if (d < bd) { bd = d; best = st; }
    });
    if (!best) return;
    if (!unlocked(best.n)) {
      var i = shown.indexOf(best), b = $('stageList').children[i];
      if (b) mapLocked(b, shown[i - 1] || best);
      return;
    }
    if (best.n !== stageSel) pickStage(best.n);
  });
  function renderStart() {
    lobbyOnce();
    if ($('lbTeamLabel').textContent !== t(wide.matches ? 'tab.codex' : 'tab.squad')) $('lbTeamLabel').textContent = t(wide.matches ? 'tab.codex' : 'tab.squad');
    renderAdmin();
    renderCodex();
    syncSel();
    var ev = evMode(), picking = rec.tab === 'ev' && evOpen() && !rec.fac;
    renderEvTabs(picking);
    var list = $('stageList'), sel = stg(stageSel), chap = ev ? routeChap(sel) : CHAPTERS[sel.ch - 1];   // v1.36.0 위·오 roads have chapters too
    var shown = ev ? EV_STAGES.filter(function (st) { return st.ev === rec.fac && st.ch === sel.ch; }) : STAGES.filter(function (st) { return st.ch === sel.ch; });
    list.textContent = '';
    /* v1.16.0 역사 지도: each stage is a round button at its place on the chapter map.
       v1.25.0: a locked place still answers a tap (it shakes and says which place opens it), the next place to beat
       pulses, the last place of a road wears a crown, and the picked one pops */
    var nextN = 0;
    shown.forEach(function (st) { if (!nextN && unlocked(st.n) && !rec.stars[st.n]) nextN = st.n; });
    var bossN = shown[shown.length - 1].n;
    var lockFirst = 0; shown.forEach(function (st) { if (!lockFirst && !unlocked(st.n)) lockFirst = st.n; });   // v1.28.0: only the next locked place shows a full shield
    shown.forEach(function (st, j) {
      var b = document.createElement('button');
      b.type = 'button';
      var open = unlocked(st.n), got = rec.stars[st.n] || 0;
      b.className = 'stage-btn' + (got ? ' is-clear' : '') + (st.n === stageSel ? ' is-on' : '') + (ev ? ' stage-btn--' + st.ev : '')
        + (open ? '' : ' is-locked' + (st.n === lockFirst ? '' : ' is-far')) + (st.n === nextN ? ' is-next' : '') + (st.n === bossN ? ' is-boss' : '') + (st.n === mapPop ? ' is-pop' : '');
      b.style.left = ((st.at[0] + PAD_X) / (360 + PAD_X * 2) * 100) + '%';
      b.style.top = ((st.at[1] + PAD_Y) / (380 + PAD_Y * 2) * 100) + '%';
      b.setAttribute('aria-disabled', open ? 'false' : 'true');
      b.setAttribute('aria-pressed', st.n === stageSel ? 'true' : 'false');
      var name = t('stage.' + st.n);
      if (st.n === bossN) b.appendChild(el('i', 'sb-crown', ''));
      var bt = document.createElement('b'); bt.textContent = ev ? st.i : st.n; b.appendChild(bt);
      var bs = document.createElement('span'); bs.textContent = open ? starText(got) : ''; b.appendChild(bs);
      b.setAttribute('aria-label', t('a11y.stage', { n: stNo(st.n), name: name, state: open ? (got + '/3') : t('locked') }));
      mapPeekOn(b, st, open, shown[j - 1] || st, got);
      b.peekSt = st; b.peekArgs = [st, open, shown[j - 1] || st, got];
      b.addEventListener('click', function () {
        if (b.peeked) { b.peeked = false; return; }   // v1.25.0: a long press only reads; letting go does not pick
        if (!open) { mapPeekHide(); mapLocked(b, shown[j - 1] || st); return; }
        peekN = st.n;
        if (st.n === stageSel) { b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop'); mapPeekAgain(); return; }
        pickStage(st.n);
      });
      list.appendChild(b);
    });
    mapPop = 0;
    mapPeekAgain();
    var routeName = chName(ev ? rec.fac : '', chap.n);
    $('mapCh').textContent = ev ? t('ev.title', { route: t('ev.route.' + rec.fac), n: chap.n, name: routeName, from: chap.from, to: chap.to })
      : t('chapter', { n: chap.n, name: routeName, from: chap.from, to: chap.to });
    $('histMap').setAttribute('aria-label', t('a11y.map', { name: routeName }));
    drawHistMap(ev ? 'ev-' + rec.fac + '-' + chap.n : sel.ch, ev ? shown : null, ev ? U.NATIONS[rec.fac].A : null, ev ? chap.map : null);
    /* v1.25.0 how far along this road you are: stars out of all, as a short bar under the title */
    var gotS = 0; shown.forEach(function (st) { gotS += rec.stars[st.n] || 0; });
    var cp = $('chProg'); cp.textContent = '';
    cp.appendChild(el('b', '', '★ ' + gotS + ' / ' + shown.length * 3));
    var cpBar = el('i', 'ch-prog-bar', ''); var cpFill = el('i', '', ''); cpFill.style.width = Math.round(gotS / (shown.length * 3) * 100) + '%';
    cpBar.appendChild(cpFill); cp.appendChild(cpBar);
    cp.hidden = picking;
    var mn = $('mapNote'); mn.textContent = '';
    mn.setAttribute('data-nat', sel.nation || 'wei');
    mn.appendChild(el('b', '', stNo(sel.n) + '. ' + t('stage.' + sel.n)));
    mn.appendChild(document.createTextNode(' · ' + t('mapNote', { y: sel.year, note: t('stage.' + sel.n + '.note') })));
    mn.appendChild(el('span', 'map-real', t('mapReal', { p: t('real.' + sel.castle) })));   // v1.23.0 where it is today
    renderChNav(picking ? null : chap);
    var allClear = shown.every(function (st) { return rec.stars[st.n]; }), lastN = shown[shown.length - 1].n;
    var doneTxt = ev ? t(ROUTES[rec.fac].chapters[chap.n] ? 'evChClear' : 'evAllClear', { n: chap.n, m: chap.n + 1 }) : t(CHAPTERS[chap.n] ? 'allClearNext' : chap.to >= 280 ? 'allClearEnd' : 'allClear', { n: chap.n, m: chap.n + 1 });
    if ($('mapNext')) $('mapNext').textContent = (allClear && stageSel === lastN && rec.stars[lastN] === 3 ? doneTxt
      : t(ev ? 'ev.next' : 'next', { n: stNo(stageSel), name: t('stage.' + stageSel + '.foe') })) + ' · ' + t('enemyLv', { n: sel.lv });
    ['histMap', 'mapNote', 'selChips', 'mapVs', 'wxLine', 'fieldLine'].forEach(function (id) { $(id).hidden = picking; });
    if (picking) $('mapCh').textContent = t('ev.tabEv');
    $('startBtn').disabled = picking;
    $('ctaPick').textContent = picking ? '' : t('ctaPick', { n: stNo(sel.n), name: t('stage.' + sel.n), s: starText(rec.stars[sel.n] || 0) });
    $('ctaPick').hidden = picking;
    renderVs($('mapVs'), sel);
    /* short chips; the full sentences sit in 전장 미리보기 */
    var fld = fieldPick(stageSel), cmb = E.COMBOS[weather.id + '|' + fld];
    $('wxLine').textContent = weatherIcon(weather.id) + ' ' + t('weather.' + weather.id);
    $('fieldLine').textContent = FIELD_ICON[fld] + ' ' + t('field.' + fld) + (cmb ? ' · ' + t('combo.' + cmb.id) : '');
    var full = [weatherIcon(weather.id) + ' ' + t('weatherLine', { name: t('weather.' + weather.id), desc: weatherDesc() }),
      FIELD_ICON[fld] + ' ' + t('fieldLine', { name: t('field.' + fld), desc: t('field.' + fld + '.desc') }) +
        (cmb ? ' · ' + t('comboLine', { name: t('combo.' + cmb.id), desc: t('combo.' + cmb.id + '.desc') }) : '')];
    $('wxLine').title = full[0]; $('fieldLine').title = full[1];
    var md = $('mapDesc'); if (md) { md.textContent = ''; full.forEach(function (line) { md.appendChild(el('span', '', line)); }); }
    $('coinLine').textContent = t('coins', { n: rec.coins.toLocaleString() });   // v1.25.0 hub tile: coins, and the first-win bonus as a badge
    $('coinDaily').hidden = !dailyOpen();
    $('coinDaily').textContent = '+' + DAILY_BONUS;
    $('coinDaily').title = t('dailyReady', { n: DAILY_BONUS });
    $('hubTeamSub').textContent = t('hubTeamSub', { n: rec.team.length });
    renderMissions();
    renderKeep();
    renderCamp();
    renderTreasure();
    renderNavTip();
    $('schemeLine').textContent = rec.slots[0] ? schemeName(rec.slots[0]) : t('schemeEmpty');
    $('schemeBtn').title = schemeLineText();
    renderSlots($('teamSlots'), rec.team, function () { openPrep(); });
    $('skillLine').textContent = skillLineText();
    $('bondLine').textContent = bondLineText(rec.team, true);
  }

  /* the little marching scene on the map card */
  var mapRaf = 0, mapT = 0, mapLast = 0;
  var mapCv = $('mapScene');
  /* the map card's backdrop: sky, hills, a road and the two castles, painted once */
  var mapBgC = null, mapBgKey = '';
  function mapBg(w, h, s) {
    var foeNat = stg(stageSel).nation, myNat = isEv(stageSel) ? rec.fac : E.soldierNation(rec.team, 'shu');
    var key = w + 'x' + h + '|' + foeNat + '|' + myNat;
    if (key === mapBgKey) return mapBgC;
    mapBgKey = key;
    mapBgC = offscreen(w, h);
    var g = mapBgC.getContext('2d'), r = E.rng(5), x, y, i;
    function R(x0, y0, w0, h0, c) { rect(g, s, x0, y0, w0, h0, c); }
    /* v1.3.0: one-unit grid like the sprites — sky bands, shaded clouds and hills */
    var sky = ['#B6DDF3', '#BFE3F5', '#C8E7F7', '#D2ECF8', '#DCF0F9'];
    for (y = 0; y < 90; y++) { var band = Math.min(4, Math.floor(y / 18)); R(0, y, 358, 1, sky[band]); if (y % 18 === 17 && band < 4) for (x = (y % 2) * 2; x < 358; x += 4) R(x, y, 2, 1, sky[band + 1]); }
    [[70, 24, 16], [210, 16, 12], [300, 32, 10]].forEach(function (c) {
      oval(g, s, c[0] + 2, c[1] + 3, c[2] + 9, 6, '#A9CFE6');
      oval(g, s, c[0], c[1], c[2] + 8, 6, '#F4FAFD'); oval(g, s, c[0] + 8, c[1] - 4, c[2], 6, '#FFFFFF'); oval(g, s, c[0] - 6, c[1] - 1, c[2] - 4, 4, '#FFFFFF');
      R(c[0] - c[2] - 4, c[1] + 4, c[2] * 2 + 12, 1, '#D8E9F3');
    });
    oval(g, s, 120, 92, 90, 26, '#86B78C'); oval(g, s, 118, 90, 86, 24, '#9CC7A0'); oval(g, s, 100, 80, 40, 8, '#B4D8B4');
    oval(g, s, 260, 94, 110, 22, '#7DAE84'); oval(g, s, 258, 92, 106, 20, '#8DBB93'); oval(g, s, 240, 82, 46, 6, '#A6CDA8');
    oval(g, s, 190, 96, 60, 14, '#A9D1AA');
    R(0, 84, 358, 66, '#7DBA55');
    for (i = 0; i < 26; i++) oval(g, s, r() * 358, 112 + r() * 40, 10 + r() * 18, 3 + r() * 5, i % 3 ? '#85C25C' : '#6FA848');
    for (i = 0; i < 260; i++) R(Math.floor(r() * 358), 84 + Math.floor(r() * 66), 1, 1, r() < 0.5 ? '#6FA848' : '#93CC68');
    for (i = 0; i < 40; i++) { x = Math.floor(r() * 358); y = 114 + Math.floor(r() * 34); R(x, y, 1, 2, '#5B963C'); R(x - 1, y - 1, 1, 1, '#93CC68'); R(x + 2, y, 1, 1, '#5B963C'); }
    R(0, 90, 358, 1, '#A9844F'); R(0, 91, 358, 17, '#DDBE84'); R(0, 91, 358, 2, '#D4B379'); R(0, 106, 358, 2, '#D4B379'); R(0, 108, 358, 1, '#A9844F'); R(0, 109, 358, 1, 'rgba(0, 0, 0, .12)');
    for (i = 0; i < 120; i++) R(Math.floor(r() * 358), 93 + Math.floor(r() * 13), 1, 1, r() < 0.5 ? '#D4B379' : '#E9D2A2');
    for (i = 0; i < 18; i++) { x = Math.floor(r() * 356); y = 94 + Math.floor(r() * 11); R(x, y + 1, 3, 1, 'rgba(60, 40, 20, .25)'); R(x, y, 3, 1, '#B8955D'); R(x, y - 1, 1, 1, '#F0DBAE'); }
    for (x = 0; x < 358; x += 3) if (r() < 0.5) { R(x, 90, 1, 2, '#6FA848'); }
    function keep(cx, nat) {   // a small tower with a tiled roof and a flag
      var N = U.NATIONS[nat];
      R(cx - 18, 52, 36, 42, INK); R(cx - 16, 54, 32, 38, '#7E705C');
      for (var by = 54; by < 92; by += 8) for (var bx = (by / 8) % 2 ? -8 : 0; bx < 32; bx += 16) {
        var x0 = Math.max(0, bx + 1), x1 = Math.min(32, bx + 16);
        R(cx - 16 + x0, by + 1, x1 - x0, Math.min(7, 91 - by), '#B3A48B'); R(cx - 16 + x0, by + 1, x1 - x0, 1, '#CDC0A6'); R(cx - 16 + x0, by + 7, x1 - x0, 1, '#968670');
      }
      R(cx - 6, 74, 12, 20, INK); R(cx - 4, 76, 8, 18, '#7A4A26'); R(cx - 4, 76, 2, 18, '#9A6436'); R(cx, 76, 1, 18, '#55321A');
      for (var k = 0; k < 12; k += 2) { var wd = 20 + k * 2; R(cx - wd / 2 - 2, 38 + k, wd + 4, 2, INK); R(cx - wd / 2, 38 + k, wd, 2, k % 6 === 2 ? N.A : N.a); if (k % 6 === 2) R(cx - wd / 2, 38 + k, wd, 1, N.L); }
      R(cx - 26, 50, 52, 2, INK); R(cx - 28, 46, 4, 4, INK); R(cx + 24, 46, 4, 4, INK); R(cx - 27, 46, 2, 1, '#F0C040'); R(cx + 25, 46, 2, 1, '#F0C040');
      R(cx - 1, 22, 2, 16, INK); R(cx + 1, 22, 12, 8, INK); R(cx + 1, 24, 10, 4, N.A); R(cx + 1, 24, 10, 1, N.L);
    }
    keep(16, foeNat); keep(342, myNat);
    return mapBgC;
  }
  function drawMap(dt) {
    if (!mapCv) return;   // v1.33.0: no battlefield preview
    var css = mapCv.clientWidth || 358;
    var k = dpr();
    var w = Math.round(css * k), h = Math.round(css * 150 / 358 * k);
    if (mapCv.width !== w || mapCv.height !== h) { mapCv.width = w; mapCv.height = h; }
    var g = mapCv.getContext('2d');
    g.imageSmoothingEnabled = false;
    var s = w / 358;
    g.drawImage(mapBg(w, h, s), 0, 0);
    mapT += dt;
    var px = Math.max(1, Math.round(s));
    var team = rec.team;
    for (var i = 0; i < team.length; i++) {
      var id = team[i];
      var x = 300 - i * 46 - (REDUCED ? 0 : (mapT * 12) % 46);
      var kind = (!REDUCED && Math.floor(mapT * 4 + i) % 2) ? 'walk' : 'idle';
      g.drawImage(sprite(id, natOf(id, team), kind, true, px), Math.round((x + 17) * s - FW * px / 2), Math.round(98 * s) - FH * px);
    }
    var foes = stg(stageSel).theirs;
    for (var j = 0; j < 2; j++) {
      var fid = foes[foes.length - 1 - j];
      var fx = 52 + j * 44 + (REDUCED ? 0 : (mapT * 8) % 20);
      var fk = (!REDUCED && Math.floor(mapT * 4 + j) % 2) ? 'walk' : 'idle';
      g.drawImage(sprite(fid, natOf(fid, foes), fk, false, px), Math.round((fx + 17) * s - FW * px / 2), Math.round(98 * s) - FH * px);
    }
  }
  function mapLoop(now) {
    var dt = mapLast ? Math.min(0.1, (now - mapLast) / 1000) : 0;
    mapLast = now;
    drawMap(dt);
    if (!REDUCED) mapRaf = requestAnimationFrame(mapLoop);
  }
  function startMap() { stopMap(); if (!mapCv) return; mapLast = 0; mapRaf = requestAnimationFrame(mapLoop); }   // v1.33.0: 전장 미리보기 is gone, so nothing to animate
  function stopMap() { if (mapRaf) cancelAnimationFrame(mapRaf); mapRaf = 0; }

  $('editBtn').addEventListener('click', function () { openPrep(); });
  $('codexBtn').addEventListener('click', function () { openRoster(); });
  /* the hidden door: seven quick taps on the title emblem */
  (function () {
    var taps = [];
    document.querySelector('.bar .brand').addEventListener('click', function () {
      var now = Date.now(); taps = taps.filter(function (x) { return now - x < 4000; }); taps.push(now);
      if (taps.length >= 7 && !ADMIN) { taps = []; enterAdmin(); renderStart(); sfx('reveal', 'legend'); }
    });
  })();
  /* v1.29.0 출진 전 이야기: the first time a place is played from the map, two short lines set the scene
     (who speaks: '' is the narrator, else a hero id). A tap goes on; it never shows again for that place. */
  /* v1.36.0 오프닝 말풍선 (대표님 12-31 "각 전장마다 스토리 입혀서 시작전 오프닝 짧게 말풍선으로").
     Every battle opens with one line of scene (story.N.1), then two speech bubbles: our side's general on the left
     (story.N.2) and the enemy's general on the right (story.N.3), each beside a round portrait in their nation's colour.
     The bubbles pop in one after the other, once (no loop). Each opening shows once per battle; rec.talk is new in
     v1.36.0 so players who saw the old two-line stories (rec.story) see the bubbles once too. */
  var STORY = { 1: ['liubei', 'xiahoudun'], 2: ['guanyu', 'xuhuang'], 3: ['zhangfei', 'caoren'], 4: ['zhugeliang', 'xiahoudun'], 5: ['zhugeliang', 'caoren'], 6: ['zhaoyun', 'caochun'], 7: ['liubei', 'ganning'], 8: ['zhouyu', 'caocao'], 9: ['guanyu', 'caocao'], 10: ['zhugeliang', 'caoren'], 11: ['zhugeliang', 'sunquan'], 12: ['liubei', 'zhangliao'], 13: ['zhangfei', 'zhanghe'], 14: ['fazheng', 'xiahouyuan'], 15: ['machao', 'caohong'], 16: ['huangzhong', 'xiahouba'], 17: ['fazheng', 'xiahouyuan'], 18: ['zhaoyun', 'caocao'], 19: ['liubei', 'caocao'], 20: ['guanping', 'wenpin'], 21: ['guanyu', 'pangde'], 22: ['guanyu', 'lumeng'], 23: ['liubei', 'zhoutai'], 24: ['liubei', 'luxun'], 25: ['zhugeliang', 'xiahouba'], 26: ['zhugeliang', 'chentai'], 27: ['jiangwei', 'wangyi'], 28: ['masu', 'zhanghe'], 29: ['wangping', 'xiahouba'], 30: ['zhugeliang', 'haozhao'], 31: ['zhugeliang', 'chentai'], 32: ['weiyan', 'wangyi'], 33: ['zhugeliang', 'simayi'], 34: ['zhugeliang', 'zhanghe'], 35: ['weiyan', 'simayi'], 36: ['zhugeliang', 'simayi'], 37: ['jiangwei', 'chentai'], 38: ['wangping', 'caohong'], 39: ['jiangwei', 'xiahouba'], 40: ['jiangwei', 'chentai'], 41: ['jiangwei', 'lidian'], 42: ['jiangwei', 'yuejin'], 43: ['jiangwei', 'wangyi'], 44: ['jiangwei', 'jiaxu'], 45: ['jiangwei', 'caoren'], 46: ['jiangwei', 'xuhuang'], 47: ['jiangwei', 'xuhuang'], 48: ['jiangwei', 'xuhuang'], 49: ['liaohua', 'dingfeng'], 50: ['machao', 'luxun'], 51: ['huangyueying', 'luxun'], 52: ['zhaoyun', 'zhoutai'], 53: ['zhugeliang', 'lingtong'], 54: ['weiyan', 'zhoutai'], 55: ['zhangfei', 'chengpu'], 56: ['zhaoyun', 'zhuhuan'], 57: ['huangzhong', 'taishici'], 58: ['machao', 'lumeng'], 59: ['guanyu', 'zhangzhao'], 60: ['liubei', 'sunquan'], 501: ['caocao', 'liubei'], 502: ['zhangliao', 'guanyu'], 503: ['caoren', 'liubei'], 504: ['xiahoudun', 'zhaoyun'], 505: ['caoren', 'zhugeliang'], 506: ['caochun', 'zhaoyun'], 507: ['wenpin', 'guanyu'], 508: ['caocao', 'zhouyu'], 509: ['caocao', 'huanggai'], 510: ['caocao', 'guanyu'], 511: ['caoren', 'ganning'], 512: ['caoren', 'zhouyu'], 513: ['caocao', 'machao'], 514: ['xuchu', 'machao'], 515: ['wangyi', 'machao'], 516: ['caocao', 'sunquan'], 517: ['lidian', 'lumeng'], 518: ['zhangliao', 'sunquan'], 519: ['zhangliao', 'lingtong'], 520: ['zhanghe', 'zhangfei'], 521: ['zhangliao', 'lumeng'], 522: ['caohong', 'machao'], 523: ['xiahouba', 'huangzhong'], 524: ['xiahouyuan', 'liubei'], 525: ['xiahouyuan', 'huangzhong'], 526: ['caocao', 'zhaoyun'], 527: ['caocao', 'liubei'], 528: ['caoren', 'guanyu'], 529: ['pangde', 'guanyu'], 530: ['xuhuang', 'guanping'], 531: ['xuhuang', 'guanyu'], 532: ['caoxiu', 'xusheng'], 533: ['caoren', 'zhuhuan'], 534: ['zhanghe', 'zhuran'], 535: ['caopi', 'xusheng'], 536: ['caoxiu', 'luxun'], 537: ['chentai', 'zhugeliang'], 538: ['wangyi', 'jiangwei'], 539: ['zhanghe', 'masu'], 540: ['xiahouba', 'weiyan'], 541: ['haozhao', 'zhugeliang'], 542: ['chentai', 'zhugeliang'], 543: ['simayi', 'zhugeliang'], 544: ['simayi', 'zhugeliang'], 545: ['zhanghe', 'zhugeliang'], 546: ['manchong', 'sunquan'], 547: ['simayi', 'weiyan'], 548: ['simayi', 'zhugeliang'], 549: ['xiahouba', 'wangping'], 550: ['chentai', 'jiangwei'], 551: ['yuejin', 'jiangwei'], 552: ['wangyi', 'jiangwei'], 553: ['chentai', 'jiangwei'], 554: ['jiaxu', 'jiangwei'], 555: ['caoren', 'jiangwei'], 556: ['xuhuang', 'jiangwei'], 557: ['xuhuang', 'jiangwei'], 558: ['zhanghe', 'zhangyi'], 559: ['xuhuang', 'huangyueying'], 560: ['simayi', 'liubei'], 601: ['zhouyu', 'wenpin'], 602: ['lusu', 'caochun'], 603: ['ganning', 'caocao'], 604: ['huanggai', 'caocao'], 605: ['ganning', 'caoren'], 606: ['zhouyu', 'caoren'], 607: ['sunquan', 'zhangliao'], 608: ['sunquan', 'caocao'], 609: ['lumeng', 'lidian'], 610: ['lusu', 'guanyu'], 611: ['sunquan', 'zhangliao'], 612: ['lingtong', 'zhangliao'], 613: ['lumeng', 'zhangliao'], 614: ['lumeng', 'guanping'], 615: ['lumeng', 'fuqian'], 616: ['lumeng', 'guanping'], 617: ['lumeng', 'liaohua'], 618: ['luxun', 'liaohua'], 619: ['luxun', 'guanxing'], 620: ['panzhang', 'guanyu'], 621: ['lumeng', 'guanyu'], 622: ['panzhang', 'guanyu'], 623: ['sunhuan', 'zhangbao'], 624: ['luxun', 'liubei'], 625: ['luxun', 'liubei'], 626: ['sunhuan', 'wuban'], 627: ['luxun', 'liubei'], 628: ['zhuran', 'fuqian'], 629: ['luxun', 'zhaoyun'], 630: ['xusheng', 'caoxiu'], 631: ['zhuhuan', 'caoren'], 632: ['zhuran', 'zhanghe'], 633: ['panzhang', 'zhanghe'], 634: ['xusheng', 'caopi'], 635: ['sunshao', 'caopi'], 636: ['sunquan', 'wenpin'], 637: ['luxun', 'caoxiu'], 638: ['sunquan', 'manchong'], 639: ['sunquan', 'manchong'], 640: ['zhuran', 'manchong'], 641: ['luxun', 'wenpin'], 642: ['zhuhuan', 'wenpin'], 643: ['zhuran', 'simayi'], 644: ['zhuran', 'wenpin'], 645: ['zhuran', 'chentai'], 646: ['dingfeng', 'wenpin'], 647: ['dingfeng', 'manchong'], 648: ['dingfeng', 'jiaxu'], 649: ['dingfeng', 'liaohua'], 650: ['luxun', 'chentai'], 651: ['luxun', 'jiaxu'], 652: ['zhoutai', 'xiahouba'], 653: ['lingtong', 'chentai'], 654: ['xusheng', 'xiahouba'], 655: ['chengpu', 'wenpin'], 656: ['zhuhuan', 'wangyi'], 657: ['taishici', 'wangyi'], 658: ['lumeng', 'chentai'], 659: ['zhangzhao', 'chentai'], 660: ['sunquan', 'chentai'] };
  function talkRow(id, side, key) {
    var u = U.BY_ID[id], row = el('div', 'st-bub is-' + side + (u ? ' is-' + u.nation : ''));
    if (u) {
      var im = document.createElement('img'); im.className = 'st-face'; im.alt = ''; im.width = 56; im.height = 56;
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TOON.unitSvg(id, u.nation, 4));
      row.appendChild(im);
    }
    var tx = el('div', 'st-say');
    if (u) tx.appendChild(el('b', 'st-who', lbl(u)));
    tx.appendChild(el('p', '', t(key)));
    row.appendChild(tx);
    return row;
  }
  function showStory(n, go) {
    var who = STORY[n], ov = $('storyOv');
    rec.talk = rec.talk || {};
    if (!who || !ov || rec.talk[n]) { go(); return; }
    var box = $('storyLines'); box.textContent = '';
    $('storyTitle').textContent = stNo(n) + '. ' + t('stage.' + n);
    box.appendChild(el('p', 'st-scene', t('story.' + n + '.1')));
    box.appendChild(talkRow(who[0], 'ours', 'story.' + n + '.2'));
    box.appendChild(talkRow(who[1], 'foe', 'story.' + n + '.3'));
    ov.hidden = false;
    var btn = $('storyBtn');
    btn.onclick = function () { ov.hidden = true; rec.talk[n] = 1; saveRec(); go(); };
    btn.focus();
  }
  $('startBtn').addEventListener('click', function () { showStory(stageSel, function () { startBattle(stageSel); }); });

  /* ---------- v1.32.0 오프닝 · 엔딩 (대표님 12-29 "오프닝 엔딩 만들고") ----------
     Four scenes each, drawn in code (no picture files): the sky and land of the scene, the heroes' own portraits,
     a year, a title and two lines. Tap 다음 (or Enter) to go on, 건너뛰기 (or Esc) to close. The opening plays once,
     the first time the game opens; the ending plays once, after the first win at the campaign's last place (280년).
     Both can be watched again from the start screen (the ending once it has been seen). */
  var SCENES = {
    opening: [{ art: 'chaos', key: 'op.1' }, { art: 'peach', key: 'op.2', faces: ['liubei', 'guanyu', 'zhangfei'] },
      { art: 'three', key: 'op.3', faces: ['caocao', 'sunquan', 'liubei'] }, { art: 'march', key: 'op.4', faces: ['zhaoyun', 'liubei', 'zhugeliang'] }],
    ending: [{ art: 'unity', key: 'ed.1' }, { art: 'hall', key: 'ed.2', team: true }, { art: 'scroll', key: 'ed.3', record: true }, { art: 'march', key: 'ed.4' }]
  };
  function sceneArt(kind) {
    var sky = { chaos: ['#5A1E1A', '#C2452E'], peach: ['#FFE3EC', '#FFF7E6'], three: ['#BFD8F2', '#F2EEDC'], march: ['#FFD98A', '#FFF1CF'],
      unity: ['#FFE38A', '#FFF8E0'], hall: ['#3A2A4A', '#7A4A3A'], scroll: ['#E8D9B5', '#F6EED8'] }[kind] || ['#BFD8F2', '#FFF'];
    var o = '<svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="scSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset="1" stop-color="' + sky[1] + '"/></linearGradient></defs>' +
      '<rect width="360" height="200" fill="url(#scSky)"/>';
    var hills = '<path d="M0 150 Q60 112 120 140 T240 132 T360 140 V200 H0Z" fill="#8FBF7A" stroke="#2B2118" stroke-width="2"/><path d="M0 172 Q90 150 180 168 T360 164 V200 H0Z" fill="#6E9F5C" stroke="#2B2118" stroke-width="2"/>';
    if (kind === 'chaos') {
      o += '<circle cx="290" cy="46" r="26" fill="#FFB13A" opacity=".85"/>';
      o += '<path d="M0 150 Q80 128 160 146 T360 138 V200 H0Z" fill="#3A2A22" stroke="#1A120E" stroke-width="2"/>';
      o += '<path d="M120 150 V112 H140 V100 H220 V112 H240 V150Z" fill="#2B1E18" stroke="#1A120E" stroke-width="2"/><path d="M132 100 L180 74 L228 100Z" fill="#2B1E18" stroke="#1A120E" stroke-width="2"/>';
      [[150, 92], [196, 82], [228, 108], [126, 108]].forEach(function (f) { o += '<path d="M' + f[0] + ' ' + f[1] + ' q-10 -14 0 -30 q4 12 10 10 q-2 -10 6 -18 q8 22 -4 38Z" fill="#FF7A1F" stroke="#FFD24A" stroke-width="1.4" class="sc-fire"/>'; });
      o += '<path d="M40 60 q30 -20 60 0 q30 -18 60 2" fill="none" stroke="#7A5A4A" stroke-width="10" stroke-linecap="round" opacity=".5"/>';
      o += '<g transform="translate(60 118)"><path d="M0 34 V-14" stroke="#5B3A22" stroke-width="3"/><path d="M1 -14 h30 l-6 9 6 9 h-30Z" fill="#E8C030" stroke="#2B2118" stroke-width="2"/><text x="15" y="-1" text-anchor="middle" font-size="11" font-weight="900" fill="#5A1E1A">黃</text></g>';
    } else if (kind === 'peach') {
      o += hills;
      o += '<path d="M180 150 C176 120 170 96 150 80 M180 150 C184 120 190 98 214 84 M180 120 C200 110 214 104 240 100" fill="none" stroke="#6B4426" stroke-width="8" stroke-linecap="round"/>';
      [[120, 70, 34], [180, 54, 40], [244, 72, 34], [150, 96, 26], [214, 98, 26]].forEach(function (c) { o += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="#F6A6C0" stroke="#2B2118" stroke-width="2"/>'; });
      for (var i = 0; i < 14; i++) o += '<g transform="translate(' + (30 + i * 23) + ' ' + (30 + (i * 37) % 120) + ') rotate(' + (i * 40) + ')"><path class="sc-petal" style="--i:' + i + '" d="M0 -5 Q4 -1 0 5 Q-4 -1 0 -5Z" fill="#FFD3E0" stroke="#E07A9A" stroke-width=".8"/></g>';
    } else if (kind === 'three') {
      o += hills + '<path d="M0 158 Q120 150 180 166 T360 156" fill="none" stroke="#4A8FC8" stroke-width="9" stroke-linecap="round"/>';
      [[70, 'wei', '魏'], [180, 'shu', '蜀'], [290, 'wu', '吳']].forEach(function (f) {
        var c = U.NATIONS[f[1]].A;
        o += '<g transform="translate(' + f[0] + ' 136)"><path d="M0 14 V-70" stroke="#5B3A22" stroke-width="4"/><circle cx="0" cy="-72" r="4" fill="#F0C040" stroke="#2B2118" stroke-width="2"/>' +
          '<path d="M2 -66 h46 l-9 15 9 15 h-46Z" fill="' + c + '" stroke="#2B2118" stroke-width="2.4" class="sc-flag"/><text x="23" y="-44" text-anchor="middle" font-size="20" font-weight="900" fill="#FFFFFF" stroke="#2B2118" stroke-width="3" paint-order="stroke">' + f[2] + '</text></g>';
      });
    } else if (kind === 'march') {
      o += '<circle cx="180" cy="120" r="44" fill="#FFB13A" opacity=".9"/>' + hills;
      o += '<path d="M160 200 Q170 160 176 140 L184 140 Q190 160 200 200Z" fill="#E0C48A" stroke="#2B2118" stroke-width="2"/>';
      for (var j = 0; j < 6; j++) o += '<g transform="translate(' + (172 + (j % 2) * 8) + ' ' + (190 - j * 9) + ') scale(' + (1 - j * .12) + ')"><path d="M0 0 V-14" stroke="#5B3A22" stroke-width="1.6"/><path d="M1 -14 h8 l-2 3 2 3 h-8Z" fill="#3E9E5A" stroke="#2B2118" stroke-width="1"/></g>';
    } else if (kind === 'unity') {
      for (var r = 0; r < 16; r++) { var a1 = r * 22.5 * Math.PI / 180, a2 = a1 + .2; o += '<path d="M180 120 L' + (180 + Math.sin(a1) * 260).toFixed(1) + ' ' + (120 - Math.cos(a1) * 260).toFixed(1) + ' L' + (180 + Math.sin(a2) * 260).toFixed(1) + ' ' + (120 - Math.cos(a2) * 260).toFixed(1) + 'Z" fill="#FFFFFF" opacity=".35"/>'; }
      o += '<circle cx="180" cy="120" r="40" fill="#FFF6C8" stroke="#F0C040" stroke-width="4"/>' + hills;
      o += '<path d="M110 150 V108 H130 V96 H230 V108 H250 V150Z" fill="#F4E6C2" stroke="#2B2118" stroke-width="2.4"/><path d="M122 96 L180 62 L238 96Z" fill="#F0C040" stroke="#2B2118" stroke-width="2.4"/><rect x="166" y="122" width="28" height="28" rx="12" fill="#6B4426" stroke="#2B2118" stroke-width="2"/>';
      o += '<g transform="translate(180 62)"><path d="M0 0 V-46" stroke="#5B3A22" stroke-width="3"/><path d="M2 -44 h52 l-9 13 9 13 h-52Z" fill="#D2432F" stroke="#2B2118" stroke-width="2.4" class="sc-flag"/><text x="27" y="-25" text-anchor="middle" font-size="14" font-weight="900" fill="#FFF4D6">天下</text></g>';
    } else if (kind === 'hall') {
      o += '<rect y="150" width="360" height="50" fill="#5A3A2A" stroke="#2B2118" stroke-width="2"/>';
      [40, 120, 240, 320].forEach(function (x) { o += '<rect x="' + (x - 9) + '" y="20" width="18" height="132" fill="#B8302A" stroke="#2B2118" stroke-width="2"/><rect x="' + (x - 13) + '" y="16" width="26" height="8" fill="#F0C040" stroke="#2B2118" stroke-width="2"/>'; });
      o += '<path d="M0 20 H360" stroke="#F0C040" stroke-width="6"/>';
    } else {   // scroll
      o += '<rect x="40" y="26" width="280" height="148" rx="8" fill="#FFF8E6" stroke="#2B2118" stroke-width="2.4"/><rect x="28" y="20" width="16" height="160" rx="8" fill="#8A5A2B" stroke="#2B2118" stroke-width="2.4"/><rect x="316" y="20" width="16" height="160" rx="8" fill="#8A5A2B" stroke="#2B2118" stroke-width="2.4"/>';
      for (var k = 0; k < 6; k++) o += '<path d="M' + (290 - k * 42) + ' 44 V' + (150 - (k % 3) * 18) + '" stroke="#C9B27C" stroke-width="5" stroke-linecap="round"/>';
    }
    return o + '</svg>';
  }
  var sceneOn = null;
  function showScenes(name, done) {
    var list = SCENES[name], ov = $('sceneOv'); if (!list || !ov) { if (done) done(); return; }
    var i = 0, back = document.activeElement;
    function close() {
      ov.hidden = true; sceneOn = null; document.removeEventListener('keydown', key, true);
      if (name === 'opening') rec.opSeen = true; else rec.edSeen = true;
      saveRec(); reflectScenes();
      if (back && back.focus && document.body.contains(back)) back.focus();
      if (done) done();
    }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Enter' && document.activeElement !== $('sceneSkip')) { e.preventDefault(); go(); } }
    function go() { if (i < list.length - 1) { i++; paint(); sfx('tap'); } else close(); }
    function paint() {
      var sc = list[i];
      var art = $('sceneArt'); art.innerHTML = sceneArt(sc.art);
      var ids = sc.team ? rec.team.filter(function (id) { return U.BY_ID[id]; }).slice(0, 6) : sc.faces || [];
      if (ids.length && TOON) {
        var row = el('div', 'sc-faces' + (ids.length > 3 ? ' is-many' : ''));
        ids.forEach(function (id, n) {
          var d = U.BY_ID[id], im = document.createElement('img');
          im.className = 'sc-face'; im.alt = ''; im.style.setProperty('--i', n);
          im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TOON.unitSvg(id, d.nation === 'any' ? natOf(id, rec.team) : d.nation, sc.team ? lookFor(id, lvOf(id), starOf(id)) : 5));   // v1.32.0: the opening shows each hero in its own final form (its banner, colour and aura); the ending as you raised them
          row.appendChild(im);
        });
        art.appendChild(row);
      }
      var stars = 0; STAGES.forEach(function (st) { stars += rec.stars[st.n] || 0; });
      var arg = { n: ids.length, plays: rec.plays, wins: rec.wins, stars: stars, all: STAGES.length * 3, heroes: castCount().hero };
      $('sceneKicker').textContent = t(sc.key + '.k', arg);
      $('sceneTitle').textContent = t(sc.key + '.t', arg);
      $('sceneText').textContent = t(sc.key + '.x', arg);
      var dots = $('sceneDots'); dots.textContent = '';
      list.forEach(function (_, n) { dots.appendChild(el('i', n === i ? 'is-on' : '')); });
      $('sceneNext').textContent = t(i < list.length - 1 ? 'scene.next' : name === 'opening' ? 'scene.start' : 'scene.end');
      var card = ov.querySelector('.scene-card'); card.classList.remove('is-in'); void card.offsetWidth; card.classList.add('is-in');
      say(t(sc.key + '.t', arg) + '. ' + t(sc.key + '.x', arg));
    }
    $('sceneNext').onclick = go;
    $('sceneSkip').onclick = close;
    $('sceneArt').onclick = go;
    document.addEventListener('keydown', key, true);
    sceneOn = name; ov.hidden = false; paint(); $('sceneNext').focus();
  }
  function reflectScenes() { var b = $('edAgain'); if (b) b.hidden = !(rec.edSeen || ADMIN); }
  /* v1.37.0 오프닝 영상 (대표님 12-31 "이거 … 오프닝에 넣고", "오프닝 교체야"): the opening is now the 24-second video
     opening.mp4 (720×1280, H.264/AAC, 4 MB, moov at the front so it starts while it loads). It plays once the first time,
     after the MonoMint logo, and again from 오프닝 다시 보기. 건너뛰기, Esc or Enter close it; it closes by itself at the end.
     Sound follows the game's sound switch; if the phone blocks sound before a tap, it plays muted with a 소리 켜기 button.
     The file loads only when the video opens (preload none). If it cannot play (no file, an old browser, no network for
     8 seconds), the old drawn four-scene opening shows instead, so the first run never sits on a black screen. */
  var OPV_SRC = 'opening.mp4?v=1.37.0', opvOn = false;
  function showOpening(done) {
    var ov = $('opVideoOv'), v = $('opVideo');
    if (!ov || !v || !v.canPlayType || !v.canPlayType('video/mp4')) { showScenes('opening', done); return; }
    var back = document.activeElement, ended = false, wait = 0, snd = $('opvSound');
    function off() {
      document.removeEventListener('keydown', key, true);
      v.onended = v.onerror = v.onplaying = null; clearTimeout(wait);
      try { v.pause(); } catch (e) { /* ignore */ }
      v.removeAttribute('src'); v.load();
      ov.hidden = true; opvOn = false;
    }
    function close() {
      if (ended) return; ended = true; off();
      rec.opSeen = true; saveRec(); reflectScenes();
      if (A && current === 'start') A.music('lobby');
      if (back && back.focus && document.body.contains(back)) back.focus();
      if (done) done();
    }
    function fallback() { if (ended) return; ended = true; off(); showScenes('opening', done); }
    function key(e) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } }
    function soundBtn() { snd.hidden = false; snd.textContent = t(v.muted ? 'opv.soundOn' : 'opv.soundOff'); }
    snd.hidden = true;
    snd.onclick = function () { v.muted = !v.muted; if (!v.muted && rec.muted) { rec.muted = false; if (A) A.setMuted(false); saveRec(); reflectSound(); } soundBtn(); };
    $('opvSkip').onclick = close;
    v.onended = close;
    v.onerror = fallback;
    v.onplaying = function () { clearTimeout(wait); };
    wait = setTimeout(function () { if (v.paused || v.readyState < 2) fallback(); }, 8000);
    document.addEventListener('keydown', key, true);
    if (A) A.music(null);   // the lobby music waits while the video has its own sound
    opvOn = true; ov.hidden = false;
    v.muted = !!rec.muted; v.src = OPV_SRC; v.currentTime = 0;
    var p = v.play();
    if (p && p.catch) p.catch(function () {   // sound before a tap is blocked on some phones: play muted, offer sound
      if (ended) return;
      v.muted = true; soundBtn();
      var q = v.play(); if (q && q.catch) q.catch(fallback);
    });
    if (rec.muted) soundBtn();
    $('opvSkip').focus();
  }
  $('opAgain').addEventListener('click', function () { showOpening(); });
  $('edAgain').addEventListener('click', function () { showScenes('ending'); });

  /* ---------- roster / codex ---------- */
  /* v1.12.0: 장수 도감 is its own screen (look, level up, recruit); the line-up is made on 출전 준비 */
  var draft = [], pick = null, rosterNote = '', rosterFrom = 'start', rosterMode = 'codex';
  /* v1.33.1 (대표님 "강화는 장수 강화도 포함", "편성에서 강화 페이지로 넘어가는 구조"): the same screen opens as
     장수 강화 (mode 'up'): only the heroes held, the line-up first, then those that can level or evolve now (▲) */
  function canUp(id) {
    if (!rec.owned[id]) return false;
    var d = U.BY_ID[id], lv = lvOf(id), sh = rec.shards[id] || 0, c;
    if (lv < E.LV_MAX) { c = E.levelCost(lv, d.tier); return rec.coins >= c.coins && sh >= c.shards; }
    if (d.tier === 'soldier' || starOf(id) >= E.STAR_MAX) return false;
    c = E.starCost(starOf(id)); return rec.coins >= c.coins && sh >= c.shards;
  }
  function upCount() { return U.UNITS.filter(function (d) { return lineCard(d) && canUp(d.id); }).length; }
  function openUp(id, from) { openRoster(id, from, 'up'); }
  function reflectCoins() { var c = t('coins', { n: rec.coins.toLocaleString() }); $('campCoins').textContent = c; $('subCoins').textContent = c; }
  function reflectUp() { var n = upCount(); $('upLine').textContent = n ? t('upLine', { n: n }) : t('upNone'); $('upBtn').classList.toggle('has-up', n > 0); }
  function openRoster(id, from, mode) {
    rosterMode = mode === 'up' ? 'up' : 'codex';
    draft = rec.team.slice();
    pick = (id && U.BY_ID[id]) ? id : draft[0] || 'guanyu';
    rosterFrom = from || 'start';
    if (rosterMode === 'up' && !(id && rec.owned[id])) pick = rec.team[0] || pick;
    rosterNote = '';
    show('roster');
    cardsIn = true;   /* v1.7.0: cards come in one after another, only when the screen opens */
    renderRoster();
    cardsIn = false;
  }
  var cardsIn = false;
  /* v1.14.0: 90 heroes — the codex and the bench sort by grade and filter by nation (전체 · 촉 · 위 · 오) */
  var TIER_RANK = { legend: 0, hero: 1, rare: 2, common: 3, soldier: 4 };
  var natPick = { codex: 'all', prepBench: 'all' };
  function cast(where) {
    var f = natPick[where] || 'all';
    return U.UNITS.map(function (d, i) { return { d: d, i: i }; })
      .filter(function (x) { return (f === 'all' || x.d.nation === f || x.d.nation === 'any') && lineCard(x.d) && (where !== 'codex' || rosterMode !== 'up' || rec.owned[x.d.id]); })
      .sort(function (a, b) {
        if (where === 'codex' && rosterMode === 'up') {
          var ta = rec.team.indexOf(a.d.id), tb = rec.team.indexOf(b.d.id);
          if ((ta >= 0) !== (tb >= 0)) return ta >= 0 ? -1 : 1;
          if (ta >= 0) return ta - tb;
          var ua = canUp(a.d.id), ub = canUp(b.d.id);
          if (ua !== ub) return ua ? -1 : 1;
        }
        return (TIER_RANK[a.d.tier] - TIER_RANK[b.d.tier]) || (lineRank(a.d) - lineRank(b.d)) || (a.i - b.i);
      })
      .map(function (x) { return x.d; });
  }
  /* v1.15.0: soldiers come in their 병과 계통 order (보병 · 궁병 · 기병 · 책사 · 근위, base first) */
  function lineRank(d) {
    var at = d.tier === 'soldier' && U.lineOf(d.id);
    return at ? U.LINE_IDS.indexOf(at.line) * 10 + at.step : 0;
  }
  function natFilter(where, redraw) {
    var box = $(where), bar = box.previousElementSibling;
    if (!bar || !bar.classList.contains('nat-filter')) { bar = el('div', 'nat-filter'); bar.setAttribute('role', 'group'); box.parentNode.insertBefore(bar, box); }
    bar.textContent = '';
    bar.setAttribute('aria-label', t('natFilter'));
    ['all', 'shu', 'wei', 'wu'].forEach(function (n) {
      var b = el('button', 'nf-chip' + (n === 'all' ? '' : ' nf-chip--' + n) + (natPick[where] === n ? ' is-on' : ''), n === 'all' ? t('natAll') : lbl(U.NATIONS[n]));
      b.type = 'button';
      b.setAttribute('aria-pressed', natPick[where] === n ? 'true' : 'false');
      b.addEventListener('click', function () { natPick[where] = n; redraw(); });
      bar.appendChild(b);
    });
  }
  function stagger(el, i) { if (cardsIn && !REDUCED) { el.classList.add('is-in-anim'); el.style.animationDelay = Math.min(i, 24) * 30 + 'ms'; } }
  /* v1.31.0 총 장수 수: heroes held out of all 90, and soldier lines opened out of 5 (a line counts once, whatever stage) */
  function castCount() {
    var hs = U.UNITS.filter(function (d) { return d.tier !== 'soldier'; }), hg = hs.filter(function (d) { return rec.owned[d.id]; }).length;
    var lg = U.LINE_IDS.filter(function (k) { return U.LINES[k].some(function (id) { return rec.owned[id]; }); }).length;
    return { hero: hg, heroAll: hs.length, line: lg, lineAll: U.LINE_IDS.length, got: hg + lg, all: hs.length + U.LINE_IDS.length };
  }
  function renderRoster() {
    var cc = castCount(), up = rosterMode === 'up';
    $('rosterTitle').textContent = t(up ? 'upTitle' : 'rosterTitle');
    $('rosterHint').textContent = t(up ? 'upHint' : 'rosterHint');
    $('rosterCollect').hidden = up;
    $('slotCount').textContent = up ? '▲' + upCount() : cc.got + '/' + cc.all;
    $('rosterTotal').textContent = t('castTotal', { a: cc.hero, b: cc.heroAll, c: cc.line, d: cc.lineAll });
    $('rosterFill').style.width = Math.round(cc.got / cc.all * 100) + '%';
    $('rosterBonus').textContent = collectText();
    var box = $('codex');
    box.textContent = '';
    natFilter('codex', renderRoster);
    cast('codex').forEach(function (d, di) {
      var b = document.createElement('button');
      b.type = 'button';
      var inTeam = draft.indexOf(d.id) >= 0;
      var have = !!rec.owned[d.id];
      b.className = 'u-card nat-' + d.nation + (inTeam ? ' is-in' : '') + (pick === d.id ? ' is-pick' : '') + (have ? '' : ' is-locked') + (have && awake(d.id) ? ' is-awake' : '') + evoCls(d.id);
      b.setAttribute('aria-pressed', pick === d.id ? 'true' : 'false');
      b.appendChild(unitCanvas(d.id, d.nation === 'any' ? natOf(d.id, draft.length ? draft : rec.team) : d.nation, 'idle', true));
      b.appendChild(nameTag(d.id, have));
      var tier = document.createElement('span');
      tier.className = 'tier tier--' + d.tier;
      tier.textContent = lbl(U.TIERS[d.tier]);
      b.appendChild(tier);
      if (inTeam) {
        var mk = document.createElement('span');
        mk.className = 'in-mark';
        mk.textContent = String(draft.indexOf(d.id) + 1);
        b.appendChild(mk);
      }
      if (!have) { var lk = document.createElement('span'); lk.className = 'lock-mark'; lk.textContent = t(d.tier === 'soldier' ? 'getTrain' : 'getRecruit'); b.appendChild(lk);
        var q = el('span', 'q-mark', '?'); q.setAttribute('aria-hidden', 'true'); b.appendChild(q); }
      else if (awake(d.id)) b.appendChild(el('span', 'awake-mark', t('awake')));
      if (have && canUp(d.id)) { var um = el('span', 'up-mark', '▲'); um.title = t('upCan'); b.appendChild(um); }
      b.setAttribute('aria-label', nm(d) + ', ' + lbl(U.TIERS[d.tier]) + (have ? ', ' + lvTxt(d.id) + (awake(d.id) ? ' ' + t('awake') : '') : ', ' + t('notOwned')) + (inTeam ? ', ' + (draft.indexOf(d.id) + 1) : ''));
      b.addEventListener('click', function () { pick = d.id; rosterNote = ''; renderRoster(); var dt = $('detail'); if (dt && dt.scrollIntoView) dt.scrollIntoView({ block: 'start', behavior: REDUCED ? 'auto' : 'smooth' }); });
      tipOn(b, function () { return unitTip(d.id, d.nation === 'any' ? natOf(d.id, draft.length ? draft : rec.team) : d.nation); });
      stagger(b, di);
      box.appendChild(b);
    });
    renderDetail();
  }

  /* bar lengths: against the strongest unit in that stat */
  /* v1.30.0 능력치 막대 통일: every bar is the number printed beside it, out of the highest that number goes in the game,
     with one set of grade steps for all four. (Before, attack drew damage per second while it printed the hit, and
     range and speed drew a rank among all units, so bars and numbers disagreed from row to row and hero to hero.)
     Health and attack grow with level and stars, so their top is the most any unit reaches at Lv10 ★3,
     and a faint bar shows how far this one can grow; range and speed never change. */
  var GROW_MAX = (1 + E.LV_STEP * (E.LV_MAX - 1)) * (1 + E.STAR_STEP * E.STAR_MAX), statTop = {};
  var STAT_GROWS = { hp: true, atk: true };
  function statGrade(pct) { return pct >= 0.8 ? 'S' : pct >= 0.6 ? 'A' : pct >= 0.4 ? 'B' : pct >= 0.22 ? 'C' : 'D'; }
  function statNow(k, d, mul) {
    var grow = STAT_GROWS[k] ? GROW_MAX : 1, m = STAT_GROWS[k] ? mul : 1;
    if (!statTop[k]) statTop[k] = U.UNITS.reduce(function (t0, o) { return Math.max(t0, o[k]); }, 0) * grow;
    var pct = Math.min(1, d[k] * m / statTop[k]), pot = Math.min(1, d[k] * grow / statTop[k]);
    return { pct: pct, pot: pot, g: statGrade(pct) };
  }
  function renderDetail() {
    var box = $('detail');
    box.textContent = '';
    var d = U.BY_ID[pick];
    if (!d) return;
    /* v1.10.0: the same trading card as the bubble, bigger; then a level track and two buttons */
    var card = unitTip(d.id, d.nation === 'any' ? natOf(d.id, draft) : d.nation).node;
    card.classList.add('hc--detail');
    box.appendChild(card);
    /* v1.29.0 장수도감 이야기: who this hero was, in a sentence or two (heroes only) */
    if (d.tier !== 'soldier' && t('bio.' + d.id) !== 'bio.' + d.id) {
      var bio = el('div', 'hc-bio'); bio.appendChild(el('b', 'hc-bio-h', t('bioHead'))); bio.appendChild(el('p', '', t('bio.' + d.id))); box.appendChild(bio);
    }

    var have = !!rec.owned[d.id];
    var lvBox = el('div', 'lv-box');
    var up = el('button', 'lv-btn'); up.type = 'button';
    if (have) {
      var lv = lvOf(d.id), c = E.levelCost(lv, d.tier), sh = rec.shards[d.id] || 0;
      var head = el('div', 'lv-head');
      head.appendChild(el('b', 'lv-big', t('lv', { n: lv })));
      head.appendChild(el('span', 'lv-pct', t('lvBoost', { pct: Math.round(E.LV_STEP * (lv - 1) * 100) })));
      lvBox.appendChild(head);
      var pips = el('div', 'lv-pips'); pips.setAttribute('aria-hidden', 'true');
      for (var i = 1; i <= E.LV_MAX; i++) pips.appendChild(el('i', i <= lv ? 'is-on' : ''));
      lvBox.appendChild(pips);
      if (lv >= E.LV_MAX) { up.textContent = t('levelMax', { n: lv }); up.disabled = true; }
      else {
        if (c.shards) {
          var sr = el('div', 'lv-shard');
          sr.appendChild(el('span', '', t('shardHave', { s: sh, n: c.shards })));
          var tr = el('i', 'lv-tr'), f = el('i'); f.style.width = Math.min(100, Math.round(sh / c.shards * 100)) + '%'; tr.appendChild(f); sr.appendChild(tr);
          lvBox.appendChild(sr);
        } else lvBox.appendChild(el('span', 'lv-shard lv-shard--free', d.tier === 'soldier' ? t('soldierLvFree') : t('shardFree', { s: sh })));   // v1.15.0: soldiers have no shards at all
        up.textContent = c.shards ? t('levelUpShard', { a: lv, b: lv + 1, c: c.coins, s: c.shards }) : t('levelUp', { a: lv, b: lv + 1, c: c.coins });
        up.addEventListener('click', function () { levelUp(d.id); });
      }
    } else if (d.tier === 'soldier') {
      /* v1.15.0 병과 계통: a soldier is trained with coins, one step after another along its line */
      var tc = E.trainCheck(d.id, rec), prevNm = tc.prev ? nm(U.BY_ID[tc.prev]) : '';
      lvBox.appendChild(el('span', 'lv-shard lv-shard--free', tc.why === 'prev' ? t('trainNeedPrev', { name: prevNm }) :
        tc.why === 'prevLv' ? t('trainNeedLv', { name: prevNm, n: U.LINE_NEED }) : t('trainHint')));
      up.textContent = t('train', { c: (tc.cost || 0).toLocaleString() });
      up.disabled = tc.why === 'prev' || tc.why === 'prevLv';
      up.addEventListener('click', function () { train(d.id); });
    } else {
      var need = E.RECRUIT[d.tier] || 0, hv = rec.shards[d.id] || 0;
      var rate = E.RATES[d.tier] != null ? E.RATES[d.tier] : 1 - E.RATES.legend - E.RATES.hero - E.RATES.rare;
      lvBox.appendChild(el('span', 'lv-shard lv-shard--free', t('howRecruit', { tier: lbl(U.TIERS[d.tier]), p: Math.round(rate * 1000) / 10 })));
      var sr2 = el('div', 'lv-shard');
      sr2.appendChild(el('span', '', t('recruitNeed', { have: hv, need: need })));
      var tr2 = el('i', 'lv-tr'), f2 = el('i'); f2.style.width = (need ? Math.min(100, Math.round(hv / need * 100)) : 0) + '%'; tr2.appendChild(f2); sr2.appendChild(tr2);
      lvBox.appendChild(sr2);
      up.textContent = t('recruit', { n: need });
      up.disabled = hv < need;
      up.addEventListener('click', function () { recruit(d.id); });
    }
    lvBox.appendChild(up);
    box.appendChild(lvBox);
    if (have && d.tier !== 'soldier') {   // v1.27.0 장수 진화: ★1·★2·★3 after Lv10
      var sn = starOf(d.id), sbx = el('div', 'star-box'), shd = el('div', 'star-head');
      shd.appendChild(el('b', '', t('starTitle')));
      var spp = el('span', 'star-pips'); spp.setAttribute('aria-label', t('starAria', { n: sn, max: E.STAR_MAX }));
      for (var si = 1; si <= E.STAR_MAX; si++) spp.appendChild(el('i', si <= sn ? 'is-on' : '', '★'));
      shd.appendChild(spp); sbx.appendChild(shd);
      var sbt = el('button', 'lv-btn star-btn'); sbt.type = 'button';
      if (lvOf(d.id) < E.LV_MAX) { sbx.appendChild(el('span', 'lv-shard lv-shard--free', t('starNeedLv', { n: E.LV_MAX }))); sbt.textContent = t('starLocked'); sbt.disabled = true; }
      else if (sn >= E.STAR_MAX) { sbx.appendChild(el('span', 'lv-shard lv-shard--free', t('starMaxNote', { pct: Math.round(E.STAR_STEP * sn * 100) }))); sbt.textContent = t('starMax'); sbt.disabled = true; }
      else {
        var scst = E.starCost(sn), shv = rec.shards[d.id] || 0;
        sbx.appendChild(el('span', 'lv-shard lv-shard--free', t('starNext', { n: sn + 1, pct: Math.round(E.STAR_STEP * (sn + 1) * 100) })));
        var ssr = el('div', 'lv-shard'); ssr.appendChild(el('span', '', t('starShard', { s: shv, n: scst.shards })));
        var str = el('i', 'lv-tr'), sf = el('i'); sf.style.width = Math.min(100, Math.round(shv / scst.shards * 100)) + '%'; str.appendChild(sf); ssr.appendChild(str); sbx.appendChild(ssr);
        sbt.textContent = t('starUp', { n: sn + 1, c: scst.coins.toLocaleString(), s: scst.shards });
        sbt.addEventListener('click', function () { starUp(d.id); });
      }
      sbx.appendChild(sbt);
      box.appendChild(sbx);
    }
    if (d.tier === 'soldier') box.appendChild(lineTrack(d.id));

    /* v1.12.0: no 넣기·빼기 here any more; one link takes this hero to 출전 준비 */
    var go = el('button', 'link-btn d-go', t(draft.indexOf(d.id) >= 0 ? 'inTeamGo' : 'toPrep'));
    go.type = 'button';
    go.addEventListener('click', function () { openPrep(); });
    box.appendChild(go);
    if (rosterNote) { var n = document.createElement('p'); n.className = 'd-note'; n.textContent = rosterNote; box.appendChild(n); }
    /* v1.33.1 장수 강화: the name, level and coins first, then the level and evolve buttons, the full card last */
    if (rosterMode === 'up') {
      var cardN = box.querySelector('.hc--detail'), bioN = box.querySelector('.hc-bio');
      var uh = el('p', 'up-head'); uh.appendChild(el('b', '', nm(d))); uh.appendChild(el('span', '', lvTxt(d.id))); uh.appendChild(el('em', '', t('coins', { n: rec.coins.toLocaleString() })));
      box.insertBefore(uh, box.firstChild);
      if (bioN) box.removeChild(bioN);
      if (cardN) box.appendChild(cardN);
    }
  }
  function levelUp(id) {
    var lv = lvOf(id), c = E.levelCost(lv, U.BY_ID[id].tier);
    if (lv >= E.LV_MAX) return;
    if (rec.coins < c.coins || (rec.shards[id] || 0) < c.shards) { rosterNote = t(rec.coins < c.coins ? 'noCoins' : 'noShards'); sfx('no'); renderDetail(); return; }
    rec.coins -= c.coins; rec.shards[id] -= c.shards; rec.lv[id] = lv + 1;
    spriteCache = {};   // the figure may have changed its look
    saveRec(); sfx('levelUp'); rosterNote = t('leveled', { name: nm(U.BY_ID[id]), n: lv + 1 });
    renderRoster();
    if (lv + 1 === E.LV_MAX) showAwaken(id);
  }
  /* 각성: shown once, at the moment a unit reaches the max level (a level is only gained once) */
  /* v1.27.0 장수 진화 */
  function starOf(id) { return (rec.star && rec.star[id]) || 0; }
  /* v1.34.2 (대표님 "이렇게 보이는 게 좋더라, 편성에서나 강화에서도, 국가별 색상과 함께"): the name tag of the battle
     cards, everywhere: the name in a band of its nation's colour, with Lv and the stars small beside it */
  function nameTag(id, have) {
    var g = el('span', 'nm-tag'); g.appendChild(el('span', 'd-nm', nm(U.BY_ID[id])));
    if (have !== false) { var lv = el('i', 'd-lvs', 'Lv' + lvOf(id)); if (starOf(id)) lv.appendChild(el('em', '', '★'.repeat(starOf(id)))); g.appendChild(lv); }
    return g;
  }
  function lvTxt(id) { var n = starOf(id); return t('lv', { n: lvOf(id) }) + (n ? ' ' + '★'.repeat(n) : ''); }
  function starUp(id) {
    var d = U.BY_ID[id], n = starOf(id);
    if (!d || d.tier === 'soldier' || lvOf(id) < E.LV_MAX || n >= E.STAR_MAX) return;
    var c = E.starCost(n);
    if (rec.coins < c.coins || (rec.shards[id] || 0) < c.shards) { rosterNote = t(rec.coins < c.coins ? 'noCoins' : 'noShards'); sfx('no'); renderDetail(); return; }
    rec.coins -= c.coins; rec.shards[id] -= c.shards; rec.star[id] = n + 1;
    saveRec(); sfx('reveal', n + 1 >= E.STAR_MAX ? 'legend' : 'hero'); buzz([30, 40, 60]);
    rosterNote = t('starDone', { name: nm(d), n: n + 1, pct: Math.round(E.STAR_STEP * (n + 1) * 100) });
    renderRoster();
    if (n + 1 >= E.STAR_MAX) showAwaken(id, true);
  }
  function showAwaken(id, evo) {
    var back = document.activeElement;
    var ov = el('div', 'aw-ov');
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'awTitle');
    var card = el('div', 'aw-card aw-t-' + U.BY_ID[id].tier), art = el('div', 'aw-art');   // v1.33.5: the window dresses by grade
    art.appendChild(el('i', 'aw-rays'));
    if (TOON) {
      var img = el('img'); img.alt = '';
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TOON.unitSvg(id, natOf(id, rec.team), evo ? 5 : 4));
      art.appendChild(img);
    } else art.appendChild(unitCanvas(id, natOf(id, rec.team), 'idle', false, 2, true));
    card.appendChild(art);
    var h = el('b', 'aw-title', t(evo ? 'evoTitle' : 'awakeTitle', { name: nm(U.BY_ID[id]) })); h.id = 'awTitle'; card.appendChild(h);
    var ev = evo && TOON && TOON.EVO ? TOON.EVO[id] : null;
    card.appendChild(el('p', 'aw-sub', ev ? t('evoSub', { name: nm(U.BY_ID[id]), ch: ev[0], aura: t('evoAura.' + ev[2]) }) : t('awakeSub', { n: E.LV_MAX })));
    var ok = el('button', 'lv-btn aw-ok', t('awakeOk')); ok.type = 'button'; card.appendChild(ok);
    ov.appendChild(card);
    function close() {
      document.removeEventListener('keydown', key, true);
      ov.remove();
      var again = document.querySelector('#detail .d-go');   // the level button is disabled now
      if (again) again.focus(); else if (back && back.focus) back.focus();
    }
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); ok.focus(); }
    }
    ok.addEventListener('click', close);
    document.addEventListener('keydown', key, true);
    document.body.appendChild(ov);
    ok.focus();
    sfx('reveal', 'legend'); buzz(60);
  }
  /* v1.6.0 성채, v1.13.0 ten levels: each level-up changes the castle's shape. The picture in the card is the
     same drawing the battle uses (toon.js), and it grows into the new shape when bought. */
  var keepNote = '', keepGrow = false;
  function keepName(lv) { return t('keep.' + E.KEEP[lv].id); }
  /* v1.27.0 처음 3판: after the first win of stages 1, 2 and 3, one tip points at the next menu to try
     (모집, then 편성, then 군영). A tap on the tip or on that menu puts it away for good. */
  var NAV_TIPS = [{ st: 1, id: 'gachaBtn', key: 'navTip.recruit' }, { st: 2, id: 'hubTeam', key: 'navTip.team' }, { st: 3, id: 'keepTile', key: 'navTip.camp' }];
  function navTipNow() { var g = rec.guide || 0, tip = NAV_TIPS[g]; return tip && rec.stars[tip.st] > 0 && !ADMIN ? tip : null; }
  function renderNavTip() {
    var box = $('navTip'); if (!box) return;
    NAV_TIPS.forEach(function (x) { var b = $(x.id); if (b) b.classList.remove('is-tip'); });
    var tip = navTipNow();
    box.hidden = !tip;
    if (!tip) return;
    $('navTipText').textContent = t(tip.key);
    $(tip.id).classList.add('is-tip');
    box.setAttribute('data-at', String(NAV_TIPS.indexOf(tip)));
  }
  function navTipDone() { var tip = navTipNow(); if (!tip) return; rec.guide = (rec.guide || 0) + 1; saveRec(); renderNavTip(); }
  /* v1.25.0 보물: each chapter's stars open its treasure step by step (12 · 24 · 36). Nothing new is saved. */
  function chStars(ch) { return STAGES.reduce(function (a, st) { return a + (st.ch === ch ? (rec.stars[st.n] || 0) : 0); }, 0); }
  function treasureLevels() { var o = {}; E.TREASURE.forEach(function (tr) { o[tr.ch] = E.treasureLevel(chStars(tr.ch)); }); return o; }
  function tresFx(tr, lv, up) { var v = E.tresValue(tr, lv, up == null ? rec.tresUp[tr.ch] : up); return t('tres.fx.' + tr.stat, { v: tr.stat === 'food' ? v : Math.round(v * 100) }); }
  var TRES_ICON = {
    qinggang: '<path d="M24 5l3 4v22h-6V9z" fill="#E6EEF8" stroke="#24324A" stroke-width="2" stroke-linejoin="round"/><path d="M24 8v22" stroke="#9FB3CF" stroke-width="1.5"/><path d="M14 31h20v4H14z" fill="#F2C24A" stroke="#24324A" stroke-width="2" stroke-linejoin="round"/><path d="M21 35h6v7h-6z" fill="#8A4A24" stroke="#24324A" stroke-width="2"/><circle cx="24" cy="44" r="2.5" fill="#F2C24A" stroke="#24324A" stroke-width="1.6"/>',
    bazhen: '<path d="M24 5l13.4 5.6L43 24l-5.6 13.4L24 43l-13.4-5.6L5 24l5.6-13.4z" fill="#F6EAD0" stroke="#24324A" stroke-width="2" stroke-linejoin="round"/><path d="M24 12l8.5 3.5L36 24l-3.5 8.5L24 36l-8.5-3.5L12 24l3.5-8.5z" fill="none" stroke="#3F72C8" stroke-width="2"/><circle cx="24" cy="24" r="5" fill="#24324A"/><circle cx="24" cy="21.5" r="1.6" fill="#FFFFFF"/><circle cx="24" cy="26.5" r="1.6" fill="#24324A" stroke="#FFFFFF" stroke-width="1"/>',
    muniu: '<path d="M8 20h28l4 6v8H8z" fill="#C98A4A" stroke="#24324A" stroke-width="2" stroke-linejoin="round"/><path d="M36 20l5-6 3 2-3 6" fill="#C98A4A" stroke="#24324A" stroke-width="2" stroke-linejoin="round"/><path d="M12 20v-5h18v5" fill="#F2D27A" stroke="#24324A" stroke-width="2" stroke-linejoin="round"/><circle cx="15" cy="37" r="5" fill="#7A4A24" stroke="#24324A" stroke-width="2"/><circle cx="33" cy="37" r="5" fill="#7A4A24" stroke="#24324A" stroke-width="2"/><circle cx="15" cy="37" r="1.6" fill="#F2C24A"/><circle cx="33" cy="37" r="1.6" fill="#F2C24A"/>',
    liannu: '<path d="M8 18q16-12 32 0" fill="none" stroke="#7A4A24" stroke-width="4" stroke-linecap="round"/><path d="M8 18q16-12 32 0" fill="none" stroke="#24324A" stroke-width="1.2"/><path d="M8 18L24 22 40 18" fill="none" stroke="#E6EEF8" stroke-width="1.4"/><rect x="20" y="16" width="8" height="26" rx="2" fill="#C98A4A" stroke="#24324A" stroke-width="2"/><path d="M24 4v14" stroke="#24324A" stroke-width="2"/><path d="M24 3l-3 5h6z" fill="#E6EEF8" stroke="#24324A" stroke-width="1.4" stroke-linejoin="round"/><path d="M20 26h8M20 31h8" stroke="#24324A" stroke-width="1.6"/>',
    yuxi: '<rect x="9" y="24" width="30" height="17" rx="3" fill="#7FC28A" stroke="#24324A" stroke-width="2"/><path d="M14 24c0-8 4-14 10-14s10 6 10 14" fill="#A8DCA6" stroke="#24324A" stroke-width="2"/><circle cx="24" cy="15" r="3" fill="#F2C24A" stroke="#24324A" stroke-width="1.6"/><path d="M15 30h18M15 35h18" stroke="#2E6B3A" stroke-width="1.6"/><path d="M18 41l-2 4h16l-2-4" fill="#C84A3A" stroke="#24324A" stroke-width="1.6" stroke-linejoin="round"/>'
  };
  function renderTreasure() {
    var box = $('tresList'); if (!box) return;
    box.textContent = '';
    var lvs = treasureLevels(), sumLv = 0;
    E.TREASURE.forEach(function (tr) { sumLv += lvs[tr.ch]; });
    var upSum = E.TREASURE.reduce(function (a, tr) { return a + rec.tresUp[tr.ch]; }, 0);
    if ($('tresSum')) $('tresSum').textContent = t('tres.sum', { n: sumLv, max: E.TREASURE.length * 3 }) + (upSum ? ' · ' + t('tres.upSum', { n: upSum }) : '');
    if ($('tresNote')) $('tresNote').textContent = tresNote;
    reflectCoins();
    E.TREASURE.forEach(function (tr) {
      var lv = lvs[tr.ch], got = chStars(tr.ch), max = E.TREASURE_AT[2];
      var row = el('div', 'tres-row' + (lv ? ' is-lv' + lv : ' is-none'));
      var ic = el('span', 'tres-ico'); ic.setAttribute('aria-hidden', 'true');
      ic.innerHTML = '<svg viewBox="0 0 48 48">' + TRES_ICON[tr.id] + '</svg>';
      row.appendChild(ic);
      var tx = el('span', 'tres-txt');
      var up = rec.tresUp[tr.ch];
      var hd = el('b', '', t('tres.' + tr.id)); hd.appendChild(el('em', 'tres-lv', lv ? t('tres.lv', { n: lv }) : t('tres.none'))); if (up) hd.appendChild(el('em', 'tres-up', t('tres.upLv', { n: up }))); tx.appendChild(hd);
      tx.appendChild(el('small', 'tres-story', t('tres.' + tr.id + '.d')));
      var nextAt = E.TREASURE_AT[lv];
      tx.appendChild(el('small', 'tres-fx', (lv ? tresFx(tr, lv) + ' · ' : '') + (lv < 3 ? t('tres.next', { ch: tr.ch, n: got, at: nextAt, fx: tresFx(tr, lv + 1) }) : t('tres.max'))));
      /* v1.34.0 (대표님 "강화 다 했는데 게이지가 안 차"): two labelled gauges, so a full 강화 shows full: 단계 (v1.34.1, below)
         and 강화, five pips that all turn gold at 강화 최대 */
      /* v1.34.1 (대표님 "게이지면 1단계 → 2단계 → 3단계로, 지금 단계만 색 강조"): three steps in a row, each filling with
         the chapter's stars toward it; the step the treasure is at now is lit, and the stars still needed show beside */
      var steps = el('span', 'tres-steps');
      for (var si = 0; si < 3; si++) {
        var lo = si ? E.TREASURE_AT[si - 1] : 0, hi = E.TREASURE_AT[si], frac = Math.max(0, Math.min(1, (got - lo) / (hi - lo)));
        var stp = el('span', 'tres-step' + (lv === si + 1 ? ' is-now' : lv > si + 1 ? ' is-done' : frac > 0 ? ' is-going' : ''));
        var sf = el('i', 'tres-sfill'); sf.style.width = Math.round(frac * 100) + '%'; stp.appendChild(sf);
        stp.appendChild(el('b', '', t('tres.lv', { n: si + 1 })));
        steps.appendChild(stp);
        if (si < 2) steps.appendChild(el('i', 'tres-arrow', '→'));
      }
      var g1 = el('span', 'tres-gauge tres-gauge--step'); g1.appendChild(el('em', '', t('tres.gStep'))); g1.appendChild(steps);
      g1.appendChild(el('small', 'tres-left', lv >= 3 ? t('tres.max') : t('tres.left', { n: nextAt - got, at: nextAt }))); tx.appendChild(g1);
      var g2 = el('span', 'tres-gauge tres-gauge--up' + (up >= E.TRES_UP_MAX ? ' is-max' : '')); g2.appendChild(el('em', '', t('tres.gUp')));
      var pips = el('span', 'tres-pips'); for (var k = 0; k < E.TRES_UP_MAX; k++) pips.appendChild(el('i', k < up ? 'is-on' : ''));
      g2.appendChild(pips); g2.appendChild(el('small', 'tres-upn', up >= E.TRES_UP_MAX ? t('tres.upMax') : up + '/' + E.TRES_UP_MAX)); tx.appendChild(g2);
      row.appendChild(tx);
      /* v1.33.2 보물 강화: coins raise an awakened treasure, Lv0-5, a fifth more of its step each */
      var cost = E.tresUpCost(up), ub = el('button', 'camp-btn tres-btn', !lv ? t('tres.upSleep') : up >= E.TRES_UP_MAX ? t('tres.upMax') : t('tres.upBtn', { n: up + 1, c: cost.toLocaleString() }));
      ub.type = 'button'; ub.disabled = !lv || up >= E.TRES_UP_MAX;
      ub.addEventListener('click', function () { tresUp(tr); });
      row.appendChild(ub);
      box.appendChild(row);
    });
  }
  var tresNote = '';
  function tresUp(tr) {
    var lv = treasureLevels()[tr.ch], up = rec.tresUp[tr.ch];
    if (!lv || up >= E.TRES_UP_MAX) return;
    var c = E.tresUpCost(up);
    if (rec.coins < c) { tresNote = t('noCoins'); sfx('no'); renderTreasure(); return; }
    rec.coins -= c; rec.tresUp[tr.ch] = up + 1;
    tresNote = t('tres.upDone', { name: t('tres.' + tr.id), n: up + 1, fx: tresFx(tr, lv) });
    saveRec(); sfx('coin'); buzz(10);
    renderStart();
  }
  /* v1.25.0 군영 강화: three lasting upgrades (start food, food speed, cannon charge), coins only */
  var CAMP_IDS = ['start', 'rate', 'cannon'], campNote = '';
  function campEffect(id, lv) {
    var c = E.CAMP[id];
    if (id === 'start') return '+' + (c.per * lv);
    return '+' + Math.round(c.per * lv * 100) + '%';
  }
  function renderCamp() {
    var box = $('campList'); if (!box) return;
    box.textContent = '';
    CAMP_IDS.forEach(function (id) {
      var lv = rec.camp[id], max = E.CAMP[id].max, cost = E.campCost(lv);
      var row = el('div', 'camp-row camp-row--' + id);
      row.appendChild(el('span', 'camp-ico camp-ico--' + id, ''));
      var tx = el('span', 'camp-txt');
      tx.appendChild(el('b', '', t('camp.' + id) + ' Lv' + lv));
      tx.appendChild(el('small', '', t('camp.' + id + '.d', { v: campEffect(id, lv), next: lv < max ? campEffect(id, lv + 1) : '' }).replace(/ · (다음|next) $/, '')));
      var bar = el('i', 'camp-bar'); var fill = el('i', ''); fill.style.width = Math.round(lv / max * 100) + '%'; bar.appendChild(fill); tx.appendChild(bar);
      row.appendChild(tx);
      var b = el('button', 'camp-btn', lv >= max ? t('camp.max') : t('camp.up', { n: cost.toLocaleString() }));
      b.type = 'button'; b.disabled = lv >= max;
      b.addEventListener('click', function () { buyCamp(id); });
      row.appendChild(b);
      box.appendChild(row);
    });
    $('campNote').textContent = campNote;
    $('campTileLine').textContent = CAMP_IDS.map(function (id) { return t('camp.' + id + '.s', { n: rec.camp[id] }); }).join(' · ');
    reflectCoins();
  }
  function buyCamp(id) {
    var lv = rec.camp[id];
    if (lv >= E.CAMP[id].max) return;
    var c = E.campCost(lv);
    if (rec.coins < c) { campNote = t('noCoins'); sfx('no'); renderCamp(); return; }
    rec.coins -= c; rec.camp[id] = lv + 1;
    campNote = t('camp.done', { name: t('camp.' + id), n: lv + 1 });
    saveRec(); sfx('coin'); buzz(10);
    renderStart();
  }
  function renderKeep() {
    var lv = rec.keep, k = E.KEEP[lv], c = E.keepCost(lv), b = $('keepBtn');
    $('keepLine').textContent = t('keepLine', { n: lv, name: keepName(lv), hp: Math.round(E.CASTLE_HP * k.hp).toLocaleString() }) + (k.every ? ' · ' + t('keepArch', { s: k.every }) : '');
    $('keepShort').textContent = t('keepShort', { n: lv, name: keepName(lv) });   // v1.25.0 small keep tile; the full line is its bubble
    $('keepTile').title = $('keepLine').textContent;
    if (lv >= E.KEEP_MAX) { b.textContent = t('keepMax'); b.disabled = true; }
    else { b.textContent = t('keepUp', { n: c.toLocaleString(), name: keepName(lv + 1) }); b.disabled = false; }
    $('keepNote').textContent = keepNote;
    $('keepTileLine').textContent = t('keepTileLine', { n: lv, name: keepName(lv) });
    var pic = $('keepPic');
    if (pic && TOON) {
      var src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TOON.castleSvg(lv, E.soldierNation(rec.team, 'shu'), 0));
      if (pic.getAttribute('data-lv') !== String(lv) || pic.getAttribute('src') !== src) { pic.setAttribute('src', src); pic.setAttribute('data-lv', lv); }
      pic.alt = t('keepPicAlt', { n: lv, name: keepName(lv) });
      pic.classList.remove('is-grow');
      if (keepGrow && !REDUCED) { void pic.offsetWidth; pic.classList.add('is-grow'); }
    }
    keepGrow = false;
  }
  function upgradeKeep() {
    var lv = rec.keep, c = E.keepCost(lv);
    if (lv >= E.KEEP_MAX) return;
    if (rec.coins < c) { keepNote = t('noCoins'); sfx('no'); renderKeep(); return; }
    rec.coins -= c; rec.keep = lv + 1; saveRec(); sfx('levelUp');
    keepNote = t('keepDone', { n: lv + 1, name: keepName(lv + 1) }) + (E.KEEP[lv + 1].every && !E.KEEP[lv].every ? ' ' + t('keepArchNew') : '');
    keepGrow = true;
    renderStart();
  }
  /* v1.15.0: the four steps of this soldier's line, held ones lit, this one outlined; a tap opens that step */
  function lineTrack(id) {
    var at = U.lineOf(id), wrap = el('div', 'line-box');
    if (!at) return wrap;
    wrap.appendChild(el('b', 'line-h', t('lineTitle', { cls: lbl(U.CLASSES[at.line]) })));
    var row = el('div', 'line-row');
    U.LINES[at.line].forEach(function (sid, i) {
      var sd = U.BY_ID[sid], held = !!rec.owned[sid];
      var on = held && lineHead(at.line) === sid;
      var b = el('button', 'line-step' + (held ? ' is-held' : '') + (sid === id ? ' is-pick' : '') + (on ? ' is-on' : ''));
      b.type = 'button';
      b.appendChild(unitCanvas(sid, natOf(sid, draft.length ? draft : rec.team), 'idle', true));
      b.appendChild(el('span', 'line-n', String(i + 1)));
      b.appendChild(el('span', 'line-nm', nm(sd)));
      if (on) b.appendChild(el('span', 'line-on', t('lineOn')));
      b.setAttribute('aria-label', t('lineStepAria', { n: i + 1, name: nm(sd) }) + ', ' + (held ? lvTxt(sid) : t('notOwned')) + (on ? ', ' + t('lineOn') : ''));
      if (sid === id) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', function () {   // a stage you have is chosen to march; one you have not is shown with its 진화 button
        if (held && !on) { setLineStage(sid); rosterNote = t('lineChosen', { name: nm(sd) }); sfx('tap'); }
        else rosterNote = '';
        pick = sid; renderRoster();
      });
      row.appendChild(b);
      if (i < 3) row.appendChild(el('i', 'line-arrow' + (rec.owned[U.LINES[at.line][i + 1]] ? ' is-held' : ''), ''));
    });
    wrap.appendChild(row);
    return wrap;
  }
  function train(id) {
    var tc = E.trainCheck(id, rec);
    if (!tc.ok) { if (tc.why === 'coins') { rosterNote = t('noCoins'); sfx('no'); renderDetail(); } return; }
    rec.coins -= tc.cost; rec.owned[id] = true;
    setLineStage(id);   // v1.31.0: the evolved stage marches in the old one's place
    saveRec(); sfx('levelUp'); rosterNote = t('trained', { name: nm(U.BY_ID[id]) });
    renderRoster();
  }
  function recruit(id) {
    var need = E.RECRUIT[U.BY_ID[id].tier] || 0;
    if (rec.owned[id] || (rec.shards[id] || 0) < need) return;
    rec.shards[id] -= need; rec.owned[id] = true;
    saveRec(); sfx('reveal', U.BY_ID[id].tier); rosterNote = t('recruited', { name: nm(U.BY_ID[id]) });
    renderRoster();
  }

  /* ---------- v1.7.0 계략 상점 · 인연: coins from battles only, no money, no ads ---------- */
  /* v1.10.0: the stratagem icons redrawn on a 48 grid with a toon outline: each one a small scene */
  var SCHEME_ICON = {
    supply: '<path d="M8 40c0-12 4-24 12-27h8c8 3 12 15 12 27z" fill="#E8C27A" stroke="#2B2118" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M18 13l2-5h8l2 5" fill="#C99A4A" stroke="#2B2118" stroke-width="2.4" stroke-linejoin="round"/><path d="M17 13h14" stroke="#6B4A1E" stroke-width="3" stroke-linecap="round"/>' +
      '<rect x="15" y="22" width="18" height="14" rx="3" fill="#FFF8E6" stroke="#2B2118" stroke-width="1.8"/><text x="24" y="33" text-anchor="middle" font-size="11" font-weight="900" fill="#B3261E">米</text>' +
      '<path d="M26 34c0-1 1-2 2-2h14c1 0 2 1 2 2 0 6-4 10-9 10s-9-4-9-10z" fill="#FFFFFF" stroke="#2B2118" stroke-width="2.2"/><path d="M28 33c3-3 11-3 14 0" fill="#F6F0E0" stroke="#C9B27C" stroke-width="1.4"/>' +
      '<path d="M38 18l6 14M42 17l4 15" stroke="#6B4A1E" stroke-width="2.2" stroke-linecap="round"/><path d="M31 29c-1-3 2-4 1-7M36 28c-1-3 2-4 1-7" fill="none" stroke="#9FB8C8" stroke-width="1.8" stroke-linecap="round"/>',
    morale: '<path d="M11 18v16c0 3 6 6 13 6s13-3 13-6V18" fill="#C0392B" stroke="#2B2118" stroke-width="2.4"/>' +
      '<path d="M11 24c0 3 6 6 13 6s13-3 13-6" fill="none" stroke="#8E2A1F" stroke-width="2"/><g fill="#F0C040" stroke="#2B2118" stroke-width="1.2"><circle cx="14" cy="31" r="1.8"/><circle cx="20" cy="34" r="1.8"/><circle cx="28" cy="34" r="1.8"/><circle cx="34" cy="31" r="1.8"/></g>' +
      '<ellipse cx="24" cy="18" rx="13" ry="6" fill="#F2D9A8" stroke="#2B2118" stroke-width="2.4"/><ellipse cx="24" cy="18" rx="6" ry="2.6" fill="#E3C58A"/>' +
      '<path d="M33 4l-6 13M15 4l6 13" stroke="#6B4A1E" stroke-width="3" stroke-linecap="round"/><circle cx="33.5" cy="4" r="3" fill="#E24A3B" stroke="#2B2118" stroke-width="1.6"/><circle cx="14.5" cy="4" r="3" fill="#E24A3B" stroke="#2B2118" stroke-width="1.6"/>' +
      '<path d="M4 14l3 2M44 14l-3 2M3 22h4M45 22h-4" stroke="#E06A12" stroke-width="2.4" stroke-linecap="round"/>',
    feint: '<path d="M10 44V6" stroke="#5B3A22" stroke-width="3" stroke-linecap="round"/><path d="M11 7c6-3 10 3 17 0v14c-7 3-11-3-17 0z" fill="#FFFFFF" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M15 12c3-1 5 1 9 0" stroke="#C9B27C" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M40 44V31a9 9 0 0 0-18 0v3" fill="none" stroke="#2B2118" stroke-width="7.5" stroke-linecap="round"/><path d="M40 44V31a9 9 0 0 0-18 0v3" fill="none" stroke="#3EAE5C" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M15 31l7 8 7-8z" fill="#3EAE5C" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/>',
    chain: '<path d="M3 30h18l-3 7H7z" fill="#A3683A" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/><path d="M27 30h18l-3 7H31z" fill="#A3683A" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M12 30V16M36 30V16" stroke="#5B3A22" stroke-width="2.4"/><path d="M13 17h6l-6 10zM37 17h6l-6 10z" fill="#F2E6CC" stroke="#2B2118" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<g fill="none" stroke="#4A5260" stroke-width="2.6"><ellipse cx="22" cy="33" rx="3" ry="2"/><ellipse cx="26" cy="33" rx="3" ry="2"/></g>' +
      '<path d="M24 20c-4-4 0-9 2-13 1 4 6 6 4 12-1 3-4 4-6 1z" fill="#F2A33A" stroke="#2B2118" stroke-width="2" stroke-linejoin="round"/><path d="M25 18c-1-2 0-4 1-6 1 2 3 3 2 5z" fill="#FFE08A"/>' +
      '<path d="M2 42c4-2 6 2 10 0s6 2 10 0 6 2 10 0 6 2 10 0 4 2 4 2" fill="none" stroke="#4A8FC8" stroke-width="2.4" stroke-linecap="round"/>',
    discord: '<path d="M6 10h18l-3 5 4 4-3 5 3 4-3 5 3 5H6z" fill="#FFF8E6" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M42 10H28l3 5-4 4 3 5-3 4 3 5-3 5h15z" fill="#F3E6C8" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M10 17h8M10 22h7M10 27h8M33 17h6M34 22h5" stroke="#8C7A5E" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="36" cy="32" r="6" fill="#7A5AC8" stroke="#2B2118" stroke-width="2"/><path d="M33.5 32h5M36 29.5v5" stroke="#E6DAFF" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M27 2l-4 8h4l-3 7 8-10h-4l3-5z" fill="#FFD24A" stroke="#2B2118" stroke-width="1.8" stroke-linejoin="round"/>',
    empty: '<path d="M3 44V20l7-4h28l7 4v24z" fill="#D8C9A8" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M6 16l18-11 18 11" fill="#B3261E" stroke="#2B2118" stroke-width="2.2" stroke-linejoin="round"/><path d="M3 20h42" stroke="#2B2118" stroke-width="2"/>' +
      '<path d="M15 44V32a9 9 0 0 1 18 0v12" fill="#3A2C1E" stroke="#2B2118" stroke-width="2.2"/><path d="M15 44V33l-5 3v8zM33 44V33l5 3v8z" fill="#A3683A" stroke="#2B2118" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<rect x="17" y="38" width="14" height="4" rx="1.5" fill="#C98A12" stroke="#2B2118" stroke-width="1.4"/><path d="M19 39.5h10" stroke="#FFF1C2" stroke-width=".9"/>' +
      '<path d="M38 2v10a3 3 0 1 1-2-2.8V5l6-2v8a3 3 0 1 1-2-2.8V4z" fill="#5B36B8" stroke="#2B2118" stroke-width="1.2"/>'
  };
  function schemeSvg(id, cls) { return '<svg class="' + (cls || 't-ico') + '" viewBox="0 0 48 48" aria-hidden="true">' + SCHEME_ICON[id] + '</svg>'; }
  function schemeName(id) { return t('scheme.' + id); }
  function schemeDesc(id) { return t('scheme.' + id + '.desc'); }
  function schemeLineText() {
    var names = [];
    for (var i = 0; i < E.SCHEME_SLOTS; i++) names.push(rec.slots[i] ? schemeName(rec.slots[i]) : t('schemeEmpty'));
    return t('schemeLine', { list: names.join(' · ') });
  }
  /* v1.12.0: the two hero skills going out, in one line on the start screen */
  function skillLineText() {
    if (!rec.leads.length) return t('skillLine', { list: t('schemeEmpty') });
    return t('skillLine', { list: rec.leads.map(function (id) { return nm(U.BY_ID[id]) + ' ' + spShort(id); }).join(' · ') });
  }
  /* a bond's effect in words, built from the engine's own numbers (fx = one reached step) */
  function bondFx(fx) {
    var out = [];
    ['hp', 'atk', 'food', 'fire', 'sp'].forEach(function (k) { if (fx[k]) out.push(t('bfx.' + k, { p: Math.round(fx[k] * 100) })); });
    return out.join(' · ');
  }
  /* v1.10.0: every step of a bond, smallest first: [{n, fx}] */
  function bondSteps(bd) {
    if (!bd.steps) return [{ n: bd.ids.length, fx: E.bondAt(bd, bd.ids.length) }];
    return bd.steps.map(function (st) { return { n: st.n, fx: E.bondAt(bd, st.n) }; });
  }
  /* the full bond's effect, short: "5명 공격 +30% · 체력 +15%" */
  function bondShort(bd) {
    var st = bondSteps(bd), top = st[st.length - 1];
    return t('bondStep', { n: top.n, fx: bondFx(top.fx) });
  }
  /* which step (its member count) n members reach */
  function bondStepOf(bd, n) {
    var st = bondSteps(bd), r = 0;
    for (var i = 0; i < st.length; i++) if (n >= st[i].n) r = st[i].n;
    return r;
  }
  function bondLineText(team, hint) {
    var bs = E.bondsActive(team).filter(function (x) { return x.on; });   // v1.35.0: only the bonds in use
    if (!bs.length) return hint ? t('bondNone') : '';
    return t('bondLine', { list: bs.map(function (b) { return t('bond.' + b.id) + ' (' + bondFx(b.bond) + ')'; }).join(', ') });
  }
  var schemeNote = '', schemePick = '';
  function openSchemes() { schemeNote = ''; bondDone = null; schemePick = rec.slots[0] || E.SCHEME_IDS[0]; show('scheme'); cardsIn = true; renderSchemes(); cardsIn = false; }
  /* v1.9.0: stratagems and bonds are picture cards in a grid (room for many more); a card shows its
     picture, name and price or state, the bubble and the panel under the grid say what it does */
  function renderSchemes() {
    $('sCoins').textContent = t('coins', { n: rec.coins.toLocaleString() });
    $('sSlots').textContent = schemeLineText();
    var list = $('schemeList');
    list.textContent = '';
    E.SCHEME_IDS.forEach(function (id, si) {
      var def = E.SCHEMES[id], own = !!rec.schemes[id], on = rec.slots.indexOf(id) >= 0;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 's-card' + (on ? ' is-on' : '') + (own ? '' : ' is-locked') + (schemePick === id ? ' is-pick' : '');
      var ic = document.createElement('span'); ic.className = 's-ico'; ic.innerHTML = schemeSvg(id, 's-svg'); card.appendChild(ic);
      var b = document.createElement('b'); b.className = 's-name'; b.textContent = schemeName(id); card.appendChild(b);
      var tag = document.createElement('span');
      tag.className = 's-tag' + (own ? (on ? ' is-on' : ' is-own') : ' is-buy');
      tag.textContent = own ? t(on ? 'schemeOnTag' : 'schemeOwnTag') : def.cost.toLocaleString();
      card.appendChild(tag);
      if (on) { var mk = document.createElement('span'); mk.className = 'in-mark'; mk.textContent = String(rec.slots.indexOf(id) + 1); card.appendChild(mk); }
      card.setAttribute('aria-pressed', schemePick === id ? 'true' : 'false');
      card.setAttribute('aria-label', schemeName(id) + ', ' + (own ? t(on ? 'schemeOnTag' : 'schemeOwnTag') : t('schemePrice', { n: def.cost.toLocaleString() })) + ', ' + schemeDesc(id));
      card.addEventListener('click', function () { schemePick = id; schemeNote = ''; renderSchemes(); });
      tipOn(card, function () { return schemeTip(id); });
      stagger(card, si);
      list.appendChild(card);
    });
    renderSchemeDetail();
    var bl = $('bondList');
    bl.textContent = '';
    var reach = {};
    E.bondsActive(rec.team).forEach(function (x) { reach[x.id] = x; });   // v1.35.0: reached, and on or outshone
    E.BONDS.forEach(function (bd, bi) {
      var row = document.createElement('button');
      row.type = 'button';
      var got = reach[bd.id], on = !!(got && got.on), dim = !!(got && !got.on);
      row.className = 'b-card' + (on ? ' is-on' : '') + (dim ? ' is-off' : '');
      var head = document.createElement('span'); head.className = 'b-head';
      var h = document.createElement('b'); h.className = 'b-name'; h.textContent = t('bond.' + bd.id); head.appendChild(h);
      var men = document.createElement('span'); men.className = 'b-men'; men.textContent = t('bondMen', { n: bd.ids.length }); head.appendChild(men);
      row.appendChild(head);
      var faces = document.createElement('span'); faces.className = 'b-faces';
      bd.ids.forEach(function (id) {
        var f = document.createElement('span'), inTeam = rec.team.indexOf(id) >= 0;
        f.className = 'b-face nat-' + U.BY_ID[id].nation + (rec.owned[id] ? '' : ' is-locked') + (inTeam ? ' is-in' : '') + (inTeam && got && got.users.indexOf(id) < 0 ? ' is-other' : '');   // v1.35.0: in the team but using a stronger bond
        f.appendChild(faceCanvas(id, U.BY_ID[id].nation, 34));
        faces.appendChild(f);
      });
      row.appendChild(faces);
      var steps = document.createElement('span'); steps.className = 'b-steps';
      bondSteps(bd).forEach(function (st) {
        var li = document.createElement('span');
        li.className = 'b-step' + (got && bondStepOf(bd, got.bond.n) === st.n ? ' is-on' : '');
        li.textContent = t('bondStep', { n: st.n, fx: bondFx(st.fx) });
        steps.appendChild(li);
      });
      row.appendChild(steps);
      row.setAttribute('aria-label', t('bond.' + bd.id) + (on ? ', ' + t('bondOnTag') : '') + ', ' + bd.ids.map(function (id) { return nm(U.BY_ID[id]); }).join(', ') + ', ' + bondSteps(bd).map(function (st) { return t('bondStep', { n: st.n, fx: bondFx(st.fx) }); }).join(', '));
      tipOn(row, function () { return bondTip(bd); });
      row.addEventListener('click', function () { bondApply(bd); });   // v1.34.0 (대표님): a tap puts the bond's heroes in the line-up
      row.appendChild(el('span', 'b-go' + (bondDone && bondDone.id === bd.id ? ' is-done' : ''), bondDone && bondDone.id === bd.id ? bondDone.txt : t(on ? 'bondGoOn' : dim ? 'bondOff' : 'bondGo')));   // the result shows on the card itself, where the tap was
      stagger(row, E.SCHEME_IDS.length + bi);
      bl.appendChild(row);
    });
    $('sNote').textContent = schemeNote;
  }
  /* v1.34.0 인연 바로 편성 (대표님 "인연에서 누르면 그대로 편성되게"): every owned hero of the bond goes into the
     line-up; when it is full, members outside the bond make room from the back. Heroes not yet recruited are named. */
  var bondDone = null;
  function bondApply(bd) {
    var have = bd.ids.filter(function (id) { return rec.owned[id]; }), miss = bd.ids.filter(function (id) { return !rec.owned[id]; });
    var name = t('bond.' + bd.id);
    if (!have.length) { schemeNote = t('bondNone', { name: name }); bondDone = { id: bd.id, txt: schemeNote }; sfx('no'); renderSchemes(); return; }
    var team = rec.team.slice();
    have.forEach(function (id) {
      if (team.indexOf(id) >= 0) return;
      if (team.length < E.TEAM_MAX) { team.push(id); return; }
      for (var i = team.length - 1; i >= 0; i--) if (bd.ids.indexOf(team[i]) < 0) { team[i] = id; return; }
    });
    rec.team = team; syncLeads(true); saveRec(); sfx('deploy'); buzz(10);
    schemeNote = t('bondSet', { name: name, list: have.map(function (id) { return nm(U.BY_ID[id]); }).join('·') }) + (miss.length ? ' ' + t('bondMiss', { list: miss.map(function (id) { return nm(U.BY_ID[id]); }).join('·') }) : '');
    bondDone = { id: bd.id, txt: schemeNote }; say(schemeNote);
    renderSchemes();
  }
  /* the picked stratagem, with its one action (buy / take / put back) */
  function renderSchemeDetail() {
    var box = $('sDetail'), id = schemePick;
    box.textContent = '';
    if (!id || !E.SCHEMES[id]) return;
    var def = E.SCHEMES[id], own = !!rec.schemes[id], on = rec.slots.indexOf(id) >= 0;
    var ic = document.createElement('span'); ic.className = 's-ico'; ic.innerHTML = schemeSvg(id, 's-svg'); box.appendChild(ic);
    var tx = document.createElement('div'); tx.className = 's-text';
    var b = document.createElement('b'); b.textContent = schemeName(id); tx.appendChild(b);
    var d = document.createElement('small'); d.textContent = schemeDesc(id); tx.appendChild(d);
    box.appendChild(tx);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'sAct';
    btn.className = own ? (on ? 's-btn is-on' : 's-btn') : 's-btn is-buy';
    if (own) btn.textContent = t(on ? 'schemeOn' : 'schemeTake');
    else {   /* price over the verb */
      var pr = document.createElement('b'); pr.textContent = t('schemePrice', { n: def.cost.toLocaleString() }); btn.appendChild(pr);
      var vb = document.createElement('span'); vb.textContent = t('schemeBuyVerb'); btn.appendChild(vb);
      btn.disabled = false;
    }
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', schemeName(id) + ', ' + (own ? btn.textContent : t('schemeBuy', { n: def.cost.toLocaleString() })));
    btn.addEventListener('click', function () { schemeTap(id); });
    box.appendChild(btn);
  }
  function schemeTap(id) {
    var def = E.SCHEMES[id];
    if (!rec.schemes[id]) {
      if (rec.coins < def.cost) { schemeNote = t('noCoins'); sfx('no'); renderSchemes(); return; }
      rec.coins -= def.cost; rec.schemes[id] = true;
      sfx('levelUp');
      schemeNote = t('schemeBought', { name: schemeName(id) });
    } else {
      var at = rec.slots.indexOf(id);
      if (at >= 0) { rec.slots.splice(at, 1); schemeNote = t('schemeOff', { name: schemeName(id) }); }
      else {
        var old = rec.slots.length >= E.SCHEME_SLOTS ? rec.slots.shift() : null;
        rec.slots.push(id);
        schemeNote = old ? t('schemeSwap', { name: schemeName(id), old: schemeName(old) }) : t('schemeTook', { name: schemeName(id) });
      }
      sfx('deploy');
    }
    saveRec();
    renderSchemes();
  }
  var schemeFrom = 'start';
  $('schemeBtn').addEventListener('click', function () { schemeFrom = 'camp'; openSchemes(); });
  $('schemeBack').addEventListener('click', function () { if (schemeFrom === 'prep') openPrep(); else if (schemeFrom === 'camp') show('camp'); else show('start'); });

  /* ---------- recruit (장수 모집): coins from battles only, no money, no ads ---------- */
  /* v1.10.0: a gacha machine (뽑기 기계). v1.11.0 stages it like a short film, in five steps:
     1 the lever turns and the machine shakes, 2 a capsule rolls out and bounces,
     3 its colour climbs one grade at a time up to the best one (the grade hint),
     4 it pops open in that grade's light, 5 the hero walks in (a legend gets a screen flash,
     a pillar of light and a line). A 10-pull then drops its capsules one after another into
     the grid, lowest grades first. A tap skips each part. Every E.TICKET_EVERY pulls give a
     영웅 이상 뽑기권 (ticket): a hero for sure, a legend now and then. */
  var gachaLast = [], gachaBusy = false, gachaSkip = null, gachaTicket = false, gachaFresh = false, gachaTimers = [];
  function openGacha() { gachaLast = []; show('gacha'); renderGacha(); }
  var CAP = { common: ['#B8A88C', '#E9DDC4'], rare: ['#2F6FB0', '#9EC3EC'], hero: ['#7A55A8', '#C9B0F0'], legend: ['#C98A12', '#FFE08A'] };
  var TIERS = ['common', 'rare', 'hero', 'legend'];
  /* when each grade step lands and when the capsule opens, in ms from the lever pull */
  var G_LAND = 1250, G_STEP = 300;
  function gOpenAt(tier) { return G_LAND + 50 + TIERS.indexOf(tier) * G_STEP; }
  function machineSvg() {
    var caps = [['legend', 60, 52], ['hero', 86, 46], ['rare', 72, 74], ['common', 98, 70], ['hero', 50, 78], ['rare', 108, 52], ['common', 82, 96], ['legend', 62, 100], ['common', 104, 94]];
    var g = '<svg class="gm-svg" viewBox="0 0 160 200" aria-hidden="true">' +
      '<ellipse cx="80" cy="192" rx="62" ry="6" fill="rgba(43,33,24,.22)"/>' +
      '<path d="M34 112h92l8 72H26z" fill="#B8322A"/><path d="M34 112h92l2 14H32z" fill="#D9473B"/>' +
      '<path d="M26 184h108v6H26z" fill="#7A1F19"/>' +
      '<rect x="58" y="140" width="44" height="34" rx="6" fill="#2B2118"/><rect x="62" y="144" width="36" height="26" rx="4" fill="#4A3826"/>' +
      '<path d="M62 160h36v10H62z" fill="#1E1710"/>' +
      '<circle cx="80" cy="74" r="50" fill="#E8F4F7" stroke="#2B2118" stroke-width="3"/><g class="gm-caps">';
    caps.forEach(function (c) {
      var col = CAP[c[0]];
      g += '<g transform="translate(' + c[1] + ' ' + c[2] + ')"><circle r="11" fill="' + col[1] + '"/><path d="M-11 0a11 11 0 0 1 22 0z" fill="' + col[0] + '"/><circle r="11" fill="none" stroke="#2B2118" stroke-width="1.6"/></g>';
    });
    return g + '</g><path d="M48 40a40 40 0 0 1 26-14" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity=".8"/>' +
      '<path d="M30 70a50 50 0 0 1 100 0" fill="none" stroke="#2B2118" stroke-width="3"/>' +
      '<rect x="24" y="104" width="112" height="12" rx="4" fill="#C98A12" stroke="#2B2118" stroke-width="2.4"/>' +
      '<text x="80" y="134" text-anchor="middle" font-size="11" font-weight="900" fill="#FFE08A">募 兵</text>' +
      '<g class="gm-lever"><rect x="126" y="140" width="10" height="26" rx="3" fill="#6E4A2A" stroke="#2B2118" stroke-width="2"/><circle cx="131" cy="138" r="9" fill="#E24A3B" stroke="#2B2118" stroke-width="2.4"/><circle cx="128" cy="135" r="3" fill="#FFB2A6"/></g></svg>';
  }
  /* a capsule made of two halves; each half holds one colour layer per grade, so a grade step
     only fades the next layer in (opacity only, cheap on slow phones) */
  function capsuleEl(cls) {
    var c = document.createElement('div'); c.className = cls; c.setAttribute('aria-hidden', 'true');
    ['top', 'bot'].forEach(function (h, hi) {
      var half = document.createElement('i'); half.className = 'cap-' + h;
      TIERS.forEach(function (tr) { var l = document.createElement('i'); l.className = 'cap-l cap-' + tr; l.style.background = CAP[tr][hi]; half.appendChild(l); });
      c.appendChild(half);
    });
    return c;
  }
  function gachaMachine(rv, tier, rolling) {
    var m = document.createElement('div');
    m.className = 'g-machine' + (rolling ? ' is-rolling tier-' + tier : '');
    m.innerHTML = machineSvg();
    if (rolling) {
      m.style.setProperty('--open', gOpenAt(tier) + 'ms');
      var ball = capsuleEl('gm-ball'), wob = document.createElement('div');
      wob.className = 'gm-wob'; wob.appendChild(ball);
      var roll = document.createElement('div'); roll.className = 'gm-roll'; roll.appendChild(wob);
      var ring = document.createElement('i'); ring.className = 'gm-ring'; ring.setAttribute('aria-hidden', 'true'); roll.appendChild(ring);
      var glow = document.createElement('i'); glow.className = 'gm-glow'; glow.setAttribute('aria-hidden', 'true'); roll.appendChild(glow);
      m.appendChild(roll);
      var sk = document.createElement('span'); sk.className = 'gm-skip'; sk.textContent = t('gachaSkip'); m.appendChild(sk);
    }
    rv.appendChild(m);
    return m;
  }
  function gLater(ms, fn) { gachaTimers.push(setTimeout(fn, ms)); }
  function gClear() { gachaTimers.forEach(clearTimeout); gachaTimers = []; }
  function renderGacha() {
    $('gCoins').textContent = t('coins', { n: rec.coins.toLocaleString() });
    $('gPity').textContent = t('ticketIn', { n: E.TICKET_EVERY - rec.pity });
    $('gTicketBar').style.width = Math.round(rec.pity / E.TICKET_EVERY * 100) + '%';
    $('pull1Cost').textContent = E.PULL_COST; $('pull10Cost').textContent = E.PULL10_COST;
    var pb = $('pull10Bonus'), pk = rec.firstTen ? 'pull10b' : 'pull10first';
    pb.setAttribute('data-i18n', pk); pb.textContent = t(pk);
    var tb = $('pullTicket');
    tb.hidden = !(rec.tickets > 0);
    $('ticketN').textContent = t('ticketBtn', { n: rec.tickets });
    $('pull1').disabled = gachaBusy; $('pull10').disabled = gachaBusy; tb.disabled = gachaBusy;
    var rv = $('gReveal'), grid = $('gGrid');
    rv.textContent = ''; grid.textContent = '';
    $('gRecent').hidden = !gachaLast.length || gachaLast.length < 2;
    if (gachaBusy) { rv.className = 'g-reveal is-rolling'; gachaMachine(rv, gachaBusy, true); return; }
    if (!gachaLast.length) {   /* the machine at rest and one next step */
      rv.className = 'g-reveal is-empty';
      gachaMachine(rv, '', false);
      var e = document.createElement('p'); e.className = 'g-empty'; e.textContent = t('gachaEmpty'); rv.appendChild(e);
      return;
    }
    var order = { legend: 3, hero: 2, rare: 1, common: 0 }, best = gachaLast[0];
    gachaLast.forEach(function (r) { if (order[r.tier] > order[best.tier] || (order[r.tier] === order[best.tier] && r.isNew && !best.isNew)) best = r; });
    var bd = U.BY_ID[best.id];
    var gachaCalm = gachaFresh && REDUCED, fresh = gachaFresh && !REDUCED; gachaFresh = false;
    if (gachaLast.length > 1) { gachaMulti(rv, best, fresh, gachaCalm); return; }
    /* v1.25.0: with reduced motion the reveal still shows, as a still fade and a glow in the grade's colour (nothing moves) */
    rv.className = 'g-reveal tier-' + best.tier + (REDUCED ? (gachaCalm ? ' is-calm' : '') : ' is-anim') + (fresh && (best.tier === 'legend' || best.tier === 'hero') ? ' is-entrance' : '');
    if (fresh && (best.tier === 'legend' || best.tier === 'hero')) { var pil = document.createElement('i'); pil.className = 'g-pillar'; pil.setAttribute('aria-hidden', 'true'); rv.appendChild(pil); }
    var rays = document.createElement('i'); rays.className = 'g-rays'; rays.setAttribute('aria-hidden', 'true'); rv.appendChild(rays);
    for (var si = 0; si < 8; si++) { var sp = document.createElement('i'); sp.className = 'g-spark'; sp.style.setProperty('--a', (si * 45) + 'deg'); sp.style.animationDelay = (si * 70) + 'ms'; sp.setAttribute('aria-hidden', 'true'); rv.appendChild(sp); }
    /* the badges sit in a row above the figure, the name plate under it: nothing lies on the face */
    var head = document.createElement('div'); head.className = 'g-head';
    var tag = document.createElement('span'); tag.className = 'g-tier'; tag.textContent = t('tier.' + best.tier); head.appendChild(tag);
    if (best.ticket) { var tk = document.createElement('span'); tk.className = 'g-tk'; tk.textContent = t('ticketTag'); head.appendChild(tk); }
    if (best.isNew) { var nw = document.createElement('span'); nw.className = 'g-new'; nw.textContent = 'NEW'; head.appendChild(nw); }
    rv.appendChild(head);
    var art = document.createElement('div'); art.className = 'g-art';
    art.appendChild(bigCanvas(best.id, natOf(best.id), 176)); rv.appendChild(art);
    var plate = document.createElement('div'); plate.className = 'g-plate';
    var n1 = document.createElement('b'); n1.textContent = nm(bd); plate.appendChild(n1);
    var n2 = document.createElement('span'); n2.className = 'g-sub' + (best.isNew ? '' : ' is-shard');
    n2.textContent = best.isNew ? (lang() === 'en' ? bd.tagEn : bd.tagKo) : t('shard', { n: best.shard });
    plate.appendChild(n2); rv.appendChild(plate);
    if (best.tier === 'legend' && (bd.lineKo || bd.lineEn)) {   /* the legend's own line */
      var ln = document.createElement('q'); ln.className = 'g-line'; ln.textContent = lang() === 'en' ? bd.lineEn : bd.lineKo; rv.appendChild(ln);
    }
    if (gachaLast.length < 2) return;
    /* the summary: capsules drop into the grid one after another, lowest grades first and the
       best last, each popping open into its card */
    var seq = fresh && gachaLast.length > 1, shown = gachaLast.map(function (r, i) { return { r: r, i: i }; });
    shown.sort(function (x, y) { return (order[x.r.tier] - order[y.r.tier]) || (x.i - y.i); });
    grid.className = 'g-grid' + (seq ? ' is-seq' : '');
    shown.forEach(function (o, i) {
      var r = o.r, c = document.createElement('div');
      c.className = 'g-card tier-' + r.tier + (REDUCED ? (gachaCalm ? ' is-calm' : '') : ' is-anim');
      if (REDUCED) c.style.animationDelay = (i * 90) + 'ms';
      var d = (REDUCED ? 0 : seq ? 700 + i * 150 : i * 60);
      c.style.setProperty('--d', d + 'ms');
      c.style.animationDelay = d + 'ms';
      if (seq) {
        var cp = capsuleEl('gc-cap'); cp.classList.add('cap-is-' + r.tier); c.appendChild(cp);
        gLater(d, function () { sfx(r.tier === 'legend' || r.tier === 'hero' ? 'capPop' : 'capDrop', r.tier); if (r.tier === 'legend') buzz(30); });
      }
      c.appendChild(bigCanvas(r.id, natOf(r.id), 56));
      var l = document.createElement('span'); l.textContent = r.isNew ? 'NEW' : t('shard', { n: r.shard });
      if (r.isNew) l.className = 'is-new';
      c.appendChild(l);
      c.setAttribute('aria-label', t('tier.' + r.tier) + ' ' + nm(U.BY_ID[r.id]) + ' ' + l.textContent);
      grid.appendChild(c);
    });
  }
  /* v1.31.0 10회 모집 (대표님 12-29 "10개 한꺼번에 다다다다"): all ten come out on one board in the reveal frame, one card every
     110 ms in the order they were drawn, each popping with its grade's sound; the best card is lit last. No single
     big reveal and no grade steps first. Reduced motion (phone setting or 움직임 줄이기): the same board, cards fade in. */
  var FX_BOOST = 1.6;   // v1.34.0 (대표님 "이펙트 강화하시고"): sparks per hit
  var G_MULTI_STEP = 110, G_MULTI_AT = 160, G_ORB_AT = 380, G_ORB_STEP = 150;
  function gachaMulti(rv, best, fresh, calm) {
    rv.className = 'g-reveal g-multi tier-' + best.tier + (REDUCED ? (calm ? ' is-calm' : '') : ' is-anim');
    $('gRecent').hidden = true;
    var head = el('p', 'g-mhead', t('gachaTen', { n: gachaLast.length })); rv.appendChild(head);
    var grid = el('div', 'g-grid g-mgrid' + (fresh ? ' is-seq is-fast' : ''));
    gachaLast.forEach(function (r, i) {
      var c = el('div', 'g-card tier-' + r.tier + (r === best ? ' is-best' : '') + (REDUCED ? (calm ? ' is-calm' : '') : ' is-anim'));
      var d = REDUCED ? i * 60 : fresh ? G_MULTI_AT + i * G_MULTI_STEP : 0;
      c.style.setProperty('--d', d + 'ms'); c.style.animationDelay = d + 'ms';
      if (fresh) gLater(d, function () { sfx(r.tier === 'legend' || r.tier === 'hero' ? 'capPop' : 'capDrop', r.tier); buzz(r.tier === 'legend' ? 30 : 6); });
      c.appendChild(el('b', 'g-mtier', t('tier.' + r.tier)));
      c.appendChild(bigCanvas(r.id, natOf(r.id), 64));
      c.appendChild(el('span', 'g-mname', nm(U.BY_ID[r.id])));
      var l = el('span', r.isNew ? 'is-new' : '', r.isNew ? 'NEW' : t('shard', { n: r.shard }));
      c.appendChild(l);
      c.setAttribute('aria-label', t('tier.' + r.tier) + ' ' + nm(U.BY_ID[r.id]) + ' ' + l.textContent);
      grid.appendChild(c);
    });
    rv.appendChild(grid);
  }
  function runGacha(res) {
    gachaBusy = res.some(function (r) { return r.tier === 'legend'; }) ? 'legend' : res.some(function (r) { return r.tier === 'hero'; }) ? 'hero' : res.some(function (r) { return r.tier === 'rare'; }) ? 'rare' : 'common';
    var top = gachaBusy;
    gClear();
    var done = false, reveal = function () {
      if (done) return; done = true; gClear();
      gachaSkip = function () { gClear(); $('gGrid').classList.add('is-done'); var mg = document.querySelector('#gReveal .g-mgrid'); if (mg) mg.classList.add('is-done'); gachaSkip = null; };
      gachaBusy = false; gachaLast = res; gachaFresh = true; renderGacha(); sfx('reveal', top);
      if (top === 'legend') buzz([30, 50, 30, 50, 120]); else if (top === 'hero') buzz(40);
      if (top === 'legend' && !NOSHAKE) { var ov = $('gFlash'); ov.hidden = false; ov.classList.remove('is-on'); void ov.offsetWidth; ov.classList.add('is-on'); setTimeout(function () { ov.hidden = true; }, 900); }
      if (res.length > 1 && !REDUCED) gLater(G_MULTI_AT + res.length * G_MULTI_STEP + 400, function () { gachaSkip = null; });
      else gachaSkip = null;
      var earned = res.some(function (r) { return r.earned; });
      $('gNote').textContent = earned ? t('ticketEarned') : '';
      say(res.filter(function (r) { return r.isNew; }).map(function (r) { return nm(U.BY_ID[r.id]); }).join(', '));
    };
    if (REDUCED) { reveal(); return; }
    renderGacha();
    var m = document.querySelector('#gReveal .g-machine');
    gachaSkip = reveal;
    if (res.length > 1) {   // v1.34.0 (대표님 "구슬 10개가 도르르 하고 나오게"): ten marbles roll out of the machine one by one, glowing in their grade's colour, then open together
      sfx('roll');
      var rvb = $('gReveal'), orbs = el('div', 'g-orbs'); orbs.setAttribute('aria-hidden', 'true');
      res.forEach(function (r, i) {
        var o = el('i', 'g-orb tier-' + r.tier), col = i % 5, row = Math.floor(i / 5);
        o.style.setProperty('--fx', ((2 - col) * 64) + 'px'); o.style.setProperty('--fy', (-90 - row * 56) + 'px');
        o.style.animationDelay = (G_ORB_AT + i * G_ORB_STEP) + 'ms';
        orbs.appendChild(o);
        gLater(G_ORB_AT + i * G_ORB_STEP + 380, function () { sfx('capDrop', r.tier); buzz(r.tier === 'legend' ? 24 : 5); });
      });
      rvb.appendChild(orbs); rvb.classList.add('has-orbs');
      gLater(G_ORB_AT + res.length * G_ORB_STEP + 620, function () { orbs.classList.add('is-pop'); sfx('capPop', top); });
      gLater(G_ORB_AT + res.length * G_ORB_STEP + 900, reveal);
      return;
    }
    /* 1 crank: the ticking roll; 2 the capsule drops and bounces twice */
    sfx('roll');
    gLater(700, function () { sfx('capDrop'); buzz(12); });
    gLater(1000, function () { sfx('capDrop'); });
    /* 3 the grade hint: one step a beat up to the best grade, each with a ring and a rising note */
    var lv = TIERS.indexOf(top);
    for (var s = 1; s <= lv; s++) (function (s) {
      gLater(G_LAND + (s - 1) * G_STEP, function () {
        if (!m) return;
        m.classList.add('lv' + s);
        var ring = m.querySelector('.gm-ring');
        if (ring) { ring.className = 'gm-ring ring-' + TIERS[s]; void ring.offsetWidth; ring.classList.add('is-on'); }
        sfx('capUp', s); buzz(s === 3 ? 40 : 18);
      });
    })(s);
    /* 4 it pops open in that light, then 5 the hero walks in */
    gLater(gOpenAt(top), function () { if (m) m.classList.add('is-open'); sfx('capPop', top); });
    gLater(gOpenAt(top) + 220, reveal);
  }
  /* v1.17.0: the recruit mission pays as soon as the pull is made */
  function dmPullNote(g) { if (g.coins) $('gNote').textContent = t(g.all ? 'dm.gotAll' : 'dm.got', { n: g.coins }); }
  function doPull(n) {
    if (gachaBusy) return;
    var cost = n >= 10 ? E.PULL10_COST : E.PULL_COST;
    if (rec.coins < cost) { $('gNote').textContent = t('noCoins'); sfx('no'); return; }
    $('gNote').textContent = '';
    rec.coins -= cost;
    rec.pulls += n;
    var st = { pity: rec.pity, tickets: rec.tickets, owned: rec.owned, shards: rec.shards, firstTen: rec.firstTen };
    var res = E.pullMany(Math.random, st, n);
    rec.pity = st.pity; rec.tickets = st.tickets; rec.firstTen = !!st.firstTen;
    dmPullNote(dmAdd({ recruit: n }));
    saveRec();
    runGacha(res);
  }
  function doTicket() {
    if (gachaBusy || !(rec.tickets > 0)) return;
    $('gNote').textContent = '';
    var st = { pity: rec.pity, tickets: rec.tickets, owned: rec.owned, shards: rec.shards };
    var r = E.pullTicket(Math.random, st);
    rec.tickets = st.tickets;
    dmPullNote(dmAdd({ recruit: 1 }));
    saveRec();
    runGacha([r]);
  }
  $('gReveal').addEventListener('click', function () { if (gachaSkip) gachaSkip(); });
  $('gGrid').addEventListener('click', function () { if (gachaSkip) gachaSkip(); });
  $('pullTicket').addEventListener('click', doTicket);
  $('gachaBtn').addEventListener('click', openGacha);
  $('hubTeam').addEventListener('click', function () { openPrep(); });
  $('navTipOk').addEventListener('click', navTipDone);
  NAV_TIPS.forEach(function (x) { $(x.id).addEventListener('click', function () { var tip = navTipNow(); if (tip && tip.id === x.id) navTipDone(); }); });
  /* v1.33.0 (대표님 "군영은 별도 페이지로"): 강화 and 설정 are screens of their own */
  $('keepTile').addEventListener('click', function () { show('camp'); });
  $('upBtn').addEventListener('click', function () { openUp(null, 'camp'); });
  /* v1.33.2 (대표님 "메뉴 정리, 열리는 페이지 정리"): 성채 · 군영 강화 · 보물 each open one page of the same shape */
  var SUB = { keep: ['panKeep', 'keep.title'], camp: ['panCamp', 'camp.title'], tres: ['panTres', 'tres.title'] };
  function openSub(k) {
    for (var q in SUB) $(SUB[q][0]).hidden = q !== k;
    $('subTitle').textContent = t(SUB[k][1]);
    renderStart(); show('sub');
  }
  $('keepTile2').addEventListener('click', function () { openSub('keep'); });
  $('campTile').addEventListener('click', function () { openSub('camp'); });
  $('tresTile').addEventListener('click', function () { openSub('tres'); });
  $('subBack').addEventListener('click', function () { show('camp'); });
  $('prepUp').addEventListener('click', function () { popClose(); openUp(prepSel && prepSel.indexOf('h:') === 0 ? prepSel.slice(2) : null, 'prep'); });
  $('setBtn').addEventListener('click', function () { show('set'); });
  $('campBack').addEventListener('click', function () { show('start'); });
  $('setBack').addEventListener('click', function () { show('start'); });
  $('keepBtn').addEventListener('click', upgradeKeep);
  $('gachaBack').addEventListener('click', function () { show('start'); });
  $('pull1').addEventListener('click', function () { doPull(1); });
  $('pull10').addEventListener('click', function () { doPull(10); });

  /* v1.12.0: the codex only looks, levels up and recruits; the line-up is made on 출전 준비 */
  function closeRoster() {
    if (rosterFrom === 'prep') openPrep();
    else if (rosterFrom === 'camp') show('camp');
    else if (rosterFrom === 'result') { reflectRecruit(); show('result'); }   // coins may have been spent
    else show('start');
  }
  $('rosterDone').addEventListener('click', closeRoster);
  $('rosterBack').addEventListener('click', closeRoster);

  /* ---------- v1.12.0 출전 준비 (one screen: heroes · hero skills · stratagem) ----------
     Tap a hero or a slot: a small popup right there says 넣기 or 빼기.
     Drag (mouse, or hold then drag on a phone): onto a slot puts in or swaps, off the slots takes out.
     Everything is saved as it changes; the line-up can go out with 1 to E.TEAM_MAX heroes. */
  var prepNote = '', prepPop = null, prepSel = null;
  function syncLeads(fill) {
    rec.leads = E.leadsOf(rec.team, rec.leads);
    if (fill) rec.team.forEach(function (id) { if (rec.leads.length < E.SKILL_SLOTS && E.SPECIALS[id] && rec.leads.indexOf(id) < 0) rec.leads.push(id); });
  }
  function openPrep() { prepNote = ''; prepSel = null; popClose(); show('prep'); cardsIn = true; renderPrep(); cardsIn = false; }
  function teamPut(id, at) {   // put a hero at slot `at` (or the first free one); a hero already there swaps
    if (!rec.owned[id]) { prepNote = t('lockedAdd'); sfx('no'); return false; }
    var from = rec.team.indexOf(id), n = rec.team.length;
    if (at == null || at >= n) {
      if (from >= 0) { rec.team.splice(from, 1); rec.team.push(id); }
      else if (n >= E.TEAM_MAX) { prepNote = t('full'); sfx('no'); return false; }
      else rec.team.push(id);
    } else if (from >= 0) { var o = rec.team[at]; rec.team[at] = id; rec.team[from] = o; }
    else { rec.team[at] = id; }
    prepNote = ''; syncLeads(true); saveRec(); sfx('deploy'); return true;
  }
  function teamTake(id) {
    var i = rec.team.indexOf(id);
    if (i < 0) return false;
    if (rec.team.length <= 1) { prepNote = t('needOne'); sfx('no'); return false; }
    rec.team.splice(i, 1); prepNote = ''; syncLeads(true); saveRec(); sfx('tap'); return true;
  }
  function benchCard(id, i) {
    var d = U.BY_ID[id], at = rec.team.indexOf(id), rc = d.cls === pickClass(foeClass(stg(stageSel)));
    var b = el('button', 'u-card u-card--bench nat-' + d.nation + (at >= 0 ? ' is-in' : '') + (rc ? ' is-rec' : '') + (prepSel === 'h:' + id ? ' is-pick' : '') + evoCls(id));
    b.type = 'button';
    b.appendChild(unitCanvas(id, natOf(id, rec.team), 'idle', true));
    b.appendChild(nameTag(id));
    b.appendChild(el('span', 'tier tier--' + d.tier, lbl(U.TIERS[d.tier])));
    if (at >= 0) b.appendChild(el('span', 'in-mark', String(at + 1)));
    if (rc) b.appendChild(el('span', 'rec-mark', t('recMark')));
    b.setAttribute('aria-label', nm(d) + ', ' + lbl(U.TIERS[d.tier]) + ', ' + lvTxt(id) + (at >= 0 ? ', ' + t('a11y.inSlot', { n: at + 1 }) : '') + (rc ? ', ' + t('recMark') : ''));
    b.setAttribute('data-hero', id);
    dragOn(b, { hero: id });
    b.addEventListener('click', function () { if (dragJust()) return; popHero(id, b); });
    stagger(b, i);
    return b;
  }
  function renderPrep() {
    $('prepCount').textContent = rec.team.length + '/' + E.TEAM_MAX;
    var bn = E.bonusNation(rec.team), good = pickClass(foeClass(stg(stageSel)));
    renderVs($('prepVs'), stg(stageSel));
    $('prepHint').textContent = t('prepHint');   // the how-to stays; the nation bonus goes with the bonds
    /* heroes: six slots, 3 × 2 */
    var box = $('prepSlots');
    box.textContent = '';
    for (var i = 0; i < E.TEAM_MAX; i++) {
      var id = rec.team[i], b = el('button');
      b.type = 'button';
      b.setAttribute('data-drop', 'slot:' + i);
      if (id) {
        var d = U.BY_ID[id];
        b.className = 'slot nat-' + d.nation + (prepSel === 'h:' + id ? ' is-pick' : '') + (awake(id) ? ' is-awake' : '') + evoCls(id);
        b.appendChild(framed(unitCanvas(id, natOf(id, rec.team), 'idle', true)));
        b.appendChild(nameTag(id));
        if (rec.leads.indexOf(id) >= 0) b.appendChild(el('span', 'slot-sp', t('slotSp')));
        if (d.cls === good) b.appendChild(el('span', 'rec-mark rec-mark--slot', '▲'));
        b.setAttribute('aria-label', t('a11y.slot', { n: i + 1, name: nm(d) }) + (d.cls === good ? ', ' + t('recMark') : ''));
        dragOn(b, { hero: id, from: i });
        (function (uid, node) { b.addEventListener('click', function () { if (dragJust()) return; popHero(uid, node); }); })(id, b);
      } else {
        b.className = 'slot slot--empty';
        b.appendChild(el('span', 'slot-plus', '+'));
        b.appendChild(el('b', '', t('slotEmpty')));
        b.setAttribute('aria-label', t('a11y.slotEmpty', { n: i + 1 }));
        b.addEventListener('click', function () { popClose(); prepNote = t('pickBench'); renderPrepNote(); $('prepBench').scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' }); });
      }
      box.appendChild(b);
    }
    $('prepBond').textContent = (bn ? lbl(U.NATION_BONUS[bn]) + ' · ' : '') + bondLineText(rec.team, true);
    /* the bench: every hero I hold */
    var bench = $('prepBench');
    bench.textContent = '';
    bench.setAttribute('data-drop', 'bench');
    var k = 0;
    natFilter('prepBench', renderPrep);
    cast('prepBench').forEach(function (d) { if (rec.owned[d.id]) bench.appendChild(benchCard(d.id, k++)); });
    if (!k) bench.appendChild(el('p', 'nf-none', t('natNone')));
    /* hero skills: two slots; the choices are the specials of the heroes in the line-up */
    var sk = $('prepSkills');
    sk.textContent = '';
    for (var si = 0; si < E.SKILL_SLOTS; si++) {
      var lid = rec.leads[si], sb = el('button', 'pk-slot pk-slot--sp' + (lid ? '' : ' is-empty'));
      sb.type = 'button';
      if (lid) {
        sb.appendChild(faceCanvas(lid, U.BY_ID[lid].nation, 36));
        var tx = el('span', 'pk-tx'); tx.appendChild(el('b', '', spShort(lid))); tx.appendChild(el('small', '', nm(U.BY_ID[lid]))); sb.appendChild(tx);
        sb.appendChild(el('span', 'pk-x', t('remove')));
        sb.setAttribute('aria-label', t('a11y.skillSlot', { n: si + 1, name: t('sp.' + lid) + ', ' + nm(U.BY_ID[lid]) }) + ', ' + t('remove'));
        (function (x) { sb.addEventListener('click', function () { rec.leads.splice(rec.leads.indexOf(x), 1); saveRec(); sfx('tap'); prepNote = ''; renderPrep(); }); })(lid);
      } else {
        sb.appendChild(el('span', 'pk-tx', t('slotEmpty')));
        sb.setAttribute('aria-label', t('a11y.skillEmpty', { n: si + 1 }));
        sb.addEventListener('click', function () { prepNote = t('pickSkill'); renderPrepNote(); });
      }
      sk.appendChild(sb);
    }
    var sl = $('prepSkillList');
    sl.textContent = '';
    var any = false;
    rec.team.forEach(function (id) {
      if (!E.SPECIALS[id]) return;
      any = true;
      var on = rec.leads.indexOf(id) >= 0, c = el('button', 'pk-card pk-card--sp' + (on ? ' is-on' : ''));
      c.type = 'button';
      c.appendChild(faceCanvas(id, U.BY_ID[id].nation, 32));
      var tx = el('span', 'pk-tx'); tx.appendChild(el('b', '', spShort(id))); tx.appendChild(el('small', '', nm(U.BY_ID[id]))); c.appendChild(tx);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      c.setAttribute('aria-label', t('sp.' + id) + ', ' + nm(U.BY_ID[id]) + ', ' + spDesc(id));
      tipOn(c, function () { return { h: t('sp.' + id), sub: nm(U.BY_ID[id]), ico: faceCanvas(id, U.BY_ID[id].nation, 40), tone: U.BY_ID[id].tier, lines: [spDesc(id)] }; });
      c.addEventListener('click', function () {
        var at = rec.leads.indexOf(id);
        if (at >= 0) { rec.leads.splice(at, 1); prepNote = ''; sfx('tap'); }
        else if (rec.leads.length >= E.SKILL_SLOTS) { prepNote = t('skillFull'); sfx('no'); }
        else { rec.leads.push(id); prepNote = ''; sfx('deploy'); }
        saveRec(); renderPrep();
      });
      sl.appendChild(c);
    });
    if (!any) sl.appendChild(el('p', 'pk-none', t('skillNone')));
    /* stratagem: one slot; the choices are the ones I own (the shop sells the rest) */
    var sc = $('prepScheme');
    sc.textContent = '';
    var sid = rec.slots[0], sbx = el('button', 'pk-slot pk-slot--scheme' + (sid ? '' : ' is-empty'));
    sbx.type = 'button';
    if (sid) {
      var ic = el('span', 's-ico'); ic.innerHTML = schemeSvg(sid, 's-svg'); sbx.appendChild(ic);
      var tx2 = el('span', 'pk-tx'); tx2.appendChild(el('b', '', schemeName(sid))); tx2.appendChild(el('small', '', t('schemeCdShort', { s: E.SCHEMES[sid].cd }))); sbx.appendChild(tx2);
      sbx.appendChild(el('span', 'pk-x', t('remove')));
      sbx.setAttribute('aria-label', t('a11y.schemeSlot', { name: schemeName(sid) }) + ', ' + t('remove'));
      sbx.addEventListener('click', function () { rec.slots = []; saveRec(); sfx('tap'); prepNote = ''; renderPrep(); });
    } else {
      sbx.appendChild(el('span', 'pk-tx', t('slotEmpty')));
      sbx.setAttribute('aria-label', t('a11y.schemeEmpty'));
      sbx.addEventListener('click', function () { prepNote = t('pickScheme'); renderPrepNote(); });
    }
    sc.appendChild(sbx);
    var sll = $('prepSchemeList');
    sll.textContent = '';
    E.SCHEME_IDS.forEach(function (id) {
      if (!rec.schemes[id]) return;
      var on = rec.slots[0] === id, c = el('button', 'pk-card pk-card--scheme' + (on ? ' is-on' : ''));
      c.type = 'button';
      var ic2 = el('span', 's-ico'); ic2.innerHTML = schemeSvg(id, 's-svg'); c.appendChild(ic2);
      var tx3 = el('span', 'pk-tx'); tx3.appendChild(el('b', '', schemeName(id))); tx3.appendChild(el('small', '', t('schemeCdShort', { s: E.SCHEMES[id].cd }))); c.appendChild(tx3);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      c.setAttribute('aria-label', schemeName(id) + ', ' + schemeDesc(id) + ', ' + t('schemeCdShort', { s: E.SCHEMES[id].cd }));
      tipOn(c, function () { return schemeTip(id); });
      c.addEventListener('click', function () {
        if (on) { rec.slots = []; sfx('tap'); } else { rec.slots = [id]; sfx('deploy'); }
        prepNote = ''; saveRec(); renderPrep();
      });
      sll.appendChild(c);
    });
    var shop = el('button', 'link-btn pk-shop', t('schemeBtn'));
    shop.type = 'button';
    shop.addEventListener('click', function () { schemeFrom = 'prep'; openSchemes(); });
    sll.appendChild(shop);
    renderPrepNote();
  }
  function renderPrepNote() { $('prepNote').textContent = prepNote; }
  /* the small popup beside a tapped hero: 넣기 or 빼기, and 자세히 (the codex card) */
  function popClose() { if (prepPop && prepPop.parentNode) prepPop.parentNode.removeChild(prepPop); prepPop = null; if (prepSel) { prepSel = null; var o = document.querySelectorAll('#prepScreen .is-pick'); for (var i = 0; i < o.length; i++) o[i].classList.remove('is-pick'); } }
  function popHero(id, node) {
    var was = prepSel === 'h:' + id;
    popClose();
    if (was) return;
    prepSel = 'h:' + id;
    node.classList.add('is-pick');
    var d = U.BY_ID[id], inTeam = rec.team.indexOf(id) >= 0;
    var pop = el('div', 'pp');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', nm(d));
    var hd = el('div', 'pp-h');
    hd.appendChild(el('b', '', nm(d)));
    hd.appendChild(el('span', 'tier tier--' + d.tier, lbl(U.TIERS[d.tier]) + ' · ' + lvTxt(id)));
    pop.appendChild(hd);
    if (E.SPECIALS[id]) pop.appendChild(el('p', 'pp-sp', t('sp.' + id) + ' · ' + spDesc(id)));
    var row = el('div', 'pp-row');
    var act = el('button', 'pp-btn' + (inTeam ? ' is-remove' : ''), t(inTeam ? 'remove' : 'add'));
    act.type = 'button';
    act.id = 'ppAct';
    act.addEventListener('click', function () {
      if (inTeam) teamTake(id); else teamPut(id);
      popClose(); renderPrep();
    });
    row.appendChild(act);
    var more = el('button', 'pp-btn pp-btn--ghost', t('ppUp'));
    more.type = 'button';
    more.addEventListener('click', function () { popClose(); openUp(id, 'prep'); });
    row.appendChild(more);
    pop.appendChild(row);
    document.body.appendChild(pop);
    prepPop = pop;
    var r = node.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = document.documentElement.clientWidth;
    var x = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    var y = r.bottom + 6;
    if (y + h > window.innerHeight - 8) { y = r.top - h - 6; pop.classList.add('is-above'); }
    pop.style.left = Math.round(x + window.scrollX) + 'px';
    pop.style.top = Math.round(Math.max(8, y) + window.scrollY) + 'px';
    pop.style.setProperty('--ax', Math.round(r.left + r.width / 2 - x) + 'px');
    act.focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    if (!prepPop) return;
    var n = e.target;
    while (n && n !== document) { if (n === prepPop || n.hasAttribute && n.hasAttribute('data-hero') || (n.getAttribute && /^slot:/.test(n.getAttribute('data-drop') || ''))) return; n = n.parentNode; }
    popClose();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && prepPop) { popClose(); } });
  window.addEventListener('resize', function () { if (prepPop) popClose(); });

  /* drag and drop: a mouse drags at once; a finger first holds still for a moment, so the page can still scroll */
  var drag = null, dragEndAt = 0;
  function dragJust() { return Date.now() - dragEndAt < 350; }
  function dragOn(node, data) {
    node.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var touch = e.pointerType !== 'mouse';
      var d = { node: node, data: data, x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false, touch: touch, ghost: null, over: null };
      if (touch) d.hold = setTimeout(function () { if (drag === d) dragStart(d, d.x0, d.y0); }, 260);
      drag = d;
    });
  }
  function dragStart(d, x, y) {
    d.on = true;
    popClose();
    var r = d.node.getBoundingClientRect();
    var g = d.node.cloneNode(true);
    g.className += ' drag-ghost';
    g.removeAttribute('id');
    var cs = d.node.querySelectorAll('canvas'), cg = g.querySelectorAll('canvas');
    for (var i = 0; i < cs.length && i < cg.length; i++) cg[i].getContext('2d').drawImage(cs[i], 0, 0);
    g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    d.dx = x - r.left; d.dy = y - r.top;
    document.body.appendChild(g);
    d.ghost = g;
    d.node.classList.add('is-dragging');
    $('prepScreen').classList.add('is-drag');
    buzz(10);
    dragMove(d, x, y);
  }
  function dropAt(x, y) {
    var n = document.elementFromPoint(x, y);
    while (n && n !== document) { if (n.getAttribute && n.getAttribute('data-drop')) return n; n = n.parentNode; }
    return null;
  }
  function dragMove(d, x, y) {
    d.ghost.style.transform = 'translate(' + Math.round(x - d.dx) + 'px,' + Math.round(y - d.dy) + 'px) rotate(-3deg) scale(1.06)';
    var t2 = dropAt(x, y);
    if (t2 !== d.over) {
      if (d.over) d.over.classList.remove('is-over');
      d.over = t2;
      if (t2) t2.classList.add('is-over');
    }
  }
  function dragEnd(d, cancel) {
    clearTimeout(d.hold);
    drag = null;
    if (!d.on) return;
    dragEndAt = Date.now();
    if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
    d.node.classList.remove('is-dragging');
    $('prepScreen').classList.remove('is-drag');
    var tg = d.over;
    if (tg) tg.classList.remove('is-over');
    if (cancel || !tg) { renderPrep(); return; }
    var spot = tg.getAttribute('data-drop');
    if (spot === 'bench') { if (d.data.from != null) teamTake(d.data.hero); }
    else {
      var at = +spot.split(':')[1];
      if (d.data.from != null && at >= rec.team.length) at = rec.team.length - 1;   // to an empty slot: it goes last
      if (!(d.data.from === at)) teamPut(d.data.hero, at);
    }
    renderPrep();
  }
  document.addEventListener('pointermove', function (e) {
    var d = drag;
    if (!d || e.pointerId !== d.id) return;
    var far = Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) > 8;
    if (!d.on) {
      if (d.touch) { if (far) { clearTimeout(d.hold); drag = null; } return; }   // a finger that moves first is scrolling
      if (far) dragStart(d, e.clientX, e.clientY); else return;
    }
    dragMove(d, e.clientX, e.clientY);
  });
  document.addEventListener('pointerup', function (e) { if (drag && e.pointerId === drag.id) dragEnd(drag, false); });
  document.addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.id) dragEnd(drag, !drag.on); });
  document.addEventListener('touchmove', function (e) { if (drag && drag.on) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', function (e) { if (drag) e.preventDefault(); });
  $('prepBack').addEventListener('click', function () { popClose(); show('start'); });
  $('prepDone').addEventListener('click', function () { popClose(); show('start'); });

  /* ---------- battle ---------- */
  var field = $('field');
  var fg = field.getContext('2d');
  /* the engine's one lane runs top to bottom: enemy castle on top, yours at the bottom.
     Engine numbers are not touched; the lane is only drawn K times longer, so a unit
     still needs the same seconds to reach a castle and the balance stays the same. */
  var LW = 390, LH = 470;
  var Y_TOP = 112, Y_BOT = 368;
  var K = (Y_BOT - Y_TOP) / (E.RIGHT_FRONT - E.LEFT_FRONT);
  var LANE_X = 64;
  var battle = null, stage = null, raf = 0, last = 0, acc = 0, paused = false, seedOverride = 0;
  var fx = [], shake = 0, flash = 0, cShake = [0, 0], cHit = [0, 0], wxp = [];
  var stopT = 0, stopAt = -1, streak = 0, streakT = -9;
  var vshake = 0, vshakeDur = 0, vshakeAmp = 0, critAt = -9, bossId = null, bossCalled = false;   // 손맛: 세로 흔들림 · 적 대장
  var BOSS_SCALE = 1.18;
  var deployBtns = [], lastUi = {};
  var STEP = 1 / 30;
  var FX_MAX = 240;   // v1.9.0: room for the specials' own pictures; v1.34.0: more, for the stronger effects

  function yOf(ex) { return Y_TOP + (ex - E.LEFT_FRONT) * K; }
  function xOf(lane) { return 195 + (lane - 2) * LANE_X; }
  /* v1.9.0: nobody marches on a ruler line. Each unit keeps its own small sideways and depth offset (fixed from its id,
     so it never jitters), a little wider on the one-file canyon road, and comes in from its own side for a moment.
     Drawing only: the engine's lanes, ranges and the tests stay as they were. */
  function jit(uid, salt) {
    var h = Math.imul((uid | 0) + 1, 2654435761) ^ Math.imul(salt, 40503);
    h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
    return ((h >>> 0) % 1000) / 1000 - 0.5;
  }
  function xAt(lane, uid) { return uid == null ? xOf(lane) : xOf(lane) + jit(uid, 1) * 22; }
  function yJit(uid) { return uid == null ? 0 : jit(uid, 2) * 10; }
  function uxOf(u) {
    var x = xAt(u.lane, u.uid);
    if (!REDUCED && battle && u.bornAt != null) {   // the first moments: swing in from its own side
      var q = 1 - Math.min(1, (battle.t - u.bornAt) / 0.7);
      x += jit(u.uid, 3) * 70 * q * q;
    }
    return x;
  }

  function startBattle(n) {
    stage = stg(n);
    if (ADMIN && ADMIN.field) { var cp = {}; for (var sk in stage) cp[sk] = stage[sk]; cp.field = ADMIN.field; stage = cp; }
    pickSel(n);
    var seed = seedOverride || (Date.now() & 0x7fffffff);
    var pace = E.paceFor(stage);   // 선봉 (free first soldiers), the enemy's opening soldiers, the sally at half castle
    battle = new E.Battle({ seed: seed, bounty: true, boss: isBossStage(stage.n) ? pickBoss(stage.theirs) : null, mine: rec.team.slice(), theirs: stage.theirs, enemyNation: stage.nation,
      vanguard: pace.vanguard, foeVanguard: pace.foeVanguard, sally: pace.sally,
      enemyFoodMul: stage.foodMul, enemyCastle: stage.enemyCastle, enemyLevel: stage.lv,
      myLevels: rec.lv, myStars: rec.star, myBonus: E.collectBonus(heldCount()), myKeep: rec.keep, myCamp: rec.camp, myTreasure: treasureLevels(), myTresUp: rec.tresUp, weather: weather.id, windSide: weather.wind, specials: true, wxShift: true, lightning: true, field: stage.field,
      schemes: rec.slots.slice(), enemySchemes: stage.schemes, bonds: true, leads: rec.leads.slice(),
      myNation: stage.ev || 'shu' });
    fx = []; shake = 0; flash = 0; cShake = [0, 0]; cHit = [0, 0]; acc = 0; last = 0; paused = false; lastUi = {};
    stopT = 0; stopAt = -1; streak = 0; streakT = -9; spBanner = null; ctrAt = -9;
    vshake = 0; critAt = -9; bossId = pickBoss(stage.theirs); bossCalled = false; $('bossBar').hidden = true; $('bossCut').hidden = true;
    makeWeather();
    $('pauseOv').hidden = true;
    $('coachOv').hidden = true;
    $('stageName').textContent = stNo(n) + '. ' + t('stage.' + n);
    var bn = battle.sides[0].bonus;
    $('bonusLine').textContent = bonusText();
    setChip('wxChip', chipText());
    setChip('foeChip', foeText());
    if (battle.comboId) { spBanner = { text: t('comboOn', { name: t('combo.' + battle.comboId), desc: t('combo.' + battle.comboId + '.desc') }), until: 3, wx: true }; }
    else if (rec.team.some(function (id) { return U.BY_ID[id].tier === 'soldier'; })) spBanner = { text: t('vanguard', { n: pace.vanguard }), until: 3, mine: true };
    buildDeploy();
    buildSpecial();
    buildSchemes();
    /* draw both line-ups ahead at their levels, so an awakened foe does not arrive in pixel art first */
    if (TOON) battle.sides.forEach(function (sd, side) {
      sd.slots.forEach(function (sl) {
        var lk = lookFor(sl.id, battle.levelOf(side, sl.def), side === 0 ? starOf(sl.id) : 0);
        TOON.unit(sl.id, sl.nation, sl.def.tier === 'soldier' || lk >= 4 ? lk : 3);
      });
    });
    if (rec.auto && autoOpen()) battle.setAuto(0, true);
    reflectRun();
    show('play');
    /* a long English name steps down a size; widths can only be read once the screen is shown */
    Array.prototype.forEach.call($('deployRow').querySelectorAll('.d-name'), function (n) { var m = n.querySelector('.d-nm') || n; n.classList.toggle('is-long', m.scrollWidth > m.clientWidth + 1); });   // v1.34.0: measured on the name itself
    sizeField();
    sfx('march');
    loopStart();
    if (!rec.coach) openCoach();
  }
  /* v1.5.0 first-battle guide: the battle waits behind it until it is closed, once per player */
  function openCoach() {
    paused = true;
    loopStop();
    if (A) A.music(null);   // v1.35.0: the battle waits behind the guide, so the battle music waits too
    updateUi(true);
    draw();
    $('coachOv').hidden = false;
    $('coachBtn').focus();
  }
  $('coachBtn').addEventListener('click', function () {
    rec.coach = true;
    saveRec();
    $('coachOv').hidden = true;
    if (battle && !battle.over) { paused = false; if (A) A.music('battle'); loopStart(); }
  });

  /* ---------- v1.17.0 빠르기 ×1/×2 · 자동 전투 ----------
     Speed is kept for the next battle. Auto plays my side with the same bot the enemy uses, only on a place
     already cleared once (the first win is the player's own). Taps still work while auto runs. */
  function showBanner(text) { if (battle) spBanner = { text: text, until: battle.t + 2.2, mine: true }; say(text); }
  /* v1.31.0 (대표님 12-29 "자동 기능은 1장을 다 깨야 되도록"): auto battle opens once every place of chapter 1 is won,
     and then on any place won once, as before. Admin mode has it everywhere. */
  function ch1Done() { return STAGES.filter(function (st) { return st.ch === 1; }).every(function (st) { return rec.stars[st.n] > 0; }); }
  function autoOpen() { return !!ADMIN || !!(stage && ch1Done() && rec.stars[stage.n]); }
  function reflectRun() {
    var sb = $('spdBtn'), ab = $('autoBtn'), on = !!(battle && battle.isAuto(0)), open = autoOpen();
    sb.firstChild.textContent = '×' + rec.spd;
    sb.setAttribute('aria-pressed', rec.spd === 2 ? 'true' : 'false');
    sb.setAttribute('aria-label', t('a11y.spd', { n: rec.spd }));
    ab.setAttribute('aria-pressed', on ? 'true' : 'false');
    ab.setAttribute('aria-disabled', open ? 'false' : 'true');
    ab.setAttribute('aria-label', t(open ? (on ? 'a11y.autoOn' : 'a11y.autoOff') : 'a11y.autoLocked'));
  }
  function toggleSpeed() {
    if (!battle || battle.over) return;
    rec.spd = rec.spd === 2 ? 1 : 2;
    saveRec();
    sfx('tap');
    reflectRun();
    say(t('a11y.spd', { n: rec.spd }));
    press($('spdBtn'));
  }
  function toggleAuto() {
    if (!battle || battle.over) return;
    if (!autoOpen()) { sfx('no'); showBanner(t(ch1Done() ? 'autoLocked' : 'autoLockedCh1')); return; }
    var on = !battle.isAuto(0);
    battle.setAuto(0, on);
    sfx('tap');
    rec.auto = on;
    saveRec();
    reflectRun();
    showBanner(t(on ? 'autoOnMsg' : 'autoOffMsg'));
    press($('autoBtn'));
  }
  $('spdBtn').addEventListener('click', toggleSpeed);
  $('autoBtn').addEventListener('click', toggleAuto);

  function framed(canvas) { var f = el('span', 'art'); f.appendChild(canvas); return f; }

  function buildDeploy() {
    var row = $('deployRow');
    row.textContent = '';
    deployBtns = [];
    row.style.setProperty('--n', Math.max(5, battle.sides[0].slots.length));   // v1.12.0: up to six, never wider than five-across
    battle.sides[0].slots.forEach(function (sl, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'd-btn nat-' + sl.def.nation + (awake(sl.id) ? ' is-awake' : '');
      /* v1.5.0: the name stays on the card in every state (waiting, too poor), so a crowded line-up still reads */
      /* v1.34.0 (대표님 "레벨을 이름 옆에, 별 셋도 이름 옆에 작게"): the name band carries the level and the stars, the picture is left clear */
      var name = document.createElement('span'); name.className = 'd-name'; name.appendChild(el('span', 'd-nm', nm(sl.def)));
      var lvs = el('i', 'd-lvs', 'Lv' + lvOf(sl.id)); if (starOf(sl.id)) lvs.appendChild(el('em', '', '★'.repeat(starOf(sl.id)))); name.appendChild(lvs); b.appendChild(name);
      var art = framed(unitCanvas(sl.id, sl.nation, 'idle', false)), info = el('span', 'd-info');
      b.insertBefore(art, name); b.appendChild(info); info.appendChild(name);
      var cost = document.createElement('b'); cost.className = 'd-cost'; cost.textContent = String(sl.def.cost); info.appendChild(cost);
      var wait = document.createElement('span'); wait.className = 'wait'; wait.hidden = true; art.appendChild(wait);
      var bar = document.createElement('i'); bar.className = 'cdbar'; art.appendChild(bar);
      b.addEventListener('click', function () { tryDeploy(i); });
      tipOn(b, function () { return unitTip(sl.id, sl.nation); });
      row.appendChild(b);
      deployBtns.push({ el: b, cost: cost, wait: wait, bar: bar, key: '' });
    });
  }

  /* the lead hero's special (v1.4.0): the first hero in the line-up */
  function spName(side) {
    var id = battle && battle.sides[side].lead;   // the first carried special
    return id ? t('sp.' + id) : '';
  }
  function wxName(id) { return weatherIcon(id) + ' ' + t('weather.' + id); }
  /* the play chip: weather, and the named mix when the weather meets this field */
  /* v1.12.0: the enemy's temperament for this sortie (it changes each time; all are tuned alike) */
  function foeText() { var st = battle && battle.enemyStyle; return st ? '⚑ ' + t('foeStyle', { name: t('style.' + st) }) : ''; }
  function foeTip() {
    var st = battle && battle.enemyStyle;
    if (!st) return null;
    return { h: t('style.' + st), sub: t('foeStyleSub'), lines: [t('style.' + st + '.desc'), { t: t('foeStyleNote'), k: 'dim' }] };
  }
  function chipText() {
    var c = battle && battle.comboId;
    return weatherIcon(weather.id) + ' ' + t('weather.' + weather.id) + (c ? ' · ' + t('combo.' + c) : '');
  }
  /* v1.5.0: what the special does, in one short line with its hero's name */
  function spDesc(id) {
    var sp = E.SPECIALS[id];
    if (!sp) return '';
    var d = t('spk.' + sp.kind, { n: sp.n || 0, s: sp.stun || sp.s || 0, p: Math.round((sp.atk || 0) * 100) });
    return d;
  }
  /* v1.10.0: portrait windows in toon units, so no face loses its chin or helmet any more.
     face = a square around the head for round medallions; bust = plume to shoulders for cards.
     Riders sit lower and smaller on their horse, so they get their own windows. */
  var PWIN = {
    face: { x: 5, y: -8, w: 54, h: 54 }, faceCav: { x: 4, y: -4, w: 48, h: 48 },
    bust: { x: -4, y: -32, w: 72, h: 90 }, bustCav: { x: -6, y: -16, w: 76, h: 95 }
  };
  function portrait(id, nation, cssW, kind) {
    var d = U.BY_ID[id], cav = d && d.cls === 'cav';
    var w = PWIN[kind + (cav ? 'Cav' : '')] || PWIN.face;
    var cssH = Math.round(cssW * w.h / w.w);
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(cssW * dpr())); c.height = Math.max(1, Math.round(cssH * dpr()));
    c.style.width = cssW + 'px'; c.style.height = cssH + 'px';
    c.setAttribute('aria-hidden', 'true');
    var im = toonImg(id, nation);
    if (!im && TOON) c.setAttribute('data-portrait', [id, nation, cssW, kind].join('|'));
    if (im) {
      var g = c.getContext('2d'), k = c.width / w.w;
      g.imageSmoothingEnabled = true;
      g.drawImage(im, (TB.x - w.x) * k, (TB.y - w.y) * k, TB.w * k, TB.h * k);
    }
    return c;
  }
  function faceCanvas(id, nation, css) { return portrait(id, nation, css, 'face'); }
  /* v1.12.0 장수 스킬: up to two tiles in their own zone, one per carried hero; the first keeps id spBtn */
  var spBtns = [];
  function buildSpecial() {
    var me = battle.sides[0], zone = $('spZone');
    zone.textContent = '';
    spBtns = [];
    me.leads.forEach(function (id, k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool-btn tool-btn--sp';
      if (k === 0) b.id = 'spBtn';
      b.innerHTML = '<span class="t-ring"><span class="t-face" aria-hidden="true"></span></span><b class="t-name"></b><em class="t-now"></em>';
      b.querySelector('.t-face').appendChild(faceCanvas(id, U.BY_ID[id].nation, 34));
      b.querySelector('.t-name').textContent = spShort(id);
      b.querySelector('.t-now').textContent = t('tapNowShort');
      b.addEventListener('click', function () { trySpecial(k); });
      tipOn(b, function () { return spTip(k); });
      zone.appendChild(b);
      spBtns.push(b);
    });
    zone.hidden = !spBtns.length;
    toolCols();
  }
  /* v1.9.0: the tile says the special in one word (호통, 화공 …); its full name and effect are in the bubble */
  function spShort(id) { var sp = E.SPECIALS[id]; return sp ? t('spShort.' + sp.kind) : ''; }
  function trySpecial(k) {
    if (!battle || battle.over || paused) return;
    k = k || 0;
    if (battle.useSpecial(0, k)) press(spBtns[k]); else sfx('no');
    updateUi(true);
  }
  function spTip(k) {
    var me = battle && battle.sides[0], id = me && me.leads[k];
    if (!id) return null;
    var sp = E.SPECIALS[id], d = U.BY_ID[id], g = me.gauges[k];
    return {
      h: t('sp.' + id), sub: nm(d) + ' · ' + (g >= 1 ? t('tapNow') : t('tip.charge', { n: Math.round(g * 100) })),
      ico: faceCanvas(id, d.nation, 40), tone: d.tier,
      lines: [spDesc(id), { t: t('tip.spWx', { wx: weatherIcon(sp.wx) + ' ' + t('weather.' + sp.wx) }), k: sp.wx === battle.weather ? 'sp' : 'dim' },
        { t: t('tip.spLead') + ' · ' + t('tip.key', { k: k ? 'D' : 'S' }), k: 'dim' }]
    };
  }

  /* v1.7.0: the nation bonus and the bonds of this line-up, on one line under my castle */
  function bonusText() {
    var bn = battle.sides[0].bonus, parts = [];
    if (bn) parts.push(lbl(U.NATION_BONUS[bn]));
    var bl = bondLineText(rec.team, false);
    if (bl) parts.push(bl);
    if (collectPct()) parts.push(t('collectShort', { p: collectPct() }));
    return parts.join(' · ');
  }
  /* seconds until a carried stratagem can go again: the opening wait, then its cooldown */
  function schemeWaitOf(sc) { return Math.max(0, Math.ceil(Math.max(sc.cdT || 0, E.SCHEME_READY - battle.t))); }
  /* v1.7.0 계략 buttons (v1.12.0: one, used again and again after its cooldown) */
  var schemeBtns = [];
  function buildSchemes() {
    /* v1.9.0: the carried stratagems are tiles in the same row as farm, cannon and the special */
    /* v1.12.0: one 대표 계략 in its own zone; it comes back after its cooldown */
    var row = $('schemeZone'), list = battle.sides[0].schemes;
    row.textContent = '';
    schemeBtns = [];
    list.forEach(function (sc, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool-btn tool-btn--scheme';
      b.innerHTML = '<span class="t-ring">' + schemeSvg(sc.id) + '</span><b class="t-name"></b><span class="t-cost"></span><em class="t-now"></em>';
      b.querySelector('b').textContent = t('schemeShort.' + sc.id);
      b.querySelector('.t-now').textContent = t('tapNowShort');
      b.addEventListener('click', function () { tryScheme(i); });
      tipOn(b, function () {
        var c = schemeTip(sc.id), sc2 = battle && battle.sides[0].schemes[i];
        if (sc2) { var w = schemeWaitOf(sc2); c.sub = w > 0 ? t(sc2.cdT > 0 ? 'schemeCool' : 'schemeWait', { s: w }) : t('schemeReady'); }
        return c;
      });
      row.appendChild(b);
      schemeBtns.push(b);
    });
    row.hidden = !schemeBtns.length;
    toolCols();
  }
  function tryScheme(i) {
    if (!battle || battle.over || paused) return;
    if (battle.useScheme(0, i)) press(schemeBtns[i]); else sfx('no');
    updateUi(true);
  }

  function tryDeploy(i) {
    if (!battle || battle.over || paused) return;
    var u = battle.deploy(0, i);
    if (u) { sfx('deploy', u.def.tier === 'legend'); buzz(8); say(t('a11y.sent', { name: nm(u.def) })); press(deployBtns[i] && deployBtns[i].el); }
    else { sfx('no'); if (battle.onField(0) >= battle.fieldCap()) say(t('fieldFull', { max: battle.fieldCap() })); }
    updateUi(true);
  }
  function press(el) {   // a short squash so the tap is felt
    if (!el || REDUCED) return;
    el.classList.remove('is-press'); void el.offsetWidth; el.classList.add('is-press');
  }

  /* ---------- v1.9.0 tooltips ----------
     Icon tiles and cards keep only a picture, a name and a price; what they do lives in one shared
     bubble. Mouse: rest on it. Keyboard: Tab to it. Touch: hold it about half a second (the tap that
     ends the hold does not count, so a long-press never buys or sends by mistake). */
  var tipEl = null, tipFor = null, tipTimer = 0, tipPress = null, tipSkip = null, tipSkipAt = 0, tipHeld = null;   // v1.12.1 tipHeld: a battle chip held down
  function tipOn(el, fn) { el._tip = fn; el.classList.add('has-tip'); return el; }
  function tipTarget(e) { var n = e.target; while (n && n !== document) { if (n._tip) return n; n = n.parentNode; } return null; }
  function tipShow(el) {
    var c = el && el._tip && el._tip();
    if (!c) return;
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'tip'; tipEl.id = 'tip'; tipEl.setAttribute('role', 'tooltip');
      document.body.appendChild(tipEl);
    }
    tipEl.textContent = '';
    tipEl.className = 'tip' + (c.tone ? ' tip--' + c.tone : '') + (c.node ? ' tip--card' : '');
    if (c.node) tipEl.appendChild(c.node);
    var top = document.createElement('div'); top.className = 'tip-top';
    if (c.node) top.hidden = true;
    if (c.ico) { var ic = document.createElement('span'); ic.className = 'tip-ico'; if (typeof c.ico === 'string') ic.innerHTML = c.ico; else ic.appendChild(c.ico); top.appendChild(ic); }
    var hd = document.createElement('div');
    var h = document.createElement('b'); h.className = 'tip-h'; h.textContent = c.h; hd.appendChild(h);
    if (c.sub) { var s = document.createElement('span'); s.className = 'tip-sub'; s.textContent = c.sub; hd.appendChild(s); }
    top.appendChild(hd);
    if (!c.node) tipEl.appendChild(top);
    (c.lines || []).forEach(function (L) {
      if (!L) return;
      var p = document.createElement('p');
      p.className = 'tip-l' + (L.k ? ' tip-l--' + L.k : '');
      p.textContent = typeof L === 'string' ? L : L.t;
      tipEl.appendChild(p);
    });
    tipEl.hidden = false;
    tipEl.classList.remove('is-below'); tipEl.classList.remove('is-over');
    var r = el.getBoundingClientRect(), w = tipEl.offsetWidth, hh = tipEl.offsetHeight;
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var x = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var y = r.top - hh - 12;
    if (y < 8) {
      // not enough room above: go below if it fits, else to whichever side has more room, kept on screen
      if (r.bottom + 12 + hh <= vh - 8 || vh - r.bottom > r.top) { y = r.bottom + 12; tipEl.classList.add('is-below'); }
      y = Math.max(8, Math.min(vh - hh - 8, y));
      if (y < r.bottom && y + hh > r.top) tipEl.classList.add('is-over');   // it has to cover its target: drop the arrow
    }
    tipEl.style.left = Math.round(x) + 'px';
    tipEl.style.top = Math.round(y) + 'px';
    tipEl.style.setProperty('--ax', Math.round(Math.max(14, Math.min(w - 14, r.left + r.width / 2 - x))) + 'px');
    if (tipFor && tipFor !== el) tipFor.removeAttribute('aria-describedby');
    tipFor = el;
    el.setAttribute('aria-describedby', 'tip');
  }
  /* v1.10.0: weather, battlefield and their combination each get a bubble too (hover, focus or long press) */
  function envTip(kind, fld) {
    fld = fld || (stage ? stage.field : fieldPick(stageSel));
    var cmb = E.COMBOS[weather.id + '|' + fld], lines = [];
    if (kind === 'field') {
      lines.push(t('field.' + fld + '.desc'));
      if (cmb) lines.push({ t: t('combo.' + cmb.id) + ': ' + t('combo.' + cmb.id + '.desc'), k: 'sp' });
      lines.push({ t: t('tip.fieldNote'), k: 'dim' });
      return { h: FIELD_ICON[fld] + ' ' + t('field.' + fld), sub: t('tip.fieldSub'), lines: lines };
    }
    lines.push(weatherDesc());
    if (kind === 'chip') lines.push({ t: FIELD_ICON[fld] + ' ' + t('field.' + fld) + ': ' + t('field.' + fld + '.desc'), k: 'dim' });
    if (cmb) lines.push({ t: t('combo.' + cmb.id) + ': ' + t('combo.' + cmb.id + '.desc'), k: 'sp' });
    lines.push({ t: t('tip.wxNote'), k: 'dim' });
    return { h: weatherIcon(weather.id) + ' ' + t('weather.' + weather.id), sub: t('tip.wxSub'), lines: lines };
  }
  (function () { var n = $('foeChip'); n.tabIndex = 0; tipOn(n, foeTip); n._hold = true; })();
  ['wxLine', 'fieldLine', 'wxChip'].forEach(function (id) {
    var n = $(id); if (!n) return;
    n.tabIndex = 0;
    tipOn(n, function () { return envTip(id === 'fieldLine' ? 'field' : id === 'wxChip' ? 'chip' : 'wx'); });
    if (id === 'wxChip') n._hold = true;   // v1.12.1: in battle it shows only while held down
  });
  /* v1.12.1: a battle chip's text sits in a span (the chip itself is the 44px hit box); a bubble held open redraws */
  function setChip(id, text) {
    var n = $(id); if (!n) return;
    var s = n.firstChild && n.firstChild.nodeType === 1 ? n.firstChild : null;
    if (!text) { n.textContent = ''; return; }
    if (!s) { n.textContent = ''; s = document.createElement('span'); n.appendChild(s); }
    s.textContent = text;
    tipRefresh(n);
  }
  function tipHide() {
    clearTimeout(tipTimer);
    if (tipEl) tipEl.hidden = true;
    if (tipFor) tipFor.removeAttribute('aria-describedby');
    tipFor = null;
  }
  /* a tile whose numbers move (charge, cost) redraws its open bubble */
  function tipRefresh(el) { if (tipFor === el && tipEl && !tipEl.hidden) tipShow(el); }
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var el = tipTarget(e);
    if (!el || el === tipFor || el._hold) return;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { tipShow(el); }, 160);
  });
  document.addEventListener('pointerout', function (e) {
    if (e.pointerType !== 'mouse') return;
    var el = tipTarget(e);
    if (!el || el._hold || (e.relatedTarget && el.contains(e.relatedTarget))) return;
    clearTimeout(tipTimer);
    if (tipFor === el) tipHide();
  });
  document.addEventListener('focusin', function (e) {
    var el = tipTarget(e), fv = false;
    try { fv = !!el && el.matches(':focus-visible'); } catch (er) { fv = false; }
    if (fv) tipShow(el); else if (tipFor && tipFor !== el) tipHide();
  });
  document.addEventListener('focusout', function (e) { if (tipFor && tipTarget(e) === tipFor) tipHide(); });
  document.addEventListener('pointerdown', function (e) {
    var el = tipTarget(e);
    if (tipFor && tipFor !== el) tipHide();
    if (el && el._hold) {   /* v1.12.1: held chip: show now (mouse, touch or pen), hide on release */
      if (e.button > 0) return;
      e.preventDefault(); clearTimeout(tipTimer);
      tipHeld = el; el.classList.add('is-held');
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
      tipShow(el); buzz(6);
      return;
    }
    if (e.pointerType === 'mouse' || !el) return;
    tipPress = { el: el, x: e.clientX, y: e.clientY };
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () {
      if (!tipPress || tipPress.el !== el) return;
      tipShow(el); tipSkip = el; tipSkipAt = 0; buzz(6);
    }, 420);
  }, true);
  document.addEventListener('pointermove', function (e) {
    if (tipPress && (Math.abs(e.clientX - tipPress.x) > 10 || Math.abs(e.clientY - tipPress.y) > 10)) { tipPress = null; clearTimeout(tipTimer); }
  }, true);
  function tipLetGo() {
    if (!tipHeld) return false;
    tipHeld.classList.remove('is-held');
    if (tipFor === tipHeld) tipHide();
    tipHeld = null;
    return true;
  }
  document.addEventListener('pointerup', function () { if (tipLetGo()) return; tipPress = null; if (tipSkip) tipSkipAt = Date.now(); else clearTimeout(tipTimer); }, true);
  document.addEventListener('pointercancel', function () { if (tipLetGo()) return; tipPress = null; if (tipSkip) tipSkipAt = Date.now(); else clearTimeout(tipTimer); }, true);
  document.addEventListener('lostpointercapture', function () { tipLetGo(); }, true);
  window.addEventListener('blur', function () { tipLetGo(); });
  document.addEventListener('click', function (e) {
    if (tipSkip && tipSkip.contains(e.target) && Date.now() - tipSkipAt < 700) { e.preventDefault(); e.stopPropagation(); }
    tipSkip = null;
  }, true);
  document.addEventListener('contextmenu', function (e) { if (tipTarget(e)) e.preventDefault(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && tipFor) tipHide(); });
  window.addEventListener('scroll', function () { if (tipFor) tipHide(); }, { passive: true });

  /* what a hero is, for the bubble on every team slot, roster card and battle card */
  function counterText(d) {
    var strong = Object.keys(U.COUNTER[d.cls] || {}).map(function (c) { return lbl(U.CLASSES[c]); });
    return strong.length ? t('counterLine', { cls: lbl(U.CLASSES[d.cls]), strong: strong.join(', ') }) : t('counterNone', { cls: lbl(U.CLASSES[d.cls]) });
  }
  /* 상성 안내: the stage's main enemy class (most units; a tie goes to the costlier group) and the one class that counters it */
  var CLS_ICO = {
    inf: '<path d="M5 19 15 9" stroke="#6B4A1E" stroke-width="2.6" stroke-linecap="round"/><path d="M13 7l8-4-4 8z" fill="#DCE3EA" stroke="#2B2118" stroke-width="1.6" stroke-linejoin="round"/>',
    cav: '<path d="M7 21v-5l3-4-5 1-2-3 7-6V2l4 3c4 2 6 6 6 10v6z" fill="#A3683A" stroke="#2B2118" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="8.5" r="1.2" fill="#2B2118"/>',
    bow: '<path d="M7 3c11 3 11 15 0 18" fill="none" stroke="#6B4A1E" stroke-width="2.4" stroke-linecap="round"/><path d="M7 3v18M3 12h18M18 9l3 3-3 3" fill="none" stroke="#2B2118" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    strat: '<path d="M12 16 3 8c3-6 15-6 18 0z" fill="#FFF1D2" stroke="#2B2118" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 16 8 5M12 16l4-11M12 16v6" stroke="#2B2118" stroke-width="1.5" stroke-linecap="round"/>',
    guard: '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z" fill="#8FB4E8" stroke="#2B2118" stroke-width="1.7" stroke-linejoin="round"/>'
  };
  function foeClass(st) {
    var n = {}, cost = {}, best = null;
    st.theirs.forEach(function (id) { var d = U.BY_ID[id]; n[d.cls] = (n[d.cls] || 0) + 1; cost[d.cls] = (cost[d.cls] || 0) + d.cost; });
    Object.keys(n).forEach(function (c) { if (!best || n[c] > n[best] || (n[c] === n[best] && cost[c] > cost[best])) best = c; });
    return best;
  }
  function pickClass(foe) { return Object.keys(U.COUNTER).filter(function (c) { return U.COUNTER[c][foe]; })[0]; }
  function clsChip(cls, tag, kind) {
    var c = el('span', 'vs-chip vs-chip--' + kind);
    c.appendChild(el('small', '', tag));
    c.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true">' + CLS_ICO[cls] + '</svg>');
    c.appendChild(el('b', '', lbl(U.CLASSES[cls])));
    return c;
  }
  function renderVs(box, st) {
    var foe = foeClass(st), mine = pickClass(foe);
    box.textContent = '';
    box.appendChild(clsChip(foe, t('vsFoe'), 'foe'));
    box.appendChild(clsChip(mine, t('vsPick'), 'mine'));
    box.setAttribute('aria-label', t('a11y.vs', { foe: lbl(U.CLASSES[foe]), mine: lbl(U.CLASSES[mine]) }));
  }
  /* v1.10.0: the class edge as chips: ▲ beats, ▼ beaten by, and one line on the class's job */
  function counterRow(d) {
    var w = el('div', 'hc-ctr');
    w.appendChild(el('span', 'hc-role', t('role.' + d.cls)));
    var up = Object.keys(U.COUNTER[d.cls] || {}), down = Object.keys(U.COUNTER).filter(function (c) { return U.COUNTER[c][d.cls]; });
    up.forEach(function (c) { w.appendChild(el('span', 'hc-vs hc-vs--up', '▲ ' + lbl(U.CLASSES[c]))); });
    down.forEach(function (c) { w.appendChild(el('span', 'hc-vs hc-vs--down', '▼ ' + lbl(U.CLASSES[c]))); });
    w.setAttribute('aria-label', counterText(d));
    return w;
  }
  /* v1.10.0: a hero's bubble is a trading card: tier ribbon, a bust that keeps the whole helmet and chin,
     nation and class chips, four stat bars, the cost row, the special in its own box and the bonds as chips */
  var STAT_ICO = {
    hp: '<path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z" fill="#E0483A" stroke="#2B2118" stroke-width="1.6" stroke-linejoin="round"/>',
    atk: '<path d="M5 19 16 8l1-4 3-1-1 3-4 1L4 18z" fill="#DCE3EA" stroke="#2B2118" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 14l3 3" stroke="#B5852B" stroke-width="2.4" stroke-linecap="round"/>',
    range: '<circle cx="12" cy="12" r="8" fill="#FFF1D2" stroke="#2B2118" stroke-width="1.6"/><circle cx="12" cy="12" r="4.4" fill="#E0483A" stroke="#2B2118" stroke-width="1.4"/><circle cx="12" cy="12" r="1.4" fill="#FFF1D2"/>',
    speed: '<path d="M6 5h5l1 9h6a2 2 0 0 1 2 2v2H5z" fill="#B5852B" stroke="#2B2118" stroke-width="1.5" stroke-linejoin="round"/><path d="M2 9h3M1 13h4" stroke="#6B5640" stroke-width="1.6" stroke-linecap="round"/>',
    food: '<path d="M7 9c0-3 2-5 5-5s5 2 5 5l2 10H5z" fill="#E8C27A" stroke="#2B2118" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 13h6" stroke="#6B4A1E" stroke-width="1.6" stroke-linecap="round"/>',
    cd: '<circle cx="12" cy="13" r="7.5" fill="#FFFFFF" stroke="#2B2118" stroke-width="1.6"/><path d="M12 9v4l3 2M10 3h4" stroke="#2B2118" stroke-width="1.7" stroke-linecap="round"/>',
    rate: '<path d="M13 2 5 14h6l-1 8 8-12h-6z" fill="#FFD24A" stroke="#2B2118" stroke-width="1.5" stroke-linejoin="round"/>'
  };
  function ico(k, cls) { return '<svg class="' + (cls || 'st-ico') + '" viewBox="0 0 24 24" aria-hidden="true">' + STAT_ICO[k] + '</svg>'; }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function unitTip(id, nation) {
    var d = U.BY_ID[id];
    if (!d) return null;
    var have = !!rec.owned[id], lv = lvOf(id), mul = (1 + E.LV_STEP * (lv - 1)) * (1 + E.STAR_STEP * starOf(id));
    var nat = nation || d.nation, artNat = nat === 'any' ? 'shu' : nat;
    var card = el('div', 'hc hc--' + d.tier + ' nat-' + artNat + (have && lv >= E.LV_MAX ? ' is-awake' : '') + evoCls(id));
    var top = el('div', 'hc-top');
    var art = el('div', 'hc-art');
    art.appendChild(portrait(id, artNat, 78, 'bust'));
    art.appendChild(el('span', 'hc-rib tier--' + d.tier, lbl(U.TIERS[d.tier])));
    if (!have) art.appendChild(el('span', 'hc-lock', t('notOwned')));
    if (!have) {   /* 도감: a silhouette and "?" until held, in the bubble and in the detail card */
      card.classList.add('hc--unowned');
      var qm = el('span', 'q-mark', '?'); qm.setAttribute('aria-hidden', 'true'); art.appendChild(qm);
    }
    top.appendChild(art);
    var body = el('div', 'hc-body');
    var name = el('b', 'hc-name', nm(d));
    if (have) { var hl = el('em', 'hc-lv', 'Lv' + lv); if (starOf(id)) hl.appendChild(el('i', '', '★'.repeat(starOf(id)))); name.appendChild(hl); }   // v1.34.2 (대표님): the nation's colour, Lv over the stars
    if (have && lv >= E.LV_MAX) name.appendChild(el('em', 'hc-awake', t('awake')));
    body.appendChild(name);
    var chips = el('div', 'hc-chips');
    if (nat !== 'any') chips.appendChild(el('span', 'hc-chip hc-chip--nat', lbl(U.NATIONS[nat] || {})));
    chips.appendChild(el('span', 'hc-chip', lbl(U.CLASSES[d.cls])));
    body.appendChild(chips);
    body.appendChild(el('p', 'hc-tag', lang() === 'en' ? d.tagEn : d.tagKo));
    var bars = el('div', 'hc-bars');
    [['hp', Math.round(d.hp * mul).toLocaleString()], ['atk', String(Math.round(d.atk * mul))],
      ['range', String(d.range)], ['speed', String(d.speed)]].forEach(function (r) {
      var rk = statNow(r[0], d, mul);
      var row = el('div', 'hc-bar hc-bar--' + r[0]);
      row.innerHTML = ico(r[0]);
      row.appendChild(el('span', 'hc-k', t(r[0] === 'speed' ? 'st.speedS' : 'st.' + r[0])));
      var tr = el('i', 'hc-tr'), fill = el('i');
      fill.style.width = Math.max(6, Math.round(rk.pct * 100)) + '%';
      if (rk.pot > rk.pct + 0.01) { var gh = el('i', 'hc-pot'); gh.style.width = Math.round(rk.pot * 100) + '%'; tr.appendChild(gh); }
      tr.appendChild(fill); row.appendChild(tr);
      row.appendChild(el('b', 'hc-v', r[1]));
      row.appendChild(el('em', 'hc-g hc-g--' + rk.g, rk.g));
      bars.appendChild(row);
    });
    body.appendChild(bars);
    top.appendChild(body);
    card.appendChild(top);
    var cost = el('div', 'hc-cost');
    [['food', d.cost], ['cd', t('sec', { n: d.cd })], ['rate', t('sec', { n: d.rate })]].forEach(function (c, i) {
      var p = el('span', 'hc-pill');
      p.innerHTML = ico(c[0]);
      p.appendChild(el('span', '', t(['st.cost', 'st.cd', 'st.rate'][i]) + ' ' + c[1]));
      cost.appendChild(p);
    });
    card.appendChild(cost);
    card.appendChild(counterRow(d));
    if (E.SPECIALS[id]) {
      var sp = el('div', 'hc-sp');
      sp.appendChild(el('b', '', t('sp.' + id)));
      sp.appendChild(el('span', '', spDesc(id)));
      card.appendChild(sp);
    }
    var bs = E.BONDS.filter(function (bd) { return bd.ids.indexOf(id) >= 0; });
    if (bs.length) {
      var bw = el('div', 'hc-bonds');
      bs.forEach(function (bd) { bw.appendChild(el('span', 'hc-bond', t('bond.' + bd.id) + ' · ' + bondShort(bd))); });
      card.appendChild(bw);
    }
    return { node: card, tone: d.tier, h: nm(d) };
  }
  function schemeTip(id) {
    var def = E.SCHEMES[id], own = !!rec.schemes[id], on = rec.slots.indexOf(id) >= 0;
    return {
      h: schemeName(id),
      sub: own ? t(on ? 'tip.schemeOn' : 'tip.schemeOwn') : t('schemePrice', { n: def.cost.toLocaleString() }),
      ico: schemeSvg(id, 'tip-svg'),
      lines: [schemeDesc(id), { t: t('tip.schemeRule', { s: E.SCHEME_READY, cd: def.cd }), k: 'dim' }]
    };
  }
  function bondTip(bd) {
    var need = bd.need && bd.need < bd.ids.length ? t('bondNeed', { n: bd.need }) : t('bondAll');
    var got = E.bondsActive(rec.team).filter(function (x) { return x.id === bd.id && x.on; })[0], cur = got ? bondStepOf(bd, got.bond.n) : 0;
    var lines = [bd.ids.map(function (id) { return nm(U.BY_ID[id]) + (rec.owned[id] ? '' : ' (' + t('notOwned') + ')'); }).join(' · ')];
    bondSteps(bd).forEach(function (st) { lines.push({ t: t('bondStep', { n: st.n, fx: bondFx(st.fx) }) + (cur === st.n ? ' ✓' : ''), k: cur === st.n ? 'sp' : 'dim' }); });
    if (bd.steps) lines.push({ t: t('bondMore'), k: 'dim' });
    return { h: t('bond.' + bd.id), sub: need, lines: lines };
  }
  $('farmBtn').addEventListener('click', function () {
    if (!battle || paused) return;
    if (battle.upgradeFarm(0)) { sfx('farm'); press($('farmBtn')); } else sfx('no');
    updateUi(true);
  });
  $('cannonBtn').addEventListener('click', function () {
    if (!battle || paused) return;
    if (battle.fireCannon(0)) { say(t('a11y.cannon')); press($('cannonBtn')); } else sfx('no');
    updateUi(true);
  });

  /* v1.9.0: what farm, cannon and the special do, in the shared bubble */
  tipOn($('farmBtn'), function () {
    if (!battle) return null;
    var me = battle.sides[0], max = me.farm >= E.FARM_MAX;
    return {
      h: max ? t('farmMax', { a: me.farm }) : t('farm', { a: me.farm, b: me.farm + 1 }),
      sub: max ? '' : t('farmCost', { n: E.farmCost(me.farm) }),
      ico: $('farmRing').innerHTML,
      lines: [t('tip.farm'), max ? '' : t('tip.farmCap', { a: E.foodCap(me.farm), b: E.foodCap(me.farm + 1) }), { t: t('tip.key', { k: 'F' }), k: 'dim' }]
    };
  });
  tipOn($('cannonBtn'), function () {
    if (!battle) return null;
    var c = battle.sides[0].cannon;
    return {
      h: t('cannon'), sub: c >= 1 ? t('tapNow') : t('tip.charge', { n: Math.round(c * 100) }),
      ico: $('cannonRing').innerHTML,
      lines: [t('tip.cannon'), { t: t('tip.key', { k: 'C' }), k: 'dim' }]
    };
  });
  /* the row of tiles is as wide as the tiles it holds */
  function toolCols() { var row = $('toolsRow'); row.style.setProperty('--n', String(row.querySelectorAll('.tool-btn:not([hidden])').length)); }

  var liveLast = 0;
  function say(s) {
    var now = Date.now();
    if (now - liveLast < 1200) return;
    liveLast = now;
    $('liveText').textContent = s;
  }

  function setPaused(p) {
    if (!battle || battle.over || !$('coachOv').hidden) return;
    paused = p;
    $('pauseOv').hidden = !p;
    if (A) A.music(p ? null : 'battle');   // v1.35.0: the battle music stops with the clock and returns on resume
    if (p) loopStop(); else loopStart();
  }
  $('pauseBtn').addEventListener('click', function () { setPaused(!paused); });
  $('resumeBtn').addEventListener('click', function () { setPaused(false); });
  $('restartBtn').addEventListener('click', function () {   // the same place again, from the start; nothing is paid or counted
    if (!battle || battle.over) return;
    loopStop();
    startBattle(stage.n);
  });
  $('pSoundBtn').addEventListener('click', function () { soundBtn.click(); });
  $('pVibeBtn').addEventListener('click', function () { vibeBtn.click(); });
  function reflectCalm() { var b = $('pCalmBtn'); if (b) b.setAttribute('aria-pressed', rec.calm ? 'true' : 'false'); }
  $('pCalmBtn').addEventListener('click', function () { rec.calm = !rec.calm; setCalm(rec.calm); saveRec(); reflectCalm(); });
  reflectCalm();
  $('quitBtn').addEventListener('click', function () {
    if (!battle) return;
    battle.finish(1, 'quit');
    paused = false;
    $('pauseOv').hidden = true;
    endBattle();
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && current === 'play' && battle && !battle.over) setPaused(true); });

  document.addEventListener('keydown', function (e) {
    if (current !== 'play' || e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (k >= '1' && k <= '6') { tryDeploy(+k - 1); e.preventDefault(); }
    else if (k === 'f' || k === 'F') { $('farmBtn').click(); e.preventDefault(); }
    else if (k === 'c' || k === 'C') { $('cannonBtn').click(); e.preventDefault(); }
    else if (k === 's' || k === 'S') { trySpecial(0); e.preventDefault(); }
    else if (k === 'd' || k === 'D') { trySpecial(1); e.preventDefault(); }
    else if (k === 'g' || k === 'G') { tryScheme(0); e.preventDefault(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') { setPaused(!paused); e.preventDefault(); }
    else if (k === 'x' || k === 'X') { toggleSpeed(); e.preventDefault(); }
    else if (k === 'a' || k === 'A') { toggleAuto(); e.preventDefault(); }
  });

  function loopStart() { loopStop(); last = 0; raf = requestAnimationFrame(frame); }
  function loopStop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function frame(now) {
    raf = 0;
    var gap = last ? now - last : 0;
    var dt = last ? Math.min(0.1, gap / 1000) : 0;
    last = now;
    var w0 = performance.now();
    if (stopT > 0) stopT = Math.max(0, stopT - dt);   // hit-stop: hold the picture, then go on
    else advance(dt);
    draw();
    watchPerf(gap, performance.now() - w0);
    if (battle && !battle.over && !paused && current === 'play') raf = requestAnimationFrame(frame);
  }
  function advance(dt) {
    if (!battle || battle.over || paused) return;
    acc += dt * rec.spd;   // v1.17.0: ×2 runs two engine steps where ×1 runs one
    while (acc >= STEP && !battle.over) {
      /* v1.6.0: remember where everyone stood, so the picture can slide between engine steps */
      for (var pi = 0; pi < battle.units.length; pi++) { var pu = battle.units[pi]; pu.px = pu.x; pu.pw = pu.walkT; }
      for (pi = 0; pi < battle.shots.length; pi++) battle.shots[pi].px = battle.shots[pi].x;
      battle.step(STEP);
      if (ADMIN && ADMIN.food) battle.sides[0].food = E.foodCap(battle.sides[0].farm);
      for (pi = 0; pi < battle.units.length; pi++) { pu = battle.units[pi]; if (pu.pw != null && pu.walkT > pu.pw) pu.walkAt = battle.t; }
      acc -= STEP;
      eat(battle.events);
      battle.events.length = 0;
      ageFx(STEP);
    }
    updateUi(false);
    if (battle.over) endBattle();
  }

  /* ---------- effects: engine events → things to see and hear ---------- */
  function add(f) {   // sparks and stone chips give way first, so numbers always show
    var max = qCap < 2 ? 120 : FX_MAX;   // v1.11.0: fewer sparks once the quality steps down
    var room = f.k === 'spark' || f.k === 'debris' ? max - 30 : max;
    if (fx.length < room) { f.t = 0; fx.push(f); }
  }
  function sparks(x, y, col, n, speed) {
    if (REDUCED) return;
    n = Math.round(n * FX_BOOST); speed = (speed || 60) * 1.25;   // v1.34.0 (대표님 "이펙트 강화"): more and faster sparks
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = speed * (0.6 + Math.random() * 0.8);
      add({ k: 'spark', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, col: col, life: 0.3 + Math.random() * 0.15 });
    }
  }
  /* v1.6.0: each weapon strikes in its own way. The look comes from the figure's own weapon (units.js look.wpn):
     guandao = a wide green-gold crescent, snake spear = a writhing thrust, spear = a straight jab (three for the
     spear cavalry heroes), halberd/ji = a crossed double arc, sword = two quick cuts, saber = one heavy cut,
     mace = a ground-shaking slam. Legends strike in gold, heroes in white, soldiers smaller. */
  function atkFx(e, ex, ey) {
    var d = U.BY_ID[e.id] || {}, w = (d.look && d.look.wpn) || {};
    var kind = w.t === 'polearm' ? (w.kind || 'spear') : (w.t || 'sword');
    if (kind === 'ji') kind = 'halberd';
    var up = e.side === 0, tx = e.tl != null ? xOf(e.tl) : ex;
    var tier = d.tier || 'soldier', col = tier === 'legend' ? '#FFD24A' : tier === 'hero' ? '#FFFFFF' : '#E6ECF2';
    var multi = kind === 'spear' && tier !== 'soldier' ? 3 : 1;
    add({ k: 'atk', w: kind, x: ex, y: ey - 30, tx: tx, up: up, col: col, tier: tier, twin: !!w.twin, multi: multi,
      life: kind === 'mace' ? 0.42 : kind === 'guandao' ? 0.34 : 0.28 });
    var fy = ey - 30 + (up ? -26 : 26), fx2 = ex + (tx - ex) * 0.6;
    if (kind === 'mace') { add({ k: 'dust', x: fx2, y: fy + 18, life: 0.4 }); kick(0.09); sparks(fx2, fy + 10, '#C9B8A0', 5, 70); }
    else if (kind === 'guandao') sparks(fx2, fy, '#9AF0B0', 6, 100);
    else if (tier !== 'soldier') sparks(fx2, fy, col, 3, 70);
    if (d.cls === 'cav') add({ k: 'dust', x: ex, y: ey + 8, life: 0.35 });
    sfx('swing', kind);
  }
  function kick(n) { if (!NOSHAKE) shake = Math.max(shake, n); }
  /* 손맛: a damped up-and-down jolt for a blow on a castle or the enemy commander's entry (drawing only).
     A lighter jolt never cuts into a stronger one that is still going, so a siege does not buzz on and on. */
  function jolt(amp, dur) {
    if (NOSHAKE) return;
    if (lowFx()) amp *= 0.6;
    if (vshake > 0 && amp <= vshakeAmp * (vshake / vshakeDur) + 1) return;
    vshake = vshakeDur = dur; vshakeAmp = amp;
  }
  function lowFx() { return qCap < 3; }   // the auto quality has stepped down on this phone
  /* the stage's enemy commander: a legend if the line-up has one, else its dearest hero */
  function pickBoss(ids) {
    var best = null, score = 0;
    (ids || []).forEach(function (id) {
      var d = U.BY_ID[id];
      var v = !d ? 0 : d.tier === 'legend' ? 2000 + d.cost : d.tier === 'hero' ? 1000 + d.cost : 0;
      if (v > score) { score = v; best = id; }
    });
    return best;
  }
  function isBoss(u) { return u.side === 1 && u.def.id === bossId; }
  /* v1.27.0 대장전: the last place of a chapter or of a 세력 사건 road */
  function isBossStage(n) { var rt = routeOf(n); return CHAPTERS.some(function (c) { return c.last === n; }) || !!(rt && rt.chapters.some(function (c) { return c.last === n; })); }   // v1.36.0 each 위·오 chapter ends with a boss
  var bossCutT = null;
  function bossCut(id) {
    var cut = $('bossCut'); if (!cut) return;
    $('bossCutName').textContent = nm(U.BY_ID[id]);
    var fc = $('bossFace'); fc.textContent = ''; fc.appendChild(faceCanvas(id, stage.nation, 72));
    cut.hidden = false; cut.classList.remove('is-on'); void cut.offsetWidth; cut.classList.add('is-on');
    if (bossCutT) clearTimeout(bossCutT);
    bossCutT = setTimeout(function () { cut.hidden = true; cut.classList.remove('is-on'); }, 1900);
  }
  /* hit-stop: the field holds still for a moment on a heavy blow, so the blow is felt.
     It only pauses drawing time (frame), never the engine maths, and never twice in a crowd. */
  function hold(sec, always) {
    if (REDUCED || !battle) return;
    if (!always && lowFx() && sec < 0.08) return;   // a slow phone skips the small ones
    if (!always && battle.t - stopAt < 0.3 && sec < 0.08) return;
    stopAt = battle.t;
    stopT = Math.max(stopT, sec);
  }
  /* a light buzz on phones that have it; v1.11.0: its own switch (진동), apart from the sound.
     ms may be a pattern, e.g. [30, 60, 30] */
  function buzz(ms) {
    if (rec.buzzOff || REDUCED || !CAN_BUZZ) return;
    try { navigator.vibrate(ms); } catch (e) { /* not allowed here */ }
  }
  var BIG_HIT = 90;
  var SHELL_FLY = 0.7, SHELL_GAP = 0.04, GUN_X = 44;   // v1.11.0: cannon shells fly longer, from the corner towers
  function unitBy(uid) { for (var i = 0; i < battle.units.length; i++) if (battle.units[i].uid === uid) return battle.units[i]; return null; }
  /* one shell's landing: a fireball, smoke, a boom word, a fire ring and some flying dirt */
  function blast(x, y, side, wait, n) {
    add({ k: 'fireball', x: x, y: y, r: 22, wait: wait, life: 0.45 });
    add({ k: 'fireball', x: x, y: y + 6, r: 34, wait: wait + 0.04, life: 0.35 });
    add({ k: 'smoke', x: x, y: y + 4, r: 20, wait: wait, life: 0.8 });
    add({ k: 'boom', x: x, y: y, wait: wait, life: 0.5 });
    add({ k: 'impact', x: x, y: y - 4, big: true, side: side, rot: Math.random(), wait: wait, life: 0.34 });
    add({ k: 'ring', x: x, y: y + 22, r: 30, fire: true, wait: wait, life: 0.45 });
    if (n < 6) for (var d = 0; d < 3; d++) add({ k: 'debris', x: x, y: y + 18, vx: (Math.random() - 0.5) * 160, vy: -80 - Math.random() * 90, col: Math.random() < 0.5 ? '#8E7A5C' : '#5A4A38', wait: wait, life: 0.6, sz: 3 + Math.floor(Math.random() * 3) });
  }
  var ctrAt = -9;   // battle time of the last "상성!" cue (one every few seconds, so it stays a hint)
  var spBanner = null;   // {text, until}: a special or a weather change, shown in the event banner for a moment
  function eat(evs) {
    /* v1.9.0: when the cannon fires, its hits wait for the shells to land */

    for (var i = 0; i < evs.length; i++) {
      var e = evs[i], ey = e.x != null ? yOf(e.x) + yJit(e.uid) : 0, ex = e.lane != null ? xAt(e.lane, e.uid) : 195;
      if (e.k === 'hit' && e.burn) {
        /* v1.31.0 (대표님 "화전병이 다다다다 하는 게 멀리서도"): a fire burns in small ticks (several a second). Each tick drew a
           full blow (starburst, sparks, the hit sound) on a foe the far archer shot long ago, so it read as rapid fire from
           far away. A tick now only adds to one orange number over the burning soldier and a small flame, with no sound. */
        var bn = null;
        for (var bq = fx.length - 1; bq >= 0 && bq >= fx.length - 40; bq--) { var bo = fx[bq]; if (bo.k === 'num' && bo.burn && bo.uid === e.uid && bo.t < 0.6) { bn = bo; break; } }
        if (bn) bn.n += e.n;
        else { add({ k: 'num', uid: e.uid, x: ex + (Math.random() - 0.5) * 12, y: ey - 58, n: e.n, wait: 0, life: 0.8, side: e.side, big: false, ctr: false, burn: true }); if (!lowFx()) sparks(ex, ey - 26, '#FF8A2A', 2, 40); }
        continue;
      }
      if (e.k === 'hit') {
        var big = e.n >= BIG_HIT;
        var hw = 0;   // v1.11.0: cannon hits now arrive when the shells land, so nothing waits
        /* v1.25.0: hits on one soldier close together add up into one number, so a melee reads as a few clean totals, not a pile */
        var near = null;
        for (var q = fx.length - 1; q >= 0 && q >= fx.length - 40; q--) { var o = fx[q]; if (o.k === 'num' && o.uid === e.uid && e.uid != null && o.t < 0.3) { near = o; break; } }
        if (near) { near.n += e.n; near.big = near.big || near.n >= BIG_HIT; near.ctr = near.ctr || !!e.counter; near.t = Math.min(near.t, 0.08); }
        else add({ k: 'num', uid: e.uid, x: ex + (Math.random() - 0.5) * 18, y: ey - 52, n: e.n, wait: hw, life: big ? 0.9 : 0.75, side: e.side, big: big, ctr: !!e.counter });
        if (e.counter && e.side === 1 && battle.t - ctrAt >= 3) {   // my blow had the class edge
          ctrAt = battle.t;
          add({ k: 'ctr', x: Math.max(40, Math.min(350, ex)), y: Math.max(30, ey - 100), life: 0.9 });
        }
        /* v1.5.0: a burst you can actually see — an ink-edged starburst on the body, then the old flash */
        add({ k: 'impact', x: ex + (Math.random() - 0.5) * 10, y: ey - 30 + (Math.random() - 0.5) * 10, big: big || !!e.counter, side: e.side, rot: Math.random(), wait: hw, life: big ? 0.32 : 0.24 });
        add({ k: 'star', x: ex + (Math.random() - 0.5) * 8, y: ey - 30 + (Math.random() - 0.5) * 8, big: big, life: big ? 0.2 : 0.15 });
        sparks(ex, ey - 30, big ? '#FFD24A' : '#FFF1C2', big ? 8 : 5, big ? 110 : 80);
        /* v1.6.0: a shield-bearer (guard class) catches the blow on the shield: a blue clang in front of the body */
        if (e.cls === 'guard' && !e.counter) {
          add({ k: 'shield', x: ex, y: ey - 30 + (e.side === 0 ? -10 : 10), up: e.side === 0, life: 0.3 });
          sparks(ex, ey - 30 + (e.side === 0 ? -14 : 14), '#BFE0FF', 4, 90);
          sfx('block');
        }
        if (big) { hold(0.045); kick(0.08); }
        /* v1.29.0 손맛: a heavy blow cuts a white crescent across the body, and the dust jumps */
        if (big || e.counter) { add({ k: 'slash', x: ex, y: ey - 30, dir: e.side === 1 ? 1 : -1, tilt: (Math.random() - 0.5) * 0.8, big: big, life: 0.22 }); if (!lowFx()) add({ k: 'dust', x: ex, y: ey + 6, life: 0.32 }); }
        /* 손맛: a class-advantage blow (the crit) stops for a beat too, at most once every 1.2s */
        else if (e.counter && e.n >= BIG_HIT / 2 && battle.t - critAt >= 1.2) { critAt = battle.t; hold(0.04); }
        sfx('hit', big);
      } else if (e.k === 'bounty') {   // v1.25.0 노획: a foe you felled drops food, shown over where it fell
        if (e.side === 0) { add({ k: 'loot', x: ex, y: ey - 70, n: e.n, life: 0.9 }); sfx('coin'); }
      } else if (e.k === 'heal') {
        add({ k: 'heal', x: ex, y: ey - 50, n: e.n, life: 0.8 });
      } else if (e.k === 'area') {
        add({ k: 'ring', x: 195, y: ey, r: e.r * K, fire: e.fire, life: 0.42 });
        if (e.fire) sparks(195, ey - 10, '#FF8A2A', 6, 80);
        if (e.tier === 'legend') { kick(0.2); hold(0.05); }
      } else if (e.k === 'swing') {
        atkFx(e, ex, ey);
      } else if (e.k === 'keep') {   // v1.6.0: an archer on the keep looses an arrow at the nearest foe
        add({ k: 'karrow', x: 195, y: e.side === 0 ? Y_BOT + 10 : Y_TOP - 10, tx: ex, ty: ey - 30, life: 0.22 });
        sfx('shoot', false);
      } else if (e.k === 'shoot') {   // v1.6.0: the bow snaps or the fan glows, aimed at the target's column
        var sd = U.BY_ID[e.id], strat = sd && sd.cls === 'strat';
        add({ k: 'twang', x: ex, y: ey - 34, tx: e.tl != null ? xOf(e.tl) : ex, up: e.side === 0, strat: strat, fire: e.id === 'zhouyu' || e.id === 'zhugeliang', life: 0.22 });
        sfx('shoot', strat);
      } else if (e.k === 'spawn') {
        add({ k: 'dust', x: ex, y: ey + 7, life: 0.4 });
        if (e.tier === 'legend') add({ k: 'pillar', x: ex, y: ey + 8, col: '255, 210, 74', life: 0.7 });
        else if (e.tier === 'hero') add({ k: 'pillar', x: ex, y: ey + 8, col: '181, 140, 255', life: 0.55 });
        if (e.side === 0) sfx('land');
        else if (e.id === bossId && !bossCalled) {   // 손맛: the enemy commander's entry, once a battle
          bossCalled = true;
          var bt = t('bossIn', { name: nm(U.BY_ID[e.id]) });
          spBanner = { text: bt, until: battle.t + 2.8, mine: false, boss: true };
          add({ k: 'pillar', x: ex, y: ey + 8, col: '214, 64, 50', life: 0.9 });
          add({ k: 'ring', x: ex, y: ey + 8, r: 46, life: 0.6 });
          jolt(9, 0.45);
          sfx('event');
          say(bt);
        }
      } else if (e.k === 'down') {
        add({ k: 'puff', x: ex, y: ey - 12, life: 0.5 });
        add({ k: 'soul', x: ex, y: ey - 30, life: 0.9 });
        if (e.side === 1) add({ k: 'kring', x: ex, y: ey - 20, life: 0.34 });   // v1.29.0: a bright ring where one of theirs falls
        sparks(ex, ey - 16, e.side === 1 ? '#FFD24A' : '#C9B8A0', 5, 70);
        if (e.side === 1) {   // one of theirs fell: count the streak
          streak = battle.t - streakT < 2.5 ? streak + 1 : 1;
          streakT = battle.t;
          hold(0.05);
          sfx('kill');
          if (streak >= 2) {
            add({ k: 'streak', x: Math.max(120, Math.min(270, ex)), y: ey - 92, n: streak, life: 1.1 });
            sfx('streak', streak);
          }
        } else sfx('down');
      } else if (e.k === 'miss') {
        add({ k: 'miss', x: ex, y: ey - 48, life: 0.6 });
      } else if (e.k === 'ambush') {   // night: a unit's first blow lands as a surprise
        if (!fx.some(function (o) { return o.k === 'amb' && o.t < 0.5 && Math.abs(o.x - ex) < 60 && Math.abs(o.y - (ey - 66)) < 40; })) add({ k: 'amb', x: ex, y: ey - 66, life: 0.7 });
      } else if (e.k === 'rock') {     // canyon: rocks crash onto one stretch of the one-file road (v1.6.0)
        var ry = e.x != null ? ey : (Y_TOP + Y_BOT) / 2, rs = e.x != null ? 36 : (Y_BOT - Y_TOP);
        for (var rk = 0; rk < (REDUCED ? 3 : 9); rk++) {
          add({ k: 'debris', x: ex + (Math.random() - 0.5) * 110, y: ry + (Math.random() - 0.5) * rs - 20, vx: (Math.random() - 0.5) * 60,
            vy: 60 + Math.random() * 80, col: Math.random() < 0.5 ? '#A3683A' : '#6E3418', life: 0.7, sz: 4 + Math.floor(Math.random() * 3) });
        }
        add({ k: 'miss', amb: 'rock', x: ex, y: ry - 30, life: 0.9 });
        kick(0.18);
        sfx('castle');
      } else if (e.k === 'bolt') {     // v1.6.0 lightning: a jagged bolt from the top of the field onto one unit
        var bx = ex + (e.x != null ? 0 : (Math.random() - 0.5) * 120), by = e.x != null ? ey - 20 : (Y_TOP + Y_BOT) / 2;
        var pts = [], segs = 7;
        for (var bk = 0; bk <= segs; bk++) pts.push([bx + (bk === 0 || bk === segs ? 0 : (Math.random() - 0.5) * 34), by * bk / segs]);
        add({ k: 'bolt', x: bx, y: by, pts: pts, life: 0.45 });
        if (e.x != null) { add({ k: 'impact', x: bx, y: by, big: true, life: 0.4 }); add({ k: 'miss', amb: 'boltHit', x: bx, y: by - 40, life: 0.8 }); }
        if (!NOSHAKE) flash = Math.max(flash, 0.22);
        kick(0.22); hold(0.06);
        sfx('thunder');
      } else if (e.k === 'chill') {    // snow road: the cold bites the soldiers
        add({ k: 'miss', amb: 'chill', x: 195, y: (Y_TOP + Y_BOT) / 2, life: 0.9 });
      } else if (e.k === 'castle') {
        var top = e.side === 1, cy = top ? 92 : 384, heavy = e.n >= 150;
        add({ k: 'cnum', x: ex + (Math.random() - 0.5) * 30, y: top ? cy + 4 : cy - 12, n: e.n, life: 0.8, big: heavy });
        add({ k: 'star', x: ex, y: cy, big: true, life: 0.14 });
        cShake[e.side] = heavy ? 0.26 : 0.16; cHit[e.side] = 0.07;
        if (!REDUCED) {
          for (var d = 0; d < (heavy ? 6 : 3); d++) {
            add({ k: 'debris', x: ex + (Math.random() - 0.5) * 34, y: cy, vx: (Math.random() - 0.5) * 120,
              vy: (top ? 1 : -1) * (40 + Math.random() * 70) - 40, col: Math.random() < 0.5 ? '#B3A48B' : '#7E705E',
              life: 0.6, sz: 3 + Math.floor(Math.random() * 3) });
          }
        }
        if (heavy) jolt(e.side === 0 ? 10 : 7, 0.34); else jolt(e.side === 0 ? 5 : 3, 0.22);
        if (heavy) { kick(0.18); hold(0.06); sfx('castleBig'); if (e.side === 0) buzz(45); } else sfx('castle');
      } else if (e.k === 'cannon') {
        /* v1.6.0: the muzzle flash at the castle, a shell arcing to every foe, then a fireball, smoke and a shake as each lands */
        flash = 0.3; kick(0.4); hold(0.1);
        /* v1.11.0: the guns sit on the two corner towers, so every shell crosses the field in a high arc you can follow */
        var cy0 = e.side === 0 ? Y_BOT + 10 : Y_TOP - 10, guns = [GUN_X, 390 - GUN_X];
        add({ k: 'wave', x: 195, y: e.side === 0 ? Y_BOT : Y_TOP, life: 0.6 });
        for (var gi = 0; gi < 2; gi++) {
          add({ k: 'fireball', x: guns[gi], y: cy0 - (e.side === 0 ? 8 : -8), r: 30, life: 0.35 });
          add({ k: 'smoke', x: guns[gi], y: cy0, r: 30, life: 0.9 });
          add({ k: 'smoke', x: guns[gi], y: cy0 - (e.side === 0 ? 20 : -20), r: 40, life: 1.3 });
          sparks(guns[gi], cy0, '#FFB13A', 8, 200);
        }
        /* v1.11.0: shells follow their foe while they fly (the engine lands the blast when they arrive) */
        var fly = REDUCED ? 0 : (e.fly || SHELL_FLY), aims = e.aims || [];
        for (var j = 0; j < aims.length; j++) {
          var u = unitBy(aims[j]);
          if (!u) continue;
          var dl = Math.min(0.2, j * SHELL_GAP);
          if (fly) add({ k: 'shell', uid: u.uid, x: guns[(j + (uxOf(u) > 195 ? 1 : 0)) % 2], y: cy0, tx: uxOf(u), ty: yOf(u.x) + yJit(u.uid) - 26, wait: dl, life: fly - dl });
        }
        /* an empty field still gets three shells, landing in the enemy's half, so a shot is never invisible */
        if (!aims.length) for (var ai = 0; ai < 3; ai++) {
          var ex3 = 120 + ai * 75, ey3 = (e.side === 0 ? Y_TOP + (Y_BOT - Y_TOP) * 0.3 : Y_TOP + (Y_BOT - Y_TOP) * 0.7) + (ai % 2) * 30;
          if (fly) add({ k: 'shell', x: guns[ai % 2], y: cy0, tx: ex3, ty: ey3, wait: ai * SHELL_GAP, life: fly - ai * SHELL_GAP });
          blast(ex3, ey3, 1 - e.side, fly, ai);
        }
        if (e.side === 0) buzz(30);
        sfx('cannon');
      } else if (e.k === 'cannonLand') {
        /* v1.11.0: the blast where each shell comes down, on the foe it followed */
        for (var h = 0; h < e.hit.length; h++) { var uh = unitBy(e.hit[h]); if (uh) blast(uxOf(uh), yOf(uh.x) + yJit(uh.uid) - 26, uh.side, 0, h); }
        if (e.hit.length) { kick(0.3); if (e.side === 0) buzz(25); sfx('castleBig'); }
      } else if (e.k === 'brace') {   // 영웅 위기 넉백: a shield dome while the hero cannot be hurt
        add({ k: 'dome', x: ex, y: ey - 22, life: 0.45 });
        add({ k: 'shove', x: ex, y: ey - 30, dir: e.side === 0 ? 1 : -1, life: 0.4 });
        add({ k: 'dust', x: ex, y: ey + 8, life: 0.4 });
      } else if (e.k === 'lastStand') {   // 결사의 충격파: rings burst from the castle at 30%
        var lsY = e.side === 0 ? Y_BOT : Y_TOP, lsT = t(e.side === 0 ? 'lastStandMine' : 'lastStandTheirs');
        spBanner = { text: lsT, until: battle.t + 2.4, mine: e.side === 0 };
        for (var lr = 0; lr < 3; lr++) add({ k: 'shock', x: 195, y: lsY, wait: lr * 0.14, life: 0.9 });
        add({ k: 'wave', x: 195, y: lsY, life: 0.6 });
        flash = 0.2; kick(0.3); hold(0.08);
        if (e.side === 0) buzz(30);
        sfx('castleBig');
        say(lsT);
      } else if (e.k === 'bossIn') {   // v1.27.0 대장전: the commander's cut-in
        bossCalled = true;
        bossCut(e.id);
        spBanner = { text: t('bossFight', { name: nm(U.BY_ID[e.id]) }), until: battle.t + 3, boss: true };
        add({ k: 'pillar', x: ex, y: ey + 8, col: '214, 64, 50', life: 1.1 });
        add({ k: 'ring', x: ex, y: ey + 8, r: 60, life: 0.8 });
        jolt(12, 0.6); flash = Math.max(flash, 0.5); buzz([40, 40, 80]); sfx('event');
        say(t('bossFight', { name: nm(U.BY_ID[e.id]) }));
      } else if (e.k === 'bossRoar') {   // the roar shoves back the soldiers in front of it
        for (var br = 0; br < 2; br++) add({ k: 'shock', x: ex, y: ey, wait: br * 0.12, life: 0.7 });
        spBanner = { text: t('bossRoar', { name: nm(U.BY_ID[e.id]) }), until: battle.t + 1.6, warn: true };
        jolt(7, 0.35); sfx('event');
      } else if (e.k === 'bossDown') {   // the commander falls
        spBanner = { text: t('bossDown', { name: nm(U.BY_ID[e.id]) }), until: battle.t + 2.8, mine: true, boost: true };
        add({ k: 'rays', x: ex, y: ey, col: '255, 210, 74', life: 1.3 });
        add({ k: 'pillar', x: ex, y: ey + 8, col: '255, 210, 74', life: 1.0 });
        sparks(ex, ey - 20, '#FFD24A', 18, 200);
        jolt(10, 0.5); buzz([30, 40, 30, 40, 120]); sfx('reveal', 'legend');
        say(t('bossDown', { name: nm(U.BY_ID[e.id]) }));
      } else if (e.k === 'sally') {
        spBanner = { text: e.id ? t('sally', { name: nm(U.BY_ID[e.id]) }) : t('sallyNoBoss'), until: battle.t + 3.2, warn: true };
        kick(0.5); buzz(40); sfx('event');
        say(spBanner.text);
      } else if (e.k === 'event') {
        sfx('event');
        say(eventText(battle.event));
      } else if (e.k === 'special') {
        var spT = e.side === 0 ? t(e.boost ? 'spUsedBoost' : 'spUsed', { name: nm(U.BY_ID[e.id]), sp: t('sp.' + e.id), wx: wxName(battle.weather) })
          : t('spTheirs', { name: nm(U.BY_ID[e.id]), sp: t('sp.' + e.id) });
        spBanner = { text: spT, until: battle.t + 2.4, mine: e.side === 0, boost: e.boost };
        add({ k: 'pillar', x: 195, y: e.side === 0 ? Y_BOT : Y_TOP, col: e.boost ? '255, 210, 74' : '181, 140, 255', life: 0.9 });
        /* v1.6.0: rays of light burst from the castle and the leader's own colour washes over the field */
        add({ k: 'rays', x: 195, y: e.side === 0 ? Y_BOT : Y_TOP, col: e.boost ? '255, 210, 74' : '181, 140, 255', life: 1.1 });
        sparks(195, e.side === 0 ? Y_BOT - 20 : Y_TOP + 20, e.boost ? '#FFD24A' : '#D9C9F2', 12, 160);
        add({ k: 'cutin', id: e.id, side: e.side, boost: !!e.boost, life: 1.5 });
        spFx(e);   // v1.9.0: each kind of special looks like itself
        if (e.kind === 'guard') {   // v1.6.0: a guard special throws a shield dome over every unit on that side
          for (var gi = 0; gi < battle.units.length; gi++) { var gu = battle.units[gi]; if (gu.side === e.side && !gu.dead) add({ k: 'dome', x: uxOf(gu), y: yOf(gu.x) + yJit(gu.uid) - 22, life: 0.9 }); }
        }
        add({ k: 'wave', x: 195, y: e.side === 0 ? Y_BOT : Y_TOP, life: 0.6 });
        flash = e.boost ? 0.25 : 0.15; kick(e.boost ? 0.3 : 0.2); hold(0.06, true);
        if (e.side === 0) buzz(e.boost ? 40 : 25);
        sfx('special', e.side === 0 && e.boost);
        say(spT);
      } else if (e.k === 'scheme') {   // v1.7.0 계략: a banner, a flag from the castle and the stratagem's own mark
        var mine = e.side === 0, cy4 = mine ? Y_BOT : Y_TOP;
        var scT = mine ? t('schemeUse', { name: schemeName(e.id), desc: schemeDesc(e.id) }) : t('schemeTheirs', { name: schemeName(e.id), desc: schemeDesc(e.id) });
        spBanner = { text: scT, until: battle.t + 2.6, mine: mine };
        add({ k: 'flag', x: 195, y: cy4, id: e.id, side: e.side, life: 1.4 });
        add({ k: 'quip', x: 195, y: mine ? Y_BOT - 96 : Y_TOP + 96, text: t('quip.s.' + e.id), side: e.side, life: 1.9 });   // v1.10.0
        add({ k: 'wave', x: 195, y: cy4, life: 0.6 });
        for (var sj = 0; sj < battle.units.length; sj++) {
          var su = battle.units[sj];
          if (su.dead) continue;
          var sx = uxOf(su), sy = yOf(su.x) + yJit(su.uid);
          if (e.id === 'chain' && su.side !== e.side) add({ k: 'links', x: sx, y: sy + 8, life: 0.9 });
          else if ((e.id === 'empty' || (e.id === 'discord' && su.uid === e.uid)) && su.side !== e.side) { add({ k: 'star', x: sx, y: sy - 40, big: true, life: 0.3 }); sparks(sx, sy - 40, '#D9C9F2', 5, 80); }
          else if (e.id === 'feint' && su.side !== e.side) { if (fx.filter(function (o) { return o.k === 'amb'; }).length < 2 && !fx.some(function (o) { return o.k === 'amb' && Math.abs(o.x - sx) < 90 && Math.abs(o.y - (sy - 50)) < 90; })) add({ k: 'amb', x: sx, y: sy - 50, life: 0.9 }); }
          else if (e.id === 'feint' && su.side === e.side) add({ k: 'dust', x: sx, y: sy + 8, life: 0.4 });
          else if ((e.id === 'morale' || e.id === 'supply') && su.side === e.side) sparks(sx, sy - 24, e.id === 'morale' ? '#FF8A6A' : '#FFD24A', 3, 60);
        }
        flash = 0.12; kick(0.15); hold(0.06, true);
        if (mine) buzz(20);
        sfx('special', false);
        say(scT);
      } else if (e.k === 'mend') {   // a guard special patched the castle
        add({ k: 'heal', x: 195 + (Math.random() - 0.5) * 40, y: e.side === 1 ? 96 : 372, n: e.n, life: 0.9 });
      } else if (e.k === 'wx') {
        weather = { id: e.id, wind: e.side < 0 ? 0 : e.side };
        makeWeather();
        setChip('wxChip', chipText());
        spBanner = { text: t('wxShift', { wx: wxName(e.id) }) + (e.combo ? ' · ' + t('combo.' + e.combo) : ''), until: battle.t + 2.4, wx: true };
        sfx('event');
        say(spBanner.text);
        if (battle.sides[0].lead) { buildSpecial(); delete lastUi.sp0; delete lastUi.sp1; }
      }
    }
  }
  /* v1.9.0: every special gets its own picture on the field, on the very units it hits.
     roar: a shout that shakes the field, rings rolling out and dizzy stars over the stunned
     strike: a big crossing slash on each foe it cuts · charge: speed lines and dust as the line is thrown back
     fire: flames that stay on the burning foes · volley: arrows dropping from the sky onto every foe
     slow: a purple daze over the foes · rally: arrows rising over our side · guard: the blue domes (v1.6.0) */
  function spFx(e) {
    var mine = e.side === 0, cy = mine ? Y_BOT : Y_TOP, dir = mine ? -1 : 1, sp = E.SPECIALS[e.id] || {};
    var foes = [], own = [], i, u, q;
    for (i = 0; i < battle.units.length; i++) { u = battle.units[i]; if (u.dead) continue; (u.side === e.side ? own : foes).push(u); }
    foes.sort(function (a, b) { return mine ? b.x - a.x : a.x - b.x; });
    var step = REDUCED ? 0 : 1;
    function at(v) { return { x: uxOf(v), y: yOf(v.x) + yJit(v.uid) }; }
    if (e.kind === 'roar') {
      add({ k: 'roarTxt', x: 195, y: mine ? Y_TOP + 70 : Y_BOT - 70, life: 1.2 });   // over the foes, clear of the cut-in
      for (i = 0; i < 3; i++) add({ k: 'shock', x: 195, y: cy + dir * 24, wait: i * 0.14 * step, life: 0.9 });
      foes.slice(0, sp.n || 5).forEach(function (v) { q = at(v); add({ k: 'dizzy', x: q.x, y: q.y - 62, wait: 0.25 * step, life: Math.min(3, sp.stun || 2) }); });
      kick(0.5); hold(0.1);
    } else if (e.kind === 'strike') {
      foes.slice(0, sp.n || 3).forEach(function (v, j) {
        q = at(v);
        add({ k: 'xslash', x: q.x, y: q.y - 30, wait: j * 0.09 * step, life: 0.45 });
        add({ k: 'impact', x: q.x, y: q.y - 30, big: true, side: v.side, rot: Math.random(), wait: j * 0.09 * step + 0.12 * step, life: 0.32 });
      });
    } else if (e.kind === 'charge') {
      for (i = 0; i < 9; i++) add({ k: 'speed', x: 195 + (i - 4) * 34 + (Math.random() - 0.5) * 12, y: cy + dir * 20, dir: dir, len: 60 + Math.random() * 50, wait: Math.random() * 0.2 * step, life: 0.55 });
      foes.slice(0, 8).forEach(function (v) { q = at(v); add({ k: 'dust', x: q.x, y: q.y + 8, life: 0.5 }); add({ k: 'shove', x: q.x, y: q.y - 30, dir: dir, life: 0.45 }); });
    } else if (e.kind === 'fire') {
      foes.slice(0, 8).forEach(function (v, j) {
        q = at(v);
        add({ k: 'fireball', x: q.x, y: q.y - 20, r: 20, wait: j * 0.05 * step, life: 0.4 });
        add({ k: 'flame', x: q.x, y: q.y + 4, uid: v.uid, seed: Math.random() * 6, wait: j * 0.05 * step, life: Math.min(2.6, sp.s || 2) });
      });
    } else if (e.kind === 'volley') {
      foes.slice(0, 10).forEach(function (v) {
        q = at(v);
        for (var r = 0; r < 3; r++) {
          var dl = (0.05 + Math.random() * 0.35) * step, ox = (Math.random() - 0.5) * 22;
          add({ k: 'rainArrow', x: q.x + ox - 30, y: q.y - 190, tx: q.x + ox, ty: q.y - 22, wait: dl, life: REDUCED ? 0.2 : 0.3 });
          if (r === 0) add({ k: 'impact', x: q.x, y: q.y - 24, side: v.side, rot: Math.random(), wait: dl + 0.3 * step, life: 0.24 });
        }
      });
    } else if (e.kind === 'slow') {
      foes.slice(0, 10).forEach(function (v) { q = at(v); add({ k: 'daze', x: q.x, y: q.y - 34, seed: Math.random() * 6, life: 1.6 }); });
    } else if (e.kind === 'rally') {
      own.slice(0, 10).forEach(function (v, j) { q = at(v); add({ k: 'upArrow', x: q.x, y: q.y - 40, wait: j * 0.05 * step, life: 1.1 }); });
    }
  }
  var SPFX = { roarTxt: 1, shock: 1, dizzy: 1, xslash: 1, speed: 1, shove: 1, flame: 1, rainArrow: 1, daze: 1, upArrow: 1 };
  function drawFx3(g, s, f, p, a) {
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (f.k === 'roarTxt') {   // the shout itself: big, shaking, ink-edged
      var pop = REDUCED ? 1 : p < 0.15 ? 0.6 + p / 0.15 * 0.6 : 1.2 - Math.min(0.2, (p - 0.15) * 0.4);
      var jx = REDUCED ? 0 : Math.sin(f.t * 70) * 4 * (1 - p), jy = REDUCED ? 0 : Math.cos(f.t * 55) * 3 * (1 - p);
      g.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      g.translate((f.x + jx) * s, (f.y + jy) * s); g.scale(pop, pop);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + Math.round(46 * s) + 'px system-ui, sans-serif';
      var word = t('spShort.roar') + '!';
      g.lineWidth = Math.max(4, 9 * s); g.strokeStyle = INK; g.strokeText(word, 0, 0);
      g.fillStyle = '#FFE14A'; g.fillText(word, 0, 0);
      g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(2, 3 * s);   // shout lines around the word
      for (var r = 0; r < 8; r++) { var an = r / 8 * Math.PI * 2 + 0.2, r0 = 70 * s, r1 = (84 + 10 * Math.sin(f.t * 30 + r)) * s; g.beginPath(); g.moveTo(Math.cos(an) * r0, Math.sin(an) * r0 * 0.6); g.lineTo(Math.cos(an) * r1, Math.sin(an) * r1 * 0.6); g.stroke(); }
    } else if (f.k === 'shock') {   // a ring of air rolling across the field
      var rx = (30 + 260 * p) * s, ry = rx * 0.42;
      g.globalAlpha = a * 0.9;
      g.strokeStyle = INK; g.lineWidth = Math.max(3, 7 * s * a);
      g.beginPath(); g.ellipse(f.x * s, f.y * s, rx, ry, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#FFF1C2'; g.lineWidth = Math.max(2, 4 * s * a);
      g.beginPath(); g.ellipse(f.x * s, f.y * s, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    } else if (f.k === 'dizzy') {   // three stars circling over a stunned head
      g.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 1;
      for (var k = 0; k < 3; k++) {
        var aa = (REDUCED ? 0 : f.t * 6) + k * Math.PI * 2 / 3, sx = f.x + Math.cos(aa) * 13, sy = f.y + Math.sin(aa) * 5;
        star5(g, sx * s, sy * s, 5.5 * s, '#FFD24A');
      }
    } else if (f.k === 'xslash') {   // two crossing crescents, white with a gold edge
      var sw = Math.min(1, p * 2.6);
      g.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      for (var c = 0; c < 2; c++) {
        var a0 = c ? -0.55 : Math.PI + 0.55, dirc = c ? 1 : -1;
        g.strokeStyle = INK; g.lineWidth = Math.max(5, 11 * s);
        g.beginPath(); g.arc(f.x * s, f.y * s, 34 * s, a0, a0 + dirc * 2.3 * sw, dirc < 0); g.stroke();
        g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(3, 7 * s);
        g.beginPath(); g.arc(f.x * s, f.y * s, 34 * s, a0, a0 + dirc * 2.3 * sw, dirc < 0); g.stroke();
        g.strokeStyle = '#FFD24A'; g.lineWidth = Math.max(1, 2 * s);
        g.beginPath(); g.arc(f.x * s, f.y * s, 27 * s, a0, a0 + dirc * 2.1 * sw, dirc < 0); g.stroke();
      }
    } else if (f.k === 'speed') {   // speed lines rushing out from our castle
      var head = f.y + f.dir * (REDUCED ? 120 : 40 + 320 * Math.min(1, p * 1.4));
      g.globalAlpha = a * 0.85;
      g.strokeStyle = INK; g.lineWidth = Math.max(3, 6 * s);
      g.beginPath(); g.moveTo(f.x * s, head * s); g.lineTo(f.x * s, (head - f.dir * f.len) * s); g.stroke();
      g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(2, 3 * s);
      g.beginPath(); g.moveTo(f.x * s, head * s); g.lineTo(f.x * s, (head - f.dir * f.len) * s); g.stroke();
    } else if (f.k === 'shove') {   // a white chevron pushing the foe back
      var off = (REDUCED ? 0 : p * 18) * f.dir;
      g.globalAlpha = a;
      g.strokeStyle = INK; g.lineWidth = Math.max(4, 8 * s);
      chevron(g, f.x * s, (f.y + off) * s, 14 * s, f.dir);
      g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(2, 4 * s);
      chevron(g, f.x * s, (f.y + off) * s, 14 * s, f.dir);
    } else if (f.k === 'flame') {   // three tongues of fire that flicker on the burning foe
      var vu = null;
      for (var m = 0; m < battle.units.length; m++) if (battle.units[m].uid === f.uid) { vu = battle.units[m]; break; }
      if (vu && !vu.dead) { f.x = uxOf(vu); f.y = yOf(lerpX(vu)) + yJit(vu.uid) + 4; }
      g.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
      for (var fl = 0; fl < 3; fl++) {
        var fx0 = f.x + (fl - 1) * 9, flick = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(f.t * 18 + f.seed + fl * 2), h = 18 + 12 * flick - (fl === 1 ? -6 : 0);
        g.fillStyle = INK; flameShape(g, fx0 * s, f.y * s, 7.5 * s, (h + 3) * s);
        g.fillStyle = '#F05A1E'; flameShape(g, fx0 * s, f.y * s, 6 * s, h * s);
        g.fillStyle = '#FFC446'; flameShape(g, fx0 * s, f.y * s, 3.5 * s, h * 0.6 * s);
      }
    } else if (f.k === 'rainArrow') {   // an arrow dropping out of the sky
      var qq = Math.min(1, p), ax = f.x + (f.tx - f.x) * qq, ay = f.y + (f.ty - f.y) * qq, ang = Math.atan2(f.ty - f.y, f.tx - f.x);
      g.translate(ax * s, ay * s); g.rotate(ang);
      g.strokeStyle = 'rgba(255, 255, 255, .7)'; g.lineWidth = Math.max(1, 2 * s); g.beginPath(); g.moveTo(-34 * s, 0); g.lineTo(-8 * s, 0); g.stroke();
      g.strokeStyle = INK; g.lineWidth = Math.max(2, 4 * s); g.beginPath(); g.moveTo(-14 * s, 0); g.lineTo(8 * s, 0); g.stroke();
      g.fillStyle = '#E6ECF2'; g.beginPath(); g.moveTo(14 * s, 0); g.lineTo(6 * s, -4 * s); g.lineTo(6 * s, 4 * s); g.closePath(); g.fill();
      g.fillStyle = '#D2432F'; g.fillRect(-16 * s, -3 * s, 4 * s, 6 * s);
    } else if (f.k === 'daze') {   // a purple swirl hanging over a slowed foe
      g.globalAlpha = (p < 0.15 ? p / 0.15 : p > 0.75 ? (1 - p) / 0.25 : 1) * 0.9;
      g.translate(f.x * s, f.y * s); g.rotate(REDUCED ? 0 : f.t * 4 + f.seed);
      g.strokeStyle = INK; g.lineWidth = Math.max(3, 6 * s); spiral(g, 20 * s);
      g.strokeStyle = '#B58CFF'; g.lineWidth = Math.max(2, 3.5 * s); spiral(g, 20 * s);
    } else if (f.k === 'upArrow') {   // a green arrow rising over a cheered ally
      var ry2 = f.y - (REDUCED ? 6 : p * 26);
      g.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      g.translate(f.x * s, ry2 * s);
      g.beginPath(); g.moveTo(0, -12 * s); g.lineTo(10 * s, 0); g.lineTo(4 * s, 0); g.lineTo(4 * s, 10 * s); g.lineTo(-4 * s, 10 * s); g.lineTo(-4 * s, 0); g.lineTo(-10 * s, 0); g.closePath();
      g.fillStyle = '#4FCB74'; g.fill(); g.lineWidth = Math.max(2, 3 * s); g.strokeStyle = INK; g.stroke();
    }
    g.restore();
  }
  function star5(g, x, y, r, col) {
    g.beginPath();
    for (var i = 0; i < 10; i++) { var rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / 5; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(an) * rr, y + Math.sin(an) * rr); }
    g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = Math.max(1.5, r * 0.3); g.strokeStyle = INK; g.stroke();
  }
  function chevron(g, x, y, w, dir) { g.beginPath(); g.moveTo(x - w, y - dir * w * 0.6); g.lineTo(x, y); g.lineTo(x + w, y - dir * w * 0.6); g.stroke(); }
  function flameShape(g, x, y, w, h) {
    g.beginPath(); g.moveTo(x - w, y);
    g.quadraticCurveTo(x - w, y - h * 0.55, x, y - h);
    g.quadraticCurveTo(x + w, y - h * 0.55, x + w, y);
    g.quadraticCurveTo(x, y + w * 0.6, x - w, y); g.closePath(); g.fill();
  }
  function spiral(g, r) { g.beginPath(); for (var i = 0; i <= 40; i++) { var an = i / 40 * Math.PI * 4, rr = r * i / 40; g[i ? 'lineTo' : 'moveTo'](Math.cos(an) * rr, Math.sin(an) * rr); } g.stroke(); }
  function ageFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i];
      if (f.wait > 0) { f.wait -= dt; continue; }   // v1.6.0: an effect that starts a moment later (cannon shells)
      f.t += dt;
      if (f.k === 'shell' && f.uid != null && battle) { var fu = unitBy(f.uid); if (fu && !fu.dead) { f.tx = uxOf(fu); f.ty = yOf(fu.x) + yJit(fu.uid) - 26; } }
      if (f.k === 'spark' || f.k === 'debris') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.k === 'debris' ? 300 : 160) * dt; }
      if (f.t >= f.life) fx.splice(i, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - dt);
    if (vshake > 0) vshake = Math.max(0, vshake - dt);
    if (flash > 0) flash = Math.max(0, flash - dt);
    for (var c = 0; c < 2; c++) { cShake[c] = Math.max(0, cShake[c] - dt); cHit[c] = Math.max(0, cHit[c] - dt); }
  }

  /* weather particles: a fixed set that the clock moves, so nothing is created per frame */
  function makeWeather() {
    wxp = [];
    var id = weather.id, n = id === 'rain' ? 70 : id === 'lightning' ? 50 : id === 'snow' ? 56 : id === 'wind' ? 18 : id === 'fog' ? 9 : 0;
    if (REDUCED) n = Math.ceil(n / 3);
    var r = E.rng(7);
    for (var i = 0; i < n; i++) wxp.push({ x: r() * LW, y: r() * LH, v: 0.6 + r() * 0.6, z: r() });
  }
  function drawWeather(g, s, tm) {
    var id = weather.id;
    if (id === 'clear') return;
    var i, p, x, y;
    if (id === 'lightning') {   /* v1.6.0: a dark sky and slanting rain */
      g.fillStyle = 'rgba(30, 30, 60, .16)'; g.fillRect(0, 0, LW * s, LH * s);
    }
    if (id === 'rain' || id === 'lightning') {
      /* near drops longer than far ones, every drop its own length; soft, short and quick so it reads as rain */
      g.lineCap = 'round';
      for (var lay = 0; lay < 2; lay++) {
        g.strokeStyle = id === 'lightning' ? (lay ? 'rgba(214, 224, 255, .42)' : 'rgba(170, 180, 220, .24)') : (lay ? 'rgba(196, 218, 250, .46)' : 'rgba(80, 112, 165, .24)');
        g.lineWidth = Math.max(1, (lay ? 1.6 : 1) * s);
        g.beginPath();
        for (i = 0; i < wxp.length; i++) {
          p = wxp[i]; if ((p.z > 0.5 ? 1 : 0) !== lay) continue;
          var ln = (lay ? 8 : 5) + p.v * (lay ? 7 : 4);
          y = (p.y + tm * (lay ? 620 : 430) * p.v) % LH; x = (p.x - tm * 74 * p.v) % LW; if (x < 0) x += LW;
          g.moveTo(x * s, y * s); g.lineTo((x - ln * 0.14) * s, (y + ln) * s);
        }
        g.stroke();
      }
      if (!REDUCED) {
        g.strokeStyle = id === 'lightning' ? 'rgba(220, 228, 255, .55)' : 'rgba(80, 115, 170, .55)'; g.lineWidth = Math.max(1, s);
        for (i = 0; i < wxp.length; i += 3) {
          p = wxp[i]; var ph = (tm * 1.6 * p.v + p.z) % 1, sx = (p.x * 1.7) % LW, sy = Y_TOP + ((p.y * 2.3) % (Y_BOT - Y_TOP));
          g.globalAlpha = 1 - ph;
          g.beginPath(); g.ellipse(sx * s, sy * s, (2 + 7 * ph) * s, (1 + 2.5 * ph) * s, 0, 0, Math.PI * 2); g.stroke();
        }
        g.globalAlpha = 1;
      }
    } else if (id === 'snow') {
      /* v1.6.0: round flakes in three sizes, the big near ones falling faster and swaying more */
      for (i = 0; i < wxp.length; i++) {
        p = wxp[i]; var sz = 1.5 + p.z * 3.5;
        y = (p.y + tm * (25 + 40 * p.z) * p.v) % LH; x = (p.x + Math.sin(tm * 1.3 + i) * (4 + 10 * p.z) + LW) % LW;
        g.fillStyle = 'rgba(255, 255, 255, ' + (0.55 + 0.4 * p.z).toFixed(2) + ')';
        g.beginPath(); g.arc(x * s, y * s, sz * s, 0, Math.PI * 2); g.fill();
      }
    } else if (id === 'wind') {
      /* v1.6.0: curling wind lines and tumbling leaves, blowing from behind the favoured side */
      var dirY = weather.wind === 0 ? -1 : 1;
      g.lineCap = 'round';
      for (i = 0; i < wxp.length; i++) {
        p = wxp[i]; y = ((p.y + dirY * tm * 260 * p.v) % LH + LH) % LH;
        if (i % 3 === 2) {   // a leaf
          var la = tm * 6 * p.v + i, lx = p.x + Math.sin(tm * 2 + i) * 14;
          g.save(); g.translate(lx * s, y * s); g.rotate(la);
          g.fillStyle = i % 2 ? '#C98A12' : '#7FAE4A'; g.beginPath(); g.ellipse(0, 0, 5 * s, 2.4 * s, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        } else {
          g.strokeStyle = 'rgba(255, 255, 255, ' + (0.35 + 0.3 * p.z).toFixed(2) + ')'; g.lineWidth = Math.max(1, 2 * s);
          g.beginPath(); g.moveTo(p.x * s, y * s);
          g.quadraticCurveTo((p.x + 8) * s, (y - dirY * 14) * s, p.x * s, (y - dirY * 28) * s);
          g.stroke();
        }
      }
    } else if (id === 'fog') {
      /* v1.6.0: a soft haze over the whole field and slow, round banks of mist drifting across it
         (the old version drew hard grey boxes) */
      var hz = g.createLinearGradient(0, 0, 0, LH * s);
      hz.addColorStop(0, 'rgba(236, 232, 222, .32)'); hz.addColorStop(0.5, 'rgba(236, 232, 222, .14)'); hz.addColorStop(1, 'rgba(236, 232, 222, .32)');
      g.fillStyle = hz; g.fillRect(0, 0, LW * s, LH * s);
      for (i = 0; i < wxp.length; i++) {
        p = wxp[i];
        var R = 70 + p.z * 70;
        x = ((p.x + tm * (6 + 8 * p.v)) % (LW + R * 2)) - R;
        y = 80 + (i / wxp.length) * (LH - 140) + Math.sin(tm * 0.4 + i) * 10;
        var fg = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, R * s);
        fg.addColorStop(0, 'rgba(244, 240, 232, .42)'); fg.addColorStop(0.6, 'rgba(244, 240, 232, .2)'); fg.addColorStop(1, 'rgba(244, 240, 232, 0)');
        g.fillStyle = fg;
        g.save(); g.translate(x * s, y * s); g.scale(1.8, 0.55); g.translate(-x * s, -y * s);
        g.beginPath(); g.arc(x * s, y * s, R * s, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    }
  }

  /* v1.6.0 night: shooters see less far, so the far ends of the field sink into the dark */
  function drawSight(g, s) {
    if (!battle || battle.field !== 'night') return;
    var dark = battle.comboId === 'pitch' ? 0.62 : 0.45, band = LH * 0.3, gr;
    gr = g.createLinearGradient(0, 0, 0, band * s);
    gr.addColorStop(0, 'rgba(8, 10, 28, ' + dark + ')'); gr.addColorStop(1, 'rgba(8, 10, 28, 0)');
    g.fillStyle = gr; g.fillRect(0, 0, LW * s, band * s);
    gr = g.createLinearGradient(0, (LH - band) * s, 0, LH * s);
    gr.addColorStop(0, 'rgba(8, 10, 28, 0)'); gr.addColorStop(1, 'rgba(8, 10, 28, ' + dark + ')');
    g.fillStyle = gr; g.fillRect(0, (LH - band) * s, LW * s, band * s);
  }

  /* v1.11.0 auto quality: on a phone that can't keep up (frames slower than ~30 a second for two
     seconds), the field is drawn at fewer pixels (×2, then ×1.5) and with fewer sparks. The game
     itself runs the same; only the picture gets a little softer. It stays down for this visit. */
  var qCap = 3, perf = { gaps: [], work: [], at: 0, shown: 0 };
  function fieldDpr() { return Math.min(dpr(), qCap); }
  function watchPerf(gap, work) {
    if (gap > 0 && gap < 250) { perf.gaps.push(gap); perf.work.push(work); }
    if (perf.gaps.length > 60) { perf.gaps.shift(); perf.work.shift(); }
    if (battle && battle.t > 3 && perf.gaps.length >= 60 && qCap > 1.5 && dpr() > 1.5) {
      var sorted = perf.gaps.slice().sort(function (a, b) { return a - b; });
      if (sorted[30] > 34) { qCap = qCap > 2 ? 2 : 1.5; perf.gaps.length = 0; perf.work.length = 0; sizeField(); }
    }
    if (ADMIN && performance.now() - perf.shown > 500) { perf.shown = performance.now(); showFps(); }
  }
  function showFps() {
    var el = $('admFps');
    el.hidden = !ADMIN || current !== 'play';
    if (el.hidden || !perf.gaps.length) return;
    var sum = 0, ws = 0;
    for (var i = 0; i < perf.gaps.length; i++) { sum += perf.gaps[i]; ws += perf.work[i]; }
    el.textContent = t('admin.fps', { fps: Math.round(1000 * perf.gaps.length / sum), ms: (ws / perf.work.length).toFixed(1),
      n: battle ? battle.units.length : 0, q: fieldDpr().toFixed(1).replace(/\.0$/, '') });
  }
  function sizeField() {
    var css = field.clientWidth || 390;
    var k = fieldDpr();
    var w = Math.round(css * k), h = Math.round(css * LH / LW * k);
    if (field.width !== w || field.height !== h) { field.width = w; field.height = h; }
  }
  window.addEventListener('resize', function () { if (current === 'play') { sizeField(); draw(); } if (current === 'start') drawMap(0); });

  /* ---------- the field ----------
     Ground and castles are pixel art painted once into offscreen canvases (per size,
     weather, nation and damage step) and then copied each frame. Everything is drawn on
     a 2-unit grid in field units, so it stays crisp at any screen width. */
  var INK = '#2B2118';
  function rect(g, s, x, y, w, h, c) {
    var x0 = Math.round(x * s), y0 = Math.round(y * s);
    g.fillStyle = c;
    g.fillRect(x0, y0, Math.max(1, Math.round((x + w) * s) - x0), Math.max(1, Math.round((y + h) * s) - y0));
  }
  /* a pixel ellipse made of 2-unit rows */
  function blob(g, s, cx, cy, rx, ry, c) {
    for (var yy = -ry; yy < ry; yy += 2) {
      var m = (yy + 1) / ry, hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - m * m)) / 2) * 2;
      if (hw > 0) rect(g, s, cx - hw, cy + yy, hw * 2, 2, c);
    }
  }
  function offscreen(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }

  var GROUND = {
    clear: { g: ['#7DBA55', '#76B24F', '#85C25C', '#6FA848'], d: '#5B963C', road: ['#DDBE84', '#D4B379', '#E6CB94'], rd: '#B8955D', rl: '#F0DBAE', edge: '#A9844F',
      leaf: ['#24401C', '#3F7A2E', '#5A9E3C', '#86C657'], trunk: '#6B4426', flower: true },
    rain: { g: ['#5E9447', '#578B41', '#66A04E', '#517F3C'], d: '#416E31', road: ['#B99A6A', '#B09060', '#C4A676'], rd: '#957650', rl: '#CDB287', edge: '#7F6340',
      leaf: ['#1C3316', '#2F5E24', '#447D30', '#62A043'], trunk: '#553620', puddle: true, flower: true },
    snow: { g: ['#EEF3F7', '#E6EDF3', '#F6F9FB', '#DFE8EF'], d: '#B9CBD9', road: ['#D3C6AE', '#CABBA1', '#DDD2BE'], rd: '#AE9D83', rl: '#EEE7DA', edge: '#9C8A70',
      leaf: ['#1E3620', '#355E3A', '#4C7C4E', '#6F9A6C'], trunk: '#5E4028', snow: true }
  };
  GROUND.wind = GROUND.clear;
  GROUND.fog = GROUND.clear;
  GROUND.lightning = GROUND.rain;

  /* v1.3.0: the field is painted on a one-unit grid to match the HD sprites —
     soft light and dark patches, one-pixel grass blades, a dirt road with
     ruts, shaded pebbles and grass leaning over its edge, round trees with
     four leaf tones lit from the top left. */
  function dot1(g, s, x, y, c) { rect(g, s, x, y, 1, 1, c); }
  /* a one-unit ellipse */
  function oval(g, s, cx, cy, rx, ry, c) {
    for (var yy = -ry; yy < ry; yy++) {
      var m = (yy + 0.5) / ry, hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - m * m)));
      if (hw > 0) rect(g, s, cx - hw, cy + yy, hw * 2, 1, c);
    }
  }
  function roadEdges(y) {
    return [70 + Math.round(Math.sin(y / 23) * 3 + Math.sin(y / 7.3) * 0.8), 320 + Math.round(Math.cos(y / 29) * 3 + Math.sin(y / 9.1) * 0.8)];
  }
  function paintGround(g, s, id) {
    var P = GROUND[id] || GROUND.clear, r = E.rng(29), x, y, i, e;
    rect(g, s, 0, 0, LW, LH, P.g[0]);
    for (i = 0; i < 70; i++) oval(g, s, r() * LW, r() * LH, 14 + r() * 26, 6 + r() * 12, i % 3 ? P.g[2] : P.g[3]);
    for (i = 0; i < 40; i++) oval(g, s, r() * LW, r() * LH, 8 + r() * 14, 4 + r() * 6, P.g[1]);
    for (i = 0; i < 1400; i++) dot1(g, s, Math.floor(r() * LW), Math.floor(r() * LH), r() < 0.5 ? P.g[3] : P.g[2]);
    for (i = 0; i < 320; i++) {   // grass blades: a dark root, a light tip
      x = Math.floor(r() * LW); y = Math.floor(r() * LH);
      dot1(g, s, x, y, P.d); dot1(g, s, x, y - 1, P.d); dot1(g, s, x - 1, y - 2, P.g[2]);
      dot1(g, s, x + 2, y, P.d); dot1(g, s, x + 3, y - 1, P.g[2]);
    }
    /* the road between the two gates */
    for (y = 0; y < LH; y++) {
      e = roadEdges(y);
      rect(g, s, e[0], y, e[1] - e[0], 1, P.road[0]);
      rect(g, s, e[0], y, 3, 1, P.road[1]); rect(g, s, e[1] - 3, y, 3, 1, P.road[1]);
      rect(g, s, e[0] - 1, y, 1, 1, P.edge); rect(g, s, e[1], y, 1, 1, P.edge);
      rect(g, s, e[0] + 3, y, 1, 1, P.rl); rect(g, s, e[1] + 1, y, 1, 1, 'rgba(0, 0, 0, .12)');
      if (y % 3 === 0 && r() < 0.6) { dot1(g, s, e[0] + 1, y, P.g[1]); dot1(g, s, e[0], y + 1, P.g[0]); }   // grass leaning over
      if (y % 3 === 1 && r() < 0.6) { dot1(g, s, e[1] - 2, y, P.g[1]); dot1(g, s, e[1] - 1, y + 1, P.g[0]); }
      [150, 158, 232, 240].forEach(function (rx, k) {   // wheel ruts
        var wx = rx + Math.round(Math.sin(y / 31 + k) * 2);
        if ((y + k * 5) % 9 > 1) dot1(g, s, wx, y, P.road[1]);
        if ((y + k * 5) % 9 > 3) dot1(g, s, wx + 1, y, P.rl);
      });
    }
    for (i = 0; i < 46; i++) { x = 90 + r() * 210; y = r() * LH; oval(g, s, x, y, 8 + r() * 14, 3 + r() * 4, r() < 0.5 ? P.road[2] : P.road[1]); }
    for (i = 0; i < 900; i++) { x = 76 + Math.floor(r() * 238); y = Math.floor(r() * LH); dot1(g, s, x, y, r() < 0.5 ? P.road[1] : P.road[2]); }
    for (i = 0; i < 70; i++) {   // pebbles: lit top, shadow under
      x = 80 + Math.floor(r() * 228); y = Math.floor(r() * LH);
      var pw = 2 + Math.floor(r() * 3);
      rect(g, s, x, y + 1, pw, 1, 'rgba(60, 40, 20, .28)');
      rect(g, s, x, y, pw, 1, P.rd); dot1(g, s, x, y - 1 + (pw > 3 ? 0 : 1), P.rl);
    }
    if (P.puddle) {
      [[130, 180], [250, 250], [160, 320], [236, 140], [200, 214]].forEach(function (p) {
        oval(g, s, p[0], p[1] + 1, 17, 6, P.rd); oval(g, s, p[0], p[1], 16, 5, '#7F95A6'); oval(g, s, p[0] - 3, p[1] - 1, 8, 2, '#B4C6D2'); rect(g, s, p[0] - 8, p[1] - 3, 4, 1, '#E2ECF2');
      });
    }
    if (P.snow) {
      for (i = 0; i < 16; i++) { x = 90 + r() * 210; y = r() * 470; oval(g, s, x, y + 1, 12, 4, '#D3DEE7'); oval(g, s, x, y, 11, 3, '#F3F6F9'); }
      for (i = 0; i < 14; i++) oval(g, s, (r() < 0.5 ? 10 + r() * 50 : 330 + r() * 50), r() * 470, 6, 3, '#9DB98A');
    }
    if (P.flower) {
      var fc = ['#FFFFFF', '#F7D348', '#E8607A', '#B58CFF'];
      for (i = 0; i < 40; i++) {
        x = r() < 0.5 ? 6 + Math.floor(r() * 56) : 330 + Math.floor(r() * 56); y = Math.floor(r() * LH);
        var f = fc[i % fc.length];
        dot1(g, s, x, y + 2, P.d); dot1(g, s, x - 1, y, f); dot1(g, s, x + 1, y, f); dot1(g, s, x, y - 1, f); dot1(g, s, x, y + 1, f); dot1(g, s, x, y, '#F7D348');
      }
    }
    function rock(cx, cy) {
      oval(g, s, cx + 1, cy + 4, 8, 2, 'rgba(0, 0, 0, .18)');
      oval(g, s, cx, cy, 8, 6, '#4E4A44'); oval(g, s, cx, cy, 7, 5, '#8A847A'); oval(g, s, cx - 1, cy - 1, 5, 4, '#A49E92');
      rect(g, s, cx - 4, cy - 3, 3, 1, '#CFCAC0'); rect(g, s, cx + 2, cy + 2, 3, 1, '#6E6960');
    }
    function bush(cx, cy) {
      oval(g, s, cx + 2, cy + 7, 13, 3, 'rgba(0, 0, 0, .18)');
      oval(g, s, cx, cy, 13, 9, P.leaf[0]); oval(g, s, cx, cy, 12, 8, P.leaf[1]);
      oval(g, s, cx - 2, cy - 2, 9, 6, P.leaf[2]); oval(g, s, cx - 5, cy - 4, 4, 3, P.leaf[3]);
      dot1(g, s, cx + 4, cy - 1, P.leaf[3]); dot1(g, s, cx - 1, cy + 3, P.leaf[1]);
      if (P.snow) oval(g, s, cx - 1, cy - 6, 9, 2, '#F4F8FB');
    }
    function tree(cx, cy) {
      oval(g, s, cx + 4, cy + 25, 22, 5, 'rgba(0, 0, 0, .2)');
      rect(g, s, cx - 4, cy + 6, 8, 19, '#2E2016'); rect(g, s, cx - 3, cy + 6, 6, 18, P.trunk); rect(g, s, cx - 3, cy + 6, 2, 18, '#8A5E38');
      rect(g, s, cx - 6, cy + 23, 3, 1, P.trunk); rect(g, s, cx + 3, cy + 23, 3, 1, P.trunk);
      /* canopy: clumps, dark outline, mid body, lit clumps, top-left highlights */
      var cl = [[0, 0, 20, 17], [-11, 4, 11, 10], [11, 5, 11, 10], [-6, -9, 11, 9], [7, -8, 11, 9], [0, 8, 14, 10]];
      cl.forEach(function (q) { oval(g, s, cx + q[0], cy + q[1], q[2] + 1, q[3] + 1, P.leaf[0]); });
      cl.forEach(function (q) { oval(g, s, cx + q[0], cy + q[1], q[2], q[3], P.leaf[1]); });
      cl.forEach(function (q) { oval(g, s, cx + q[0] - 2, cy + q[1] - 2, q[2] - 4, q[3] - 4, P.leaf[2]); });
      [[-8, -10, 5, 3], [-13, 1, 4, 3], [3, -11, 4, 3], [-3, -2, 4, 2]].forEach(function (q) { oval(g, s, cx + q[0], cy + q[1], q[2], q[3], P.leaf[3]); });
      for (var k = 0; k < 10; k++) dot1(g, s, cx - 14 + k * 3, cy + 12 - (k % 3) * 4, P.leaf[0]);
      if (P.snow) { oval(g, s, cx - 2, cy - 13, 15, 4, '#F4F8FB'); oval(g, s, cx + 8, cy - 4, 6, 2, '#F4F8FB'); oval(g, s, cx - 12, cy, 5, 2, '#F4F8FB'); }
    }
    [[30, 140], [358, 186], [24, 262], [364, 300], [36, 356], [16, 40], [372, 54], [18, 424], [374, 438]].forEach(function (p) { tree(p[0], p[1]); });
    [[52, 206], [342, 246], [50, 304], [338, 130], [44, 108], [348, 372]].forEach(function (p) { bush(p[0], p[1]); });
    [[14, 200], [380, 228], [60, 170], [330, 336]].forEach(function (p) { rock(p[0], p[1]); });
  }

  var groundC = null, groundKey = '';
  /* toon battlefields: 1 the gate road, 2 the yellow canyon, 3 a torch-lit night; snow days turn any road white */
  function fieldOf() {
    var f = (stage && stage.field) || 'gate';
    if (f === 'sea') return 'sea';                  // the sea stays the sea, snow or not
    return f === 'snowfield' || weather.id === 'snow' ? 'snow' : f;
  }
  /* v1.36.0: whose story the battle belongs to sets the field's mood (촉 대숲 · 위 군기 · 오 갈대와 노을) */
  function realmOf() { return stage && stage.ev ? stage.ev : 'shu'; }
  function ground(w, h, s) {
    var tim = TOON ? TOON.ground(fieldOf(), LW, LH, realmOf()) : null;
    if (tim && TOON.ready(tim)) {
      var tkey = 'toon|' + w + 'x' + h + '|' + fieldOf() + '|' + realmOf();
      if (tkey !== groundKey) {
        groundC = offscreen(w, h);
        var tg = groundC.getContext('2d');
        tg.imageSmoothingEnabled = true;
        tg.drawImage(tim, 0, 0, w, h);
        groundKey = tkey;
      }
      return groundC;
    }
    var key = w + 'x' + h + '|' + weather.id;
    if (key !== groundKey) { groundC = offscreen(w, h); paintGround(groundC.getContext('2d'), s, weather.id); groundKey = key; }
    return groundC;
  }

  /* the castle: front view, roof up. Brick wall, two corner towers with tiled roofs in the
     nation's colour, a two-storey gate house with red pillars and lanterns. Damage shows in
     three steps (whole, cracked, broken) and a white copy blinks when it is hit. */
  var CASTLE_H = 106;
  var castleC = {};
  function paintCastle(g, s, nat, dmg) {
    var N = U.NATIONS[nat], r = E.rng(nat.length * 7 + 3);
    var stone = '#B3A48B', stoneD = '#968670', stoneL = '#CDC0A6', gold = '#F0C040', red = '#B8322A', redD = '#7E1F18', wood = '#7A4A26', woodD = '#55321A';
    function R(x, y, w, h, c) { rect(g, s, x, y, w, h, c); }
    /* v1.3.0: bricks on a one-unit grid, each with a lit top edge, a shaded
       lower edge and its own tone, so the wall reads like the HD sprites */
    var stoneM = '#A89880', stoneLL = '#E0D5BE', mortar = '#7E705C';
    function wall(x, y, w, h, light) {
      R(x - 2, y - 2, w + 4, h + 4, INK);
      R(x, y, w, h, mortar);
      for (var by = 0; by < h; by += 8) {
        for (var bx = (by / 8) % 2 ? -8 : 0; bx < w; bx += 16) {
          var x0 = Math.max(0, bx + 1), x1 = Math.min(w, bx + 16), bw = x1 - x0, bh = Math.min(7, h - by - 1);
          if (bw <= 0 || bh <= 0) continue;
          var q = r(), base = q < 0.2 ? stoneM : q < 0.85 ? (light ? stoneL : stone) : stoneL;
          R(x + x0, y + by + 1, bw, bh, base);
          R(x + x0, y + by + 1, bw, 1, q < 0.85 && !light ? stoneL : stoneLL);
          R(x + x0, y + by + 1, 1, bh, q < 0.85 && !light ? stoneL : stoneLL);
          R(x + x0, y + by + bh, bw, 1, stoneD);
          if (q > 0.9 && bw > 6) { R(x + x0 + 3, y + by + 3, 2, 1, stoneD); R(x + x0 + 5, y + by + 4, 1, 1, stoneD); }
        }
      }
      R(x, y, w, 2, 'rgba(255, 255, 255, .18)');
      R(x, y + h - 4, w, 4, 'rgba(40, 28, 16, .28)');
    }
    function teeth(x0, x1, y, skip) {
      for (var k = 0, x = x0; x + 8 <= x1; k++, x += 14) {
        if (skip && skip.indexOf(k) >= 0) { R(x, y + 8, 8, 2, INK); continue; }
        R(x - 2, y - 2, 12, 12, INK); R(x, y, 8, 10, stone); R(x, y, 8, 1, stoneLL); R(x, y, 1, 10, stoneL); R(x + 6, y + 1, 2, 9, stoneD); R(x, y + 9, 8, 1, mortar);
      }
    }
    function roof(cx, y, wb, wt, h) {
      R(cx - wt / 2 - 4, y - 4, wt + 8, 4, INK);                         // ridge
      R(cx - wt / 2 - 8, y - 6, 4, 4, gold); R(cx + wt / 2 + 4, y - 6, 4, 4, gold);
      for (var k = 0; k < h; k += 2) {
        var wd = Math.round((wt + (wb - wt) * (k / Math.max(2, h - 2))) / 2) * 2;
        R(cx - wd / 2 - 2, y + k, wd + 4, 2, INK);
        R(cx - wd / 2, y + k, wd, 2, k % 6 === 2 ? N.A : N.a);
        if (k % 6 === 2) R(cx - wd / 2, y + k, wd, 1, N.L);   // lit tile row
        else for (var tl = cx - wd / 2 + (k % 4 ? 2 : 0); tl < cx + wd / 2; tl += 4) R(tl, y + k, 1, 2, 'rgba(20, 14, 10, .22)');
        R(cx - wd / 2, y + k, Math.max(1, Math.round(wd / 6)), 2, 'rgba(255, 255, 255, .16)');
      }
      var we = Math.round(wb / 2) * 2;
      R(cx - we / 2 - 6, y + h, we + 12, 2, INK);                        // eave line
      R(cx - we / 2 - 10, y + h - 4, 6, 4, INK); R(cx + we / 2 + 4, y + h - 4, 6, 4, INK);   // upturned tips
      R(cx - we / 2 - 12, y + h - 6, 4, 2, INK); R(cx + we / 2 + 8, y + h - 6, 4, 2, INK);
      for (var tx = cx - we / 2 + 4; tx < cx + we / 2 - 2; tx += 8) R(tx, y + h - 2, 4, 2, N.L);
    }
    function lantern(x) {
      R(x - 1, 48, 2, 4, INK);
      R(x - 5, 52, 10, 12, INK); R(x - 3, 54, 6, 8, '#D93A2B'); R(x - 1, 56, 2, 4, '#FFD24A'); R(x - 3, 54, 6, 2, '#F06A50');
    }
    R(66, 100, 258, 4, 'rgba(0, 0, 0, .2)');                              // ground shadow
    /* main wall and its battlements */
    wall(78, 46, 234, 54);
    teeth(82, 312, 34, dmg >= 1 ? (dmg >= 2 ? [3, 5, 9, 12, 14] : [3, 12]) : null);
    /* corner towers */
    [83, 307].forEach(function (cx, ti) {
      wall(cx - 21, 30, 42, 70, false);
      R(cx - 3, 52, 6, 14, INK); R(cx - 3, 76, 6, 10, INK);
      roof(cx, 12, 54, 24, 18);
      if (dmg >= 2 && ti === 1) {   // tiles knocked off
        R(cx + 2, 16, 8, 4, INK); R(cx + 4, 18, 4, 2, '#3A2A1E');
        R(cx - 10, 22, 10, 4, INK); R(cx - 8, 24, 6, 2, '#3A2A1E');
        R(cx + 12, 24, 6, 4, INK);
      }
    });
    /* gate house */
    wall(148, 48, 94, 52, true);
    R(152, 26, 86, 24, INK); R(154, 28, 82, 20, '#F1E8D4');               // upper storey
    [156, 172, 214, 230].forEach(function (px) { R(px, 28, 4, 20, red); R(px, 28, 4, 2, '#E0574C'); });
    R(182, 30, 26, 10, redD); for (var lx = 184; lx < 206; lx += 6) R(lx, 32, 2, 6, gold);
    R(154, 42, 82, 2, redD); R(154, 46, 82, 2, INK);
    roof(195, 38, 118, 96, 8);                                             // lower eave
    roof(195, 8, 104, 44, 18);                                             // top roof
    R(181, 52, 28, 10, INK); R(183, 54, 24, 6, gold); R(187, 56, 16, 2, N.a);   // name board
    /* the door */
    R(172, 66, 46, 34, INK); R(176, 64, 38, 2, INK); R(180, 62, 30, 2, INK);
    if (dmg >= 2) {
      R(176, 68, 38, 32, '#24160C'); R(178, 72, 8, 28, wood); R(178, 72, 8, 2, woodD); R(204, 86, 10, 14, wood);
    } else {
      R(176, 68, 38, 32, wood);
      for (var px2 = 182; px2 < 214; px2 += 8) R(px2, 68, 2, 32, woodD);
      R(194, 68, 2, 32, INK);
      R(176, 76, 38, 2, '#3A2A1E'); R(176, 90, 38, 2, '#3A2A1E');
      for (var sx2 = 180; sx2 < 214; sx2 += 8) { R(sx2, 80, 2, 2, gold); R(sx2, 94, 2, 2, gold); }
      R(188, 82, 4, 4, gold); R(198, 82, 4, 4, gold);
    }
    lantern(164); lantern(226);
    /* cracks, then holes, rubble and soot */
    if (dmg >= 1) {
      [[116, 56], [118, 60], [116, 64], [120, 68], [118, 72], [266, 62], [268, 66], [264, 70], [270, 74], [150, 80], [152, 84]].forEach(function (c) { R(c[0], c[1], 2, 4, INK); });
      R(98, 40, 10, 6, 'rgba(43, 33, 24, .35)');
    }
    if (dmg >= 2) {
      R(250, 56, 28, 24, INK); R(252, 58, 24, 20, '#3A2A1E'); R(256, 62, 12, 10, '#24160C');
      R(248, 60, 2, 8, INK); R(278, 64, 2, 10, INK);
      for (var rb = 0; rb < 7; rb++) { var rx = 244 + rb * 6; R(rx, 96 - (rb % 2) * 2, 6, 4 + (rb % 2) * 2, rb % 3 ? '#7E705E' : stoneL); }
      R(120, 48, 20, 12, 'rgba(20, 14, 10, .35)'); R(228, 30, 16, 10, 'rgba(20, 14, 10, .35)');
    }
  }
  /* castle look: mine is my keep level (v1.13.0: one of ten shapes), the enemy's grows with the stage
     (목책 · 돌성 · 성문 · 해자 · 대성 for stages 1-5; looks only, the enemy keep never shoots) */
  /* v1.16.0: the foe keep fits the place on the map — camps and passes stay low, river forts get a moat, Hefei is a great wall */
  var FOE_LOOK = [1, 2, 3, 2, 4, 2, 6, 7, 4, 8, 7, 9];
  function castleLv(side) {
    if (side === 1) return stage ? (stage.look || FOE_LOOK[Math.min(FOE_LOOK.length, stage.n) - 1]) : 1;
    return rec.keep;   // v1.6.0: my wall follows the keep level bought with coins (it used to follow the farm)
  }
  function toonCastle(w, nat, dmg, lv) {
    if (!TOON) return null;
    var im = TOON.castle(lv, nat, dmg);
    if (!TOON.ready(im)) return null;
    var c = offscreen(w, Math.round(CASTLE_H * w / LW));
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.drawImage(im, 0, 0, c.width, c.height);
    c.toon = true;
    return c;
  }
  function castleCanvas(w, s, nat, dmg, white, lv) {
    var key = w + '|' + nat + '|' + dmg + '|' + (white ? 1 : 0);
    var tkey = 't|' + key + '|' + (lv || 1);
    if (castleC[tkey]) return castleC[tkey];
    if (!white && lv) {
      var tc = toonCastle(w, nat, dmg, lv);
      if (tc) { castleC[tkey] = tc; return tc; }
    }
    var c = castleC[key];
    if (c) return c;
    if (white) {
      var base = castleCanvas(w, s, nat, dmg, false, lv);
      if (base.toon) key = tkey;
      c = offscreen(base.width, base.height);
      var wg = c.getContext('2d');
      wg.drawImage(base, 0, 0);
      wg.globalCompositeOperation = 'source-atop';
      wg.fillStyle = 'rgba(255, 255, 255, .85)';
      wg.fillRect(0, 0, c.width, c.height);
    } else {
      c = offscreen(w, Math.round(CASTLE_H * s));
      paintCastle(c.getContext('2d'), s, nat, dmg);
    }
    castleC[key] = c;
    return c;
  }
  function castleNation(side) { return side === 1 ? stage.nation : stage.ev || battle.sides[0].bonus || E.soldierNation(rec.team, 'shu'); }   // v1.18.0: a 세력 사건 castle wears the chosen side
  function castleY(side) { return side === 1 ? 0 : LH - CASTLE_H + 2; }
  function drawCastle(g, s, side, frac) {
    var dmg = frac < 0.33 ? 2 : frac < 0.66 ? 1 : 0;
    var nat = castleNation(side), oy = castleY(side);
    var ox = cShake[side] > 0 && !NOSHAKE ? Math.round((Math.random() - 0.5) * 5 * s) : 0;
    var img = castleCanvas(Math.round(LW * s), s, nat, dmg, cHit[side] > 0, castleLv(side));
    g.drawImage(img, ox, Math.round(oy * s));
    /* flags wave on the wall top, smoke and fire once it is hurt */
    var tm = battle.t, wave = Math.floor(tm * 6 + side) % 2, fc = U.NATIONS[nat].A, fl = U.NATIONS[nat].L;
    if (!img.toon) [122, 268].forEach(function (fx0, i) {
      var py = oy + 12, bx = fx0 + ox / s;
      rect(g, s, bx, py, 2, 26, INK);
      if (dmg >= 2 && i === 1) { rect(g, s, bx + 2, py + 12, 10, 6, fc); return; }
      rect(g, s, bx + 2, py, 16, 10, INK);
      rect(g, s, bx + 2, py + 2, 14, 6, fc);
      rect(g, s, bx + 4, py + 2, 6, 2, fl);
      if (wave) rect(g, s, bx + 16, py + 4, 4, 4, fc); else rect(g, s, bx + 16, py + 2, 4, 4, fc);
    });
    if (side === 1) drawPlaque(g, s, nat, ox, oy);
    if (dmg >= 1) {
      for (var i = 0; i < 4; i++) {
        var sy = oy + 50 - ((tm * 16 + i * 10) % 40);
        g.fillStyle = 'rgba(70, 66, 62, ' + (0.42 - i * 0.08).toFixed(2) + ')';
        g.fillRect(Math.round((258 + i * 3) * s + ox), Math.round(sy * s), Math.round(10 * s), Math.round(10 * s));
      }
    }
    if (dmg >= 2) {
      var f2 = Math.floor(tm * 10) % 2;
      [[258, 52], [112, 40], [300, 10]].forEach(function (p, i) {
        rect(g, s, p[0] + ox / s, oy + p[1] - f2 * 2 - (i % 2) * 2, 8, 8, '#F08A24');
        rect(g, s, p[0] + 2 + ox / s, oy + p[1] + 2, 4, 4, '#FFD24A');
      });
    }
  }

  /* v1.10.0: the enemy castle's name board (현판) — the nation's mark and the castle the story is fought at */
  var NAT_MARK = { wei: '魏', shu: '蜀', wu: '吳' };
  function castleName(st) { return t('castle.' + (st.castle || st.n)); }   // stage data names its castle; the 100-stage campaign adds one per stage
  function drawPlaque(g, s, nat, ox, oy) {
    var name = castleName(stage), n = U.NATIONS[nat] || U.NATIONS.wei;
    var fs = Math.max(10, Math.round(11 * s));
    g.save();
    g.font = '900 ' + fs + 'px system-ui, sans-serif';
    var tw = Math.ceil(g.measureText(name).width), bh = Math.round(18 * s), bw = tw + bh + Math.round(14 * s);
    var cx = Math.round(LW / 2 * s + ox), y0 = Math.round((oy + CASTLE_H - 35) * s), x0 = cx - Math.round(bw / 2);
    g.fillStyle = INK; g.fillRect(x0 - 2, y0 - 2, bw + 4, bh + 4);
    g.fillStyle = '#5A3A1C'; g.fillRect(x0, y0, bw, bh);
    g.fillStyle = n.A; g.fillRect(x0 + 2, y0 + 2, bh - 4, bh - 4);
    g.fillStyle = '#E9B949'; g.fillRect(x0 + bh, y0 + 2, 1, bh - 4);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#FFF3D2';
    g.font = '900 ' + Math.round(bh * 0.62) + 'px serif';
    g.fillText(NAT_MARK[nat] || '', x0 + bh / 2, y0 + bh / 2 + 1);
    g.font = '900 ' + fs + 'px system-ui, sans-serif';
    g.fillStyle = '#FFE08A';
    g.fillText(name, x0 + bh + (bw - bh) / 2, y0 + bh / 2 + 1);
    g.restore();
  }

  function draw() {
    if (!battle) return;
    var w = field.width, h = field.height, s = w / LW;
    var g = fg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    var m = Math.min(1, shake / 0.2);
    var sx = shake > 0 ? Math.round((Math.random() - 0.5) * 10 * m * s) : 0;
    var sy = shake > 0 ? Math.round((Math.random() - 0.5) * 8 * m * s) : 0;
    if (vshake > 0) sy += Math.round(Math.sin((vshakeDur - vshake) * 52) * vshakeAmp * (vshake / vshakeDur) * s);
    g.fillStyle = (GROUND[weather.id] || GROUND.clear).g[0]; g.fillRect(0, 0, w, h);
    g.translate(sx, sy);
    g.drawImage(ground(w, h, s), 0, 0);

    var me = battle.sides[0], foe = battle.sides[1];
    drawCastle(g, s, 1, foe.castle / foe.castleMax);

    var px = Math.max(1, Math.round(s));
    var units = battle.units.slice().sort(function (a, b) { return a.x - b.x || a.lane - b.lane || a.uid - b.uid; });
    var tags = [];
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (u.bornAt == null) u.bornAt = battle.t;
      var kind = 'idle';
      /* v1.6.0: a unit counts as walking for a short while after its last step, so the walk frames no longer
         flicker with the standing frame on screens that draw faster than the engine steps (the 'shaking') */
      var moving = u.walkAt != null && battle.t - u.walkAt < 0.1;
      if (!u.dead) {
        if (u.atkAnim > 0) kind = 'attack';
        else if (moving && u.stun <= 0 && u.kb <= 0) kind = Math.floor(u.walkT * 6) % 2 ? 'walk' : 'walk2';
      }
      var flip = u.side === 1;
      var look = lookFor(u.def.id, u.lv || 1, u.star || 0);
      /* v1.6.0: toon figures use one standing picture and get their motion from smooth curves below
         (walk bob, wind-up and strike, flinch, falling over) instead of swapping a few fixed poses */
      var smooth = !REDUCED && !!TOON;
      var sk = smooth ? 'idle' : kind;
      var fk = hitTone(u);
      var img = fk ? spriteFlash(u.def.id, u.nation, sk, flip, px, look, fk) : sprite(u.def.id, u.nation, sk, flip, px, look);
      if (!img.toon && sk !== kind) { smooth = false; img = fk ? spriteFlash(u.def.id, u.nation, kind, flip, px, look, fk) : sprite(u.def.id, u.nation, kind, flip, px, look); }
      var tall = img.toon ? 28 : 0;   // toon figures stand taller (v1.5.0 TK 0.78): lift the bars and tags with them
      var ux = uxOf(u), uy = yOf(lerpX(u)) + yJit(u.uid);
      /* lunge toward the foe while striking, drop in on arrival */
      var age = battle.t - u.bornAt, lift = 0, lunge = 0;
      if (!REDUCED) {
        if (age < 0.22) { var q = 1 - age / 0.22; lift = Math.round(q * q * 18); }
        if (u.atkAnim > 0 && !u.dead) {
          var aq = Math.max(0, Math.min(1, 1 - u.atkAnim / 0.22));
          /* v1.6.0: pull back a little (wind-up), then drive forward and settle */
          var lv0 = smooth ? (aq < 0.3 ? -3 * aq / 0.3 : aq < 0.6 ? -3 + 13 * (aq - 0.3) / 0.3 : 10 * (1 - (aq - 0.6) / 0.4)) : Math.sin(aq * Math.PI) * 7;
          lunge = lv0 * (u.side === 0 ? -1 : 1);
        }
      }
      /* lean (radians, + = into the foe), bounce and breathing for the smooth figures */
      var rot = 0, bob = 0, sqY = 1;
      if (smooth && !u.dead) {
        if (u.atkAnim > 0) { var aq2 = 1 - u.atkAnim / 0.22; rot = aq2 < 0.3 ? -0.14 * aq2 / 0.3 : aq2 < 0.6 ? -0.14 + 0.42 * (aq2 - 0.3) / 0.3 : 0.28 * (1 - (aq2 - 0.6) / 0.4); }
        else if (moving) { var ph = u.walkT * 10 + u.uid; bob = Math.abs(Math.sin(ph)) * 3.5; rot = Math.sin(ph) * 0.07; sqY = 1 - Math.abs(Math.cos(ph)) * 0.03; }
        else sqY = 1 + 0.025 * Math.sin(battle.t * 3.2 + u.uid);
        if (u.stun > 0) rot += Math.sin(battle.t * 14) * 0.05;
        if (u.hurt > 0) { var hq = u.hurt / 0.12; rot -= 0.16 * hq; }
      }
      var feet = uy + 10 + lunge;   // the 96×68 frame keeps two rows under the boots
      var boss = isBoss(u);
      if (boss) tall += img.toon ? 14 : 10;
      /* 손맛: the commander stands on a red double ring (it breathes unless motion is reduced or the phone is slow) */
      if (boss && !u.dead) {
        var bp = REDUCED || lowFx() ? 0 : Math.sin(battle.t * 5) * 2;
        blob(g, s, ux, uy + 8, Math.round(30 + bp), 11, 'rgba(214, 64, 50, .55)');
        blob(g, s, ux, uy + 8, 24, 9, 'rgba(255, 210, 74, .8)');
      }
      /* ground mark: a coloured ring under each unit tells the sides apart at a glance */
      /* v1.5.0: an ink-edged team disc (green = yours, red = theirs) that still reads when units crowd */
      if (u.def.tier === 'legend' && !u.dead) blob(g, s, ux, uy + 8, 24, 8, 'rgba(255, 210, 74, ' + (0.35 + 0.2 * Math.sin(battle.t * 6 + u.uid)).toFixed(2) + ')');
      if (!u.dead) {
        blob(g, s, ux, uy + 8, 20, 7, 'rgba(43, 33, 24, .85)');
        blob(g, s, ux, uy + 8, 18, 6, u.side === 0 ? '#3FCB6A' : '#F0473A');
      }
      blob(g, s, ux, uy + 8, 12, 4, 'rgba(30, 24, 18, .35)');
      if (look === 4 && !u.dead) {   // 각성: a still golden ring outside the team disc (no blur, no timer: cheap on slow phones)
        rect(g, s, ux - 24, uy + 7, 5, 3, '#FFD24A'); rect(g, s, ux + 19, uy + 7, 5, 3, '#FFD24A');
        rect(g, s, ux - 11, uy + 15, 22, 2, '#FFD24A');
      }
      var dw = img.width, dh = img.height;
      if (u.hurt > 0 && !u.dead && !REDUCED) { dw = Math.round(img.width * 1.1); dh = Math.round(img.height * 0.9); }
      if (boss) { dw = Math.round(dw * BOSS_SCALE); dh = Math.round(dh * BOSS_SCALE); }
      var dx = Math.round(ux * s - dw / 2);
      var dy = Math.round((feet - lift) * s) - dh;
      if (smooth) {
        /* drawn around the feet: tip forward or back, bounce, breathe; topple over when struck down */
        var fd = flip ? -1 : 1, fall = 0, fa = 1;
        if (u.dead) { var dk2 = Math.min(1, u.deadT / 0.7); fall = 1 - (1 - dk2) * (1 - dk2); fa = 1 - Math.max(0, (u.deadT - 0.35) / 0.45); if (fa <= 0) continue; }
        g.save();
        g.imageSmoothingEnabled = true;
        g.globalAlpha = Math.max(0, Math.min(1, fa));
        g.translate(ux * s, (feet - lift - bob + fall * 4) * s);
        g.rotate((rot - fall * 1.45) * fd);
        g.scale(1, sqY);
        g.drawImage(img, -dw / 2, -dh, dw, dh);
        g.restore();
        if (u.dead) continue;
      } else if (u.dead) {   // fall over and fade
        var dk = Math.min(1, u.deadT / 0.8);
        g.globalAlpha = 1 - dk;
        g.drawImage(img, dx, dy + Math.round(dh * 0.5 * dk), dw, Math.max(1, Math.round(dh * (1 - 0.5 * dk))));
        g.globalAlpha = 1;
        continue;
      } else g.drawImage(img, dx, dy, dw, dh);
      /* health bar over the head: green = yours, red = enemy, on a dark track with a thin outline */
      var bw = boss ? 40 : 26, bx = ux - bw / 2, bY = uy - 50 - tall + lunge - lift;
      rect(g, s, bx - 1.5, bY - 1.5, bw + 3, 7, 'rgba(30, 22, 14, .9)');
      rect(g, s, bx, bY, bw, 4, 'rgba(255, 248, 230, .35)');
      rect(g, s, bx, bY, Math.max(1, bw * Math.max(0, u.hp / u.maxHp)), 4, u.side === 0 ? '#35B864' : '#E0372C');
      if (u.stun > 0) {
        var tw = Math.floor(battle.t * 8) % 2;
        rect(g, s, ux - 8 + tw * 4, uy - 66 - tall, 4, 4, '#FFD24A');
        rect(g, s, ux + 5 - tw * 4, uy - 68 - tall, 4, 4, '#FFD24A');
      }
      if (u.burnT > 0) rect(g, s, ux - 4, uy - 10 - (Math.floor(battle.t * 10) % 3) * 3, 3, 3, '#FF8A2A');
      if (u.chainT > 0) {   // v1.7.0 연환계: iron links at the feet
        for (var cl = 0; cl < 3; cl++) { rect(g, s, ux - 13 + cl * 9, uy + 12, 8, 2, '#8A93A3'); rect(g, s, ux - 13 + cl * 9, uy + 16, 8, 2, '#4A5260'); rect(g, s, ux - 13 + cl * 9, uy + 12, 2, 6, '#8A93A3'); }
      }
      if (u.ambT > 0) {   // v1.7.0 거짓퇴각: caught out, an orange mark over the head
        var by = (uy - 76 - tall) * s, bx = ux * s, br = 6.5 * s;
        g.beginPath(); g.arc(bx, by, br + 1.6 * s, 0, Math.PI * 2); g.fillStyle = INK; g.fill();
        g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fillStyle = '#FF9A2E'; g.fill();
        g.fillStyle = '#FFFFFF'; g.fillRect(Math.round(bx - 1.2 * s), Math.round(by - 4 * s), Math.max(2, Math.round(2.4 * s)), Math.round(4.6 * s));
        g.fillRect(Math.round(bx - 1.2 * s), Math.round(by + 1.6 * s), Math.max(2, Math.round(2.4 * s)), Math.max(2, Math.round(2.4 * s)));
      }
      /* v1.5.0: heroes wear a name tag in their side colour; soldiers a small pennant */
      /* v1.6.0: the tag sits under the feet (below the team disc), so it never covers a face or the fight */
      if (u.def.tier !== 'soldier') tags.push([nm(u.def) + (u.star ? ' ' + '★'.repeat(u.star) : ''), ux, uy + 23, u.side]);
    }
    drawTags(g, s, tags);

    drawCastle(g, s, 0, me.castle / me.castleMax);

    /* v1.6.0: projectiles fly in a straight line from the shooter to the target, across lanes,
       turned to point the way they travel, with a fading trail behind */
    for (var j = 0; j < battle.shots.length; j++) {
      var p = battle.shots[j];
      var px0 = p.from ? xAt(p.lane, p.from.uid) : xOf(p.lane), py0 = yOf(p.x0 != null ? p.x0 : p.x) - 34;
      var tlane = p.target && !p.target.dead ? p.target.lane : (p.tl != null ? p.tl : p.lane);
      p.tl = tlane;
      var px1 = p.target && !p.target.dead ? uxOf(p.target) : xOf(tlane), py1 = yOf(p.tx) - 30;
      var cx = lerpX(p), span = p.tx - (p.x0 != null ? p.x0 : p.x);
      var fr = Math.abs(span) < 0.5 ? 1 : Math.max(0, Math.min(1, (cx - (p.x0 != null ? p.x0 : p.x)) / span));
      var qx = px0 + (px1 - px0) * fr, qy = yOf(cx) - 34 + (py1 - (yOf(p.tx) - 34)) * fr;
      var ang = Math.atan2(py1 - py0, px1 - px0);
      if (!isFinite(ang) || (px1 === px0 && py1 === py0)) ang = p.tx < p.x ? -Math.PI / 2 : Math.PI / 2;
      var ca = Math.cos(ang), sa2 = Math.sin(ang);
      g.save();
      g.translate(qx * s, qy * s);
      g.rotate(ang);
      g.lineCap = 'round';
      if (p.kind === 'arrow') {
        /* trail, shaft, steel head and red fletching, drawn pointing along +x */
        var tg = g.createLinearGradient(-44 * s, 0, -8 * s, 0);
        tg.addColorStop(0, 'rgba(255, 255, 255, 0)'); tg.addColorStop(1, 'rgba(255, 255, 255, .75)');
        g.strokeStyle = tg; g.lineWidth = Math.max(1, 3 * s);
        g.beginPath(); g.moveTo(-44 * s, 0); g.lineTo(-8 * s, 0); g.stroke();
        g.strokeStyle = INK; g.lineWidth = Math.max(2, 4.5 * s);
        g.beginPath(); g.moveTo(-12 * s, 0); g.lineTo(9 * s, 0); g.stroke();
        g.strokeStyle = '#A06A3A'; g.lineWidth = Math.max(1, 2.4 * s);
        g.beginPath(); g.moveTo(-11 * s, 0); g.lineTo(8 * s, 0); g.stroke();
        g.fillStyle = INK;
        g.beginPath(); g.moveTo(15 * s, 0); g.lineTo(6 * s, -4.5 * s); g.lineTo(6 * s, 4.5 * s); g.closePath(); g.fill();
        g.fillStyle = '#E6ECF2';
        g.beginPath(); g.moveTo(13 * s, 0); g.lineTo(7 * s, -2.8 * s); g.lineTo(7 * s, 2.8 * s); g.closePath(); g.fill();
        g.fillStyle = '#E8402F';
        g.beginPath(); g.moveTo(-12 * s, 0); g.lineTo(-17 * s, -5 * s); g.lineTo(-8 * s, 0); g.lineTo(-17 * s, 5 * s); g.closePath(); g.fill();
      } else {
        var c1 = p.fire ? '#FF8A2A' : '#8E6CC0', c2 = p.fire ? '#FFD24A' : '#D9C9F2';
        var tg2 = g.createLinearGradient(-46 * s, 0, 0, 0);
        tg2.addColorStop(0, p.fire ? 'rgba(255, 138, 42, 0)' : 'rgba(181, 140, 255, 0)');
        tg2.addColorStop(1, p.fire ? 'rgba(255, 138, 42, .7)' : 'rgba(181, 140, 255, .7)');
        g.strokeStyle = tg2; g.lineWidth = Math.max(2, 12 * s);
        g.beginPath(); g.moveTo(-46 * s, 0); g.lineTo(0, 0); g.stroke();
        g.fillStyle = p.fire ? 'rgba(255, 138, 42, .3)' : 'rgba(181, 140, 255, .3)';
        g.beginPath(); g.arc(0, 0, 15 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 8.5 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = c1; g.beginPath(); g.arc(0, 0, 7 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = c2; g.beginPath(); g.arc(0, 0, 4.2 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(1.5 * s, -1.5 * s, 2 * s, 0, Math.PI * 2); g.fill();
        if (!REDUCED) {   // two little motes circle the orb
          var mo = battle.t * 14;
          g.fillStyle = c2;
          g.fillRect(Math.round((Math.cos(mo) * 11 - 1.5) * s), Math.round((Math.sin(mo) * 11 - 1.5) * s), Math.max(2, Math.round(3 * s)), Math.max(2, Math.round(3 * s)));
          g.fillRect(Math.round((Math.cos(mo + Math.PI) * 11 - 1.5) * s), Math.round((Math.sin(mo + Math.PI) * 11 - 1.5) * s), Math.max(2, Math.round(3 * s)), Math.max(2, Math.round(3 * s)));
        }
      }
      g.restore();
      void ca; void sa2;
    }

    drawWeather(g, s, battle.t);
    drawSight(g, s);
    drawFx(g, s);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (flash > 0 && !NOSHAKE) {   // v1.29.0: no full-screen flash when the phone asks for less motion
      g.fillStyle = 'rgba(255, 236, 170, ' + Math.min(0.6, flash * 1.8).toFixed(2) + ')'; g.fillRect(0, 0, w, h); }
  }

  /* v1.5.0 special cut-in: a slanted band across the middle of the field with the hero's face and the move's name */
  function drawCutin(g, s, f, p) {
    var d = U.BY_ID[f.id];
    if (!d) return;
    var inT = REDUCED ? 1 : Math.min(1, f.t / 0.18), outA = p > 0.75 ? Math.max(0, 1 - (p - 0.75) / 0.25) : 1;
    var mine = f.side === 0, cy = mine ? 300 : 170, bh = 74, off = (1 - inT) * (mine ? -LW : LW);
    g.save();
    g.globalAlpha = outA;
    g.translate(off * s, 0);
    g.beginPath();
    g.moveTo(-10 * s, (cy - bh / 2 + 10) * s); g.lineTo((LW + 10) * s, (cy - bh / 2 - 10) * s);
    g.lineTo((LW + 10) * s, (cy + bh / 2 - 10) * s); g.lineTo(-10 * s, (cy + bh / 2 + 10) * s); g.closePath();
    g.fillStyle = f.boost ? 'rgba(217, 164, 0, .92)' : mine ? 'rgba(84, 52, 160, .9)' : 'rgba(150, 30, 26, .9)';
    g.fill();
    g.lineWidth = Math.max(2, Math.round(3 * s)); g.strokeStyle = INK; g.stroke();
    var im = toonImg(f.id, d.nation === 'any' ? 'shu' : d.nation, mine ? 0 : lookOf(stage.lv || 1));   // the foe's hero wears the foe's level
    var fx0 = mine ? 70 : LW - 70;
    if (im) {
      g.save();
      g.beginPath(); g.rect((fx0 - 52) * s, (cy - bh / 2 - 16) * s, 104 * s, (bh + 26) * s); g.clip();
      var kk = 1.05, iw = TB.w * kk, ih = TB.h * kk;
      g.translate(fx0 * s, 0);
      if (!mine) g.scale(-1, 1);
      g.drawImage(im, -iw / 2 * s, (cy - bh / 2 - 6 - (-12 - TB.y) * kk) * s, iw * s, ih * s);
      g.restore();
    }
    g.textAlign = mine ? 'left' : 'right';
    g.textBaseline = 'middle';
    var tx = mine ? 132 : LW - 132;
    g.font = '800 ' + Math.round(13 * s) + 'px system-ui, sans-serif';
    g.fillStyle = '#FFF1C2';
    g.fillText(nm(d), tx * s, (cy - 22) * s);
    g.font = '900 ' + Math.round(24 * s) + 'px system-ui, sans-serif';
    g.lineJoin = 'round'; g.lineWidth = Math.max(2, Math.round(5 * s)); g.strokeStyle = INK;
    g.strokeText(t('sp.' + f.id), tx * s, (cy + 2) * s);
    g.fillStyle = '#FFFFFF';
    g.fillText(t('sp.' + f.id), tx * s, (cy + 2) * s);
    /* v1.10.0: the hero's one-liner, a little joke under the special's name */
    var qp = t('quip.' + f.id);
    if (qp && qp !== 'quip.' + f.id) {
      g.font = '900 ' + Math.round(14 * s) + 'px system-ui, sans-serif';
      g.lineWidth = Math.max(2, Math.round(4 * s));
      g.strokeText('“' + qp + '”', tx * s, (cy + 25) * s);
      g.fillStyle = '#FFE08A';
      g.fillText('“' + qp + '”', tx * s, (cy + 25) * s);
    }
    g.restore();
    g.textAlign = 'center';
  }
  /* v1.10.0: a stratagem's pun pops up in a speech bubble over its side of the field */
  function drawQuip(g, s, f, p) {
    if (!f.text) return;
    var pop = REDUCED ? 1 : p < 0.12 ? 0.5 + p / 0.12 * 0.62 : p < 0.2 ? 1.12 - (p - 0.12) / 0.08 * 0.12 : 1;
    var a = p > 0.8 ? Math.max(0, 1 - (p - 0.8) / 0.2) : 1, fs = 19;
    g.save();
    g.globalAlpha = a;
    g.translate(f.x * s, (f.y - (REDUCED ? 0 : p * 10)) * s);
    g.scale(pop, pop);
    g.rotate(f.side === 0 ? -0.04 : 0.04);
    g.font = '900 ' + Math.round(fs * s) + 'px system-ui, sans-serif';
    var w = g.measureText(f.text).width / s + 28, h = fs + 18;
    w = Math.min(w, LW - 16);
    var x0 = -w / 2, y0 = -h / 2, r = 14;
    g.beginPath();
    g.moveTo((x0 + r) * s, y0 * s); g.lineTo((x0 + w - r) * s, y0 * s); g.quadraticCurveTo((x0 + w) * s, y0 * s, (x0 + w) * s, (y0 + r) * s);
    g.lineTo((x0 + w) * s, (y0 + h - r) * s); g.quadraticCurveTo((x0 + w) * s, (y0 + h) * s, (x0 + w - r) * s, (y0 + h) * s);
    var tip = f.side === 0 ? 1 : -1;
    if (tip > 0) { g.lineTo(14 * s, (y0 + h) * s); g.lineTo(0, (y0 + h + 12) * s); g.lineTo(-6 * s, (y0 + h) * s); }
    g.lineTo((x0 + r) * s, (y0 + h) * s); g.quadraticCurveTo(x0 * s, (y0 + h) * s, x0 * s, (y0 + h - r) * s);
    g.lineTo(x0 * s, (y0 + r) * s); g.quadraticCurveTo(x0 * s, y0 * s, (x0 + r) * s, y0 * s);
    if (tip < 0) { /* the tail points up toward the enemy castle */ }
    g.closePath();
    g.fillStyle = f.side === 0 ? '#FFFBEA' : '#FFE3DC';
    g.fill();
    g.lineJoin = 'round'; g.lineWidth = Math.max(2, Math.round(3 * s)); g.strokeStyle = INK; g.stroke();
    if (tip < 0) { g.beginPath(); g.moveTo(-6 * s, y0 * s); g.lineTo(0, (y0 - 12) * s); g.lineTo(14 * s, y0 * s); g.fill(); g.stroke(); g.fillRect(-4 * s, y0 * s, 16 * s, 3 * s); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = f.side === 0 ? '#B3261E' : '#2D4A7A';
    g.fillText(f.text, 0, 1 * s, (w - 16) * s);
    g.restore();
  }
  /* name pills over heroes, drawn after every unit so no body covers a name */
  /* v1.6.0: the engine steps 30 times a second; draw between the last two steps */
  function lerpX(o) {
    if (o.px == null || stopT > 0) return o.x;
    var al = Math.max(0, Math.min(1, acc / STEP));
    return o.px + (o.x - o.px) * al;
  }
  function drawTags(g, s, tags) {
    if (!tags.length) return;
    var fs = Math.max(9, Math.round(10 * s));
    g.font = '800 ' + fs + 'px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (var i = 0; i < tags.length; i++) {
      var tg = tags[i], tw = Math.ceil(g.measureText(tg[0]).width) + Math.round(8 * s), th = Math.round(14 * s);
      var x0 = Math.round(tg[1] * s - tw / 2), y0 = Math.round(tg[2] * s - th / 2);
      g.fillStyle = INK; g.fillRect(x0 - 1, y0 - 1, tw + 2, th + 2);
      g.fillStyle = tg[3] === 0 ? '#17793A' : '#C8322A'; g.fillRect(x0, y0, tw, th);
      g.fillStyle = '#FFFFFF'; g.fillText(tg[0], Math.round(tg[1] * s), Math.round(tg[2] * s) + 1);
    }
  }
  function popText(g, s, txt, x, y, size, fill, sc) {
    g.save();
    g.translate(x * s, y * s);
    if (sc !== 1) g.scale(sc, sc);
    g.font = '900 ' + Math.round(size * s) + 'px system-ui, sans-serif';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2, Math.round(size * 0.28 * s));
    g.strokeStyle = INK;
    g.strokeText(txt, 0, 0);
    g.fillStyle = fill;
    g.fillText(txt, 0, 0);
    g.restore();
  }
  /* v1.6.0: one weapon's strike. f.x,f.y = the striker's chest; it points at the target's column (f.tx) */
  function drawAtk(g, s, f, p) {
    var dy = f.up ? -1 : 1, vx = (f.tx - f.x) * 0.6, vy = 34 * dy, L = Math.sqrt(vx * vx + vy * vy) || 1;
    var ux = vx / L, uy = vy / L, nx = -uy, ny = ux, ang = Math.atan2(uy, ux);
    var big = f.tier === 'legend', grow = REDUCED ? 1 : Math.min(1, p * 2.4), fade = p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 1;
    var cx = f.x * s, cy = f.y * s, k = s * (big ? 1.25 : f.tier === 'hero' ? 1.08 : 0.85);
    g.save();
    g.globalAlpha = fade;
    g.lineCap = 'round'; g.lineJoin = 'round';
    function arcStroke(r, a0, a1, w, col) { g.strokeStyle = col; g.lineWidth = Math.max(1, w * k); g.beginPath(); g.arc(cx + ux * 10 * k, cy + uy * 10 * k, r * k, a0, a1, a1 < a0); g.stroke(); }
    function line(x0, y0, x1, y1, w, col) { g.strokeStyle = col; g.lineWidth = Math.max(1, w * k); g.beginPath(); g.moveTo(cx + x0 * k, cy + y0 * k); g.lineTo(cx + x1 * k, cy + y1 * k); g.stroke(); }
    var w = f.w;
    if (w === 'guandao') {   // a wide green-gold crescent with two afterimages
      var sw = Math.PI * 1.2 * grow, a0 = ang - Math.PI * 0.6;
      for (var i = 2; i >= 0; i--) {
        g.globalAlpha = fade * (i ? 0.25 / i : 1);
        var lag = i * 0.22;
        arcStroke(36 + i * 3, a0 - lag, a0 + sw - lag, 13, INK);
        arcStroke(36 + i * 3, a0 - lag, a0 + sw - lag, 9, i ? '#9AF0B0' : '#3FCB6A');
        if (!i) arcStroke(36, a0 + 0.1, a0 + sw, 4, f.col);
      }
    } else if (w === 'snake') {   // a writhing thrust that ends in a forked head
      var len = 58 * grow, steps = 14;
      g.strokeStyle = INK; g.lineWidth = Math.max(2, 8 * k); g.beginPath();
      for (var j = 0; j <= steps; j++) { var q = j / steps, wv = Math.sin(q * 9 - p * 18) * 6 * (1 - q * 0.6); var X = ux * len * q + nx * wv, Y = uy * len * q + ny * wv; if (j) g.lineTo(cx + X * k, cy + Y * k); else g.moveTo(cx + X * k, cy + Y * k); }
      g.stroke();
      g.strokeStyle = f.col; g.lineWidth = Math.max(1, 4 * k); g.stroke();
      var hx = ux * len, hy = uy * len;
      line(hx, hy, hx + ux * 10 + nx * 5, hy + uy * 10 + ny * 5, 4, '#E6ECF2');
      line(hx, hy, hx + ux * 10 - nx * 5, hy + uy * 10 - ny * 5, 4, '#E6ECF2');
    } else if (w === 'spear') {   // straight jabs; the spear heroes strike three times
      for (var m = 0; m < f.multi; m++) {
        var pm = Math.max(0, Math.min(1, (p - m * 0.18) * 3)); if (pm <= 0) continue;
        var off = (m - (f.multi - 1) / 2) * 7, ln = 50 * Math.sin(pm * Math.PI);
        var ox = nx * off, oy = ny * off;
        line(ox, oy, ox + ux * ln, oy + uy * ln, 6, INK);
        line(ox, oy, ox + ux * ln, oy + uy * ln, 3, f.col);
        line(ox + ux * (ln - 2), oy + uy * (ln - 2), ox + ux * (ln + 9), oy + uy * (ln + 9), 5, '#E6ECF2');
      }
    } else if (w === 'halberd') {   // two crossed crescents
      var sw2 = Math.PI * 0.8 * grow;
      arcStroke(30, ang - 1.1, ang - 1.1 + sw2, 9, INK); arcStroke(30, ang - 1.1, ang - 1.1 + sw2, 5, f.col);
      arcStroke(30, ang + 1.1, ang + 1.1 - sw2, 9, INK); arcStroke(30, ang + 1.1, ang + 1.1 - sw2, 5, '#FFB04A');
    } else if (w === 'mace') {   // a ground slam: a ring, cracks and a shower of grit
      var R = 10 + 30 * grow, gx = ux * 34, gy = uy * 34 + 14;
      g.strokeStyle = INK; g.lineWidth = Math.max(2, 6 * k);
      g.beginPath(); g.ellipse(cx + gx * k, cy + gy * k, R * k, R * 0.4 * k, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#FFD24A'; g.lineWidth = Math.max(1, 3 * k); g.stroke();
      for (var c = 0; c < 6; c++) { var ca = c / 6 * Math.PI * 2 + 0.3; line(gx, gy, gx + Math.cos(ca) * R * 0.9, gy + Math.sin(ca) * R * 0.36, 3, INK); }
    } else if (w === 'saber') {   // one heavy cut with a hot orange edge
      var e0 = -26, e1 = 26, sl = grow;
      var ax = ux * 22 + nx * e0, ay = uy * 22 + ny * e0, bx = ux * 30 + nx * (e0 + (e1 - e0) * sl), by = uy * 30 + ny * (e0 + (e1 - e0) * sl);
      line(ax, ay, bx, by, 14, INK); line(ax, ay, bx, by, 9, '#FF8A2A'); line(ax, ay, bx, by, 4, '#FFFFFF');
    } else {   // sword: two quick crossing cuts (four for the twin swords)
      var cuts = f.twin ? 4 : 2;
      for (var n2 = 0; n2 < cuts; n2++) {
        var pn = Math.max(0, Math.min(1, (p - n2 * 0.12) * 3.2)); if (pn <= 0) continue;
        var sg = n2 % 2 ? 1 : -1, d0 = 20 + (n2 >> 1) * 8;
        var sx0 = ux * d0 + nx * 18 * sg, sy0 = uy * d0 + ny * 18 * sg, sx1 = ux * (d0 + 18) - nx * 18 * sg, sy1 = uy * (d0 + 18) - ny * 18 * sg;
        var mx = sx0 + (sx1 - sx0) * pn, my = sy0 + (sy1 - sy0) * pn;
        line(sx0, sy0, mx, my, 6, INK); line(sx0, sy0, mx, my, 3, f.col);
      }
    }
    g.restore();
  }
  /* v1.6.0: bow and fan flashes, shield blocks, cannon shells and fireballs, keep arrows, special light rays */
  function drawFx2(g, s, f, p, a) {
    g.save();
    g.lineCap = 'round';
    if (f.k === 'twang') {   // the string snaps toward the target, or the fan gives off a swirl
      var dy = f.up ? -1 : 1, ang = Math.atan2(26 * dy, (f.tx - f.x) * 0.5);
      g.translate(f.x * s, f.y * s); g.rotate(ang); g.globalAlpha = a;
      if (f.strat) {
        g.strokeStyle = f.fire ? '#FF8A2A' : '#B58CFF'; g.lineWidth = Math.max(2, 3 * s);
        g.beginPath(); g.arc(8 * s, 0, (8 + 10 * p) * s, p * 6, p * 6 + Math.PI * 1.4); g.stroke();
      } else {
        g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(1, 2 * s);
        g.beginPath(); g.arc(-4 * s, 0, 12 * s, -1.1, 1.1); g.stroke();
        g.strokeStyle = 'rgba(255, 255, 255, .7)';
        g.beginPath(); g.moveTo(8 * s, 0); g.lineTo((8 + 16 * (1 - p)) * s, 0); g.stroke();
      }
    } else if (f.k === 'shield') {   // a blue shield pops up in front and rings
      var sc = REDUCED ? 1 : p < 0.3 ? 0.6 + p / 0.3 * 0.5 : 1.1 - (p - 0.3) * 0.3;
      g.globalAlpha = p > 0.6 ? Math.max(0, 1 - (p - 0.6) / 0.4) : 1;
      g.translate(f.x * s, f.y * s); g.scale(sc * s, sc * s);
      g.beginPath(); g.moveTo(-13, -11); g.lineTo(13, -11); g.lineTo(13, 2); g.quadraticCurveTo(13, 12, 0, 17); g.quadraticCurveTo(-13, 12, -13, 2); g.closePath();
      g.fillStyle = '#5E9BE0'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
      g.fillStyle = '#BFE0FF'; g.fillRect(-9, -8, 18, 4);
      g.strokeStyle = 'rgba(255, 255, 255, ' + (0.9 * (1 - p)).toFixed(2) + ')'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 2, 20 + 14 * p, 0, Math.PI * 2); g.stroke();
    } else if (f.k === 'dome') {   // a guard special's shield over one unit
      g.globalAlpha = Math.min(1, a * 1.4) * 0.9;
      g.strokeStyle = '#8FC6FF'; g.lineWidth = Math.max(2, 3 * s);
      g.fillStyle = 'rgba(120, 180, 255, ' + (0.22 * a).toFixed(2) + ')';
      var rr = (18 + 6 * Math.min(1, p * 3)) * s;
      g.beginPath(); g.ellipse(f.x * s, f.y * s, rr, rr * 1.15, 0, Math.PI, 0); g.lineTo(f.x * s + rr, (f.y + 22) * s); g.lineTo(f.x * s - rr, (f.y + 22) * s); g.closePath(); g.fill(); g.stroke();
    } else if (f.k === 'karrow' || f.k === 'shell') {   // something flying from a castle to a target
      var q = Math.min(1, p), x = f.x + (f.tx - f.x) * q, y = f.y + (f.ty - f.y) * q;
      if (f.k === 'shell') {
        var arc = Math.min(130 + Math.min(80, Math.abs(f.ty - f.y) * 0.3), Math.max(60, Math.min(f.y, f.ty) - 16)), lift = Math.sin(q * Math.PI);
        y -= lift * arc;
        /* v1.11.0: a ground shadow under the shell, a long dark smoke tail, and a big iron ball (radius 13) with a burning fuse */
        g.fillStyle = 'rgba(43, 33, 24, ' + (0.38 - lift * 0.2).toFixed(2) + ')';
        var gy = f.y + (f.ty - f.y) * q, sr = 13 - lift * 5;
        g.beginPath(); g.ellipse(x * s, (gy + 14) * s, sr * 1.4 * s, sr * 0.55 * s, 0, 0, Math.PI * 2); g.fill();
        for (var tr = 9; tr >= 1; tr--) {
          var q2 = Math.max(0, q - tr * 0.045), x2 = f.x + (f.tx - f.x) * q2, y2 = f.y + (f.ty - f.y) * q2 - Math.sin(q2 * Math.PI) * arc;
          g.fillStyle = 'rgba(96, 88, 80, ' + (0.62 - tr * 0.055).toFixed(2) + ')'; g.beginPath(); g.arc(x2 * s, y2 * s, (6 + tr * 1.5) * s, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = 'rgba(255, 170, 60, .5)'; g.beginPath(); g.arc(x * s, y * s, 22 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = INK; g.beginPath(); g.arc(x * s, y * s, 13 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#4A4F57'; g.beginPath(); g.arc(x * s, y * s, 10.5 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#9AA1AC'; g.beginPath(); g.arc((x - 3.5) * s, (y - 3.5) * s, 3.5 * s, 0, Math.PI * 2); g.fill();
        g.strokeStyle = INK; g.lineWidth = Math.max(2, 2.5 * s); g.beginPath(); g.moveTo((x + 6) * s, (y - 9) * s); g.lineTo((x + 11) * s, (y - 16) * s); g.stroke();
        g.fillStyle = (f.t * 20 | 0) % 2 ? '#FFD24A' : '#FF7A2A'; g.beginPath(); g.arc((x + 11.5) * s, (y - 16.5) * s, 4.5 * s, 0, Math.PI * 2); g.fill();
      } else {
        var an = Math.atan2(f.ty - f.y, f.tx - f.x);
        g.translate(x * s, y * s); g.rotate(an);
        g.strokeStyle = 'rgba(255, 255, 255, .7)'; g.lineWidth = Math.max(1, 2 * s); g.beginPath(); g.moveTo(-30 * s, 0); g.lineTo(-6 * s, 0); g.stroke();
        g.strokeStyle = INK; g.lineWidth = Math.max(2, 4 * s); g.beginPath(); g.moveTo(-10 * s, 0); g.lineTo(8 * s, 0); g.stroke();
        g.fillStyle = '#E6ECF2'; g.beginPath(); g.moveTo(13 * s, 0); g.lineTo(6 * s, -3.5 * s); g.lineTo(6 * s, 3.5 * s); g.closePath(); g.fill();
      }
    } else if (f.k === 'fireball') {   // white core, orange body, red rim; grows and fades
      var R = f.r * (REDUCED ? 1 : 0.4 + 0.8 * Math.min(1, p * 2.2));
      var gr = g.createRadialGradient(f.x * s, f.y * s, 0, f.x * s, f.y * s, R * s);
      gr.addColorStop(0, 'rgba(255, 255, 235, ' + a.toFixed(2) + ')');
      gr.addColorStop(0.35, 'rgba(255, 196, 70, ' + (0.95 * a).toFixed(2) + ')');
      gr.addColorStop(0.75, 'rgba(240, 90, 30, ' + (0.8 * a).toFixed(2) + ')');
      gr.addColorStop(1, 'rgba(180, 40, 20, 0)');
      g.fillStyle = gr; g.beginPath(); g.arc(f.x * s, f.y * s, R * s, 0, Math.PI * 2); g.fill();
    } else if (f.k === 'smoke') {   // three soft grey puffs that rise and spread
      for (var i = 0; i < 3; i++) {
        var px = f.x + (i - 1) * f.r * 0.6, py = f.y - p * 20 - (i === 1 ? 6 : 0), pr = f.r * (0.5 + 0.7 * p);
        var sg = g.createRadialGradient(px * s, py * s, 0, px * s, py * s, pr * s);
        sg.addColorStop(0, 'rgba(90, 84, 78, ' + (0.45 * a).toFixed(2) + ')'); sg.addColorStop(1, 'rgba(90, 84, 78, 0)');
        g.fillStyle = sg; g.beginPath(); g.arc(px * s, py * s, pr * s, 0, Math.PI * 2); g.fill();
      }
    } else if (f.k === 'rays') {   // a fan of light rays turning slowly behind the castle
      g.translate(f.x * s, f.y * s); g.rotate(p * 0.6);
      g.globalAlpha = (p < 0.15 ? p / 0.15 : 1) * a * 0.55;
      g.fillStyle = 'rgba(' + f.col + ', 1)';
      var len = (140 + 160 * p) * s;
      for (var r = 0; r < 12; r++) { var aa = r / 12 * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(aa - 0.09) * len, Math.sin(aa - 0.09) * len); g.lineTo(Math.cos(aa + 0.09) * len, Math.sin(aa + 0.09) * len); g.closePath(); g.fill(); }
    }
    g.restore();
  }
  function drawFx(g, s) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (var k = 0; k < fx.length; k++) {
      var f = fx[k], p = f.t / f.life, a = 1 - p;
      if (f.wait > 0) continue;
      g.globalAlpha = Math.max(0, a);
      if (f.k === 'num' || f.k === 'heal' || f.k === 'cnum' || f.k === 'miss' || f.k === 'amb' || f.k === 'loot') {
        /* pop big, settle, rise, then fade */
        g.globalAlpha = p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1;
        var popT = Math.min(1, f.t / 0.12), sc = REDUCED ? 1 : 1 + (f.big ? 0.9 : 0.55) * (1 - popT);
        var rise = (1 - (1 - p) * (1 - p)) * (f.k === 'cnum' ? 22 : 30);
        var txt = f.k === 'loot' ? t('loot', { n: f.n }) : f.k === 'amb' ? t('ambush') : f.k === 'miss' ? t(f.amb || 'miss') : (f.k === 'heal' ? '+' : '-') + f.n;
        var size = f.k === 'cnum' ? (f.big ? 26 : 20) : f.big ? 24 : f.ctr ? 21 : 18;
        /* a class-advantage blow (spear > horse > bow > spear) shows big and gold, or hot red on yours */
        var col = f.burn ? '#FF9A3A' : f.k === 'loot' ? '#C8F26A' : f.k === 'heal' ? '#9AF0B0' : f.k === 'amb' || f.amb === 'rock' ? '#FFB13A' : f.amb === 'boltHit' ? '#FFE27A' : f.k === 'miss' ? '#D9E2EA' : f.k === 'cnum' ? '#FFD24A'
          : f.side === 0 ? (f.ctr ? '#FF5A3A' : '#FF9E8E') : f.big || f.ctr ? '#FFD24A' : '#FFFFFF';
        popText(g, s, txt, f.x, f.y - rise, size, col, sc);
      } else if (f.k === 'bolt') {
        /* a two-tone zigzag: a wide pale glow, then the white-hot core, flickering out */
        g.globalAlpha = REDUCED ? (p < 0.6 ? 1 : 0) : (p < 0.15 || (p > 0.3 && p < 0.45) ? 1 : Math.max(0, 0.8 - p));
        g.lineJoin = 'round'; g.lineCap = 'round';
        for (var bw = 0; bw < 2; bw++) {
          g.beginPath();
          for (var bq = 0; bq < f.pts.length; bq++) { var pp = f.pts[bq]; if (bq) g.lineTo(pp[0] * s, pp[1] * s); else g.moveTo(pp[0] * s, pp[1] * s); }
          g.strokeStyle = bw ? '#FFFFFF' : 'rgba(255, 230, 120, .75)';
          g.lineWidth = Math.max(1, (bw ? 3 : 9) * s);
          g.stroke();
        }
        g.globalAlpha = 1;
      } else if (f.k === 'ctr') {
        g.globalAlpha = p > 0.7 ? Math.max(0, 1 - (p - 0.7) / 0.3) : 1;
        popText(g, s, t('ctrCue'), f.x, f.y - (REDUCED ? 0 : p * 10), 17, '#FFD24A', 1);
        g.globalAlpha = 1;
      } else if (f.k === 'streak') {
        g.globalAlpha = p > 0.7 ? Math.max(0, 1 - (p - 0.7) / 0.3) : 1;
        var sc2 = REDUCED ? 1 : 1 + 0.8 * (1 - Math.min(1, f.t / 0.15));
        popText(g, s, t('streak', { n: f.n }), f.x, f.y - p * 14, f.n >= 4 ? 22 : 19, f.n >= 4 ? '#FF8A3A' : '#FFD24A', sc2);
      } else if (f.k === 'slash') {
        /* v1.29.0: a crescent swipe, thick in the middle, thin at both tips; it sweeps through then fades */
        var sw = REDUCED ? 1 : Math.min(1, p / 0.45), sa = p > 0.5 ? Math.max(0, 1 - (p - 0.5) / 0.5) : 1, SR = (f.big ? 42 : 32) * s;   // v1.34.0: a quarter bigger
        g.save(); g.translate(f.x * s, f.y * s); g.rotate(f.tilt + (f.dir > 0 ? 0 : Math.PI)); g.scale(1, 0.55);
        var a0 = -2.2, a1 = a0 + 2.6 * sw;
        g.globalAlpha = sa;
        g.beginPath(); g.arc(0, 0, SR, a0, a1); g.arc(0, -SR * 0.18, SR * 0.86, a1, a0, true); g.closePath();
        g.fillStyle = '#FFFFFF'; g.fill();
        g.lineWidth = Math.max(1.5, 2 * s); g.strokeStyle = f.big ? '#FFD24A' : 'rgba(255, 241, 194, 0.9)'; g.stroke();
        g.restore(); g.globalAlpha = 1;
      } else if (f.k === 'kring') {
        var kr = (12 + 42 * Math.min(1, p * 1.6)) * s;   // v1.34.0: wider
        g.globalAlpha = Math.max(0, 1 - p); g.lineWidth = Math.max(2, 4 * s * (1 - p)); g.strokeStyle = '#FFE38A';
        g.beginPath(); g.ellipse(f.x * s, f.y * s, kr, kr * 0.6, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      } else if (f.k === 'impact') {
        /* a comic 'pow': eight spikes, ink outline, white-hot middle; it pops out then shrinks away */
        var grow = REDUCED ? 1 : p < 0.3 ? 0.6 + p / 0.3 * 0.5 : 1.1 - (p - 0.3) * 0.5;
        var R = (f.big ? 31 : 21) * grow, rI = R * 0.48, sp2 = 8;   // v1.34.0: a third bigger
        g.globalAlpha = p > 0.6 ? Math.max(0, 1 - (p - 0.6) / 0.4) : 1;
        g.beginPath();
        for (var q2 = 0; q2 < sp2 * 2; q2++) {
          var ang = (q2 / (sp2 * 2) + f.rot / sp2) * Math.PI * 2, rr = q2 % 2 ? rI : R * (q2 % 4 ? 0.82 : 1);
          var px2 = (f.x + Math.cos(ang) * rr) * s, py2 = (f.y + Math.sin(ang) * rr * 0.85) * s;
          if (q2) g.lineTo(px2, py2); else g.moveTo(px2, py2);
        }
        g.closePath();
        g.fillStyle = f.side === 0 ? '#FF7A5A' : '#FFD24A';
        g.fill();
        g.lineJoin = 'round';
        g.lineWidth = Math.max(2, Math.round(2.5 * s));
        g.strokeStyle = INK;
        g.stroke();
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.ellipse(f.x * s, f.y * s, rI * 0.8 * s, rI * 0.7 * s, 0, 0, Math.PI * 2); g.fill();
      } else if (f.k === 'cutin') {
        drawCutin(g, s, f, p);
      } else if (f.k === 'quip') {
        drawQuip(g, s, f, p);
      } else if (f.k === 'flag') {
        /* v1.7.0 계략 깃발: a war banner rises from the castle and flaps, the stratagem's first letter on it */
        var up = f.side === 0 ? -1 : 1, rise = REDUCED ? 1 : Math.min(1, p / 0.25);
        var poleH = 70 * rise, px0 = f.x - 60, fy = f.y + up * 18, top = fy + up * poleH;
        g.globalAlpha = p > 0.75 ? Math.max(0, 1 - (p - 0.75) / 0.25) : 1;
        rect(g, s, px0 - 2, Math.min(fy, top), 4, poleH, INK);
        rect(g, s, px0 - 1, Math.min(fy, top), 2, poleH, '#8A5A33');
        var wav = REDUCED ? 0 : Math.sin(f.t * 14) * 3, cw = 64, ch = 40, cy = up < 0 ? top : top - ch;
        g.beginPath();
        g.moveTo((px0 + 2) * s, cy * s);
        g.quadraticCurveTo((px0 + cw / 2) * s, (cy + wav) * s, (px0 + cw) * s, (cy + wav * 0.5) * s);
        g.lineTo((px0 + cw - 8) * s, (cy + ch / 2) * s);
        g.lineTo((px0 + cw) * s, (cy + ch - wav * 0.5) * s);
        g.quadraticCurveTo((px0 + cw / 2) * s, (cy + ch - wav) * s, (px0 + 2) * s, (cy + ch) * s);
        g.closePath();
        g.fillStyle = f.side === 0 ? '#C0392B' : '#26497F'; g.fill();
        g.lineWidth = Math.max(2, Math.round(2 * s)); g.strokeStyle = INK; g.stroke();
        popText(g, s, schemeName(f.id).charAt(0), px0 + cw / 2 - 2, cy + ch / 2 + 1, 24, '#FFE7A8', 1);
        g.globalAlpha = 1;
      } else if (f.k === 'links') {
        /* v1.7.0 연환계: two iron links snap shut around a chained foe's feet */
        var shut = REDUCED ? 1 : Math.min(1, p / 0.3), gap = 10 * (1 - shut);
        g.globalAlpha = p > 0.7 ? Math.max(0, 1 - (p - 0.7) / 0.3) : 1;
        g.lineWidth = Math.max(2, Math.round(3 * s));
        [[-7 - gap, '#4A5260'], [7 + gap, '#8A93A3']].forEach(function (lk) {
          g.beginPath(); g.ellipse((f.x + lk[0]) * s, f.y * s, 9 * s, 5 * s, 0, 0, Math.PI * 2);
          g.strokeStyle = INK; g.lineWidth = Math.max(3, Math.round(5 * s)); g.stroke();
          g.strokeStyle = lk[1]; g.lineWidth = Math.max(2, Math.round(3 * s)); g.stroke();
        });
        g.globalAlpha = 1;
      } else if (f.k === 'star') {
        var L = (f.big ? 16 : 10) * (1 - p * 0.4), th = f.big ? 4 : 2;
        rect(g, s, f.x - L, f.y - th / 2, L * 2, th, '#FFFFFF');
        rect(g, s, f.x - th / 2, f.y - L, th, L * 2, '#FFFFFF');
        var dd = L * 0.5;
        rect(g, s, f.x - dd, f.y - dd, 2, 2, '#FFF1C2'); rect(g, s, f.x + dd - 2, f.y - dd, 2, 2, '#FFF1C2');
        rect(g, s, f.x - dd, f.y + dd - 2, 2, 2, '#FFF1C2'); rect(g, s, f.x + dd - 2, f.y + dd - 2, 2, 2, '#FFF1C2');
        rect(g, s, f.x - th, f.y - th, th * 2, th * 2, '#FFD24A');
      } else if (f.k === 'ring' || f.k === 'boom' || f.k === 'wave' || f.k === 'dust') {
        var rx, ry;
        if (f.k === 'ring') { ry = f.r * (0.5 + 0.5 * p); rx = Math.max(ry, 70); g.strokeStyle = f.fire ? '#FF8A2A' : '#FFD24A'; }
        else if (f.k === 'boom') { rx = ry = 8 + 30 * p; g.strokeStyle = '#FF8A2A'; }
        else if (f.k === 'wave') { rx = 60 + 220 * p; ry = 20 + 90 * p; g.strokeStyle = '#FFF1C2'; }
        else { rx = 8 + 20 * p; ry = 3 + 6 * p; g.strokeStyle = '#EFE3C6'; }
        g.lineWidth = Math.max(2, Math.round((f.k === 'wave' ? 5 : f.k === 'dust' ? 2 : 3) * s));
        g.beginPath();
        g.ellipse(f.x * s, f.y * s, rx * s, ry * s, 0, 0, Math.PI * 2);
        g.stroke();
        if (f.k === 'ring' && f.fire) { g.globalAlpha = 0.25 * a; g.fillStyle = '#FF8A2A'; g.fill(); }
        if (f.k === 'boom' && f.t < 0.15) { g.globalAlpha = 1; rect(g, s, f.x - 8, f.y - 8, 16, 16, '#FFE08A'); rect(g, s, f.x - 4, f.y - 4, 8, 8, '#FFFFFF'); }
      } else if (f.k === 'pillar') {
        var pw = 22 * (1 - p * 0.7);
        g.fillStyle = 'rgba(' + f.col + ', ' + (0.5 * a).toFixed(2) + ')';
        g.fillRect(Math.round((f.x - pw / 2) * s), Math.round((f.y - 90) * s), Math.round(pw * s), Math.round(90 * s));
        g.fillStyle = 'rgba(255, 255, 255, ' + (0.7 * a).toFixed(2) + ')';
        g.fillRect(Math.round((f.x - pw / 6) * s), Math.round((f.y - 90) * s), Math.max(1, Math.round(pw / 3 * s)), Math.round(90 * s));
      } else if (f.k === 'atk') {
        drawAtk(g, s, f, p);
      } else if (SPFX[f.k]) {
        drawFx3(g, s, f, p, a);
      } else if (f.k === 'twang' || f.k === 'shield' || f.k === 'dome' || f.k === 'karrow' || f.k === 'shell' || f.k === 'fireball' || f.k === 'rays' || f.k === 'smoke') {
        drawFx2(g, s, f, p, a);
      } else if (f.k === 'slash') {
        var sa = f.up ? Math.PI * 1.05 : Math.PI * 0.05, sweep = Math.PI * 0.9 * Math.min(1, p * 1.8);
        g.lineCap = 'round';
        g.strokeStyle = '#FFFFFF';
        /* v1.5.0: a wide ink-edged crescent instead of a thin line */
        g.strokeStyle = INK;
        g.lineWidth = Math.max(5, Math.round(10 * s * (1 - p * 0.5)));
        g.beginPath(); g.arc(f.x * s, f.y * s, 30 * s, sa, sa + sweep); g.stroke();
        g.strokeStyle = '#FFFFFF';
        g.lineWidth = Math.max(3, Math.round(7 * s * (1 - p * 0.5)));
        g.beginPath(); g.arc(f.x * s, f.y * s, 30 * s, sa, sa + sweep); g.stroke();
        g.strokeStyle = '#FFD24A';
        g.lineWidth = Math.max(2, Math.round(3 * s));
        g.beginPath(); g.arc(f.x * s, f.y * s, 23 * s, sa + 0.15, sa + sweep); g.stroke();
        g.strokeStyle = 'rgba(255, 255, 255, .6)';
        g.lineWidth = Math.max(1, Math.round(1.5 * s));
        g.beginPath(); g.arc(f.x * s, f.y * s, 36 * s, sa + 0.3, sa + sweep * 0.9); g.stroke();
        g.lineCap = 'butt';
      } else if (f.k === 'spark') {
        var ga = g.globalAlpha; g.globalAlpha = ga * 0.45; g.fillStyle = f.col;   // v1.34.0: a soft glow round each spark, and the spark a size up
        g.beginPath(); g.arc((f.x + 2.5) * s, (f.y + 2.5) * s, 7 * s, 0, Math.PI * 2); g.fill(); g.globalAlpha = ga;
        rect(g, s, f.x - 1, f.y - 1, 7, 7, INK);
        rect(g, s, f.x, f.y, 5, 5, f.col);
        rect(g, s, f.x + 1, f.y + 1, 2, 2, '#FFFFFF');   // v1.5.0: bigger, ink-edged
      } else if (f.k === 'debris') {
        rect(g, s, f.x - 1, f.y - 1, f.sz + 2, f.sz + 2, INK);
        rect(g, s, f.x, f.y, f.sz, f.sz, f.col);
        rect(g, s, f.x, f.y, f.sz, 1, 'rgba(255, 255, 255, .35)');
      } else if (f.k === 'puff') {
        var pr = 6 + p * 26;
        rect(g, s, f.x - pr, f.y - 4, 8, 8, '#EFE3C6');
        rect(g, s, f.x + pr - 8, f.y - 8, 8, 8, '#EFE3C6');
        rect(g, s, f.x - 4, f.y - 10 - pr, 8, 8, '#EFE3C6');
      } else if (f.k === 'soul') {
        var gy = f.y - p * 34, gx = f.x + Math.sin(p * 9) * 4;
        g.globalAlpha = 0.85 * a;
        rect(g, s, gx - 5, gy - 6, 10, 10, '#FFFFFF'); rect(g, s, gx - 3, gy - 8, 6, 2, '#FFFFFF');
        rect(g, s, gx - 5, gy + 4, 2, 2, '#FFFFFF'); rect(g, s, gx + 3, gy + 4, 2, 2, '#FFFFFF');
        rect(g, s, gx - 3, gy - 3, 2, 2, INK); rect(g, s, gx + 1, gy - 3, 2, 2, INK);
      }
      g.globalAlpha = 1;
    }
  }

  function fmtClock(sec) {
    var r = Math.max(0, Math.ceil(sec));
    return Math.floor(r / 60) + ':' + ('0' + (r % 60)).slice(-2);
  }

  function updateUi(force) {
    if (!battle) return;
    var me = battle.sides[0], foe = battle.sides[1];
    var ep = Math.ceil(foe.castle / foe.castleMax * 100), mp = Math.ceil(me.castle / me.castleMax * 100);
    var clock = fmtClock(battle.roundS - battle.t);
    var food = Math.floor(me.food);
    var onF = battle.onField(0), capF = battle.fieldCap(), full = onF >= capF;
    var key = [ep, mp, clock, food, me.farm, Math.floor(me.cannon * 50), onF].join('|');
    if (!force && key === lastUi.top) { /* buttons below still need their cooldown bars */ }
    else {
      lastUi.top = key;
      $('enemyHp').textContent = t('enemyHp', { nation: lbl(U.NATIONS[stage.nation]), name: castleName(stage), n: Math.ceil(foe.castle).toLocaleString() });
      $('myHp').textContent = t('myHp', { lv: rec.keep, n: Math.ceil(me.castle).toLocaleString() });
      $('enemyFill').style.width = ep + '%';
      /* v1.27.0 the commander's own health bar while it stands */
      var bu = null; if (battle.bossUid) for (var bi = 0; bi < battle.units.length; bi++) if (battle.units[bi].uid === battle.bossUid) { bu = battle.units[bi]; break; }
      var bb = $('bossBar'), bShow = !!(bu && !bu.dead);
      if (bb.hidden === bShow) bb.hidden = !bShow;
      if (bShow) { $('bossName').textContent = t('bossBar', { name: nm(bu.def) }); $('bossFill').style.width = Math.max(0, Math.round(bu.hp / bu.maxHp * 100)) + '%'; }
      $('myFill').style.width = mp + '%';
      $('foodFill').style.width = Math.round(me.food / E.foodCap(me.farm) * 100) + '%';
      $('clock').textContent = clock;
      $('foodLine').textContent = t('food', { n: food, max: E.foodCap(me.farm) });
      /* v1.6.0: how many of mine are out against the cap of 10 */
      var fc = $('outLine'); fc.textContent = t('fieldN', { n: onF, max: capF }); fc.classList.toggle('is-full', full);
      var fb = $('farmBtn');
      /* v1.9.0 tiles: the ring around each icon fills (food toward the farm price, the cannon charge,
         the special charge, the stratagem wait); names and prices stay short, the rest is in the bubble */
      if (me.farm >= E.FARM_MAX) {
        $('farmLabel').textContent = t('farmTile', { a: me.farm }); $('farmCost').textContent = t('farmTileMax'); fb.classList.add('is-off');
        $('farmRing').style.setProperty('--p', '100');
        fb.setAttribute('aria-label', t('farmMax', { a: me.farm }));
      } else {
        var fcost = E.farmCost(me.farm);
        $('farmLabel').textContent = t('farmTile', { a: me.farm });
        $('farmCost').textContent = String(fcost);
        $('farmRing').style.setProperty('--p', String(Math.min(100, Math.round(me.food / fcost * 100))));
        fb.classList.toggle('is-off', me.food < fcost);
        fb.classList.toggle('is-ready', me.food >= fcost);
        fb.setAttribute('aria-label', t('farm', { a: me.farm, b: me.farm + 1 }) + ', ' + t('farmCost', { n: fcost }) + ', ' + t('farmDesc2', { a: E.foodCap(me.farm), b: E.foodCap(me.farm + 1) }));
      }
      $('cannonRing').style.setProperty('--p', String(Math.round(me.cannon * 100)));
      $('cannonBtn').classList.toggle('is-ready', me.cannon >= 1);
      $('cannonBtn').classList.toggle('is-off', me.cannon < 1);
      $('cannonBtn').setAttribute('aria-label', t('cannon') + ', ' + t('cannonDesc') + (me.cannon >= 1 ? ', ' + t('tapNow') : ' ' + Math.round(me.cannon * 100) + '%'));
      tipRefresh(fb); tipRefresh($('cannonBtn'));
    }
    for (var spk = 0; spk < spBtns.length; spk++) {
      var lid = me.leads[spk], sp = E.SPECIALS[lid], boost = sp.wx === battle.weather, pct = Math.round(me.gauges[spk] * 100);
      var spKey = pct + '|' + boost;
      if (force || spKey !== lastUi['sp' + spk]) {
        lastUi['sp' + spk] = spKey;
        var sb = spBtns[spk];
        sb.querySelector('.t-ring').style.setProperty('--p', String(pct));
        sb.classList.toggle('is-ready', pct >= 100);
        sb.classList.toggle('is-off', pct < 100);
        sb.classList.toggle('is-boost', boost);
        sb.querySelector('.t-name').textContent = spShort(lid) + (pct >= 100 && boost ? ' ×2' : '');
        sb.querySelector('.t-name').classList.toggle('is-x2', pct >= 100 && boost);
        sb.setAttribute('aria-label', t('a11y.sp', { sp: t('sp.' + lid), n: pct }) + ', ' + t('spDesc', { name: nm(U.BY_ID[lid]), desc: spDesc(lid) }) + (boost ? ' · ' + t('spBoost', { wx: t('weather.' + sp.wx) }) : '') + (pct >= 100 ? ', ' + t('tapNow') : ''));
        tipRefresh(sb);
      }
    }
    var scs = battle.sides[0].schemes;
    for (var si2 = 0; si2 < schemeBtns.length; si2++) {
      var sc2 = scs[si2], wait = schemeWaitOf(sc2), cool = sc2.cdT > 0;
      var st2 = wait > 0 ? (cool ? 'cool' : 'wait') + wait : 'ready';
      if (force || lastUi['sc' + si2] !== st2) {
        lastUi['sc' + si2] = st2;
        var sb2 = schemeBtns[si2];
        sb2.classList.toggle('is-off', st2 !== 'ready');
        sb2.classList.toggle('is-ready', st2 === 'ready');
        var stt = wait > 0 ? t(cool ? 'schemeCool' : 'schemeWait', { s: wait }) : t('schemeReady');
        sb2.querySelector('.t-cost').textContent = wait > 0 ? t('sec', { n: wait }) : '';
        var full = cool ? E.SCHEMES[sc2.id].cd : E.SCHEME_READY;
        sb2.querySelector('.t-ring').style.setProperty('--p', String(Math.round((1 - wait / full) * 100)));
        sb2.setAttribute('aria-label', t('a11y.scheme', { name: schemeName(sc2.id), state: stt }) + ', ' + schemeDesc(sc2.id) + (sc2.uses ? ', ' + t('schemeUses', { n: sc2.uses }) : ''));
        tipRefresh(sb2);
      }
    }
    var ev = battle.event, bn = $('eventBanner');
    var spOn = spBanner && battle.t < spBanner.until;
    var evKey = spOn ? 'sp' + spBanner.text : ev ? ev.type + ev.side + Math.ceil(ev.until - battle.t) : '';
    if (force || evKey !== lastUi.ev) {
      lastUi.ev = evKey;
      bn.hidden = !ev && !spOn;
      if (spOn) {
        bn.textContent = spBanner.text;
        bn.className = 'event-banner ' + (spBanner.warn ? 'is-bad is-mine' : spBanner.boss ? 'is-boss' : spBanner.wx ? 'is-good is-mine' : spBanner.mine ? 'is-good is-mine' : 'is-bad is-theirs');
      } else if (ev) {
        bn.textContent = eventText(ev) + ' · ' + t('sec', { n: Math.max(0, Math.ceil(ev.until - battle.t)) });
        bn.className = 'event-banner ' + (E.EVENTS[ev.type].good ? 'is-good' : 'is-bad') + (ev.side === 0 ? ' is-mine' : ' is-theirs');
      }
    }
    for (var i = 0; i < deployBtns.length; i++) {
      var sl = me.slots[i], b = deployBtns[i];
      var waitS = Math.ceil(sl.ready);
      var free = battle.isFree(0, i);
      var poor = !free && me.food < sl.def.cost;
      var k2 = waitS + '|' + free + '|' + poor + '|' + full + '|' + Math.round(sl.ready / sl.cd * 40);
      if (!force && k2 === b.key) continue;
      b.key = k2;
      b.cost.textContent = free ? t('free') : String(sl.def.cost);
      b.el.classList.toggle('is-free', free);
      b.wait.hidden = sl.ready <= 0;
      b.wait.textContent = t('sec', { n: waitS });
      b.bar.style.width = sl.ready > 0 ? Math.round((1 - sl.ready / sl.cd) * 100) + '%' : '0';
      b.el.classList.toggle('is-poor', (poor || full) && sl.ready <= 0);
      b.el.setAttribute('aria-label', sl.ready > 0 ? t('a11y.wait', { name: nm(sl.def), s: waitS }) : full ? t('a11y.full', { name: nm(sl.def), max: capF }) : free ? t('a11y.deployFree', { name: nm(sl.def) }) : t('a11y.deploy', { name: nm(sl.def), cost: sl.def.cost }));
    }
  }

  /* ---------- result ---------- */
  var lastResult = null;
  function endBattle() {
    loopStop();
    draw();
    var won = battle.winner === 0;
    var stars = battle.stars();
    /* a revived battle ends twice: the second end only adds what the first one has not paid or counted */
    var prior = battle.settled;
    if (!prior) rec.plays++;
    var first = won && !rec.stars[stage.n];
    var reward = battle.endCause === 'quit' ? 0 : E.coinsFor(won, stars, first);
    var gain = prior ? Math.max(0, reward - prior.gain) : reward;
    var daily = won && battle.endCause !== 'quit' && dailyOpen() ? DAILY_BONUS : 0;
    if (daily) rec.daily = dayKey();
    rec.coins += gain + daily;
    var tresBefore = treasureLevels();
    if (won) {
      rec.wins++;
      if (stars > (rec.stars[stage.n] || 0)) rec.stars[stage.n] = stars;
    }
    var tresAfter = treasureLevels(), tresUp = E.TREASURE.filter(function (tr) { return tresAfter[tr.ch] > tresBefore[tr.ch]; });
    /* v1.18.0: the first win at the last place of a 세력 사건 route gives one 영웅 이상 뽑기권 */
    var rt = routeOf(stage.n), gift = !!(first && rt && stage.n === rt.last);
    if (gift) rec.tickets = (rec.tickets || 0) + 1;
    var me = battle.sides[0];
    /* v1.17.0: today's missions move with this battle (a retreat counts for nothing) */
    var was = prior || { gain: 0, deployed: 0, kills: 0, cannons: 0, specials: 0, schemes: 0 };
    var dg = dmAdd({ won: won, stars: stars, quit: battle.endCause === 'quit', deployed: me.deployed - was.deployed, kills: me.kills - was.kills,
      cannons: me.cannons - was.cannons, specials: me.specials - was.specials, schemes: me.schemesUsed - was.schemes, farm: me.farm });
    battle.settled = { gain: was.gain + gain, deployed: me.deployed, kills: me.kills, cannons: me.cannons, specials: me.specials, schemes: me.schemesUsed };
    saveRec();
    rollWeather();
    lastResult = { won: won, stars: stars, cause: battle.endCause, stage: stage.n, deployed: me.deployed, kills: me.kills, t: battle.t, coins: gain, reward: reward, daily: daily, field: battle.field };
    var cause = battle.endCause;
    $('resultEnd').textContent = cause === 'quit' ? t('endQuit') : cause === 'castle' ? t(won ? 'endCastle' : 'endLost') : t(won ? 'endTimeWin' : 'endTimeLose');
    screens.result.classList.toggle('is-lose', !won);
    /* v1.25.0 the stars land one by one; the ones you missed stay as empty sockets */
    var rs = $('resultStars'); rs.textContent = '';
    if (won) for (var si = 1; si <= 3; si++) {
      var sp = el('span', 'rs-star' + (si <= stars ? ' is-got' : ''), si <= stars ? '★' : '☆');
      sp.style.animationDelay = (REDUCED ? 0 : 180 + si * 220) + 'ms';
      rs.appendChild(sp);
    }
    $('resultStars').hidden = !won;
    var title = $('resultTitle');
    title.textContent = t(won ? 'win' : 'lose');
    title.classList.toggle('is-lose', !won);
    $('resultStats').textContent = t('stats', { d: me.deployed, k: me.kills, t: fmtClock(battle.t) });
    $('resultCoins').textContent = gain ? t(first ? 'rewardFirst' : 'reward', { n: gain }) : '';
    if (gain) rollNum($('resultCoins'), gain, function (n) { return t(first ? 'rewardFirst' : 'reward', { n: n }); });
    $('resultCoins').hidden = !gain;
    $('resultDaily').textContent = daily ? t('dailyGot', { n: daily }) : '';
    $('resultDaily').hidden = !daily;
    $('resultGift').textContent = gift ? t('ev.gift', { name: t('ev.route.' + stage.ev) }) : '';
    $('resultGift').hidden = !gift;
    /* v1.25.0 보물: a step opened by this win */
    var ru = $('resultTres');
    ru.textContent = tresUp.map(function (tr) { return t('tres.up', { name: t('tres.' + tr.id), n: tresAfter[tr.ch], fx: tresFx(tr, tresAfter[tr.ch]) }); }).join(' ');
    ru.hidden = !tresUp.length;
    if (tresUp.length) { sfx('reveal', 'hero'); buzz(30); }
    $('resultDm').textContent = dg.coins ? t(dg.all ? 'dm.gotAll' : 'dm.got', { n: dg.coins }) : '';
    $('resultDm').hidden = !dg.coins;
    $('shareMsg').textContent = '';
    $('shareBtn').hidden = battle.endCause === 'quit';
    reflectRecruit();
    $('resultTip').textContent = won ? (stars < 3 ? t('tipWin') : t('tipStars', { n: rec.stars[stage.n] })) : loseTip();
    var foe = battle.sides[1], left = foe.castle / foe.castleMax;
    var near = !won && battle.endCause !== 'quit' && left <= NEAR_MISS;
    $('resultNear').textContent = near ? t('nearMiss', { n: Math.ceil(left * 100) }) : '';
    $('resultNear').hidden = !near;
    /* v1.28.0: after a win too, one button goes straight to strengthening; it says how many heroes can level up now */
    var canUp = rec.team.filter(function (id) { var lv = lvOf(id), c = E.levelCost(lv, U.BY_ID[id].tier); return lv < E.LV_MAX && rec.coins >= c.coins && (rec.shards[id] || 0) >= c.shards; }).length;
    $('strengthenBtn').hidden = false;
    $('strengthenBtn').textContent = canUp ? t('strengthenN', { n: canUp }) : t('strengthen');
    perkBusy = false;
    reflectPerks();
    var next = $('nextBtn');
    var hasNext = won && (rt ? stage.n < rt.last : stage.n < LAST);
    next.textContent = t(hasNext ? 'nextStage' : 'again');
    nextStageN = hasNext ? stage.n + 1 : stage.n;
    if (hasNext) pickSel(stage.n + 1);
    sfx(won ? 'win' : 'lose');
    buzz(won ? [40, 70, 40, 70, 90] : [120]);
    if (won) setTimeout(function () { if (current === 'result') sfx('coin'); }, 700);
    show('result');
    /* v1.32.0 엔딩: the first win at the campaign's last place (280년) plays the ending over the result */
    if (won && first && !rt && stage.n === LAST) setTimeout(function () { if (current === 'result') showScenes('ending'); }, REDUCED ? 300 : 1600);
  }
  var nextStageN = 1;
  /* enough coins for a recruit? one tap takes you there */
  function reflectRecruit() {
    var rb = $('recruitBtn');
    rb.hidden = rec.coins < E.PULL_COST;
    rb.textContent = t('recruitGo', { n: rec.coins.toLocaleString() });
  }
  /* defeat: one tip taken from what happened in this battle, the most useful one first */
  var NEAR_MISS = 0.3;
  function loseTip() {
    if (battle.endCause === 'quit') return t('tipLose');
    var me = battle.sides[0], theirs = battle.sides[1].byCls || {}, mine = me.byCls || {};
    var main = Object.keys(theirs).sort(function (a, b) { return theirs[b] - theirs[a]; })[0];
    if (main && theirs[main] >= 3) {
      var strong = Object.keys(U.COUNTER).filter(function (c) { return U.COUNTER[c][main]; });
      if (strong.length && !strong.some(function (c) { return mine[c]; })) {
        return t('tip.counter', { foe: lbl(U.CLASSES[main]), mine: strong.map(function (c) { return lbl(U.CLASSES[c]); }).join('·') });
      }
    }
    if (me.schemes.length && !me.schemesUsed && battle.t >= 20) return t('tip.scheme', { name: t('scheme.' + me.schemes[0].id) });
    if (!me.specials && me.gauges.some(function (g) { return g >= 1; })) return t('tip.special');
    if (!me.cannons && me.cannon >= 1) return t('tip.cannon');
    if (me.farm === 1 && battle.t >= 60) return t('tip.farm');
    return t('tipLose');
  }
  /* defeat shortcut: the codex, opened on the line-up hero that can level up now (the lowest level first) */
  function strengthen() {
    var can = rec.team.filter(function (id) {
      var lv = lvOf(id), c = E.levelCost(lv, U.BY_ID[id].tier);
      return lv < E.LV_MAX && rec.coins >= c.coins && (rec.shards[id] || 0) >= c.shards;
    }).sort(function (a, b) { return lvOf(a) - lvOf(b); });
    openRoster(can[0] || rec.team[0], 'result');
  }
  $('strengthenBtn').addEventListener('click', strengthen);
  /* v1.7.0: the coin reward counts up once, so the gain is felt (shown whole under reduced motion) */
  var rollT = 0;
  function rollNum(el, to, fmt) {
    cancelAnimationFrame(rollT);
    if (REDUCED) { el.textContent = fmt(to); return; }
    var t0 = performance.now(), dur = 600;
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e2 = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(to * e2));
      if (k < 1) rollT = requestAnimationFrame(step);
    })(t0);
  }
  /* ---------- result extras: 부활 (close defeat) · 보상 2배 (victory) ----------
     Rewarded-ad hook. This game ships no ad SDK. A wrapper that has one registers, before the result screen:
       window.SamgukAds = { show: function (cb, placement) { ... cb(true) once the reward is earned, cb(false) otherwise } };
     placement is 'revive' or 'double'. With a provider the buttons say they show an ad and pay only on cb(true).
     Without one they are free, PERK_DAILY times a day each. */
  var PERK_DAILY = 3, perkBusy = false;
  function adOn() { return !!(window.SamgukAds && typeof window.SamgukAds.show === 'function'); }
  function perkLeft(kind) { return rec.perk.day === dayKey() ? Math.max(0, PERK_DAILY - rec.perk[kind]) : PERK_DAILY; }
  function perkSpend(kind) {
    if (rec.perk.day !== dayKey()) rec.perk = { day: dayKey(), revive: 0, double: 0 };
    rec.perk[kind]++;
  }
  function reflectPerks() {
    var ad = adOn(), r = lastResult;
    [['revive', $('reviveBtn'), battle.canRevive()], ['double', $('doubleBtn'), r.won && r.reward > 0 && !r.doubled]].forEach(function (p) {
      var kind = p[0], b = p[1], left = perkLeft(kind);
      b.hidden = !p[2] || (!ad && !left);
      b.disabled = perkBusy;
      b.textContent = t('perk.' + kind + (ad ? 'Ad' : ''), { n: kind === 'double' ? r.reward : left, left: left });
    });
  }
  function usePerk(kind, grant) {
    if (perkBusy || !battle || !lastResult || current !== 'result') return;
    if (!adOn()) {
      if (!perkLeft(kind)) return;
      perkSpend(kind);
      grant();
      return;
    }
    var mine = battle, res = lastResult, done = false;
    perkBusy = true;
    reflectPerks();
    function back(ok) {
      if (done || battle !== mine || lastResult !== res) return;
      done = true; perkBusy = false;
      if (ok === true && current === 'result') grant(); else reflectPerks();
    }
    try { window.SamgukAds.show(back, kind); } catch (e) { back(false); }
  }
  $('reviveBtn').addEventListener('click', function () {
    usePerk('revive', function () {
      if (!battle.revive()) return;
      saveRec();
      paused = false; acc = 0; lastUi = {}; stopT = 0;
      show('play');
      sizeField();
      updateUi(true);
      sfx('march');
      loopStart();
    });
  });
  $('doubleBtn').addEventListener('click', function () {
    usePerk('double', function () {
      if (!battle || lastResult.doubled || !lastResult.won) return;
      lastResult.doubled = true;
      rec.coins += lastResult.reward;
      saveRec(); sfx('coin');
      cancelAnimationFrame(rollT);
      $('resultCoins').textContent = t('rewardDouble', { n: lastResult.coins + lastResult.reward });
      $('resultCoins').hidden = false;
      reflectRecruit();
      reflectPerks();
    });
  });
  $('nextBtn').addEventListener('click', function () { startBattle(nextStageN); });
  $('homeBtn').addEventListener('click', function () { show('start'); });
  $('recruitBtn').addEventListener('click', openGacha);

  /* ---------- v1.17.0 결과 공유 (share card) ----------
     A square picture drawn here on a canvas (no picture file): the place on the chapter's route, the stars,
     the battle numbers and the line-up's faces. A phone's share sheet gets the picture and a line of text;
     elsewhere the picture is saved and the text copied. Nothing leaves the device unless the player sends it. */
  var SHARE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/15-samguk-march/';
  function shareLine() {
    var r = lastResult, st = stg(r.stage);
    return t(r.won ? 'share.win' : 'share.lose', { n: stNo(r.stage), name: t('stage.' + r.stage), y: st.year, stars: starText(r.stars), t: fmtClock(r.t) });
  }
  function drawShareCard() {
    var r = lastResult, st = stg(r.stage), W = 720, c = document.createElement('canvas');
    c.width = W; c.height = W;
    var g = c.getContext('2d'), F = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
    /* text shrinks to fit maxW (long place names, English, the site address) instead of running off the card */
    function txt(s2, x, y, size, col, al, wt, maxW) {
      var z = size;
      do { g.font = (wt || 900) + ' ' + z + 'px ' + F; z -= 1; } while (maxW && z > 10 && g.measureText(s2).width > maxW);
      g.fillStyle = col; g.textAlign = al || 'left'; g.textBaseline = 'alphabetic'; g.fillText(s2, x, y);
    }
    function rr(x, y, w, h, r2) { g.beginPath(); g.moveTo(x + r2, y); g.arcTo(x + w, y, x + w, y + h, r2); g.arcTo(x + w, y + h, x, y + h, r2); g.arcTo(x, y + h, x, y, r2); g.arcTo(x, y, x + w, y, r2); g.closePath(); }
    g.fillStyle = '#F3E6C8'; g.fillRect(0, 0, W, W);
    rr(18, 18, W - 36, W - 36, 28); g.fillStyle = '#FFF8E6'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#2B2118'; g.stroke();
    txt(t('h1'), 52, 92, 46, '#2B2118', 'left', 900, 336);
    txt(t('share.cardSub'), 52, 128, 22, '#6B5640', 'left', 800, 336);
    /* the chapter's route, small, on the right */
    var mx = 404, my = 52, mw = 264, mh = 279, k = mw / 360;
    rr(mx, my, mw, mh, 18); g.fillStyle = '#F3E3BE'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#2B2118'; g.stroke();
    var chap = st.ev ? EV_STAGES.filter(function (q) { return q.ev === st.ev && q.ch === st.ch; }) : STAGES.filter(function (q) { return q.ch === st.ch; });
    var lineC = st.ev ? U.NATIONS[st.ev].A : '#B03A2E';
    var sm = MAPS[st.ev ? routeChap(st).map : st.ch] || MAP1, sp = chap.map(function (q) { return spot(sm, q); });   // v1.23.0 real places
    g.lineWidth = 5; g.lineCap = 'round';
    for (var i = 1; i < chap.length; i++) {
      var a = sp[i - 1], b = sp[i];
      g.setLineDash(rec.stars[chap[i].n] ? [] : [8, 8]); g.strokeStyle = rec.stars[chap[i].n] ? lineC : '#7A6444';
      g.beginPath(); g.moveTo(mx + a[0] * k, my + a[1] * k); g.lineTo(mx + b[0] * k, my + b[1] * k); g.stroke();
    }
    g.setLineDash([]);
    var chapN = st.ev ? routeChap(st) : CHAPTERS[st.ch - 1];
    txt((st.ev ? t('ev.route.' + st.ev) + ' ' + st.ch + '. ' + chName(st.ev, st.ch) : t('chapter.' + st.ch)) + ' · ' + chapN.from + '~' + chapN.to, mx + mw / 2, my + mh + 30, 18, '#6B5640', 'center', 800, mw);
    chap.forEach(function (q, j) {
      var x = mx + sp[j][0] * k, y = my + sp[j][1] * k, on = q.n === r.stage;
      g.beginPath(); g.arc(x, y, on ? 15 : 10, 0, Math.PI * 2);
      g.fillStyle = on ? '#B3261E' : rec.stars[q.n] ? '#FFE39A' : '#EADBB8'; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#2B2118'; g.stroke();
      if (on) txt(String(q.i || q.n), x, y + 7, 18, '#FFF8E6', 'center');
    });
    /* the place and the result */
    txt(stNo(r.stage) + '. ' + t('stage.' + r.stage), 52, 200, 40, '#2B2118', 'left', 900, 336);
    txt(r.field ? t('share.year', { y: st.year, field: t('field.' + r.field) }) : t('share.yearOnly', { y: st.year }), 52, 240, 24, '#6B5640', 'left', 800, 336);
    txt(t(r.won ? 'win' : 'lose'), 52, 312, 54, r.won ? '#2E7D4F' : '#B3261E');
    if (r.won) txt(starText(r.stars), 52, 372, 50, '#C98A12');
    /* three numbers */
    var nums = [[t('share.sent'), String(r.deployed)], [t('share.kills'), String(r.kills)], [t('share.time'), fmtClock(r.t)]];
    nums.forEach(function (nm2, j) {
      var x = 52 + j * 208;
      rr(x, 400, 192, 104, 16); g.fillStyle = '#F3E6C8'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#D9C59C'; g.stroke();
      txt(nm2[0], x + 96, 438, 20, '#6B5640', 'center', 800, 172);
      txt(nm2[1], x + 96, 486, 40, '#2B2118', 'center');
    });
    /* the line-up's faces */
    var team = rec.team.filter(function (id) { return id && U.BY_ID[id]; }).slice(0, 6), fs = 84;
    team.forEach(function (id, j) {
      var x = 52 + j * (fs + 18), y = 530;
      rr(x, y, fs, fs, 14); g.fillStyle = '#F3E3BE'; g.fill();
      try { var f = faceCanvas(id, natOf(id, rec.team), fs); g.drawImage(f, x, y, fs, fs); } catch (e) { /* face not drawn yet: an empty tile */ }
      rr(x, y, fs, fs, 14); g.lineWidth = 3; g.strokeStyle = '#2B2118'; g.stroke();
    });
    txt(SHARE_URL.replace(/^https:\/\/|\/$/g, ''), W / 2, 672, 20, '#6B5640', 'center', 800, W - 96);
    return c;
  }
  function shareSay(k) { $('shareMsg').textContent = t(k); }
  function sharePng() {
    return new Promise(function (ok) {
      try { drawShareCard().toBlob(function (b) { ok(b); }, 'image/png'); } catch (e) { ok(null); }
    });
  }
  function shareCopy(text) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) { shareSay('share.fail'); return Promise.resolve(false); }
    return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
  }
  function shareSave(blob) {
    var a = document.createElement('a'), href = URL.createObjectURL(blob);
    a.href = href; a.download = 'samguk-march-result.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(href); }, 4000);
  }
  function shareResult() {
    if (!lastResult) return;
    var text = shareLine() + '\n' + SHARE_URL;
    sharePng().then(function (blob) {
      var file = null;
      try { file = blob && new File([blob], 'samguk-march-result.png', { type: 'image/png' }); } catch (e) { file = null; }
      var phone = navigator.share && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      if (phone) {
        var data = { title: t('h1'), text: text };
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
        return navigator.share(data).then(function () { shareSay('share.sent2'); }, function (e) {
          if (e && e.name === 'AbortError') return;
          return shareCopy(text).then(function (ok) { shareSay(ok ? 'share.copied' : 'share.fail'); });
        });
      }
      if (blob) shareSave(blob);
      return shareCopy(text).then(function (ok) { shareSay(blob ? (ok ? 'share.savedCopied' : 'share.saved') : (ok ? 'share.copied' : 'share.fail')); });
    });
  }
  $('shareBtn').addEventListener('click', shareResult);

  /* ---------- language ---------- */
  function relabel() {
    reflectSound(); reflectVibe(); reflectFs();
    if (current === 'start') renderStart();
    else if (current === 'roster') renderRoster();
    else if (current === 'gacha') renderGacha();
    else if (current === 'scheme') renderSchemes();
    else if (current === 'play' && battle) {
      $('stageName').textContent = stNo(stage.n) + '. ' + t('stage.' + stage.n);
      $('bonusLine').textContent = bonusText();
      setChip('wxChip', chipText());
      setChip('foeChip', foeText());
      buildSpecial();
      buildSchemes();
      updateUi(true);
      reflectRun();
    }
  }
  if (I18N && I18N.onChange) I18N.onChange(relabel);

  /* ---------- test hook (tools/qa.py SAMGUK check) ---------- */
  window.__samguk = {
    version: '1.18.0',
    state: function () {
      var b = battle;
      return {
        screen: current, team: rec.team.slice(), stars: { 1: rec.stars[1], 2: rec.stars[2], 3: rec.stars[3], 4: rec.stars[4], 5: rec.stars[5] }, leads: rec.leads.slice(),
        stage: stage ? stage.n : stageSel, units: U.UNITS.length,
        battle: b ? { t: +b.t.toFixed(2), over: b.over, winner: b.winner, food: Math.floor(b.sides[0].food),
          mine: b.sides[0].castle, theirs: b.sides[1].castle, onField: b.units.length, deployed: b.sides[0].deployed } : null,
        result: lastResult, paused: paused, coins: rec.coins, weather: weather.id,
        owned: Object.keys(rec.owned).filter(function (id) { return rec.owned[id]; }).length,
        event: b && b.event ? { type: b.event.type, side: b.event.side } : null,
        special: b ? { lead: b.sides[0].lead, leads: b.sides[0].leads.slice(), gauge: +b.sides[0].special.toFixed(2), gauges: b.sides[0].gauges.map(function (g) { return +g.toFixed(2); }), used: b.sides[0].specials, theirs: b.sides[1].specials } : null,
        style: b ? b.enemyStyle : null,
        wxShifted: b ? b.wxShifted : false, field: stage ? stage.field : null, combo: b ? b.comboId : '',
        coach: !$('coachOv').hidden,
        schemes: rec.slots.slice(), bonds: E.bondsActive(rec.team).filter(function (x) { return x.on; }).map(function (x) { return x.id; }),
        schemeUsed: b ? [b.sides[0].schemesUsed, b.sides[1].schemesUsed] : null,
        schemeWait: b && b.sides[0].schemes[0] ? schemeWaitOf(b.sides[0].schemes[0]) : null,
        spd: rec.spd, auto: b ? b.isAuto(0) : rec.auto, dm: rec.dm ? JSON.parse(JSON.stringify(rec.dm)) : null,
        fac: rec.fac, tab: rec.tab, evOpen: evOpen(), tickets: rec.tickets || 0, sel: stageSel,
        evStars: EV_STAGES.map(function (q) { return rec.stars[q.n] || 0; })
      };
    },
    setSeed: function (n) { seedOverride = n | 0; },
    scenes: function (name) { showScenes(name || 'opening'); return sceneOn; },
    opening: function () { showOpening(); return opvOn; },   // v1.37.0 the opening video
    setWeather: function (id, wind) { if (E.WEATHER[id]) { weather = { id: id, wind: wind ? 1 : 0 }; if (current === 'start') renderStart(); } },
    gacha: function () { openGacha(); },
    pull: function (n) { doPull(n || 1); },
    talk: function (n) { if (rec.talk) delete rec.talk[n]; showStory(n, function () {}); return !!STORY[n]; },   // v1.36.0 opening bubbles, for checks
    start: function (n) { startBattle(n || 1); },
    /* run the battle forward without waiting for frames */
    tick: function (ms) {
      if (!battle || battle.over || paused) return;
      var n = Math.round((ms || 0) / 1000 / STEP);
      for (var i = 0; i < n && !battle.over; i++) { battle.step(STEP); eat(battle.events); battle.events.length = 0; ageFx(STEP); }
      updateUi(true); draw();
      if (battle.over) endBattle();
    },
    /* v1.12.1: which units are blinking white or red right now (for the flurry check) */
    hits: function () { return battle ? battle.units.filter(function (u) { return !u.dead; }).map(function (u) { var t = battle.t; return { uid: u.uid, id: u.def.id, w: t < (u._hwEnd || 0), r: t < (u._hrEnd || 0), hurt: (u.hurt || 0) > 0 }; }) : []; },
    special: function (k) { trySpecial(k || 0); return battle ? battle.sides[0].specials : 0; },
    schemes: function () { openSchemes(); },
    scheme: function (i) { tryScheme(i || 0); return battle ? battle.sides[0].schemesUsed : 0; },
    fill: function () { if (battle) { var g = battle.sides[0].gauges; for (var i = 0; i < g.length; i++) g[i] = 1; battle.sides[0].cannon = 1; } updateUi(true); },
    give: function (food) { if (battle) battle.sides[0].food += food; updateUi(true); },
    deploy: function (i) { tryDeploy(i); return battle ? battle.sides[0].deployed : 0; },
    enemyHp: function (f) { if (battle) battle.sides[1].castle = Math.round(battle.sides[1].castleMax * f); },
    loseNow: function () { if (battle && !battle.over) { battle.sides[0].castle = 0; this.tick(50); } },
    winNow: function () { if (battle && !battle.over) { battle.sides[1].castle = 0; this.tick(50); } },
    pause: function (p) { setPaused(p !== false); },
    roster: function () { openRoster(); },
    prep: function () { openPrep(); },
    put: function (id, at) { var ok = teamPut(id, at); if (current === 'prep') renderPrep(); return ok; },
    take: function (id) { var ok = teamTake(id); if (current === 'prep') renderPrep(); return ok; },
    /* v1.18.0: mark places cleared (for the 세력 사건 checks) and switch the map tab / side */
    clear: function (list, n) { (list || []).forEach(function (k) { rec.stars[k] = n || 1; }); saveRec(); mainSel = firstOpen(1, LAST); evSel = { wei: firstOpen(501, 507), wu: firstOpen(601, 607) }; if (current === 'start') renderStart(); },
    tab: function (tb) { setTab(tb); },
    side: function (f) { setFac(f); },
    reset: function () { if (!ADMIN) try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ } rec = loadRec(); mainSel = 1; evSel = { wei: 501, wu: 601 }; stageSel = 1; seedOverride = 0; battle = null; loopStop(); show('start'); reflectSound(); reflectVibe(); }
  };

  reflectSound(); reflectVibe(); reflectFs();
  toonPreload();
  show('start');
  reflectScenes();
  /* v1.32.0: the opening plays the first time the game opens (not in admin mode, nor for the page checks, which drive a test browser) */
  function firstScreen() { if (!rec.opSeen && !ADMIN) showOpening(); }   // v1.37.0 the video (the drawn scenes if it cannot play)
  /* v1.35.0: the MonoMint logo plays first (a tap or Enter skips it), then the first screen; test browsers skip both */
  if (!navigator.webdriver) {
    if (window.MonoMint) window.MonoMint.play({ sound: !rec.muted && !document.hidden }).then(firstScreen);
    else firstScreen();
  }
})();
