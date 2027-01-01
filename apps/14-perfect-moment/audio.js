/* MonoMint · NO.14 딱 맞는 순간 — Audio engine (v1.3.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.moment.v1);
   this module only follows whatever value game.js hands it.

   Guards (all in one place):
   · No AudioContext is created before a user gesture: only unlock()/bgmStart()
     called from a click handler (or the first sound effect after one) builds it.
   · While muted, getContext() returns null — nothing is built, nothing sounds.
   · BGM loops only while a round runs and the tab is visible; leaving the tab
     suspends the context and coming back resumes the loop from where it was.

   v1.1.0 adds the rhythm layer: a quarter-lap beat tick (brighter in FEVER),
   a chord + climbing scale on PERFECT, a FEVER rise, a mood-up blip and a
   NEW BEST fanfare.

   v1.3.0 adds the round BGM: a clear, tense clockwork loop (8 bars at 116 BPM,
   A minor: plucked arpeggio, soft pulse bass, a tick-tock clock and a light
   pad; a brighter counter-arpeggio joins in FEVER), plus a "so close" sound
   for a MISS just outside the green. Every effect stays short and quiet so
   repeated hits never pile up into noise. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MomentAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var bgmOn = false;
  var bgmTimer = null;
  var bgmNext = 0;
  var bgmStep = 0;
  var bgmFever = false;
  var hiddenPaused = false;

  var MASTER_GAIN = 0.3;

  function getContext() {
    if (muted) return null;
    if (!ctx) {
      var AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.setValueAtTime(MASTER_GAIN, ctx.currentTime);
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; return null; }
    }
    return ctx;
  }

  function unlock() {
    if (muted) return;
    var c = getContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        c.resume().then(function () { if (bgmOn && !muted) startBgm(); }).catch(function () {});
      } catch (e) { /* old browser */ }
    } else if (bgmOn && !muted) {
      startBgm();
    }
  }

  /* absolute-time voice (used by the BGM scheduler) */
  function voice(freq, at, dur, type, gain, slideTo, pan) {
    if (muted || !ctx || !master) return;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain === undefined ? 0.2 : gain), at + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    if (pan && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner();
      p.pan.value = pan;
      osc.connect(g); g.connect(p); p.connect(master);
    } else {
      osc.connect(g); g.connect(master);
    }
    osc.start(at);
    osc.stop(at + dur + 0.03);
  }

  /* delay-based voice (used by the one-shot effects) */
  function tone(freq, duration, type, gain, rampTo, delay) {
    if (muted) return;
    var c = getContext();
    if (!c) return;
    voice(freq, c.currentTime + (delay || 0), duration, type, gain, rampTo, 0);
  }

  /* a short filtered noise puff (for the MISS thud and the FEVER shimmer) */
  function noise(duration, gain, delay, highpass) {
    if (muted) return;
    var c = getContext();
    if (!c || !master || !c.createBuffer) return;
    var len = Math.max(1, Math.floor(c.sampleRate * duration));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter ? c.createBiquadFilter() : null;
    var g = c.createGain();
    var at = c.currentTime + (delay || 0);
    g.gain.setValueAtTime(gain === undefined ? 0.1 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    if (f) {
      f.type = highpass ? 'highpass' : 'lowpass';
      f.frequency.setValueAtTime(highpass || 800, at);
      src.connect(f);
      f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(master);
    src.start(at);
    src.stop(at + duration + 0.02);
  }

  /* ---------- BGM: clear, tense clockwork loop ----------
     8 bars of 4/4 at 116 BPM (eighth note ≈ 0.2586 s → 16.55 s loop).
     A minor, one chord a bar (Am F C G | Am F Dm E): a plucked eighth-note
     arpeggio, a soft pulse bass, a tick-tock clock on every quarter, a light
     pad under each bar and a high bell at the end of the bar. In FEVER a
     brighter counter-arpeggio and a faster clock join in. */
  var BGM_STEP = 60 / 116 / 2;
  var BGM_STEPS = 64;

  var CHORDS = [
    { bass: 110.00, pad: [220.00, 261.63, 329.63] },  /* Am */
    { bass: 87.31, pad: [174.61, 220.00, 261.63] },   /* F  */
    { bass: 130.81, pad: [261.63, 329.63, 392.00] },  /* C  */
    { bass: 98.00, pad: [196.00, 246.94, 293.66] },   /* G  */
    { bass: 110.00, pad: [220.00, 261.63, 329.63] },  /* Am */
    { bass: 87.31, pad: [174.61, 220.00, 261.63] },   /* F  */
    { bass: 146.83, pad: [174.61, 220.00, 293.66] },  /* Dm */
    { bass: 82.41, pad: [164.81, 207.65, 246.94] }    /* E  */
  ];

  /* one line per bar, 8 eighth-note slots (0 = rest) */
  var MELODY = [
    [440.00, 523.25, 659.25, 523.25, 440.00, 523.25, 659.25, 493.88],
    [349.23, 440.00, 523.25, 440.00, 349.23, 440.00, 523.25, 659.25],
    [523.25, 659.25, 783.99, 659.25, 523.25, 659.25, 783.99, 587.33],
    [392.00, 493.88, 587.33, 493.88, 392.00, 493.88, 587.33, 739.99],
    [440.00, 523.25, 659.25, 523.25, 440.00, 523.25, 783.99, 659.25],
    [349.23, 440.00, 523.25, 440.00, 349.23, 440.00, 523.25, 659.25],
    [587.33, 698.46, 880.00, 698.46, 587.33, 698.46, 880.00, 659.25],
    [329.63, 415.30, 493.88, 415.30, 329.63, 415.30, 493.88, 587.33]
  ];

  var BELL = { 7: 1318.51, 15: 1046.50, 23: 1567.98, 31: 1174.66, 39: 1318.51, 47: 1046.50, 55: 1760.00, 63: 987.77 };

  function stopTimer() {
    if (bgmTimer) {
      if (typeof clearInterval === 'function') clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function scheduleBgm() {
    if (!ctx || ctx.state !== 'running' || muted || !bgmOn || hiddenPaused) { stopTimer(); return; }
    while (bgmNext < ctx.currentTime + 0.35) {
      var step = bgmStep % BGM_STEPS;
      var bar = Math.floor(step / 8);
      var s = step % 8;
      var ch = CHORDS[bar];
      if (s === 0) {
        /* pulse bass + light pad at the head of each bar */
        voice(ch.bass, bgmNext, 1.0, 'sine', 0.26, null, 0);
        voice(ch.bass * 2, bgmNext, 0.32, 'triangle', 0.045, null, 0);
        for (var i = 0; i < ch.pad.length; i++) {
          voice(ch.pad[i], bgmNext, 1.9, 'triangle', 0.032, null, (i - 1) * 0.28);
        }
      }
      if (s === 4) voice(ch.bass * 1.5, bgmNext, 0.32, 'sine', 0.11, null, 0);
      /* the plucked arpeggio */
      var f = MELODY[bar][s];
      voice(f, bgmNext, 0.21, 'triangle', 0.10, null, -0.14);
      voice(f * 2, bgmNext, 0.11, 'sine', 0.028, null, 0.2);
      /* tick-tock clock: a quiet tick on the off-beat, a tock on the beat */
      if (s % 2 === 0) voice(1760.00, bgmNext, 0.022, 'square', 0.012, null, 0.12);
      else voice(2349.32, bgmNext, 0.018, 'sine', 0.016, null, -0.12);
      if (bgmFever) {
        /* FEVER: a bright counter-arpeggio and a faster clock */
        voice(f * 1.5, bgmNext + BGM_STEP * 0.5, 0.10, 'sine', 0.05, null, 0.26);
        voice(2637.02, bgmNext + BGM_STEP * 0.5, 0.016, 'sine', 0.014, null, 0);
        if (s === 0) voice(ch.bass * 4, bgmNext, 0.24, 'sine', 0.035, null, 0);
      }
      var bf = BELL[step];
      if (bf) voice(bf, bgmNext, 0.7, 'sine', 0.05, null, 0.3);
      bgmNext += BGM_STEP;
      bgmStep++;
    }
  }

  function startBgm() {
    if (bgmTimer || !ctx || ctx.state !== 'running' || muted || !bgmOn || hiddenPaused) return;
    bgmNext = ctx.currentTime + 0.06;
    scheduleBgm();
    if (typeof setInterval === 'function') bgmTimer = setInterval(scheduleBgm, 110);
  }

  function bgmStart() {
    bgmOn = true;
    if (muted) return;               /* silent mode: never builds a context */
    unlock();
    if (ctx && ctx.state === 'running' && !bgmTimer) startBgm();
  }

  function bgmStop() {
    bgmOn = false;
    stopTimer();
  }

  function bgmSetFever(on) {
    bgmFever = !!on;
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
          ctx.resume().then(function () { if (bgmOn && !muted) startBgm(); }).catch(function () {});
        } catch (e) { /* old browser */ }
      }
    });
  }

  /* a pentatonic climb: each hit in a combo rings one step higher */
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  /* major triad tones above each scale step for the PERFECT chord */
  var FIFTH = 1.4983, MAJOR3 = 1.2599;

  function stepFreq(combo) {
    var idx = SCALE.length ? Math.min(SCALE.length - 1, Math.max(0, combo - 1)) : 0;
    return SCALE[idx];
  }

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime);
      if (muted) stopTimer();
      else if (bgmOn && ctx && ctx.state === 'running') startBgm();
      return muted;
    },
    bgmStart: bgmStart,
    bgmStop: bgmStop,
    bgmFever: bgmSetFever,
    getState: function () {
      return { muted: muted, bgm: bgmOn, timer: !!bgmTimer, hasCtx: !!ctx,
               ctxState: ctx ? ctx.state : 'none', fever: bgmFever, step: bgmStep };
    },

    go: function () { unlock(); tone(659.25, 0.12, 'triangle', 0.12); tone(987.77, 0.18, 'triangle', 0.12, null, 0.09); },

    /* the beat: once every quarter lap, a soft wooden tick; brighter in FEVER */
    tick: function (fever) {
      if (muted) return;
      var c = getContext();
      if (!c) return;
      if (fever) {
        tone(1318.51, 0.035, 'triangle', 0.035);
        tone(1975.53, 0.025, 'sine', 0.018, null, 0.012);
      } else {
        tone(880, 0.032, 'triangle', 0.024);
      }
    },

    /* PERFECT: a chord around the climbing scale step, plus a sparkle in FEVER */
    perfect: function (combo, fever) {
      unlock();
      var f = stepFreq(combo);
      tone(f, 0.18, 'sine', 0.2);
      tone(f * MAJOR3, 0.14, 'triangle', 0.085, null, 0.01);
      tone(f * FIFTH, 0.16, 'triangle', 0.075, null, 0.03);
      if (fever) {
        tone(f * 2, 0.12, 'sine', 0.06, null, 0.05);
        noise(0.22, 0.03, 0, 5200);
      }
    },

    /* GOOD: one soft step lower, no sparkle */
    good: function (combo) {
      unlock();
      var f = stepFreq(combo) / 2;
      tone(f, 0.12, 'triangle', 0.16);
      tone(f * 1.5, 0.1, 'sine', 0.05, null, 0.02);
    },

    /* a MISS just outside the green: a short "so close" sigh */
    near: function () {
      unlock();
      tone(415.30, 0.085, 'triangle', 0.09, 349.23);
      tone(293.66, 0.15, 'sine', 0.075, 246.94, 0.07);
    },

    miss: function () {
      unlock();
      tone(220, 0.24, 'sawtooth', 0.085, 110);
      noise(0.12, 0.05, 0, 0);
    },

    /* FEVER starts: a quick rising sweep into a bright chord */
    feverStart: function () {
      unlock();
      tone(523.25, 0.26, 'triangle', 0.13, 1046.5);
      tone(783.99, 0.18, 'sine', 0.09, null, 0.12);
      tone(1046.5, 0.22, 'triangle', 0.08, null, 0.2);
      noise(0.3, 0.035, 0.05, 4200);
    },

    /* background mood steps up (hits 5 / 10 / 15): two-note blip that climbs with the level */
    moodUp: function (level) {
      unlock();
      var base = 440 * Math.pow(2, Math.max(0, (level || 2) - 2) / 12);
      tone(base, 0.09, 'triangle', 0.08);
      tone(base * 1.5, 0.14, 'triangle', 0.09, null, 0.07);
    },

    /* live or final NEW BEST: a short fanfare */
    newBest: function () {
      unlock();
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], i === notes.length - 1 ? 0.34 : 0.14, 'triangle', 0.14, null, i * 0.085);
        tone(notes[i] * 2, 0.1, 'sine', 0.045, null, i * 0.085 + 0.01);
      }
      noise(0.35, 0.03, 0.22, 5600);
    },

    end: function () {
      unlock();
      tone(783.99, 0.14, 'triangle', 0.12);
      tone(659.25, 0.14, 'triangle', 0.12, null, 0.12);
      tone(523.25, 0.3, 'triangle', 0.12, null, 0.24);
    }
  };
});
