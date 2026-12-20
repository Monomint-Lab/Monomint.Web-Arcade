/* MonoMint · NO.18 시그널 경매전 — Audio (v1.0.0)
   Web Audio API runtime synthesis only (8 sounds). No sound files, 0
   dependencies. The mute flag lives in the game's own record
   (monomint.signal.v1); this module only follows the value game.js hands it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SignalAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null, master = null, muted = false;

  function getContext() {
    if (!ctx) {
      var A = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!A) return null;
      ctx = new A();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
      master.connect(ctx.destination);
    }
    return ctx;
  }
  function unlock() { var c = getContext(); if (c && c.state === 'suspended') c.resume(); }

  function tone(freq, dur, type, gain, rampTo, delay) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    var at = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, at);
    if (rampTo) o.frequency.exponentialRampToValueAtTime(rampTo, at + dur);
    g.gain.setValueAtTime(gain === undefined ? 0.3 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(master);
    o.start(at); o.stop(at + dur + 0.02);
  }

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
      return muted;
    },
    tap: function () { unlock(); tone(660, 0.06, 'triangle', 0.08); },
    up: function () { unlock(); tone(880, 0.05, 'square', 0.04, 990); },
    down: function () { unlock(); tone(520, 0.05, 'square', 0.04, 440); },
    lock: function () { unlock(); tone(392, 0.12, 'triangle', 0.14); tone(587.33, 0.16, 'triangle', 0.1, null, 0.07); },
    flip: function (i) { unlock(); tone(500 + (i || 0) * 70, 0.08, 'triangle', 0.1, 760 + (i || 0) * 70); },
    win: function () { unlock(); tone(1046.5, 0.12, 'square', 0.05); tone(1567.98, 0.2, 'square', 0.05, null, 0.08); },
    combo: function () {
      unlock();
      [783.99, 987.77, 1174.66, 1567.98].forEach(function (f, i) { tone(f, 0.24, 'sine', 0.09, null, i * 0.06); });
    },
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
});
