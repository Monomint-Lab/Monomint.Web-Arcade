/* 삼국 대행진 · 툰 클레이 화풍 (v1.23.0)
   설계서 v4의 화풍: 굵은 외곽선 + 셀 셰이딩 + 점토 질감. 그림 파일 없이 SVG 문자열로 그리고,
   브라우저가 한 번 이미지로 바꾼 뒤 game.js가 캔버스에 구워 씁니다.
   준비가 덜 된 동안에는 units.js의 픽셀 그림이 그대로 대신 나옵니다. */
(function (root) {
  'use strict';
  var NAT = { shu: { A: '#3E9E5A', a: '#276B3D', L: '#9ADBA8', h: '蜀' }, wei: { A: '#3F72C8', a: '#26497F', L: '#A6C3F2', h: '魏' }, wu: { A: '#D2432F', a: '#93281C', L: '#F4A595', h: '吳' } };
  var INK = '#2B2118', O = '#241A14', SKIN = '#F6CFA6', GOLD = '#F0C040';
  var uidN = 0; function uid(p) { return p + (++uidN); }
  function lt(hex, k) {
    var n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255];
    c = c.map(function (v) { v = k > 1 ? v + (255 - v) * (k - 1) : v * k; return Math.max(0, Math.min(255, Math.round(v))); });
    return '#' + ((1 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1);
  }

  function mix(a, b, k) {   // a toward b by k (0..1)
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), o = 0;
    for (var sh = 16; sh >= 0; sh -= 8) { var u = x >> sh & 255, v = y >> sh & 255; o = o << 8 | Math.round(u + (v - u) * k); }
    return '#' + ((1 << 24) | o).toString(16).slice(1);
  }
  function cel(tag, a, fill, sh, sw) {
    var id = uid('c');
    return '<clipPath id="' + id + '"><' + tag + ' ' + a + '/></clipPath><' + tag + ' ' + a + ' fill="' + fill + '"/>' +
      '<path clip-path="url(#' + id + ')" fill-rule="evenodd" d="' + sh + '" fill="' + lt(fill, .74) + '"/>' +
      '<' + tag + ' ' + a + ' fill="none" stroke="' + O + '" stroke-width="' + (sw || 3) + '" stroke-linejoin="round"/>';
  }
  function cres(cx, cy, r) { /* everything outside a circle nudged up-left = lower-right crescent */
    var x = cx - r * .28, y = cy - r * .3, R = r * 1.02;
    return 'M-99 -99 H199 V199 H-99Z M' + (x - R) + ' ' + y + ' a' + R + ' ' + R + ' 0 1 0 ' + 2 * R + ' 0 a' + R + ' ' + R + ' 0 1 0 ' + -2 * R + ' 0Z';
  }
  function ball(cx, cy, r, fill, sw) { return cel('circle', 'cx="' + cx + '" cy="' + cy + '" r="' + r + '"', fill, cres(cx, cy, r), sw) + '<ellipse cx="' + (cx - r * .38) + '" cy="' + (cy - r * .42) + '" rx="' + r * .3 + '" ry="' + r * .2 + '" fill="#fff" opacity=".45"/>'; }
  function line(d, w, col) { return '<path d="' + d + '" fill="none" stroke="' + O + '" stroke-width="' + (w + 3) + '" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>'; }
  function shp(d, fill, sw) { return '<path d="' + d + '" fill="' + fill + '" stroke="' + O + '" stroke-width="' + (sw || 2.6) + '" stroke-linejoin="round"/>'; }

  /* ---------- T v3: 고해상도 툰 클레이 화가 (120×168 칸에 그리고 절반으로 줄임) ---------- */
  var OW = 5, WOOD = '#8A5A2B', STL = '#E4EAEE', STL0 = STL, HAIR = '#1E1712';
  function TC(tag, a, fill, sw, dx, dy) {
    var id = uid('t'); dx = dx == null ? 7 : dx; dy = dy == null ? 6 : dy;
    return '<clipPath id="' + id + '"><' + tag + ' ' + a + '/></clipPath><g clip-path="url(#' + id + ')"><' + tag + ' ' + a + ' fill="' + lt(fill, .66) + '"/>' +
      '<' + tag + ' ' + a + ' fill="' + lt(fill, .84) + '" transform="translate(' + (-dx * .45) + ' ' + (-dy * .45) + ')"/>' +
      '<' + tag + ' ' + a + ' fill="' + fill + '" transform="translate(' + (-dx) + ' ' + (-dy) + ')"/></g>' +
      '<' + tag + ' ' + a + ' fill="none" stroke="' + O + '" stroke-width="' + (sw || OW) + '" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  function TP(d, fill, sw, dx, dy) { return TC('path', 'd="' + d + '"', fill, sw, dx, dy); }
  function G(cx, cy, rx, ry) {
    return '<g transform="rotate(-28 ' + cx + ' ' + cy + ')"><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="#fff" opacity=".38"/><ellipse cx="' + (cx - rx * .2) + '" cy="' + (cy - ry * .15) + '" rx="' + (rx * .45) + '" ry="' + (ry * .45) + '" fill="#fff" opacity=".6"/></g>';
  }
  function TB(cx, cy, r, fill, sw) { return TC('circle', 'cx="' + cx + '" cy="' + cy + '" r="' + r + '"', fill, sw, r * .34, r * .3) + G(cx - r * .36, cy - r * .38, r * .32, r * .2); }
  function TL(d, w, col) { return '<path d="' + d + '" fill="none" stroke="' + O + '" stroke-width="' + (w + OW) + '" stroke-linecap="round" stroke-linejoin="round"/><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function SP(d, fill, sw) { return '<path d="' + d + '" fill="' + fill + '" stroke="' + O + '" stroke-width="' + (sw || 3.5) + '" stroke-linejoin="round" stroke-linecap="round"/>'; }
  function KL(d, col, w) { return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + (w || 3) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function scaled(d, fill) { /* 비늘 갑옷: 모양 안에 비늘 줄 */
    var id = uid('s'), s = '', r = 0;
    for (var y = 84; y < 146; y += 7, r++) for (var x = 20 + (r % 2) * 4.5; x < 100; x += 9) s += 'M' + x + ' ' + y + ' q4.5 5.5 9 0 ';
    return TP(d, fill) + '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath><path clip-path="url(#' + id + ')" d="' + s + '" fill="none" stroke="' + lt(fill, .58) + '" stroke-width="2"/>' +
      '<path d="' + d + '" fill="none" stroke="' + O + '" stroke-width="' + OW + '" stroke-linejoin="round"/>';
  }

  var WUP = null;
  function tassel(x, y, c) { return tassel0(x, y, c); }
  function tassel0(x, y, c) { c = c || '#D23A2E'; return SP('M' + (x - 7) + ' ' + y + ' Q' + x + ' ' + (y - 5) + ' ' + (x + 7) + ' ' + y + ' Q' + (x + 9) + ' ' + (y + 14) + ' ' + x + ' ' + (y + 21) + ' Q' + (x - 9) + ' ' + (y + 14) + ' ' + (x - 7) + ' ' + y + 'Z', c) + KL('M' + (x - 3) + ' ' + (y + 6) + ' V' + (y + 16) + ' M' + (x + 3) + ' ' + (y + 6) + ' V' + (y + 16), lt(c, .68), 2); }
  function collar(x, y) { return '<rect x="' + (x - 7.5) + '" y="' + y + '" width="15" height="8" rx="3" fill="' + GOLD + '" stroke="' + O + '" stroke-width="3.5"/>'; }
  function tWeapon(w) {
    /* v1.33.0: an awakened hero keeps its own weapon; the metal takes a little of the hero's colour and the tassel all of it */
    var o = '', STL = WUP ? mix(STL0, WUP.c, WUP.five ? .34 : .2) : STL0, tassel = WUP ? function (x, y) { return tassel0(x, y, WUP.c); } : tassel0;
    if (w === 'spear' || w === 'ji' || w === 'guandao' || w === 'snake') o += TL('M94 ' + (w === 'guandao' ? 22 : 6) + ' V154', 5, w === 'guandao' ? '#7A3A2A' : WOOD);
    if (w === 'spear' || w === 'ji') {
      o += TP('M94 -26 Q107 -8 94 8 Q81 -8 94 -26Z', STL, 4.5, 4, 3) + KL('M94 -18 V3', '#AEB9C2', 2);
      if (w === 'ji') o += TP('M92 0 Q72 -8 62 12 Q78 4 92 12Z', STL, 4.5, 3, 3);
      o += collar(94, 6) + tassel(94, 15);
    } else if (w === 'guandao') {
      o += TP('M90 -32 Q124 -32 130 4 Q132 32 110 52 Q110 30 99 22 L90 24Z', STL, 5, 7, 6);
      o += KL('M98 -24 Q120 -20 123 6', '#8FD6C8', 3.2);
      o += TL('M90 -32 Q84 -4 90 24', 4, GOLD);
      [-22, -10, 2, 14].forEach(function (y) { o += SP('M88 ' + y + ' l-6 3 6 3Z', GOLD, 2.4); });
      o += collar(94, 22) + tassel(94, 31) + SP('M90 152 L94 166 L98 152Z', STL, 3);
    } else if (w === 'snake') {
      o += TL('M94 6 Q104 -2 94 -10 Q84 -18 94 -26 Q104 -34 94 -42', 7, STL) + SP('M88 -40 L94 -60 L100 -40Z', STL, 3.5) + collar(94, 4) + tassel(94, 13);
    } else if (w === 'sword') {
      o += TP('M89 112 V44 L94 30 L99 44 V112Z', STL, 4.5, 3, 3) + KL('M94 44 V106', '#AEB9C2', 2);
      o += TP('M79 108 Q94 99 109 108 L107 117 Q94 112 81 117Z', GOLD, 4, 2, 2) + tassel(94, 128);
    } else if (w === 'dao') {
      o += TP('M89 112 V62 Q90 34 114 20 Q108 50 101 72 L100 112Z', STL, 4.5, 3, 3) + KL('M93 106 V62 Q95 44 107 32', '#AEB9C2', 2);
      o += SP('M80 106 h28 v8 h-28Z', GOLD, 3.5) + tassel(94, 126);
    } else if (w === 'fan') {
      o += TL('M94 118 V96', 5, WOOD);
      for (var i = -3; i <= 3; i++) {
        var a = i * 18 * Math.PI / 180, L = 42 - Math.abs(i) * 3, tx = 94 + Math.sin(a) * L, ty = 92 - Math.cos(a) * L, nx = Math.cos(a) * 7, ny = Math.sin(a) * 7, mx = 94 + (tx - 94) * .55, my = 92 + (ty - 92) * .55;
        o += SP('M94 92 Q' + (mx + nx).toFixed(1) + ' ' + (my + ny).toFixed(1) + ' ' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ' Q' + (mx - nx).toFixed(1) + ' ' + (my - ny).toFixed(1) + ' 94 92Z', '#FBFAF4', 3);
        o += KL('M' + (94 + (tx - 94) * .78).toFixed(1) + ' ' + (92 + (ty - 92) * .78).toFixed(1) + ' L' + tx.toFixed(1) + ' ' + ty.toFixed(1), '#2B2B33', 4.5);
        o += KL('M94 92 L' + (94 + (tx - 94) * .74).toFixed(1) + ' ' + (92 + (ty - 92) * .74).toFixed(1), '#CFC9BB', 1.6);
      }
      o += TB(94, 94, 7, GOLD, 3.5);
    } else if (w === 'club') {
      o += TL('M94 132 V96', 6, '#6B4426');
      for (var y = 40; y <= 88; y += 12) o += SP('M77 ' + y + ' l-9 4 9 4Z M111 ' + y + ' l9 4 -9 4Z', STL, 3);
      o += SP('M88 30 l6 -12 6 12Z', STL, 3);
      o += TC('rect', 'x="76" y="28" width="36" height="72" rx="18"', '#7A5230', 5, 6, 4);
      [[86, 44], [102, 54], [86, 66], [102, 78], [90, 88]].forEach(function (p) { o += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.2" fill="' + STL + '" stroke="' + O + '" stroke-width="2"/>'; });
    } else if (w === 'axe') {   // v1.7.0 서황: a long haft with one broad crescent blade
      o += TL('M94 140 V18', 6, WOOD);
      o += TP('M96 22 Q124 12 130 42 Q126 70 100 64 L96 58Z', STL, 4.5, 4, 3) + KL('M112 24 Q124 40 120 58', '#AEB9C2', 2);
      o += SP('M92 28 L80 36 L92 44Z', STL, 3) + collar(94, 66) + tassel(94, 75);
    } else if (w === 'whip') {
      o += TL('M94 134 V106', 6, '#D23A2E');
      for (var j = 0; j < 6; j++) o += TC('rect', 'x="87" y="' + (90 - j * 13) + '" width="14" height="13" rx="4"', j % 2 ? STL : '#BCC6CE', 3.5, 3, 2);
      o += TB(94, 18, 7, STL, 3.5);
    } else if (w === 'bow') {
      o += TL('M90 66 Q120 112 90 158', 5, WOOD) + KL('M90 66 V158', '#F4F1E8', 1.6);
    } else if (w === 'xbow' || w === 'rxbow') {   // v1.15.0 노병·연노병: a stock held level with a short bow across its nose
      o += TL('M64 124 L122 104', 6, WOOD) + TL('M104 86 Q130 98 124 128', 5, '#6B4426') + KL('M104 86 L124 128', '#F4F1E8', 1.6);
      if (w === 'rxbow') o += TC('rect', 'x="80" y="98" width="20" height="14" rx="3"', '#7A5232', 4, 2, 2) + KL('M84 102 h12 M84 107 h12', '#C9A06A', 2);
    } else if (w === 'torch') {   // v1.15.0 화공병: a pitch torch
      o += TL('M94 146 L104 18', 6, WOOD) + TC('rect', 'x="97" y="8" width="14" height="13" rx="3"', '#4A3426', 4, 2, 2);
      o += SP('M104 -34 Q124 -14 116 2 Q104 12 92 2 Q84 -14 104 -34Z', '#F28C28', 3.5) + SP('M104 -20 Q114 -8 109 1 Q104 5 99 1 Q95 -8 104 -20Z', '#FFD24A', 2.4);
    } else if (w === 'stick') {   // v1.15.0 고수: a drumstick with a felt head
      o += TL('M94 124 L116 78', 5, WOOD) + TB(117, 76, 7, '#F2D9A8', 3.5);
    }
    if (w === 'sword' || w === 'dao' || w === 'club' || w === 'whip') o = '<g transform="rotate(26 94 116)">' + o + '</g>';
    return o;
  }
  function tHorse(d, nat) {
    var c = d.horse, mane = d.mane || lt(c, .5), o = '';
    o += '<ellipse cx="60" cy="162" rx="56" ry="8" fill="#000" opacity=".2"/>';
    o += TP('M18 102 Q-2 106 2 138 Q14 124 22 114Z', mane, 4.5);
    o += TC('rect', 'x="8" y="140" width="104" height="13" rx="6.5"', '#A8743F', 4.5, 3, 3);
    [26, 40, 78, 92].forEach(function (x) { o += TC('rect', 'x="' + (x - 6) + '" y="112" width="12" height="32" rx="5"', lt(c, .92), 4.5, 3, 2) + '<rect x="' + (x - 6) + '" y="134" width="12" height="9" rx="3" fill="#3A2C22" stroke="' + O + '" stroke-width="3"/>'; });
    [28, 92].forEach(function (x) { o += TB(x, 156, 10, '#3A3A3A', 4.5) + '<circle cx="' + x + '" cy="156" r="3.6" fill="' + GOLD + '"/>'; });
    o += TC('ellipse', 'cx="58" cy="106" rx="44" ry="22"', c, 5, 7, 6) + G(36, 96, 11, 5);
    o += TP('M84 100 L94 70 Q100 56 116 58 Q131 60 133 74 L131 85 Q125 91 114 87 L108 85 L102 100Z', c, 5, 6, 5);
    o += SP('M106 60 L111 44 L118 59Z', c, 4);
    o += TP('M92 74 Q94 56 110 53 Q100 62 101 76 L95 94 Q88 88 92 74Z', mane, 4, 3, 3);
    o += '<circle cx="119" cy="70" r="3.6" fill="' + O + '"/><circle cx="118" cy="68.8" r="1.2" fill="#fff"/>' + KL('M127 80 q2 2 4 0', O, 2.4);
    o += KL('M104 66 Q118 78 131 76', '#D23A2E', 3.5);
    o += TP('M34 90 L82 90 L80 126 Q58 132 36 126Z', NAT[nat].A, 4.5, 4, 3) + KL('M38 120 Q58 126 78 120', GOLD, 3);
    o += TP('M38 92 Q40 80 50 84 Q58 88 66 84 Q76 80 78 92Z', '#6B4426', 4, 3, 3);
    return o;
  }
  function pauldron(cx, cy, kind) {
    var fill = kind === 'steel' ? '#B8C2CA' : GOLD, o = TC('ellipse', 'cx="' + cx + '" cy="' + cy + '" rx="15" ry="11"', fill, 4.5, 4, 3) + KL('M' + (cx - 12) + ' ' + (cy + 3) + ' Q' + cx + ' ' + (cy + 8) + ' ' + (cx + 12) + ' ' + (cy + 3), lt(fill, .66), 2.4) + G(cx - 5, cy - 4, 5, 3);
    if (kind === 'lion') o += '<circle cx="' + (cx - 4.5) + '" cy="' + (cy - 1) + '" r="1.9" fill="' + O + '"/><circle cx="' + (cx + 4.5) + '" cy="' + (cy - 1) + '" r="1.9" fill="' + O + '"/>' + KL('M' + (cx - 5) + ' ' + (cy + 4) + ' Q' + cx + ' ' + (cy + 8) + ' ' + (cx + 5) + ' ' + (cy + 4), O, 2.2) + KL('M' + (cx - 8) + ' ' + (cy - 5) + ' L' + (cx - 3) + ' ' + (cy - 3) + ' M' + (cx + 8) + ' ' + (cy - 5) + ' L' + (cx + 3) + ' ' + (cy - 3), O, 2);
    return o;
  }
  function eyeB(x, iris, sm) {
    return '<ellipse cx="' + x + '" cy="61" rx="6.8" ry="8.2" fill="#fff" stroke="' + O + '" stroke-width="3"/><ellipse cx="' + (x + .6) + '" cy="62.5" rx="' + (sm ? 3.4 : 5) + '" ry="' + (sm ? 4.4 : 6.4) + '" fill="' + (iris || '#3A2A1E') + '"/><circle cx="' + (x + .6) + '" cy="63" r="' + (sm ? 1.8 : 2.6) + '" fill="#120C08"/><circle cx="' + (x - 1.4) + '" cy="59" r="' + (sm ? 1.5 : 2.2) + '" fill="#fff"/><circle cx="' + (x + 2.6) + '" cy="65.5" r="1.1" fill="#fff"/>';
  }
  function tFace(d, skin) {
    var o = '', e = d.eyeT || 'bright', m = d.mouth || 'smile', bc = d.bc || HAIR, lb = bc === HAIR ? '#4A3A30' : lt(bc, .8);
    if (skin !== '#D9573F') o += '<ellipse cx="37" cy="73" rx="6.5" ry="3.8" fill="#F08A7A" opacity=".45"/><ellipse cx="83" cy="73" rx="6.5" ry="3.8" fill="#F08A7A" opacity=".45"/>';
    if (e === 'bright' || e === 'green') o += eyeB(46, e === 'green' ? '#2E8A57' : 0) + eyeB(74, e === 'green' ? '#2E8A57' : 0) + KL('M39 49 Q46 45 53 48 M67 48 Q74 45 81 49', HAIR, 3.6);
    else if (e === 'angry') o += eyeB(46, 0, 1) + eyeB(74, 0, 1) + SP('M35 45 L56 53 L55 58 L36 51Z M85 45 L64 53 L65 58 L84 51Z', HAIR, 2);
    else if (e === 'phoenix') o += SP('M35 63 Q45 54 57 59 Q47 65 35 63Z M85 63 Q75 54 63 59 Q73 65 85 63Z', O, 1.5) + '<circle cx="49" cy="60" r="1.3" fill="#fff"/><circle cx="71" cy="60" r="1.3" fill="#fff"/>' + SP('M31 53 Q42 39 58 50 Q44 46 31 53Z M89 53 Q78 39 62 50 Q76 46 89 53Z', HAIR, 2.2);
    else if (e === 'sly') o += '<ellipse cx="46" cy="62" rx="6.8" ry="6.4" fill="#fff" stroke="' + O + '" stroke-width="3"/><ellipse cx="74" cy="62" rx="6.8" ry="6.4" fill="#fff" stroke="' + O + '" stroke-width="3"/><circle cx="49" cy="63.5" r="4" fill="#3A2A1E"/><circle cx="77" cy="63.5" r="4" fill="#3A2A1E"/>' + SP('M37 52 H56 V59 Q46 56 37 61Z M63 52 H83 V61 Q74 56 63 59Z', skin, 0) + KL('M37 61 Q46 55 56 59 M64 59 Q74 55 83 61', O, 3.6) + KL('M38 48 Q46 41 55 46 M66 51 L83 46', HAIR, 3.8);
    else if (e === 'soft') o += eyeB(46) + eyeB(74) + KL('M38 56 L35 52 M41 54 L39 50 M82 56 L85 52 M79 54 L81 50', O, 2.4) + KL('M40 48 Q46 46 52 48 M68 48 Q74 46 80 48', HAIR, 2.4);   // v1.14.0 lashes, thin brows
    else if (e === 'calm') o += KL('M39 62 Q46 56 53 62 M67 62 Q74 56 81 62', O, 3.6) + KL('M37 50 Q46 46 54 49 M66 49 Q74 46 83 50', HAIR, 3);
    else if (e === 'dot') o += '<circle cx="46" cy="62" r="4.8" fill="' + O + '"/><circle cx="74" cy="62" r="4.8" fill="' + O + '"/><circle cx="44.6" cy="60.5" r="1.6" fill="#fff"/><circle cx="72.6" cy="60.5" r="1.6" fill="#fff"/>' + KL('M40 51 L52 50 M68 50 L80 51', HAIR, 4);
    else if (e === 'old') o += eyeB(46, 0, 1) + eyeB(74, 0, 1) + SP('M33 53 Q40 40 57 49 Q48 50 44 56 Q38 52 33 53Z M87 53 Q80 40 63 49 Q72 50 76 56 Q82 52 87 53Z', '#EDE8DE', 2.4) + KL('M48 34 Q60 30 72 34 M51 40 Q60 37 69 40', lt(skin, .72), 2.4);
    else if (e === 'patch') o += eyeB(74, 0, 1) + SP('M85 45 L64 53 L65 58 L84 51Z M35 45 L56 53 L55 58 L36 51Z', HAIR, 2) + KL('M22 46 L98 70', O, 3) + '<ellipse cx="46" cy="62" rx="9.5" ry="8.5" fill="#241A14" stroke="' + O + '" stroke-width="3"/><ellipse cx="43" cy="59" rx="3" ry="2" fill="#fff" opacity=".25"/>';
    o += KL('M57.5 69.5 Q60 72 62.5 69.5', lt(skin, .62), 2.6);
    if (m === 'smile') o += KL('M53 78 Q60 83 67 78', O, 3.2);
    else if (m === 'smirk') o += KL('M53 79 Q62 81 69 74', O, 3.2);
    else if (m === 'shout') o += SP('M49 75 Q60 95 71 75 Q60 79 49 75Z', '#8C2A22', 3) + '<ellipse cx="60" cy="86" rx="5" ry="3" fill="#E06A5A"/>';
    else if (m === 'grin') o += SP('M47 75 Q60 92 73 75Z', '#8C2A22', 3) + SP('M50 76 H70 L68 80 H52Z', '#fff', 1.4);
    var b = d.beard;
    if (b === 'long') {
      o += KL('M29 62 Q28 80 42 84 M91 62 Q92 80 78 84', bc, 7) + KL('M29 62 Q28 80 42 84 M91 62 Q92 80 78 84', O, 0);
      o += TP('M38 78 Q60 90 82 78 Q90 106 79 130 Q73 142 64 152 L60 139 L56 152 Q47 142 41 130 Q30 106 38 78Z', bc, 4.5, 5, 4);
      o += KL('M51 94 Q53 118 56 136 M69 94 Q67 118 64 136 M60 96 V128', lb, 2.2);
      o += TP('M60 75 Q50 66 38 72 Q32 76 27 71 Q33 83 48 79 Q56 78 60 77Z', bc, 3.5, 2, 2) + TP('M60 75 Q70 66 82 72 Q88 76 93 71 Q87 83 72 79 Q64 78 60 77Z', bc, 3.5, 2, 2);
    } else if (b === 'wild') {
      var pts = [];
      for (var i = 0; i <= 16; i++) { var a = (-12 + i * 12.75) * Math.PI / 180, r = i % 2 ? 44 : 34; pts.push((60 + Math.cos(a) * r).toFixed(1) + ' ' + (62 + Math.sin(a) * r * .95).toFixed(1)); }
      o += TP('M' + pts.join(' L') + ' L28 64 Q34 88 60 90 Q86 88 92 64Z', bc, 4.5, 5, 4);
      o += SP('M60 73 L49 66 L44 72 L35 68 L38 77 L51 79Z M60 73 L71 66 L76 72 L85 68 L82 77 L69 79Z', bc, 3);
      if (m === 'shout') o += SP('M49 77 Q60 95 71 77 Q60 81 49 77Z', '#8C2A22', 3) + '<ellipse cx="60" cy="87" rx="5" ry="3" fill="#E06A5A"/>';
    } else if (b === 'goatee') {
      o += KL('M58 73 Q50 71 43 77 M62 73 Q70 71 77 77', bc, 3.2) + SP('M55 84 Q60 106 65 84Z', bc, 3);
    } else if (b === 'mous') {
      o += TP('M60 73 Q50 66 42 72 Q38 76 33 70 Q35 81 46 78 Q54 77 60 76Z', bc, 3, 2, 2) + TP('M60 73 Q70 66 78 72 Q82 76 87 70 Q85 81 74 78 Q66 77 60 76Z', bc, 3, 2, 2) + SP('M56 86 Q60 97 64 86Z', bc, 3);
    } else if (b === 'purple') {
      o += TP('M27 60 Q27 94 60 100 Q93 94 93 60 Q89 84 74 84 Q60 91 46 84 Q31 84 27 60Z', bc, 4.5, 5, 4);
      o += TP('M60 73 Q50 67 41 73 Q46 79 60 76Z', bc, 3, 2, 2) + TP('M60 73 Q70 67 79 73 Q74 79 60 76Z', bc, 3, 2, 2);
    }
    return o;
  }
  function hairTop() { return TP('M25 58 Q22 18 60 16 Q98 18 95 58 Q90 42 74 38 Q66 46 54 40 Q42 46 32 44 Q26 48 25 58Z', HAIR, 4.5, 5, 4) + G(44, 26, 8, 4); }
  function tHat(d, lv) {
    var h = d.hat, c = d.hc || '#3A3A3A', o = '';
    if (h === 'helm') {
      var plume = d.plume || (d.soldier && lv >= 2 ? '#D23A2E' : 0);
      if (plume && d.awake) o += TP(d.evo ? 'M60 2 Q34 -52 -10 -48 Q22 -34 36 -10 Q44 -2 46 4 Q54 8 60 2Z' : 'M60 2 Q38 -40 6 -36 Q30 -22 40 -2 Q52 7 60 2Z', plume, 4, 4, 3) + KL(d.evo ? 'M54 -6 Q34 -40 4 -44' : 'M54 -6 Q38 -28 14 -32', lt(plume, .72), 2.2) + (d.evo ? KL('M52 -10 Q30 -38 -2 -40', lt(plume, 1.4), 1.6) : '');
      else if (plume) o += TP(lv >= 3 || !d.soldier ? 'M60 2 Q42 -30 22 -26 Q38 -16 44 0 Q52 6 60 2Z' : 'M60 2 Q50 -16 40 -14 Q48 -6 50 2Z', plume, 4, 4, 3) + KL('M56 -4 Q44 -18 32 -22', lt(plume, .72), 2);
      if (d.feather) o += TL('M56 4 Q48 -40 14 -60', 6, '#C98A2A') + TL('M64 4 Q72 -40 106 -60', 6, '#C98A2A') + KL('M40 -40 l-4 -4 M30 -50 l-4 -3 M80 -40 l4 -4 M90 -50 l4 -3', O, 2.4);
      o += TP('M24 46 Q15 72 28 86 L37 81 Q30 66 34 50Z', c, 4.5, 4, 3) + TP('M96 46 Q105 72 92 86 L83 81 Q90 66 86 50Z', c, 4.5, 4, 3);
      o += TP('M21 50 Q20 6 60 4 Q100 6 99 50Z', c, 5, 7, 6) + KL('M60 7 V44', lt(c, 1.35), 4) + G(40, 22, 9, 5);
      var rim = d.rim || (d.soldier && lv >= 3 ? GOLD : lt(c, 1.3));
      o += TC('rect', 'x="17" y="40" width="86" height="13" rx="6.5"', rim, 4.5, 4, 3);
      [30, 45, 75, 90].forEach(function (x) { o += '<circle cx="' + x + '" cy="46.5" r="2.4" fill="' + lt(rim, .66) + '"/>'; });
      if (d.crest) o += TP('M60 42 L45 14 L60 23 L75 14Z', GOLD, 4, 3, 3);
      if (d.feather) o += TB(20, 56, 5, GOLD, 3) + TB(100, 56, 5, GOLD, 3);
      o += TB(60, 3, 5.5, GOLD, 3.5);
    } else if (h === 'scarf') {
      o += TP('M19 60 Q13 8 60 6 Q107 8 101 60 Q93 40 60 38 Q27 40 19 60Z', c, 5, 7, 6) + TL('M23 45 Q60 30 97 45', 5, lt(c, .74)) + TB(60, 7, 9, lt(c, .92), 4) + G(38, 22, 9, 5);
    } else if (h === 'cap') {
      o += hairTop() + TP('M36 37 Q32 6 44 -5 L76 -5 Q88 6 84 37 Q60 31 36 37Z', c, 5, 6, 5) + KL('M50 -3 V31 M60 -5 V31 M70 -3 V31', lt(c, 1.6), 2.2) + TL('M36 35 Q60 29 84 35', 4, lt(c, 1.45));
    } else if (h === 'crown') {
      o += hairTop() + TB(60, 14, 11, HAIR, 4.5) + TL('M38 10 L82 17', 3, GOLD) + TP('M43 27 L43 8 L51 16 L60 1 L69 16 L77 8 L77 27Z', GOLD, 4, 3, 3) + TB(60, 19, 3.6, '#D23A2E', 2);
    } else if (h === 'bun') {
      o += hairTop() + TB(60, 9, 12, HAIR, 4.5) + SP('M60 20 L42 12 L44 30Z M60 20 L78 12 L76 30Z', '#D23A2E') + TB(60, 21, 4, '#D23A2E', 2.5) + TL('M70 26 Q84 44 80 62', 4, '#D23A2E') + TP('M25 54 Q32 28 60 32 Q46 40 40 54Z', HAIR, 3.5, 3, 3) + TL('M28 58 Q24 72 31 84', 5, HAIR);
    } else if (h === 'fem' || h === 'fem2') {   // v1.14.0: women — hair pinned up (fem) or in two buns (fem2), hc is the hairpin or ribbon
      o += hairTop();
      if (h === 'fem') o += TB(60, 8, 13, HAIR, 4.5) + TL('M30 4 L92 18', 4, GOLD) + TB(92, 18, 5, c, 3) + TB(30, 4, 3, GOLD, 2);
      else o += TB(34, 14, 10, HAIR, 4.5) + TB(86, 14, 10, HAIR, 4.5) + TL('M26 22 Q34 28 42 22', 5, c) + TL('M78 22 Q86 28 94 22', 5, c);
      o += TP('M25 54 Q30 30 52 32 Q40 40 36 56Z', HAIR, 3.5, 3, 3) + TP('M95 54 Q90 30 68 32 Q80 40 84 56Z', HAIR, 3.5, 3, 3);
    } else if (h === 'bald') {
      o += '<circle cx="50" cy="30" r="1.6" fill="' + lt(d.skin, .6) + '"/><circle cx="62" cy="27" r="1.6" fill="' + lt(d.skin, .6) + '"/><circle cx="72" cy="31" r="1.6" fill="' + lt(d.skin, .6) + '"/>';
      o += TL('M23 44 Q60 30 97 44', 7, '#D23A2E') + TL('M96 44 Q108 54 106 70', 5, '#D23A2E') + TL('M96 44 Q112 44 116 58', 4, '#D23A2E');
    }
    return o;
  }
  /* v1.15.0: what the soldiers carry in the left hand (shields, a war drum, a medicine gourd) */
  function tShield(k, nat) {
    if (k === 'round') return TB(30, 118, 19, '#8A5A2B', 4.5) + KL('M30 101 V135 M13 118 H47', '#6B4426', 3) + TB(30, 118, 6, STL, 3.5);
    if (k === 'rattan') return TB(30, 118, 21, '#C9A15A', 4.5) + '<circle cx="30" cy="118" r="14" fill="none" stroke="#9C7A3C" stroke-width="2.6"/><circle cx="30" cy="118" r="7" fill="none" stroke="#9C7A3C" stroke-width="2.6"/>';
    if (k === 'tower') return TC('rect', 'x="6" y="84" width="46" height="66" rx="9"', lt(NAT[nat].A, .78), 5, 4, 3) +
      KL('M12 92 H46 M12 142 H46', STL, 3) + TB(29, 117, 9, NAT[nat].a, 3.5) + '<circle cx="29" cy="117" r="3.4" fill="' + STL + '"/>';
    if (k === 'drum') return TC('ellipse', 'cx="30" cy="128" rx="21" ry="15"', '#C0392B', 4.5, 3, 2) + '<ellipse cx="30" cy="121" rx="17" ry="6" fill="#F2D9A8" stroke="' + O + '" stroke-width="3"/>' +
      KL('M13 132 L20 138 M47 132 L40 138', GOLD, 3);
    if (k === 'gourd') return TB(30, 134, 11, '#D9A441', 4) + TB(30, 117, 7.5, '#D9A441', 4) + TL('M30 110 V104', 4, '#8A5A2B') + KL('M22 126 H38', '#C0392B', 3);
    return '';
  }
  function tRider(d, nat, lv, riding) {
    var gen = !d.soldier, skin = d.skin || SKIN, robe = d.robe, armored = gen ? !!d.arm : lv >= 2,
      armC = gen ? d.arm : (lv >= 3 ? NAT[nat].a : '#9AA7B2'), gold = gen || lv >= 3,
      st = d.soldier ? d.stage || 0 : 0,
      cape = d.evo ? lt(d.evo[1], .62) : d.awake ? (d.cape || NAT[nat].a) : gen ? d.cape : (lv >= 3 || st >= 2 ? NAT[nat].a : 0),
      pd = d.awake ? (gen && !d.arm ? 0 : 'gold') : gen ? (d.arm ? 'gold' : 0) : (lv >= 3 || st >= 3 ? 'gold' : lv >= 2 || st >= 1 ? 'steel' : 0), o = '';
    if (st >= 3) o += '<g transform="translate(0 10)">' + TL('M18 112 V-40', 4, '#5B3A22') + TP('M17 -38 H-6 V2 L5 -6 L17 2Z', NAT[nat].A, 4, 3, 3) +
      '<text x="5.5" y="-12" text-anchor="middle" font-size="17" font-weight="900" fill="#FFFFFF" stroke="' + O + '" stroke-width="3" paint-order="stroke">' + NAT[nat].h + '</text></g>';
    if (d.evo) o += tBanner(d.evo);
    if (cape && d.awake) o += TP(d.evo ? 'M38 86 Q10 116 0 156 Q30 150 40 160 Q60 152 80 160 Q90 150 120 156 Q110 116 82 86Z' : 'M39 87 Q16 118 8 151 Q60 162 112 151 Q104 118 81 87Z', cape) + KL(d.evo ? 'M4 150 Q22 146 40 154 Q60 146 80 154 Q98 146 116 150' : 'M12 145 Q60 156 108 145', GOLD, 4);
    else if (cape) o += TP('M40 88 Q20 120 13 147 Q60 157 107 147 Q100 120 80 88Z', cape) + KL('M18 140 Q60 150 102 140', lt(cape, .7), 3);
    if (d.hat === 'scarf' && d.awake) o += TP('M84 28 Q124 40 122 104 Q108 86 98 76 Q100 52 78 40Z', d.hc) + KL('M90 38 Q116 52 116 94', d.own ? d.own[1] : GOLD, 4) + KL('M120 100 Q108 86 99 77', GOLD, 3);
    else if (d.hat === 'scarf') o += TP('M84 28 Q114 40 110 88 Q101 74 92 66 Q97 50 78 40Z', d.hc);
    if (d.hat === 'fem' || d.hat === 'fem2') o += TP('M24 50 Q12 92 22 132 L44 124 Q34 90 40 52Z', HAIR, 4) + TP('M96 50 Q108 92 98 132 L76 124 Q86 90 80 52Z', HAIR, 4);   // v1.14.0 long hair behind
    if (d.hat === 'cap' && d.awake) { var rc = d.own ? d.own[1] : '#46557E'; o += TP('M42 30 Q16 56 20 112 L32 108 Q30 60 50 38Z', rc, 4) + TP('M78 30 Q104 56 100 112 L88 108 Q90 60 70 38Z', rc, 4) + KL('M22 108 L31 105 M98 108 L89 105', GOLD, 3); }
    else if (d.hat === 'cap') o += TP('M42 30 Q22 52 27 96 L36 94 Q32 58 50 38Z', '#46557E', 4) + TP('M78 30 Q98 52 93 96 L84 94 Q88 58 70 38Z', '#46557E', 4);
    if (!riding) o += TC('rect', 'x="41" y="122" width="17" height="27" rx="7"', '#33261D', 4.5, 3, 3) + TC('rect', 'x="62" y="122" width="17" height="27" rx="7"', '#33261D', 4.5, 3, 3);
    o += TP(armored || riding ? 'M38 98 Q32 126 26 142 Q60 150 94 142 Q88 126 82 98Z' : 'M38 96 Q30 128 22 148 Q60 156 98 148 Q90 128 82 96Z', robe);
    if (!armored && d.trim) o += KL('M25 144 Q60 152 95 144', d.trim, 5);
    var sash = st >= 2 ? KL('M40 90 L82 120', GOLD, 5) : '';
    if (armored) o += scaled('M35 114 L58 114 L56 138 Q46 143 37 138Z', armC) + scaled('M62 114 L85 114 L83 138 Q74 143 64 138Z', armC);
    var T = 'M36 86 Q60 78 84 86 Q90 104 86 120 Q60 126 34 120 Q30 104 36 86Z';
    if (armored) {
      o += scaled(T, armC) + SP('M46 83 L60 99 L74 83 L68 81 L60 91 L52 81Z', robe, 3.5);
      if (gold) o += TB(60, 104, 8.5, GOLD, 3.5) + '<circle cx="60" cy="104" r="3.6" fill="none" stroke="' + lt(GOLD, .7) + '" stroke-width="2"/>';
    } else {
      o += TP(T, robe);
      o += KL('M46 84 Q55 100 70 118', d.trim || lt(robe, .62), d.trim ? 6 : 3.4) + KL('M74 84 Q67 92 62 98', d.trim || lt(robe, .62), d.trim ? 6 : 3.4);
    }
    o += sash + TC('rect', 'x="32" y="113" width="56" height="11" rx="5"', gold ? '#C9962E' : '#6B4426', 4.5, 3, 2);
    o += gen ? TB(60, 118.5, 7.5, GOLD, 3.5) + '<circle cx="60" cy="118.5" r="3.2" fill="' + NAT[nat].A + '" stroke="' + O + '" stroke-width="2"/>' : '<rect x="55" y="114" width="10" height="9" rx="2" fill="' + (gold ? GOLD : '#B8C2CA') + '" stroke="' + O + '" stroke-width="2.6"/>';
    o += TP('M42 88 Q25 94 23 118 L38 122 Q40 104 51 96Z', robe, 4.5, 4, 3) + TB(30, 122, 8.5, skin, 4.5);
    if (pd) o += pauldron(36, 92, pd);
    if (d.shield) o += tShield(d.shield, nat);
    if (d.awake && d.own) { WUP = { c: d.own[1], five: !!d.evo }; o += '<g filter="url(#evg)"' + (d.evo ? ' transform="translate(94 116) scale(1.18) translate(-94 -116)"' : '') + '>' + tWeapon(d.wpn) + (d.evo ? tWpnUp(d.wpn, d.own) : '') + '</g>'; WUP = null; }
    else o += d.evo || d.own ? '<g filter="url(#evg)">' + tWeapon(d.wpn) + '</g>' : tWeapon(d.wpn);
    if (d.flame) o += TL('M68 120 L118 98', 3, WOOD) + SP('M126 86 Q134 98 126 104 Q116 106 116 98 Q118 90 126 86Z', '#F28C28', 3) + TB(123, 98, 3.4, '#FFD24A', 2);
    o += TP('M69 92 Q90 92 101 110 L88 121 Q82 106 67 102Z', robe, 4.5, 4, 3);
    if (pd) o += pauldron(84, 92, pd);
    o += TB(94, 114, 8.5, skin, 4.5) + KL('M88 112 H100', lt(skin, .68), 2.4);
    /* head */
    o += TB(25, 61, 8, skin, 4.5) + TB(95, 61, 8, skin, 4.5);
    o += TC('ellipse', 'cx="60" cy="54" rx="35" ry="33"', skin, 5, 8, 6) + G(41, 38, 10, 6);
    if (d.hat === 'helm' || d.hat === 'scarf') o += SP('M26 52 Q24 68 31 74 L35 56Z M94 52 Q96 68 89 74 L85 56Z', HAIR, 3);
    o += tFace(d, skin) + tHat(d.awake ? upHatDef(d) : d, lv);
    if (d.awake) o += tAwake(d, cape, nat);
    return o;
  }
  /* v1.33.0 각성 다시 (대표님 "각성하면 왜 다 뿔이 달려, 색만 다르지 다 똑같아", "케릭터 다르게 그린 이유가 없음"):
     no shared crest, horns or wings any more. An awakened hero is that hero's own drawing, made grander: the same face,
     outfit, headgear and weapon, with gold edges on what the hero already wears and the hero's colour (EVO) in it.
     각성 (look 4, Lv10): the headgear's own trim turns gold (helmet rim, hood brim, cap band, hairpin), a gem of the hero's
     colour is set on the headgear, a helmet's plume takes that colour, the weapon's metal and tassel take it too, and only
     the armoured get gold shoulders. 진화 완성 (look 5, Lv10 ★3): on top of that, an ornament on the headgear in the
     hero's own motif (flame, bolt, star, lotus or cloud; never horns), the weapon a size larger with a gem on its grip, a
     cape and back banner in the hero's colour. The grade still shows in how grand it is: the ornament grows from 일반 to
     전설, and the aura behind (tAura, tEvoAura) steps up as before. */
  var HAT_AT = { helm: [60, 6], scarf: [60, 13], cap: [60, 14], crown: [60, 5], bun: [60, 3], fem: [60, 2], fem2: [60, 16], bald: [60, 42] };
  function upHatDef(d) {   // the hero's own headgear, awakened: a helmet's rim turns gold and its plume takes the hero's colour
    var c = d.own ? d.own[1] : GOLD, e = {}; for (var k in d) e[k] = d[k];
    if (d.hat === 'helm') { e.rim = GOLD; e.plume = d.plume || lt(c, 1.15); }
    if (d.hat === 'fem' || d.hat === 'fem2') e.hc = c;
    return e;
  }
  var CREST = {
    flame: 'M0 6 Q-17 -4 -10 -22 Q-8 -12 -3 -12 Q-8 -29 2 -42 Q4 -25 10 -19 Q12 -25 12 -30 Q22 -8 0 6Z',
    bolt: 'M5 -32 L-9 -10 L0 -10 L-7 6 L11 -15 L2 -15 L9 -32Z',
    petal: 'M0 5 Q-10 -12 0 -32 Q10 -12 0 5Z',
    wave: 'M-16 3 Q-21 -14 -8 -19 Q-12 -9 -4 -9 Q-8 -24 5 -30 Q2 -17 11 -15 Q20 -15 17 -4 Q12 -10 8 -6 Q16 3 10 6Z'
  };
  function star5(cx, cy, r) { var p = ''; for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5, rr = i % 2 ? r * .45 : r; p += (i ? 'L' : 'M') + (cx + Math.sin(a) * rr).toFixed(1) + ' ' + (cy - Math.cos(a) * rr).toFixed(1) + ' '; } return p + 'Z'; }
  function tCrest(m, c, s) {   // the look-5 ornament in the hero's own motif, standing on the headgear, at the origin
    var hi = lt(c, 1.55), o = '';
    var edge = function (d) { return '<path d="' + d + '" fill="' + GOLD + '" stroke="' + GOLD + '" stroke-width="7" stroke-linejoin="round"/>'; };
    if (m === 'star') o += edge(star5(0, -14, 15));
    else if (m === 'petal') o += '<g transform="rotate(-42 0 4)">' + edge(CREST.petal) + '</g><g transform="rotate(42 0 4)">' + edge(CREST.petal) + '</g>' + edge(CREST.petal);
    else o += edge(CREST[m] || CREST.flame);
    if (m === 'star') o += TP(star5(0, -14, 15), c, 3.5, 2, 2) + TB(0, -14, 4, hi, 2);
    else if (m === 'petal') o += '<g transform="rotate(-42 0 4)">' + TP(CREST.petal, lt(c, 1.2), 3.5, 2, 2) + '</g><g transform="rotate(42 0 4)">' + TP(CREST.petal, lt(c, 1.2), 3.5, 2, 2) + '</g>' + TP(CREST.petal, c, 3.5, 2, 2);
    else o += TP(CREST[m] || CREST.flame, c, 3.5, 2, 2) + (m === 'bolt' ? '' : KL(m === 'wave' ? 'M-10 -2 Q-12 -12 -4 -14' : 'M1 -32 Q-2 -18 2 -6', hi, 2.2));
    o += SP('M-11 6 Q0 -3 11 6 Q0 11 -11 6Z', GOLD, 3) + TB(0, 4.5, 3.6, c, 2);
    return '<g transform="scale(' + s + ')">' + o + '</g>';
  }
  function tAwake(d, cape, nat) {
    var c = d.own ? d.own[1] : NAT[nat].A, five = !!d.evo, h = d.hat, at = HAT_AT[h] || [60, 22], o = '',
      grow = { common: .72, soldier: .8, rare: .86, hero: 1, legend: 1.16 }[d.tier] || .86;
    if (cape) o += KL('M15 144 Q60 156 105 144', GOLD, 5);
    o += KL('M28 138 Q60 148 92 138', GOLD, 4);
    /* gold on the trim the headgear already has */
    if (h === 'scarf') o += KL('M23 45 Q60 30 97 45', GOLD, 3) + KL('M23 45 Q60 30 97 45', lt(GOLD, 1.3), 1.2);
    else if (h === 'cap') o += KL('M36 35 Q60 29 84 35', GOLD, 3.4) + KL('M50 -3 V30 M70 -3 V30', GOLD, 1.6);
    else if (h === 'crown') o += TP('M41 27 L40 2 L50 12 L60 -6 L70 12 L80 2 L79 27Z', GOLD, 3.5, 3, 3) + TB(60, 18, 4, c, 2) + TB(46, 20, 2.6, lt(c, 1.3), 1.6) + TB(74, 20, 2.6, lt(c, 1.3), 1.6);
    else if (h === 'bun') o += TL('M40 16 L80 6', 3, GOLD) + TB(80, 6, 4, c, 2.4);
    else if (h === 'bald') o += TL('M23 44 Q60 30 97 44', 3, GOLD);
    if (five) {
      if (h === 'crown') [44, 52, 68, 76].forEach(function (x) { o += KL('M' + x + ' 26 V' + (x % 8 ? 46 : 40), GOLD, 1.6) + TB(x, x % 8 ? 47 : 41, 2.6, c, 1.6); });   // the emperor's bead strings
      if (h === 'fem' || h === 'fem2') { var hx = h === 'fem' ? 92 : 86, hy = h === 'fem' ? 18 : 22; o += KL('M' + hx + ' ' + hy + ' V' + (hy + 22), GOLD, 1.6) + TB(hx, hy + 24, 3, c, 1.8) + KL('M' + (hx + 5) + ' ' + hy + ' V' + (hy + 14), GOLD, 1.6) + TB(hx + 5, hy + 16, 2.4, lt(c, 1.3), 1.6); }
      o += '<g transform="translate(' + at[0] + ' ' + at[1] + ')">' + tCrest(d.own ? d.own[2] : 'flame', c, (h === 'helm' || !HAT_AT[h] ? .82 : .9) * grow) + '</g>';
    } else o += '<g transform="translate(' + at[0] + ' ' + (at[1] - 2) + ')">' + SP('M-8 5 Q0 -3 8 5 Q0 9 -8 5Z', GOLD, 2.6) + TB(0, 3, 3.4 * Math.max(grow, .86), c, 2) + '</g>';
    if (five && (d.arm || d.soldier)) o += TB(60, 104, 5, c, 2.4) + TB(36, 92, 3.6, c, 2) + TB(84, 92, 3.6, c, 2);   // the armoured: gems on the chest boss and shoulders
    return o;
  }
  /* look 5: a gem in the hero's colour on the weapon's own grip or collar, and on a bow an arrow of light */
  function tWpnUp(w, own) {
    var c = own[1], hi = lt(c, 1.6), g = function (x, y) { return TB(x, y, 4.2, c, 2.4); };
    if (w === 'spear' || w === 'ji') return g(94, 10);
    if (w === 'snake') return g(94, 8);
    if (w === 'guandao') return g(94, 26) + KL('M98 -24 Q120 -20 123 6', hi, 2.2);
    if (w === 'axe') return g(94, 70);
    if (w === 'fan') return g(94, 94);
    if (w === 'sword' || w === 'dao' || w === 'club' || w === 'whip') return '<g transform="rotate(26 94 116)">' + g(94, w === 'sword' ? 112 : 110) + '</g>';
    if (w === 'bow') return TL('M62 112 H120', 3, hi) + SP('M120 106 L132 112 L120 118Z', hi, 2.4) + KL('M90 66 L92 112 L90 158', hi, 1.6);
    if (w === 'xbow' || w === 'rxbow') return g(90, 113);
    return '';
  }
  function tAura(cx, tier, own) { return tAura0(cx, tier, own ? own[1] : '') + (own ? tOwn(cx, own, tier) : ''); }
  function motifFor(m, tier) { return m === 'flame' && tier !== 'legend' ? 'star' : m; }   // v1.33.3: flames behind only for 전설
  /* v1.32.0 (대표님 "케릭터별 각성 모습이 다 똑같아"): from Lv10 each hero already wears its own colour: a glow and its
     motif around the figure, the crest gem and wing veins, and a glow on the weapon; ★3 adds the banner, horns and cape. */
  function tOwn(cx, ev, tier) {
    var c = ev[1], hi = lt(c, 1.6), id = uid('ow');
    return '<defs><radialGradient id="' + id + '"><stop offset=".2" stop-color="' + hi + '" stop-opacity=".55"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>' +
      '<filter id="evg" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="0" stdDeviation="3.4" flood-color="' + hi + '"/><feDropShadow dx="0" dy="0" stdDeviation="1.6" flood-color="' + c + '"/></filter></defs>' +
      '<g transform="translate(' + cx + ' 0)"><ellipse cx="0" cy="44" rx="30" ry="40" fill="url(#' + id + ')"/>' + tMotif(motifFor(ev[2], tier), c, hi) + '</g>';
  }
  function tAura0(cx, tier, oc) {   // flames (v1.32.0: in the hero's own colour, oc, blended with gold) and a soft golden glow behind the figure, in frame units; v1.32.0: by grade
    var rank = { common: 0, soldier: 1, rare: 1, hero: 2, legend: 3 }[tier]; if (rank == null) rank = 1;
    /* v1.33.3 (대표님 "각성 뒤 불꽃은 전설 이상만, 나머지는 다른 효과로"): 일반 rising motes of light, 희귀 sparkles,
       영웅 a halo and swirling wind, 전설 the flames */
    var mc = oc ? mix('#FFF6C8', oc, .35) : '#FFF6C8';
    if (rank === 0) { var motes = ''; [[-26, 60, 4], [-16, 28, 3], [24, 50, 4.2], [30, 16, 3], [-32, 6, 2.8], [12, -8, 3.4], [-4, 72, 2.6], [34, 70, 3]].forEach(function (m) { motes += '<circle cx="' + m[0] + '" cy="' + m[1] + '" r="' + m[2] + '" fill="' + mc + '" stroke="#FFE38A" stroke-width=".8" opacity=".9"/>'; });
      return '<defs><radialGradient id="aw"><stop offset="0" stop-color="#FFFDE8"/><stop offset=".6" stop-color="#FFE38A" stop-opacity=".6"/><stop offset="1" stop-color="#FFD24A" stop-opacity="0"/></radialGradient></defs>' +
        '<g transform="translate(' + cx + ' 0)"><ellipse cx="0" cy="44" rx="34" ry="46" fill="url(#aw)"/>' + motes + '</g>'; }
    var flame = '<path d="M-27 74 Q-42 52 -30 30 Q-30 44 -24 46 Q-34 18 -18 -4 Q-18 14 -10 16 Q-14 -14 2 -32 Q0 -10 12 -4 Q14 -14 20 -18 Q18 6 26 18 Q32 14 32 6 Q40 30 30 46 Q36 46 38 40 Q40 62 27 74Z"';
    var sparks = ''; [[-30, -6], [30, -18], [-34, 34], [34, 26]].forEach(function (p) { sparks += '<path d="M' + p[0] + ' ' + (p[1] - 5) + ' L' + (p[0] + 1.6) + ' ' + (p[1] - 1.6) + ' L' + (p[0] + 5) + ' ' + p[1] + ' L' + (p[0] + 1.6) + ' ' + (p[1] + 1.6) + ' L' + p[0] + ' ' + (p[1] + 5) + ' L' + (p[0] - 1.6) + ' ' + (p[1] + 1.6) + ' L' + (p[0] - 5) + ' ' + p[1] + ' L' + (p[0] - 1.6) + ' ' + (p[1] - 1.6) + 'Z" fill="#FFF6C8" stroke="#F0C040" stroke-width="1"/>'; });
    if (rank === 1) return '<defs><radialGradient id="aw"><stop offset="0" stop-color="#FFFDE8"/><stop offset=".55" stop-color="#FFD24A" stop-opacity=".8"/><stop offset="1" stop-color="#FF9A1F" stop-opacity="0"/></radialGradient></defs>' +
      '<g transform="translate(' + cx + ' 0)"><ellipse cx="0" cy="40" rx="36" ry="50" fill="url(#aw)"/>' + sparks + '</g>';
    if (rank >= 3) {   // 전설: a wide soft glow (v1.33.4: no rays, 대표님), a white-hot inner flame inside the gold one, and sparks
      return '<defs><radialGradient id="aw"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#FFE38A" stop-opacity=".95"/><stop offset="1" stop-color="#FF7A1F" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="awr"><stop offset="0" stop-color="#FFF6C8" stop-opacity=".9"/><stop offset="1" stop-color="#FFD24A" stop-opacity="0"/></radialGradient></defs>' +
        '<g transform="translate(' + cx + ' 0)"><ellipse cx="0" cy="36" rx="58" ry="62" fill="url(#awr)"/><ellipse cx="0" cy="40" rx="40" ry="56" fill="url(#aw)"/>' +
        '<circle cx="0" cy="18" r="27" fill="none" stroke="' + GOLD + '" stroke-width="3" opacity=".9"/><circle cx="0" cy="18" r="31" fill="none" stroke="#FFF2B0" stroke-width="1.4" opacity=".8"/>' +
        '<g transform="translate(0 -4) scale(1.18 1.12)">' + flame + ' fill="' + (oc ? mix('#FF8A1F', oc, .7) : '#FF8A1F') + '" opacity=".6" stroke="#FFE38A" stroke-width="1.6"/></g>' +
        flame + ' fill="' + (oc ? mix('#FFC21F', oc, .45) : '#FFC21F') + '" opacity=".75" stroke="#FFF2B0" stroke-width="1.6"/>' +
        '<g transform="translate(0 14) scale(.62 .6)">' + flame + ' fill="#FFFDE8" opacity=".75"/></g>' + sparks + tLegendCrown(oc) + '</g>';
    }
    var wc = oc ? mix('#9FD8FF', oc, .55) : '#9FD8FF';   // 영웅: a halo of light and swirling wind in the hero's colour
    return '<defs><radialGradient id="aw"><stop offset="0" stop-color="#FFFDE8"/><stop offset=".55" stop-color="#FFD24A" stop-opacity=".8"/><stop offset="1" stop-color="#FF9A1F" stop-opacity="0"/></radialGradient></defs>' +
      '<g transform="translate(' + cx + ' 0)"><ellipse cx="0" cy="40" rx="37" ry="52" fill="url(#aw)"/>' +
      '<circle cx="0" cy="18" r="28" fill="none" stroke="#FFF2B0" stroke-width="2.6" opacity=".9"/>' +
      '<path d="M-34 60 Q-46 30 -26 8 Q-12 -6 4 -2" fill="none" stroke="' + wc + '" stroke-width="4" stroke-linecap="round" opacity=".75"/>' +
      '<path d="M34 64 Q46 36 28 14 Q16 2 2 6" fill="none" stroke="' + wc + '" stroke-width="4" stroke-linecap="round" opacity=".75"/>' +
      '<path d="M-28 70 Q-36 50 -22 36" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>' +
      '<path d="M28 74 Q36 56 24 42" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>' + sparks + '</g>';
  }
  /* v1.33.5 (대표님 "전설 더 화려하게", no rays): what only 전설 gets around an awakened figure: a jewelled crown of
     light (a gold ring set with eight gems), auspicious clouds curling at the feet and gold petals drifting up. c is the
     hero's colour for the gems. */
  function tLegendCrown(c) {
    var gem = c ? lt(c, 1.25) : '#2FBF8A', o = '<circle cx="0" cy="16" r="32" fill="none" stroke="#FFE38A" stroke-width="5" opacity=".55"/>' +
      '<circle cx="0" cy="16" r="32" fill="none" stroke="' + GOLD + '" stroke-width="2" opacity=".95"/>';
    for (var i = 0; i < 8; i++) {
      var a = (i * 45 - 90) * Math.PI / 180, x = Math.round(32 * Math.cos(a) * 10) / 10, y = Math.round((16 + 32 * Math.sin(a)) * 10) / 10, r = i % 2 ? 3 : 4.4;
      o += '<path d="M' + x + ' ' + (y - r) + ' L' + (x + r * .8) + ' ' + y + ' L' + x + ' ' + (y + r) + ' L' + (x - r * .8) + ' ' + y + 'Z" fill="' + (i % 2 ? '#FFFDE8' : gem) + '" stroke="' + GOLD + '" stroke-width="1.2"/>';
    }
    var cloud = function (x, f) {
      return '<g transform="translate(' + x + ' 74) scale(' + (f * .8) + ' .8)"><path d="M-22 6 Q-30 6 -28 -2 Q-26 -9 -18 -7 Q-16 -16 -6 -15 Q2 -22 10 -14 Q20 -16 20 -6 Q28 -4 24 4 Q22 8 14 7Z" fill="#FFFBEA" stroke="' + GOLD + '" stroke-width="2"/>' +
        '<path d="M-14 0 Q-12 -6 -6 -5 Q-2 -1 -6 1" fill="none" stroke="' + GOLD + '" stroke-width="1.6" stroke-linecap="round"/><path d="M4 -1 Q6 -8 13 -6 Q16 -2 12 0" fill="none" stroke="' + GOLD + '" stroke-width="1.6" stroke-linecap="round"/></g>';
    };
    o += cloud(-30, 1) + cloud(30, -1);
    [[-36, 34, 2.6], [36, 14, 2.2], [-34, -4, 2], [35, 50, 2.6], [-20, -22, 1.8], [22, -24, 2.2]].forEach(function (p) {
      o += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + p[2] + '" ry="' + (p[2] * 1.6) + '" fill="#FFE38A" stroke="#FFFFFF" stroke-width=".8" transform="rotate(' + (p[0] > 0 ? 25 : -25) + ' ' + p[0] + ' ' + p[1] + ')"/>';
    });
    return o;
  }
  /* v1.32.0 진화 완성 (look 5 = Lv10 ★3): every hero's own final form. EVO[id] = [the hero's own character on a back
     banner, the hero's colour, the aura's motif]. Nothing here is shared between two heroes: the character is unique
     (tested), and the cape, horned crest, gem, weapon glow, base ring and aura all take that hero's colour. */
  var EVO = {
    guanyu: ['關', '#12A58A', 'flame'],
    zhugeliang: ['亮', '#7A5BD6', 'star'],
    caocao: ['操', '#6B3FA0', 'bolt'],
    simayi: ['懿', '#3E4C8A', 'star'],
    zhouyu: ['周', '#E2563A', 'flame'],
    liubei: ['劉', '#3FAE5A', 'petal'],
    zhangfei: ['飛', '#4B3A8C', 'bolt'],
    zhaoyun: ['趙', '#3A9BE0', 'wave'],
    machao: ['超', '#D8E4F0', 'bolt'],
    huangzhong: ['忠', '#E0A020', 'flame'],
    xiahoudun: ['惇', '#2F5FA8', 'flame'],
    zhangliao: ['遼', '#5A7FD8', 'bolt'],
    xuchu: ['許', '#B5552B', 'flame'],
    dianwei: ['韋', '#8A2E22', 'flame'],
    xiahouyuan: ['淵', '#2E8CB8', 'wave'],
    sunquan: ['權', '#C8312A', 'petal'],
    ganning: ['甘', '#E8862A', 'wave'],
    taishici: ['慈', '#C24A7A', 'bolt'],
    lumeng: ['呂', '#A23434', 'star'],
    huanggai: ['蓋', '#D0602A', 'flame'],
    weiyan: ['延', '#7A2E6E', 'bolt'],
    luxun: ['陸', '#F2703A', 'flame'],
    xuhuang: ['徐', '#4A6E9A', 'bolt'],
    pangtong: ['統', '#8A6A3A', 'star'],
    guanping: ['平', '#2E9C78', 'flame'],
    jiangwei: ['姜', '#2BA0A8', 'star'],
    yanyan: ['顏', '#B08A2E', 'flame'],
    fazheng: ['法', '#5E6FB8', 'star'],
    huangyueying: ['月', '#D07A2E', 'petal'],
    wangping: ['王', '#6E8A3E', 'wave'],
    liyan: ['嚴', '#5A7A5A', 'wave'],
    wuyi: ['吳', '#4E9A6E', 'petal'],
    guanyinping: ['銀', '#E06A9A', 'petal'],
    zhangyi: ['翼', '#3E8E4E', 'bolt'],
    liaohua: ['廖', '#A0783A', 'flame'],
    fuqian: ['傅', '#8A3A3A', 'flame'],
    madai: ['岱', '#6A8AB0', 'wave'],
    guanxing: ['興', '#1E8E7A', 'flame'],
    zhangbao: ['苞', '#5A4A9E', 'bolt'],
    huangquan: ['衡', '#8AA03A', 'star'],
    chendao: ['到', '#7A8A9A', 'bolt'],
    wuban: ['班', '#3E7A8A', 'wave'],
    masu: ['謖', '#9A7AB8', 'star'],
    maliang: ['良', '#C8C8D8', 'star'],
    jiangwan: ['琬', '#6AA07A', 'petal'],
    guojia: ['郭', '#5A8AD0', 'star'],
    xunyu: ['荀', '#9E6AB8', 'petal'],
    caoren: ['仁', '#3A5A8A', 'wave'],
    zhanghe: ['郃', '#4A8AC8', 'wave'],
    pangde: ['德', '#6A6A7A', 'flame'],
    wangyi: ['異', '#C05A8A', 'petal'],
    caohong: ['洪', '#2E6EB8', 'flame'],
    lidian: ['李', '#4A7AA0', 'star'],
    manchong: ['滿', '#5A6AA0', 'wave'],
    yujin: ['于', '#6A7A8A', 'bolt'],
    yuejin: ['樂', '#E08A3A', 'flame'],
    caozhang: ['彰', '#C8A030', 'bolt'],
    wenpin: ['文', '#3A7AA0', 'wave'],
    caochun: ['純', '#2A4A9A', 'bolt'],
    xiahouba: ['霸', '#3A6ACA', 'flame'],
    caoxiu: ['休', '#4A9AD0', 'wave'],
    haozhao: ['郝', '#6A5A8A', 'star'],
    caopi: ['丕', '#7A4AB0', 'star'],
    chentai: ['陳', '#5A8AA0', 'bolt'],
    zhenji: ['甄', '#A8C8F0', 'petal'],
    caiwenji: ['蔡', '#D8A8E0', 'star'],
    jiaxu: ['賈', '#4A4A6A', 'star'],
    sunce: ['策', '#F04A3A', 'bolt'],
    lusu: ['魯', '#C07A4A', 'petal'],
    sunjian: ['堅', '#B8302A', 'flame'],
    zhoutai: ['泰', '#A84A3A', 'flame'],
    chengpu: ['程', '#C8603A', 'wave'],
    sunshangxiang: ['香', '#F07AA0', 'petal'],
    daqiao: ['喬', '#F0A0B8', 'petal'],
    handang: ['韓', '#C0503A', 'wave'],
    xusheng: ['盛', '#D07A5A', 'wave'],
    zhuran: ['然', '#E0503A', 'flame'],
    lingtong: ['凌', '#E05A6A', 'bolt'],
    dingfeng: ['丁', '#C8704A', 'wave'],
    panzhang: ['潘', '#9A5A3A', 'flame'],
    sunhuan: ['桓', '#D05A4A', 'bolt'],
    zhuhuan: ['朱', '#E0403A', 'flame'],
    chenwu: ['武', '#B0603A', 'bolt'],
    sunshao: ['韶', '#E07A6A', 'wave'],
    jiangqin: ['欽', '#C0604A', 'wave'],
    zhuzhi: ['治', '#D08A6A', 'star'],
    dongxi: ['董', '#A0504A', 'wave'],
    xiaoqiao: ['小', '#F0B0C8', 'petal'],
    bulianshi: ['步', '#E890B0', 'petal'],
    zhangzhao: ['昭', '#B07A7A', 'star']
  };
  function tBanner(ev) {   // 등 깃발 behind the left shoulder: a swallow-tailed banner with the hero's character
    var c = ev[1], o = TL('M18 112 V-66', 4.5, '#5B3A22') + TB(18, -68, 4.5, GOLD, 3);
    o += TP('M17 -62 H-10 V-8 L-1.5 -15 L3.5 -6 L9 -15 L17 -8Z', c, 4, 3, 3) + KL('M14 -59 H-7 V-14', lt(c, 1.45), 2.2);
    o += '<text x="3.5" y="-26" text-anchor="middle" font-family="\'Noto Serif CJK KR\',\'Noto Serif CJK SC\',\'Noto Sans CJK KR\',\'Songti SC\',\'PingFang SC\',serif" font-size="22" font-weight="900" fill="#FFFFFF" stroke="' + O + '" stroke-width="3.4" paint-order="stroke" stroke-linejoin="round">' + ev[0] + '</text>';
    return '<g transform="translate(0 10)">' + o + '</g>';
  }
  function tMotif(m, c, hi) {   // one of five motifs around the figure in the hero's colour (frame units, centred on the figure)
    var o = '';
    var st = ' fill="' + c + '" opacity=".72" stroke="' + hi + '" stroke-width="1.4" stroke-linejoin="round"';
    if (m === 'flame') o += '<path d="M-27 74 Q-42 52 -30 30 Q-30 44 -24 46 Q-34 18 -18 -4 Q-18 14 -10 16 Q-14 -14 2 -32 Q0 -10 12 -4 Q14 -14 20 -18 Q18 6 26 18 Q32 14 32 6 Q40 30 30 46 Q36 46 38 40 Q40 62 27 74Z"' + st + '/>';
    else if (m === 'bolt') [[-30, 2, 1], [24, -6, -1], [-22, 44, 1], [30, 36, -1]].forEach(function (b) {
      o += '<path transform="translate(' + b[0] + ' ' + b[1] + ') scale(' + b[2] + ' 1)" d="M4 -14 L-6 4 L0 4 L-5 18 L8 -2 L2 -2 L8 -14Z"' + st + '/>';
    });
    else if (m === 'star') [[-28, -4, 7], [26, -14, 9], [-32, 40, 5], [32, 30, 6], [0, -30, 6]].forEach(function (s2) {
      var r = s2[2], q = r * .32;
      o += '<path d="M' + s2[0] + ' ' + (s2[1] - r) + ' Q' + (s2[0] + q) + ' ' + (s2[1] - q) + ' ' + (s2[0] + r) + ' ' + s2[1] + ' Q' + (s2[0] + q) + ' ' + (s2[1] + q) + ' ' + s2[0] + ' ' + (s2[1] + r) +
        ' Q' + (s2[0] - q) + ' ' + (s2[1] + q) + ' ' + (s2[0] - r) + ' ' + s2[1] + ' Q' + (s2[0] - q) + ' ' + (s2[1] - q) + ' ' + s2[0] + ' ' + (s2[1] - r) + 'Z"' + st + '/>';
    });
    else if (m === 'petal') [[-30, 0, 30], [28, -10, -40], [-30, 44, 70], [31, 34, -20], [-6, -28, 10], [12, 62, 50]].forEach(function (p) {
      o += '<path transform="translate(' + p[0] + ' ' + p[1] + ') rotate(' + p[2] + ')" d="M0 -8 Q7 -2 0 8 Q-7 -2 0 -8Z"' + st + '/>';
    });
    else o += '<path d="M-36 66 Q-44 40 -30 20 Q-24 34 -14 30 Q-26 10 -12 -10 Q-6 6 4 4 Q-4 -16 10 -30 Q12 -10 22 -6 Q16 10 30 18 Q40 30 34 50 Q28 40 22 46 Q36 58 30 72Z"' + st + '/>' +
      '<path d="M-30 58 Q-22 50 -14 58 Q-6 66 2 58 M6 60 Q14 52 22 60" fill="none" stroke="' + hi + '" stroke-width="2.2" stroke-linecap="round"/>';
    return o;
  }
  function tEvoAura(cx, ev, tier) {   // the hero's colour behind the figure, and one of five motifs around it, in frame units
    var c = ev[1], m = ev[2], hi = lt(c, 1.6), id = uid('ea'), big = tier === 'legend';
    var o = '<defs><radialGradient id="' + id + '"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="' + hi + '" stop-opacity=".9"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>' +
      '<filter id="evg" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="0" stdDeviation="3" flood-color="' + hi + '"/><feDropShadow dx="0" dy="0" stdDeviation="1.5" flood-color="' + c + '"/></filter></defs>';
    o += '<g transform="translate(' + cx + ' 0)">';
    if (big || tier === 'hero') {   // 영웅 a ring of light, 전설 a second ring and a wide glow as well
      if (big) o += '<circle cx="0" cy="20" r="40" fill="none" stroke="' + hi + '" stroke-width="2" opacity=".6"/><ellipse cx="0" cy="36" rx="60" ry="64" fill="' + hi + '" opacity=".22"/>';   // v1.33.4: a second ring and a wide glow, no rays
      o += '<circle cx="0" cy="20" r="' + (big ? 33 : 29) + '" fill="none" stroke="' + hi + '" stroke-width="' + (big ? 3 : 2) + '" opacity=".85"/>';
    }
    o += '<ellipse cx="0" cy="40" rx="' + (big ? 42 : 38) + '" ry="' + (big ? 58 : 54) + '" fill="url(#' + id + ')"/>';
    o += tMotif(motifFor(m, tier), c, hi);
    if (big) o += tLegendCrown(c);   // v1.33.5
    return o + '</g>';
  }
  function toonUnit(d, nat, lv, id, tier) {
    var awake = lv >= 4, ev = lv >= 5 && !d.soldier ? EVO[id] : null;
    var own = awake ? (d.soldier ? SOLDIER_OWN[id] : EVO[id]) || null : null;
    if (awake) { var c = {}; for (var key in d) c[key] = d[key]; c.awake = 1; if (ev) c.evo = ev; if (own) c.own = own; d = c; lv = 3; }
    var aura = function (cx) { return ev ? tEvoAura(cx, ev, tier) : tAura(cx, tier, own); };
    if (awake) d.tier = tier;
    if (!d.soldier) lv = 3;
    var A = NAT[nat].A, o = '';
    if (d.horse) {
      o += tHorse(d, nat);
      o += '<g transform="translate(7 -8) scale(.85)">' + tRider(d, nat, lv, true) + '</g>';
      var rc = lt(d.robe, .8);
      o += TL('M58 92 Q74 100 70 122', 11, rc) + TC('rect', 'x="60" y="118" width="18" height="13" rx="6"', '#33261D', 4.5, 3, 2) + KL('M62 131 h15', GOLD, 3.5);
      o += KL('M124 79 Q104 96 87 90', '#6B4426', 3);
      return (awake ? aura(32) : '') + '<g transform="translate(3.6 11) scale(.44)">' + o + '</g>';
    }
    o += '<ellipse cx="60" cy="160" rx="48" ry="8" fill="#000" opacity=".2"/><ellipse cx="60" cy="152" rx="46" ry="12" fill="' + lt(A, .55) + '" stroke="' + O + '" stroke-width="5"/>';
    o += TC('ellipse', 'cx="60" cy="146" rx="46" ry="12"', A, 5, 4, 3);
    if (!d.soldier) o += '<ellipse cx="60" cy="146" rx="37" ry="7.5" fill="none" stroke="' + GOLD + '" stroke-width="3"/>';
    else if (lv >= 3) o += SP('M60 139 l3 6 6.5 .6 -5 4.4 1.6 6.4 -6.1 -3.4 -6.1 3.4 1.6 -6.4 -5 -4.4 6.5 -.6z', GOLD, 2.4);
    if (awake) o += '<ellipse cx="60" cy="150" rx="52" ry="14" fill="none" stroke="' + GOLD + '" stroke-width="5"/>';
    if (ev) o += '<ellipse cx="60" cy="150" rx="58" ry="17" fill="none" stroke="' + ev[1] + '" stroke-width="4"/>';
    o += tRider(d, nat, lv, false);
    return (awake ? aura(30) : '') + '<g transform="scale(.5)">' + o + '</g>';
  }

  /* ---------- 장수 90명 (v1.14.0) · 고전 소설 속 특징(얼굴·수염·모자·무기)만 · 오리지널 그림 ---------- */
  var HEROES = {
    guanyu: { skin: '#D9573F', robe: '#3E9E5A', arm: '#2E7D4F', cape: '#24553A', hat: 'scarf', hc: '#3E9E5A', beard: 'long', bc: '#1E1712', wpn: 'guandao', eyeT: 'phoenix', mouth: 'none' },
    zhangfei: { skin: '#E2A877', robe: '#3A4A40', arm: '#2F363C', cape: '#7A2A22', hat: 'helm', hc: '#2B2B2B', rim: '#8A939B', plume: '#D23A2E', beard: 'wild', bc: '#1E1712', wpn: 'snake', eyeT: 'angry', mouth: 'shout' },
    zhaoyun: { robe: '#E8ECEF', arm: '#D5DDE4', cape: '#3E9E5A', hat: 'helm', hc: '#C9D2DA', rim: GOLD, plume: '#FFFFFF', wpn: 'spear', eyeT: 'bright', mouth: 'smile', horse: '#F4F1E8', mane: '#C9D0D6' },
    zhugeliang: { robe: '#F4F1E8', trim: '#2B2B33', hat: 'cap', hc: '#2B2B33', beard: 'goatee', bc: '#1E1712', wpn: 'fan', eyeT: 'calm', mouth: 'smile' },
    liubei: { robe: '#3E9E5A', arm: '#E0A52C', cape: '#F4F1E8', hat: 'crown', beard: 'mous', bc: '#1E1712', wpn: 'sword', eyeT: 'calm', mouth: 'smile' },
    machao: { robe: '#F4F1E8', arm: '#B8C2CA', cape: '#D23A2E', hat: 'helm', hc: '#B8C2CA', rim: GOLD, plume: '#D23A2E', wpn: 'spear', eyeT: 'angry', mouth: 'none', horse: '#3A2C22', mane: '#1E1712' },
    huangzhong: { skin: '#E8B184', robe: '#2F8F7A', arm: '#8A6A4A', cape: '#24553A', hat: 'helm', hc: '#6B4426', rim: GOLD, beard: 'long', bc: '#EDE8DE', wpn: 'bow', eyeT: 'old', mouth: 'none' },
    caocao: { skin: '#F2C9A0', robe: '#5A2A2A', arm: '#2C3E66', cape: '#B8382A', hat: 'helm', hc: '#1F2A44', rim: GOLD, crest: 1, beard: 'mous', bc: '#1E1712', wpn: 'sword', eyeT: 'sly', mouth: 'smirk' },
    simayi: { robe: '#2C3E66', trim: '#C9962E', hat: 'cap', hc: '#1F2A44', beard: 'goatee', bc: '#1E1712', wpn: 'fan', eyeT: 'sly', mouth: 'smirk' },
    xiahoudun: { robe: '#1F3A66', arm: '#3F72C8', cape: '#1F3A66', hat: 'helm', hc: '#26497F', rim: '#C5CED6', plume: '#D23A2E', patch: 1, beard: 'mous', bc: '#1E1712', wpn: 'spear', eyeT: 'patch', mouth: 'none' },
    zhangliao: { robe: '#34508A', arm: '#3F72C8', cape: '#B8382A', hat: 'helm', hc: '#26497F', rim: GOLD, plume: '#D23A2E', wpn: 'ji', eyeT: 'angry', mouth: 'none', horse: '#8A5A33' },
    xuchu: { skin: '#E8B184', robe: '#6B4F3A', arm: '#8A6A4A', hat: 'bald', wpn: 'club', eyeT: 'dot', mouth: 'grin' },
    dianwei: { skin: '#C98A5E', robe: '#3A3A3A', arm: '#5A5048', cape: '#26497F', hat: 'scarf', hc: '#2B2B2B', beard: 'wild', bc: '#1E1712', wpn: 'ji', eyeT: 'angry', mouth: 'shout' },
    xiahouyuan: { robe: '#2F5FA8', arm: '#26497F', cape: '#1F3A66', hat: 'helm', hc: '#26497F', rim: GOLD, plume: '#FFFFFF', beard: 'mous', bc: '#1E1712', wpn: 'bow', eyeT: 'bright', mouth: 'none' },
    sunquan: { robe: '#D2432F', arm: '#93281C', cape: '#E0A52C', hat: 'crown', beard: 'purple', bc: '#6A3A7E', wpn: 'sword', eyeT: 'green', mouth: 'smile' },
    zhouyu: { robe: '#C8473A', arm: '#B8382A', cape: '#F4F1E8', hat: 'bun', wpn: 'sword', eyeT: 'bright', mouth: 'smile' },
    ganning: { robe: '#C0392B', arm: '#7A2A1E', cape: '#E0A52C', hat: 'helm', hc: '#93281C', rim: GOLD, feather: 1, wpn: 'dao', eyeT: 'angry', mouth: 'grin', horse: '#5A3A26' },
    taishici: { robe: '#D9663A', arm: '#93281C', cape: '#6B2A1E', hat: 'helm', hc: '#93281C', rim: GOLD, plume: GOLD, beard: 'goatee', bc: '#1E1712', wpn: 'bow', eyeT: 'bright', mouth: 'smile' },
    lumeng: { robe: '#93281C', arm: '#8A5A2E', cape: '#D2432F', hat: 'scarf', hc: '#D2432F', beard: 'mous', bc: '#1E1712', wpn: 'dao', eyeT: 'dot', mouth: 'smirk' },
    huanggai: { skin: '#E8B184', robe: '#93281C', arm: '#8A5A2E', cape: '#6B2A1E', hat: 'helm', hc: '#6B4426', rim: '#C5CED6', beard: 'long', bc: '#EDE8DE', wpn: 'whip', eyeT: 'old', mouth: 'none' },
    weiyan: { skin: '#D99A6C', robe: '#2E7D4F', arm: '#3A4A40', cape: '#7A2A22', hat: 'helm', hc: '#3A4A40', rim: GOLD, plume: '#2B2B2B', beard: 'mous', bc: '#1E1712', wpn: 'dao', eyeT: 'angry', mouth: 'smirk' },
    xuhuang: { robe: '#2A4A70', arm: '#5A6A7E', cape: '#3F72C8', hat: 'helm', hc: '#5A6A7E', rim: '#C5CED6', plume: GOLD, beard: 'goatee', bc: '#1E1712', wpn: 'axe', eyeT: 'bright', mouth: 'none' },
    luxun: { robe: '#B02E4A', trim: '#F4F1E8', hat: 'cap', hc: '#93281C', wpn: 'fan', eyeT: 'bright', mouth: 'smile' },
    pangtong: { skin: '#D9A47A', robe: '#6B5A3A', trim: '#3E9E5A', hat: 'cap', hc: '#3A3020', beard: 'wild', bc: '#2A2018', wpn: 'fan', eyeT: 'dot', mouth: 'grin' },
    /* v1.14.0: 66 more — 나라마다 30명, 여성 장수 9명 (머리를 올리고 긴 옷) */
    guanping: { robe: '#F4F1E8', skin: '#E8B184', wpn: 'ji', arm: '#8A6A4A', hat: 'helm', hc: '#B8C2CA', rim: '#C5CED6', crest: 1, eyeT: 'angry', mouth: 'none' },
    jiangwei: { robe: '#3A3A3A', skin: '#E8B184', wpn: 'ji', arm: '#B8C2CA', cape: '#F4F1E8', hat: 'helm', hc: '#2B2B2B', rim: '#8A939B', beard: 'goatee', bc: '#1E1712', eyeT: 'dot', mouth: 'none', horse: '#EEEAE2', mane: '#BDB6A8' },
    yanyan: { robe: '#3A3A3A', skin: '#C98A5E', wpn: 'bow', arm: '#5A6A7E', cape: '#24553A', hat: 'scarf', hc: '#2B2B2B', beard: 'goatee', bc: '#EDE8DE', eyeT: 'old', mouth: 'smirk' },
    fazheng: { robe: '#2E7D4F', wpn: 'sword', hat: 'cap', hc: '#2E7D4F', trim: '#C9962E', eyeT: 'calm', mouth: 'none' },
    huangyueying: { robe: '#F4F1E8', wpn: 'fan', hat: 'fem', hc: '#56B98A', eyeT: 'soft', mouth: 'smile', trim: '#3E9E5A' },
    wangping: { robe: '#2E7D4F', wpn: 'club', arm: '#8A6A4A', cape: '#B8382A', hat: 'helm', hc: '#3E9E5A', rim: '#C5CED6', eyeT: 'angry', mouth: 'none' },
    liyan: { robe: '#6A9A3A', skin: '#E8B184', wpn: 'dao', arm: '#2F363C', cape: '#B8382A', hat: 'helm', hc: '#3E9E5A', rim: '#E0A52C', crest: 1, beard: 'mous', bc: '#EDE8DE', eyeT: 'old', mouth: 'none' },
    wuyi: { robe: '#F4F1E8', skin: '#C98A5E', wpn: 'sword', arm: '#2E7D4F', cape: '#F4F1E8', hat: 'helm', hc: '#2E7D4F', rim: '#8A939B', plume: '#FFFFFF', beard: 'mous', bc: '#EDE8DE', eyeT: 'old', mouth: 'none' },
    guanyinping: { robe: '#1F7A4A', wpn: 'sword', hat: 'fem2', hc: '#E0A52C', eyeT: 'soft', mouth: 'smile', arm: '#2E7D4F', cape: '#24553A' },
    zhangyi: { robe: '#4FAF8A', skin: '#E8B184', wpn: 'sword', arm: '#B8C2CA', cape: '#F4F1E8', hat: 'helm', hc: '#3E9E5A', rim: '#C5CED6', crest: 1, beard: 'mous', bc: '#EDE8DE', eyeT: 'old', mouth: 'none' },
    liaohua: { robe: '#7FA34A', wpn: 'whip', arm: '#B8C2CA', hat: 'helm', hc: '#6B4426', rim: '#E0A52C', beard: 'long', bc: '#1E1712', eyeT: 'dot', mouth: 'grin' },
    fuqian: { robe: '#F4F1E8', skin: '#C98A5E', wpn: 'guandao', arm: '#B8C2CA', cape: '#24553A', hat: 'helm', hc: '#6B4426', rim: '#8A939B', crest: 1, beard: 'wild', bc: '#1E1712', eyeT: 'calm', mouth: 'smirk' },
    madai: { robe: '#2E6F5A', skin: '#C98A5E', wpn: 'snake', arm: '#2F363C', hat: 'helm', hc: '#2E7D4F', rim: '#C5CED6', beard: 'goatee', bc: '#1E1712', eyeT: 'sly', mouth: 'none', horse: '#6A4E3C', mane: '#2E2220' },
    guanxing: { robe: '#3FA06E', wpn: 'snake', arm: '#2E7D4F', cape: '#B8382A', hat: 'scarf', hc: '#2B2B2B', eyeT: 'angry', mouth: 'none', horse: '#45404A', mane: '#1E1A1C' },
    zhangbao: { robe: '#2F8F7A', skin: '#E8B184', wpn: 'ji', arm: '#2E7D4F', cape: '#24553A', hat: 'scarf', hc: '#B8C2CA', beard: 'wild', bc: '#1E1712', eyeT: 'calm', mouth: 'smirk', horse: '#A0582E', mane: '#4A2A18' },
    huangquan: { robe: '#F4F1E8', skin: '#E8B184', wpn: 'bow', arm: '#8A6A4A', cape: '#F4F1E8', hat: 'scarf', hc: '#3E9E5A', beard: 'mous', bc: '#EDE8DE', eyeT: 'old', mouth: 'none' },
    chendao: { robe: '#2E7D4F', wpn: 'bow', arm: '#8A6A4A', cape: '#F4F1E8', hat: 'bun', hc: '#2E7D4F', beard: 'mous', bc: '#1E1712', eyeT: 'bright', mouth: 'none' },
    wuban: { robe: '#6A9A3A', wpn: 'bow', arm: '#2F363C', hat: 'helm', hc: '#6B4426', rim: '#8A939B', eyeT: 'dot', mouth: 'none' },
    masu: { robe: '#1F7A4A', skin: '#C98A5E', wpn: 'sword', hat: 'cap', hc: '#2B2B33', trim: '#F4F1E8', beard: 'goatee', bc: '#1E1712', eyeT: 'calm', mouth: 'none' },
    maliang: { robe: '#4FAF8A', wpn: 'fan', hat: 'bun', hc: '#2E7D4F', trim: '#C9962E', beard: 'long', bc: '#EDE8DE', eyeT: 'old', mouth: 'grin' },
    jiangwan: { robe: '#7FA34A', wpn: 'fan', hat: 'cap', hc: '#2E7D4F', trim: '#F4F1E8', eyeT: 'calm', mouth: 'none' },
    guojia: { robe: '#3D3F7A', skin: '#E8B184', wpn: 'fan', hat: 'cap', hc: '#2B2B33', trim: '#3F72C8', beard: 'mous', bc: '#1E1712', eyeT: 'calm', mouth: 'none' },
    xunyu: { robe: '#264E66', wpn: 'fan', hat: 'cap', hc: '#2B2B33', trim: '#F4F1E8', eyeT: 'calm', mouth: 'none' },
    caoren: { robe: '#4A7FD8', skin: '#E8B184', wpn: 'dao', arm: '#5A6A7E', cape: '#F4F1E8', hat: 'scarf', hc: '#26497F', beard: 'mous', bc: '#1E1712', eyeT: 'dot', mouth: 'none' },
    zhanghe: { robe: '#3A3A3A', wpn: 'spear', arm: '#B8C2CA', cape: '#B8382A', hat: 'scarf', hc: '#6B4426', eyeT: 'angry', mouth: 'none', horse: '#3A2C22', mane: '#1E1712' },
    pangde: { robe: '#30406E', wpn: 'club', arm: '#8A6A4A', cape: '#B8382A', hat: 'helm', hc: '#26497F', rim: '#E0A52C', plume: '#D23A2E', beard: 'mous', bc: '#1E1712', eyeT: 'bright', mouth: 'none' },
    wangyi: { robe: '#3A4F9A', wpn: 'bow', hat: 'fem', hc: '#D23A2E', eyeT: 'soft', mouth: 'smile', arm: '#26497F' },
    caohong: { robe: '#5A6FB8', skin: '#E8B184', wpn: 'dao', arm: '#8A6A4A', cape: '#26497F', hat: 'scarf', hc: '#B8C2CA', beard: 'mous', bc: '#1E1712', eyeT: 'bright', mouth: 'grin' },
    lidian: { robe: '#3A3A3A', skin: '#E8B184', wpn: 'club', arm: '#2F363C', cape: '#B8382A', hat: 'helm', hc: '#2B2B2B', rim: '#8A939B', beard: 'mous', bc: '#1E1712', eyeT: 'dot', mouth: 'none' },
    manchong: { robe: '#22507A', skin: '#E8B184', wpn: 'club', arm: '#8A6A4A', cape: '#B8382A', hat: 'helm', hc: '#6B4426', rim: '#E0A52C', plume: '#D23A2E', beard: 'mous', bc: '#1E1712', eyeT: 'dot', mouth: 'none' },
    yujin: { robe: '#3A3A3A', skin: '#E8B184', wpn: 'sword', arm: '#5A6A7E', cape: '#26497F', hat: 'helm', hc: '#B8C2CA', rim: '#E0A52C', beard: 'mous', bc: '#1E1712', eyeT: 'bright', mouth: 'grin' },
    yuejin: { robe: '#2E7FA0', skin: '#E8B184', wpn: 'dao', arm: '#5A6A7E', cape: '#F4F1E8', hat: 'helm', hc: '#3F72C8', rim: '#C5CED6', beard: 'goatee', bc: '#1E1712', eyeT: 'bright', mouth: 'none' },
    caozhang: { robe: '#F4F1E8', wpn: 'whip', arm: '#2F363C', cape: '#26497F', hat: 'scarf', hc: '#3F72C8', beard: 'mous', bc: '#1E1712', eyeT: 'dot', mouth: 'grin' },
    wenpin: { robe: '#6A5FB0', wpn: 'club', arm: '#B8C2CA', hat: 'helm', hc: '#3F72C8', rim: '#C5CED6', beard: 'long', bc: '#1E1712', eyeT: 'dot', mouth: 'grin' },
    caochun: { robe: '#4C8AC0', wpn: 'ji', arm: '#5A6A7E', cape: '#B8382A', hat: 'helm', hc: '#2B2B2B', rim: '#E0A52C', plume: '#D23A2E', beard: 'mous', bc: '#1E1712', eyeT: 'bright', mouth: 'none', horse: '#45404A', mane: '#1E1A1C' },
    xiahouba: { robe: '#3A3A3A', wpn: 'spear', arm: '#B8C2CA', cape: '#B8382A', hat: 'helm', hc: '#3F72C8', rim: '#E0A52C', beard: 'mous', bc: '#1E1712', eyeT: 'bright', mouth: 'none', horse: '#C9A27A', mane: '#6B4A2A' },
    caoxiu: { robe: '#3A3A3A', skin: '#E8B184', wpn: 'dao', arm: '#5A6A7E', hat: 'scarf', hc: '#6B4426', beard: 'mous', bc: '#1E1712', eyeT: 'angry', mouth: 'grin', horse: '#6A4E3C', mane: '#2E2220' },
    haozhao: { robe: '#1F3A66', skin: '#C98A5E', wpn: 'bow', arm: '#2F363C', hat: 'helm', hc: '#2B2B2B', rim: '#8A939B', beard: 'goatee', bc: '#1E1712', eyeT: 'calm', mouth: 'smirk' },
    caopi: { robe: '#34508A', skin: '#C98A5E', wpn: 'bow', arm: '#B8C2CA', cape: '#1F3A66', hat: 'scarf', hc: '#6B4426', beard: 'wild', bc: '#1E1712', eyeT: 'calm', mouth: 'smirk' },
    chentai: { robe: '#2F5FA8', wpn: 'bow', arm: '#8A6A4A', cape: '#1F3A66', hat: 'helm', hc: '#6B4426', rim: '#E0A52C', beard: 'wild', bc: '#1E1712', eyeT: 'calm', mouth: 'smirk' },
    zhenji: { robe: '#6B4A9A', wpn: 'fan', hat: 'fem', hc: '#6B4A9A', eyeT: 'soft', mouth: 'smile', trim: '#C9962E' },
    caiwenji: { robe: '#E8DCC0', wpn: 'fan', hat: 'fem2', hc: '#E0A52C', eyeT: 'soft', mouth: 'smile', trim: '#C9962E' },
    jiaxu: { robe: '#4A7FD8', skin: '#E8B184', wpn: 'fan', hat: 'bun', hc: '#2B2B33', trim: '#F4F1E8', beard: 'mous', bc: '#1E1712', eyeT: 'sly', mouth: 'grin' },
    sunce: { robe: '#E07A3A', arm: '#E0A52C', cape: '#B8382A', hat: 'helm', hc: '#93281C', rim: '#E0A52C', plume: '#D23A2E', wpn: 'spear', eyeT: 'angry', mouth: 'grin', horse: '#A0582E', mane: '#4A2A18' },
    lusu: { robe: '#93281C', wpn: 'sword', hat: 'cap', hc: '#2B2B33', trim: '#F4F1E8', eyeT: 'dot', mouth: 'none' },
    sunjian: { robe: '#93281C', skin: '#E8B184', wpn: 'guandao', arm: '#8A6A4A', hat: 'helm', hc: '#B8C2CA', rim: '#E0A52C', plume: '#FFFFFF', beard: 'goatee', bc: '#1E1712', eyeT: 'sly', mouth: 'none' },
    zhoutai: { robe: '#F4F1E8', skin: '#C98A5E', wpn: 'sword', arm: '#5A6A7E', cape: '#F4F1E8', hat: 'helm', hc: '#93281C', rim: '#C5CED6', beard: 'mous', bc: '#1E1712', eyeT: 'dot', mouth: 'none' },
    chengpu: { robe: '#3A3A3A', skin: '#C98A5E', wpn: 'ji', arm: '#5A6A7E', hat: 'helm', hc: '#B8C2CA', rim: '#8A939B', plume: '#2B2B2B', beard: 'wild', bc: '#EDE8DE', eyeT: 'old', mouth: 'smirk', horse: '#C9A27A', mane: '#6B4A2A' },
    sunshangxiang: { robe: '#A8322A', wpn: 'bow', hat: 'fem', hc: '#D23A2E', eyeT: 'soft', mouth: 'smile', arm: '#93281C', cape: '#6B2A1E' },
    daqiao: { robe: '#F4F1E8', wpn: 'fan', hat: 'fem', hc: '#D23A2E', eyeT: 'soft', mouth: 'smile', trim: '#D2432F' },
    handang: { robe: '#C9503A', wpn: 'dao', arm: '#93281C', cape: '#93281C', hat: 'helm', hc: '#D2432F', rim: '#E0A52C', crest: 1, beard: 'mous', bc: '#EDE8DE', eyeT: 'old', mouth: 'grin' },
    xusheng: { robe: '#3A3A3A', wpn: 'ji', arm: '#8A6A4A', hat: 'scarf', hc: '#B8C2CA', beard: 'goatee', bc: '#1E1712', eyeT: 'bright', mouth: 'none' },
    zhuran: { robe: '#D24A5A', skin: '#E8B184', wpn: 'ji', arm: '#2F363C', cape: '#F4F1E8', hat: 'helm', hc: '#93281C', rim: '#C5CED6', plume: '#FFFFFF', beard: 'mous', bc: '#1E1712', eyeT: 'dot', mouth: 'none' },
    lingtong: { robe: '#3A3A3A', skin: '#C98A5E', wpn: 'guandao', arm: '#B8C2CA', cape: '#F4F1E8', hat: 'helm', hc: '#6B4426', rim: '#E0A52C', crest: 1, beard: 'mous', bc: '#1E1712', eyeT: 'sly', mouth: 'none' },
    dingfeng: { robe: '#C0392B', skin: '#E8B184', wpn: 'ji', arm: '#5A6A7E', cape: '#F4F1E8', hat: 'helm', hc: '#B8C2CA', rim: '#C5CED6', beard: 'mous', bc: '#1E1712', eyeT: 'bright', mouth: 'none' },
    panzhang: { robe: '#D9663A', wpn: 'whip', arm: '#5A6A7E', cape: '#B8382A', hat: 'bun', hc: '#B8C2CA', eyeT: 'bright', mouth: 'none' },
    sunhuan: { robe: '#F4F1E8', skin: '#C98A5E', wpn: 'club', arm: '#8A6A4A', cape: '#6B2A1E', hat: 'scarf', hc: '#6B4426', beard: 'wild', bc: '#1E1712', eyeT: 'calm', mouth: 'smirk' },
    zhuhuan: { robe: '#F4F1E8', skin: '#E8B184', wpn: 'snake', arm: '#8A6A4A', cape: '#B8382A', hat: 'helm', hc: '#D2432F', rim: '#8A939B', crest: 1, beard: 'mous', bc: '#1E1712', eyeT: 'angry', mouth: 'none', horse: '#45404A', mane: '#1E1A1C' },
    chenwu: { robe: '#93281C', skin: '#E8B184', wpn: 'spear', arm: '#B8C2CA', cape: '#6B2A1E', hat: 'helm', hc: '#6B4426', rim: '#E0A52C', beard: 'goatee', bc: '#1E1712', eyeT: 'calm', mouth: 'smirk', horse: '#45404A', mane: '#1E1A1C' },
    sunshao: { robe: '#3A3A3A', wpn: 'spear', arm: '#B8C2CA', cape: '#B8382A', hat: 'scarf', hc: '#6B4426', eyeT: 'angry', mouth: 'none', horse: '#6A4E3C', mane: '#2E2220' },
    jiangqin: { robe: '#B02E4A', wpn: 'bow', arm: '#B8C2CA', cape: '#93281C', hat: 'helm', hc: '#D2432F', rim: '#8A939B', plume: '#E0A52C', beard: 'long', bc: '#1E1712', eyeT: 'angry', mouth: 'grin' },
    zhuzhi: { robe: '#E07A3A', skin: '#E8B184', wpn: 'bow', arm: '#5A6A7E', cape: '#F4F1E8', hat: 'scarf', hc: '#6B4426', beard: 'goatee', bc: '#EDE8DE', eyeT: 'old', mouth: 'none' },
    dongxi: { robe: '#A8322A', wpn: 'bow', arm: '#8A6A4A', hat: 'helm', hc: '#2B2B2B', rim: '#8A939B', beard: 'mous', bc: '#1E1712', eyeT: 'angry', mouth: 'grin' },
    xiaoqiao: { robe: '#C9503A', wpn: 'fan', hat: 'fem2', hc: '#E0A52C', eyeT: 'soft', mouth: 'smile', trim: '#F4F1E8' },
    bulianshi: { robe: '#E8DCC0', wpn: 'fan', hat: 'fem', hc: '#56B98A', eyeT: 'soft', mouth: 'smile', trim: '#D2432F' },
    zhangzhao: { robe: '#F4F1E8', wpn: 'sword', hat: 'cap', hc: '#2B2B33', trim: '#C9962E', beard: 'mous', bc: '#EDE8DE', eyeT: 'old', mouth: 'none' }
  };
  /* v1.15.0 병사 20종: each soldier keeps its nation's coat; the hat, the weapon, what the left hand holds and the horse tell them apart */
  var SOLDIER = {
    spear: { wpn: 'spear' },
    swordsman: { wpn: 'dao', shield: 'round' },
    pikeman: { wpn: 'spear', hat: 'scarf' },
    rattan: { wpn: 'dao', shield: 'rattan', hat: 'bald', skin: SKIN },
    archer: { wpn: 'bow' },
    crossbow: { wpn: 'xbow' },
    repeater: { wpn: 'rxbow', hat: 'scarf' },
    firearrow: { wpn: 'bow', flame: 1, hat: 'scarf' },
    cavalry: { wpn: 'spear', horse: '#8A5A33' },
    lightcav: { wpn: 'sword', hat: 'scarf', horse: '#C9A06A' },
    horsearcher: { wpn: 'bow', horse: '#5A3A22' },
    ironcav: { wpn: 'ji', horse: '#6A7480', mane: '#2B2118' },
    drummer: { wpn: 'stick', shield: 'drum', hat: 'scarf' },
    medic: { wpn: 'none', shield: 'gourd', hat: 'bun' },
    taoist: { wpn: 'fan', hat: 'bun' },
    fireman: { wpn: 'torch', hat: 'scarf' },
    shieldman: { wpn: 'sword', shield: 'round' },
    bigshield: { wpn: 'dao', shield: 'tower' },
    bodyguard: { wpn: 'axe', shield: 'round', hat: 'scarf' },
    halberdier: { wpn: 'ji', shield: 'round' }
  };
  /* v1.29.0 병사 색: the whole side wears its own nation's colour (helmet, coat and armour), as 대표님 asked;
     a kind of troop is a lighter or darker shade of it, and its weapon, shield and hat tell it apart */
  var TROOP_TONE = {
    spear: 1, swordsman: 0.82, pikeman: 1.12, rattan: 0.9,
    archer: 1.3, crossbow: 1.18, repeater: 1.42, firearrow: 1.22,
    cavalry: 0.75, lightcav: 1.08, horsearcher: 0.88, ironcav: 0.62,
    drummer: 1.15, medic: 1.6, taoist: 0.66, fireman: 1.05,
    shieldman: 0.9, bigshield: 0.7, bodyguard: 0.8, halberdier: 0.95
  };
  /* v1.32.0 병사 진화 단계 모습: each stage of a line adds gear on top of what level gives, so 궁병 → 노병 → 연노병 → 화전병
     reads as one soldier growing: 2단계 a red plume and steel shoulders, 3단계 a cape and a gold sash as well,
     4단계 (the last) a gold crest and gold shoulders and a small back banner with the nation's character.
     The last stage's awakening (Lv10) also takes the soldier's own colour and motif (SOLDIER_OWN). */
  var SOLDIER_OWN = { rattan: ['', '#B07A2E', 'wave'], firearrow: ['', '#E0602A', 'flame'], ironcav: ['', '#5A6A9A', 'bolt'], fireman: ['', '#E0402A', 'flame'], halberdier: ['', '#8A94A6', 'star'] };
  function stageOf(id) {
    var Us = typeof SamgukUnits !== 'undefined' ? SamgukUnits : root.SamgukUnits, at = Us && Us.lineOf ? Us.lineOf(id) : null;
    return at ? at.step : 0;
  }
  function soldier(id, nat) {
    var d = { robe: lt(NAT[nat].A, TROOP_TONE[id] || 1), hat: 'helm', hc: NAT[nat].A, wpn: 'spear', eyeT: 'bright', mouth: 'smile', soldier: 1 }, k = SOLDIER[id] || {};
    for (var key in k) d[key] = k[key];
    d.stage = stageOf(id);
    if (d.stage >= 1 && d.hat === 'helm') d.plume = '#D23A2E';
    if (d.stage >= 3 && d.hat === 'helm') { d.crest = 1; d.rim = GOLD; }
    return d;
  }
  function defOf(id, nat) { return HEROES[id] || soldier(id, nat); }

  /* ---------- 성: v1.13.0 10단계 목책 → 토성 → 돌성 → 망루 → 성문 → 이중 성벽 → 해자 → 누각 → 대성 → 황성 (390×106 칸, 아래가 성벽 밑) ---------- */
  function flag(x, nat, txt) {
    var o = line('M' + x + ' 8 V-30', 2, '#6B4426') + shp('M' + (x + 1) + ' -31 h22 l-5 7 5 7 h-22Z', NAT[nat].A, 2.2);
    if (txt) o += '<text x="' + (x + 10) + '" y="-20" text-anchor="middle" font-size="11" font-weight="900" fill="#fff">' + NAT[nat].h + '</text>';
    return o;
  }
  /* v1.13.0: roof tiles in gold (누각·대성·황성) or grey slate (성문·이중 성벽·해자) */
  var ROOF_GOLD = { f: GOLD, d: '#C9962E', b: '#B07A1E', l: '#FFF2B0' };
  var ROOF_GREY = { f: '#7C8794', d: '#5F6974', b: '#4E5761', l: '#C9D2DC' };
  function roofT(cx, y, w, h, pal) {
    var P = pal || ROOF_GOLD;
    var L = cx - w / 2, R = cx + w / 2, id = uid('r'), tiles = '';
    var d = 'M' + (L - 12) + ' ' + (y - 12) + ' Q' + (L - 2) + ' ' + (y + 1) + ' ' + (L + 14) + ' ' + y + ' H' + (R - 14) + ' Q' + (R + 2) + ' ' + (y + 1) + ' ' + (R + 12) + ' ' + (y - 12) + ' L' + (R - 24) + ' ' + (y - h) + ' H' + (L + 24) + 'Z';
    for (var x = L - 6; x <= R + 6; x += 9) tiles += 'M' + x.toFixed(1) + ' ' + (y - h) + ' L' + (x + (x - cx) * .14).toFixed(1) + ' ' + (y + 2) + ' ';
    return '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath><path d="' + d + '" fill="' + P.f + '"/>' +
      '<g clip-path="url(#' + id + ')"><path d="' + tiles + '" stroke="' + P.d + '" stroke-width="2.6" fill="none"/><rect x="' + (L - 20) + '" y="' + (y - 5) + '" width="' + (w + 40) + '" height="9" fill="' + P.b + '"/><path d="M' + (L + 26) + ' ' + (y - h + 3) + ' H' + (R - 26) + '" stroke="' + P.l + '" stroke-width="3"/></g>' +
      shp(d, 'none', 3) + line('M' + (L + 20) + ' ' + (y - h) + ' H' + (R - 20), 4, P.b) +
      shp('M' + (L + 22) + ' ' + (y - h) + ' q-9 -1 -12 -12 q7 3 12 8Z', P.f, 2.2) + shp('M' + (R - 22) + ' ' + (y - h) + ' q9 -1 12 -12 q-7 3 -12 8Z', P.f, 2.2);
  }
  /* 금이 간 자국(1단계)과 무너진 구멍(2단계): 성이 다칠수록 눈에 보이게 */
  function cracks(dmg) {
    var o = '';
    if (dmg >= 1) {
      [[96, 22], [250, 30], [318, 18]].forEach(function (p) {
        o += KL('M' + p[0] + ' ' + p[1] + ' l6 9 -5 7 7 10 -3 8', O, 2.6);
      });
    }
    if (dmg >= 2) {
      [[128, 30, 16, 11], [276, 24, 13, 10]].forEach(function (p) {
        o += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + p[2] + '" ry="' + p[3] + '" fill="#2B2118" stroke="' + O + '" stroke-width="3"/>' +
          '<ellipse cx="' + (p[0] - 3) + '" cy="' + (p[1] + 3) + '" rx="' + (p[2] * .55) + '" ry="' + (p[3] * .5) + '" fill="#000" opacity=".35"/>';
      });
      o += shp('M110 58 l9 -7 8 4 6 3Z', '#9A938A', 2.2) + shp('M262 58 l7 -6 9 3 4 3Z', '#9A938A', 2.2) + shp('M206 58 l5 -5 7 2 2 3Z', '#9A938A', 2);
    }
    return o;
  }
  /* 성 조각들: 단계마다 아래 조각을 더하거나 바꿔서 모양이 한 번에 눈에 띄게 바뀐다 */
  function palisade() {   // Lv1 목책: 뾰족한 통나무 울타리
    var o = '';
    for (var i = 0; i < 20; i++) {
      var x = 6 + i * 19.5;
      o += shp('M' + x + ' 54 V16 L' + (x + 6.5) + ' 5 L' + (x + 13) + ' 16 V54Z', '#B07A45') + '<path d="M' + (x + 7) + ' 9 L' + (x + 11.5) + ' 17 V52 H' + (x + 8) + 'Z" fill="#8A5A2B" opacity=".7"/>';
    }
    return o + line('M0 30 H390', 3, '#D9B27A') + line('M0 44 H390', 3, '#D9B27A');
  }
  function earthWall() {   // Lv2 토성: 다져 쌓은 흙벽 위에 짧은 나무 난간
    var o = shp('M-4 58 V26 Q20 18 44 21 Q195 13 346 21 Q370 18 394 26 V58Z', '#C49A62', 3), i;
    [33, 43, 51].forEach(function (y) { o += '<path d="M-2 ' + y + ' H392" stroke="#A57C48" stroke-width="2.2" stroke-dasharray="26 6"/>'; });
    [[40, 38], [98, 48], [150, 30], [252, 46], [300, 34], [352, 50]].forEach(function (p) { o += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="6" ry="3" fill="#B08450"/>'; });
    for (i = 0; i < 26; i++) { var x = 3 + i * 15; if (x > 160 && x < 226) continue; o += shp('M' + x + ' 24 V12 L' + (x + 3.5) + ' 6 L' + (x + 7) + ' 12 V24Z', '#9A6A3A', 2); }
    return o + line('M0 16 H160 M230 16 H390', 2.4, '#D9B27A');
  }
  function woodTower(A) {   // 나무 망루와 성문 (Lv1·Lv2)
    var o = shp('M168 56 V-6 H222 V56Z', '#9A6A3A', 3) + '<path d="M168 20 L222 -4 M222 20 L168 -4 M168 44 L222 22 M222 44 L168 22" stroke="#6E4524" stroke-width="2.4"/>';
    o += shp('M180 56 V34 Q195 24 210 34 V56Z', '#4A2E1A', 2.6);
    o += shp('M160 -6 H230 V-16 H160Z', '#B07A45', 2.6);
    for (var i = 0; i < 5; i++) o += '<rect x="' + (162 + i * 14) + '" y="-24" width="8" height="9" fill="#B07A45" stroke="' + O + '" stroke-width="2"/>';
    return o + shp('M156 -24 L195 -44 L234 -24Z', A, 2.6);
  }
  function stoneWall() {   // 돌 성벽과 여장(凸 모양 담), 가운데 성문
    var o = '<rect x="-4" y="18" width="398" height="40" fill="#BDB6A8" stroke="' + O + '" stroke-width="3"/>', r, c, j;
    for (r = 0; r < 3; r++) for (c = -1; c < 14; c++) o += '<rect x="' + (c * 30 + (r % 2) * 15 + 2) + '" y="' + (21 + r * 12) + '" width="26" height="10" rx="4" fill="' + ((r + c) % 3 ? '#C9C2B4' : '#ADA697') + '" stroke="' + O + '" stroke-width="1.8"/>';
    for (j = 0; j < 13; j++) o += '<rect x="' + (j * 30 + 4) + '" y="5" width="20" height="15" rx="4" fill="#C9C2B4" stroke="' + O + '" stroke-width="2.6"/><rect x="' + (j * 30 + 16) + '" y="7" width="6" height="11" rx="2" fill="#000" opacity=".14"/>';
    return o + shp('M171 58 V38 Q195 22 219 38 V58Z', '#5A3A22', 3) + '<path d="M183 58 V32 M195 58 V28 M207 58 V32" stroke="' + O + '" stroke-width="1.6"/>';
  }
  function innerWall() {   // Lv6~ 이중 성벽: 바깥 성벽 뒤로 한 줄 더 높은 안쪽 성벽
    var o = '<rect x="-4" y="-8" width="398" height="30" fill="#A39C8F" stroke="' + O + '" stroke-width="3"/>', j;
    o += '<path d="M-4 2 H394 M-4 12 H394" stroke="#8E877B" stroke-width="2"/>';
    for (j = 0; j < 14; j++) o += '<rect x="' + (j * 30 - 4) + '" y="-20" width="18" height="13" rx="3" fill="#B4AC9D" stroke="' + O + '" stroke-width="2.4"/>';
    return o;
  }
  function lowGate(nat) {   // Lv3·Lv4 돌로 쌓은 낮은 문루
    var o = shp('M158 58 V-2 H232 V58Z', '#ABA396', 3), r, j;
    for (r = 0; r < 4; r++) o += '<path d="M158 ' + (10 + r * 12) + ' H232" stroke="#8E877B" stroke-width="2"/>';
    for (j = 0; j < 4; j++) o += '<rect x="' + (160 + j * 19) + '" y="-14" width="13" height="13" rx="3" fill="#C9C2B4" stroke="' + O + '" stroke-width="2.4"/>';
    o += shp('M173 58 V32 Q195 16 217 32 V58Z', '#5A3A22', 3) + '<path d="M184 58 V26 M195 58 V22 M206 58 V26" stroke="' + O + '" stroke-width="1.6"/>';
    return o + '<g transform="translate(73 -6)">' + flag(112, nat, true) + '</g>';
  }
  function watchTowers(A) {   // Lv4~ 양쪽 망루: 돌 받침 위 나무 초소와 나라색 지붕
    var o = '';
    [52, 338].forEach(function (cx) {
      o += shp('M' + (cx - 17) + ' 58 V-8 H' + (cx + 17) + ' V58Z', '#B4AC9D', 3);
      for (var r = 0; r < 5; r++) o += '<path d="M' + (cx - 17) + ' ' + (4 + r * 12) + ' H' + (cx + 17) + '" stroke="#8E877B" stroke-width="2"/>';
      o += '<rect x="' + (cx - 14) + '" y="-22" width="28" height="15" fill="#8A5A2B" stroke="' + O + '" stroke-width="2.6"/>';
      o += '<rect x="' + (cx - 9) + '" y="-19" width="5" height="9" fill="#2B2118"/><rect x="' + (cx + 4) + '" y="-19" width="5" height="9" fill="#2B2118"/>';
      o += shp('M' + (cx - 23) + ' -20 L' + cx + ' -40 L' + (cx + 23) + ' -20Z', A, 2.6) + '<rect x="' + (cx - 3) + '" y="8" width="6" height="14" rx="2" fill="#000" opacity=".3"/>';
    });
    return o;
  }
  /* 성문 문루: 한 층(성문·이중 성벽·해자, 회색 기와) 또는 두 층 누각(누각·대성, 금 기와) */
  function gatehouse(two, pal) {
    var o = shp('M150 58 V-8 H240 V58Z', '#ABA396', 3), r, j;
    for (r = 0; r < 4; r++) o += '<path d="M150 ' + (6 + r * 13) + ' H240" stroke="#8E877B" stroke-width="2"/>';
    o += line('M162 58 V24 Q195 -2 228 24 V58', 5, two ? GOLD : '#C9C2B4') + shp('M168 58 V25 Q195 4 222 25 V58Z', '#8E2A1E', 3) + '<path d="M195 12 V58" stroke="' + O + '" stroke-width="2.2"/>';
    for (j = 0; j < 4; j++) o += '<rect x="' + (152 + j * 23) + '" y="-18" width="17" height="11" rx="3" fill="#C9C2B4" stroke="' + O + '" stroke-width="2.4"/>';
    o += '<rect x="166" y="-32" width="58" height="16" fill="#4A1A14" stroke="' + O + '" stroke-width="2.6"/>';
    for (j = 0; j < 4; j++) o += '<rect x="' + (169 + j * 14) + '" y="-30" width="7" height="13" rx="2" fill="#C8382A" stroke="' + O + '" stroke-width="1.8"/>';
    o += roofT(195, -32, 88, 13, pal);
    if (two) {
      o += '<rect x="176" y="-60" width="38" height="17" fill="#4A1A14" stroke="' + O + '" stroke-width="2.6"/>';
      for (j = 0; j < 3; j++) o += '<rect x="' + (179 + j * 12) + '" y="-58" width="6" height="14" rx="2" fill="#C8382A" stroke="' + O + '" stroke-width="1.8"/>';
      o += roofT(195, -60, 60, 11, pal) + ball(195, -76, 4, '#FFE38A', 2);
    }
    /* 지붕 끝 장식까지 칸(위 -48) 안에 들도록 줄인다 */
    return '<g transform="translate(195 58) scale(' + (two ? .74 : .85) + ') translate(-195 -58)">' + o + '</g>';
  }
  function moat() {   // Lv7~ 해자: 성벽 밑을 두른 물길과 성문 앞 나무다리
    var o = '<rect x="-4" y="49" width="398" height="11" fill="#5CA7D8" stroke="' + O + '" stroke-width="2.4"/>', i;
    for (i = 0; i < 13; i++) o += '<path d="M' + (8 + i * 30) + ' 54 q5 -3 10 0 q5 3 10 0" fill="none" stroke="#D6F0FB" stroke-width="2" stroke-linecap="round"/>';
    o += shp('M168 47 H222 V60 H168Z', '#9A6A3A', 2.6) + '<path d="M177 47 V60 M186 47 V60 M195 47 V60 M204 47 V60 M213 47 V60" stroke="#6E4524" stroke-width="1.8"/>';
    return o;
  }
  function goldBand(A) {   // Lv9~ 금빛 띠와 나라색 걸개
    var o = '<rect x="-4" y="14" width="398" height="7" fill="' + GOLD + '" stroke="' + O + '" stroke-width="2.4"/>';
    [64, 118, 272, 326].forEach(function (bx) { o += shp('M' + (bx - 8) + ' 22 H' + (bx + 8) + ' V50 L' + bx + ' 44 L' + (bx - 8) + ' 50Z', A, 2.4) + '<rect x="' + (bx - 8) + '" y="22" width="16" height="4" fill="' + GOLD + '"/>'; });
    return o;
  }
  function bastions() {   // Lv9~ 양 끝의 큰 각루
    var o = '';
    [[6, 70], [320, 384]].forEach(function (b) {
      var x0 = b[0], x1 = b[1], w = x1 - x0, cid = uid('b'), yy, k2;
      o += cel('rect', 'x="' + x0 + '" y="-30" width="' + w + '" height="88" rx="3"', '#B4AC9D', 'M' + (x1 - 14) + ' -99 H499 V199 H' + (x1 - 14) + 'Z');
      o += '<clipPath id="' + cid + '"><rect x="' + x0 + '" y="-30" width="' + w + '" height="88"/></clipPath><g clip-path="url(#' + cid + ')" stroke="#8E877B" stroke-width="2" fill="none">';
      for (yy = -18; yy < 58; yy += 13) o += '<path d="M' + x0 + ' ' + yy + ' H' + x1 + '"/>';
      o += '</g>';
      for (k2 = 0; k2 < 4; k2++) o += '<rect x="' + (x0 + 2 + k2 * w / 4) + '" y="-43" width="' + (w / 4 - 4) + '" height="14" rx="3" fill="#C9C2B4" stroke="' + O + '" stroke-width="2.6"/>';
      o += '<rect x="' + (x0 - 3) + '" y="-31" width="' + (w + 6) + '" height="6" fill="' + GOLD + '" stroke="' + O + '" stroke-width="2.2"/>';
    });
    return o;
  }
  function imperialKeep(nat) {   // Lv10 황성: 금빛 3층 성루와 나라 현판 (칸에 맞게 절반으로)
    var g2 = '', pid = uid('g'), P = 'M114 58 L128 -38 H262 L276 58Z', y2, rr, x2, s2, q, q2;
    g2 += cel('path', 'd="' + P + '"', '#ABA396', 'M236 -99 H499 V199 H236Z');
    g2 += '<clipPath id="' + pid + '"><path d="' + P + '"/></clipPath><g clip-path="url(#' + pid + ')" stroke="#8E877B" stroke-width="2" fill="none">';
    for (y2 = -26, rr = 0; y2 < 58; y2 += 12, rr++) { g2 += '<path d="M100 ' + y2 + ' H290"/>'; for (x2 = 110 + (rr % 2) * 14; x2 < 290; x2 += 28) g2 += '<path d="M' + x2 + ' ' + (y2 - 12) + ' V' + y2 + '"/>'; }
    g2 += '</g>' + shp(P, 'none', 3);
    g2 += line('M160 58 V12 Q195 -24 230 12 V58', 5, GOLD) + shp('M166 58 V13 Q195 -16 224 13 V58Z', '#8E2A1E', 3) + '<path d="M195 -2 V58" stroke="' + O + '" stroke-width="2.4"/>';
    for (s2 = 0; s2 < 12; s2++) g2 += '<circle cx="' + (174 + (s2 % 4) * 14.5 + (s2 % 4 > 1 ? 1 : 0)) + '" cy="' + (16 + Math.floor(s2 / 4) * 14) + '" r="2.8" fill="' + GOLD + '" stroke="' + O + '" stroke-width="1.4"/>';
    g2 += '<rect x="122" y="-46" width="146" height="9" rx="2" fill="' + GOLD + '" stroke="' + O + '" stroke-width="2.6"/>';
    g2 += '<rect x="140" y="-78" width="110" height="34" fill="#4A1A14" stroke="' + O + '" stroke-width="3"/>';
    for (q = 0; q < 6; q++) g2 += '<rect x="' + (143 + q * 19.6) + '" y="-76" width="8" height="31" rx="2" fill="#C8382A" stroke="' + O + '" stroke-width="2.2"/>';
    g2 += line('M140 -54 H250', 3, GOLD) + roofT(195, -76, 178, 24);
    g2 += '<rect x="163" y="-114" width="64" height="30" fill="#4A1A14" stroke="' + O + '" stroke-width="3"/>';
    for (q2 = 0; q2 < 4; q2++) g2 += '<rect x="' + (166 + q2 * 17) + '" y="-112" width="7" height="27" rx="2" fill="#C8382A" stroke="' + O + '" stroke-width="2"/>';
    g2 += '<rect x="181" y="-110" width="28" height="15" rx="2" fill="' + GOLD + '" stroke="' + O + '" stroke-width="2.4"/><text x="195" y="-98.5" text-anchor="middle" font-size="11" font-weight="900" fill="' + INK + '">' + NAT[nat].h + '</text>';
    g2 += roofT(195, -112, 120, 22) + ball(195, -140, 6, '#FFE38A', 2.4);
    return '<g transform="translate(195 58) scale(.5) translate(-195 -58)">' + g2 + '</g>';
  }
  var CASTLE_LV = 10;
  function castle(lv, nat, dmg) {
    var o = '<g transform="translate(0 48)">', A = NAT[nat].A;
    lv = Math.max(1, Math.min(CASTLE_LV, Math.round(+lv) || 1));
    var flags2 = flag(118, nat, true) + flag(262, nat, true), flagsOut = '<g transform="translate(0 -6)">' + flag(36, nat, true) + flag(350, nat, true) + '</g>';
    if (lv === 10) o += '<ellipse cx="195" cy="-10" rx="190" ry="70" fill="url(#aura)"/>';
    if (lv <= 2) {
      o += (lv === 1 ? palisade() : earthWall()) + '<g transform="translate(0 -2)">' + flags2 + '</g>' + woodTower(A);
    } else if (lv === 10) {
      o += stoneWall() + goldBand(A) + bastions() + imperialKeep(nat) + flagsOut;
    } else {
      if (lv >= 6) o += innerWall();
      o += stoneWall();
      if (lv === 9) o += goldBand(A) + bastions();
      else if (lv >= 4) o += watchTowers(A);
      if (lv <= 4) o += flags2 + lowGate(nat);
      else o += (lv === 9 ? flagsOut : flags2) + gatehouse(lv >= 8, lv >= 8 ? ROOF_GOLD : ROOF_GREY);
    }
    if (lv >= 7) o += moat();
    o += cracks(dmg) + '</g>';
    return o;
  }

  /* ---------- 전장: 1 성문 앞 · 2 황토 협곡 · 3 횃불 야간전 · 4 눈길(눈 오는 날도) · 5 해상전 ---------- */
  function toonTree(x, y) {
    return '<rect x="' + (x - 3) + '" y="' + (y + 6) + '" width="7" height="16" rx="3" fill="#8A5A2B" stroke="' + O + '" stroke-width="2.4"/>' + ball(x - 7, y + 2, 9, '#4F9A3A', 2.6) + ball(x + 7, y + 2, 9, '#4F9A3A', 2.6) + ball(x, y - 6, 11, '#5DAE44', 2.6);
  }
  function torch(cx, cy) {
    return '<circle cx="' + (cx + 2) + '" cy="' + cy + '" r="44" fill="url(#torch)"/>' +
      '<rect x="' + cx + '" y="' + cy + '" width="5" height="26" rx="2" fill="#7A5230" stroke="' + O + '" stroke-width="2"/>' +
      shp('M' + (cx - 5) + ' ' + cy + ' Q' + (cx + 2) + ' ' + (cy - 22) + ' ' + (cx + 9) + ' ' + cy + 'Z', '#FF8A2A', 2) + '<path d="M' + (cx - 1) + ' ' + (cy - 1) + ' Q' + (cx + 2) + ' ' + (cy - 11) + ' ' + (cx + 5) + ' ' + (cy - 1) + 'Z" fill="#FFD24A"/>';
  }
  function snowPine(x, y) {
    return '<rect x="' + (x - 3) + '" y="' + (y + 8) + '" width="7" height="14" rx="3" fill="#8A5A2B" stroke="' + O + '" stroke-width="2.4"/>' +
      shp('M' + (x - 18) + ' ' + (y + 10) + ' L' + x + ' ' + (y - 8) + ' L' + (x + 18) + ' ' + (y + 10) + 'Z', '#2F6B4A', 2.6) +
      shp('M' + (x - 14) + ' ' + (y - 2) + ' L' + x + ' ' + (y - 20) + ' L' + (x + 14) + ' ' + (y - 2) + 'Z', '#3A7A55', 2.6) +
      shp('M' + (x - 8) + ' ' + (y - 12) + ' L' + x + ' ' + (y - 22) + ' L' + (x + 8) + ' ' + (y - 12) + ' q-4 3 -8 0 q-4 3 -8 0Z', '#FFFFFF', 2) +
      '<path d="M' + (x - 14) + ' ' + (y + 8) + ' q4 -4 8 0 q4 -4 8 0 q4 -4 8 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
  }
  /* v1.29.0: the three new fields. 넓은 들: bright grass and flowers; 숲길: two rows of round trees close to the road;
     늪지: dark water pools, reeds and lily pads, with muddy puddles on the road itself */
  function bushTree(x, y, r, c1, c2) {
    return '<rect x="' + (x - 3) + '" y="' + (y + r * .5) + '" width="7" height="' + (r * .8).toFixed(1) + '" rx="3" fill="#7A4E26" stroke="' + O + '" stroke-width="2.2"/>' +
      ball(x, y, r, c1, 2.6) + '<circle cx="' + (x + r * .35).toFixed(1) + '" cy="' + (y + r * .3).toFixed(1) + '" r="' + (r * .45).toFixed(1) + '" fill="' + c2 + '" opacity=".55"/>';
  }
  function fieldDecor(field, W, H) {
    var r = lcg(field.length * 331 + H), o = '', k, x, y;
    if (field === 'plain') {
      for (k = 0; k < 40; k++) { x = r() < .5 ? 6 + r() * 62 : 322 + r() * 62; y = r() * H; var fc = ['#FFFFFF', '#FFD54A', '#FF8FA8', '#B9A4FF'][k % 4];
        o += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3" fill="' + fc + '" stroke="' + O + '" stroke-width="1.2"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="1.1" fill="#E89B2E"/>'; }
      for (k = 0; k < H; k += 46) o += tuft(20 + r() * 40, k + 20, '#6FB040') + tuft(340 + r() * 30, k + 8, '#6FB040');
    } else if (field === 'forest') {
      for (k = 0; k < 7; k++) { y = 20 + k * 64 + r() * 14;
        o += bushTree(24 + r() * 10, y, 22, '#3E7E3A', '#2B5E2A') + bushTree(56 + r() * 6, y + 30, 16, '#4F9446', '#2F6A2C');
        o += bushTree(364 - r() * 10, y + 12, 22, '#3E7E3A', '#2B5E2A') + bushTree(334 - r() * 6, y + 40, 16, '#4F9446', '#2F6A2C'); }
      for (k = 0; k < 14; k++) o += '<ellipse cx="' + (ROAD_L + 10 + r() * (ROAD_R - ROAD_L - 20)).toFixed(1) + '" cy="' + (r() * H).toFixed(1) + '" rx="6" ry="3" fill="#6B9A3C" opacity=".55"/>';
    } else if (field === 'marsh') {
      for (k = 0; k < 6; k++) { y = 30 + k * 76 + r() * 20;
        o += '<ellipse cx="' + (28 + r() * 16).toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="24" ry="13" fill="#3F6B6A" stroke="' + O + '" stroke-width="2.4"/>' +
             '<ellipse cx="' + (362 - r() * 16).toFixed(1) + '" cy="' + (y + 34).toFixed(1) + '" rx="22" ry="12" fill="#3F6B6A" stroke="' + O + '" stroke-width="2.4"/>' +
             '<ellipse cx="' + (24 + r() * 10).toFixed(1) + '" cy="' + (y - 3).toFixed(1) + '" rx="6" ry="3" fill="#6FBF6A" stroke="' + O + '" stroke-width="1.4"/>';
        for (var q = 0; q < 3; q++) { x = (q % 2 ? 350 : 52) + r() * 12; var yy = y + 16 + q * 8;
          o += '<path d="M' + x.toFixed(1) + ' ' + yy.toFixed(1) + ' v-18 M' + (x + 4).toFixed(1) + ' ' + yy.toFixed(1) + ' v-24 M' + (x + 8).toFixed(1) + ' ' + yy.toFixed(1) + ' v-15" stroke="#5C7A2C" stroke-width="2.4" stroke-linecap="round"/>' +
               '<rect x="' + (x + 2.6).toFixed(1) + '" y="' + (yy - 30).toFixed(1) + '" width="3" height="9" rx="1.5" fill="#7A4E26"/>'; } }
      for (k = 0; k < 9; k++) o += '<ellipse cx="' + (ROAD_L + 20 + r() * (ROAD_R - ROAD_L - 40)).toFixed(1) + '" cy="' + (20 + r() * (H - 40)).toFixed(1) + '" rx="' + (12 + r() * 10).toFixed(1) + '" ry="5" fill="#6A6A44" opacity=".45"/>';
    }
    return o;
  }
  /* 다섯 줄(x 107~283)이 모두 길 위에 오도록 길과 절벽을 넓게 */
  var ROAD_L = 76, ROAD_R = 314;
  function edgeL(y) { return 52 + 12 * Math.sin(y / 53) + 7 * Math.sin(y / 23); }
  function edgeR(y) { return 338 + 11 * Math.sin(y / 47 + 1) + 7 * Math.sin(y / 29); }
  function band(f, off, H) { var a = [], b = [], y; for (y = -10; y <= H + 10; y += 10) a.push(((f(y) + off[0])).toFixed(1) + ' ' + y); for (y = H + 10; y >= -10; y -= 10) b.push(((f(y) + off[1])).toFixed(1) + ' ' + y); return 'M' + a.join(' L') + ' L' + b.join(' L') + 'Z'; }
  /* 해상전: 사슬로 묶은 배(연환선) 갑판이 길이 되고, 양옆은 물결과 전함 */
  function warship(x, y, flip) {
    var d = flip ? -1 : 1, o = '';
    o += shp('M' + x + ' ' + (y - 40) + ' Q' + (x + 16 * d) + ' ' + (y - 30) + ' ' + (x + 16 * d) + ' ' + y + ' Q' + (x + 16 * d) + ' ' + (y + 30) + ' ' + x + ' ' + (y + 40) + ' Q' + (x - 16 * d) + ' ' + (y + 30) + ' ' + (x - 16 * d) + ' ' + y + ' Q' + (x - 16 * d) + ' ' + (y - 30) + ' ' + x + ' ' + (y - 40) + 'Z', '#8A5A2B', 2.6);
    o += '<path d="M' + x + ' ' + (y - 30) + ' V' + (y + 30) + '" stroke="#6B421E" stroke-width="2"/>';
    o += shp('M' + (x - 13) + ' ' + (y - 10) + ' L' + (x + 13) + ' ' + (y - 10) + ' L' + (x + 11) + ' ' + (y + 10) + ' L' + (x - 11) + ' ' + (y + 10) + 'Z', '#F1E2BE', 2.2);
    o += '<path d="M' + (x - 12) + ' ' + (y - 3) + ' H' + (x + 12) + ' M' + (x - 11) + ' ' + (y + 4) + ' H' + (x + 11) + '" stroke="#C9B07E" stroke-width="1.6"/>';
    return o;
  }
  function seaGround(W, H) {
    var o = '<rect width="' + W + '" height="' + H + '" fill="#3C86B8"/>', k, y;
    for (k = 0; k < H; k += 28) {
      var wx = (k * 37) % 50;
      o += '<path d="M' + (4 + wx) + ' ' + (k + 10) + ' q6 -5 12 0 q6 -5 12 0" fill="none" stroke="#7FC0E6" stroke-width="2.4" stroke-linecap="round"/>';
      o += '<path d="M' + (W - 46 - wx) + ' ' + (k + 22) + ' q6 -5 12 0 q6 -5 12 0" fill="none" stroke="#7FC0E6" stroke-width="2.4" stroke-linecap="round"/>';
    }
    for (k = 0; k < 4; k++) o += warship(30, 120 + k * 96, false) + warship(360, 168 + k * 96, true);
    /* the chained decks: one board road, a gap and a chain every 64 */
    for (y = -8; y < H + 8; y += 64) {
      o += shp('M' + (ROAD_L + 4) + ' ' + (y + 4) + ' H' + (ROAD_R - 4) + ' Q' + (ROAD_R + 6) + ' ' + (y + 30) + ' ' + (ROAD_R - 4) + ' ' + (y + 56) + ' H' + (ROAD_L + 4) + ' Q' + (ROAD_L - 6) + ' ' + (y + 30) + ' ' + (ROAD_L + 4) + ' ' + (y + 4) + 'Z', '#C9955A', 3);
      for (k = 12; k < 56; k += 11) o += '<path d="M' + (ROAD_L + 6) + ' ' + (y + k) + ' H' + (ROAD_R - 6) + '" stroke="#A8743E" stroke-width="1.8"/>';
      o += '<path d="M150 ' + (y + 56) + ' v10 M240 ' + (y + 56) + ' v10" stroke="#4A4A52" stroke-width="4" stroke-dasharray="3 2"/>';
    }
    return o;
  }
  /* v1.25.0 전장 바닥을 덜 밋밋하게: 바퀴 자국, 길가 그늘, 자갈, 풀숲, 들꽃, 갈라진 땅(코드 그림, 정해진 자리) */
  function lcg(seed) { var x = seed | 0; return function () { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; }
  function pebbles(r, n, x0, x1, H, col) {
    var o = '', k;
    for (k = 0; k < n; k++) {
      var x = x0 + r() * (x1 - x0), y = r() * H, s = 1.6 + r() * 2.2;
      o += '<ellipse cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="' + s.toFixed(1) + '" ry="' + (s * .7).toFixed(1) + '" fill="' + col + '" opacity=".55"/>';
    }
    return o;
  }
  function tuft(x, y, c) { return '<path d="M' + (x - 6) + ' ' + y + ' q2 -9 4 -1 q1 -11 3 0 q2 -9 4 1 q2 -7 3 1" fill="none" stroke="' + c + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function roadDetail(field, W, H) {
    var r = lcg(field.length * 977 + H), o = '', k;
    var dark = field === 'snow' ? '#9FB6C8' : field === 'night' ? '#2C3757' : '#B8935A';
    /* soft shade along both road edges, so the road reads as slightly sunken */
    o += '<rect x="' + ROAD_L + '" y="-4" width="12" height="' + (H + 8) + '" fill="#000" opacity=".08"/>';
    o += '<rect x="' + (ROAD_R - 12) + '" y="-4" width="12" height="' + (H + 8) + '" fill="#000" opacity=".08"/>';
    /* two worn wheel ruts */
    if (field !== 'snow') [150, 240].forEach(function (x) { o += '<path d="M' + x + ' -4 V' + (H + 4) + '" stroke="' + dark + '" stroke-width="5" opacity=".35" stroke-dasharray="40 14 70 10"/>'; });
    o += pebbles(r, Math.round(H / 18), ROAD_L + 10, ROAD_R - 10, H, dark);
    if (field === 'gate') {
      for (k = 0; k < H; k += 34) { o += tuft(ROAD_L - 2 + (r() * 6), k + 14 + r() * 10, '#4E8F38') + tuft(ROAD_R + 4 + (r() * 6), k + 4 + r() * 10, '#4E8F38'); }
      for (k = 0; k < 22; k++) { var fx = r() < .5 ? 4 + r() * 60 : 330 + r() * 56, fy = r() * H; o += '<circle cx="' + fx.toFixed(1) + '" cy="' + fy.toFixed(1) + '" r="2.2" fill="' + (k % 3 ? '#FFF3B0' : '#F7A8B8') + '" stroke="#5E8F3A" stroke-width=".8"/>'; }
      for (k = 0; k < 4; k++) o += ball(10 + r() * 40, 60 + k * 120 + r() * 30, 4.5, '#B9B2A2', 2) + ball(344 + r() * 36, 100 + k * 120 + r() * 30, 4, '#B9B2A2', 2);
    }
    if (field === 'night') for (k = 0; k < H; k += 40) o += tuft(ROAD_L + 2, k + 18, '#4A5B86') + tuft(ROAD_R + 4, k + 4, '#4A5B86');
    return o;
  }
  function canyonDetail(W, H) {
    var r = lcg(4471 + H), o = '', k;
    o += pebbles(r, Math.round(H / 14), 100, 290, H, '#93582C');
    for (k = 0; k < 7; k++) { var cx = 110 + r() * 170, cy = 30 + r() * (H - 60); o += '<path d="M' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' l6 4 l-3 6 l7 3 M' + (cx + 6).toFixed(1) + ' ' + (cy + 4).toFixed(1) + ' l7 -3" fill="none" stroke="#9C5F30" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>'; }
    for (k = 0; k < 5; k++) { var bx = r() < .5 ? 8 + r() * 30 : 352 + r() * 30, by = 40 + r() * (H - 80); o += ball(bx, by, 5 + r() * 3, '#C98B52', 2.2) + ball(bx + 7, by + 3, 3.5, '#B97A43', 2); }
    return o;
  }
  /* v1.36.0 나라마다 다른 전장 분위기 (대표님 12-31 "위촉오 다 각각 분위기가 조금씩 다르게 역사에 맞춰서").
     촉: 촉 땅의 대숲과 산 안개, 초록·흙빛. 위: 북쪽의 찬 하늘과 푸른 군기, 청회색. 오: 장강의 노을과 갈대, 붉은 저녁빛.
     The props stand at the far edges (x 0~16, 374~390), outside the road and the old trees; the tint is one soft
     gradient laid over the whole field. Nothing here moves. */
  function bamboo(x, y, h) {
    var o = '<path d="M' + x + ' ' + y + ' V' + (y - h) + '" stroke="' + O + '" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M' + x + ' ' + y + ' V' + (y - h) + '" stroke="#6FA848" stroke-width="3.4" stroke-linecap="round"/>', k;
    for (k = 12; k < h; k += 14) o += '<path d="M' + (x - 3) + ' ' + (y - k) + ' H' + (x + 3) + '" stroke="#3E6E2A" stroke-width="1.8"/>';
    for (k = 18; k < h; k += 26) { var d = (k / 26) % 2 ? 1 : -1;
      o += '<path d="M' + x + ' ' + (y - k) + ' q' + (9 * d) + ' -3 ' + (15 * d) + ' 2 q' + (-7 * d) + ' 2 ' + (-15 * d) + ' -2Z" fill="#7FBF55" stroke="' + O + '" stroke-width="1.4"/>'; }
    return o;
  }
  function banner(x, y, flip) {
    var d = flip ? -1 : 1;
    return '<path d="M' + x + ' ' + (y + 30) + ' V' + (y - 18) + '" stroke="' + O + '" stroke-width="4.4" stroke-linecap="round"/><path d="M' + x + ' ' + (y + 30) + ' V' + (y - 18) + '" stroke="#8A6A3A" stroke-width="2.2"/>' +
      shp('M' + x + ' ' + (y - 16) + ' h' + (13 * d) + ' l' + (-3 * d) + ' 9 l' + (3 * d) + ' 9 h' + (-13 * d) + 'Z', '#2D4A7A', 2) +
      '<path d="M' + (x + 2 * d) + ' ' + (y - 14) + ' h' + (8 * d) + '" stroke="#F0C040" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="' + (x + 5 * d) + '" cy="' + (y - 7) + '" r="2.4" fill="#F0C040"/>';
  }
  function reeds(x, y) {
    return '<path d="M' + x + ' ' + y + ' q-2 -14 -6 -22 M' + (x + 3) + ' ' + y + ' q0 -16 1 -26 M' + (x + 6) + ' ' + y + ' q3 -12 8 -19" fill="none" stroke="#7A6A2C" stroke-width="2.2" stroke-linecap="round"/>' +
      '<rect x="' + (x + 2.6) + '" y="' + (y - 34) + '" width="3" height="10" rx="1.5" fill="#8A4E26"/><rect x="' + (x - 6.4) + '" y="' + (y - 28) + '" width="2.6" height="8" rx="1.3" fill="#8A4E26"/>';
  }
  var REALM = {
    shu: { wash: '#B8D890', washO: .12, top: '#E9F2C8', topO: .36, bot: '#6E9A3A', botO: .14 },
    wei: { wash: '#7E96BC', washO: .20, top: '#B8CBE4', topO: .40, bot: '#3A4E6E', botO: .20 },
    wu:  { wash: '#FF9A5C', washO: .16, top: '#FFB27A', topO: .44, bot: '#C9563A', botO: .18 }
  };
  function realmMood(realm, W, H) {
    var R = REALM[realm]; if (!R) return '';
    var o = '<linearGradient id="realm-' + realm + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + R.top + '" stop-opacity="' + R.topO + '"/>' +
      '<stop offset=".45" stop-color="' + R.top + '" stop-opacity="0"/><stop offset=".7" stop-color="' + R.bot + '" stop-opacity="0"/><stop offset="1" stop-color="' + R.bot + '" stop-opacity="' + R.botO + '"/></linearGradient>', k;
    if (realm === 'shu') for (k = 0; k < H + 40; k += 58) o += bamboo(7, k + 40, 44 + (k % 3) * 8) + bamboo(383, k + 70, 40 + (k % 4) * 6);
    if (realm === 'wei') for (k = 0; k < H; k += 108) o += banner(8, k + 60, false) + banner(382, k + 114, true);
    if (realm === 'wu') for (k = 0; k < H + 30; k += 64) o += reeds(4, k + 44) + reeds(376, k + 76);
    return o + '<rect width="' + W + '" height="' + H + '" fill="' + R.wash + '" opacity="' + R.washO + '"/><rect width="' + W + '" height="' + H + '" fill="url(#realm-' + realm + ')"/>';
  }
  function ground(field, W, H, realm) {
    var o = '', k, y, pl;
    var P = { gate: ['#8CCB5E', '#E3C48A'], canyon: ['#B97A43', '#C98B52'], night: ['#2A3558', '#3E4A70'], snow: ['#E8F1F7', '#CBDCE8'],
      plain: ['#A8DA6C', '#E8D49A'], forest: ['#4E8C43', '#C7A46A'], marsh: ['#6F8A4C', '#8C8058'] }[field] || ['#8CCB5E', '#E3C48A'];
    o += '<rect width="' + W + '" height="' + H + '" fill="' + P[0] + '"/>';
    if (field === 'sea') {
      o += seaGround(W, H);
    } else if (field === 'canyon') {
      o += '<path d="' + band(edgeL, [26, 50], H) + '" fill="#000" opacity=".16"/>';
      for (k = 0; k < H; k += 38) o += '<path d="M' + (120 + (k * 29) % 150) + ' ' + (k + 12) + ' q8 -3 16 0" fill="none" stroke="#A3683A" stroke-width="2.4" stroke-linecap="round"/>';
      o += shp(band(edgeL, [0, 22], H), '#8E4A22', 3);
      for (k = 6; k < H; k += 15) o += '<path d="M' + edgeL(k).toFixed(1) + ' ' + k + ' L' + (edgeL(k) + 22).toFixed(1) + ' ' + (k + 7) + '" stroke="#6E3418" stroke-width="2.4"/>';
      o += shp(band(edgeR, [-22, 0], H), '#C77A3A', 3);
      for (k = 0; k < H; k += 15) o += '<path d="M' + (edgeR(k) - 22).toFixed(1) + ' ' + (k + 7) + ' L' + edgeR(k).toFixed(1) + ' ' + k + '" stroke="#A35E2C" stroke-width="2.4"/>';
      pl = []; for (y = -10; y <= H + 10; y += 10) pl.push(edgeL(y).toFixed(1) + ' ' + y);
      o += shp('M-10 -10 L' + pl.join(' L') + ' L-10 ' + (H + 10) + 'Z', '#E8B064', 3);
      pl = []; for (y = -10; y <= H + 10; y += 10) pl.push(edgeR(y).toFixed(1) + ' ' + y);
      o += shp('M' + (W + 10) + ' -10 L' + pl.join(' L') + ' L' + (W + 10) + ' ' + (H + 10) + 'Z', '#E8B064', 3);
      pl = []; for (y = -10; y <= H + 10; y += 10) pl.push((edgeL(y) - 4).toFixed(1) + ' ' + y);
      o += '<path d="M' + pl.join(' L') + '" fill="none" stroke="#F8D898" stroke-width="4"/>';
      pl = []; for (y = -10; y <= H + 10; y += 10) pl.push((edgeR(y) + 4).toFixed(1) + ' ' + y);
      o += '<path d="M' + pl.join(' L') + '" fill="none" stroke="#F8D898" stroke-width="4"/>';
      for (k = 0; k < 6; k++) { var sy = 60 + k * 74; o += ball(16 + (k * 11) % 18, sy + 30, 6, '#7FA845', 2.2) + ball(372 + (k * 7) % 10, sy + 10, 6, '#7FA845', 2.2); }
      o += canyonDetail(W, H);
    } else {
      o += '<rect x="' + ROAD_L + '" y="-4" width="' + (ROAD_R - ROAD_L) + '" height="' + (H + 8) + '" fill="' + P[1] + '" stroke="' + O + '" stroke-width="3"/>';
      o += roadDetail(field, W, H);
      o += fieldDecor(field, W, H);   // v1.29.0 넓은 들 · 숲길 · 늪지
      if (field === 'snow') {
        o += '<path d="M130 -4 V' + (H + 4) + ' M260 -4 V' + (H + 4) + '" stroke="#AFC5D6" stroke-width="6"/>';
        for (k = 0; k < H; k += 30) o += '<ellipse cx="' + (192 + (k % 60 ? 6 : -6)) + '" cy="' + (k + 10) + '" rx="3.5" ry="5" fill="#AFC5D6"/>';
        for (k = 0; k < 5; k++) o += snowPine(30, 140 + k * 72) + snowPine(360, 170 + k * 72);
        for (k = 0; k < 18; k++) o += '<circle cx="' + ((k * 83) % 390) + '" cy="' + ((k * 47) % H) + '" r="1.8" fill="#fff"/>';
      } else {
        /* v1.28.0: road stones are flat pebbles with a soft shadow and a light top, no ink ring (it read as holes in the road) */
        for (k = 0; k < H; k += 46) {
          var sx = 100 + (k * 37) % 190, sy = k + 20, sr = 4 + (k % 3);
          o += '<ellipse cx="' + (sx + 1) + '" cy="' + (sy + 1.6) + '" rx="' + sr + '" ry="' + (sr * .55).toFixed(1) + '" fill="#000" opacity=".12"/>' +
            '<ellipse cx="' + sx + '" cy="' + sy + '" rx="' + sr + '" ry="' + (sr * .6).toFixed(1) + '" fill="' + lt(P[1], 1.08) + '"/>' +
            '<ellipse cx="' + (sx - 1) + '" cy="' + (sy - .8) + '" rx="' + (sr * .55).toFixed(1) + '" ry="' + (sr * .28).toFixed(1) + '" fill="#FFFFFF" opacity=".35"/>';
        }
        if (field === 'gate') {
          for (k = 0; k < 5; k++) o += toonTree(32, 150 + k * 70) + toonTree(358, 150 + k * 70);
          for (k = 0; k < 8; k++) o += '<path d="M' + (48 + (k % 2) * 286) + ' ' + (120 + k * 55) + ' l4 -8 4 8 4 -8 4 8" fill="none" stroke="#3F7A2E" stroke-width="2.4" stroke-linecap="round"/>';
        }
        if (field === 'night') {
          o += ball(352, 132, 14, '#F4E9C8');
          for (k = 0; k < 4; k++) o += torch(50, 140 + k * 80) + torch(334, 140 + k * 80);
          for (k = 0; k < 16; k++) o += '<circle cx="' + ((k * 83) % 390) + '" cy="' + ((k * 47) % 110 + 120) + '" r="1.6" fill="#E6ECF2" opacity=".7"/>';
        }
      }
    }
    o += realmMood(realm, W, H);
    o += '<rect width="' + W + '" height="' + H + '" filter="url(#clay)" opacity=".7"/>';
    return o;
  }

  function defs() {
    return '<defs>' +
      '<filter id="clay" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .15  0 0 0 0 .1  .9 0 0 0 -.38"/></filter>' +
      '<radialGradient id="torch"><stop offset="0" stop-color="#FFD24A" stop-opacity=".85"/><stop offset=".5" stop-color="#FF8A2A" stop-opacity=".35"/><stop offset="1" stop-color="#FF8A2A" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="aura"><stop offset="0" stop-color="#FFE38A" stop-opacity=".75"/><stop offset=".6" stop-color="#F0C040" stop-opacity=".25"/><stop offset="1" stop-color="#F0C040" stop-opacity="0"/></radialGradient>' +
      '</defs>';
  }

  /* ---------- SVG → 이미지 (한 번 만들어 두고 다시 씀) ---------- */
  /* 한 사람의 그림 칸: x -6~70, y -36~90 (발은 y 82~84 부근) */
  var UNIT_BOX = { x: -6, y: -36, w: 76, h: 126, feet: 84 };
  function svgDoc(vb, w, h, body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + w + '" height="' + h + '">' + defs() + body + '</svg>';
  }
  function tierOf(id) {   // the grade from units.js when it is loaded (the page loads it first)
    var Us = typeof SamgukUnits !== 'undefined' ? SamgukUnits : root.SamgukUnits;
    return Us && Us.BY_ID && Us.BY_ID[id] ? Us.BY_ID[id].tier : '';
  }
  function unitSvg(id, nat, look) {
    var B = UNIT_BOX;
    return svgDoc(B.x + ' ' + B.y + ' ' + B.w + ' ' + B.h, B.w * 4, B.h * 4, toonUnit(defOf(id, nat), nat, look || 1, id, tierOf(id)));
  }
  function castleSvg(lv, nat, dmg) { return svgDoc('0 0 390 106', 390 * 3, 106 * 3, castle(lv, nat, dmg || 0)); }
  function groundSvg(field, W, H, realm) { return svgDoc('0 0 ' + W + ' ' + H, W * 2, H * 2, ground(field, W, H, realm)); }

  var imgs = {}, waiting = 0, listeners = [];
  function done() { waiting--; if (waiting <= 0) { waiting = 0; var l = listeners.slice(); for (var i = 0; i < l.length; i++) l[i](); } }
  /* returns an Image that may still be loading; ready() says whether it can be drawn */
  function image(key, make) {
    var im = imgs[key];
    if (im) return im;
    if (typeof Image === 'undefined') return null;
    im = new Image();
    im.decoding = 'async';
    waiting++;
    im.onload = done;
    im.onerror = function () { im.failed = true; done(); };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(make());
    imgs[key] = im;
    return im;
  }
  function ready(im) { return !!(im && im.complete && im.naturalWidth && !im.failed); }

  function nz(n) { return NAT[n] ? n : 'shu'; }
  var T = {
    VERSION: '1.38.0',
    UNIT_BOX: UNIT_BOX,
    HEROES: HEROES,
    EVO: EVO,
    unitSvg: unitSvg, castleSvg: castleSvg, groundSvg: groundSvg,
    unit: function (id, nat, look) { look = look || 1; nat = nz(nat); return image('u|' + id + '|' + nat + '|' + look, function () { return unitSvg(id, nat, look); }); },
    castle: function (lv, nat, dmg) { nat = nz(nat); return image('c|' + lv + '|' + nat + '|' + dmg, function () { return castleSvg(lv, nat, dmg); }); },
    ground: function (field, W, H, realm) { return image('g|' + field + '|' + W + '|' + H + '|' + (realm || ''), function () { return groundSvg(field, W, H, realm); }); },
    ready: ready,
    /* called each time everything asked for so far has loaded */
    onLoad: function (fn) { listeners.push(fn); },
    pending: function () { return waiting; }
  };
  root.SamgukToon = T;
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof window !== 'undefined' ? window : this);
