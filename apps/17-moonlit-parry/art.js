/* MonoMint · NO.17 달빛 슬래시 (Moonlit Slash) — hi-bit pixel art renderer v2.1.0 (plush-chibi characters)
   ---------------------------------------------------------------------------
   Everything on screen is drawn by code into small canvases — no image files.
   v2.1.0 keeps every sprite, layer and rule from v2.0.0 untouched and adds
   the moonlight atmosphere layers: two drifting silver moon-mist veils (one
   across the moon, one above the arena), a breathing glint on the moon's rim,
   a glossy white-gold gleam on every slash crescent and a mint glow along the
   star-bullet trail. Geometry, sprites, phases and palette values are unchanged.
   v2.0.0 keeps the 달토끼 별빛 검사 (48×64) · 은록 (84×92) sprites and the
   8-layer moonlight-forest parallax, and adds the forest minis (슬라임 ·
   도깨비불 · 버섯), the slingshot aim guide (arrow + dotted wall-bounce
   prediction), the star-bullet trail, slash crescents, shockwave rings and
   floating score numbers.
   Resolution: 180 × 280 art pixels (exactly half of the 360 × 560 stage), drawn
   with ctx.imageSmoothingEnabled = false and cached on off-screen canvases.

   References used for the art direction (see the PR / research note):
     · Hi-Bit era pixel art (Owlboy / D-Pad Studio blog, 2020) — modern lighting
       on a classic pixel grid.
     · Endesga 32 (ENDESGA, CC0) and Resurrect 64 (Kerrie Lake) palettes —
       hue-shifted ramps: cool shadows, warm highlights.
     · Night-sky rules: banded gradient with ordered (Bayer) dither only on the
       band seams, dithered moonlight halo rings, atmospheric-perspective
       parallax layers, fireflies on sine paths.

   Scene layers, back to front:
     sky → stars → moon (+halo) → far clouds → mountains → far forest →
     fog band → light shafts → mid forest (trees + shrine slab) → boss (은록) →
     projectiles + parry rings → arena ground (rune circle) → hero → particles →
     foreground ferns
   Phases swap the whole palette (달빛 고요 → 오로라 장막 → 월식); the game
   cross-fades between two cached phase sets.
   --------------------------------------------------------------------------- */
(function (root) {
  'use strict';

  var W = 180, H = 280;

  /* ---------- geometry shared with game.js ---------- */
  var GEO = {
    W: W, H: H,
    moon: { x: 128, y: 46, r: 17 },
    bossX: 90, bossFootY: 141, bossW: 84, bossH: 92,
    bossHit: { x: 90, y: 104, r: 28 },
    heroX: 90, heroFootY: 247, heroW: 48, heroH: 64,
    home: { x: 90, y: 212 },
    field: { l: 16, r: 164, t: 26, b: 232 },
    ringX: 90, ringY: 226,
    shrine: { x0: 44, x1: 136, top: 141 },
    groundY: 242
  };

  /* ---------- tiny helpers ---------- */
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return { c: c, g: g, w: w, h: h };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, t) { t = clamp(t, 0, 1); t = t * t * (3 - 2 * t); return a + (b - a) * t; }

  var _cache = {};
  function rgb(hex) {
    if (_cache[hex]) return _cache[hex];
    var h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    var v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    _cache[hex] = v;
    return v;
  }
  function mix(a, b, t) {
    var A = rgb(a), B = rgb(b);
    function h2(n) { var s = Math.round(clamp(n, 0, 255)).toString(16); return s.length < 2 ? '0' + s : s; }
    return '#' + h2(lerp(A[0], B[0], t)) + h2(lerp(A[1], B[1], t)) + h2(lerp(A[2], B[2], t));
  }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function bayer(x, y) { return (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16; }
  function hash2(x, y) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function px(g, x, y, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
  function rect(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

  /* ---------- SDF shapes (for the hand-tuned hi-bit sprites) ---------- */
  function sdfEllipse(x, y, cx, cy, rx, ry, rot) {
    var dx = x - cx, dy = y - cy;
    if (rot) {
      var c = Math.cos(rot), s = Math.sin(rot);
      var tx = dx * c + dy * s, ty = -dx * s + dy * c;
      dx = tx; dy = ty;
    }
    var k = Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
    return (k - 1) * Math.min(rx, ry);
  }
  function sdfCapsule(x, y, x1, y1, x2, y2, r1, r2) {
    var vx = x2 - x1, vy = y2 - y1;
    var L2 = vx * vx + vy * vy || 0.0001;
    var t = clamp(((x - x1) * vx + (y - y1) * vy) / L2, 0, 1);
    var dx = x - (x1 + vx * t), dy = y - (y1 + vy * t);
    var rr = r1 + (r2 - r1) * t;
    return Math.sqrt(dx * dx + dy * dy) - rr;
  }
  function shapeSdf(s, x, y) {
    if (s.k === 'e') return sdfEllipse(x, y, s.x, s.y, s.rx, s.ry, s.rot || 0);
    return sdfCapsule(x, y, s.x1, s.y1, s.x2, s.y2, s.r1, s.r2 === undefined ? s.r1 : s.r2);
  }
  function shapeInk(s) { return s.ink || '#16132a'; }

  /* Paint a list of shapes into a canvas as shaded pixel art.
     Light L comes from the upper right (the moon). Each shape carries a ramp
     (dark → light). Tones are picked with a 4×4 Bayer nudge so band seams
     dither instead of stepping, and the silhouette gets a 1px coloured ink. */
  function paintShapes(g, w, h, shapes, opt) {
    opt = opt || {};
    var Lx = opt.lx === undefined ? 0.56 : opt.lx;
    var Ly = opt.ly === undefined ? -0.66 : opt.ly;
    var Lz = 0.50;
    function evalAt(x, y) {
      var best = 1e9, bi = -1, inside = -1, dIn = 0;
      for (var i = 0; i < shapes.length; i++) {
        if (shapes[i].skip) continue;
        var d = shapeSdf(shapes[i], x, y);
        if (d < 0) { inside = i; dIn = d; }   // painter's order: later shapes sit on top
        if (d < best) { best = d; bi = i; }
      }
      if (inside >= 0) return [dIn, inside];
      return [best, bi];
    }
    var img = opt.keep ? g.getImageData(0, 0, w, h) : g.createImageData(w, h), data = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var e = evalAt(x, y), d = e[0], si = e[1];
        if (si < 0) continue;
        var i4 = (y * w + x) * 4;
        if (d >= 0) {
          // outline band: 1px just outside the silhouette
          if (d < 1.05 && !shapes[si].noInk) {
            var ink = rgb(shapeInk(shapes[si]));
            data[i4] = ink[0]; data[i4 + 1] = ink[1]; data[i4 + 2] = ink[2]; data[i4 + 3] = 255;
          }
          continue;
        }
        var s = shapes[si], ramp = s.ramp;
        // form normal: each blob is shaded like a rounded volume (lit from the
        // upper right, where the moon sits) instead of a flat silhouette
        var nx, ny, nz, lam;
        if (s.k === 'e') {
          var ddx = x - s.x, ddy = y - s.y;
          if (s.rot) { var cr = Math.cos(s.rot), sr = Math.sin(s.rot); var tmx = ddx * cr + ddy * sr, tmy = -ddx * sr + ddy * cr; ddx = tmx; ddy = tmy; }
          nx = ddx / s.rx; ny = ddy / s.ry;
          var l2 = nx * nx + ny * ny;
          nz = Math.sqrt(Math.max(0, 1 - Math.min(1, l2)));
          lam = nx * 0.52 + ny * (-0.62) + nz * 0.58;         // -1..1
        } else {
          var vx = s.x2 - s.x1, vy = s.y2 - s.y1, vL = vx * vx + vy * vy || 1;
          var tt = clamp(((x - s.x1) * vx + (y - s.y1) * vy) / vL, 0, 1);
          var cx0 = s.x1 + vx * tt, cy0 = s.y1 + vy * tt;
          var rx0 = x - cx0, ry0 = y - cy0, rl = Math.sqrt(rx0 * rx0 + ry0 * ry0) || 1;
          nx = rx0 / rl; ny = ry0 / rl;
          lam = nx * 0.52 + ny * (-0.62) + 0.3;
        }
        var t = clamp(0.5 + 0.66 * lam, 0, 1);
        var edge = -d;
        if (edge < 1.6 && lam > 0.2) t = Math.max(t, 0.9);       // rim light arc
        if (edge < 1.25 && lam < -0.35) t = Math.min(t, 0.14);   // deep shadow side
        if (s.tone !== undefined) t = s.tone;
        var n = ramp.length;
        var idx = Math.floor(t * (n - 1) + 0.5 + (bayer(x, y) - 0.5) * (s.dither === undefined ? 0.55 : s.dither));
        idx = clamp(idx, 0, n - 1);
        var c = rgb(ramp[idx]);
        data[i4] = c[0]; data[i4 + 1] = c[1]; data[i4 + 2] = c[2]; data[i4 + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }

  /* ======================================================================
     PALETTES — one set per phase (Resurrect 64 / Endesga 32 colours + mixes)
     ====================================================================== */
  var PH = [
    { /* 0 · 달빛 고요 — Moonlit Grove */
      key: 'grove',
      sky: ['#1b1733', '#242148', '#2c2d5e', '#35407d', '#2e5c8c', '#24707e'],
      skyY: [0, 16, 44, 76, 102, 120, 138],
      starA: 1,
      moon: { type: 'disc', ramp: ['#b07a66', '#c98f6a', '#e0aa78', '#f3c98e', '#fbe5b8', '#fffbe8'],
              craters: ['#c98f6a', '#e0aa78'], halo: ['#4d65b4', '#4d9be6', '#8fd3ff'] },
      depth: ['#1a2244', '#151d3a', '#10172f', '#0c1226', '#090e1e'],
      cloud: { body: '#3e4480', hi: '#8fa9e6', shade: '#2b2f5e', a: 230 },
      cloudNear: { body: '#23264f', hi: '#6f93d8', shade: '#1b1d3d', a: 240 },
      mount: '#3a3f70', mountLit: '#7f9ad8', snow: '#c7dcd0',
      farTree: '#263257', farTreeLit: '#4d6a9a',
      fog: '#5a7fb0',
      treeDark: '#171c33', treeMid: '#232f54', treeRim: '#5478b8',
      leafDark: '#162a3b', leafMid: '#235257', leafRim: '#4fa898',
      stone: '#30345c', stoneLit: '#93a8e2', stoneDark: '#1d1f3c', stoneMid: '#4a5285',
      moss: ['#14504a', '#1e7a5f', '#3fb57c', '#a2a947'], mossHi: '#d5e04b',
      rune: '#8ff8e2', runeDim: '#30e1b9',
      shaft: '#8fd3ff', shaftA: 0.3,
      fg: '#0f1228', fgRim: '#3fbfa9',
      firefly: ['#fbff86', '#fee761', '#8ff8e2', '#d5e04b'],
      boss: {
        fur: ['#5e5b98', '#8683be', '#b0adde', '#d3d1f1', '#edecff', '#ffffff'],
        furLight: ['#8f8cc6', '#b6b4e0', '#dcdaf6', '#f5f4ff', '#ffffff'],
        muzzle: ['#a896b8', '#d8c4cc', '#f6e6d8', '#fffaf2'],
        antler: ['#7a5a3a', '#b9824a', '#e3ad58', '#f7cf7e', '#ffe8a8', '#fff8dc'],
        antlerTip: ['#0eaf9b', '#30e1b9', '#8ff8e2', '#ffffff'],
        innerEar: ['#a85c80', '#d67d9c', '#ffa9c0', '#ffd6e0'],
        eye: ['#f79617', '#f9c22b', '#fee761', '#fbff86', '#ffffff'],
        eyeDark: '#2a1c38',
        gem: ['#0b5e65', '#0b8a8f', '#30e1b9', '#8ff8e2', '#ffffff'],
        flower: ['#c34f78', '#ff7fa0', '#ffb8c8', '#ffffff'],
        nose: '#241f3c', noseHi: '#9a98d0',
        rune: ['#30e1b9', '#8ff8e2', '#ffffff'],
        ink: '#16142f'
      }
    },
    { /* 1 · 오로라 장막 — Aurora Veil */
      key: 'aurora',
      sky: ['#151530', '#1b2a48', '#1e4257', '#0a606c', '#0b7f78', '#22938a'],
      skyY: [0, 14, 44, 78, 104, 122, 138],
      starA: 0.85,
      aurora: { cols: ['#0b5e65', '#0eaf9b', '#30e1b9', '#8ff8e2', '#a884f3'],
                curtains: [
                  { base: 46, amp: 9, f: 0.045, ph: 0.4, tilt: -16, tall: 15, maxY: 96, a: 0.62, sf: 0.33, sph: 1.2, c0: 1 },
                  { base: 62, amp: 7, f: 0.062, ph: 2.1, tilt: 8, tall: 11, maxY: 104, a: 0.5, sf: 0.41, sph: 0.3, c0: 2 },
                  { base: 34, amp: 6, f: 0.03, ph: 4.0, tilt: 14, tall: 9, maxY: 70, a: 0.36, sf: 0.27, sph: 2.6, c0: 4 }
                ] },
      moon: { type: 'disc', ramp: ['#4d65b4', '#5f86c8', '#7fb0dc', '#a8d4e4', '#d2eee8', '#f6fffb'],
              craters: ['#5f86c8', '#7fb0dc'], halo: ['#0b8a8f', '#30e1b9', '#8ff8e2'] },
      depth: ['#11232f', '#0e1d28', '#0b1722', '#09121c', '#070d16'],
      cloud: { body: '#2a5676', hi: '#8ff8e2', shade: '#1f4058', a: 220 },
      cloudNear: { body: '#1b3a54', hi: '#5fd8c8', shade: '#16304a', a: 240 },
      mount: '#274a5e', mountLit: '#4fc0b0', snow: '#c7dcd0',
      farTree: '#1b3d4e', farTreeLit: '#2f9f9c',
      fog: '#4fc0b0',
      treeDark: '#12222e', treeMid: '#1c3d4a', treeRim: '#3ec7ae',
      leafDark: '#0f2a33', leafMid: '#1b5e56', leafRim: '#5fe0b5',
      stone: '#223d4e', stoneLit: '#7fe3d0', stoneDark: '#152a38', stoneMid: '#356b78',
      moss: ['#0b5e65', '#0e8a7f', '#1ebc73', '#91db69'], mossHi: '#cddf6c',
      rune: '#8ff8e2', runeDim: '#30e1b9',
      shaft: '#8ff8e2', shaftA: 0.26,
      fg: '#0d1d24', fgRim: '#30e1b9',
      firefly: ['#8ff8e2', '#30e1b9', '#fbff86', '#8fd3ff'],
      boss: {
        fur: ['#3a7688', '#5da2b0', '#88c6cc', '#b2e2e2', '#d8f5f0', '#ffffff'],
        furLight: ['#62a6b2', '#8ccbd0', '#b8eae8', '#e0faf6', '#ffffff'],
        muzzle: ['#5f9aa0', '#a8d6cc', '#e0f4e4', '#fbfff4'],
        antler: ['#6a5a3a', '#a98a4a', '#e3b85a', '#f7d87e', '#ffe9a8', '#fff8dc'],
        antlerTip: ['#0eaf9b', '#30e1b9', '#8ff8e2', '#ffffff'],
        innerEar: ['#a85c80', '#d67d9c', '#ffa9c0', '#ffd6e0'],
        eye: ['#0b8a8f', '#0eaf9b', '#30e1b9', '#8ff8e2', '#ffffff'],
        eyeDark: '#0f2a36',
        gem: ['#0b5e65', '#0b8a8f', '#30e1b9', '#8ff8e2', '#ffffff'],
        flower: ['#c34f78', '#ff7fa0', '#ffb8c8', '#ffffff'],
        nose: '#14343e', noseHi: '#8ccbd0',
        rune: ['#30e1b9', '#8ff8e2', '#ffffff'],
        ink: '#0f1c2a'
      }
    },
    { /* 2 · 월식 — Eclipse */
      key: 'eclipse',
      sky: ['#281a2a', '#351f31', '#47223a', '#64283d', '#843634', '#a03f2b', '#b84a2c'],
      skyY: [0, 16, 42, 70, 94, 112, 126, 140],
      starA: 0.5,
      moon: { type: 'eclipse', ring: ['#ea4f36', '#f79617', '#f9c22b', '#fbff86', '#ffffff'],
              disc: ['#2e222f', '#3a2639', '#45293f'], halo: ['#7a3045', '#b33831', '#ea4f36'] },
      depth: ['#2a182a', '#21131f', '#1a0e1a', '#140b16', '#0f0812'],
      cloud: { body: '#5a2f45', hi: '#f9c22b', shade: '#3e2034', a: 220 },
      cloudNear: { body: '#331a2e', hi: '#ea7a3a', shade: '#241122', a: 240 },
      mount: '#45293f', mountLit: '#b3583a', snow: '#fca790',
      farTree: '#3a2038', farTreeLit: '#8a3c34',
      fog: '#a8523c',
      treeDark: '#1f1526', treeMid: '#35203a', treeRim: '#b3583a',
      leafDark: '#1d1322', leafMid: '#4a2438', leafRim: '#d0663a',
      stone: '#3a2438', stoneLit: '#e08a5a', stoneDark: '#241522', stoneMid: '#5c3444',
      moss: ['#4c3e24', '#676633', '#a2a947', '#d5e04b'], mossHi: '#fbff86',
      rune: '#f9c22b', runeDim: '#ea4f36',
      shaft: '#f9c22b', shaftA: 0.2,
      fg: '#1a1020', fgRim: '#c3552e',
      firefly: ['#f9c22b', '#f79617', '#fca790', '#fbff86'],
      boss: {
        fur: ['#8a4a66', '#b56e86', '#d896a4', '#f2bfbf', '#ffe3d6', '#fffaf0'],
        furLight: ['#c07a8c', '#dfa0a8', '#f6ccd0', '#fff0e6', '#ffffff'],
        muzzle: ['#b07880', '#e8b8a4', '#fde0c4', '#fffaf0'],
        antler: ['#7a3a2a', '#b35a34', '#e88a3c', '#f9c22b', '#fee761', '#fff8d0'],
        antlerTip: ['#f79617', '#f9c22b', '#fee761', '#ffffff'],
        innerEar: ['#a85c80', '#d67d9c', '#ffa9c0', '#ffd6e0'],
        eye: ['#b33831', '#ea4f36', '#f79617', '#f9c22b', '#fee761'],
        eyeDark: '#3a1418',
        gem: ['#7a3045', '#b33831', '#f79617', '#fbff86', '#ffffff'],
        flower: ['#c34f78', '#ff7fa0', '#ffc8d4', '#ffffff'],
        nose: '#341420', noseHi: '#e6aea8',
        rune: ['#f9c22b', '#fee761', '#ffffff'],
        ink: '#1c1026'
      }
    }
  ];

  /* hero palette + character sprites (달토끼 별빛 검사 · 은록) are defined below in SPRITES */

  /* ======================================================================
     BACKGROUND BUILDERS
     ====================================================================== */
  function buildSky(pal) {
    var o = mk(W, H), img = o.g.createImageData(W, H), d = img.data;
    var bands = pal.sky, ys = pal.skyY, n = bands.length;
    var cols = bands.map(rgb);
    for (var y = 0; y < H; y++) {
      var bi = 0;
      while (bi < n - 1 && y >= ys[bi + 1]) bi++;
      for (var x = 0; x < W; x++) {
        var c = cols[bi];
        if (bi < n - 1) {
          var dTo = ys[bi + 1] - y;
          if (dTo <= 3) {
            var p = dTo === 1 ? 0.78 : (dTo === 2 ? 0.5 : 0.24);
            if (bayer(x, y) < p) c = cols[bi + 1];
          }
        }
        var i = (y * W + x) * 4;
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      }
    }
    o.g.putImageData(img, 0, 0);
    if (pal.aurora) drawAurora(o.g, pal.aurora);
    return o.c;
  }

  function drawAurora(g, spec) {
    var img = g.getImageData(0, 0, W, H), d = img.data;
    var cols = spec.cols.map(rgb);
    for (var ci = 0; ci < spec.curtains.length; ci++) {
      var c = spec.curtains[ci];
      for (var x = 0; x < W; x++) {
        var cy = c.base + c.amp * Math.sin(x * c.f + c.ph) + c.tilt * (x / W) * 0.25 + c.tilt * 0.3;
        var stripe = 0.5 + 0.5 * Math.sin(x * c.sf + c.sph + Math.sin(x * 0.05 + ci) * 1.3);
        for (var dy = -c.tall; dy <= c.tall; dy++) {
          var yy = Math.round(cy) + dy;
          if (yy < 4 || yy >= c.maxY) continue;
          var fade = 1 - Math.abs(dy) / c.tall;
          fade = fade * fade;
          var a = fade * (0.35 + 0.65 * stripe) * c.a;
          if (bayer(x, yy) > a) continue;
          var lvl = fade > 0.72 ? c.c0 + 2 : (fade > 0.42 ? c.c0 + 1 : c.c0);
          var col = cols[clamp(lvl, 0, cols.length - 1)];
          var i = (yy * W + x) * 4;
          d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
        }
      }
    }
    g.putImageData(img, 0, 0);
  }

  /* moon sprite: 68 × 68 canvas, moon centred at (34, 34), disc r = 17 */
  function buildMoon(pal) {
    var S = 68, C = 34, R = 17, o = mk(S, S), img = o.g.createImageData(S, S), d = img.data;
    var m = pal.moon;
    var craters = [[-5, -4, 3.2], [4, 4, 2.6], [-2, 6, 2.0], [6, -5, 2.0], [-7, 2, 1.6]];
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var dx = x - C, dy = y - C, dist = Math.sqrt(dx * dx + dy * dy);
        var i = (y * S + x) * 4;
        if (m.type === 'eclipse') {
          var dr = m.disc.map(rgb), rr = m.ring.map(rgb);
          if (dist <= R) {
            var tt = clamp(0.5 + (dx / R) * 0.3 + (-dy / R) * 0.3, 0, 1);
            var di = clamp(Math.floor(tt * (dr.length - 1) + 0.5 + (bayer(x, y) - 0.5)), 0, dr.length - 1);
            // inner limb glow near the ring
            if (dist > R - 2.6) di = Math.min(dr.length - 1, di + 1);
            var dc = dr[di];
            d[i] = dc[0]; d[i + 1] = dc[1]; d[i + 2] = dc[2]; d[i + 3] = 255;
          } else if (dist <= R + 1.8) {
            var cR = rr[clamp(Math.floor((R + 1.8 - dist) / 1.8 * rr.length + 0.4), 0, rr.length - 1)];
            d[i] = cR[0]; d[i + 1] = cR[1]; d[i + 2] = cR[2]; d[i + 3] = 255;
          } else if (dist <= R + 9) {
            var f = 1 - (dist - R - 1.8) / 7.2;
            var lv = f > 0.5 ? 2 : (f > 0.25 ? 1 : 0);
            if (bayer(x, y) < f * 0.62) {
              var hc = rgb(m.halo[lv]);
              d[i] = hc[0]; d[i + 1] = hc[1]; d[i + 2] = hc[2]; d[i + 3] = 150;
            }
          }
          continue;
        }
        if (dist <= R) {
          var ramp = m.ramp.map(rgb), cr = m.craters.map(rgb);
          var nx = dx / R, ny = dy / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          var lam = nx * 0.42 + ny * (-0.58) + nz * 0.70;
          var t = clamp(0.5 + 0.6 * lam, 0, 1);
          var idx = clamp(Math.floor(t * (ramp.length - 1) + 0.5 + (bayer(x, y) - 0.5) * 0.7), 0, ramp.length - 1);
          for (var k = 0; k < craters.length; k++) {
            var cc = craters[k], cdx = dx - cc[0], cdy = dy - cc[1], cd = Math.sqrt(cdx * cdx + cdy * cdy);
            if (cd < cc[2]) {
              idx = clamp(idx - 1, 0, ramp.length - 1);
              if (cd > cc[2] - 1.1 && (cdx * 0.5 - cdy * 0.6) > 0) idx = clamp(idx + 1, 0, ramp.length - 1);
            } else if (cd < cc[2] + 1 && (cdx * 0.5 - cdy * 0.6) > 0) {
              idx = clamp(idx + 1, 0, ramp.length - 1);  // sunlit crater rim
            }
          }
          var c = ramp[idx];
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
        } else if (dist > R && dist <= R + 11) {
          var f2 = 1 - (dist - R) / 11;
          var lvl = f2 > 0.62 ? 2 : (f2 > 0.34 ? 1 : 0);
          var prob = f2 > 0.62 ? 0.62 : (f2 > 0.34 ? 0.46 : 0.3);
          if (bayer(x, y) < prob) {
            var h = rgb(m.halo[lvl]);
            d[i] = h[0]; d[i + 1] = h[1]; d[i + 2] = h[2]; d[i + 3] = lvl === 2 ? 190 : (lvl === 1 ? 140 : 95);
          }
        }
      }
    }
    o.g.putImageData(img, 0, 0);
    if (m.type === 'eclipse') {
      // Baily's beads: two bright flares on the corona ring
      var bead = function (bx, by) {
        rect(o.g, C + bx - 1, C + by - 1, 3, 3, '#ffffff');
        rect(o.g, C + bx - 2, C + by, 5, 1, '#fbff86');
        rect(o.g, C + bx, C + by - 2, 1, 5, '#fbff86');
      };
      bead(-12, -12); bead(13, 9);
    }
    return o.c;
  }

  function buildCloud(puffs, w, h, col) {
    var o = mk(w, h), img = o.g.createImageData(w, h), d = img.data;
    var cHi = rgb(col.hi), cBody = rgb(col.body), cShade = rgb(col.shade);
    function inside(x, y) {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      for (var i = 0; i < puffs.length; i++) {
        var p = puffs[i];
        var dx = (x + 0.5 - p[0]) / p[2], dy = (y + 0.5 - p[1]) / p[3];
        if (dx * dx + dy * dy <= 1) return true;
      }
      return false;
    }
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (!inside(x, y)) continue;
        var c = cBody;
        var top = !inside(x, y - 1) || !inside(x, y - 2);
        var bot = !inside(x, y + 1) || !inside(x, y + 2);
        var right = !inside(x + 1, y);
        if (bot) c = cShade;
        else if (top || right) c = cHi;
        // soften: ditch the darkest rim pixel at the very edge so the cloud melts into the sky
        if ((x === 0 || x === w - 1) && bayer(x, y) < 0.5) continue;
        var i = (y * w + x) * 4;
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = col.a;
      }
    }
    o.g.putImageData(img, 0, 0);
    return o.c;
  }

  var CLOUD_A = [[10, 17, 7, 4], [16, 13, 8, 5], [26, 12, 10, 6], [38, 14, 9, 5], [48, 16, 8, 4], [20, 19, 14, 2.4], [38, 19, 14, 2.4], [6, 19, 6, 2]];
  var CLOUD_B = [[14, 20, 9, 5], [24, 15, 11, 7], [40, 14, 12, 7], [56, 17, 10, 5], [68, 19, 8, 4], [28, 22, 20, 3], [56, 22, 18, 3], [8, 22, 8, 2.4]];
  var CLOUD_C = [[8, 8, 5, 2.6], [16, 7, 6, 3], [26, 8, 5, 2.4], [18, 10, 12, 1.8]];
  var CLOUD_D = [[10, 24, 9, 5], [22, 19, 11, 7], [36, 17, 11, 7], [48, 21, 9, 5], [58, 24, 8, 4], [26, 26, 18, 3], [46, 26, 16, 3], [4, 26, 8, 2.4]];

  /* mountains: canvas 180 × 52 drawn with its bottom at world y 162 */
  function buildMountains(pal) {
    var MW = W, MH = 52, o = mk(MW, MH), g = o.g;
    var ridge = new Array(MW);
    for (var x = 0; x < MW; x++) {
      var h = 16 + 9 * Math.sin(x * 0.043 + 1.1) + 5.5 * Math.sin(x * 0.11 + 0.3) + 2.6 * Math.sin(x * 0.23 + 2.0) + 1.3 * Math.sin(x * 0.51 + 0.7);
      ridge[x] = Math.max(4, Math.round(MH - h));
    }
    for (var xx = 0; xx < MW; xx++) {
      var top = ridge[xx];
      for (var y = top; y < MH; y++) {
        var c = pal.mount;
        var dEnd = y - top;
        // lit facet on slopes that face the moon (ridge dropping to the right)
        var lit = xx < MW - 1 && ridge[xx + 1] > top;
        if (dEnd < 1) c = lit ? pal.mountLit : pal.snow;
        else if (dEnd < 2 && lit) c = mix(pal.mount, pal.mountLit, 0.6);
        else if (dEnd < 5 && lit && bayer(xx, y) < 0.45 - dEnd * 0.08) c = mix(pal.mount, pal.mountLit, 0.5);
        else if (hash2(xx, y) < 0.05) c = mix(pal.mount, pal.sky[2], 0.25);
        px(g, xx, y, c);
      }
    }
    return o.c;
  }

  /* far forest: canvas 180 × 50, baseline world y 160 (local y 48) */
  function buildFarForest(pal) {
    var o = mk(W, 50), g = o.g, r = rng(4242);
    var base = 49;
    for (var i = 0; i < 44; i++) {
      var x = Math.floor(r() * W);
      var kind = r();
      if (kind < 0.62) {
        var h = 9 + Math.floor(r() * 15), half = 2 + Math.floor(r() * 3);
        for (var row = 0; row <= h; row++) {
          var hw = Math.max(0, Math.round((row / h) * half));
          rect(g, x - hw, base - h, 1 + hw * 2, 1, pal.farTree);
          if (row > 2 && row < h - 1) px(g, x + hw, base - h + row, pal.farTreeLit);
        }
        px(g, x, base - h - 1, pal.farTreeLit);
      } else {
        var br = 3 + Math.floor(r() * 4);
        for (var yy = -br; yy <= 0; yy++) {
          var hw2 = Math.round(Math.sqrt(Math.max(0, br * br - yy * yy)));
          rect(g, x - hw2, base - br + yy, 1 + hw2 * 2, 1, pal.farTree);
          if (yy < 0) px(g, x + hw2, base - br + yy, pal.farTreeLit);
        }
      }
    }
    // mist line at the foot
    for (var x2 = 0; x2 < W; x2++) {
      if (bayer(x2, 0) < 0.25) px(g, x2, base, pal.farTreeLit);
    }
    return o.c;
  }

  /* the misty depth below the horizon: dark banded gradient (world y 150–280)
     with a few distant trunk silhouettes so the glade reads as deep forest */
  function buildDepth(pal) {
    var DH = 130, o = mk(W, DH), img = o.g.createImageData(W, DH), d = img.data;
    var bands = pal.depth, n = bands.length, cols = bands.map(rgb);
    var ys = [0, 20, 46, 72, 98];
    for (var y = 0; y < DH; y++) {
      var bi = 0; while (bi < n - 1 && y >= ys[bi + 1]) bi++;
      for (var x = 0; x < W; x++) {
        var c = cols[bi];
        if (bi < n - 1) {
          var dTo = ys[bi + 1] - y;
          if (dTo <= 3) { var pr = dTo === 1 ? 0.75 : (dTo === 2 ? 0.5 : 0.25); if (bayer(x, y) < pr) c = cols[bi + 1]; }
        }
        var i = (y * W + x) * 4;
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      }
    }
    o.g.putImageData(img, 0, 0);
    var trunks = [[26, 54, 3], [58, 38, 2], [98, 30, 2], [118, 44, 3], [152, 50, 3], [170, 30, 2]];
    for (var k = 0; k < trunks.length; k++) {
      var tx = trunks[k][0], th = trunks[k][1], tw = trunks[k][2];
      for (var yy = 0; yy < th; yy++) {
        var ww = tw + ((yy % 11) < 4 ? 1 : 0);
        var col = mix(pal.depth[0], pal.farTree, 0.45 + 0.3 * (yy / th));
        for (var xx = 0; xx < ww; xx++) px(o.g, tx + xx, 90 - th + yy, col);
      }
    }
    return o.c;
  }

  /* mid forest: 180 × 280 with transparent middle for the boss.
     giant trunks frame the glade, canopy hangs from the top corners, and the
     mossy shrine slab (world y 141) carries the guardian. */
  function buildMid(pal) {
    var o = mk(W, H), g = o.g;

    function brushCapsule(x1, y1, x2, y2, r1, r2, col, litCol) {
      var minX = Math.floor(Math.min(x1 - r1, x2 - r2) - 1), maxX = Math.ceil(Math.max(x1 + r1, x2 + r2) + 1);
      var minY = Math.floor(Math.min(y1 - r1, y2 - r2) - 1), maxY = Math.ceil(Math.max(y1 + r1, y2 + r2) + 1);
      for (var y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
        for (var x = Math.max(0, minX); x <= Math.min(W - 1, maxX); x++) {
          var d = sdfCapsule(x, y, x1, y1, x2, y2, r1, r2);
          if (d > 0) continue;
          var c = col;
          if (litCol && d > -1.3 && hash2(x, y) < 0.55 && Math.abs(x - (x1 + x2) / 2) > 0) c = litCol;
          px(g, x, y, c);
        }
      }
    }

    function leafMass(cx, cy, rx, ry, litDir) {
      var r = rng((cx * 31 + cy * 17) | 0);
      for (var i = 0; i < 22; i++) {
        var a = r() * Math.PI * 2, rr = Math.sqrt(r());
        var ex = cx + Math.cos(a) * rx * rr, ey = cy + Math.sin(a) * ry * rr;
        var er = 3.2 + r() * 4.2;
        for (var y = Math.floor(ey - er * 0.8); y <= ey + er * 0.8; y++) {
          for (var x = Math.floor(ex - er); x <= ex + er; x++) {
            if (x < 0 || x >= W || y < 0 || y >= H) continue;
            var dx = (x - ex) / er, dy = (y - ey) / (er * 0.8);
            if (dx * dx + dy * dy > 1) continue;
            // light from above-right; each blob carries its own lit cap, with
            // only a slight per-pixel jitter so clusters stay cohesive
            var lit = (dx * litDir) * 0.5 + 0.5 - (dy * 0.55);
            var jit = (hash2(x, y) - 0.5) * 0.3;
            var c = (lit + jit) > 0.84 ? pal.leafRim : ((lit + jit) > 0.52 ? pal.leafMid : pal.leafDark);
            px(g, x, y, c);
          }
        }
      }
    }

    function trunk(xTop, wTop, xBot, wBot, y0, litSide) {
      for (var y = y0; y < H; y++) {
        var t = (y - y0) / (H - y0);
        var cx = lerp(xTop, xBot, t * t), w = lerp(wTop, wBot, t * t * 0.7 + t * 0.3);
        var xL = Math.round(cx - w / 2), xR = Math.round(cx + w / 2);
        for (var x = xL; x <= xR; x++) {
          if (x < 0 || x >= W) continue;
          var c = pal.treeDark;
          var edge = litSide > 0 ? xR - x : x - xL;
          if (edge <= 1) c = pal.treeMid;
          if (edge === 0 && hash2(x, y >> 1) < 0.62) c = pal.treeRim;
          // bark grooves
          if (edge > 2 && hash2(x >> 1, y) < 0.09) c = pal.treeMid;
          px(g, x, y, c);
        }
      }
    }

    /* canopy, far corners first */
    leafMass(7, 24, 24, 19, 1);
    leafMass(36, 6, 20, 9, 1);
    leafMass(173, 19, 24, 17, -1);
    leafMass(143, 4, 16, 8, -1);

    /* trunks */
    trunk(11, 11, 2, 30, 40, 1);
    trunk(169, 10, 178, 28, 36, -1);
    /* root flares */
    brushCapsule(10, 246, 40, 262, 5, 2, pal.treeDark, pal.treeMid);
    brushCapsule(170, 246, 140, 260, 5, 2, pal.treeDark, pal.treeMid);

    /* branches */
    var br = pal.treeDark, bm = pal.treeRim;
    brushCapsule(20, 62, 52, 40, 3.6, 1.8, br, bm);
    brushCapsule(17, 100, 46, 86, 3.2, 1.6, br, bm);
    brushCapsule(160, 96, 136, 82, 3.4, 1.6, br, bm);
    brushCapsule(163, 124, 138, 110, 3.0, 1.5, br, bm);
    brushCapsule(163, 48, 148, 34, 2.8, 1.4, br, bm);

    /* leaves at branch tips */
    leafMass(48, 34, 13, 8, 1);
    leafMass(42, 80, 11, 7, 1);
    leafMass(130, 82, 11, 7, -1);
    leafMass(132, 106, 10, 6, -1);
    leafMass(160, 32, 8, 6, -1);

    /* hanging vines */
    var vines = [[30, 50, 26], [58, 44, 20], [136, 76, 22], [124, 70, 16], [40, 88, 18], [150, 38, 16], [22, 108, 20]];
    for (var v = 0; v < vines.length; v++) {
      var vx = vines[v][0], vy = vines[v][1], vl = vines[v][2];
      for (var k = 0; k < vl; k++) {
        var sxp = Math.round(vx + Math.sin(k * 0.45 + v) * 1.8);
        px(g, sxp, vy + k, k % 5 === 0 ? pal.leafMid : pal.treeDark);
        if (k % 7 === 3) { px(g, sxp + 1, vy + k, pal.leafMid); px(g, sxp - 1, vy + k + 1, pal.leafDark); }
      }
    }

    /* shrine slab under the guardian (world y 141) */
    var sh = GEO.shrine;
    // hanging roots below the slab
    for (var rx = sh.x0 + 6; rx < sh.x1 - 4; rx += 7) {
      var rl = 3 + Math.floor(hash2(rx, 7) * 8);
      for (var ry = 0; ry < rl; ry++) px(g, rx + Math.round(Math.sin(ry * 0.7 + rx) * 1.2), sh.top + 10 + ry, ry > 1 ? pal.treeDark : pal.treeMid);
    }
    for (var sx = sh.x0; sx <= sh.x1; sx++) {
      var edgeD = Math.min(sx - sh.x0, sh.x1 - sx);
      var taper = edgeD < 6 ? Math.round((6 - edgeD) * 0.9) : 0;
      for (var sy = 0; sy < 11; sy++) {
        if (sy < taper - 3) continue;
        var cy = sh.top + sy;
        var c;
        if (sy === 0) c = pal.stoneLit;
        else if (sy === 1) c = (hash2(sx >> 1, 1) < 0.75) ? pal.stoneLit : pal.stone;
        else if (sy === 2) c = pal.stoneMid;
        else if (sy < 8) c = (hash2(sx >> 1, sy) < 0.12) ? pal.stoneMid : pal.stone;
        else c = (sy === 8 && hash2(sx, sy) < 0.6) ? pal.stoneMid : pal.stoneDark;
        px(g, sx, cy, c);
      }
    }
    // slab cracks
    [[62, 143, 6], [96, 145, 5], [118, 143, 4]].forEach(function (cr) {
      for (var i = 0; i < cr[2]; i++) px(g, cr[0] + i, cr[1] + (i % 2), pal.stoneDark);
    });
    // moss draping over the slab edges
    function mossPatch(cx, cy, rx, ry) {
      for (var y = Math.floor(cy - ry); y <= cy + ry; y++) {
        for (var x = Math.floor(cx - rx); x <= cx + rx; x++) {
          var dx = (x - cx) / rx, dy = (y - cy) / ry;
          if (dx * dx + dy * dy > 1) continue;
          if (bayer(x, y) < 0.2) continue;
          var h = hash2(x, y);
          var lit = 0.5 - dy * 0.5;
          var c2 = pal.moss[h > 0.7 + lit * 0.25 ? 3 : (h > 0.42 ? 2 : (h > 0.2 ? 1 : 0))];
          px(g, x, y, c2);
        }
      }
    }
    mossPatch(sh.x0 + 5, sh.top + 1, 8, 3.5);
    mossPatch(sh.x0 + 24, sh.top + 0, 6, 2.4);
    mossPatch(sh.x1 - 8, sh.top + 2, 9, 4);
    mossPatch(sh.x1 - 30, sh.top - 1, 5, 2.2);
    mossPatch(sh.x0 + 46, sh.top + 8, 5, 2);
    mossPatch(sh.x1 - 44, sh.top + 6, 4, 2.2);

    return o.c;
  }

  /* arena ground: canvas 180 × 44, drawn at world y 238 (top face at local y 4) */
  function buildGround(pal) {
    var GH = 44, o = mk(W, GH), g = o.g, r = rng(991);
    var top = 4;
    // front face bricks
    for (var y = top + 5; y < GH; y++) {
      var row = Math.floor((y - top - 5) / 6);
      var off = row % 2 ? 0 : 9;
      for (var x = 0; x < W; x++) {
        var bx = (x + off) % 18;
        var by = (y - top - 5) % 6;
        var c;
        if (by === 0) c = mix(pal.stone, pal.stoneLit, 0.28);
        else if (bx === 0) c = pal.stoneDark;
        else c = hash2(x >> 1, y) < 0.14 ? pal.stoneMid : pal.stoneDark;
        if (by !== 0 && bx !== 0 && hash2(x * 3, y) < 0.05) c = pal.stoneMid;
        px(g, x, y, c);
      }
    }
    // top face (stone surface)
    for (var y2 = top; y2 < top + 5; y2++) {
      for (var x2 = 0; x2 < W; x2++) {
        var h = hash2(x2 >> 1, y2 * 7);
        var c2 = y2 === top ? pal.stoneLit : (y2 === top + 1 ? (h < 0.5 ? pal.stoneLit : pal.stoneMid) : (h < 0.3 ? pal.stoneMid : pal.stone));
        if (y2 === top && hash2(x2, 3) < 0.22) c2 = pal.stone;
        px(g, x2, y2, c2);
      }
    }
    // cracks on top face
    [[30, top + 2, 5], [120, top + 3, 7], [72, top + 2, 4], [150, top + 2, 5]].forEach(function (cr) {
      for (var i = 0; i < cr[2]; i++) px(g, cr[0] + i, cr[1] + (i % 2 ? 0 : -0), pal.stoneDark);
    });
    // moss along the edge
    function moss(cx, rx, ry) {
      for (var y = Math.floor(top - ry); y <= top + ry + 1; y++) {
        for (var x = Math.floor(cx - rx); x <= cx + rx; x++) {
          if (x < 0 || x >= W) continue;
          var dx = (x - cx) / rx, dy = (y - top) / ry;
          if (dx * dx + dy * dy > 1) continue;
          if (bayer(x, y) < 0.18) continue;
          var h = hash2(x, y);
          px(g, x, y, pal.moss[h > 0.78 ? 3 : (h > 0.5 ? 2 : (h > 0.22 ? 1 : 0))]);
        }
      }
    }
    moss(12, 14, 4); moss(48, 8, 3); moss(146, 12, 4); moss(170, 12, 5); moss(108, 6, 2.4); moss(74, 5, 2.2);
    // grass tufts above the edge
    function tuft(cx, n, tall) {
      for (var i = 0; i < n; i++) {
        var gx = cx + (i - n / 2) * 1.5 + r() * 1.2;
        var gh = 2 + Math.floor(r() * tall);
        for (var k = 0; k < gh; k++) {
          var lean = Math.round(Math.sin(k * 0.6 + i) * 0.8);
          px(g, gx + lean, top - 1 - k, k === gh - 1 ? pal.moss[3] : (k === 0 ? pal.moss[0] : pal.moss[2]));
        }
      }
    }
    tuft(8, 5, 6); tuft(24, 4, 5); tuft(40, 5, 6); tuft(62, 3, 4); tuft(118, 3, 4); tuft(136, 5, 6); tuft(156, 5, 7); tuft(172, 5, 6);
    // little flowers
    [[14, top - 7], [44, top - 6], [160, top - 8], [168, top - 6]].forEach(function (fl) {
      px(g, fl[0], fl[1], pal.mossHi); px(g, fl[0] + 1, fl[1], pal.rune); px(g, fl[0], fl[1] + 1, pal.moss[2]);
    });
    // glow mushrooms at the sides
    function shroom(mx, cap) {
      rect(g, mx, top - 4, 1, 3, '#cddf6c');
      rect(g, mx - 1, top - 5, 3, 1, cap);
      px(g, mx, top - 6, cap);
    }
    shroom(52, '#f04f78'); shroom(57, '#f57d4a'); shroom(126, '#f04f78');
    return o.c;
  }

  /* foreground ferns: 180 × 280 transparent, bottom corners only */
  function buildFg(pal) {
    var o = mk(W, H), g = o.g, r = rng(303);
    function frond(x0, y0, ang, len, curve, thick) {
      var x = x0, y = y0, a = ang;
      for (var i = 0; i < len; i++) {
        a += curve;
        x += Math.cos(a); y += Math.sin(a);
        if (y < 0 || y >= H || x < 0 || x >= W) continue;
        var col = i > len * 0.78 ? pal.fgRim : pal.fg;
        if (i % 9 === 4 && thick) { px(g, x + 1, y, pal.fg); px(g, x - 1, y, pal.fg); }
        px(g, x, y, col);
        if (thick && i < len * 0.7) px(g, x, y + 1, pal.fg);
        if (i % 6 === 2) { px(g, Math.round(x + Math.cos(a + 1.2) * 2), Math.round(y + Math.sin(a + 1.2) * 2), pal.fg); }
        if (i > len * 0.85 && i % 2 === 0) px(g, x, y - 1, pal.fgRim);
      }
    }
    var i;
    for (i = 0; i < 9; i++) frond(-2 + i * 4, 283, -1.05 - i * 0.12, 16 + Math.floor(r() * 14), 0.045 + r() * 0.02, i % 2);
    for (i = 0; i < 9; i++) frond(182 - i * 4, 283, -2.09 + i * 0.12, 15 + Math.floor(r() * 14), -0.045 - r() * 0.02, i % 2);
    // a few tall blades reaching up the sides
    for (i = 0; i < 4; i++) frond(3 + i * 2, 280, -1.35 - i * 0.1, 26 + i * 4, 0.03, 0);
    for (i = 0; i < 4; i++) frond(177 - i * 2, 280, -1.79 + i * 0.1, 24 + i * 4, -0.03, 0);
    return o.c;
  }

  /* light shafts from the moon: 180 × 280 transparent, dithered */
  function buildShafts(pal) {
    var o = mk(W, H), img = o.g.createImageData(W, H), d = img.data;
    var ox = GEO.moon.x, oy = GEO.moon.y, c = rgb(pal.shaft);
    var beams = [[1.92, 2.08, 0.36], [1.42, 1.53, 0.28], [2.32, 2.4, 0.22]];
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var dx = x - ox, dy = y - oy;
        if (dy <= 6) continue;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 26 || dist > 210) continue;
        var ang = Math.atan2(dy, dx);
        for (var b = 0; b < beams.length; b++) {
          var bm = beams[b];
          if (ang >= bm[0] && ang <= bm[1]) {
            var mid = (bm[0] + bm[1]) / 2, half = (bm[1] - bm[0]) / 2;
            var e = 1 - Math.abs(ang - mid) / half;
            var a = (1 - dist / 210) * e * bm[2] * pal.shaftA;
            if (bayer(x, y) < a) {
              var i = (y * W + x) * 4;
              d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 40;
            }
          }
        }
      }
    }
    o.g.putImageData(img, 0, 0);
    return o.c;
  }

  /* fog strip 180 × 36 (tileable across x) */
  function buildFog(pal) {
    var FH = 36, o = mk(W, FH), img = o.g.createImageData(W, FH), d = img.data, c = rgb(pal.fog);
    for (var y = 0; y < FH; y++) {
      var shape = Math.sin(Math.PI * y / FH);
      for (var x = 0; x < W; x++) {
        var n = 0.5 + 0.3 * Math.sin(2 * Math.PI * (x / W) * 2 + 1.1) + 0.2 * Math.sin(2 * Math.PI * (x / W) * 5 + y * 0.2);
        var a = shape * n * 0.55;
        if (bayer(x, y) < a) {
          var i = (y * W + x) * 4;
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 120;
        }
      }
    }
    o.g.putImageData(img, 0, 0);
    return o.c;
  }

  /* moon-mist band: a low, wide silver veil that drifts across the night */
  function buildMist(pal) {
    var MH = 44, o = mk(W, MH), img = o.g.createImageData(W, MH), d = img.data;
    var hex = (pal.key === 'aurora') ? pal.moon.halo[2] : (pal.key === 'eclipse' ? pal.moon.halo[1] : pal.moon.halo[2]);
    var c = rgb(hex);
    for (var y = 0; y < MH; y++) {
      var shape = Math.pow(Math.sin(Math.PI * y / MH), 1.35);
      for (var x = 0; x < W; x++) {
        var n = 0.5 + 0.28 * Math.sin(2 * Math.PI * (x / W) * 1.5 + 0.7) + 0.22 * Math.sin(2 * Math.PI * (x / W) * 3.5 + y * 0.16);
        var a = shape * n * 0.5;
        if (bayer(x, y) < a) {
          var i = (y * W + x) * 4;
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 104;
        }
      }
    }
    o.g.putImageData(img, 0, 0);
    return o.c;
  }

  /* ordered-dither radial glow sprite */
  function buildGlow(size, color) {
    var o = mk(size, size), img = o.g.createImageData(size, size), d = img.data, c = rgb(color), R = size / 2;
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var dx = x + 0.5 - R, dy = y + 0.5 - R, dist = Math.sqrt(dx * dx + dy * dy) / R;
        if (dist >= 1) continue;
        var f = Math.pow(1 - dist, 1.5);
        if (bayer(x, y) > f * 1.25 + 0.06) continue;
        var i = (y * size + x) * 4;
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = Math.round(clamp(f * 1.5, 0, 1) * 255);
      }
    }
    o.g.putImageData(img, 0, 0);
    return o.c;
  }

  /* ======================================================================
     SPRITES — 「달토끼 별빛 검사」 hero (48×64) · 수호신 은록 (84×92)
     Hand-built on the 1px grid with layered SDF blobs ("plush chibi" look):
     bright fills + a deep indigo ink outline, so both characters lift clean
     off the dark night forest and read at a glance.
     ====================================================================== */
  var HERO = {
    ink: '#1a1634',
    fur: ['#9a84c0', '#c2add6', '#e8d2d2', '#ffe8d0', '#fff5e4', '#ffffff'],
    furW: ['#a892c8', '#cfbade', '#f2dcd6', '#ffeede', '#fff8ec', '#ffffff'],
    earIn: ['#c46c8e', '#ea8aaa', '#ffb0c4', '#ffe0e8'],
    eye: '#1d1838', iris: ['#2f3f92', '#3d55b8', '#5f88e0'], shine: '#cfeeff',
    blush: '#ff9db0', blushHi: '#ffc6d2', blushHot: '#ff8aa4',
    nose: '#ff7f9a', noseD: '#c95a78', mouth: '#5a2f4a', mouthIn: '#7a2a46', tongue: '#ff8fa8',
    scarf: ['#6f1a36', '#b02c4c', '#e84462', '#ff6f80', '#ffa79e'],
    bell: ['#7a4a22', '#c07a2a', '#f0a83a', '#f9c22b', '#fee761', '#fff8d0'],
    tunic: ['#0f5a66', '#1a8e8e', '#2fc4ac', '#6eead0', '#b6fff0'],
    blade: ['#3d74b8', '#5fa8e8', '#93d8ff', '#cdf3ff', '#ffffff'],
    gold: ['#8a5a2a', '#c07a2a', '#e8a23a', '#f9c22b', '#fee761', '#fff8d0'],
    sweat: ['#8fd3ff', '#c8f4ff', '#ffffff']
  };
  var HW = 48, HH = 64, BW = 84, BH = 92;

  function fillEll(g, cx, cy, rx, ry, col) {
    for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        var dx = x - cx, dy = y - cy;
        if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) px(g, x, y, col);
      }
    }
  }
  function strokeSeg(g, x1, y1, x2, y2, th, col) {
    var vx = x2 - x1, vy = y2 - y1, L2 = vx * vx + vy * vy || 1, r2 = (th / 2) * (th / 2);
    for (var y = Math.floor(Math.min(y1, y2) - th); y <= Math.ceil(Math.max(y1, y2) + th); y++) {
      for (var x = Math.floor(Math.min(x1, x2) - th); x <= Math.ceil(Math.max(x1, x2) + th); x++) {
        var t = clamp(((x - x1) * vx + (y - y1) * vy) / L2, 0, 1);
        var dx = x - (x1 + vx * t), dy = y - (y1 + vy * t);
        if (dx * dx + dy * dy <= r2) px(g, x, y, col);
      }
    }
  }
  function star4(g, cx, cy, r, core, edge) {
    cx = Math.round(cx); cy = Math.round(cy);
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var m = Math.abs(dx) + Math.abs(dy);
      if (m > r) continue;
      px(g, cx + dx, cy + dy, m <= Math.max(0, r - 2) ? core : edge);
    }
  }

  /* ---------- hero: poses 'idle' (fr 0..3), 'guard', 'hit', 'win' ---------- */
  function buildHeroSprite(pose, fr) {
    var o = mk(HW, HH), g = o.g, A = HERO;
    var S = [];
    function E(x, y, rx, ry, ramp, extra) { var s = { k: 'e', x: x, y: y, rx: rx, ry: ry, ramp: ramp, ink: A.ink, dither: 0.18 }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); return s; }
    function C(x1, y1, x2, y2, r1, r2, ramp, extra) { var s = { k: 'c', x1: x1, y1: y1, x2: x2, y2: y2, r1: r1, r2: r2, ramp: ramp, ink: A.ink, dither: 0.18 }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); return s; }
    function stamp() { paintShapes(g, HW, HH, S, { keep: true }); S = []; }

    var glows = [];
    var tip = [44.5, 57.5];
    var idle = pose === 'idle';
    var bob = (idle && fr === 2) ? 1 : 0;          // 1px squash on the exhale frame
    var headDy = bob, bodyDy = bob;

    var earL = -0.13, earR = 0.13, earLy = 0, earRy = 0, earLen = 10.6;
    if (idle && fr === 1) { earL = -0.34; earLy = -0.6; earLen = 11.0; }   // left ear twitch
    if (idle && fr === 3) { earR = 0.34; earRy = -0.6; earLen = 11.0; }    // right ear twitch

    /* ---- 1. coral scarf tails (behind the body) ---- */
    if (pose === 'guard') {
      C(14.2, 43.2, 8.2, 44.6, 1.9, 1.4, A.scarf); C(8.2, 44.6, 2.6, 41.8, 1.4, 0.75, A.scarf);
      C(14.2, 44.0, 9.0, 47.6, 1.7, 1.2, A.scarf); C(9.0, 47.6, 4.0, 49.0, 1.2, 0.7, A.scarf);
    } else if (pose === 'win') {
      C(14.2, 42.8, 8.4, 40.4, 1.9, 1.4, A.scarf); C(8.4, 40.4, 2.4, 42.6, 1.4, 0.75, A.scarf);
      C(14.2, 43.6, 9.4, 41.0, 1.7, 1.2, A.scarf); C(9.4, 41.0, 4.4, 37.6, 1.2, 0.7, A.scarf);
    } else if (pose === 'hit') {
      C(14.2, 44.4, 9.0, 41.6, 1.9, 1.4, A.scarf); C(9.0, 41.6, 3.4, 42.8, 1.4, 0.75, A.scarf);
      C(14.2, 45.0, 9.8, 47.6, 1.7, 1.2, A.scarf); C(9.8, 47.6, 4.6, 46.4, 1.2, 0.7, A.scarf);
    } else {
      var wv = [0, 1.6, 0, -1.6][fr] || 0;
      C(14.2, 43.7, 9.0, 46.2 + wv * 0.5, 1.9, 1.35, A.scarf); C(9.0, 46.2 + wv * 0.5, 3.4, 44.6 + wv, 1.35, 0.75, A.scarf);
      C(14.2, 44.4, 10.0, 48.2 + wv * 0.3, 1.7, 1.2, A.scarf); C(10.0, 48.2 + wv * 0.3, 5.4, 49.8 + wv * 0.5, 1.2, 0.7, A.scarf);
    }
    stamp();

    /* ---- 2. round tail puff ---- */
    E(10.2, 52.8 + bob, 4.8, 4.5, A.furW); E(7.5, 55.4 + bob, 2.4, 2.2, A.furW);
    stamp();

    /* ---- 3. tall rabbit ears (cream outside, pink inside) ---- */
    if (pose === 'hit') {
      // ears bolt straight up and spread apart in surprise
      E(15.6, 11.6, 4.2, 11.4, A.fur, { rot: -0.07 });
      E(15.6, 13.2, 2.0, 7.8, A.earIn, { rot: -0.07, dither: 0, tone: 0.5 });
      E(32.4, 11.6, 4.2, 11.4, A.fur, { rot: 0.07 });
      E(32.4, 13.2, 2.0, 7.8, A.earIn, { rot: 0.07, dither: 0, tone: 0.5 });
    } else if (pose === 'guard') {
      E(15.8, 12.4, 4.3, 10.8, A.fur, { rot: -0.32 });
      E(15.8, 14.0, 2.0, 7.4, A.earIn, { rot: -0.32, dither: 0, tone: 0.5 });
      E(32.0, 12.4, 4.3, 10.8, A.fur, { rot: 0.36 });
      E(32.0, 14.0, 2.0, 7.4, A.earIn, { rot: 0.36, dither: 0, tone: 0.5 });
    } else if (pose === 'win') {
      E(16.4, 11.4, 4.3, 10.8, A.fur, { rot: -0.22 });
      E(16.4, 13.0, 2.0, 7.4, A.earIn, { rot: -0.22, dither: 0, tone: 0.5 });
      E(31.6, 11.4, 4.3, 10.8, A.fur, { rot: 0.22 });
      E(31.6, 13.0, 2.0, 7.4, A.earIn, { rot: 0.22, dither: 0, tone: 0.5 });
    } else {
      E(16.6, 12.2 + earLy, 4.3, earLen, A.fur, { rot: earL });
      E(16.6, 13.8 + earLy, 2.0, 7.2, A.earIn, { rot: earL, dither: 0, tone: 0.5 });
      E(31.4, 12.2 + earRy, 4.3, earLen, A.fur, { rot: earR });
      E(31.4, 13.8 + earRy, 2.0, 7.2, A.earIn, { rot: earR, dither: 0, tone: 0.5 });
    }
    stamp();

    /* ---- 4. little feet ---- */
    var fdy = (pose === 'win') ? -1 : 0;
    E(18.6, 60.0 + fdy, 3.5, 2.5, A.fur); E(29.4, 60.0 + fdy, 3.5, 2.5, A.fur);
    stamp();

    /* ---- 5. mint tunic body + golden hem + star emblem ---- */
    E(24, 50.6 + bodyDy, 9.3, 7.7, A.tunic);
    E(24, 55.6 + bodyDy, 10.8, 4.6, A.tunic);
    stamp();
    (function () {
      for (var y = 54; y <= 62; y++) for (var x = 8; x <= 40; x++) {
        var dx = (x - 24) / 10.0, dy = (y - (58.2 + bodyDy)) / 1.8;
        if (dx * dx + dy * dy > 1) continue;
        px(g, x, y, dx < -0.45 ? '#c07a2a' : (dx > 0.25 ? '#fee761' : '#f0a83a'));
      }
    })();
    star4(g, 24, 50 + bodyDy, 3, '#fff8d0', '#fee761');

    /* ---- 6. coral scarf band + knot ---- */
    E(24, 42.8 + headDy, 10.6, 3.0, A.scarf);
    E(14.8, 43.8 + headDy, 2.5, 2.5, A.scarf);
    stamp();
    /* golden bell hanging on the scarf */
    E(24, 45.8 + headDy, 2.3, 2.3, A.bell);
    stamp();
    px(g, 25, 44 + headDy, '#ffffff'); px(g, 25, 45 + headDy, '#fff8d0');
    px(g, 23, 46 + headDy, '#7a4a22'); px(g, 24, 46 + headDy, '#7a4a22');

    /* ---- 7. head (covers ear roots + scarf top) ---- */
    E(24, 31.4 + headDy, 13.4, 11.3, A.fur);
    E(11.8, 36.4 + headDy, 2.9, 2.7, A.fur);
    E(36.2, 36.4 + headDy, 2.9, 2.7, A.fur);
    stamp();

    /* ---- 8. face ---- */
    var exL = 18.4, exR = 29.6, ey = 32.4 + headDy;
    function glossyEye(cx, cy) {
      fillEll(g, cx, cy, 3.35, 4.25, A.eye);
      fillEll(g, cx, cy + 1.6, 2.3, 2.3, A.iris[1]);
      fillEll(g, cx, cy + 2.2, 1.5, 1.4, A.iris[2]);
      var hx0 = Math.round(cx) + 1, hy0 = Math.round(cy) - 3;
      rect(g, hx0, hy0, 2, 2, '#ffffff');            // big highlight
      px(g, Math.round(cx) - 2, Math.round(cy) + 2, A.shine);   // small highlight
      px(g, Math.round(cx) - 1, Math.round(cy) - 3, A.shine);
    }
    if (pose === 'hit') {
      // startled wide eyes: white discs with tiny pupils
      fillEll(g, 18.6, ey, 4.3, 4.8, A.eye); fillEll(g, 18.6, ey, 3.5, 4.0, '#ffffff');
      fillEll(g, 29.4, ey, 4.3, 4.8, A.eye); fillEll(g, 29.4, ey, 3.5, 4.0, '#ffffff');
      rect(g, 18, Math.round(ey), 2, 2, A.eye); px(g, 18, Math.round(ey) - 1, A.shine);
      rect(g, 29, Math.round(ey), 2, 2, A.eye); px(g, 29, Math.round(ey) - 1, A.shine);
    } else if (pose === 'win') {
      // happy ^ ^ eyes
      [exL, exR].forEach(function (cx) {
        var bx = Math.round(cx);
        rect(g, bx - 2, Math.round(ey) - 1, 5, 2, A.eye);
        px(g, bx - 3, Math.round(ey), A.eye); px(g, bx + 3, Math.round(ey), A.eye);
        px(g, bx - 3, Math.round(ey) + 1, A.eye); px(g, bx + 3, Math.round(ey) + 1, A.eye);
        px(g, bx - 1, Math.round(ey) - 2, A.eye); px(g, bx, Math.round(ey) - 2, A.eye); px(g, bx + 1, Math.round(ey) - 2, A.eye);
      });
    } else {
      glossyEye(exL, ey); glossyEye(exR, ey);
      if (pose === 'guard') {
        // determined brows for the parry swing
        strokeSeg(g, 15.2, 26.6 + headDy, 19.6, 27.8 + headDy, 1.25, '#4a3560');
        strokeSeg(g, 32.8, 26.6 + headDy, 28.4, 27.8 + headDy, 1.25, '#4a3560');
      }
    }
    // blush
    fillEll(g, 13.6, 37.3 + headDy, 2.7, 1.5, pose === 'hit' ? A.blushHot : A.blush);
    fillEll(g, 34.4, 37.3 + headDy, 2.7, 1.5, pose === 'hit' ? A.blushHot : A.blush);
    px(g, 14, 36 + headDy, A.blushHi); px(g, 35, 36 + headDy, A.blushHi);
    // nose + mouth
    var ny = Math.round(36.2 + headDy);
    if (pose === 'hit') {
      fillEll(g, 24, 38.6 + headDy, 2.5, 2.4, '#5a2f4a');
      fillEll(g, 24, 38.8 + headDy, 1.7, 1.6, A.mouthIn);
      fillEll(g, 24, 39.5 + headDy, 1.1, 0.8, A.tongue);
    } else if (pose === 'win') {
      px(g, 23, ny, A.nose); px(g, 24, ny, A.nose);
      fillEll(g, 24, 38.8 + headDy, 2.6, 1.9, '#5a2f4a');
      fillEll(g, 24, 39.2 + headDy, 1.7, 1.1, A.mouthIn);
    } else {
      px(g, 23, ny, A.nose); px(g, 24, ny, A.nose); px(g, 24, ny + 1, A.noseD);
      px(g, 22, ny + 2, A.mouth); px(g, 23, ny + 3, A.mouth); px(g, 24, ny + 2, A.mouth);
      px(g, 25, ny + 3, A.mouth); px(g, 26, ny + 2, A.mouth);
    }
    if (pose === 'hit') {
      // flying sweat drops
      px(g, 39, 19, '#bff5ff'); px(g, 39, 20, '#ffffff'); px(g, 40, 20, A.sweat[0]); px(g, 39, 21, A.sweat[0]);
      px(g, 7, 22, '#bff5ff'); px(g, 7, 23, '#ffffff'); px(g, 8, 23, A.sweat[0]);
    }

    /* ---- 9. arms + star sword (pose specific) ---- */
    if (pose === 'guard') {
      // light slash trail behind the blade
      (function () {
        var cx = 33.0, cy = 47.0, r0 = 11.5, a0 = 0.95, a1 = -1.45;
        var seen = {};
        for (var i = 0; i <= 80; i++) {
          var u = i / 80, a = a0 + (a1 - a0) * u;
          var taper = Math.sin(Math.PI * Math.min(1, u * 1.08));
          var th = 0.8 + r0 * 0.20 * taper;
          for (var rr = r0 - th; rr <= r0 + th * 0.3; rr += 0.45) {
            var x = Math.round(cx + Math.cos(a) * rr), y = Math.round(cy + Math.sin(a) * rr);
            var key = x + ',' + y;
            if (seen[key]) continue; seen[key] = 1;
            var f = (rr - (r0 - th)) / (th * 1.3);
            px(g, x, y, f > 0.7 ? '#ffffff' : (f > 0.42 ? '#cdf3ff' : '#8fe4ff'));
          }
        }
      })();
      // raised arm + sword pointing up-right
      C(31.2, 48.0, 34.2, 44.2, 2.2, 1.9, A.tunic);
      stamp();
      C(33.2, 45.0, 35.8, 42.2, 1.25, 1.25, A.gold, { ink: '#4a2a3a' });
      C(34.0, 42.6, 38.2, 43.8, 1.05, 1.05, A.gold, { ink: '#4a2a3a' });
      C(36.2, 39.8, 43.0, 28.7, 1.55, 0.6, A.blade);
      stamp();
      tip = [43.8, 27.4];
      star4(g, tip[0], tip[1], 3, '#ffffff', '#fbff86');
      glows.push(['gold', tip[0], tip[1], 0.7], ['mint', 39, 36, 0.35]);
      E(13.2, 48.2, 2.8, 3.0, A.fur); E(35.2, 43.4, 2.8, 2.9, A.fur);
      stamp();
    } else if (pose === 'win') {
      C(31.5, 46.2, 34.4, 40.4, 2.2, 1.9, A.tunic);
      C(16.2, 49.2, 13.8, 46.0, 2.2, 1.9, A.tunic);
      stamp();
      C(34.8, 39.8, 36.2, 36.4, 1.25, 1.25, A.gold, { ink: '#4a2a3a' });
      C(33.4, 36.6, 38.8, 35.9, 1.05, 1.05, A.gold, { ink: '#4a2a3a' });
      C(36.4, 35.4, 37.7, 22.6, 1.55, 0.6, A.blade);
      stamp();
      tip = [37.9, 20.6];
      star4(g, tip[0], tip[1], 4, '#ffffff', '#fbff86');
      star4(g, 44, 15, 2, '#ffffff', '#8ff8e2');
      star4(g, 30, 13, 2, '#ffffff', '#fee761');
      glows.push(['gold', tip[0], tip[1], 0.85], ['mint', 38, 30, 0.35]);
      E(12.8, 45.6, 2.8, 3.0, A.fur); E(35.4, 38.8, 2.8, 2.9, A.fur);
      stamp();
    } else if (pose === 'hit') {
      C(34.0, 46.8, 36.4, 44.4, 1.25, 1.25, A.gold, { ink: '#4a2a3a' });
      C(33.6, 44.8, 37.6, 46.4, 1.05, 1.05, A.gold, { ink: '#4a2a3a' });
      C(36.6, 43.8, 44.0, 37.8, 1.55, 0.6, A.blade);
      stamp();
      tip = [44.6, 37.0];
      star4(g, tip[0], tip[1], 2, '#ffffff', '#fee761');
      glows.push(['gold', tip[0], tip[1], 0.3]);
      E(12.6, 47.6, 2.8, 3.0, A.fur); E(35.0, 46.4, 2.8, 2.9, A.fur);
      stamp();
    } else {
      C(32.0, 47.2 + bodyDy, 34.6, 50.4 + bodyDy, 1.25, 1.25, A.gold, { ink: '#4a2a3a' });
      C(32.6, 50.9 + bodyDy, 36.6, 49.3 + bodyDy, 1.05, 1.05, A.gold, { ink: '#4a2a3a' });
      C(35.6, 51.0 + bodyDy, 43.8, 57.2 + bodyDy, 1.55, 0.6, A.blade);
      stamp();
      tip = [44.4, 57.6 + bodyDy];
      star4(g, tip[0], tip[1], 3, '#ffffff', '#fbff86');
      glows.push(['gold', tip[0], tip[1], 0.55], ['mint', 38, 52 + bodyDy, 0.25]);
      E(13.6, 50.6 + bodyDy, 2.8, 3.0, A.fur); E(34.0, 49.6 + bodyDy, 2.8, 2.9, A.fur);
      stamp();
    }
    return { c: o.c, glows: glows, tip: tip };
  }

  /* ---------- guardian 은록: phase pi, mood 'calm' | 'focus' | 'hurt' | 'roar' ---------- */
  function buildBossSprite(pi, mood) {
    var o = mk(BW, BH), g = o.g, p = PH[pi], B = p.boss;
    var S = [];
    function E(x, y, rx, ry, ramp, extra) { var s = { k: 'e', x: x, y: y, rx: rx, ry: ry, ramp: ramp, ink: B.ink, dither: 0.2 }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); return s; }
    function C(x1, y1, x2, y2, r1, r2, ramp, extra) { var s = { k: 'c', x1: x1, y1: y1, x2: x2, y2: y2, r1: r1, r2: r2, ramp: ramp, ink: B.ink, dither: 0.2 }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); return s; }
    function stamp() { paintShapes(g, BW, BH, S, { keep: true }); S = []; }

    /* ---- 1. golden starlight antlers (behind everything) ---- */
    var an = B.antler;
    C(33, 23, 26, 17, 3.2, 2.8, an); C(26, 17, 18, 12, 2.8, 2.4, an); C(18, 12, 10, 8, 2.4, 2.0, an); C(10, 8, 4, 5, 2.0, 1.3, an);
    C(27, 17, 24, 9, 2.3, 1.6, an); C(24, 9, 23, 3, 1.6, 1.0, an);
    C(19, 12, 15, 5, 1.8, 1.2, an); C(15, 5, 15, 1.5, 1.2, 0.8, an);
    C(51, 23, 58, 17, 3.2, 2.8, an); C(58, 17, 66, 12, 2.8, 2.4, an); C(66, 12, 74, 8, 2.4, 2.0, an); C(74, 8, 80, 5, 2.0, 1.3, an);
    C(57, 17, 60, 9, 2.3, 1.6, an); C(60, 9, 61, 3, 1.6, 1.0, an);
    C(65, 12, 69, 5, 1.8, 1.2, an); C(69, 5, 69, 1.5, 1.2, 0.8, an);
    /* cyan starlight tips */
    [[23, 4.0], [15, 2.4], [4.6, 5.4], [79.4, 5.4], [61, 4.0], [69, 2.4], [10.4, 8.4], [73.6, 8.4]].forEach(function (tp) {
      E(tp[0], tp[1], 1.9, 2.0, B.antlerTip, { dither: 0, tone: 0.55 });
    });
    stamp();

    /* star buds glowing at the tine tips */
    var buds = [[23, 3], [15, 1], [4, 4], [80, 4], [61, 3], [69, 1], [10, 8], [74, 8]];
    for (var b = 0; b < buds.length; b++) {
      star4(g, buds[b][0], buds[b][1], 2, '#ffffff', B.antlerTip[2]);
      px(g, buds[b][0], buds[b][1], '#ffffff');
    }
    /* blossoms + hanging moss on the antlers */
    var fl = B.flower;
    function bloom(fx, fy) {
      // 5-petal blossom (9×9) with a warm golden heart
      px(g, fx, fy, '#fff3b0'); px(g, fx - 1, fy, '#fff3b0'); px(g, fx, fy - 1, '#fff3b0'); px(g, fx - 1, fy - 1, '#fff3b0');
      px(g, fx - 3, fy - 1, fl[1]); px(g, fx - 4, fy - 1, fl[2]); px(g, fx - 3, fy, fl[0]); px(g, fx - 2, fy - 1, fl[1]);
      px(g, fx + 1, fy - 1, fl[1]); px(g, fx + 2, fy - 1, fl[2]); px(g, fx + 1, fy, fl[0]); px(g, fx + 2, fy, fl[1]);
      px(g, fx - 1, fy - 3, fl[1]); px(g, fx, fy - 3, fl[2]); px(g, fx - 1, fy - 4, fl[2]); px(g, fx, fy - 2, fl[1]);
      px(g, fx - 1, fy + 1, fl[1]); px(g, fx, fy + 2, fl[0]); px(g, fx - 1, fy + 2, fl[1]); px(g, fx - 2, fy + 1, fl[0]);
    }
    bloom(22, 13); bloom(62, 13); bloom(14, 9); bloom(70, 9);
    var ms = p.moss;
    var strands = [[15, 13, 4], [27, 19, 3], [55, 13, 4], [67, 18, 3], [8, 9, 3], [76, 9, 3]];
    for (var s = 0; s < strands.length; s++) {
      for (var k = 0; k < strands[s][2]; k++) px(g, strands[s][0], strands[s][1] + k, k === 0 ? ms[2] : ms[1]);
    }

    /* ---- 2. body / chest ---- */
    E(42, 74, 21, 18, B.fur);
    E(22, 70, 9.5, 8.5, B.fur); E(62, 70, 9.5, 8.5, B.fur);
    E(30, 85.5, 11, 7, B.fur); E(54, 85.5, 11, 7, B.fur); E(42, 86, 16, 7, B.fur);
    E(42, 62, 10, 9, B.fur);
    stamp();

    /* moss pads + glow mushrooms on the shoulders */
    E(19, 69, 7.5, 3.2, p.moss, { ink: '#0f2a2a' }); E(14, 73, 4.4, 2.6, p.moss, { ink: '#0f2a2a' });
    E(64, 68, 7.2, 3.2, p.moss, { ink: '#0f2a2a' }); E(69, 72, 4.4, 2.6, p.moss, { ink: '#0f2a2a' });
    stamp();
    C(20, 62.5, 20.5, 66.5, 1.1, 1.3, ['#966c6c', '#ab947a', '#fdcbb0'], { ink: '#3a2a3a' });
    E(20, 61.5, 3.6, 2.3, ['#7a3045', '#9e4539', '#ea4f36', '#f57d4a', '#fca790'], { ink: '#3a1a2a' });
    C(13, 65.5, 13.5, 68.5, 0.9, 1.1, ['#966c6c', '#ab947a', '#fdcbb0'], { ink: '#3a2a3a' });
    E(13, 64.5, 2.6, 1.8, ['#7a3045', '#9e4539', '#ea4f36', '#f57d4a'], { ink: '#3a1a2a' });
    stamp();
    /* chest fluff */
    E(42, 77, 9.5, 12.5, B.furLight);
    stamp();

    /* ---- 3. big fluffy neck ruff ---- */
    E(42, 55, 15.5, 9.5, B.furLight);
    E(26.5, 53, 9.5, 8.0, B.furLight);
    E(57.5, 53, 9.5, 8.0, B.furLight);
    E(18, 58, 6.2, 5.6, B.furLight);
    E(66, 58, 6.2, 5.6, B.furLight);
    E(31.5, 62, 7.5, 5.2, B.furLight);
    E(52.5, 62, 7.5, 5.2, B.furLight);
    E(42, 63.5, 8.5, 5.5, B.furLight);
    stamp();
    /* fluff lock ticks */
    (function () {
      var lc = B.fur[1];
      var locks = [[25, 56], [59, 56], [42, 59], [33, 64], [51, 64], [17, 60], [67, 60]];
      for (var i = 0; i < locks.length; i++) {
        var lx = locks[i][0], ly = locks[i][1];
        px(g, lx - 2, ly, lc); px(g, lx - 1, ly + 1, lc); px(g, lx, ly + 2, lc); px(g, lx + 1, ly + 1, lc); px(g, lx + 2, ly, lc);
      }
    })();

    /* ---- 4. big leaf ears ---- */
    E(18.6, 29.6, 9.6, 3.8, B.fur, { rot: 0.56 });
    E(18.6, 29.8, 6.4, 2.0, B.innerEar, { rot: 0.56, dither: 0, tone: 0.5 });
    E(65.4, 29.6, 9.6, 3.8, B.fur, { rot: -0.56 });
    E(65.4, 29.8, 6.4, 2.0, B.innerEar, { rot: -0.56, dither: 0, tone: 0.5 });
    stamp();

    /* ---- 5. head + cheeks ---- */
    E(42, 32, 16.4, 14.2, B.fur);
    E(27.8, 38.6, 4.4, 4.0, B.fur); E(56.2, 38.6, 4.4, 4.0, B.fur);
    E(42, 19.6, 5.0, 3.2, B.furLight, { dither: 0.1 });
    stamp();

    /* forehead jewel (diamond) */
    (function () {
      var gx = 42, gy = 22.5, gm = B.gem;
      for (var dy = -5; dy <= 5; dy++) {
        var half = Math.round((5 - Math.abs(dy)) * 0.72);
        for (var dx = -half; dx <= half; dx++) {
          var tt = (dx * 0.35 - dy * 0.42) / 3.8 + 0.5;
          var c = gm[clamp(Math.round(tt * (gm.length - 1) + (dx > 0 || dy < 0 ? 0.4 : -0.3)), 0, gm.length - 1)];
          px(g, gx + dx, gy + dy, c);
        }
      }
      px(g, gx + 1, gy - 3, '#ffffff'); px(g, gx + 2, gy - 2, '#ffffff');
    })();

    /* ---- 6. muzzle (lighter snout, own outline) ---- */
    E(42, 45.4, 7.4, 7.6, B.muzzle);
    stamp();

    /* nose (rounded triangle) */
    (function () {
      var nx = 42, ny = 39.0;
      var pat = ['..###..', '.#####.', '#######', '.#####.', '..###..'];
      for (var yy = 0; yy < pat.length; yy++) for (var xx = 0; xx < pat[yy].length; xx++) {
        if (pat[yy][xx] === '#') px(g, nx - 3 + xx, ny + yy, B.nose);
      }
      px(g, nx + 1, ny + 1, B.noseHi); px(g, nx + 2, ny + 1, B.noseHi);
    })();

    /* eyes by mood */
    var MB = B.eye, eDark = B.eyeDark;
    function irisEye(cx, cy, bright, prx, pry) {
      fillEll(g, cx, cy, 4.3, 5.1, B.ink);
      for (var dy = -6; dy <= 6; dy++) for (var dx = -5; dx <= 5; dx++) {
        var ex = dx / 3.6, ey = dy / 4.4;
        if (ex * ex + ey * ey > 1) continue;
        var tt = clamp(0.56 + (dy / 4.4) * 0.42 - (dx / 3.6) * 0.08 + (bright ? 0.22 : 0), 0, 1);
        var idx = clamp(Math.floor(tt * (MB.length - 1) + 0.5), 0, MB.length - 1);
        px(g, cx + dx, cy + dy, MB[idx]);
      }
      fillEll(g, cx, cy + 0.2, prx, pry, eDark);
      rect(g, cx + 1, cy - 4, 2, 2, '#ffffff');
      px(g, cx - 2, cy + 2, '#ffffff');
    }
    if (mood === 'focus') {
      irisEye(32.5, 33.2, true, 1.1, 2.0);
      irisEye(51.5, 33.2, true, 1.1, 2.0);
      strokeSeg(g, 26.5, 27.0, 35.0, 29.6, 1.8, B.ink);
      strokeSeg(g, 57.5, 27.0, 49.0, 29.6, 1.8, B.ink);
    } else if (mood === 'hurt') {
      strokeSeg(g, 29.2, 29.2, 35.0, 32.6, 1.8, B.ink); strokeSeg(g, 35.0, 32.6, 29.2, 36.0, 1.8, B.ink);
      strokeSeg(g, 54.8, 29.2, 49.0, 32.6, 1.8, B.ink); strokeSeg(g, 49.0, 32.6, 54.8, 36.0, 1.8, B.ink);
      strokeSeg(g, 28.0, 26.0, 33.0, 25.0, 1.4, B.fur[0]); strokeSeg(g, 56.0, 26.0, 51.0, 25.0, 1.4, B.fur[0]);
      px(g, 60, 40, '#bff5ff'); px(g, 60, 41, '#ffffff'); px(g, 61, 41, '#8fd3ff');
    } else if (mood === 'roar') {
      [32.5, 51.5].forEach(function (cx) {
        fillEll(g, cx, 32.6, 4.3, 5.0, B.ink); fillEll(g, cx, 32.6, 3.6, 4.3, MB[2]);
        fillEll(g, cx, 33.2, 2.7, 3.2, MB[3]);
        fillEll(g, cx, 33.0, 1.3, 2.0, eDark);
        rect(g, cx + 1, 29, 2, 2, '#ffffff');
        px(g, cx - 2, 35, '#ffffff');
      });
      strokeSeg(g, 27.0, 25.4, 34.0, 24.4, 1.6, B.ink); strokeSeg(g, 57.0, 25.4, 50.0, 24.4, 1.6, B.ink);
    } else {
      irisEye(32.5, 32.6, false, 1.5, 2.4);
      irisEye(51.5, 32.6, false, 1.5, 2.4);
      if (pi >= 1) {
        strokeSeg(g, 27.0, 26.4, 34.0, 25.6, 1.3, B.fur[0]);
        strokeSeg(g, 57.0, 26.4, 50.0, 25.6, 1.3, B.fur[0]);
      }
    }

    /* mouth by mood */
    function openMouth(rx, ry) {
      var mx = 42, my = 46.6;
      fillEll(g, mx, my, rx, ry, '#3a1830');
      fillEll(g, mx, my + ry * 0.45, rx * 0.66, ry * 0.5, '#ff7fa0');
      px(g, mx - 2, my - ry + 1, '#ffffff'); px(g, mx + 2, my - ry + 1, '#ffffff');
    }
    if (mood === 'hurt') {
      openMouth(2.4, 2.2);
    } else if (mood === 'roar') {
      openMouth(4.2, 3.4);
    } else if (mood === 'focus') {
      strokeSeg(g, 39.5, 45.6, 44.5, 45.6, 1.4, '#3a2c52');
      px(g, 42, 43, '#3a2c52'); px(g, 42, 44, '#3a2c52'); px(g, 42, 45, '#3a2c52');
    } else {
      px(g, 42, 43, '#3a2c52'); px(g, 42, 44, '#3a2c52');
      px(g, 40, 45, '#3a2c52'); px(g, 41, 46, '#3a2c52'); px(g, 42, 45, '#3a2c52'); px(g, 43, 46, '#3a2c52'); px(g, 44, 45, '#3a2c52');
      px(g, 42, 47, '#ffffff'); px(g, 43, 47, '#ffffff');
    }

    /* chest rune — small moon crescent */
    (function () {
      var rx = 42, ry = 76, rn = B.rune;
      var pts = [[0, -4], [-2, -3], [-3, -1], [-3, 1], [-2, 3], [0, 4], [2, 3], [3, 1], [1, 0], [2, -2], [-1, 0], [0, 0]];
      for (var i = 0; i < pts.length; i++) px(g, rx + pts[i][0], ry + pts[i][1], rn[i % 2]);
      rect(g, rx - 1, ry - 1, 2, 2, '#ffffff');
    })();

    return { c: o.c, buds: buds, eyes: [[32.5, 32.6], [51.5, 32.6]], jewel: [42, 22.5] };
  }

  /* projectiles */
  function buildOrb() {
    var S = 18, o = mk(S, S), img = o.g.createImageData(S, S), d = img.data, C = 9;
    var ramp = ['#0b3a4a', '#0b8a8f', '#30e1b9', '#8ff8e2', '#ffffff'];
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var dx = x + 0.5 - C, dy = y + 0.5 - C, dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 7.6) continue;
      var t = 1 - dist / 7.6;
      var idx = clamp(Math.floor(t * 4.2 + 0.6 + (bayer(x, y) - 0.5) * 0.7), 0, 4);
      var c = rgb(ramp[idx]);
      var i = (y * S + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    o.g.putImageData(img, 0, 0);
    // diamond sparkle crown
    rect(o.g, 8, 0, 2, 2, '#8ff8e2'); rect(o.g, 8, 16, 2, 2, '#30e1b9');
    return o.c;
  }
  function buildDart() {
    var S = 11, o = mk(S, S), img = o.g.createImageData(S, S), d = img.data, C = 5.5;
    var ramp = ['#0b5e65', '#0eaf9b', '#30e1b9', '#8ff8e2', '#ffffff'];
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var dx = Math.abs(x + 0.5 - C), dy = Math.abs(y + 0.5 - C);
      var dist = Math.sqrt(dx * dx + dy * dy), man = dx + dy;
      if (dist > 5.2 && man > 6.2) continue;
      var t = 1 - Math.min(1, (dist * 0.6 + man * 0.4) / 5.4);
      var idx = clamp(Math.floor(t * 4.4 + 0.4 + (bayer(x, y) - 0.5) * 0.5), 0, 4);
      var c = rgb(ramp[idx]);
      var i = (y * S + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    o.g.putImageData(img, 0, 0);
    return o.c;
  }
  /* the guardian's claw: a crescent of three talons (26×26) */
  function buildClaw(pal) {
    var S = 28, o = mk(S, S), g = o.g;
    var ramp = pal.key === 'eclipse' ? ['#7a3045', '#b33831', '#ea4f36', '#f9c22b', '#fee761', '#ffffff']
      : ['#7a3045', '#9e4539', '#f57d4a', '#f9c22b', '#fee761', '#ffffff'];
    function brush(x, y, t) {
      // t: 0 at talon root → 1 at tip; radius tapers
      var r = 2.2 * (1 - t) + 0.55;
      for (var yy = Math.floor(y - r); yy <= y + r; yy++) for (var xx = Math.floor(x - r); xx <= x + r; xx++) {
        if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
        var dd = Math.sqrt((xx - x) * (xx - x) + (yy - y) * (yy - y));
        if (dd > r) continue;
        var e = r - dd;
        var idx = e < 0.7 ? 0 : clamp(1 + Math.round(t * 4) + (e > 1.2 ? 1 : 0), 0, 5);
        px(g, xx, yy, ramp[clamp(idx, 0, ramp.length - 1)]);
      }
    }
    // three curved talons sweeping from upper-left to lower-right
    for (var k = 0; k < 3; k++) {
      var off = k * 4.2 - 4;
      for (var i = 0; i <= 30; i++) {
        var t = i / 30;
        var ang = -2.5 + t * 1.9;                       // arc
        var rad = 10.5 - k * 0.4;
        var x = 14 + off * 0.55 + Math.cos(ang) * rad * (0.95 - t * 0.25);
        var y = 13 + Math.sin(ang) * rad * 0.86 + k * 1.2;
        brush(x, y, t);
      }
    }
    return o.c;
  }

  /* ---------- forest minis: 슬라임 · 도깨비불 · 버섯 (22×16 / 14×18 / 20×20) ---------- */
  var FOE_SIZE = { slime: [22, 16], wisp: [14, 18], mush: [20, 20] };

  function buildSlimeSprite(pi, frame) {
    var sz = FOE_SIZE.slime, o = mk(sz[0], sz[1]), g = o.g, P = PH[pi];
    var ramp = P.moss.concat([P.mossHi]);
    var body = [ramp[0], ramp[1], ramp[2], ramp[3], ramp[2]];
    var S = [];
    function E(x, y, rx, ry, rp, extra) { S.push(Object.assign({ k: 'e', x: x, y: y, rx: rx, ry: ry, ramp: rp, ink: '#16142f', dither: 0.16 }, extra || {})); }
    E(11, frame ? 11.0 : 9.8, frame ? 9.6 : 8.8, frame ? 4.9 : 6.2, body);
    E(7.4, frame ? 8.2 : 6.6, 2.2, 1.5, [ramp[2], ramp[3], ramp[4]], { dither: 0 });
    paintShapes(g, sz[0], sz[1], S);
    var ey = frame ? 10.4 : 9.2;
    var ir = pi === 2 ? '#b33831' : (pi === 1 ? '#0e8a7f' : '#2d6fa8');
    function eye(cx, cy) {
      fillEll(g, cx, cy, 1.9, 2.3, '#16142f');
      fillEll(g, cx, cy + 0.6, 1.2, 1.3, ir);
      px(g, Math.round(cx) + 1, Math.round(cy) - 1, '#ffffff');
      px(g, Math.round(cx), Math.round(cy) + 1, '#8fd3ff');
    }
    eye(7.6, ey); eye(14.4, ey);
    px(g, 5, Math.round(ey) + 4, '#ff9db0'); px(g, 6, Math.round(ey) + 4, '#ffb0c4');
    px(g, 16, Math.round(ey) + 4, '#ff9db0'); px(g, 17, Math.round(ey) + 4, '#ffb0c4');
    px(g, 10, Math.round(ey) + 3, '#16142f'); px(g, 11, Math.round(ey) + 3, '#16142f'); px(g, 12, Math.round(ey) + 3, '#16142f');
    px(g, 11, 2, '#30e1b9'); px(g, 12, 1, '#8ff8e2'); px(g, 10, 1, '#0eaf9b'); px(g, 9, 0, '#0eaf9b'); px(g, 13, 0, '#0eaf9b');
    return { c: o.c, w: sz[0], h: sz[1] };
  }

  function buildWispSprite(pi, frame) {
    var sz = FOE_SIZE.wisp, o = mk(sz[0], sz[1]), g = o.g;
    var ramp = pi === 2 ? ['#7a3045', '#b33831', '#ea4f36', '#f79617', '#f9c22b', '#fee761', '#fff8dc']
      : ['#7a3045', '#c34f78', '#ea4f36', '#f79617', '#f9c22b', '#fee761', '#fff8dc'];
    var S = [];
    function E(x, y, rx, ry, rp, extra) { S.push(Object.assign({ k: 'e', x: x, y: y, rx: rx, ry: ry, ramp: rp, ink: '#2a1424', dither: 0.14 }, extra || {})); }
    var sway = frame ? 1.2 : -1.2;
    E(7 + sway * 0.8, 13.6, 2.6, 3.2, ramp.slice(1, 6), { rot: sway * 0.18 });
    E(7, 8.2, 4.9, 5.4, ramp.slice(2, 7));
    E(7, 9.4, 2.4, 2.6, [ramp[5], '#ffffff', ramp[6]], { dither: 0 });
    paintShapes(g, sz[0], sz[1], S);
    fillEll(g, 5.3, 8.4, 1.05, 1.4, '#2a1424'); fillEll(g, 8.7, 8.4, 1.05, 1.4, '#2a1424');
    px(g, 5, 8, '#ffffff'); px(g, 9, 8, '#ffffff');
    px(g, 2, 3 + (frame ? 0 : 1), '#fee761'); px(g, 12, 2 + (frame ? 1 : 0), '#f79617');
    return { c: o.c, w: sz[0], h: sz[1] };
  }

  function buildMushSprite(pi, frame) {
    var sz = FOE_SIZE.mush, o = mk(sz[0], sz[1]), g = o.g;
    var cap = pi === 2 ? ['#7a3045', '#b33831', '#ea4f36', '#f79617', '#fee761']
      : (pi === 1 ? ['#1a5c7a', '#2d8fb0', '#5fc6e8', '#a8ecff', '#f0ffff']
        : ['#5e3a8a', '#8a4fbf', '#b57be8', '#dfb8ff', '#f6e8ff']);
    var stem = ['#7d6a96', '#b8a8c4', '#e2d4d6', '#fbf2e6'];
    var S = [];
    function E(x, y, rx, ry, rp, extra) { S.push(Object.assign({ k: 'e', x: x, y: y, rx: rx, ry: ry, ramp: rp, ink: '#1a1430', dither: 0.16 }, extra || {})); }
    var sq = frame ? 0.5 : 0;
    E(10, 14.4, 4.6, 4.0, stem);
    E(10, 7.4 + sq, 8.8, 5.6 - sq * 0.4, cap);
    E(10, 11.4 + sq * 0.8, 7.6, 1.3, [cap[0], cap[1], cap[0]]);
    paintShapes(g, sz[0], sz[1], S);
    var spots = [[5.6, 6.2, 1.5, 1.1], [12.6, 5.6, 1.7, 1.2], [9.4, 3.4, 1.3, 0.9], [14.6, 8.0, 1.0, 0.8]];
    for (var i = 0; i < spots.length; i++) fillEll(g, spots[i][0], spots[i][1] + sq, spots[i][2], spots[i][3], '#fffaf0');
    fillEll(g, 8.1, 14.0, 1.25, 1.7, '#1a1430'); fillEll(g, 11.9, 14.0, 1.25, 1.7, '#1a1430');
    px(g, 8, 13, '#ffffff'); px(g, 12, 13, '#ffffff');
    fillEll(g, 6.3, 15.6, 1.1, 0.7, '#ff9db0'); fillEll(g, 13.7, 15.6, 1.1, 0.7, '#ff9db0');
    px(g, 9, 16, '#1a1430'); px(g, 10, 16, '#1a1430'); px(g, 11, 16, '#1a1430');
    return { c: o.c, w: sz[0], h: sz[1] };
  }

  /* ======================================================================
     INIT — build and cache every phase
     ====================================================================== */
  var ready = false;
  var cache = { bg: [], boss: [], hero: {}, foe: {}, glow: {}, orb: null, dart: null, claw: [] };
  var STARS = (function () {
    var r = rng(20261219), a = [];
    for (var i = 0; i < 92; i++) {
      a.push({ x: Math.floor(r() * W), y: Math.floor(r() * 122), lv: r() < 0.16 ? 3 : (r() < 0.46 ? 2 : 1), ph: r() * 6.283, sp: 0.5 + r() * 1.9, big: r() < 0.07 });
    }
    return a;
  })();

  function init() {
    if (ready) return;
    ready = true;
    for (var i = 0; i < PH.length; i++) {
      var p = PH[i];
      var bg = {
        sky: buildSky(p),
        moon: buildMoon(p),
        cloudsFar: [buildCloud(CLOUD_A, 64, 22, p.cloud), buildCloud(CLOUD_B, 82, 26, p.cloud), buildCloud(CLOUD_C, 40, 12, p.cloud)],
        cloudsNear: [buildCloud(CLOUD_D, 68, 28, p.cloudNear), buildCloud(CLOUD_B, 82, 26, p.cloudNear)],
        mount: buildMountains(p),
        farForest: buildFarForest(p),
        depth: buildDepth(p),
        mid: buildMid(p),
        ground: buildGround(p),
        fg: buildFg(p),
        shafts: buildShafts(p),
        fog: buildFog(p),
        mist: buildMist(p)
      };
      cache.bg.push(bg);
      cache.boss.push({});
      cache.claw.push(buildClaw(p));
    }
    cache.hero = {};
    cache.foe = {};
    cache.orb = buildOrb();
    cache.dart = buildDart();
    cache.glow.gold = buildGlow(48, '#ffe761');
    cache.glow.amber = buildGlow(48, '#feae34');
    cache.glow.mint = buildGlow(48, '#8ff8e2');
    cache.glow.cyan = buildGlow(48, '#4d9be6');
    cache.glow.white = buildGlow(48, '#ffffff');
    cache.glow.red = buildGlow(48, '#ea4f36');
  }

  /* sprites are built lazily on first use and cached per pose / mood */
  function getHero(pose, frame) {
    var key = pose + (pose === 'idle' ? frame : '');
    if (!cache.hero[key]) cache.hero[key] = buildHeroSprite(pose, pose === 'idle' ? frame : 0);
    return cache.hero[key];
  }
  function getBoss(pi, mood) {
    var m = cache.boss[pi];
    if (!m[mood]) m[mood] = buildBossSprite(pi, mood);
    return m[mood];
  }
  function getFoe(type, pi, frame) {
    var key = type + pi + (frame ? 1 : 0);
    if (!cache.foe[key]) {
      cache.foe[key] = type === 'slime' ? buildSlimeSprite(pi, frame)
        : (type === 'wisp' ? buildWispSprite(pi, frame) : buildMushSprite(pi, frame));
    }
    return cache.foe[key];
  }

  /* ======================================================================
     DRAW
     ====================================================================== */
  function drawStars(ctx, pal, t, phase) {
    var cols = ['#6a7aa0', '#9babb2', '#c7dcd0', '#ffffff'];
    var a0 = pal.starA;
    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      var tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
      if (tw * a0 < 0.22) continue;
      ctx.globalAlpha = clamp(tw * a0, 0, 1);
      ctx.fillStyle = cols[s.lv];
      ctx.fillRect(s.x, s.y, 1, 1);
      if (s.big && tw > 0.55) {
        ctx.globalAlpha = clamp(tw * a0 * 0.55, 0, 1);
        ctx.fillRect(s.x - 1, s.y, 3, 1);
        ctx.fillRect(s.x, s.y - 1, 1, 3);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* one whole phase's backdrop (sky → far forest → shafts), cached into a
     single bitmap the first time it is drawn so per-frame cost stays tiny */
  function buildFarPlate(i) {
    var p = PH[i], bg = cache.bg[i];
    var o = mk(W, H), g = o.g;
    g.drawImage(bg.sky, 0, 0);
    g.drawImage(bg.mount, 0, 110);
    g.drawImage(bg.farForest, 0, 110);
    g.drawImage(bg.depth, 0, 150);
    return o.c;
  }
  var farPlates = null;

  function drawFar(ctx, i, t) {
    if (!farPlates) { farPlates = [buildFarPlate(0), buildFarPlate(1), buildFarPlate(2)]; }
    var bg = cache.bg[i];
    ctx.drawImage(farPlates[i], 0, 0);
    // stars twinkle live (above the plate's sky, below the moon sprite)
    // — the plate has no stars baked, so draw them before the moon here:
    // (we redraw the sky part only where stars live is expensive, so stars go
    //  on top of the plate at low alpha; they sit in the sky area only)
    // moon
    ctx.drawImage(bg.moon, GEO.moon.x - 34, GEO.moon.y - 34);
  }

  function drawFarLive(ctx, i, t) {
    var bg = cache.bg[i], p = PH[i];
    // clouds (tile horizontally, slow drift)
    var cf = bg.cloudsFar, cn = bg.cloudsNear;
    drawCloudStrip(ctx, cf[0], (t * 1.1) % (W + 64) - 64, 28);
    drawCloudStrip(ctx, cf[1], (t * 0.8 + 120) % (W + 82) - 82, 18);
    drawCloudStrip(ctx, cf[2], (t * 1.4 + 40) % (W + 40) - 40, 56);
    drawCloudStrip(ctx, cn[0], (t * 2.6 + 30) % (W + 68) - 68, 84);
    drawCloudStrip(ctx, cn[1], (t * 2.1 + 130) % (W + 82) - 82, 70);
  }
  function drawCloudStrip(ctx, img, x, y) {
    ctx.drawImage(img, Math.round(x), y);
    if (x + img.width < W) ctx.drawImage(img, Math.round(x) + W + img.width, y, 0, 0, img.width, img.height, 0, 0);
  }

  /* pixel ring (no anti-aliasing): horizontal spans of a 1–2px circle */
  function pixelRing(ctx, cx, cy, r, color, thick, alpha) {
    if (r <= 0.5) return;
    thick = thick || 1;
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = color;
    var y0 = Math.ceil(cy - r), y1 = Math.floor(cy + r);
    for (var y = y0; y <= y1; y++) {
      var dy = y - cy;
      var o2 = r * r - dy * dy;
      if (o2 < 0) continue;
      var outer = Math.sqrt(o2);
      var ir = Math.max(0, r - thick);
      var i2 = ir * ir - dy * dy;
      var inner = i2 > 0 ? Math.sqrt(i2) : -1;
      var lx = Math.round(cx - outer), rx = Math.round(cx + outer);
      if (inner < 0) {
        ctx.fillRect(lx, y, rx - lx + 1, 1);
      } else {
        var lxi = Math.round(cx - inner), rxi = Math.round(cx + inner);
        if (lxi > lx) ctx.fillRect(lx, y, lxi - lx, 1);
        if (rx > rxi) ctx.fillRect(rxi + 1, y, rx - rxi, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function additive(ctx, img, x, y, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(img, Math.round(x), Math.round(y));
    ctx.restore();
  }

  function drawPhase(ctx, i, t, v, alphaMul) {
    var bg = cache.bg[i], p = PH[i];
    if (alphaMul !== undefined && alphaMul < 1) { ctx.save(); ctx.globalAlpha = alphaMul; }

    /* far plate: sky + mountains + far forest */
    if (!farPlates) farPlates = [buildFarPlate(0), buildFarPlate(1), buildFarPlate(2)];
    ctx.drawImage(farPlates[i], 0, 0);

    /* stars */
    if (alphaMul === undefined) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, 124); ctx.clip();
      drawStars(ctx, p, t, i);
      ctx.restore();
    }

    /* moon with soft additive halo */
    var m = GEO.moon;
    additive(ctx, cache.glow[i === 2 ? 'red' : (i === 1 ? 'mint' : 'cyan')], m.x - 48, m.y - 48, 0.2 + 0.04 * Math.sin(t * 1.3));
    ctx.drawImage(bg.moon, m.x - 34, m.y - 34);
    /* moon sheen: a small silver glint that breathes on the rim */
    var mgl = 0.35 + 0.35 * Math.sin(t * 1.6);
    if (mgl > 0.18) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = mgl * 0.8;
      ctx.fillStyle = i === 2 ? '#ffe8c2' : '#ffffff';
      ctx.fillRect(m.x - 12, m.y - 13, 7, 1);
      ctx.fillRect(m.x - 9, m.y - 16, 1, 7);
      ctx.restore();
    }

    /* clouds */
    var cf = bg.cloudsFar, cn = bg.cloudsNear;
    ctx.drawImage(cf[0], Math.round(((t * 1.1) % (W + 64)) - 64), 26);
    ctx.drawImage(cf[1], Math.round(((t * 0.8 + 120) % (W + 82)) - 82), 14);
    ctx.drawImage(cf[2], Math.round(((t * 1.4 + 40) % (W + 40)) - 40), 58);
    ctx.drawImage(cn[0], Math.round(((t * 2.6 + 30) % (W + 68)) - 68), 86);
    ctx.drawImage(cn[1], Math.round(((t * 2.1 + 130) % (W + 82)) - 82), 70);

    /* moon-mist: silver veils drifting across the moon and the upper glade */
    var mist = bg.mist;
    var mx1 = Math.round((t * 2.4) % W);
    ctx.globalAlpha = 0.3 + 0.06 * Math.sin(t * 0.7);
    ctx.drawImage(mist, mx1 - W, 26);
    ctx.drawImage(mist, mx1, 26);
    var mx2 = W - Math.round((t * 3.6) % W);
    ctx.globalAlpha = 0.22;
    ctx.drawImage(mist, mx2 - W, 108);
    ctx.drawImage(mist, mx2, 108);
    ctx.globalAlpha = 1;

    /* light shafts (behind the shrine) */
    ctx.drawImage(bg.shafts, 0, 0);

    /* mid forest + shrine slab */
    ctx.globalAlpha = 1;
    ctx.drawImage(bg.mid, 0, 0);

    /* thin fog bands: under the shrine and just above the arena floor */
    var fx = Math.round((t * 3) % W);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(bg.fog, fx - W, 148);
    ctx.drawImage(bg.fog, fx, 148);
    var fx2 = W - Math.round((t * 2) % W);
    ctx.globalAlpha = 0.3;
    ctx.drawImage(bg.fog, fx2 - W, 212);
    ctx.drawImage(bg.fog, fx2, 212);
    ctx.globalAlpha = 1;

    if (alphaMul !== undefined && alphaMul < 1) ctx.restore();
  }

  /* the game view-model `v` comes from game.js (v2.0.0):
     { t, phase, prevPhase, blend, mode, reduced, fever, feverReady,
       boss: {flash, lunge, roar, dead, hurt, eye, ward},
       hero: {pose, flash, flashC, x, y, rot, flip, golden},
       foes: [{type, x, y, frame, hp, maxHp, flash, warn, charge, chargeMax, fireT, attackT, stunMark, alive}],
       shots: [{kind, x, y, s, a, tx, ty, rot}], trail: [{x,y,a,gold,s}],
       slashes: [{x,y,ang,life,max,gold}], waves: [{x,y,r0,r1,life,max,col,thick}],
       floats: [{x,y,text,life,max,col}], aim: {active,dx,dy,power,golden,hasBounce,bx,by,after,ax,ay},
       parts: [{x,y,w,h,c,a}], flashA, flashC }
  */
  function draw(ctx, v) {
    init();
    var t = v.t;
    var i = v.phase;

    if (v.blend > 0 && v.prevPhase !== undefined && v.prevPhase !== i) {
      drawPhase(ctx, v.prevPhase, t, v, 1 - v.blend);
      drawPhase(ctx, i, t, v, v.blend);
    } else {
      drawPhase(ctx, i, t, v, undefined);
    }

    var p = PH[i];

    /* ---- fireflies / embers behind the duel ---- */
    drawMotes(ctx, p, t, v, false);

    /* ---- guardian 은록 + the forest minis ---- */
    drawBoss(ctx, v, i, t);
    drawFoes(ctx, v, i, t);

    /* ---- enemy fire bolts ---- */
    if (v.shots) {
      for (var s = 0; s < v.shots.length; s++) drawShot(ctx, v.shots[s], i);
    }

    /* ---- arena ground ---- */
    ctx.drawImage(cache.bg[i].ground, 0, 238);

    /* rune circle on the arena floor (pulses; brighter in the awakened shot) */
    var rp = 0.45 + 0.25 * Math.sin(t * 2.2) + (v.feverReady ? 0.25 : 0);
    if (v.fever) rp = 0.8 + 0.2 * Math.sin(t * 9);
    drawRuneCircle(ctx, p, t, rp, v);

    /* ---- star-bullet trail, shockwaves, hero, slash crescents, aim guide, score floats ---- */
    drawTrail(ctx, v, t);
    drawWaves(ctx, v);
    drawHero(ctx, v, t);
    drawSlashes(ctx, v);
    drawAim(ctx, v, t);
    drawFloats(ctx, v);

    /* ---- particles ---- */
    if (v.parts) {
      for (var k = 0; k < v.parts.length; k++) {
        var q = v.parts[k];
        if (q.a <= 0.02) continue;
        ctx.globalAlpha = clamp(q.a, 0, 1);
        ctx.fillStyle = q.c;
        ctx.fillRect(Math.round(q.x - q.w / 2), Math.round(q.y - q.h / 2), q.w, q.h);
      }
      ctx.globalAlpha = 1;
    }

    /* ---- foreground ferns ---- */
    ctx.drawImage(cache.bg[i].fg, 0, 0);

    /* ---- fireflies in front ---- */
    drawMotes(ctx, p, t, v, true);

    /* ---- fever golden aura ---- */
    if (v.fever) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16 + 0.05 * Math.sin(t * 12);
      ctx.fillStyle = '#f9c22b';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    /* hit flash */
    if (v.flashA > 0.01) {
      ctx.save();
      ctx.globalAlpha = clamp(v.flashA, 0, 1);
      ctx.fillStyle = v.flashC || '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function drawMotes(ctx, p, t, v, front) {
    var cols = p.firefly;
    var n = 22;
    for (var i = 0; i < n; i++) {
      var frontLayer = i % 3 === 0;
      if (frontLayer !== front) continue;
      var seed = i * 37.7;
      var bx = 10 + ((i * 53) % 160);
      var baseY = 120 + ((i * 71) % 120);
      var x = bx + Math.sin(t * (0.3 + (i % 5) * 0.08) + seed) * 16 + Math.sin(t * 0.7 + i) * 4;
      var y = baseY + Math.sin(t * 0.5 + seed * 0.7) * 9 + Math.cos(t * 0.9 + i * 1.3) * 3;
      var a = Math.max(0, Math.sin(t * 1.4 + i * 2.1));
      if (a < 0.08) continue;
      var col = cols[i % cols.length];
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      if (i % 4 === 0) {
        additive(ctx, cache.glow[i === 2 ? 'amber' : (i === 1 ? 'mint' : 'gold')], x - 24, y - 24, a * 0.5);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawRuneCircle(ctx, p, t, alpha, v) {
    var cx = GEO.ringX, cy = 252, rx = 46, ry = 11;
    ctx.save();
    // dashes around an ellipse (perspective floor circle)
    for (var k = 0; k < 72; k++) {
      if (k % 6 >= 4) continue;
      var a = (k / 72) * Math.PI * 2 + t * 0.12;
      var x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      ctx.globalAlpha = clamp(alpha, 0, 1) * (0.6 + 0.4 * Math.sin(a * 2 + t));
      ctx.fillStyle = p.rune;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    // inner thin ring
    for (var k2 = 0; k2 < 48; k2++) {
      var a2 = (k2 / 48) * Math.PI * 2 - t * 0.2;
      var x2 = cx + Math.cos(a2) * (rx - 10), y2 = cy + Math.sin(a2) * (ry - 2.6);
      ctx.globalAlpha = clamp(alpha, 0, 1) * 0.7;
      ctx.fillStyle = p.runeDim;
      ctx.fillRect(Math.round(x2), Math.round(y2), 1, 1);
    }
    // 6 glyph diamonds
    for (var g = 0; g < 6; g++) {
      var ag = (g / 6) * Math.PI * 2 + t * 0.12;
      var gx = Math.round(cx + Math.cos(ag) * (rx - 5)), gy = Math.round(cy + Math.sin(ag) * (ry - 1));
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = p.rune;
      ctx.fillRect(gx - 1, gy, 3, 1);
      ctx.fillRect(gx, gy - 1, 1, 3);
    }
    ctx.restore();
  }

  function drawBoss(ctx, v, i, t) {
    var dead = v.boss && v.boss.dead ? v.boss.dead : 0;
    var roar = v.boss && v.boss.roar ? v.boss.roar : 0;
    var lunge = v.boss && v.boss.lunge ? v.boss.lunge : 0;
    var eyeOn = v.boss && v.boss.eye ? v.boss.eye : 0;
    var hurt = v.boss && v.boss.hurt ? v.boss.hurt : 0;
    var mood = 'calm';
    if (dead > 0) mood = 'calm';
    else if (roar > 0.25) mood = 'roar';
    else if (hurt > 0.02) mood = 'hurt';
    else if (eyeOn && v.mode === 'run') mood = 'focus';
    var bk = getBoss(i, mood), B = PH[i].boss;
    var ox = GEO.bossX - 42, oy = GEO.bossFootY - 90;
    var bob = Math.round(Math.sin(t * 1.7) * 1.1 + Math.sin(t * 0.7) * 0.5);
    var dx = ox + Math.round(lunge * 2), dy = oy + bob + Math.round(lunge * 2) - Math.round(roar * 2);

    /* aura glow behind the guardian (brighter in the awakened phases) */
    var gc = i === 2 ? 'red' : (i === 1 ? 'mint' : 'cyan');
    additive(ctx, cache.glow[gc], ox + 42 - 24, dy + 48 - 24, 0.24 + 0.05 * Math.sin(t * 1.9) + roar * 0.2 + (i > 0 ? 0.08 : 0));

    if (dead > 0) {
      // fade into moon dust: dissolve rows with a bayer mask
      var snap = mk(GEO.bossW, GEO.bossH);
      snap.g.drawImage(bk.c, 0, 0);
      var img = snap.g.getImageData(0, 0, GEO.bossW, GEO.bossH), d = img.data;
      for (var y = 0; y < GEO.bossH; y++) for (var x = 0; x < GEO.bossW; x++) {
        var th = 1 - dead * 1.35;
        if (bayer(x, y) > th) d[(y * GEO.bossW + x) * 4 + 3] = 0;
      }
      snap.g.putImageData(img, 0, 0);
      ctx.drawImage(snap.c, dx, dy);
      return;
    }

    ctx.drawImage(bk.c, dx, dy);

    /* 은록의 가호: while any forest mini is alive the guardian's HP floors and a ward ring shows */
    if (v.boss && v.boss.ward) {
      var wr = 36 + Math.sin(t * 3.2) * 1.5;
      pixelRing(ctx, GEO.bossX, GEO.bossHit.y, wr, i === 2 ? '#fee761' : '#8ff8e2', 1, 0.32 + 0.16 * Math.sin(t * 4));
    }

    /* eye shine + antler bud glow + jewel sparkle */
    var eyeK = 0.42 + 0.16 * Math.sin(t * 3.1) + eyeOn * 0.28 + roar * 0.5 + (mood === 'focus' ? 0.3 : 0) + (mood === 'hurt' ? 0.1 : 0);
    var eyeG = i === 2 ? 'red' : (i === 1 ? 'mint' : 'gold');
    for (var e = 0; e < bk.eyes.length; e++) {
      additive(ctx, cache.glow[eyeG], dx + bk.eyes[e][0] - 24, dy + bk.eyes[e][1] - 24, clamp(eyeK * 0.42, 0, 0.8));
    }
    for (var b = 0; b < bk.buds.length; b++) {
      additive(ctx, cache.glow[i === 2 ? 'amber' : 'mint'], dx + bk.buds[b][0] - 24, dy + bk.buds[b][1] - 24,
        0.3 + 0.2 * Math.sin(t * 2.4 + b) + (mood === 'focus' ? 0.16 : 0) + (mood === 'roar' ? 0.3 : 0));
    }
    additive(ctx, cache.glow[i === 2 ? 'amber' : 'mint'], dx + bk.jewel[0] - 24, dy + bk.jewel[1] - 24, 0.2 + 0.1 * Math.sin(t * 2.8 + 1));

    /* white hit flash */
    if (v.boss && v.boss.flash > 0.02) {
      ctx.save();
      ctx.globalAlpha = clamp(v.boss.flash, 0, 1) * 0.85;
      ctx.globalCompositeOperation = 'lighter';
      var tmp = mk(GEO.bossW, GEO.bossH);
      tmp.g.drawImage(bk.c, 0, 0);
      tmp.g.globalCompositeOperation = 'source-atop';
      tmp.g.fillStyle = '#ffffff';
      tmp.g.fillRect(0, 0, GEO.bossW, GEO.bossH);
      ctx.drawImage(tmp.c, dx, dy);
      ctx.restore();
    }
  }

  function drawShot(ctx, sh, i) {
    var img = sh.kind === 'claw' ? cache.claw[i] : (sh.kind === 'dart' ? cache.dart : cache.orb);
    var w = img.width, h = img.height;
    ctx.save();
    ctx.globalAlpha = sh.a === undefined ? 1 : clamp(sh.a, 0, 1);
    ctx.translate(Math.round(sh.x), Math.round(sh.y));
    if (sh.rot) ctx.rotate(sh.rot);
    var sc = sh.s || 1;
    ctx.drawImage(img, Math.round(-w * sc / 2), Math.round(-h * sc / 2), Math.round(w * sc), Math.round(h * sc));
    ctx.restore();
    /* glow */
    var gk = sh.kind === 'claw' ? 'amber' : (sh.kind === 'dart' ? 'mint' : 'mint');
    additive(ctx, cache.glow[gk], sh.x - 24, sh.y - 24, 0.35 * (sh.a === undefined ? 1 : sh.a));
    /* comet tail behind (towards the guardian) */
    if (sh.kind !== 'claw' && sc > 0.01) {
      ctx.save();
      ctx.globalAlpha = (sh.a === undefined ? 1 : sh.a) * 0.5;
      ctx.fillStyle = sh.kind === 'dart' ? '#8ff8e2' : '#c8fff4';
      var n = 5;
      for (var k = 1; k <= n; k++) {
        var tx = sh.x + (sh.tx || 0) * k * 2.2, ty = sh.y + (sh.ty || 0) * k * 2.2;
        var sz = Math.max(1, Math.round((3 - k * 0.45) * sc));
        ctx.fillRect(Math.round(tx - sz / 2), Math.round(ty - sz / 2), sz, sz);
      }
      ctx.restore();
    }
  }

  /* small pixel line helpers for crisp, non anti-aliased guides */
  function linePixels(ctx, x0, y0, x1, y1, color, alpha, thick) {
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;
    var ux = dx / len, uy = dy / len, th = thick || 1, off = th > 1 ? -0.5 : 0;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = color;
    for (var d = 0; d <= len; d += 0.5) ctx.fillRect(Math.round(x0 + ux * d + off), Math.round(y0 + uy * d + off), th, th);
    ctx.globalAlpha = 1;
  }
  function dottedLine(ctx, x0, y0, x1, y1, color, alpha, dash, gap) {
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;
    var ux = dx / len, uy = dy / len, step = dash + gap;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = color;
    for (var d = 0; d < len; d += step) {
      for (var s = 0; s < dash && d + s < len; s += 0.5) {
        ctx.fillRect(Math.round(x0 + ux * (d + s)), Math.round(y0 + uy * (d + s)), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- forest minis (living foes) ---------- */
  function drawFoes(ctx, v, i, t) {
    var list = v.foes || [];
    var H = GEO.home;
    for (var k = 0; k < list.length; k++) {
      var f = list[k];
      if (!f.alive) continue;
      var sp = getFoe(f.type, i, f.frame || 0);
      var x = Math.round(f.x - sp.w / 2), y = Math.round(f.y - sp.h / 2);
      /* grounding shadow for the land walkers */
      if (f.type !== 'wisp') {
        ctx.globalAlpha = 0.34; ctx.fillStyle = '#0a0818';
        ctx.fillRect(Math.round(f.x - 7), Math.round(f.y + sp.h / 2 - 2), 14, 2);
        ctx.fillRect(Math.round(f.x - 5), Math.round(f.y + sp.h / 2), 10, 1);
        ctx.globalAlpha = 1;
      }
      /* charge aura */
      if (f.charge > 0) {
        additive(ctx, cache.glow[f.type === 'mush' ? 'amber' : 'red'], Math.round(f.x) - 24, Math.round(f.y) - 24,
          0.2 + 0.22 * f.warn * (0.6 + 0.4 * Math.sin(t * 12)));
      }
      /* warning line drawn toward the hero's home */
      if (f.warn > 0 && !f.fireT) {
        var ready = f.charge >= f.chargeMax;
        var blink = ready ? (0.55 + 0.45 * Math.sin(t * 22)) : (0.32 + 0.2 * Math.sin(t * 6));
        if (ready) {
          linePixels(ctx, f.x, f.y, H.x, H.y, '#ff6f80', 0.2 * blink, 2);
          dottedLine(ctx, f.x, f.y, H.x, H.y, '#ffe761', blink, 3, 2);
        } else {
          dottedLine(ctx, f.x, f.y, H.x, H.y, '#f79617', 0.34 + 0.22 * f.warn * blink, 1, 3);
        }
      }
      /* firing beam */
      if (f.fireT > 0) {
        var fa = clamp(f.fireT / 0.42, 0, 1);
        linePixels(ctx, f.x, f.y, H.x, H.y, '#f79617', 0.75 * fa, 3);
        linePixels(ctx, f.x, f.y, H.x, H.y, '#fff8dc', 0.9 * fa + 0.1, 1);
      }
      /* slime bite at the door */
      if (f.attackT > 0) {
        var aa = clamp(f.attackT / 0.4, 0, 1);
        linePixels(ctx, f.x, f.y, H.x, H.y, '#ff6f80', aa, 2);
        linePixels(ctx, f.x, f.y, H.x, H.y, '#ffffff', aa * 0.8, 1);
      }
      /* sprite (shivers when its shot is fully charged) */
      var shake = (f.warn > 0 && f.charge >= f.chargeMax && !f.fireT) ? ((Math.floor(t * 30) % 2) ? 1 : -1) : 0;
      ctx.drawImage(sp.c, x + shake, y);
      /* white hit flash */
      if (f.flash > 0.02) {
        ctx.save();
        ctx.globalAlpha = clamp(f.flash, 0, 1) * 0.85;
        ctx.globalCompositeOperation = 'lighter';
        var tmp = mk(sp.w, sp.h);
        tmp.g.drawImage(sp.c, 0, 0);
        tmp.g.globalCompositeOperation = 'source-atop';
        tmp.g.fillStyle = '#ffffff';
        tmp.g.fillRect(0, 0, sp.w, sp.h);
        ctx.drawImage(tmp.c, x, y);
        ctx.restore();
      }
      /* hp bar only once damaged */
      if (f.hp < f.maxHp) {
        var bw = 14, bx = Math.round(f.x - bw / 2), by = y - 4;
        ctx.globalAlpha = 0.88; ctx.fillStyle = '#10101f'; ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
        var hpw = Math.max(1, Math.round(bw * clamp(f.hp / f.maxHp, 0, 1)));
        ctx.fillStyle = f.type === 'mush' ? '#f9c22b' : '#8ff8e2'; ctx.fillRect(bx, by, hpw, 2);
        ctx.globalAlpha = 1;
      }
      /* dizzy stars while stunned */
      if (f.stunMark) {
        for (var s = 0; s < 3; s++) {
          var sa = t * 6 + s * 2.1;
          px(ctx, f.x + Math.cos(sa) * 7, y - 2 + Math.sin(sa) * 2, s === 0 ? '#fee761' : '#fff8dc');
        }
      }
    }
  }

  /* ---------- star-bullet trail / slash crescents / shockwaves / score floats ---------- */
  function drawTrail(ctx, v, t) {
    var tr = v.trail;
    if (!tr || !tr.length) return;
    for (var i = 0; i < tr.length; i++) {
      var p = tr[i];
      var a = clamp(p.a, 0, 1);
      if (a <= 0.03) continue;
      var sz = p.s || 2;
      if (p.gold) {
        ctx.globalAlpha = a * 0.95;
        ctx.fillStyle = a > 0.65 ? '#fff8d0' : (a > 0.35 ? '#fee761' : '#f79617');
        ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
        if (i % 3 === 0) additive(ctx, cache.glow.gold, Math.round(p.x) - 24, Math.round(p.y) - 24, a * 0.32);
      } else {
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = a > 0.65 ? '#ffffff' : (a > 0.35 ? '#8ff8e2' : '#30e1b9');
        ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
        if (i % 3 === 0) additive(ctx, cache.glow.mint, Math.round(p.x) - 24, Math.round(p.y) - 24, a * 0.26);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSlashes(ctx, v) {
    var sl = v.slashes;
    if (!sl) return;
    for (var i = 0; i < sl.length; i++) {
      var s = sl[i];
      var u = clamp(s.life / s.max, 0, 1);
      if (u <= 0.02) continue;
      var r = 11 + (1 - u) * 5;
      var c1 = s.gold ? '#fff8d0' : '#ffffff';
      var c2 = s.gold ? '#f9c22b' : '#8ff8e2';
      var c3 = s.gold ? '#f79617' : '#30e1b9';
      additive(ctx, cache.glow[s.gold ? 'gold' : 'white'], Math.round(s.x) - 24, Math.round(s.y) - 24, (s.gold ? 0.26 : 0.22) * u);
      ctx.globalAlpha = u;
      for (var a = -1.05; a <= 1.05; a += 0.05) {
        var ang = s.ang + a;
        var taper = 1 - Math.abs(a) / 1.05;
        ctx.fillStyle = taper > 0.55 ? c1 : c2;
        ctx.fillRect(Math.round(s.x + Math.cos(ang) * r), Math.round(s.y + Math.sin(ang) * r), 1, 1);
        if (taper > 0.25) {
          ctx.fillStyle = c2;
          ctx.fillRect(Math.round(s.x + Math.cos(ang) * (r - 1.4)), Math.round(s.y + Math.sin(ang) * (r - 1.4)), 1, 1);
        }
        if (taper > 0.7) {
          ctx.fillStyle = c3;
          ctx.fillRect(Math.round(s.x + Math.cos(ang) * (r + 1.3)), Math.round(s.y + Math.sin(ang) * (r + 1.3)), 1, 1);
        }
      }
      /* sword-light gleam: a 4-point specular glint at the crescent's heart */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = s.gold ? '#fff8d0' : '#ffffff';
      var gl = 4 + (1 - u) * 4;
      var pxA = Math.cos(s.ang), pyA = Math.sin(s.ang);
      var pxB = -pyA, pyB = pxA;
      for (var q = -gl; q <= gl; q++) {
        var al = 1 - Math.abs(q) / (gl + 1);
        ctx.globalAlpha = u * 0.85 * al;
        ctx.fillRect(Math.round(s.x + pxB * q), Math.round(s.y + pyB * q), 1, 1);
        ctx.globalAlpha = u * 0.6 * al;
        ctx.fillRect(Math.round(s.x + pxA * q), Math.round(s.y + pyA * q), 1, 1);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  function drawWaves(ctx, v) {
    var ws = v.waves;
    if (!ws) return;
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      var u = clamp(w.life / w.max, 0, 1);
      if (u <= 0.02) continue;
      var r = w.r0 + (w.r1 - w.r0) * (1 - u);
      pixelRing(ctx, w.x, w.y, r, w.col || '#8ff8e2', w.thick || 1, u * 0.9);
    }
  }

  function drawFloats(ctx, v) {
    var fl = v.floats;
    if (!fl || !fl.length) return;
    ctx.save();
    ctx.font = 'bold 7px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < fl.length; i++) {
      var f = fl[i];
      var u = clamp(f.life / f.max, 0, 1);
      if (u <= 0.02) continue;
      var y = f.y - (1 - u) * 13;
      ctx.globalAlpha = Math.min(1, u * 1.7);
      ctx.fillStyle = '#0a0818';
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(y) + 1);
      ctx.fillStyle = f.col || '#fff8d0';
      ctx.fillText(f.text, Math.round(f.x), Math.round(y));
    }
    ctx.restore();
  }

  /* ---------- slingshot aim guide: direction arrow, power pips, dotted wall-bounce prediction ---------- */
  function drawAim(ctx, v, t) {
    var a = v.aim;
    if (!a) return;
    var hx = GEO.home.x, hy = GEO.home.y;
    if (!a.active) {
      if (a.hintOnly) {
        var hc = a.golden ? '#ffd76a' : '#8ff8e2';
        var hs = 28, hy0 = hy - 12, hy1 = hy - 12 - hs;
        dottedLine(ctx, hx, hy0, hx, hy1, hc, 0.55 + 0.25 * Math.sin(t * 5), 2, 2.4);
        for (var s2 = -1; s2 <= 1; s2 += 0.5 * (1 - 0.0)) {
          linePixels(ctx, hx, hy1, hx - Math.cos(Math.PI / 2 + s2 * 0.55) * 5, hy1 - Math.sin(Math.PI / 2 + s2 * 0.55) * 5, hc, 0.8, 2);
        }
      }
      return;
    }
    var col = a.golden ? '#ffd76a' : (a.power > 0.78 ? '#fee761' : '#8ff8e2');
    var colDim = a.golden ? '#f9c22b' : '#30e1b9';
    if (a.hasBounce) {
      dottedLine(ctx, hx, hy, a.bx, a.by, col, 0.82, 2, 2.4);
      if (a.after) dottedLine(ctx, a.bx, a.by, a.ax, a.ay, colDim, 0.62, 1, 3.2);
      pixelRing(ctx, a.bx, a.by, 4, col, 1, 0.95);
      ctx.fillStyle = col; ctx.globalAlpha = 0.95;
      ctx.fillRect(Math.round(a.bx) - 1, Math.round(a.by), 3, 1);
      ctx.fillRect(Math.round(a.bx), Math.round(a.by) - 1, 1, 3);
      ctx.globalAlpha = 1;
    }
    var len = 12 + 30 * a.power;
    var sx = hx + a.dx * 11, sy = hy + a.dy * 11, ex = hx + a.dx * (11 + len), ey = hy + a.dy * (11 + len);
    linePixels(ctx, sx, sy, ex, ey, '#0a0818', 0.55, 4);
    linePixels(ctx, sx, sy, ex, ey, col, 0.96, 2);
    var ha = Math.atan2(a.dy, a.dx);
    for (var s = -1; s <= 1; s += 0.5) {
      linePixels(ctx, ex, ey, ex - Math.cos(ha + s * 0.55) * 5, ey - Math.sin(ha + s * 0.55) * 5, col, 0.96, 2);
    }
    var n = Math.max(1, Math.min(5, Math.ceil(a.power * 5 - 0.001)));
    for (var k = 0; k < 5; k++) {
      var px0 = hx - 16 + k * 7, py0 = hy + 33;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#0a0818'; ctx.fillRect(px0 - 1, py0 - 1, 6, 5);
      ctx.fillStyle = k < n ? col : 'rgba(255,255,255,0.18)';
      ctx.fillRect(px0, py0, 4, 3);
    }
    ctx.globalAlpha = 1;
    if (a.golden) additive(ctx, cache.glow.gold, Math.round(hx) - 24, Math.round(hy) - 24, 0.3 + 0.1 * Math.sin(t * 9));
  }

  /* hero at an arbitrary spot (x, y = sprite centre in art px); flip / rot for the flying slash */
  function drawHero(ctx, v, t) {
    var pose = v.hero.pose || 'idle';
    var fr = 0;
    if (pose === 'idle' && !v.reduced) fr = Math.floor(t * 5) % 4;
    var sp = getHero(pose, fr);
    var img = sp.c;
    var bob = v.hero.bob || 0;
    var cx = v.hero.x === undefined ? GEO.heroX : v.hero.x;
    var cy = v.hero.y === undefined ? (GEO.heroFootY - 32 + bob) : v.hero.y;
    var rot = v.hero.rot || 0, flip = v.hero.flip ? -1 : 1, golden = !!v.hero.golden;

    additive(ctx, cache.glow[golden ? 'gold' : 'mint'], Math.round(cx) - 24, Math.round(cy) - 24,
      0.18 + 0.04 * Math.sin(t * 2.2) + (golden ? 0.24 : 0));
    for (var i = 0; i < sp.glows.length; i++) {
      var gl = sp.glows[i];
      var gx = (gl[1] - 24) * flip, gy = gl[2] - 32;
      if (rot) { var cr = Math.cos(rot), sr = Math.sin(rot); var tx = gx * cr - gy * sr, ty = gx * sr + gy * cr; gx = tx; gy = ty; }
      additive(ctx, cache.glow[(gl[0] === 'gold' || golden) ? 'gold' : 'mint'],
        Math.round(cx + gx) - 24, Math.round(cy + gy) - 24, gl[3] * (0.75 + 0.25 * Math.sin(t * 6.1 + i)));
    }
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    if (rot) ctx.rotate(rot);
    if (flip !== 1) ctx.scale(flip, 1);
    ctx.drawImage(img, -24, -32);
    ctx.restore();

    if (pose !== 'hit' && !v.reduced && !rot) {
      var tp = sp.tip;
      var offs = [[-5, -4], [4, -6], [-3, 4]];
      for (var k = 0; k < 3; k++) {
        var a = 0.5 + 0.5 * Math.sin(t * 5 + k * 2.1);
        if (a < 0.4) continue;
        ctx.globalAlpha = (a - 0.4) * 1.4;
        ctx.fillStyle = golden ? '#fff8d0' : (k === 1 ? '#8ff8e2' : '#fbff86');
        ctx.fillRect(Math.round(cx + (tp[0] - 24) * flip + offs[k][0] * flip), Math.round(cy + tp[1] - 32 + offs[k][1]), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    if (v.hero.flash > 0.02) {
      ctx.save();
      ctx.translate(Math.round(cx), Math.round(cy));
      if (rot) ctx.rotate(rot);
      if (flip !== 1) ctx.scale(flip, 1);
      ctx.globalAlpha = clamp(v.hero.flash, 0, 1) * 0.85;
      ctx.globalCompositeOperation = 'lighter';
      var tmp = mk(GEO.heroW, GEO.heroH);
      tmp.g.drawImage(img, 0, 0);
      tmp.g.globalCompositeOperation = 'source-atop';
      tmp.g.fillStyle = v.hero.flashC || '#ffffff';
      tmp.g.fillRect(0, 0, GEO.heroW, GEO.heroH);
      ctx.drawImage(tmp.c, -24, -32);
      ctx.restore();
    }
  }

  /* backdrop preview for the start screen etc. is the same draw() minus run bits */
  root.MoonParryArt = {
    GEO: GEO,
    PH: PH,
    W: W, H: H,
    init: init,
    draw: draw,
    pixelRing: pixelRing,
    additive: additive,
    glow: function (k) { init(); return cache.glow[k]; }
  };
})(typeof self !== 'undefined' ? self : this);
