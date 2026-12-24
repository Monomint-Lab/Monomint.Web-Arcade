/* 도장 쾅! — 화면·소리·입력 (규칙은 engine.js, 그림은 art.js) */
(function () {
  'use strict';
  var BEST = 'mm22.best', COMBO = 'mm22.combo', GOLD = 'mm22.gold', MUTE = 'mm22.mute', FEVER = Stamp.FEVER;
  var $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search).get('lang');
  var en = q ? q === 'en' : !/^ko/i.test(navigator.language || 'ko');
  var lang = en ? 'en' : 'ko';

  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 저장이 막혀도 게임은 계속 */ } }

  var best = Number(load(BEST)) || 0, bestCombo = Number(load(COMBO)) || 0, goldEver = load(GOLD) === '1';
  var muted = load(MUTE) === '1';
  var s = null, cur = null, playing = false, lock = false, raf = 0, lastSec = 0, ac = null, noise = null;
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  if (en) {
    document.documentElement.lang = 'en';
    document.title = 'STAMP SNAP — 30-second document check | MonoMint';
    $('title').textContent = 'STAMP SNAP';
    $('startBtn').textContent = 'Start';
    $('noLabel').textContent = 'different';
    $('okLabel').textContent = 'same';
    $('refTag').textContent = 'SAMPLE';
    $('subTag').textContent = 'CHECK';
    $('lHits').textContent = 'correct';
    $('lCombo').textContent = 'best streak';
    $('lRate').textContent = 'accuracy';
    $('lBadges').textContent = 'Streak stamps';
    $('noBtn').setAttribute('aria-label', 'Reject (different)');
    $('okBtn').setAttribute('aria-label', 'Approve (same)');
    $('ref').setAttribute('aria-label', 'Reference document');
    $('ticket').setAttribute('aria-label', 'Document to check');
    $('guideLink').setAttribute('aria-label', 'Guide');
    $('guideLink').href = 'guide.html?lang=en';
    document.querySelector('.st-back').setAttribute('aria-label', 'All games');
  }
  $('noArt').innerHTML = StampArt.stamp(false, true);
  $('okArt').innerHTML = StampArt.stamp(true, true);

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

  /* 잡음 한 토막을 필터에 통과시킨다 — 타격음과 종이 소리의 재료 */
  function hiss(kind, from, to, vol, dur, when) {
    if (muted || !ac) return;
    if (!noise) {
      noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
      var d = noise.getChannelData(0), i;
      for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var t = ac.currentTime + (when || 0), src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise; f.type = kind;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(ac.destination); src.start(t); src.stop(t + dur);
  }
  /* 도장이 책상을 때리는 '쾅' — 둔탁한 잡음 + 낮은 울림 두 겹 */
  function thud(vol) {
    hiss('lowpass', 1600, 200, vol, 0.09);
    tone(150, 0.18, 'sine', vol);
    tone(72, 0.24, 'sine', vol * 0.7);
  }
  function swish() { hiss('bandpass', 900, 4200, 0.09, 0.13); } /* 종이 넘김 '스윽' */
  function dingdong(when) { tone(1319, 0.4, 'sine', 0.13, when); tone(1047, 0.55, 'sine', 0.13, (when || 0) + 0.2); }
  /* 연속 정답마다 한 음씩 올라간다 (5음계) */
  var SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];

  /* 잉크 방울·종이 조각이 도장 자리에서 튄다 */
  function burst(ok, n, gold) {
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
    var tone2 = ok ? 'ok' : 'no';
    bit('ring ' + tone2, 0, 0);
    for (var i = 0; i < n; i++) {
      var a = Math.PI * 2 * i / n + Math.random() * 0.6, r = 50 + Math.random() * 80;
      bit((gold ? 'chip ' : i % 3 ? 'drop ' : 'chip ') + tone2, Math.cos(a) * r, Math.sin(a) * r);
    }
  }

  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  function hud() {
    var combo = playing ? s.combo : 0;
    $('score').textContent = s ? s.score : 0;
    $('combo').textContent = combo;
    $('best').textContent = best;
    var fever = combo >= FEVER, gold = playing && !!cur && cur.gold;
    document.body.classList.toggle('fever', fever);
    document.body.classList.toggle('gold', gold);
    Array.prototype.forEach.call($('pips').children, function (p, i) { p.classList.toggle('on', i < combo); });
    $('ribbon').textContent = gold ? (en ? 'GOLD ×2 bonus' : '황금 티켓 ×2')
      : fever ? (en ? combo + ' STAMPS · ×2' : '연속 도장 ' + combo + ' · ×2') : '';
  }

  function show(r) {
    cur = r;
    $('refDoc').innerHTML = StampArt.doc(r.ref, lang);
    $('face').innerHTML = StampArt.doc(r.ticket, lang);
    clearTicket();
  }
  function deal() {
    show(Stamp.deal(s));
    restart($('ticket'), 'in');
    swish();
    if (cur.gold) dingdong(0.05);
    lock = false;
    hud();
  }
  function clearTicket() {
    $('ticket').classList.remove('in', 'miss', 'out-ok', 'out-no', 'press');
    $('ink').className = '';
    $('ink').textContent = '';
    $('stamper').className = '';
  }

  function answer(ok) {
    if (!playing || lock) return;
    if (tick()) return;
    var res = Stamp.judge(s, ok, cur, Date.now());
    lock = true;
    var ink = $('ink');
    ink.innerHTML = StampArt.mark(ok, ok ? (en ? 'OK' : '승인') : (en ? 'NO' : '반려'));
    ink.className = (ok ? 'ok' : 'no') + ' hit';
    $('ticket').classList.remove('in');
    $('stamper').innerHTML = StampArt.stamp(ok);
    restart($('stamper'), 'slam');
    restart($(ok ? 'okBtn' : 'noBtn'), 'down');
    restart($('stage'), 'shake');
    restart($('ticket'), 'press');
    thud(0.45);
    if (res.right) {
      var note = SCALE[Math.min(s.combo, SCALE.length) - 1];
      tone(note, 0.11, 'triangle', 0.13, 0.04);
      if (s.combo >= FEVER) tone(note * 1.5, 0.09, 'square', 0.04, 0.08);
      if (res.feverStart) {
        [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, 0.1 + i * 0.07); });
        buzz([20, 30, 20, 30, 60]);
      } else if (res.goldStart) {
        dingdong(0.1);
        buzz([30, 40, 30, 40, 30]);
      } else buzz(s.combo > FEVER ? 32 : 18);
      if (s.combo > 1) restart($('stack'), 'hop');
    } else {
      tone(110, 0.25, 'sawtooth', 0.14, 0.05);
      tone(104, 0.25, 'square', 0.08, 0.05);
      buzz([40, 30, 40]);
      restart($('ticket'), 'miss');
    }
    $('say').textContent = (res.right ? (en ? 'Correct' : '정답') : (en ? 'Wrong' : '오답')) + ' ' + s.score;
    hud();
    if (res.feverStart || res.goldStart) restart($('ribbon'), 'pop');
    burst(res.right, !res.right ? 7 : cur.gold || s.combo >= FEVER ? 16 : 8, res.right && cur.gold);
    if (res.over) { finish(); return; }
    /* 도장이 눌린 채 잠깐 멈췄다가(히트스톱) 서류가 누른 쪽으로 날아간다 */
    var round = cur;
    if (res.right) setTimeout(function () {
      if (!playing || cur !== round) return;
      $('ticket').classList.remove('press');
      $('ticket').classList.add(ok ? 'out-ok' : 'out-no');
    }, 170);
    setTimeout(function () { if (playing && cur === round) deal(); }, res.right ? 270 : 500);
  }

  function tick() {
    var left = Stamp.left(s, Date.now());
    var sec = Math.ceil(left / 1000);
    $('time').textContent = sec;
    document.body.classList.toggle('hurry', playing && left > 0 && sec <= 5);
    if (playing && sec !== lastSec && sec > 0 && sec <= 5) tone(1200, 0.05, 'square', 0.06);
    lastSec = sec;
    $('bar').style.transform = 'scaleX(' + left / Stamp.LIMIT + ')';
    if (left <= 0) { finish(); return true; }
    return false;
  }
  function loop() { if (playing && !tick()) raf = requestAnimationFrame(loop); }

  function start() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!ac && AC) ac = new AC();
    if (ac && ac.state === 'suspended') ac.resume();
    cancelAnimationFrame(raf);
    s = Stamp.start(Date.now());
    playing = true; lastSec = Stamp.LIMIT / 1000;
    $('over').hidden = true;
    deal(); loop();
    $('okBtn').focus({ preventScroll: true });
  }

  function badgesUi() {
    var list = Stamp.badges(bestCombo).map(function (b) {
      return '<li class="' + (b.on ? 'on' : '') + '" aria-label="' + b.at + (en ? ' in a row' : '연속') + (b.on ? (en ? ', earned' : ', 획득') : (en ? ', locked' : ', 미획득')) + '">' + b.at + '</li>';
    });
    list.push('<li class="gold' + (goldEver ? ' on' : '') + '" aria-label="' + (en ? 'Gold ticket' : '황금 티켓') + (goldEver ? (en ? ', earned' : ', 획득') : (en ? ', locked' : ', 미획득')) + '">★</li>');
    $('badges').innerHTML = list.join('');
  }

  function finish() {
    if (!playing) return;
    playing = false;
    cancelAnimationFrame(raf);
    var record = s.score > best;
    if (record) { best = s.score; save(BEST, String(best)); }
    if (s.maxCombo > bestCombo) { bestCombo = s.maxCombo; save(COMBO, String(bestCombo)); }
    if (s.goldHits) { goldEver = true; save(GOLD, '1'); }
    var left = Stamp.left(s, Date.now());
    $('time').textContent = Math.ceil(left / 1000);
    $('bar').style.transform = 'scaleX(' + left / Stamp.LIMIT + ')';
    hud();
    badgesUi();
    document.body.classList.remove('hurry');
    clearTicket();
    $('fx').textContent = '';
    $('result').textContent = (record ? (en ? 'New best! ' : '새 기록! ') : '') + '★ ' + s.score;
    $('over').classList.add('done');
    $('over').classList.toggle('record', record);
    $('rHits').textContent = s.hits;
    $('rCombo').textContent = s.maxCombo;
    $('rRate').textContent = Stamp.rate(s) + '%';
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

  muteUi(); badgesUi(); show(Stamp.round()); hud();
})();
