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
  var tries = 0, hits = 0, maxCombo = 0, lastSec = 0, noise = null;
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  if (en) {
    document.documentElement.lang = 'en';
    document.title = 'STAMP SNAP — 30-second ticket check | MonoMint';
    $('title').textContent = 'STAMP SNAP';
    $('startBtn').textContent = 'Start';
    $('noLabel').textContent = 'different';
    $('okLabel').textContent = 'same';
    $('lHits').textContent = 'correct';
    $('lCombo').textContent = 'best streak';
    $('lRate').textContent = 'accuracy';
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

  /* 도장이 종이를 때리는 '탁' — 잡음 한 토막 + 낮은 울림 */
  function thud(vol) {
    if (muted || !ac) return;
    if (!noise) {
      noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.06), ac.sampleRate);
      var d = noise.getChannelData(0), i;
      for (i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    var s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
    tone(170, 0.14, 'sine', vol * 0.8);
  }
  /* 연속 정답마다 한 음씩 올라간다 (5음계) */
  var SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];

  /* 잉크 방울·종이 조각이 도장 자리에서 튄다 */
  function burst(ok, n) {
    if (calm.matches) return;
    var box = $('fx').getBoundingClientRect(), at = $('ink').getBoundingClientRect();
    var x = at.left + at.width / 2 - box.left, y = at.top + at.height / 2 - box.top;
    function bit(cls, dx, dy) {
      var el = document.createElement('i');
      el.className = cls;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.style.setProperty('--dx', dx + 'px');
      el.style.setProperty('--dy', dy + 'px');
      el.addEventListener('animationend', function () { el.remove(); });
      $('fx').appendChild(el);
    }
    bit('ring ' + (ok ? 'ok' : 'no'), 0, 0);
    for (var i = 0; i < n; i++) {
      var a = Math.PI * 2 * i / n + Math.random() * 0.6, r = 50 + Math.random() * 70;
      bit((i % 3 ? 'drop ' : 'chip ') + (ok ? 'ok' : 'no'), Math.cos(a) * r, Math.sin(a) * r);
    }
  }

  function hud() {
    $('score').textContent = score;
    $('combo').textContent = combo;
    $('best').textContent = best;
    var fever = combo >= FEVER;
    document.body.classList.toggle('fever', fever);
    Array.prototype.forEach.call($('pips').children, function (p, i) { p.classList.toggle('on', i < combo); });
    $('feverTag').textContent = fever ? (en ? 'FEVER ×2' : '피버 ×2') : '';
  }
  function deal() {
    cur = Stamp.round();
    $('ref').innerHTML = Stamp.svg(cur.ref);
    $('face').innerHTML = Stamp.svg(cur.ticket);
    $('ink').className = '';
    clearTicket();
    if (playing) restart($('ticket'), 'in');
    lock = false;
  }

  function clearTicket() {
    $('ticket').classList.remove('in', 'miss', 'out-ok', 'out-no', 'press');
    $('stamper').className = '';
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
    $('ticket').classList.remove('in');
    $('stamper').className = ok ? 'ok' : 'no';
    restart($('stamper'), 'slam');
    restart($('stage'), 'shake');
    restart($('ticket'), 'press');
    thud(0.4);
    tries += 1;
    if (right) {
      hits += 1;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      score += combo >= FEVER ? 2 : 1;
      var note = SCALE[Math.min(combo, SCALE.length) - 1];
      tone(note, 0.11, 'triangle', 0.13, 0.04);
      if (combo >= FEVER) tone(note * 1.5, 0.09, 'square', 0.04, 0.08);
      if (combo === FEVER) {
        [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, 0.1 + i * 0.07); });
        buzz([20, 30, 20, 30, 60]);
        restart($('feverTag'), 'pop');
      } else buzz(combo > FEVER ? 32 : 18);
    } else {
      combo = 0;
      endAt -= 2000; /* 틀리면 2초 감점 */
      tone(110, 0.25, 'sawtooth', 0.14, 0.05);
      tone(104, 0.25, 'square', 0.08, 0.05);
      buzz([40, 30, 40]);
      restart($('ticket'), 'miss');
    }
    $('say').textContent = (right ? (en ? 'Correct' : '정답') : (en ? 'Wrong' : '오답')) + ' ' + score;
    hud();
    burst(ok, !right ? 5 : combo >= FEVER ? 16 : 8);
    /* 맞으면 찍힌 티켓이 누른 쪽으로 날아가고 다음 장이 올라온다 */
    if (right) setTimeout(function () {
      if (!playing) return;
      $('ticket').classList.remove('press');
      $('ticket').classList.add(ok ? 'out-ok' : 'out-no');
    }, 110);
    setTimeout(function () { if (playing) deal(); }, right ? 200 : 450);
  }

  function tick() {
    var left = Math.max(0, endAt - Date.now());
    var sec = Math.ceil(left / 1000);
    $('time').textContent = sec;
    document.body.classList.toggle('hurry', playing && left > 0 && sec <= 5);
    if (playing && sec !== lastSec && sec > 0 && sec <= 5) tone(1200, 0.05, 'square', 0.06);
    lastSec = sec;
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
    tries = 0; hits = 0; maxCombo = 0; lastSec = LIMIT;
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
    document.body.classList.remove('hurry');
    clearTicket();
    $('fx').textContent = '';
    $('result').textContent = (record ? (en ? 'New best! ' : '새 기록! ') : '') + '★ ' + score;
    $('over').classList.add('done');
    $('over').classList.toggle('record', record);
    $('rHits').textContent = hits;
    $('rCombo').textContent = maxCombo;
    $('rRate').textContent = (tries ? Math.round(hits / tries * 100) : 0) + '%';
    $('startBtn').textContent = en ? 'Again' : '한 번 더';
    $('over').hidden = false;
    thud(0.5);
    (record ? [659, 784, 988, 1319] : [660]).forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.12, 0.08 + i * 0.1); });
    buzz(record ? [30, 40, 30, 40, 80] : 60);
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
  /* 손가락이 닿는 순간 찍는다. click 은 키보드(detail 0)만 받는다. */
  [['okBtn', true], ['noBtn', false]].forEach(function (b) {
    $(b[0]).addEventListener('pointerdown', function (e) { if (!e.button) answer(b[1]); });
    $(b[0]).addEventListener('click', function (e) { if (!e.detail) answer(b[1]); });
  });
  $('muteBtn').addEventListener('click', function () { muted = !muted; save(MUTE, muted ? '1' : '0'); muteUi(); if (muted && navigator.vibrate) navigator.vibrate(0); });
  document.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'o') answer(true);
    else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'x') answer(false);
  });
  document.addEventListener('visibilitychange', function () { if (playing && !document.hidden) tick(); });

  muteUi(); hud(); deal();
})();
