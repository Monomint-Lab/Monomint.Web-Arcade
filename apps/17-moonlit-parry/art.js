/* MonoMint · NO.17 달빛 패링 (Moonlit Parry) — hi-bit pixel art renderer v1.0.0
   ---------------------------------------------------------------------------
   Everything on screen is drawn by code into small canvases — no image files.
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
    heroX: 90, heroFootY: 247, heroW: 36, heroH: 44,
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
      var best = 1e9, bi = -1;
      for (var i = 0; i < shapes.length; i++) {
        if (shapes[i].skip) continue;
        var d = shapeSdf(shapes[i], x, y);
        if (d < best) { best = d; bi = i; }
      }
      return [best, bi];
    }
    var img = g.createImageData(w, h), data = img.data;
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
        fur: ['#171c3a', '#1f2a54', '#2b3c72', '#3d5392', '#5877b4', '#84a4d6', '#c8def6'],
        furLight: ['#243466', '#33498a', '#4a66aa', '#6a8cc8', '#98b8e2', '#d2e6fa'],
        antler: ['#2a2444', '#3e3460', '#5b4d84', '#7f70a8', '#a99ac9', '#d8cdec'],
        innerEar: ['#753c54', '#a24b6f', '#cf657f', '#ed8099', '#fca790'],
        eye: ['#f79617', '#f9c22b', '#fee761', '#ffffff'],
        gem: ['#0b5e65', '#0b8a8f', '#30e1b9', '#8ff8e2', '#ffffff'],
        hoof: ['#2e222f', '#45293f', '#694f62'],
        bud: ['#30e1b9', '#8ff8e2', '#ffffff'],
        rune: ['#30e1b9', '#8ff8e2', '#ffffff'],
        ink: '#141128', socket: '#120f24'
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
        fur: ['#101a30', '#1a2c50', '#274470', '#3a6690', '#5892b0', '#8cc2d4', '#c8ecf2'],
        furLight: ['#1f3e60', '#2e5a80', '#427ea0', '#64a4bc', '#96ccd8', '#d0f0f4'],
        antler: ['#1c2c40', '#2c4860', '#466c84', '#6c98ac', '#9ec4cc', '#dcf4f6'],
        innerEar: ['#753c54', '#a24b6f', '#cf657f', '#ed8099', '#fca790'],
        eye: ['#0eaf9b', '#30e1b9', '#8ff8e2', '#ffffff'],
        gem: ['#0b5e65', '#0b8a8f', '#30e1b9', '#8ff8e2', '#ffffff'],
        hoof: ['#1f3044', '#335066', '#54788c'],
        bud: ['#8ff8e2', '#c8fff4', '#ffffff'],
        rune: ['#30e1b9', '#8ff8e2', '#ffffff'],
        ink: '#0f1c2a', socket: '#0c1624'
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
        fur: ['#1c1328', '#30193a', '#4c2346', '#6e2e52', '#9a4862', '#cc7a76', '#f6b8a0'],
        furLight: ['#3a2044', '#56305a', '#7a4066', '#a05a76', '#cc8888', '#f2b8a4'],
        antler: ['#281a32', '#422644', '#643a54', '#8e5a6c', '#c09090', '#f0c8b4'],
        innerEar: ['#753c54', '#a24b6f', '#cf657f', '#ed8099', '#fca790'],
        eye: ['#b33831', '#ea4f36', '#f9c22b', '#ffffff'],
        gem: ['#7a3045', '#b33831', '#f79617', '#fbff86', '#ffffff'],
        hoof: ['#22172e', '#3a203e', '#5a2a4c'],
        bud: ['#f9c22b', '#fee761', '#ffffff'],
        rune: ['#f9c22b', '#fee761', '#ffffff'],
        ink: '#190f1f', socket: '#140c1a'
      }
    }
  ];

  var HERO = {
    cloak: ['#0a1b30', '#11324f', '#1b5670', '#2a8a96', '#63c7b8'],
    hoodIn: ['#0f2038', '#17334f', '#1f4a6a', '#276880'],
    skin: ['#6b3e3a', '#9e5c48', '#c28569', '#e4a672', '#f0c8a0'],
    wood: ['#2e222f', '#45293f', '#5c3450', '#7a4a56'],
    boot: ['#1c1830', '#2e222f', '#45293f', '#625565'],
    scarf: ['#7a3045', '#c32454', '#f04f78', '#fca790'],
    blade: ['#3a4466', '#5a6988', '#8b9bb4', '#c0cbdc', '#ffffff'],
    lantern: ['#7a3045', '#b33831', '#f77622', '#feae34', '#fee761', '#ffffff'],
    eye: ['#fee761', '#ffffff']
  };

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
     SPRITES — guardian guardian 은록 (84×92), hero (36×44), projectiles
     ====================================================================== */
  function buildBoss(p) {
    var BW = 84, BH = 92, o = mk(BW, BH), g = o.g;
    var B = p.boss;
    var S = [];
    function E(x, y, rx, ry, ramp, extra) { var s = { k: 'e', x: x, y: y, rx: rx, ry: ry, ramp: ramp, ink: B.ink }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); return s; }
    function C(x1, y1, x2, y2, r1, r2, ramp, extra) { var s = { k: 'c', x1: x1, y1: y1, x2: x2, y2: y2, r1: r1, r2: r2, ramp: ramp, ink: B.ink }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); return s; }

    /* antlers first (behind the head) */
    var A = B.antler;
    C(36, 27, 30, 17, 3.0, 2.5, A); C(30, 17, 22, 10, 2.5, 2.0, A); C(22, 10, 12, 6, 2.0, 1.6, A); C(12, 6, 4, 5, 1.6, 1.1, A);
    C(30, 17, 26, 4, 1.9, 1.0, A); C(22, 10, 16, 1, 1.6, 0.9, A); C(14, 6, 7, 12, 1.3, 0.7, A);
    C(48, 27, 54, 17, 3.0, 2.5, A); C(54, 17, 62, 10, 2.5, 2.0, A); C(62, 10, 72, 6, 2.0, 1.6, A); C(72, 6, 80, 5, 1.6, 1.1, A);
    C(54, 17, 58, 4, 1.9, 1.0, A); C(62, 10, 68, 1, 1.6, 0.9, A); C(70, 6, 77, 12, 1.3, 0.7, A);

    /* ears — upright leaf shapes peeking behind the antlers */
    E(25.5, 24.5, 6.8, 3.4, B.furLight, { rot: -0.5 });
    E(25.8, 24.4, 4.4, 1.9, B.innerEar, { rot: -0.5, dither: 0.15 });
    E(58.5, 24.5, 6.8, 3.4, B.furLight, { rot: 0.5 });
    E(58.2, 24.4, 4.4, 1.9, B.innerEar, { rot: 0.5, dither: 0.15 });

    /* body: one deep chest + low shoulder fluff, so the silhouette reads as
       a proud stag bust instead of a stack of balls */
    E(42, 72, 23, 20, B.fur);
    E(21, 68, 9, 8, B.fur);
    E(63, 68, 9, 8, B.fur);
    E(30, 85, 10, 7, B.fur);
    E(54, 85, 10, 7, B.fur);
    E(42, 86, 15, 7, B.fur);
    E(42, 53, 8, 10, B.fur);
    E(42, 34, 11.8, 12, B.fur);
    /* shadow under the chin so the head reads on its own */
    E(42, 50, 10, 2.6, [B.fur[0], B.fur[1]], { noInk: true, dither: 0.2 });
    E(42, 44.5, 6.5, 7.5, B.furLight, { dither: 0.4 });
    E(32, 41, 4.2, 4.6, B.fur);
    E(52, 41, 4.2, 4.6, B.fur);
    /* chest ruff (lighter fur down the front) + forehead tuft */
    E(42, 69, 7.5, 10.5, B.furLight);
    E(42, 25.5, 4.6, 2.8, B.furLight);

    /* eye sockets (dark, then eyes painted by hand below) */
    E(35.5, 35.5, 4.6, 2.1, [B.socket, B.socket], { noInk: true, dither: 0 });
    E(48.5, 35.5, 4.6, 2.1, [B.socket, B.socket], { noInk: true, dither: 0 });

    /* nose */
    E(42, 51.5, 2.8, 2.2, ['#2e222f', '#45293f', '#625565']);

    /* moss on the shoulders */
    var M = B.fur ? p.moss : p.moss;
    E(21, 63, 7.5, 3.2, M, { ink: '#0f2a2a' });
    E(15.5, 67.5, 4.4, 2.6, M, { ink: '#0f2a2a' });
    E(25, 70, 4, 2.2, M, { ink: '#0f2a2a' });
    E(63, 62, 6.4, 3.0, M, { ink: '#0f2a2a' });
    E(68, 66, 4.2, 2.4, M, { ink: '#0f2a2a' });
    E(58, 70, 3.8, 2.0, M, { ink: '#0f2a2a' });

    /* mushrooms on the left shoulder */
    C(22, 58, 22.5, 62.5, 1.1, 1.3, ['#966c6c', '#ab947a', '#fdcbb0'], { ink: '#3a2a3a' });
    E(22, 57, 3.6, 2.3, ['#7a3045', '#9e4539', '#ea4f36', '#f57d4a', '#fca790'], { ink: '#3a1a2a' });
    C(15, 61, 15.5, 64.5, 0.9, 1.1, ['#966c6c', '#ab947a', '#fdcbb0'], { ink: '#3a2a3a' });
    E(15, 60, 2.6, 1.8, ['#7a3045', '#9e4539', '#ea4f36', '#f57d4a'], { ink: '#3a1a2a' });

    paintShapes(g, BW, BH, S, {});

    /* --- hand-placed details over the shaded base --- */
    // eyes — slanted luminous almonds
    function eye(cx, cy, flip) {
      var e = B.eye;
      // slanted almond, outer corner higher; the white-hot core sits toward the muzzle
      var pat = [[-3, -1, 'a'], [-2, -1, 'p'], [-1, -1, 'w'], [0, -1, 'p'],
                 [-3, 0, 'a'], [-2, 0, 'p'], [-1, 0, 'w'], [0, 0, 'p'], [1, 0, 'w'], [2, 0, 'a'],
                 [-1, 1, 'a'], [0, 1, 'p'], [1, 1, 'p'], [2, 1, 'a']];
      for (var i = 0; i < pat.length; i++) {
        var r = pat[i];
        var ox = flip < 0 ? r[0] : -r[0];
        px(g, cx + ox, cy + r[1], r[2] === 'a' ? e[1] : (r[2] === 'p' ? e[2] : '#ffffff'));
      }
    }
    eye(35, 36, -1);
    eye(49, 36, 1);
    // dark brow line above each eye for a stern look
    for (var bx = -4; bx <= 3; bx++) { px(g, 35 + bx, 33 + (bx < -1 ? 1 : 0), B.socket); px(g, 49 - bx, 33 + (bx < -1 ? 1 : 0), B.socket); }

    // forehead jewel (diamond)
    (function () {
      var gx = 42, gy = 22, gm = B.gem;
      for (var dy = -4; dy <= 4; dy++) {
        var half = Math.round((4 - Math.abs(dy)) * 0.8);
        for (var dx = -half; dx <= half; dx++) {
          var t = (dx * 0.35 - dy * 0.42) / 3.4 + 0.5;
          var c = gm[clamp(Math.round(t * (gm.length - 1) + (dx > 0 || dy < 0 ? 0.4 : -0.3)), 0, gm.length - 1)];
          px(g, gx + dx, gy + dy, c);
        }
      }
      px(g, gx + 1, gy - 2, '#ffffff');
      px(g, gx + 2, gy - 1, '#ffffff');
    })();

    // chest rune — a small moon crescent
    (function () {
      var rx = 42, ry = 69, rn = B.rune;
      var pts = [[0, -4], [-2, -3], [-3, -1], [-3, 1], [-2, 3], [0, 4], [2, 3], [3, 1], [1, 0], [2, -2], [-1, 0], [0, 0]];
      for (var i = 0; i < pts.length; i++) px(g, rx + pts[i][0], ry + pts[i][1], rn[i % 2]);
      px(g, rx, ry, rn[2]);
      rect(g, rx - 1, ry - 1, 2, 2, '#ffffff');
    })();

    // antler buds (glow points at the tine tips) — drawn brighter by art.draw
    var buds = [[26, 4], [16, 1], [7, 12], [58, 4], [68, 1], [77, 12]];
    for (var b = 0; b < buds.length; b++) {
      px(g, buds[b][0], buds[b][1], B.bud[1]);
      px(g, buds[b][0] + 1, buds[b][1], B.bud[0]);
      px(g, buds[b][0], buds[b][1] + 1, B.bud[0]);
    }
    // fur strokes on the chest for texture
    var strokes = [[38, 62, 4], [44, 66, 5], [40, 74, 5], [46, 78, 4], [37, 80, 3], [30, 68, 3], [51, 70, 3]];
    for (var s2 = 0; s2 < strokes.length; s2++) {
      for (var k2 = 0; k2 < strokes[s2][2]; k2++) {
        var sy = strokes[s2][1] + k2 * 2;
        px(g, strokes[s2][0], sy, B.furLight[Math.min(B.furLight.length - 1, 3 + (k2 % 2))]);
        px(g, strokes[s2][0], sy + 1, B.fur[2]);
      }
    }
    return { c: o.c, buds: buds };
  }

  /* hero poses: 'idle' (sword low), 'guard' (sword raised), 'win' (sword high) */
  function buildHero(pose) {
    var HW = 36, HH = 44, o = mk(HW, HH), g = o.g;
    var S = [];
    function E(x, y, rx, ry, ramp, extra) { var s = { k: 'e', x: x, y: y, rx: rx, ry: ry, ramp: ramp, ink: '#0a0d1f' }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); }
    function C(x1, y1, x2, y2, r1, r2, ramp, extra) { var s = { k: 'c', x1: x1, y1: y1, x2: x2, y2: y2, r1: r1, r2: r2, ramp: ramp, ink: '#0a0d1f' }; if (extra) for (var k in extra) s[k] = extra[k]; S.push(s); }

    /* scarf (behind the body) */
    if (pose === 'guard' || pose === 'win') C(12, 25, 3, 21, 1.5, 0.9, HERO.scarf, { ink: '#3a1a2c' });
    else C(12, 25, 4, 28, 1.5, 0.9, HERO.scarf, { ink: '#3a1a2c' });

    /* cloak body */
    E(18, 32.5, 9.2, 10, HERO.cloak);
    E(18, 37.5, 10.8, 5.2, HERO.cloak);
    /* hood */
    E(18, 20.5, 8.4, 8.2, HERO.cloak);
    E(14.5, 14, 3.2, 3.2, HERO.cloak);
    /* hood opening (shadowed) then the little face */
    E(20.2, 22.6, 4.2, 4.4, HERO.hoodIn, { noInk: true, dither: 0.2 });
    E(20.6, 23.4, 2.9, 3.2, HERO.skin, { noInk: true, dither: 0.2 });

    /* legs */
    C(14.5, 41, 14, 42.6, 1.9, 2.1, HERO.boot);
    C(22, 41, 22.4, 42.6, 1.9, 2.1, HERO.boot);

    /* staff with the lantern */
    C(8.5, 41, 4.6, 10, 1.05, 1.05, HERO.wood);
    /* lantern glow body (pixel block, hand drawn after) */

    /* sword arm */
    if (pose === 'guard') {
      C(24.5, 29.5, 30, 25.5, 1.9, 1.6, HERO.cloak);
      C(29.5, 26, 33.4, 10.5, 1.35, 1.0, HERO.blade);
      C(26.5, 27.5, 31, 26.5, 0.9, 0.9, HERO.wood, { ink: '#1a1220' });   // cross-guard
    } else if (pose === 'win') {
      C(24.5, 28.5, 29.5, 21.5, 1.9, 1.6, HERO.cloak);
      C(29, 22, 32, 3.5, 1.35, 1.0, HERO.blade);
      C(25.5, 22.5, 31.5, 22, 0.9, 0.9, HERO.wood, { ink: '#1a1220' });
    } else {
      C(24.5, 30, 28.5, 34, 1.9, 1.6, HERO.cloak);
      C(28, 33.5, 32.5, 41, 1.25, 0.95, HERO.blade);
      C(26.5, 34.5, 30.5, 33.2, 0.9, 0.9, HERO.wood, { ink: '#1a1220' });
    }

    paintShapes(g, HW, HH, S, {});

    /* eyes (2 pale pixels) */
    px(g, 19, 23, HERO.eye[0]); px(g, 22, 23, HERO.eye[0]);
    px(g, 19, 22, HERO.eye[1]); px(g, 22, 22, HERO.eye[1]);

    /* lantern: hook, cap, glowing panes */
    rect(g, 4, 2, 1, 2, '#45293f');
    rect(g, 2, 4, 6, 1, '#7a3045');
    rect(g, 6, 4, 2, 1, '#b33831');
    rect(g, 1, 5, 1, 6, '#7a3045'); rect(g, 7, 5, 1, 6, '#7a3045');
    for (var ly = 5; ly <= 10; ly++) {
      for (var lx = 2; lx <= 6; lx++) {
        var d = Math.abs(lx - 4) + Math.abs(ly - 7.5);
        var c = d < 1.6 ? '#ffffff' : (d < 2.8 ? '#fee761' : (d < 4.2 ? '#feae34' : '#f77622'));
        px(g, lx, ly, c);
      }
    }
    rect(g, 2, 11, 5, 1, '#7a3045');
    px(g, 3, 11, '#b33831');
    rect(g, 4, 12, 1, 1, '#45293f');
    return o.c;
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

  /* ======================================================================
     INIT — build and cache every phase
     ====================================================================== */
  var ready = false;
  var cache = { bg: [], boss: [], hero: {}, glow: {}, orb: null, dart: null, claw: [] };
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
        fog: buildFog(p)
      };
      cache.bg.push(bg);
      cache.boss.push(buildBoss(p));
      cache.claw.push(buildClaw(p));
    }
    cache.hero = { idle: buildHero('idle'), guard: buildHero('guard'), win: buildHero('win') };
    cache.orb = buildOrb();
    cache.dart = buildDart();
    cache.glow.gold = buildGlow(48, '#ffe761');
    cache.glow.amber = buildGlow(48, '#feae34');
    cache.glow.mint = buildGlow(48, '#8ff8e2');
    cache.glow.cyan = buildGlow(48, '#4d9be6');
    cache.glow.white = buildGlow(48, '#ffffff');
    cache.glow.red = buildGlow(48, '#ea4f36');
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

    /* clouds */
    var cf = bg.cloudsFar, cn = bg.cloudsNear;
    ctx.drawImage(cf[0], Math.round(((t * 1.1) % (W + 64)) - 64), 26);
    ctx.drawImage(cf[1], Math.round(((t * 0.8 + 120) % (W + 82)) - 82), 14);
    ctx.drawImage(cf[2], Math.round(((t * 1.4 + 40) % (W + 40)) - 40), 58);
    ctx.drawImage(cn[0], Math.round(((t * 2.6 + 30) % (W + 68)) - 68), 86);
    ctx.drawImage(cn[1], Math.round(((t * 2.1 + 130) % (W + 82)) - 82), 70);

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

  /* the game view-model `v` comes from game.js:
     { t, phase, prevPhase, blend, mode, boss: {flash, lunge, roar, dead, eye}, hero: {pose, flash, bob, guardT},
       rings: [{r, kind, alpha, hit}], shots: [{kind, x, y, s, a}], parts: [{x,y,w,h,c,a}], gauge, fever, feverK, rune }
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
    var bx = GEO.bossX, by = GEO.bossFootY;

    /* ---- fireflies / embers behind the duel ---- */
    drawMotes(ctx, p, t, v, false);

    /* ---- guardian 은록 ---- */
    drawBoss(ctx, v, i, t);

    /* ---- projectiles ---- */
    if (v.shots) {
      for (var s = 0; s < v.shots.length; s++) drawShot(ctx, v.shots[s], i);
    }

    /* ---- arena ground ---- */
    ctx.drawImage(cache.bg[i].ground, 0, 238);

    /* rune circle on the arena floor (pulses; brighter in FEVER) */
    var rp = 0.45 + 0.25 * Math.sin(t * 2.2) + (v.fever ? 0.3 : 0);
    if (v.fever) rp = 0.8 + 0.2 * Math.sin(t * 9);
    drawRuneCircle(ctx, p, t, rp, v);

    /* ---- hero ---- */
    drawHero(ctx, v, t);

    /* ---- parry rings + sweet ring ---- */
    drawRings(ctx, v, p, t);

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
    var bk = cache.boss[i], B = PH[i].boss;
    var ox = GEO.bossX - 42, oy = GEO.bossFootY - 90;
    var bob = Math.round(Math.sin(t * 1.7) * 1.1 + Math.sin(t * 0.7) * 0.5);
    var dead = v.boss && v.boss.dead ? v.boss.dead : 0;
    var roar = v.boss && v.boss.roar ? v.boss.roar : 0;
    var lunge = v.boss && v.boss.lunge ? v.boss.lunge : 0;
    var dx = ox + Math.round(lunge * 2), dy = oy + bob + Math.round(lunge * 2) - Math.round(roar * 2);

    /* aura glow behind the guardian */
    var gc = i === 2 ? 'red' : (i === 1 ? 'mint' : 'cyan');
    additive(ctx, cache.glow[gc], ox + 42 - 48, dy + 44 - 48, 0.14 + 0.04 * Math.sin(t * 1.9) + roar * 0.25);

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

    /* eyes flare + antler bud glow */
    var eyeK = 0.5 + 0.22 * Math.sin(t * 3.1) + (v.boss && v.boss.eye ? v.boss.eye : 0) * 0.5 + roar * 0.5;
    additive(ctx, cache.glow[i === 2 ? 'red' : 'gold'], dx + 35 - 16, dy + 36 - 16, clamp(eyeK * 0.4, 0, 0.8));
    additive(ctx, cache.glow[i === 2 ? 'red' : 'gold'], dx + 49 - 16, dy + 36 - 16, clamp(eyeK * 0.4, 0, 0.8));
    for (var b = 0; b < bk.buds.length; b++) {
      additive(ctx, cache.glow[i === 2 ? 'amber' : 'mint'], dx + bk.buds[b][0] - 9, dy + bk.buds[b][1] - 9, 0.22 + 0.18 * Math.sin(t * 2.4 + b));
    }
    // forehead jewel sparkle
    additive(ctx, cache.glow[i === 2 ? 'amber' : 'mint'], dx + 42 - 9, dy + 22 - 9, 0.16 + 0.1 * Math.sin(t * 2.8 + 1));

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

  function drawHero(ctx, v, t) {
    var pose = v.hero.pose || 'idle';
    var img = cache.hero[pose] || cache.hero.idle;
    var bob = v.hero.bob || 0;
    var hx = GEO.heroX - 18, hy = GEO.heroFootY - 42 + bob;
    /* lantern glow (warm against the cool forest) */
    additive(ctx, cache.glow.amber, hx + 4 - 24, hy + 8 - 24, 0.3 + 0.06 * Math.sin(t * 7.3) + (v.fever ? 0.18 : 0));
    additive(ctx, cache.glow.gold, hx + 4 - 10, hy + 8 - 10, 0.3 + 0.08 * Math.sin(t * 5.1));
    ctx.drawImage(img, hx, hy);
    if (v.hero.flash > 0.02) {
      ctx.save();
      ctx.globalAlpha = clamp(v.hero.flash, 0, 1) * 0.85;
      ctx.globalCompositeOperation = 'lighter';
      var tmp = mk(GEO.heroW, GEO.heroH);
      tmp.g.drawImage(img, 0, 0);
      tmp.g.globalCompositeOperation = 'source-atop';
      tmp.g.fillStyle = v.hero.flashC || '#ffffff';
      tmp.g.fillRect(0, 0, GEO.heroW, GEO.heroH);
      ctx.drawImage(tmp.c, hx, hy);
      ctx.restore();
    }
    /* the little moonlit blade glint while guarding */
    if (pose === 'guard') {
      additive(ctx, cache.glow.mint, hx + 30 - 12, hy + 12 - 12, 0.45);
    }
  }

  function drawRings(ctx, v, p, t) {
    var cx = GEO.ringX, cy = GEO.ringY;
    var fever = !!v.fever;
    /* fixed sweet-spot ring */
    var sweetCol = fever ? '#fee761' : p.rune;
    var sp = 0.55 + 0.25 * Math.sin(t * 4.2) + (v.ringPulse || 0) * 0.4;
    if (v.mode === 'run' || v.mode === 'pause') {
      pixelRing(ctx, cx, cy, 14, sweetCol, 1, clamp(sp, 0.25, 1));
      // four small tick marks
      ctx.globalAlpha = clamp(sp, 0.25, 1);
      ctx.fillStyle = sweetCol;
      ctx.fillRect(cx, cy - 16, 1, 2); ctx.fillRect(cx, cy + 15, 1, 2);
      ctx.fillRect(cx - 16, cy, 2, 1); ctx.fillRect(cx + 15, cy, 2, 1);
      ctx.globalAlpha = 1;
    }
    if (!v.rings) return;
    for (var i = 0; i < v.rings.length; i++) {
      var r = v.rings[i];
      if (r.alpha !== undefined && r.alpha < 0.05) continue;
      var col = r.kind === 'claw' ? '#fee761' : (r.kind === 'dart' ? '#8ff8e2' : '#c8fff4');
      if (fever) col = '#fee761';
      var th = r.kind === 'claw' ? 2 : 1;
      // double ring for heavy attacks
      if (r.kind === 'claw') pixelRing(ctx, cx, cy, r.r + 2, '#f9c22b', 1, (r.alpha === undefined ? 1 : r.alpha) * 0.7);
      pixelRing(ctx, cx, cy, r.r, col, th, r.alpha === undefined ? 1 : r.alpha);
      // fading inner afterimage for speed feel
      if (r.r > 20) pixelRing(ctx, cx, cy, r.r + (r.kind === 'claw' ? 5 : 3), col, 1, (r.alpha === undefined ? 1 : r.alpha) * 0.28);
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
