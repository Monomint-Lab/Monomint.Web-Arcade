/* MonoMint · NO.17 달빛 패링 (Moonlit Parry) — 8-bit chip-tune audio v1.0.0
   Web Audio runtime synthesis only: square / triangle / sawtooth oscillators and
   a tiny noise buffer. No audio files, no dependencies.
   The mute flag lives in the game's own record (monomint.moonlitparry.v1);
   this module only follows whatever value game.js hands it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MoonParryAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null, master = null, muted = false, noiseBuf = null;

  function getContext() {
    if (!ctx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.setValueAtTime(muted ? 0 : 0.26, ctx.currentTime);
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; return null; }
    }
    return ctx;
  }

  function unlock() {
    var c = getContext();
    if (c && c.state === 'suspended') {
      try { var p = c.resume(); if (p && p.catch) p.catch(function () { /* no audio device */ }); } catch (e) { /* stay silent */ }
    }
  }

  /* one oscillator note (square = chip lead, triangle = round bass, sawtooth = buzz) */
  function tone(freq, dur, type, gain, rampTo, delay, vol) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    try {
      var at = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, at);
      if (rampTo) { try { osc.frequency.exponentialRampToValueAtTime(Math.max(20, rampTo), at + dur); } catch (e) { /* ignore */ } }
      var pk = (gain === undefined ? 0.3 : gain);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(pk, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(g); g.connect(master);
      osc.start(at); osc.stop(at + dur + 0.03);
    } catch (e) { /* the game never stops for sound */ }
  }

  /* pitched noise burst (8-bit percussion / whoosh) */
  function noise(dur, gain, delay, hp) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    try {
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.5);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        var seed = 12345;
        for (var i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = ((seed >> 16) & 1) ? 0.5 : -0.5; }
      }
      var at = c.currentTime + (delay || 0);
      var src = c.createBufferSource(); src.buffer = noiseBuf;
      var f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(hp || 1200, at);
      var g = c.createGain();
      g.gain.setValueAtTime(gain === undefined ? 0.2 : gain, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(at); src.stop(at + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  var S = {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      try { if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.26, ctx.currentTime); } catch (e) { /* ignore */ }
      return muted;
    },

    /* menu blip */
    ui: function () { unlock(); tone(660, 0.06, 'square', 0.14, 880); },

    /* run begins: 3-note rise */
    start: function () {
      unlock();
      var seq = [392, 523.25, 659.25];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === 2 ? 0.16 : 0.09, 'triangle', 0.2, null, i * 0.07);
    },

    /* GOOD parry: modest square blip (a little lower on a heavy claw) */
    good: function (heavy) {
      unlock();
      tone(heavy ? 440 : 587.33, 0.08, 'square', 0.13);
      tone(heavy ? 330 : 440, 0.1, 'triangle', 0.12, null, 0.03);
    },

    /* PERFECT parry: bright two-layer chime that climbs with the combo */
    perfect: function (heavy, combo) {
      unlock();
      var step = Math.min(12, Math.floor((combo || 1) / 2));
      var f = 880 * Math.pow(1.0595, step * 0.5);
      tone(f, 0.09, 'square', 0.16);
      tone(f * 1.5, 0.12, 'triangle', 0.13, null, 0.035);
      noise(0.05, 0.09, 0, 3000);
      if (heavy) {
        tone(110, 0.2, 'sawtooth', 0.2, 55);
        tone(f * 2, 0.16, 'square', 0.1, null, 0.05);
        noise(0.16, 0.16, 0.01, 700);
      }
    },

    combo: function (n) {
      unlock();
      var base = 659.25 * Math.pow(1.0595, Math.min(10, Math.max(0, (n || 10) / 5 - 1)));
      tone(base, 0.08, 'triangle', 0.14);
      tone(base * 1.25, 0.08, 'triangle', 0.12, null, 0.06);
      tone(base * 1.5, 0.14, 'triangle', 0.12, null, 0.12);
    },

    /* MISS: low buzz + thud */
    miss: function () {
      unlock();
      tone(190, 0.24, 'sawtooth', 0.2, 70);
      tone(90, 0.3, 'square', 0.14, 46, 0.02);
      noise(0.18, 0.14, 0.01, 400);
    },

    /* FEVER begins: fast rising square arpeggio + warm fifth on top */
    fever: function () {
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.3 : 0.08, 'square', 0.13, null, i * 0.055);
      tone(783.99, 0.5, 'triangle', 0.12, null, 0.4);
      tone(1046.5, 0.5, 'triangle', 0.1, null, 0.4);
      noise(0.3, 0.1, 0.3, 2400);
    },
    feverEnd: function () {
      unlock();
      tone(783.99, 0.12, 'triangle', 0.13);
      tone(523.25, 0.22, 'triangle', 0.11, null, 0.1);
    },

    /* the guardian changes phase: deep gong + whoosh */
    phaseUp: function (p) {
      unlock();
      var base = p === 2 ? 73.42 : 98;
      tone(base, 0.7, 'triangle', 0.26, base * 0.9);
      tone(base * 2, 0.5, 'sawtooth', 0.08, base * 1.5, 0.02);
      tone(base * 3, 0.35, 'square', 0.07, null, 0.12);
      noise(0.5, 0.14, 0.02, 300);
    },

    /* the guardian dissolves into moon dust */
    bossDown: function () {
      unlock();
      var seq = [1046.5, 880, 783.99, 659.25, 523.25, 392];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.16, 'square', 0.12, null, i * 0.07);
      tone(130.81, 0.9, 'triangle', 0.22, 65, 0.1);
      noise(0.6, 0.16, 0.1, 500);
    },

    /* victory fanfare */
    win: function () {
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.5 : 0.12, 'square', 0.14, null, i * 0.095);
      tone(523.25, 0.7, 'triangle', 0.16, null, 0.48);
      tone(659.25, 0.7, 'triangle', 0.13, null, 0.48);
      tone(783.99, 0.7, 'triangle', 0.12, null, 0.48);
      noise(0.4, 0.1, 0.48, 2600);
    },

    /* defeat: three falling notes */
    lose: function () {
      unlock();
      var seq = [392, 329.63, 261.63, 196];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === 3 ? 0.55 : 0.2, 'triangle', 0.17, null, i * 0.16);
    },

    /* new record: quick sparkle on top of whatever just played */
    newBest: function () {
      unlock();
      var seq = [1046.5, 1318.51, 1567.98, 2093, 1567.98, 2093, 2637.02];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.34 : 0.1, 'square', 0.11, null, i * 0.075);
    }
  };
  return S;
});
