/* MonoMint · NO.07 순서 기억 — Audio engine (v1.1.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.seqmem.v1);
   this module only follows whatever value game.js hands it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SeqMemAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* One fixed note per tile, top-left → bottom-right, for every board size
     (3×3 = 9, 4×4 = 16, 5×5 = 25). A pentatonic ladder keeps any random order
     pleasant even when two neighbours repeat. */
  var NOTES = [
    261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99,
    880.00, 987.77, 1046.50, 1174.66, 1318.51, 1396.91, 1567.98, 1760.00, 1975.53,
    2093.00, 2349.32, 2637.02, 2793.83, 3135.96, 3520.00, 3951.07
  ];

  var ctx = null;
  var master = null;
  var muted = false;

  function getContext() {
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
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
    g.gain.setValueAtTime(gain === undefined ? 0.4 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  var Sfx = {
    unlock: unlock,

    isMuted: function () { return muted; },

    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    /* A tile lighting up — also heard while a tap is echoed back. */
    tile: function (index) {
      unlock();
      if (muted) return;
      var i = Math.max(0, Math.min(NOTES.length - 1, index | 0));
      tone(NOTES[i], 0.26, 'sine', 0.38);
    },

    /* A level cleared: two rising notes. */
    clear: function () {
      unlock();
      if (muted) return;
      tone(523.25, 0.14, 'triangle', 0.36);
      tone(783.99, 0.22, 'triangle', 0.42, null, 0.1);
    },

    /* A miss: two falling notes. */
    fail: function () {
      unlock();
      if (muted) return;
      tone(311.13, 0.2, 'sawtooth', 0.22, 233.08);
      tone(196.00, 0.34, 'sawtooth', 0.2, 146.83, 0.12);
    }
  };

  return Sfx;
});
