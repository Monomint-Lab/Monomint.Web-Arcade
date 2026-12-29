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
      mochi: { x: 844.5, y: 486.6 },
      ropes: [{ ax: 600, ay: 150, n: 26 }],
      stars: [{ x: 541, y: 587 }, { x: 408, y: 681 }, { x: 279, y: 837 }],
      goal: { x: 158, y: 1064, r: 100 },
      cat: { x: 158, y: 1165, s: 0.72 },
      reTies: 0,
      solution: [{ tick: 41, cut: { rope: 0, k: 13 } }]
    },

    // ───────────────────────── 3판 · 더블 로프 ─────────────────────────
    {
      id: 3,
      name: { ko: '두 줄 퍼즐', en: 'Double Rope' },
      mochi: { x: 450, y: 600 },
      ropes: [{ ax: 250, ay: 170, n: 30 }, { ax: 660, ay: 230, n: 27 }],
      stars: [{ x: 596, y: 684 }, { x: 648, y: 774 }, { x: 713, y: 941 }],
      goal: { x: 760, y: 1070, r: 84 },
      cat: { x: 760, y: 1171, s: 0.72 },
      reTies: 0,
      solution: [{ tick: 1, cut: { rope: 0, k: 15 } }, { tick: 27, cut: { rope: 1, k: 13 } }]
    },

    // ───────────────────────── 4판 · Re-tie 입문 ─────────────────────────
    {
      id: 4,
      name: { ko: '다시 묶기', en: 'Re-tie' },
      mochi: { x: 450, y: 354 },
      ropes: [{ ax: 450, ay: 130, n: 14 }],
      stars: [{ x: 455, y: 894 }, { x: 500, y: 968 }, { x: 540, y: 1012 }],
      ring: { x: 620, y: 880, len: 195, range: 280 },
      goal: { x: 620, y: 1075, r: 58 },
      cat: { x: 620, y: 1176, s: 0.72 },
      reTies: 1,
      solution: [{ tick: 2, cut: { rope: 0, k: 7 } }, { tick: 50, retie: true }]
    },

    // ───────────────────────── 5판 · 보스 종합 ─────────────────────────
    {
      id: 5,
      name: { ko: '디저트 대장정', en: 'Dessert Odyssey' },
      mochi: { x: 450, y: 316 },
      ropes: [{ ax: 450, ay: 140, n: 11 }],
      stars: [{ x: 575, y: 825 }, { x: 862, y: 908 }, { x: 838, y: 980 }],
      bubbles: [{ x: 450, y: 548, r: 72, ceiling: 300 }],
      bumpers: [{ x: 392, y: 880, r: 66, e: 0.98 }],
      ring: { x: 760, y: 880, len: 190 },
      goal: { x: 760, y: 1072, r: 46 },
      cat: { x: 760, y: 1174, s: 0.72 },
      reTies: 1,
      solution: [{ tick: 8, cut: { rope: 0, k: 5 } }, { tick: 65, pop: 0 }, { tick: 127, retie: true }]
    }
  ];

  return { LEVELS: LEVELS };
});
