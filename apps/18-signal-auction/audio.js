/* MonoMint · NO.18 시그널 경매전 — Audio (v1.1.1)
   Web Audio API runtime synthesis only: oscillators and one tiny noise buffer.
   No sound files, 0 dependencies. The mute flag lives in the game's own record
   (monomint.signal.v1); this module only follows the value game.js hands it.

   Guards (enforced in one place, getContext()):
   · No AudioContext is built before the first user gesture (pointerdown /
     keydown / touchstart) — page load and automation never create one.
   · While muted, getContext() returns null: nothing is built, nothing sounds.
   · The BGM loop runs only while the sound is on and the tab is visible; it
     suspends when the tab is hidden and resumes when it comes back.

   v1.1.0: a restrained, tense lounge-jazz BGM (84 BPM swing, 8-bar loop:
   walking upright bass, soft electric-piano chords, brushed ride and a sparse
   vibraphone line over D minor) plus the auction effects — signal received,
   bid tick, bid locked, card flip, win, combo, lose, round end, new best and
   auction over. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SignalAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MASTER_GAIN = 0.26;
  var BGM_LEVEL = 0.9;

  var ctx = null, master = null, bgmGain = null, muted = false, noiseBuf = null;
  var gestureSeen = false;
  var bgmOn = false, bgmTimer = null, bgmNext = 0, bgmStep = 0, hiddenPaused = false;

  /* a gesture is anything a phone or a keyboard can do first */
  if (typeof document !== 'undefined' && document.addEventListener) {
    var markGesture = function () { gestureSeen = true; };
    document.addEventListener('pointerdown', markGesture, { passive: true });
    document.addEventListener('keydown', markGesture);
    document.addEventListener('touchstart', markGesture, { passive: true });
  }

  function getContext() {
    if (muted || !gestureSeen) return null;
    if (!ctx) {
      try {
        var AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.setValueAtTime(MASTER_GAIN, ctx.currentTime);
        master.connect(ctx.destination);
        bgmGain = ctx.createGain();
        bgmGain.gain.setValueAtTime(BGM_LEVEL, ctx.currentTime);
        bgmGain.connect(master);
      } catch (e) { ctx = null; master = null; bgmGain = null; return null; }
    }
    return ctx;
  }

  function ensureNoise() {
    if (!ctx) return null;
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      var seed = 12345;
      for (var i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = ((seed >> 16) & 1) ? 0.5 : -0.5; }
    }
    return noiseBuf;
  }

  function unlock() {
    if (muted || !gestureSeen) return;
    var c = getContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        var p = c.resume();
        if (p && p.then) p.then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* no audio device */ });
      } catch (e) { /* stay silent */ }
    } else if (bgmOn && !hiddenPaused && !bgmTimer) {
      startBgm();
    }
  }

  /* one oscillator note at an absolute time */
  function voice(freq, at, dur, type, gain, rampTo, pan, bus) {
    if (muted || !ctx || !master) return;
    try {
      var dest = bus || master;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, at);
      if (rampTo) { try { osc.frequency.exponentialRampToValueAtTime(Math.max(20, rampTo), at + dur); } catch (e) { /* ignore */ } }
      var pk = (gain === undefined ? 0.3 : gain);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pk), at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      if (pan && ctx.createStereoPanner) {
        var p = ctx.createStereoPanner();
        p.pan.value = pan;
        osc.connect(g); g.connect(p); p.connect(dest);
      } else {
        osc.connect(g); g.connect(dest);
      }
      osc.start(at); osc.stop(at + dur + 0.03);
    } catch (e) { /* the game never stops for sound */ }
  }

  /* one oscillator note now (delay in seconds from now) */
  function tone(freq, dur, type, gain, rampTo, delay) {
    if (muted || !gestureSeen) return;
    var c = getContext();
    if (!c || !master) return;
    voice(freq, c.currentTime + (delay || 0), dur, type, gain, rampTo, 0, master);
  }

  /* pitched noise burst at an absolute time */
  function noiseAt(at, dur, gain, freq, ftype, bus) {
    if (muted || !ctx || !master) return;
    try {
      var buf = ensureNoise();
      if (!buf) return;
      var src = ctx.createBufferSource(); src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = ftype || 'highpass';
      f.frequency.setValueAtTime(freq || 1200, at);
      var g = ctx.createGain();
      g.gain.setValueAtTime(gain === undefined ? 0.2 : gain, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(f); f.connect(g); g.connect(bus || master);
      src.start(at); src.stop(at + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  /* pitched noise burst now (delay in seconds from now) */
  function noise(dur, gain, delay, hp) {
    if (muted || !gestureSeen) return;
    var c = getContext();
    if (!c || !master) return;
    noiseAt(c.currentTime + (delay || 0), dur, gain, hp || 1200, 'highpass', master);
  }

  /* ---------- BGM: restrained lounge-jazz auction loop ----------
     8 bars of 4/4 at 84 BPM, swung eighths (eighth = 0.357 s → ~22.9 s loop).
     D minor ii-V-i colours: a walking upright bass, soft electric-piano
     comping, a brushed ride, a soft low kick and a sparse vibraphone line. */
  var BGM_BPM = 84;
  var BGM_STEP = 60 / BGM_BPM / 2;
  var BGM_STEPS = 64;
  var BGM_SWING = BGM_STEP * 0.28;

  var BGM_CHORDS = [
    { bass: [73.42, 87.31, 110.00, 130.81], ep: [174.61, 220.00, 261.63, 329.63] },   /* Dm9 */
    { bass: [98.00, 116.54, 146.83, 174.61], ep: [233.08, 293.66, 349.23, 440.00] },  /* Gm9 */
    { bass: [65.41, 82.41, 98.00, 116.54], ep: [261.63, 329.63, 392.00, 440.00] },    /* C13 */
    { bass: [87.31, 110.00, 130.81, 164.81], ep: [220.00, 261.63, 329.63, 392.00] },  /* Fmaj9 */
    { bass: [73.42, 110.00, 87.31, 146.83], ep: [174.61, 220.00, 261.63, 329.63] },   /* Dm9 */
    { bass: [58.27, 73.42, 87.31, 110.00], ep: [233.08, 293.66, 349.23, 440.00] },    /* Bb9 */
    { bass: [55.00, 69.30, 82.41, 98.00], ep: [277.18, 329.63, 392.00, 466.16] },     /* A7b9 */
    { bass: [73.42, 87.31, 110.00, 146.83], ep: [174.61, 220.00, 261.63, 329.63] }    /* Dm9 */
  ];

  /* one line per bar, 8 eighth-note slots (0 = rest) — D dorian vibraphone */
  var BGM_MELODY = [
    [0, 587.33, 0, 0, 659.25, 0, 0, 0],
    [0, 0, 783.99, 0, 0, 698.46, 0, 0],
    [0, 0, 0, 659.25, 0, 0, 587.33, 0],
    [880.00, 0, 0, 0, 0, 783.99, 0, 0],
    [0, 587.33, 0, 698.46, 0, 0, 659.25, 0],
    [0, 0, 783.99, 0, 880.00, 0, 0, 0],
    [0, 659.25, 0, 0, 587.33, 0, 554.37, 0],
    [0, 0, 587.33, 0, 0, 0, 0, 0]
  ];

  function ep(key, at, dur, gain) {
    /* soft electric piano: sine body with a quiet triangle overtone */
    voice(key, at, dur, 'sine', gain, null, 0, bgmGain);
    voice(key * 2, at, dur * 0.42, 'triangle', gain * 0.3, null, 0, bgmGain);
  }

  function vibraphone(freq, at, gain) {
    voice(freq, at, 0.95, 'sine', gain, null, ((at * 7) % 3 - 1) * 0.18, bgmGain);
    voice(freq * 4, at, 0.22, 'sine', gain * 0.22, null, 0, bgmGain);
  }

  function stopTimer() {
    if (bgmTimer) {
      if (typeof clearInterval === 'function') clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function scheduleBgm() {
    if (!ctx || ctx.state !== 'running' || muted || !bgmOn || hiddenPaused) { stopTimer(); return; }
    while (bgmNext < ctx.currentTime + 0.4) {
      var step = bgmStep % BGM_STEPS;
      var bar = Math.floor(step / 8), s = step % 8;
      var ch = BGM_CHORDS[bar];
      var at = bgmNext + ((s % 2) ? BGM_SWING : 0);

      /* walking upright bass on the quarter notes */
      if (s % 2 === 0) {
        var bn = ch.bass[s / 2];
        voice(bn, at, 0.56, 'triangle', 0.2, null, 0, bgmGain);
        voice(bn * 2, at, 0.3, 'sine', 0.05, null, 0, bgmGain);
        noiseAt(at, 0.03, 0.02, 900, 'bandpass', bgmGain);
      }
      /* soft kick on 1 and 3 */
      if (s === 0 || s === 4) {
        voice(72, at, 0.2, 'sine', 0.14, 44, 0, bgmGain);
      }
      /* electric-piano comp: a chord on 1, a short stab on the and-of-2 */
      if (s === 0) {
        for (var i = 0; i < ch.ep.length; i++) ep(ch.ep[i], at, 1.35, 0.036);
      }
      if (s === 3) {
        ep(ch.ep[2], at, 0.5, 0.03);
        ep(ch.ep[3], at, 0.5, 0.026);
      }
      /* ride cymbal on every eighth, brushed snare on 2 and 4 */
      noiseAt(at, 0.05, s % 2 ? 0.014 : 0.024, 6200, 'highpass', bgmGain);
      if (s === 2 || s === 6) noiseAt(at, 0.16, 0.045, 1500, 'bandpass', bgmGain);
      /* sparse vibraphone line */
      var f = BGM_MELODY[bar][s];
      if (f) vibraphone(f, at, 0.08);

      bgmNext += BGM_STEP;
      bgmStep++;
    }
  }

  function startBgm() {
    if (bgmTimer || !ctx || ctx.state !== 'running' || muted || !bgmOn || hiddenPaused) return;
    bgmStep = 0;
    bgmNext = ctx.currentTime + 0.08;
    scheduleBgm();
    if (typeof setInterval === 'function') bgmTimer = setInterval(scheduleBgm, 110);
  }

  function bgmStart() {
    bgmOn = true;
    if (muted || !gestureSeen) return;   /* silent mode: never builds a context */
    var c = getContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        var p = c.resume();
        if (p && p.then) p.then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* ignore */ });
      } catch (e) { /* ignore */ }
    } else if (!bgmTimer) {
      startBgm();
    }
  }

  function bgmStop() {
    bgmOn = false;
    stopTimer();
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) {
        hiddenPaused = true;
        stopTimer();
        try { ctx.suspend(); } catch (e) { /* no-op */ }
      } else {
        hiddenPaused = false;
        if (muted) return;
        try {
          ctx.resume().then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* ignore */ });
        } catch (e) { /* old browser */ }
      }
    });
  }

  var S = {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (muted) {
        stopTimer();
        if (ctx) { try { ctx.suspend(); } catch (e) { /* ignore */ } }
      }
      try { if (master && ctx) master.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime); } catch (e) { /* ignore */ }
      if (!muted && bgmOn) {
        var c = getContext();
        if (c) {
          try {
            c.resume().then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* ignore */ });
          } catch (e) { /* ignore */ }
        }
      }
      return muted;
    },
    bgmStart: bgmStart,
    bgmStop: bgmStop,
    getState: function () {
      return {
        muted: muted, bgm: bgmOn, timer: !!bgmTimer, hasCtx: !!ctx,
        ctxState: ctx ? ctx.state : 'none', gesture: gestureSeen, step: bgmStep,
        hidden: hiddenPaused
      };
    },

    /* ---- auction effects ---- */
    tap: function () { unlock(); tone(660, 0.06, 'triangle', 0.08); },

    /* bid dial tick */
    up: function () { unlock(); tone(880, 0.05, 'square', 0.035, 990); },
    down: function () { unlock(); tone(520, 0.05, 'square', 0.035, 440); },

    /* signal received: a new round's cards arrive */
    signal: function () {
      unlock();
      tone(587.33, 0.16, 'sine', 0.09);
      tone(880, 0.24, 'sine', 0.08, null, 0.08);
      tone(1174.66, 0.28, 'sine', 0.035, null, 0.16);
      noise(0.05, 0.04, 0, 5200);
    },

    /* bid locked in */
    lock: function () {
      unlock();
      tone(392, 0.12, 'triangle', 0.14);
      tone(587.33, 0.16, 'triangle', 0.1, null, 0.07);
      noise(0.04, 0.05, 0, 2200);
    },

    /* a bid tile flips open */
    flip: function (i) {
      unlock();
      tone(500 + (i || 0) * 70, 0.08, 'triangle', 0.1, 760 + (i || 0) * 70);
      noise(0.03, 0.04, 0, 3200);
    },

    /* you won the card */
    win: function () {
      unlock();
      tone(1046.5, 0.12, 'square', 0.05);
      tone(1318.51, 0.16, 'triangle', 0.06, null, 0.04);
      tone(1567.98, 0.2, 'square', 0.05, null, 0.08);
    },

    /* a set or run landed */
    combo: function () {
      unlock();
      [783.99, 987.77, 1174.66, 1567.98].forEach(function (f, i) { tone(f, 0.24, 'sine', 0.09, null, i * 0.06); });
    },

    /* you lost the round */
    lose: function () {
      unlock();
      tone(392, 0.2, 'triangle', 0.085, 311.13);
      tone(311.13, 0.3, 'triangle', 0.075, 233.08, 0.16);
    },

    /* round closed */
    roundEnd: function () {
      unlock();
      tone(523.25, 0.1, 'triangle', 0.085);
      tone(659.25, 0.12, 'triangle', 0.075, null, 0.08);
      tone(783.99, 0.2, 'sine', 0.065, null, 0.16);
      noise(0.12, 0.04, 0, 3000);
    },

    /* new personal best */
    best: function () {
      unlock();
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
        tone(f, i === 4 ? 0.34 : 0.12, 'triangle', 0.11, null, i * 0.09);
      });
      tone(1567.98, 0.5, 'sine', 0.07, null, 0.5);
      noise(0.2, 0.05, 0.42, 4200);
    },

    /* auction over: good = podium finish */
    end: function (good) {
      unlock();
      if (good) {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.12, null, i * 0.12); });
        tone(1567.98, 0.6, 'sine', 0.1, null, 0.5);
      } else {
        tone(330, 0.24, 'triangle', 0.1, 247); tone(247, 0.36, 'triangle', 0.08, 196, 0.2);
      }
    }
  };

  return S;
});
