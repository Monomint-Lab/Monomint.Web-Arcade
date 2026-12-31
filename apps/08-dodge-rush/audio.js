/* MonoMint · NO.08 닷지 러시 — Audio engine (v1.5.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.dodgerush.v1);
   this module only follows whatever value game.js hands it.

   v1.3.0 added the graze zip, combo pluck, FEVER riser and tail, new-record
   fanfare, stage chime, smash and countdown ticks on top of the orb / shield /
   block / crash / whoosh tones.
   v1.5.0 adds a driving, punchy infinite-loop BGM (A minor, 128 BPM, 8 bars =
   32 beats = 15 s: pulsing 8th-note bass, 16th-note arp, square lead, soft
   kick and hat ticks) and hardens the sound guards:
   - no AudioContext is ever created before a user gesture, and none while muted;
   - muting stops the loop at once; unmuting only reuses an existing context;
   - a hidden tab pauses the loop and the loop picks up when the tab returns. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DodgeAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = (typeof window !== 'undefined') ? window : null;

  /* ---------- BGM: A 단조 드라이빙 루프 (128 BPM, 8마디 = 32박 = 15초) ---------- */
  var BGM_BPM = 128;
  var BGM_BEAT = 60 / BGM_BPM;      /* 한 박(4분음표)의 길이(초) = 0.46875 */
  var BGM_BARS = 8;
  var BGM_BEATS = BGM_BARS * 4;     /* 32박 = 15초 무한 루프 */
  var BGM_LOOP_SEC = BGM_BEATS * BGM_BEAT;
  var BGM_LOOKAHEAD = 0.3;
  var BGM_TICK_MS = 90;
  var BGM_BUS = 0.55;               /* BGM 버스 게인 — 효과음보다 낮게 깔린다 */

  /* 8마디 리드 멜로디 [midi, 박]. 마디마다 합이 4박. Am | Am | F | F | C | C | G | E */
  var BGM_MELODY = [
    [[69, 0.5], [72, 0.5], [76, 0.5], [81, 0.5], [79, 0.5], [76, 0.5], [72, 0.5], [76, 0.5]],
    [[69, 0.25], [72, 0.25], [76, 0.5], [81, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [76, 0.5], [71, 0.5]],
    [[65, 0.5], [69, 0.5], [72, 0.5], [77, 0.5], [76, 0.5], [72, 0.5], [69, 0.5], [72, 0.5]],
    [[65, 0.25], [69, 0.25], [72, 0.5], [77, 0.5], [74, 0.5], [72, 0.5], [69, 0.5], [67, 0.5], [69, 0.5]],
    [[64, 0.5], [67, 0.5], [72, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [67, 0.5], [72, 0.5]],
    [[64, 0.25], [67, 0.25], [72, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [76, 0.5]],
    [[62, 0.5], [67, 0.5], [71, 0.5], [74, 0.5], [79, 0.5], [77, 0.5], [76, 0.5], [74, 0.5]],
    [[64, 0.5], [68, 0.5], [71, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [68, 0.5], [71, 0.5]]
  ];
  /* 마디별 베이스 근음과 아르페지오 화음(3음) */
  var BGM_CHORDS = [
    { b: 45, p: [57, 60, 64] },   /* Am  A2 · A3 C4 E4 */
    { b: 45, p: [57, 60, 64] },
    { b: 41, p: [53, 57, 60] },   /* F   F2 · F3 A3 C4 */
    { b: 41, p: [53, 57, 60] },
    { b: 48, p: [60, 64, 67] },   /* C   C3 · C4 E4 G4 */
    { b: 48, p: [60, 64, 67] },
    { b: 43, p: [55, 59, 62] },   /* G   G2 · G3 B3 D4 */
    { b: 40, p: [52, 56, 59] }    /* E   E2 · E3 G#3 B3 */
  ];

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* 악보 → 시간 순 사건 목록
     voice: 'm' 리드 · 'a' 16분 아르페지오 · 'b' 8분 베이스 · 'k' 킥 · 'h' 햇 */
  function buildScore() {
    var ev = [], bar, beat, note, i, ch, t, order, step;
    order = [0, 1, 2, 1, 0, 1, 2, 1];
    for (bar = 0; bar < BGM_BARS; bar++) {
      t = bar * 4;
      for (i = 0; i < BGM_MELODY[bar].length; i++) {
        note = BGM_MELODY[bar][i];
        if (note[0]) ev.push({ beat: t, f: hz(note[0]), len: note[1], voice: 'm' });
        t += note[1];
      }
      ch = BGM_CHORDS[bar];
      /* 8분 베이스: 근음 · 근음 · 옥타브 위 · 근음 */
      for (i = 0; i < 8; i++) {
        var oct = (i === 2 || i === 6) ? 12 : 0;
        ev.push({ beat: bar * 4 + i * 0.5, f: hz(ch.b + oct), len: 0.42, voice: 'b' });
      }
      /* 16분 아르페지오: 화음 세 음을 오르내리는 짧은 플럭 */
      for (i = 0; i < 16; i++) {
        step = order[i % 8];
        ev.push({ beat: bar * 4 + i * 0.25, f: hz(ch.p[step] + 12 + ((i % 8 === 3 || i % 8 === 7) ? 12 : 0)), len: 0.22, voice: 'a' });
      }
      /* 킥: 1 · 3박, 햇: 8분 홀수 박 + 16분 고스트 */
      ev.push({ beat: bar * 4, f: 150, len: 0.16, voice: 'k' });
      ev.push({ beat: bar * 4 + 2, f: 150, len: 0.16, voice: 'k' });
      for (i = 0; i < 8; i++) {
        ev.push({ beat: bar * 4 + i * 0.5, f: 7200, len: 0.06, voice: 'h' });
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
  var noiseBuf = null;

  function getContext() {
    if (!ctx) {
      try {
        var AudioCtx = W && (W.AudioContext || W.webkitAudioContext);
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; return null; }
    }
    return ctx;
  }

  /* 사용자 동작 안에서만 부른다. 음소거면 AudioContext를 만들지 않는다. */
  function unlock() {
    if (muted) return null;
    var c = getContext();
    if (c && c.state === 'suspended' && c.resume) {
      try {
        var p = c.resume();
        if (p && p.catch) p.catch(function () { /* no audio device: stay silent */ });
      } catch (e) { /* no audio device: stay silent */ }
    }
    return c;
  }

  function tone(freq, duration, type, gain, rampTo, delay) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    try {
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
    } catch (e) { /* the game never stops for sound */ }
  }

  /* ---------- BGM 합성: 리드 · 아르페지오 · 베이스 · 킥 · 햇 ---------- */
  function voice(dest, f, at, len, type, vol, attack, slideTo) {
    if (!ctx) return;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    var end = at + Math.max(len, 0.04) + 0.04;
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), at + len);
    g.gain.setValueAtTime(0.0001, at);
    if (attack > 0) g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + attack);
    else g.gain.setValueAtTime(Math.max(0.0002, vol), at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, len));
    o.connect(g);
    g.connect(dest);
    o.start(at);
    o.stop(end);
  }

  function hatBuffer(c) {
    if (noiseBuf || !c.createBuffer) return noiseBuf;
    try {
      var len = Math.floor((c.sampleRate || 44100) * 0.3);
      noiseBuf = c.createBuffer(1, len, c.sampleRate || 44100);
      var d = noiseBuf.getChannelData(0);
      var seed = 2463534242;
      for (var i = 0; i < len; i++) {
        seed = (seed * 16807) % 2147483647;
        d[i] = (seed / 1073741824) - 1;
      }
    } catch (e) { noiseBuf = null; }
    return noiseBuf;
  }

  function hat(c, at, len, vol) {
    try {
      var buf = hatBuffer(c);
      if (!buf || !c.createBufferSource) return;
      var src = c.createBufferSource();
      src.buffer = buf;
      var f = c.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.setValueAtTime(6800, at);
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, vol), at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      src.connect(f);
      f.connect(g);
      g.connect(bgmBus);
      src.start(at);
      src.stop(at + len + 0.02);
    } catch (e) { /* one hat failure never stops the loop */ }
  }

  function playEvent(c, at, e) {
    var d = e.len * BGM_BEAT;
    if (e.voice === 'm') {
      voice(bgmBus, e.f, at, Math.max(d, 0.12), 'triangle', 0.15, 0.006);
      voice(bgmBus, e.f * 2, at + 0.002, Math.max(d, 0.12) * 0.7, 'square', 0.032, 0.004);
    } else if (e.voice === 'a') {
      voice(bgmBus, e.f, at, Math.max(d, 0.1), 'triangle', 0.052, 0.004);
      voice(bgmBus, e.f * 2, at + 0.001, 0.08, 'sine', 0.018, 0.003);
    } else if (e.voice === 'b') {
      voice(bgmBus, e.f, at, Math.max(d, 0.16), 'triangle', 0.16, 0.008);
      voice(bgmBus, e.f / 2, at, Math.max(d, 0.16) * 0.9, 'sine', 0.075, 0.012);
    } else if (e.voice === 'k') {
      voice(bgmBus, 150, at, 0.14, 'sine', 0.19, 0.002, 48);
    } else if (e.voice === 'h') {
      hat(c, at, 0.035, 0.05);
    }
  }

  /* 다음 LOOKAHEAD 구간의 음을 미리 예약한다 */
  function pump() {
    if (!bgmOn || muted || !ctx || !bgmBus) return;
    var ac = ctx;
    if (ac.state && ac.state !== 'running') return;
    var now = ac.currentTime;
    if (cycleStart + BGM_LOOP_SEC < now) {
      /* 탭이 숨겨졌다 돌아오는 등 오래 멈춰 있으면 루프를 지금부터 다시 시작 */
      cycleStart = now + 0.06; nextIdx = 0;
    }
    var guard = 0;
    while (guard < 120) {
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

    /* 닷지 러시 드라이빙 배경 음악 on/off. 사용자 동작(오프닝 시작하기·시작 버튼·소리 켜기) 안에서만 켠다. */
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

    isBgm: function () { return !!(bgmOn && !muted && loopTimer); },

    /* An orb collected: one short bright ping (a touch brighter in FEVER). */
    orb: function (feverOn) {
      if (muted) return;
      unlock();
      if (feverOn) {
        tone(987.77, 0.09, 'triangle', 0.26);
        tone(1479.98, 0.12, 'sine', 0.16, null, 0.045);
      } else {
        tone(880, 0.1, 'sine', 0.3);
        tone(1318.51, 0.12, 'sine', 0.16, null, 0.045);
      }
    },

    /* A shield picked up: two rising notes. */
    shield: function () {
      if (muted) return;
      unlock();
      tone(659.25, 0.1, 'triangle', 0.28);
      tone(987.77, 0.18, 'triangle', 0.3, null, 0.08);
    },

    /* A barrier broken by the shield: one dull crack, no drama. */
    block: function () {
      if (muted) return;
      unlock();
      tone(196, 0.16, 'square', 0.16, 110);
    },

    /* A barrier shattered during FEVER: punchy crack plus a golden sparkle. */
    smash: function () {
      if (muted) return;
      unlock();
      tone(240, 0.12, 'square', 0.16, 90);
      tone(1318.51, 0.12, 'triangle', 0.12, null, 0.03);
      tone(1975.53, 0.16, 'sine', 0.09, null, 0.07);
    },

    /* A graze: a quick bright zip; the pitch climbs a little with the chain,
       and in FEVER it doubles with a shimmer on top. */
    graze: function (chain, feverOn) {
      if (muted) return;
      unlock();
      var step = Math.min(10, Math.max(0, (chain || 1) - 1));
      var f = 1174.66 * Math.pow(1.0595, step);
      tone(f, 0.06, 'triangle', 0.14, f * 1.5);
      tone(f * 2, 0.09, 'sine', feverOn ? 0.12 : 0.07, null, 0.04);
      if (feverOn) tone(f * 3, 0.12, 'sine', 0.06, null, 0.08);
    },

    /* Graze milestone / orb combo: a plucked note that climbs with the chain. */
    combo: function (n) {
      if (muted) return;
      unlock();
      var step = Math.min(12, Math.max(0, Math.floor((n || 3) / 2) - 1));
      var f = 659.25 * Math.pow(1.0595, step * 2);
      tone(f, 0.09, 'triangle', 0.12);
      tone(f * 1.5, 0.12, 'sine', 0.07, null, 0.05);
    },

    /* FEVER starts: a fast rising arpeggio with a warm chord on top. */
    fever: function () {
      if (muted) return;
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], i === seq.length - 1 ? 0.32 : 0.1, 'triangle', 0.14, null, i * 0.06);
      }
      tone(783.99, 0.42, 'sine', 0.09, null, 0.34);
      tone(1046.5, 0.42, 'sine', 0.07, null, 0.34);
    },

    /* FEVER ends: two soft falling notes so the player feels it drop off. */
    feverEnd: function () {
      if (muted) return;
      unlock();
      tone(783.99, 0.14, 'triangle', 0.1);
      tone(523.25, 0.22, 'sine', 0.09, null, 0.1);
    },

    /* A new record passed mid-run: a short ascending fanfare. */
    newBest: function () {
      if (muted) return;
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], i === seq.length - 1 ? 0.34 : 0.11, 'triangle', 0.13, null, i * 0.085);
      }
      tone(1567.98, 0.42, 'sine', 0.07, null, 0.42);
    },

    /* Stage up: a two-note chime — the board gets wider and a new neon tone. */
    stage: function () {
      if (muted) return;
      unlock();
      tone(392, 0.26, 'sine', 0.1);
      tone(587.33, 0.36, 'triangle', 0.1, null, 0.12);
    },

    /* Countdown: 3·2·1 ticks and the go note. */
    count: function (go) {
      if (muted) return;
      unlock();
      if (go) tone(880, 0.22, 'triangle', 0.14, 1174.66);
      else tone(440, 0.1, 'triangle', 0.1);
    },

    /* The run ends: a low thud. */
    crash: function () {
      if (muted) return;
      unlock();
      tone(160, 0.32, 'sawtooth', 0.26, 70);
      tone(96, 0.4, 'sine', 0.22, 60, 0.02);
    },

    /* A lane change: a very short, low whoosh. */
    whoosh: function () {
      if (muted) return;
      unlock();
      tone(300, 0.07, 'triangle', 0.09, 190);
    },

    /* 읽기 전용 BGM 정보 (QA·검증용) */
    BGM: Object.freeze({
      BPM: BGM_BPM, BEAT: BGM_BEAT, BARS: BGM_BARS, BEATS: BGM_BEATS, LOOP_SEC: BGM_LOOP_SEC, BUS: BGM_BUS
    }),
    bgmScore: function () {
      return BGM_SCORE.map(function (e) { return { beat: e.beat, f: e.f, len: e.len, voice: e.voice }; });
    },
    _reset: function () {
      stopLoop(); bgmOn = false; muted = false; ctx = null; master = null; bgmBus = null; noiseBuf = null;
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
