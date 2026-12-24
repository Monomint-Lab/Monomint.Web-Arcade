/* 도장 쾅! — 서류·도장·인주 자국 그림 (인라인 SVG 문자열, 이미지 파일 없음) */
(function (root) {
  'use strict';
  var INK = '#2a1a10';
  var ACCENT = {
    passport: ['#1d2f66', '#7c1f33', '#1c5a3a', '#5a2a7c'],
    cat: ['#e8761d', '#14807c', '#cf3f74', '#5b4bc4'],
    parcel: ['#c8312a', '#1f5fc0', '#1f7a3d', '#2c2c34'],
    gold: ['#b51f34', '#1d4fb8', '#137a4c', '#6b2aa8']
  };
  var NAMES = {
    ko: { passport: '여권', cat: '냥이 검표증', parcel: '택배 송장', gold: '황금 티켓' },
    en: { passport: 'PASSPORT', cat: 'CAT TICKET', parcel: 'PARCEL', gold: 'GOLD TICKET' }
  };

  function path(d, fill, more) { return '<path d="' + d + '" fill="' + fill + '"' + (more || '') + '/>'; }
  function circle(x, y, r, fill, more) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (more || '') + '/>'; }
  function rect(x, y, w, h, fill, more) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"' + (more || '') + '/>'; }
  function text(x, y, size, fill, str, more) { return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill + '"' + (more || '') + '>' + str + '</text>'; }
  var LINE = ' stroke="' + INK + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';

  /* 여권 사진: 개·토끼·곰·고양이 (귀 실루엣만으로도 구별) */
  function animal(i) {
    var fur = ['#c98d52', '#f4ece0', '#8a5a36', '#9aa3ad'][i];
    var ears = [
      path('M24 28Q6 30 10 64q14 4 22-20zM66 28q18 2 14 36-14 4-22-20z', '#8a5530', LINE),
      '<ellipse cx="32" cy="18" rx="8" ry="22" fill="' + fur + '"' + LINE + '/><ellipse cx="58" cy="18" rx="8" ry="22" fill="' + fur + '"' + LINE + '/>',
      circle(22, 30, 13, fur, LINE) + circle(68, 30, 13, fur, LINE),
      path('M18 46L16 8l26 18zM72 46l2-38-26 18z', fur, LINE)
    ][i];
    return ears + circle(45, 52, 28, fur, LINE) + circle(35, 47, 4, INK) + circle(55, 47, 4, INK) +
      '<ellipse cx="45" cy="63" rx="12" ry="9" fill="#fff6e8"/>' + circle(45, 59, 4, INK) + path('M39 66q6 5 12 0', 'none', LINE);
  }
  /* 냥이 얼굴: 보통·선글라스·꿀잠·왕리본 */
  function cat(i, accent) {
    var eyes = i === 1
      ? path('M21 43h21v7q-10 9-21 0zM48 43h21v7q-11 9-21 0z', INK) + path('M19 44h52', 'none', LINE)
      : i === 2
        ? path('M27 48q7 7 14 0M49 48q7 7 14 0', 'none', ' stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"') + text(0, 22, 12, INK, 'Zz', ' font-weight="900"')
        : circle(34, 48, 5, INK) + circle(56, 48, 5, INK);
    var bow = i === 3 ? path('M45 25L17 8v32zM45 25l28-17v32z', '#e0242f', LINE) + circle(45, 25, 7, '#e0242f', LINE) : '';
    return path('M17 48L16 12l24 16zM73 48l1-36-24 16z', '#f2b266', LINE) + circle(45, 53, 29, '#f2b266', LINE) +
      path('M45 25v10M35 27l3 9M55 27l-3 9', 'none', ' stroke="#b9702a" stroke-width="4" stroke-linecap="round"') + eyes +
      path('M41 59h8l-4 5z', '#c4405f') + path('M37 68q4 5 8 0 4 5 8 0', 'none', LINE) +
      path('M22 60L4 56M22 66L5 69M68 60l18-4M68 66l17 3', 'none', LINE) + bow + circle(45, 84, 4, accent);
  }
  /* 택배 내용물: 유리잔(파손주의)·우산(물기주의)·선물·화분 */
  function item(i, accent) {
    var body = [
      path('M28 16h34l-4 24q-2 14-13 14T32 40zM45 54v24M30 80h30', '#dff2ff', LINE) + path('M46 16l-6 14 10 6-5 14', 'none', LINE),
      path('M10 46Q16 14 45 14t35 32q-9-7-18 0-8-7-17 0-9-7-17 0-9-7-18 0z', '#6fa8ff', LINE) + path('M45 44v30q0 9-9 7', 'none', ' stroke="' + INK + '" stroke-width="4" stroke-linecap="round"'),
      rect(16, 40, 58, 40, '#ffd86b', LINE) + rect(12, 30, 66, 14, '#ffd86b', LINE) + rect(39, 30, 12, 50, accent) + path('M45 30Q22 4 24 24zM45 30q23-26 21-6z', accent, LINE),
      path('M26 54h38l-6 28H32z', '#c2663a', LINE) + path('M45 54Q16 52 16 24q27 0 29 30 2-42 31-42 2 34-31 42z', '#3f9b52', LINE)
    ][i];
    return body;
  }
  /* 황금 티켓 문장: 별·왕관·하트·네잎 */
  function crest(i, accent) {
    return circle(45, 48, 36, '#fff4c2', LINE) + [
      path('M45 20l8 18 20 2-15 13 5 20-18-11-18 11 5-20-15-13 20-2z', accent, LINE),
      path('M22 66V30l13 14 10-24 10 24 13-14v36z', accent, LINE),
      path('M45 74C6 50 24 14 45 34c21-20 39 16 0 40z', accent, LINE),
      circle(34, 37, 13, accent, LINE) + circle(56, 37, 13, accent, LINE) + circle(34, 59, 13, accent, LINE) + circle(56, 59, 13, accent, LINE) + circle(45, 48, 6, '#fff4c2')
    ][i];
  }

  /* 오른쪽 위 마크 — 뒤집히면 한눈에 보이게 위아래가 뚜렷한 모양 */
  function emblem(type, up) {
    var shape = type === 'parcel'
      ? path('M-9 -2l4-8 4 8h-2v8h-4v-8zM1 -2l4-8 4 8H7v8H3v-8z', INK) + rect(-10, 8, 20, 3, INK)
      : type === 'cat'
        ? path('M-10 7V-12L-3 0h6l7-12V7q-10 8-20 0z', INK)
        : path('M-11 8V-9l6 7 5-10 5 10 6-7V8z', INK);
    return '<g transform="translate(178 16) rotate(' + (up ? 0 : 180) + ')">' + circle(0, 0, 14, '#fff', ' stroke="' + INK + '" stroke-width="1.5"') + shape + '</g>';
  }
  function watermark(type) {
    var shape = {
      passport: '<g fill="none" stroke="#3d5a9e" stroke-width="3">' + circle(0, 0, 34, 'none') + '<ellipse rx="15" ry="34"/><path d="M-33 -10h66M-33 12h66"/></g>',
      cat: '<g fill="#a8642a">' + circle(0, 12, 18, '#a8642a') + circle(-24, -10, 9, '#a8642a') + circle(-8, -24, 9, '#a8642a') + circle(12, -24, 9, '#a8642a') + circle(27, -9, 9, '#a8642a') + '</g>',
      parcel: path('M0 -34L32 -17v34L0 34-32 17v-34zM-32 -17L0 0l32-17M0 0v34', 'none', ' stroke="#8a5a2a" stroke-width="4"'),
      gold: path('M0 -36l10 24 26 2-20 18 7 27-23-15-23 15 7-27-20-18 26-2z', '#a86a00')
    }[type];
    return '<g class="wm" transform="translate(140 82)" opacity="' + (type === 'gold' ? '.55' : '.45') + '">' + shape + '</g>';
  }
  /* 직인: 온전한 원 / 두 동강 */
  function seal(whole) {
    var red = '#c2241a', face = circle(0, 0, 17, 'none') + circle(0, 0, 11, 'none') + path('M0 -7l2 5h5l-4 3 2 6-5-4-5 4 2-6-4-3h5z', red, ' stroke="none"');
    var g = ' fill="none" stroke="' + red + '" stroke-width="3"';
    /* DATE 숫자(아랫선 y=106)를 가리지 않게 그 아래에 작게 찍는다 */
    var at = '<g transform="translate(176 123) scale(.72)"';
    if (whole) return at + g + '>' + face + '</g>';
    return at + g + '>' +
      '<g transform="translate(-6 -2) rotate(-16)"><path d="M0 -17A17 17 0 0 0 0 17L5 8-4 1 4-7z"/></g>' +
      '<g transform="translate(6 3) rotate(14)"><path d="M0 -17A17 17 0 0 1 0 17L5 8-4 1 4-7z"/></g></g>';
  }
  function barcode() {
    var out = '', x = 92, w = [3, 1, 2, 1, 4, 1, 1, 3, 2, 1, 3, 1, 2], i;
    for (i = 0; i < w.length; i++) { out += rect(x, 113, w[i], 17, INK); x += w[i] + 2; }
    return out;
  }

  function doc(c, lang) {
    var t = c.type, a = ACCENT[t][c.color], name = NAMES[lang === 'en' ? 'en' : 'ko'][t], back, pic;
    if (t === 'passport') {
      back = rect(0, 0, 200, 140, a, ' rx="9"') + rect(6, 31, 188, 103, '#f4ecd6', ' rx="4"') +
        rect(10, 36, 80, 92, '#dbe4f2', ' stroke="#c9a23c" stroke-width="3"') +
        '<g transform="rotate(-14 120 56)" opacity=".45" fill="none" stroke="#2f7d68" stroke-width="2">' + rect(96, 45, 52, 22, 'none', ' rx="5"') + text(101, 61, 13, '#2f7d68', '✈ ICN', ' stroke="none"') + '</g>';
      pic = animal(c.pic);
    } else if (t === 'cat') {
      back = rect(0, 0, 200, 140, '#f7e7c2', ' rx="9"') + rect(0, 0, 200, 31, a, ' rx="9"') + rect(0, 22, 200, 9, a) +
        path('M90 34v102', 'none', ' stroke="#8a6d45" stroke-width="2" stroke-dasharray="4 5"') + circle(90, 31, 6, '#2a1d14') + circle(90, 140, 7, '#2a1d14');
      pic = cat(c.pic, a);
    } else if (t === 'parcel') {
      back = rect(0, 0, 200, 140, '#c4935c', ' rx="6"') + rect(0, 0, 200, 31, a) + path('M0 31h200', 'none', ' stroke="#fff" stroke-width="2" stroke-dasharray="9 6"') +
        rect(7, 37, 186, 97, '#fffdf4', ' rx="3"') + barcode();
      pic = item(c.pic, a);
    } else {
      back = rect(0, 0, 200, 140, '#f2c64a', ' rx="9"') + path('M0 92L200 30v26L0 118z', '#ffe89a') + rect(0, 0, 200, 31, a, ' rx="9"') + rect(0, 22, 200, 9, a) +
        rect(4, 35, 192, 101, 'none', ' rx="6" stroke="#8a5a00" stroke-width="2.5"');
      pic = crest(c.pic, a);
    }
    return '<svg class="doc-' + t + '" viewBox="0 0 200 140" aria-hidden="true" focusable="false">' + back +
      (c.water ? watermark(t) : '') +
      text(10, 22, 17, t === 'passport' ? '#f3d374' : '#fff', name, ' font-weight="900"') +
      '<g transform="translate(' + (t === 'passport' ? '14 40) scale(.8 .92)' : '2 36)') + '">' + pic + '</g>' +
      text(97, 50, 10, '#6b5133', 'NO.') + text(96, 70, 23, INK, c.code, ' class="mono" font-weight="900"') +
      text(97, 85, 10, '#6b5133', 'DATE') + text(96, 106, 23, INK, c.date, ' class="mono" font-weight="900"') +
      emblem(t, c.mark === 'up') + seal(c.seal === 'ok') +
      (t === 'gold' ? '<path class="foil" d="M-60 0h26l-40 140h-26z" fill="#fff" opacity=".6"/>' : '') +
      '</svg>';
  }

  /* 손잡이·나무 몸통·고무면이 보이는 도장 */
  function stamp(ok, pad) {
    var rub = ok ? '#2c9a55' : '#d63a26';
    var sign = ok ? circle(60, 76, 11, 'none', ' stroke="#fff6e4" stroke-width="6"')
      : path('M50 66l20 20M70 66L50 86', 'none', ' stroke="#fff6e4" stroke-width="7" stroke-linecap="round"');
    /* 단추에는 도장 아래 인주 패드(양철 통 + 젖은 펠트)를 함께 그린다 */
    var tin = pad ? rect(8, 103, 104, 21, '#9c9486', ' rx="7" stroke="#3b210d" stroke-width="2.5"') +
      '<ellipse cx="60" cy="108" rx="47" ry="7" fill="' + rub + '" stroke="#f1e6c8" stroke-width="2"/>' +
      path('M28 107q14-5 32-3', 'none', ' stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".5"') : '';
    return '<svg viewBox="0 0 120 ' + (pad ? 126 : 112) + '" aria-hidden="true" focusable="false">' + tin +
      (pad ? '<g transform="translate(0 -3)">' : '<g>') +
      '<ellipse cx="60" cy="25" rx="24" ry="22" fill="#b4773c" stroke="#3b210d" stroke-width="2.5"/>' +
      '<ellipse cx="52" cy="17" rx="8" ry="6" fill="#e2ab6c"/>' +
      path('M48 44q4 10-4 20h32q-8-10-4-20z', '#8a5428', ' stroke="#3b210d" stroke-width="2.5"') +
      rect(22, 58, 76, 36, '#6f401c', ' rx="9" stroke="#3b210d" stroke-width="2.5"') +
      rect(27, 62, 66, 29, rub, ' rx="6"') + sign +
      rect(20, 94, 80, 8, '#c9a15a', ' rx="2"') + rect(24, 102, 72, 8, rub, ' rx="2"') +
      '</g></svg>';
  }

  /* 종이에 남는 번진 인주 자국 */
  function mark(ok, word) {
    var dots = [[8, 30, 3], [91, 24, 4], [84, 88, 5], [15, 81, 2.5], [96, 58, 2], [40, 4, 2], [3, 55, 1.5], [63, 97, 3]]
      .map(function (d) { return circle(d[0], d[1], d[2], 'currentColor'); }).join('');
    var sign = ok ? circle(50, 40, 17, 'none', ' stroke="currentColor" stroke-width="9"')
      : path('M34 24l32 32M66 24L34 56', 'none', ' stroke="currentColor" stroke-width="10" stroke-linecap="round"');
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      circle(50, 50, 43, 'currentColor', ' opacity=".14"') +
      circle(50, 50, 43, 'none', ' stroke="currentColor" stroke-width="5" stroke-dasharray="58 3 31 2 84 5 49 3"') +
      circle(50, 50, 36, 'none', ' stroke="currentColor" stroke-width="1.5" stroke-dasharray="21 4 9 2"') +
      sign + text(50, 76, 17, 'currentColor', word, ' text-anchor="middle" font-weight="900"') + dots + '</svg>';
  }

  var api = { ACCENT: ACCENT, NAMES: NAMES, doc: doc, stamp: stamp, mark: mark };
  if (typeof module !== 'undefined') module.exports = api;
  root.StampArt = api;
})(this);
