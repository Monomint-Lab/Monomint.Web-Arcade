/* MonoMint · NO.16 숲속 카드 앨범 — Audio (v1.2.0)
   Web Audio API runtime synthesis only. No sound files, 0 dependencies.
   The mute flag lives in the game's own record (monomint.cardalbum.v1);
   this module only follows the value game.js hands it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CardAudio = factory();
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

  var CHIME = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
      return muted;
    },
    tear: function () { unlock(); tone(900, 0.16, 'sawtooth', 0.05, 300); tone(1400, 0.1, 'triangle', 0.05, 600, 0.05); },
    flip: function (tier) {
      unlock();
      tone(440 + tier * 60, 0.08, 'triangle', 0.12, 660 + tier * 80);
      if (tier >= 2) {
        for (var i = 0; i <= Math.min(5, tier + 1); i++) tone(CHIME[i], 0.28, 'sine', 0.09, null, 0.06 + i * 0.07);
      }
    },
    coin: function () { unlock(); tone(1318.51, 0.08, 'square', 0.05); tone(1975.53, 0.16, 'square', 0.05, null, 0.06); },
    hit: function () { unlock(); tone(783.99, 0.14, 'triangle', 0.16); tone(1174.66, 0.12, 'sine', 0.08, null, 0.04); },
    miss: function () { unlock(); tone(240, 0.2, 'sawtooth', 0.06, 140); },
    fanfare: function () {
      unlock();
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.12, null, i * 0.12); });
      tone(1567.98, 0.6, 'sine', 0.1, null, 0.5);
    }
  };
});
