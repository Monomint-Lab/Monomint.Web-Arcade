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
  function head(K, type, x, y, s) {
    s = s || 1;
    var o = '';
    function R(d) { return bstR(d, x, y, s); }
    function P(d, fill) { return K.p(R('M' + d + ' Z'), fill, 1.1); }
    function S(d, fill, op) { return '<path d="' + R('M' + d + ' Z') + '" fill="' + fill + '" opacity="' + op + '"/>'; }
    function D(d, w) { return '<path d="' + R('M' + d) + '" fill="none" stroke="#1d0b0c" stroke-width="' + h((w || 0.9) * s) + '" stroke-linecap="round" opacity=".75"/>'; }
    function nose(px, py, rx) { return '<ellipse cx="' + h(x + px * s) + '" cy="' + h(y + py * s) + '" rx="' + h(rx * s) + '" ry="' + h(rx * 0.75 * s) + '" fill="#1d0b0c"/><circle cx="' + h(x + (px - 0.6) * s) + '" cy="' + h(y + (py - 0.7) * s) + '" r="' + h(0.6 * s) + '" fill="#fff" opacity=".7"/>'; }
    function fang(px, py) { return S(px + ',' + py + ' L' + (px + 1.3) + ',' + (py + 4) + ' L' + (px + 3) + ',' + py, '#fffaf0', 1); }
    var cream = '#fff4dc', dark = '#1d0b0c';
    var eye = [x - 2 * s, y - 3 * s], top = [x + 2 * s, y - 10 * s];
    switch (type) {
      case 'canine':
        o += P('2,-9 Q4,-20 12,-22 Q14,-12 11,-6', K.F2);
        o += P('11,-6 Q10,-12 2,-12 Q-8,-12 -11,-4 Q-17,-3 -22,0 Q-23,6 -16,7 Q-8,12 3,11 L8,14 L9,9 L16,9 L13,4 L18,0 Q14,-2 11,-6');
        o += P('-7,-9 Q-8,-18 -3,-22 Q4,-17 5,-10');
        o += S('-4,-11 Q-5,-16 -3,-18 Q1,-15 2,-11', '#6d1f24', 0.75);
        o += S('-22,1 Q-14,-1 -7,3 Q0,6 8,3 Q4,11 -5,10 Q-12,9 -16,7 Q-22,6 -22,1', cream, 0.85);
        o += D('-20,4.5 Q-13,8.5 -5,5') + fang(-15, 6) + nose(-21, 0.5, 2.6);
        eye = [x - 4 * s, y - 3 * s]; top = [x + 2 * s, y - 13 * s];
        break;
      case 'horse':
        o += P('5,-12 Q7,-20 12,-22 Q13,-15 10,-10', K.F2);
        o += P('11,-10 Q4,-16 -4,-11 Q-12,-6 -18,3 Q-21,11 -13,12 Q-6,12 -1,7 Q8,10 14,3 Q16,-4 11,-10');
        o += P('-2,-11 Q-3,-19 2,-22 Q6,-17 6,-12');
        o += S('0,-14 L2,-18 L4,-13', '#6d1f24', 0.75);
        o += S('-17,2 Q-10,-1 -7,4 Q-4,9 -12,11 Q-21,11 -17,2', cream, 0.8);
        o += D('-18.5,8 Q-13,10 -9,8') + nose(-15.5, 3.5, 1.5);
        o += P('1,-13 Q-6,-12 -9,-4 Q-3,-8 0,-5 Q0,-9 6,-11', K.F2);
        eye = [x - 2 * s, y - 4 * s]; top = [x + 2 * s, y - 14 * s];
        break;
      case 'bull':
        o += P('8,-8 Q18,-14 22,-8 Q18,-2 11,-2', K.F2);
        o += P('12,-8 Q5,-16 -8,-11 Q-14,-6 -17,2 Q-19,12 -8,12 Q4,13 12,7 Q16,1 12,-8');
        o += S('-16,2 Q-7,-2 -3,5 Q-3,12 -10,11 Q-19,11 -16,2', cream, 0.82);
        o += nose(-13.5, 3.5, 1.6) + nose(-7, 4, 1.4) + D('-13,8.5 Q-9,10.5 -5,8.5') + D('-4,-13 q2 4 4 0 q2 4 4 0', 1);
        eye = [x - 4 * s, y - 4 * s]; top = [x, y - 12 * s];
        break;
      case 'boar':
        o += P('2,-10 L9,-21 L11,-8', K.F2);
        o += P('12,-10 L8,-15 L5,-11 L2,-16 L-1,-10 Q-10,-8 -19,-1 L-20,8 Q-6,14 12,8 Q17,-1 12,-10');
        o += '<ellipse cx="' + h(x - 20 * s) + '" cy="' + h(y + 3.5 * s) + '" rx="' + h(3 * s) + '" ry="' + h(5 * s) + '" fill="#d98c86" stroke="' + dark + '" stroke-width=".7"/>' + nose(-21, 2, 0.9) + nose(-20.5, 5.5, 0.9);
        o += D('-18,9 Q-10,10 -4,6');
        o += S('-13,8 Q-21,4 -18,-6 Q-16,2 -9,6', '#fff8e8', 1);
        eye = [x - 4 * s, y - 3 * s]; top = [x + 1 * s, y - 12 * s];
        break;
      case 'bird':
        o += K.c(x, y, 9 * s, undefined, 1.1) + P('-7,-4 Q-16,-3 -22,2 L-7,5', '#f4b844') + D('-20,2 L-7,1', 0.7);
        eye = [x - 2 * s, y - 2 * s]; top = [x + 1 * s, y - 9 * s];
        break;
      case 'hook':
        o += P('2,-8 Q12,-16 19,-13 Q12,-8 17,-5 Q12,-2 8,-2', K.F2);
        o += K.c(x, y, 10 * s, undefined, 1.1) + S('-9,3 Q0,3 6,8 Q-2,12 -9,3', cream, 0.75);
        o += P('-6,-6 Q-19,-7 -18,6 Q-14,1 -7,4', '#f4b844') + D('-15,0 L-7,0', 0.7);
        eye = [x - 1 * s, y - 2 * s]; top = [x + 1 * s, y - 9 * s];
        break;
      case 'human':
        o += K.c(x, y, 9 * s, undefined, 1.1) + D('-7,0.5 L-8,2.5', 0.7) + D('-7,4.5 Q-4,6.5 -1,4.5', 0.8);
        eye = [x - 4 * s, y - 1 * s]; top = [x, y - 9 * s];
        break;
      case 'ape':
        o += K.c(x + 9 * s, y - 2 * s, 4.5 * s, K.F2, 1) + K.c(x, y, 12 * s, undefined, 1.1);
        o += S('-4,-8 Q2,-10 2,-2 Q4,9 -5,10 Q-14,10 -13,2 Q-13,-9 -4,-8', cream, 0.82);
        o += nose(-9, 2, 0.9) + nose(-6, 2, 0.9) + D('-11,5.5 Q-6,8.5 -1,4.5') + D('-8,-12 q4 -4 6 -1 q3 -4 7 0', 1.1);
        eye = [x - 4 * s, y - 3 * s]; top = [x, y - 11 * s];
        break;
      case 'reptile':
        o += P('4,-8 L14,-15 L11,-6 L19,-5 L12,1', K.F2);
        o += P('12,-8 Q4,-13 -5,-10 Q-8,-5 -14,-5 Q-25,-4 -24,2 L-7,3 L-21,7 Q-12,11 -2,9 Q12,9 12,-8');
        o += S('-19,7.5 Q-8,6 6,4 Q2,10 -10,9.5', cream, 0.6);
        o += fang(-20, 2) + fang(-13, 2.5) + nose(-20.5, -1.5, 0.9) + D('-7,-8 Q-2,-12 3,-9', 1);
        eye = [x - 2 * s, y - 5 * s]; top = [x + 2 * s, y - 11 * s];
        break;
      default: // cat
        o += P('1,-11 Q5,-21 12,-21 Q14,-12 10,-6');
        o += P('10,-10 Q-2,-17 -13,-9 Q-18,-3 -16,1 L-21,5 L-15,6 L-17,10 Q-5,15 7,11 L13,12 L12,7 L18,5 L13,2 Q16,-5 10,-10');
        o += P('-14,-8 Q-16,-18 -12,-22 Q-5,-19 -3,-13');
        o += S('-12,-12 L-11.5,-18 L-6,-13', '#6d1f24', 0.75) + S('4,-13 L10,-18 L9,-10', '#6d1f24', 0.75);
        o += S('-16,2 Q-11,-1 -8,2 Q-3,-1 0,5 Q-2,12 -11,11 Q-17,9 -16,2', cream, 0.88);
        o += nose(-10, 2.5, 1.7) + D('-13,6 Q-11.5,8 -10,5 Q-8,8 -5.5,6') + K.l(R('M-13,5 L-23,3 M-13,7 L-22,10 M-3,4 L7,2'), 0.6, 0.85);
        eye = [x - 7 * s, y - 4 * s]; top = [x - 2 * s, y - 13 * s];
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

  /* every "x,y" in a path string → scaled and moved to (x0,y0) */
  function bstR(d, x0, y0, s) { return d.replace(/(-?[\d.]+),(-?[\d.]+)/g, function (_, a, b) { return h(x0 + a * s) + ' ' + h(y0 + b * s); }); }
  /* flat shading shape / dark inner line for beasts */
  function bstS(d, fill, op) { return '<path d="' + d + '" fill="' + fill + '" opacity="' + op + '"/>'; }
  function bstD(d, w, op) { return '<path d="' + d + '" fill="none" stroke="#1d0b0c" stroke-width="' + w + '" stroke-linecap="round" opacity="' + (op || 0.45) + '"/>'; }
  /* a real eye: dark lid, coloured iris, pupil, two highlights */
  function bstEye(K, x, y, r, fierce) {
    function c(dx, dy, rr, fill, op) { return '<circle cx="' + h(x + dx * r) + '" cy="' + h(y + dy * r) + '" r="' + h(rr * r) + '" fill="' + fill + '"' + (op ? ' opacity="' + op + '"' : '') + '/>'; }
    function P(d) { return bstR(d, x, y, r); }
    var shape = P('M-1.35,0.15 Q-0.6,-1.35 0.5,-1.15 Q1.3,-0.8 1.45,' + (fierce ? -0.75 : -0.1) + ' Q0.9,1.15 -0.2,1.15 Q-1.1,1 -1.35,0.15 Z');
    return c(0, 0, 2, K.eye, '.2') + '<path d="' + shape + '" fill="#fffaf0" stroke="#1d0b0c" stroke-width="' + h(r * 0.35) + '" stroke-linejoin="round"/>' +
      c(-0.15, 0.05, 0.95, K.eye) + c(-0.15, 0.05, 0.95, '#3a1206', '.28') + c(-0.22, 0.1, fierce ? 0.42 : 0.58, '#160608') + c(-0.55, -0.38, 0.34, '#fff') + c(0.25, 0.48, 0.16, '#fff') +
      '<path d="' + (fierce ? P('M-1.7,-0.75 Q0,-1.35 1.75,-1.8') : P('M-1.5,0.1 Q-0.4,-1.75 1.7,-0.9')) + '" fill="none" stroke="#1d0b0c" stroke-width="' + h(r * 0.5) + '" stroke-linecap="round"/>';
  }
  /* one leg with a paw or hoof; kind: 0 front, 1 front raised, 2 hind */
  function bstLeg(K, x, y, kind, hoof, far) {
    function P(d) { return bstR(d, x, y, 1); }
    function Q(d) { return bstR(d, x + px, y + py, 1); }
    var d, px = -2, py = 33;
    if (kind === 2) { d = P('M-8,0 Q-13,14 0,21 Q4,25 -2,32 L6,34 Q15,25 11,19 Q17,7 8,-5'); px = 1; }
    else if (kind === 1) { d = P('M-5,0 Q-9,9 -19,12 Q-23,17 -18,24 L-11,23 Q-13,19 -9,19 Q3,18 9,6'); px = -15; py = 24; }
    else d = P('M-7,0 Q-7,14 -5,33 L3,33 Q2,18 9,6');
    var o = K.p(d + ' Z', far ? K.F2 : K.F, 1.1), foot;
    if (hoof) foot = K.p(Q('M-3.5,-2 L4,-2 L5,5 L-6,5 Z'), '#33211a', 1) + bstD(Q('M-0.5,1 l-.5 4'), 0.9, 0.9);
    else foot = K.p(Q('M-7,5 Q-8,-3 0,-3 Q7,-2 6,5 Z'), far ? K.F2 : K.F, 1.1) + bstD(Q('M-3.5,1.5 l-.5 3 M0.5,1.5 v3'), 0.9, 0.7);
    if (far) return o + foot + bstS(d + ' Z', '#000', 0.3);
    return o + bstS(Q('M-3,-4 q3 -3 7 0 l0 3 q-4 -2 -7 0 Z'), '#fff', 0.18) + foot;
  }
  /* a flame-shaped lock of hair from (x,y) toward angle a */
  function bstLock(K, x, y, a, L, w, fill) {
    function P(d, off) { return h(x + Math.cos(a + off) * d) + ' ' + h(y + Math.sin(a + off) * d); }
    return K.p('M' + h(x) + ' ' + h(y) + ' Q' + P(L * 0.7, -w) + ' ' + P(L, 0.22) + ' Q' + P(L * 0.55, w * 0.7) + ' ' + h(x) + ' ' + h(y) + ' Z', fill, 0.8);
  }
  function bstTail(K, f, ht, n) {
    var o = '', i, x = 95, y = 68;
    for (i = 0; i < n; i++) {
      var a = n === 1 ? -1.05 : -2.1 + i * (2.5 / (n - 1)), L = n > 4 ? 36 - (i % 2) * 4 : 32;
      var ux = Math.cos(a), uy = Math.sin(a);
      var P = function (along, side) { return h(x + ux * along - uy * side) + ' ' + h(y + uy * along + ux * side); };
      var ex = h(x + ux * L * 0.75), ey = h(y + uy * L * 0.75);
      if (f.tail === 'snake') {
        var sx = h(100 + i * 9), sy = h(34 + i * 10);
        o += K.tube('M' + x + ' ' + y + ' C' + (x + 24 + i * 3) + ' ' + (y + 2) + ' ' + (x - 2 + i * 6) + ' ' + h(+sy + 14) + ' ' + sx + ' ' + sy, 5) + K.e(sx, sy, 5.5, 4.2, K.F, 1) +
          bstEye(K, sx - 1.5, sy - 1, 1.2, true) + '<path d="M' + h(sx - 5) + ' ' + h(+sy + 1) + ' l-4 1 l-2 -2 m2 2 l-1.500 2.500" fill="none" stroke="#e0485a" stroke-width=".9"/>';
      } else if (f.tail === 'thin' || (!f.tail && ht === 'bull')) {
        var d = 'M' + x + ' ' + y + ' C' + (x + 20) + ' ' + (y + 2) + ' ' + (x + 6) + ' ' + (y - 26) + ' ' + (x + 17) + ' ' + (y - 29 + i * 10);
        o += K.tube(d, 2.8) + bstLock(K, x + 17, y - 29 + i * 10, -1.6, 13, 0.6, K.F2) + bstLock(K, x + 17, y - 29 + i * 10, -0.6, 10, 0.6, K.F);
      } else if (f.tail === 'fire') {
        o += K.tube('M' + x + ' ' + y + ' Q' + (x + 16) + ' ' + y + ' ' + (x + 15) + ' ' + (y - 14), 4) + K.flame(x + 14, y - 10, 1.5) + K.flame(x + 14, y - 12, 0.8, '#ffe28a');
      } else if (ht === 'horse' && n === 1) {
        for (var j = 0; j < 4; j++) o += bstLock(K, x, y - 2, -0.55 + j * 0.45, 34 - j * 2, 0.55, j % 2 ? K.F : K.F2);
        o += K.l('M97 68 Q112 62 119 76 M97 70 Q110 76 112 92', 0.8, 0.7);
      } else {
        var w = n > 4 ? 8 : 12;
        o += K.p('M' + P(0, -3) + ' C' + P(L * 0.35, -w) + ' ' + P(L * 0.8, -w) + ' ' + P(L, 3) + ' C' + P(L * 0.75, w * 0.8) + ' ' + P(L * 0.3, w * 0.7) + ' ' + P(0, 4) + ' Z', i % 2 ? K.F2 : K.F, 1.1) +
          bstS('M' + P(L, 3) + ' Q' + P(L * 0.84, -w * 0.7) + ' ' + P(L * 0.64, -w * 0.62) + ' L' + P(L * 0.72, -w * 0.1) + ' L' + P(L * 0.62, w * 0.05) + ' L' + P(L * 0.72, w * 0.5) + ' Q' + P(L * 0.9, w * 0.45) + ' ' + P(L, 3) + ' Z', '#fff4dc', 0.85) +
          K.l('M' + P(L * 0.15, 0) + ' Q' + P(L * 0.4, -3) + ' ' + h(ex) + ' ' + h(ey), 0.7, 0.55);
      }
    }
    return o;
  }

  /* four-legged beast, side view facing left */
  function beast(K, f) {
    var o = '', ht = f.head || 'cat', big = f.size === 'big' ? 1.08 : 1, hoof = f.feet === 'hoof', i, k;
    var pose = 0;
    for (i = 0; i < K.id.length; i++) pose += K.id.charCodeAt(i) * (i + 1);
    pose %= 3;
    if (f.wing) o += wings(K, f.wing, 62, 62, 1.15);
    o += bstTail(K, f, ht, +(f.tails || 1));
    if (f.legs === '8') o += bstLeg(K, 66, 72, 0, hoof, true) + bstLeg(K, 76, 71, 2, hoof, true);
    o += bstLeg(K, 56, 72, 0, hoof, true) + bstLeg(K, 95, 71, 2, hoof, true);
    var body = 'M30 70 Q31 55 48 55 Q62 60 75 57 Q93 51 101 65 Q106 81 92 87 Q80 90 68 85 Q56 93 43 88 Q29 83 30 70 Z';
    o += K.p(body);
    o += bstS('M33 80 Q45 90 56 86 Q62 83 68 80 Q80 90 102 75 Q101 85 92 87 Q80 90 68 85 Q56 93 43 88 Q36 86 33 80 Z', '#000', 0.26);
    o += bstS('M45 58 Q60 63 76 60 Q89 55 96 63 Q85 60 76 64 Q60 68 45 58 Z', '#fff', 0.24);
    if (f.pat === 'stripe') o += bstS('M52 57 Q58 68 50 78 Q54 67 48 57 Z M66 59 Q72 70 66 84 Q68 72 61 59 Z M80 56 Q86 66 80 76 Q82 66 75 58 Z M93 57 Q98 66 95 73 Q94 66 88 56 Z', '#1d0b0c', 0.7);
    if (f.pat === 'scale') { for (var r = 0; r < 3; r++) for (var q = 0; q < 6; q++) { var sx = 46 + q * 8 + (r % 2) * 4, sy = 62 + r * 7; o += bstD('M' + sx + ' ' + (sy + 1) + ' q4 6 8 0', 1, 0.4) + K.l('M' + sx + ' ' + sy + ' q4 5 8 0', 0.8, 0.7); } }
    if (f.pat === 'spot') { [[52, 64, 2.6], [66, 68, 3], [80, 63, 2.5], [60, 79, 2], [91, 66, 2.2], [74, 78, 1.8]].forEach(function (p) { o += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="#fff4dc" opacity=".7" stroke="#1d0b0c" stroke-width=".6"/>'; }); }
    if (f.pat === 'cloud') o += K.l('M52 70 q-1 -7 6 -6 q4 -6 9 0 q6 0 3 6 q-3 4 -6 0 M70 79 q0 -6 6 -5 q4 -5 8 0 q5 1 2 5', 1.3, 0.9);
    if (!f.pat) o += bstD('M54 66 q4 2 5 6 M62 63 q4 2 5 6 M66 75 q3 2 4 5', 0.9, 0.35);
    o += bstLeg(K, 85, 72, 2, hoof) + bstD('M76 79 Q74 66 85 63 Q95 62 99 72', 1, 0.5);
    var raised = pose && f.legs !== '8';
    o += bstLeg(K, 43, 73, raised ? 1 : 0, hoof);
    /* chest fluff */
    o += K.p('M31 63 Q27 76 36 87 L37 81 L42 86 L43 79 L49 81 Q48 70 49 60 Z', '#fff4dc', 0.7) + bstD('M36 73 q1 4 4 6 M42 71 q0 4 3 6', 0.8, 0.3);
    var heads = f.headless ? 0 : +(f.heads || 1);
    var spots = heads === 3 ? [[62, 31, 0.84], [27, 34, 0.84], [36, 58, 0.98]] : heads === 2 ? [[55, 32, 0.95], [32, 49, 1.08]] : [ht === 'horse' ? [35, 42, 1.25] : [37, 46, 1.27]];
    var fierce = !!f.horn || ht === 'boar' || ht === 'reptile' || ht === 'hook' || ht === 'bull';
    if (f.headless) o += K.p('M32 66 Q30 52 36 46 L48 44 Q48 56 52 60 Z') + K.e(42, 45, 6.5, 2.6, '#1d0b0c', 1) + K.flame(42, 46, 1.6) + K.flame(36, 48, 0.9, '#ffe28a');
    for (k = 0; k < heads; k++) {
      var hx = spots[k][0], hy = spots[k][1], hs = spots[k][2] * (heads === 1 ? big : 1), g = '', m;
      /* neck: fill, then only the two outer edges */
      var back = h(hx + 12) + ' ' + h(hy - 5), front = h(hx - 2) + ' ' + h(hy + 7);
      o += '<path d="M' + back + ' Q' + h((hx + 60) / 2 + 6) + ' ' + h((hy + 56) / 2) + ' 62 61 L40 76 Q30 70 ' + front + ' Z" fill="' + K.F + '"/>' +
        K.l('M' + back + ' Q' + h((hx + 60) / 2 + 6) + ' ' + h((hy + 56) / 2) + ' 62 60 M' + front + ' Q' + h(hx - 3) + ' ' + h(hy + 18) + ' 31 70', 1.1, 1);
      if (ht === 'horse') for (m = 0; m < 5; m++) o += bstLock(K, hx + 7 + m * 4.5, hy - 9 + m * 5, -0.35 + m * 0.12, f.mane === 'big' ? 24 : 18, 0.6, m % 2 ? K.F : K.F2);
      else if (f.mane) {
        var mr = (f.mane === 'big' ? 27 : 22) * hs / 1.3;
        for (m = 0; m < 11; m++) g += bstLock(K, hx + 2, hy, -2.3 + m * 0.48, mr, 0.6, K.F2);
        for (m = 0; m < 10; m++) g += bstLock(K, hx + 2, hy + 1, -2.05 + m * 0.48, mr * 0.72, 0.6, K.F);
      }
      var H = head(K, ht, hx, hy, hs);
      if (f.horn) g += horns(K, f.horn, H.top[0], H.top[1] + 2.5, hs * 0.85);
      g += H.svg;
      if (ht === 'human') g += K.p('M' + h(hx - 9 * hs) + ' ' + h(hy - 2 * hs) + ' Q' + h(hx - 8 * hs) + ' ' + h(hy - 14 * hs) + ' ' + h(hx + 3 * hs) + ' ' + h(hy - 11 * hs) + ' Q' + h(hx + 14 * hs) + ' ' + h(hy - 8 * hs) + ' ' + h(hx + 11 * hs) + ' ' + h(hy + 12 * hs) + ' Q' + h(hx + 5 * hs) + ' ' + h(hy) + ' ' + h(hx + 2 * hs) + ' ' + h(hy - 6 * hs) + ' Q' + h(hx - 3 * hs) + ' ' + h(hy - 3 * hs) + ' ' + h(hx - 9 * hs) + ' ' + h(hy - 2 * hs) + ' Z', '#2a1a22', 0.9);
      var er = (f.eyes === 'big' ? 4 : 2.9) * hs * (ht === 'human' || ht === 'bird' || ht === 'hook' ? 0.75 : 0.95);
      g += bstEye(K, H.eye[0], H.eye[1], er, fierce);
      if (!fierce && ht !== 'horse') g += '<ellipse cx="' + h(H.eye[0] + 4 * hs) + '" cy="' + h(H.eye[1] + 6 * hs) + '" rx="' + h(3 * hs) + '" ry="' + h(1.8 * hs) + '" fill="#ff6f7d" opacity=".4"/>';
      if (f.beard) g += K.p('M' + h(hx - 10 * hs) + ' ' + h(hy + 6 * hs) + ' q0 12 9 18 q-2 -7 2 -8 q1 5 5 6 q-2 -9 2 -15 q-9 5 -18 -1 Z', K.F2, 0.9);
      var tilt = pose === 2 ? -7 : pose === 1 ? 3 : 0;
      o += tilt ? '<g transform="rotate(' + tilt + ' ' + h(hx + 8) + ' ' + h(hy + 8) + ')">' + g + '</g>' : g;
    }
    if (f.chains) o += '<g fill="none" stroke="#c9ced8" stroke-width="1.8"><path d="M40 68 Q62 90 100 68 M46 60 Q66 66 94 86" stroke-dasharray="6 2"/><path d="M40 68 Q62 90 100 68 M46 60 Q66 66 94 86" stroke-width=".9" stroke-dasharray="1 7"/></g>';
    if (f.flame) o += K.flame(36, 112, 0.7) + K.flame(88, 112, 0.7) + K.flame(100, 108, 0.5, '#ffe28a') + K.flame(68, 57, 0.8);
    if (f.glow) o = '<circle cx="62" cy="66" r="50" fill="' + K.eye + '" opacity=".09"/><circle cx="62" cy="66" r="38" fill="' + K.eye + '" opacity=".1"/>' + o;
    return o;
  }

  /* ---------- wng: feathers, glows and faces (birds and spirits) ---------- */
  var INK = '#1b0f1e';
  function wngDefs(K) {
    function g(k, c, a) { return '<radialGradient id="cw' + k + K.id + '"><stop offset="0" stop-color="' + c + '" stop-opacity="' + a + '"/><stop offset=".55" stop-color="' + c + '" stop-opacity="' + h(a * 45) / 100 + '"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>'; }
    return '<defs>' + g('e', K.eye, 0.9) + g('a', K.acc, 0.9) + g('w', '#fff', 0.8) + '</defs>';
  }
  /* soft light: k = e(eye colour) a(accent) w(white) */
  function wngGlow(K, k, x, y, rx, ry, o) { return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(rx) + '" ry="' + h(ry || rx) + '" fill="url(#cw' + k + K.id + ')" opacity="' + (o || 1) + '"/>'; }
  function wngFill(d, fill, o) { return '<path d="' + d + '" fill="' + fill + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function wngLine(d, c, w, o) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function wngSpark(x, y, r, c) { return wngFill('M' + h(x) + ' ' + h(y - r) + ' Q' + h(x) + ' ' + h(y) + ' ' + h(x + r) + ' ' + h(y) + ' Q' + h(x) + ' ' + h(y) + ' ' + h(x) + ' ' + h(y + r) + ' Q' + h(x) + ' ' + h(y) + ' ' + h(x - r) + ' ' + h(y) + ' Q' + h(x) + ' ' + h(y) + ' ' + h(x) + ' ' + h(y - r) + ' Z', c || '#fff6d8', 0.9); }
  /* one feather from (x,y) to the tip (tx,ty), w wide; tip = coloured end */
  function wngFeather(K, x, y, tx, ty, w, fill, tip) {
    var dx = tx - x, dy = ty - y, m = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / m * w, ny = dx / m * w;
    function P(t, k) { return h(x + dx * t + nx * k) + ' ' + h(y + dy * t + ny * k); }
    var o = K.p('M' + P(0, 0) + ' C' + P(0.3, 1) + ' ' + P(0.85, 1.2) + ' ' + P(1, 0) + ' C' + P(0.85, -0.8) + ' ' + P(0.35, -0.7) + ' ' + P(0, 0) + ' Z', fill, 0.8);
    if (tip) o += wngFill('M' + P(0.66, 0.85) + ' Q' + P(0.95, 0.95) + ' ' + P(1, 0) + ' Q' + P(0.9, -0.65) + ' ' + P(0.68, -0.6) + ' Q' + P(0.8, 0.1) + ' ' + P(0.66, 0.85) + ' Z', tip, 0.85);
    return o + wngLine('M' + P(0.1, 0) + ' L' + P(0.82, 0.08), GOLD, 0.6, 0.6);
  }
  /* a big glossy eye; lid = fierce brow */
  function wngEye(K, x, y, r, lid) {
    var o = wngGlow(K, 'e', x, y, r * 2.1) +
      '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(r) + '" ry="' + h(r * 1.12) + '" fill="' + INK + '" stroke="' + GOLD + '" stroke-width=".8"/>' +
      '<ellipse cx="' + h(x) + '" cy="' + h(y + r * 0.22) + '" rx="' + h(r * 0.72) + '" ry="' + h(r * 0.76) + '" fill="' + K.eye + '"/>' +
      '<circle cx="' + h(x) + '" cy="' + h(y + r * 0.15) + '" r="' + h(r * 0.4) + '" fill="' + INK + '"/>' +
      '<circle cx="' + h(x - r * 0.32) + '" cy="' + h(y - r * 0.38) + '" r="' + h(r * 0.34) + '" fill="#fff"/><circle cx="' + h(x + r * 0.36) + '" cy="' + h(y + r * 0.46) + '" r="' + h(r * 0.17) + '" fill="#fff"/>';
    if (lid) o += wngLine('M' + h(x - r * 1.35) + ' ' + h(y - r * 1.5) + ' L' + h(x + r * 1.2) + ' ' + h(y - r * 0.85), INK, h(r * 0.55));
    return o;
  }
  function wngCheek(x, y, r) { return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(r) + '" ry="' + h(r * 0.6) + '" fill="#ff7d86" opacity=".55"/>'; }
  /* two eyes, cheeks and a mouth: smile · grin · oh · fang */
  function wngFace(K, x, y, gap, r, mouth) {
    var o = wngEye(K, x - gap, y, r) + wngEye(K, x + gap, y, r) + wngCheek(x - gap - r * 1.1, y + r * 1.6, r * 0.9) + wngCheek(x + gap + r * 1.1, y + r * 1.6, r * 0.9);
    var my = y + r * 1.7, w = gap * 0.7;
    if (mouth === 'oh') o += '<ellipse cx="' + h(x) + '" cy="' + h(my + 2) + '" rx="' + h(w * 0.6) + '" ry="' + h(w * 0.8) + '" fill="' + INK + '"/>';
    else if (mouth === 'grin' || mouth === 'fang') {
      o += wngFill('M' + h(x - w * 1.3) + ' ' + h(my) + ' Q' + h(x) + ' ' + h(my + 2) + ' ' + h(x + w * 1.3) + ' ' + h(my) + ' Q' + h(x + w) + ' ' + h(my + w * 1.7) + ' ' + h(x) + ' ' + h(my + w * 1.7) + ' Q' + h(x - w) + ' ' + h(my + w * 1.7) + ' ' + h(x - w * 1.3) + ' ' + h(my) + ' Z', INK);
      o += mouth === 'fang' ? wngFill('M' + h(x - w) + ' ' + h(my + 0.6) + ' l2 3.6 l1.6 -3.2 Z M' + h(x + w) + ' ' + h(my + 0.6) + ' l-2 3.6 l-1.6 -3.2 Z', '#fff6e0') : '<ellipse cx="' + h(x) + '" cy="' + h(my + w * 1.3) + '" rx="' + h(w * 0.6) + '" ry="' + h(w * 0.35) + '" fill="#ff6f78"/>';
    } else o += wngLine('M' + h(x - w) + ' ' + h(my) + ' Q' + h(x) + ' ' + h(my + w) + ' ' + h(x + w) + ' ' + h(my), INK, 1.6);
    return o;
  }
  /* a soft two-tone flame tongue standing on (x,y) */
  function wngBlaze(x, y, s, c, o) {
    return wngFill('M' + h(x) + ' ' + h(y) + ' C' + h(x - 10 * s) + ' ' + h(y - 2 * s) + ' ' + h(x - 9 * s) + ' ' + h(y - 12 * s) + ' ' + h(x - 2 * s) + ' ' + h(y - 22 * s) + ' Q' + h(x - 2 * s) + ' ' + h(y - 14 * s) + ' ' + h(x + 3 * s) + ' ' + h(y - 13 * s) + ' Q' + h(x + 4 * s) + ' ' + h(y - 18 * s) + ' ' + h(x + 8 * s) + ' ' + h(y - 20 * s) + ' C' + h(x + 6 * s) + ' ' + h(y - 11 * s) + ' ' + h(x + 12 * s) + ' ' + h(y - 3 * s) + ' ' + h(x) + ' ' + h(y) + ' Z', c, o);
  }

  /* a raised, layered feather wing (x,y = shoulder) */
  function birdWing(K, x, y, s, far) {
    function T(px, py) { return h(x + px * s) + ' ' + h(y + py * s); }
    var o = '', tip = far ? '' : K.acc;
    [[18, -54], [29, -51], [39, -45], [46, -36], [50, -26], [50, -16], [45, -7]].forEach(function (q, i) {
      o += wngFeather(K, x + (9 + i) * s, y + (i * 3 - 24) * s, x + q[0] * s, y + q[1] * s, 5 * s, i % 2 ? K.F : K.F2, tip);
    });
    [[30, -32], [35, -23], [36, -14], [31, -5], [22, 0]].forEach(function (q, i) {
      o += wngFeather(K, x + (4 + i) * s, y + (i * 3 - 16) * s, x + q[0] * s, y + q[1] * s, 4.8 * s, far ? K.F2 : K.F);
    });
    o += K.p('M' + T(-2, 2) + ' C' + T(-6, -20) + ' ' + T(4, -36) + ' ' + T(19, -46) + ' Q' + T(17, -36) + ' ' + T(23, -32) + ' Q' + T(16, -28) + ' ' + T(22, -22) + ' Q' + T(14, -18) + ' ' + T(18, -11) + ' Q' + T(10, -10) + ' ' + T(12, -3) + ' Q' + T(5, 2) + ' ' + T(-2, 2) + ' Z', far ? K.F2 : K.F, 1);
    o += wngLine('M' + T(1, -5) + ' C' + T(-1, -20) + ' ' + T(6, -32) + ' ' + T(15, -40), GOLD, 1.3, 0.85);
    o += wngLine('M' + T(6, -8) + ' q' + h(5 * s) + ' ' + h(1 * s) + ' ' + h(6 * s) + ' ' + h(-5 * s) + ' M' + T(5, -17) + ' q' + h(6 * s) + ' ' + h(1 * s) + ' ' + h(8 * s) + ' ' + h(-5 * s) + ' M' + T(7, -26) + ' q' + h(5 * s) + ' ' + h(1 * s) + ' ' + h(8 * s) + ' ' + h(-5 * s), GOLD, 0.8, 0.6);
    return far ? '<g opacity=".92">' + o + '</g>' : o;
  }
  function wngBat(K, x, y, s, far) {
    function T(px, py) { return h(x + px * s) + ' ' + h(y + py * s); }
    var o = K.p('M' + T(0, 0) + ' Q' + T(0, -28) + ' ' + T(20, -48) + ' Q' + T(34, -46) + ' ' + T(48, -34) + ' Q' + T(36, -30) + ' ' + T(44, -12) + ' Q' + T(30, -18) + ' ' + T(31, -1) + ' Q' + T(20, -12) + ' ' + T(15, 5) + ' Q' + T(10, -5) + ' ' + T(0, 0) + ' Z', far ? K.F : K.F2);
    o += wngFill('M' + T(16, -34) + ' L' + T(44, -34) + ' Q' + T(32, -29) + ' ' + T(41, -16) + ' Q' + T(28, -20) + ' ' + T(29, -6) + ' Q' + T(20, -16) + ' ' + T(15, 0) + ' Z', K.acc, 0.3);
    o += wngLine('M' + T(2, -2) + ' Q' + T(4, -28) + ' ' + T(20, -46) + ' Q' + T(34, -42) + ' ' + T(46, -34) + ' M' + T(15, -40) + ' Q' + T(30, -30) + ' ' + T(42, -14) + ' M' + T(12, -36) + ' Q' + T(24, -24) + ' ' + T(30, -4) + ' M' + T(9, -30) + ' Q' + T(17, -16) + ' ' + T(15, 3), GOLD, 1.1, 0.8);
    return o + K.p('M' + T(19, -46) + ' q' + h(-1 * s) + ' ' + h(-7 * s) + ' ' + h(5 * s) + ' ' + h(-8 * s) + ' q' + h(-2 * s) + ' ' + h(4 * s) + ' ' + h(1 * s) + ' ' + h(8 * s) + ' Z', GOLD2, 0.7);
  }
  /* head facing the viewer a little to the left: bird · hook · human · cat */
  function wngBirdHead(K, f, x, y, s) {
    var o = '', r = 13 * s, face = f.face;
    function T(px, py) { return h(x + px * s) + ' ' + h(y + py * s); }
    if (face === 'human') {
      o += K.p('M' + T(-13, -2) + ' C' + T(-14, -20) + ' ' + T(16, -21) + ' ' + T(15, -1) + ' C' + T(16, 12) + ' ' + T(22, 15) + ' ' + T(25, 22) + ' Q' + T(12, 21) + ' ' + T(8, 9) + ' L' + T(-10, 9) + ' Q' + T(-12, 17) + ' ' + T(-19, 18) + ' Q' + T(-11, 10) + ' ' + T(-13, -2) + ' Z', K.F2, 1);
      o += K.e(x - s, y + s, 10.5 * s, 11 * s, '#ffe3c4', 0.9);
      o += K.p('M' + T(-12, -1) + ' C' + T(-10, -15) + ' ' + T(11, -16) + ' ' + T(10, -1) + ' Q' + T(3, -2) + ' ' + T(0, -9) + ' Q' + T(-3, -2) + ' ' + T(-12, -1) + ' Z', K.F2, 0.7);
      o += wngEye(K, x - 6 * s, y + 2 * s, 2.7 * s) + wngEye(K, x + 3 * s, y + 2 * s, 2.7 * s) + wngCheek(x - 9 * s, y + 7 * s, 2.4 * s) + wngCheek(x + 6 * s, y + 7 * s, 2.4 * s);
      o += wngLine('M' + T(-3.5, 8) + ' q' + h(2 * s) + ' ' + h(2 * s) + ' ' + h(4 * s) + ' 0', '#a8323c', 1.2);
      o += K.p('M' + T(-6, -12) + ' L' + T(-4, -19) + ' L' + T(-1, -14) + ' L' + T(1, -21) + ' L' + T(3, -14) + ' L' + T(7, -19) + ' L' + T(8, -11) + ' Q' + T(1, -14) + ' ' + T(-6, -12) + ' Z', GOLD, 0.6) + '<circle cx="' + h(x + s) + '" cy="' + h(y - 14.5 * s) + '" r="' + h(1.6 * s) + '" fill="' + K.acc + '"/>';
    } else if (face === 'cat') {
      for (var m = 0; m < 9; m++) { var a = -2.6 + m * 0.66; o += wngFeather(K, x + 2 * s, y + s, x + 2 * s + Math.cos(a) * 19 * s, y + s + Math.sin(a) * 18 * s, 4.5 * s, K.F2); }
      o += K.p('M' + T(-12, -5) + ' L' + T(-12, -18) + ' L' + T(-3, -11) + ' Z M' + T(10, -7) + ' L' + T(13, -18) + ' L' + T(3, -11) + ' Z', K.F, 1) + K.c(x, y, 12 * s);
      o += wngFill('M' + T(-11, 2) + ' Q' + T(-6, 0) + ' ' + T(-2, 3) + ' Q' + T(3, 0) + ' ' + T(8, 3) + ' Q' + T(6, 11) + ' ' + T(-2, 11) + ' Q' + T(-9, 10) + ' ' + T(-11, 2) + ' Z', '#fff3da', 0.92);
      o += wngEye(K, x - 6 * s, y - 3 * s, 2.9 * s, true) + wngEye(K, x + 4 * s, y - 3 * s, 2.9 * s);
      o += wngFill('M' + T(-4, 2) + ' h' + h(4 * s) + ' l' + h(-2 * s) + ' ' + h(2.5 * s) + ' Z', INK) + wngLine('M' + T(-6, 7) + ' q' + h(2 * s) + ' ' + h(2 * s) + ' ' + h(4 * s) + ' ' + h(-2 * s) + ' q' + h(2 * s) + ' ' + h(4 * s) + ' ' + h(4 * s) + ' 0', INK, 1);
    } else {
      var hook = f.beak === 'hook';
      o += wngFeather(K, x + 6 * s, y - 6 * s, x + 23 * s, y - 9 * s, 3.5 * s, K.F2) + wngFeather(K, x + 7 * s, y, x + 22 * s, y + 3 * s, 3.5 * s, K.F2);
      o += K.c(x, y, r) + wngGlow(K, 'w', x - 3 * s, y - 6 * s, 8 * s, 6 * s, 0.45);
      o += wngFill('M' + T(-12, 1) + ' Q' + T(-4, -1) + ' ' + T(2, 4) + ' Q' + T(5, 9) + ' ' + T(2, 12) + ' Q' + T(-9, 12) + ' ' + T(-12, 1) + ' Z', '#fff3da', 0.28);
      o += K.p(hook ? 'M' + T(-9, -4) + ' Q' + T(-23, -8) + ' ' + T(-24, 6) + ' Q' + T(-23, 12) + ' ' + T(-20, 11) + ' Q' + T(-20, 4) + ' ' + T(-15, 4) + ' L' + T(-9, 6) + ' Q' + T(-6, 1) + ' ' + T(-9, -4) + ' Z' : 'M' + T(-10, -3) + ' Q' + T(-19, -2) + ' ' + T(-23, 3) + ' Q' + T(-16, 3) + ' ' + T(-9, 3) + ' Z', '#f6bb45', 0.9);
      o += K.p(hook ? 'M' + T(-16, 6) + ' Q' + T(-15, 11) + ' ' + T(-9, 7) + ' Z' : 'M' + T(-18, 4) + ' Q' + T(-14, 8) + ' ' + T(-9, 6) + ' L' + T(-9, 3) + ' Z', '#d8862c', 0.7);
      o += wngEye(K, x - 2.5 * s, y - 2 * s, 4.2 * s, hook) + wngCheek(x + 2.5 * s, y + 4.5 * s, 3 * s);
    }
    if (f.crest === 'flame') o += wngBlaze(x + 3 * s, y - 10 * s, 0.8 * s, K.acc) + wngBlaze(x + 9 * s, y - 8 * s, 0.6 * s, '#ff8a3c') + wngBlaze(x + 3 * s, y - 10 * s, 0.45 * s, '#fff0b0');
    else if (f.crest) [[10, -27], [19, -22], [24, -13]].forEach(function (q, i) {
      o += wngLine('M' + T(2 + i * 2, -11 + i * 2) + ' Q' + T(q[0] - 7, q[1]) + ' ' + T(q[0], q[1]), GOLD, 1.3) + '<circle cx="' + h(x + q[0] * s) + '" cy="' + h(y + q[1] * s) + '" r="' + h(2.8 * s) + '" fill="' + K.acc + '" stroke="' + GOLD + '" stroke-width=".8"/>';
    });
    if (f.comb) o += K.p('M' + T(-8, -10) + ' q' + h(-2 * s) + ' ' + h(-9 * s) + ' ' + h(5 * s) + ' ' + h(-5 * s) + ' q' + h(2 * s) + ' ' + h(-8 * s) + ' ' + h(7 * s) + ' ' + h(-2 * s) + ' q' + h(8 * s) + ' ' + h(-3 * s) + ' ' + h(5 * s) + ' ' + h(7 * s) + ' Z', '#e0453f', 0.8) + K.p('M' + T(-9, 8) + ' q' + h(-2 * s) + ' ' + h(7 * s) + ' ' + h(3 * s) + ' ' + h(6 * s) + ' q' + h(3 * s) + ' ' + h(-2 * s) + ' ' + h(s) + ' ' + h(-5 * s) + ' Z', '#e0453f', 0.7);
    return o;
  }

  /* bird, side view facing left, wings up */
  function bird(K, f) {
    var o = '', i, a;
    switch (f.tail) {
      case 'plume':
        [[104, 56, 116, 64], [112, 78, 113, 93], [101, 92, 108, 109], [86, 96, 91, 115], [92, 82, 68, 113]].forEach(function (q, n) {
          var d = 'M78 80 Q' + q[0] + ' ' + q[1] + ' ' + q[2] + ' ' + q[3];
          o += K.tube(d, 2.2) + wngFeather(K, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2, q[2] + (q[2] - q[0]) * 0.25, q[3] + (q[3] - q[1]) * 0.25, 6, n % 2 ? K.F : K.F2) + '<circle cx="' + q[2] + '" cy="' + q[3] + '" r="3.4" fill="' + K.acc + '" stroke="' + GOLD + '" stroke-width=".9"/><circle cx="' + q[2] + '" cy="' + q[3] + '" r="1.4" fill="' + K.eye + '"/>';
        });
        break;
      case 'fire':
        [[88, 98, 1.3, 150], [96, 87, 1.5, 120], [78, 100, 1, 175], [100, 74, 1, 95]].forEach(function (q) {
          o += '<g transform="rotate(' + q[3] + ' ' + q[0] + ' ' + q[1] + ')">' + wngBlaze(q[0], q[1] + 9 * q[2], q[2], '#e2492f') + wngBlaze(q[0], q[1] + 7 * q[2], q[2] * 0.7, '#ff9a3c') + wngBlaze(q[0], q[1] + 5 * q[2], q[2] * 0.4, '#ffe9a0') + '</g>';
        });
        break;
      case 'fan':
        for (i = 0; i < 8; i++) { a = -0.45 + i * 0.27; o += wngFeather(K, 76, 79, 76 + Math.cos(a) * 41, 79 + Math.sin(a) * 37, 5.5, i % 2 ? K.F : K.F2, K.acc); }
        break;
      case 'long':
        [[118, 70], [116, 94], [100, 115]].forEach(function (q, n) { o += wngFeather(K, 76, 80, q[0], q[1], 5.5, n % 2 ? K.F : K.F2, n === 1 ? '' : K.acc); });
        break;
      default:
        [[108, 82], [108, 95], [100, 106]].forEach(function (q, n) { o += wngFeather(K, 76, 79, q[0], q[1], 6, n % 2 ? K.F : K.F2); });
    }
    var bat = f.wing === 'bat';
    o += bat ? wngBat(K, 66, 62, 1, true) : birdWing(K, 55, 61, 0.84, true);
    var nl = +(f.legs || 2);
    for (var k = 0; k < nl; k++) {
      var lx = nl === 1 ? 64 : 57 + k * 13;
      var leg = 'M' + (lx + 2) + ' 88 L' + lx + ' 99 L' + lx + ' 108 M' + lx + ' 108 q-4 0 -7 4 M' + lx + ' 108 q0 3 -1 5 M' + lx + ' 108 q3 0 6 4';
      o += wngLine(leg, INK, 4.2) + wngLine(leg, '#f6bb45', 2.4);
    }
    o += K.p('M42 62 Q40 49 54 52 Q84 58 87 74 Q90 91 68 94 Q48 95 43 82 Q39 72 42 62 Z');
    o += wngFill('M44 63 Q55 58 63 68 Q70 82 63 92 Q48 92 45 80 Q42 72 44 63 Z', '#fff3da', 0.3) + wngGlow(K, 'w', 66, 62, 16, 9, 0.3);
    o += wngLine('M47 68 q3 4 6 0 q3 4 6 0 M46 76 q3 4 6 0 q3 4 6 0 q3 4 6 0 M49 84 q3 4 6 0 q3 4 6 0', GOLD, 0.8, 0.75);
    var heads = +(f.heads || 1);
    for (var n = 0; n < heads; n++) {
      var p = heads === 1 ? [42, 38, 1] : [[57, 22, 0.76], [23, 56, 0.76], [34, 34, 0.86]][n % 3];
      var neck = 'M50 66 Q' + (p[0] + 4) + ' ' + (p[1] + 24) + ' ' + p[0] + ' ' + (p[1] + 3);
      o += K.tube(neck, heads === 1 ? 13 : 9) + wngLine(neck, '#fff3da', 3, 0.22);
      o += wngBirdHead(K, f, p[0], p[1], p[2]);
    }
    o += bat ? wngBat(K, 63, 72, 0.96, false) : birdWing(K, 61, 70, 0.96, false);
    if (f.size === 'big') o = '<g transform="translate(60 64) scale(1.06) translate(-60 -64)">' + o + '</g>';
    var back = '';
    if (f.glow) back += wngGlow(K, 'e', 60, 62, 58) + wngSpark(18, 66, 4) + wngSpark(30, 14, 3) + wngSpark(108, 52, 3.5) + wngSpark(32, 98, 2.5);
    if (f.fire) back += wngGlow(K, 'a', 64, 66, 56) + wngBlaze(22, 96, 0.7, K.acc, 0.8) + wngBlaze(104, 46, 0.6, '#ff9a3c', 0.85) + wngSpark(20, 62, 3, '#ffd27a');
    return wngDefs(K) + back + o;
  }

  /* ---- col*: parts for the coiled and water creatures ---- */
  var colCream = '#fff1cf', colDark = '#1a0c14';
  function colXY(a) { return h(a[0]) + ' ' + h(a[1]); }
  /* one tapered length of a serpent body along a cubic; o.b = belly side (±1), o.fin, o.fill */
  function colBody(K, p, w0, w1, o) {
    o = o || {};
    var i, N = 16, S = [], b = o.b || 1, fins = '', plates = '', sc = '';
    for (i = 0; i <= N; i++) { var t = i / N; S.push({ c: bz(p, t), n: bzN(p, t), r: (w0 + (w1 - w0) * t) / 2 }); }
    function at(q, k, along) { return [q.c[0] + q.n[0] * q.r * k + q.n[1] * (along || 0), q.c[1] + q.n[1] * q.r * k - q.n[0] * (along || 0)]; }
    function side(k) { return S.map(function (q) { return colXY(at(q, k)); }); }
    function band(k1, k2) { return 'M' + side(k1).join(' L') + ' L' + side(k2).reverse().join(' L') + ' Z'; }
    if (o.fin) for (i = 1; i < N; i += 2) fins += 'M' + colXY(at(S[i], -0.8 * b, -2.6)) + ' Q' + colXY(at(S[i], -1.9 * b, -1)) + ' ' + colXY(at(S[i], -1.8 * b, 4)) + ' Q' + colXY(at(S[i], -1.2 * b, 1.5)) + ' ' + colXY(at(S[i], -0.8 * b, 2.6)) + 'Z';
    for (i = 1; i < N; i++) {
      var q = S[i], z = q.r * 0.28, k = (i % 2 ? -0.55 : -0.1) * b;
      sc += 'M' + colXY(at(q, k + z / q.r)) + ' Q' + colXY(at(q, k, z * 1.7)) + ' ' + colXY(at(q, k - z / q.r));
      if (!o.bare) plates += 'M' + colXY(at(q, 0.2 * b)) + ' Q' + colXY(at(q, 0.6 * b, 1.6)) + ' ' + colXY(at(q, 0.96 * b));
    }
    return (fins ? '<path d="' + fins + '" fill="' + K.acc + '"' + K.rim(0.7) + '/>' : '') +
      '<path d="' + band(1, -1) + '" fill="' + (o.fill || K.F) + '"/>' +
      (o.bare ? '' : '<path d="' + band(0.2 * b, 0.96 * b) + '" fill="' + colCream + '" opacity=".78"/><path d="' + plates + '" fill="none" stroke="#8a5a2a" stroke-width=".6" opacity=".7"/>') +
      K.l(sc, 0.7, 0.55) + K.l('M' + side(1).join(' L') + ' M' + side(-1).join(' L'), 1.1, 1);
  }
  /* big glossy eye; slit pupil for reptiles, round for sea folk */
  function colEye(K, x, y, r, round) {
    return '<circle cx="' + h(x) + '" cy="' + h(y) + '" r="' + h(r * 1.9) + '" fill="' + K.eye + '" opacity=".22"/>' +
      '<circle cx="' + h(x) + '" cy="' + h(y) + '" r="' + h(r) + '" fill="' + K.eye + '" stroke="' + colDark + '" stroke-width="' + h(r * 0.3) + '"/>' +
      '<ellipse cx="' + h(x - r * 0.15) + '" cy="' + h(y + r * 0.05) + '" rx="' + h(r * (round ? 0.62 : 0.3)) + '" ry="' + h(r * (round ? 0.68 : 0.82)) + '" fill="' + colDark + '"/>' +
      '<circle cx="' + h(x - r * 0.4) + '" cy="' + h(y - r * 0.38) + '" r="' + h(r * 0.3) + '" fill="#fff"/><circle cx="' + h(x + r * 0.3) + '" cy="' + h(y + r * 0.38) + '" r="' + h(r * 0.15) + '" fill="#fff"/>';
  }
  /* reptile head facing left (mirror: facing right) */
  function colHead(K, x, y, s, o) {
    var g = '';
    if (o.hood) g += K.p('M2 -12 C24 -16 27 10 8 30 L-2 8 C-12 30 -20 4 -14 -6 Z', K.F2) + K.l('M10 -6 Q18 4 10 18 M14 -8 Q24 4 14 16', 1, 0.8) + K.l('M12 0 h6 M11 7 h6 M9 14 h5', 1.6, 0.9);
    if (o.mane) g += '<path d="M4 -10 Q16 -18 26 -12 Q18 -10 17 -7 Q26 -7 29 2 Q20 -1 17 1 Q24 6 22 15 Q16 7 11 8 Q13 14 8 18 Q7 9 2 7Z" fill="' + K.acc + '"' + K.rim(0.8) + '/>';
    if (o.horn) g += horns(K, o.horn, 2, -9, 0.95);
    if (o.beak) g += K.p('M-6 -9 C-20 -12 -27 -2 -23 8 Q-21 1 -12 3 L-4 2Z', '#e8a53a', 1) + K.p('M-18 5 Q-12 12 -4 6 L-6 3Z', '#c97f28', 1);
    else g += '<path d="M-19 1 L2 2 L7 6 Q-4 13 -15 8Z" fill="#7a1f2c"/>' + K.p('M-16 7 Q-8 8 0 5 L9 3 Q6 12 -4 12 Q-12 12 -16 7Z', K.F2, 1) +
      '<path d="M-15 1.5 l1.6 5 l2.2 -4.6 M-8 2 l1.3 3.6 l1.8 -3.4" fill="#fff" stroke="#fff" stroke-width=".6" stroke-linejoin="round"/>';
    g += K.p('M11 -3 C11 -12 1 -14 -6 -11 C-10 -9 -15 -9 -19 -7 C-24 -4 -23 2 -17 2 Q-8 4 0 2 Q6 8 10 4 C13 2 13 0 11 -3Z');
    g += K.l('M-12 -8 Q-6 -13 1 -9', 1.6, 1) + K.l('M-20 -1 Q-12 1 -3 0', 0.8, 0.6) + K.l('M3 0 q5 -1 6 3', 0.9, 0.7) +
      (o.beak ? '' : '<circle cx="-18.5" cy="-4" r="1.2" fill="' + colDark + '"/>') + colEye(K, -4.5, -5, 3.5);
    if (o.whisker) g += K.l('M-20 -3 C-32 -4 -32 -18 -22 -20 C-18 -20 -19 -15 -23 -16 M-17 1 C-30 4 -24 16 -34 20 C-38 21 -39 17 -36 16', 1.2, 0.95) + K.l('M-9 11 q-2 7 -7 9 M-4 12 q0 6 -3 10', 1, 0.8);
    if (o.tongue) g += '<path d="M-14 6 Q-23 6 -25 11 l-4 0 m4 0 l-1 4" fill="none" stroke="#ff5d6c" stroke-width="1.3" stroke-linecap="round"/>';
    return '<g transform="translate(' + h(x) + ' ' + h(y) + ') scale(' + h((o.mirror ? -1 : 1) * s) + ' ' + h(s) + ')">' + g + '</g>';
  }
  function colCloud(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="M0 8 Q-2 0 7 1 Q8 -8 18 -6 Q27 -5 26 2 Q35 1 34 8 Q20 11 0 8Z" fill="#fff" opacity=".2"/><path d="M7 7 q-3 -6 4 -6 q5 1 2 4 M18 5 q-4 -9 5 -9 q7 2 3 6 q-3 2 -4 -1 M34 8 H44 M0 8 H-9" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".55"/></g>';
  }
  /* curling waves across the foot of the picture */
  function colWaves(y) {
    var back = 'M0 ' + (y + 4), front = 'M0 ' + (y + 11), foam = '', x;
    for (x = 0; x < 120; x += 20) {
      back += ' q10 -10 20 0'; front += ' q10 -8 20 0';
      foam += 'M' + (x + 6) + ' ' + (y + 8) + ' q5 -4 9 0 q1 3 -3 3';
    }
    return '<path d="' + back + ' V120 H0Z" fill="#4fa9c8" opacity=".35"/><path d="' + front + ' V120 H0Z" fill="#1d5f8c" opacity=".55"/><path d="' + foam + '" fill="none" stroke="#e8fbff" stroke-width="1" stroke-linecap="round" opacity=".8"/>';
  }
  function colBubbles(a) {
    return a.map(function (b) { return '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="' + b[2] + '" fill="#bfeaff" fill-opacity=".15" stroke="#e8fbff" stroke-width=".8" opacity=".75"/>'; }).join('');
  }
  function colAura(c, r, o) { return '<circle cx="60" cy="62" r="' + r + '" fill="' + c + '" opacity="' + o + '"/>'; }
  /* clawed foot on a bent leg */
  function colClaw(K, x, y, dx, dy) {
    var fx = x + dx, fy = y + dy;
    return K.tube('M' + h(x) + ' ' + h(y) + ' Q' + h(x + dx * 1.3) + ' ' + h(y + dy * 0.2) + ' ' + h(fx) + ' ' + h(fy), 5) +
      '<path d="M' + h(fx - 2) + ' ' + h(fy) + ' q-6 0 -6 5 M' + h(fx) + ' ' + h(fy + 1) + ' q-2 3 -1 7 M' + h(fx + 2) + ' ' + h(fy) + ' q5 1 5 6" fill="none" stroke="' + colCream + '" stroke-width="1.7" stroke-linecap="round"/>';
  }

  /* eastern dragon: coiling, antlered, whiskered, riding the clouds */
  function dragon(K, f) {
    var k = f.size === 'big' ? 1.18 : 1, fin = f.fin !== 'none', o = colCloud(72, 22, 0.95) + colCloud(2, 68, 0.7);
    if (f.wing) o += wings(K, 'feather', 70, 56, 1.15) + '<g transform="translate(120 4) scale(-.8 .8)">' + wings(K, 'feather', 66, 64, 1) + '</g>';
    var tail = [92, 101, 108, 90, 118, 84, 108, 70];
    o += '<path d="M108 74 Q98 64 104 52 Q105 62 111 63 Q112 54 119 52 Q115 62 118 68 Q113 70 108 74Z" fill="' + K.acc + '"' + K.rim(0.9) + '/>';
    o += colBody(K, tail, 9 * k, 3, { fin: fin });
    o += colBody(K, [26, 89, 24, 110, 68, 118, 92, 101], 14 * k, 9 * k, { fin: fin });
    o += colClaw(K, 84, 104, 5, 8);
    o += colBody(K, [78, 64, 66, 81, 30, 70, 26, 89], 15 * k, 14 * k, { fin: fin });
    o += colClaw(K, 48, 79, -6, 14);
    o += colBody(K, [44, 43, 72, 34, 90, 48, 78, 64], 12 * k, 15 * k, { fin: fin });
    o += colClaw(K, 72, 62, -13, 6);
    o += colHead(K, 40, 43, f.size === 'big' ? 1.22 : 1.14, { horn: f.horn || 'antler', mane: true, whisker: f.whisker !== 'none' });
    if (f.pearl) o += '<circle cx="15" cy="72" r="12" fill="' + K.eye + '" opacity=".25"/>' + K.flame(17, 68, 0.8, K.eye) + '<circle cx="15" cy="72" r="7" fill="' + K.eye + '"' + K.rim(1) + '/><path d="M11 71 q1 -4 5 -4 M15 75 q4 0 4 -4" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>';
    if (f.fire) o += K.flame(9, 56, 1.1) + K.flame(10, 53, 0.6, '#ffe28a') + K.flame(104, 112, 1) + K.flame(54, 62, 0.8) + K.flame(16, 112, 0.9);
    return o;
  }

  /* bat wing with scalloped membrane */
  function colWing(K, x, y, s, flip) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (flip ? -s : s) + ' ' + s + ')">' +
      K.p('M0 0 Q4 -26 18 -36 Q32 -44 46 -42 Q40 -34 45 -18 Q36 -22 33 -8 Q26 -16 20 -1 Q12 -10 4 8Z', K.F2) +
      '<path d="M3 -8 Q10 -30 26 -38 L43 -41 Q30 -30 33 -9 Q27 -22 20 -2 Q14 -18 3 -8Z" fill="' + K.acc + '" opacity=".3"/>' +
      K.l('M0 0 Q4 -26 18 -36 Q32 -44 46 -42 M18 -36 Q34 -30 45 -18 M18 -36 Q30 -24 33 -8 M18 -36 Q22 -20 20 -1', 1.3, 0.95) +
      K.p('M17 -36 l1 -8 l5 7Z', colCream, 0.6) + '</g>';
  }

  /* western dragon / wyvern / hydra */
  function wyrm(K, f) {
    var two = f.legs === '2', heads = +(f.heads || 1), i;
    var o = colWing(K, 66, 68, heads > 3 ? 1.05 : 1.2, false) + colWing(K, 58, 68, two ? 1.1 : 0.85, true);
    o += K.p('M108 82 Q104 72 111 62 Q112 71 119 72 Q113 76 112 84Z', K.acc, 1) + colBody(K, [78, 96, 108, 116, 120, 96, 109, 80], 14, 3, { b: -1, fin: true });
    if (!two) o += K.p('M84 84 Q96 92 90 106 L94 112 H82 L80 96Z', K.F2);
    o += K.p('M44 84 Q42 62 62 60 Q92 60 98 84 Q100 104 78 104 L58 104 Q44 100 44 84Z');
    o += '<path d="M46 82 Q46 64 57 62 Q68 78 66 103 L58 103 Q46 98 46 82Z" fill="' + colCream + '" opacity=".8"/>' + K.l('M47 76 q7 4 14 0 M46 84 q9 5 19 0 M47 91 q9 5 19 0 M51 98 q7 4 15 0', 0.8, 0.9);
    o += K.l('M72 68 q4 4 8 0 q4 4 8 0 M76 76 q4 4 8 0 q4 4 8 0', 0.8, 0.6);
    /* haunch and feet */
    o += K.p('M72 90 Q74 76 88 78 Q100 84 94 98 L88 104 L90 110 H74 L80 101 Q70 100 72 90Z');
    o += two ? '' : K.p('M50 92 Q48 102 52 108 L46 112 H62 L60 96Z');
    o += '<path d="M74 110 l-3 5 M80 110 l-1 5 M86 110 l2 5' + (two ? '' : ' M47 112 l-3 4 M53 112 l-1 4 M59 112 l2 4') + '" fill="none" stroke="' + colCream + '" stroke-width="1.7" stroke-linecap="round"/>';
    var order = [];
    for (i = 0; i < heads; i++) order.push(i);
    order.sort(function (a, b) { return Math.abs(b - (heads - 1) / 2) - Math.abs(a - (heads - 1) / 2); });
    order.forEach(function (i) {
      var p, s;
      if (heads === 1) { p = [58, 76, 40, 66, 66, 46, 46, 36]; s = 1.3; }
      else {
        var u = i / (heads - 1), a = Math.PI * (1.02 + 0.96 * u), r = heads > 3 && i % 2 ? 26 : 39;
        var nx = 60 + Math.cos(a) * r, ny = 66 + Math.sin(a) * r;
        p = [60, 80, 60 + (nx - 60) * 0.1, 58, nx + (60 - nx) * 0.2, ny + 20, nx, ny];
        s = heads > 3 ? 0.68 : 0.92;
      }
      var mir = heads > 1 && p[6] > 62, w = heads > 3 ? 7 : heads > 1 ? 10 : 13;
      o += colBody(K, p, w * 1.35, w * 0.8, { b: mir ? 1 : -1, fin: heads < 4 });
      o += colHead(K, p[6], p[7], s, { horn: f.horn === 'none' ? null : f.horn || '2', mirror: mir });
    });
    if (f.fire) { var fx = heads === 1 ? 18 : 16, fy = heads === 1 ? 44 : 70; o += '<path d="M' + (fx + 6) + ' ' + fy + ' Q' + (fx - 6) + ' ' + (fy - 2) + ' ' + (fx - 14) + ' ' + (fy + 8) + ' Q' + (fx - 6) + ' ' + (fy + 8) + ' ' + (fx - 10) + ' ' + (fy + 20) + ' Q' + (fx + 8) + ' ' + (fy + 16) + ' ' + (fx + 6) + ' ' + fy + 'Z" fill="' + K.acc + '"/>' + K.flame(fx, fy + 14, 0.7, '#ffe28a'); }
    return o;
  }

  /* serpent: stacked coils + raised neck(s) */
  function serpent(K, f) {
    var o = '', i, heads = +(f.heads || 1), big = f.size === 'big', w = big ? 15 : 12, fin = !!f.fin;
    if (f.glow) o += colAura(K.eye, 50, 0.13);
    if (f.fire) o += colAura(K.acc, 46, 0.18) + K.flame(12, 76, 1.1) + K.flame(108, 68, 1.2) + K.flame(100, 40, 0.7);
    if (f.wing) o += wings(K, 'feather', 66, 70, 1.3) + '<g transform="translate(120 0) scale(-1 1)">' + wings(K, 'feather', 66, 70, 1.3) + '</g>';
    o += colBody(K, [20, 101, 30, 79, 90, 79, 100, 101], w, w, { bare: true, fill: K.F2, b: -1 });
    o += colBody(K, [20, 101, 26, 118, 94, 118, 100, 101], w, w, {});
    o += colBody(K, [96, 107, 120, 108, 118, 82, 106, 84], w * 0.8, 2, { fin: fin });
    o += colBody(K, [32, 91, 38, 74, 82, 74, 88, 91], w, w, { bare: true, fill: K.F2, b: -1, fin: fin });
    var order = [];
    for (i = 0; i < heads; i++) order.push(i);
    order.sort(function (a, b) { return Math.abs(b - (heads - 1) / 2) - Math.abs(a - (heads - 1) / 2); });
    order.forEach(function (i) {
      var p, s;
      if (heads === 1) { p = [66, 94, 96, 66, 40, 66, 58, 37]; s = big ? 1.4 : 1.25; }
      else {
        var u = i / (heads - 1), a = Math.PI * (1.02 + 0.96 * u), r = heads > 5 && i % 2 ? 27 : 42;
        var nx = 60 + Math.cos(a) * r, ny = 68 + Math.sin(a) * r;
        p = [60, 92, 60 + (nx - 60) * 0.1, 66, nx + (60 - nx) * 0.2, ny + 24, nx, ny];
        s = heads > 6 ? 0.62 : heads > 3 ? 0.72 : 0.9;
      }
      var mir = heads > 1 && p[6] > 62, nw = heads > 5 ? 7 : heads > 1 ? 8.5 : w;
      o += colBody(K, p, nw * 1.15, nw * 0.8, { b: mir ? 1 : -1, fin: fin });
      o += colHead(K, p[6], p[7], s, { hood: f.hood, mane: f.mane, horn: f.horn, beak: f.beak, tongue: !f.beak && !f.fin, mirror: mir });
    });
    o += colBody(K, [32, 91, 38, 106, 82, 106, 88, 91], w, w, {});
    if (fin) o += colWaves(102);
    if (f.fire) o += K.flame(16, 118, 0.8) + K.flame(106, 118, 0.9);
    return o;
  }

  /* figure parts — warm ink outline (like the gumiho), faces drawn on a head of radius 12 at 0,0 */
  var figInk = '#2a1420', figCream = '#f7ecd2';
  function figP(d, fill, w) { return '<path d="' + d + '" fill="' + fill + '" stroke="' + figInk + '" stroke-width="' + (w || 1.1) + '" stroke-linejoin="round" stroke-linecap="round"/>'; }
  function figS(d, c, w, o) { return '<path d="' + d + '" fill="none" stroke="' + (c || figInk) + '" stroke-width="' + (w || 1) + '" stroke-linecap="round" stroke-linejoin="round"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function figO(x, y, rx, ry, fill, o) { return '<ellipse cx="' + h(x) + '" cy="' + h(y) + '" rx="' + h(rx) + '" ry="' + h(ry) + '" fill="' + fill + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function figLimb(d, w, fill) { return figS(d, figInk, h(w + 2)) + figS(d, fill, h(w)); }
  function figHand(x, y, skin, r) { return '<circle cx="' + h(x) + '" cy="' + h(y) + '" r="' + r + '" fill="' + skin + '" stroke="' + figInk + '" stroke-width="1"/>' + figS('M' + h(x - 1) + ' ' + h(y - 0.5) + ' q1 2 3 1.5', figInk, 0.7, 0.7); }
  function figEye(x, y, r, iris, sclera, slit) {
    return figO(x, y, r, r * 1.15, sclera) + figO(x, y + r * 0.15, r * 0.72, r * 0.88, iris) + figO(x, y + r * 0.2, r * (slit ? 0.18 : 0.38), r * (slit ? 0.75 : 0.46), '#140a12') +
      figO(x + r * 0.28, y - r * 0.3, r * 0.3, r * 0.3, '#fff') + figO(x - r * 0.25, y + r * 0.5, r * 0.14, r * 0.14, '#fff') +
      figS('M' + h(x - r * 1.1) + ' ' + h(y - r * 0.4) + ' Q' + x + ' ' + h(y - r * 1.55) + ' ' + h(x + r * 1.1) + ' ' + h(y - r * 0.4), figInk, 1.2);
  }
  /* front-facing animal head */
  function figBeast(K, type) {
    var o = '', fur = K.F, pale = '#ecd3ae';
    if (type === 'ape') o += figO(-13, 0, 4.5, 5, pale) + figO(13, 0, 4.5, 5, pale) + figP('M-13 0 Q-15 -17 -2 -14 L0 -19 L3 -14 Q15 -16 13 0 Q15 13 0 15 Q-15 13 -13 0Z', fur) + figP('M0 -7 Q-9 -12 -10 -1 Q-11 12 0 12 Q11 12 10 -1 Q9 -12 0 -7Z', pale, 0.8);
    else {
      if (type === 'horse') o += figP('M-4 -13 L2 -20 Q18 -12 15 16 L8 8Z', K.acc) + figP('M-10 -8 L-12 -21 L-3 -13 L3 -13 L12 -21 L10 -8 Q11 2 7 9 Q10 19 0 19 Q-10 19 -7 9 Q-11 2 -10 -8Z', fur) + figO(0, 13, 7.5, 5.5, pale);
      else if (type === 'bull') o += figP('M-10 -5 L-19 -6 L-13 2Z M10 -5 L19 -6 L13 2Z', fur) + figP('M-12 -7 Q-8 -15 0 -13 Q8 -15 12 -7 Q13 6 8 13 Q0 18 -8 13 Q-13 6 -12 -7Z', fur) + figO(0, 9, 9, 6, pale);
      else o += figP('M-12 -3 L-12 -20 L-3 -12 L3 -12 L12 -20 L12 -3 Q18 6 9 10 Q0 16 -9 10 Q-18 6 -12 -3Z', fur) + figP('M-10.5 -16 L-10 -9 L-5 -11.5Z M10.5 -16 L10 -9 L5 -11.5Z', '#c4616a', 0.5) + figO(0, 7, type === 'cat' ? 7 : 6, type === 'cat' ? 5 : 7, pale);
    }
    o += figEye(-5, -3, 2.6, K.eye, '#fff', type === 'cat') + figEye(5, -3, 2.6, K.eye, '#fff', type === 'cat') + figS('M-9 -8.5 L-3 -7 M9 -8.5 L3 -7', figInk, 1.4);
    if (type === 'horse' || type === 'bull') o += figO(-3, type === 'bull' ? 8 : 13, 1.2, 1.7, figInk) + figO(3, type === 'bull' ? 8 : 13, 1.2, 1.7, figInk) + (type === 'bull' ? '<circle cx="0" cy="13" r="3" fill="none" stroke="#ffd76a" stroke-width="1.3"/>' : figS('M-3 16.5 q3 1.5 6 0'));
    else o += figP('M-2.5 3 Q0 1.5 2.5 3 Q1 6 0 6 Q-1 6 -2.5 3Z', figInk, 0.5) + figS('M0 6 v2 M-4 8 q2 2.5 4 0 q2 2.5 4 0') + (type === 'cat' ? figS('M-6 6 l-9 -1 M-6 8 l-8 3 M6 6 l9 -1 M6 8 l8 3', figCream, 0.6) : '') + figS('M-3.4 9.3 l1 2 l1 -1.5 M3.4 9.3 l-1 2 l-1 -1.5', '#fff', 0.8);
    return o;
  }

  /* standing figure: spirits, giants, witches, mer-folk, centaurs */
  function figure(K, f) {
    var o = '', big = f.size === 'big', small = f.size === 'small';
    var sx = big ? 1.18 : small ? 0.8 : 1, cx = 60, ty = small ? 46 : big ? 22 : 30;
    function X(v) { return h(cx + (v - 60) * sx); }
    /* "x,y" pairs on the 60-wide body, y measured from the shoulders (or from b) */
    function D(s, b) {
      return s.replace(/([a-zA-Z])([^a-zA-Z]*)/g, function (m, c, a) {
        var rel = c >= 'a';
        return c + a.replace(/(-?[\d.]+),(-?[\d.]+)/g, function (p, x, y) { return rel ? h(x * sx) + ' ' + y : X(+x) + ' ' + h((b === undefined ? ty : b) + +y); });
      });
    }
    var lower = f.lower || 'robe', waist = ty + 46;
    var ht = f.head || 'human', reg = K.id.slice(0, 2), n = +K.id.replace(/\D/g, '') || 0;
    var bone = !!f.skeleton, ghost = lower === 'float' && !bone;
    var monster = !ghost && !bone && !!(f.horn || f.eye === '1' || f.beak || f.nose === 'long' || f.mouth === 'fang' || f.mouth === 'wide' || ht !== 'human' && ht !== 'hood' || lower === 'scorp' || big && (f.hair === 'wild' || f.hold === 'club'));
    var tones = ['#ffdcbc', '#f7c9a0', '#fbd5b0', '#e8b088'];
    if (reg === 'mi' || reg === 'am' || reg === 'se') tones = ['#d99a6c', '#c4845a', '#e2ab7c', '#b9774e'];
    var skin = f.skin || (bone ? '#eee6d0' : ghost ? '#dbe6f2' : monster ? K.F : tones[n % 4]);
    var cloth = monster ? K.F2 : K.F;
    var old = f.beard === 'white' || f.nose === 'long' && f.hold === 'staff';
    var hairC = old ? '#e9e4d8' : f.hair === 'wild' ? K.acc : ghost || reg === 'kr' || reg === 'jp' || reg === 'cn' || reg === 'se' || reg === 'mi' || reg === 'am' ? '#1c1426' : ['#f0c65c', '#8a4a28', '#c9552c', '#3a2418'][n % 4];
    var hy = ty + 6, hs = small ? 1.04 : big ? 1.1 : 1.08, hx = 60;
    if (f.neck === 'long') { hy = ty - 2; hx = 86; }
    function G(x, y, s, body) { return '<g transform="translate(' + h(x) + ' ' + h(y) + ') scale(' + s + ')">' + body + '</g>'; }
    var human = ht === 'human' || ht === 'hood', hood = ht === 'hood' || f.hat === 'hood';

    if (f.aura) o += figO(60, 58, 46, 50, K.eye, 0.14) + figO(60, 54, 33, 37, K.eye, 0.14) + figS('M22 40 v6 M19 43 h6 M98 62 v6 M95 65 h6 M94 24 v4 M92 26 h4', '#fff8dc', 1.2);
    if (f.wing) o += wings(K, f.wing, cx + 4, ty + 34, 1) + '<g transform="translate(120 0) scale(-1 1)">' + wings(K, f.wing, 120 - cx + 4, ty + 34, 1) + '</g>';

    /* hair behind the body */
    if (human && !f.headless) {
      if (f.hair === 'long') o += G(X(hx), hy, hs, figP('M-12 -8 Q-19 14 -18 32 Q-13 30 -10 38 Q-4 32 0 36 Q5 32 10 38 Q13 30 18 32 Q19 14 12 -8Z', hairC) + figS('M-14 8 Q-15 20 -13 29 M14 8 Q15 20 13 29', '#fff', 0.8, 0.25));
      if (f.hair === 'wild') o += G(X(hx), hy, hs, figP('M-10 14 L-21 17 L-15 8 L-23 4 L-15 -2 L-21 -12 L-11 -10 L-12 -21 L-3 -15 L2 -23 L6 -14 L15 -20 L13 -9 L22 -10 L15 -1 L22 6 L14 8 L20 18 L10 14Z', hairC));
    }

    /* lower body */
    var feet = function (x, y, c) { var k = sx * 6; return figP('M' + h(X(x) - k) + ' ' + h(y + 2) + ' q0 -7 ' + h(k) + ' -6 q' + h(k) + ' -1 ' + h(k) + ' 6 z', c); };
    switch (lower) {
      case 'fish':
        o += figP(D('M48,-2 Q46,30 66,40 Q84,46 92,38 L106,26 Q102,42 100,46 L110,56 Q86,58 64,50 Q36,40 40,-2 Z', waist), K.F2) + figS(D('M45,10 q6,5 12,0 q6,5 12,0 M50,20 q6,5 12,0 q6,5 12,0 M58,30 q6,5 12,0 q5,4 10,1 M92,40 L104,31 M94,45 L104,53', waist), figCream, 0.9, 0.65);
        break;
      case 'snake':
        var sn = D('M56,0 Q52,26 70,30 Q100,36 86,48 Q60,58 30,48', waist);
        o += figLimb(sn, 12, K.F2) + figS(sn, figCream, 2.5, 0.45) + figS(D('M45,48 l4,5 M58,49 l2,5 M74,46 l1,6', waist), figInk, 1, 0.7);
        break;
      case 'horse':
        o += figLimb(D('M86,14 L89,62 M56,14 L55,62', waist), 5, K.F2) + figLimb(D('M100,6 Q114,12 108,32', waist), 5, hairC);
        o += figP(D('M46,-2 Q56,-7 66,-3 L92,-2 Q106,2 101,15 Q97,24 86,22 L56,22 Q42,20 46,-2 Z', waist), K.F) + figLimb(D('M80,18 L79,63 M48,18 L47,63', waist), 6, K.F) + figS(D('M76,64 h7 M44,64 h7 M85,63 h7 M52,63 h7', waist), figInk, 3.5);
        break;
      case 'legs': case 'goat': case 'bird': case 'scorp':
        if (lower === 'scorp') {
          o += figLimb(D('M64,6 Q96,24 100,-4 Q98,-22 86,-18', waist), 6, K.F) + figP(D('M87,-21 l-9,-3 l5,10 z', waist), '#ffd76a');
          o += figS(D('M52,6 l-14,4 l-4,12 M52,11 l-9,10 l-1,11 M68,6 l14,4 l4,12 M68,11 l9,10 l1,11', waist), figInk, 3.4) + figS(D('M52,6 l-14,4 l-4,12 M52,11 l-9,10 l-1,11 M68,6 l14,4 l4,12 M68,11 l9,10 l1,11', waist), K.acc, 1.8) + figP(D('M46,2 Q60,24 74,2 Z', waist), K.F);
        } else {
          var goat = lower === 'goat', leg = monster || goat || lower === 'bird' ? skin : K.F2;
          o += figLimb(D(goat ? 'M52,0 Q44,20 55,30 L51,50' : 'M53,0 L50,49', waist), big ? 10 : 8, goat ? K.F2 : leg) + figLimb(D(goat ? 'M68,0 Q76,20 65,30 L69,50' : 'M67,0 L70,49', waist), big ? 10 : 8, goat ? K.F2 : leg);
          if (goat) o += figS(D('M48,53 h7 M65,53 h7', waist), figInk, 4.5);
          else if (lower === 'bird') o += figS(D('M50,49 l-7,5 m7,-5 l0,7 m0,-7 l6,5 M70,49 l-6,5 m6,-5 l0,7 m0,-7 l7,5', waist), '#f2c14e', 2);
          else o += feet(49, waist + 52, '#4a2a22') + feet(71, waist + 52, '#4a2a22');
          o += figP(D('M46,-6 L74,-6 L78,14 L68,10 L60,18 L52,10 L42,14 Z', waist), cloth);
        }
        break;
      case 'float':
        o += figO(60, waist + 46, 30 * sx, 7, K.eye, 0.2) + figP(D('M47,-8 Q42,22 34,40 Q44,36 44,48 Q52,40 56,44 Q58,56 72,58 Q66,50 70,40 Q78,48 88,38 Q76,26 73,-8 Z', waist), cloth) + figS(D('M52,6 Q50,24 46,36 M62,8 Q64,26 60,40 M70,6 Q72,22 80,34', waist), figCream, 0.9, 0.5);
        break;
      default:
        var hem = 112 - waist;
        o += feet(50, 114, '#3a2030') + feet(70, 114, '#3a2030');
        o += figP(D('M47,-6 Q42,14 32,' + hem + ' Q46,' + (hem + 5) + ' 60,' + (hem + 1) + ' Q74,' + (hem + 5) + ' 88,' + hem + ' Q78,14 73,-6 Z', waist), cloth);
        o += figP(D('M55,4 L49,' + (hem + 1.5) + ' L71,' + (hem + 1.5) + ' L65,4 Z', waist), K.F2, 0.8) + figS(D('M34,' + (hem - 4) + ' Q48,' + (hem + 1) + ' 60,' + (hem - 3) + ' Q72,' + (hem + 1) + ' 86,' + (hem - 4), waist), K.acc, 2.6) + figS(D('M44,12 L39,' + (hem - 8) + ' M76,12 L81,' + (hem - 8), waist), figInk, 0.8, 0.4);
    }

    /* torso, collar, sash */
    var bare = bone || lower === 'fish' || monster && big && !f.armor;
    var torso = D('M46,19 Q48,15 60,15 Q72,15 74,19 Q75,32 71,', ty) + h(waist + 2) + ' Q' + X(60) + ' ' + h(waist + 5) + ' ' + X(49) + ' ' + h(waist + 2) + D(' Q45,32 46,19 Z');
    o += figP(torso, bone ? K.F2 : bare ? skin : cloth);
    if (bone) o += figS(D('M60,19 L60,44 M50,23 Q60,28 70,23 M50,30 Q60,35 70,30 M52,37 Q60,41 68,37'), skin, 2.2);
    else if (bare) o += lower === 'fish' ? figP(D('M47,24 Q53,21 60,27 Q67,21 73,24 Q70,33 60,31 Q50,33 47,24 Z'), K.acc) : figS(D('M51,27 Q56,31 59,27 M61,27 Q64,31 69,27 M60,33 v7'), figInk, 0.9, 0.55);
    else o += figP(D('M52,16 L60,29 L68,16 Q60,13 52,16 Z'), figCream, 0.8) + figS(D('M51,16 L61,31 L69,17 M61,31 L55,36'), K.acc, 2.2);
    if (f.armor) o += figP(D('M49,19 Q60,25 71,19 L70,37 Q60,44 50,37 Z'), '#c9a24e') + figS(D('M60,23 v17 M51,29 Q60,34 69,29'), '#fff0b8', 1) + figP(D('M42,26 Q40,15 52,17 L51,24 Z M78,26 Q80,15 68,17 L69,24 Z'), '#c9a24e');
    var by = waist - ty - 5;
    o += figP(D('M48,' + by + ' Q60,' + (by + 3) + ' 72,' + by + ' L72,' + (by + 6) + ' Q60,' + (by + 9) + ' 48,' + (by + 6) + ' Z'), K.acc) + figP(D('M53,' + (by + 6) + ' L50,' + (by + 19) + ' L55,' + (by + 17) + ' L57,' + (by + 7) + ' Z'), K.acc, 0.8) + '<circle cx="' + X(55) + '" cy="' + h(ty + by + 5) + '" r="2.8" fill="#ffd76a" stroke="' + figInk + '" stroke-width=".9"/>';

    /* arms, held thing, hands */
    var arm = function (s) { /* s = -1 left, 1 right */
      var a = function (d) { return D(d.replace(/(-?[\d.]+),/g, function (m, v) { return (60 + s * v) + ','; })); };
      if (bare || bone) return figLimb(a('M13,20 Q23,30 22,43'), big ? 7.5 : bone ? 3 : 5.5, skin) + figS(a('M19,39 L25,38'), K.acc, 3);
      return figP(a('M10,17 Q21,18 28,41 Q23,46 17,43 Q17,32 11,29 Z'), cloth) + figS(a('M27,39.5 Q22,44 17,41.5'), K.acc, 2.6);
    };
    if (+f.arms > 2) [-1, 1].forEach(function (s) { o += figLimb(D('M' + (60 + s * 12) + ',24 Q' + (60 + s * 30) + ',26 ' + (60 + s * 33) + ',12'), 4.6, skin) + figHand(+X(60 + s * 33), ty + 11, skin, 3.2); });
    o += arm(-1) + arm(1);
    switch (f.hold) {
      case 'club': o += figP(D('M80,48 L90,14 Q90,0 99,1 Q108,4 103,14 L85,49 Z'), '#8a5a30') + '<g fill="#ffd76a" stroke="' + figInk + '" stroke-width=".6"><circle cx="' + X(99) + '" cy="' + (ty + 7) + '" r="1.8"/><circle cx="' + X(93) + '" cy="' + (ty + 14) + '" r="1.8"/><circle cx="' + X(97) + '" cy="' + (ty + 18) + '" r="1.8"/></g>'; break;
      case 'staff': o += figLimb(D('M81,66 L88,-4'), 2.2, '#9a6a3a') + figO(X(88), ty - 8, 8, 8, K.eye, 0.3) + '<circle cx="' + X(88) + '" cy="' + (ty - 8) + '" r="4.2" fill="' + K.eye + '"' + K.rim(1) + '/>' + figO(+X(88) + 1.3, ty - 9.5, 1.2, 1.2, '#fff'); break;
      case 'spear': o += figLimb(D('M80,70 L89,-6'), 1.8, '#9a6a3a') + figP(D('M90,-19 L85,-8 L89,-5 L93,-8 Z'), '#eef4fa') + figS(D('M88,-4 q4,4 2,9'), '#e2574c', 2); break;
      case 'lantern': var lx = +X(83); o += figS(D('M83,43 L83,50'), '#ffd76a', 1.2) + figO(lx, ty + 57, 11, 11, K.eye, 0.25) + figP('M' + (lx - 4) + ' ' + (ty + 50) + ' h8 q5 7 0 13 h-8 q-5 -6 0 -13 z', K.eye) + figS('M' + (lx - 4) + ' ' + (ty + 50) + ' h8 M' + (lx - 4) + ' ' + (ty + 63) + ' h8', '#8a5a20', 2); break;
      case 'head': o += G(X(84), ty + 49, 0.62, figP('M-12 -2 C-12 -18 12 -18 12 -2 C12 8 6 13 0 13 C-6 13 -12 8 -12 -2Z', skin, 1.6) + figP('M-13 0 Q-15 -18 0 -16 Q15 -18 13 0 Q6 -12 -13 0Z', hairC, 1.4) + figEye(-4.5, 0, 2.8, '#c4302a', '#fff') + figEye(4.5, 0, 2.8, '#c4302a', '#fff') + figS('M-5 7 Q0 10 6 6', figInk, 1.6)); break;
      case 'sword': o += figP(D('M80,42 L96,3 L99,1 L99,6 L85,44 Z'), '#e6eef8') + figS(D('M84,38 L96,8'), '#8aa0c0', 0.7) + figLimb(D('M77,39 L89,45 M82,44 L80,50'), 2, '#ffd76a'); break;
      case 'fan': o += figP(D('M82,45 L81,25 Q94,20 101,34 Z'), figCream) + figS(D('M82,45 L86,25 M82,45 L93,26 M82,45 L98,30'), '#c4302a', 1); break;
      case 'harp': o += figLimb(D('M80,50 Q99,42 93,21 Q86,25 80,24 L80,50'), 2, '#d9a94c') + figS(D('M83,26 L83,46 M86,26 L86,44 M89,25 L89,39'), '#fff8dc', 0.6); break;
    }
    o += figHand(+X(38), ty + 45, skin, big ? 4.6 : 3.7) + figHand(+X(82), ty + 45, skin, big ? 4.6 : 3.7);

    /* neck and head */
    if (f.neck === 'long') {
      var nk = D('M60,17 Q34,0 70,-12 Q90,-19 86,-6');
      o += figLimb(nk, 5, skin);
      cx += 26 * sx;
    }
    if (f.headless) {
      o += figP(D('M53,17 Q53,10 60,11 Q67,10 67,17 Q60,20 53,17 Z'), K.F2) + figO(X(60), ty + 8, 9, 11, K.eye, 0.25) + K.flame(+X(60), ty + 13, 0.9, K.eye);
    } else if (!human) {
      var F = '';
      if (/^(ape|horse|bull|canine|cat)$/.test(ht)) F = G(X(60), hy, hs, (f.horn ? horns(K, f.horn, 0, -11, 0.95) : '') + figBeast(K, ht));
      else { var H = head(K, ht, +X(62), hy, 1.1); if (f.horn) F += horns(K, f.horn, H.top[0], H.top[1] + 2, 0.8); F += H.svg + K.eyeAt(H.eye[0], H.eye[1], 2); }
      o += F;
    } else {
      var g = '', blank = f.face === 'none', one = f.eye === '1';
      if (f.horn) g += horns(K, f.horn, 0, -12, 1);
      if (hood) g += figP('M-17 14 Q-20 -18 0 -21 Q20 -18 17 14 Q0 20 -17 14Z', K.F2);
      if (f.ears === 'point') g += figP('M-11 -3 L-23 -10 L-12 7Z M11 -3 L23 -10 L12 7Z', skin) + figS('M-18 -6 L-13 1 M18 -6 L13 1', '#c4616a', 1, 0.6);
      else g += figO(-12, 1.5, 2.8, 3.5, skin) + figO(12, 1.5, 2.8, 3.5, skin);
      g += figP('M-12 -2 C-12 -18 12 -18 12 -2 C12 7 6 12.5 0 12.5 C-6 12.5 -12 7 -12 -2Z', skin);
      var iris = monster ? '#c4302a' : ['#5a3420', '#2c4a78', '#2f6a4a', '#5a3420'][reg === 'kr' || reg === 'jp' || reg === 'cn' ? 0 : n % 4];
      if (blank) g += figO(-3, -5, 6, 4, '#fff', 0.3) + figO(-6.5, 4, 3, 1.8, '#ff7a7a', 0.3) + figO(6.5, 4, 3, 1.8, '#ff7a7a', 0.3);
      else if (bone) g += figO(-4.8, -0.5, 3.6, 4, '#1a1026') + figO(4.8, -0.5, 3.6, 4, '#1a1026') + K.eyeAt(-4.6, 0, 1.3) + K.eyeAt(5, 0, 1.3) + figP('M0 3 L-1.8 6 L1.8 6Z', '#1a1026', 0.3) + figS('M-6 8.5 Q0 10 6 8.5 M-3 7.5 v3 M0 8 v3 M3 7.5 v3', figInk, 0.9);
      else {
        if (ghost) g += figO(-4.8, 0, 3.8, 3.6, '#2a1c44', 0.85) + figO(4.8, 0, 3.8, 3.6, '#2a1c44', 0.85) + K.eyeAt(-4.6, 0.4, 1.4) + K.eyeAt(5, 0.4, 1.4) + figS('M-6 4 v4 M6 4 v5.5', '#6a7ab0', 1, 0.6) + figO(0, 8, 1.9, 2.6, '#2a1c44');
        else {
          if (one) g += figEye(0, -1, 5.4, K.eye, '#fff');
          else {
            g += figEye(-4.8, 0.5, 2.9, iris, monster ? '#ffe97a' : '#fff', monster) + figEye(4.8, 0.5, 2.9, iris, monster ? '#ffe97a' : '#fff', monster);
            if (f.eye === '3') g += figEye(0, -6.5, 2, iris, '#fff');
            if (f.hair === 'long' && !monster && !f.beard) g += figS('M-8 -1 l-2 -1.5 M8 -1 l2 -1.5', figInk, 0.9);
          }
          g += figS(one ? 'M-6 -9 Q0 -11.5 6 -9' : monster ? 'M-9 -6 L-2.5 -3.5 M9 -6 L2.5 -3.5' : 'M-7.5 -4.5 Q-5 -6.2 -2.5 -5 M7.5 -4.5 Q5 -6.2 2.5 -5', old ? '#f4efe2' : figInk, monster || old ? 1.8 : 1);
          if (!monster) g += figO(-7.5, 5, 2.5, 1.5, '#ff6f6f', 0.4) + figO(7.5, 5, 2.5, 1.5, '#ff6f6f', 0.4);
          if (f.nose !== 'long' && !f.beak) g += figS('M-0.5 4 q1.5 1 2 -0.3', figInk, 0.9, 0.7);
          if (f.mouth === 'wide') g += figP('M-7 6 Q0 8 7 6 Q5 12 0 12 Q-5 12 -7 6Z', '#7a1f2c', 0.9) + figS('M-5.5 7 Q0 8.6 5.5 7', '#fff', 1.6) + figO(0, 10.6, 2.6, 1.1, '#ff8a8a');
          else if (f.mouth === 'fang') g += figP('M-5 7 Q0 9 5 7 Q0 12 -5 7Z', '#7a1f2c', 0.9) + figP('M-4 7.4 l1.3 4 l1.4 -3.4Z M4 7.4 l-1.3 4 l-1.4 -3.4Z', '#fff', 0.5);
          else g += monster ? figS('M-4 8 Q0 10.5 4 7.5') + figP('M2 8.8 l1 2.4 l1 -2.9Z', '#fff', 0.4) : figS('M-2.8 7.6 Q0 10 2.8 7.6', '#8a2f38', 1.3);
        }
      }
      if (f.beard) g += figP('M-11 4 Q-13 17 0 24 Q13 17 11 4 Q6 9 0 6.5 Q-6 9 -11 4Z', f.beard === 'white' ? '#f1ece0' : f.hair === 'wild' ? hairC : '#5a3420') + figP('M0 6.5 Q-6 4 -8 9 Q-3 10 0 7.5 Q3 10 8 9 Q6 4 0 6.5Z', f.beard === 'white' ? '#fff' : '#7a4a2c', 0.6) + figS('M-5 14 q2 4 4 6 M5 14 q-1 3 -3 5', figInk, 0.7, 0.35);
      if (f.nose === 'long') g += figP('M-2 0 Q-12 2 -20 5 Q-22 9 -17 9 Q-8 8 1 5Z', monster ? '#e0563e' : skin);
      if (f.beak) g += figP('M-6 4 Q0 1.5 6 4 Q3 8 0 11 Q-3 8 -6 4Z', '#f2b23e') + figS('M-5 5.5 Q0 7.5 5 5.5', figInk, 0.8);
      /* fringe */
      if (!hood && f.hair !== 'none') {
        if (f.hair === 'long') g += figP('M-12.5 5 Q-15 -16 0 -15.5 Q15 -16 12.5 5 Q10 -3 9 -7 Q4 -4 1 -10 Q-4 -3 -9 -5 Q-11 -1 -12.5 5Z', hairC) + figS('M-7 -11 Q-2 -14 4 -12.5', '#fff', 1.2, 0.35);
        else if (f.hair === 'wild') g += figP('M-12.5 0 Q-15 -16 0 -16 Q15 -16 12.5 0 L8 -8 L5 -5 L2 -11 L-2 -6 L-5 -10 L-8 -5Z', hairC);
        else if (!monster && !bone && !blank) g += figP('M-12.3 0 Q-15 -16 0 -15.5 Q15 -16 12.3 0 Q9 -8 5 -8.5 Q-4 -5 -9 -8 Q-11 -5 -12.3 0Z', hairC) + figS('M-6 -12 Q-2 -14 3 -13', '#fff', 1.2, 0.3);
        if (ghost && f.hair === 'long') g += figS('M-6 -10 Q-10 0 -8 12 M3 -11 Q1 -4 3 -1', hairC, 1.5);
      }
      switch (f.hat) {
        case 'straw': g += figP('M-21 -6 Q-8 -10 0 -22 Q8 -10 21 -6 Q0 -12 -21 -6Z', '#e0b45a') + figS('M-7 -13 L-13 -8.5 M7 -13 L13 -8.5 M0 -19 V-11', '#8a5a20', 0.8) + figS('M-9 -12 Q0 -15 9 -12', K.acc, 2); break;
        case 'point': g += figP('M-12 -10 Q-4 -20 6 -30 Q14 -31 17 -24 Q10 -26 9 -22 Q10 -15 12 -10Z', K.F2) + figS('M-10 -12 Q0 -15 11 -12', '#ffd76a', 2.4) + figP('M-19 -8 Q0 -16 19 -8 Q0 -5 -19 -8Z', K.F2); break;
        case 'crown': g += figP('M-10 -10 L-11 -23 L-5 -17 L0 -25 L5 -17 L11 -23 L10 -10 Q0 -13 -10 -10Z', '#ffd76a') + figO(0, -15.5, 1.8, 2.2, '#e2475c') + figO(-6, -14, 1.2, 1.2, '#7ae0ff') + figO(6, -14, 1.2, 1.2, '#7ae0ff'); break;
        case 'cap': g += figP('M-12 -8 Q-11 -22 0 -21 Q11 -22 12 -8 Q0 -13 -12 -8Z', K.acc) + figP('M-13.5 -9 Q0 -15 13.5 -9 L13 -5 Q0 -11 -13 -5Z', K.F2) + figO(0, -21, 2.4, 2.4, '#ffd76a'); break;
        case 'gat': g += figP('M-8 -10 L-6.5 -23 Q0 -25 6.5 -23 L8 -10Z', '#1d1620') + '<ellipse cx="0" cy="-10" rx="21" ry="3.6" fill="#1d1620" opacity=".94" stroke="#e8cf8a" stroke-width=".7"/>' + figS('M-7.5 -13 Q0 -11 7.5 -13', K.acc, 1.6) + figS('M-12 -9 Q-9 16 0 17 Q9 16 12 -9', '#e8cf8a', 0.6, 0.8); break;
        case 'veil': g += '<path d="M-13 -7 Q0 -21 13 -7 L18 26 Q0 20 -18 26Z M-10 -5 Q-12 12 0 14 Q12 12 10 -5 Q0 -11 -10 -5Z" fill="#f6f2ea" fill-rule="evenodd" opacity=".8" stroke="#e8cf8a" stroke-width=".8"/>'; break;
        case 'helm': g += figS('M-12 -9 Q-22 -10 -21 -22 M12 -9 Q22 -10 21 -22', figCream, 4) + figP('M-13 -4 Q-14 -20 0 -20 Q14 -20 13 -4 Q7 -10 2 -9 L0 -5 L-2 -9 Q-7 -10 -13 -4Z', '#c9a24e') + figS('M0 -19 V-10', '#fff0b8', 1.4); break;
      }
      o += G(X(60), hy, hs, g);
    }
    if (f.flame) o += K.flame(X(32), ty + 68, 1.1) + K.flame(X(90), ty + 64, 0.9) + K.flame(X(60) - 26, ty + 36, 0.6, '#ffd76a');
    if (f.chains) [-1, 1].forEach(function (s) { for (var i = 0; i < 5; i++) o += '<ellipse cx="' + X(60 + s * (22 + i * 1.6)) + '" cy="' + (ty + 44 + i * 5) + '" rx="' + (i % 2 ? 1.4 : 2.6) + '" ry="3.2" fill="none" stroke="#b8c4d4" stroke-width="1.5"/>'; });
    return o;
  }

  /* sea creatures */
  function sea(K, f) {
    var o = f.glow ? colAura(K.eye, 50, 0.14) : '', k = f.kind || 'octo', i, t;
    function smile(x, y, w) { return '<path d="M' + x + ' ' + y + ' q' + (w / 2) + ' ' + (w / 2) + ' ' + w + ' 0" fill="none" stroke="' + colDark + '" stroke-width="1.6" stroke-linecap="round"/>'; }
    function blush(x, y) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="4" ry="2.4" fill="#ff7a8a" opacity=".5"/>'; }
    if (k === 'octo' || k === 'squid') {
      var arms = [[40, 64, 10, 60, 30, 36, 6, 30], [80, 64, 110, 60, 90, 36, 114, 30], [40, 68, 20, 92, 24, 66, 5, 84], [80, 68, 100, 92, 96, 66, 115, 84],
        [48, 70, 40, 92, 10, 88, 20, 112], [72, 70, 80, 92, 110, 88, 100, 112], [55, 70, 56, 94, 32, 104, 46, 116], [65, 70, 64, 94, 88, 104, 74, 116]];
      arms.forEach(function (p, n) {
        o += colBody(K, p, 10, 1.6, { bare: true });
        var d = '';
        for (t = 0.3; t < 0.85; t += 0.17) { var q = bz(p, t); d += '<circle cx="' + h(q[0]) + '" cy="' + h(q[1]) + '" r="' + h(1.9 - t) + '"/>'; }
        o += '<g fill="' + colCream + '" opacity=".85">' + d + '</g>';
      });
      if (k === 'squid') o += K.p('M37 40 L18 48 L40 58Z M83 40 L102 48 L80 58Z', K.F2) + K.p('M60 3 Q82 24 82 58 Q84 74 60 76 Q36 74 38 58 Q38 24 60 3Z');
      else o += K.p('M30 56 Q26 12 60 12 Q94 12 90 56 Q94 76 60 76 Q26 76 30 56Z');
      o += '<path d="M40 30 Q44 19 57 17" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".45"/><g fill="' + K.acc + '" opacity=".55"><circle cx="70" cy="26" r="3.4"/><circle cx="78" cy="36" r="2.2"/><circle cx="66" cy="35" r="1.6"/></g>';
      return o + colEye(K, 47, 52, 7, true) + colEye(K, 73, 52, 7, true) + smile(54, 64, 12) + blush(37, 63) + blush(83, 63) + colBubbles([[14, 16, 4], [23, 7, 2], [103, 14, 3], [108, 56, 2]]);
    }
    if (k === 'whale' || k === 'fish' || k === 'catfish' || k === 'shark') {
      var whale = k === 'whale';
      o += K.p(whale ? 'M90 64 Q104 58 102 42 Q94 38 92 28 Q104 28 108 38 Q110 28 119 28 Q119 40 110 46 Q114 66 92 80Z' : 'M90 58 Q104 52 117 36 Q112 56 108 66 Q112 78 117 96 Q104 80 90 76Z', K.F2);
      if (!whale) o += K.l('M96 66 L112 46 M97 67 L108 66 M96 69 L112 86', 0.9, 0.6);
      if (k === 'shark') o += K.p('M50 44 Q62 26 72 12 Q70 34 82 46Z', K.F2);
      else if (!whale) o += K.p('M40 46 Q50 18 62 30 Q66 20 72 34 Q80 30 80 50Z', K.acc, 1) + K.l('M50 40 L54 28 M60 40 L63 30 M70 42 L73 34', 0.8, 0.8);
      o += K.p('M12 66 Q14 40 48 38 Q82 36 96 64 Q98 72 90 78 Q72 96 46 96 Q14 92 12 66Z');
      o += '<path d="M13 72 Q30 80 52 78 Q74 76 92 76 Q74 96 46 95 Q18 92 13 72Z" fill="' + colCream + '" opacity=".8"/>';
      if (whale) o += K.l('M22 82 Q44 88 76 82 M28 88 Q46 93 66 88', 0.8, 0.8);
      if (f.pat === 'scale') { var d = ''; for (i = 0; i < 3; i++) for (t = 0; t < 5; t++) d += 'M' + (42 + t * 9 + (i % 2) * 4.5) + ' ' + (44 + i * 9) + ' q7 4.5 0 9'; o += K.l(d, 1, 0.75); }
      o += K.p(whale ? 'M50 72 Q62 76 72 98 Q52 96 46 80Z' : 'M50 70 Q66 68 70 86 Q56 84 48 76Z', K.F2);
      if (!whale) o += K.l('M40 52 q8 12 0 26', 1.2, 0.8);
      if (k === 'shark') o += K.l('M46 56 q4 8 0 16 M52 57 q4 7 0 14', 1.1, 0.8);
      if (k === 'catfish') o += K.l('M16 66 C2 62 0 76 6 92 M18 72 C10 84 8 96 18 104 M22 56 C12 42 2 48 4 56', 1.6, 0.95);
      if (whale && f.spout) o += '<path d="M44 38 Q44 20 30 16 Q20 16 22 26 M44 38 Q46 16 60 14 Q68 16 66 24 M44 38 V8" fill="none" stroke="#dff6ff" stroke-width="2.6" stroke-linecap="round"/>' + colBubbles([[20, 32, 2.4], [70, 30, 2], [44, 4, 2.6]]);
      if (f.skeleton) o += '<path d="M36 62 H92 M46 46 Q40 62 48 90 M57 44 Q51 62 59 90 M68 46 Q62 62 70 86 M78 50 Q73 63 80 80 M16 62 Q30 44 42 50 Q46 66 36 74" fill="none" stroke="#fbf7e8" stroke-width="2.4" stroke-linecap="round"/>' + K.flame(96, 40, 0.8, '#8fe8ff') + K.flame(18, 36, 0.6, '#8fe8ff');
      o += f.teeth ? '<path d="M14 73 Q26 78 40 74 Q34 88 22 84Z" fill="#7a1f2c"/><path d="M15 73 l3 5 l3 -3.6 l3 5 l3 -4.4 l3 5 l3 -4.6 l3 3.8 l3 -4 M19 82 l3 -4 l3 5 l3 -4.4 l3 3.6" fill="none" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>' : smile(16, 73, 16);
      if (f.lure) o += K.l('M32 40 C28 12 12 8 9 20', 1.4, 1) + '<circle cx="9" cy="23" r="9" fill="' + K.eye + '" opacity=".3"/><circle cx="9" cy="23" r="4.4" fill="' + K.eye + '"' + K.rim(1) + '/>';
      if (f.island) o += K.p('M30 40 Q40 22 52 28 Q62 18 72 30 Q80 30 82 40Z', '#3f6b4a', 1) + K.l('M56 28 V12 M56 14 q-6 -2 -10 2 M56 14 q6 -2 10 2', 1.4, 0.9);
      if (f.horn) o += horns(K, f.horn, 34, 40, 0.9);
      return o + colEye(K, 29, 58, 6.4, true) + blush(36, 69) + colWaves(98) + colBubbles([[8, 36, 3], [13, 28, 1.6], [102, 16, 2.4]]);
    }
    if (k === 'crab') {
      var legs = 'M30 78 L14 72 L6 90 M30 86 L14 88 L12 104 M36 94 L24 102 L26 114';
      o += K.tube(legs, 4) + '<g transform="translate(120 0) scale(-1 1)">' + K.tube(legs, 4) + '</g>';
      var arm = K.tube('M36 72 Q18 70 22 52', 6) + K.p('M24 56 C4 56 2 34 14 22 Q14 36 22 38 Q22 28 30 20 C42 34 40 52 24 56Z') + K.l('M10 36 q0 10 10 15', 1, 0.7);
      o += arm + '<g transform="translate(120 0) scale(-1 1)">' + arm + '</g>';
      o += K.l('M50 62 L47 46 M70 62 L73 46', 3, 1) + K.p('M22 80 L28 68 L32 70 Q42 56 60 56 Q78 56 88 70 L92 68 L98 80 Q90 100 60 100 Q30 100 22 80Z');
      o += '<path d="M34 90 Q60 100 86 90 Q76 98 60 98 Q44 98 34 90Z" fill="' + colCream + '" opacity=".8"/>' + K.l('M40 68 Q60 60 80 68 M34 78 q6 -4 10 1 M86 78 q-6 -4 -10 1', 0.9, 0.7);
      o += '<g fill="' + K.acc + '" opacity=".6"><circle cx="54" cy="66" r="2.4"/><circle cx="66" cy="68" r="1.8"/><circle cx="72" cy="64" r="1.2"/></g>';
      o += f.face === 'human' ? K.l('M44 76 Q50 72 56 78 M64 78 Q70 72 76 76', 1.6, 0.95) + smile(50, 86, 20) : smile(52, 82, 16) + blush(44, 84) + blush(76, 84);
      return o + colEye(K, 47, 43, 6, true) + colEye(K, 73, 43, 6, true) + colWaves(102) + colBubbles([[56, 22, 3], [64, 14, 2], [58, 6, 1.4]]);
    }
    if (k === 'turtle') {
      o += K.p('M36 94 Q22 96 16 112 L40 112 L48 100Z M84 94 Q98 96 104 112 L80 112 L72 100Z', K.F2) + K.p('M98 92 l16 6 l-16 4Z', K.F2, 1);
      o += '<path d="M19 112 l-2 4 M26 112 v4 M33 112 l2 4 M87 112 l-2 4 M94 112 v4 M101 112 l2 4" stroke="' + colCream + '" stroke-width="1.7" stroke-linecap="round"/>';
      o += K.p('M26 92 Q28 44 66 42 Q104 44 106 92Z');
      o += K.l('M55 57 L75 57 L82 70 L75 83 L55 83 L48 70Z M55 57 L50 47 M75 57 L81 47 M82 70 L102 70 M75 83 L82 92 M55 83 L48 92 M48 70 L30 68', 1.3, 0.85);
      o += '<path d="M57 60 L73 60 L78 70 L73 80 L57 80 L52 70Z" fill="' + K.acc + '" opacity=".25"/>';
      o += K.p('M24 90 Q66 98 108 90 L104 100 Q66 110 28 100Z', K.F2) + K.l('M42 94 v9 M56 96 v9 M70 96 v9 M84 95 v9 M96 93 v8', 0.9, 0.8);
      if (f.island) o += K.p('M44 46 Q50 28 60 34 Q68 22 78 36 Q84 36 86 48 Q66 40 44 46Z', '#3f6b4a', 1);
      o += K.p('M38 98 Q12 98 7 76 Q4 56 22 54 Q38 56 38 74Z') + '<path d="M9 77 Q14 92 34 96 L36 86 Q18 86 9 77Z" fill="' + colCream + '" opacity=".8"/>';
      o += colEye(K, 19, 68, 4.8, true) + smile(9, 78, 12) + blush(28, 78);
      if (f.snake) {
        o += colBody(K, [96, 90, 124, 76, 116, 52, 96, 52], 8, 9, { b: -1 }) + colBody(K, [96, 52, 70, 52, 76, 14, 58, 20], 9, 7, { b: -1 });
        o += colHead(K, 54, 21, 0.75, { tongue: true });
      }
      return o + colWaves(104);
    }
    o += K.p('M22 64 Q22 18 60 18 Q98 18 98 64 Q90 74 79 64 Q70 74 60 64 Q50 74 41 64 Q30 74 22 64Z');
    for (t = 0; t < 5; t++) o += K.tube('M' + (34 + t * 13) + ' 70 C' + (22 + t * 13) + ' 84 ' + (48 + t * 13) + ' 96 ' + (34 + t * 13) + ' 112', 2.4);
    return o + '<path d="M32 40 Q38 25 54 23" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".45"/>' + colEye(K, 47, 46, 5.5, true) + colEye(K, 73, 46, 5.5, true) + smile(54, 56, 12) + blush(38, 55) + blush(82, 55) + colBubbles([[12, 30, 3], [106, 22, 2.4], [110, 84, 3]]);
  }

  /* giant spider (+ optional upper body of a woman) */
  function spider(K, f) {
    var woman = f.upper === 'woman', i;
    var o = '<path d="M60 0 V60 M0 8 L34 0 M0 30 L22 0 M0 8 Q10 14 8 24 M9 3 Q22 14 14 14 M120 8 L86 0 M120 30 L98 0 M120 8 Q110 14 112 24 M111 3 Q98 14 106 14" fill="none" stroke="#fff" stroke-width=".7" opacity=".4"/>';
    var legs = '', tips = '';
    [[50, 72, 28, 38, 9, 62], [50, 78, 20, 54, 5, 88], [51, 84, 20, 72, 10, 108], [52, 90, 32, 88, 28, 114]].forEach(function (l) {
      var d = 'M' + l[0] + ' ' + l[1] + ' Q' + (l[2] + 4) + ' ' + (l[3] - 4) + ' ' + l[2] + ' ' + l[3] + ' Q' + (l[4] + 1) + ' ' + (l[3] + 6) + ' ' + l[4] + ' ' + l[5];
      legs += K.tube(d, 3.8) + '<circle cx="' + l[2] + '" cy="' + l[3] + '" r="3" fill="' + K.acc + '"' + K.rim(0.8) + '/>';
      tips += 'M' + l[4] + ' ' + l[5] + ' l-2 4 ';
    });
    legs += K.l(tips, 1.6, 1);
    o += legs + '<g transform="translate(120 0) scale(-1 1)">' + legs + '</g>';
    o += K.e(60, 97, 24, 19) + K.l('M37 92 l-5 -3 M38 104 l-5 3 M83 92 l5 -3 M82 104 l5 3 M48 115 l-2 4 M72 115 l2 4', 0.9, 0.8);
    o += '<path d="M42 90 Q48 81 58 81" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".35"/>';
    if (f.pat === 'mark') o += '<path d="M50 88 L60 97 L70 88 L66 101 L72 110 L60 104 L48 110 L54 101Z" fill="' + K.acc + '"' + K.rim(0.8) + '/>';
    if (f.pat === 'web') o += K.l('M60 80 V115 M40 88 L80 108 M80 88 L40 108 M48 92 Q60 87 72 92 Q76 98 72 104 Q60 110 48 104 Q44 98 48 92', 1, 0.75);
    if (woman) {
      o += '<path d="M60 22 Q42 24 44 46 Q44 66 32 80 Q48 80 54 62 L66 62 Q72 80 90 76 Q76 66 76 46 Q78 24 60 22Z" fill="#141018"' + K.rim(1) + '/>';
      o += K.p('M48 84 Q46 62 52 52 L60 50 L68 52 Q74 62 72 84 Q60 90 48 84Z') + K.p('M52 54 Q38 60 36 74 L46 72 L52 64Z M68 54 Q82 60 84 74 L74 72 L68 64Z', K.F2);
      o += K.l('M52 52 L62 66 M68 52 L58 66', 1.2, 0.95) + '<path d="M49 70 Q60 74 71 70 V77 Q60 81 49 77Z" fill="' + K.acc + '"' + K.rim(0.8) + '/>';
      o += '<ellipse cx="60" cy="38" rx="10.5" ry="11.5" fill="#fbe6d8"' + K.rim(1) + '/><path d="M49 37 Q49 24 61 25 Q72 26 71 38 Q64 36 62 29 Q58 36 49 37Z" fill="#141018"/>';
      o += colEye(K, 55.5, 39, 2.6, true) + colEye(K, 64.5, 39, 2.6, true) + '<path d="M57.5 45 q2.5 1.8 5 0" fill="none" stroke="#c4243f" stroke-width="1.8" stroke-linecap="round"/>';
      return o + K.l('M64 26 L82 16 M66 29 L84 24', 1.4, 1) + '<circle cx="82" cy="16" r="2.6" fill="' + K.acc + '"/><circle cx="84" cy="24" r="2" fill="' + K.acc + '"/>';
    }
    o += K.e(60, 71, 17, 15);
    o += '<path d="M53 82 Q50 90 56 92 Q55 87 58 83Z M67 82 Q70 90 64 92 Q65 87 62 83Z" fill="' + colCream + '"' + K.rim(0.7) + '/>';
    o += colEye(K, 52.5, 72, 5.6, true) + colEye(K, 67.5, 72, 5.6, true) + colEye(K, 55, 62, 2.4, true) + colEye(K, 65, 62, 2.4, true) + colEye(K, 46.5, 65, 1.7, true) + colEye(K, 73.5, 65, 1.7, true);
    return o + '<path d="M57 80 q3 2.6 6 0" fill="none" stroke="' + colDark + '" stroke-width="1.4" stroke-linecap="round"/>';
  }

  /* spirits and objects that come alive */
  function spirit(K, f) {
    var o = wngDefs(K), k = f.kind || 'orb', i, a;
    function aura(key, y, r) { return wngGlow(K, key, 60, y, r || 56); }
    switch (k) {
      case 'wisp':
        o += aura('e', 70) + wngBlaze(26, 70, 0.75, K.F2, 0.9) + wngBlaze(97, 56, 0.6, K.F2, 0.9);
        o += wngEye(K, 26, 62, 1.6) + wngEye(K, 97, 50, 1.3);
        o += K.p('M60 110 C28 108 24 78 40 62 Q34 54 36 42 Q46 52 50 46 C48 30 60 18 74 10 C68 28 76 34 80 46 Q88 42 90 32 C100 52 88 56 94 74 C100 96 82 110 60 110 Z');
        o += wngFill('M60 106 C38 104 36 84 48 72 Q50 78 54 76 C50 62 62 54 70 40 C68 58 86 66 86 84 C86 100 74 106 60 106 Z', K.eye, 0.42);
        o += wngGlow(K, 'w', 60, 86, 26, 22) + wngSpark(30, 36, 3.5) + wngSpark(94, 98, 3);
        return o + wngFace(K, 60, 80, 10, 5, 'grin');
      case 'sheet':
        o += aura('e', 60) + K.p('M30 112 Q26 80 34 58 Q14 66 12 82 Q10 56 34 42 Q42 16 60 16 Q80 16 86 42 Q110 40 110 22 Q118 50 88 60 Q94 84 90 112 Q82 100 74 112 Q67 100 60 112 Q52 100 45 112 Q37 100 30 112 Z');
        o += wngFill('M74 22 Q92 50 86 72 Q92 90 90 110 Q82 100 76 108 Q84 66 74 22 Z', INK, 0.22) + wngGlow(K, 'w', 48, 32, 18, 14);
        o += wngLine('M42 74 Q36 90 40 102 M76 76 Q80 90 76 102 M58 90 Q56 98 60 104', GOLD, 0.9, 0.5) + wngSpark(20, 30, 4) + wngSpark(102, 92, 3);
        return o + wngFace(K, 60, 46, 11, 5.5, 'oh');
      case 'egg':
        o += aura('w', 52, 52) + K.p('M42 78 Q32 98 24 116 L96 116 Q88 98 78 78 Q60 94 42 78 Z');
        o += wngFill('M48 82 L62 100 L74 82 L68 84 L61 93 L54 85 Z', '#fff6e6', 0.95) + wngLine('M60 99 q-4 8 -8 14 M62 99 q3 8 5 15', K.acc, 3);
        if (f.skin) for (i = -1; i < 2; i += 2) o += wngFeather(K, 60 + i * 24, 56, 60 + i * 54, 30, 7, K.F2, K.acc) + wngFeather(K, 60 + i * 24, 66, 60 + i * 52, 72, 6, K.F2, K.acc);
        o += K.p('M60 12 Q86 14 89 52 Q90 88 60 92 Q30 88 31 52 Q34 14 60 12 Z', f.skin || '#f4ebda');
        o += wngFill('M72 16 Q92 40 86 66 Q80 90 60 91 Q86 70 72 16 Z', '#6a3c20', 0.2) + wngGlow(K, 'w', 48, 34, 17, 20);
        if (!f.skin) o += K.p('M31 52 Q30 12 60 12 Q92 12 89 52 Q92 70 98 80 Q84 76 84 52 Q80 30 66 24 Q52 34 36 34 Q34 42 36 58 Q34 74 22 82 Q32 66 31 52 Z', INK, 1);
        return o + wngSpark(20, 26, 3.5) + wngSpark(102, 42, 3);
      case 'wall':
        o += aura('e', 60) + K.p('M28 108 h16 v8 h-18 Z M76 108 h16 l2 8 h-18 Z') + K.p('M14 110 L18 26 Q60 12 102 26 L106 110 Z');
        o += wngFill('M84 22 L102 26 L106 110 L88 110 Z', INK, 0.25) + wngFill('M20 28 Q60 16 100 28 L100 34 Q60 24 20 34 Z', '#fff', 0.2);
        o += K.l('M18 42 H102 M17 80 H103 M16 96 H104 M40 24 V42 M74 22 V42 M30 80 V96 M66 80 V96 M46 96 V110 M84 96 V110', 0.9, 0.55);
        o += wngFill('M18 30 q10 -4 18 -2 q-2 6 -6 5 q-1 6 -6 4 q-3 4 -6 1 Z M104 96 q-8 0 -10 6 q-8 -1 -8 8 h20 Z', '#7fae5a', 0.95);
        return o + wngFace(K, 60, 58, 15, 6, 'smile');
      case 'shadow':
        o += aura('a', 56, 58) + K.p('M60 10 Q82 12 83 40 Q88 58 104 66 Q92 68 90 64 Q92 90 106 114 Q92 106 86 116 Q76 104 68 116 Q60 104 52 116 Q42 104 34 116 Q28 106 14 114 Q28 90 30 64 Q28 68 16 66 Q32 58 37 40 Q40 12 60 10 Z', '#0d0b14');
        o += wngGlow(K, 'a', 60, 84, 24, 28, 0.55) + wngLine('M42 62 Q36 84 40 98 M78 62 Q86 82 80 100 M60 70 q-8 10 0 18 q8 6 2 12', K.acc, 1.4, 0.6);
        o += wngSpark(20, 34, 3, K.eye) + wngSpark(100, 40, 4, K.eye);
        o += wngFill('M46 52 Q60 60 74 52 Q70 64 60 64 Q50 64 46 52 Z', K.eye, 0.9) + wngLine('M52 55 l2 5 l3 -4 l3 6 l3 -5 l3 3 l2 -5', '#0d0b14', 1.3);
        return o + wngEye(K, 49, 36, 5.5, true) + '<g transform="translate(142 0) scale(-1 1)">' + wngEye(K, 71, 36, 5.5, true) + '</g>';
      case 'umbrella':
        o += aura('e', 50) + K.tube('M60 58 Q58 80 62 98', 7) + wngFill('M58 98 h8 v6 h-8 Z', '#ffe3c4') + K.p('M42 105 H80 V112 H42 Z M48 112 v6 h7 v-6 M68 112 v6 h7 v-6', GOLD2, 1);
        o += K.p('M10 68 Q14 20 60 8 Q106 20 110 68 Q98 60 88 68 Q79 60 69 68 Q60 60 50 68 Q41 60 32 68 Q22 60 10 68 Z');
        o += wngFill('M60 8 Q44 24 32 68 Q41 60 50 68 Q50 36 60 8 Z M60 8 Q82 24 88 68 Q98 60 110 68 Q106 22 60 8 Z', INK, 0.2) + wngGlow(K, 'w', 38, 30, 18, 14);
        o += K.l('M60 8 Q36 28 32 68 M60 8 Q84 28 88 68', 1, 0.7) + K.c(60, 8, 3, GOLD, 0.8);
        o += K.p('M50 55 Q60 60 72 55 Q72 62 70 66 Q84 84 74 92 Q66 96 64 86 Q62 76 52 66 Z', '#ee5a63', 1) + wngLine('M60 62 Q70 76 70 87', '#9c2434', 1.2);
        return o + wngEye(K, 59, 36, 12) + wngCheek(36, 50, 6) + wngCheek(84, 50, 6);
      case 'lantern':
        o += aura('a', 62, 58) + K.l('M60 2 V14', 1.4, 1) + K.p('M42 14 H78 L76 24 H44 Z', INK, 1.2);
        o += K.p('M42 24 Q18 60 42 98 H78 Q102 60 78 24 Z') + wngGlow(K, 'w', 60, 56, 30, 36, 0.75);
        o += K.l('M36 36 Q60 42 84 36 M31 50 Q60 56 89 50 M30 66 Q44 70 48 69 M72 69 Q84 68 90 66 M35 84 Q60 92 85 84', 0.9, 0.6) + K.p('M42 98 H78 L75 108 H45 Z', INK, 1.2);
        o += wngFill('M38 68 Q60 76 82 68 Q76 90 60 90 Q44 90 38 68 Z', '#2a0e10') + wngFill('M46 71 l3 6 l4 -5 Z M74 71 l-3 6 l-4 -5 Z', '#fff6e0');
        o += K.p('M52 82 Q60 78 68 82 Q72 100 64 108 Q58 112 55 106 Q60 100 52 82 Z', '#ee5a63', 0.9) + wngLine('M60 84 Q64 96 61 103', '#9c2434', 1.1);
        return o + wngEye(K, 48, 52, 8) + wngLine('M68 54 Q75 46 82 54', INK, 2.6) + wngSpark(16, 40, 3.5, '#ffd27a') + wngSpark(104, 80, 3, '#ffd27a');
      case 'wheel':
        o += aura('a', 64, 60);
        for (i = 0; i < 12; i++) { a = i / 12 * Math.PI * 2; var fx = h(60 + Math.cos(a) * 34), fy = h(64 + Math.sin(a) * 34); o += '<g transform="rotate(' + (i * 30 + 55) + ' ' + fx + ' ' + fy + ')">' + wngBlaze(fx, fy, 1, '#e2492f') + wngBlaze(fx, fy, 0.65, '#ffa63c') + wngBlaze(fx, fy, 0.3, '#ffe9a0') + '</g>'; }
        o += '<circle cx="60" cy="64" r="34" fill="#2a1210" fill-opacity=".55" stroke="' + GOLD + '" stroke-width="9"/><circle cx="60" cy="64" r="34" fill="none" stroke="' + K.F + '" stroke-width="6"/>';
        for (i = 0; i < 8; i++) { a = i / 8 * Math.PI * 2; o += K.tube('M' + h(60 + Math.cos(a) * 18) + ' ' + h(64 + Math.sin(a) * 18) + ' L' + h(60 + Math.cos(a) * 30) + ' ' + h(64 + Math.sin(a) * 30), 3); }
        o += K.c(60, 64, 21, '#f2c9a0') + wngFill('M39 62 Q40 42 60 43 Q80 42 81 62 Q72 50 60 52 Q48 50 39 62 Z', INK) + wngFill('M42 72 Q50 94 60 87 Q70 94 78 72 Q68 80 60 76 Q52 80 42 72 Z', INK);
        o += wngEye(K, 52, 62, 4, true) + '<g transform="translate(136 0) scale(-1 1)">' + wngEye(K, 68, 62, 4, true) + '</g>';
        return o + wngLine('M54 74 Q60 70 66 74', '#7a1f1f', 1.8);
      case 'cloth':
        o += aura('w', 60, 52) + K.p('M24 24 Q58 2 94 16 Q84 34 92 52 Q104 74 86 88 Q70 98 82 108 Q96 114 108 100 Q104 122 80 118 Q52 110 62 90 Q48 98 34 92 Q46 76 30 64 Q18 46 24 24 Z', '#f6f2e8');
        o += wngFill('M92 52 Q104 74 86 88 Q70 98 82 108 Q60 98 74 86 Q94 76 92 52 Z M24 24 Q38 30 36 46 Q34 58 30 64 Q18 46 24 24 Z', '#8c84a8', 0.45);
        o += wngLine('M34 24 Q56 14 82 18 M40 82 Q58 86 70 76', '#8c84a8', 1.2, 0.7) + K.p('M28 56 Q10 54 10 66 Q18 62 18 68 Q22 62 30 66 Z M88 46 Q106 38 110 50 Q102 50 104 56 Q98 52 90 58 Z', '#f6f2e8', 1);
        return o + wngFace(K, 59, 40, 12, 5.5, 'smile') + wngSpark(20, 92, 3.5) + wngSpark(106, 26, 3);
      case 'ship':
        o += aura('e', 56, 60) + K.tube('M40 80 V14', 2.4) + K.tube('M80 80 V24', 2.4);
        o += K.p('M16 20 Q40 28 66 18 Q74 46 62 70 L58 64 L52 72 L44 66 L36 74 L30 68 L20 72 Q30 46 16 20 Z', '#e9e2d0') + K.p('M72 30 Q90 36 102 28 Q108 48 100 66 L94 60 L88 70 L82 64 L74 68 Q82 48 72 30 Z', '#d6cfc0');
        o += wngFill('M56 20 L66 18 Q74 46 62 70 L58 64 Q68 44 56 20 Z', INK, 0.18);
        o += wngFace(K, 41, 38, 10, 5, 'fang') + K.p('M40 14 l16 4 l-6 3 l6 4 l-16 2 Z', K.acc, 0.8);
        o += K.p('M6 74 Q14 84 30 82 L92 82 Q108 80 114 68 Q112 96 96 106 L24 106 Q12 96 6 74 Z') + K.l('M14 90 Q60 96 106 88', 1.2, 0.7);
        for (i = 30; i < 100; i += 20) o += wngGlow(K, 'e', i, 96, 7) + K.c(i, 96, 2.8, K.eye, 0.9);
        return o + wngLine('M0 110 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0', '#bfe8ff', 2, 0.8) + wngBlaze(108, 62, 0.45, K.eye, 0.9) + wngBlaze(10, 60, 0.45, K.eye, 0.9);
      case 'tree':
        o += aura('e', 70) + K.p('M46 116 Q54 108 52 96 Q48 76 52 60 L68 60 Q74 80 68 96 Q68 108 76 116 Q66 112 60 116 Q54 112 46 116 Z');
        o += K.tube('M52 80 Q40 80 36 68', 3) + K.tube('M68 78 Q80 76 84 68', 3);
        [[32, 52, 17], [88, 52, 17], [42, 30, 19], [78, 30, 19], [60, 24, 21], [60, 46, 20]].forEach(function (q, n) { o += K.c(q[0], q[1], q[2], n % 2 ? K.F : K.F2, 1) + wngGlow(K, 'w', q[0] - 5, q[1] - 7, q[2] * 0.6, q[2] * 0.45, 0.45); });
        o += K.l('M38 26 q8 -8 16 -2 M66 20 q10 -4 14 6 M24 50 q6 -7 13 -2 M82 54 q8 -6 14 0', 1, 0.6);
        for (i = 0; i < 2; i++) { var tx = i ? 98 : 22, ty = i ? 92 : 98; o += K.e(tx, ty + 11, 5, 7, '#f4fbf0', 0.8) + K.c(tx, ty, 8, '#f4fbf0', 0.8) + wngFill('M' + (tx - 4) + ' ' + (ty - 1) + ' a1.8 2.2 0 1 0 .1 0 Z M' + (tx + 3) + ' ' + (ty - 2) + ' a1.6 2 0 1 0 .1 0 Z M' + tx + ' ' + (ty + 2) + ' a1.4 1.8 0 1 0 .1 0 Z', INK); }
        return o + wngFace(K, 60, 78, 6.5, 3.8, 'smile');
      case 'cloud':
        o += aura('e', 66);
        if (f.zap) o += K.p('M56 88 L40 108 L52 106 L44 122 L74 98 L60 100 L70 88 Z', K.eye, 1.2);
        else o += wngLine('M20 98 h22 a4 4 0 1 1 -4 4 M54 104 h34 a5 5 0 1 0 -5 -5 M34 112 h24', '#fff', 1.8, 0.75);
        var puff = 'M30 92 C10 92 8 68 28 66 C24 46 46 36 54 46 C62 28 92 34 90 56 C112 54 116 92 92 92 Z';
        o += K.p(puff) + wngGlow(K, 'w', 68, 46, 18, 13) + wngGlow(K, 'w', 36, 66, 15, 11) + wngFill('M30 92 Q22 90 18 84 Q60 94 108 80 Q104 92 92 92 Z', INK, 0.2);
        o += K.l('M22 76 q4 -10 14 -8 M76 40 q10 2 10 12 M92 66 q10 0 10 10', 0.9, 0.6);
        return o + wngFace(K, 60, 66, 11, 5.2, f.zap ? 'fang' : 'oh') + wngSpark(20, 40, 3.5) + wngSpark(100, 34, 3);
      case 'skull':
        o += aura('a', 56, 58) + wngBlaze(22, 100, 1.1, K.acc, 0.75) + wngBlaze(100, 100, 1.1, K.acc, 0.75);
        o += K.p('M28 62 Q26 14 60 14 Q96 14 92 62 Q92 76 80 79 L77 90 Q60 96 43 90 L40 79 Q28 76 28 62 Z', '#efe6d4');
        o += wngFill('M76 18 Q96 34 91 64 Q90 76 80 79 L77 90 L70 92 Q92 56 76 18 Z', '#6a5030', 0.3) + wngGlow(K, 'w', 46, 28, 17, 12) + wngLine('M62 15 l-4 9 l6 6 l-3 8', '#5f4a34', 1.2);
        o += '<g fill="#141018"><ellipse cx="46" cy="55" rx="11" ry="12"/><ellipse cx="74" cy="55" rx="11" ry="12"/><path d="M60 66 l-5 8 q5 3 10 0 Z"/></g>';
        o += K.p('M44 92 Q60 98 76 92 L73 106 Q60 112 47 106 Z', '#e2d8c4') + wngLine('M46 84 Q60 89 74 84 M50 82 v8 M57 84 v8 M64 84 v8 M71 82 v8', '#5f4a34', 1.3);
        o += K.p('M10 112 q0 -16 8 -16 q2 -8 6 0 q5 -7 6 2 q6 -3 3 8 l-5 8 Z M110 112 q0 -16 -8 -16 q-2 -8 -6 0 q-5 -7 -6 2 q-6 -3 -3 8 l5 8 Z', '#efe6d4', 1);
        return o + wngEye(K, 47, 57, 5.5, true) + '<g transform="translate(146 0) scale(-1 1)">' + wngEye(K, 73, 57, 5.5, true) + '</g>';
      case 'bread':
        o += aura('a', 68, 54) + K.c(60, 68, 36, f.skin || '#d9a35a');
        o += wngFill('M84 41 Q104 66 88 92 Q72 108 50 102 Q92 94 84 41 Z', '#7a3c10', 0.3) + wngGlow(K, 'w', 46, 48, 18, 13) + wngLine('M40 46 q10 -10 22 -8 M68 40 q8 2 12 8 M36 90 q8 8 18 9', '#fff0c0', 2.4, 0.75);
        o += '<g fill="#8a4a18" opacity=".5"><circle cx="34" cy="62" r="1.6"/><circle cx="82" cy="54" r="2"/><circle cx="76" cy="92" r="1.8"/><circle cx="46" cy="94" r="1.3"/></g>';
        o += wngLine('M8 100 h14 M4 90 h12 M12 110 h18', '#fff', 1.6, 0.6) + wngSpark(100, 38, 4) + wngSpark(104, 100, 2.5);
        return o + wngFace(K, 60, 64, 12, 6, 'grin');
      case 'mirror':
        o += '<ellipse cx="60" cy="52" rx="28" ry="34" fill="' + GOLD2 + '"/><ellipse cx="60" cy="52" rx="23" ry="29" fill="' + K.F + '"/>' + K.tube('M60 86 V114', 4);
        return o + wngFace(K, 60, 50, 9, 4, 'smile');
      case 'pot':
        o += K.p('M34 46 Q26 90 44 108 H76 Q94 90 86 46 Z') + K.e(60, 46, 28, 8, K.F2);
        return o + wngFace(K, 60, 72, 10, 4, 'smile');
      case 'toad':
        o += aura(f.mist ? 'a' : 'e', 70);
        o += K.p('M16 108 Q10 72 34 64 Q60 48 86 64 Q110 72 104 108 Z') + K.c(40, 58, 15) + K.c(80, 58, 15);
        o += wngFill('M30 92 Q60 80 90 92 Q88 108 60 108 Q32 108 30 92 Z', '#f0e8b0', 0.55) + wngGlow(K, 'w', 60, 66, 16, 7);
        o += K.p('M10 112 Q10 90 28 90 Q36 98 34 108 l6 4 h-10 l-2 4 l-5 -4 l-8 4 l2 -5 Z M110 112 Q110 90 92 90 Q84 98 86 108 l-6 4 h10 l2 4 l5 -4 l8 4 l-2 -5 Z', K.F2);
        o += '<g fill="' + GOLD + '" opacity=".5"><circle cx="24" cy="78" r="2.6"/><circle cx="31" cy="86" r="1.6"/><circle cx="96" cy="78" r="2.8"/><circle cx="88" cy="86" r="1.6"/><circle cx="60" cy="62" r="2"/></g>';
        o += wngLine('M34 80 Q60 96 86 80', INK, 2.2) + wngCheek(31, 74, 6) + wngCheek(89, 74, 6) + wngLine('M54 72 h1 M65 72 h1', INK, 2);
        if (f.mist) o += wngGlow(K, 'w', 24, 110, 28, 9, 0.6) + wngGlow(K, 'w', 94, 112, 30, 9, 0.6);
        return o + wngEye(K, 40, 56, 9) + wngEye(K, 80, 56, 9);
      case 'centipede':
        var P2 = [100, 108, 120, 60, 10, 100, 34, 44];
        o += aura('a', 72);
        for (var q = 0.98; q > 0.06; q -= 0.092) {
          var pt = bz(P2, q), n = bzN(P2, q), r = 10.5 - q * 4;
          for (i = -1; i < 2; i += 2) { var d = 'M' + h(pt[0]) + ' ' + h(pt[1]) + ' l' + h(i * n[0] * 12) + ' ' + h(i * n[1] * 12) + ' l' + h(i * n[0] * 4 + 3) + ' ' + h(i * n[1] * 4 + 6); o += wngLine(d, GOLD, 3.4) + wngLine(d, K.acc, 1.6); }
          o += K.c(pt[0], pt[1], r) + wngGlow(K, 'w', pt[0] - 2, pt[1] - 3, r * 0.7, r * 0.5, 0.7);
        }
        o += wngLine('M26 26 Q18 6 4 12 M40 26 Q42 6 58 8', GOLD, 1.8) + K.c(4, 12, 2.4, K.acc, 0.8) + K.c(58, 8, 2.4, K.acc, 0.8);
        o += K.p('M22 46 Q14 56 24 64 Q22 56 30 54 Z M42 48 Q54 56 46 66 Q46 56 36 55 Z', GOLD2, 1) + K.c(32, 40, 16) + wngGlow(K, 'w', 28, 32, 9, 6);
        return o + wngFace(K, 32, 38, 6.5, 4.6, 'fang');
      case 'vortex':
        o += aura('e', 66, 60);
        for (i = 0; i < 6; i++) { var rx = 52 - i * 7, ry = 34 - i * 4.4, vy = 60 + i * 5; o += '<ellipse cx="60" cy="' + vy + '" rx="' + rx + '" ry="' + h(ry) + '" fill="' + (i % 2 ? K.F2 : K.F) + '" stroke="' + GOLD + '" stroke-width=".8"/>' + wngLine('M' + (60 - rx + 6) + ' ' + vy + ' a' + (rx - 6) + ' ' + h(ry * 0.7) + ' 0 0 1 ' + (rx - 6) + ' ' + h(-ry * 0.7), '#e8ffff', 1.6, 0.65); }
        o += K.e(60, 90, 15, 8, '#05070c') + wngLine('M48 89 l4 5 l3 -6 l5 7 l5 -7 l3 6 l4 -5', '#e8ffff', 1.4);
        o += wngSpark(14, 34, 3.5) + wngSpark(104, 24, 3) + wngLine('M12 88 q-6 -10 4 -16 M108 86 q8 -8 0 -18', '#bfe8ff', 2, 0.8);
        return o + wngEye(K, 46, 52, 7, true) + '<g transform="translate(148 0) scale(-1 1)">' + wngEye(K, 74, 52, 7, true) + '</g>';
      default:
        o += aura('e', 64, 60);
        for (i = -1; i < 2; i += 2) o += wngFeather(K, 60 + i * 24, 60, 60 + i * 56, 26, 8, K.F2, K.acc) + wngFeather(K, 60 + i * 26, 68, 60 + i * 57, 52, 7, K.F2, K.acc) + wngFeather(K, 60 + i * 26, 74, 60 + i * 50, 80, 6, K.F2, K.acc);
        o += K.c(60, 66, 31) + wngGlow(K, 'w', 48, 50, 17, 13) + wngFill('M78 41 Q98 66 82 86 Q68 100 48 94 Q86 86 78 41 Z', INK, 0.22);
        o += wngBlaze(60, 38, 0.8, K.eye, 0.9) + wngSpark(22, 100, 3.5) + wngSpark(98, 102, 3) + wngSpark(60, 110, 2.5);
        return o + wngFace(K, 60, 63, 11, 5.5, 'grin');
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
