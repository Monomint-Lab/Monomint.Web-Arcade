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
  /* ---------- the cute kit: every creature is drawn with these, so 400 cards read as one set ----------
     Chibi rule: head ≈ half of the figure, short round body, stubby limbs.
     One soft plum outline, one eye, one blush, one mouth family. Flat soft fills, at most one
     lighter belly/muzzle shape and one top highlight per form. */
  var INK = '#4a2c3a', CREAM = '#fff6e6', PINK = '#ff8fa6';
  function kEye(x, y, r, iris) {
    return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(r) + '" ry="' + h(r * 1.18) + '" fill="' + (iris || INK) + '"/>' +
      '<circle cx="' + h(x + r * 0.32) + '" cy="' + h(y - r * 0.45) + '" r="' + h(r * 0.42) + '" fill="#fff"/>' +
      '<circle cx="' + h(x - r * 0.38) + '" cy="' + h(y + r * 0.5) + '" r="' + h(r * 0.18) + '" fill="#fff"/>';
  }
  function kHappy(x, y, r) { return '<path d="M' + h(x - r) + ' ' + h(y + r * 0.3) + ' q' + h(r) + ' ' + h(-r * 1.3) + ' ' + h(r * 2) + ' 0" fill="none" stroke="' + INK + '" stroke-width="' + h(r * 0.55) + '" stroke-linecap="round"/>'; }
  function kBlush(x, y, r) { return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(r) + '" ry="' + h(r * 0.62) + '" fill="' + PINK + '" opacity=".6"/>'; }
  /* type: smile (default) · open · cat · fang · o */
  function kMouth(x, y, w, type) {
    var line = ' fill="none" stroke="' + INK + '" stroke-width="' + h(Math.max(0.9, w * 0.2)) + '" stroke-linecap="round" stroke-linejoin="round"';
    if (type === 'open') return '<path d="M' + h(x - w / 2) + ' ' + h(y) + ' q' + h(w / 2) + ' ' + h(w * 0.95) + ' ' + h(w) + ' 0 Z" fill="#8d2f4a" stroke="' + INK + '" stroke-width=".9" stroke-linejoin="round"/>';
    if (type === 'cat') return '<path d="M' + h(x - w / 2) + ' ' + h(y) + ' q' + h(w / 4) + ' ' + h(w * 0.45) + ' ' + h(w / 2) + ' 0 q' + h(w / 4) + ' ' + h(w * 0.45) + ' ' + h(w / 2) + ' 0"' + line + '/>';
    if (type === 'o') return '<circle cx="' + h(x) + '" cy="' + h(y + w * 0.2) + '" r="' + h(w * 0.28) + '" fill="#8d2f4a" stroke="' + INK + '" stroke-width=".9"/>';
    var s = '<path d="M' + h(x - w / 2) + ' ' + h(y) + ' q' + h(w / 2) + ' ' + h(w * 0.6) + ' ' + h(w) + ' 0"' + line + '/>';
    if (type === 'fang') s += '<path d="M' + h(x + w * 0.12) + ' ' + h(y + w * 0.26) + ' l' + h(w * 0.12) + ' ' + h(w * 0.26) + ' l' + h(w * 0.12) + ' ' + h(-w * 0.32) + ' Z" fill="#fff" stroke="' + INK + '" stroke-width=".5"/>';
    return s;
  }
  /* candy tint of a card colour: keeps the hue, lifts dark ones so nothing looks muddy */
  function kTint(hex, amt) {
    var n = parseInt(String(hex).slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255];
    return '#' + c.map(function (v) { return ('0' + Math.round(v + (255 - v) * amt).toString(16)).slice(-2); }).join('');
  }

  function Ctx(card) {
    var id = card.id;
    this.id = id;
    this.col = card.c;
    this.F = 'url(#cf' + id + ')';
    this.F2 = 'url(#cg' + id + ')';
    this.acc = card.c[2];
    this.eye = card.c[3] || '#fff1b0';
  }
  Ctx.prototype.rim = function (w) { return ' stroke="' + INK + '" stroke-width="' + (w || 1.6) + '" stroke-linejoin="round" stroke-linecap="round"'; };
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
  Ctx.prototype.eyeAt = function (x, y, r) { return kEye(x, y, (r || 2) * 1.5); };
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
  /* "x,y" pairs mirrored left ↔ right */
  function bstM(d) { return d.replace(/(-?[\d.]+),/g, function (_, a) { return -a + ','; }); }
  /* front-facing chibi head, 27×24 units at s=1. The left eye is in svg; the caller draws the one at `eye` */
  function head(K, type, x, y, s) {
    s = s || 1;
    var f = K.f || {}, m = K.m || K.F, m2 = K.m2 || K.F2, w = 1.6, o = '', pink = '#ffb3c0', gold = '#ffd97a';
    function R(d) { return bstR(d, x, y, s); }
    function X(v) { return x + v * s; }
    function Y(v) { return y + v * s; }
    function P(d, fill) { return K.p(R(d), fill, w); }
    function S(d, fill, op) { return bstS(R(d), fill, op || 1); }
    function E(cx, cy, rx, ry, fill, line) { return '<ellipse cx="' + h(X(cx)) + '" cy="' + h(Y(cy)) + '" rx="' + h(rx * s) + '" ry="' + h(ry * s) + '" fill="' + fill + '"' + (line ? K.rim(w) : '') + '/>'; }
    function both(d, fill, flat) { return flat ? S(d, fill) + S(bstM(d), fill) : P(d, fill) + P(bstM(d), fill); }
    function dots(px, py, r) { return E(-px, py, r, r * 1.3, INK) + E(px, py, r, r * 1.3, INK); }
    function mouth(py, mw, t) { return kMouth(X(0), Y(py), mw * s, t); }
    var fierce = f.chains || f.size === 'big' || +f.heads > 1;
    var floppy = type === 'canine' && !f.tails && K.pose === 2;
    /* ears, crests and hair behind the head */
    if (type === 'canine' && !floppy) o += both('M-13,-3 Q-16,-17 -11,-18 Q-5,-15 -1,-10 Z', m) + both('M-11.5,-7 Q-13,-14 -10.5,-15 Q-7,-13 -5,-10 Z', pink, 1);
    else if (type === 'horse') o += both('M-11,-6 Q-14,-18 -9,-18 Q-4,-15 -4,-10 Z', m) + both('M-9.5,-9 Q-11,-15 -8.5,-15.5 Q-6,-13 -6,-10 Z', pink, 1);
    else if (type === 'bull') o += both('M-10,-6 Q-19,-10 -18.5,-3 Q-17,2 -11,1 Z', m) + both('M-12,-4 Q-16,-6 -16,-3 Q-15,-1 -12,-1 Z', pink, 1);
    else if (type === 'boar') o += both('M-12,-3 L-14,-16 Q-6,-17 -3,-10 Z', m2);
    else if (type === 'ape') o += both('M-12,-4 C-19,-7 -20,7 -12,5 Z', m) + both('M-13,-2 C-17,-3 -17,4 -13,3 Z', pink, 1);
    else if (type === 'reptile') o += P('M-9,-8 L-7,-15 L-3,-11 L0,-17 L3,-11 L7,-15 L9,-8 Z', m2);
    else if (type === 'bird' || type === 'hook') o += P('M-4,-10 Q-9,-18 -3,-17 Q-1,-15 0,-14 Q1,-19 7,-18 Q5,-15 4,-10 Z', m2) + (type === 'hook' ? both('M-12,-4 L-15,-15 L-5,-11 Z', m) : '');
    else if (type === 'human') o += P('M0,-15 C12,-15 16,-6 17,11 Q13,14 9,11 L-9,11 Q-13,14 -17,11 C-16,-6 -12,-15 0,-15 Z', gold) +
      both('M-13,-4 L-15.5,-3 L-16,1 L-13.5,0 Z M-13.5,4 L-16,5 L-16.5,9 L-13,8 Z', m2, 1);
    else if (type !== 'canine') o += both('M-12.5,-2 L-12.5,-15 Q-11.5,-18 -8.5,-16 L-2,-10 Z', m) + both('M-10.5,-7 L-10.5,-14 L-5,-10 Z', pink, 1);
    /* the face */
    var fluff = type === 'canine' || type === 'cat' || !type;
    o += P(fluff ? 'M0,-12 C8,-12 13.5,-7 13.5,0 L16,6 L12,6.500 C10,11 6,12 0,12 C-6,12 -10,11 -12,6.500 L-16,6 L-13.5,0 C-13.5,-7 -8,-12 0,-12 Z'
      : 'M0,-12 C9,-12 13.5,-6 13.5,1 C13.5,8 8,12 0,12 C-8,12 -13.5,8 -13.5,1 C-13.5,-6 -9,-12 0,-12 Z', m);
    o += S('M-8,-8 Q-4,-11 1,-10.500 Q-3,-8.500 -7,-6 Z', '#fff', 0.45);
    if (f.pat === 'stripe') o += S('M-1.5,-12 L1.5,-12 L0,-6 Z M-7,-10.500 L-4.5,-11.5 L-4,-7 Z M7,-10.500 L4.5,-11.5 L4,-7 Z', m2) + both('M-13.4,0 L-9,1.500 L-13.3,3 Z', m2, 1);
    else if (f.pat === 'scale') o += K.p(R('M-6,-9 q2 3 4 0 q2 3 4 0 q2 3 4 0 M-4,-6.500 q2 3 4 0 q2 3 4 0'), 'none', 1);
    else if (f.pat === 'spot') o += E(-6, -8, 2.2, 1.8, m2) + E(7, -6.5, 1.5, 1.3, m2) + E(2, -9.5, 1, 1, m2);
    var er = (f.eyes === 'big' ? 3.3 : 2.8), ex = 6.3, ey = 0, bx = 9.6, by = 5.4;
    if (type === 'canine') {
      o += S('M-12.5,3.500 Q-7,0 -3,3 Q0,-2 3,3 Q7,0 12.5,3.500 C11,9 7,11.300 0,11.300 C-7,11.300 -11,9 -12.5,3.500 Z', CREAM) + E(0, 4.6, 1.8, 1.3, INK) + mouth(6.8, 6, fierce ? 'fang' : 'cat');
    } else if (type === 'horse' || type === 'bull') {
      o += E(0, 7.2, 8.6, 5.3, type === 'bull' ? '#ffd3cd' : CREAM, 1) + dots(3.4, 5.8, 0.9) + mouth(8.8, 5, 'smile'); ey = -1.5; bx = 10.8; by = 3;
    } else if (type === 'boar') {
      o += both('M-6,8 Q-11,8 -10.5,2.500 Q-8,5 -4,6 Z', '#fff') + mouth(10, 4, 'smile') + E(0, 6, 5.4, 3.8, pink, 1) + dots(1.8, 6, 0.8);
    } else if (type === 'reptile') {
      o += E(0, 6.8, 11, 4.9, CREAM, 1) + dots(2.8, 4.5, 0.7) + K.p(R('M-6,7 Q0,10.500 6,7'), 'none', w) + both('M-5.5,8.600 L-4.5,11 L-3,9.200 Z', '#fff'); ey = -2; by = 2.6; bx = 10.8;
    } else if (type === 'ape') {
      o += S('M0,-4 C3,-9 11,-7 10,0 C13,7 8,11 0,11 C-8,11 -13,7 -10,0 C-11,-7 -3,-9 0,-4 Z', CREAM) + dots(1.3, 4.6, 0.7) + mouth(6.6, 6, fierce ? 'fang' : 'cat'); ex = 5.4; bx = 8.4;
    } else if (type === 'hook') o += P('M-4.5,3 Q0,0 4.5,3 Q4,8 0,11 Q0,8 -4.5,3 Z', '#ffc04d');
    else if (type === 'bird') o += P('M-3.5,4 Q0,2 3.5,4 L0,8.500 Z', '#ffc04d');
    else if (type === 'human') {
      o += E(0, 1.5, 10.6, 10, '#ffe0c8', 1) + P('M-11,-1 C-11,-13 11,-13 11,-1 Q6,-2 3,-7 Q-2,-1 -11,-1 Z', m2) + E(0, -10, 1.8, 1.8, gold, 1) + mouth(6.5, 4.5, 'smile');
      ex = 4.8; ey = 1.5; er = 2.4; bx = 7.2; by = 6;
    } else {
      o += E(0, 6.5, 6, 4, CREAM) + E(0, 4.4, 1.5, 1, '#e8687f') + mouth(6.2, 6, fierce ? 'fang' : 'cat') +
        K.p(R('M-10,5 L-18,3.500 M-10,7.500 L-17,9 M10,5 L18,3.500 M10,7.500 L17,9'), 'none', 0.9);
    }
    if (floppy) o += both('M-7,-11 C-17,-15 -21,0 -16,6 C-10,9 -11,-1 -6,-6 Z', m2);
    var shut = K.pose === 1 && !fierce && type !== 'human';
    o += kBlush(X(-bx), Y(by), 2.7 * s) + kBlush(X(bx), Y(by), 2.7 * s) + (shut ? kHappy(X(-ex), Y(ey), er * s) : kEye(X(-ex), Y(ey), er * s));
    if (fierce) o += K.p(R('M-9,-6 L-4,-4.500 M9,-6 L4,-4.500'), 'none', 1.6);
    return { svg: o, eye: [X(ex), Y(ey)], top: [x, Y(-11)], x: x, y: y, s: s, r: er * s, shut: shut };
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

  /* every "x,y" in a path string → scaled and moved to (x0,y0) */
  function bstR(d, x0, y0, s) { return d.replace(/(-?[\d.]+),(-?[\d.]+)/g, function (_, a, b) { return h(x0 + a * s) + ' ' + h(y0 + b * s); }); }
  /* flat shape without outline */
  function bstS(d, fill, op) { return '<path d="' + d + '" fill="' + fill + '" opacity="' + op + '"/>'; }
  /* outlined soft tube (thin tails, necks, antlers) */
  function bstTube(d, w, fill) {
    function t(c, v) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + h(v) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
    return t(INK, w + 3.2) + t(fill, w);
  }
  /* candy version of a card colour: the darker it is, the more it is lifted */
  function bstTone(hex) {
    var n = parseInt(hex.slice(1), 16), l = (n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11;
    return kTint(hex, l < 80 ? 0.45 : l < 150 ? 0.3 : 0.16);
  }
  /* antlers, horns: drawn around the head centre, s = head scale */
  function bstHorns(K, kind, x, y, s) {
    function R(d) { return bstR(d, x, y, s); }
    function both(d, fill) { return K.p(R(d), fill, 1.6) + K.p(R(bstM(d)), fill, 1.6); }
    var gold = '#ffd97a';
    if (kind === '1') return K.p(R('M-3.5,-10 Q-2,-18 0,-20 Q2,-18 3.5,-10 Q0,-8 -3.5,-10 Z'), gold, 1.6) + K.p(R('M-2,-14 L2,-13'), 'none', 1);
    if (kind === 'antler') { var a = 'M-6,-10 Q-9,-15 -10,-19 M-8.500,-14 L-15,-16'; return bstTube(R(a), 1.6 * s, gold) + bstTube(R(bstM(a)), 1.6 * s, gold); }
    if (kind === 'curl') { var c = 'M-7,-10 C-18,-18 -24,-2 -17,2 C-13,4 -12,-2 -16,-3'; return bstTube(R(c), 2.6 * s, gold) + bstTube(R(bstM(c)), 2.6 * s, gold); }
    if (kind === 'bull') return both('M-8,-9 Q-19,-9 -17,-19 Q-13,-13 -4,-12 Z', CREAM);
    return both('M-10,-8 Q-11,-17 -6,-19 Q-7,-13 -3,-11 Z', gold);
  }
  /* 9-tail fan, or the single fluffy / flowing / thin / snake tail */
  function bstTail(K, f, ht) {
    var o = '', n = +(f.tails || 1), i;
    function fluff(d, tip, fill) { return K.p(d, fill, 1.6) + K.p(tip, CREAM, 1.2); }
    if (n > 3) {
      [-4, 4, -3, 3, -2, 2, -1, 1, 0].forEach(function (k) {
        var L = 60 - Math.abs(k) * 3.5;
        function R(d) { return bstR(d, 60, 88 - L, 1); }
        o += '<g transform="rotate(' + k * 24 + ' 60 88)">' + fluff(bstR('M0,0 C-13,-12 -13,' + (10 - L) + ' 0,' + -L + ' C13,' + (10 - L) + ' 13,-12 0,0 Z', 60, 88, 1),
          R('M0,0 C-4,3 -7,7 -7.500,12 Q-3,9 0,13 Q3,9 7.500,12 C7,7 4,3 0,0 Z'), Math.abs(k) % 2 ? K.m2 : K.m) + '</g>';
      });
      return o;
    }
    var plume = 'M72,104 C92,111 110,95 104,76 C101,64 89,66 90,75 C91,83 93,89 76,93 Z', tip = 'M104,76 C101,64 89,66 90,75 Q93,79 95,75 Q97,81 100,77 Q102,80 104,76 Z';
    if (n > 1) return fluff(plume, tip, K.m) + '<g transform="translate(120 0) scale(-1 1)">' + fluff(plume, tip, K.m2) + '</g>';
    if (f.tail === 'snake') {
      o = bstTube('M74 100 C96 108 104 92 96 84 Q90 76 98 70', 6, K.m2) + K.e(97, 68, 8.5, 7, K.m2, 1.6) + kEye(94.500, 67, 1.6) + kEye(100.500, 67, 1.6) + kBlush(92.500, 70.500, 1.8) + kBlush(102.500, 70.500, 1.8) +
        '<path d="M97.500 75 v3 l-2 2 m2 -2 l2 2" fill="none" stroke="#e8687f" stroke-width="1.2" stroke-linecap="round"/>';
    } else if (f.tail === 'thin' || (!f.tail && ht === 'bull')) {
      o = bstTube('M76 101 C100 106 92 84 100 72', 4, K.m) + K.p('M100 74 C91 70 96 62 98 58 C99 63 108 66 100 74 Z', K.m2, 1.6);
    } else if (ht === 'boar') o = bstTube('M76 98 C92 102 100 88 92 86 C86 86 90 96 100 90', 3, K.m);
    else if (ht === 'horse') o = fluff('M74 92 C96 72 110 84 104 96 Q112 98 100 108 Q98 102 94 108 C86 112 82 102 74 102 Z', 'M93 86 Q103 85 102 95 Q98 89 93 86 Z', K.m2);
    else o = fluff(plume, tip, K.m);
    return K.pose === 1 ? '<g transform="translate(120 0) scale(-1 1)">' + o + '</g>' : o;
  }

  /* four-legged beast, chibi: big head facing front on a small sitting bean body, feet at y≈112 */
  function beast(K, f) {
    var o = '', ht = f.head || 'cat', hoof = f.feet === 'hoof', col = K.col || ['#f4c08a', '#c8825a'], i;
    var pose = 0;
    for (i = 0; i < K.id.length; i++) pose += K.id.charCodeAt(i) * (i + 1);
    K.pose = pose %= 3;
    K.f = f;
    K.m = bstTone(col[0]);
    K.m2 = kTint(col[1], 0.34);
    function paw(cx, cy, rx, ry) {
      return K.e(cx, cy, rx, ry, K.m, 1.6) + (hoof ? K.p('M' + h(cx - rx) + ' ' + h(cy + 0.5) + ' q' + rx + ' 3 ' + rx * 2 + ' 0 q-1 ' + h(ry - 0.5) + ' ' + -(rx - 1) + ' ' + h(ry - 0.5) + ' q' + -(rx - 1) + ' 0 ' + -(rx - 1) + ' ' + h(0.5 - ry) + ' Z', '#8a5a62', 1.2)
        : K.p('M' + (cx - 2.5) + ' ' + (cy + 1) + ' v3 M' + (cx + 2.5) + ' ' + (cy + 1) + ' v3', 'none', 1));
    }
    if (f.wing) {
      var wg = 'M46,82 C38,60 22,54 14,60 Q17,66 22,68 Q14,70 15,76 Q19,80 25,79 Q21,84 25,88 Q34,94 46,92 Z', fill = kTint(K.acc, 0.45);
      o += [bstR(wg, 0, 0, 1), bstR(wg, 0, 0, 1).replace(/(-?[\d.]+) (-?[\d.]+)/g, function (_, a, b) { return h(120 - a) + ' ' + b; })].map(function (d) { return K.p(d, fill, 1.6); }).join('') +
        K.p('M22 68 Q32 70 38 78 M25 79 Q32 79 38 84 M98 68 Q88 70 82 78 M95 79 Q88 79 82 84', 'none', 1.1);
    }
    o += bstTail(K, f, ht);
    if (f.legs === '8') o += paw(30, 100, 7, 5) + paw(90, 100, 7, 5) + paw(33, 109, 7, 4.500) + paw(87, 109, 7, 4.500);
    o += paw(42, 105, 8, 7) + paw(78, 105, 8, 7);
    o += K.p('M41 95 C40 71 80 71 79 95 C83 114 37 114 41 95 Z', K.m, 1.6) + K.e(60, 96, 11.5, 12, CREAM, 0.1);
    if (f.pat === 'stripe') o += bstS('M41 89 L51 92 L41 95 Z M42 99 L49 102 L44 105 Z M79 89 L69 92 L79 95 Z M78 99 L71 102 L76 105 Z', K.m2, 1);
    else if (f.pat === 'scale') o += K.p('M43 90 q3 4 6 0 M46 97 q3 4 6 0 M71 90 q3 4 6 0 M68 97 q3 4 6 0 M54 91 q3 4 6 0 q3 4 6 0 M57 98 q3 4 6 0', 'none', 1.1);
    else if (f.pat === 'spot') o += [[46, 90, 3], [74, 94, 3.4], [47, 101, 2], [70, 84, 2], [63, 100, 2.2]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="' + K.m2 + '"/>'; }).join('');
    else if (f.pat === 'cloud') o += K.p('M44 94 q-1 -6 5 -5 q5 0 3 5 q-3 3 -4 0 M76 94 q1 -6 -5 -5 q-5 0 -3 5 q3 3 4 0', 'none', 1.1);
    o += paw(51, 108, 7.500, 5) + (pose === 2 && !hoof && !f.headless ? K.e(84, 86, 6, 7, K.m, 1.6) + K.e(84, 87, 2.6, 2.4, '#ffb3c0', 0.1) : paw(69, 108, 7.500, 5));
    if (f.chains) {
      for (i = 0; i < 9; i++) o += '<ellipse cx="' + (40 + i * 5) + '" cy="' + h(86 + Math.sin(i / 8 * Math.PI) * 11) + '" rx="3.600" ry="2.600" fill="none" stroke="' + INK + '" stroke-width="2.600"/><ellipse cx="' + (40 + i * 5) + '" cy="' + h(86 + Math.sin(i / 8 * Math.PI) * 11) + '" rx="3.600" ry="2.600" fill="none" stroke="#e6eaf2" stroke-width="1"/>';
    }
    if (f.headless) {
      o += K.e(60, 80, 12, 4.500, K.m2, 1.6) + K.flame(58, 80, 2.4, '#ff9a4a') + K.flame(60, 79, 1.5, '#ffe28a') + kHappy(54, 66, 2.6) + kHappy(66, 66, 2.6) + kMouth(60, 70, 5, 'open') + kBlush(50, 70, 3) + kBlush(70, 70, 3);
    }
    var heads = f.headless ? 0 : +(f.heads || 1);
    var spots = heads === 3 ? [[35, 70, 1.3], [85, 70, 1.3], [60, 50, 1.55]] : heads === 2 ? [[41, 61, 1.5], [79, 57, 1.5]] : [[60, 59, f.size === 'big' ? 2.05 : 1.9]];
    for (i = 0; i < heads; i++) {
      var hx = spots[i][0], hy = spots[i][1], hs = spots[i][2], g = '', mane = f.mane;
      if (heads > 1) o += bstTube('M' + h(60 + (hx - 60) * 0.3) + ' 88 L' + hx + ' ' + hy, 11, K.m);
      if (ht === 'horse') g += K.p(bstR('M-4,-13 C8,-20 20,-10 17,-1 Q23,2 17,7 Q22,12 14,17 Q14,12 8,12 Z', hx, hy, hs), K.m2, 1.6) + (mane === 'big' ? K.p(bstR(bstM('M-4,-13 C8,-20 20,-10 17,-1 Q23,2 17,7 Q22,12 14,17 Q14,12 8,12 Z'), hx, hy, hs), K.m2, 1.6) : '');
      else if (mane) {
        var R = (mane === 'big' ? 18 : 16.500) * hs, d = 'M' + hx + ' ' + h(hy - R), j;
        for (j = 1; j <= 12; j++) { var a = j / 12 * Math.PI * 2, b = a - Math.PI / 12; d += ' Q' + h(hx + Math.sin(b) * R * 1.2) + ' ' + h(hy - Math.cos(b) * R * 1.16) + ' ' + h(hx + Math.sin(a) * R) + ' ' + h(hy - Math.cos(a) * R); }
        g += K.p(d + ' Z', K.m2, 1.6);
      }
      var H = head(K, ht, hx, hy, hs);
      if (f.horn && f.horn !== '1') g += bstHorns(K, f.horn, hx, hy, hs);
      g += H.svg + (H.shut ? kHappy(H.eye[0], H.eye[1], H.r) : kEye(H.eye[0], H.eye[1], H.r));
      if (f.horn === '1') g += bstHorns(K, f.horn, hx, hy, hs);
      if (ht === 'horse') g += K.p(bstR('M-6,-10 Q-3,-17 5,-13 Q9,-10 6,-6 Q5,-9 2,-9 Q2,-6 -1,-5 Q-1,-9 -6,-10 Z', hx, hy, hs), K.m2, 1.6);
      if (f.beard) g += K.p(bstR('M-8,10 Q-9,15 -5,15 Q-4,19 0,17 Q4,19 5,15 Q9,15 8,10 Q0,14 -8,10 Z', hx, hy, hs), CREAM, 1.6);
      var tilt = heads > 1 ? 0 : pose === 1 ? 4 : pose === 2 ? -4 : 0;
      o += tilt ? '<g transform="rotate(' + tilt + ' ' + hx + ' ' + (hy + 16) + ')">' + g + '</g>' : g;
    }
    if (f.flame) o += K.flame(24, 112, 0.9, '#ff9a4a') + K.flame(96, 112, 0.9, '#ff9a4a') + K.flame(24, 111, 0.5, '#ffe28a') + K.flame(96, 111, 0.5, '#ffe28a');
    if (f.glow) o = '<circle cx="60" cy="68" r="50" fill="' + K.eye + '" opacity=".14"/><circle cx="60" cy="68" r="39" fill="' + K.eye + '" opacity=".16"/>' + o +
      bstS('M18 34 q1 5 6 6 q-5 1 -6 6 q-1 -5 -6 -6 q5 -1 6 -6 Z M101 40 q1 3 4 4 q-3 1 -4 4 q-1 -3 -4 -4 q3 -1 4 -4 Z', '#fff', 0.9);
    return o;
  }

  /* ---------- wng: cute birds and spirits, drawn with the shared kit ---------- */
  function wngFill(d, fill, o) { return '<path d="' + d + '" fill="' + fill + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function wngLine(d, c, w, o) { return '<path d="' + d + '" fill="none" stroke="' + (c || INK) + '" stroke-width="' + (w || 1.6) + '" stroke-linecap="round" stroke-linejoin="round"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  /* outlined shape. For card gradients an off-canvas point stretches the box, so only the
     light (first) colour lands on the shape, over white: candy, never muddy. */
  function wngP(K, d, fill) {
    fill = fill || K.F;
    var far = fill === K.F ? ' M190 230h.1' : fill === K.F2 ? ' M-150 -190h.1' : '';
    if (!far) return '<path d="' + d + '" fill="' + fill + '"' + K.rim(1.6) + '/>';
    return wngFill(d, '#fff') + wngFill(d + far, fill, 0.82) + '<path d="' + d + '" fill="none"' + K.rim(1.6) + '/>';
  }
  function wngOval(x, y, rx, ry) { return 'M' + h(x - rx) + ' ' + h(y) + ' a' + h(rx) + ' ' + h(ry) + ' 0 1 0 ' + h(rx * 2) + ' 0 a' + h(rx) + ' ' + h(ry) + ' 0 1 0 ' + h(-rx * 2) + ' 0 Z'; }
  function wngE(K, x, y, rx, ry, fill) { return wngP(K, wngOval(x, y, rx, ry || rx), fill); }
  function wngShine(x, y, r) { return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(r) + '" ry="' + h(r * 0.62) + '" transform="rotate(-32 ' + h(x) + ' ' + h(y) + ')" fill="#fff" opacity=".6"/>'; }
  function wngTube(d, w, fill) { return wngLine(d, INK, w + 3) + wngLine(d, fill, w); }
  function wngGlow(x, y, r, c) { return '<g fill="' + c + '"><circle cx="' + x + '" cy="' + y + '" r="' + r + '" opacity=".16"/><circle cx="' + x + '" cy="' + y + '" r="' + h(r * 0.76) + '" opacity=".2"/></g>'; }
  function wngSpark(x, y, r, c) { return wngFill('M' + x + ' ' + h(y - r) + ' Q' + x + ' ' + y + ' ' + h(x + r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + h(y + r) + ' Q' + x + ' ' + y + ' ' + h(x - r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + h(y - r) + ' Z', c || '#fff6d8'); }
  /* chubby flame standing on (x,y) */
  function wngBlaze(x, y, s, c) {
    function f(k, fill) { return '<path d="M' + x + ' ' + y + ' c' + h(-12 * k) + ' 0 ' + h(-13 * k) + ' ' + h(-11 * k) + ' ' + h(-4 * k) + ' ' + h(-17 * k) + ' q' + h(4 * k) + ' ' + h(-3 * k) + ' ' + h(5 * k) + ' ' + h(-8 * k) + ' c' + h(8 * k) + ' ' + h(5 * k) + ' ' + h(14 * k) + ' ' + h(11 * k) + ' ' + h(11 * k) + ' ' + h(18 * k) + ' q' + h(-3 * k) + ' ' + h(7 * k) + ' ' + h(-12 * k) + ' ' + h(7 * k) + ' Z" ' + fill + '/>'; }
    return f(s, 'fill="' + (c || '#ff8a55') + '" stroke="' + INK + '" stroke-width="1.3" stroke-linejoin="round"') + f(s * 0.52, 'fill="#ffe58a"');
  }
  /* wide-set glossy eyes, blush, small mouth */
  function wngFace(x, y, gap, r, mouth) {
    return kEye(x - gap, y, r) + kEye(x + gap, y, r) + kBlush(x - gap - r * 0.7, y + r * 1.7, r * 0.95) + kBlush(x + gap + r * 0.7, y + r * 1.7, r * 0.95) +
      (mouth === null ? '' : kMouth(x, y + r * 1.25, r * (mouth === 'open' ? 1.5 : 1.4), mouth));
  }

  /* a small round wing with a scalloped edge, pointing right (x,y = shoulder) */
  function birdWing(K, x, y, s, far) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (far ? -s : s) + ' ' + s + ')">' +
      wngP(K, 'M-4 -3 C6 -14 26 -20 30 -12 Q33 -5 24 -3 Q29 4 19 6 Q20 14 9 12 Q-3 12 -4 -3 Z', K.F2) +
      wngLine('M2 -2 Q10 -8 19 -10', '#fff', 2.2, 0.6) + '</g>';
  }
  function wngBat(K, x, y, s, far) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (far ? -s : s) + ' ' + s + ')">' +
      wngP(K, 'M-3 0 C0 -20 18 -30 32 -24 Q27 -16 31 -8 Q21 -11 19 0 Q10 -6 6 8 Q-2 10 -3 0 Z', K.F2) +
      wngLine('M2 -4 Q10 -18 27 -22 M6 -5 L18 -3', INK, 1, 0.5) + '</g>';
  }
  /* a long soft tail feather from (x,y) along a curve to (tx,ty), round eye-spot on the end */
  function wngPlume(K, x, y, cx, cy, tx, ty, fill, dot) {
    var d = 'M' + x + ' ' + y + ' Q' + cx + ' ' + cy + ' ' + tx + ' ' + ty;
    return wngTube(d, 7, fill) + (dot ? wngE(K, tx, ty, 6.5, 6.5, fill) + '<circle cx="' + tx + '" cy="' + ty + '" r="3" fill="' + CREAM + '"/><circle cx="' + tx + '" cy="' + ty + '" r="1.4" fill="' + INK + '"/>' : '');
  }
  function wngBeak(x, y, s, hook) {
    var line = '" fill="#ffc247" stroke="' + INK + '" stroke-width="1.2" stroke-linejoin="round"/>';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="' + (hook ? 'M-7.5 -1 Q-7 -6 0 -6 Q7 -6 7.5 -1 Q6 4 2 5 Q2 10 -2 11 Q1 7 -3 4 Q-7 3 -7.5 -1 Z' : 'M-5.5 0 Q-4 -4 0 -4 Q4 -4 5.5 0 Q3 3 0 5.5 Q-3 3 -5.5 0 Z') + line + '</g>';
  }
  /* the face on a round head centred at (x,y), radius r */
  function wngBirdFace(K, f, x, y, r) {
    var s = r / 28, o = '', i;
    function T(px, py) { return h(x + px * s) + ' ' + h(y + py * s); }
    if (f.crest === 'flame') o += wngBlaze(h(x - 8 * s), h(y - 24 * s), h(0.55 * s)) + wngBlaze(h(x + 8 * s), h(y - 24 * s), h(0.55 * s)) + wngBlaze(x, h(y - 25 * s), h(0.85 * s));
    else if (f.crest) [[-13, -38], [1, -43], [15, -38]].forEach(function (q) { o += wngTube('M' + T(q[0] * 0.2, -24) + ' Q' + T(q[0] * 0.3, q[1]) + ' ' + T(q[0], q[1]), h(2 * s), K.acc) + '<circle cx="' + h(x + q[0] * s) + '" cy="' + h(y + q[1] * s) + '" r="' + h(3.6 * s) + '" fill="' + K.acc + '"' + K.rim(1.2) + '/>'; });
    if (f.comb) o += wngP(K, 'M' + T(-11, -23) + ' C' + T(-18, -36) + ' ' + T(-5, -40) + ' ' + T(-3, -32) + ' C' + T(-2, -44) + ' ' + T(12, -42) + ' ' + T(8, -31) + ' C' + T(18, -36) + ' ' + T(19, -26) + ' ' + T(11, -23) + ' Z', '#ff6b6b');
    if (f.face === 'cat') o += wngP(K, 'M' + T(-25, -8) + ' Q' + T(-28, -34) + ' ' + T(-20, -32) + ' L' + T(-6, -24) + ' Z M' + T(25, -8) + ' Q' + T(28, -34) + ' ' + T(20, -32) + ' L' + T(6, -24) + ' Z') + wngFill('M' + T(-22, -27) + ' L' + T(-12, -22) + ' L' + T(-21, -17) + ' Z M' + T(22, -27) + ' L' + T(12, -22) + ' L' + T(21, -17) + ' Z', PINK);
    o += wngE(K, x, y, r, r * 0.97) + wngShine(x - 13 * s, y - 17 * s, 6 * s);
    if (f.face === 'human') {
      o += wngP(K, 'M' + T(-21, 2) + ' C' + T(-23, -18) + ' ' + T(-8, -19) + ' ' + T(0, -12) + ' C' + T(8, -19) + ' ' + T(23, -18) + ' ' + T(21, 2) + ' C' + T(20, 26) + ' ' + T(-20, 26) + ' ' + T(-21, 2) + ' Z', CREAM);
      o += wngFace(x, y + s, 10 * s, 4.6 * s);
      o += wngP(K, 'M' + T(-9, -23) + ' L' + T(-10, -36) + ' L' + T(-4, -30) + ' L' + T(0, -39) + ' L' + T(4, -30) + ' L' + T(10, -36) + ' L' + T(9, -23) + ' Q' + T(0, -27) + ' ' + T(-9, -23) + ' Z', '#ffd45c') + '<circle cx="' + x + '" cy="' + h(y - 28 * s) + '" r="' + h(2 * s) + '" fill="' + PINK + '"/>';
    } else if (f.face === 'cat') {
      o += wngFill(wngOval(x, y + 9 * s, 14 * s, 10 * s), CREAM) + wngFace(x, y - 2 * s, 12 * s, 5 * s, null);
      o += wngFill(wngOval(x, y + 6 * s, 3 * s, 2 * s), INK) + kMouth(x, y + 9 * s, 10 * s, 'cat');
      for (i = -1; i < 2; i += 2) o += wngLine('M' + T(i * 20, 9) + ' L' + T(i * 33, 7) + ' M' + T(i * 19, 14) + ' L' + T(i * 31, 16), INK, 1);
    } else {
      var hook = f.beak === 'hook';
      o += wngFace(x, y - 2 * s, 12.5 * s, 5.4 * s, null) + wngBeak(x, h(y + 6 * s), h(hook ? 1.1 * s : s), hook);
      if (hook) o += wngLine('M' + T(-19, -13) + ' L' + T(-9, -10) + ' M' + T(19, -13) + ' L' + T(9, -10), INK, h(2 * s));
    }
    if (f.comb) o += wngE(K, x, y + 15 * s, 2.6 * s, 4 * s, '#ff6b6b');
    return o;
  }

  /* bird: one plump round ball, little wings, tiny feet */
  function bird(K, f) {
    var o = '', i, a, heads = +(f.heads || 1), nl = +(f.legs || 2), bat = f.wing === 'bat';
    switch (f.tail) {
      case 'plume':
        [[96, 46, 98, 30], [112, 62, 101, 55], [112, 92, 101, 83], [96, 112, 90, 104]].forEach(function (q, n) {
          o += wngPlume(K, 68, 78, q[0], q[1], q[2], q[3], n % 2 ? K.acc : kTint(K.acc, 0.4), true);
        });
        break;
      case 'fire':
        [[95, 58, 1.2, 55], [101, 82, 1.4, 90], [92, 100, 1.2, 130]].forEach(function (q) { o += '<g transform="rotate(' + q[3] + ' ' + q[0] + ' ' + q[1] + ')">' + wngBlaze(q[0], q[1] + 10, q[2]) + '</g>'; });
        break;
      case 'fan':
        for (i = 0; i < 7; i++) { a = Math.PI * (1 + i / 6); o += wngE(K, h(60 + Math.cos(a) * 34), h(64 + Math.sin(a) * 33), 12, 12, i % 2 ? K.acc : K.F2) + '<circle cx="' + h(60 + Math.cos(a) * 37) + '" cy="' + h(64 + Math.sin(a) * 36) + '" r="3.4" fill="' + CREAM + '"/>'; }
        break;
      case 'long':
        o += wngPlume(K, 70, 80, 106, 78, 104, 54, K.acc) + wngPlume(K, 70, 84, 100, 112, 108, 96, K.acc) + wngPlume(K, 66, 86, 78, 116, 94, 108, CREAM);
        break;
      default:
        o += wngP(K, 'M76 76 Q96 66 101 74 Q104 80 95 83 Q106 88 99 94 Q94 100 76 90 Z', K.F2);
    }
    for (i = -1; i < 2; i += 2) {
      var x = 60 + i * 25;
      o += bat ? wngBat(K, x, 66, 0.95, i < 0) : birdWing(K, x, 70, f.size === 'big' ? 0.95 : 0.85, i < 0);
    }
    for (i = 0; i < nl; i++) {
      var lx = nl === 1 ? 60 : 49 + i * 22;
      o += wngTube('M' + lx + ' 91 V104 M' + (lx - 5) + ' 106 Q' + lx + ' 101 ' + (lx + 5) + ' 106', 2.6, '#ffc247');
    }
    if (heads === 1) {
      o += wngBirdFace(K, f, 60, 66, 29);
      o += wngFill(wngOval(60, 86, 13, 6.5), CREAM) + wngLine('M54 85 q3 3 6 0 q3 3 6 0', '#d9a06a', 1.2);
    } else {
      o += wngE(K, 60, 79, 24, 20) + wngFill(wngOval(60, 86, 13, 9), CREAM);
      o += wngBirdFace(K, f, 32, 56, 17) + wngBirdFace(K, f, 88, 56, 17) + wngBirdFace(K, f, 60, 38, 18);
    }
    if (f.size === 'big') o = '<g transform="translate(60 66) scale(1.06) translate(-60 -66)">' + o + '</g>';
    var back = '';
    if (f.glow) back += wngGlow(60, 64, 52, K.eye) + wngSpark(18, 58, 4) + wngSpark(28, 24, 3) + wngSpark(106, 34, 3.5) + wngSpark(28, 102, 2.5);
    if (f.fire) back += wngGlow(60, 66, 50, K.acc) + wngBlaze(21, 98, 0.8) + wngBlaze(20, 48, 0.55);
    return back + o;
  }

  /* ---- col*: parts for the coiled and water creatures (cute kit) ---- */
  /* draw() passes no card colours, but accent + eye name the palette → its body colour */
  var COL_BASE = {
    e2c27afff1b0: '#9ac07a', e2c27affe9a8: '#bf9a6c', e2c27abff6ff: '#6ab8d0', e2c27ae0fff8: '#6ad0c0', e2c27ae8fff2: '#8fd0b8',
    e2c27afff8e0: '#f6f4ee', e2574cff8a5a: '#62627a', ffd27afff1b0: '#ffb05a', a0b8e8bfe8ff: '#5a5a92', a0b8e8cfe8ff: '#e6e8f2',
    f2a0d0ffe0f6: '#b89ae0', f2c14effe0ec: '#ecaac0', f2c14effe0a0: '#e2745a', f2c14effe9a8: '#dc9e6c', ffe9a8fff4c8: '#f6d98a',
    bfe0ffe8f4ff: '#a0b6ce', '8a5ac8d6a8ff': '#4a405e', c8d870e8ff9a: '#93a45e'
  };
  /* b body · d deeper shade (fins, wings) · a accent */
  function colPal(K) {
    var c = COL_BASE[(K.acc + K.eye).replace(/#/g, '')] || K.acc;
    var n = parseInt(c.slice(1), 16), dark = (n >> 16) * 0.3 + (n >> 8 & 255) * 0.6 + (n & 255) * 0.1 < 120;
    var b = kTint(c, dark ? 0.36 : c === '#f6f4ee' || c === '#e6e8f2' ? 0 : 0.18);
    return { b: b, l: kTint(b, 0.38), a: kTint(K.acc, 0.18) };
  }
  /* soft shape without outline */
  function colS(d, fill, o) { return '<path d="' + d + '" fill="' + fill + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function colL(d, w, c, o) { return '<path d="' + d + '" fill="none" stroke="' + (c || INK) + '" stroke-width="' + (w || 1.4) + '" stroke-linecap="round" stroke-linejoin="round"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function colO(x, y, rx, ry, fill, o) { return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(rx) + '" ry="' + h(ry) + '" fill="' + fill + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  /* outlined thick stroke: necks, tails, arms, legs */
  function colTube(d, w, fill) { return colL(d, h(w + 3.2)) + colL(d, w, fill); }
  function colShine(x, y, r) { return colO(x, y, r, r * 0.6, '#fff', 0.65); }
  function colGroup(x, y, s, g, mirror) { return '<g transform="translate(' + h(x) + ' ' + h(y) + ') scale(' + h(mirror ? -s : s) + ' ' + h(s) + ')">' + g + '</g>'; }
  /* both halves of a symmetrical part drawn on the left of x=60 */
  function colPair(g) { return g + '<g transform="translate(120 0) scale(-1 1)">' + g + '</g>'; }
  /* two big low eyes, cheeks, small mouth */
  function colFace(x, y, gap, r, mouth) {
    return kEye(x - gap, y, r) + kEye(x + gap, y, r) + kBlush(x - gap - r * 0.7, y + r * 1.55, r * 0.9) + kBlush(x + gap + r * 0.7, y + r * 1.55, r * 0.9) +
      (mouth === 'none' ? '' : kMouth(x, y + r * 1.25, r * 1.5, mouth));
  }
  /* round chibi head of radius 24 at (x,y), scaled to R. o: horn mane hood fin whisker beak tongue muzzle */
  function colHead(K, C, x, y, R, o) {
    var g = '';
    if (o.hood) g += K.p('M0 -25 C30 -27 44 -10 38 6 C34 20 20 24 0 30 C-20 24 -34 20 -38 6 C-44 -10 -30 -27 0 -25Z', C.a)
      + colO(-29, 4, 4.5, 8, CREAM) + colO(29, 4, 4.5, 8, CREAM) + colL('M-34 -5 L-27 -10 M-27 -16 L-20 -19 M34 -5 L27 -10 M27 -16 L20 -19', 3, '#6fb8d8');
    if (o.mane) g += K.p('M0 -30 Q11 -30 15 -23 Q27 -24 27 -13 Q37 -8 30 1 Q37 10 27 15 Q27 26 15 22 L-15 22 Q-27 26 -27 15 Q-37 10 -30 1 Q-37 -8 -27 -13 Q-27 -24 -15 -23 Q-11 -30 0 -30Z', C.a);
    if (o.fin) g += colPair2(K.p('M-19 -8 Q-34 -18 -33 -5 Q-38 3 -30 5 Q-31 13 -19 9Z', C.a) + colL('M-31 -7 L-22 -2 M-31 3 L-22 2', 1, INK, 0.45));
    if (o.horn === 'antler') g += colPair2(colTube('M-9 -19 Q-12 -29 -18 -33 M-12 -27 L-8 -35', 3.4, '#ffe09a'));
    else if (o.horn === 'curl') g += colPair2(colTube('M-12 -19 Q-25 -33 -28 -20 Q-28 -14 -22 -16', 4, '#ffe09a'));
    else if (o.horn === '1') g += K.p('M-6 -20 Q-1 -36 1 -36 Q5 -30 6 -20Z', '#ffe09a');
    else if (o.horn) g += colPair2(K.p('M-17 -15 Q-23 -31 -18 -33 Q-10 -30 -6 -21Z', '#ffe09a'));
    g += K.e(0, 0, 25, 22.5, C.b) + colShine(-11, -14, 6);
    if (o.muzzle) g += colO(0, 11, 14, 9, CREAM) + colO(-4, 6, 1.3, 1, INK) + colO(4, 6, 1.3, 1, INK);
    if (o.beak) {
      g += colFace(0, -2, 12, 5.5, 'none') + K.p('M-8 4 Q0 -2 8 4 Q7 13 0 17 Q-1 12 -8 4Z', '#ffc14f', 1.4) + colL('M-6 7 Q0 9 7 6', 1);
    } else {
      g += colFace(0, o.muzzle ? -3 : 1, 12, 5.5, 'none');
      if (o.tongue) g += colL('M0 14 v6 l-3 3 M0 20 l3 3', 2, '#ff6f8a');
      g += kMouth(0, o.muzzle ? 11 : 11.5, 8, o.muzzle ? 'fang' : 'cat');
    }
    if (o.whisker) g += colPair2(colL('M-12 10 C-24 12 -24 0 -32 3 Q-35 5 -33 8', 1.5));
    return colGroup(x, y, R / 24, g);
  }
  /* colPair for parts drawn around a head centre (mirror at x=0) */
  function colPair2(g) { return g + '<g transform="scale(-1 1)">' + g + '</g>'; }
  /* chubby sitting body with a striped cream tummy */
  function colTummy(K, C, x, y, rx, ry) {
    return K.e(x, y, rx, ry, C.b) + colO(x, y + ry * 0.18, rx * 0.6, ry * 0.76, CREAM) +
      colL('M' + h(x - rx * 0.36) + ' ' + h(y) + ' q' + h(rx * 0.36) + ' 3 ' + h(rx * 0.72) + ' 0 M' + h(x - rx * 0.42) + ' ' + h(y + ry * 0.38) + ' q' + h(rx * 0.42) + ' 3.5 ' + h(rx * 0.84) + ' 0', 1.2, '#e8b878');
  }
  function colCloud(x, y, s) {
    return colGroup(x, y, s, '<path d="M4 10 Q-5 8 0 2 Q2 -2 8 0 Q10 -9 19 -7 Q27 -6 27 1 Q36 -1 36 6 Q36 11 28 10Z" fill="#fff" opacity=".85"/>' + colL('M10 6 q-2 -5 3 -5 q3 1 1 3', 1, '#b9c4ee'));
  }
  /* soft waves across the foot of the picture */
  function colWaves(y) {
    var back = 'M0 ' + (y + 4), front = 'M0 ' + (y + 11), x;
    for (x = 0; x < 120; x += 24) { back += ' q12 -9 24 0'; front += ' q12 -7 24 0'; }
    return colS(back + ' V120 H0Z', '#a8e4f2', 0.75) + colS(front + ' V120 H0Z', '#72c2e4', 0.85) + colL(front, 1.6, '#fff', 0.9);
  }
  function colBubbles(a) {
    return a.map(function (b) { return '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="' + b[2] + '" fill="#d6f3ff" fill-opacity=".35" stroke="#fff" stroke-width="1"/>'; }).join('');
  }
  function colAura(c, r, o) { return '<circle cx="60" cy="62" r="' + r + '" fill="' + c + '" opacity="' + o + '"/>'; }
  function colFire(K, x, y, s) { return K.flame(x, y, s, '#ffa04a') + K.flame(x, y - s * 2, s * 0.55, '#ffe28a'); }

  /* eastern dragon: chubby, antlered, whiskered, riding a cloud */
  function dragon(K, f) {
    var C = colPal(K), big = f.size === 'big', o = colCloud(80, 24, 0.75) + colCloud(10, 30, 0.55);
    if (f.wing) o += colPair(K.p('M44 82 Q22 58 10 68 Q17 71 13 79 Q21 80 20 88 Q30 85 42 94Z', CREAM));
    var tail = 'M70 98 C104 108 108 82 96 74 C90 69 92 62 98 62';
    o += colTube(tail, 13, C.b) + K.p('M98 67 Q89 60 96 52 Q99 57 103 56 Q103 49 108 49 Q114 60 106 66 Q102 69 98 67Z', C.a);
    if (f.fin !== 'none') o += K.p('M76 82 Q86 76 85 86 Q93 86 88 94Z', C.a, 1.3);
    o += colTummy(K, C, 60, 90, big ? 25 : 22, 19);
    o += colPair(K.e(46, 107, 8, 5.5, C.b) + K.e(46, 88, 6, 5, C.b));
    o += colHead(K, C, 60, 52, big ? 29 : 26.5, { horn: f.horn || 'antler', mane: true, muzzle: true, whisker: f.whisker !== 'none' });
    o += colCloud(10, 106, 0.85) + colCloud(80, 107, 0.75);
    if (f.pearl) o += colO(23, 86, 13, 13, K.eye, 0.4) + K.c(23, 86, 8.5, kTint(K.eye, 0.2)) + colShine(20, 82.5, 3.4);
    if (f.fire) o += colFire(K, 18, 72, 1) + colFire(K, 104, 100, 0.85) + colFire(K, 100, 40, 0.7);
    return o;
  }

  /* stubby scalloped bat wing on the left of the body */
  function colWing(K, C, x, y, s) {
    return colGroup(x, y, s, K.p('M0 0 Q-6 -28 -36 -30 Q-31 -22 -34 -13 Q-25 -16 -22 -6 Q-14 -11 -11 0 Q-6 -3 0 8Z', C.a) + colL('M-3 -2 Q-12 -22 -31 -27', 1.3, INK, 0.5));
  }

  /* where n small heads sit, outermost first */
  var COL_HEADS = {
    2: [[36, 46], [84, 46]],
    3: [[31, 54], [89, 54], [60, 37]],
    5: [[27, 70], [93, 70], [33, 44], [87, 44], [60, 32]],
    6: [[25, 70], [95, 70], [29, 46], [91, 46], [46, 32], [74, 32]],
    7: [[25, 72], [95, 72], [25, 50], [95, 50], [40, 33], [80, 33], [60, 29]],
    8: [[24, 74], [96, 74], [24, 53], [96, 53], [35, 34], [85, 34], [51, 27], [69, 27]]
  };
  var COL_R = { 2: 19, 3: 17, 5: 14, 6: 13, 7: 12, 8: 11.5 };
  function colNecks(K, C, heads, y0, o) {
    var at = COL_HEADS[heads] || COL_HEADS[3], R = COL_R[heads] || 17, g = '';
    at.forEach(function (p) {
      g += colTube('M60 ' + y0 + ' Q' + h(60 + (p[0] - 60) * 0.25) + ' ' + h(p[1] + 12) + ' ' + p[0] + ' ' + p[1], R * 0.6, C.b) +
        colHead(K, C, p[0], p[1], R, o);
    });
    return g;
  }

  /* western dragon / wyvern / hydra */
  function wyrm(K, f) {
    var C = colPal(K), two = f.legs === '2', heads = +(f.heads || 1), horn = f.horn === 'none' ? null : f.horn || '2';
    var o = colPair(colWing(K, C, 44, two || heads > 1 ? 80 : 76, two ? 1.02 : 0.92));
    o += colTube('M72 100 C98 112 112 96 102 84', 10, C.b) + K.p('M102 89 Q88 84 93 75 Q99 74 102 78 Q105 72 111 74 Q115 84 102 89Z', C.a);
    o += colTummy(K, C, 60, 90, 24, 20);
    o += colPair((two ? '' : K.e(39, 92, 6.5, 5, C.b)) + K.e(45, 107, 9, 6, C.b) + colL('M42 110 v2 M47 110 v2', 1.2));
    if (heads === 1) o += colHead(K, C, 60, 52, 27, { horn: horn, muzzle: true });
    else o += colNecks(K, C, heads, 86, { horn: horn });
    if (f.fire) o += heads === 1 ? colGroup(29, 68, 1, '<g transform="rotate(-105)">' + colFire(K, 0, 0, 1.1) + '</g>') : colFire(K, 17, 100, 1.1) + colFire(K, 105, 58, 0.8);
    return o;
  }

  /* serpent: a plump two-ring coil + round head(s) */
  function serpent(K, f) {
    var C = colPal(K), o = '', heads = +(f.heads || 1), big = f.size === 'big', fin = !!f.fin;
    if (f.glow) o += colAura(K.eye, 50, 0.22);
    if (f.fire) o += colAura('#ffb05a', 46, 0.2) + colFire(K, 15, 70, 1.1) + colFire(K, 105, 62, 1.1) + colFire(K, 98, 36, 0.7);
    if (f.wing) o += colPair(K.p('M46 74 Q34 44 8 46 Q16 52 12 59 Q22 61 20 69 Q30 68 30 77 Q40 73 46 82Z', CREAM) + colL('M40 72 Q30 56 16 51', 1.2, INK, 0.4));
    o += colTube('M84 102 Q108 108 105 86', big ? 10 : 8, C.b);
    if (fin) o += K.p('M105 89 Q92 76 101 74 Q105 75 106 79 Q110 72 115 76 Q115 86 105 89Z', C.a);
    var w = big ? 1.1 : 1;
    o += K.e(60, 98, 37 * w, 13.5 * w, C.b) + colL('M' + h(60 - 30 * w) + ' 101 Q60 113 ' + h(60 + 30 * w) + ' 101', 6, CREAM);
    o += K.e(60, 86, 28 * w, 11.5 * w, C.b) + colL('M' + h(60 - 21 * w) + ' 89 Q60 98 ' + h(60 + 21 * w) + ' 89', 5, CREAM) +
      colL('M50 91 l-1 4 M60 92.5 v4 M70 91 l1 4', 1.2, '#e8b878');
    var head = { hood: f.hood, mane: f.mane, horn: f.horn, beak: f.beak, fin: fin, tongue: !f.beak && !fin };
    if (heads === 1) {
      o += colTube('M62 90 Q78 76 61 62', big ? 20 : 17, C.b) + colL('M61 85 Q70 77 62 68', big ? 9 : 7, CREAM);
      o += colHead(K, C, 60, f.hood ? 51 : 50, big ? 29 : 26, head);
    } else {
      head.tongue = false;
      o += colNecks(K, C, heads, 88, head);
    }
    if (fin) o += colWaves(103);
    return o;
  }

  /* figure parts — chibi stickers from the cute kit; the head is drawn around 0,0 (rx 26, ry 23.5) */
  /* card gradients get a white veil so dark palettes still read as candy colours */
  function figP(d, fill, w) {
    var url = fill.charAt(0) === 'u';
    return (url ? '<path d="' + d + '" fill="' + fill + '"/>' : '') + '<path d="' + d + '" fill="' + (url ? '#fff" fill-opacity=".42' : fill) + '" stroke="' + INK + '" stroke-width="' + (w || 1.6) + '" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  function figE(x, y, rx, ry, fill, w) { return figP('M' + h(x - rx) + ' ' + h(y) + ' a' + rx + ' ' + ry + ' 0 1 0 ' + h(rx * 2) + ' 0 a' + rx + ' ' + ry + ' 0 1 0 ' + h(-rx * 2) + ' 0Z', fill, w); }
  function figS(d, c, w, o) { return '<path d="' + d + '" fill="none" stroke="' + (c || INK) + '" stroke-width="' + (w || 1.6) + '" stroke-linecap="round" stroke-linejoin="round"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function figO(x, y, rx, ry, fill, o) { return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(rx) + '" ry="' + h(ry) + '" fill="' + fill + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function figLimb(d, w, fill) { return figS(d, INK, h(w + 3)) + figS(d, fill, w) + (fill.charAt(0) === 'u' ? figS(d, '#fff', w, 0.42) : ''); }
  function figG(x, y, s, body) { return '<g transform="translate(' + h(x) + ' ' + h(y) + ') scale(' + s + ')">' + body + '</g>'; }
  function figFlip(body) { return body + '<g transform="translate(120 0) scale(-1 1)">' + body + '</g>'; }
  function figEyes(y, x, r) { return kEye(-x, y, r) + kEye(x, y, r); }
  function figCheeks() { return kBlush(-17.5, 12, 5) + kBlush(17.5, 12, 5); }

  /* animal heads */
  function figBeast(K, type) {
    var o = '', fur = K.F, inner = '#ffb3c0';
    if (type === 'ape') o += figE(-26, 2, 8, 9, fur) + figE(26, 2, 8, 9, fur) + figO(-27, 2, 4, 5, inner) + figO(27, 2, 4, 5, inner) + figE(0, 0, 26, 23.5, fur) + figP('M0 -9 Q-8 -17 -16 -8 Q-21 2 -17 11 Q-12 21 0 21 Q12 21 17 11 Q21 2 16 -8 Q8 -17 0 -9Z', CREAM, 1.2) + figP('M-3 -22 Q0 -31 6 -28 Q2 -26 4 -22Z', fur);
    else if (type === 'horse') o += figP('M-4 -23 Q18 -34 28 -10 Q32 8 26 18 Q18 0 14 -12Z', K.acc) + figP('M-21 -10 Q-24 -32 -16 -34 Q-8 -30 -7 -21Z', fur) + figP('M21 -10 Q24 -32 16 -34 Q8 -30 7 -21Z', fur) + figE(0, -1, 23, 23, fur) + figE(0, 12, 17, 12, CREAM, 1.2) + figP('M-8 -20 Q0 -32 10 -22 Q4 -21 3 -13 Q-2 -19 -8 -20Z', K.acc);
    else if (type === 'bull') o += figE(-25, -5, 9, 5.5, fur) + figE(25, -5, 9, 5.5, fur) + figE(0, 0, 25, 23, fur) + figE(0, 12, 17, 11, CREAM, 1.2);
    else o += figP('M-24 -6 L-23 -33 Q-14 -30 -7 -21 L7 -21 Q14 -30 23 -33 L24 -6Z', fur) + figO(-17, -22, 3.5, 6, inner) + figO(17, -22, 3.5, 6, inner) + figE(0, 0, 26, 23, fur) + figE(0, 11, type === 'cat' ? 14 : 12, 9.5, CREAM, 1.2);
    o += figEyes(-1, 11.5, 5) + figCheeks();
    if (type === 'horse' || type === 'bull') o += figO(-5, 11, 1.8, 2.4, INK) + figO(5, 11, 1.8, 2.4, INK) + kMouth(0, 16, 8) + (type === 'bull' ? '<circle cx="0" cy="23" r="3.6" fill="none" stroke="#e8a81c" stroke-width="1.8"/>' : '');
    else o += figE(0, 7, 3.2, 2.2, type === 'cat' ? PINK : INK, 0.8) + kMouth(0, 11.5, 9, type === 'cat' ? 'cat' : 'fang') + (type === 'cat' ? figS('M-20 6 l-9 -2 M-20 10 l-8 2 M20 6 l9 -2 M20 10 l8 2', INK, 0.9) : '');
    return o;
  }

  /* horns sit on the top of the head */
  function figHorns(kind) {
    var c = '#ffe3a0';
    if (kind === '1') return figP('M-6 -20 Q-3 -37 1 -38 Q5 -34 6 -20Z', c);
    if (kind === 'curl') return [-1, 1].map(function (s) { var d = 'M' + s * 14 + ' -18 Q' + s * 34 + ' -30 ' + s * 32 + ' -10 Q' + s * 31 + ' -2 ' + s * 25 + ' -7'; return figLimb(d, 5, c); }).join('');
    if (kind === 'bull') return figP('M-14 -18 Q-32 -18 -32 -36 Q-24 -26 -9 -24Z', c) + figP('M14 -18 Q32 -18 32 -36 Q24 -26 9 -24Z', c);
    return figP('M-18 -15 Q-21 -33 -15 -33 Q-9 -28 -8 -21Z', c) + figP('M18 -15 Q21 -33 15 -33 Q9 -28 8 -21Z', c);
  }

  /* standing figure: spirits, giants, witches, mer-folk, centaurs */
  function figure(K, f) {
    var o = '', big = f.size === 'big', small = f.size === 'small';
    var lower = f.lower || 'robe', ht = f.head || 'human', reg = K.id.slice(0, 2), n = +K.id.replace(/\D/g, '') || 0;
    var bone = !!f.skeleton, ghost = lower === 'float' && !bone;
    var monster = !ghost && !bone && !!(f.horn || f.eye === '1' || f.beak || f.nose === 'long' || f.mouth === 'fang' || f.mouth === 'wide' || ht !== 'human' && ht !== 'hood' || lower === 'scorp' || big && (f.hair === 'wild' || f.hold === 'club'));
    var tones = /^(mi|am|se)$/.test(reg) ? ['#e8ac80', '#d8986c', '#eeba8e', '#d29468'] : ['#ffe0c4', '#ffd3ae', '#ffdcc0', '#f2bc94'];
    var skin = f.skin || (bone ? '#fff8ea' : ghost ? '#eef3ff' : monster ? K.F : tones[n % 4]);
    var soft = kTint(K.acc, 0.3), cloth = monster ? K.F2 : K.F;
    var old = f.beard === 'white' || f.nose === 'long' && f.hold === 'staff';
    var hairC = old ? '#f6f1e6' : f.hair === 'wild' ? soft : ghost || /^(kr|jp|cn|se|mi|am)$/.test(reg) ? '#5a4266' : ['#ffd66e', '#b06a40', '#e8764a', '#74503c'][n % 4];
    var bx = lower === 'horse' ? 48 : 60, w = big ? 18 : 14;
    var hx = bx, hy = 60, hs = 1;
    if (f.neck === 'long') { hx = 76; hy = 48; hs = 0.84; }
    function X(v) { return h(bx + v); }
    function M(s) { return s.replace(/(-?[\d.]+),/g, function (_, v) { return X(+v) + ' '; }); } /* "dx,y" → centred on the body */
    var human = ht === 'human' || ht === 'hood', hood = ht === 'hood' || f.hat === 'hood';

    if (f.aura) o += figO(60, 64, 46, 48, K.eye, 0.22) + figO(60, 64, 36, 39, K.eye, 0.25) + [[22, 40], [99, 66], [93, 28]].map(function (p) { return wngSpark(p[0], p[1], 5, '#fff3b8'); }).join('');
    if (f.wing) o += figFlip(f.wing === 'bat' ? figP('M70 82 Q78 52 104 52 Q100 62 104 74 Q96 70 92 80 Q86 76 82 86Z', soft) : figP('M70 84 Q76 52 102 48 Q108 60 100 66 Q106 74 96 78 Q98 88 86 87 Q78 92 70 84Z', CREAM) + figS('M80 76 Q86 66 96 60 M82 82 Q88 78 94 76', soft, 2));

    /* hair behind the head */
    if (human && !f.headless) {
      if (f.hair === 'long') o += figG(hx, hy, hs, figP('M-23 -12 Q-34 10 -31 34 Q-24 40 -18 34 Q0 42 18 34 Q24 40 31 34 Q34 10 23 -12Z', hairC));
      if (f.hair === 'wild') o += figG(hx, hy, hs, figP('M-24 18 Q-39 17 -30 6 Q-40 -6 -27 -10 Q-32 -25 -17 -22 Q-14 -34 -2 -26 Q10 -36 17 -23 Q31 -27 27 -12 Q40 -7 30 5 Q39 17 24 18 Q22 28 12 22 L-12 22 Q-22 28 -24 18Z', hairC));
    }

    /* lower body */
    var feet = function (dx, y, c) { return figE(+X(dx), y, 7, 4, c); };
    switch (lower) {
      case 'fish':
        o += figP(M('M-12,86 Q-14,108 8,111 Q24,113 30,102 Q28,92 36,87 Q40,94 46,88 Q52,104 38,106 Q28,118 6,116 Q-18,112 -12,86Z'), soft) + figS(M('M-5,100 q4 4 8 0 q4 4 8 0 M2,107 q4 4 8 0 q4 3 8 0'), '#fff', 1.4, 0.8);
        break;
      case 'snake':
        var sn = M('M0,94 Q22,97 18,104 Q8,112 -20,107 Q-30,100 -22,99 M-20,107 Q4,116 26,108 Q38,101 34,90');
        o += figLimb(sn, 9, soft) + figS(M('M-12,107 q10 3 24 1'), CREAM, 2.5);
        break;
      case 'horse':
        o += figLimb('M88 92 Q103 90 98 108', 6, hairC) + figLimb('M82 98 L85 110 M60 100 L60 110', 6, K.F2);
        o += figE(70, 96, 23, 12, K.F) + figLimb('M76 101 L76 111 M52 101 L51 111', 7, K.F) + figS('M73 112 h6 M48 112 h6 M82 111 h6 M57 111 h6', INK, 3);
        break;
      case 'legs': case 'goat': case 'bird': case 'scorp':
        if (lower === 'scorp') {
          o += figLimb('M72 100 Q100 110 99 80 Q98 64 86 68', 7, K.F) + figP('M88 63 L78 70 L89 74Z', '#ffd76a');
          o += figS('M48 98 l-14 2 l-4 10 M50 103 l-9 3 l-1 7 M72 98 l14 2 l4 10 M70 103 l9 3 l1 7', INK, 3.4) + figE(60, 101, 17, 9, K.F);
        } else {
          var goat = lower === 'goat', leg = goat ? soft : skin;
          o += figLimb(M(goat ? 'M-7,97 Q-13,103 -7,109 M7,97 Q13,103 7,109' : 'M-7,97 L-7,107 M7,97 L7,107'), big ? 9 : 7, leg);
          if (lower === 'bird') o += figS(M('M-7,108 l-6 4 m6 -4 v5 m0 -5 l5 4 M7,108 l-5 4 m5 -4 v5 m0 -5 l6 4'), '#f2a93b', 2.6);
          else o += feet(-8, 110, goat ? INK : '#a5647a') + feet(8, 110, goat ? INK : '#a5647a');
        }
        break;
      case 'float':
        o += figO(bx, 112, 24, 4, K.eye, 0.35);
        break;
      default:
        o += feet(-9, 110, '#a5647a') + feet(9, 110, '#a5647a');
    }

    /* torso */
    var bare = bone || lower === 'fish' || monster && big && !f.armor;
    var body = bare ? skin : cloth;
    if (lower === 'float') o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 8) + ',102 Q-14,102 -13,110 Q-6,105 -2,108 Q4,118 18,112 Q10,108 13,103 Q18,108 ' + (w + 8) + ',100 Q' + w + ',92 11,80Z'), bare ? skin : cloth);
    else if (lower === 'robe') o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 6) + ',105 Q0,113 ' + (w + 6) + ',105 Q' + w + ',92 11,80Z'), body);
    else o += figP(M('M-11,80 Q-' + (w + 2) + ',90 -' + w + ',99 Q0,105 ' + w + ',99 Q' + (w + 2) + ',90 11,80Z'), body);
    if (bone) o += figS(M('M0,82 V100 M-8,88 Q0,91 8,88 M-9,95 Q0,98 9,95'), '#c9b89a', 2.4);
    else {
      if (lower === 'fish') o += figE(+X(-6), 87, 6, 5, soft, 1.2) + figE(+X(6), 87, 6, 5, soft, 1.2);
      else if (bare) o += figO(bx, 94, w - 6, 7, '#fff', 0.35);
      if (lower !== 'fish') o += figP(M('M-' + w + ',95 Q0,101 ' + w + ',95 L' + w + ',99 Q0,105 -' + w + ',99Z'), soft, 1.1) + figE(+X(0), 100, 3, 3, '#ffd76a', 1);
    }
    if (f.armor) o += figP(M('M-12,82 Q0,88 12,82 L11,93 Q0,100 -11,93Z'), '#ffd76a') + figE(+X(-14), 83, 6, 5, '#ffd76a') + figE(+X(14), 83, 6, 5, '#ffd76a');

    /* arms, held thing, hands */
    if (+f.arms > 2) o += figLimb(M('M-11,88 Q-28,92 -30,78 M11,88 Q28,92 30,78'), 5.5, skin) + figE(+X(-30), 77, 4.5, 4.5, skin) + figE(+X(30), 77, 4.5, 4.5, skin);
    o += figLimb(M('M-10,85 Q-18,86 -21,93'), big ? 9 : bone ? 4 : 7.5, bare ? skin : cloth) + figLimb(M('M10,85 Q18,86 21,93'), big ? 9 : bone ? 4 : 7.5, bare ? skin : cloth);
    var held = '';
    switch (f.hold) {
      case 'club': held = figP('M80 96 L88 68 Q86 52 95 52 Q104 56 100 70 L86 98Z', '#c98a54') + figO(94, 60, 2, 2, CREAM) + figO(96, 68, 2, 2, CREAM) + figO(91, 70, 1.6, 1.6, CREAM); break;
      case 'staff': held = figLimb('M82 110 L92 58', 3, '#c98a54') + figO(93, 54, 10, 10, K.eye, 0.4) + figE(93, 54, 6, 6, K.eye) + figO(95, 52, 2, 2, '#fff'); break;
      case 'spear': held = figLimb('M79 110 L93 48', 2.6, '#c98a54') + figP('M96 32 Q88 42 91 49 L96 50 Q101 42 96 32Z', '#eef6ff') + figS('M89 50 q4 4 2 9', '#ff6b7a', 2.4); break;
      case 'lantern': held = figO(87, 102, 13, 13, K.eye, 0.35) + figS('M82 92 L87 96', INK) + figE(87, 103, 8, 8, K.eye) + figS('M83 95.5 h8 M83 110.5 h8', INK, 2.4); break;
      case 'head': held = figG(88, 96, 0.5, figE(0, 0, 26, 23.5, skin, 2.8) + figP('M-26 -2 Q-28 -27 0 -24 Q28 -27 26 -2 Q14 -15 0 -11 Q-14 -15 -26 -2Z', hairC, 2.8) + figEyes(3, 11, 6) + figCheeks() + kMouth(0, 13, 10)); break;
      case 'sword': held = figP('M80 90 L94 55 L100 50 L99 58 L86 93Z', '#eef6ff') + figLimb('M76 87 L90 95 M82 93 L79 100', 3, '#ffd76a'); break;
      case 'fan': held = figP('M84 94 L77 68 Q94 58 102 78Z', CREAM) + figS('M84 94 L84 66 M84 94 L93 68 M84 94 L99 74', '#ff6b7a', 1.6); break;
      case 'harp': held = figLimb('M82 104 Q101 96 98 70 Q92 78 82 76 L82 104', 3, '#ffd76a') + figS('M87 78 V101 M92 77 V97 M96 74 V88', INK, 0.8); break;
    }
    o += held + figE(+X(-21), 94, big ? 5.5 : 4.5, big ? 5.5 : 4.5, skin) + figE(+X(21), 94, big ? 5.5 : 4.5, big ? 5.5 : 4.5, skin);

    /* head */
    if (f.neck === 'long') o += figLimb('M60 82 C38 76 40 56 54 60 C66 66 58 44 74 62', 8, skin);
    if (f.headless) {
      /* a friendly little soul flame where the head would be */
      o += figE(bx, 80, 8, 4, K.F2) + figO(bx, 62, 18, 19, K.eye, 0.35) + figP(M('M0,42 Q2,52 10,57 Q18,68 9,75 Q0,80 -9,75 Q-18,66 -8,56 Q-3,52 0,42Z'), K.eye) + kEye(+X(-5), 65, 3) + kEye(+X(5), 65, 3) + kBlush(+X(-9), 70, 3) + kBlush(+X(9), 70, 3) + kMouth(bx, 70, 5);
    } else if (!human) {
      o += figG(hx, hy, hs, (f.horn ? figHorns(f.horn) : '') + figBeast(K, ht));
    } else {
      var g = '', blank = f.face === 'none';
      if (hood) g += figE(0, -1, 31, 29, K.F2);
      if (f.ears === 'point') g += figP('M-22 -2 L-39 -13 Q-36 6 -23 12Z', skin) + figP('M22 -2 L39 -13 Q36 6 23 12Z', skin) + figS('M-32 -6 L-26 3 M32 -6 L26 3', '#ff8fa6', 2);
      else g += figE(-25, 4, 5, 6, skin) + figE(25, 4, 5, 6, skin);
      g += figE(0, 0, 26, 23.5, skin);
      /* fringe */
      if (!hood && f.hair !== 'none') {
        if (f.hair === 'long') g += figP('M-26 6 Q-31 -26 0 -26 Q31 -26 26 6 Q19 -1 18 -10 Q10 -5 3 -15 Q-6 -5 -19 -7 Q-21 1 -26 6Z', hairC);
        else if (f.hair === 'wild') g += figP('M-25 -2 Q-28 -27 0 -27 Q28 -27 25 -2 L17 -13 L11 -8 L5 -17 L-4 -8 L-11 -15 L-17 -8Z', hairC);
        else if (!bone && !blank && !monster) g += figP('M-25.5 -3 Q-28 -26 0 -25 Q28 -26 25.5 -3 Q18 -14 9 -13 Q-7 -8 -17 -13 Q-22 -10 -25.5 -3Z', hairC);
        if (f.hair || !bone && !blank && !monster) g += figS('M-13 -19 Q-5 -23 4 -21', '#fff', 2.4, 0.5);
      }
      if (f.horn) g += figHorns(f.horn);
      g += figCheeks();
      if (blank) g += figO(-10, -5, 8, 5, '#fff', 0.6);
      else {
        if (bone) g += figEyes(2, 10.5, 6.5) + figP('M0 9 L-2.5 12.5 L2.5 12.5Z', INK, 0.6) + figS('M-8 17 Q0 20 8 17 M-4 16 v4 M0 17 v4 M4 16 v4', INK, 1);
        else {
          if (f.eye === '1') g += kEye(0, 2, 9);
          else g += figEyes(3, 11, f.hair === 'long' && !monster ? 5.6 : 5);
          if (f.eye === '3') g += kEye(0, -9, 3.6);
          if (f.hair === 'long' && !monster && !ghost) g += figS('M-16 0 l-3 -2 M16 0 l3 -2', INK, 1.2);
          if (monster) g += figS(f.eye === '1' ? 'M-7 -11 Q0 -14 7 -11' : 'M-17 -6 L-7 -3 M17 -6 L7 -3', INK, 2);
          if (old) g += figS('M-16 -5 Q-11 -9 -6 -5 M16 -5 Q11 -9 6 -5', '#fff', 3.4);
          if (f.beard) {
            var bc = f.beard === 'white' ? '#fffdf6' : f.hair === 'wild' ? hairC : '#a8704c';
            g += figP('M-19 10 Q-23 24 -11 24 Q-10 34 0 30 Q10 34 11 24 Q23 24 19 10 Q10 16 0 12 Q-10 16 -19 10Z', bc) + figP('M0 11 Q-7 6 -12 13 Q-5 16 0 13 Q5 16 12 13 Q7 6 0 11Z', bc, 1);
          }
          var my = f.beard ? 17 : 12;
          if (f.beak) g += figP('M-8 9 Q0 4 8 9 Q4 16 0 18 Q-4 16 -8 9Z', '#ffc14d') + figS('M-6 11 Q0 13 6 11', INK, 1);
          else if (ghost) g += kMouth(0, my, 8, 'o');
          else if (f.mouth === 'wide') g += kMouth(0, my - 1, 15, 'open') + figO(0, my + 4.5, 3.5, 1.8, '#ff8fa6');
          else g += kMouth(0, my, 9, f.mouth === 'fang' || monster ? 'fang' : !f.hair && n % 3 === 0 ? 'cat' : 'smile');
          if (f.nose === 'long') g += figP('M2 6 Q-14 4 -26 8 Q-31 15 -24 16 Q-12 14 3 11Z', monster ? '#ff8a72' : skin);
        }
      }
      var crown = '#ffd76a';
      switch (f.hat) {
        case 'straw': g += figP('M-33 -10 Q-12 -17 0 -37 Q12 -17 33 -10 Q0 -19 -33 -10Z', '#ffd584') + figS('M-12 -21 Q0 -25 12 -21', soft, 3.4); break;
        case 'point': g += figP('M-18 -18 Q-6 -27 4 -40 Q18 -43 22 -32 Q13 -34 12 -29 Q13 -22 18 -18Z', K.F2) + figE(0, -17, 31, 6, K.F2) + figS('M-16 -21 Q0 -25 16 -21', crown, 3.4) + wngSpark(1, -29, 4, crown); break;
        case 'crown': g += figP('M-14 -18 L-17 -35 L-7 -28 L0 -39 L7 -28 L17 -35 L14 -18 Q0 -23 -14 -18Z', crown) + figO(0, -25, 2.6, 3, '#ff6b7a') + figO(-8, -23, 1.8, 1.8, '#7ad8ff') + figO(8, -23, 1.8, 1.8, '#7ad8ff'); break;
        case 'cap': g += figP('M-21 -14 Q-20 -35 0 -34 Q20 -35 21 -14 Q0 -23 -21 -14Z', soft) + figS('M-22 -14 Q0 -24 22 -14', CREAM, 4) + figE(0, -34, 4, 4, crown); break;
        case 'gat': g += figP('M-13 -17 L-11 -34 Q0 -38 11 -34 L13 -17Z', '#6a5872') + figE(0, -17, 33, 5.5, '#6a5872') + figS('M-12 -22 Q0 -19 12 -22', soft, 2.6) + figS('M-25 -13 Q-22 24 0 27 Q22 24 25 -13', '#e8a81c', 1, 0.8); break;
        case 'veil': g += '<path d="M-26 -12 Q0 -40 26 -12 L34 34 Q26 30 22 32 Q30 -16 0 -16 Q-30 -16 -22 32 Q-26 30 -34 34Z" fill="#fff" opacity=".85" stroke="' + INK + '" stroke-width="1.2"/>'; break;
        case 'helm': g += figHorns('bull') + figP('M-27 -4 Q-28 -30 0 -30 Q28 -30 27 -4 Q14 -16 4 -14 L0 -8 L-4 -14 Q-14 -16 -27 -4Z', '#ffd76a') + figS('M0 -27 V-15', '#fff8dc', 3); break;
      }
      o += figG(hx, hy, hs, g);
    }
    if (f.flame) o += K.flame(24, 108, 1.1) + K.flame(97, 104, 0.9) + K.flame(26, 58, 0.8, '#ffd76a');
    if (f.chains) o += figFlip([0, 1, 2, 3].map(function (i) { return '<ellipse cx="' + (83 + i * 4) + '" cy="' + (96 + i * 4.5) + '" rx="' + (i % 2 ? 2 : 3.4) + '" ry="3.6" fill="none" stroke="#c3cedd" stroke-width="2"/>'; }).join(''));
    return small || big ? '<g transform="translate(60 112) scale(' + (small ? 0.86 : 1.04) + ') translate(-60 -112)">' + o + '</g>' : o;
  }

  /* sea creatures */
  function sea(K, f) {
    var C = colPal(K), o = f.glow ? colAura(K.eye, 50, 0.22) : '', k = f.kind || 'octo', i;
    if (k === 'octo' || k === 'squid') {
      var arms = colTube('M42 72 C28 80 26 92 13 88', 9, C.b) + colTube('M48 78 C44 92 36 106 22 101', 10, C.b) + colTube('M56 80 C54 96 58 108 45 109', 10, C.b);
      o += colPair(arms + '<circle cx="24" cy="86" r="1.8" fill="' + CREAM + '"/><circle cx="33" cy="100" r="1.8" fill="' + CREAM + '"/>');
      if (k === 'squid') o += colPair(K.p('M42 34 Q18 36 24 52 Q32 56 44 52Z', C.a)) + K.p('M60 20 Q70 22 80 40 Q90 58 86 72 Q80 86 60 86 Q40 86 34 72 Q30 58 40 40 Q50 22 60 20Z', C.b);
      else o += K.p('M31 66 C24 38 40 22 60 22 C80 22 96 38 89 66 C92 80 78 86 60 86 C42 86 28 80 31 66Z', C.b);
      o += colShine(46, 34, 7) + colO(72, 33, 3.5, 3, C.a) + colO(79, 42, 2, 1.8, C.a);
      return o + colFace(60, 60, 13, 6, 'smile') + colBubbles([[18, 28, 4], [26, 19, 2], [101, 26, 3], [106, 56, 2]]);
    }
    if (k === 'whale' || k === 'fish' || k === 'catfish' || k === 'shark') {
      var whale = k === 'whale';
      o += K.p(whale ? 'M82 74 Q98 70 96 52 Q84 50 84 38 Q96 36 100 46 Q104 36 116 40 Q114 52 104 54 Q108 80 90 90Z' : 'M84 70 Q96 66 105 52 Q114 56 108 72 Q114 88 105 92 Q96 80 84 80Z', whale ? C.b : C.a);
      if (k === 'shark') o += K.p('M50 48 Q58 22 72 22 Q68 34 80 48Z', C.b);
      else if (!whale) o += K.p('M42 48 Q46 28 58 34 Q66 24 72 36 Q82 36 78 52Z', C.a);
      var body = 'M16 74 C16 52 32 42 54 42 C78 42 94 56 94 74 C94 92 76 103 54 103 C32 103 16 94 16 74Z';
      o += K.p(body, C.b) + colS('M19 84 Q36 80 54 82 Q74 80 91 82 Q82 101 54 101 Q28 101 19 84Z', CREAM) + colShine(36, 51, 8);
      if (whale) o += colL('M40 95 q14 4 28 0 M46 89 q9 3 18 0', 1.2, '#e8b878');
      if (f.pat === 'scale') o += colL('M64 56 q6 5 12 0 M74 66 q6 5 12 0 M62 70 q6 5 12 0', 1.6, C.l);
      o += K.p('M72 80 Q88 76 90 90 Q80 94 70 86Z', C.a);
      if (k === 'shark') o += colL('M72 62 q3 5 0 10 M78 63 q3 5 0 9', 1.4);
      if (k === 'catfish') o += colPair(colL('M22 79 C10 76 8 88 14 96 M24 84 Q18 96 24 104', 2));
      if (f.skeleton) o += colL('M68 52 Q62 66 70 84 M78 56 Q73 68 80 82 M62 66 H90', 3.4, '#fff') + colFire(K, 98, 34, 0.6) + colFire(K, 20, 38, 0.55);
      if (f.horn) o += colGroup(40, 46, 1, f.horn === '1' ? K.p('M-6 0 L-5 -20 L5 -2Z', '#ffe09a') : K.p('M-12 2 Q-18 -14 -12 -14 Q-6 -10 -4 -2Z M8 -3 Q10 -16 16 -16 Q19 -8 16 0Z', '#ffe09a'));
      if (f.island) o += K.p('M34 46 Q42 28 56 34 Q66 26 74 36 Q84 36 82 48Z', '#a4dc8a') + colTube('M58 34 Q61 26 58 19', 2.6, '#d9a066') + K.p('M58 20 Q48 14 44 22 Q52 20 58 20 Q58 10 68 12 Q62 15 58 20 Q68 17 72 25 Q64 22 58 20Z', '#7ecb78', 1.1);
      if (whale && f.spout) o += colL('M50 40 Q48 24 36 24 M50 40 Q54 22 66 24', 4, '#dff6ff') + colBubbles([[34, 30, 2.6], [68, 31, 2.6], [51, 18, 3]]);
      if (f.lure) o += colTube('M42 44 C40 24 22 20 18 32', 2, C.b) + colO(18, 36, 9, 9, K.eye, 0.4) + K.c(18, 36, 5, K.eye);
      o += colFace(39, 68, 13, 6, f.teeth ? 'fang' : 'smile');
      return o + colWaves(104) + colBubbles([[11, 52, 3], [16, 43, 1.8], [103, 22, 2.6]]);
    }
    if (k === 'crab') {
      o += colPair(colTube('M34 86 Q18 82 16 96 M36 94 Q24 96 24 108', 5, C.b) + colTube('M34 76 Q20 72 22 60', 7, C.b) +
        K.p('M24 64 C8 64 8 42 20 34 L22 46 L31 36 C40 46 38 62 24 64Z', C.b) + colShine(18, 47, 3));
      o += K.p('M28 80 C28 62 42 54 60 54 C78 54 92 62 92 80 C92 96 78 102 60 102 C42 102 28 96 28 80Z', C.b) + colO(60, 94, 20, 6.5, CREAM) + colShine(44, 62, 7) +
        colO(60, 61, 3, 2.4, C.a) + colO(69, 63, 2, 1.7, C.a);
      if (f.face === 'human') o += colL('M41 68 L52 71 M79 68 L68 71', 2.2);
      return o + colFace(60, 78, 13, 5.8, f.face === 'human' ? 'o' : 'cat') + colWaves(103) + colBubbles([[56, 32, 3.5], [64, 23, 2.4], [58, 16, 1.6]]);
    }
    if (k === 'turtle') {
      o += colPair(K.e(32, 102, 11, 7.5, C.l));
      o += K.p('M24 90 C24 56 44 40 66 40 C90 40 106 60 106 90Z', C.a) + colL('M66 41 V56 M54 62 L66 56 L80 62 L80 78 M80 62 L98 56 M80 78 L104 80', 1.6, INK, 0.45) + colShine(52, 50, 7);
      o += K.p('M24 88 Q64 98 108 88 Q109 101 96 102 Q64 108 32 102 Q22 100 24 88Z', CREAM);
      o += K.e(96, 105, 9, 6, C.l);
      if (f.island) o += K.p('M48 44 Q54 24 66 32 Q74 22 82 36 Q92 36 88 48 Q68 36 48 44Z', '#a4dc8a') + colTube('M66 31 V22', 2.4, '#d9a066') + K.c(66, 19, 5.5, '#7ecb78', 1.1);
      if (f.snake) o += colTube('M96 84 C118 74 114 44 92 48 C80 50 82 36 82 34', 8, '#bfe6a8') + colHead(K, { b: '#bfe6a8' }, 83, 34, 13, { tongue: true });
      o += colHead(K, { b: C.l }, 39, 71, 23, {});
      return o + colWaves(104);
    }
    for (i = 0; i < 4; i++) o += colTube('M' + (39 + i * 14) + ' 74 q-8 9 0 17 t0 17', 4.5, C.a);
    o += K.p('M27 70 C27 36 44 24 60 24 C76 24 93 36 93 70 Q85 80 76 72 Q68 80 60 72 Q52 80 44 72 Q35 80 27 70Z', C.b) + colShine(45, 36, 8);
    return o + colFace(60, 53, 13, 5.8, 'smile') + colBubbles([[16, 30, 3], [104, 26, 2.4], [106, 84, 3]]);
  }

  /* round spider (+ optional upper body of a woman) */
  function spider(K, f) {
    var C = colPal(K), woman = f.upper === 'woman';
    var o = colL('M60 4 V40 M6 12 Q14 18 12 28 M14 8 Q22 18 30 14 M114 12 Q106 18 108 28 M106 8 Q98 18 90 14 M4 4 L28 24 M116 4 L92 24', 0.8, '#fff', 0.55);
    o += colPair(colTube('M46 76 Q28 56 18 68 M44 84 Q24 74 15 90 M46 92 Q28 90 23 108 M52 98 Q42 100 40 112', 5.5, C.b));
    o += K.e(60, 90, 28, 21, C.b) + colShine(44, 80, 6);
    if (f.pat === 'web') o += colL('M60 72 V110 M36 80 L84 102 M84 80 L36 102 M46 86 Q60 80 74 86 Q78 94 74 100 Q60 108 46 100 Q42 94 46 86Z', 1.1, CREAM);
    if (woman) {
      o += K.p('M60 18 C32 18 30 42 33 56 Q34 68 24 74 Q40 80 48 70 L72 70 Q80 80 96 74 Q86 68 87 56 C90 42 88 18 60 18Z', '#6d5488');
      o += K.p('M45 88 Q45 68 60 66 Q75 68 75 88 Q60 95 45 88Z', C.a) + colL('M51 69 L62 79 M69 69 L58 79', 1.3) + colPair(K.e(46, 80, 5, 4.5, '#ffe3d3'));
      if (f.pat === 'mark') o += K.p('M60 108 C50 102 50 96 55 96 Q59 96 60 99 Q61 96 65 96 C70 96 70 102 60 108Z', C.a, 1.1);
      o += K.e(60, 47, 22, 20.5, '#ffe9da') + K.p('M37 48 C34 14 86 14 83 48 Q72 44 68 32 Q58 44 37 48Z', '#6d5488') + colShine(50, 28, 6);
      o += colFace(60, 52, 10, 5, 'smile');
      return o + colL('M72 29 L90 18 M75 34 L94 29', 2, '#ffe09a') + K.c(90, 18, 3.4, C.a, 1.1) + K.c(94, 29, 2.8, C.a, 1.1);
    }
    if (f.pat === 'mark') o += K.p('M60 110 C48 103 48 96 54 96 Q59 96 60 100 Q61 96 66 96 C72 96 72 103 60 110Z', C.a, 1.1);
    o += K.e(60, 63, 26, 23, C.b) + colShine(47, 49, 6.5) + colPair(colO(50, 47, 2.4, 2.8, INK) + colO(44, 53, 1.6, 1.8, INK));
    return o + colFace(60, 66, 12, 6, 'fang');
  }

  /* spirits and objects that come alive */
  function spirit(K, f) {
    var o = '', k = f.kind || 'orb', i, a;
    function ears(y, c) { return wngP(K, 'M30 ' + y + ' C8 ' + (y - 24) + ' 2 ' + (y - 2) + ' 14 ' + (y + 2) + ' Q10 ' + (y + 14) + ' 32 ' + (y + 12) + ' Z M90 ' + y + ' C112 ' + (y - 24) + ' 118 ' + (y - 2) + ' 106 ' + (y + 2) + ' Q110 ' + (y + 14) + ' 88 ' + (y + 12) + ' Z', c); }
    switch (k) {
      case 'wisp':
        o += wngGlow(60, 70, 48, K.eye) + wngBlaze(22, 66, 0.8, K.acc) + wngBlaze(100, 54, 0.65, K.acc);
        o += wngP(K, 'M60 108 C34 108 24 90 30 72 C34 60 46 56 48 44 Q52 30 68 22 Q62 38 74 46 C88 56 96 68 92 84 C88 100 76 108 60 108 Z');
        o += wngFill('M60 103 C42 103 36 90 41 78 Q46 68 56 62 Q58 54 63 50 Q62 60 72 66 C82 74 86 84 80 94 Q74 103 60 103 Z', CREAM, 0.6) + wngShine(42, 68, 6);
        return o + wngFace(60, 80, 13, 6, 'open') + wngSpark(30, 36, 3.5) + wngSpark(96, 98, 3);
      case 'sheet':
        o += wngGlow(60, 64, 48, K.eye);
        o += wngP(K, 'M28 104 Q30 78 30 58 Q14 62 15 74 Q8 58 31 46 C34 14 86 14 89 46 Q112 58 105 74 Q106 62 90 58 Q90 78 92 104 Q84 112 76 104 Q68 112 60 104 Q52 112 44 104 Q36 112 28 104 Z', CREAM);
        return o + wngShine(43, 34, 7) + wngFace(60, 58, 14, 6, 'o') + wngSpark(20, 28, 4) + wngSpark(102, 94, 3);
      case 'egg':
        o += wngGlow(60, 58, 48, '#fff');
        o += wngP(K, 'M46 78 Q32 92 30 110 Q45 104 60 110 Q75 104 90 110 Q88 92 74 78 Z', K.F) + wngFill('M50 86 L60 98 L70 86 Z', CREAM);
        if (f.skin) o += birdWing(K, 82, 60, 1, false) + birdWing(K, 38, 60, 1, true);
        else o += wngP(K, 'M22 80 Q30 66 28 46 C28 6 92 6 92 46 Q90 66 98 80 Q84 86 76 74 L44 74 Q36 86 22 80 Z', '#6d5266');
        o += wngE(K, 60, 53, 28, 33, f.skin || CREAM);
        if (!f.skin) o += wngP(K, 'M32 48 C30 12 90 12 88 48 Q76 44 70 30 Q58 46 32 48 Z', '#6d5266');
        return o + wngShine(46, 36, 6) + kBlush(43, 66, 6) + kBlush(77, 66, 6) + wngSpark(18, 30, 3.5) + wngSpark(102, 38, 3);
      case 'wall':
        o += wngE(K, 40, 107, 9, 6, K.F2) + wngE(K, 80, 107, 9, 6, K.F2);
        o += wngTube('M24 70 Q12 74 15 84 M96 70 Q108 74 105 84', 5, K.acc);
        o += wngP(K, 'M22 40 Q22 24 40 24 H80 Q98 24 98 40 V92 Q98 106 82 106 H38 Q22 106 22 92 Z');
        o += wngLine('M24 44 H40 M80 38 H96 M24 90 H38 M82 92 H96 M50 26 V36 M70 96 V104', INK, 1.2, 0.4);
        o += wngFill('M26 36 Q27 27 40 27 Q52 26 50 31 Q46 38 41 33 Q38 40 33 35 Q29 40 26 36 Z', '#9ed37a') + '<circle cx="86" cy="28" r="3" fill="' + PINK + '"/>';
        return o + wngFace(60, 62, 17, 6, 'smile');
      case 'shadow':
        o += wngGlow(60, 62, 50, K.acc);
        o += wngP(K, 'M60 24 C88 24 92 52 92 66 Q108 68 106 80 Q98 76 93 80 Q96 96 104 108 Q90 102 82 110 Q72 100 60 110 Q48 100 38 110 Q30 102 16 108 Q24 96 27 80 Q22 76 14 80 Q12 68 28 66 C28 52 32 24 60 24 Z', '#8f7bb8');
        o += wngShine(44, 36, 7) + kEye(45, 62, 6) + kEye(75, 62, 6) + kBlush(36, 75, 6) + kBlush(84, 75, 6) + kMouth(60, 71, 14, 'fang');
        return o + wngSpark(20, 36, 3, K.eye) + wngSpark(100, 40, 4, K.eye);
      case 'umbrella':
        o += wngTube('M60 70 V98', 7, '#ffd9b8') + wngP(K, 'M44 104 Q44 98 52 98 H70 Q76 98 76 104 Z', '#d99a5b') + wngTube('M50 108 v4 M70 108 v4', 3, '#d99a5b');
        o += wngP(K, 'M16 74 C16 40 40 26 60 22 C80 26 104 40 104 74 Q93 64 82 74 Q71 64 60 74 Q49 64 38 74 Q27 64 16 74 Z');
        o += wngLine('M60 24 Q34 40 38 72 M60 24 Q86 40 82 72', INK, 1, 0.4) + wngE(K, 60, 20, 4, 4, K.acc) + wngShine(36, 42, 7);
        o += kEye(60, 46, 10) + kBlush(36, 58, 6) + kBlush(84, 58, 6) + kMouth(60, 61, 15, 'open');
        return o + wngP(K, 'M55 65 H66 Q65 76 71 79 Q68 87 60 82 Q55 76 55 65 Z', '#ff8197') + wngSpark(20, 24, 3.5) + wngSpark(100, 100, 3);
      case 'lantern':
        o += wngGlow(60, 64, 48, K.acc) + wngLine('M60 16 V24', INK, 2) + wngP(K, 'M46 22 H74 V32 H46 Z', '#9a6b63') + wngP(K, 'M46 100 H74 V108 H46 Z', '#9a6b63');
        o += wngE(K, 60, 66, 34, 36) + wngLine('M34 44 Q60 36 86 44 M34 90 Q60 100 86 90', INK, 1.1, 0.35) + wngShine(40, 50, 7);
        o += kEye(46, 60, 6) + kHappy(74, 60, 6) + kBlush(36, 73, 6) + kBlush(84, 73, 6) + kMouth(60, 74, 24, 'open');
        return o + wngP(K, 'M54 83 H68 Q68 94 64 98 Q56 100 55 92 Z', '#ff8197') + wngSpark(16, 40, 3.5, '#ffd27a') + wngSpark(104, 84, 3, '#ffd27a');
      case 'wheel':
        for (i = 0; i < 9; i++) { a = i / 9 * 360; o += '<g transform="rotate(' + a + ' 60 66)">' + wngBlaze(60, 34, 0.75) + '</g>'; }
        o += wngE(K, 60, 66, 36, 36, '#d99a5b') + wngE(K, 60, 66, 29, 29, '#ffdcc0');
        for (i = 0; i < 8; i++) { a = i / 8 * Math.PI * 2; o += '<circle cx="' + h(60 + Math.cos(a) * 32.5) + '" cy="' + h(66 + Math.sin(a) * 32.5) + '" r="1.8" fill="' + CREAM + '"/>'; }
        o += wngP(K, 'M32 60 C32 30 88 30 88 60 Q76 58 70 48 Q56 62 32 60 Z', '#6d5266');
        o += wngLine('M39 60 L49 63 M81 60 L71 63', INK, 2.4);
        return o + wngFace(60, 70, 13, 5, 'fang');
      case 'cloth':
        o += wngGlow(60, 62, 46, '#fff');
        o += wngP(K, 'M28 34 Q46 18 70 24 Q94 26 92 46 Q90 66 76 76 Q62 88 76 96 Q88 100 98 88 Q100 110 76 110 Q46 108 54 84 Q28 84 26 60 Z', CREAM);
        o += wngTube('M28 62 Q14 60 14 72 M90 54 Q106 50 106 38', 5, CREAM) + wngShine(42, 33, 7);
        return o + wngFace(59, 48, 14, 6, 'cat') + wngSpark(22, 96, 3.5) + wngSpark(104, 22, 3);
      case 'ship':
        o += wngGlow(60, 64, 50, K.eye) + wngTube('M60 82 V20 M92 82 V42', 2.4, '#b98a66');
        o += wngP(K, 'M60 18 L76 23 L60 29 Z', K.acc);
        o += wngP(K, 'M27 30 Q56 22 86 30 Q96 52 86 74 L76 68 L66 76 L56 70 L44 76 L36 70 L27 74 Q18 52 27 30 Z', CREAM);
        o += wngFace(56, 46, 14, 6, 'fang');
        o += wngP(K, 'M12 80 Q24 86 36 82 H92 Q104 80 108 72 Q108 108 78 108 H42 Q16 106 12 80 Z');
        for (i = 40; i < 90; i += 20) o += wngE(K, i, 96, 4.5, 4.5, K.eye);
        return o + wngLine('M14 111 q8 -7 16 0 t16 0 t16 0 t16 0 t16 0 t16 0', '#bfe8ff', 3) + wngBlaze(17, 58, 0.5, K.eye);
      case 'tree':
        o += wngGlow(60, 62, 50, K.eye);
        for (i = 0; i < 2; i++) { var tx = i ? 98 : 22; o += wngE(K, tx, 104, 7, 8, CREAM) + wngE(K, tx, 91, 9, 8, CREAM) + wngFill(wngOval(tx - 3, 90, 1.6, 2) + wngOval(tx + 3, 90, 1.6, 2) + wngOval(tx, 95, 1.4, 1.8), INK); }
        o += wngP(K, 'M44 112 Q50 106 49 94 L46 70 H74 L71 94 Q70 106 76 112 Q68 110 60 112 Q52 110 44 112 Z', '#d9a878');
        o += wngP(K, 'M32 74 C12 74 12 48 30 46 C26 26 48 18 58 28 C68 14 94 22 90 44 C110 48 108 74 88 74 Q74 82 60 74 Q46 82 32 74 Z');
        o += wngShine(38, 40, 8) + '<circle cx="84" cy="40" r="3.5" fill="' + PINK + '"/><circle cx="34" cy="62" r="2.5" fill="' + CREAM + '"/>';
        return o + wngFace(60, 54, 14, 6, 'smile');
      case 'cloud':
        o += wngGlow(60, 62, 50, K.eye);
        if (f.zap) o += wngP(K, 'M56 84 L44 102 H55 L49 116 L76 94 H63 L72 84 Z', '#ffe05c');
        else o += wngLine('M20 100 h22 a4 4 0 1 1 -4 4 M54 100 h34 a5 5 0 1 0 -5 -5 M34 112 h24', '#fff', 2.4, 0.85);
        o += wngP(K, 'M32 90 C12 90 10 64 30 62 C26 42 46 32 56 42 C64 24 92 32 90 54 C112 52 114 90 90 90 Z') + wngShine(44, 49, 7) + wngShine(72, 40, 5);
        return o + wngFace(60, 66, 14, 6, f.zap ? 'fang' : 'o') + wngSpark(20, 36, 3.5) + wngSpark(102, 34, 3);
      case 'skull':
        o += wngGlow(60, 60, 48, K.acc) + wngBlaze(20, 106, 0.9, K.acc) + wngBlaze(100, 106, 0.9, K.acc);
        o += wngP(K, 'M26 58 C22 10 98 10 94 58 Q94 74 80 78 Q82 98 60 98 Q38 98 40 78 Q26 74 26 58 Z', CREAM);
        o += wngLine('M62 23 l-4 7 l5 5', INK, 1.2) + wngLine('M52 90 v6 M60 91 v7 M68 90 v6', INK, 1.2, 0.6) + wngShine(42, 34, 7);
        o += kEye(44, 57, 9) + kEye(76, 57, 9) + wngFill('M60 68 q-6 -5 -3 -6 q2 -1 3 2 q1 -3 3 -2 q3 1 -3 6 Z', INK) + kBlush(34, 72, 6) + kBlush(86, 72, 6) + kMouth(60, 78, 13, 'smile');
        for (i = -1; i < 2; i += 2) o += wngE(K, 60 + i * 34, 102, 10, 8, CREAM) + wngLine('M' + (60 + i * 37) + ' 96 v5 M' + (60 + i * 31) + ' 96 v5', INK, 1.1);
        return o;
      case 'bread':
        o += wngGlow(60, 68, 48, K.acc) + wngE(K, 60, 68, 36, 35, f.skin || '#f2bd72');
        o += wngShine(42, 48, 9) + wngLine('M54 40 q10 -5 20 1', '#fff0c8', 3) + '<g fill="#c9853f"><circle cx="33" cy="62" r="1.6"/><circle cx="86" cy="56" r="2"/><circle cx="78" cy="92" r="1.8"/><circle cx="44" cy="94" r="1.4"/></g>';
        return o + wngFace(60, 66, 15, 6, 'open') + wngLine('M8 98 h12 M6 88 h10 M12 108 h14', '#fff', 2, 0.7) + wngSpark(100, 34, 4) + wngSpark(104, 100, 2.5);
      case 'mirror':
        o += wngTube('M60 86 V108', 7, '#ffd45c') + wngE(K, 60, 58, 32, 36, '#ffd45c') + wngE(K, 60, 58, 26, 30);
        return o + wngShine(45, 42, 8) + wngFace(60, 60, 11, 5, 'smile') + wngSpark(96, 24, 4);
      case 'pot':
        o += wngP(K, 'M36 46 C14 66 24 108 44 108 H76 C96 108 106 66 84 46 Z') + wngE(K, 60, 45, 28, 8, K.F2);
        return o + wngShine(38, 66, 6) + wngFace(60, 74, 13, 6, 'smile');
      case 'toad':
        o += wngGlow(60, 68, 50, f.mist ? K.acc : K.eye);
        o += wngE(K, 24, 100, 11, 8, K.F2) + wngE(K, 96, 100, 11, 8, K.F2);
        o += wngE(K, 41, 50, 14, 14) + wngE(K, 79, 50, 14, 14) + wngE(K, 60, 79, 40, 29);
        o += wngFill(wngOval(60, 94, 24, 11), CREAM) + wngE(K, 45, 106, 7, 4.5, K.F2) + wngE(K, 75, 106, 7, 4.5, K.F2);
        o += '<g fill="#fff" opacity=".55"><circle cx="30" cy="80" r="2.8"/><circle cx="91" cy="84" r="2.2"/><circle cx="60" cy="62" r="2.4"/></g>';
        o += kEye(41, 50, 6) + kEye(79, 50, 6) + kBlush(33, 72, 6.5) + kBlush(87, 72, 6.5) + kMouth(60, 72, 30, 'smile');
        if (f.mist) o += wngFill(wngOval(22, 110, 18, 5) + wngOval(98, 110, 18, 5), '#fff', 0.55);
        return o;
      case 'centipede':
        o += wngGlow(60, 68, 50, K.acc);
        [[102, 36, 9], [106, 56, 10], [103, 78, 11], [89, 95, 12], [69, 100, 13], [50, 92, 14]].forEach(function (q, n) {
          o += wngTube('M' + (q[0] - q[2] + 2) + ' ' + (q[1] + 6) + ' l-4 6 M' + (q[0] + q[2] - 2) + ' ' + (q[1] + 6) + ' l4 6', 2.4, K.acc) + wngE(K, q[0], q[1], q[2], q[2], n % 2 ? K.F2 : K.F) + wngShine(q[0] - 3, q[1] - 4, 3);
        });
        o += wngTube('M30 36 Q26 18 16 20 M52 36 Q56 18 66 20', 2.2, K.acc) + wngE(K, 16, 20, 4, 4, K.acc) + wngE(K, 66, 20, 4, 4, K.acc);
        return o + wngE(K, 41, 58, 27, 26) + wngShine(28, 44, 6) + wngFace(41, 58, 12, 5.5, 'fang');
      case 'vortex':
        o += wngGlow(60, 66, 52, K.eye);
        o += wngP(K, 'M14 52 C14 30 106 30 106 52 C106 78 82 80 80 94 Q78 108 60 110 Q52 108 60 104 Q40 100 40 90 C38 78 14 74 14 52 Z');
        o += wngE(K, 60, 48, 40, 10, K.F2) + wngLine('M40 48 q20 8 38 -1 q-8 -6 -22 -3', '#fff', 2.2, 0.8) + wngLine('M27 72 q8 8 22 10 M48 94 q8 5 20 2', '#fff', 2.4, 0.7);
        return o + wngFace(60, 70, 14, 6, 'open') + wngSpark(18, 30, 3.5) + wngSpark(102, 24, 3) + wngLine('M12 90 q-5 -9 4 -14 M108 86 q7 -8 0 -16', '#bfe8ff', 2.4);
      default:
        o += wngGlow(60, 66, 50, K.eye) + ears(52, K.acc);
        o += wngE(K, 40, 101, 8, 6, K.F2) + wngE(K, 80, 101, 8, 6, K.F2) + wngE(K, 60, 68, 34, 33) + wngShine(42, 50, 8);
        o += wngBlaze(60, 37, 0.65, K.eye) + wngSpark(22, 98, 3.5) + wngSpark(98, 100, 3);
        return o + wngFace(60, 68, 14, 6, 'open');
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
    fire: ['#ffc9b5', '#ffe3c2', '#f7a58c', '#ee8f7a'], water: ['#b6dcff', '#e2f4ff', '#94c9ee', '#74b3e0'], spirit: ['#d8c8ff', '#f4e6ff', '#bfa6ee', '#a78edd'],
    earth: ['#ffe2a8', '#fff3d4', '#d9c27f', '#c3a861'], storm: ['#bdeee0', '#e6fbf3', '#8fd3bd', '#72bda6']
  };
  /* soft pastel day: round sun, puffy clouds, two round hills, a few sparkles */
  function scene(card) {
    var c = SKY[card.el] || SKY.spirit, id = card.id, rnd = mulberry32(card.no * 7919 + card.reg.charCodeAt(0) * 131 + 13), i;
    var defs = '<linearGradient id="cs' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".72" stop-color="' + c[1] + '"/></linearGradient>';
    var body = '<rect width="120" height="168" fill="url(#cs' + id + ')"/><circle cx="60" cy="62" r="50" fill="#fff" opacity=".35"/><circle cx="60" cy="62" r="38" fill="#fff" opacity=".5"/>';
    function cloud(x, y, k) { return '<g transform="translate(' + h(x) + ' ' + h(y) + ') scale(' + h(k) + ')" fill="#fff" opacity=".9"><circle cx="6" cy="6" r="6"/><circle cx="15" cy="3" r="8"/><circle cx="24" cy="6" r="6"/><rect x="6" y="6" width="18" height="6"/></g>'; }
    body += cloud(2 + rnd() * 8, 26 + rnd() * 14, 0.8) + cloud(86 + rnd() * 8, 40 + rnd() * 16, 0.6);
    for (i = 0; i < 5; i++) {
      var x = 8 + rnd() * 104, y = 8 + rnd() * 70, r = 1.4 + rnd() * 1.8;
      body += '<path d="M' + h(x) + ' ' + h(y - r) + 'Q' + h(x) + ' ' + h(y) + ' ' + h(x + r) + ' ' + h(y) + 'Q' + h(x) + ' ' + h(y) + ' ' + h(x) + ' ' + h(y + r) + 'Q' + h(x) + ' ' + h(y) + ' ' + h(x - r) + ' ' + h(y) + 'Q' + h(x) + ' ' + h(y) + ' ' + h(x) + ' ' + h(y - r) + 'Z" fill="#fff"/>';
    }
    body += '<path d="M0 116Q26 96 58 112T120 108V168H0Z" fill="' + c[2] + '"/><path d="M0 128Q34 112 70 124T120 122V168H0Z" fill="' + c[3] + '"/>';
    return { defs: defs, body: body };
  }

  /* v2.3.0 dress-up, drawn over the scene and under the creature, so the
     sticker style stays the same: a gold halo ring with a dotted outer ring,
     soft light rays for 희귀 and up, the region's own motif printed on the
     front hill, gold four-point sparkles (more for rarer cards), a faint
     vignette, and gold filigree in the four corners. STYLE 'frame' is the
     other look offered to the person: an arched window with a jewel. */
  var STYLE = 'gold';
  var MOTIF = {
    kr: function (x, y) { return 'M' + x + ' ' + y + ' q4 -6 8 0 q4 -6 8 0 M' + (x + 4) + ' ' + (y + 3) + ' q4 3 8 0'; },
    jp: function (x, y) { return 'M' + (x - 8) + ' ' + y + ' a8 8 0 0 1 16 0 M' + (x - 4) + ' ' + y + ' a4 4 0 0 1 8 0'; },
    cn: function (x, y) { return 'M' + x + ' ' + y + ' h6 v-6 h6 v6 h4'; },
    sea: function (x, y) { return 'M' + x + ' ' + y + ' q4 -5 8 0 t8 0'; },
    gr: function (x, y) { return 'M' + x + ' ' + y + ' v-7 h10 v5 h-5 v-2'; },
    nor: function (x, y) { return 'M' + x + ' ' + y + ' q6 -7 12 0 q-6 7 -12 0 Z'; },
    bri: function (x, y) { return 'M' + x + ' ' + y + ' a4 4 0 1 1 4 4 a4 4 0 1 0 -4 4'; },
    sla: function (x, y) { return 'M' + x + ' ' + (y - 5) + ' l5 5 l-5 5 l-5 -5 Z'; },
    mid: function (x, y) { return 'M' + x + ' ' + (y - 5) + ' l2 3.5 h4 l-3.2 2.6 l1.2 4 l-4 -2.4 l-4 2.4 l1.2 -4 l-3.2 -2.6 h4 Z'; },
    ame: function (x, y) { return 'M' + x + ' ' + y + ' v-8 h8 v5 h-4 v-2'; }
  };
  function star4(x, y, r, c, o) {
    return '<path d="M' + h(x) + ' ' + h(y - r) + 'Q' + h(x + r * 0.18) + ' ' + h(y - r * 0.18) + ' ' + h(x + r) + ' ' + h(y) + 'Q' + h(x + r * 0.18) + ' ' + h(y + r * 0.18) + ' ' + h(x) + ' ' + h(y + r) +
      'Q' + h(x - r * 0.18) + ' ' + h(y + r * 0.18) + ' ' + h(x - r) + ' ' + h(y) + 'Q' + h(x - r * 0.18) + ' ' + h(y - r * 0.18) + ' ' + h(x) + ' ' + h(y - r) + 'Z" fill="' + c + '"' + (o ? ' opacity="' + o + '"' : '') + '/>';
  }
  var GILT = '#e9bf57', GILT2 = '#fff0c2';
  function corner() {
    return '<path d="M3 30 V10 Q3 3 10 3 H30" fill="none" stroke="' + GILT + '" stroke-width="1.3" stroke-linecap="round"/>' +
      '<path d="M7 24 V12 Q7 7 12 7 H24" fill="none" stroke="' + GILT2 + '" stroke-width=".6" opacity=".9"/>' +
      '<path d="M10 10 q6 0 6 6 q-4 0 -6 -6 Z" fill="' + GILT + '"/><circle cx="30" cy="3" r="1.3" fill="' + GILT + '"/><circle cx="3" cy="30" r="1.3" fill="' + GILT + '"/>';
  }
  function dressUp(card, c) {
    var id = card.id, tier = card.tier || 0, rnd = mulberry32(card.no * 131 + 7), i, o = '', defs = '';
    defs += '<radialGradient id="cv' + id + '" cx="50%" cy="42%" r="70%"><stop offset=".6" stop-color="' + c[3] + '" stop-opacity="0"/><stop offset="1" stop-color="' + c[3] + '" stop-opacity=".45"/></radialGradient>';
    if (tier >= 2) {
      var n = 16, rays = '';
      for (i = 0; i < n; i += 2) {
        var a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
        rays += 'M60 62 L' + h(60 + Math.cos(a0) * 110) + ' ' + h(62 + Math.sin(a0) * 110) + ' L' + h(60 + Math.cos(a1) * 110) + ' ' + h(62 + Math.sin(a1) * 110) + 'Z ';
      }
      o += '<path d="' + rays + '" fill="#fff" opacity="' + (0.12 + tier * 0.03) + '"/>';
    }
    o += '<circle cx="60" cy="62" r="40" fill="none" stroke="' + GILT + '" stroke-width=".9" opacity=".75"/>' +
      '<circle cx="60" cy="62" r="45" fill="none" stroke="' + GILT + '" stroke-width="1" stroke-dasharray=".1 3.6" stroke-linecap="round" opacity=".9"/>';
    var mf = MOTIF[card.reg] || MOTIF.kr, m = '';
    for (i = 0; i < 6; i++) m += mf(Math.round(6 + i * 20 + (i % 2) * 4), 146 + (i % 2) * 8) + ' ';
    o += '<path d="' + m + '" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>';
    for (i = 0; i < 3 + tier; i++) o += star4(8 + rnd() * 104, 10 + rnd() * 84, 1.6 + rnd() * (1.4 + tier * 0.3), i % 2 ? GILT2 : GILT, 0.95);
    o += '<rect width="120" height="168" fill="url(#cv' + id + ')"/>';
    var g = corner();
    o += g + '<g transform="translate(120 0) scale(-1 1)">' + g + '</g><g transform="translate(0 168) scale(1 -1)">' + g + '</g><g transform="translate(120 168) scale(-1 -1)">' + g + '</g>';
    return { defs: defs, body: o };
  }
  var GEM = ['#cfc8bb', '#dfe8f2', '#ffd36a', '#ff9e5a', '#ffe08a', '#c9b2ff'];
  /* stained glass border: pastel glass panes in gold leading, glossy shine */
  var GLASS = ['#ffd1dc', '#cde8ff', '#fff0b3', '#d9f5e3', '#e6dcff', '#ffe0c2'];
  function glassFrame(card) {
    var id = card.id, tier = card.tier || 0, o = '', w = 9, i;
    var defs = '<linearGradient id="cfm' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8741f"/><stop offset=".3" stop-color="#fff1c0"/><stop offset=".5" stop-color="#d9a63e"/><stop offset=".75" stop-color="#ffe9a6"/><stop offset="1" stop-color="#9a6516"/></linearGradient>';
    var panes = [];
    for (i = 0; i < 6; i++) panes.push([i * 20, 0, 20, w]), panes.push([i * 20, 168 - w, 20, w]);
    for (i = 0; i < 8; i++) panes.push([0, w + i * 18.75, w, 18.75]), panes.push([120 - w, w + i * 18.75, w, 18.75]);
    panes.forEach(function (p, k) {
      o += '<rect x="' + h(p[0]) + '" y="' + h(p[1]) + '" width="' + h(p[2]) + '" height="' + h(p[3]) + '" fill="' + GLASS[(k + tier) % GLASS.length] + '"/>' +
        '<path d="M' + h(p[0] + 1.5) + ' ' + h(p[1] + p[3] - 2) + ' L' + h(p[0] + p[2] * 0.45) + ' ' + h(p[1] + 1.5) + '" stroke="#fff" stroke-width="1.2" opacity=".8" stroke-linecap="round"/>' +
        '<rect x="' + h(p[0]) + '" y="' + h(p[1]) + '" width="' + h(p[2]) + '" height="' + h(p[3]) + '" fill="none" stroke="url(#cfm' + id + ')" stroke-width="1.2"/>';
    });
    o += '<rect x="' + w + '" y="' + w + '" width="' + (120 - 2 * w) + '" height="' + (168 - 2 * w) + '" fill="none" stroke="url(#cfm' + id + ')" stroke-width="2.2"/>' +
      '<rect x=".8" y=".8" width="118.4" height="166.4" fill="none" stroke="url(#cfm' + id + ')" stroke-width="1.6"/>';
    [[w, w], [120 - w, w], [w, 168 - w], [120 - w, 168 - w]].forEach(function (c) { o += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="5" fill="' + GEM[tier] + '" stroke="url(#cfm' + id + ')" stroke-width="1.8"/><circle cx="' + (c[0] - 1.4) + '" cy="' + (c[1] - 1.4) + '" r="1.3" fill="#fff"/>'; });
    [[w, 58, 4], [120 - w, 120, 3.6], [60, 168 - w, 3.4]].forEach(function (g) { o += star4(g[0], g[1], g[2] * 1.7, '#fff', 0.35) + star4(g[0], g[1], g[2], '#fff'); });
    return { defs: defs, body: o };
  }
  /* art deco: stepped gold border, fine double lines, a sunburst fan top and bottom */
  function decoFrame(card) {
    var id = card.id, tier = card.tier || 0, o = '';
    var defs = '<linearGradient id="cfm' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9a6516"/><stop offset=".2" stop-color="#ffeaa8"/><stop offset=".32" stop-color="#fffaf0"/><stop offset=".5" stop-color="#d49a32"/><stop offset=".72" stop-color="#ffe08a"/><stop offset="1" stop-color="#a06a18"/></linearGradient>';
    var G = 'url(#cfm' + id + ')';
    var step = 'M0 0H120V168H0Z M6 18 H14 V10 H22 V6 H98 V10 H106 V18 H114 V150 H106 V158 H98 V162 H22 V158 H14 V150 H6 Z';
    o += '<path d="' + step + '" fill="' + G + '" fill-rule="evenodd"/>' +
      '<path d="M9 20 H17 V13 H24 V9 H96 V13 H103 V20 H111 V148 H103 V155 H96 V159 H24 V155 H17 V148 H9 Z" fill="none" stroke="#fff3c8" stroke-width=".7"/>' +
      '<path d="M12 22 H19 V16 H26 V12 H94 V16 H101 V22 H108 V146 H101 V152 H94 V156 H26 V152 H19 V146 H12 Z" fill="none" stroke="' + G + '" stroke-width=".9"/>';
    function fan(cx, cy, dir) {
      var f = '';
      for (var i = 0; i <= 8; i++) { var a = Math.PI * (i / 8), x = cx + Math.cos(a) * 16, y = cy + dir * Math.sin(a) * 16; f += 'M' + cx + ' ' + cy + ' L' + h(x) + ' ' + h(y) + ' '; }
      return '<path d="' + f + '" stroke="' + G + '" stroke-width="1.1"/><path d="M' + (cx - 16) + ' ' + cy + ' A16 16 0 0 ' + (dir > 0 ? 0 : 1) + ' ' + (cx + 16) + ' ' + cy + '" fill="none" stroke="' + G + '" stroke-width="1.4"/><circle cx="' + cx + '" cy="' + cy + '" r="3.6" fill="' + GEM[tier] + '" stroke="' + G + '" stroke-width="1.4"/>';
    }
    o += fan(60, 6, 1) + fan(60, 162, -1);
    [[6, 60, 4], [114, 110, 3.6], [22, 6, 3], [98, 162, 3.4]].forEach(function (g) { o += star4(g[0], g[1], g[2] * 1.7, '#fff', 0.35) + star4(g[0], g[1], g[2], '#fff'); });
    return { defs: defs, body: o };
  }
  /* shiny gold frame (the person asked for more glitter on A): a metallic
     border round the whole picture, light glints, and from level 2 a jewel
     in each corner; level 3 adds a bead row and a crest at the top. */
  function goldFrame(card, level) {
    var id = card.id, tier = card.tier || 0, gem = GEM[tier], o = '';
    var defs = '<linearGradient id="cfm' + id + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#9a6516"/><stop offset=".18" stop-color="#ffe9a6"/><stop offset=".3" stop-color="#fffaf0"/><stop offset=".42" stop-color="#e2ab3c"/>' +
      '<stop offset=".62" stop-color="#8f5d12"/><stop offset=".78" stop-color="#ffe08a"/><stop offset=".86" stop-color="#fff6dc"/><stop offset="1" stop-color="#b37a20"/></linearGradient>';
    var w = level >= 3 ? 7 : 5;
    o += '<path d="M0 0H120V168H0Z M' + w + ' ' + w + 'V' + (168 - w) + 'H' + (120 - w) + 'V' + w + 'Z" fill="url(#cfm' + id + ')" fill-rule="evenodd"/>' +
      '<rect x="' + (w + 0.8) + '" y="' + (w + 0.8) + '" width="' + (120 - 2 * w - 1.6) + '" height="' + (168 - 2 * w - 1.6) + '" rx="2" fill="none" stroke="#fff3c8" stroke-width=".8"/>' +
      '<rect x=".6" y=".6" width="118.8" height="166.8" fill="none" stroke="#6e4410" stroke-width="1" opacity=".6"/>';
    if (level >= 3) {
      for (var i = 0; i < 13; i++) { var x = 8 + i * 8.7; o += '<circle cx="' + h(x) + '" cy="3.5" r="1.1" fill="#fff6d8"/><circle cx="' + h(x) + '" cy="164.5" r="1.1" fill="#fff6d8"/>'; }
      for (var j = 0; j < 18; j++) { var y = 9 + j * 8.8; o += '<circle cx="3.5" cy="' + h(y) + '" r="1.1" fill="#fff6d8"/><circle cx="116.5" cy="' + h(y) + '" r="1.1" fill="#fff6d8"/>'; }
      o += '<path d="M44 0 Q60 16 76 0 Z" fill="url(#cfm' + id + ')" stroke="#6e4410" stroke-width=".6"/><circle cx="60" cy="6.5" r="4" fill="' + gem + '" stroke="#fff3c8" stroke-width="1"/><circle cx="58.8" cy="5.3" r="1.2" fill="#fff"/>';
    }
    var cg = '<path d="M' + w + ' ' + (w + 20) + ' V' + (w + 4) + ' Q' + w + ' ' + w + ' ' + (w + 4) + ' ' + w + ' H' + (w + 20) + '" fill="none" stroke="#fff3c8" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M' + (w + 3) + ' ' + (w + 3) + ' q8 0 8 8 q-6 0 -8 -8 Z" fill="url(#cfm' + id + ')" stroke="#7a4c10" stroke-width=".4"/>';
    if (level >= 2) cg += '<circle cx="' + (w + 2.5) + '" cy="' + (w + 2.5) + '" r="3.6" fill="' + gem + '" stroke="url(#cfm' + id + ')" stroke-width="1.6"/><circle cx="' + (w + 1.6) + '" cy="' + (w + 1.6) + '" r="1.1" fill="#fff"/>';
    o += cg + '<g transform="translate(120 0) scale(-1 1)">' + cg + '</g><g transform="translate(0 168) scale(1 -1)">' + cg + '</g><g transform="translate(120 168) scale(-1 -1)">' + cg + '</g>';
    /* glints: bright four-point stars sitting on the frame */
    var gl = level >= 2 ? [[w, 40, 4.6], [120 - w, 112, 4], [36, w, 3.6], [96, 168 - w, 4.2], [120 - w, 26, 3]] : [[w, 44, 3.6], [120 - w, 118, 3.4], [92, 168 - w, 3]];
    gl.forEach(function (g) { o += star4(g[0], g[1], g[2] * 1.7, '#fff', 0.35) + star4(g[0], g[1], g[2], '#fff'); });
    if (level >= 2) o += '<path d="M0 46 L46 0 L54 0 L0 54 Z" fill="#fff" opacity=".18"/><path d="M66 168 L120 114 L120 120 L72 168 Z" fill="#fff" opacity=".14"/>';
    return { defs: defs, body: o };
  }
  function archFrame(card, c) {
    var id = card.id, tier = card.tier || 0, arch = 'M12 150 V64 A48 48 0 0 1 108 64 V150 Z';
    var defs = '<clipPath id="cx' + id + '"><path d="M0 0H120V168H0Z ' + arch + '" clip-rule="evenodd"/></clipPath>' +
      '<linearGradient id="cj' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2140"/><stop offset="1" stop-color="#3b2a4e"/></linearGradient>';
    var lat = '';
    for (var i = -168; i < 168; i += 10) lat += 'M' + i + ' 0 L' + (i + 168) + ' 168 M' + (i + 168) + ' 0 L' + i + ' 168 ';
    var o = '<g clip-path="url(#cx' + id + ')"><rect width="120" height="168" fill="url(#cj' + id + ')"/><path d="' + lat + '" stroke="' + GILT + '" stroke-width=".4" opacity=".45"/></g>' +
      '<path d="' + arch + '" fill="none" stroke="' + GILT + '" stroke-width="2.4"/><path d="M15 150 V64 A45 45 0 0 1 105 64 V150" fill="none" stroke="' + GILT2 + '" stroke-width=".7"/>' +
      '<circle cx="60" cy="16" r="5" fill="' + GEM[tier] + '" stroke="' + GILT + '" stroke-width="1.4"/><circle cx="58.4" cy="14.4" r="1.4" fill="#fff" opacity=".8"/>';
    return { defs: defs, body: o };
  }

  /* 구미호 — drawn by hand on a 300×420 sheet (the 신화 card of 한국) */
  function gumiho(id) {
    var K = new Ctx({ id: id, c: ['#f7a052', '#f5924a', '#fff8ea', '#bff0ff'] });
    var defs = '<radialGradient id="co' + id + '"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#d8f8ff" stop-opacity=".8"/><stop offset="1" stop-color="#6fc8ff" stop-opacity="0"/></radialGradient>';
    var fox = beast(K, { head: 'canine', tails: '9' }) +
      /* forehead flame mark and the fox bead */
      '<path d="M60 39 q-5 6 0 12 q5 -6 0 -12 Z" fill="#e8546a"/><circle cx="52" cy="43" r="1.6" fill="#e8546a"/><circle cx="68" cy="43" r="1.6" fill="#e8546a"/>' +
      '<circle cx="60" cy="97" r="14" fill="url(#co' + id + ')"/>' + K.c(60, 98, 7.500, '#8fe0ff', 1.6) + '<circle cx="62.500" cy="95.500" r="2.500" fill="#fff"/><circle cx="57" cy="100.500" r="1.200" fill="#fff"/>' +
      K.e(52.500, 104, 4.500, 3.500, K.m, 1.6) + K.e(67.500, 104, 4.500, 3.500, K.m, 1.6);
    return { defs: defs, body: '<g transform="translate(150 350) scale(2.5) translate(-60 -112)">' + fox + '</g>' };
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
    var bg = scene(card), style = arguments[2] || STYLE, c = SKY[card.el] || SKY.spirit, dr = style === 'plain' ? { defs: '', body: '' } : dressUp(card, c);
    var lv = /^gold([123])$/.exec(style);
    var top = style === 'frame' ? archFrame(card, c) : lv ? goldFrame(card, +lv[1]) : style === 'glass' ? glassFrame(card) : style === 'deco' ? decoFrame(card) : { defs: '', body: '' };
    if (style !== 'gold' && style !== 'plain') dr.body = dr.body.replace(/<path d="M3 30[\s\S]*$/, '');   /* the frame replaces the corner filigree */
    return '<svg class="mc-svg" viewBox="0 0 120 168" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs>' + defs + bg.defs + dr.defs + top.defs + '</defs>' + bg.body + dr.body + top.body + fig + '</svg>';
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

  var API = { draw: draw, back: back, feats: feats, ARCH: ARCH, mulberry32: mulberry32, REGION_BG: REGION_BG, setStyle: function (v) { STYLE = v; } };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.MMArt = API;
})(typeof window !== 'undefined' ? window : this);
