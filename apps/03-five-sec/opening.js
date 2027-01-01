/* MonoMint · NO.03 5초 감각 챌린지 — opening.js v1.4.0 크로노그래프 무한 루프 오프닝
   첫 진입 때 한 번 뜨는 다크 민트 크로노그래프 오프닝(무한 루프 모션은 opening.css, 추가 비용 0원).
   - 「시작하기」: 오프닝을 걷고 바로 일반 모드 한 판으로. 이 클릭 안에서 크로노그래프 앰비언스와
     플레이 BGM(audio.js)을 켠다(사용자 동작 안에서만, 음소거면 audio.js가 아무것도 만들지 않는다).
   - 「건너뛰기」/Esc: 이번만 건너뛴다(다음에 다시 보임). 「다시 안 보기」를 체크하면 새 저장 키
     fivesec.opening = '0'으로 남겨 다시 안 띄운다. 기존 저장 키(fivesec.best·stats·daily·streak·a11y·muted)는
     건드리지 않고 새 키 하나만 더한다. Tab은 오프닝 안에서만 돈다.
   - 다 걷힌 뒤 document에 'fivesec:opening-closed'(detail: {reason, never}) 이벤트를 보낸다.
     game.js가 reason === 'start'면 그때 한 판을 시작한다.
   - 도전장 링크(?challenge=)와 ?mode=daily(자동 시작)에서는 오프닝을 띄우지 않는다. */
(function (root) {
  'use strict';

  var KEY = 'fivesec.opening';
  var HIDE_MS = 340;

  var el = null, dustBox = null, tickBox = null, startBtn = null, skipBtn = null, neverBox = null;
  var open = false, closing = false, built = false, bound = false, hideT = 0;

  function calm() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function read() { try { return root.localStorage.getItem(KEY); } catch (e) { return null; } }
  function write(v) { try { root.localStorage.setItem(KEY, v); } catch (e) { /* 저장 못 해도 이번 방문은 적용 */ } }
  function param(name) {
    try { return new URLSearchParams(root.location.search).get(name); } catch (e) { return null; }
  }
  function shouldShow() {
    if (read() === '0') { return false; }
    if (param('challenge') !== null) { return false; }   /* 도전장 링크는 바로 도전 화면으로 */
    if (param('mode') === 'daily') { return false; }      /* 일일 모드는 곧바로 카운트다운 */
    return true;
  }
  function isOpen() { return open; }
  function sfx() { return root.FiveSecAudio || null; }

  /* 민트·금빛 입자(떠오르는 점)를 결정적인 위치·속도로 흩뿌린다 — CSS 애니메이션이 무한 루프 */
  function scatter() {
    if (!dustBox || built) { return; }
    built = true;
    var s = '', i, x, y, d, t, dx, sz, kind;
    for (i = 0; i < 26; i++) {
      x = (i * 37 + 11) % 100;
      y = 6 + (i * 53) % 82;
      d = 6.5 + (i % 5) * 1.6;
      t = -((i * 1.9) % 9);
      dx = (i % 2 ? 1 : -1) * (10 + (i * 13) % 30);
      sz = 3.5 + (i % 4);
      kind = (i % 3 === 0) ? 'gold' : 'mint';
      s += '<span class="fs-open-mote fs-open-mote--' + kind + '" style="--x:' + x + '%;--y:' + y + '%;--d:' + d.toFixed(1) + 's;--t:' + t.toFixed(1) + 's;--dx:' + dx + 'px;--s:' + sz + 'px"></span>';
    }
    dustBox.innerHTML = s;
  }

  /* 아날로그 크로노그래프 눈금 60칸 (5칸마다 굵게, 12시 방향은 금빛 5.000 표식) */
  function buildTicks() {
    if (!tickBox || tickBox.childNodes.length) { return; }
    var ns = 'http://www.w3.org/2000/svg', i, a, r1, r2, x1, y1, x2, y2, ln, cls;
    for (i = 0; i < 60; i++) {
      a = (i * 6) * Math.PI / 180;
      if (i === 0) { cls = 'fs-open-tick fs-open-tick--gold'; r1 = 74; r2 = 90; }
      else if (i % 5 === 0) { cls = 'fs-open-tick fs-open-tick--major'; r1 = 76; r2 = 88; }
      else { cls = 'fs-open-tick'; r1 = 82; r2 = 88; }
      x1 = (120 + r1 * Math.sin(a)).toFixed(2);
      y1 = (120 - r1 * Math.cos(a)).toFixed(2);
      x2 = (120 + r2 * Math.sin(a)).toFixed(2);
      y2 = (120 - r2 * Math.cos(a)).toFixed(2);
      ln = root.document.createElementNS(ns, 'line');
      ln.setAttribute('x1', x1); ln.setAttribute('y1', y1);
      ln.setAttribute('x2', x2); ln.setAttribute('y2', y2);
      ln.setAttribute('class', cls);
      tickBox.appendChild(ln);
    }
  }

  function controls() {
    var out = [];
    if (startBtn) { out.push(startBtn); }
    if (neverBox) { out.push(neverBox); }
    if (skipBtn) { out.push(skipBtn); }
    return out;
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close('skip'); return; }
    if (e.key !== 'Tab') { return; }
    var list = controls();
    if (!list.length) { return; }
    var i = list.indexOf(root.document.activeElement);
    e.preventDefault();
    if (e.shiftKey) { list[(i <= 0 ? list.length : i) - 1].focus(); }
    else { list[(i < 0 || i >= list.length - 1) ? 0 : i + 1].focus(); }
  }

  /* 첫 사용자 동작 안에서만 소리를 연다(그 전에는 AudioContext 0회) */
  function wake() {
    if (!open || closing) { return; }
    var a = sfx();
    if (!a) { return; }
    a.unlock();
    a.openingMusic(true);
  }

  function show() {
    if (!el || open) { return; }
    open = true; closing = false;
    root.clearTimeout(hideT);
    el.hidden = false;
    el.classList.remove('is-out');
    root.document.documentElement.classList.add('fs-open-lock');
    if (root.requestAnimationFrame) {
      root.requestAnimationFrame(function () { if (open && !closing) { el.classList.add('is-in'); } });
    } else { el.classList.add('is-in'); }
    try { startBtn.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
  }

  function close(reason) {
    if (!el || !open || closing) { return; }
    closing = true;
    var never = !!(neverBox && neverBox.checked);
    if (never) { write('0'); }
    var a = sfx();
    if (a) {
      if (reason === 'start') { a.unlock(); }   /* 클릭 동작 안에서 오디오를 깨워 둔다 */
      a.openingMusic(false);
    }
    el.classList.remove('is-in');
    el.classList.add('is-out');
    root.document.documentElement.classList.remove('fs-open-lock');
    var finish = function () {
      hideT = 0;
      if (!closing) { return; }
      open = false; closing = false;
      el.hidden = true;
      el.classList.remove('is-out');
      var ev;
      try {
        ev = new root.CustomEvent('fivesec:opening-closed', { detail: { reason: reason, never: never } });
      } catch (e2) {
        ev = root.document.createEvent('CustomEvent');
        ev.initCustomEvent('fivesec:opening-closed', false, false, { reason: reason, never: never });
      }
      try { root.document.dispatchEvent(ev); } catch (e3) { /* 무시 */ }
      if (reason !== 'start' && startBtn) {
        var back = root.document.getElementById('startBtn');
        if (back) { try { back.focus({ preventScroll: true }); } catch (e4) { /* 무시 */ } }
      }
    };
    root.clearTimeout(hideT);
    hideT = root.setTimeout(finish, calm() ? 0 : HIDE_MS);
  }

  function mount() {
    var doc = root.document;
    if (!doc || el) { return; }
    el = doc.getElementById('opening');
    if (!el) { return; }
    dustBox = doc.getElementById('openDust');
    tickBox = doc.getElementById('openTicks');
    startBtn = doc.getElementById('openStart');
    skipBtn = doc.getElementById('openSkip');
    neverBox = doc.getElementById('openNever');
    if (!startBtn || !skipBtn) { return; }
    scatter();
    buildTicks();
    startBtn.addEventListener('click', function () { close('start'); });
    skipBtn.addEventListener('click', function () { close('skip'); });
    el.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', wake, { passive: true });
    if (!bound) {
      bound = true;
      doc.addEventListener('keydown', function (e) {
        if (!open) { return; }
        if (e.key === 'Enter' || e.key === ' ') { wake(); }
      });
    }
    if (shouldShow()) { show(); }
  }

  if (root.document && root.document.addEventListener) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else { mount(); }
  }

  var FO = { KEY: KEY, isOpen: isOpen, shouldShow: shouldShow, show: show, close: close, _mount: mount };
  if (typeof module !== 'undefined' && module.exports) { module.exports = FO; }
  root.FiveSecOpening = FO;
})(typeof window !== 'undefined' ? window : globalThis);
