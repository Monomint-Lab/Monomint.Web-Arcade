/* MonoMint · NO.20 썸 밀당 — 캐릭터(썸녀·썸남·눈치 없는 친구)와 결과 카드. 이미지 파일 없이 SVG·canvas. */
(function (root) {
  'use strict';
  var LOOK = { her: ['#8a4b2f', '#ff7fa8', '#9a5634'], him: ['#3b2a24', '#5aa7ff', '#35679c'], bug: ['#6b45c9', '#9b7bf0', '#8a5bd6'] };
  var TOP = {
    her: 'M14 47Q10 10 50 9t36 38Q74 36 68 24q-8 16-38 17q-8 0-16 6z',
    him: 'M15 44Q10 8 52 8q36 2 33 36l-9-12-6 8-7-13q-10 14-32 13z',
    bug: 'M15 45Q10 9 50 9t35 36l-10-9-8 6-9-10-9 10-9-9-8 9-7-6z'
  };
  var seq = 0;
  function shade(hex, f) {
    var t = f > 0 ? 255 : 0, a = Math.abs(f);
    return '#' + [1, 3, 5].map(function (i) {
      var v = parseInt(hex.substr(i, 2), 16);
      return ('0' + Math.round(v + (t - v) * a).toString(16)).slice(-2);
    }).join('');
  }
  function svg(who, wink, mood) {
    var c = LOOK[who], n = 'pc' + (++seq), foe = who === 'bug';
    function grad(id, a, b) { return '<radialGradient id="' + n + id + '" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></radialGradient>'; }
    function f(id) { return 'fill="url(#' + n + id + ')"'; }
    var b = '<ellipse cx="50" cy="95" rx="26" ry="4" fill="#5a1836" opacity=".2"/>';
    if (who === 'her') { b += '<circle cx="17" cy="56" r="14" ' + f('h') + '/><circle cx="83" cy="56" r="14" ' + f('h') + '/>'; }
    b += '<path d="M32 94q0-24 18-24t18 24q-18 5-36 0z" ' + f('c') + '/><circle cx="31" cy="83" r="6" ' + f('s') + '/><circle cx="69" cy="83" r="6" ' + f('s') + '/>';
    b += '<ellipse cx="50" cy="44" rx="35" ry="32" ' + f('s') + '/><path d="' + TOP[who] + '" ' + f('h') + '/>';
    b += '<path d="M30 17q14-7 30-2" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".55"/>';
    if (who === 'her') { b += '<path d="M70 14l13-9 1 17zM70 14L58 6l1 15z" fill="#ff4d79"/><circle cx="70" cy="14" r="4.5" fill="#ff7ea0"/>'; }
    if (mood === 'heart') {
      [35, 65].forEach(function (x) {
        b += '<path d="M' + x + ' 60c-9-7-11-13-6-17 3-2.4 6-.6 6 2 0-2.6 3-4.4 6-2 5 4 3 10-6 17z" fill="#e0396b"/>';
      });
    } else if (mood === 'dizzy') {
      [35, 65].forEach(function (x) {
        b += '<path d="M' + (x - 6) + ' 46l12 12M' + (x + 6) + ' 46l-12 12" stroke="#2c1710" stroke-width="3.6" stroke-linecap="round"/>';
      });
    } else if (mood === 'scared') {
      [35, 65].forEach(function (x) {
        b += '<ellipse cx="' + x + '" cy="52" rx="8.5" ry="10" fill="#fff"/><circle cx="' + x + '" cy="50" r="3" fill="#2c1710"/>';
      });
      b += '<path d="M28 38q7-5 14-1M72 38q-7-5-14-1" fill="none" stroke="#2c1710" stroke-width="3" stroke-linecap="round"/>';
    } else {
      if (wink) { b += '<path d="M27 52q8-8 15 0" fill="none" stroke="#2c1710" stroke-width="3.6" stroke-linecap="round"/>'; }
      (wink ? [65] : [35, 65]).forEach(function (x) {
        b += '<ellipse cx="' + x + '" cy="52" rx="8" ry="9.5" fill="#2c1710"/><ellipse cx="' + x + '" cy="55.5" rx="5.5" ry="4.5" fill="' + c[2] + '"/>' +
          '<circle cx="' + (x - 2.5) + '" cy="48" r="3.4" fill="#fff"/><circle cx="' + (x + 3) + '" cy="55" r="1.7" fill="#fff"/>';
      });
    }
    if (foe) { b += '<path d="M26 40l16 3M74 40l-16 3" stroke="#2c1710" stroke-width="3" stroke-linecap="round"/>'; }
    b += '<ellipse cx="23" cy="63" rx="6.5" ry="4" fill="#ff7f97" opacity=".65"/><ellipse cx="77" cy="63" rx="6.5" ry="4" fill="#ff7f97" opacity=".65"/>';
    if (mood === 'dizzy') { b += '<path d="M42 70q4-4 8 0t8 0" fill="none" stroke="#8a2038" stroke-width="3" stroke-linecap="round"/>'; }
    else if (mood === 'scared') { b += '<ellipse cx="50" cy="69" rx="5" ry="6.5" fill="#8a2038"/>'; }
    else if (mood === 'heart') { b += '<path d="M42 64q8 11 16 0z" fill="#c8405a" stroke="#8a2038" stroke-width="1.2" stroke-linejoin="round"/>'; }
    else {
      b += foe ? '<path d="M43 69q7-6 14 0" fill="none" stroke="#8a2038" stroke-width="3" stroke-linecap="round"/>'
        : '<path d="M44 65q6 9 12 0z" fill="#c8405a" stroke="#8a2038" stroke-width="1.2" stroke-linejoin="round"/>';
    }
    return '<svg class="po-face" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><defs>' +
      grad('s', '#ffe6d2', '#f6bd9a') + grad('h', shade(c[0], 0.35), shade(c[0], -0.2)) + grad('c', shade(c[1], 0.35), shade(c[1], -0.15)) +
      '</defs>' + b + '</svg>';
  }

  /* 결과 카드에 쓸 그림은 미리 읽어 둔다 (canvas는 그리는 순간에 준비돼 있어야 함) */
  var pics = ['her', 'him'].map(function (who) {
    var img = new root.Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(who).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" '));
    return img;
  });

  function card(canvas, head, big, lines, url) {
    var W = 1200, H = 630, font = '"Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
    canvas.width = W; canvas.height = H;
    var x = canvas.getContext('2d');
    if (!x) { return; }
    var bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#ffdbe9'); bg.addColorStop(1, '#fff6ec');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    pics.forEach(function (img, i) { if (img.complete && img.naturalWidth) { x.drawImage(img, i ? 850 : 50, 180, 300, 300); } });
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    function line(text, px, y, color, weight) { x.font = weight + ' ' + px + 'px ' + font; x.fillStyle = color; x.fillText(text, W / 2, y, weight === 500 ? 1100 : 520); }
    line(head, 40, 110, '#5a1836', 800);
    line(big, 160, 340, '#c92a5c', 900);
    lines.slice(0, 3).forEach(function (t, i) { line(t, 32, 420 + i * 50, '#5a1836', 700); });
    line('MonoMint · ' + String(url).replace(/^https?:\/\//, '').replace(/\?.*$/, ''), 22, 596, '#8a4a63', 500);
  }

  root.PushChars = { svg: svg, card: card };
})(typeof window !== 'undefined' ? window : this);
