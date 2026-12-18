/* MonoMint · NO.09 민트 러너 — Audio engine (v1.1.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.runner.v1);
   this module only follows whatever value game.js hands it.
   v1.1.0 adds the near-miss zip, combo pluck, new-record fanfare, sky-band
   chime and countdown ticks on top of the jump / double / land / slide / coin
   scale / FEVER / smash / crash tones. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RunnerAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var lastCoin = 0, coinStep = 0;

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

  /* a coin climbs a little scale while coins keep coming, then starts over */
  var SCALE = [880, 987.77, 1108.73, 1174.66, 1318.51, 1479.98];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    /* first jump: a short upward blip */
    jump: function () { unlock(); tone(392, 0.12, 'triangle', 0.18, 660); },
    /* second jump: higher, with a sparkle */
    djump: function () {
      unlock();
      tone(587.33, 0.1, 'triangle', 0.18, 988);
      tone(1174.66, 0.08, 'sine', 0.08, null, 0.05);
    },
    /* landing: a soft low tap */
    land: function () { unlock(); tone(140, 0.06, 'sine', 0.12, 90); },
    /* slide: a short low swish */
    slide: function () { unlock(); tone(240, 0.12, 'sawtooth', 0.05, 120); },
    coin: function (fever) {
      unlock();
      var now = Date.now();
      coinStep = (now - lastCoin < 420) ? (coinStep + 1) % SCALE.length : 0;
      lastCoin = now;
      tone(SCALE[coinStep] * (fever ? 1.5 : 1), 0.09, 'sine', 0.2);
    },
    /* FEVER: a quick rising run of four notes */
    fever: function () {
      unlock();
      tone(523.25, 0.1, 'square', 0.1, null, 0);
      tone(659.25, 0.1, 'square', 0.1, null, 0.07);
      tone(783.99, 0.1, 'square', 0.1, null, 0.14);
      tone(1046.5, 0.22, 'square', 0.12, null, 0.21);
    },
    /* an obstacle broken during FEVER */
    smash: function () { unlock(); tone(220, 0.14, 'square', 0.14, 90); },
    /* near miss: a quick bright zip over the obstacle */
    nearMiss: function () {
      unlock();
      tone(1174.66, 0.07, 'triangle', 0.14, 1760);
      tone(1760, 0.1, 'sine', 0.08, 2349.32, 0.05);
    },
    /* combo milestone: a plucked note that climbs with the chain */
    combo: function (n) {
      unlock();
      var step = Math.min(12, Math.max(0, Math.floor((n || 5) / 5) - 1));
      var f = 659.25 * Math.pow(1.0595, step * 2);
      tone(f, 0.09, 'triangle', 0.12);
      tone(f * 1.5, 0.12, 'sine', 0.07, null, 0.05);
    },
    /* a new record in the middle of a run: a short ascending fanfare */
    newBest: function () {
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], i === seq.length - 1 ? 0.34 : 0.11, 'triangle', 0.13, null, i * 0.085);
      }
    },
    /* a new sky band: soft two-note chime */
    zone: function () {
      unlock();
      tone(392, 0.3, 'sine', 0.09);
      tone(587.33, 0.42, 'sine', 0.08, null, 0.14);
    },
    /* countdown: 3·2·1 ticks and the go note */
    count: function (go) {
      unlock();
      if (go) tone(880, 0.22, 'triangle', 0.14, 1174.66);
      else tone(440, 0.1, 'triangle', 0.1);
    },
    /* the run ends */
    crash: function () {
      unlock();
      tone(170, 0.32, 'sawtooth', 0.24, 70);
      tone(96, 0.4, 'sine', 0.22, 60, 0.02);
    }
  };
});
