/* MonoMint · NO.12 너만 다름 — Audio engine (v2.0.1)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.oddcolor.v1);
   this module only follows whatever value game.js hands it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OddColorAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;

  function getContext() {
    if (!ctx) {
      var AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      master.connect(ctx.destination);
    }
    return ctx;
  }

  function unlock() {
    var c = getContext();
    if (c && c.state === 'suspended') c.resume();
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
    /* a 12ms fade-in takes the click off the front of every tone */
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain === undefined ? 0.4 : gain, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  /* a bright pop scale: each find climbs one step, then wraps */
  var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];
  /* fever arpeggio: a quick major climb */
  var FEVER = [783.99, 987.77, 1174.66, 1567.98];
  /* new-record fanfare */
  var RECORD = [1046.5, 1318.51, 1567.98, 2093, 2637.02];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    /* 3·2·1: short blips, GO: a higher one */
    count: function () { unlock(); tone(587.33, 0.1, 'triangle', 0.12); },
    go: function () { unlock(); tone(1174.66, 0.2, 'triangle', 0.14); },
    /* the odd tile found: a bubbly pop that climbs with the level;
       with a combo running, a light overtone rides on top */
    found: function (level, combo) {
      unlock();
      var f = SCALE[Math.max(0, level - 1) % SCALE.length];
      tone(f, 0.13, 'sine', 0.17, f * 1.25);
      tone(f * 2, 0.1, 'sine', 0.035, null, 0.04);
      if (combo >= 2) tone(f * 1.5, 0.1, 'sine', 0.035, null, 0.02);
    },
    /* a combo carrying on: a quick rising two-note blip, climbing with n */
    combo: function (n) {
      unlock();
      var step = Math.min(6, Math.max(0, (n || 2) - 2));
      var base = 880 * Math.pow(1.06, step);
      tone(base, 0.09, 'sine', 0.065, null, 0);
      tone(base * 1.25, 0.09, 'sine', 0.07, null, 0.055);
    },
    /* entering FEVER: a bright arpeggio */
    fever: function () {
      unlock();
      for (var i = 0; i < FEVER.length; i++) {
        tone(FEVER[i], 0.12, 'square', 0.06, null, i * 0.055);
        tone(FEVER[i] * 2, 0.1, 'sine', 0.05, null, i * 0.055 + 0.02);
      }
      tone(1975.53, 0.28, 'sine', 0.07, null, 0.24);
    },
    /* every 10 found: a little fanfare */
    bonus: function () {
      unlock();
      tone(659.25, 0.09, 'square', 0.07, null, 0);
      tone(880, 0.09, 'square', 0.07, null, 0.08);
      tone(1318.51, 0.2, 'square', 0.07, null, 0.16);
    },
    /* a wrong tile: a low, round "bup-bum" */
    wrong: function () { unlock(); tone(233.08, 0.14, 'sine', 0.16, 196); tone(174.61, 0.18, 'sine', 0.14, null, 0.08); },
    /* the last five seconds: a tick that climbs a step as time runs low */
    tick: function (sec) {
      unlock();
      var f = 900 + (5 - Math.min(5, Math.max(1, sec || 5))) * 70;
      tone(f, 0.04, 'square', 0.05);
    },
    /* a new personal best: a quick rising fanfare */
    record: function () {
      unlock();
      for (var i = 0; i < RECORD.length; i++) {
        tone(RECORD[i], 0.18, 'triangle', 0.09, null, 0.36 + i * 0.08);
      }
    },
    /* time up */
    end: function () {
      unlock();
      tone(523.25, 0.16, 'triangle', 0.12, null, 0);
      tone(392, 0.16, 'triangle', 0.12, null, 0.14);
      tone(261.63, 0.4, 'triangle', 0.12, null, 0.28);
    }
  };
});
