/* MonoMint · NO.09 민트 러너 — Audio engine (v1.2.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.runner.v1);
   this module only follows whatever value game.js hands it.

   v1.2.0 adds an upbeat endless-loop BGM (G 장조 · 120 BPM · 8마디 = 32박 = 16초):
   bouncy bass, bright 8th-note lead, chord pluck arpeggio, soft kick and tick.
   - Before a user gesture nothing is created: every sound path checks muted first,
     and unlock()/getContext() only run inside a real tap/click/keydown.
   - muted === true: no path ever creates an AudioContext (bgm(true) refuses early).
   - A hidden tab stops the loop (scheduler cleared, context suspended); coming
     back resumes it where it left off.
   All v1.1.0 effects (jump / double / land / slide / coin scale / FEVER /
   smash / crash / near miss / combo / new record / zone / countdown) stay. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RunnerAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = (typeof window !== 'undefined') ? window : null;

  var ctx = null;
  var master = null;
  var muted = false;
  var lastCoin = 0, coinStep = 0;

  /* ---------- BGM: G 장조 120 BPM · 8마디(32박 = 16초) 무한 루프 ---------- */
  var BGM_BPM = 120;
  var BGM_BEAT = 60 / BGM_BPM;      /* 0.5 s */
  var BGM_BARS = 8;
  var BGM_BEATS = BGM_BARS * 4;     /* 32 beats */
  var BGM_LOOP_SEC = BGM_BEATS * BGM_BEAT;   /* 16 s */
  var BGM_LOOKAHEAD = 0.34;
  var BGM_TICK_MS = 110;
  var BGM_BUS = 0.5;

  /* 마디별 멜로디 [midi, 박]. 합 = 4박. midi 0 = 쉼표 */
  var BGM_MELODY = [
    [[79, 0.5], [81, 0.5], [83, 0.5], [79, 0.5], [76, 0.5], [74, 0.5], [76, 0.5], [79, 0.5]],
    [[78, 0.5], [81, 0.5], [78, 0.5], [74, 0.5], [76, 0.5], [78, 0.5], [74, 1]],
    [[76, 0.5], [79, 0.5], [83, 0.5], [79, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [74, 0.5]],
    [[72, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [67, 1]],
    [[79, 0.5], [83, 0.5], [81, 0.5], [79, 0.5], [76, 0.5], [79, 0.5], [74, 1]],
    [[74, 0.5], [76, 0.5], [78, 0.5], [81, 0.5], [78, 0.5], [76, 0.5], [74, 1]],
    [[76, 0.5], [79, 0.5], [84, 0.5], [83, 0.5], [81, 0.5], [79, 0.5], [76, 1]],
    [[78, 1], [76, 0.5], [78, 0.5], [74, 1], [0, 1]]
  ];
  /* 마디별 베이스 근음 + 아르페지오 화음 */
  var BGM_CHORDS = [
    { b: 43, p: [67, 71, 74] },   /* G  */
    { b: 38, p: [66, 69, 74] },   /* D  */
    { b: 40, p: [64, 67, 71] },   /* Em */
    { b: 36, p: [64, 67, 72] },   /* C  */
    { b: 43, p: [67, 71, 74] },   /* G  */
    { b: 38, p: [66, 69, 74] },   /* D  */
    { b: 36, p: [64, 67, 72] },   /* C  */
    { b: 38, p: [62, 66, 69] }    /* D  */
  ];

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* 악보 → 시간 순 사건: { beat, f, len(박), voice: m 멜로디 · a 아르페지오 · b 베이스 · k 킥 · h 틱 } */
  function buildScore() {
    var ev = [], bar, beat, note, i, ch, t, order = [0, 1, 2, 1, 0, 1, 2, 1];
    for (bar = 0; bar < BGM_BARS; bar++) {
      t = bar * 4;
      for (i = 0; i < BGM_MELODY[bar].length; i++) {
        note = BGM_MELODY[bar][i];
        if (note[0]) ev.push({ beat: t, f: hz(note[0]), len: note[1], voice: 'm' });
        t += note[1];
      }
      ch = BGM_CHORDS[bar];
      /* 통통 튀는 베이스: 1·2·3·4박 + 4박 반 박 앞의 다섯째 음 픽업 */
      ev.push({ beat: bar * 4 + 0, f: hz(ch.b), len: 0.4, voice: 'b' });
      ev.push({ beat: bar * 4 + 1, f: hz(ch.b), len: 0.3, voice: 'b' });
      ev.push({ beat: bar * 4 + 2, f: hz(ch.b), len: 0.4, voice: 'b' });
      ev.push({ beat: bar * 4 + 3, f: hz(ch.b), len: 0.3, voice: 'b' });
      ev.push({ beat: bar * 4 + 3.5, f: hz(ch.b + 7), len: 0.3, voice: 'b' });
      /* 여덟 음표 아르페지오 */
      for (i = 0; i < 8; i++) {
        beat = bar * 4 + i * 0.5;
        ev.push({ beat: beat, f: hz(ch.p[order[i]] + (i === 2 || i === 6 ? 12 : 0)), len: 0.4, voice: 'a' });
      }
      /* 가벼운 킥 1·3박, 셋잇단 틱은 여덟 음표마다(강박은 조금 크게) */
      ev.push({ beat: bar * 4 + 0, f: 140, len: 0.16, voice: 'k' });
      ev.push({ beat: bar * 4 + 2, f: 140, len: 0.16, voice: 'k' });
      for (i = 0; i < 8; i++) {
        ev.push({ beat: bar * 4 + i * 0.5, f: (i % 2 === 0) ? 7600 : 9200, len: 0.05, voice: 'h' });
      }
    }
    ev.sort(function (x, y) { return x.beat - y.beat || (x.voice < y.voice ? -1 : 1); });
    return ev;
  }
  var BGM_SCORE = buildScore();

  /* ---------- 상태 ---------- */
  var bgmBus = null;
  var bgmOn = false;
  var loopTimer = 0;
  var cycleStart = 0;
  var nextIdx = 0;

  function getContext() {
    if (muted) return null;             /* 음소거: 어떤 경로도 AudioContext를 만들지 않는다 */
    if (!ctx) {
      var AudioCtx = W && (W.AudioContext || W.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.setValueAtTime(0.3, ctx.currentTime);
      master.connect(ctx.destination);
    }
    return ctx;
  }

  /* 사용자 동작 안에서만 부른다. 음소거면 null. */
  function unlock() {
    if (muted) return null;
    var c = getContext();
    if (c && c.state === 'suspended' && c.resume) { try { c.resume(); } catch (e) { /* autoplay policy */ } }
    return c;
  }

  function tone(freq, duration, type, gain, rampTo, delay) {
    if (muted) return;
    var c = unlock();
    if (!c || !master) return;
    var at = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (rampTo) osc.frequency.exponentialRampToValueAtTime(rampTo, at + duration);
    g.gain.setValueAtTime(gain === undefined ? 0.4 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  /* ---------- BGM 합성 ---------- */
  function voice(ac, dest, f, at, len, type, vol, attack, rampTo) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (rampTo) o.frequency.exponentialRampToValueAtTime(rampTo, at + len);
    g.gain.setValueAtTime(0.0001, at);
    if (attack > 0) g.gain.exponentialRampToValueAtTime(vol, at + attack);
    else g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, len));
    o.connect(g);
    g.connect(dest);
    o.start(at);
    o.stop(at + len + 0.05);
  }

  /* 리드: 또각또각 짧게 튀는 트라이앵글 + 한 옥타브 위 반짝임 */
  function lead(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, Math.max(d, 0.16) * 1.25, 'triangle', vol, 0.005);
    voice(ac, bgmBus, f * 2, at + 0.002, Math.max(d, 0.12) * 0.7, 'sine', vol * 0.22, 0.004);
  }
  /* 아르페지오: 가벼운 사인 플럭 */
  function pluck(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, Math.max(d, 0.16) * 1.2, 'sine', vol, 0.004);
    voice(ac, bgmBus, f * 2, at + 0.002, 0.09, 'triangle', vol * 0.2, 0.003);
  }
  /* 베이스: 둥글게 튀는 사인 + 한 옥타브 위 배음 */
  function bounce(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, d * 1.4, 'triangle', vol, 0.008);
    voice(ac, bgmBus, f * 2, at, d * 1.1, 'sine', vol * 0.45, 0.006);
  }
  /* 킥: 짧게 떨어지는 사인 */
  function kick(ac, at, f, vol) {
    voice(ac, bgmBus, f, at, 0.14, 'sine', vol, 0.002, 52);
  }
  /* 틱: 아주 짧은 높은 소리 */
  function tick(ac, at, f, vol) {
    voice(ac, bgmBus, f, at, 0.035, 'triangle', vol, 0.001);
  }

  function playEvent(ac, at, e) {
    var d = e.len * BGM_BEAT;
    if (e.voice === 'm') lead(ac, at, e.f, d, 0.19);
    else if (e.voice === 'a') pluck(ac, at, e.f, d, 0.06);
    else if (e.voice === 'b') bounce(ac, at, e.f, d, 0.17);
    else if (e.voice === 'k') kick(ac, at, e.f, 0.22);
    else tick(ac, at, e.f, 0.028);
  }

  function pump() {
    if (!bgmOn || muted || !ctx || !bgmBus) return;
    var ac = ctx, now = ac.currentTime;
    if (cycleStart + BGM_LOOP_SEC < now) { cycleStart = now + 0.06; nextIdx = 0; }
    var guard = 0;
    while (guard < 160) {
      guard += 1;
      if (nextIdx >= BGM_SCORE.length) {
        var nextCycle = cycleStart + BGM_LOOP_SEC;
        if (nextCycle >= now + BGM_LOOKAHEAD) break;
        cycleStart = nextCycle; nextIdx = 0;
        continue;
      }
      var e = BGM_SCORE[nextIdx], at = cycleStart + e.beat * BGM_BEAT;
      if (at >= now + BGM_LOOKAHEAD) break;
      if (at > now - 0.06) {
        try { playEvent(ac, Math.max(at, now + 0.005), e); } catch (err) { /* 한 음 실패해도 루프는 계속 */ }
      }
      nextIdx += 1;
    }
  }

  function startLoop() {
    if (loopTimer) return true;
    if (!bgmOn || muted) return false;       /* 음소거: 컨텍스트를 만들기 전에 멈춘다 */
    var c = unlock();
    if (!c || !master) return false;
    try {
      if (!bgmBus) {
        bgmBus = c.createGain();
        bgmBus.connect(master);
      }
      bgmBus.gain.setValueAtTime(BGM_BUS, c.currentTime);
      cycleStart = c.currentTime + 0.08;
      nextIdx = 0;
      loopTimer = setInterval(pump, BGM_TICK_MS);
      pump();
      return true;
    } catch (e) {
      loopTimer = 0;
      return false;
    }
  }

  function stopLoop() {
    if (loopTimer) { clearInterval(loopTimer); loopTimer = 0; }
    if (bgmBus && ctx) {
      try { bgmBus.gain.setValueAtTime(0.0001, ctx.currentTime); } catch (e) { /* 무시 */ }
    }
  }

  /* a coin climbs a little scale while coins keep coming, then starts over */
  var SCALE = [880, 987.77, 1108.73, 1174.66, 1318.51, 1479.98];

  var Sfx = {
    unlock: function () { unlock(); },
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) {
        try { master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime); } catch (e) { /* 무시 */ }
      }
      if (muted) {
        bgmOn = false;
        stopLoop();
      } else if (bgmOn && !loopTimer && ctx) {
        startLoop();                      /* 이미 만든 컨텍스트가 있으면 이어서 */
      }
      return muted;
    },

    /* 경쾌한 달리기 BGM on/off. 사용자 동작(오프닝 시작하기·시작 버튼·계속하기·소리 켜기) 안에서만 켠다. */
    bgm: function (on) {
      if (on) {
        if (muted) { bgmOn = false; return false; }    /* 음소거면 AudioContext 생성 0 */
        bgmOn = true;
        return startLoop();
      }
      bgmOn = false;
      stopLoop();
      return false;
    },
    isBgm: function () { return bgmOn; },

    /* first jump: a short upward blip */
    jump: function () { if (muted) return; unlock(); tone(392, 0.12, 'triangle', 0.18, 660); },
    /* second jump: higher, with a sparkle */
    djump: function () {
      if (muted) return;
      unlock();
      tone(587.33, 0.1, 'triangle', 0.18, 988);
      tone(1174.66, 0.08, 'sine', 0.08, null, 0.05);
    },
    /* landing: a soft low tap */
    land: function () { if (muted) return; unlock(); tone(140, 0.06, 'sine', 0.12, 90); },
    /* slide: a short low swish */
    slide: function () { if (muted) return; unlock(); tone(240, 0.12, 'sawtooth', 0.05, 120); },
    coin: function (fever) {
      if (muted) return;
      unlock();
      var now = Date.now();
      coinStep = (now - lastCoin < 420) ? (coinStep + 1) % SCALE.length : 0;
      lastCoin = now;
      tone(SCALE[coinStep] * (fever ? 1.5 : 1), 0.09, 'sine', 0.2);
    },
    /* FEVER: a quick rising run of four notes */
    fever: function () {
      if (muted) return;
      unlock();
      tone(523.25, 0.1, 'square', 0.1, null, 0);
      tone(659.25, 0.1, 'square', 0.1, null, 0.07);
      tone(783.99, 0.1, 'square', 0.1, null, 0.14);
      tone(1046.5, 0.22, 'square', 0.12, null, 0.21);
    },
    /* an obstacle broken during FEVER */
    smash: function () { if (muted) return; unlock(); tone(220, 0.14, 'square', 0.14, 90); },
    /* near miss: a quick bright zip over the obstacle */
    nearMiss: function () {
      if (muted) return;
      unlock();
      tone(1174.66, 0.07, 'triangle', 0.14, 1760);
      tone(1760, 0.1, 'sine', 0.08, 2349.32, 0.05);
    },
    /* combo milestone: a plucked note that climbs with the chain */
    combo: function (n) {
      if (muted) return;
      unlock();
      var step = Math.min(12, Math.max(0, Math.floor((n || 5) / 5) - 1));
      var f = 659.25 * Math.pow(1.0595, step * 2);
      tone(f, 0.09, 'triangle', 0.12);
      tone(f * 1.5, 0.12, 'sine', 0.07, null, 0.05);
    },
    /* a new record in the middle of a run: a short ascending fanfare */
    newBest: function () {
      if (muted) return;
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], i === seq.length - 1 ? 0.34 : 0.11, 'triangle', 0.13, null, i * 0.085);
      }
    },
    /* a new sky band: soft two-note chime */
    zone: function () {
      if (muted) return;
      unlock();
      tone(392, 0.3, 'sine', 0.09);
      tone(587.33, 0.42, 'sine', 0.08, null, 0.14);
    },
    /* countdown: 3·2·1 ticks and the go note */
    count: function (go) {
      if (muted) return;
      unlock();
      if (go) tone(880, 0.22, 'triangle', 0.14, 1174.66);
      else tone(440, 0.1, 'triangle', 0.1);
    },
    /* the run ends */
    crash: function () {
      if (muted) return;
      unlock();
      tone(170, 0.32, 'sawtooth', 0.24, 70);
      tone(96, 0.4, 'sine', 0.22, 60, 0.02);
    },

    /* 읽기 전용 BGM 정보 (QA·검증용) */
    BGM: Object.freeze({
      BPM: BGM_BPM, BEAT: BGM_BEAT, BARS: BGM_BARS, BEATS: BGM_BEATS, LOOP_SEC: BGM_LOOP_SEC, BUS: BGM_BUS
    }),
    bgmScore: function () {
      return BGM_SCORE.map(function (e) { return { beat: e.beat, f: e.f, len: e.len, voice: e.voice }; });
    },
    _reset: function () {
      stopLoop(); bgmOn = false; muted = false; ctx = null; master = null; bgmBus = null;
    }
  };

  if (W && W.document && W.document.addEventListener) {
    W.document.addEventListener('visibilitychange', function () {
      if (!bgmOn || muted) return;
      if (W.document.hidden) {
        if (loopTimer) { clearInterval(loopTimer); loopTimer = 0; }
        if (ctx && ctx.state === 'running' && ctx.suspend) { try { ctx.suspend(); } catch (e) { /* 무시 */ } }
      } else if (ctx && !loopTimer) {
        startLoop();                    /* unlock()이 멈춰 둔 컨텍스트를 다시 깨운다 */
      }
    });
  }

  return Sfx;
});
