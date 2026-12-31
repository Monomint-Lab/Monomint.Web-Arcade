/* MonoMint · NO.11 초성 스피드 60초 — opening.js v1.2.0 몽환 초성 자모 카드 오프닝
   첫 진입(탭 세션 1회) 때 한 번 뜨는 전체 화면 오프닝. 새 이미지 0장 — CSS 그라데이션·광택만 씁니다.
   - 한글 초성 자모 카드 8장(ㅊ ㅅ 히어로 + ㄱ ㄹ ㅎ ㅁ ㅇ ㅂ)이 민트/골드 빛으로 회전하며 부유하는 무한 루프.
     빛살·오로라·링 파동·빛가루 20점이 배경에서 함께 돕니다.
   - 「시작하기」: 오프닝을 걷고 그 클릭 안에서 바로 3·2·1 카운트다운 판을 시작한다(그 동작 안에서 BGM도 켠다).
   - 「건너뛰기」(Esc): 이번만 건너뛰고 무대 안 시작 화면으로. 「다시 안 보기」를 체크하면 localStorage monomint.chosung.open = '0'으로 남긴다.
   - 같은 세션에서는 다시 뜨지 않는다(sessionStorage monomint.chosung.opSess = '1'). 기존 저장 키(monomint.chosung.v1)는 건드리지 않는다.
   - 오프닝 동안 html.cs-open-lock으로 스크롤을 잠그고 .app에 inert를 걸며, Tab은 오프닝 안에서만 돈다.
   - 닫히는 순간 document에 'chosung:opening-closed'(detail: {reason: 'start'|'skip', never}) 이벤트를 보낸다(같은 클릭 동작 안). */
(function (root) {
  'use strict';

  var KEY_NEVER = 'monomint.chosung.open';   /* '0' = 다시 안 보기 */
  var KEY_SESS = 'monomint.chosung.opSess';  /* '1' = 이번 세션에 이미 봤음 */
  var HIDE_MS = 340;
  var DUST_N = 20;      /* 미세 빛가루 20점 */

  /* 초성 자모 카드 8장 — x·y(%)는 무대 안 위치, s는 크기 배율, r은 기울기(deg), d는 부유 주기(s), t는 시작 지연(s) */
  var CARDS = [
    { ch: 'ㅊ', x: 43, y: 50, s: 1.20, r: -7, d: 6.4, t: -0.4, tone: 'gold' },
    { ch: 'ㅅ', x: 61, y: 44, s: 1.10, r: 6, d: 7.1, t: -2.1, tone: 'mint' },
    { ch: 'ㄱ', x: 20, y: 26, s: 0.72, r: -13, d: 8.2, t: -2.0, tone: 'mint' },
    { ch: 'ㄹ', x: 81, y: 24, s: 0.68, r: 11, d: 7.6, t: -3.4, tone: 'gold' },
    { ch: 'ㅎ', x: 14, y: 72, s: 0.74, r: 9, d: 8.8, t: -1.2, tone: 'gold' },
    { ch: 'ㅁ', x: 86, y: 70, s: 0.70, r: -9, d: 6.9, t: -4.1, tone: 'mint' },
    { ch: 'ㅇ', x: 33, y: 89, s: 0.58, r: 5, d: 7.8, t: -2.6, tone: 'mint' },
    { ch: 'ㅂ', x: 69, y: 89, s: 0.56, r: -6, d: 8.4, t: -5.0, tone: 'gold' }
  ];

  var el = null, cardsBox = null, dustBox = null, startBtn = null, skipBtn = null, neverBox = null, appEl = null;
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

  /* 초성 자모 카드 8장 — 민트/골드 에나멜 타일. 지연은 음수라 열자마자 이미 다른 박자로 떠 있다 */
  function buildCards() {
    if (!cardsBox || built) return;
    var s = '', i, c;
    for (i = 0; i < CARDS.length; i++) {
      c = CARDS[i];
      s += '<span class="cs-card cs-card--' + c.tone + '" style="--x:' + c.x + '%;--y:' + c.y + '%;--s:' + c.s +
        ';--r:' + c.r + 'deg;--d:' + c.d.toFixed(1) + 's;--t:' + c.t.toFixed(1) + 's">' + c.ch + '</span>';
    }
    cardsBox.innerHTML = s;
  }

  /* 미세 빛가루 20점 — 결정적인 위치·속도로 흩뿌린다(CSS 애니메이션이 무한 루프) */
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
      s += '<span class="cs-mote" style="--x:' + x + '%;--y:' + y + '%;--d:' + d.toFixed(1) + 's;--t:' + t.toFixed(1) + 's;--dx:' + dx + 'px;--s:' + sz + 'px"></span>';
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

  function emit(reason, never) {
    var ev;
    try {
      ev = new root.CustomEvent('chosung:opening-closed', { detail: { reason: reason, never: never } });
    } catch (e) {
      ev = root.document.createEvent('CustomEvent');
      ev.initCustomEvent('chosung:opening-closed', false, false, { reason: reason, never: never });
    }
    try { root.document.dispatchEvent(ev); } catch (e2) { /* 무시 */ }
  }

  function show() {
    if (!el || open) return;
    open = true;
    closing = false;
    writeSS('1');
    root.clearTimeout(hideT);
    el.hidden = false;
    el.classList.remove('is-out');
    root.document.documentElement.classList.add('cs-open-lock');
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
    if (reason === 'start' && root.ChosungAudio && root.ChosungAudio.bgm) {
      try { root.ChosungAudio.bgm(true); } catch (e) { /* 소리가 안 나도 오프닝은 걷힌다 */ }
    }
    el.classList.remove('is-in');
    el.classList.add('is-out');
    root.document.documentElement.classList.remove('cs-open-lock');
    if (appEl) appEl.removeAttribute('inert');
    /* 같은 클릭 동작 안에서 알린다 — game.js가 시작하기면 바로 카운트다운 판을 시작하고 입력칸에 포커스를 준다 */
    emit(reason, never);
    root.clearTimeout(hideT);
    hideT = root.setTimeout(function () {
      hideT = 0;
      if (!closing) return;
      open = false;
      closing = false;
      el.hidden = true;
      el.classList.remove('is-out');
    }, calm() ? 0 : HIDE_MS);
  }

  function mount() {
    var doc = root.document;
    if (!doc || el) return;
    el = doc.getElementById('opening');
    if (!el) return;
    cardsBox = doc.getElementById('openCards');
    dustBox = doc.getElementById('openDust');
    startBtn = doc.getElementById('openStart');
    skipBtn = doc.getElementById('openSkip');
    neverBox = doc.getElementById('openNever');
    appEl = doc.querySelector('.app');
    if (!startBtn || !skipBtn) return;
    buildCards();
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

  var CO = {
    KEY_NEVER: KEY_NEVER,
    KEY_SESS: KEY_SESS,
    isOpen: isOpen,
    shouldShow: shouldShow,
    show: show,
    close: close,
    get cards() { return cardsBox && cardsBox.children ? cardsBox.children.length : 0; },
    get dust() { return dustBox && dustBox.children ? dustBox.children.length : 0; },
    get reduced() { return calm(); },
    _mount: mount
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = CO; }
  root.ChosungOpening = CO;
})(typeof window !== 'undefined' ? window : globalThis);
