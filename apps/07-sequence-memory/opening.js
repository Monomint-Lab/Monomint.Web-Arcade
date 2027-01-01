/* MonoMint · NO.07 순서 기억 — opening.js v1.5.0 몽환 글래스 프리즘 타일 파동 오프닝
   첫 진입(탭 세션 1회) 때 한 번 뜨는 전체 화면 오프닝. 새 이미지 0장 — CSS 그라데이션·빛만 씁니다.
   - 글래스 프리즘 타일 25장(5×5)이 대각선 물결로 켜지고, 미세 빛가루가 떠다니며, 타이틀이 숨 쉬는 무한 루프.
   - 「시작하기」: 오프닝을 걷고 바로 첫 판을 시작한다. 그 클릭 안에서 BGM(audio.js)을 켠다(사용자 동작 안에서만).
   - 「건너뛰기」(Esc): 이번만 건너뛰고 대기 화면으로. 「다시 안 보기」를 체크하면 localStorage monomint.seqmem.open = '0'으로 남긴다.
   - 같은 세션에서는 다시 뜨지 않는다(sessionStorage monomint.seqmem.opSess = '1'). 기존 저장 키(monomint.seqmem.v1)는 건드리지 않는다.
   - 오프닝 동안 html.so-open-lock으로 스크롤을 잠그고 .app에 inert를 걸며, Tab은 오프닝 안에서만 돈다.
   - 다 걷힌 뒤 document에 'seqmem:opening-closed'(detail: {reason, never}) 이벤트를 보낸다. game.js가 첫 판을 시작한다. */
(function (root) {
  'use strict';

  var KEY_NEVER = 'monomint.seqmem.open';   /* '0' = 다시 안 보기 */
  var KEY_SESS = 'monomint.seqmem.opSess';  /* '1' = 이번 세션에 이미 봤음 */
  var HIDE_MS = 340;
  var TILE_N = 5;      /* 5×5 = 25장 */
  var DUST_N = 22;     /* 미세 빛가루 22점 */

  var el = null, tilesBox = null, dustBox = null, startBtn = null, skipBtn = null, neverBox = null, appEl = null;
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

  /* 글래스 프리즘 타일 25장 — 대각선 물결(r+c) 순서로 켜지는 지연값을 준다.
     양수 지연이라 오프닝이 뜨는 순간 왼쪽 위부터 차례로 켜지며 물결이 지나간다. */
  function buildTiles() {
    if (!tilesBox || built) return;
    var s = '', r, c, d, i = 0;
    for (r = 0; r < TILE_N; r++) {
      for (c = 0; c < TILE_N; c++) {
        d = (r + c) * 0.16;
        s += '<i class="so-tile" style="--t:' + d.toFixed(2) + 's"></i>';
        i += 1;
      }
    }
    tilesBox.innerHTML = s;
  }

  /* 미세 빛가루 22점 — 결정적인 위치·속도로 흩뿌린다(CSS 애니메이션이 무한 루프) */
  function buildDust() {
    if (!dustBox || built) return;
    var s = '', i, x, y, d, t, dx, sz;
    for (i = 0; i < DUST_N; i++) {
      x = (i * 37 + 11) % 100;
      y = 10 + (i * 53) % 78;
      d = 8.5 + (i % 5) * 1.9;
      t = -((i * 1.7) % 11);
      dx = (i % 2 ? 1 : -1) * (8 + (i * 11) % 26);
      sz = 3 + (i % 3);
      s += '<span class="so-mote" style="--x:' + x + '%;--y:' + y + '%;--d:' + d.toFixed(1) + 's;--t:' + t.toFixed(1) + 's;--dx:' + dx + 'px;--s:' + sz + 'px"></span>';
    }
    dustBox.innerHTML = s;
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
    root.document.documentElement.classList.add('so-open-lock');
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
    if (reason === 'start' && root.SeqMemAudio && root.SeqMemAudio.bgm) {
      try { root.SeqMemAudio.bgm(true); } catch (e) { /* 소리가 안 나도 오프닝은 걷힌다 */ }
    }
    el.classList.remove('is-in');
    el.classList.add('is-out');
    root.document.documentElement.classList.remove('so-open-lock');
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
        ev = new root.CustomEvent('seqmem:opening-closed', { detail: { reason: reason, never: never } });
      } catch (e2) {
        ev = root.document.createEvent('CustomEvent');
        ev.initCustomEvent('seqmem:opening-closed', false, false, { reason: reason, never: never });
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
    tilesBox = doc.getElementById('openTiles');
    dustBox = doc.getElementById('openDust');
    startBtn = doc.getElementById('openStart');
    skipBtn = doc.getElementById('openSkip');
    neverBox = doc.getElementById('openNever');
    appEl = doc.querySelector('.app');
    if (!startBtn || !skipBtn) return;
    buildTiles();
    buildDust();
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

  var SO = {
    KEY_NEVER: KEY_NEVER,
    KEY_SESS: KEY_SESS,
    isOpen: isOpen,
    shouldShow: shouldShow,
    show: show,
    close: close,
    get tiles() { return tilesBox && tilesBox.children ? tilesBox.children.length : 0; },
    get dust() { return dustBox && dustBox.children ? dustBox.children.length : 0; },
    get reduced() { return calm(); },
    _mount: mount
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = SO; }
  root.SeqMemOpening = SO;
})(typeof window !== 'undefined' ? window : globalThis);
