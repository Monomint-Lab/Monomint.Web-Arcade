/* MonoMint · NO.07 순서 기억 — Audio engine (v1.5.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.seqmem.v1);
   this module only follows whatever value game.js hands it.

   v1.5.0: 맑은 마림바·오르골풍 무한 루프 BGM(집중용, C 장조 80 BPM · 12마디 = 36초)을 더했습니다.
   - 사용자 제스처 전에는 AudioContext를 만들지 않는다(bgm(true)·unlock() 모두 사용자 동작 안에서만).
   - 음소거(muted === true)면 어떤 경로도 AudioContext를 새로 만들지 않는다.
   - 탭이 숨겨지면 예약을 멈추고, 돌아오면 이어서 울린다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SeqMemAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = (typeof window !== 'undefined') ? window : null;

  /* One fixed note per tile, top-left → bottom-right, for every board size
     (3×3 = 9, 4×4 = 16, 5×5 = 25). A pentatonic ladder keeps any random order
     pleasant even when two neighbours repeat. */
  var NOTES = [
    261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99,
    880.00, 987.77, 1046.50, 1174.66, 1318.51, 1396.91, 1567.98, 1760.00, 1975.53,
    2093.00, 2349.32, 2637.02, 2793.83, 3135.96, 3520.00, 3951.07
  ];
  /* clear chord: a bright major triad climbing one octave */
  var CHORD = [523.25, 659.25, 783.99, 1046.50];
  /* FEVER entry: a quick golden arpeggio */
  var FEVER_ARP = [659.25, 783.99, 987.77, 1318.51];
  /* new-record fanfare */
  var FANFARE = [1046.50, 1318.51, 1567.98, 2093.00, 2637.02];
  /* clear shimmer: a tiny sparkle on top of the chord */
  var SPARKLE = [2093.00, 2637.02];

  /* ---------- BGM: C 장조 마림바·오르골 루프 (80 BPM, 12마디 = 48박 = 36초) ---------- */
  var BGM_BPM = 80;
  var BGM_BEAT = 60 / BGM_BPM;      /* 한 박(4분음표)의 길이(초) = 0.75 */
  var BGM_BARS = 12;
  var BGM_BEATS = BGM_BARS * 4;     /* 48박 = 36초 무한 루프 */
  var BGM_LOOP_SEC = BGM_BEATS * BGM_BEAT;
  var BGM_LOOKAHEAD = 0.34;         /* 앞으로 미리 예약해 둘 시간(초) */
  var BGM_TICK_MS = 110;
  var BGM_BUS = 0.6;                /* BGM 버스 게인 — 효과음보다 낮게 깔린다 */

  /* 12마디 멜로디 [midi, 박]. 마디마다 합이 4박. midi 0 = 쉼표 */
  var BGM_MELODY = [
    [[76, 0.5], [79, 0.5], [84, 1], [79, 0.5], [76, 0.5], [74, 1]],
    [[76, 1.5], [74, 0.5], [72, 2]],
    [[69, 0.5], [72, 0.5], [76, 1], [72, 0.5], [76, 0.5], [81, 1]],
    [[79, 1.5], [76, 0.5], [76, 2]],
    [[77, 0.5], [81, 0.5], [84, 1], [81, 0.5], [79, 0.5], [77, 1]],
    [[76, 1.5], [77, 0.5], [79, 2]],
    [[74, 0.5], [79, 0.5], [83, 1], [81, 0.5], [79, 0.5], [74, 1]],
    [[71, 1], [74, 1], [79, 2]],
    [[77, 0.5], [74, 0.5], [69, 1], [74, 0.5], [77, 0.5], [81, 1]],
    [[79, 1.5], [77, 0.5], [74, 2]],
    [[76, 0.5], [79, 0.5], [84, 1], [83, 0.5], [81, 0.5], [79, 1]],
    [[76, 1], [74, 1], [72, 1], [0, 1]]
  ];
  /* 마디별 베이스 근음 + 오르간 패드 화음 */
  var BGM_CHORDS = [
    { b: 48, p: [60, 64, 67] }, { b: 48, p: [60, 64, 67] },
    { b: 45, p: [57, 60, 64] }, { b: 45, p: [57, 60, 64] },
    { b: 41, p: [53, 57, 60] }, { b: 41, p: [53, 57, 60] },
    { b: 43, p: [55, 59, 62] }, { b: 43, p: [55, 59, 62] },
    { b: 50, p: [57, 62, 65] }, { b: 50, p: [57, 62, 65] },
    { b: 48, p: [55, 60, 64] }, { b: 43, p: [55, 59, 65] }
  ];

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* 악보 → 시간 순 사건 목록: { beat(박), f(Hz), len(박), voice: 'm' 멜로디 · 'a' 아르페지오 · 'b' 베이스 · 'p' 패드 } */
  function buildScore() {
    var ev = [], bar, beat, note, i, ch, t;
    for (bar = 0; bar < BGM_BARS; bar++) {
      t = bar * 4;
      for (i = 0; i < BGM_MELODY[bar].length; i++) {
        note = BGM_MELODY[bar][i];
        if (note[0]) ev.push({ beat: t, f: hz(note[0]), len: note[1], voice: 'm' });
        t += note[1];
      }
      ch = BGM_CHORDS[bar];
      ev.push({ beat: bar * 4, f: hz(ch.b), len: 1.6, voice: 'b' });
      for (i = 0; i < ch.p.length; i++) {
        ev.push({ beat: bar * 4, f: hz(ch.p[i]), len: 4, voice: 'p' });
      }
      /* 여덟 번째 음표 아르페지오: 화음 세 음을 오르내리는 나긋한 마림바 */
      for (i = 0; i < 8; i++) {
        var order = [0, 1, 2, 1, 0, 1, 2, 1];
        beat = bar * 4 + i * 0.5;
        ev.push({ beat: beat, f: hz(ch.p[order[i]] + (i === 2 || i === 6 ? 12 : 0)), len: 0.42, voice: 'a' });
      }
    }
    ev.sort(function (a, b) { return a.beat - b.beat || (a.voice < b.voice ? -1 : 1); });
    return ev;
  }
  var BGM_SCORE = buildScore();

  /* ---------- 상태 ---------- */
  var ctx = null;
  var master = null;
  var muted = false;
  var bgmBus = null;
  var bgmOn = false;
  var loopTimer = 0;
  var cycleStart = 0;
  var nextIdx = 0;

  function getContext() {
    if (!ctx) {
      var AudioCtx = W && (W.AudioContext || W.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      master.connect(ctx.destination);
    }
    return ctx;
  }

  /* 사용자 동작 안에서만 부른다. 음소거면 AudioContext를 만들지 않는다. */
  function unlock() {
    if (muted) return null;
    var c = getContext();
    if (c && c.state === 'suspended' && c.resume) { try { c.resume(); } catch (e) { /* autoplay policy */ } }
    return c;
  }

  function tone(freq, duration, type, gain, rampTo, delay) {
    if (muted) return;
    var c = getContext();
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

  /* ---------- BGM 합성: 마림바 · 오르간 패드 · 베이스 ---------- */
  function voice(ac, dest, f, at, len, type, vol, attack, decay) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    var tail = Math.max(len, len * (decay || 1));
    var end = at + tail + 0.05;
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    g.gain.setValueAtTime(0.0001, at);
    if (attack > 0) {
      g.gain.exponentialRampToValueAtTime(vol, at + attack);
    } else {
      g.gain.setValueAtTime(vol, at);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, tail));
    o.connect(g);
    g.connect(dest);
    o.start(at);
    o.stop(end);
  }

  /* 마림바: 나무 막대를 톡 두드린 듯 짧게 울리는 사인 + 한 옥타브 위 반짝임 */
  function marimba(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, Math.max(d, 0.22) * 1.5, 'sine', vol, 0.006, 1.0);
    voice(ac, bgmBus, f * 2, at + 0.003, Math.max(d, 0.22) * 0.8, 'triangle', vol * 0.24, 0.005, 1.0);
    voice(ac, bgmBus, f * 4, at + 0.002, 0.09, 'sine', vol * 0.1, 0.004, 1.0);
  }

  /* 오르골/오르간: 부드럽게 부풀었다 잦아드는 패드 */
  function organ(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, d, 'triangle', vol, 0.42, 1.0);
    voice(ac, bgmBus, f * 2, at + 0.01, d * 0.8, 'sine', vol * 0.3, 0.5, 1.0);
  }

  /* 베이스: 낮게 받쳐 주는 둥근 울림 */
  function bass(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, d, 'sine', vol, 0.02, 1.2);
    voice(ac, bgmBus, f / 2, at, d * 0.8, 'sine', vol * 0.4, 0.03, 1.2);
  }

  function playEvent(ac, at, e) {
    var d = e.len * BGM_BEAT;
    if (e.voice === 'm') {
      marimba(ac, at, e.f, d, 0.2);
    } else if (e.voice === 'a') {
      marimba(ac, at, e.f, d, 0.065);
    } else if (e.voice === 'b') {
      bass(ac, at, e.f, d, 0.16);
    } else {
      organ(ac, at, e.f, d, 0.05);
    }
  }

  /* 다음 LOOKAHEAD 구간의 음을 미리 예약한다 */
  function pump() {
    if (!bgmOn || muted || !ctx || !bgmBus) return;
    var ac = ctx, now = ac.currentTime;
    if (cycleStart + BGM_LOOP_SEC < now) {
      /* 탭이 숨겨졌다 돌아오는 등 오래 멈춰 있으면 루프를 지금부터 다시 시작 */
      cycleStart = now + 0.06; nextIdx = 0;
    }
    var guard = 0;
    while (guard < 96) {
      guard += 1;
      if (nextIdx >= BGM_SCORE.length) {
        var nextCycle = cycleStart + BGM_LOOP_SEC;
        if (nextCycle >= now + BGM_LOOKAHEAD) break;
        cycleStart = nextCycle; nextIdx = 0;
        continue;
      }
      var e = BGM_SCORE[nextIdx], t = cycleStart + e.beat * BGM_BEAT;
      if (t >= now + BGM_LOOKAHEAD) break;
      if (t > now - 0.05) {
        try { playEvent(ac, Math.max(t, now + 0.005), e); } catch (err) { /* 한 음 실패해도 루프는 계속 */ }
      }
      nextIdx += 1;
    }
  }

  function startLoop() {
    if (loopTimer) return true;
    if (!bgmOn || muted) return false;     /* 음소거: 컨텍스트를 만들기 전에 멈춘다 */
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

  var Sfx = {
    unlock: function () { unlock(); },

    isMuted: function () { return muted; },

    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) {
        try { master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime); } catch (e) { /* 무시 */ }
      }
      if (muted) {
        stopLoop();
      } else if (bgmOn && !loopTimer && ctx) {
        /* 이미 만들어 둔 컨텍스트가 있으면 이어서, 없으면 다음 사용자 동작에서 */
        startLoop();
      }
      return muted;
    },

    /* 집중용 배경 음악 on/off. 사용자 동작(오프닝 시작하기·시작 버튼·소리 켜기) 안에서만 켠다. */
    bgm: function (on) {
      if (on) {
        if (muted) { bgmOn = false; return false; }     /* 음소거면 AudioContext 생성 0 */
        bgmOn = true;
        return startLoop();
      }
      bgmOn = false;
      stopLoop();
      return false;
    },

    isBgm: function () { return bgmOn; },

    /* A tile lighting up — also heard while a tap is echoed back.
       Each tile has its own pitch; in FEVER a light golden overtone rides on top. */
    tile: function (index, fever) {
      if (muted) return;
      unlock();
      var i = Math.max(0, Math.min(NOTES.length - 1, index | 0));
      var f = NOTES[i];
      tone(f, 0.28, 'sine', 0.34);
      tone(f * 2, 0.14, 'triangle', fever ? 0.1 : 0.04, null, 0.01);
      tone(f * 4, 0.06, 'sine', 0.03, null, 0.02);
      if (fever) tone(f * 1.5, 0.16, 'triangle', 0.06, null, 0.03);
    },

    /* A level cleared: a bright rising major chord with a tiny sparkle on top. */
    clear: function () {
      if (muted) return;
      unlock();
      for (var i = 0; i < CHORD.length; i++) {
        tone(CHORD[i], i === CHORD.length - 1 ? 0.42 : 0.26, 'triangle', 0.26, null, i * 0.075);
      }
      for (var k = 0; k < SPARKLE.length; k++) {
        tone(SPARKLE[k], 0.14, 'sine', 0.07, null, 0.30 + k * 0.06);
      }
    },

    /* A miss: two falling, slightly rough notes. */
    fail: function () {
      if (muted) return;
      unlock();
      tone(311.13, 0.2, 'sawtooth', 0.22, 233.08);
      tone(196.00, 0.34, 'sawtooth', 0.2, 146.83, 0.12);
    },

    /* Entering FEVER (level 5 and up): a short golden arpeggio. */
    fever: function () {
      if (muted) return;
      unlock();
      for (var i = 0; i < FEVER_ARP.length; i++) {
        tone(FEVER_ARP[i], 0.16, 'triangle', 0.2, null, i * 0.07);
        tone(FEVER_ARP[i] * 2, 0.1, 'sine', 0.05, null, i * 0.07 + 0.01);
      }
    },

    /* A brand-new best: a bright fanfare right after the clear chord. */
    newBest: function () {
      if (muted) return;
      unlock();
      for (var i = 0; i < FANFARE.length; i++) {
        tone(FANFARE[i], i === FANFARE.length - 1 ? 0.5 : 0.18, 'triangle', 0.24, null, 0.22 + i * 0.085);
        if (i === FANFARE.length - 1) tone(FANFARE[i] * 1.5, 0.42, 'sine', 0.09, null, 0.22 + i * 0.085 + 0.03);
      }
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
      if (!bgmOn || muted || !ctx) return;
      if (W.document.hidden) {
        if (loopTimer) { clearInterval(loopTimer); loopTimer = 0; }
      } else if (!loopTimer) {
        startLoop();
      }
    });
  }

  return Sfx;
});
