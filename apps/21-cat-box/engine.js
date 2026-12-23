/* MonoMint · NO.21 고양이 상자 — 규칙 (화면 없음, 브라우저·Node 공용)
   판을 조각으로 먼저 나눠 만들기 때문에 정답이 항상 1개 이상 있다. */
(function (root) {
  'use strict';

  /* 단계표: 판 크기·조각 크기·힌트 횟수는 여기만 고친다. 숫자는 시작값(1223 설계서).
     soft = 살짝 힌트(무료, -1 = 제한 없음), big = 큰 힌트(보상형 영상) */
  var STAGES = [
    { id: 1, W: 4, H: 4, lo: 3, hi: 4, rotate: false, soft: -1, big: 0 },
    { id: 2, W: 4, H: 5, lo: 3, hi: 4, rotate: false, soft: 5, big: 1 },
    { id: 3, W: 5, H: 5, lo: 3, hi: 4, rotate: false, soft: 3, big: 2 },
    { id: 4, W: 5, H: 6, lo: 3, hi: 4, rotate: false, soft: 3, big: 3 },
    { id: 5, W: 5, H: 6, lo: 3, hi: 4, rotate: true, soft: 3, big: 3 },
    { id: 6, W: 6, H: 7, lo: 3, hi: 5, rotate: false, soft: 4, big: 3 },
    { id: 7, W: 6, H: 7, lo: 3, hi: 5, rotate: true, soft: 4, big: 3 },
    { id: 8, W: 6, H: 8, lo: 3, hi: 5, rotate: false, soft: 4, big: 3 },
    { id: 9, W: 7, H: 7, lo: 3, hi: 5, rotate: false, soft: 5, big: 3 },
    { id: 10, W: 7, H: 7, lo: 3, hi: 5, rotate: true, soft: 5, big: 3 },
    /* 11~20: ok = 솔버가 해답을 확인한 연습 번호만 낸다(tools/catbox_verify.js). 7×8을 넘기지 않는다 */
    { id: 11, W: 6, H: 8, lo: 3, hi: 5, rotate: true, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 12, W: 7, H: 7, lo: 3, hi: 4, rotate: false, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 13, W: 7, H: 8, lo: 4, hi: 5, rotate: false, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 14, W: 7, H: 7, lo: 3, hi: 4, rotate: true, soft: 5, big: 3, ok: [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] },
    { id: 15, W: 7, H: 8, lo: 3, hi: 5, rotate: false, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 16, W: 7, H: 8, lo: 3, hi: 4, rotate: false, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 17, W: 6, H: 8, lo: 3, hi: 4, rotate: true, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 18, W: 7, H: 8, lo: 4, hi: 5, rotate: true, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 19, W: 7, H: 8, lo: 3, hi: 5, rotate: true, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
    { id: 20, W: 7, H: 8, lo: 3, hi: 4, rotate: true, soft: 5, big: 3, ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] }
  ];

  function rng(s) {
    return function () {
      s |= 0; s = s + 0x6D2B79F5 | 0;
      var t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function norm(c) {
    var x = Math.min.apply(null, c.map(function (p) { return p[0]; }));
    var y = Math.min.apply(null, c.map(function (p) { return p[1]; }));
    return c.map(function (p) { return [p[0] - x, p[1] - y]; }).sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  }
  function rot(c) { return norm(c.map(function (p) { return [-p[1], p[0]]; })); }
  var SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /* 반환: [{ sol: [[x,y]…] 정답 자리, shape: 바구니 모양 }] */
  function make(stage, seed) {
    var st = STAGES[stage - 1], W = st.W, H = st.H, R = rng(seed);
    for (;;) {
      var g = [], parts = [], i;
      for (i = 0; i < W * H; i++) { g.push(-1); }
      for (i = 0; i < W * H; i++) {
        if (g[i] >= 0) { continue; }
        var want = st.lo + (R() * (st.hi - st.lo + 1) | 0), cells = [i];
        g[i] = parts.length;
        while (cells.length < want) {
          var near = [];
          cells.forEach(function (c) {
            var x = c % W, y = c / W | 0;
            SIDES.forEach(function (d) {
              var u = x + d[0], v = y + d[1];
              if (u >= 0 && u < W && v >= 0 && v < H && g[v * W + u] < 0) { near.push(v * W + u); }
            });
          });
          if (!near.length) { break; }
          var pick = near[R() * near.length | 0];
          g[pick] = parts.length; cells.push(pick);
        }
        parts.push(cells);
      }
      if (parts.every(function (c) { return c.length >= 2; })) {
        return parts.map(function (c) {
          var sol = c.map(function (n) { return [n % W, n / W | 0]; }).sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
          var shape = norm(sol);
          if (st.rotate) { for (var k = R() * 4 | 0; k > 0; k--) { shape = rot(shape); } }
          return { sol: sol, shape: shape };
        });
      }
    }
  }

  function occupancy(W, H, placed) {
    var g = [];
    for (var i = 0; i < W * H; i++) { g.push(-1); }
    placed.forEach(function (c, k) { if (c) { c.forEach(function (p) { g[p[1] * W + p[0]] = k; }); } });
    return g;
  }
  function inside(W, H, g, cells) {
    return cells.every(function (p) { return p[0] >= 0 && p[0] < W && p[1] >= 0 && p[1] < H && g[p[1] * W + p[0]] < 0; });
  }
  /* 누른 칸(x,y)에 조각의 grab 번째 칸을 맞춘다. grab이 없으면 맞는 칸을 차례로 찾는다 */
  function fitAt(W, H, placed, shape, x, y, grab) {
    var g = occupancy(W, H, placed);
    var order = grab == null ? shape : [shape[grab]].concat(shape);
    for (var i = 0; i < order.length; i++) {
      var a = order[i];
      var cells = shape.map(function (p) { return [p[0] - a[0] + x, p[1] - a[1] + y]; });
      if (inside(W, H, g, cells)) { return cells; }
    }
    return null;
  }

  function turns(shape, rotate) {
    var out = [shape], c = shape;
    for (var i = 0; rotate && i < 3; i++) {
      c = rot(c);
      if (!out.some(function (o) { return String(o) === String(c); })) { out.push(c); }
    }
    return out;
  }
  /* 지금 놓인 상태에서 끝까지 채우는 답 하나. 없으면 null */
  function solve(stage, pieces, placed) {
    var st = STAGES[stage - 1], W = st.W, H = st.H, out = placed.slice(), nodes = 0;
    var g = occupancy(W, H, out);
    var shapes = pieces.map(function (p) { return turns(p.shape, st.rotate); });
    /* 남은 가장 작은 고양이도 못 들어가는 빈 구역이 있으면 그 가지는 버린다 */
    function dead() {
      var min = Infinity, seen = {};
      pieces.forEach(function (p, k) { if (!out[k]) { min = Math.min(min, p.shape.length); } });
      for (var i = 0; i < W * H; i++) {
        if (g[i] >= 0 || seen[i]) { continue; }
        var list = [i]; seen[i] = 1;
        for (var j = 0; j < list.length; j++) {
          var x = list[j] % W, y = list[j] / W | 0;
          SIDES.forEach(function (d) {
            var u = x + d[0], v = y + d[1], n = v * W + u;
            if (u >= 0 && u < W && v >= 0 && v < H && g[n] < 0 && !seen[n]) { seen[n] = 1; list.push(n); }
          });
        }
        if (list.length < min) { return true; }
      }
      return false;
    }
    return (function go() {
      if (++nodes > 200000 || dead()) { return null; }
      var i = g.indexOf(-1);
      if (i < 0) { return out.slice(); }
      var x = i % W, y = i / W | 0;
      for (var k = 0; k < pieces.length; k++) {
        if (out[k]) { continue; }
        for (var t = 0; t < shapes[k].length; t++) {
          var s = shapes[k][t];
          var cells = s.map(function (p) { return [p[0] - s[0][0] + x, p[1] - s[0][1] + y]; });
          if (!inside(W, H, g, cells)) { continue; }
          cells.forEach(function (p) { g[p[1] * W + p[0]] = k; }); out[k] = cells;
          var found = go();
          out[k] = null; cells.forEach(function (p) { g[p[1] * W + p[0]] = -1; });
          if (found) { return found; }
        }
      }
      return null;
    }());
  }
  /* 늦게 놓은 고양이부터 빼 보며, 빼면 풀리는 상태를 찾는다 → { bad: 뺄 것, base: 남는 배치 } */
  function wrong(stage, pieces, placed, order) {
    var base = placed.slice(), bad = [];
    for (var j = order.length - 1; j >= 0 && !solve(stage, pieces, base); j--) {
      bad.push(order[j]); base[order[j]] = null;
    }
    return { bad: bad, base: base };
  }

  /* 모양 → 타고난 얼굴 */
  function kind(c) {
    var has = {}, xs = {}, ys = {};
    c.forEach(function (p) { has[p] = 1; xs[p[0]] = 1; ys[p[1]] = 1; });
    var w = Object.keys(xs).length, h = Object.keys(ys).length;
    if (c.length === 2) { return 'baby'; }
    if (w === 1 || h === 1) { return 'long'; }
    if (c.length === 4 && w === 2 && h === 2) { return 'chonk'; }
    var at = function (x, y) { return has[[x, y]] ? 1 : 0; };
    var deg = c.map(function (p) { return at(p[0] + 1, p[1]) + at(p[0] - 1, p[1]) + at(p[0], p[1] + 1) + at(p[0], p[1] - 1); });
    if (deg.some(function (d) { return d >= 3; })) { return 'imp'; }
    var bends = c.filter(function (p) {
      return (at(p[0] + 1, p[1]) || at(p[0] - 1, p[1])) && (at(p[0], p[1] + 1) || at(p[0], p[1] - 1));
    }).length;
    return bends >= 2 ? 'wavy' : 'diva';
  }

  /* 앉은 자리 → 표정 */
  function moods(W, H, placed) {
    var g = occupancy(W, H, placed);
    return placed.map(function (c, i) {
      if (!c) { return null; }
      var total = 0, held = 0, wall = 0, side = {};
      c.forEach(function (p) {
        if (p[0] === 0) { side.L = 1; }
        if (p[0] === W - 1) { side.R = 1; }
        if (p[1] === 0) { side.T = 1; }
        if (p[1] === H - 1) { side.B = 1; }
        SIDES.forEach(function (d) {
          var u = p[0] + d[0], v = p[1] + d[1];
          var out = u < 0 || u >= W || v < 0 || v >= H;
          if (!out && g[v * W + u] === i) { return; }
          total++;
          if (out) { held++; wall++; } else if (g[v * W + u] >= 0) { held++; }
        });
      });
      if ((side.L || side.R) && (side.T || side.B)) { return 'corner'; }
      if (!wall && held === total) { return 'squish'; }
      if (held / total < 0.45) { return 'lonely'; }
      if (side.T) { return 'boss'; }
      if (side.B) { return 'loaf'; }
      if (side.L || side.R) { return 'lean'; }
      return held / total >= 0.75 ? 'love' : 'calm';
    });
  }

  /* 오늘의 상자: 평일 3단계, 토요일 4단계. key = KST 'YYYY-MM-DD' */
  function daily(key) {
    var day = new Date(key + 'T00:00:00Z').getUTCDay();
    return { stage: day === 6 ? 4 : 3, seed: hash('catbox:' + key) };
  }
  function practice(stage, n) {
    var ok = STAGES[stage - 1].ok;
    return { stage: stage, seed: hash('catbox:p' + stage + ':' + (ok && ok.length ? ok[n % ok.length] : n)) };
  }

  var api = {
    STAGES: STAGES, make: make, rot: rot, norm: norm, occupancy: occupancy, fitAt: fitAt,
    solve: solve, wrong: wrong, kind: kind, moods: moods, daily: daily, practice: practice
  };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.CatBox = api; }
}(typeof window === 'object' ? window : this));
