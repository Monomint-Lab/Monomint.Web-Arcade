/* 도장 쾅! — 카드 규칙 (화면 없음, node로도 검사 가능) */
(function (root) {
  'use strict';
  var COLORS = ['#f4a64c', '#8fb6ff', '#f58fb4', '#9be08a'];
  var TRAITS = {
    animal: ['cat', 'dog', 'rabbit', 'bear'],
    color: [0, 1, 2, 3],
    ears: ['up', 'fold', 'round'],
    hat: ['none', 'cap', 'crown', 'ribbon'],
    whisker: [1, 2, 3],
    mark: ['none', 'star', 'heart', 'dot']
  };
  var KEYS = Object.keys(TRAITS);

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }

  function card(rnd) {
    var c = {};
    KEYS.forEach(function (k) { c[k] = pick(TRAITS[k], rnd); });
    return c;
  }

  /* 위조는 항상 정확히 한 가지만 다르다. */
  function round(rnd) {
    rnd = rnd || Math.random;
    var ref = card(rnd), ticket = {}, diff = null;
    KEYS.forEach(function (k) { ticket[k] = ref[k]; });
    if (rnd() < 0.5) {
      diff = pick(KEYS, rnd);
      ticket[diff] = pick(TRAITS[diff].filter(function (v) { return v !== ref[diff]; }), rnd);
    }
    return { ref: ref, ticket: ticket, diff: diff };
  }

  function svg(c) {
    var fill = COLORS[c.color], line = '#241a14';
    var ears;
    /* 귀 모양(ears)은 동물과 별개의 속성이라 어느 동물이든 셋 중 하나를 단다. */
    if (c.ears === 'up') ears = '<path d="M22 52L20 14l28 20zM98 52l2-38-28 20z"/>';
    else if (c.ears === 'fold') ears = '<path d="M34 34Q6 30 10 72q14 2 22-18zM86 34q28-4 24 38-14 2-22-18z"/>';
    else ears = '<circle cx="28" cy="34" r="16"/><circle cx="92" cy="34" r="16"/>';

    var nose = {
      cat: '<path d="M55 76h10l-5 6z" fill="#c4405f"/><path d="M50 88q5 5 10-2 5 7 10 2" fill="none"/>',
      dog: '<ellipse cx="60" cy="86" rx="18" ry="14" fill="#fff6e8"/><ellipse cx="60" cy="79" rx="8" ry="6" fill="' + line + '"/><path d="M55 91q5 4 10 0" fill="none"/>',
      rabbit: '<path d="M56 77h8l-4 5z" fill="#c4405f"/><path d="M54 85h12v12H54zM60 85v12" fill="#fff"/>',
      bear: '<circle cx="60" cy="84" r="17" fill="#fff6e8"/><circle cx="60" cy="78" r="6" fill="' + line + '"/><path d="M60 84v7" fill="none"/>'
    }[c.animal];

    var whisk = '', i, y;
    for (i = 0; i < c.whisker; i++) {
      y = c.whisker === 1 ? 82 : 72 + i * (20 / (c.whisker - 1));
      whisk += '<path d="M34 ' + y + 'L6 ' + (y - 4) + 'M86 ' + y + 'l28-4" fill="none"/>';
    }

    var hat = {
      none: '',
      cap: '<path d="M38 34q2-24 22-24t22 24z" fill="#e5484d"/><path d="M78 34h22" stroke-width="6"/>',
      crown: '<path d="M38 34V10l12 12 10-16 10 16 12-12v24z" fill="#ffd84a"/>',
      ribbon: '<path d="M60 26L34 12v28zM60 26l26-14v28z" fill="#b25cff"/><circle cx="60" cy="26" r="7" fill="#b25cff"/>'
    }[c.hat];

    var mark = {
      none: '',
      star: '<path d="M60 41l3.500 7 8 1-6 5.500 1.500 8-7-4-7 4 1.500-8-6-5.500 8-1z" fill="#fff"/>',
      heart: '<path d="M60 60c-16-10-10-22 0-13 10-9 16 3 0 13z" fill="#fff"/>',
      dot: '<circle cx="60" cy="50" r="7" fill="#fff"/>'
    }[c.mark];

    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<g stroke="' + line + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">' +
      '<g fill="' + fill + '">' + ears + '<ellipse cx="60" cy="70" rx="42" ry="40"/></g>' +
      '<circle cx="43" cy="66" r="5" fill="' + line + '"/><circle cx="77" cy="66" r="5" fill="' + line + '"/>' +
      nose + whisk + mark + hat + '</g></svg>';
  }

  var api = { KEYS: KEYS, TRAITS: TRAITS, round: round, svg: svg };
  if (typeof module !== 'undefined') module.exports = api;
  root.Stamp = api;
})(this);
