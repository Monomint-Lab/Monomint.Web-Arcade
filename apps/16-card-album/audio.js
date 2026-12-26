/* MonoMint · NO.16 세계 신화 카드 — Audio (v2.0.0)
   Web Audio API synthesis only: no sound files, no library. Pack foil is
   filtered noise (crinkle ticks, a rip that sweeps up, a soft slide); a card
   snap is a short high click; rare cards get a rising "tell" before the flip
   and a chord after it that grows with rarity. The mute flag lives in the
   game's record (monomint.cardalbum.v2); this module follows game.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CardAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null, master = null, muted = false, noiseBuf = null;
  var LEVEL = 0.32;

  function getContext() {
    if (!ctx) {
      var A = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!A) return null;
      ctx = new A();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : LEVEL, ctx.currentTime);
      var comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
    }
    return ctx;
  }
  function unlock() { var c = getContext(); if (c && c.state === 'suspended') c.resume(); }
  function noise() {
    var c = getContext();
    if (!noiseBuf) {
      var n = Math.floor(c.sampleRate * 1.2);
      noiseBuf = c.createBuffer(1, n, c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = c.createBufferSource(); s.buffer = noiseBuf; return s;
  }
  function ok() { if (muted) return null; var c = getContext(); return c && master ? c : null; }

  function tone(freq, dur, type, gain, rampTo, delay) {
    var c = ok(); if (!c) return;
    var at = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, at);
    if (rampTo) o.frequency.exponentialRampToValueAtTime(rampTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain === undefined ? 0.2 : gain, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(master);
    o.start(at); o.stop(at + dur + 0.03);
  }
  /* filtered noise burst: type bandpass/highpass/lowpass, f0→f1 sweep */
  function hiss(dur, ftype, f0, f1, gain, delay, q) {
    var c = ok(); if (!c) return;
    var at = c.currentTime + (delay || 0);
    var s = noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = ftype; f.Q.value = q || 0.9;
    f.frequency.setValueAtTime(f0, at);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.03);
  }

  var CHORD = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : LEVEL, ctx.currentTime);
      return muted;
    },
    /* foil being pinched: a few tiny crackles */
    crinkle: function () {
      unlock();
      for (var i = 0; i < 5; i++) hiss(0.035 + Math.random() * 0.03, 'bandpass', 3800 + Math.random() * 2600, 0, 0.16, i * 0.045 + Math.random() * 0.02, 2.5);
    },
    /* the top strip tearing off: noise sweeping up plus a low pull */
    tear: function () {
      unlock();
      hiss(0.34, 'bandpass', 900, 5200, 0.42, 0, 1.4);
      hiss(0.22, 'highpass', 3000, 7000, 0.12, 0.08);
      tone(110, 0.18, 'sine', 0.18, 70);
    },
    slide: function () { unlock(); hiss(0.2, 'lowpass', 2400, 700, 0.22); },
    tell: function (tier) {
      unlock();
      var d = tier >= 4 ? 0.9 : tier >= 3 ? 0.65 : 0.42;
      hiss(d, 'bandpass', 600, 4200, 0.16, 0, 3);
      tone(220 + tier * 40, d, 'sine', 0.08, 440 + tier * 120);
    },
    flip: function (tier) {
      unlock();
      hiss(0.05, 'highpass', 2600, 0, 0.3);
      tone(300 + tier * 30, 0.06, 'triangle', 0.08, 180);
      if (tier >= 2) {
        var n = Math.min(CHORD.length, tier + 2);
        for (var i = 0; i < n; i++) tone(CHORD[i], 0.7 + tier * 0.12, 'sine', 0.07, null, 0.04 + i * 0.05);
      }
      if (tier >= 4) { hiss(1.2, 'highpass', 6000, 9000, 0.06, 0.1); tone(130.81, 1.2, 'sine', 0.12, null, 0.02); }
    },
    coin: function () { unlock(); tone(1318.51, 0.09, 'square', 0.04); tone(1975.53, 0.18, 'square', 0.04, null, 0.06); },
    /* one note per scoring beat, climbing a pentatonic scale; multipliers ring brighter */
    note: function (k, bit) {
      unlock();
      var sc = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];
      var f = sc[Math.min(k, sc.length - 1)];
      if (bit === 'ch') tone(f, 0.12, 'triangle', 0.13);
      else { tone(f, 0.14, 'square', 0.05); tone(f * 2, 0.1, 'sine', 0.06, null, 0.02); }
      if (bit === 'tm') tone(f * 1.5, 0.22, 'sawtooth', 0.04, null, 0.04);
    },
    /* a low thump under a big hit, deeper for an overkill */
    boom: function (big) {
      unlock();
      tone(120, 0.42, 'sine', 0.32, 48);
      hiss(0.35, 'lowpass', 900, 120, 0.16);
      if (big) tone(62, 0.7, 'sine', 0.28, 32, 0.06);
    },
    hit: function () { unlock(); tone(783.99, 0.16, 'triangle', 0.16); tone(1174.66, 0.14, 'sine', 0.08, null, 0.04); },
    miss: function () { unlock(); tone(240, 0.2, 'sawtooth', 0.05, 140); },
    fanfare: function () {
      unlock();
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.12, null, i * 0.12); });
      tone(1567.98, 0.9, 'sine', 0.1, null, 0.5);
    }
  };
});
