/* 도장 쾅! — 30초 타임어택 */
(function () {
  'use strict';
  var BEST = 'mm22.best', MUTE = 'mm22.mute', LIMIT = 30, FEVER = 5;
  var $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search).get('lang');
  var en = q ? q === 'en' : !/^ko/i.test(navigator.language || 'ko');

  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 저장이 막혀도 게임은 계속 */ } }

  var best = Number(load(BEST)) || 0, muted = load(MUTE) === '1';
  var cur = null, score = 0, combo = 0, endAt = 0, raf = 0, playing = false, lock = false, ac = null;

  if (en) {
    document.documentElement.lang = 'en';
    document.title = 'STAMP SNAP — 30-second ticket check | MonoMint';
    $('title').textContent = 'STAMP SNAP';
    $('startBtn').textContent = 'Start';
    $('noBtn').setAttribute('aria-label', 'Reject (different)');
    $('okBtn').setAttribute('aria-label', 'Approve (same)');
    $('ref').setAttribute('aria-label', 'Reference card');
    $('ticket').setAttribute('aria-label', 'Ticket');
    $('guideLink').setAttribute('aria-label', 'Guide');
    $('guideLink').href = 'guide.html?lang=en';
    document.querySelector('.st-back').setAttribute('aria-label', 'All games');
  }

  function tone(freq, dur, type, vol, when) {
    if (muted || !ac) return;
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq / 2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  function buzz(p) { if (!muted && navigator.vibrate) navigator.vibrate(p); }

  function hud() {
    $('score').textContent = score;
    $('combo').textContent = combo;
    $('best').textContent = best;
    document.body.classList.toggle('fever', combo >= FEVER);
  }
  function deal() {
    cur = Stamp.round();
    $('ref').innerHTML = Stamp.svg(cur.ref);
    $('face').innerHTML = Stamp.svg(cur.ticket);
    $('ink').className = '';
    lock = false;
  }

  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  function answer(ok) {
    if (!playing || lock) return;
    if (tick()) return;
    lock = true;
    var right = ok === (cur.diff === null);
    var ink = $('ink');
    ink.textContent = ok ? '◯' : '✕';
    ink.className = (ok ? 'ok' : 'no') + ' hit';
    restart($('stage'), 'shake');
    tone(150, 0.16, 'square', 0.18);
    if (right) {
      combo += 1;
      score += combo >= FEVER ? 2 : 1;
      tone(520 + Math.min(combo, 12) * 45, 0.1, 'triangle', 0.12, 0.05);
      buzz(20);
    } else {
      combo = 0;
      endAt -= 2000; /* 틀리면 2초 감점 */
      tone(110, 0.25, 'sawtooth', 0.14, 0.05);
      buzz([40, 30, 40]);
      restart($('ticket'), 'miss');
    }
    $('say').textContent = (right ? (en ? 'Correct' : '정답') : (en ? 'Wrong' : '오답')) + ' ' + score;
    hud();
    setTimeout(function () { if (playing) deal(); }, right ? 200 : 450);
  }

  function tick() {
    var left = Math.max(0, endAt - Date.now());
    $('time').textContent = Math.ceil(left / 1000);
    $('bar').style.transform = 'scaleX(' + left / (LIMIT * 1000) + ')';
    if (left <= 0) { finish(); return true; }
    return false;
  }
  function loop() { if (playing && !tick()) raf = requestAnimationFrame(loop); }

  function start() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!ac && AC) ac = new AC();
    if (ac && ac.state === 'suspended') ac.resume();
    score = 0; combo = 0; playing = true;
    endAt = Date.now() + LIMIT * 1000;
    $('over').hidden = true;
    hud(); deal(); cancelAnimationFrame(raf); loop();
    $('okBtn').focus({ preventScroll: true });
  }

  function finish() {
    if (!playing) return;
    playing = false;
    cancelAnimationFrame(raf);
    var record = score > best;
    if (record) { best = score; save(BEST, String(best)); }
    combo = 0; hud();
    $('result').textContent = (record ? (en ? 'New best! ' : '새 기록! ') : '') + '★ ' + score;
    $('startBtn').textContent = en ? 'Again' : '한 번 더';
    $('over').hidden = false;
    tone(660, 0.3, 'triangle', 0.12);
    /* 끝나는 순간의 연타가 바로 새 판을 열지 않게 */
    $('startBtn').disabled = true;
    setTimeout(function () { $('startBtn').disabled = false; $('startBtn').focus({ preventScroll: true }); }, 600);
  }

  function muteUi() {
    $('muteBtn').textContent = muted ? '🔇' : '🔊';
    $('muteBtn').setAttribute('aria-pressed', String(muted));
    $('muteBtn').setAttribute('aria-label', en ? 'Mute sound and vibration' : '소리·진동 끄기');
  }

  $('startBtn').addEventListener('click', start);
  $('okBtn').addEventListener('click', function () { answer(true); });
  $('noBtn').addEventListener('click', function () { answer(false); });
  $('muteBtn').addEventListener('click', function () { muted = !muted; save(MUTE, muted ? '1' : '0'); muteUi(); });
  document.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'o') answer(true);
    else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'x') answer(false);
  });
  document.addEventListener('visibilitychange', function () { if (playing && !document.hidden) tick(); });

  muteUi(); hud(); deal();
})();
