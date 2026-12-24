/* MonoMint · NO.16 숲속 카드 앨범 — Tactile Audio Engine (v2.0.0)
   Web Audio API runtime synthesis only (0 sound files, 0 dependencies).
   Adds real filtered-noise foil crinkle/rip, crisp paper card flick,
   soft table tap, and crystalline tier-scaled chimes.
   Mute flag lives in the game's own record (monomint.cardalbum.v1). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CardAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null, master = null, noiseBuf = null, muted = false;

  function getContext() {
    if (!ctx) {
      var A = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!A) return null;
      ctx = new A();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 0.34, ctx.currentTime);
      master.connect(ctx.destination);
    }
    return ctx;
  }

  function unlock() {
    var c = getContext();
    if (c && c.state === 'suspended') {
      try { c.resume(); } catch (e) {}
    }
  }

  function getNoiseBuffer() {
    var c = getContext();
    if (!c) return null;
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(c.sampleRate * 1.2);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function noiseBurst(dur, freq, q, gain, rampFreq, delay, type) {
    if (muted) return;
    var c = getContext(), buf = getNoiseBuffer();
    if (!c || !master || !buf) return;
    var at = c.currentTime + (delay || 0);
    var src = c.createBufferSource();
    src.buffer = buf;
    var filt = c.createBiquadFilter();
    filt.type = type || 'bandpass';
    filt.frequency.setValueAtTime(freq, at);
    if (rampFreq) filt.frequency.exponentialRampToValueAtTime(rampFreq, at + dur);
    filt.Q.setValueAtTime(q || 1.8, at);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(at); src.stop(at + dur + 0.03);
  }

  function tone(freq, dur, type, gain, rampTo, delay) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    var at = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, at);
    if (rampTo) o.frequency.exponentialRampToValueAtTime(rampTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain === undefined ? 0.24 : gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(master);
    o.start(at); o.stop(at + dur + 0.03);
  }

  var CHIME_MAJOR = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.34, ctx.currentTime);
      return muted;
    },

    /* Tiny foil crinkle while dragging across the tear strip */
    crinkle: function (progress) {
      unlock();
      var base = 2400 + (progress || 0) * 2600;
      noiseBurst(0.045, base, 2.8, 0.14, base * 1.15, 0, 'highpass');
      noiseBurst(0.03, 950 + (progress || 0) * 400, 1.4, 0.08, 700, 0.01, 'bandpass');
    },

    /* Satisfying physical foil pack tear: zipper rip + crisp pop + airy bloom */
    tear: function () {
      unlock();
      noiseBurst(0.24, 2100, 1.6, 0.26, 4800, 0.0, 'bandpass');
      noiseBurst(0.18, 3600, 2.5, 0.22, 6200, 0.04, 'highpass');
      noiseBurst(0.14, 720, 1.1, 0.16, 260, 0.08, 'lowpass');
      tone(190, 0.12, 'triangle', 0.16, 85, 0.09);
      tone(587.33, 0.26, 'sine', 0.08, 880, 0.14);
      tone(880, 0.38, 'sine', 0.06, null, 0.19);
    },

    /* Soft paper card slide when dealing each card out of the foil */
    deal: function (i) {
      unlock();
      var d = (i || 0) * 0.015;
      noiseBurst(0.085, 1650 + (i || 0) * 140, 1.9, 0.12, 920, d, 'bandpass');
      tone(220 + (i || 0) * 24, 0.045, 'triangle', 0.06, 150, d + 0.03);
    },

    /* Card flick + rarity-scaled shimmer/chord */
    flip: function (tier) {
      unlock();
      // Tactile cardstock flick
      noiseBurst(0.075, 1900, 2.1, 0.18, 3400, 0, 'bandpass');
      tone(280 + tier * 35, 0.07, 'triangle', 0.12, 420 + tier * 55, 0.01);

      if (tier === 1) {
        // 반짝: crisp glass ping
        tone(880, 0.22, 'sine', 0.1, null, 0.05);
        tone(1318.51, 0.28, 'sine', 0.06, null, 0.1);
      } else if (tier === 2) {
        // 희귀: warm 3-note harp chime
        [523.25, 659.25, 1046.5].forEach(function (f, i) {
          tone(f, 0.36, 'sine', 0.1, null, 0.06 + i * 0.065);
        });
      } else if (tier === 3) {
        // 영웅: shimmering 4-note chord + airy sparkle
        [587.33, 739.99, 880, 1174.66].forEach(function (f, i) {
          tone(f, 0.44, 'triangle', 0.09, null, 0.06 + i * 0.06);
          tone(f * 2, 0.3, 'sine', 0.04, null, 0.1 + i * 0.06);
        });
      } else if (tier === 4) {
        // 전설: deep golden swell + rising bell cascade
        tone(130.81, 0.55, 'triangle', 0.18, 196, 0.02);
        [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(function (f, i) {
          tone(f, 0.55, 'triangle', 0.095, null, 0.07 + i * 0.065);
          tone(f * 1.5, 0.32, 'sine', 0.03, null, 0.12 + i * 0.065);
        });
      } else if (tier >= 5) {
        // 무지개: prism swell + full crystalline fanfare
        noiseBurst(0.28, 3200, 1.2, 0.14, 6800, 0.05, 'highpass');
        tone(146.83, 0.7, 'triangle', 0.2, 220, 0.02);
        CHIME_MAJOR.forEach(function (f, i) {
          tone(f, 0.65, i % 2 ? 'sine' : 'triangle', 0.095, null, 0.06 + i * 0.058);
        });
      }
    },

    /* Soft tap when flipping card back/front in detail view */
    cardTurn: function () {
      unlock();
      noiseBurst(0.065, 1800, 2.2, 0.14, 3000, 0, 'bandpass');
      tone(340, 0.055, 'triangle', 0.07, 480, 0.01);
    },

    /* Warm metallic coin clink */
    coin: function () {
      unlock();
      tone(1318.51, 0.11, 'triangle', 0.09);
      tone(1975.53, 0.22, 'sine', 0.08, null, 0.055);
      tone(2637.02, 0.18, 'sine', 0.04, null, 0.09);
    },

    /* Mini-game wooden hit / soft miss */
    hit: function () {
      unlock();
      tone(587.33, 0.12, 'triangle', 0.16, 783.99);
      tone(1174.66, 0.16, 'sine', 0.09, null, 0.04);
    },
    miss: function () {
      unlock();
      tone(210, 0.18, 'triangle', 0.12, 130);
    },

    /* Album complete celebration */
    fanfare: function () {
      unlock();
      noiseBurst(0.25, 2800, 1.4, 0.12, 5400, 0.05, 'highpass');
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
        tone(f, 0.42, 'triangle', 0.12, null, i * 0.1);
      });
      tone(1567.98, 0.78, 'sine', 0.11, null, 0.52);
    }
  };
});
