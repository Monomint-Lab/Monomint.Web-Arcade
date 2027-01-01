/* 23 모찌 배달 — 정예 5판 데이터 (월드 900×1200)
 * 브라우저 전역(MochiLevels) + Node(module.exports) 겸용.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MochiLevels = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LEVELS = [
    // ───────────────────────── 1판 · 직선 낙하 ─────────────────────────
    {
      id: 1,
      name: { ko: '한 줄 낙하', en: 'Straight Drop' },
      mochi: { x: 450, y: 296 },
      ropes: [{ ax: 450, ay: 120, n: 11 }],
      stars: [{ x: 450, y: 530 }, { x: 450, y: 710 }, { x: 450, y: 890 }],
      goal: { x: 450, y: 1076, r: 58 },
      cat: { x: 450, y: 1177, s: 0.72 },
      reTies: 0,
      hint: { type: 'scissor', rope: 0 },
      solution: [{ tick: 20, cut: { rope: 0, k: 5 } }]
    },

    // ───────────────────────── 2판 · 진자 스윙 ─────────────────────────
    {
      id: 2,
      name: { ko: '진자 스윙', en: 'Pendulum Swing' },
      mochi: { x: 616, y: 416 },
      ropes: [{ ax: 527, ay: 150, n: 18 }],
      stars: [{ x: 410, y: 452 }, { x: 339, y: 553 }, { x: 266, y: 743 }],
      goal: { x: 271, y: 1064, r: 90 },
      cat: { x: 271, y: 1165, s: 0.72 },
      reTies: 0,
      solution: [{ tick: 43, cut: { rope: 0, k: 9 } }]
    },

    // ───────────────────────── 3판 · 더블 로프 ─────────────────────────
    {
      id: 3,
      name: { ko: '두 줄 퍼즐', en: 'Double Rope' },
      mochi: { x: 547, y: 576 },
      ropes: [{ ax: 250, ay: 170, n: 30 }, { ax: 620, ay: 197, n: 27 }],
      stars: [{ x: 699, y: 600 }, { x: 742, y: 672 }, { x: 788, y: 811 }],
      goal: { x: 780, y: 1070, r: 78 },
      cat: { x: 780, y: 1171, s: 0.72 },
      reTies: 0,
      solution: [{ tick: 1, cut: { rope: 0, k: 15 } }, { tick: 51, cut: { rope: 1, k: 13 } }]
    },

    // ───────────────────────── 4판 · Re-tie 입문 ─────────────────────────
    {
      id: 4,
      name: { ko: '다시 묶기', en: 'Re-tie' },
      mochi: { x: 304, y: 330 },
      ropes: [{ ax: 304, ay: 130, n: 13 }],
      stars: [{ x: 283, y: 778 }, { x: 300, y: 909 }, { x: 419, y: 1008 }],
      ring: { x: 562, y: 638, len: 400, range: 308 },
      goal: { x: 632, y: 1075, r: 64 },
      cat: { x: 632, y: 1176, s: 0.72 },
      reTies: 1,
      solution: [{ tick: 2, cut: { rope: 0, k: 6 } }, { tick: 38, retie: true }]
    },

    // ───────────────────────── 5판 · 보스 종합 ─────────────────────────
    {
      id: 5,
      name: { ko: '디저트 대장정', en: 'Dessert Odyssey' },
      mochi: { x: 450, y: 316 },
      ropes: [{ ax: 450, ay: 140, n: 11 }],
      stars: [{ x: 548, y: 747 }, { x: 640, y: 791 }, { x: 698, y: 918 }],
      bubbles: [{ x: 450, y: 548, r: 72, ceiling: 300 }],
      bumpers: [{ x: 406, y: 836, r: 66, e: 0.98 }],
      ring: { x: 757, y: 784, len: 308, range: 269 },
      goal: { x: 767, y: 1072, r: 62 },
      cat: { x: 767, y: 1174, s: 0.72 },
      reTies: 1,
      solution: [{ tick: 8, cut: { rope: 0, k: 5 } }, { tick: 47, pop: 0 }, { tick: 101, retie: true }]
    }
  ];

  return { LEVELS: LEVELS };
});
