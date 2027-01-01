/* MonoMint · NO.08 닷지 러시 — opening.js v1.5.0 네온 레인 질주 오프닝
   첫 진입(탭 세션 1회) 때 한 번 뜨는 전체 화면 오프닝. 새 이미지 0장 — CSS·SVG만 씁니다.
   - 별빛이 흐르는 네온 레인 위를 민트 글라이더가 차선 사이로 미끄러지는 무한 루프.
   - 「시작하기」: 오프닝을 걷고 바로 첫 판을 시작한다. 그 클릭 안에서 BGM(audio.js)을 켠다(사용자 동작 안에서만).
   - 「건너뛰기」(Esc): 이번만 건너뛰고 시작 화면으로. 「다시 안 보기」를 체크하면 localStorage monomint.dodgerush.open = '0'으로 남긴다.
   - 같은 세션에서는 다시 뜨지 않는다(sessionStorage monomint.dodgerush.opSess = '1'). 기존 저장 키(monomint.dodgerush.v1)는 건드리지 않는다.
   - 오프닝 동안 html.dr-open-lock으로 스크롤을 잠그고 .app에 inert를 걸며, Tab은 오프닝 안에서만 돈다.
   - 다 걷힌 뒤 document에 'dodgerush:opening-closed'(detail: {reason, never}) 이벤트를 보낸다. game.js가 첫 판을 시작한다. */
(function (root) {
  'use strict';

  var KEY_NEVER = 'monomint.dodgerush.open';   /* '0' = 다시 안 보기 */
  var KEY_SESS = 'monomint.dodgerush.opSess';  /* '1' = 이번 세션에 이미 봤음 */
  var HIDE_MS = 360;
  var STAR_N = 28;      /* 별빛 먼지 28점 (결정적 위치) */
  var LOCK_CLASS = 'dr-open-lock';

  var el = null, starBox = null, startBtn = null, skipBtn = null, neverBox = null, appEl = null;
  var open = false, closing = false, built = false, hideT = 0;

  function calm() {
    try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }
  function readLS() { try { return root.localStorage.getItem(KEY_NEVER); } catch (e) { return null; } }
  function writeLS(v) { try { root.localStorage.setItem(KEY_NEVER, v); } catch (e) { /* 저장 못 해도 이번 방문은 적용 */ } }
  function readSS() { try { return root.sessionStorage.getItem(KEY_SESS); } catch (e) { return null; } }
  function writeSS(v) { try { root.sessionStorage.setItem(KEY_SESS, v); } catch (e) { /* 무시 */ } }

  function shouldShow() {
    if (readLS() === '0') return false;
    if (readSS() === '1') return false;
    return true;
  }
  function isOpen() { return open; }

  /* 별빛 먼지 28점 — 결정적인 위치·속도로 흩뿌린다(CSS 애니메이션이 무한 루프) */
  function buildStars() {
    if (!starBox || built) return;
    var s = '', i, x, y, d, t, dx, sz, dy;
    for (i = 0; i < STAR_N; i++) {
      x = (i * 41 + 7) % 100;
      y = 4 + (i * 59) % 88;
      d = 7 + (i % 5) * 1.8;
      t = -((i * 1.3) % 10);
      dx = (i % 2 ? 1 : -1) * (4 + (i * 7) % 16);
      dy = 60 + (i % 4) * 26;
      sz = 2 + (i % 3);
      s += '<span class="dr-star" style="--x:' + x + '%;--y:' + y + '%;--d:' + d.toFixed(1) + 's;--t:' + t.toFixed(1) + 's;--dx:' + dx + 'px;--dy:' + dy + 'px;--s:' + sz + 'px"></span>';
    }
    starBox.innerHTML = s;
    built = true;
  }

  function controls() {
    var out = [];
    if (startBtn) out.push(startBtn);
    if (neverBox) out.push(neverBox);
    if (skipBtn) out.push(skipBtn);
    return out;
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close('skip'); return; }
    if (e.key !== 'Tab') return;
    var list = controls();
    if (!list.length) return;
    var i = list.indexOf(root.document.activeElement);
    e.preventDefault();
    if (e.shiftKey) list[(i <= 0 ? list.length : i) - 1].focus();
    else list[(i < 0 || i >= list.length - 1) ? 0 : i + 1].focus();
  }

  function show() {
    if (!el || open) return;
    open = true;
    closing = false;
    writeSS('1');
    root.clearTimeout(hideT);
    el.hidden = false;
    el.classList.remove('is-out');
    root.document.documentElement.classList.add(LOCK_CLASS);
    if (appEl) appEl.setAttribute('inert', '');
    if (root.requestAnimationFrame) {
      root.requestAnimationFrame(function () { if (open && !closing) el.classList.add('is-in'); });
    } else {
      el.classList.add('is-in');
    }
    try { startBtn.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
  }

  function close(reason) {
    if (!el || !open || closing) return;
    closing = true;
    var never = !!(neverBox && neverBox.checked);
    if (never) writeLS('0');
    /* 「시작하기」를 누른 그 동작 안에서 BGM을 켠다(음소거면 audio.js가 아무것도 만들지 않는다) */
    if (reason === 'start' && root.DodgeAudio && root.DodgeAudio.bgm) {
      try { root.DodgeAudio.bgm(true); } catch (e) { /* 소리가 안 나도 오프닝은 걷힌다 */ }
    }
    el.classList.remove('is-in');
    el.classList.add('is-out');
    root.document.documentElement.classList.remove(LOCK_CLASS);
    var finish = function () {
      hideT = 0;
      if (!closing) return;
      open = false;
      closing = false;
      el.hidden = true;
      el.classList.remove('is-out');
      if (appEl) appEl.removeAttribute('inert');
      var ev;
      try {
        ev = new root.CustomEvent('dodgerush:opening-closed', { detail: { reason: reason, never: never } });
      } catch (e2) {
        ev = root.document.createEvent('CustomEvent');
        ev.initCustomEvent('dodgerush:opening-closed', false, false, { reason: reason, never: never });
      }
      try { root.document.dispatchEvent(ev); } catch (e3) { /* 무시 */ }
      var back = root.document.getElementById('startBtn');
      if (reason === 'start' && back) { try { back.focus({ preventScroll: true }); } catch (e4) { /* 무시 */ } }
    };
    root.clearTimeout(hideT);
    hideT = root.setTimeout(finish, calm() ? 0 : HIDE_MS);
  }

  function mount() {
    var doc = root.document;
    if (!doc || el) return;
    el = doc.getElementById('opening');
    if (!el) return;
    starBox = doc.getElementById('openStars');
    startBtn = doc.getElementById('openStart');
    skipBtn = doc.getElementById('openSkip');
    neverBox = doc.getElementById('openNever');
    appEl = doc.querySelector('.app');
    if (!startBtn || !skipBtn) return;
    buildStars();
    startBtn.addEventListener('click', function () { close('start'); });
    skipBtn.addEventListener('click', function () { close('skip'); });
    doc.addEventListener('keydown', function (e) { if (open) onKey(e); });
    if (shouldShow()) show();
  }

  if (root.document && root.document.addEventListener) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else {
      mount();
    }
  }

  var DO = {
    KEY_NEVER: KEY_NEVER,
    KEY_SESS: KEY_SESS,
    LOCK_CLASS: LOCK_CLASS,
    isOpen: isOpen,
    shouldShow: shouldShow,
    show: show,
    close: close,
    get stars() { return starBox && starBox.children ? starBox.children.length : 0; },
    get reduced() { return calm(); },
    _mount: mount
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = DO; }
  root.DodgeOpening = DO;
})(typeof window !== 'undefined' ? window : globalThis);
