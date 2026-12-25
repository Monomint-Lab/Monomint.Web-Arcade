/* MonoMint · NO.16 세계 신화 카드 — card art (v2.0.0)
   Every picture is inline SVG built here from simple parts (no image files),
   in one "gilded engraving" style: a deep night backdrop with the region's
   ornament, a moon halo, and the creature as a toned silhouette with a thin
   gold rim and glowing eyes. A card row in cards-data.js names a body plan
   ("a") and features ("f": "horn:2 tails:9 wing:feather"); the plan draws
   that creature's own silhouette. viewBox 0 0 120 120.
   The page (game.js) and the node tests load this same file. */
(function (root) {
  'use strict';

  var GOLD = '#f2dc9b', GOLD2 = '#caa75e';
  function h(n) { return Math.round(n * 10) / 10; }

  /* one shared drawing context per card (fill gradient, rim, eye colour) */
  function Ctx(card) {
    var id = card.id;
    this.id = id;
    this.F = 'url(#cf' + id + ')';
    this.F2 = 'url(#cg' + id + ')';
    this.acc = card.c[2];
    this.eye = card.c[3] || '#fff1b0';
  }
  Ctx.prototype.rim = function (w) { return ' stroke="' + GOLD + '" stroke-width="' + (w || 1.3) + '" stroke-linejoin="round" stroke-linecap="round"'; };
  Ctx.prototype.p = function (d, fill, w) { return '<path d="' + d + '" fill="' + (fill || this.F) + '"' + this.rim(w) + '/>'; };
  Ctx.prototype.e = function (cx, cy, rx, ry, fill, w) { return '<ellipse cx="' + h(cx) + '" cy="' + h(cy) + '" rx="' + h(rx) + '" ry="' + h(ry) + '" fill="' + (fill || this.F) + '"' + this.rim(w) + '/>'; };
  Ctx.prototype.c = function (cx, cy, r, fill, w) { return '<circle cx="' + h(cx) + '" cy="' + h(cy) + '" r="' + h(r) + '" fill="' + (fill || this.F) + '"' + this.rim(w) + '/>'; };
  /* thin gold engraving line (no fill) */
  Ctx.prototype.l = function (d, w, o) { return '<path d="' + d + '" fill="none" stroke="' + GOLD + '" stroke-width="' + (w || 0.9) + '" stroke-linecap="round" stroke-linejoin="round" opacity="' + (o === undefined ? 0.6 : o) + '"/>'; };
  /* thick tube (serpent bodies, tails, limbs): gold rim under a body stroke */
  Ctx.prototype.tube = function (d, w) {
    return '<path d="' + d + '" fill="none" stroke="' + GOLD + '" stroke-width="' + h(w + 2.6) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="' + d + '" fill="none" stroke="' + this.F + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
  };
  /* glowing eye */
  Ctx.prototype.eyeAt = function (x, y, r) {
    r = r || 2;
    return '<circle cx="' + h(x) + '" cy="' + h(y) + '" r="' + h(r * 2.4) + '" fill="' + this.eye + '" opacity=".22"/><circle cx="' + h(x) + '" cy="' + h(y) + '" r="' + h(r) + '" fill="' + this.eye + '"/><circle cx="' + h(x + r * 0.3) + '" cy="' + h(y - r * 0.35) + '" r="' + h(r * 0.35) + '" fill="#fff"/>';
  };
  Ctx.prototype.flame = function (x, y, s, fill) {
    s = s || 1;
    return '<path d="M' + h(x) + ' ' + h(y) + ' q' + h(-6 * s) + ' ' + h(-6 * s) + ' ' + h(-1 * s) + ' ' + h(-16 * s) + ' q' + h(1 * s) + ' ' + h(6 * s) + ' ' + h(5 * s) + ' ' + h(6 * s) + ' q' + h(2 * s) + ' ' + h(-5 * s) + ' 0 ' + h(-9 * s) + ' q' + h(10 * s) + ' ' + h(9 * s) + ' ' + h(2 * s) + ' ' + h(19 * s) + ' Z" fill="' + (fill || this.acc) + '" opacity=".9"/>';
  };

  /* feature string → object: "horn:2 tails:9 glow" → {horn:'2', tails:'9', glow:true} */
  function feats(s) {
    var o = {};
    String(s || '').split(/\s+/).forEach(function (t) {
      if (!t) return;
      var i = t.indexOf(':');
      if (i < 0) o[t] = true; else o[t.slice(0, i)] = t.slice(i + 1);
    });
    return o;
  }

  /* cubic bézier helpers for bodies that bend */
  function bz(p, t) {
    var u = 1 - t;
    return [u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6],
            u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]];
  }
  function bzN(p, t) {
    var a = bz(p, Math.max(0, t - 0.01)), b = bz(p, Math.min(1, t + 0.01));
    var dx = b[0] - a[0], dy = b[1] - a[1], m = Math.sqrt(dx * dx + dy * dy) || 1;
    return [-dy / m, dx / m];
  }
  function bzD(p) { return 'M' + p[0] + ' ' + p[1] + ' C' + p[2] + ' ' + p[3] + ' ' + p[4] + ' ' + p[5] + ' ' + p[6] + ' ' + p[7]; }

  /* ======================= heads (facing left) ======================= */
  function head(K, type, x, y, s) {
    s = s || 1;
    var o = '', P = function (d) { return K.p(d); };
    function T(px, py) { return h(x + px * s) + ' ' + h(y + py * s); }
    var eye = [x - 2 * s, y - 3 * s], top = [x + 2 * s, y - 10 * s];
    switch (type) {
      case 'canine':
        o += P('M' + T(14, -4) + ' L' + T(8, -18) + ' L' + T(2, -8) + ' L' + T(-4, -16) + ' L' + T(-6, -6) + ' Q' + T(-16, -4) + ' ' + T(-22, 2) + ' Q' + T(-12, 8) + ' ' + T(0, 9) + ' Q' + T(12, 8) + ' ' + T(14, -4) + ' Z');
        o += K.l('M' + T(-20, 2) + ' Q' + T(-12, 4) + ' ' + T(-4, 3));
        eye = [x - 4 * s, y - 3 * s]; top = [x + 4 * s, y - 14 * s];
        break;
      case 'horse':
        o += P('M' + T(10, -12) + ' L' + T(6, -20) + ' L' + T(2, -11) + ' Q' + T(-10, -10) + ' ' + T(-18, 4) + ' Q' + T(-20, 10) + ' ' + T(-12, 10) + ' Q' + T(0, 4) + ' ' + T(12, 6) + ' Q' + T(16, -4) + ' ' + T(10, -12) + ' Z');
        o += K.l('M' + T(-17, 6) + ' Q' + T(-14, 7) + ' ' + T(-11, 6));
        eye = [x - 2 * s, y - 6 * s]; top = [x + 2 * s, y - 14 * s];
        break;
      case 'bull':
        o += P('M' + T(12, -8) + ' Q' + T(4, -14) + ' ' + T(-8, -10) + ' Q' + T(-18, -2) + ' ' + T(-16, 8) + ' Q' + T(-6, 12) + ' ' + T(10, 8) + ' Q' + T(16, 2) + ' ' + T(12, -8) + ' Z');
        o += K.l('M' + T(-15, 6) + ' Q' + T(-10, 8) + ' ' + T(-6, 6));
        eye = [x - 4 * s, y - 4 * s]; top = [x, y - 12 * s];
        break;
      case 'boar':
        o += P('M' + T(12, -10) + ' L' + T(6, -16) + ' L' + T(2, -10) + ' Q' + T(-12, -8) + ' ' + T(-20, 2) + ' L' + T(-20, 8) + ' Q' + T(-6, 12) + ' ' + T(12, 8) + ' Z');
        o += '<path d="M' + T(-14, 6) + ' Q' + T(-18, 0) + ' ' + T(-22, -4) + '" fill="none" stroke="#fff6e0" stroke-width="' + h(2.4 * s) + '" stroke-linecap="round"/>';
        eye = [x - 4 * s, y - 4 * s];
        break;
      case 'bird':
        o += K.c(x, y, 9 * s) + P('M' + T(-7, -3) + ' L' + T(-22, 2) + ' L' + T(-7, 4) + ' Z');
        eye = [x - 2 * s, y - 2 * s]; top = [x + 1 * s, y - 9 * s];
        break;
      case 'hook':
        o += K.c(x, y, 9 * s) + P('M' + T(-6, -5) + ' Q' + T(-18, -6) + ' ' + T(-18, 4) + ' Q' + T(-14, 1) + ' ' + T(-7, 4) + ' Z');
        eye = [x - 2 * s, y - 2 * s]; top = [x + 1 * s, y - 9 * s];
        break;
      case 'human':
        o += K.c(x, y, 9 * s);
        eye = [x - 4 * s, y - 1 * s]; top = [x, y - 9 * s];
        break;
      case 'ape':
        o += K.c(x, y, 11 * s) + K.e(x - 5 * s, y + 3 * s, 7 * s, 6 * s);
        eye = [x - 4 * s, y - 3 * s];
        break;
      case 'reptile':
        o += P('M' + T(12, -8) + ' Q' + T(0, -12) + ' ' + T(-10, -6) + ' L' + T(-24, -2) + ' Q' + T(-26, 4) + ' ' + T(-22, 6) + ' L' + T(-6, 8) + ' Q' + T(10, 10) + ' ' + T(12, -8) + ' Z');
        o += K.l('M' + T(-24, 2) + ' L' + T(-8, 2), 0.9, 0.7);
        eye = [x - 2 * s, y - 6 * s]; top = [x + 2 * s, y - 11 * s];
        break;
      default: // cat
        o += P('M' + T(10, -10) + ' L' + T(8, -20) + ' L' + T(1, -13) + ' Q' + T(-4, -14) + ' ' + T(-8, -12) + ' L' + T(-12, -20) + ' L' + T(-14, -8) + ' Q' + T(-20, 0) + ' ' + T(-16, 7) + ' Q' + T(-4, 14) + ' ' + T(10, 8) + ' Q' + T(15, -2) + ' ' + T(10, -10) + ' Z');
        o += K.l('M' + T(-15, 4) + ' Q' + T(-11, 7) + ' ' + T(-7, 5));
        eye = [x - 7 * s, y - 4 * s]; top = [x - 2 * s, y - 14 * s];
    }
    return { svg: o, eye: eye, top: top, x: x, y: y, s: s };
  }
  function horns(K, kind, hx, hy, s) {
    s = s || 1;
    function T(px, py) { return h(hx + px * s) + ' ' + h(hy + py * s); }
    switch (kind) {
      case '1': return K.p('M' + T(-3, 2) + ' L' + T(-10, -20) + ' L' + T(3, 1) + ' Z', GOLD2, 1);
      case 'antler': return K.l('M' + T(0, 2) + ' Q' + T(-2, -10) + ' ' + T(-8, -18) + ' M' + T(-3, -8) + ' L' + T(-12, -10) + ' M' + T(-5, -13) + ' L' + T(-2, -22) + ' M' + T(4, 2) + ' Q' + T(8, -10) + ' ' + T(14, -16) + ' M' + T(7, -6) + ' L' + T(14, -6), 2.2, 1);
      case 'curl': return '<path d="M' + T(0, 0) + ' Q' + T(12, -6) + ' ' + T(12, 4) + ' Q' + T(10, 12) + ' ' + T(2, 8) + '" fill="none" stroke="' + GOLD2 + '" stroke-width="' + h(4 * s) + '" stroke-linecap="round"/>';
      case 'bull': return K.l('M' + T(-6, 0) + ' Q' + T(-16, -4) + ' ' + T(-14, -14) + ' M' + T(6, 0) + ' Q' + T(14, -6) + ' ' + T(12, -16), 3, 1);
      default: return K.p('M' + T(-5, 1) + ' Q' + T(-10, -10) + ' ' + T(-6, -16) + ' Q' + T(-4, -8) + ' ' + T(-1, 0) + ' Z', GOLD2, 1) + K.p('M' + T(3, 1) + ' Q' + T(4, -10) + ' ' + T(10, -15) + ' Q' + T(8, -7) + ' ' + T(7, 0) + ' Z', GOLD2, 1);
    }
  }
  function wings(K, kind, x, y, s) {
    s = s || 1;
    var o = '';
    function T(px, py) { return h(x + px * s) + ' ' + h(y + py * s); }
    if (kind === 'bat') {
      o += K.p('M' + T(0, 0) + ' Q' + T(10, -30) + ' ' + T(38, -38) + ' Q' + T(34, -24) + ' ' + T(40, -14) + ' Q' + T(30, -16) + ' ' + T(28, -6) + ' Q' + T(20, -10) + ' ' + T(16, 0) + ' Q' + T(8, -4) + ' ' + T(0, 0) + ' Z', K.F2);
      o += K.l('M' + T(0, 0) + ' L' + T(38, -38) + ' M' + T(6, -10) + ' L' + T(28, -6) + ' M' + T(4, -6) + ' L' + T(16, 0));
    } else {
      o += K.p('M' + T(0, 0) + ' Q' + T(4, -34) + ' ' + T(36, -42) + ' Q' + T(32, -30) + ' ' + T(36, -22) + ' Q' + T(28, -20) + ' ' + T(30, -12) + ' Q' + T(22, -12) + ' ' + T(22, -4) + ' Q' + T(12, -6) + ' ' + T(0, 0) + ' Z', K.F2);
      o += K.l('M' + T(4, -8) + ' Q' + T(14, -26) + ' ' + T(32, -36) + ' M' + T(8, -6) + ' Q' + T(18, -18) + ' ' + T(30, -22) + ' M' + T(10, -4) + ' Q' + T(18, -10) + ' ' + T(26, -12));
    }
    return o;
  }

  /* ======================= body plans ======================= */

  /* four-legged beast, side view facing left */
  function beast(K, f) {
    var o = '', ht = f.head || 'cat', big = f.size === 'big' ? 1.1 : 1;
    var n = +(f.tails || 1);
    if (f.wing) o += wings(K, f.wing, 66, 60, 1.1);
    var tx = 98, ty = 64;
    for (var i = 0; i < n; i++) {
      var a = n === 1 ? -0.35 : -2.05 + i * (2.3 / Math.max(1, n - 1)), L = n > 4 ? 34 : 30;
      var ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L;
      var mx = tx + Math.cos(a - 0.35) * L * 0.6, my = ty + Math.sin(a - 0.35) * L * 0.6;
      var nx2 = tx + Math.cos(a + 0.35) * L * 0.55, ny2 = ty + Math.sin(a + 0.35) * L * 0.55;
      if (f.tail === 'snake') o += K.tube('M' + tx + ' ' + ty + ' Q' + h(tx + 18) + ' ' + h(ty + 10) + ' ' + h(ex + 4) + ' ' + h(ey - 6), 5) + K.c(ex + 4, ey - 8, 4) + K.eyeAt(ex + 2, ey - 9, 0.9);
      else if (f.tail === 'thin') o += K.tube('M' + tx + ' ' + ty + ' Q' + h(tx + 16) + ' ' + h(ty + 4) + ' ' + h(ex) + ' ' + h(ey), 2.6) + K.p('M' + h(ex) + ' ' + h(ey) + ' l4 -6 l2 7 Z', GOLD2, 0.8);
      else if (f.tail === 'fire') o += K.flame(ex - 2, ey + 6, 1.1);
      else o += K.p('M' + tx + ' ' + (ty - 2) + ' Q' + h(mx) + ' ' + h(my) + ' ' + h(ex) + ' ' + h(ey) + ' Q' + h(nx2) + ' ' + h(ny2) + ' ' + tx + ' ' + (ty + 3) + ' Z', i % 2 ? K.F : K.F2, 1.1) +
        K.l('M' + h(tx + Math.cos(a) * 8) + ' ' + h(ty + Math.sin(a) * 8) + ' L' + h(tx + Math.cos(a) * (L - 6)) + ' ' + h(ty + Math.sin(a) * (L - 6)), 0.7, 0.5);
    }
    if (f.legs === '8') o += K.p('M58 84 Q58 96 60 108 L66 109 L66 105 Q64 96 66 86 Z', K.F2) + K.p('M70 82 Q78 88 76 98 L74 108 L80 109 L82 100 Q86 90 80 80 Z', K.F2);
    // far legs
    o += K.p('M50 84 Q50 96 52 108 L58 109 L58 105 Q56 96 58 86 Z', K.F2) + K.p('M86 80 Q96 86 92 96 L90 107 L96 108 L98 102 L100 93 Q103 84 96 76 Z', K.F2);
    // body (arched back, deep chest)
    o += K.p('M30 72 Q30 58 46 56 Q60 52 74 56 Q90 52 100 62 Q104 74 96 84 Q86 92 70 88 Q56 92 44 88 Q30 84 30 72 Z');
    o += K.l('M40 64 Q60 58 92 62', 0.8, 0.35);
    if (f.pat === 'stripe') o += K.l('M50 57 Q54 70 50 86 M62 55 Q66 70 62 88 M74 56 Q78 70 74 86 M86 58 Q90 70 86 84', 1.6, 0.75);
    if (f.pat === 'scale') { for (var r = 0; r < 3; r++) for (var q = 0; q < 6; q++) o += K.l('M' + (42 + q * 8 + (r % 2) * 4) + ' ' + (62 + r * 8) + ' q4 5 8 0', 0.9, 0.55); }
    if (f.pat === 'spot') o += '<g fill="' + GOLD + '" opacity=".5"><circle cx="56" cy="64" r="2.4"/><circle cx="70" cy="72" r="2.6"/><circle cx="84" cy="64" r="2.2"/><circle cx="62" cy="80" r="2"/><circle cx="90" cy="76" r="2"/></g>';
    if (f.pat === 'cloud') o += K.l('M48 72 q4 -6 8 0 q4 -6 8 0 M68 64 q4 -6 8 0 q4 -6 8 0 M74 80 q4 -6 8 0', 1.2, 0.7);
    // near legs
    o += K.p('M38 82 Q38 96 39 109 L46 110 L46 106 Q45 96 48 86 Z') + K.p('M78 80 Q90 84 86 96 L83 108 L90 110 L92 104 L95 94 Q99 84 92 76 Z');
    if (f.feet === 'hoof') o += '<path d="M39 108 h7 M83 108 h7" stroke="' + GOLD2 + '" stroke-width="3"/>';
    if (f.flame) o += K.flame(42, 112, 0.6) + K.flame(86, 112, 0.6) + K.flame(62, 56, 0.8);
    var hx = 26, hy = 50, hs = big;
    if (ht === 'horse') { hx = 24; hy = 40; }
    o += K.p('M31 68 Q28 ' + (hy + 4) + ' ' + (hx + 6) + ' ' + (hy + 2) + ' L' + (hx + 14) + ' ' + (hy - 2) + ' Q44 ' + (hy + 6) + ' 48 58 Z');
    var heads = f.headless ? 0 : +(f.heads || 1), out = '';
    if (f.headless) out += K.flame(hx + 10, hy + 8, 1.2) + K.flame(hx + 4, hy + 10, 0.9);
    for (var k = 0; k < heads; k++) {
      var dx = heads === 1 ? 0 : (heads - 1 - k) * 9 - 4, dy = heads === 1 ? 0 : (k - (heads - 1) / 2) * 9;
      if (f.mane) {
        var mr = f.mane === 'big' ? 18 : 14;
        for (var m = 0; m < 9; m++) { var ma = -0.2 + m * 0.42; out += K.p('M' + h(hx + dx + 2) + ' ' + h(hy + dy) + ' L' + h(hx + dx + 2 + Math.cos(ma) * mr) + ' ' + h(hy + dy + Math.sin(ma) * mr) + ' L' + h(hx + dx + 2 + Math.cos(ma + 0.3) * (mr - 4)) + ' ' + h(hy + dy + Math.sin(ma + 0.3) * (mr - 4)) + ' Z', K.F2, 0.9); }
      }
      var H = head(K, ht, hx + dx, hy + dy, hs);
      if (f.horn) out += horns(K, f.horn, H.top[0], H.top[1] + 2, 0.9);
      out += H.svg + K.eyeAt(H.eye[0], H.eye[1], f.eyes === 'big' ? 2.4 : 1.8);
      if (f.beard) out += K.p('M' + h(H.x - 12) + ' ' + h(H.y + 6) + ' q2 10 6 12 q0 -8 2 -12 Z', K.F2, 0.9);
    }
    o += out;
    if (f.glow) o = '<circle cx="64" cy="70" r="46" fill="' + K.eye + '" opacity=".12"/>' + o;
    return o;
  }

  /* a raised, layered feather wing (x,y = shoulder) */
  function birdWing(K, x, y, s, far) {
    function T(px, py) { return h(x + px * s) + ' ' + h(y + py * s); }
    var o = K.p('M' + T(0, 0) + ' Q' + T(-4, -30) + ' ' + T(22, -50) + ' Q' + T(26, -40) + ' ' + T(34, -42) + ' Q' + T(34, -32) + ' ' + T(44, -30) + ' Q' + T(40, -22) + ' ' + T(48, -16) + ' Q' + T(38, -12) + ' ' + T(40, -4) + ' Q' + T(24, -2) + ' ' + T(0, 0) + ' Z', far ? K.F2 : K.F);
    o += K.l('M' + T(4, -6) + ' Q' + T(6, -30) + ' ' + T(22, -46) + ' M' + T(8, -5) + ' Q' + T(16, -26) + ' ' + T(32, -38) + ' M' + T(12, -4) + ' Q' + T(24, -18) + ' ' + T(42, -26) + ' M' + T(14, -3) + ' Q' + T(28, -8) + ' ' + T(44, -14), 0.8, far ? 0.35 : 0.6);
    return o;
  }

  /* bird, side view facing left, wings up */
  function bird(K, f) {
    var o = '';
    switch (f.tail) {
      case 'plume':
        for (var i = 0; i < 5; i++) o += K.tube('M80 80 Q' + (98 + i * 3) + ' ' + (88 + i * 6) + ' ' + (110 - i * 3) + ' ' + (104 + i * 3), 2.4) + K.c(110 - i * 3, 104 + i * 3, 3.6, K.F2, 1);
        break;
      case 'fire': o += K.flame(102, 110, 1.4) + K.flame(92, 112, 1) + K.flame(110, 98, 0.9); break;
      case 'fan': for (var j = 0; j < 7; j++) { var a = -0.6 + j * 0.28; o += K.p('M80 78 L' + h(80 + Math.cos(a) * 36) + ' ' + h(84 + Math.sin(a) * 36) + ' L' + h(80 + Math.cos(a + 0.18) * 34) + ' ' + h(84 + Math.sin(a + 0.18) * 34) + ' Z', K.F2, 1); } break;
      default: o += K.p('M80 76 L110 92 L104 96 L112 102 L80 88 Z', K.F2);
    }
    o += f.wing === 'bat' ? wings(K, 'bat', 70, 66, 1.05) : birdWing(K, 56, 60, 0.82, true);
    var nl = +(f.legs || 2);
    for (var k = 0; k < nl; k++) o += K.l('M' + (60 + k * 7) + ' 88 L' + (58 + k * 7) + ' 108 l-5 3 M' + (58 + k * 7) + ' 108 l4 3', 2, 0.95);
    o += K.p('M44 60 Q46 50 58 52 Q80 56 84 74 Q86 90 66 92 Q50 92 46 80 Q42 70 44 60 Z');
    o += K.l('M52 70 Q60 64 70 70 M54 78 Q62 72 72 78 M58 86 Q66 80 74 84');
    var heads = +(f.heads || 1);
    for (var hh = 0; hh < heads; hh++) {
      var dx = heads === 1 ? 0 : hh * 12 - 6, dy = heads === 1 ? 0 : -hh * 8;
      o += K.p('M' + (46 + dx) + ' ' + (62 + dy) + ' Q' + (38 + dx) + ' ' + (50 + dy) + ' ' + (40 + dx) + ' ' + (40 + dy) + ' L' + (50 + dx) + ' ' + (42 + dy) + ' Q' + (52 + dx) + ' ' + (52 + dy) + ' ' + (56 + dx) + ' ' + (56 + dy) + ' Z');
      var H = head(K, f.face === 'human' ? 'human' : f.face === 'cat' ? 'cat' : (f.beak === 'hook' ? 'hook' : 'bird'), 42 + dx, 36 + dy, f.face === 'cat' ? 0.8 : 1);
      o += H.svg;
      if (f.face === 'human') o += K.p('M' + (33 + dx) + ' ' + (30 + dy) + ' Q' + (42 + dx) + ' ' + (22 + dy) + ' ' + (51 + dx) + ' ' + (30 + dy) + ' L' + (51 + dx) + ' ' + (40 + dy) + ' Q' + (46 + dx) + ' ' + (32 + dy) + ' ' + (37 + dx) + ' ' + (34 + dy) + ' Z', K.F2, 0.9);
      if (f.crest === 'flame') o += K.flame(46 + dx, 28 + dy, 0.7) + K.flame(50 + dx, 30 + dy, 0.55);
      else if (f.crest) o += K.l('M' + (46 + dx) + ' ' + (28 + dy) + ' Q' + (50 + dx) + ' ' + (16 + dy) + ' ' + (58 + dx) + ' ' + (14 + dy) + ' M' + (48 + dx) + ' ' + (29 + dy) + ' Q' + (56 + dx) + ' ' + (22 + dy) + ' ' + (62 + dx) + ' ' + (22 + dy), 1.6, 0.95) + K.c(58 + dx, 14 + dy, 2, GOLD, 0.6) + K.c(62 + dx, 22 + dy, 1.8, GOLD, 0.6);
      if (f.comb) o += K.p('M' + (38 + dx) + ' ' + (28 + dy) + ' q2 -6 5 -2 q2 -6 5 -1 q3 -4 4 2 Z', K.acc, 0.8);
      o += K.eyeAt(H.eye[0], H.eye[1], 1.7);
    }
    o += f.wing === 'bat' ? wings(K, 'bat', 64, 70, 0.95) : birdWing(K, 62, 66, 1, false);
    if (f.glow) o = '<circle cx="60" cy="62" r="48" fill="' + K.eye + '" opacity=".12"/>' + o;
    if (f.fire) o = '<circle cx="62" cy="64" r="44" fill="' + K.acc + '" opacity=".18"/>' + o;
    return o;
  }

  /* eastern dragon: long whiskered serpent with legs */
  function dragon(K, f) {
    var o = '', P = [100, 112, 128, 70, 0, 92, 40, 38];
    if (f.wing) o += wings(K, 'feather', 66, 64, 1);
    o += K.p('M98 112 l14 -4 l-6 10 Z', K.F2, 1);
    var w = f.size === 'big' ? 15 : 12;
    o += K.tube(bzD(P), w);
    var inner = '';
    for (var t = 0.06; t < 0.95; t += 0.06) {
      var pt = bz(P, t), n = bzN(P, t);
      inner += K.l('M' + h(pt[0] - n[0] * w * 0.4) + ' ' + h(pt[1] - n[1] * w * 0.4) + ' L' + h(pt[0] + n[0] * w * 0.4) + ' ' + h(pt[1] + n[1] * w * 0.4), 0.8, 0.45);
      if (f.fin !== 'none') inner += '<path d="M' + h(pt[0] + n[0] * w * 0.5) + ' ' + h(pt[1] + n[1] * w * 0.5) + ' l' + h(n[0] * 6 + n[1] * 2) + ' ' + h(n[1] * 6 - n[0] * 2) + ' l' + h(-n[1] * 4) + ' ' + h(n[0] * 4) + ' Z" fill="' + GOLD2 + '" opacity=".9"/>';
    }
    o += inner;
    [0.3, 0.7].forEach(function (tt) {
      var pt = bz(P, tt), n = bzN(P, tt);
      var lx = pt[0] - n[0] * 12, ly = pt[1] - n[1] * 12;
      o += K.tube('M' + h(pt[0]) + ' ' + h(pt[1]) + ' L' + h(lx) + ' ' + h(ly + 4), 3.4) + K.l('M' + h(lx - 3) + ' ' + h(ly + 7) + ' l3 -3 l3 3', 1.2, 0.9);
    });
    var hx = 34, hy = 36;
    o += horns(K, f.horn || 'antler', hx + 6, hy - 6, 0.9);
    o += K.p('M' + (hx + 10) + ' ' + (hy - 8) + ' Q' + hx + ' ' + (hy - 12) + ' ' + (hx - 10) + ' ' + (hy - 6) + ' L' + (hx - 20) + ' ' + (hy - 2) + ' Q' + (hx - 22) + ' ' + (hy + 4) + ' ' + (hx - 18) + ' ' + (hy + 6) + ' L' + (hx - 4) + ' ' + (hy + 8) + ' Q' + (hx + 10) + ' ' + (hy + 8) + ' ' + (hx + 10) + ' ' + (hy - 8) + ' Z');
    o += K.l('M' + (hx - 20) + ' ' + (hy + 2) + ' L' + (hx - 6) + ' ' + (hy + 3), 0.9, 0.7);
    if (f.whisker !== 'none') o += K.l('M' + (hx - 18) + ' ' + (hy - 1) + ' Q' + (hx - 30) + ' ' + (hy - 10) + ' ' + (hx - 26) + ' ' + (hy - 22) + ' M' + (hx - 16) + ' ' + (hy + 5) + ' Q' + (hx - 30) + ' ' + (hy + 10) + ' ' + (hx - 28) + ' ' + (hy + 22), 1.2, 0.9);
    o += K.l('M' + (hx + 4) + ' ' + (hy - 8) + ' Q' + (hx + 16) + ' ' + (hy - 14) + ' ' + (hx + 22) + ' ' + (hy - 6) + ' M' + (hx + 6) + ' ' + (hy - 4) + ' Q' + (hx + 18) + ' ' + (hy - 6) + ' ' + (hx + 24) + ' ' + (hy + 2), 1.4, 0.8);
    o += K.eyeAt(hx - 4, hy - 4, 2);
    if (f.pearl) o += '<circle cx="' + (hx - 24) + '" cy="' + (hy + 26) + '" r="7" fill="' + K.eye + '" opacity=".35"/><circle cx="' + (hx - 24) + '" cy="' + (hy + 26) + '" r="4.4" fill="' + K.eye + '"' + K.rim(1) + '/>';
    if (f.fire) o += K.flame(hx - 28, hy + 10, 0.9);
    return o;
  }

  /* western dragon / wyvern / hydra */
  function wyrm(K, f) {
    var o = '';
    o += wings(K, 'bat', 70, 60, 1.25);
    o += K.tube('M96 92 Q116 96 112 112', 7) + K.p('M112 112 l-6 6 l10 2 Z', GOLD2, 1);
    if (f.legs !== '2') o += K.p('M84 86 L86 108 L92 108 L92 84 Z', K.F2);
    o += K.p('M44 82 Q46 64 66 62 Q92 62 98 84 Q96 98 78 98 L56 98 Q44 96 44 82 Z');
    o += K.l('M52 92 Q70 98 88 92 M54 86 Q70 92 86 86', 0.9, 0.55);
    o += K.p('M76 92 L76 112 L84 112 L84 92 Z') + (f.legs !== '2' ? K.p('M52 92 L50 112 L58 112 L60 94 Z') : '');
    var heads = +(f.heads || 1);
    for (var i = 0; i < heads; i++) {
      var ang = heads === 1 ? -2.2 : -2.9 + i * (1.6 / Math.max(1, heads - 1));
      var nx = 52 + Math.cos(ang) * 30, ny = 70 + Math.sin(ang) * 30;
      o += K.tube('M56 74 Q' + h(48 + Math.cos(ang) * 10) + ' ' + h(60 + Math.sin(ang) * 6) + ' ' + h(nx) + ' ' + h(ny), heads > 3 ? 4.6 : 6.4);
      var s = heads > 3 ? 0.62 : heads > 1 ? 0.78 : 0.95;
      var H = head(K, 'reptile', nx, ny, s);
      if (f.horn !== 'none') o += horns(K, f.horn || '2', H.top[0], H.top[1] + 2, s * 0.8);
      o += H.svg + K.eyeAt(H.eye[0], H.eye[1], 1.4 * s + 0.4);
      if (f.fire && i === 0) o += K.flame(nx - 24 * s, ny + 14 * s, 0.8);
    }
    return o;
  }

  /* serpent: coils + raised neck(s) */
  function serpent(K, f) {
    var o = '';
    if (f.wing) o += wings(K, 'feather', 58, 60, 1.1);
    o += K.tube('M18 104 Q40 116 64 108 Q92 100 100 108 Q108 116 88 116 L30 116', 10);
    o += K.tube('M28 96 Q60 84 92 96', 11);
    o += K.l('M26 108 q8 4 16 2 M48 110 q8 2 16 -2 M36 94 q8 -3 16 -4 M62 90 q8 1 16 4', 0.9, 0.5);
    var heads = +(f.heads || 1);
    for (var i = 0; i < heads; i++) {
      var off = heads === 1 ? 0 : (i - (heads - 1) / 2);
      var bx = 60 + off * 9, tx = 56 + off * 13, ty = 34 + Math.abs(off) * 6;
      o += K.tube('M' + h(bx) + ' 92 Q' + h(bx + 10 - off * 2) + ' 64 ' + h(tx) + ' ' + h(ty + 10), heads > 3 ? 5.4 : 8);
      var s = heads > 3 ? 0.6 : heads > 1 ? 0.75 : 1;
      if (f.hood) o += K.e(tx, ty + 8, 13 * s, 15 * s, K.F2);
      if (f.mane) for (var m = 0; m < 7; m++) o += K.p('M' + h(tx + 2) + ' ' + h(ty + 2) + ' l' + h(10 * s + m) + ' ' + h(-12 * s + m * 3) + ' l' + h(-3 * s) + ' ' + h(5 * s) + ' Z', GOLD2, 0.6);
      o += K.p('M' + h(tx + 8 * s) + ' ' + h(ty - 4 * s) + ' Q' + h(tx - 4 * s) + ' ' + h(ty - 10 * s) + ' ' + h(tx - 16 * s) + ' ' + h(ty - 2 * s) + ' Q' + h(tx - 18 * s) + ' ' + h(ty + 4 * s) + ' ' + h(tx - 12 * s) + ' ' + h(ty + 6 * s) + ' Q' + h(tx + 2 * s) + ' ' + h(ty + 10 * s) + ' ' + h(tx + 8 * s) + ' ' + h(ty + 4 * s) + ' Z');
      if (f.horn) o += horns(K, f.horn, tx, ty - 6 * s, s * 0.8);
      o += K.eyeAt(tx - 6 * s, ty - 2 * s, 1.6 * s + 0.3);
      o += K.l('M' + h(tx - 16 * s) + ' ' + h(ty + 2 * s) + ' l-5 2 m5 -2 l-5 -2', 1, 0.9);
    }
    if (f.fire) o += K.flame(30, 60, 1);
    return o;
  }

  /* standing figure: spirits, giants, witches, mer-folk, centaurs */
  function figure(K, f) {
    var o = '', big = f.size === 'big', small = f.size === 'small';
    var sx = big ? 1.18 : small ? 0.8 : 1, cx = 60, ty = small ? 46 : big ? 22 : 30;
    function X(v) { return h(cx + (v - 60) * sx); }
    if (f.aura) o += '<circle cx="60" cy="58" r="46" fill="' + K.eye + '" opacity=".13"/>';
    if (f.wing) o += wings(K, f.wing, cx + 4, ty + 34, 1) + '<g transform="translate(120 0) scale(-1 1)">' + wings(K, f.wing, 120 - cx + 4, ty + 34, 1) + '</g>';
    var lower = f.lower || 'robe';
    var waist = ty + 46;
    switch (lower) {
      case 'fish':
        o += K.p('M' + X(48) + ' ' + waist + ' Q' + X(46) + ' ' + (waist + 30) + ' ' + X(66) + ' ' + (waist + 40) + ' Q' + X(84) + ' ' + (waist + 46) + ' ' + X(92) + ' ' + (waist + 38) + ' L' + X(104) + ' ' + (waist + 30) + ' L' + X(98) + ' ' + (waist + 46) + ' L' + X(106) + ' ' + (waist + 56) + ' Q' + X(86) + ' ' + (waist + 56) + ' ' + X(64) + ' ' + (waist + 50) + ' Q' + X(36) + ' ' + (waist + 40) + ' ' + X(40) + ' ' + waist + ' Z');
        o += K.l('M' + X(50) + ' ' + (waist + 12) + ' q6 4 12 0 M' + X(54) + ' ' + (waist + 22) + ' q6 4 12 0 M' + X(62) + ' ' + (waist + 32) + ' q6 4 12 0', 0.9, 0.55);
        break;
      case 'snake':
        o += K.tube('M' + X(56) + ' ' + waist + ' Q' + X(52) + ' ' + (waist + 26) + ' ' + X(70) + ' ' + (waist + 32) + ' Q' + X(100) + ' ' + (waist + 40) + ' ' + X(86) + ' ' + (waist + 52) + ' Q' + X(60) + ' ' + (waist + 60) + ' ' + X(30) + ' ' + (waist + 52), 11);
        break;
      case 'horse':
        o += K.p('M' + X(84) + ' ' + (waist + 14) + ' L' + X(86) + ' 110 L' + X(92) + ' 110 L' + X(94) + ' ' + (waist + 12) + ' Z', K.F2) + K.p('M' + X(52) + ' ' + (waist + 14) + ' L' + X(52) + ' 110 L' + X(58) + ' 110 L' + X(60) + ' ' + (waist + 14) + ' Z', K.F2);
        o += K.tube('M' + X(100) + ' ' + (waist + 6) + ' Q' + X(112) + ' ' + (waist + 14) + ' ' + X(108) + ' ' + (waist + 30), 4);
        o += K.p('M' + X(46) + ' ' + (waist - 2) + ' Q' + X(48) + ' ' + (waist - 6) + ' ' + X(60) + ' ' + (waist - 4) + ' L' + X(92) + ' ' + (waist - 2) + ' Q' + X(104) + ' ' + waist + ' ' + X(102) + ' ' + (waist + 12) + ' Q' + X(100) + ' ' + (waist + 22) + ' ' + X(88) + ' ' + (waist + 22) + ' L' + X(56) + ' ' + (waist + 22) + ' Q' + X(44) + ' ' + (waist + 20) + ' ' + X(46) + ' ' + (waist - 2) + ' Z');
        o += K.p('M' + X(76) + ' ' + (waist + 16) + ' L' + X(76) + ' 112 L' + X(84) + ' 112 L' + X(84) + ' ' + (waist + 16) + ' Z') + K.p('M' + X(44) + ' ' + (waist + 16) + ' L' + X(44) + ' 112 L' + X(52) + ' 112 L' + X(52) + ' ' + (waist + 16) + ' Z');
        break;
      case 'legs': case 'goat': case 'bird': case 'scorp':
        if (lower === 'scorp') {
          o += K.tube('M' + X(64) + ' ' + (waist + 6) + ' Q' + X(96) + ' ' + (waist + 24) + ' ' + X(100) + ' ' + (waist - 4) + ' Q' + X(98) + ' ' + (waist - 22) + ' ' + X(86) + ' ' + (waist - 18), 6) + K.p('M' + X(86) + ' ' + (waist - 20) + ' l-6 -4 l2 8 Z', GOLD2, 1);
          for (var sl = 0; sl < 3; sl++) o += K.l('M' + X(52) + ' ' + (waist + 6 + sl * 5) + ' l-12 ' + (8 + sl * 3) + ' M' + X(68) + ' ' + (waist + 6 + sl * 5) + ' l12 ' + (8 + sl * 3), 1.8, 0.9);
          o += K.e(cx, waist + 8, 14 * sx, 10);
        } else {
          var lg = lower === 'goat' ? 'M' + X(50) + ' ' + waist + ' Q' + X(46) + ' ' + (waist + 22) + ' ' + X(54) + ' ' + (waist + 30) + ' L' + X(50) + ' ' + (waist + 52) : 'M' + X(52) + ' ' + waist + ' L' + X(50) + ' ' + (waist + 50);
          var rg = lower === 'goat' ? 'M' + X(68) + ' ' + waist + ' Q' + X(74) + ' ' + (waist + 22) + ' ' + X(66) + ' ' + (waist + 30) + ' L' + X(70) + ' ' + (waist + 52) : 'M' + X(68) + ' ' + waist + ' L' + X(70) + ' ' + (waist + 50);
          o += K.tube(lg, big ? 9 : 7) + K.tube(rg, big ? 9 : 7);
          if (lower === 'goat') o += K.l('M' + X(46) + ' ' + (waist + 52) + ' h8 M' + X(66) + ' ' + (waist + 52) + ' h8', 2.6, 1);
          if (lower === 'bird') o += K.l('M' + X(50) + ' ' + (waist + 50) + ' l-6 4 m6 -4 l2 6 m-2 -6 l6 3 M' + X(70) + ' ' + (waist + 50) + ' l-6 4 m6 -4 l2 6 m-2 -6 l6 3', 1.6, 1);
        }
        break;
      case 'float':
        o += K.p('M' + X(44) + ' ' + (waist - 6) + ' Q' + X(42) + ' ' + (waist + 26) + ' ' + X(58) + ' ' + (waist + 38) + ' Q' + X(70) + ' ' + (waist + 44) + ' ' + X(64) + ' ' + (waist + 56) + ' Q' + X(84) + ' ' + (waist + 40) + ' ' + X(76) + ' ' + (waist - 6) + ' Z', K.F2);
        break;
      default:
        o += K.p('M' + X(48) + ' ' + (waist - 8) + ' Q' + X(40) + ' ' + (waist + 22) + ' ' + X(34) + ' 112 L' + X(86) + ' 112 Q' + X(80) + ' ' + (waist + 22) + ' ' + X(72) + ' ' + (waist - 8) + ' Z');
        o += K.l('M' + X(60) + ' ' + (waist - 4) + ' L' + X(60) + ' 110 M' + X(46) + ' ' + (waist + 30) + ' Q' + X(60) + ' ' + (waist + 34) + ' ' + X(74) + ' ' + (waist + 30), 0.9, 0.5);
    }
    if (lower !== 'robe') o += K.p('M' + X(46) + ' ' + (ty + 18) + ' Q' + X(44) + ' ' + (waist - 6) + ' ' + X(50) + ' ' + (waist + 4) + ' L' + X(70) + ' ' + (waist + 4) + ' Q' + X(76) + ' ' + (waist - 6) + ' ' + X(74) + ' ' + (ty + 18) + ' Q' + X(60) + ' ' + (ty + 12) + ' ' + X(46) + ' ' + (ty + 18) + ' Z');
    else o += K.p('M' + X(46) + ' ' + (ty + 18) + ' Q' + X(42) + ' ' + (waist - 8) + ' ' + X(48) + ' ' + waist + ' L' + X(72) + ' ' + waist + ' Q' + X(78) + ' ' + (waist - 8) + ' ' + X(74) + ' ' + (ty + 18) + ' Q' + X(60) + ' ' + (ty + 12) + ' ' + X(46) + ' ' + (ty + 18) + ' Z');
    if (f.skeleton) o += K.l('M' + X(60) + ' ' + (ty + 18) + ' V' + (waist + 2) + ' M' + X(50) + ' ' + (ty + 24) + ' Q' + X(60) + ' ' + (ty + 28) + ' ' + X(70) + ' ' + (ty + 24) + ' M' + X(50) + ' ' + (ty + 31) + ' Q' + X(60) + ' ' + (ty + 35) + ' ' + X(70) + ' ' + (ty + 31) + ' M' + X(51) + ' ' + (ty + 38) + ' Q' + X(60) + ' ' + (ty + 42) + ' ' + X(69) + ' ' + (ty + 38), 1.4, 0.85);
    if (f.armor) o += K.l('M' + X(48) + ' ' + (ty + 24) + ' L' + X(72) + ' ' + (ty + 24) + ' M' + X(49) + ' ' + (ty + 32) + ' L' + X(71) + ' ' + (ty + 32), 1.4, 0.8);
    var arms = +(f.arms || 2);
    o += K.tube('M' + X(47) + ' ' + (ty + 20) + ' Q' + X(36) + ' ' + (ty + 30) + ' ' + X(38) + ' ' + (ty + 44), big ? 7 : 5.4);
    o += K.tube('M' + X(73) + ' ' + (ty + 20) + ' Q' + X(84) + ' ' + (ty + 30) + ' ' + X(82) + ' ' + (ty + 44), big ? 7 : 5.4);
    if (arms > 2) o += K.tube('M' + X(48) + ' ' + (ty + 26) + ' Q' + X(30) + ' ' + (ty + 24) + ' ' + X(26) + ' ' + (ty + 12), 4.4) + K.tube('M' + X(72) + ' ' + (ty + 26) + ' Q' + X(90) + ' ' + (ty + 24) + ' ' + X(94) + ' ' + (ty + 12), 4.4);
    switch (f.hold) {
      case 'club': o += K.p('M' + X(84) + ' ' + (ty + 46) + ' L' + X(96) + ' ' + (ty + 2) + ' Q' + X(104) + ' ' + (ty + 2) + ' ' + X(102) + ' ' + (ty + 10) + ' L' + X(88) + ' ' + (ty + 48) + ' Z', GOLD2, 1) + '<g fill="' + GOLD + '"><circle cx="' + X(98) + '" cy="' + (ty + 10) + '" r="1.4"/><circle cx="' + X(95) + '" cy="' + (ty + 20) + '" r="1.4"/></g>'; break;
      case 'staff': o += K.l('M' + X(82) + ' ' + (ty + 48) + ' L' + X(88) + ' ' + (ty - 6), 2.4, 1) + '<circle cx="' + X(88) + '" cy="' + (ty - 8) + '" r="4" fill="' + K.eye + '"/>'; break;
      case 'spear': o += K.l('M' + X(84) + ' ' + (ty + 70) + ' L' + X(90) + ' ' + (ty - 10), 2, 1) + K.p('M' + X(90) + ' ' + (ty - 18) + ' l-3 8 l6 0 Z', GOLD, 0.6); break;
      case 'lantern': o += K.l('M' + X(82) + ' ' + (ty + 44) + ' V' + (ty + 50), 1.2, 1) + '<rect x="' + X(78) + '" y="' + (ty + 50) + '" width="9" height="12" rx="3" fill="' + K.eye + '"' + K.rim(1) + '/>'; break;
      case 'head': o += K.c(X(84), ty + 46, 7, K.F2) + K.eyeAt(X(82), ty + 45, 1.2); break;
      case 'sword': o += K.l('M' + X(82) + ' ' + (ty + 44) + ' L' + X(98) + ' ' + (ty + 4), 2.4, 1) + K.l('M' + X(80) + ' ' + (ty + 38) + ' l8 4', 2, 1); break;
      case 'fan': o += K.p('M' + X(82) + ' ' + (ty + 44) + ' L' + X(92) + ' ' + (ty + 26) + ' Q' + X(100) + ' ' + (ty + 34) + ' ' + X(96) + ' ' + (ty + 44) + ' Z', GOLD2, 1); break;
      case 'harp': o += K.l('M' + X(80) + ' ' + (ty + 50) + ' Q' + X(96) + ' ' + (ty + 40) + ' ' + X(90) + ' ' + (ty + 22) + ' M' + X(84) + ' ' + (ty + 46) + ' L' + X(88) + ' ' + (ty + 28) + ' M' + X(87) + ' ' + (ty + 45) + ' L' + X(91) + ' ' + (ty + 30), 1.4, 1); break;
    }
    var hy = ty + 6;
    if (f.neck === 'long') { o += K.tube('M' + X(60) + ' ' + (ty + 14) + ' Q' + X(40) + ' ' + (ty - 4) + ' ' + X(74) + ' ' + (ty - 14) + ' Q' + X(96) + ' ' + (ty - 20) + ' ' + X(88) + ' ' + (ty - 4), 4); hy = ty - 2; cx = cx + 26 * sx; }
    var ht = f.head || 'human';
    if (f.headless) {
      o += '<ellipse cx="' + X(60) + '" cy="' + (ty + 14) + '" rx="7" ry="2.4" fill="' + K.eye + '" opacity=".8"/>';
    } else if (ht !== 'human' && ht !== 'hood') {
      var H = head(K, ht, X(62), hy, 0.95);
      if (f.horn) o += horns(K, f.horn, H.top[0], H.top[1] + 2, 0.8);
      o += H.svg + K.eyeAt(H.eye[0], H.eye[1], 1.6);
    } else {
      var hr = small ? 8 : big ? 11 : 9.5;
      if (f.hair === 'long') o += K.p('M' + X(50) + ' ' + (hy - 4) + ' Q' + X(44) + ' ' + (hy + 30) + ' ' + X(40) + ' ' + (hy + 48) + ' L' + X(52) + ' ' + (hy + 40) + ' L' + X(60) + ' ' + (hy + 50) + ' L' + X(68) + ' ' + (hy + 40) + ' L' + X(80) + ' ' + (hy + 48) + ' Q' + X(76) + ' ' + (hy + 30) + ' ' + X(70) + ' ' + (hy - 4) + ' Z', '#141018');
      if (f.hair === 'wild') for (var w2 = 0; w2 < 9; w2++) { var wa = Math.PI * (0.95 + w2 * 0.14); o += K.p('M' + X(60) + ' ' + hy + ' L' + h(cx + Math.cos(wa) * (hr + 9) * sx) + ' ' + h(hy + Math.sin(wa) * (hr + 9)) + ' L' + h(cx + Math.cos(wa + 0.2) * hr * sx) + ' ' + h(hy + Math.sin(wa + 0.2) * hr) + ' Z', K.acc, 0.8); }
      if (f.horn) o += horns(K, f.horn, cx, hy - hr + 2, small ? 0.7 : 0.9);
      if (ht === 'hood' || f.hat === 'hood') o += K.p('M' + X(46) + ' ' + (hy + 10) + ' Q' + X(46) + ' ' + (hy - 16) + ' ' + X(60) + ' ' + (hy - 18) + ' Q' + X(74) + ' ' + (hy - 16) + ' ' + X(74) + ' ' + (hy + 10) + ' Z', K.F2);
      o += '<circle cx="' + X(60) + '" cy="' + hy + '" r="' + hr + '" fill="' + (f.skin || K.F) + '"' + K.rim() + '/>';
      if (f.ears === 'point') o += K.p('M' + X(51) + ' ' + hy + ' l-7 -5 l5 8 Z', K.F, 0.9) + K.p('M' + X(69) + ' ' + hy + ' l7 -5 l-5 8 Z', K.F, 0.9);
      if (f.beard) o += K.p('M' + X(53) + ' ' + (hy + 4) + ' Q' + X(60) + ' ' + (hy + 26) + ' ' + X(67) + ' ' + (hy + 4) + ' Z', f.beard === 'white' ? '#e9e2d0' : K.F2, 0.9);
      if (f.face === 'none') { o += ''; }
      else if (f.eye === '1') o += K.eyeAt(X(60), hy - 1, 3.4);
      else if (f.eye === '3') o += K.eyeAt(X(56), hy, 1.4) + K.eyeAt(X(64), hy, 1.4) + K.eyeAt(X(60), hy - 5, 1.3);
      else o += K.eyeAt(X(56), hy, 1.5) + K.eyeAt(X(64), hy, 1.5);
      if (f.nose === 'long') o += K.p('M' + X(60) + ' ' + (hy + 1) + ' L' + X(46) + ' ' + (hy + 6) + ' L' + X(60) + ' ' + (hy + 5) + ' Z', K.acc, 0.9);
      if (f.beak) o += K.p('M' + X(58) + ' ' + (hy + 2) + ' L' + X(48) + ' ' + (hy + 6) + ' L' + X(60) + ' ' + (hy + 7) + ' Z', GOLD2, 0.9);
      if (f.mouth === 'fang') o += '<path d="M' + X(57) + ' ' + (hy + 5) + ' l1 3 l1 -3 M' + X(62) + ' ' + (hy + 5) + ' l1 3 l1 -3" fill="none" stroke="#fff" stroke-width="1"/>';
      if (f.mouth === 'wide') o += K.l('M' + X(54) + ' ' + (hy + 5) + ' Q' + X(60) + ' ' + (hy + 9) + ' ' + X(66) + ' ' + (hy + 5), 1.2, 1);
      switch (f.hat) {
        case 'straw': o += K.p('M' + X(40) + ' ' + (hy - 4) + ' L' + X(60) + ' ' + (hy - 18) + ' L' + X(80) + ' ' + (hy - 4) + ' Z', GOLD2, 1); break;
        case 'point': o += K.p('M' + X(46) + ' ' + (hy - 6) + ' L' + X(66) + ' ' + (hy - 34) + ' L' + X(74) + ' ' + (hy - 6) + ' Z', K.F2) + K.e(X(60), hy - 6, 18 * sx, 3, K.F2); break;
        case 'crown': o += K.p('M' + X(51) + ' ' + (hy - 6) + ' L' + X(52) + ' ' + (hy - 16) + ' L' + X(56) + ' ' + (hy - 10) + ' L' + X(60) + ' ' + (hy - 18) + ' L' + X(64) + ' ' + (hy - 10) + ' L' + X(68) + ' ' + (hy - 16) + ' L' + X(69) + ' ' + (hy - 6) + ' Z', GOLD, 0.6); break;
        case 'cap': o += K.p('M' + X(50) + ' ' + (hy - 4) + ' Q' + X(60) + ' ' + (hy - 20) + ' ' + X(70) + ' ' + (hy - 4) + ' Z', K.acc, 0.9); break;
        case 'gat': o += K.e(X(60), hy - 6, 17 * sx, 3, '#141018', 0.9) + '<rect x="' + X(54) + '" y="' + (hy - 15) + '" width="' + h(12 * sx) + '" height="9" rx="2" fill="#141018"' + K.rim(0.9) + '/>'; break;
        case 'veil': o += K.p('M' + X(49) + ' ' + (hy - 6) + ' Q' + X(60) + ' ' + (hy - 16) + ' ' + X(71) + ' ' + (hy - 6) + ' L' + X(74) + ' ' + (hy + 24) + ' L' + X(46) + ' ' + (hy + 24) + ' Z', '#f3efe6', 0.9) + K.eyeAt(X(56), hy, 1.3) + K.eyeAt(X(64), hy, 1.3); break;
        case 'helm': o += K.p('M' + X(50) + ' ' + (hy - 1) + ' Q' + X(50) + ' ' + (hy - 13) + ' ' + X(60) + ' ' + (hy - 13) + ' Q' + X(70) + ' ' + (hy - 13) + ' ' + X(70) + ' ' + (hy - 1) + ' Z', GOLD2, 1) + K.l('M' + X(50) + ' ' + (hy - 8) + ' l-8 -8 M' + X(70) + ' ' + (hy - 8) + ' l8 -8', 2, 1); break;
      }
    }
    if (f.flame) o += K.flame(X(40), ty + 60, 0.8) + K.flame(X(80), ty + 60, 0.8);
    if (f.chains) o += K.l('M' + X(38) + ' ' + (ty + 44) + ' q-4 10 2 18 M' + X(82) + ' ' + (ty + 44) + ' q4 10 -2 18', 1.2, 0.8);
    return o;
  }

  /* sea creatures */
  function sea(K, f) {
    var o = '', k = f.kind || 'octo';
    if (k === 'octo' || k === 'squid') {
      for (var i = 0; i < 8; i++) {
        var sx = 34 + i * 7.4, ex = 8 + i * 15, ey = 108 - (i % 2) * 10;
        o += K.tube('M' + h(sx) + ' 66 Q' + h(sx + (i < 4 ? -14 : 14)) + ' 92 ' + h(ex) + ' ' + h(ey) + ' q' + (i < 4 ? '-6 -2 -4 -8' : '6 -2 4 -8'), 4.4);
      }
      if (k === 'squid') o += K.p('M60 4 L84 40 L80 70 L40 70 L36 40 Z') + K.p('M36 38 L20 54 L40 56 Z M84 38 L100 54 L80 56 Z', K.F2);
      else o += K.p('M30 58 Q28 16 60 14 Q92 16 90 58 Q90 74 60 74 Q30 74 30 58 Z');
      o += K.l('M44 30 q6 -4 10 2 M66 30 q6 -4 10 2', 0.9, 0.5);
      return o + K.eyeAt(48, 52, 3) + K.eyeAt(72, 52, 3);
    }
    if (k === 'whale' || k === 'fish' || k === 'catfish' || k === 'shark') {
      o += K.p('M92 66 L116 44 Q110 66 116 90 Z', K.F2);
      if (k === 'shark') o += K.p('M56 42 Q62 14 78 42 Z', K.F2);
      else if (k !== 'whale') o += K.p('M48 44 Q60 24 76 42 Z', K.F2);
      o += K.p('M12 68 Q16 38 52 38 Q86 38 96 66 Q86 94 52 94 Q16 94 12 68 Z');
      o += K.l('M22 80 Q50 92 84 78', 1, 0.6);
      if (f.pat === 'scale') { for (var r = 0; r < 3; r++) for (var q = 0; q < 5; q++) o += K.l('M' + (36 + q * 10 + (r % 2) * 5) + ' ' + (52 + r * 10) + ' q5 6 10 0', 0.9, 0.5); }
      if (k === 'catfish') o += K.l('M14 70 Q2 76 0 92 M16 74 Q8 86 10 100', 1.6, 0.95);
      if (k === 'whale' && f.spout) o += K.l('M44 36 Q38 20 26 16 M44 36 Q50 20 62 16 M44 36 V12', 1.6, 0.8);
      if (f.skeleton) o += K.l('M30 66 H88 M40 56 V76 M50 54 V78 M60 54 V78 M70 56 V76 M80 58 V74', 1.4, 0.9);
      if (f.teeth) o += '<path d="M14 70 l3 4 l3 -4 l3 4 l3 -4 l3 4" fill="none" stroke="#fff" stroke-width="1.2"/>';
      if (f.lure) o += K.l('M26 42 Q24 14 6 16', 1.4, 1) + '<circle cx="6" cy="18" r="5" fill="' + K.eye + '"/>';
      if (f.island) o += K.p('M30 40 Q40 22 52 28 Q62 18 72 30 Q80 30 82 40 Z', '#3f6b4a', 1) + K.l('M56 28 V12 M56 14 q-6 -2 -10 2 M56 14 q6 -2 10 2', 1.4, 0.9);
      if (f.horn) o += horns(K, f.horn, 34, 40, 0.9);
      return o + K.eyeAt(28, 60, 2.4);
    }
    if (k === 'crab') {
      o += K.l('M30 80 L14 92 M30 88 L16 102 M34 94 L22 110 M90 80 L106 92 M90 88 L104 102 M86 94 L98 110', 2.4, 1);
      o += K.tube('M36 70 L24 54', 5) + K.tube('M84 70 L96 54', 5);
      o += K.p('M8 48 Q12 30 28 40 L22 50 L32 50 Q26 62 8 48 Z') + K.p('M112 48 Q108 30 92 40 L98 50 L88 50 Q94 62 112 48 Z');
      o += K.p('M24 78 Q26 54 60 54 Q94 54 96 78 Q90 98 60 98 Q30 98 24 78 Z');
      if (f.face === 'human') o += K.l('M44 70 Q52 66 58 72 M62 72 Q68 66 76 70 M50 86 Q60 80 70 86', 1.4, 0.9);
      return o + K.eyeAt(48, 50, 2) + K.eyeAt(72, 50, 2) + K.l('M48 52 V58 M72 52 V58', 1.4, 1);
    }
    if (k === 'turtle') {
      o += K.p('M22 98 L12 110 L28 106 Z M98 98 L108 110 L92 106 Z', K.F2);
      if (f.snake) o += K.tube('M96 92 Q118 80 104 60 Q92 44 100 30', 6) + K.c(102, 26, 6) + K.eyeAt(100, 25, 1.2);
      o += K.p('M18 96 Q20 52 60 50 Q100 52 102 96 Z');
      o += K.l('M44 94 L50 70 L70 70 L76 94 M50 70 L44 56 M70 70 L76 56 M60 70 V52 M30 86 L44 80 M90 86 L76 80', 1.1, 0.65);
      o += K.p('M20 98 Q60 106 100 98 L100 102 Q60 110 20 102 Z', K.F2);
      o += K.p('M26 86 Q10 80 8 70 Q10 60 22 64 Q30 70 30 80 Z');
      if (f.island) o += K.p('M40 52 Q48 34 58 40 Q66 30 76 42 Z', '#3f6b4a', 1);
      return o + K.eyeAt(14, 68, 1.8);
    }
    o += K.p('M24 66 Q24 22 60 22 Q96 22 96 66 Q88 74 78 66 Q69 74 60 66 Q51 74 42 66 Q33 74 24 66 Z');
    for (var t = 0; t < 5; t++) o += K.tube('M' + (34 + t * 13) + ' 70 Q' + (30 + t * 13) + ' 90 ' + (36 + t * 13) + ' 112', 2.4);
    return o + K.eyeAt(48, 48, 2) + K.eyeAt(72, 48, 2);
  }

  /* giant spider (+ optional upper body of a woman) */
  function spider(K, f) {
    var o = '';
    for (var i = 0; i < 4; i++) {
      var y = 74 + i * 6;
      o += K.tube('M52 ' + y + ' Q' + (30 - i * 2) + ' ' + (y - 26 + i * 8) + ' ' + (10 + i * 2) + ' ' + (y + 18 + i * 6), 2.6);
      o += K.tube('M68 ' + y + ' Q' + (90 + i * 2) + ' ' + (y - 26 + i * 8) + ' ' + (110 - i * 2) + ' ' + (y + 18 + i * 6), 2.6);
    }
    o += K.e(60, 94, 22, 18);
    if (f.pat === 'mark') o += K.l('M52 86 L60 96 L68 86 M52 100 L60 92 L68 100', 1.6, 0.9);
    if (f.pat === 'web') o += K.l('M42 90 Q60 84 78 90 M44 100 Q60 94 76 100 M60 78 V112', 1, 0.6);
    if (f.upper === 'woman') {
      o += K.p('M50 80 Q48 58 54 50 L66 50 Q72 58 70 80 Z');
      o += K.p('M52 36 Q46 60 44 76 L54 62 L60 72 L66 62 L76 76 Q74 60 68 36 Z', '#141018');
      return o + K.c(60, 38, 9) + K.eyeAt(56, 38, 1.3) + K.eyeAt(64, 38, 1.3);
    }
    o += K.c(60, 72, 13);
    return o + K.eyeAt(55, 70, 1.6) + K.eyeAt(65, 70, 1.6) + K.eyeAt(57, 64, 1) + K.eyeAt(63, 64, 1);
  }

  /* spirits and objects that come alive */
  function spirit(K, f) {
    var o = '', k = f.kind || 'orb';
    switch (k) {
      case 'wisp':
        o += '<circle cx="60" cy="70" r="40" fill="' + K.eye + '" opacity=".14"/>';
        o += K.p('M60 108 Q30 100 34 72 Q38 54 52 40 Q50 56 58 58 Q56 38 70 22 Q70 46 82 56 Q92 70 86 88 Q80 106 60 108 Z');
        o += '<path d="M60 100 Q44 94 46 78 Q50 66 58 60 Q60 72 68 70 Q74 80 72 90 Q68 100 60 100 Z" fill="' + K.eye + '" opacity=".55"/>';
        return o + K.eyeAt(54, 82, 2) + K.eyeAt(66, 82, 2);
      case 'sheet':
        o += K.p('M30 112 Q22 60 36 36 Q48 16 60 16 Q72 16 84 36 Q98 60 90 112 L82 104 L74 112 L66 104 L60 112 L52 104 L44 112 L38 104 Z');
        o += K.l('M44 60 Q40 80 42 100 M78 60 Q80 80 78 100', 0.9, 0.5);
        return o + K.eyeAt(50, 46, 2.6) + K.eyeAt(70, 46, 2.6);
      case 'egg':
        o += K.p('M40 80 Q34 100 30 114 L90 114 Q86 100 80 80 Q70 92 60 92 Q50 92 40 80 Z');
        return o + K.p('M60 14 Q86 16 88 52 Q90 86 60 90 Q30 86 32 52 Q34 16 60 14 Z', f.skin || '#efe6d4');
      case 'wall':
        o += K.p('M14 112 L18 24 Q60 14 102 24 L106 112 Z');
        o += K.l('M18 46 H102 M18 68 H102 M18 90 H102 M40 24 V46 M74 24 V46 M56 46 V68 M90 46 V68 M30 68 V90 M66 68 V90 M46 90 V112 M84 90 V112', 0.9, 0.55);
        return o + K.eyeAt(46, 56, 2.4) + K.eyeAt(74, 56, 2.4) + K.l('M52 78 Q60 82 68 78', 1.2, 0.9);
      case 'shadow':
        o += K.p('M60 10 Q80 12 82 40 Q92 70 96 114 L24 114 Q28 70 38 40 Q40 12 60 10 Z', '#0d0b14');
        return o + K.eyeAt(52, 34, 2.2) + K.eyeAt(68, 34, 2.2);
      case 'umbrella':
        o += K.p('M14 60 Q16 18 60 14 Q104 18 106 60 Q96 54 86 60 Q76 54 66 60 Q56 54 46 60 Q36 54 26 60 Q20 56 14 60 Z');
        o += K.l('M60 14 L60 60 M38 20 L46 60 M82 20 L74 60', 0.9, 0.6);
        o += K.tube('M60 60 V100', 3) + K.tube('M60 100 L52 116', 3.4);
        o += '<path d="M58 44 q2 14 8 18 q-2 -10 4 -14 Z" fill="#e2574c"/>';
        return o + K.eyeAt(60, 34, 3.6);
      case 'lantern':
        o += K.l('M60 4 V14', 1.4, 1) + K.p('M42 18 H78 L76 24 H44 Z', GOLD2, 1);
        o += K.p('M40 26 Q34 60 40 96 H80 Q86 60 80 26 Z');
        o += K.l('M40 40 H80 M38 54 H82 M38 68 H82 M40 82 H80', 0.9, 0.55);
        o += K.p('M42 98 H78 L76 104 H44 Z', GOLD2, 1);
        o += '<path d="M48 70 Q60 86 72 70 Q66 78 60 78 Q54 78 48 70 Z" fill="#2a0e10"/><path d="M56 78 q4 14 0 20 q8 -6 6 -20 Z" fill="#e2574c"/>';
        return o + K.eyeAt(50, 54, 2.8) + K.eyeAt(70, 54, 1.4);
      case 'wheel':
        o += '<circle cx="60" cy="64" r="44" fill="' + K.acc + '" opacity=".16"/>';
        for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; o += K.flame(60 + Math.cos(a) * 40, 64 + Math.sin(a) * 40 + 8, 0.6); }
        o += '<circle cx="60" cy="64" r="34" fill="none" stroke="' + GOLD + '" stroke-width="8"/><circle cx="60" cy="64" r="34" fill="none" stroke="' + K.F + '" stroke-width="5"/>';
        for (var j = 0; j < 8; j++) { var b = j / 8 * Math.PI * 2; o += K.l('M' + h(60 + Math.cos(b) * 18) + ' ' + h(64 + Math.sin(b) * 18) + ' L' + h(60 + Math.cos(b) * 32) + ' ' + h(64 + Math.sin(b) * 32), 2, 0.8); }
        o += K.c(60, 64, 17);
        return o + K.eyeAt(54, 62, 2) + K.eyeAt(66, 62, 2) + K.l('M52 72 Q60 68 68 72', 1.2, 1);
      case 'cloth':
        o += K.p('M30 20 Q60 8 92 20 Q86 40 96 62 Q76 70 86 96 Q66 92 60 112 Q48 92 40 100 Q44 76 26 64 Q38 44 30 20 Z', '#f3efe6');
        return o + K.eyeAt(52, 34, 1.8) + K.eyeAt(68, 34, 1.8);
      case 'ship':
        o += K.p('M10 80 L110 80 L96 104 L22 104 Z') + K.l('M18 90 H104', 1, 0.6);
        o += K.tube('M42 80 V20', 2.4) + K.tube('M76 80 V28', 2.4);
        o += K.p('M44 24 Q64 32 44 44 Z M44 48 Q68 58 44 72 Z M78 32 Q96 40 78 50 Z M78 54 Q98 62 78 74 Z', '#e9e2d0');
        o += '<g fill="' + K.eye + '"><circle cx="30" cy="92" r="2"/><circle cx="50" cy="92" r="2"/><circle cx="70" cy="92" r="2"/><circle cx="90" cy="92" r="2"/></g>';
        return o + K.l('M0 110 Q20 104 40 110 T80 110 T120 110', 1.2, 0.7);
      case 'tree':
        o += K.p('M48 116 Q44 80 52 60 L68 60 Q76 80 72 116 Z');
        o += K.c(60, 40, 30) + K.c(36, 54, 16) + K.c(84, 54, 16);
        o += K.l('M42 40 q8 -8 18 -2 M64 30 q10 -6 16 4', 0.9, 0.5);
        return o + K.eyeAt(54, 84, 1.8) + K.eyeAt(66, 84, 1.8) + K.l('M56 94 Q60 98 64 94', 1.2, 0.9);
      case 'cloud':
        o += K.c(44, 70, 20) + K.c(64, 60, 24) + K.c(84, 72, 18) + K.e(62, 80, 38, 14);
        if (f.zap) o += '<path d="M60 92 L52 106 L60 106 L54 120 L70 100 L62 100 L68 92 Z" fill="' + K.eye + '"/>';
        return o + K.eyeAt(56, 66, 2) + K.eyeAt(72, 66, 2);
      case 'skull':
        o += K.p('M30 64 Q28 20 60 18 Q92 20 90 64 Q90 78 78 80 L76 96 L44 96 L42 80 Q30 78 30 64 Z', '#efe6d4');
        o += '<g fill="#141018"><ellipse cx="48" cy="56" rx="9" ry="10"/><ellipse cx="72" cy="56" rx="9" ry="10"/><path d="M60 64 l-4 10 h8 Z"/></g>';
        return o + K.eyeAt(48, 57, 2.2) + K.eyeAt(72, 57, 2.2) + K.l('M48 88 V96 M56 88 V96 M64 88 V96 M72 88 V96', 1.2, 0.9);
      case 'bread':
        o += K.c(60, 70, 30, f.skin || '#d9a35a') + K.l('M40 60 Q50 54 60 58', 1, 0.6);
        return o + K.eyeAt(52, 68, 2) + K.eyeAt(68, 68, 2) + K.l('M54 78 Q60 82 66 78', 1.2, 0.9);
      case 'mirror':
        o += '<ellipse cx="60" cy="52" rx="28" ry="34" fill="' + GOLD2 + '"/><ellipse cx="60" cy="52" rx="23" ry="29" fill="' + K.F + '"/>' + K.tube('M60 86 V114', 4);
        return o + K.eyeAt(52, 50, 2) + K.eyeAt(68, 50, 2);
      case 'pot':
        o += K.p('M34 46 Q26 90 44 108 H76 Q94 90 86 46 Z') + K.e(60, 46, 28, 8, K.F2);
        return o + K.eyeAt(52, 72, 2) + K.eyeAt(68, 72, 2);
      case 'toad':
        o += K.p('M18 104 Q16 70 40 64 Q60 52 80 64 Q104 70 102 104 Z');
        o += K.c(42, 62, 12) + K.c(78, 62, 12) + K.p('M14 104 l10 -10 l4 10 Z M106 104 l-10 -10 l-4 10 Z', K.F2);
        o += '<g fill="' + GOLD + '" opacity=".45"><circle cx="40" cy="86" r="2.6"/><circle cx="56" cy="78" r="2.2"/><circle cx="72" cy="88" r="2.6"/><circle cx="86" cy="80" r="2"/></g>';
        o += K.l('M36 96 Q60 104 84 96', 1.2, 0.8);
        if (f.mist) o += '<circle cx="60" cy="60" r="44" fill="' + K.acc + '" opacity=".16"/>';
        return o + K.eyeAt(42, 60, 3) + K.eyeAt(78, 60, 3);
      case 'centipede':
        var P2 = [100, 108, 120, 60, 10, 100, 30, 34];
        for (var q = 0.98; q > 0.04; q -= 0.075) {
          var pt = bz(P2, q), n = bzN(P2, q);
          o += K.l('M' + h(pt[0]) + ' ' + h(pt[1]) + ' l' + h(n[0] * 14) + ' ' + h(n[1] * 14 + 4) + ' M' + h(pt[0]) + ' ' + h(pt[1]) + ' l' + h(-n[0] * 14) + ' ' + h(-n[1] * 14 + 4), 1.8, 0.95);
          o += K.c(pt[0], pt[1], 7.6);
        }
        o += K.c(30, 34, 10) + K.l('M24 26 Q14 12 4 12 M32 24 Q30 8 22 2', 1.6, 0.95);
        return o + K.eyeAt(26, 32, 1.8) + K.eyeAt(34, 32, 1.4);
      case 'vortex':
        for (var v = 0; v < 6; v++) o += '<path d="M60 64 m-' + (46 - v * 7) + ' 0 a' + (46 - v * 7) + ' ' + (26 - v * 4) + ' 0 1 1 ' + (92 - v * 14) + ' 0" fill="none" stroke="' + (v % 2 ? GOLD : K.F) + '" stroke-width="' + (v % 2 ? 1 : 5) + '" opacity="' + (0.5 + v * 0.08) + '"/>';
        o += K.e(60, 66, 12, 7, '#05070c');
        return o + K.eyeAt(50, 50, 2) + K.eyeAt(70, 50, 2);
      default:
        o += '<circle cx="60" cy="64" r="44" fill="' + K.eye + '" opacity=".16"/>' + K.c(60, 64, 30);
        return o + K.eyeAt(52, 60, 2.2) + K.eyeAt(68, 60, 2.2);
    }
  }

  var ARCH = { beast: beast, bird: bird, dragon: dragon, wyrm: wyrm, serpent: serpent, figure: figure, sea: sea, spider: spider, spirit: spirit };

  /* ---------- backdrop: night gradient, region ornament, moon halo ---------- */
  var REGION_BG = {
    kr: ['#1d3a3a', '#081515', '#d8c9a0'], jp: ['#232a4a', '#0a0d1c', '#d9c7a0'], cn: ['#4a1d1d', '#160707', '#e8c27a'],
    sea: ['#16382a', '#06140d', '#d9d09a'], gr: ['#1d2a48', '#080c18', '#e2c590'], nor: ['#24323e', '#0a1016', '#cfe0ea'],
    bri: ['#1f3424', '#08110a', '#d8d0a0'], sla: ['#2a2a46', '#0c0c18', '#e0c8a8'], mid: ['#3a2c18', '#120c05', '#ecd08a'],
    ame: ['#123a3a', '#041414', '#e8cf8a']
  };
  function ornament(region, rnd) {
    var g = '<g fill="none" stroke="#f2dc9b" stroke-width=".7" opacity=".16">', i;
    switch (region) {
      case 'jp': for (i = 0; i < 4; i++) for (var j = 0; j < 7; j++) { var x = j * 20 - (i % 2) * 10, y = 96 + i * 8; g += '<path d="M' + (x - 10) + ' ' + y + ' a10 10 0 0 1 20 0 M' + (x - 6) + ' ' + y + ' a6 6 0 0 1 12 0"/>'; } break;
      case 'kr': g += '<path d="M0 104 L18 84 L30 96 L48 72 L66 98 L80 86 L98 104 L120 88"/>'; for (i = 0; i < 3; i++) { var cx = 18 + i * 42; g += '<path d="M' + cx + ' 26 q6 -8 12 0 q6 -8 12 0 M' + (cx + 6) + ' 30 q6 4 12 0"/>'; } break;
      case 'cn': for (i = 0; i < 6; i++) g += '<path d="M' + (i * 20 + 2) + ' 108 h8 v-8 h8 v8 h4"/>'; g += '<path d="M14 24 q8 -10 16 0 q-6 6 -12 2 M86 20 q8 -10 16 0 q-6 6 -12 2"/>'; break;
      case 'gr': for (i = 0; i < 8; i++) g += '<path d="M' + (i * 15) + ' 112 v-8 h12 v6 h-6 v-3"/>'; break;
      case 'nor': g += '<path d="M10 20 q10 10 20 0 q-10 -10 -20 0 Z M90 22 q10 10 20 0 q-10 -10 -20 0 Z M0 106 q15 -10 30 0 t30 0 t30 0 t30 0"/>'; break;
      case 'bri': g += '<path d="M18 22 a6 6 0 1 1 6 6 a6 6 0 1 0 -6 6 M96 22 a6 6 0 1 1 6 6 a6 6 0 1 0 -6 6"/><path d="M0 108 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0"/>'; break;
      case 'sla': for (i = 0; i < 6; i++) g += '<path d="M' + (i * 20 + 10) + ' 100 l6 6 l-6 6 l-6 -6 Z"/>'; g += '<path d="M8 24 l6 6 l-6 6 l-6 -6 Z M112 24 l6 6 l-6 6 l-6 -6 Z"/>'; break;
      case 'mid': for (i = 0; i < 3; i++) { var sx = 20 + i * 40; g += '<path d="M' + sx + ' 104 l4 -8 l4 8 l-8 -4 h8 Z M' + (sx - 8) + ' 100 h16 M' + sx + ' 92 v16"/>'; } break;
      case 'ame': for (i = 0; i < 6; i++) g += '<path d="M' + (i * 20) + ' 112 v-10 h10 v6 h-5 v-3"/>'; break;
      default: for (i = 0; i < 6; i++) g += '<path d="M' + h(8 + rnd() * 104) + ' ' + h(10 + rnd() * 30) + ' q4 -6 8 0"/>';
    }
    return g + '</g>';
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function backdrop(card) {
    var b = REGION_BG[card.reg] || REGION_BG.kr, id = card.id, rnd = mulberry32(card.no * 7919 + 13);
    var defs = '<radialGradient id="cb' + id + '" cx="50%" cy="38%" r="80%"><stop offset="0" stop-color="' + b[0] + '"/><stop offset="1" stop-color="' + b[1] + '"/></radialGradient>' +
      '<radialGradient id="cm' + id + '" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + b[2] + '" stop-opacity=".42"/><stop offset=".62" stop-color="' + b[2] + '" stop-opacity=".12"/><stop offset="1" stop-color="' + b[2] + '" stop-opacity="0"/></radialGradient>';
    var body = '<rect width="120" height="120" fill="url(#cb' + id + ')"/><circle cx="60" cy="52" r="46" fill="url(#cm' + id + ')"/>' +
      '<circle cx="60" cy="52" r="30" fill="none" stroke="' + b[2] + '" stroke-width=".6" opacity=".35"/>' + ornament(card.reg, rnd);
    for (var j = 0; j < 7; j++) body += '<circle cx="' + h(6 + rnd() * 108) + '" cy="' + h(6 + rnd() * 60) + '" r="' + h(0.4 + rnd() * 0.9) + '" fill="#fff" opacity="' + h(0.35 + rnd() * 0.5) + '"/>';
    body += '<ellipse cx="60" cy="116" rx="50" ry="8" fill="#000" opacity=".35"/>';
    return { defs: defs, body: body };
  }

  /* v2.2.0 full card: a 120×168 night scene (sky by element, big moon,
     clouds, ridges) that fills the whole card; the name plate sits on top. */
  var SKY = {
    fire: ['#3a0d18', '#a8321f', '#f59a45'], water: ['#081a3a', '#17507f', '#6cc3d4'], spirit: ['#150f38', '#4b2f82', '#c987c2'],
    earth: ['#241a14', '#6f4f2a', '#d9ad62'], storm: ['#0b2230', '#246070', '#a3dcc9']
  };
  function scene(card) {
    var c = SKY[card.el] || SKY.spirit, id = card.id, rnd = mulberry32(card.no * 7919 + card.reg.charCodeAt(0) * 131 + 13), i;
    var defs = '<linearGradient id="cs' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".55" stop-color="' + c[1] + '"/><stop offset=".85" stop-color="' + c[2] + '"/></linearGradient>' +
      '<radialGradient id="cm' + id + '"><stop offset="0" stop-color="#fffbe6"/><stop offset=".6" stop-color="#ffe7ae"/><stop offset=".62" stop-color="#ffe7ae" stop-opacity=".3"/><stop offset="1" stop-color="#ffe7ae" stop-opacity="0"/></radialGradient>';
    var body = '<rect width="120" height="168" fill="url(#cs' + id + ')"/>';
    for (i = 0; i < 16; i++) body += '<circle cx="' + h(rnd() * 120) + '" cy="' + h(rnd() * 80) + '" r="' + h(0.25 + rnd() * 0.6) + '" fill="#fff" opacity="' + h(0.35 + rnd() * 0.55) + '"/>';
    body += '<circle cx="60" cy="62" r="56" fill="url(#cm' + id + ')" opacity=".9"/><g transform="translate(0 4)">' + ornament(card.reg, rnd) + '</g>';
    var cloud = 'h24 a4.8 4.8 0 1 0 -4.8 -4.8 a6.4 6.4 0 0 0 -12 -1.6 a4 4 0 0 0 -5.6 4 M9 4 h28 M-8 4 h9';
    body += '<g fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".32"><path d="M8 34 ' + cloud + '"/><path d="M84 46 ' + cloud + '"/></g>';
    [[116, 26, c[1], '.75'], [130, 20, c[0], '.7'], [146, 12, c[0], '1']].forEach(function (r) {
      var d = 'M0 168 V' + r[0];
      for (var x = 0; x < 120; x += 10) d += ' Q' + (x + 5) + ' ' + h(r[0] - r[1] * rnd()) + ' ' + (x + 10) + ' ' + h(r[0] - r[1] * 0.4 * rnd());
      body += '<path d="' + d + ' V168 Z" fill="' + r[2] + '" opacity="' + r[3] + '"/>';
    });
    return { defs: defs, body: body };
  }

  /* 구미호 — drawn by hand on a 300×420 sheet (the 신화 card of 한국) */
  function gumiho(id) {
    var defs = '<linearGradient id="ct' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-170"><stop offset="0" stop-color="#c9482b"/><stop offset=".6" stop-color="#f08a45"/><stop offset="1" stop-color="#ffc977"/></linearGradient>' +
      '<linearGradient id="cb' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6a35a"/><stop offset="1" stop-color="#d9582f"/></linearGradient>' +
      '<radialGradient id="co' + id + '"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#bff4ff"/><stop offset="1" stop-color="#6fc8ff" stop-opacity="0"/></radialGradient>';
    var f = '';
    [-4, 4, -3, 3, -2, 2, -1, 1, 0].forEach(function (k) {
      var L = 172 - Math.abs(k) * 7;
      function y(m) { return -h(L * m); }
      f += '<g transform="translate(150 318) rotate(' + (k * 21) + ')">' +
        '<path d="M0 0C-34-40-32 ' + y(0.62) + ' -10 ' + y(0.86) + 'Q0 ' + y(0.97) + ' 14 ' + y(1) + 'Q12 ' + y(0.86) + ' 22 ' + y(0.7) + 'C34 ' + y(0.46) + ' 22-30 0 0Z" fill="url(#ct' + id + ')" stroke="#7a2b1c" stroke-width="1.6"/>' +
        '<path d="M-14 ' + y(0.8) + 'Q-2 ' + y(0.94) + ' 14 ' + y(1) + 'Q12 ' + y(0.86) + ' 21 ' + y(0.72) + 'Q12 ' + y(0.66) + ' 8 ' + y(0.76) + 'Q2 ' + y(0.66) + ' -4 ' + y(0.77) + 'Q-9 ' + y(0.7) + ' -14 ' + y(0.8) + 'Z" fill="#fff8ea"/>' +
        '<path d="M0-22C-12-60-10-90 2 ' + y(0.62) + '" fill="none" stroke="#b4482c" stroke-width="1.6" opacity=".55"/></g>';
    });
    f += '<g stroke="#7a2b1c" stroke-width="1.6" stroke-linejoin="round">' +
      '<path d="M150 214C116 226 104 270 103 312Q100 344 116 350H184Q200 344 197 312C196 270 184 226 150 214Z" fill="url(#cb' + id + ')"/>' +
      '<path d="M150 232C130 238 126 268 132 292Q140 286 143 298Q150 290 157 298Q160 286 168 292C174 268 170 238 150 232Z" fill="#fff8ea" stroke="none"/>' +
      '<path d="M128 290Q126 330 122 350H146Q148 320 147 298M172 290Q174 330 178 350H154Q152 320 153 298" fill="#e87a3f"/>' +
      '<path d="M122 350Q122 338 130 337T146 350ZM178 350Q178 338 170 337T154 350Z" fill="#4a1c18"/>' +
      '<path d="M112 186L104 128Q128 140 138 164ZM188 186L196 128Q172 140 162 164Z" fill="url(#cb' + id + ')"/>' +
      '<path d="M115 174L110 141Q124 150 131 164ZM185 174L190 141Q176 150 169 164Z" fill="#4a1c18" stroke="none"/>' +
      '<path d="M150 154C126 154 108 170 104 196Q116 202 124 214Q136 236 150 240Q164 236 176 214Q184 202 196 196C192 170 174 154 150 154Z" fill="#f29a52"/></g>' +
      '<path d="M104 196Q122 194 134 204Q144 212 150 206Q156 212 166 204Q178 194 196 196Q184 202 176 214Q164 236 150 240Q136 236 124 214Q116 202 104 196Z" fill="#fff8ea"/>' +
      '<path d="M120 193Q130 183 142 197Q130 200 120 193ZM180 193Q170 183 158 197Q170 200 180 193Z" fill="#2a0f14"/>' +
      '<path d="M119 193Q130 180 143 197M181 193Q170 180 157 197" stroke="#d8432f" stroke-width="2.4" fill="none"/>' +
      '<circle cx="131" cy="192" r="2.4" fill="#ffd76a"/><circle cx="169" cy="192" r="2.4" fill="#ffd76a"/>' +
      '<path d="M150 162q-7 9 0 18q7-9 0-18z" fill="#d8432f"/><circle cx="139" cy="172" r="2" fill="#d8432f"/><circle cx="161" cy="172" r="2" fill="#d8432f"/>' +
      '<path d="M144 225h12l-6 7z" fill="#2a0f14"/><path d="M130 219l-26 3M131 224l-22 9M170 219l26 3M169 224l22 9" stroke="#7a2b1c" stroke-width="1" fill="none"/>' +
      '<circle cx="150" cy="268" r="34" fill="url(#co' + id + ')"/><circle cx="150" cy="268" r="9" fill="#f4fdff"/>';
    return { defs: defs, body: f };
  }

  /* draw(card) → full picture; draw(card, true) → creature only (album silhouette) */
  function draw(card, bare) {
    var K = new Ctx(card), fn = ARCH[card.a] || beast, f = feats(card.f), fig = '', defs = '';
    var own = card.id === 'kr40' ? gumiho(card.id) : null;
    if (own) {
      defs = own.defs;
      fig = '<g transform="' + (bare ? 'translate(0 60) scale(.4) translate(0 -248)' : 'translate(0 -16) scale(.4)') + '">' + own.body + '</g>';
    } else {
      try { fig = fn(K, f); } catch (e) { fig = ''; }
      defs = '<linearGradient id="cf' + card.id + '" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="' + card.c[0] + '"/><stop offset="1" stop-color="' + card.c[1] + '"/></linearGradient>' +
        '<linearGradient id="cg' + card.id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + card.c[1] + '"/><stop offset="1" stop-color="' + card.c[0] + '" stop-opacity=".85"/></linearGradient>';
      if (!bare) fig = '<ellipse cx="60" cy="121" rx="40" ry="6" fill="#000" opacity=".35"/><g transform="translate(60 66) scale(1.04) translate(-60 -60)">' + fig + '</g>';
      else fig = '<g>' + fig + '</g>';
    }
    if (bare) return '<svg class="mc-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs>' + defs + '</defs>' + fig + '</svg>';
    var bg = scene(card);
    return '<svg class="mc-svg" viewBox="0 0 120 168" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs>' + defs + bg.defs + '</defs>' + bg.body + fig + '</svg>';
  }

  /* the card back — the same for every card, like a real deck */
  function back() {
    return '<svg class="mc-backsvg" viewBox="0 0 100 140" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="cbk" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#1f2a44"/><stop offset="1" stop-color="#070a14"/></radialGradient>' +
      '<linearGradient id="cbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a6"/><stop offset=".5" stop-color="#b8904a"/><stop offset="1" stop-color="#f2d68e"/></linearGradient></defs>' +
      '<rect x="0" y="0" width="100" height="140" rx="7" fill="url(#cbg)"/><rect x="3.5" y="3.5" width="93" height="133" rx="5" fill="url(#cbk)"/>' +
      '<rect x="8" y="8" width="84" height="124" rx="3" fill="none" stroke="#e8cf8a" stroke-width=".7" opacity=".7"/>' +
      '<g fill="none" stroke="#e8cf8a" stroke-width=".5" opacity=".28">' +
      [0, 1, 2, 3, 4, 5].map(function (i) { return '<circle cx="50" cy="70" r="' + (10 + i * 7) + '"/>'; }).join('') +
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) { var a = i / 12 * Math.PI * 2; return '<path d="M50 70 L' + h(50 + Math.cos(a) * 46) + ' ' + h(70 + Math.sin(a) * 46) + '"/>'; }).join('') + '</g>' +
      '<circle cx="50" cy="70" r="15" fill="#070a14" stroke="#e8cf8a" stroke-width="1"/>' +
      '<path d="M50 58 C42 64 42 76 50 82 C58 76 58 64 50 58 Z" fill="#e8cf8a"/><path d="M50 62 V80" stroke="#070a14" stroke-width="1"/>' +
      '<path d="M50 14 l3 6 l-3 6 l-3 -6 Z M50 114 l3 6 l-3 6 l-3 -6 Z" fill="#e8cf8a" opacity=".8"/>' +
      '<text x="50" y="106" text-anchor="middle" font-size="5.6" font-weight="600" fill="#e8cf8a" letter-spacing="2.2">MONOMINT</text>' +
      '<text x="50" y="38" text-anchor="middle" font-size="4.4" font-weight="500" fill="#e8cf8a" letter-spacing="1.6" opacity=".85">MYTHIC CARDS</text></svg>';
  }

  var API = { draw: draw, back: back, feats: feats, ARCH: ARCH, mulberry32: mulberry32, REGION_BG: REGION_BG };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.MMArt = API;
})(typeof window !== 'undefined' ? window : this);
