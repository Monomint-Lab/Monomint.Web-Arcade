/* MonoMint · NO.16 세계 신화 카드 — card art (v2.7.0)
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
    var floppy = type === 'canine' && (f.ear === 'floppy' || !f.ear && !f.tails && K.pose === 2);
    /* ears, crests and hair behind the head */
    if (f.ear === 'long') o += both('M-9,-8 Q-16,-34 -8,-35 Q-2,-31 -3,-10 Z', m) + both('M-8,-12 Q-12,-30 -7.5,-31 Q-4.5,-28 -5,-12 Z', pink, 1);
    else if (f.ear === 'round') o += both('M-13,-6 C-20,-12 -14,-21 -7,-13 Z', m) + both('M-12,-8 C-16,-12 -13,-17 -9,-12.5 Z', pink, 1);
    else if (f.ear === 'tall') o += both('M-12,-4 L-15,-28 L-2,-11 Z', m) + both('M-11,-8 L-13,-23 L-5,-12 Z', pink, 1);
    else if (f.ear === 'tiny') o += both('M-11,-7 Q-12,-13 -8,-13 Q-6,-11 -5,-10 Z', m);
    else if (f.ear === 'red') o += both('M-13,-3 Q-16,-17 -11,-18 Q-5,-15 -1,-10 Z', '#e8546a');
    else if (type === 'canine' && !floppy) o += both('M-13,-3 Q-16,-17 -11,-18 Q-5,-15 -1,-10 Z', m) + both('M-11.5,-7 Q-13,-14 -10.5,-15 Q-7,-13 -5,-10 Z', pink, 1);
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
    if (f.mask) o += E(-6.3, 0.5, 4.8, 3.8, f.mask === 'white' ? '#fff' : '#5a4a52') + E(6.3, 0.5, 4.8, 3.8, f.mask === 'white' ? '#fff' : '#5a4a52');
    if (f.mark === 'blaze') o += S('M-2,-12 L2,-12 L1.5,3 L-1.5,3 Z', '#fff', 0.95);
    else if (f.mark === 'star') o += S('M0,-11 L1.2,-8 L4,-8 L1.8,-6 L2.6,-3 L0,-5 L-2.6,-3 L-1.8,-6 L-4,-8 L-1.2,-8 Z', '#fff6c8', 1);
    else if (f.mark === 'moon') o += S('M2,-12 A4 4 0 1 0 2,-5 A3 3 0 1 1 2,-12 Z', '#fff3b8', 1);
    else if (f.mark === 'gem') o += E(0, -8.5, 2.2, 2.6, '#7ad8ff', 1);
    else if (f.mark === 'flame') o += S('M0,-12 Q-3,-8 0,-4 Q3,-8 0,-12 Z', '#ff6b7a', 1);
    else if (f.mark === 'bolt') o += S('M1,-12 L-3,-7 L0,-7 L-2,-3 L3,-8 L0,-8 L2,-12 Z', '#ffe05c', 1);
    else if (f.mark === 'scar') o += K.p(R('M4,-10 L9,-3'), 'none', 1.4);
    var shut = K.howl || f.eyes === 'shut' || K.pose === 1 && !fierce && type !== 'human';
    var iris = { red: '#c8324a', gold: '#b8860b', blue: '#3a7ad8', green: '#3a9a5a' }[f.eyes];
    o += kBlush(X(-bx), Y(by), 2.7 * s) + kBlush(X(bx), Y(by), 2.7 * s) + (shut ? kHappy(X(-ex), Y(ey), er * s) : kEye(X(-ex), Y(ey), er * s, iris));
    if (K.howl) o += kMouth(X(0), Y(type === 'canine' ? 7.6 : 8.6), 5 * s, 'o');
    if (fierce) o += K.p(R('M-9,-6 L-4,-4.500 M9,-6 L4,-4.500'), 'none', 1.6);
    return { svg: o, eye: [X(ex), Y(ey)], top: [x, Y(-11)], x: x, y: y, s: s, r: er * s, shut: shut, iris: iris };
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

  /* ---- v2.7.0 beast poses: the same chibi parts on different bodies, so no two beasts share a silhouette ---- */
  function bstAcc(K, f, hx, hy, hs) {
    var o = '';
    String(f.acc || '').split(',').forEach(function (a) {
      var ny = h(hy + 12.5 * hs), r = 10 * hs;
      switch (a) {
        case 'collar': o += '<path d="M' + h(hx - r) + ' ' + ny + ' Q' + hx + ' ' + h(hy + 18 * hs) + ' ' + h(hx + r) + ' ' + ny + '" fill="none" stroke="' + INK + '" stroke-width="' + h(3.4 * hs) + '" stroke-linecap="round"/><path d="M' + h(hx - r) + ' ' + ny + ' Q' + hx + ' ' + h(hy + 18 * hs) + ' ' + h(hx + r) + ' ' + ny + '" fill="none" stroke="#e8546a" stroke-width="' + h(2 * hs) + '" stroke-linecap="round"/>'; break;
        case 'bell': o += K.c(hx, hy + 16 * hs, 2.6 * hs, GLD, 1.2) + '<path d="M' + h(hx - 2.4 * hs) + ' ' + h(hy + 16 * hs) + ' h' + h(4.8 * hs) + '" stroke="' + INK + '" stroke-width=".8"/>'; break;
        case 'scarf': o += K.p('M' + h(hx - r) + ' ' + ny + ' Q' + hx + ' ' + h(hy + 20 * hs) + ' ' + h(hx + r) + ' ' + ny + ' L' + h(hx + r + 1) + ' ' + h(ny + 3) + ' Q' + hx + ' ' + h(hy + 23 * hs) + ' ' + h(hx - r - 1) + ' ' + h(ny + 3) + ' Z', RED, 1.2) + K.p('M' + h(hx + 4) + ' ' + h(ny + 4) + ' l3 10 l4 -1 l-2 -10 Z', RED, 1.1); break;
        case 'garland': for (var i = -2; i <= 2; i++) o += K.c(hx + i * 4.4 * hs, ny + 4 - Math.abs(i) * 1.6, 2.6 * hs, i % 2 ? '#ffc2dc' : '#fff6c8', 1); break;
        case 'crown': o += K.p('M' + h(hx - 7 * hs) + ' ' + h(hy - 11 * hs) + ' l-1 -8 l5 4 l3 -7 l3 7 l5 -4 l-1 8 Z', GLD, 1.2); break;
        case 'leaf': o += K.p('M' + hx + ' ' + h(hy - 11 * hs) + ' q-6 -6 0 -14 q6 8 0 14 Z', LEAF, 1.2) + '<path d="M' + hx + ' ' + h(hy - 11 * hs) + ' v-11" stroke="#5a9a4a" stroke-width=".9"/>'; break;
        case 'pearl': o += '<circle cx="' + hx + '" cy="' + h(hy + 9 * hs) + '" r="' + h(5 * hs) + '" fill="#bff0ff" opacity=".45"/>' + K.c(hx, hy + 9 * hs, 3.2 * hs, '#e8faff', 1.2) + '<circle cx="' + h(hx - 1) + '" cy="' + h(hy + 8 * hs) + '" r="1" fill="#fff"/>'; break;
        case 'sun': o += '<g transform="translate(' + h(hx + 4 * hs) + ' ' + h(hy + 18 * hs) + ') scale(.62)">' + PROP.sun() + '</g>'; break;
        case 'moon': o += '<g transform="translate(' + h(hx + 3 * hs) + ' ' + h(hy + 18 * hs) + ') scale(.6)">' + PROP.moon() + '</g>'; break;
        case 'bone': o += '<g transform="translate(' + hx + ' ' + h(hy + 18 * hs) + ') rotate(-60) scale(.55)">' + PROP.bone() + '</g>'; break;
        case 'coin': o += '<g transform="translate(' + hx + ' ' + h(hy + 17 * hs) + ') scale(.55)">' + PROP.coin() + '</g>'; break;
        case 'gem': o += K.p('M' + hx + ' ' + h(hy - 9 * hs) + ' l3 3 l-3 4 l-3 -4 Z', '#7ad8ff', 1); break;
        case 'saddle': o += K.p('M56 80 Q66 74 76 80 L78 90 Q66 94 54 90 Z', '#c8584a', 1.3) + '<path d="M58 90 Q66 93 76 90" stroke="' + GLD + '" stroke-width="1.6" fill="none"/>' + K.p('M62 90 v10 M70 90 v10', 'none', 1); break;
        case 'bridle': o += '<path d="M' + h(hx - 9 * hs) + ' ' + h(hy + 2 * hs) + ' Q' + hx + ' ' + h(hy + 8 * hs) + ' ' + h(hx + 9 * hs) + ' ' + h(hy + 2 * hs) + '" fill="none" stroke="#c8584a" stroke-width="1.8"/>' + K.c(hx - 9 * hs, hy + 2 * hs, 1.6, GLD, 0.8) + K.c(hx + 9 * hs, hy + 2 * hs, 1.6, GLD, 0.8); break;
        case 'tassel': o += K.p('M' + h(hx - 2) + ' ' + h(hy + 14 * hs) + ' h4 l2 9 h-8 Z', RED, 1) + K.c(hx, hy + 14 * hs, 2.4, GLD, 1); break;
        case 'blades': o += '<g transform="translate(28 104) rotate(-20)">' + PROP.sickle() + '</g><g transform="translate(92 104) rotate(20) scale(-1 1)">' + PROP.sickle() + '</g>'; break;
        case 'spines': for (var j = 0; j < 6; j++) o += K.p('M' + (46 + j * 6) + ' ' + (77 - Math.sin(j / 5 * Math.PI) * 4) + ' l3 -10 l3 10 Z', '#9ed37a', 1.1); break;
        case 'hand': o += K.e(104, 70, 5.5, 5, '#ffd3ae', 1.4) + K.p('M101 66 v-5 M104 65 v-6 M107 66 v-5', 'none', 2.2); break;
        case 'bolt': o += figFx(K, 'bolt'); break;
        case 'cloud': o += [[22, 108, 12], [40, 112, 14], [80, 112, 14], [98, 108, 12], [60, 114, 16]].map(function (p) { return K.e(p[0], p[1], p[2], p[2] * 0.55, '#fff', 1.2); }).join(''); break;
        case 'waves': o += '<path d="M6 108 q8 -7 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke="#8ec8f0" stroke-width="3" stroke-linecap="round"/><path d="M14 116 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke="#bfe6ff" stroke-width="2.4" stroke-linecap="round"/>'; break;
        case 'flowers': o += [[22, 110], [100, 108], [30, 100]].map(function (p) { return '<g transform="translate(' + p[0] + ' ' + (p[1] + 14) + ') scale(.55)">' + PROP.flower() + '</g>'; }).join(''); break;
        case 'fire': o += figFx(K, 'fire'); break;
        case 'snow': o += figFx(K, 'snow'); break;
        case 'stars': o += figFx(K, 'stars'); break;
        case 'smoke': o += figFx(K, 'smoke'); break;
        case 'zzz': o += figFx(K, 'zzz'); break;
        case 'notes': o += figFx(K, 'notes'); break;
        case 'leaves': o += figFx(K, 'leaves'); break;
        case 'mist': o += figFx(K, 'mist'); break;
        case 'hearts': o += figFx(K, 'hearts'); break;
        case 'moonfx': o += figFx(K, 'moon'); break;
        case 'sunfx': o += figFx(K, 'sun'); break;
        case 'wind': o += figFx(K, 'wind'); break;
        case 'bubbles': o += figFx(K, 'bubbles'); break;
        case 'drip': o += figFx(K, 'drip'); break;
        case 'coins': o += figFx(K, 'coins'); break;
        case 'blood': o += figFx(K, 'blood'); break;
        case 'howl': o += '<path d="M' + h(hx - 18) + ' ' + h(hy - 24) + ' q-4 -4 0 -8 M' + h(hx - 24) + ' ' + h(hy - 22) + ' q-6 -6 0 -12" fill="none" stroke="' + INK + '" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>'; break;
      }
    });
    return o;
  }

  function beast2(K, f) {
    var o = '', ht = f.head || 'cat', hoof = f.feet === 'hoof', col = K.col || ['#f4c08a', '#c8825a'], pose = f.pose, i;
    K.f = f; K.pose = 0; K.m = bstTone(col[0]); K.m2 = kTint(col[1], 0.34);
    var m = K.m, m2 = K.m2, dark = kTint(col[1], 0.12);
    function paw(cx, cy, rx, ry, fill) {
      fill = fill || m;
      return K.e(cx, cy, rx, ry, fill, 1.6) + (hoof ? K.p('M' + h(cx - rx) + ' ' + h(cy + 0.5) + ' q' + rx + ' 3 ' + rx * 2 + ' 0 q-1 ' + h(ry - 0.5) + ' ' + -(rx - 1) + ' ' + h(ry - 0.5) + ' q' + -(rx - 1) + ' 0 ' + -(rx - 1) + ' ' + h(0.5 - ry) + ' Z', '#8a5a62', 1.2)
        : K.p('M' + (cx - 2.5) + ' ' + (cy + 1) + ' v3 M' + (cx + 2.5) + ' ' + (cy + 1) + ' v3', 'none', 1));
    }
    function leg(x1, y1, x2, y2, fill, w, bend) {
      var d = bend ? 'M' + x1 + ' ' + y1 + ' Q' + bend[0] + ' ' + bend[1] + ' ' + x2 + ' ' + y2 : 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2;
      return bstTube(d, w || 8, fill || m) + paw(x2, y2 + 1, (w || 8) * 0.68, (w || 8) * 0.5, fill || m);
    }
    function tail(dx, dy, rot) { var t = bstTail(K, f, ht); return '<g transform="translate(' + dx + ' ' + dy + ')' + (rot ? ' rotate(' + rot + ' 74 100)' : '') + '">' + t + '</g>'; }
    function pat(cx, cy, rx) {
      if (f.pat === 'stripe') return bstS('M' + (cx - rx * 0.4) + ' ' + (cy - 12) + ' l3 9 l3 -9 Z M' + (cx + rx * 0.1) + ' ' + (cy - 13) + ' l3 10 l3 -10 Z M' + (cx + rx * 0.55) + ' ' + (cy - 11) + ' l3 8 l3 -8 Z', m2, 1);
      if (f.pat === 'spot') return [[-0.5, -6, 3], [0.1, -8, 2.4], [0.6, -4, 3.2], [-0.1, 2, 2], [0.4, 3, 2.2]].map(function (p) { return '<circle cx="' + h(cx + p[0] * rx) + '" cy="' + (cy + p[1]) + '" r="' + p[2] + '" fill="' + m2 + '"/>'; }).join('');
      if (f.pat === 'scale') return K.p('M' + (cx - 14) + ' ' + (cy - 6) + ' q3 4 6 0 q3 4 6 0 q3 4 6 0 q3 4 6 0 M' + (cx - 11) + ' ' + (cy + 1) + ' q3 4 6 0 q3 4 6 0 q3 4 6 0', 'none', 1.1);
      if (f.pat === 'cloud') return K.p('M' + (cx - 10) + ' ' + cy + ' q-1 -6 5 -5 q5 0 3 5 q-3 3 -4 0 M' + (cx + 8) + ' ' + (cy - 2) + ' q1 -6 -5 -5 q-5 0 -3 5 q3 3 4 0', 'none', 1.1);
      if (f.pat === 'dapple') return [[-0.5, -4], [0, -8], [0.5, -3], [0.2, 2]].map(function (p) { return '<circle cx="' + h(cx + p[0] * rx) + '" cy="' + (cy + p[1]) + '" r="2.8" fill="#fff" opacity=".55"/>'; }).join('');
      return '';
    }
    var hx = 40, hy = 66, hs = 1.72, body = '', back = '', front = '', tilt = 0, wrap = '';
    var horiz = 'M40 90 C38 76 56 73 67 75 C82 73 95 78 93 90 C93 103 79 105 67 104 C52 105 40 103 40 90 Z';
    switch (pose) {
      case 'stand': case 'walk':
        back += tail(16, -12) + leg(52, 96, 52, 109, dark) + leg(86, 96, 86, 109, dark);
        body += K.p(horiz, m, 1.6) + K.e(64, 97, 17, 5, CREAM, 0.1) + pat(70, 88, 20);
        front += leg(78, 97, 78, 111) + (pose === 'walk' ? leg(44, 96, 34, 98, m, 8, [36, 106]) : leg(44, 97, 44, 111));
        break;
      case 'run':
        back += tail(20, -18, -24) + leg(52, 96, 34, 104, dark, 7.5, [42, 106]) + leg(84, 96, 104, 102, dark, 7.5, [96, 106]);
        body += K.p(horiz, m, 1.6) + K.e(64, 97, 17, 5, CREAM, 0.1) + pat(70, 88, 20);
        front += leg(46, 96, 26, 96, m, 8, [32, 106]) + leg(80, 97, 102, 110, m, 8, [92, 98]);
        front += '<path d="M104 70 h12 M102 78 h14 M106 86 h10" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>';
        hx = 36; hy = 64;
        break;
      case 'fly':
        back += tail(18, -26, -18) + leg(56, 86, 50, 94, dark, 7) + leg(86, 86, 94, 92, dark, 7);
        back += K.p('M62 74 C58 46 72 22 104 16 Q98 26 106 32 Q96 34 102 42 Q92 44 96 52 Q86 54 88 62 Q78 64 76 76 Z', kTint(K.acc, 0.25), 1.6);
        body += '<g transform="translate(0 -12)">' + K.p(horiz, m, 1.6) + K.e(64, 97, 17, 5, CREAM, 0.1) + pat(70, 88, 20) + '</g>';
        front += leg(48, 88, 40, 96, m, 7.5) + leg(80, 88, 84, 98, m, 7.5);
        front += K.p('M58 76 C40 50 44 28 72 14 Q70 26 78 30 Q68 34 74 42 Q64 44 68 52 Q60 56 64 64 Q58 68 64 76 Z', kTint(K.acc, 0.45), 1.6) + K.p('M60 70 Q58 50 70 30 M64 72 Q66 56 74 42', 'none', 1);
        front += '<ellipse cx="66" cy="116" rx="26" ry="3.6" fill="#000" opacity=".16"/>';
        hy = 54; hx = 40;
        break;
      case 'lie':
        back += tail(22, 6, 0);
        body += K.p('M34 100 C33 87 62 85 77 88 C95 88 101 98 99 106 C97 114 42 114 34 107 Z', m, 1.6) + K.e(66, 108, 20, 3.6, CREAM, 0.1) + pat(76, 100, 18);
        front += paw(86, 110, 8, 4.6) + paw(28, 108, 8, 5) + paw(42, 111, 8, 4.6);
        hx = 40; hy = 82; hs = 1.66;
        break;
      case 'leap':
        back += tail(16, -12, 10) + leg(52, 96, 34, 88, dark, 7.5, [40, 98]) + leg(86, 96, 104, 108, dark, 7.5);
        body += K.p(horiz, m, 1.6) + K.e(64, 97, 17, 5, CREAM, 0.1) + pat(70, 88, 20);
        front += leg(46, 94, 26, 84, m, 8) + leg(80, 97, 100, 112, m, 8, [92, 102]);
        tilt = -14;
        break;
      case 'rear':
        back += tail(6, 0);
        body += K.p('M43 100 C38 72 82 72 77 100 C81 116 39 116 43 100 Z', m, 1.6) + K.e(60, 98, 11, 12, CREAM, 0.1) + pat(60, 94, 14);
        front += paw(46, 110, 8.5, 5) + paw(74, 110, 8.5, 5) + leg(48, 84, 34, 70, m, 7.5, [38, 82]) + leg(72, 84, 86, 70, m, 7.5, [82, 82]);
        hx = 60; hy = 56; hs = 1.82;
        break;
      case 'curl':
        body += K.p('M30 100 C28 84 92 82 94 98 C96 114 30 114 30 100 Z', m, 1.6) + pat(70, 96, 20);
        front += bstTube('M92 102 Q100 116 66 115 Q40 115 32 108', 9, m2) + K.e(32, 107, 6, 5, CREAM, 1.2);
        hx = 46; hy = 90; hs = 1.6; K.pose = 1;
        break;
      case 'perch':
        /* standing on a rock, front paws up on it, chest out */
        back += tail(10, -4);
        body += K.p('M14 116 Q16 98 32 96 Q50 90 66 98 Q86 92 102 100 Q112 106 108 116 Z', '#c8bcae', 1.6) + K.p('M28 104 q6 -4 12 0 M74 102 q6 -3 10 1', 'none', 1);
        body += K.p('M46 98 C40 70 82 70 78 98 C80 108 44 108 46 98 Z', m, 1.6) + K.e(62, 94, 10, 10, CREAM, 0.1) + pat(62, 90, 12);
        front += paw(50, 99, 7.5, 4.6) + paw(70, 99, 7.5, 4.6);
        hx = 60; hy = 58; hs = 1.8;
        break;
    }
    /* every card gets its own build: longer, taller, chubbier or slimmer, from its id */
    var seed = 0; for (i = 0; i < K.id.length; i++) seed = seed * 31 + K.id.charCodeAt(i) | 0;
    var vr = mulberry32(seed), sx = f.build === 'chubby' ? 1.14 : f.build === 'long' ? 1.18 : 0.88 + vr() * 0.24, sy = f.build === 'chubby' ? 0.94 : 0.9 + vr() * 0.2;
    var hsm = 0.9 + vr() * 0.2;
    if (pose === 'rear' || pose === 'perch') { var t0 = sx; sx = sy; sy = t0; }
    function grow(svg) { return '<g transform="translate(64 112) scale(' + h(sx * 100) / 100 + ' ' + h(sy * 100) / 100 + ') translate(-64 -112)">' + svg + '</g>'; }
    hx = h(64 + (hx - 64) * sx); hy = h(112 + (hy - 112) * sy); hs = h(hs * hsm * 100) / 100;
    if (f.neck === 'long') { o += grow(back); back = ''; o += bstTube('M46 86 C40 70 52 52 44 36', 10, m); hx = 44; hy = 30; hs = 1.5; }
    var wingSvg = '';
    if (f.wing && pose !== 'fly') {
      var wg = 'M60,82 C56,58 70,40 96,34 Q92,42 98,46 Q90,50 94,56 Q86,58 88,64 Q80,66 78,78 Z';
      wingSvg = K.p(bstR(wg, 0, 0, 1), kTint(K.acc, 0.45), 1.6) + K.p('M66 74 Q72 58 88 46 M72 76 Q78 66 88 60', 'none', 1.1);
    }
    o += grow(back + body + (f.legs === '8' ? leg(58, 100, 58, 111, dark, 6) + leg(70, 100, 70, 111, dark, 6) : '') + wingSvg + front);
    front = '';

    if (f.acc && /blades|spines|hand/.test(f.acc)) o += bstAcc(K, { acc: f.acc.split(',').filter(function (a) { return /blades|spines|hand/.test(a); }).join(',') }, hx, hy, hs);
    if (f.chains) for (i = 0; i < 9; i++) { var cx = 44 + i * 5, cy = h(88 + Math.sin(i / 8 * Math.PI) * 10); o += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="3.6" ry="2.6" fill="none" stroke="' + INK + '" stroke-width="2.6"/><ellipse cx="' + cx + '" cy="' + cy + '" rx="3.6" ry="2.6" fill="none" stroke="#e6eaf2" stroke-width="1"/>'; }

    /* the head (or heads) */
    var heads = f.headless ? 0 : +(f.heads || 1), spots = heads === 3 ? [[hx - 16, hy + 6, hs * 0.72], [hx + 18, hy + 4, hs * 0.72], [hx, hy - 8, hs * 0.82]] : heads === 2 ? [[hx - 10, hy + 2, hs * 0.8], [hx + 14, hy - 4, hs * 0.8]] : [[hx, hy, hs]];
    if (f.headless) o += K.e(hx, hy + 14, 10, 4, m2, 1.6) + K.flame(hx, hy + 14, 2.2, '#ff9a4a') + K.flame(hx, hy + 13, 1.4, '#ffe28a');
    for (i = 0; i < heads; i++) {
      var X0 = spots[i][0], Y0 = spots[i][1], S0 = spots[i][2], g = '', mane = f.mane;
      if (heads > 1) o += bstTube('M' + h(hx + 6) + ' ' + h(hy + 18) + ' L' + X0 + ' ' + Y0, 10, m);
      if (ht === 'horse') g += K.p(bstR('M-4,-13 C8,-20 20,-10 17,-1 Q23,2 17,7 Q22,12 14,17 Q14,12 8,12 Z', X0, Y0, S0), m2, 1.6) + (mane === 'big' || mane ? K.p(bstR(bstM('M-4,-13 C8,-20 20,-10 17,-1 Q23,2 17,7 Q22,12 14,17 Q14,12 8,12 Z'), X0, Y0, S0), m2, 1.6) : '');
      else if (mane) {
        var R = (mane === 'big' ? 18 : 16.5) * S0, d = 'M' + X0 + ' ' + h(Y0 - R), j;
        for (j = 1; j <= 12; j++) { var a = j / 12 * Math.PI * 2, b = a - Math.PI / 12; d += ' Q' + h(X0 + Math.sin(b) * R * 1.2) + ' ' + h(Y0 - Math.cos(b) * R * 1.16) + ' ' + h(X0 + Math.sin(a) * R) + ' ' + h(Y0 - Math.cos(a) * R); }
        g += K.p(d + ' Z', m2, 1.6);
      }
      var H = head(K, ht, X0, Y0, S0);
      if (f.horn && f.horn !== '1') g += bstHorns(K, f.horn, X0, Y0, S0);
      g += H.svg + (H.shut ? kHappy(H.eye[0], H.eye[1], H.r) : kEye(H.eye[0], H.eye[1], H.r, H.iris));
      if (f.horn === '1') g += bstHorns(K, f.horn, X0, Y0, S0);
      if (ht === 'horse') g += K.p(bstR('M-6,-10 Q-3,-17 5,-13 Q9,-10 6,-6 Q5,-9 2,-9 Q2,-6 -1,-5 Q-1,-9 -6,-10 Z', X0, Y0, S0), m2, 1.6);
      if (f.beard) g += K.p(bstR('M-8,10 Q-9,15 -5,15 Q-4,19 0,17 Q4,19 5,15 Q9,15 8,10 Q0,14 -8,10 Z', X0, Y0, S0), CREAM, 1.6);
      if (f.acc) g += bstAcc(K, { acc: f.acc.split(',').filter(function (a) { return !/blades|spines|hand/.test(a); }).join(',') }, X0, Y0, S0);
      o += g;
    }
    if (f.flame) o += K.flame(24, 112, 0.9, '#ff9a4a') + K.flame(96, 112, 0.9, '#ff9a4a') + K.flame(24, 111, 0.5, '#ffe28a') + K.flame(96, 111, 0.5, '#ffe28a');
    if (tilt) o = '<g transform="rotate(' + tilt + ' 64 96) translate(0 -6)">' + o + '</g>';
    if (f.size === 'big') o = '<g transform="translate(60 112) scale(1.06) translate(-60 -112)">' + o + '</g>';
    else if (f.size === 'small') o = '<g transform="translate(60 112) scale(.86) translate(-60 -112)">' + o + '</g>';
    if (f.glow) o = '<circle cx="60" cy="72" r="50" fill="' + K.eye + '" opacity=".14"/><circle cx="60" cy="72" r="39" fill="' + K.eye + '" opacity=".16"/>' + o +
      bstS('M18 34 q1 5 6 6 q-5 1 -6 6 q-1 -5 -6 -6 q5 -1 6 -6 Z M101 40 q1 3 4 4 q-3 1 -4 4 q-1 -3 -4 -4 q3 -1 4 -4 Z', '#fff', 0.9);
    return o;
  }

  /* four-legged beast, chibi: big head facing front on a small sitting bean body, feet at y≈112 */
  function beast(K, f) {
    if (f.pose && f.pose !== 'sit' && f.pose !== 'howl') return beast2(K, f);
    var o = '', ht = f.head || 'cat', hoof = f.feet === 'hoof', col = K.col || ['#f4c08a', '#c8825a'], i;
    var pose = 0;
    K.howl = f.pose === 'howl';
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
    var seed = 0; for (i = 0; i < K.id.length; i++) seed = seed * 31 + K.id.charCodeAt(i) | 0;
    var vr = mulberry32(seed), sx = 0.86 + vr() * 0.28, sy = 0.9 + vr() * 0.2, hsm = 0.92 + vr() * 0.16;
    if (f.build === 'chubby') { sx = 1.16; sy = 0.92; }
    o = '<g transform="translate(60 112) scale(' + h(sx * 100) / 100 + ' ' + h(sy * 100) / 100 + ') translate(-60 -112)">' + o + '</g>';
    var heads = f.headless ? 0 : +(f.heads || 1);
    var spots = heads === 3 ? [[35, 70, 1.3], [85, 70, 1.3], [60, 50, 1.55]] : heads === 2 ? [[41, 61, 1.5], [79, 57, 1.5]] : [[60, 59, f.size === 'big' ? 2.05 : 1.9]];
    for (i = 0; i < heads; i++) {
      var hx = h(60 + (spots[i][0] - 60) * sx), hy = h(112 + (spots[i][1] - 112) * sy), hs = h(spots[i][2] * hsm * 100) / 100, g = '', mane = f.mane;
      if (heads > 1) o += bstTube('M' + h(60 + (hx - 60) * 0.3) + ' 88 L' + hx + ' ' + hy, 11, K.m);
      if (ht === 'horse') g += K.p(bstR('M-4,-13 C8,-20 20,-10 17,-1 Q23,2 17,7 Q22,12 14,17 Q14,12 8,12 Z', hx, hy, hs), K.m2, 1.6) + (mane === 'big' ? K.p(bstR(bstM('M-4,-13 C8,-20 20,-10 17,-1 Q23,2 17,7 Q22,12 14,17 Q14,12 8,12 Z'), hx, hy, hs), K.m2, 1.6) : '');
      else if (mane) {
        var R = (mane === 'big' ? 18 : 16.500) * hs, d = 'M' + hx + ' ' + h(hy - R), j;
        for (j = 1; j <= 12; j++) { var a = j / 12 * Math.PI * 2, b = a - Math.PI / 12; d += ' Q' + h(hx + Math.sin(b) * R * 1.2) + ' ' + h(hy - Math.cos(b) * R * 1.16) + ' ' + h(hx + Math.sin(a) * R) + ' ' + h(hy - Math.cos(a) * R); }
        g += K.p(d + ' Z', K.m2, 1.6);
      }
      var H = head(K, ht, hx, hy, hs);
      if (f.horn && f.horn !== '1') g += bstHorns(K, f.horn, hx, hy, hs);
      g += H.svg + (H.shut ? kHappy(H.eye[0], H.eye[1], H.r) : kEye(H.eye[0], H.eye[1], H.r, H.iris));
      if (f.horn === '1') g += bstHorns(K, f.horn, hx, hy, hs);
      if (ht === 'horse') g += K.p(bstR('M-6,-10 Q-3,-17 5,-13 Q9,-10 6,-6 Q5,-9 2,-9 Q2,-6 -1,-5 Q-1,-9 -6,-10 Z', hx, hy, hs), K.m2, 1.6);
      if (f.beard) g += K.p(bstR('M-8,10 Q-9,15 -5,15 Q-4,19 0,17 Q4,19 5,15 Q9,15 8,10 Q0,14 -8,10 Z', hx, hy, hs), CREAM, 1.6);
      if (f.acc) g += bstAcc(K, f, hx, hy, hs);
      var tilt = heads > 1 ? 0 : K.howl ? -22 : pose === 1 ? 4 : pose === 2 ? -4 : 0;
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
    if (f.pose) return bird2(K, f);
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
      g += o.sleep ? kHappy(-12, o.muzzle ? -2 : 2, 4.6).replace(/q(-?[\d.]+) (-?[\d.]+)/, function (m, a, b) { return 'q' + a + ' ' + (-b); }) + kHappy(12, o.muzzle ? -2 : 2, 4.6).replace(/q(-?[\d.]+) (-?[\d.]+)/, function (m, a, b) { return 'q' + a + ' ' + (-b); }) + kBlush(-17, 7, 5) + kBlush(17, 7, 5) : colFace(0, o.muzzle ? -3 : 1, 12, 5.5, 'none');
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
    if (f.pose) return dragon2(K, f);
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
    if (f.pose) return wyrm2(K, f);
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
    if (f.pose) return serpent2(K, f);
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
    if (f.pat) ['M' + h(60 - 34 * w) + ' 95 Q60 114 ' + h(60 + 34 * w) + ' 95', 'M' + h(60 - 25 * w) + ' 83 Q60 99 ' + h(60 + 25 * w) + ' 83'].forEach(function (d) {
      var st = f.pat === 'band' ? ['' + C.a, 9, '3 7', 'butt'] : f.pat === 'spot' ? ['' + C.a, 5, '.1 7', 'round'] : f.pat === 'zig' ? [CREAM, 3, '1 4', 'round'] : [kTint(C.a, -0.1), 5, '2.4 4.6', 'butt'];
      o += '<path d="' + d + '" fill="none" stroke="' + st[0] + '" stroke-width="' + st[1] + '" stroke-dasharray="' + st[2] + '" stroke-linecap="' + st[3] + '" opacity=".9"/>';
    });
    if (f.crest === 'feather') o += colL('M40 80 Q60 70 80 80', 6, '#7ccf8a') ;
    var head = { hood: f.hood, mane: f.mane, horn: f.horn, beak: f.beak, fin: fin, tongue: !f.beak && !fin, muzzle: f.dog };
    if (heads === 1) {
      o += colTube('M62 90 Q78 76 61 62', big ? 20 : 17, C.b) + colL('M61 85 Q70 77 62 68', big ? 9 : 7, CREAM);
      o += colHead(K, C, 60, f.hood ? 51 : 50, big ? 29 : 26, head);
    } else {
      head.tongue = false;
      o += colNecks(K, C, heads, 88, head);
    }
    if (f.rock) o = K.p('M2 116 L14 60 L30 70 L44 40 L58 66 L70 50 L86 72 L100 56 L118 116 Z', '#a8a0b0') + colL('M20 90 l8 -6 M88 86 l8 -4', 1.2, '#8a8296') + o;
    if (fin) o += colWaves(103);
    o += colExtra(K, C, f, 24, 92);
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

  /* ---- v2.7.0: things a figure can hold. Each is drawn round its grip at (0,0), upright,
     about 20 units tall, in the same sticker style (plum outline, flat candy fills). ---- */
  var WOOD = '#c98a54', METAL = '#e8eef8', GLD = '#ffd76a', LEAF = '#8fcf7a', RED = '#ff6b7a';
  function petals(n, r, rx, ry, fill, cy) {
    var o = '', i;
    for (i = 0; i < n; i++) o += '<g transform="rotate(' + h(i * 360 / n) + ' 0 ' + cy + ')">' + figE(0, cy - r, rx, ry, fill, 1) + '</g>';
    return o;
  }
  var PROP = {
    comb: function () { return figP('M-9 -1 h18 v-5 q-9 -6 -18 0 Z', METAL) + figS('M-7 -1 v5 M-4 -1 v5 M-1 -1 v5 M2 -1 v5 M5 -1 v5 M8 -1 v4', INK, 1.1) + figO(-3, -5, 3, 1.2, '#fff', 0.8); },
    flower: function () { return figLimb('M0 4 Q-2 -6 0 -12', 1.6, LEAF) + petals(5, 5, 3.4, 4.6, CREAM, -16) + figO(0, -16, 2.4, 2.4, GLD); },
    jug: function () { return figP('M-5 -20 h10 l-1 4 q9 5 7 15 q-3 9 -11 9 q-8 0 -11 -9 q-2 -10 7 -15 Z', '#d98a5a') + figS('M-6 -6 q6 3 12 0', CREAM, 1.6) + figS('M5 -18 q8 -4 8 4', '#7ec8ff', 2.4); },
    mirror: function () { return figLimb('M0 8 V-6', 3, GLD) + figE(0, -14, 9, 10, GLD) + figE(0, -14, 6.4, 7.4, '#cfeaff', 1) + figS('M-3 -17 l4 -3', '#fff', 1.6); },
    bell: function () { return figS('M0 -22 v-3', INK, 1.4) + figP('M-9 -4 Q-9 -22 0 -22 Q9 -22 9 -4 L11 -1 H-11 Z', GLD) + figE(0, 1, 2.4, 2.4, '#c98a54', 1) + figS('M-5 -14 q2 -4 5 -5', '#fff', 1.4, 0.7); },
    drum: function () { return figLimb('M0 6 V-4', 2.4, WOOD) + figE(0, -12, 11, 8, RED) + figE(0, -14, 9, 5, CREAM, 1) + figS('M-9 -9 l4 3 M9 -9 l-4 3', GLD, 1.4); },
    scroll: function () { return figP('M-7 -22 h14 v20 h-14 Z', CREAM) + figE(0, -22, 9, 2.6, WOOD) + figE(0, -2, 9, 2.6, WOOD) + figS('M-4 -17 h8 M-4 -13 h8 M-4 -9 h5', '#b07a5a', 1); },
    gourd: function () { return figE(0, -6, 7.5, 7.5, '#e8c46a') + figE(0, -17, 5, 5, '#e8c46a') + figS('M-3 -11 h6', RED, 2) + figLimb('M0 -22 v-3', 2, WOOD); },
    peach: function () { return figP('M0 -2 C-11 -2 -11 -16 -3 -18 Q0 -14 0 -18 Q11 -16 10 -6 C9 -2 4 -2 0 -2 Z', '#ffb0a8') + figP('M0 -18 Q4 -24 10 -22 Q6 -17 0 -18 Z', LEAF, 1) + figO(-4, -10, 2.6, 2, '#fff', 0.6); },
    lotus: function () { return figE(0, -4, 10, 3, LEAF) + petals(6, 6, 3.2, 6, '#ffc2dc', -10) + figO(0, -10, 2.4, 2.4, GLD); },
    axe: function () { return figLimb('M0 10 V-22', 2.6, WOOD) + figP('M0 -22 Q12 -26 13 -14 Q12 -6 0 -10 Z', METAL); },
    hammer: function () { return figLimb('M0 10 V-16', 2.8, WOOD) + figP('M-10 -24 h20 v9 h-20 Z', '#aab4c4') + figS('M-8 -22 h6', '#fff', 1.4, 0.7); },
    bow: function () { return figS('M-6 -26 Q10 -10 -6 8', WOOD, 3) + figS('M-6 -26 L-6 8', '#fff6e6', 0.9) + figLimb('M-14 -9 L10 -9', 1.4, CREAM) + figP('M10 -12 l5 3 l-5 3 Z', METAL, 0.8); },
    trident: function () { return figLimb('M0 10 V-24', 2.4, GLD) + figS('M-7 -32 V-24 Q0 -20 7 -24 V-32 M0 -36 V-24', GLD, 2.4) + figS('M-7 -32 l-1.5 2 M7 -32 l1.5 2 M0 -36 l-1.6 2.4 M0 -36 l1.6 2.4', INK, 0.8); },
    umbrella: function () { return figLimb('M0 10 V-18', 2.2, WOOD) + figP('M-18 -16 Q0 -32 18 -16 Q12 -19 9 -16 Q4 -19 0 -16 Q-4 -19 -9 -16 Q-12 -19 -18 -16 Z', '#ff9ab0') + figS('M0 -27 L-9 -16 M0 -27 L9 -16', '#fff', 0.9, 0.7); },
    broom: function () { return figLimb('M-2 12 L4 -24', 2.2, WOOD) + figP('M-8 10 L4 10 L6 20 L-12 20 Z', '#ffd584') + figS('M-8 14 l-2 6 M-4 14 l-1 6 M0 14 v6', '#c98a54', 0.9); },
    apple: function () { return figP('M0 -3 C-10 -3 -10 -16 -2 -15 Q0 -14 2 -15 C10 -16 10 -3 0 -3 Z', GLD) + figLimb('M0 -15 v-4', 1.4, WOOD) + figP('M1 -18 Q6 -22 9 -19 Q5 -16 1 -18 Z', LEAF, 0.8) + figO(-4, -11, 2, 1.6, '#fff', 0.7); },
    horn: function () { return figP('M-3 2 Q-12 -10 -2 -24 Q4 -22 5 -18 Q-2 -10 3 0 Z', '#ffe3a0') + figS('M-6 -12 q4 1 6 -1 M-4 -18 q3 1 5 -1', '#c98a54', 1); },
    flute: function () { return figLimb('M-14 -10 L14 -16', 2.6, '#e8c46a') + figS('M-6 -11.6 l.1 0 M0 -12.8 l.1 0 M6 -14 l.1 0', INK, 1.8); },
    panpipe: function () { return [0, 1, 2, 3, 4].map(function (i) { return figP('M' + (-9 + i * 4) + ' -2 v' + (-20 + i * 3) + ' h3.6 v' + (20 - i * 3) + ' Z', '#e8c46a', 1); }).join('') + figS('M-10 -6 h20', RED, 1.6); },
    lute: function () { return figLimb('M6 -6 L16 -26', 2.4, WOOD) + figE(0, 0, 10, 9, '#e8a060') + figE(0, 0, 3, 3, INK, 0.6) + figS('M3 -3 L15 -25', CREAM, 0.6); },
    gayageum: function () { return figP('M-18 -4 L16 -14 L18 -9 L-16 1 Z', '#e8a060') + figS('M-12 -2 L14 -11 M-12 0 L15 -9', '#fff', 0.5); },
    net: function () { return figLimb('M0 10 V-8', 2, WOOD) + figE(0, -16, 10, 9, 'none') + figS('M-8 -20 L8 -12 M-8 -12 L8 -20 M-10 -16 H10 M0 -25 V-7', INK, 0.7, 0.7); },
    basket: function () { return figS('M-9 -10 Q0 -22 9 -10', WOOD, 2) + figP('M-11 -10 h22 l-3 12 h-16 Z', '#e8b46a') + figS('M-10 -5 h20 M-9 -1 h18', WOOD, 0.9) + figO(-4, -12, 3, 2.6, RED) + figO(3, -12, 3, 2.6, '#ffd76a'); },
    key: function () { return figE(0, -18, 5, 5, GLD) + figE(0, -18, 2, 2, CREAM, 0.6) + figLimb('M0 -13 V6', 2, GLD) + figS('M0 2 h4 M0 5 h3', GLD, 2); },
    book: function () { return figP('M-11 -18 h22 v18 h-22 Z', '#9a6bd8') + figP('M-9 -16 h18 v14 h-18 Z', CREAM, 0.8) + figS('M0 -16 v14 M-6 -12 h4 M2 -12 h5 M-6 -8 h4', '#b07a5a', 0.8); },
    mask: function () { return figP('M-11 -20 Q0 -26 11 -20 Q12 -6 0 0 Q-12 -6 -11 -20 Z', '#fff0e0') + figO(-5, -15, 2.4, 1.6, INK) + figO(5, -15, 2.4, 1.6, INK) + figS('M-4 -7 q4 3 8 0', RED, 1.4) + figO(-7, -10, 2, 1.2, PINK, 0.7) + figO(7, -10, 2, 1.2, PINK, 0.7); },
    candle: function () { return figP('M-4 -14 h8 v14 h-8 Z', CREAM) + figE(0, 0, 8, 2.6, GLD) + figP('M0 -24 q-4 4 0 9 q4 -5 0 -9 Z', '#ffb84a', 0.8) + figO(0, -19, 4, 5, '#ffe28a', 0.4); },
    rope: function () { return figS('M-6 4 Q-14 -6 -4 -12 Q8 -18 2 -24 Q-4 -28 4 -30', '#d9b47a', 3) + figS('M-6 4 Q-14 -6 -4 -12 Q8 -18 2 -24', '#b08850', 0.8, 0.7); },
    egg: function () { return figP('M0 -24 C8 -24 10 -10 9 -6 C8 0 -8 0 -9 -6 C-10 -10 -8 -24 0 -24 Z', '#fff8e6') + figS('M-8 -10 l4 3 l4 -4 l4 4 l4 -3', '#f2c48a', 1.1); },
    pearl: function () { return figO(0, -10, 12, 12, '#fff', 0.35) + figE(0, -10, 7.5, 7.5, '#f4f0ff') + figO(-2.5, -13, 2.6, 2, '#fff') + figO(3, -7, 1.4, 1.4, '#d8ccff'); },
    shell: function () { return figP('M0 -2 L-12 -14 Q0 -26 12 -14 Z', '#ffc8b0') + figS('M0 -2 L-6 -20 M0 -2 L0 -22 M0 -2 L6 -20', '#e89a80', 1); },
    conch: function () { return figP('M-10 -4 Q-14 -18 0 -24 Q14 -20 10 -8 Q6 2 -10 -4 Z', '#ffe0cc') + figS('M-8 -8 Q2 -6 8 -12 M-6 -14 Q2 -14 6 -18', '#e8a080', 1.1); },
    wand: function () { return figLimb('M0 8 L4 -16', 2, '#fff6e6') + star(4, -21, 7, GLD); },
    sickle: function () { return figLimb('M0 10 V-6', 2.6, WOOD) + figP('M0 -6 Q-2 -24 14 -24 Q2 -20 3 -6 Z', METAL); },
    bucket: function () { return figS('M-8 -14 Q0 -24 8 -14', INK, 1.2) + figP('M-9 -14 h18 l-2 14 h-14 Z', '#b0c4d8') + figS('M-8 -9 h16', '#8aa0b8', 1.2) + figO(0, -14, 8, 2, '#7ec8ff'); },
    shoe: function () { return figP('M-10 -2 Q-11 -10 -4 -11 L2 -12 Q4 -6 11 -5 Q13 -1 10 0 H-9 Z', '#ffb0c8') + figS('M-9 -1 H10', INK, 1.4) + figS('M-3 -10 l1 4', '#fff', 1.2, 0.8); },
    sieve: function () { return figE(0, -8, 13, 6, '#e8c48a') + figE(0, -9, 10, 3.6, '#f6e2b8', 0.8) + [[-5, -10], [-1, -8], [3, -10], [6, -8], [-3, -11.4], [1, -11]].map(function (p) { return figO(p[0], p[1], 1.5, 1.3, '#b8424a'); }).join(''); },
    bowl: function () { return figP('M-11 -10 Q0 4 11 -10 Z', '#d98a5a') + figP('M-9 -10 Q-8 -18 0 -18 Q8 -18 9 -10 Z', '#fff', 1) + figS('M-4 -20 q2 -3 0 -6 M3 -20 q2 -3 0 -6', '#fff', 1.2, 0.7); },
    pinwheel: function () { return figLimb('M0 10 V-14', 1.6, WOOD) + [0, 90, 180, 270].map(function (a, i) { return '<g transform="rotate(' + a + ' 0 -16)">' + figP('M0 -16 L0 -26 L7 -20 Z', i % 2 ? RED : '#7ec8ff', 1) + '</g>'; }).join('') + figO(0, -16, 1.6, 1.6, GLD); },
    fish: function () { return figP('M-12 -10 Q-2 -20 8 -10 Q-2 0 -12 -10 Z', '#8ec8f0') + figP('M8 -10 L15 -15 L14 -5 Z', '#8ec8f0', 1) + figO(-7, -11, 1.4, 1.4, INK) + figS('M-2 -13 q2 3 0 6', '#fff', 1, 0.7); },
    pot: function () { return figP('M-11 -12 Q-14 2 -6 2 H6 Q14 2 11 -12 Z', '#4a3a3e') + figE(0, -12, 12, 3.4, '#6a5a5e') + [[-6, -15], [-1, -17], [4, -15], [1, -13.5], [7, -14], [-4, -13]].map(function (p) { return figE(p[0], p[1], 2.6, 2.6, GLD, 0.8); }).join(''); },
    pipe: function () { return figS('M-12 -6 Q0 -2 6 -8', '#8a5a3a', 2.6) + figP('M4 -16 h8 v7 q-4 4 -8 0 Z', '#8a5a3a') + figS('M8 -20 q-3 -4 0 -7 q3 -3 0 -6', '#fff', 1.4, 0.7); },
    spindle: function () { return figLimb('M0 10 V-22', 1.6, WOOD) + figE(0, -6, 6, 7, '#f6e2b8') + figS('M-5 -8 L5 -4 M-5 -4 L5 0 M-5 -12 L5 -8', '#d0a878', 0.9) + figE(0, 6, 4, 1.6, WOOD, 0.8); },
    torch: function () { return figLimb('M0 10 V-12', 3, WOOD) + figP('M-5 -12 h10 l-1 4 h-8 Z', '#8a6a5a', 1) + figP('M0 -30 q-8 8 -4 16 h8 q4 -8 -4 -16 Z', '#ff9a4a', 1) + figP('M0 -24 q-3 4 -2 9 h4 q1 -5 -2 -9 Z', '#ffe28a', 0.6); },
    snowflake: function () { return figO(0, -12, 13, 13, '#e6f6ff', 0.5) + figS('M0 -24 V0 M-10 -18 L10 -6 M-10 -6 L10 -18 M-3 -22 L0 -19 L3 -22 M-3 -2 L0 -5 L3 -2', '#ffffff', 2.2) + figS('M0 -24 V0 M-10 -18 L10 -6 M-10 -6 L10 -18', '#9cd4f4', 0.8); },
    sun: function () { var o = '', i; for (i = 0; i < 8; i++) o += '<g transform="rotate(' + i * 45 + ' 0 -12)">' + figP('M-2.6 -21 L0 -27 L2.6 -21 Z', '#ffb84a', 0.8) + '</g>'; return o + figE(0, -12, 8, 8, GLD) + figO(-2.4, -15, 2.4, 1.8, '#fff', 0.7); },
    moon: function () { return figP('M4 -24 A12 12 0 1 0 4 0 A9 9 0 1 1 4 -24 Z', '#fff3b8') + figO(-4, -12, 1.6, 1.6, '#f2d68a'); },
    star: function () { return star(0, -12, 11, GLD); },
    branch: function () { return figLimb('M0 10 Q-2 -6 4 -22', 2.2, WOOD) + figE(-6, -14, 5, 3, LEAF, 1) + figE(9, -18, 5, 3, LEAF, 1) + figE(1, -26, 4, 3, LEAF, 1) + figE(-4, -4, 4, 2.6, LEAF, 1); },
    mushroom: function () { return figP('M-3 0 Q-4 -8 -3 -12 h6 Q4 -8 3 0 Z', CREAM) + figP('M-12 -11 Q-12 -24 0 -24 Q12 -24 12 -11 Z', RED) + figO(-5, -17, 2.2, 2, '#fff') + figO(4, -19, 1.8, 1.6, '#fff') + figO(6, -13, 1.4, 1.2, '#fff'); },
    acorn: function () { return figE(0, -8, 6, 7, '#c98a54') + figP('M-7 -12 Q0 -20 7 -12 Q0 -9 -7 -12 Z', '#8a6a4a', 1) + figLimb('M0 -17 v-3', 1.4, '#8a6a4a'); },
    cup: function () { return figP('M-7 -18 h14 l-1 18 h-12 Z', '#c8a070') + figS('M7 -14 q6 0 6 6 q0 5 -6 5', '#c8a070', 2.2) + figP('M-8 -22 Q-4 -26 0 -22 Q4 -26 8 -22 V-18 H-8 Z', '#fffaf0', 1) + figS('M-5 -12 v8 M0 -12 v8', '#a07a4a', 0.9); },
    sakecup: function () { return figP('M-9 -8 Q0 2 9 -8 Z', RED) + figO(0, -8, 9, 2, '#f6e8c8') + figP('M-3 -2 h6 v3 h-6 Z', RED, 0.8); },
    pickaxe: function () { return figLimb('M0 10 V-18', 2.4, WOOD) + figP('M-14 -18 Q0 -28 14 -18 Q0 -23 -14 -18 Z', '#aab4c4'); },
    lamp: function () { return figP('M-12 -4 Q-12 -10 0 -10 Q8 -10 12 -14 L14 -12 Q8 -4 0 -2 Q-8 -2 -12 -4 Z', GLD) + figP('M-6 -10 Q0 -16 4 -10 Z', GLD, 1) + figP('M13 -14 q2 -6 -1 -10 q4 4 3 9 Z', '#ff9a4a', 0.6) + figS('M-12 -6 q-4 -2 -3 -6', GLD, 1.6); },
    ladle: function () { return figLimb('M0 10 L-6 -14', 1.8, WOOD) + figE(-7, -17, 6, 4, WOOD); },
    hourglass: function () { return figP('M-7 -24 h14 l-6 11 l6 11 h-14 l6 -11 Z', '#e6f2ff') + figS('M-8 -24 h16 M-8 -2 h16', WOOD, 2.4) + figP('M-3 -6 h6 l1 3 h-8 Z', '#ffd584', 0.6); },
    skull: function () { return figP('M-8 -6 Q-11 -24 0 -24 Q11 -24 8 -6 L5 -6 V-2 H-5 V-6 Z', CREAM) + figO(-3.4, -14, 2.4, 2.8, INK) + figO(3.4, -14, 2.4, 2.8, INK) + figS('M-2 -4 v2 M2 -4 v2', INK, 0.9); },
    bone: function () { return figLimb('M-10 -2 L10 -18', 3.6, CREAM) + figE(-11, -1, 3, 3, CREAM, 1.2) + figE(-9, 1, 3, 3, CREAM, 1.2) + figE(11, -19, 3, 3, CREAM, 1.2) + figE(9, -21, 3, 3, CREAM, 1.2); },
    temari: function () { return figE(0, -10, 9, 9, '#ff9ab0') + figS('M-9 -10 Q0 -4 9 -10 M-6 -17 Q0 -10 6 -3 M6 -17 Q0 -10 -6 -3', '#fff', 1.6) + figS('M-9 -10 Q0 -16 9 -10', GLD, 1.2); },
    cucumber: function () { return figP('M-12 -4 Q-14 -10 -8 -12 L10 -18 Q15 -18 14 -13 L-6 -3 Q-10 -1 -12 -4 Z', '#7cc46a') + [[-6, -8], [0, -11], [6, -14]].map(function (p) { return figO(p[0], p[1], 1, 1, '#d8f6c8'); }).join(''); },
    bamboo: function () { return figLimb('M0 10 V-28', 4, '#9ed37a') + figS('M-2.4 -6 h4.8 M-2.4 -18 h4.8', '#5a9a4a', 1.2) + figE(6, -24, 6, 2.2, LEAF, 0.8); },
    feather: function () { return figP('M0 6 Q-10 -12 2 -28 Q10 -12 0 6 Z', '#ffe08a') + figS('M0 6 Q0 -10 2 -26', '#c98a54', 1) + figS('M0 -6 l-4 -3 M1 -12 l4 -3 M0 -18 l-3 -3', '#fff', 0.9, 0.8); },
    ring: function () { return figO(0, -12, 9, 9, GLD, 0.25) + '<circle cx="0" cy="-12" r="7" fill="none" stroke="' + INK + '" stroke-width="5"/><circle cx="0" cy="-12" r="7" fill="none" stroke="' + GLD + '" stroke-width="3"/>' + figE(0, -19, 3, 3, '#7ad8ff', 0.8); },
    shield: function () { return figP('M-11 -22 H11 V-10 Q11 2 0 8 Q-11 2 -11 -10 Z', '#aab4c4') + figP('M-7 -18 H7 V-10 Q7 -2 0 2 Q-7 -2 -7 -10 Z', RED, 0.8) + figE(0, -10, 2.6, 2.6, GLD, 0.6); },
    flag: function () { return figLimb('M0 10 V-28', 1.8, WOOD) + figP('M0 -28 Q10 -30 18 -26 Q12 -22 18 -17 Q10 -20 0 -18 Z', RED, 1); },
    cane: function () { return figLimb('M0 12 V-16 Q0 -24 8 -22', 2.6, WOOD); },
    bread: function () { return figP('M-12 -6 Q-12 -18 0 -18 Q12 -18 12 -6 Q12 0 0 0 Q-12 0 -12 -6 Z', '#e8b06a') + figS('M-6 -14 l3 6 M0 -16 l3 7 M6 -14 l2 5', '#fff0c8', 1.6); },
    wheat: function () { return figLimb('M0 10 V-16', 1.4, '#e8c46a') + [-12, -16, -20, -24].map(function (y) { return figE(-3, y, 2.4, 3.8, '#ffd584', 0.8) + figE(3, y, 2.4, 3.8, '#ffd584', 0.8); }).join('') + figE(0, -28, 2.2, 3.6, '#ffd584', 0.8); },
    wreath: function () { return '<circle cx="0" cy="-12" r="9" fill="none" stroke="' + INK + '" stroke-width="6"/><circle cx="0" cy="-12" r="9" fill="none" stroke="' + LEAF + '" stroke-width="4"/>' + [[0, -21], [-8, -8], [8, -8]].map(function (p) { return figO(p[0], p[1], 2.4, 2.4, '#ffc2dc'); }).join(''); },
    shovel: function () { return figLimb('M0 10 V-12', 2.4, WOOD) + figP('M-6 -12 h12 v8 q0 6 -6 8 q-6 -2 -6 -8 Z', '#aab4c4'); },
    sack: function () { return figP('M-4 -20 Q-14 -10 -11 0 Q0 4 11 0 Q14 -10 4 -20 Z', '#e0b880') + figS('M-5 -20 Q0 -17 5 -20', '#a07a4a', 2) + figS('M-4 -7 l2 3 M3 -9 l1 4', '#a07a4a', 1, 0.6); },
    dagger: function () { return figP('M-1.8 -4 L0 -22 L1.8 -4 Z', METAL, 1) + figS('M-5 -4 h10', GLD, 2.4) + figLimb('M0 -2 v6', 2, '#8a5a6a'); },
    crystal: function () { return figO(0, -12, 13, 13, '#d8c8ff', 0.4) + figE(0, -12, 9, 9, '#e8dcff') + figO(-3, -15, 3, 2.4, '#fff', 0.8) + figP('M-7 -2 h14 l2 4 h-18 Z', '#8a6a8a', 1); },
    tablet: function () { return figP('M-9 -24 h18 q2 0 2 2 v20 q0 2 -2 2 h-18 q-2 0 -2 -2 v-20 q0 -2 2 -2 Z', '#d8b888') + figS('M-6 -19 l2 2 l2 -2 M0 -19 l2 2 l2 -2 M-6 -12 h3 M0 -12 l2 2 l2 -2 M-6 -6 l2 2 l2 -2 M2 -6 h4', '#9a7a52', 0.9); },
    oar: function () { return figLimb('M-2 12 L2 -18', 2, WOOD) + figP('M0 -18 Q-5 -26 2 -34 Q8 -26 4 -18 Z', WOOD, 1); },
    chain: function () { return [0, 1, 2, 3, 4].map(function (i) { return '<ellipse cx="' + (-8 + i * 4) + '" cy="' + (-4 - i * 4) + '" rx="' + (i % 2 ? 1.8 : 3) + '" ry="3" fill="none" stroke="' + INK + '" stroke-width="3"/><ellipse cx="' + (-8 + i * 4) + '" cy="' + (-4 - i * 4) + '" rx="' + (i % 2 ? 1.8 : 3) + '" ry="3" fill="none" stroke="#dfe6ee" stroke-width="1.4"/>'; }).join(''); },
    whip: function () { return figLimb('M0 8 V-4', 2.4, '#8a5a3a') + figS('M0 -4 Q-14 -14 -4 -22 Q8 -28 14 -18', '#8a5a3a', 1.6); },
    baby: function () { return figP('M-10 -2 Q-12 -16 0 -18 Q12 -16 10 -2 Q0 4 -10 -2 Z', '#fff0e0') + figE(0, -14, 6, 5.4, '#ffdcc0', 1) + kHappy(-2.4, -14, 1.2) + kHappy(2.4, -14, 1.2) + figO(-4, -12, 1.4, 0.9, PINK, 0.7) + figO(4, -12, 1.4, 0.9, PINK, 0.7); },
    cat: function () { return figE(0, -8, 9, 8, '#3a3044') + figP('M-8 -13 L-7 -21 L-2 -15 Z M8 -13 L7 -21 L2 -15 Z', '#3a3044', 1) + figO(-3.4, -9, 1.8, 2, '#ffe36a') + figO(3.4, -9, 1.8, 2, '#ffe36a') + figS('M-1 -5 q1 1 2 0', '#ffb3c0', 0.8); },
    frog: function () { return figE(0, -7, 9, 6.4, '#9ed37a') + figE(-4.6, -13, 3, 3, '#9ed37a', 1) + figE(4.6, -13, 3, 3, '#9ed37a', 1) + figO(-4.6, -13, 1.4, 1.4, INK) + figO(4.6, -13, 1.4, 1.4, INK) + figS('M-4 -5 q4 2 8 0', INK, 0.8); },
    rooster: function () { return figE(0, -8, 8, 7, '#fff6e6') + figP('M-2 -15 q-1 -5 2 -5 q1 -3 3 0 q3 0 1 4 Z', RED, 0.8) + figP('M7 -9 l4 1 l-4 2 Z', GLD, 0.8) + figO(3, -10, 1.2, 1.2, INK) + figP('M-8 -8 Q-14 -16 -10 -4 Z', '#e8a060', 0.8); },
    heart: function () { return figP('M0 -2 C-14 -10 -8 -22 0 -15 C8 -22 14 -10 0 -2 Z', RED) + figO(-4, -14, 2, 1.4, '#fff', 0.7); },
    coin: function () { return figE(0, -10, 8, 8, GLD) + figE(0, -10, 5, 5, 'none', 0.8) + figS('M-1.5 -12 h3 v4 h-3 Z', '#c98a3a', 0.9); },
    needle: function () { return figLimb('M-10 6 L10 -20', 1.4, METAL) + figS('M10 -20 Q16 -10 4 -6 Q-8 -2 -2 8', RED, 1.2); },
    kite: function () { return figP('M0 -30 L10 -16 L0 -4 L-10 -16 Z', '#7ec8ff') + figS('M0 -30 V-4 M-10 -16 H10', '#fff', 0.9) + figS('M0 -4 Q4 2 0 6 Q-4 10 2 14', RED, 1.2); },
    leafumb: function () { return figLimb('M0 10 V-16', 1.8, '#7cba5a') + figP('M-18 -14 Q-8 -30 2 -26 Q16 -28 18 -14 Q10 -18 0 -16 Q-10 -18 -18 -14 Z', LEAF) + figS('M0 -26 V-16 M-10 -22 L-4 -16 M10 -22 L4 -16', '#5a9a4a', 0.9); },
    sword2: function () { return figP('M-2 -4 L-2 -26 L0 -30 L2 -26 L2 -4 Z', METAL, 1) + figS('M-7 -4 h14', GLD, 2.6) + figLimb('M0 -2 v7', 2.2, '#8a5a6a') + figS('M0 -26 V-8', '#fff', 0.8, 0.7); },
    hoop: function () { return '<circle cx="0" cy="-12" r="11" fill="none" stroke="' + INK + '" stroke-width="4.6"/><circle cx="0" cy="-12" r="11" fill="none" stroke="#ff9ab0" stroke-width="2.6"/>' + figS('M-11 -12 q-3 6 -1 12 M11 -12 q3 6 1 12', '#ffd76a', 1.2); },
    leaf: function () { return figLimb('M0 8 V-4', 1.4, '#7cba5a') + figP('M0 -4 Q-12 -14 0 -30 Q12 -14 0 -4 Z', LEAF) + figS('M0 -6 V-26 M0 -12 l-4 -4 M0 -18 l4 -4', '#5a9a4a', 0.9); },
    cauldron: function () { return figP('M-13 -12 Q-15 4 0 4 Q15 4 13 -12 Z', '#4a4a5a') + figE(0, -12, 14, 3.6, '#6a6a7a') + figO(0, -13, 11, 2.4, '#9ed37a') + figE(-4, -17, 2.4, 2.4, '#c8f0a8', 0.8) + figE(4, -19, 1.8, 1.8, '#c8f0a8', 0.8); },
    thunder: function () { return figP('M2 -30 L-8 -12 H0 L-4 4 L10 -18 H2 L8 -30 Z', '#ffe05c'); },
    rock: function () { return figP('M-14 -4 Q-16 -18 -4 -22 Q10 -24 14 -12 Q16 0 2 2 Q-12 2 -14 -4 Z', '#b8aca0') + figS('M-6 -14 q4 -2 6 2 M4 -8 q3 0 4 3', '#8a7e72', 1.1) + figO(-6, -17, 3, 1.8, '#fff', 0.5); },
    pestle: function () { return figLimb('M0 12 L2 -18', 3.4, WOOD) + figE(2, -20, 5, 6, WOOD); },
    snake: function () { return figS('M0 4 Q-10 -4 -2 -12 Q8 -18 0 -26', INK, 6.4) + figS('M0 4 Q-10 -4 -2 -12 Q8 -18 0 -26', '#8fcf7a', 3.8) + figE(0, -27, 3.6, 3, '#8fcf7a', 1) + figS('M0 -30 l-1 -3 m1 3 l1 -3', RED, 0.8); },
    corn: function () { return figP('M0 2 Q-7 -10 0 -26 Q7 -10 0 2 Z', '#ffd76a') + figS('M-3 -8 h6 M-4 -14 h8 M-3 -20 h6 M0 -24 V0', '#e8b030', 0.8) + figP('M0 2 Q-12 -6 -9 -18 Q-6 -8 0 -2 Z M0 2 Q12 -6 9 -18 Q6 -8 0 -2 Z', LEAF, 1); },
    wave: function () { return figP('M-14 -2 Q-14 -18 0 -22 Q-6 -14 2 -10 Q8 -16 14 -10 Q12 0 -14 -2 Z', '#8ec8f0') + figS('M-8 -8 q4 -3 8 0', '#fff', 1.2); }
  };
  function star(x, y, r, c) { return '<path d="M' + h(x) + ' ' + h(y - r) + ' L' + h(x + r * 0.3) + ' ' + h(y - r * 0.3) + ' L' + h(x + r) + ' ' + h(y - r * 0.18) + ' L' + h(x + r * 0.45) + ' ' + h(y + r * 0.28) + ' L' + h(x + r * 0.62) + ' ' + h(y + r) + ' L' + h(x) + ' ' + h(y + r * 0.6) + ' L' + h(x - r * 0.62) + ' ' + h(y + r) + ' L' + h(x - r * 0.45) + ' ' + h(y + r * 0.28) + ' L' + h(x - r) + ' ' + h(y - r * 0.18) + ' L' + h(x - r * 0.3) + ' ' + h(y - r * 0.3) + ' Z" fill="' + c + '" stroke="' + INK + '" stroke-width="1.2" stroke-linejoin="round"/>'; }
  function propAt(name, x, y, s) { var fn = PROP[name]; return fn ? '<g transform="translate(' + h(x) + ' ' + h(y) + ')' + (s && s !== 1 ? ' scale(' + s + ')' : '') + '">' + fn() + '</g>' : ''; }

  /* little effects floating round a figure */
  function figFx(K, kind) {
    var o = '';
    switch (kind) {
      case 'notes': return figS('M20 40 v-10 l7 -2 v9 M90 34 v-9 l6 -2 v9', INK, 1.4) + figO(18.5, 40, 2.6, 2, INK) + figO(25.5, 37, 2.6, 2, INK) + figO(88.5, 34, 2.6, 2, INK) + figO(94.5, 32, 2.6, 2, INK) + figS('M100 58 v-8', INK, 1.4) + figO(98.6, 58, 2.4, 1.8, INK);
      case 'ripple': return [14, 22, 30].map(function (r, i) { return '<path d="M' + (92 + r * 0.2) + ' ' + (60 - r) + ' Q' + (92 + r) + ' 60 ' + (92 + r * 0.2) + ' ' + (60 + r) + '" fill="none" stroke="' + K.eye + '" stroke-width="2" opacity="' + (0.8 - i * 0.22) + '"/>'; }).join('') + '<g transform="translate(120 0) scale(-1 1)">' + [14, 22].map(function (r, i) { return '<path d="M' + (92 + r * 0.2) + ' ' + (60 - r) + ' Q' + (92 + r) + ' 60 ' + (92 + r * 0.2) + ' ' + (60 + r) + '" fill="none" stroke="' + K.eye + '" stroke-width="2" opacity="' + (0.6 - i * 0.22) + '"/>'; }).join('') + '</g>';
      case 'snow': [[16, 30], [102, 26], [22, 86], [100, 92], [92, 52], [30, 56]].forEach(function (p, i) { o += figS('M' + p[0] + ' ' + (p[1] - 3) + ' v6 M' + (p[0] - 3) + ' ' + p[1] + ' h6 M' + (p[0] - 2) + ' ' + (p[1] - 2) + ' l4 4 M' + (p[0] + 2) + ' ' + (p[1] - 2) + ' l-4 4', '#ffffff', i % 2 ? 1.2 : 1.6); }); return o;
      case 'petals': [[18, 34, 20], [100, 30, -30], [24, 90, 60], [98, 88, 10], [90, 56, -60]].forEach(function (p) { o += '<g transform="rotate(' + p[2] + ' ' + p[0] + ' ' + p[1] + ')">' + figE(p[0], p[1], 2.4, 4, '#ffc2dc', 0.9) + '</g>'; }); return o;
      case 'bubbles': [[16, 40, 4], [24, 28, 2.4], [102, 36, 3.4], [98, 70, 2.4], [22, 82, 2.8]].forEach(function (p) { o += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="#fff" fill-opacity=".35" stroke="#8ec8f0" stroke-width="1.1"/>'; }); return o;
      case 'leaves': [[16, 36, 30], [102, 30, -20], [20, 92, 70], [100, 86, -50]].forEach(function (p) { o += '<g transform="rotate(' + p[2] + ' ' + p[0] + ' ' + p[1] + ')">' + figP('M' + p[0] + ' ' + (p[1] + 4) + ' Q' + (p[0] - 4) + ' ' + p[1] + ' ' + p[0] + ' ' + (p[1] - 5) + ' Q' + (p[0] + 4) + ' ' + p[1] + ' ' + p[0] + ' ' + (p[1] + 4) + ' Z', LEAF, 0.9) + '</g>'; }); return o;
      case 'zzz': return '<g fill="none" stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M86 30 h7 l-7 8 h7 M97 18 h5 l-5 6 h5 M104 8 h4 l-4 5 h4"/></g>';
      case 'stars': return star(18, 32, 4.5, GLD) + star(102, 26, 3.6, '#fff3b8') + star(98, 92, 3, GLD) + star(22, 94, 2.6, '#fff3b8');
      case 'smoke': [[20, 70, 7], [14, 56, 5], [100, 74, 6], [106, 60, 4.4], [96, 40, 3.4]].forEach(function (p) { o += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="#e6e2ee" stroke="' + INK + '" stroke-width="1" opacity=".9"/>'; }); return o;
      case 'bolt': return figP('M18 24 L10 40 H17 L13 52 L26 34 H19 L24 24 Z', '#ffe05c', 1.2) + figP('M100 30 L94 42 H99 L96 52 L106 38 H101 L104 30 Z', '#ffe05c', 1.2);
      case 'hearts': return '<g transform="translate(20 40) scale(.5)">' + PROP.heart() + '</g><g transform="translate(100 34) scale(.42)">' + PROP.heart() + '</g><g transform="translate(96 84) scale(.36)">' + PROP.heart() + '</g>';
      case 'drip': [[34, 98], [86, 102], [60, 112]].forEach(function (p) { o += figP('M' + p[0] + ' ' + (p[1] - 6) + ' q-4 5 0 7 q4 -2 0 -7 Z', '#8ec8f0', 1); }); return o;
      case 'flies': [[18, 40], [102, 44], [26, 84], [96, 90], [90, 22]].forEach(function (p) { o += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.4" fill="#fff3a0" opacity=".4"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.8" fill="#fff3a0"/>'; }); return o;
      case 'mist': return figO(26, 108, 22, 5, '#fff', 0.6) + figO(94, 104, 22, 5, '#fff', 0.6) + figO(60, 114, 34, 4, '#fff', 0.5);
      case 'coins': [[20, 98], [100, 100], [30, 108]].forEach(function (p) { o += '<g transform="translate(' + p[0] + ' ' + (p[1] + 10) + ') scale(.6)">' + PROP.coin() + '</g>'; }); return o;
      case 'feathers': [[16, 50, -30], [104, 44, 30], [98, 92, 60]].forEach(function (p) { o += '<g transform="translate(' + p[0] + ' ' + p[1] + ') rotate(' + p[2] + ') scale(.5)">' + PROP.feather() + '</g>'; }); return o;
      case 'fire': return K.flame(20, 108, 1) + K.flame(100, 106, 0.9) + K.flame(22, 62, 0.7, '#ffd76a');
      case 'blood': return figP('M30 40 q-4 6 0 8 q4 -2 0 -8 Z', '#e04a5a', 1) + figP('M94 36 q-4 6 0 8 q4 -2 0 -8 Z', '#e04a5a', 1);
      case 'moon': return '<g transform="translate(98 34) scale(.7)">' + PROP.moon() + '</g>';
      case 'sun': return '<g transform="translate(100 36) scale(.7)">' + PROP.sun() + '</g>';
      case 'wind': return figS('M10 40 h18 a4 4 0 1 0 -4 -4 M8 54 h26 M90 88 h20 a4 4 0 1 1 -4 4 M94 100 h16', '#fff', 2.2, 0.9);
      case 'web': return figS('M0 0 L26 26 M0 18 L20 22 M14 0 L22 20 M6 8 Q14 10 18 4 M4 16 Q14 18 22 12', '#fff', 0.9, 0.8);
      case 'sweat': return figP('M84 44 q-4 6 0 8 q4 -2 0 -8 Z', '#bfe8ff', 1);
    }
    return '';
  }

  /* hands for each pose, relative to the body centre: [x, y(, elbow x, elbow y)] for the left and right hand */
  var ARM = {
    down: [[-21, 94], [21, 94]], side: [[-21, 94], [21, 94]], wave: [[-21, 94], [27, 63]], cheer: [[-27, 62], [27, 62]],
    hold: [[-8, 97], [8, 97]], hug: [[8, 91], [-8, 91]], pray: [[-2.6, 84], [2.6, 84]], cover: [[-15, 67], [15, 67]],
    reach: [[-31, 81], [31, 81]], hips: [[-13, 99, -25, 90], [13, 99, 25, 90]], point: [[-21, 94], [35, 77]],
    think: [[-7, 96], [9, 74]], up: [[-21, 94], [22, 47]], fly: [[-34, 74], [34, 74]], shy: [[-4, 102], [4, 102]],
    offer: [[-21, 94], [26, 86]], lift: [[-22, 50], [22, 50]], claw: [[-28, 72, -26, 86], [28, 72, 26, 86]], hide: [[-11, 82], [11, 82]],
    /* the right hand stays down (for the long held things drawn in place); the left one moves */
    lwave: [[-27, 63], [21, 94]], lhip: [[-13, 99, -25, 90], [21, 94]], lpoint: [[-35, 77], [21, 94]], lup: [[-22, 47], [21, 94]]
  };
  var HAIRC = { black: '#4a3a52', plum: '#5a4266', brown: '#8a5a3c', red: '#e8764a', ginger: '#f09a4a', blond: '#ffd66e', white: '#f6f1e6', silver: '#d6dcea', green: '#7cba6a', blue: '#6aa8e0', teal: '#5ac0b4', pink: '#ff9ab8', violet: '#a888e0', gold: '#ffc34a', grey: '#a8a4b0', ink: '#2e2a3a' };
  var SKINC = { green: '#b4dca0', blue: '#a8d0f4', grey: '#d4d2dc', red: '#f6a890', purple: '#cdb4ec', pale: '#f4f6ff', gold: '#f6d48a', bark: '#c8a078', ash: '#bfbcc8', tan: '#e2a878', moss: '#9cc88a', sea: '#9ce0d4', clay: '#e8b090' };

  /* standing figure: spirits, giants, witches, mer-folk, centaurs */
  function figure(K, f) {
    var o = '', big = f.size === 'big', small = f.size === 'small';
    var lower = f.lower || 'robe', ht = f.head || 'human', reg = K.id.slice(0, 2), n = +K.id.replace(/\D/g, '') || 0;
    var bone = !!f.skeleton, ghost = lower === 'float' && !bone;
    var monster = !ghost && !bone && !!(f.horn || f.eye === '1' || f.beak || f.nose === 'long' || f.mouth === 'fang' || f.mouth === 'wide' || ht !== 'human' && ht !== 'hood' || lower === 'scorp' || big && (f.hair === 'wild' || f.hold === 'club'));
    if (f.kind === 'calm') monster = false;
    var tones = /^(mi|am|se)$/.test(reg) ? ['#e8ac80', '#d8986c', '#eeba8e', '#d29468'] : ['#ffe0c4', '#ffd3ae', '#ffdcc0', '#f2bc94'];
    var skin = SKINC[f.skin] || f.skin || (bone ? '#fff8ea' : ghost ? '#eef3ff' : monster ? K.F : tones[n % 4]);
    var soft = kTint(K.acc, 0.3), cloth = monster ? K.F2 : K.F;
    if (f.cloth) cloth = SKINC[f.cloth] || HAIRC[f.cloth] || f.cloth;
    var old = f.beard === 'white' || f.nose === 'long' && f.hold === 'staff' || f.age === 'old';
    var hairC = HAIRC[f.hc] || (old ? '#f6f1e6' : f.hair === 'wild' ? soft : ghost || /^(kr|jp|cn|se|mi|am)$/.test(reg) ? '#5a4266' : ['#ffd66e', '#b06a40', '#e8764a', '#74503c'][n % 4]);
    var bx = lower === 'horse' ? 48 : 60, w = big ? 18 : 14;
    var hx = bx, hy = 60, hs = 1;
    if (f.neck === 'long') { hx = 76; hy = 48; hs = 0.84; }
    if (f.build === 'tall') { hy = 54; hs = 0.9; }
    function X(v) { return h(bx + v); }
    function M(s) { return s.replace(/(-?[\d.]+),/g, function (_, v) { return X(+v) + ' '; }); } /* "dx,y" → centred on the body */
    var human = ht === 'human' || ht === 'hood', hood = ht === 'hood' || f.hat === 'hood';
    var pose = ARM[f.pose] ? f.pose : 'down', hands = ARM[pose];
    var dress = f.dress || '';

    if (f.aura) o += figO(60, 64, 46, 48, K.eye, 0.22) + figO(60, 64, 36, 39, K.eye, 0.25) + [[22, 40], [99, 66], [93, 28]].map(function (p) { return wngSpark(p[0], p[1], 5, '#fff3b8'); }).join('');
    if (f.halo) o += '<ellipse cx="' + hx + '" cy="' + (hy - 30) + '" rx="15" ry="4.5" fill="none" stroke="' + INK + '" stroke-width="4.4"/><ellipse cx="' + hx + '" cy="' + (hy - 30) + '" rx="15" ry="4.5" fill="none" stroke="#ffe27a" stroke-width="2.6"/>';
    if (f.wing) {
      var wk = f.wing;
      if (wk === 'bat') o += figFlip(figP('M70 82 Q78 52 104 52 Q100 62 104 74 Q96 70 92 80 Q86 76 82 86Z', soft));
      else if (wk === 'moth') o += figFlip(figP('M68 80 Q84 40 110 46 Q114 66 96 78 Q110 88 100 102 Q84 104 70 88Z', soft) + figO(96, 60, 5, 5, CREAM) + figO(96, 60, 2.4, 2.4, INK) + figO(94, 92, 3, 3, CREAM));
      else if (wk === 'fly') o += figFlip('<path d="M68 80 Q86 46 106 56 Q104 76 70 84Z" fill="#e6f6ff" fill-opacity=".75"' + K.rim(1.2) + '/><path d="M70 86 Q92 82 100 96 Q86 104 70 90Z" fill="#e6f6ff" fill-opacity=".75"' + K.rim(1.2) + '/>');
      else if (wk === 'big') o += figFlip(figP('M68 86 Q70 34 112 26 Q118 44 106 52 Q116 60 104 66 Q112 76 98 80 Q100 92 86 92 Q76 96 68 86Z', CREAM) + figS('M80 76 Q90 58 104 46 M84 84 Q94 74 102 70', soft, 2));
      else o += figFlip(figP('M70 84 Q76 52 102 48 Q108 60 100 66 Q106 74 96 78 Q98 88 86 87 Q78 92 70 84Z', CREAM) + figS('M80 76 Q86 66 96 60 M82 82 Q88 78 94 76', soft, 2));
    }
    if (f.spider) o += [-1, 1].map(function (sd) { return [[-14, 86, -40, 70, -48, 92], [-14, 92, -42, 92, -46, 110], [-12, 98, -34, 104, -36, 116], [-14, 82, -36, 54, -50, 62]].map(function (q) { return figLimb('M' + X(sd * -q[0]) + ' ' + q[1] + ' Q' + X(sd * -q[2]) + ' ' + q[3] + ' ' + X(sd * -q[4]) + ' ' + q[5], 4, '#6d5488'); }).join(''); }).join('');
    if (dress === 'cloak' || dress === 'cape') o += figP(M('M-12,80 Q-' + (w + 14) + ',96 -' + (w + 12) + ',112 Q0,116 ' + (w + 12) + ',112 Q' + (w + 14) + ',96 12,80Z'), dress === 'cape' ? '#d84a5a' : K.F2);
    if (f.tail) o += figLimb(M(f.tail === 'curl' ? 'M10,104 Q34,110 30,92 Q28,82 22,88' : 'M10,104 Q30,108 34,96'), 4, f.tail === 'fox' ? '#ffb05a' : skin) + (f.tail === 'fox' ? figE(+X(34), 92, 6, 8, '#ffb05a') + figO(+X(34), 86, 3.6, 3.6, CREAM) : f.tail === 'devil' ? figP(M('M32,92 l4 -6 l3 7Z'), RED, 1) : f.tail === 'cow' ? figP(M('M31,92 q6 -4 6 4 q-4 6 -8 0Z'), hairC, 1) : '');

    /* hair behind the head */
    var hk = f.hair;
    if (human && !f.headless) {
      var back = '';
      if (hk === 'long' || hk === 'cover' || hk === 'flower') back = figP('M-23 -12 Q-34 10 -31 34 Q-24 40 -18 34 Q0 42 18 34 Q24 40 31 34 Q34 10 23 -12Z', hairC);
      else if (hk === 'wild') back = figP('M-24 18 Q-39 17 -30 6 Q-40 -6 -27 -10 Q-32 -25 -17 -22 Q-14 -34 -2 -26 Q10 -36 17 -23 Q31 -27 27 -12 Q40 -7 30 5 Q39 17 24 18 Q22 28 12 22 L-12 22 Q-22 28 -24 18Z', hairC);
      else if (hk === 'wave') back = figP('M-24 -12 Q-36 0 -30 10 Q-38 20 -30 28 Q-34 40 -22 40 Q-16 46 -8 40 Q0 46 8 40 Q16 46 22 40 Q34 40 30 28 Q38 20 30 10 Q36 0 24 -12Z', hairC);
      else if (hk === 'hime') back = figP('M-27 -10 Q-31 12 -30 40 Q-24 43 -18 40 L-17 27 Q0 31 17 27 L18 40 Q24 43 30 40 Q31 12 27 -10Z', hairC);
      else if (hk === 'bob') back = figP('M-27 -8 Q-32 12 -26 17 Q0 22 26 17 Q32 12 27 -8Z', hairC);
      else if (hk === 'flow') back = figP('M-22 -14 Q-30 0 -36 14 Q-46 22 -56 18 Q-48 28 -40 28 Q-50 36 -58 34 Q-46 44 -30 34 Q-20 38 -12 30 L20 22 Q28 8 23 -12Z', hairC);
      else if (hk === 'curly') back = [[-24, -6], [-28, 6], [-24, 18], [24, -6], [28, 6], [24, 18], [-14, -22], [0, -27], [14, -22]].map(function (p) { return figE(p[0], p[1], 9, 9, hairC); }).join('');
      else if (hk === 'afro') back = figE(0, -6, 38, 34, hairC) + figS('M-26 -24 q4 -4 8 -2 M18 -30 q4 0 6 4 M-32 4 q-2 4 0 8', '#fff', 1.4, 0.4);
      else if (hk === 'tails') back = figLimb('M-24 -6 Q-36 6 -30 30', 7, hairC) + figLimb('M24 -6 Q36 6 30 30', 7, hairC) + figE(-26, -4, 4, 4, RED) + figE(26, -4, 4, 4, RED);
      else if (hk === 'braid') back = [0, 1, 2, 3, 4].map(function (i) { return figE(20 + i * 1.6, 6 + i * 7, 5.6 - i * 0.4, 4.6, hairC); }).join('') + figE(27, 40, 3, 2.4, RED);
      else if (hk === 'pony') back = figP('M12 -22 Q42 -22 38 6 Q34 24 26 20 Q34 2 18 -10Z', hairC) + figE(17, -19, 3.4, 3.4, RED);
      else if (hk === 'bun') back = figE(0, -26, 10, 9, hairC) + figS('M-6 -30 l12 -6', GLD, 2);
      else if (hk === 'twin') back = figE(-19, -21, 8.5, 8.5, hairC) + figE(19, -21, 8.5, 8.5, hairC) + figS('M-22 -14 l6 -1 M22 -14 l-6 -1', RED, 2.2);
      else if (hk === 'topknot') back = figE(0, -27, 6, 6, hairC) + figS('M-5 -24 h10', '#a8704c', 2);
      else if (hk === 'spiky') back = figP('M-26 2 L-38 -4 L-28 -12 L-36 -24 L-20 -22 L-18 -36 L-6 -26 L2 -40 L8 -26 L20 -36 L20 -22 L36 -24 L28 -12 L38 -4 L26 2Z', hairC);
      else if (hk === 'mohawk') back = figP('M-6 -20 L-10 -38 L-2 -32 L0 -44 L4 -32 L10 -38 L6 -20Z', hairC);
      else if (hk === 'leafy') back = [[-26, -4, -40], [-22, -20, -20], [-8, -28, 0], [8, -28, 10], [22, -20, 30], [26, -4, 50], [-28, 12, -70], [28, 12, 80]].map(function (p) { return '<g transform="rotate(' + p[2] + ' ' + p[0] + ' ' + p[1] + ')">' + figP('M' + p[0] + ' ' + (p[1] + 8) + ' Q' + (p[0] - 7) + ' ' + p[1] + ' ' + p[0] + ' ' + (p[1] - 10) + ' Q' + (p[0] + 7) + ' ' + p[1] + ' ' + p[0] + ' ' + (p[1] + 8) + ' Z', LEAF, 1.1) + '</g>'; }).join('');
      else if (hk === 'snake') back = [-24, -12, 0, 12, 24].map(function (x, i) { var s = i % 2 ? 1 : -1; return figLimb('M' + x * 0.7 + ' -18 Q' + (x * 1.3) + ' ' + (-34 - (i % 2) * 4) + ' ' + (x * 1.5 + s * 6) + ' ' + (-30 - (i % 2) * 4), 4.4, '#8fcf7a') + figE(x * 1.5 + s * 6, -30 - (i % 2) * 4, 3.6, 3, '#8fcf7a') + figO(x * 1.5 + s * 6 + s, -31 - (i % 2) * 4, 0.9, 0.9, INK); }).join('') + [-30, 30].map(function (x) { return figLimb('M' + x * 0.8 + ' -2 Q' + (x * 1.3) + ' 8 ' + (x * 1.2) + ' 22', 4.4, '#8fcf7a') + figE(x * 1.2, 22, 3.6, 3, '#8fcf7a'); }).join('');
      if (back) o += figG(hx, hy, hs, back);
    }

    /* lower body */
    var feet = function (dx, y, c) { return figE(+X(dx), y, 7, 4, c); };
    var shoe = f.shoe ? (SKINC[f.shoe] || HAIRC[f.shoe] || f.shoe) : '#a5647a';
    switch (lower) {
      case 'fish':
        var ft = figP(M('M-12,86 Q-14,108 8,111 Q24,113 30,102 Q28,92 36,87 Q40,94 46,88 Q52,104 38,106 Q28,118 6,116 Q-18,112 -12,86Z'), soft) + figS(M('M-5,100 q4 4 8 0 q4 4 8 0 M2,107 q4 4 8 0 q4 3 8 0'), '#fff', 1.4, 0.8);
        o += f.tailflip ? '<g transform="translate(' + (bx * 2) + ' 0) scale(-1 1)">' + ft + '</g>' : f.tailup ? figP(M('M-12,86 Q-16,106 0,112 Q18,116 26,106 Q34,96 30,80 Q38,74 42,66 Q30,64 26,74 Q20,66 12,68 Q24,76 22,92 Q16,104 2,104 Q-6,100 -12,86Z'), soft) + figS(M('M-4,100 q4 4 8 0 q4 3 7 -1'), '#fff', 1.4, 0.8) : ft;
        break;
      case 'snake':
        var sn = M('M0,94 Q22,97 18,104 Q8,112 -20,107 Q-30,100 -22,99 M-20,107 Q4,116 26,108 Q38,101 34,90');
        o += figLimb(sn, 9, soft) + figS(M('M-12,107 q10 3 24 1'), CREAM, 2.5);
        break;
      case 'horse':
        o += figLimb('M88 92 Q103 90 98 108', 6, hairC) + figLimb('M82 98 L85 110 M60 100 L60 110', 6, K.F2);
        o += figE(70, 96, 23, 12, K.F) + figLimb('M76 101 L76 111 M52 101 L51 111', 7, K.F) + figS('M73 112 h6 M48 112 h6 M82 111 h6 M57 111 h6', INK, 3);
        break;
      case 'legs': case 'goat': case 'bird': case 'scorp': case 'one': case 'back':
        if (lower === 'scorp') {
          o += figLimb('M72 100 Q100 110 99 80 Q98 64 86 68', 7, K.F) + figP('M88 63 L78 70 L89 74Z', '#ffd76a');
          o += figS('M48 98 l-14 2 l-4 10 M50 103 l-9 3 l-1 7 M72 98 l14 2 l4 10 M70 103 l9 3 l1 7', INK, 3.4) + figE(60, 101, 17, 9, K.F);
        } else if (lower === 'one') {
          o += figLimb(M('M0,97 L0,108'), big ? 10 : 8, skin) + figE(+X(0), 110, 7, 4, shoe);
        } else if (lower === 'back') {
          /* feet turned backwards: toes point to the sides and back */
          o += figLimb(M('M-7,97 L-7,107 M7,97 L7,107'), 7, skin) + figP(M('M-7,106 l-9 3 l2 4 l8 -1Z M7,106 l9 3 l-2 4 l-8 -1Z'), skin, 1.2);
        } else {
          var goat = lower === 'goat', leg = goat ? soft : skin;
          o += figLimb(M(goat ? 'M-7,97 Q-13,103 -7,109 M7,97 Q13,103 7,109' : 'M-7,97 L-7,107 M7,97 L7,107'), big ? 9 : 7, leg);
          if (lower === 'bird') o += figS(M('M-7,108 l-6 4 m6 -4 v5 m0 -5 l5 4 M7,108 l-5 4 m5 -4 v5 m0 -5 l6 4'), '#f2a93b', 2.6);
          else o += feet(-8, 110, goat ? INK : shoe) + feet(8, 110, goat ? INK : shoe);
        }
        break;
      case 'float':
        o += figO(bx, 112, 24, 4, K.eye, 0.35);
        break;
      case 'smoke':
        o += figP(M('M-12,96 Q-20,108 -6,110 Q6,114 4,104 Q10,112 20,104 Q14,98 12,96Z'), '#e6e2ee') + figO(bx + 14, 112, 5, 4, '#e6e2ee', 0.9);
        break;
      case 'sit':
        o += figP(M('M-' + (w + 8) + ',104 Q-' + (w + 10) + ',96 -6,98 Q0,102 6,98 Q' + (w + 10) + ',96 ' + (w + 8) + ',104 Q' + (w + 6) + ',112 0,110 Q-' + (w + 6) + ',112 -' + (w + 8) + ',104Z'), K.F2) + feet(-12, 109, shoe) + feet(12, 109, shoe);
        break;
      case 'kneel':
        o += figE(+X(-10), 108, 10, 5, K.F2) + figE(+X(10), 108, 10, 5, K.F2);
        break;
      case 'roots':
        o += figLimb(M('M-6,100 Q-10,108 -22,110 M0,100 Q0,108 -4,114 M6,100 Q12,108 22,110 M2,102 Q8,110 10,114'), 4, '#b08060');
        break;
      case 'mortar':
        o += figP(M('M-' + (w + 8) + ',96 L' + (w + 8) + ',96 Q' + (w + 6) + ',114 0,114 Q-' + (w + 6) + ',114 -' + (w + 8) + ',96Z'), '#a8a0a8') + figE(+X(0), 96, w + 8, 4, '#c8c0c8') + figS(M('M-' + (w + 2) + ',104 Q0,108 ' + (w + 2) + ',104'), '#8a828a', 1.2);
        break;
      case 'cloud':
        o += [[-20, 106, 10], [-6, 104, 12], [10, 104, 12], [22, 107, 9], [0, 110, 14]].map(function (p) { return figE(+X(p[0]), p[1], p[2], p[2] * 0.7, '#fff'); }).join('');
        break;
      default:
        o += feet(-9, 110, shoe) + feet(9, 110, shoe);
    }

    /* torso and clothes */
    var bare = bone || lower === 'fish' || monster && big && !f.armor && !dress;
    if (f.bare) bare = true;
    var body = bare ? skin : cloth, sash = true;
    if (dress === 'hanbok') {
      o += figP(M('M-9,88 Q-' + (w + 8) + ',100 -' + (w + 10) + ',112 Q0,117 ' + (w + 10) + ',112 Q' + (w + 8) + ',100 9,88Z'), f.skirt ? (SKINC[f.skirt] || HAIRC[f.skirt] || f.skirt) : soft);
      o += figP(M('M-11,80 Q-' + (w + 1) + ',86 -' + w + ',93 Q0,96 ' + w + ',93 Q' + (w + 1) + ',86 11,80Z'), cloth) + figS(M('M-4,81 L3,90 M3,90 L6,82'), CREAM, 1.6) + figP(M('M2,89 q-6 3 -7 9 q4 -1 7 -7 q2 7 6 8 q0 -7 -6 -10Z'), RED, 0.9);
      sash = false;
    } else if (dress === 'kimono') {
      o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 4) + ',110 Q0,114 ' + (w + 4) + ',110 Q' + w + ',92 11,80Z'), cloth) + figS(M('M-6,80 L4,94 M6,80 L-1,88'), CREAM, 2) + figP(M('M-' + (w - 1) + ',91 Q0,95 ' + (w - 1) + ',91 L' + (w - 0.5) + ',98 Q0,101 -' + (w - 0.5) + ',98Z'), soft, 1.1) + figE(+X(0), 96, 4, 3, GLD, 0.9);
      sash = false;
    } else if (dress === 'toga') {
      o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 3) + ',108 Q0,112 ' + (w + 3) + ',108 Q' + w + ',92 11,80Z'), CREAM) + figP(M('M-12,82 Q-2,80 12,96 L' + (w + 2) + ',104 Q4,98 -10,88Z'), cloth, 1.2) + figE(+X(-9), 83, 3, 3, GLD, 0.9);
      sash = false;
    } else if (dress === 'gown') {
      o += figP(M('M-10,90 Q-' + (w + 10) + ',104 -' + (w + 12) + ',112 Q-' + (w + 4) + ',108 -' + (w + 2) + ',112 Q-6,108 0,112 Q6,108 ' + (w + 2) + ',112 Q' + (w + 4) + ',108 ' + (w + 12) + ',112 Q' + (w + 10) + ',104 10,90Z'), cloth) + figP(M('M-11,80 Q-13,86 -11,92 Q0,95 11,92 Q13,86 11,80Z'), cloth) + figS(M('M-11,92 Q0,96 11,92'), soft, 3) + figE(+X(-15), 84, 5, 4.4, soft) + figE(+X(15), 84, 5, 4.4, soft);
      sash = false;
    } else if (dress === 'rags') {
      o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 6) + ',104 L-' + (w + 1) + ',100 L-' + (w - 2) + ',108 L-5,102 L-1,110 L4,102 L9,109 L' + (w - 1) + ',101 L' + (w + 6) + ',105 Q' + w + ',92 11,80Z'), body) + figP(M('M-9,88 h6 v6 h-6Z M4,96 h5 v5 h-5Z'), soft, 0.9) + figS(M('M-8,89 l4 4 M5,97 l3 3'), INK, 0.6, 0.6);
      sash = false;
    } else if (dress === 'shroud') {
      o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 6) + ',108 Q0,113 ' + (w + 6) + ',108 Q' + w + ',92 11,80Z'), '#f8f8f2') + figS(M('M-5,81 L1,92 M5,81 L1,92'), '#d8d4cc', 1.4) + figS(M('M-' + (w - 2) + ',93 Q0,97 ' + (w - 2) + ',93'), '#d8d4cc', 2);
      sash = false;
    } else if (dress === 'leaf') {
      o += figP(M('M-11,80 Q-13,88 -11,94 Q0,97 11,94 Q13,88 11,80Z'), body) + [-14, -7, 0, 7, 14].map(function (x, i) { return figP(M('M' + (x - 5) + ',94 Q' + (x - 6) + ',104 ' + x + ',' + (108 + (i % 2) * 2) + ' Q' + (x + 6) + ',104 ' + (x + 5) + ',94Z'), i % 2 ? LEAF : '#a8dc8a', 1.1); }).join('');
      sash = false;
    } else if (dress === 'fur') {
      o += figP(M('M-11,80 Q-' + (w + 2) + ',90 -' + w + ',99 Q0,105 ' + w + ',99 Q' + (w + 2) + ',90 11,80Z'), body) + figP(M('M-' + (w + 1) + ',96 q3 -3 6 0 q3 -3 6 0 q3 -3 6 0 q3 -3 6 0 q3 -3 6 0 l0 5 q-15 5 -30 0Z'), CREAM, 1) + figP(M('M-12,81 q4 3 8 0 q4 3 8 0 q4 3 8 0 l0 4 q-12 4 -24 0Z'), CREAM, 1);
      sash = false;
    } else if (dress === 'feather') {
      o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 3) + ',106 Q0,110 ' + (w + 3) + ',106 Q' + w + ',92 11,80Z'), body) + [-14, -7, 0, 7, 14].map(function (x, i) { return figP(M('M' + (x - 4) + ',80 Q' + x + ',' + (96 + (i % 2) * 3) + ' ' + (x + 4) + ',80Z'), i % 2 ? GLD : RED, 1); }).join('');
      sash = false;
    } else if (dress === 'tunic') {
      o += figP(M('M-11,80 Q-' + (w + 2) + ',90 -' + w + ',101 Q0,106 ' + w + ',101 Q' + (w + 2) + ',90 11,80Z'), body) + figP(M('M-' + w + ',93 L' + w + ',93 L' + w + ',97 L-' + w + ',97Z'), '#8a5a3c', 1) + figP(M('M-3,93 h6 v4 h-6Z'), GLD, 0.8);
      sash = false;
    } else if (dress === 'sari') {
      o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 4) + ',110 Q0,114 ' + (w + 4) + ',110 Q' + w + ',92 11,80Z'), cloth) + figP(M('M10,80 Q-6,92 -' + (w + 4) + ',108 L-' + (w + 1) + ',111 Q-4,96 13,84Z'), soft, 1.1) + figS(M('M-' + (w + 3) + ',109 Q0,113 ' + (w + 3) + ',109'), GLD, 2);
      sash = false;
    } else if (dress === 'poncho') {
      o += figP(M('M-6,80 L-' + (w + 10) + ',100 Q0,108 ' + (w + 10) + ',100 L6,80Z'), cloth) + figS(M('M-' + (w + 4) + ',96 Q0,103 ' + (w + 4) + ',96 M-' + (w + 7) + ',99 Q0,106 ' + (w + 7) + ',99'), GLD, 1.6) + figS(M('M-12,90 l4 3 l4 -3 l4 3 l4 -3 l4 3 l4 -3'), RED, 1.2);
      sash = false;
    } else if (dress === 'apron') {
      o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 5) + ',106 Q0,111 ' + (w + 5) + ',106 Q' + w + ',92 11,80Z'), body) + figP(M('M-8,88 L8,88 L8,106 Q0,108 -8,106Z'), CREAM, 1) + figS(M('M-8,88 Q0,84 8,88'), CREAM, 1.6);
      sash = false;
    } else if (dress === 'coat') {
      o += figP(M('M-11,80 Q-' + (w + 1) + ',92 -' + (w + 3) + ',108 Q0,110 ' + (w + 3) + ',108 Q' + (w + 1) + ',92 11,80Z'), body) + figS(M('M0,82 V108'), INK, 1) + [86, 93, 100].map(function (y) { return figO(+X(-3), y, 1.4, 1.4, GLD); }).join('') + figP(M('M-6,80 L0,88 L6,80Z'), '#fff', 1);
      sash = false;
    } else if (dress === 'mail') {
      o += figP(M('M-11,80 Q-' + (w + 2) + ',90 -' + w + ',101 Q0,106 ' + w + ',101 Q' + (w + 2) + ',90 11,80Z'), '#c8d0dc') + figS(M('M-10,86 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0 M-12,92 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0 M-12,98 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0 q2.5 2 5 0'), '#8a96a8', 0.9);
      sash = false;
    } else if (dress === 'bark') {
      o += figP(M('M-11,80 Q-' + (w + 2) + ',92 -' + (w + 1) + ',104 Q0,108 ' + (w + 1) + ',104 Q' + (w + 2) + ',92 11,80Z'), '#c8a078') + figS(M('M-6,84 q2 8 -1 16 M3,83 q-2 9 2 18 M9,86 q1 5 -1 10'), '#9a7650', 1.2) + figE(+X(-12), 86, 4, 3, LEAF, 0.9);
      sash = false;
    } else if (lower === 'float') o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 8) + ',102 Q-14,102 -13,110 Q-6,105 -2,108 Q4,118 18,112 Q10,108 13,103 Q18,108 ' + (w + 8) + ',100 Q' + w + ',92 11,80Z'), body);
    else if (lower === 'robe') o += figP(M('M-11,80 Q-' + w + ',92 -' + (w + 6) + ',105 Q0,113 ' + (w + 6) + ',105 Q' + w + ',92 11,80Z'), body);
    else if (lower === 'smoke') o += figP(M('M-11,80 Q-' + w + ',90 -12,98 Q0,102 12,98 Q' + w + ',90 11,80Z'), body);
    else o += figP(M('M-11,80 Q-' + (w + 2) + ',90 -' + w + ',99 Q0,105 ' + w + ',99 Q' + (w + 2) + ',90 11,80Z'), body);
    if (dress === 'cloak' || dress === 'cape') { o += figE(+X(0), 82, 3.4, 3, dress === 'cape' ? GLD : '#ffd76a', 1); }
    if (bone) o += figS(M('M0,82 V100 M-8,88 Q0,91 8,88 M-9,95 Q0,98 9,95'), '#c9b89a', 2.4);
    else if (sash) {
      if (lower === 'fish') o += figE(+X(-6), 87, 6, 5, soft, 1.2) + figE(+X(6), 87, 6, 5, soft, 1.2);
      else if (bare) o += figO(bx, 94, w - 6, 7, '#fff', 0.35);
      if (lower !== 'fish' && !f.bare) o += figP(M('M-' + w + ',95 Q0,101 ' + w + ',95 L' + w + ',99 Q0,105 -' + w + ',99Z'), soft, 1.1) + figE(+X(0), 100, 3, 3, '#ffd76a', 1);
    }
    if (f.armor) o += figP(M('M-12,82 Q0,88 12,82 L11,93 Q0,100 -11,93Z'), '#ffd76a') + figE(+X(-14), 83, 6, 5, '#ffd76a') + figE(+X(14), 83, 6, 5, '#ffd76a');
    if (f.bellymouth) o += figP(M('M-9,92 Q0,104 9,92 Q0,96 -9,92Z'), '#8d2f4a', 1.2) + figS(M('M-6,93 l1.5 3 l1.5 -3 l1.5 3 l1.5 -3 l1.5 3 l1.5 -3 l1.5 3'), '#fff', 1);
    if (f.belly) o += figE(+X(0), 95, w - 3, 10, skin) + figO(+X(-4), 91, 3, 2, '#fff', 0.6) + figE(+X(0), 97, 1.4, 1.4, INK, 0.6);
    if (f.neckwear === 'beads') o += [-8, -4, 0, 4, 8].map(function (x, i) { return figE(+X(x), 84 + Math.abs(x) * -0.2 + 2, 2, 2, i % 2 ? RED : GLD, 0.8); }).join('');
    else if (f.neckwear === 'scarf') o += figP(M('M-11,80 Q0,88 11,80 L12,84 Q0,92 -12,84Z M4,86 l4 12 l5 -1 l-4 -12Z'), RED, 1.1);
    else if (f.neckwear === 'collar') o += figP(M('M-12,80 Q0,92 12,80 L10,86 Q0,96 -10,86Z'), GLD, 1.1);

    /* arms, held thing, hands */
    var arms = '', armW = big ? 9 : bone ? 4 : 7.5, sleeve = bare ? skin : (dress === 'toga' ? skin : cloth), handR = big ? 5.5 : 4.5;
    if (+f.arms > 2) arms += figLimb(M('M-11,88 Q-28,92 -30,78 M11,88 Q28,92 30,78'), 5.5, skin) + figE(+X(-30), 77, 4.5, 4.5, skin) + figE(+X(30), 77, 4.5, 4.5, skin);
    var limb = function (s, hd) {
      var sx = s * 10, sy = 85, ex = hd.length > 2 ? hd[2] : (sx + hd[0]) / 2 + s * 4, ey = hd.length > 2 ? hd[3] : (sy + hd[1]) / 2 + 2;
      return figLimb('M' + X(sx) + ' ' + sy + ' Q' + X(ex) + ' ' + ey + ' ' + X(hd[0]) + ' ' + hd[1], armW, sleeve);
    };
    var rdown = hands[1][0] === 21 && hands[1][1] === 94;
    arms += (hands[0][0] === -21 && hands[0][1] === 94 ? figLimb(M('M-10,85 Q-18,86 -21,93'), armW, sleeve) : limb(-1, hands[0])) + (rdown ? figLimb(M('M10,85 Q18,86 21,93'), armW, sleeve) : limb(1, hands[1]));
    var held = '', mid = pose === 'hold' || pose === 'hug' || pose === 'pray' || pose === 'lift' || pose === 'shy';
    switch (f.hold) {
      case 'club': held = figP('M80 96 L88 68 Q86 52 95 52 Q104 56 100 70 L86 98Z', '#c98a54') + figO(94, 60, 2, 2, CREAM) + figO(96, 68, 2, 2, CREAM) + figO(91, 70, 1.6, 1.6, CREAM); break;
      case 'staff': held = figLimb('M82 110 L92 58', 3, '#c98a54') + figO(93, 54, 10, 10, K.eye, 0.4) + figE(93, 54, 6, 6, K.eye) + figO(95, 52, 2, 2, '#fff'); break;
      case 'spear': held = figLimb('M79 110 L93 48', 2.6, '#c98a54') + figP('M96 32 Q88 42 91 49 L96 50 Q101 42 96 32Z', '#eef6ff') + figS('M89 50 q4 4 2 9', '#ff6b7a', 2.4); break;
      case 'lantern': held = figO(87, 102, 13, 13, K.eye, 0.35) + figS('M82 92 L87 96', INK) + figE(87, 103, 8, 8, K.eye) + figS('M83 95.5 h8 M83 110.5 h8', INK, 2.4); break;
      case 'head': held = figG(88, 96, 0.5, figE(0, 0, 26, 23.5, skin, 2.8) + figP('M-26 -2 Q-28 -27 0 -24 Q28 -27 26 -2 Q14 -15 0 -11 Q-14 -15 -26 -2Z', hairC, 2.8) + figEyes(3, 11, 6) + figCheeks() + kMouth(0, 13, 10)); break;
      case 'sword': held = figP('M80 90 L94 55 L100 50 L99 58 L86 93Z', '#eef6ff') + figLimb('M76 87 L90 95 M82 93 L79 100', 3, '#ffd76a'); break;
      case 'fan': held = figP('M84 94 L77 68 Q94 58 102 78Z', CREAM) + figS('M84 94 L84 66 M84 94 L93 68 M84 94 L99 74', '#ff6b7a', 1.6); break;
      case 'harp': held = figLimb('M82 104 Q101 96 98 70 Q92 78 82 76 L82 104', 3, '#ffd76a') + figS('M87 78 V101 M92 77 V97 M96 74 V88', INK, 0.8); break;
      default:
        if (f.hold && PROP[f.hold]) {
          var hp = mid ? [(hands[0][0] + hands[1][0]) / 2, (hands[0][1] + hands[1][1]) / 2] : hands[1];
          if (rdown) hp = [21, 94];
          held = propAt(f.hold, +X(hp[0]), hp[1] + (mid ? 2 : 1), big ? 1.15 : 1);
        }
    }
    if (f.hold2 && PROP[f.hold2]) held += propAt(f.hold2, +X(hands[0][0]), hands[0][1] + 1, big ? 1.15 : 1);
    var handsSvg = figE(+X(hands[0][0]), hands[0][1], handR, handR, f.glove ? '#6a5872' : skin) + figE(+X(hands[1][0]), hands[1][1], handR, handR, f.glove ? '#6a5872' : skin);
    if (f.claws) handsSvg += figS('M' + X(hands[0][0] - 3) + ' ' + (hands[0][1] + 3) + ' l-2 4 M' + X(hands[0][0]) + ' ' + (hands[0][1] + 4) + ' l0 4 M' + X(hands[1][0] + 3) + ' ' + (hands[1][1] + 3) + ' l2 4 M' + X(hands[1][0]) + ' ' + (hands[1][1] + 4) + ' l0 4', '#fff', 1.6);
    var over = pose === 'cover' || pose === 'think' || pose === 'hide';
    if (!over) o += arms + held + handsSvg;

    /* head */
    if (f.neck === 'long') o += figLimb('M60 82 C38 76 40 56 54 60 C66 66 58 44 74 62', 8, skin);
    if (f.headless) {
      /* a friendly little soul flame where the head would be */
      o += figE(bx, 80, 8, 4, K.F2) + figO(bx, 62, 18, 19, K.eye, 0.35) + figP(M('M0,42 Q2,52 10,57 Q18,68 9,75 Q0,80 -9,75 Q-18,66 -8,56 Q-3,52 0,42Z'), K.eye) + kEye(+X(-5), 65, 3) + kEye(+X(5), 65, 3) + kBlush(+X(-9), 70, 3) + kBlush(+X(9), 70, 3) + kMouth(bx, 70, 5);
      if (f.chest) o += kEye(+X(-6), 90, 3) + kEye(+X(6), 90, 3) + kMouth(bx, 98, 8, 'open');
    } else if (!human) {
      o += figG(hx, hy, hs, (f.horn ? figHorns(f.horn) : '') + figBeast(K, ht));
    } else {
      var g = '', blank = f.face === 'none';
      if (hood) g += figE(0, -1, 31, 29, K.F2);
      if (f.ears === 'point') g += figP('M-22 -2 L-39 -13 Q-36 6 -23 12Z', skin) + figP('M22 -2 L39 -13 Q36 6 23 12Z', skin) + figS('M-32 -6 L-26 3 M32 -6 L26 3', '#ff8fa6', 2);
      else if (f.ears === 'big') g += figE(-27, 2, 9, 11, skin) + figE(27, 2, 9, 11, skin) + figO(-27, 3, 5, 7, PINK, 0.5) + figO(27, 3, 5, 7, PINK, 0.5);
      else if (f.ears === 'cat') g += figP('M-24 -8 L-22 -32 L-8 -22Z', hairC) + figP('M24 -8 L22 -32 L8 -22Z', hairC);
      else if (f.ears === 'fin') g += figP('M-24 -4 L-38 -12 L-34 0 L-38 8 L-24 8Z', soft) + figP('M24 -4 L38 -12 L34 0 L38 8 L24 8Z', soft);
      else g += figE(-25, 4, 5, 6, skin) + figE(25, 4, 5, 6, skin);
      g += figE(0, 0, 26, 23.5, skin);
      if (f.paint) g += figS(f.paint === 'dots' ? 'M-18 6 l.1 0 M-14 9 l.1 0 M18 6 l.1 0 M14 9 l.1 0 M0 -16 l.1 0' : 'M-20 4 l8 0 M-20 8 l8 0 M20 4 l-8 0 M20 8 l-8 0', f.paint === 'dots' ? '#fff' : RED, f.paint === 'dots' ? 2.4 : 1.8);
      /* fringe */
      if (!hood && hk !== 'none' && hk !== 'bald') {
        if (hk === 'long' || hk === 'wave' || hk === 'flower' || hk === 'tails' || hk === 'braid') g += figP('M-26 6 Q-31 -26 0 -26 Q31 -26 26 6 Q19 -1 18 -10 Q10 -5 3 -15 Q-6 -5 -19 -7 Q-21 1 -26 6Z', hairC);
        else if (hk === 'cover') g += figP('M-27 14 Q-31 -26 0 -26 Q31 -26 27 14 Q24 4 20 8 Q18 -2 12 6 Q8 -4 4 4 L4 10 Q-2 -2 -6 8 Q-10 -2 -14 6 Q-18 -4 -22 8 Q-24 4 -27 14Z', hairC);
        else if (hk === 'hime') g += figP('M-27 4 Q-30 -26 0 -26 Q30 -26 27 4 L27 -6 Q0 -9 -27 -6Z', hairC) + figP('M-27 -8 H27 V-4 H-27Z', hairC, 0.1);
        else if (hk === 'wild' || hk === 'spiky') g += figP('M-25 -2 Q-28 -27 0 -27 Q28 -27 25 -2 L17 -13 L11 -8 L5 -17 L-4 -8 L-11 -15 L-17 -8Z', hairC);
        else if (hk === 'curly' || hk === 'afro') g += [-16, -6, 4, 14].map(function (x) { return figE(x, -19, 7, 6, hairC, 1.2); }).join('');
        else if (hk === 'side') g += figP('M-26 2 Q-30 -26 0 -26 Q28 -26 26 -4 Q14 -20 -8 -14 Q-18 -10 -26 2Z', hairC);
        else if (hk === 'flow') g += figP('M-26 6 Q-31 -26 0 -26 Q31 -26 26 2 Q16 -12 4 -14 Q-10 -12 -18 -4 Q-24 -4 -26 6Z', hairC);
        else if (hk === 'mohawk' || hk === 'topknot') g += figP('M-24 -4 Q-26 -24 0 -24 Q26 -24 24 -4 Q12 -16 0 -14 Q-12 -16 -24 -4Z', hairC);
        else if (hk === 'leafy') g += figP('M-25 -3 Q-28 -26 0 -25 Q28 -26 25 -3 Q18 -14 9 -13 Q-7 -8 -17 -13 Q-22 -10 -25 -3Z', '#7cba6a');
        else if (hk === 'snake') g += figP('M-25 -3 Q-28 -26 0 -25 Q28 -26 25 -3 Q18 -14 9 -13 Q-7 -8 -17 -13 Q-22 -10 -25 -3Z', '#6aa85a');
        else if (hk === 'pony' || hk === 'bun' || hk === 'twin' || hk === 'bob') g += figP('M-26 -1 Q-29 -26 0 -26 Q29 -26 26 -1 Q22 -12 14 -14 Q4 -10 0 -16 Q-6 -10 -16 -14 Q-22 -12 -26 -1Z', hairC);
        else if (!bone && !blank && !monster || hk) g += figP('M-25.5 -3 Q-28 -26 0 -25 Q28 -26 25.5 -3 Q18 -14 9 -13 Q-7 -8 -17 -13 Q-22 -10 -25.5 -3Z', hairC);
        if (hk || !bone && !blank && !monster) g += figS('M-13 -19 Q-5 -23 4 -21', '#fff', 2.4, 0.5);
      }
      if (hk === 'bald') g += figO(-8, -14, 7, 4, '#fff', 0.55);
      if (hk === 'flower') g += [-18, -9, 0, 9, 18].map(function (x, i) { return figE(x, -22 + Math.abs(x) * 0.15, 4, 4, i % 2 ? '#ffc2dc' : CREAM, 1) + figO(x, -22 + Math.abs(x) * 0.15, 1.4, 1.4, GLD); }).join('');
      if (f.horn) g += figHorns(f.horn);
      if (f.charm) g += figP('M-4 -24 H4 V2 H-4Z', '#ffe36a', 1) + figS('M-2 -20 h4 M0 -20 v18 M-2 -12 h4 M-2 -6 l2 2 l2 -2', '#e0344a', 1);
      if (f.antler) g += figLimb('M-12 -20 Q-18 -32 -14 -42 M-16 -32 L-24 -36 M12 -20 Q18 -32 14 -42 M16 -32 L24 -36', 2.6, '#c98a54');
      if (!f.nocheek) g += figCheeks();
      if (blank) g += figO(-10, -5, 8, 5, '#fff', 0.6);
      else {
        var ek = f.eye, er = hk === 'long' && !monster ? 5.6 : 5;
        if (bone) g += figEyes(2, 10.5, 6.5) + figP('M0 9 L-2.5 12.5 L2.5 12.5Z', INK, 0.6) + figS('M-8 17 Q0 20 8 17 M-4 16 v4 M0 17 v4 M4 16 v4', INK, 1);
        else {
          if (hk === 'cover') g += kEye(-9, 7, 3.4);
          else if (ek === '1') g += kEye(0, 2, 9);
          else if (ek === 'sleep') g += kHappy(-11, 4, 4).replace('q', 'q').replace(/q(-?[\d.]+) (-?[\d.]+)/, function (m, a, b) { return 'q' + a + ' ' + (-b); }) + kHappy(11, 4, 4).replace(/q(-?[\d.]+) (-?[\d.]+)/, function (m, a, b) { return 'q' + a + ' ' + (-b); });
          else if (ek === 'happy') g += kHappy(-11, 4, 4.4) + kHappy(11, 4, 4.4);
          else if (ek === 'cry') g += kHappy(-11, 4, 4).replace(/q(-?[\d.]+) (-?[\d.]+)/, function (m, a, b) { return 'q' + a + ' ' + (-b); }) + kHappy(11, 4, 4).replace(/q(-?[\d.]+) (-?[\d.]+)/, function (m, a, b) { return 'q' + a + ' ' + (-b); }) + figP('M-13 8 q-3 7 -1 11 q3 1 3 -3 Q-11 12 -13 8Z', '#9cd8ff', 0.8) + figP('M13 8 q3 7 1 11 q-3 1 -3 -3 Q11 12 13 8Z', '#9cd8ff', 0.8);
          else if (ek === 'glow') g += figO(-11, 3, 6, 5, '#fff7b0') + figO(11, 3, 6, 5, '#fff7b0') + figO(-11, 3, 3.6, 3, '#fff') + figO(11, 3, 3.6, 3, '#fff');
          else if (ek === 'wink') g += kEye(-11, 3, er) + kHappy(11, 4, 4.4);
          else if (ek === 'dot') g += figO(-10, 3, 2.4, 2.8, INK) + figO(10, 3, 2.4, 2.8, INK);
          else if (ek === 'star') g += star(-11, 3, 5, GLD) + star(11, 3, 5, GLD);
          else if (ek === 'red') g += kEye(-11, 3, er, '#c8324a') + kEye(11, 3, er, '#c8324a');
          else if (ek === 'many') g += [[-12, 2], [12, 2], [0, -8], [-6, 10], [6, 10]].map(function (p) { return kEye(p[0], p[1], 3); }).join('');
          else g += figEyes(3, 11, er);
          if (ek === '3') g += kEye(0, -9, 3.6);
          if (hk === 'long' && !monster && !ghost && !ek) g += figS('M-16 0 l-3 -2 M16 0 l3 -2', INK, 1.2);
          if (f.brow === 'angry' || monster && ek !== 'happy' && ek !== 'sleep' && f.brow !== 'none') g += figS(ek === '1' ? 'M-7 -11 Q0 -14 7 -11' : 'M-17 -6 L-7 -3 M17 -6 L7 -3', INK, 2);
          else if (f.brow === 'sad') g += figS('M-17 -3 L-7 -6 M17 -3 L7 -6', INK, 1.6);
          if (old) g += figS('M-16 -5 Q-11 -9 -6 -5 M16 -5 Q11 -9 6 -5', '#fff', 3.4);
          if (f.glasses) g += '<g fill="none" stroke="' + INK + '" stroke-width="1.4"><circle cx="-11" cy="3" r="7"/><circle cx="11" cy="3" r="7"/><path d="M-4 3 h8"/></g>';
          if (f.beard) {
            var bc = f.beard === 'white' ? '#fffdf6' : HAIRC[f.beard] || (f.hair === 'wild' ? hairC : '#a8704c');
            if (f.beard === 'long') g += figP('M-19 10 Q-24 30 -8 40 Q0 50 8 40 Q24 30 19 10 Q10 16 0 12 Q-10 16 -19 10Z', '#fffdf6');
            else if (f.beard === 'goatee') g += figP('M-5 14 Q0 30 5 14 Q0 17 -5 14Z', hairC);
            else g += figP('M-19 10 Q-23 24 -11 24 Q-10 34 0 30 Q10 34 11 24 Q23 24 19 10 Q10 16 0 12 Q-10 16 -19 10Z', bc);
            if (f.beard !== 'goatee') g += figP('M0 11 Q-7 6 -12 13 Q-5 16 0 13 Q5 16 12 13 Q7 6 0 11Z', f.beard === 'long' ? '#fffdf6' : bc, 1);
          }
          if (f.mustache) g += figP('M0 11 Q-8 6 -16 12 Q-8 14 0 13 Q8 14 16 12 Q8 6 0 11Z', HAIRC[f.mustache] || '#4a3a52', 1);
          var my = f.beard ? 17 : 12, mk = f.mouth;
          if (f.beak) g += figP('M-8 9 Q0 4 8 9 Q4 16 0 18 Q-4 16 -8 9Z', '#ffc14d') + figS('M-6 11 Q0 13 6 11', INK, 1);
          else if (mk === 'tongue') g += kMouth(0, my, 10, 'open') + figP('M-3 ' + (my + 3) + ' Q-4 ' + (my + 18) + ' 2 ' + (my + 20) + ' Q7 ' + (my + 16) + ' 3 ' + (my + 3) + 'Z', '#ff8197', 1);
          else if (mk === 'grin') g += figP('M-9 ' + my + ' Q0 ' + (my + 9) + ' 9 ' + my + 'Z', '#fff', 1) + figS('M-6 ' + (my + 1) + ' v3 M-2 ' + (my + 1) + ' v5 M2 ' + (my + 1) + ' v5 M6 ' + (my + 1) + ' v3', INK, 0.7);
          else if (mk === 'sad') g += '<path d="M-5 ' + (my + 3) + ' q5 -4 10 0" fill="none" stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round"/>';
          else if (mk === 'o' || ghost && !mk) g += kMouth(0, my, 8, 'o');
          else if (mk === 'wide') g += kMouth(0, my - 1, 15, 'open') + figO(0, my + 4.5, 3.5, 1.8, '#ff8fa6');
          else if (mk === 'tusk') g += kMouth(0, my, 10, 'smile') + figP('M-6 ' + (my + 2) + ' l-1 -7 l3 6Z M6 ' + (my + 2) + ' l1 -7 l-3 6Z', '#fff', 0.8);
          else if (mk === 'cat') g += kMouth(0, my, 9, 'cat');
          else if (mk === 'smile') g += kMouth(0, my, 9, 'smile');
          else if (mk === 'open') g += kMouth(0, my, 10, 'open');
          else g += kMouth(0, my, 9, mk === 'fang' || monster ? 'fang' : !f.hair && n % 3 === 0 ? 'cat' : 'smile');
          if (f.nose === 'long') g += figP('M2 6 Q-14 4 -26 8 Q-31 15 -24 16 Q-12 14 3 11Z', monster ? '#ff8a72' : skin);
          else if (f.nose === 'big') g += figE(0, 8, 5, 4, kTint(skin, -0.05)) + figO(-1.4, 6.6, 1.4, 1, '#fff', 0.7);
        }
      }
      var crown = '#ffd76a';
      switch (f.hat) {
        case 'straw': g += figP('M-33 -10 Q-12 -17 0 -37 Q12 -17 33 -10 Q0 -19 -33 -10Z', '#ffd584') + figS('M-12 -21 Q0 -25 12 -21', soft, 3.4); break;
        case 'point': g += figP('M-18 -18 Q-6 -27 4 -40 Q18 -43 22 -32 Q13 -34 12 -29 Q13 -22 18 -18Z', K.F2) + figE(0, -17, 31, 6, K.F2) + figS('M-16 -21 Q0 -25 16 -21', crown, 3.4) + wngSpark(1, -29, 4, crown); break;
        case 'crown': g += figP('M-14 -18 L-17 -35 L-7 -28 L0 -39 L7 -28 L17 -35 L14 -18 Q0 -23 -14 -18Z', crown) + figO(0, -25, 2.6, 3, '#ff6b7a') + figO(-8, -23, 1.8, 1.8, '#7ad8ff') + figO(8, -23, 1.8, 1.8, '#7ad8ff'); break;
        case 'cap': g += figP('M-21 -14 Q-20 -35 0 -34 Q20 -35 21 -14 Q0 -23 -21 -14Z', soft) + figS('M-22 -14 Q0 -24 22 -14', CREAM, 4) + figE(0, -34, 4, 4, crown); break;
        case 'redcap': g += figP('M-20 -14 Q-16 -38 4 -42 Q20 -40 26 -28 Q14 -32 12 -22 L21 -14 Q0 -22 -20 -14Z', '#e0344a') + figS('M-22 -14 Q0 -24 22 -14', CREAM, 3); break;
        case 'gat': g += figP('M-13 -17 L-11 -34 Q0 -38 11 -34 L13 -17Z', '#6a5872') + figE(0, -17, 33, 5.5, '#6a5872') + figS('M-12 -22 Q0 -19 12 -22', soft, 2.6) + figS('M-25 -13 Q-22 24 0 27 Q22 24 25 -13', '#e8a81c', 1, 0.8); break;
        case 'veil': g += '<path d="M-26 -12 Q0 -40 26 -12 L34 34 Q26 30 22 32 Q30 -16 0 -16 Q-30 -16 -22 32 Q-26 30 -34 34Z" fill="#fff" opacity=".85" stroke="' + INK + '" stroke-width="1.2"/>'; break;
        case 'helm': g += figHorns('bull') + figP('M-27 -4 Q-28 -30 0 -30 Q28 -30 27 -4 Q14 -16 4 -14 L0 -8 L-4 -14 Q-14 -16 -27 -4Z', '#ffd76a') + figS('M0 -27 V-15', '#fff8dc', 3); break;
        case 'wing': g += figP('M-27 -4 Q-28 -30 0 -30 Q28 -30 27 -4 Q14 -14 0 -14 Q-14 -14 -27 -4Z', '#dfe6ee') + figP('M-24 -16 Q-40 -30 -36 -10 Q-30 -12 -26 -10Z M24 -16 Q40 -30 36 -10 Q30 -12 26 -10Z', '#fff', 1.1); break;
        case 'bowler': g += figP('M-16 -18 Q-16 -38 0 -38 Q16 -38 16 -18Z', '#3a3044') + figE(0, -18, 26, 5, '#3a3044') + figS('M-15 -22 H15', RED, 2); break;
        case 'tophat': g += figP('M-14 -18 L-13 -46 H13 L14 -18Z', '#3a3044') + figE(0, -18, 25, 5, '#3a3044') + figS('M-13 -24 H13', '#c8a0e0', 3); break;
        case 'turban': g += figP('M-26 -6 Q-30 -34 0 -36 Q30 -34 26 -6 Q12 -16 0 -14 Q-12 -16 -26 -6Z', '#fff4e0') + figS('M-22 -18 Q0 -30 22 -20 M-24 -10 Q0 -24 24 -12', '#e8d0a8', 1.4) + figE(0, -22, 3.4, 4, '#ff6b7a', 1); break;
        case 'hood2': g = figE(0, -1, 32, 30, '#6a5872') + g; break;
        case 'leafhat': g += figP('M-26 -12 Q-10 -40 0 -44 Q10 -40 26 -12 Q0 -22 -26 -12Z', LEAF) + figS('M0 -42 V-18 M-12 -30 L0 -20 M12 -30 L0 -20', '#5a9a4a', 1); break;
        case 'kerchief': g += figP('M-27 -2 Q-30 -30 0 -30 Q30 -30 27 -2 Q20 -18 0 -18 Q-20 -18 -27 -2Z', RED) + [[-14, -20], [0, -24], [14, -20], [-8, -12], [8, -12]].map(function (p) { return figO(p[0], p[1], 1.6, 1.6, '#fff'); }).join('') + figP('M22 4 l10 6 l-4 4Z', RED, 1); break;
        case 'feathers': g += [-16, -8, 0, 8, 16].map(function (x, i) { return '<g transform="rotate(' + x * 1.6 + ' ' + x + ' -18)">' + figP('M' + x + ' -16 Q' + (x - 5) + ' -32 ' + x + ' -44 Q' + (x + 5) + ' -32 ' + x + ' -16Z', i % 2 ? '#ffd76a' : '#ff6b7a', 1.1) + '</g>'; }).join('') + figS('M-22 -16 Q0 -24 22 -16', '#4ab0a0', 4); break;
        case 'ice': g += figP('M-20 -16 L-18 -32 L-10 -24 L-4 -40 L2 -24 L10 -34 L14 -24 L20 -30 L20 -16 Q0 -22 -20 -16Z', '#dff4ff') + figS('M-4 -36 V-24 M10 -30 V-22', '#fff', 1.2); break;
        case 'pot': g += figP('M-20 -16 Q-22 -32 -14 -34 H14 Q22 -32 20 -16Z', '#8a8a9a') + figE(0, -34, 15, 3, '#6a6a7a') + figS('M-22 -26 h-4 M22 -26 h4', '#6a6a7a', 3); break;
        case 'mitre': g += figP('M-16 -18 L-14 -38 Q0 -48 14 -38 L16 -18 Q0 -24 -16 -18Z', '#fff4e0') + figS('M0 -44 V-20 M-10 -30 H10', GLD, 2); break;
        case 'band': g += figS('M-26 -10 Q0 -20 26 -10', RED, 4) + figE(0, -15, 3, 3, GLD, 0.8); break;
        case 'jinggu': g += figS('M-26 -10 Q0 -20 26 -10', GLD, 3.4); break;
        case 'sedge': g += figP('M-34 -12 Q0 -42 34 -12 Q0 -18 -34 -12Z', '#e8c48a') + figS('M-24 -16 L0 -34 M24 -16 L0 -34 M-12 -14 L0 -34 M12 -14 L0 -34', '#c8a060', 0.9); break;
        case 'ribbon': g += figP('M14 -22 q10 -10 14 -2 q-4 6 -14 2Z M14 -22 q-2 -14 -10 -10 q0 8 10 10Z', '#ff9ab8', 1.1) + figE(14, -22, 3, 3, '#ff6b9a', 0.8); break;
        case 'wreath': g += [-22, -14, -6, 2, 10, 18].map(function (x) { return figE(x, -20 + Math.abs(x + 2) * 0.12, 4, 2.6, LEAF, 1); }).join(''); break;
        case 'lotus': g += figP('M-10 -22 Q-8 -34 0 -38 Q8 -34 10 -22 Z', '#ffc2dc') + figP('M-16 -20 Q-14 -30 -6 -30 L-4 -22Z M16 -20 Q14 -30 6 -30 L4 -22Z', '#ffd8e8', 1); break;
      }
      o += figG(hx, hy, hs, g);
    }
    if (over) o += arms + held + handsSvg;
    if (f.flame) o += K.flame(24, 108, 1.1) + K.flame(97, 104, 0.9) + K.flame(26, 58, 0.8, '#ffd76a');
    if (f.chains) o += figFlip([0, 1, 2, 3].map(function (i) { return '<ellipse cx="' + (83 + i * 4) + '" cy="' + (96 + i * 4.5) + '" rx="' + (i % 2 ? 2 : 3.4) + '" ry="3.6" fill="none" stroke="#c3cedd" stroke-width="2"/>'; }).join(''));
    if (f.fx) f.fx.split(',').forEach(function (k) { o += figFx(K, k); });
    var lean = +f.lean || 0;
    if (lean) o = '<g transform="rotate(' + lean + ' 60 ' + (lower === 'float' || pose === 'fly' ? 80 : 110) + ')">' + o + '</g>';
    if (f.shift) o = '<g transform="translate(' + f.shift + ' 0)">' + o + '</g>';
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
      if (f.shape === 'long') {
        o = (f.glow ? colAura(K.eye, 50, 0.22) : '') + K.p('M96 76 Q110 66 114 70 Q110 80 114 90 Q108 92 96 84 Z', C.a) + K.p('M8 78 C8 62 26 58 46 60 C72 62 92 68 100 78 C92 90 72 94 46 96 C26 98 8 94 8 78Z', C.b) + colS('M12 86 Q50 90 96 82 Q80 94 46 95 Q20 96 12 86Z', CREAM) + colShine(30, 66, 6) + K.p('M36 60 Q50 46 70 58 Q86 62 92 70 Z', C.a, 1.2);
        o += colL('M58 72 q4 4 8 0 M70 74 q4 4 8 0 M82 76 q3 3 6 0', 1.4, C.l);
        o += colFace(28, 74, 10, 5.4, f.teeth ? 'fang' : 'smile');
        return o + colWaves(104) + colBubbles([[104, 30, 3], [96, 22, 1.8]]);
      }
      if (f.shape === 'tall') {
        o += K.p('M88 74 Q102 62 108 66 Q104 76 108 86 Q102 90 88 80 Z', C.a) + K.p('M54 30 Q66 18 72 34 Z M54 112 Q66 124 72 108 Z', C.a, 1.2);
        o += K.p('M20 72 C30 50 50 30 60 30 C74 34 92 56 92 72 C92 88 74 110 60 112 C50 112 30 94 20 72 Z', C.b) + colL('M52 40 Q46 72 52 104 M66 38 Q60 72 66 106', 4, C.l, 0.8) + colShine(44, 48, 6);
        if (f.boat) o += K.p('M30 24 H70 Q66 32 56 32 H44 Q34 32 30 24 Z', '#e8b65a') + K.c(50, 14, 7, '#ff8a4a', 1.2) + colL('M50 24 V20', 1.4);
        return o + colFace(40, 70, 10, 5.4, 'smile') + colWaves(104) + colBubbles([[104, 30, 3], [98, 22, 1.8]]);
      }
      if (f.shape === 'round') {
        o += K.p('M84 70 Q98 60 104 64 Q100 74 104 84 Q98 88 84 78 Z', C.a);
        for (var sp = 0; sp < 10; sp++) { var an = sp / 10 * Math.PI * 2; o += K.p('M' + h(56 + Math.cos(an) * 30) + ' ' + h(72 + Math.sin(an) * 28) + ' L' + h(56 + Math.cos(an) * 38) + ' ' + h(72 + Math.sin(an) * 36) + ' L' + h(56 + Math.cos(an + 0.2) * 30) + ' ' + h(72 + Math.sin(an + 0.2) * 28) + ' Z', CREAM, 1.1); }
        o += K.c(56, 72, 31, C.b) + colS('M28 82 Q56 90 84 82 Q74 102 56 102 Q36 102 28 82Z', CREAM) + colShine(42, 54, 7);
        if (f.tree) o += colTube('M56 42 V22', 2.6, '#d9a066') + K.c(56, 18, 9, '#7ecb78', 1.2) + K.c(50, 14, 3, '#ffd76a', 0.8) + K.c(62, 16, 2.6, '#ffd76a', 0.8);
        return o + colFace(56, 72, 12, 6, 'o') + colWaves(104) + colBubbles([[12, 50, 3], [18, 40, 2]]);
      }
      o += K.p(body, C.b) + colS('M19 84 Q36 80 54 82 Q74 80 91 82 Q82 101 54 101 Q28 101 19 84Z', CREAM) + colShine(36, 51, 8);
      if (whale) o += colL('M40 95 q14 4 28 0 M46 89 q9 3 18 0', 1.2, '#e8b878');
      if (f.pat === 'scale') o += colL('M64 56 q6 5 12 0 M74 66 q6 5 12 0 M62 70 q6 5 12 0', 1.6, C.l);
      o += K.p('M72 80 Q88 76 90 90 Q80 94 70 86Z', C.a);
      if (k === 'shark') o += colL('M72 62 q3 5 0 10 M78 63 q3 5 0 9', 1.4);
      if (k === 'catfish') o += colPair(colL('M22 79 C10 76 8 88 14 96 M24 84 Q18 96 24 104', 2));
      if (f.skeleton) o += colL('M68 52 Q62 66 70 84 M78 56 Q73 68 80 82 M62 66 H90', 3.4, '#fff') + colFire(K, 98, 34, 0.6) + colFire(K, 20, 38, 0.55);
      if (f.horn) o += colGroup(40, 46, 1, f.horn === '1' ? K.p('M-6 0 L-5 -20 L5 -2Z', '#ffe09a') : K.p('M-12 2 Q-18 -14 -12 -14 Q-6 -10 -4 -2Z M8 -3 Q10 -16 16 -16 Q19 -8 16 0Z', '#ffe09a'));
      if (f.island) o += K.p('M34 46 Q42 28 56 34 Q66 26 74 36 Q84 36 82 48Z', '#a4dc8a') + colTube('M58 34 Q61 26 58 19', 2.6, '#d9a066') + K.p('M58 20 Q48 14 44 22 Q52 20 58 20 Q58 10 68 12 Q62 15 58 20 Q68 17 72 25 Q64 22 58 20Z', '#7ecb78', 1.1);
      if (whale && f.snout) o += K.p('M18 70 Q4 72 2 78 Q6 84 20 82 Z', C.b) + colL('M4 79 h12', 1.2);
      if (whale && f.spout) o += colL('M50 40 Q48 24 36 24 M50 40 Q54 22 66 24', 4, '#dff6ff') + colBubbles([[34, 30, 2.6], [68, 31, 2.6], [51, 18, 3]]);
      if (f.wing) o += K.p('M48 52 Q40 24 20 22 Q26 30 22 36 Q30 38 28 46 Q38 46 40 54 Z', '#e6f4ff') + colL('M44 50 Q36 34 24 26', 1.2, INK, 0.4);
      if (f.boat) o += K.p('M40 34 H80 Q76 42 66 42 H54 Q44 42 40 34 Z', '#e8b65a') + K.c(60, 24, 7, '#ff8a4a', 1.2) + colL('M60 34 V30', 1.4);
      if (f.world) o += K.c(56, 34, 12, '#8ec8f0', 1.4) + K.p('M48 30 Q54 24 58 30 Q62 36 56 40 Q50 38 48 30 Z M60 24 Q66 22 66 28 Z', '#a4dc8a', 1) + colShine(51, 28, 3);
      if (f.hat) o += K.p('M30 40 Q30 26 44 26 Q58 26 58 40 Z', '#fff4e0') + K.e(44, 40, 20, 4, '#fff4e0') + colL('M31 36 H57', 2, '#e8546a');
      if (f.tree) o += colTube('M58 42 V24', 2.6, '#d9a066') + K.c(58, 20, 9, '#7ecb78', 1.2) + K.c(52, 16, 3, '#ffd76a', 0.8) + K.c(64, 18, 2.6, '#ffd76a', 0.8);
      if (f.lure) o += colTube('M42 44 C40 24 22 20 18 32', 2, C.b) + colO(18, 36, 9, 9, K.eye, 0.4) + K.c(18, 36, 5, K.eye);
      o += colFace(39, 68, 13, 6, f.teeth ? 'fang' : 'smile');
      if (f.fly) o = '<g transform="translate(0 -14) rotate(-10 60 70)">' + o + '</g>' + colL('M100 80 h14 M96 90 h18', '#fff', 2.4, 0.85);
      if (f.big) o = '<g transform="translate(60 104) scale(1.12) translate(-60 -104)">' + o + '</g>';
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
      if (f.stele) o += K.p('M56 6 H76 Q80 6 80 12 V44 H52 V12 Q52 6 56 6 Z', '#d8d2c4', 1.4) + colL('M58 14 h16 M58 20 h16 M58 26 h12 M58 32 h16', 1.2, '#9a948a') + K.p('M50 44 H82 V48 H50 Z', '#b8b2a4', 1.2);
      if (f.sword) o += K.p('M12 66 L40 74 L41 78 L12 72 Z', '#e8eef8', 1.2) + colL('M38 70 v10', 2.6, GLD);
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
      if (f.loom) o += colL('M18 30 Q40 50 46 80 M102 30 Q80 50 74 80', 1, '#fff', 0.8) + '<g transform="translate(92 92)">' + PROP.spindle() + '</g>';
      o += K.e(60, 47, 22, 20.5, '#ffe9da') + K.p('M37 48 C34 14 86 14 83 48 Q72 44 68 32 Q58 44 37 48Z', HAIRC[f.hc] || '#6d5488') + colShine(50, 28, 6);
      if (f.loom) o += K.p('M40 30 Q60 18 80 30 Q72 24 60 24 Q48 24 40 30 Z', '#ffe08a', 1);
      o += colFace(60, 52, 10, 5, 'smile');
      return o + colL('M72 29 L90 18 M75 34 L94 29', 2, '#ffe09a') + K.c(90, 18, 3.4, C.a, 1.1) + K.c(94, 29, 2.8, C.a, 1.1);
    }
    if (f.pat === 'mark') o += K.p('M60 110 C48 103 48 96 54 96 Q59 96 60 100 Q61 96 66 96 C72 96 72 103 60 110Z', C.a, 1.1);
    if (f.head === 'bull') o += colPair(K.p('M44 46 Q24 44 22 26 Q32 36 48 38 Z', '#ffe09a')) + colPair(K.e(34, 58, 8, 5, C.b));
    o += K.e(60, 63, 26, 23, C.b) + colShine(47, 49, 6.5) + colPair(colO(50, 47, 2.4, 2.8, INK) + colO(44, 53, 1.6, 1.8, INK));
    return o + colFace(60, 66, 12, 6, 'fang');
  }

  /* spirits and objects that come alive */
  function spirit(K, f) {
    var o = '', k = f.kind || 'orb', i, a;
    /* v2.7.0 kinds that reuse a family with a different picture */
    if (k === 'omukade') { k = 'centipede'; f.mountain = true; } else if (k === 'willo') { k = 'wisp'; f.trail = true; } else if (k === 'ghostship') { k = 'ship'; f.lights = true; } else if (k === 'pocong') { k = 'sheet'; f.tie = true; }
    function ears(y, c) { return wngP(K, 'M30 ' + y + ' C8 ' + (y - 24) + ' 2 ' + (y - 2) + ' 14 ' + (y + 2) + ' Q10 ' + (y + 14) + ' 32 ' + (y + 12) + ' Z M90 ' + y + ' C112 ' + (y - 24) + ' 118 ' + (y - 2) + ' 106 ' + (y + 2) + ' Q110 ' + (y + 14) + ' 88 ' + (y + 12) + ' Z', c); }
    switch (k) {
      case 'wisp':
        if (f.trail) {
          o += wngGlow(70, 46, 34, K.eye) + wngLine('M14 108 Q30 96 22 84 Q14 70 34 70 Q52 70 50 58', K.eye, 2.4, 0.7) + [[16, 104], [24, 88], [30, 72], [46, 62]].map(function (p, n) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (1.6 + n * 0.5) + '" fill="#fff6d8"/>'; }).join('');
          o += wngP(K, 'M70 70 C56 70 52 58 58 48 Q62 40 66 34 Q70 26 78 22 Q74 32 80 38 C88 46 88 60 82 66 Q78 70 70 70 Z') + wngShine(62, 50, 4);
          return o + wngFace(70, 54, 7, 3.6, 'smile') + wngSpark(98, 96, 3) + wngSpark(100, 30, 2.6);
        }
        o += wngGlow(60, 70, 48, K.eye) + wngBlaze(22, 66, 0.8, K.acc) + wngBlaze(100, 54, 0.65, K.acc);
        o += wngP(K, 'M60 108 C34 108 24 90 30 72 C34 60 46 56 48 44 Q52 30 68 22 Q62 38 74 46 C88 56 96 68 92 84 C88 100 76 108 60 108 Z');
        o += wngFill('M60 103 C42 103 36 90 41 78 Q46 68 56 62 Q58 54 63 50 Q62 60 72 66 C82 74 86 84 80 94 Q74 103 60 103 Z', CREAM, 0.6) + wngShine(42, 68, 6);
        return o + wngFace(60, 80, 13, 6, 'open') + wngSpark(30, 36, 3.5) + wngSpark(96, 98, 3);
      case 'sheet':
        o += wngGlow(60, 64, 48, K.eye);
        if (f.tie) {
          o += wngP(K, 'M36 108 Q34 70 38 44 Q42 22 60 20 Q78 22 82 44 Q86 70 84 108 Q60 114 36 108 Z', '#fffdf6') + wngLine('M50 22 L60 12 L70 22 M60 12 V4', INK, 1.6) + wngP(K, 'M52 10 Q60 4 68 10 Q60 14 52 10 Z', '#fffdf6');
          o += wngLine('M38 62 Q60 68 82 62 M38 90 Q60 96 84 90', '#d8d2c4', 2.4) + wngE(K, 60, 44, 15, 15, '#ffe9da');
          return o + wngFace(60, 46, 6, 3.4, 'o') + wngLine('M12 100 q4 -6 8 0 M100 104 q4 -6 8 0', '#fff', 2, 0.8) + wngSpark(20, 30, 3.5);
        }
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
        if (f.lights) {
          o += wngGlow(60, 64, 52, '#bfe6ff') + wngTube('M44 84 V24 M78 84 V30', 2.4, '#d8d2e8');
          o += '<path d="M46 28 Q64 40 46 64 Z M80 34 Q96 46 80 70 Z" fill="#fff" fill-opacity=".55" stroke="' + INK + '" stroke-width="1.2"/>';
          o += wngP(K, 'M8 84 Q20 90 32 86 H100 Q110 84 114 76 Q112 106 82 106 H40 Q12 104 8 84 Z', '#eef0ff');
          for (i = 24; i < 104; i += 14) o += '<circle cx="' + i + '" cy="95" r="4.6" fill="#ffe28a" opacity=".45"/>' + wngE(K, i, 95, 3, 3, '#fff3a0');
          return o + wngFace(62, 58, 9, 4.2, 'o') + figFx(K, 'mist') + wngSpark(20, 30, 3) + wngSpark(104, 26, 3.4);
        }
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
        if (f.mountain) {
          o += wngP(K, 'M4 114 L44 36 L60 52 L74 30 L116 114 Z', '#a8c890') + wngP(K, 'M44 36 L50 48 L40 50 Z M74 30 L82 46 L68 44 Z', '#fff', 0.9);
          [[22, 106, 8], [38, 110, 8.6], [56, 108, 9], [74, 104, 9.4], [90, 96, 9.6], [100, 84, 10], [94, 70, 10.4], [78, 64, 11]].forEach(function (q, n) { o += wngTube('M' + (q[0] - 4) + ' ' + (q[1] + 6) + ' l-3 6 M' + (q[0] + 4) + ' ' + (q[1] + 6) + ' l3 6', 2.2, K.acc) + wngE(K, q[0], q[1], q[2], q[2], n % 2 ? K.F2 : K.F); });
          o += wngTube('M50 50 Q44 32 34 34 M66 48 Q70 30 80 30', 2.2, K.acc);
          return o + wngE(K, 58, 58, 20, 19) + wngShine(48, 48, 5) + wngFace(58, 58, 9, 4.6, 'fang');
        }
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
      case 'chaos':
        o += wngGlow(60, 66, 50, K.acc);
        for (var q = 0; q < 4; q++) o += wngTube('M' + (40 + q * 13) + ' 96 v12', 5, '#d9a066');
        o += wngP(K, 'M22 78 C14 56 32 34 54 38 C66 24 92 30 94 50 C110 58 106 86 88 92 C78 104 46 104 36 96 C20 98 14 86 22 78 Z', '#f2c46a');
        o += wngLine('M36 62 C44 50 60 52 62 64 C64 74 52 78 48 70 M70 46 C82 46 90 56 86 66 M38 84 Q60 92 84 80', '#fff', 2.6, 0.7) + wngShine(40, 48, 7);
        o += birdWing(K, 26, 60, 0.9, true) + birdWing(K, 94, 60, 0.9, false) + birdWing(K, 28, 80, 0.75, true) + birdWing(K, 92, 80, 0.75, false);
        return o + kBlush(44, 74, 6) + kBlush(76, 74, 6) + wngSpark(18, 30, 3.5) + wngSpark(104, 104, 3);
      case 'tall':
        o += wngGlow(60, 64, 50, K.acc);
        o += wngP(K, 'M46 112 Q44 70 46 40 Q48 12 60 10 Q72 12 74 40 Q76 70 74 112 Q67 106 60 112 Q53 106 46 112 Z', '#7a6aa8');
        o += wngTube('M47 60 Q30 72 28 92 M73 60 Q90 72 92 92', 4.5, '#7a6aa8') + wngShine(53, 22, 4);
        o += kEye(54, 30, 3.6) + kEye(66, 30, 3.6) + kMouth(60, 37, 6, 'o');
        return o + wngLine('M18 60 V24 M12 32 L18 24 L24 32 M102 60 V24 M96 32 L102 24 L108 32', '#fff', 2.2, 0.85);
      case 'umibozu':
        o += wngGlow(60, 62, 50, K.eye);
        o += wngP(K, 'M18 104 C14 46 40 18 60 18 C80 18 106 46 102 104 Z', '#5a5a7a') + wngShine(40, 34, 8);
        o += kEye(46, 60, 7) + kEye(74, 60, 7) + kBlush(36, 74, 6) + kBlush(84, 74, 6) + kMouth(60, 76, 12, 'o');
        o += colWaves(98) + wngP(K, 'M88 92 L104 92 L100 98 L92 98 Z', '#d9a066') + wngLine('M96 92 V80', INK, 1.2) + wngP(K, 'M96 80 L104 86 L96 88 Z', '#fff6e6');
        return o;
      case 'wisps':
        [[30, 74, 1.05], [90, 66, 0.95], [60, 100, 1.2], [48, 38, 0.8], [84, 30, 0.72]].forEach(function (p, n) {
          o += wngGlow(p[0], p[1] - 8 * p[2], 22 * p[2], K.eye) + wngBlaze(p[0], p[1] + 12 * p[2], p[2] * 1.3, n % 2 ? K.acc : '#8ad8ff');
          o += kEye(p[0] - 4 * p[2], p[1] - 2 * p[2], 2.6 * p[2]) + kEye(p[0] + 4 * p[2], p[1] - 2 * p[2], 2.6 * p[2]) + kMouth(p[0], p[1] + 3 * p[2], 4 * p[2], n % 2 ? 'open' : 'smile');
        });
        return o;
      case 'krasue':
        o += wngGlow(60, 52, 46, K.acc);
        o += wngTube('M60 70 Q50 86 58 98 Q66 110 56 116', 3.4, '#ff8fa6') + wngTube('M64 70 Q76 84 68 96', 2.6, '#ffb3c0');
        o += wngP(K, 'M56 96 C46 88 50 80 56 84 Q58 80 62 84 C68 80 70 88 56 96 Z', '#ff6b7a');
        o += wngP(K, 'M32 58 C28 20 92 20 88 58 Q90 76 80 80 Q60 72 40 80 Q30 76 32 58 Z', '#4a3a52');
        o += wngE(K, 60, 50, 22, 20, '#ffe9da') + wngP(K, 'M38 48 C36 22 84 22 82 48 Q70 40 66 32 Q56 42 38 48 Z', '#4a3a52') + wngShine(50, 34, 4);
        return o + wngFace(60, 54, 9, 4.4, 'smile') + wngSpark(22, 30, 3.5) + wngSpark(100, 90, 3);
      case 'medjed':
        o += wngGlow(60, 60, 48, '#fff');
        o += wngLine('M50 98 V110 M70 98 V110', INK, 3.4) + wngLine('M44 111 h8 M66 111 h8', INK, 3);
        o += wngP(K, 'M30 100 Q30 60 36 40 Q44 16 60 16 Q76 16 84 40 Q90 60 90 100 Q75 94 60 100 Q45 94 30 100 Z', CREAM) + wngShine(44, 32, 6);
        o += wngP(K, 'M40 50 Q60 34 80 50 Q60 64 40 50 Z', '#fff') + '<circle cx="60" cy="50" r="7" fill="' + INK + '"/><circle cx="62.5" cy="47.5" r="2.4" fill="#fff"/>';
        return o + wngLine('M40 50 Q60 34 80 50 M52 58 q-4 8 -10 8', INK, 2) + wngSpark(18, 30, 3.5) + wngSpark(102, 92, 3);
      case 'wind':
        o += wngGlow(60, 62, 48, K.eye);
        o += wngP(K, 'M16 64 C14 34 54 26 70 40 C82 50 76 66 62 64 C52 62 54 50 62 50 Q50 46 46 58 C44 74 66 80 82 72 C98 64 104 46 96 32 C114 44 110 82 80 92 C50 100 18 92 16 64 Z');
        o += wngLine('M8 100 h26 a5 5 0 1 0 -5 -5 M86 104 h22 M20 112 h30', '#fff', 2.4, 0.9) + wngShine(32, 46, 6);
        return o + wngFace(40, 70, 10, 5, 'o') + wngLine('M8 34 q8 -6 16 0 M98 18 q6 -4 12 0', '#fff', 2, 0.8);
      case 'dijiang':
        o += wngGlow(60, 64, 50, K.acc);
        o += birdWing(K, 32, 50, 1, true) + birdWing(K, 88, 50, 1, false) + birdWing(K, 32, 72, 0.9, true) + birdWing(K, 88, 72, 0.9, false);
        for (var j = 0; j < 3; j++) o += wngTube('M' + (44 + j * 16) + ' 92 v14', 3, '#ffc247') + wngTube('M' + (50 + j * 8) + ' 94 l-4 12', 2.4, '#ffc247');
        o += wngE(K, 60, 70, 30, 27, '#ff8a6a') + wngShine(46, 54, 7) + wngLine('M40 64 Q60 72 80 64 M38 78 Q60 86 82 78', '#fff', 1.6, 0.5);
        return o + wngSpark(20, 30, 3.5) + wngSpark(102, 28, 3) + wngSpark(18, 100, 2.6);
      case 'chonchon':
        o += wngGlow(60, 60, 48, K.eye);
        o += wngP(K, 'M38 56 C20 40 6 46 6 60 Q14 58 14 66 Q22 62 24 70 Q32 64 40 70 Z', K.F2) + wngP(K, 'M82 56 C100 40 114 46 114 60 Q106 58 106 66 Q98 62 96 70 Q88 64 80 70 Z', K.F2);
        o += wngE(K, 60, 62, 25, 23, '#ffe9da') + wngP(K, 'M36 60 C34 34 86 34 84 60 Q74 52 70 44 Q60 54 36 60 Z', '#4a3a52') + wngShine(48, 46, 4.4);
        return o + wngFace(60, 66, 10, 4.6, 'o') + wngLine('M54 86 q6 5 12 0', '#ff8fa6', 2) + wngSpark(30, 26, 3) + wngSpark(96, 96, 3);
      default:
        o += wngGlow(60, 66, 50, K.eye) + ears(52, K.acc);
        o += wngE(K, 40, 101, 8, 6, K.F2) + wngE(K, 80, 101, 8, 6, K.F2) + wngE(K, 60, 68, 34, 33) + wngShine(42, 50, 8);
        o += wngBlaze(60, 37, 0.65, K.eye) + wngSpark(22, 98, 3.5) + wngSpark(98, 100, 3);
        return o + wngFace(60, 68, 14, 6, 'open');
    }
  }

  /* ---- v2.7.0: more poses for serpents, birds, dragons, sea folk and spirits ---- */
  function colBody(K, C, f, d, w) {
    var s = '';
    if (f.crest === 'feather') s += '<path d="' + d + '" fill="none" stroke="#7ccf8a" stroke-width="' + h(w + 9) + '" stroke-dasharray="2.4 5" stroke-linecap="round"/>';
    s += colTube(d, w, C.b) + colL(d, h(w * 0.26), '#fff', 0.32);
    if (f.pat === 'band') s += '<path d="' + d + '" fill="none" stroke="' + C.a + '" stroke-width="' + w + '" stroke-dasharray="3 7"/>';
    else if (f.pat === 'spot') s += '<path d="' + d + '" fill="none" stroke="' + C.a + '" stroke-width="' + h(w * 0.46) + '" stroke-dasharray=".1 7" stroke-linecap="round"/>';
    else if (f.pat === 'diamond') s += '<path d="' + d + '" fill="none" stroke="' + kTint(C.a, -0.1) + '" stroke-width="' + h(w * 0.5) + '" stroke-dasharray="2.4 4.6"/>';
    else if (f.pat === 'zig') s += '<path d="' + d + '" fill="none" stroke="' + CREAM + '" stroke-width="' + h(w * 0.3) + '" stroke-dasharray="1 4" stroke-linecap="round"/>';
    return s;
  }
  function colExtra(K, C, f, x, y) {
    var o = '';
    String(f.acc || '').split(',').forEach(function (a) {
      if (a === 'coins') o += figFx(K, 'coins');
      else if (a === 'pearl') o += colO(x, y, 12, 12, K.eye, 0.4) + K.c(x, y, 7.5, kTint(K.eye, 0.2)) + colShine(x - 2.6, y - 3, 3);
      else if (a === 'sun') o += '<g transform="translate(' + x + ' ' + (y + 12) + ') scale(.9)">' + PROP.sun() + '</g>';
      else if (a === 'moon') o += '<g transform="translate(' + x + ' ' + (y + 12) + ') scale(.9)">' + PROP.moon() + '</g>';
      else if (a === 'bell') o += '<g transform="translate(' + x + ' ' + (y + 12) + ') scale(1.1)">' + PROP.bell() + '</g>';
      else if (a === 'egg') o += '<g transform="translate(' + x + ' ' + (y + 12) + ')">' + PROP.egg() + '</g>';
      else if (a === 'crown') o += K.p('M' + (x - 7) + ' ' + y + ' l-1 -8 l5 4 l3 -7 l3 7 l5 -4 l-1 8 Z', GLD, 1.2);
      else if (a === 'drip') o += figFx(K, 'drip') + figFx(K, 'bubbles');
      else if (a === 'bubbles') o += figFx(K, 'bubbles');
      else if (a === 'stars') o += figFx(K, 'stars');
      else if (a === 'smoke') o += figFx(K, 'smoke');
      else if (a === 'lotus') o += '<g transform="translate(' + x + ' ' + (y + 10) + ')">' + PROP.lotus() + '</g>';
      else if (a === 'cloud') o += colCloud(4, 100, 0.9) + colCloud(78, 104, 0.8);
      else if (a === 'bolt') o += figFx(K, 'bolt');
      else if (a === 'snow') o += figFx(K, 'snow');
      else if (a === 'skull') o += '<g transform="translate(' + x + ' ' + (y + 12) + ')">' + PROP.skull() + '</g>';
      else if (a === 'sake') o += [[16, 104], [104, 104]].map(function (p) { return K.p('M' + (p[0] - 9) + ' ' + (p[1] - 14) + ' h18 l2 16 h-22 Z', '#c8945a', 1.3) + K.e(p[0], p[1] - 14, 9, 2.6, '#f6e8c8', 1) + colL('M' + (p[0] - 10) + ' ' + (p[1] - 6) + ' h20', 1.6, '#e8546a'); }).join('');
      else if (a === 'reeds') o += [12, 20, 100, 108].map(function (x, n) { return colTube('M' + x + ' 116 Q' + (x + (n % 2 ? 3 : -3)) + ' 96 ' + x + ' ' + (80 + n * 3), 2, '#8fbf6a') + K.e(x, 78 + n * 3, 2.4, 6, '#a8744a', 1); }).join('');
      else if (a === 'gold') o += [[22, 108], [34, 112], [46, 110], [58, 114], [70, 111], [84, 113], [96, 109], [28, 104], [52, 106], [76, 106], [90, 104]].map(function (p) { return K.e(p[0], p[1], 6, 3.4, GLD, 1.1); }).join('') + K.p('M40 104 l3 -9 h6 l3 9 Z', '#ffe08a', 1.1) + '<path d="M90 98 l2 -6 l2 6 l-4 -3 h4 Z" fill="#fff"/>';
      else if (a === 'bulge') o += K.e(x, y, 16, 12, C.b) + colShine(x - 5, y - 5, 4) + colL('M' + (x - 8) + ' ' + (y + 2) + ' q8 4 16 0', 1.2, '#e8b878');
    });
    return o;
  }

  function serpent2(K, f) {
    var C = colPal(K), o = '', pose = f.pose, big = f.size === 'big', w = big ? 14 : 12, i;
    var head = { hood: f.hood, mane: f.mane, horn: f.horn, beak: f.beak, fin: !!f.fin, tongue: !f.beak && !f.fin }, R = big ? 25 : 22, hx = 60, hy = 40, rot = 0, top = '';
    if (f.glow) o += colAura(K.eye, 50, 0.22);
    if (f.fire) o += colAura('#ffb05a', 46, 0.2) + colFire(K, 15, 70, 1.1) + colFire(K, 105, 62, 1.1) + colFire(K, 98, 30, 0.7);
    var wing = f.wing ? colPair(K.p('M46 74 Q34 44 8 46 Q16 52 12 59 Q22 61 20 69 Q30 68 30 77 Q40 73 46 82Z', CREAM) + colL('M40 72 Q30 56 16 51', 1.2, INK, 0.4)) : '';
    switch (pose) {
      case 'wave':
        o += colBody(K, C, f, 'M106 98 Q96 80 86 96 Q76 112 66 96 Q56 80 46 96 Q38 108 30 98', w);
        o += colBody(K, C, f, 'M30 98 Q20 86 22 70 Q24 58 32 52', w + 2) + colWaves(100);
        if (f.fin) o += K.p('M70 82 Q76 70 80 84 Z M92 82 Q98 70 102 84 Z', C.a, 1.2);
        hx = 34; hy = 44; R = big ? 23 : 21; rot = -8;
        break;
      case 'rise':
        o += K.e(60, 104, 32, 10.5, C.b) + colL('M32 106 Q60 116 88 106', 5, CREAM) + colBody(K, C, f, 'M78 102 Q90 90 74 78 Q60 68 62 54', w + 3);
        o += colL('M66 98 Q80 88 70 80 Q62 74 63 62', 6, CREAM) + wing;
        hx = 61; hy = 40;
        break;
      case 'sky':
        o += colCloud(6, 96, 0.9) + colCloud(76, 100, 0.85) + wing + colBody(K, C, f, 'M14 108 Q16 82 40 86 Q66 92 64 70 Q62 52 80 48', w);
        o += colL('M18 102 Q22 88 40 90 Q60 94 60 72', 4, CREAM, 0.8);
        hx = 86; hy = 40; R = 21; rot = 10;
        break;
      case 'zig':
        o += wing + colBody(K, C, f, 'M12 106 Q26 92 40 104 Q54 116 68 102 Q80 90 92 100', w) + colBody(K, C, f, 'M92 100 Q104 92 98 74', w + 1);
        hx = 96; hy = 62; R = 21; rot = 8;
        break;
      case 'ring':
        o += colBody(K, C, f, 'M78 34 A34 34 0 1 1 42 36', w + 2) + colL('M44 92 Q60 102 78 94', 4, CREAM, 0.7);
        if (f.fin) o += K.p('M22 64 Q12 70 22 76 Z M98 64 Q108 70 98 76 Z', C.a, 1.2);
        o += K.p('M78 34 l8 -8 l2 8 l6 0 l-8 6 Z', C.a, 1.2);
        hx = 42; hy = 36; R = 20; rot = -20;
        break;
      case 'moon':
        o += '<circle cx="60" cy="42" r="22" fill="#fff3b8" opacity=".45"/>' + K.c(60, 42, 16, '#fff3b8', 1.4) + colO(54, 38, 3, 3, '#f2d68a') + colO(66, 48, 2, 2, '#f2d68a');
        o += colBody(K, C, f, 'M16 64 Q14 108 60 108 Q104 108 102 72 Q100 58 90 54', w + 2) + colWaves(104);
        if (f.fin) o += K.p('M30 92 Q20 96 30 102 Z M92 94 Q102 96 94 102 Z', C.a, 1.2);
        top = colTube('M16 64 Q12 56 18 50', w, C.b);
        hx = 88; hy = 42; R = 21; rot = -16;
        break;
      case 'tree':
        if (f.hill) o += K.p('M8 116 Q20 70 60 66 Q100 70 112 116 Z', '#a8d890') + colL('M30 96 q6 -4 12 0 M74 90 q6 -4 12 0', 1.2, '#7cb86a');
        else o += K.p('M52 116 L54 54 Q60 50 66 54 L68 116 Z', '#c8946a') + colL('M58 70 q2 8 0 16 M62 92 q-2 6 0 12', 1.1, '#9a6a4a') +
          K.p('M28 50 C12 50 14 28 32 28 C30 12 50 8 58 18 C66 6 90 12 86 28 C106 28 106 50 90 50 Q74 58 60 50 Q46 58 28 50 Z', '#8fcf7a') + colShine(40, 26, 6);
        if (f.acc && /apple/.test(f.acc)) o += [[34, 40], [80, 34], [62, 26], [46, 22]].map(function (p) { return K.c(p[0], p[1], 4.4, GLD, 1.2) + colO(p[0] - 1.4, p[1] - 1.4, 1.4, 1, '#fff', 0.8); }).join('');
        o += colBody(K, C, f, f.hill ? 'M20 110 Q60 120 96 104 Q108 94 90 86 Q60 76 34 84 Q22 90 36 96' : 'M90 112 Q44 104 46 92 Q48 80 76 80 Q88 74 76 66 Q66 60 50 64', w);
        hx = f.hill ? 38 : 44; hy = f.hill ? 72 : 58; R = 20; rot = -10;
        break;
      case 'knot':
        o += colBody(K, C, f, 'M18 104 Q60 120 86 98 Q104 80 82 66 Q60 54 44 72 Q32 90 60 96 Q84 100 92 82', w + 1);
        o += colL('M24 106 Q60 118 84 100', 4, CREAM, 0.7);
        hx = 92; hy = 60; R = 20; rot = 12;
        break;
    }
    var hd = colHead(K, C, hx, hy, R, head);
    o += rot ? '<g transform="rotate(' + rot + ' ' + hx + ' ' + hy + ')">' + hd + '</g>' : hd;
    o += top + colExtra(K, C, f, pose === 'moon' ? 60 : pose === 'tree' ? 98 : 24, pose === 'moon' ? 42 : pose === 'tree' ? 100 : 92);
    return o;
  }

  /* birds in other poses */
  function bird2(K, f) {
    var o = '', i, pose = f.pose, bat = f.wing === 'bat', W = '';
    var cx = 60, cy = 66, r = 26;
    function wingBig(x, y, s, far) {
      return '<g transform="translate(' + x + ' ' + y + ') scale(' + (far ? -s : s) + ' ' + s + ')">' + (bat ?
        wngP(K, 'M-2 4 C0 -24 26 -40 50 -34 Q42 -24 48 -14 Q34 -16 32 -4 Q22 -10 18 4 Q8 0 -2 4 Z', K.F2) :
        wngP(K, 'M-4 4 C2 -22 30 -40 52 -34 Q46 -28 54 -22 Q44 -20 50 -12 Q38 -12 42 -4 Q30 -6 30 2 Q14 0 -4 4 Z', K.F2) + wngLine('M4 -4 Q20 -22 44 -30 M8 0 Q24 -12 40 -14', '#fff', 1.6, 0.6)) + '</g>';
    }
    var tail = '';
    switch (f.tail) {
      case 'plume': [[96, 46, 98, 30], [112, 62, 101, 55], [112, 92, 101, 83]].forEach(function (q, n) { tail += wngPlume(K, 68, 78, q[0], q[1], q[2], q[3], n % 2 ? K.acc : kTint(K.acc, 0.4), true); }); break;
      case 'fire': [[95, 58, 1.2, 55], [101, 82, 1.4, 90]].forEach(function (q) { tail += '<g transform="rotate(' + q[3] + ' ' + q[0] + ' ' + q[1] + ')">' + wngBlaze(q[0], q[1] + 10, q[2]) + '</g>'; }); break;
      case 'fan': for (i = 0; i < 7; i++) { var a = Math.PI * (1 + i / 6); tail += wngE(K, h(60 + Math.cos(a) * 34), h(64 + Math.sin(a) * 33), 12, 12, i % 2 ? K.acc : K.F2); } break;
      case 'long': tail += wngPlume(K, 70, 80, 106, 78, 104, 54, K.acc) + wngPlume(K, 70, 84, 100, 112, 108, 96, K.acc); break;
      default: tail += wngP(K, 'M76 76 Q96 66 101 74 Q104 80 95 83 Q106 88 99 94 Q94 100 76 90 Z', K.F2);
    }
    switch (pose) {
      case 'fly':
        o += '<g transform="rotate(-8 60 66)">' + tail + wingBig(38, 66, 0.84, true) + wingBig(82, 66, 0.84, false) + '</g>';
        o += '<path d="M8 96 h16 M4 104 h22 M96 100 h18" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>';
        cy = 62; r = 25;
        break;
      case 'soar':
        o += tail + wingBig(44, 66, 1.02, true) + wingBig(76, 66, 1.02, false);
        cy = 66; r = 21;
        break;
      case 'stand':
        o += wngTube('M52 88 V110 M68 88 V110', 3.2, '#ffc247') + wngLine('M46 112 h10 M62 112 h10', '#ffc247', 3) + tail;
        o += birdWing(K, 37, 62, 0.85, true) + birdWing(K, 83, 62, 0.85, false);
        cy = 58; r = 26;
        break;
      case 'swim':
        o += tail + birdWing(K, 35, 76, 0.85, true) + birdWing(K, 85, 76, 0.85, false);
        cy = 74; r = 27;
        break;
      case 'nest':
        o += tail + birdWing(K, 35, 70, 0.85, true) + birdWing(K, 85, 70, 0.85, false);
        cy = 66; r = 27;
        break;
      case 'branch':
        o += wngTube('M4 104 Q60 96 116 106', 6, '#c98a54') + wngE(K, 104, 98, 6, 3.4, LEAF) + wngE(K, 14, 98, 5, 3, LEAF);
        o += tail + birdWing(K, 36, 70, 0.85, true) + birdWing(K, 84, 70, 0.85, false) + wngTube('M52 92 V100 M68 92 V100', 2.4, '#ffc247');
        cy = 66;
        break;
    }
    var heads = +(f.heads || 1);
    if (heads > 1) {
      o += wngE(K, cx, cy + 13, 24, 20) + wngFill(wngOval(cx, cy + 20, 13, 9), CREAM);
      o += wngBirdFace(K, f, cx - 28, cy - 10, 16) + wngBirdFace(K, f, cx + 28, cy - 10, 16) + wngBirdFace(K, f, cx, cy - 28, 17);
    } else {
      o += wngBirdFace(K, f, cx, cy, r) + wngFill(wngOval(cx, cy + r * 0.7, r * 0.45, r * 0.22), CREAM);
    }
    if (pose === 'swim') o += colWaves(96);
    if (pose === 'nest') o += K.p('M22 96 Q60 120 98 96 Q96 112 60 114 Q24 112 22 96 Z', '#c8945a') + colL('M28 100 q8 4 16 2 M52 104 q8 3 16 0 M74 102 q8 -2 16 -6', 1.2, '#9a6a3a') + K.p('M84 92 C84 84 92 82 94 88 C96 94 86 98 84 92 Z', '#fff8e6', 1.2);
    if (f.size === 'big') o = '<g transform="translate(60 66) scale(1.06) translate(-60 -66)">' + o + '</g>';
    var back = '';
    if (f.glow) back += wngGlow(60, 64, 52, K.eye) + wngSpark(18, 58, 4) + wngSpark(106, 34, 3.5);
    if (f.fire) back += wngGlow(60, 66, 50, K.acc) + wngBlaze(21, 98, 0.8);
    return back + o + (f.acc ? colExtra(K, colPal(K), f, 96, 96) : '');
  }

  /* western dragons, other poses */
  function wyrm2(K, f) {
    var C = colPal(K), pose = f.pose, heads = +(f.heads || 1), horn = f.horn === 'none' ? null : f.horn || '2', two = f.legs === '2', o = '';
    if (pose === 'fly') {
      o += colCloud(2, 98, 0.9) + colCloud(80, 102, 0.8);
      o += colPair(colGroup(46, 70, 1.5, K.p('M0 0 Q-6 -28 -36 -30 Q-31 -22 -34 -13 Q-25 -16 -22 -6 Q-14 -11 -11 0 Q-6 -3 0 8Z', C.a) + colL('M-3 -2 Q-12 -22 -31 -27', 1.3, INK, 0.5)));
      o += colTube('M70 92 C92 104 108 92 112 78', 9, C.b) + K.p('M110 82 Q104 70 112 66 Q118 72 114 82 Z', C.a);
      o += colTummy(K, C, 60, 82, 21, 17) + colPair(K.e(46, 96, 6, 4.4, C.b));
      o += colHead(K, C, 60, 48, 25, { horn: horn, muzzle: true });
      if (f.fire) o += colGroup(30, 64, 1, '<g transform="rotate(-110)">' + colFire(K, 0, 0, 1.1) + '</g>');
      return o;
    }
    if (pose === 'hoard') {
      o += colExtra(K, C, { acc: 'gold' }, 0, 0);
      o += colTube('M84 98 C104 104 110 86 100 78', 9, C.b) + K.p('M100 82 Q90 76 95 70 Q101 70 104 74 Q107 68 112 70 Q114 80 100 82Z', C.a);
      o += colPair(colWing(K, C, 44, 84, 0.8));
      o += K.p('M26 100 C24 82 96 80 94 100 C94 112 26 112 26 100 Z', C.b) + colO(60, 103, 22, 5, CREAM);
      o += colPair(K.e(32, 104, 7, 4.6, C.b)) + colHead(K, C, 46, 78, 22, { horn: horn, muzzle: true }) + K.e(70, 98, 5, 3.6, GLD, 1.1);
      if (f.fire) o += colFire(K, 14, 82, 0.7);
      return o;
    }
    if (pose === 'roar') {
      o += colPair(colWing(K, C, 46, 72, 1.1));
      o += colTube('M72 104 C98 114 112 98 102 86', 10, C.b) + K.p('M102 91 Q88 86 93 77 Q99 76 102 80 Q105 74 111 76 Q115 86 102 91Z', C.a);
      o += colTummy(K, C, 60, 88, 22, 22) + colPair(K.e(45, 108, 9, 5.6, C.b)) + colTube('M42 82 Q30 70 34 58', 6, C.b) + K.e(34, 56, 5, 5, C.b) + colTube('M78 82 Q90 76 92 66', 6, C.b) + K.e(92, 64, 5, 5, C.b);
      var hd = colHead(K, C, 58, 42, 25, { horn: horn, muzzle: true });
      o += '<g transform="rotate(-14 58 42)">' + hd + '</g>';
      o += '<g transform="translate(30 30) rotate(-140)">' + colFire(K, 0, 0, 1.3) + '</g>' + colO(26, 26, 10, 7, '#ffd27a', 0.6);
      return o;
    }
    if (pose === 'sleep') {
      o += K.p('M22 100 C20 80 98 78 100 98 C102 114 22 114 22 100 Z', C.b) + colO(60, 104, 28, 6, CREAM);
      o += colTube('M96 100 Q108 112 70 114 Q40 116 30 108', 9, C.b) + K.p('M30 104 Q22 100 24 110 Z', C.a, 1.2);
      o += colGroup(70, 88, 0.9, K.p('M0 0 Q-6 -28 -36 -30 Q-31 -22 -34 -13 Q-25 -16 -22 -6 Q-14 -11 -11 0 Q-6 -3 0 8Z', C.a) + colL('M-3 -2 Q-12 -22 -31 -27', 1.3, INK, 0.5), true);
      o += colHead(K, C, 40, 86, 21, { horn: horn, muzzle: true, sleep: true }) + figFx(K, 'zzz') + figFx(K, 'snow');
      return o;
    }
    if (pose === 'gnaw') {
      o += K.p('M0 112 Q20 100 40 106 Q60 96 80 104 Q100 98 120 108 V120 H0 Z', '#a88a6a') + colTube('M10 112 Q30 88 26 70 M50 112 Q56 92 70 84 M100 112 Q92 96 104 80', 6, '#c8a078');
      o += colTube('M84 100 C104 108 112 92 102 84', 9, C.b) + colPair(colWing(K, C, 44, 82, 0.82));
      o += colTummy(K, C, 62, 92, 22, 16) + colHead(K, C, 46, 74, 22, { horn: horn, muzzle: true }) + colTube('M30 86 Q20 92 14 88', 4, '#c8a078');
      return o;
    }
    return '';
  }

  /* eastern dragons, other poses: a long body curving through the clouds */
  function dragon2(K, f) {
    var C = colPal(K), pose = f.pose, o = colCloud(80, 22, 0.75) + colCloud(6, 30, 0.55), d;
    var opts = { horn: f.horn || 'antler', mane: true, muzzle: true, whisker: f.whisker !== 'none' };
    if (pose === 'long') d = 'M108 34 Q92 60 70 52 Q46 44 40 66 Q34 90 60 92 Q86 94 92 108';
    else if (pose === 'dive') d = 'M14 28 Q42 34 50 52 Q58 72 84 70 Q108 68 102 96';
    else if (pose === 'bell') d = 'M80 72 Q98 70 96 56 Q94 44 82 46';
    else d = 'M96 104 Q60 116 40 100 Q22 84 40 70 Q60 58 78 70';
    if (f.wing) o += colPair(K.p('M44 72 Q22 48 10 58 Q17 61 13 69 Q21 70 20 78 Q30 75 42 84Z', CREAM));
    if (pose === 'bell') {
      o += K.p('M34 112 Q34 84 60 80 Q86 84 86 112 Z', '#e8b65a') + colL('M38 100 h44 M40 92 h40', 2, '#c8922a') + K.c(60, 112, 4, '#c8922a', 1.2);
      o += colTube(d, 10, C.b);
    } else {
      o += colTube(d, 13, C.b) + colL(d, 4, CREAM, 0.8);
      o += '<path d="' + d + '" fill="none" stroke="' + C.a + '" stroke-width="18" stroke-dasharray="1.6 9" stroke-linecap="round" opacity=".9"/>';
      o += colTube(d, 13, C.b) + colL(d, 4, CREAM, 0.8);
    }
    var hx = pose === 'long' ? 28 : pose === 'dive' ? 22 : pose === 'bell' ? 58 : 88, hy = pose === 'long' ? 70 : pose === 'dive' ? 34 : pose === 'bell' ? 60 : 66;
    if (pose === 'long') o += colPair(K.e(50, 96, 5, 4, C.b)) + K.e(94, 44, 5, 4, C.b);
    if (pose === 'coil') o += K.e(48, 104, 6, 4.4, C.b) + K.e(72, 106, 6, 4.4, C.b);
    o += colHead(K, C, hx, hy, pose === 'bell' ? 22 : 21, opts);
    if (f.pearl) o += colO(pose === 'coil' ? 58 : 96, pose === 'coil' ? 86 : 96, 12, 12, K.eye, 0.4) + K.c(pose === 'coil' ? 58 : 96, pose === 'coil' ? 86 : 96, 7.5, kTint(K.eye, 0.2)) + colShine((pose === 'coil' ? 58 : 96) - 2, (pose === 'coil' ? 86 : 96) - 3, 3);
    if (f.fire) o += colFire(K, 16, 102, 1) + colFire(K, 104, 100, 0.85);
    o += colCloud(4, 104, 0.8) + colCloud(78, 108, 0.7);
    return o;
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
     vignette, and gold filigree in the four corners. With STYLE 'deco' (the
     default since v2.5.0) the art deco frame below replaces the filigree. */
  var STYLE = 'deco';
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
  /* v2.5.0 frame — art deco (the person picked D): a stepped metal border,
     fine double lines and a sunburst fan top and bottom. The metal changes
     with rarity and grows richer as it climbs: bronze (일반), silver (고급),
     gold (희귀), rose gold with rubies (영웅), radiant gold with sapphire
     light and a second fan ring (전설), and a full holographic prism with
     the most glints (신화). Keepsakes are pure gold. */
  var DECO = [
    { m: ['#5a3518', '#d9a172', '#fbe2c8', '#9c6235', '#e7b98d', '#6b4020'], line: '#ffe6cc', gem: '#c98b5a', glints: 2 },
    { m: ['#5d6670', '#dfe6ee', '#ffffff', '#8b96a3', '#eef3f8', '#6a7480'], line: '#ffffff', gem: '#bfe3ff', glints: 3 },
    { m: ['#9a6516', '#ffeaa8', '#fffaf0', '#d49a32', '#ffe08a', '#a06a18'], line: '#fff3c8', gem: '#ffd36a', glints: 4 },
    { m: ['#7a1f2e', '#ff9eb0', '#fff0f3', '#e0556e', '#ffc2cf', '#8c2638'], line: '#fff0ea', gem: '#ff4d6d', glints: 5 },
    { m: ['#8a5a0c', '#fff0b0', '#ffffff', '#f2b630', '#fff4c8', '#3a6fd8'], line: '#ffffff', gem: '#4a8dff', glints: 6, ring: true },
    { m: ['#ff7aa8', '#ffe27a', '#8ff0c0', '#7ac8ff', '#c9a2ff', '#ff9ad0'], line: '#ffffff', gem: '#ffffff', glints: 8, ring: true, holo: true }
  ];
  /* the stepped outline at inset b with steps of k: used three times, shrinking inwards */
  function stepPath(b, k) {
    var L = b, T = b, R = 120 - b, B = 168 - b;
    return 'M' + h(L) + ' ' + h(T + 2 * k) + ' H' + h(L + k) + ' V' + h(T + k) + ' H' + h(L + 2 * k) + ' V' + h(T) + ' H' + h(R - 2 * k) + ' V' + h(T + k) + ' H' + h(R - k) + ' V' + h(T + 2 * k) + ' H' + h(R) +
      ' V' + h(B - 2 * k) + ' H' + h(R - k) + ' V' + h(B - k) + ' H' + h(R - 2 * k) + ' V' + h(B) + ' H' + h(L + 2 * k) + ' V' + h(B - k) + ' H' + h(L + k) + ' V' + h(B - 2 * k) + ' H' + h(L) + ' Z';
  }
  /* slim: the frame drawn round a whole playing card (its name plate needs room),
     otherwise the wide frame inside a full picture (pack, mini games) */
  function decoFrame(card, slim) {
    var id = card.id, tier = card.keep ? 2 : (card.tier || 0), P = DECO[tier], o = '', i;
    var b = slim ? 3.6 : 6, k = slim ? 3.6 : 6, fr = slim ? 11 : 16;
    var stops = P.m.map(function (col, j) { return '<stop offset="' + (j / (P.m.length - 1)).toFixed(2) + '" stop-color="' + col + '"/>'; }).join('');
    var defs = '<linearGradient id="cfm' + id + '" x1="0" y1="0" x2="1" y2="1"' + (P.holo ? ' gradientTransform="rotate(8)"' : '') + '>' + stops + '</linearGradient>';
    if (P.holo) defs += '<linearGradient id="cfh' + id + '" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".75"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient>';
    var G = 'url(#cfm' + id + ')', band = 'M0 0H120V168H0Z ' + stepPath(b, k);
    o += '<path d="' + band + '" fill="' + G + '" fill-rule="evenodd"/>';
    if (P.holo) o += '<path d="' + band + '" fill="url(#cfh' + id + ')" fill-rule="evenodd"/>';
    o += '<path d="' + stepPath(b + (slim ? 1.6 : 3), k) + '" fill="none" stroke="' + P.line + '" stroke-width=".7"/>' +
      (slim ? '' : '<path d="' + stepPath(b + 6, k) + '" fill="none" stroke="' + G + '" stroke-width="' + (tier >= 3 ? 1.3 : 0.9) + '"/>') +
      '<rect x=".6" y=".6" width="118.8" height="166.8" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1"/>';
    /* from 영웅 up, small studs run along the side bands */
    if (tier >= 3) for (i = 0; i < 9; i++) { var y = 34 + i * 12.5; o += '<circle cx="' + (b / 2) + '" cy="' + h(y) + '" r="' + (slim ? 0.8 : 1) + '" fill="' + P.line + '"/><circle cx="' + (120 - b / 2) + '" cy="' + h(y) + '" r="' + (slim ? 0.8 : 1) + '" fill="' + P.line + '"/>'; }
    function fan(cx, cy, dir) {
      var f = '', n = tier >= 4 ? 12 : 8, r = tier >= 4 ? fr + 2 : fr;
      for (var j = 0; j <= n; j++) { var an = Math.PI * (j / n), x = cx + Math.cos(an) * r, yy = cy + dir * Math.sin(an) * r; f += 'M' + cx + ' ' + cy + ' L' + h(x) + ' ' + h(yy) + ' '; }
      var arc = function (rr, w) { return '<path d="M' + h(cx - rr) + ' ' + cy + ' A' + rr + ' ' + rr + ' 0 0 ' + (dir > 0 ? 0 : 1) + ' ' + h(cx + rr) + ' ' + cy + '" fill="none" stroke="' + G + '" stroke-width="' + w + '"/>'; };
      return '<path d="' + f + '" stroke="' + G + '" stroke-width="1.1"/>' + arc(r, 1.4) + (P.ring ? arc(r + 4, 0.9) : '') +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + (tier >= 4 ? 4.4 : 3.6) + '" fill="' + P.gem + '" stroke="' + G + '" stroke-width="1.4"/><circle cx="' + (cx - 1.2) + '" cy="' + h(cy + dir * 1.2) + '" r="1.1" fill="#fff"/>';
    }
    o += fan(60, b, 1) + fan(60, 168 - b, -1);
    /* jewels at the steps from 희귀 up */
    if (tier >= 2) [[b + k, b + 2 * k], [120 - b - k, b + 2 * k], [b + k, 168 - b - 2 * k], [120 - b - k, 168 - b - 2 * k]].forEach(function (c) { o += '<path d="M' + h(c[0]) + ' ' + h(c[1] - 3) + ' l2.6 3 l-2.6 3 l-2.6 -3 Z" fill="' + P.gem + '" stroke="' + P.line + '" stroke-width=".6"/>'; });
    var spots = [[b, 60, 4], [120 - b, 110, 3.6], [b + 2 * k, b, 3], [120 - b - 2 * k, 168 - b, 3.4], [120 - b, 40, 3], [b, 128, 3.2], [40, 168 - b, 2.8], [80, b, 2.8]];
    /* each glint is its own group so the page can make it twinkle (see .cgl in style.css) */
    for (i = 0; i < P.glints; i++) { var g = spots[i]; o += '<g class="cgl" style="--d:' + (i * 0.37).toFixed(2) + 's">' + star4(g[0], g[1], g[2] * 1.7, '#fff', 0.35) + star4(g[0], g[1], g[2], '#fff') + '</g>'; }
    return { defs: defs, body: o };
  }
  /* frame(card) → the slim frame alone, laid over a whole playing card */
  function frame(card) {
    var fr = decoFrame(card, true);
    return '<svg class="mc-framesvg" viewBox="0 0 120 168" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>' + fr.defs + '</defs>' + fr.body + '</svg>';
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
    /* 'card': the picture inside a playing card, whose frame is laid over the whole card (frame()) */
    var top = style === 'deco' ? decoFrame(card) : { defs: '', body: '' };
    if (style === 'deco' || style === 'card') dr.body = dr.body.replace(/<path d="M3 30[\s\S]*$/, '');   /* the frame replaces the corner filigree */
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

  var API = { draw: draw, back: back, frame: frame, feats: feats, ARCH: ARCH, mulberry32: mulberry32, REGION_BG: REGION_BG, setStyle: function (v) { STYLE = v; } };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.MMArt = API;
})(typeof window !== 'undefined' ? window : this);
