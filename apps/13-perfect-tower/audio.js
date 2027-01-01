/* MonoMint · NO.13 퍼펙트 타워 — Audio engine (v1.4.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.tower.v1);
   this module only follows whatever value game.js hands it.

   Guards (unchanged, and enforced in one place):
   · No AudioContext is created before a user gesture: only unlock()/bgmStart()
     from a click handler (or the first sound effect after one) builds it.
   · While muted, getContext() returns null — nothing is built, nothing sounds.
   · BGM loops only while the tab is visible and the sound is on.

   v1.4.0: a light endless dusk BGM (8-bar, 84 BPM music-box loop over a warm
   pad and bass) played from 시작하기, plus the landing / PERFECT / miss /
   new-best sounds carried over from v1.1.0 and polished. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TowerAudio = factory();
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

  /* ---------- BGM: golden dusk loop ----------
     8 bars of 4/4 at 84 BPM (eighth note = 0.357 s → 22.86 s loop).
     D major pentatonic melody on a music box, a warm triangle pad, a soft
     sine bass, and one high bell sparkle at the end of every bar. */
  var BGM_STEP = 60 / 84 / 2;
  var BGM_STEPS = 64;

  var CHORDS = [
    { bass: 146.83, pad: [293.66, 369.99, 440.00] }, /* D  */
    { bass: 123.47, pad: [246.94, 293.66, 369.99] }, /* Bm */
    { bass: 98.00, pad: [196.00, 246.94, 293.66] },  /* G  */
    { bass: 110.00, pad: [220.00, 277.18, 329.63] }, /* A  */
    { bass: 146.83, pad: [293.66, 369.99, 440.00] }, /* D  */
    { bass: 92.50, pad: [185.00, 220.00, 277.18] },  /* F#m */
    { bass: 98.00, pad: [196.00, 246.94, 293.66] },  /* G  */
    { bass: 110.00, pad: [220.00, 277.18, 329.63] }  /* A  */
  ];

  /* one line per bar, 8 eighth-note slots (0 = rest) */
  var MELODY = [
    [587.33, 0, 440.00, 369.99, 329.63, 0, 369.99, 0],
    [493.88, 0, 369.99, 587.33, 0, 493.88, 0, 440.00],
    [493.88, 0, 587.33, 659.25, 0, 587.33, 493.88, 0],
    [659.25, 0, 554.37, 440.00, 493.88, 0, 440.00, 0],
    [739.99, 0, 659.25, 587.33, 440.00, 0, 369.99, 0],
    [440.00, 0, 369.99, 554.37, 0, 440.00, 493.88, 0],
    [493.88, 0, 587.33, 493.88, 440.00, 0, 369.99, 0],
    [329.63, 0, 440.00, 554.37, 659.25, 0, 440.00, 0]
  ];

  var SHIMMER = { 7: 1174.66, 15: 987.77, 23: 880.00, 31: 659.25, 39: 1174.66, 47: 987.77, 55: 880.00, 63: 659.25 };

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
        voice(ch.bass, bgmNext, 1.25, 'sine', 0.30, null, 0);
        for (var i = 0; i < ch.pad.length; i++) {
          voice(ch.pad[i], bgmNext, 2.1, 'triangle', 0.055, null, (i - 1) * 0.25);
        }
      }
      if (s === 4) voice(ch.bass * 1.5, bgmNext, 0.42, 'sine', 0.10, null, 0);
      var f = MELODY[bar][s];
      if (f) {
        voice(f, bgmNext, 0.62, 'sine', 0.20, null, -0.12);
        voice(f * 2, bgmNext, 0.30, 'triangle', 0.045, null, 0.18);
      }
      var sf = SHIMMER[step];
      if (sf) voice(sf, bgmNext, 0.9, 'sine', 0.06, null, 0.32);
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
    if (muted) return;               /* silent mode: never builds a context */
    unlock();
    if (ctx && ctx.state === 'running' && !bgmTimer) startBgm();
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
          ctx.resume().then(function () { if (bgmOn && !muted) startBgm(); }).catch(function () {});
        } catch (e) { /* old browser */ }
      }
    });
  }

  /* a pentatonic climb: each perfect in a row rings one step higher */
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  /* one root per altitude band: above the clouds, stratosphere, aurora, space */
  var STAGE_ROOTS = [392.00, 440.00, 523.25, 659.25];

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
    getState: function () {
      return { muted: muted, bgm: bgmOn, timer: !!bgmTimer, hasCtx: !!ctx, ctxState: ctx ? ctx.state : 'none' };
    },

    /* 시작하기: a short rising chime */
    go: function () {
      if (muted) return;
      unlock();
      tone(587.33, 0.12, 'triangle', 0.12);
      tone(880.00, 0.16, 'triangle', 0.12, null, 0.08);
      tone(1174.66, 0.24, 'sine', 0.1, null, 0.17);
    },
    /* a clean landing: a chime that climbs with the streak, with a shimmer
       layer once the streak is in FEVER (combo >= 3) */
    perfect: function (combo) {
      if (muted) return;
      unlock();
      var f = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))];
      tone(f, 0.18, 'sine', 0.2);
      tone(f * 1.5, 0.14, 'triangle', 0.06, null, 0.03);
      tone(f * 2, 0.22, 'sine', 0.045, null, 0.01);
      if (combo >= 3) {
        tone(f * 2, 0.12, 'sine', 0.05, null, 0.02);
        tone(f * 3, 0.16, 'triangle', 0.035, null, 0.07);
      }
    },
    /* the slab grew back: a short sparkle */
    grow: function () {
      if (muted) return;
      unlock();
      tone(1318.51, 0.08, 'triangle', 0.07, null, 0.08);
      tone(1760, 0.08, 'triangle', 0.07, null, 0.14);
      tone(2093, 0.14, 'triangle', 0.07, null, 0.2);
    },
    /* a cut (landing off the line): a wooden tok, lower when more was cut */
    cut: function (ratio) {
      if (muted) return;
      unlock();
      var r = Math.max(0, Math.min(1, ratio || 0));
      var f = 150 + 130 * r;
      tone(f, 0.12, 'triangle', 0.22, f * 0.62);
      tone(f * 2.4, 0.05, 'sine', 0.07);
      tone(2200, 0.03, 'square', 0.025, null, 0.005);
    },
    /* a cut just past the PERFECT line: a two-note "so close" sigh */
    soClose: function () {
      if (muted) return;
      unlock();
      tone(440, 0.09, 'triangle', 0.1, 392);
      tone(330, 0.14, 'sine', 0.08, 294, 0.07);
    },
    /* a new altitude band: a rising four-note arpeggio from the band's root */
    stage: function (i) {
      if (muted) return;
      unlock();
      var r = STAGE_ROOTS[Math.max(0, Math.min(STAGE_ROOTS.length - 1, i || 0))];
      tone(r, 0.2, 'triangle', 0.1);
      tone(r * 1.5, 0.2, 'sine', 0.08, null, 0.08);
      tone(r * 2, 0.26, 'sine', 0.09, null, 0.16);
      tone(r * 3, 0.34, 'triangle', 0.05, null, 0.24);
    },
    /* the running floor count just passed the old best: a short fanfare */
    best: function () {
      if (muted) return;
      unlock();
      tone(523.25, 0.11, 'triangle', 0.15);
      tone(659.25, 0.11, 'triangle', 0.15, null, 0.1);
      tone(783.99, 0.13, 'triangle', 0.15, null, 0.2);
      tone(1046.5, 0.34, 'sine', 0.2, null, 0.31);
      tone(1318.51, 0.4, 'triangle', 0.07, null, 0.33);
      tone(1567.98, 0.5, 'sine', 0.06, null, 0.42);
    },
    /* nothing under the slab: a falling whoosh and a crash */
    miss: function () {
      if (muted) return;
      unlock();
      tone(520, 0.5, 'sawtooth', 0.06, 90);
      tone(90, 0.3, 'square', 0.1, 50, 0.42);
    }
  };
});
