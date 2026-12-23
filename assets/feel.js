/* 주력 3종 공용 손맛: 눌림 · 탭 링 · 짧은 진동/틱 · 캐릭터 대기 호흡. 색은 각 게임 것을 그대로 쓴다. */
(function () {
  'use strict';
  var path = location.pathname;
  /* [무음 저장 키, '무음'을 뜻하는 값] — 각 게임의 소리 버튼을 그대로 따른다 */
  var MUTE = path.indexOf('01-orbit') > -1 ? ['orbitmerge.muted', '1']
    : path.indexOf('19-queen') > -1 ? ['mm.kit.19-queenraged.snd', '0']
    : ['mm.kit.20-pushover.snd', '0'];
  function muted() { try { return localStorage.getItem(MUTE[0]) === MUTE[1]; } catch (e) { return false; } }
  /* 누를 때마다 읽어, 게임 도중 설정을 바꿔도 바로 따른다 */
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function buzz(p) {
    if (muted() || calm() || !navigator.vibrate) { return; }
    try { navigator.vibrate(p); } catch (e) { /* 미지원·차단 기기는 무시 */ }
  }
  var ac = null;
  function tick() {
    if (muted()) { return; }
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') { ac.resume(); }
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = 'triangle'; o.frequency.setValueAtTime(360, t);
      g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.07);
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }
  window.MMFeel = { buzz: buzz };

  var css = document.createElement('style');
  css.textContent =
    'button{-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    'button:not(:disabled):not(.mmg-cell):active{scale:.95;filter:brightness(.95)}' +
    '.mm-ring{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border:2px solid currentColor;border-radius:50%;pointer-events:none;z-index:999;animation:mm-ring .32s ease-out forwards}' +
    '@keyframes mm-ring{from{scale:.4;opacity:.55}to{scale:1.25;opacity:0}}' +
    '#duo>*{animation:mm-breathe 3.2s ease-in-out infinite}#duo>*:last-child{animation-delay:-1.6s}' +
    '@keyframes mm-breathe{50%{translate:0 -3px}}' +
    '@media (prefers-reduced-motion:reduce){.mm-ring{display:none}#duo>*{animation:none}}';
  document.head.appendChild(css);

  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('button');
    if (!b || b.disabled) { return; }
    var r = document.createElement('span');
    r.className = 'mm-ring'; r.setAttribute('aria-hidden', 'true');
    r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    r.style.color = getComputedStyle(b).color;
    document.body.appendChild(r);
    setTimeout(function () { r.remove(); }, 340);
  }, { passive: true });

  /* 소리·진동이 따로 없던 도구 버튼만 틱을 더한다(판 조작음과 겹치지 않게) */
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#undoBtn,#clearBtn')) { tick(); buzz(8); }
  }, true);
})();
