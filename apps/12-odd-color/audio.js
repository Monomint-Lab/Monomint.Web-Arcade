/* MonoMint · NO.12 다른 색 찾기 — Audio engine (v1.0.0)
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
    g.gain.setValueAtTime(gain === undefined ? 0.4 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  /* a bright pop scale: each find climbs one step, then wraps */
  var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];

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
    /* the odd tile found: a bubbly pop that climbs with the level */
    found: function (level) {
      unlock();
      var f = SCALE[Math.max(0, level - 1) % SCALE.length];
      tone(f, 0.09, 'sine', 0.2, f * 1.6);
      tone(f * 2, 0.08, 'triangle', 0.06, null, 0.04);
    },
    /* every 10 found: a little fanfare */
    bonus: function () {
      unlock();
      tone(659.25, 0.09, 'square', 0.07, null, 0);
      tone(880, 0.09, 'square', 0.07, null, 0.08);
      tone(1318.51, 0.2, 'square', 0.07, null, 0.16);
    },
    /* a wrong tile: a flat bonk */
    wrong: function () { unlock(); tone(160, 0.16, 'square', 0.09, 120); },
    /* the last five seconds */
    tick: function () { unlock(); tone(1000, 0.04, 'square', 0.05); },
    /* time up */
    end: function () {
      unlock();
      tone(523.25, 0.16, 'triangle', 0.12, null, 0);
      tone(392, 0.16, 'triangle', 0.12, null, 0.14);
      tone(261.63, 0.4, 'triangle', 0.12, null, 0.28);
    }
  };
});
