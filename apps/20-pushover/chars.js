/* MonoMint · NO.20 썸 밀당 — 캐릭터(썸녀·썸남·눈치 없는 친구)와 결과 카드, 인라인 SVG 아이콘. 이미지 파일 없이 SVG·canvas.
   v1.16.0: 헤어핀·별 머리핀·안경·주근깨·블러시·반짝이를 더해 표정을 한 단계 더 귀엽게.
   v1.17.0: 눈동자를 <g class="po-eye">로 묶어 가만히 있어도 눈을 깜빡이게(CSS po-blink). */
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
  /* 인라인 SVG 아이콘 한 벌 — 글자 기호·이모지 대신 쓴다(24×24 · 선 2.4 · 둥근 끝) */
  var ICONS = {
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.4a2.8 2.8 0 0 1 5.4.9c0 1.8-2.4 2.1-2.5 3.9"/><circle cx="12" cy="17.2" r="1.1" fill="currentColor" stroke="none"/>',
    skip: '<path d="M6 6.5l6 5.5-6 5.5z"/><path d="M13 6.5l6 5.5-6 5.5z"/><path d="M20.5 6.5v11"/>',
    restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.2 4.5v4h4"/>',
    push: '<path d="M3.5 12h15"/><path d="M12.5 6.5L18.5 12l-6 5.5"/>',
    shove: '<path d="M2.5 12h4"/><path d="M4.5 7.5L9 12l-4.5 4.5"/><path d="M10.5 7.5L15 12l-4.5 4.5"/><path d="M16.5 7.5L21 12l-4.5 4.5"/>',
    pull: '<path d="M20.5 12h-15"/><path d="M11.5 6.5L5.5 12l6 5.5"/><path d="M3.5 6v12"/>',
    swap: '<path d="M4 8h14"/><path d="M14 4l4 4-4 4"/><path d="M20 16H6"/><path d="M10 12l-4 4 4 4"/>',
    guard: '<path d="M12 3l7.5 2.8v5.4c0 4.6-3.1 7.8-7.5 9.4-4.4-1.6-7.5-4.8-7.5-9.4V5.8z"/><path d="M8.6 12l2.3 2.3 4.4-4.6"/>',
    turn: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20.4 4.2v4.8h-4.8"/>',
    pick: '<circle cx="12" cy="8" r="3.2"/><path d="M5.5 19.5c.8-3.4 3.3-5.2 6.5-5.2s5.7 1.8 6.5 5.2"/>',
    undo: '<path d="M9.5 5.5L4.5 10.5l5 5"/><path d="M5 10.5h9.5a5 5 0 0 1 0 10H11"/>',
    wait: '<path d="M7 4h10M7 20h10"/><path d="M8 4v3.5c0 2 2 3.2 4 4.5-2 1.3-4 2.5-4 4.5V20M16 4v3.5c0 2-2 3.2-4 4.5 2 1.3 4 2.5 4 4.5V20"/>',
    hint: '<path d="M9.5 17.5h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/><path d="M12 6.6v4.4"/>',
    reroll: '<path d="M4 7h3.5c4 0 5 10 9 10H20"/><path d="M4 17h3.5c1.6 0 2.6-1.5 3.5-3.4"/><path d="M12.9 9.6C13.8 8 14.9 7 16.5 7H20"/><path d="M17 4l3 3-3 3"/><path d="M17 14l3 3-3 3"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M7.9 12.3l2.9 2.9 5.4-5.8"/>',
    warn: '<path d="M12 3.8l9.2 16H2.8z"/><path d="M12 9.8v4.8"/><circle cx="12" cy="17.1" r="1.1" fill="currentColor" stroke="none"/>',
    next: '<path d="M4 12h15"/><path d="M13.5 6.5L19 12l-5.5 5.5"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.6"/><path d="M4 8l8 5.5L20 8"/>',
    book: '<path d="M5 4.5h13.5v15H6.5A1.5 1.5 0 0 1 5 18z"/><path d="M5 18a1.5 1.5 0 0 1 1.5-1.5h12"/><path d="M8.5 8h6.5M8.5 11.5h4.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.6"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M12 17c-2.2-1.6-2.9-3-1.7-3.9.8-.6 1.4-.1 1.7.5.3-.6.9-1.1 1.7-.5 1.2.9.5 2.3-1.7 3.9z" fill="currentColor" stroke="none"/>',
    flame: '<path d="M12 3.2c1.6 2.6 4.6 4.5 4.6 8.6a4.6 4.6 0 0 1-9.2 0c0-1.8.8-3.1 1.8-4.2.2 1.2.7 1.8 1.4 2.2 0-2.3.5-4.6 1.4-6.6z"/>',
    heart: '<path d="M12 20s-7-4.4-7-9.5A4.1 4.1 0 0 1 12 7.6 4.1 4.1 0 0 1 19 10.5C19 15.6 12 20 12 20z"/>',
    lock: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.6a2.8 2.8 0 0 1 5.4.9c0 1.8-2.4 2.1-2.5 3.9"/><circle cx="12" cy="17.2" r="1.1" fill="currentColor" stroke="none"/>',
    crown: '<path d="M3 18L2 7l6 4 4-7 4 7 6-4-1 11z"/><path d="M4 21h16"/>',
    rewind: '<path d="M11 6l-7 6 7 6z"/><path d="M20 6l-7 6 7 6z"/>',
    turtle: '<path d="M3 16.5a7.5 6.5 0 0 1 15 0z"/><path d="M5.5 16.5v3M15 16.5v3M8.5 10.5v6M12.5 10.5v6"/><circle cx="20" cy="16" r="2.3"/><path d="M19.6 18.2v1.6"/>',
    bandaid: '<g transform="rotate(-45 12 12)"><rect x="2.5" y="9" width="19" height="6" rx="3"/><path d="M8.5 9v6M15.5 9v6"/><circle cx="11" cy="12" r=".7" fill="currentColor"/><circle cx="13" cy="12" r=".7" fill="currentColor"/></g>',
    fish: '<path d="M3 12c3.5-4.5 8-5.5 12-3 1.5-1.3 3-2.4 5-3.2-.4 2.2-1.2 4.2-2.4 6.2 1.2 2 2 4 2.4 6.2-2-.8-3.5-1.9-5-3.2-4 2.5-8.5 1.5-12-3z"/><circle cx="8" cy="11" r="1.1" fill="currentColor" stroke="none"/>',
    shy: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M5 19L19 5"/>',
    hourglass: '<path d="M7 4h10M7 20h10"/><path d="M8 4v3.5c0 2 2 3.2 4 4.5-2 1.3-4 2.5-4 4.5V20M16 4v3.5c0 2-2 3.2-4 4.5 2 1.3 4 2.5 4 4.5V20"/>'
  };
  function icon(name, cls) {
    var d = ICONS[name];
    if (!d) { return ''; }
    return '<svg class="po-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + d + '</svg>';
  }

  function svg(who, wink, mood) {
    var c = LOOK[who], n = 'pc' + (++seq), foe = who === 'bug';
    function grad(id, a, b) { return '<radialGradient id="' + n + id + '" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></radialGradient>'; }
    function f(id) { return 'fill="url(#' + n + id + ')"'; }
    var b = '<ellipse cx="50" cy="95" rx="26" ry="4" fill="#5a1836" opacity=".2"/>';
    if (who === 'her') { b += '<circle cx="17" cy="56" r="14" ' + f('h') + '/><circle cx="83" cy="56" r="14" ' + f('h') + '/>'; }
    b += '<path d="M32 94q0-24 18-24t18 24q-18 5-36 0z" ' + f('c') + '/><circle cx="31" cy="83" r="6" ' + f('s') + '/><circle cx="69" cy="83" r="6" ' + f('s') + '/>';
    if (who === 'her') { b += '<path d="M50 86c-4.4-3.2-5.4-6-3-7.6 1.4-.9 2.4.3 3 1.1.6-.8 1.6-2 3-1.1 2.4 1.6 1.4 4.4-3 7.6z" fill="#fff" opacity=".95"/>'; }
    b += '<ellipse cx="50" cy="44" rx="35" ry="32" ' + f('s') + '/><path d="' + TOP[who] + '" ' + f('h') + '/>';
    b += '<path d="M30 17q14-7 30-2" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".55"/>';
    if (who === 'her') { b += '<path d="M70 14l13-9 1 17zM70 14L58 6l1 15z" fill="#ff4d79"/><circle cx="70" cy="14" r="4.5" fill="#ff7ea0"/>';
      /* v1.16.0: 옆머리 하트 머리핀 + 반짝이 머리결 */
      b += '<path d="M26 27c-2.6-1.9-3-3.5-1.6-4.6.8-.5 1.4.1 1.6.7.2-.6.8-1.2 1.6-.7 1.4 1.1 1 2.7-1.6 4.6z" fill="#ff4d79" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>';
      b += '<path d="M22 56q-5 5-2 11M78 56q5 5 2 11" fill="none" stroke="' + c[0] + '" stroke-width="4" stroke-linecap="round"/>';
    }
    if (who === 'him') { b += '<path d="M63 12q9-6 17 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".4"/>';
      /* v1.16.0: 삐쭉 올라간 머리 한 가닥 + 별 머리핀 */
      b += '<path d="M46 10q-2-9 6-8q3 2 1 6" fill="' + c[0] + '" stroke="' + shade(c[0], -0.3) + '" stroke-width="1.4" stroke-linejoin="round"/>';
      b += '<path d="M28 24l1.3 2.8 2.9 1.3-2.9 1.3-1.3 2.8-1.3-2.8-2.9-1.3 2.9-1.3z" fill="#ffd76a" stroke="#b07a10" stroke-width="1" stroke-linejoin="round"/>';
    }
    if (foe) {
      /* v1.16.0: 눈치 없는 친구 — 동그란 안경테와 삐죽 머리 */
      b += '<path d="M45 9q3-8 10-4" fill="none" stroke="' + shade(c[0], -0.25) + '" stroke-width="3" stroke-linecap="round"/>';
    }
    if (mood === 'heart') {
      [35, 65].forEach(function (x) {
        b += '<path d="M' + x + ' 60c-9-7-11-13-6-17 3-2.4 6-.6 6 2 0-2.6 3-4.4 6-2 5 4 3 10-6 17z" fill="#e0396b"/>';
      });
      b += '<path d="M22 26l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z" fill="#ffd76a" stroke="#b07a10" stroke-width="1" stroke-linejoin="round"/>';
      b += '<path d="M79 20l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2z" fill="#ffd76a" stroke="#b07a10" stroke-width=".9" stroke-linejoin="round"/>';
      /* v1.16.0: 심쿵 반짝이 — 작은 하트와 점을 더 띄운다 */
      b += '<path d="M14 40c-3.4-2.4-4.2-4.6-2.3-5.9 1.1-.7 1.9.2 2.3.9.4-.7 1.2-1.6 2.3-.9 1.9 1.3 1.1 3.5-2.3 5.9z" fill="#ff8fb6" opacity=".9"/>';
      b += '<path d="M86 36c-2.8-2-3.5-3.8-1.9-4.9.9-.6 1.6.2 1.9.8.3-.6 1-1.4 1.9-.8 1.6 1.1.9 2.9-1.9 4.9z" fill="#ff8fb6" opacity=".8"/>';
      b += '<circle cx="12" cy="30" r="1.6" fill="#ffd76a"/><circle cx="90" cy="26" r="1.3" fill="#ffd76a"/><circle cx="88" cy="52" r="1.6" fill="#fff"/>';
    } else if (mood === 'dizzy') {
      [35, 65].forEach(function (x) {
        b += '<path d="M' + (x - 6) + ' 46l12 12M' + (x + 6) + ' 46l-12 12" stroke="#2c1710" stroke-width="3.6" stroke-linecap="round"/>';
      });
      b += '<path d="M20 24l1.5 3.2 3.2 1.5-3.2 1.5-1.5 3.2-1.5-3.2-3.2-1.5 3.2-1.5z" fill="#ffd76a" stroke="#5a1836" stroke-width="1" stroke-linejoin="round"/>';
      b += '<path d="M79 22l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2z" fill="#ffd76a" stroke="#5a1836" stroke-width=".9" stroke-linejoin="round"/>';
    } else if (mood === 'scared') {
      [35, 65].forEach(function (x) {
        b += '<ellipse cx="' + x + '" cy="52" rx="8.5" ry="10" fill="#fff"/><circle cx="' + x + '" cy="50" r="3" fill="#2c1710"/>';
      });
      b += '<path d="M28 38q7-5 14-1M72 38q-7-5-14-1" fill="none" stroke="#2c1710" stroke-width="3" stroke-linecap="round"/>';
      b += '<path d="M80 34c2.2 3.2 3.2 5.2 3.2 6.8a3.2 3.2 0 0 1-6.4 0c0-1.6 1-3.6 3.2-6.8z" fill="#8fd0ff" stroke="#2f6c9e" stroke-width="1.2"/>';
      b += '<path d="M18 28c1.5 2.2 2.2 3.6 2.2 4.7a2.2 2.2 0 0 1-4.4 0c0-1.1.7-2.5 2.2-4.7z" fill="#8fd0ff" stroke="#2f6c9e" stroke-width="1" opacity=".85"/>';
    } else {
      if (!foe) {
        b += '<path d="M27 40.5q7-3.6 14-1M73 40.5q-7-3.6-14-1" fill="none" stroke="#2c1710" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>';
      }
      if (wink) { b += '<path d="M27 52q8-8 15 0" fill="none" stroke="#2c1710" stroke-width="3.6" stroke-linecap="round"/>'; }
      (wink ? [65] : [35, 65]).forEach(function (x) {
        b += '<g class="po-eye"><ellipse cx="' + x + '" cy="52" rx="8" ry="9.5" fill="#2c1710"/><ellipse cx="' + x + '" cy="55.5" rx="5.5" ry="4.5" fill="' + c[2] + '"/>' +
          '<circle cx="' + (x - 2.5) + '" cy="48" r="3.4" fill="#fff"/><circle cx="' + (x + 3) + '" cy="55" r="1.7" fill="#fff"/>';
        if (who === 'her') { b += '<path d="M' + (x < 50 ? x - 8 : x + 8) + ' 47l' + (x < 50 ? -4 : 4) + '-2.6" stroke="#2c1710" stroke-width="2.4" stroke-linecap="round"/>'; }
        b += '</g>';
      });
    }
    if (foe) { b += '<path d="M26 40l16 3M74 40l-16 3" stroke="#2c1710" stroke-width="3" stroke-linecap="round"/>'; }
    if (foe && !mood) {
      /* v1.16.0: 동그란 안경 (눈치 없는 친구 표정) */
      b += '<g fill="none" stroke="#3b2160" stroke-width="2.2" opacity=".9"><circle cx="35" cy="52" r="11"/><circle cx="65" cy="52" r="11"/><path d="M46 52h8M24 48l-5-2M76 48l5-2"/></g><circle cx="31" cy="48" r="1.8" fill="#fff" opacity=".8"/><circle cx="61" cy="48" r="1.8" fill="#fff" opacity=".8"/>';
    }
    b += '<ellipse cx="23" cy="63" rx="6.5" ry="4" fill="#ff7f97" opacity=".65"/><ellipse cx="77" cy="63" rx="6.5" ry="4" fill="#ff7f97" opacity=".65"/>';
    /* v1.16.0: 볼터치 빗금 + 주근깨 두 점 */
    b += '<g stroke="#d64f6f" stroke-width="1.1" stroke-linecap="round" opacity=".55"><path d="M19.5 61.6l2 2.6M22.5 61.2l2 2.6M25.5 61.6l2 2.2M73.5 61.6l2 2.6M76.5 61.2l2 2.6M79.5 61.6l2 2.2"/></g>';
    if (!foe) { b += '<circle cx="20" cy="58.2" r=".9" fill="#c98570"/><circle cx="80" cy="58.2" r=".9" fill="#c98570"/>'; }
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

  root.PushChars = { svg: svg, card: card, icon: icon, ICONS: ICONS };
})(typeof window !== 'undefined' ? window : this);
