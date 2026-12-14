/* MonoMint · NO.13 퍼펙트 타워 — Audio engine (v1.0.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.tower.v1);
   this module only follows whatever value game.js hands it. */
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

  /* a pentatonic climb: each perfect in a row rings one step higher */
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    go: function () { unlock(); tone(659.25, 0.12, 'triangle', 0.12); tone(987.77, 0.18, 'triangle', 0.12, null, 0.09); },
    /* a clean landing: a chime that climbs with the streak */
    perfect: function (combo) {
      unlock();
      var f = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))];
      tone(f, 0.18, 'sine', 0.2);
      tone(f * 1.5, 0.14, 'triangle', 0.06, null, 0.03);
    },
    /* the slab grew back: a short sparkle */
    grow: function () {
      unlock();
      tone(1318.51, 0.08, 'triangle', 0.07, null, 0.08);
      tone(1760, 0.08, 'triangle', 0.07, null, 0.14);
      tone(2093, 0.14, 'triangle', 0.07, null, 0.2);
    },
    /* a cut: a wooden thud, lower when more was cut */
    cut: function (ratio) {
      unlock();
      var f = 140 + 120 * Math.max(0, Math.min(1, ratio || 0));
      tone(f, 0.12, 'triangle', 0.22, f * 0.6);
      tone(2200, 0.03, 'square', 0.03);
    },
    /* nothing under the slab: a falling whoosh and a crash */
    miss: function () {
      unlock();
      tone(520, 0.5, 'sawtooth', 0.06, 90);
      tone(90, 0.3, 'square', 0.1, 50, 0.42);
    }
  };
});
