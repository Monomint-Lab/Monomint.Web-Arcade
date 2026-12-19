/* MonoMint · NO.17 달빛 슬래시 (Moonlit Slash) — 8-bit chip-tune audio v2.0.0
   Web Audio runtime synthesis only: square / triangle / sawtooth oscillators and
   a tiny noise buffer. No audio files, no dependencies.
   The mute flag lives in the game's own record (monomint.moonlitslash.v2);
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

  /* --- slingshot pull: one sustained saw that tightens as the pull grows --- */
  var pullOsc = null, pullGain = null;
  function stopPull() {
    if (pullOsc) { try { pullOsc.stop(); } catch (e) { /* ignore */ } try { pullOsc.disconnect(); } catch (e2) { /* ignore */ } pullOsc = null; }
    if (pullGain) { try { pullGain.disconnect(); } catch (e3) { /* ignore */ } pullGain = null; }
  }
  function pullStart() {
    unlock();
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    stopPull();
    try {
      pullOsc = c.createOscillator(); pullGain = c.createGain();
      pullOsc.type = 'sawtooth';
      pullOsc.frequency.setValueAtTime(84, c.currentTime);
      pullGain.gain.setValueAtTime(0.0001, c.currentTime);
      pullGain.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 0.05);
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(700, c.currentTime);
      pullOsc.connect(f); f.connect(pullGain); pullGain.connect(master);
      pullOsc.start();
    } catch (e) { stopPull(); }
  }
  function pullSet(ratio) {
    if (!pullOsc || !ctx) return;
    try { pullOsc.frequency.setTargetAtTime(84 + Math.max(0, Math.min(1, ratio)) * 250, ctx.currentTime, 0.025); } catch (e) { /* ignore */ }
  }
  function pullEnd() { stopPull(); }

  /* rising pentatonic ladder: each combo step climbs one scale degree */
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36, 38, 40, 43, 45, 48];
  function noteOf(combo) {
    var n = Math.max(0, Math.min(SCALE.length - 1, (combo || 1) - 1));
    return 392 * Math.pow(2, SCALE[n] / 12);
  }

  var S = {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (muted) stopPull();
      try { if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.26, ctx.currentTime); } catch (e) { /* ignore */ }
      return muted;
    },

    ui: function () { unlock(); tone(660, 0.06, 'square', 0.14, 880); },

    /* run begins: 3-note rise */
    start: function () {
      unlock();
      var seq = [392, 523.25, 659.25];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === 2 ? 0.16 : 0.09, 'triangle', 0.2, null, i * 0.07);
    },

    /* slingshot tension */
    pullStart: pullStart,
    pullSet: pullSet,
    pullEnd: pullEnd,

    /* launch: whoosh + thump (golden adds a bright chime) */
    fire: function (golden) {
      unlock();
      stopPull();
      noise(0.14, 0.18, 0, 1400);
      tone(golden ? 523.25 : 330, 0.16, 'square', 0.16, golden ? 1046.5 : 660);
      tone(golden ? 1046.5 : 220, 0.2, 'triangle', 0.14, null, 0.02);
      if (golden) { tone(1318.51, 0.24, 'triangle', 0.14, null, 0.05); tone(1567.98, 0.3, 'square', 0.1, null, 0.1); }
    },

    /* slash on a combo hit: frequency climbs the scale with the combo count */
    slash: function (combo, golden) {
      unlock();
      var f = noteOf(combo);
      tone(f, 0.075, 'square', 0.17);
      tone(f * 1.5, 0.1, 'triangle', 0.12, null, 0.03);
      noise(0.045, 0.11, 0, 2800);
      if ((combo || 1) >= 3) tone(f * 2, 0.09, 'square', 0.08, null, 0.02);
      if (golden) { tone(f * 2, 0.14, 'triangle', 0.12, null, 0.04); tone(f * 3, 0.16, 'square', 0.07, null, 0.07); }
    },

    /* bouncing off an arena wall: short woody boing */
    wallBounce: function () {
      unlock();
      tone(196, 0.07, 'triangle', 0.16, 294, 0);
      noise(0.03, 0.07, 0, 2000);
    },
    /* last rebound used up: soft poof before the hero zips home */
    endBounce: function () {
      unlock();
      tone(330, 0.1, 'triangle', 0.12, 196, 0);
      noise(0.05, 0.06, 0, 2400);
    },

    hitFoe: function () { unlock(); tone(262, 0.06, 'square', 0.1, 196); noise(0.04, 0.08, 0, 1600); },
    kill: function () {
      unlock();
      var seq = [659.25, 880, 1174.66];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.08, 'square', 0.13, null, i * 0.045);
      noise(0.12, 0.12, 0, 1200);
    },
    bossHurt: function () { unlock(); tone(130.81, 0.14, 'sawtooth', 0.13, 82); },

    /* the guardian's ward deflects: dull glassy knock */
    ward: function () { unlock(); tone(330, 0.1, 'triangle', 0.14, 220); tone(494, 0.12, 'triangle', 0.1, 370, 0.03); noise(0.05, 0.06, 0, 3000); },

    /* combo milestones 3 / 5 / 10+ */
    combo: function (n) {
      unlock();
      var big = (n || 10) >= 10;
      var f = big ? 783.99 : 659.25;
      tone(f, 0.08, 'triangle', 0.16);
      tone(f * 1.25, 0.08, 'triangle', 0.14, null, 0.06);
      tone(f * 1.5, 0.12, 'triangle', 0.14, null, 0.12);
      if (big) { tone(f * 2, 0.22, 'square', 0.12, null, 0.18); noise(0.2, 0.1, 0.16, 2600); }
    },

    /* gauge full: next shot is the golden awakened shot */
    feverReady: function () {
      unlock();
      var seq = [659.25, 880, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.26 : 0.07, 'square', 0.12, null, i * 0.05);
      tone(1046.5, 0.4, 'triangle', 0.1, null, 0.28);
      noise(0.25, 0.08, 0.2, 2400);
    },
    feverShot: function () {
      unlock();
      var seq = [523.25, 783.99, 1046.5, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.09, 'square', 0.14, null, i * 0.05);
      tone(2093, 0.32, 'triangle', 0.12, null, 0.2);
      noise(0.3, 0.12, 0, 1800);
    },
    feverEnd: function () {
      unlock();
      tone(783.99, 0.1, 'triangle', 0.12);
      tone(523.25, 0.2, 'triangle', 0.1, null, 0.09);
    },

    /* mini charging up: short blip that climbs with its charge ratio */
    charge: function (ratio) {
      unlock();
      var f = 294 + Math.max(0, Math.min(1, ratio || 0)) * 220;
      tone(f, 0.1, 'sawtooth', 0.12, f * 1.25);
    },
    /* a mini fires its line attack */
    foeFire: function () {
      unlock();
      tone(180, 0.22, 'sawtooth', 0.2, 70);
      noise(0.16, 0.14, 0.01, 700);
    },
    /* all minis dazed after an awakened shot */
    dazed: function () {
      unlock();
      var seq = [880, 740, 622, 523.25];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.1, 'triangle', 0.12, null, i * 0.06);
    },

    /* hero loses a heart */
    hurt: function () {
      unlock();
      tone(196, 0.26, 'sawtooth', 0.22, 70);
      tone(98, 0.32, 'square', 0.14, 46, 0.02);
      noise(0.2, 0.15, 0.01, 400);
    },
    heal: function () {
      unlock();
      tone(523.25, 0.1, 'triangle', 0.14);
      tone(659.25, 0.1, 'triangle', 0.13, null, 0.08);
      tone(783.99, 0.2, 'triangle', 0.13, null, 0.16);
    },

    /* a wave is cleared and the synergy draft opens */
    waveClear: function () {
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.1, 'square', 0.14, null, i * 0.075);
      tone(523.25, 0.32, 'triangle', 0.14, null, 0.3);
      noise(0.2, 0.08, 0.3, 2400);
    },
    synergyPick: function () {
      unlock();
      var seq = [783.99, 987.77, 1174.66, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.12, 'triangle', 0.14, null, i * 0.055);
      noise(0.08, 0.06, 0.02, 3000);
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

    /* defeat: falling notes */
    lose: function () {
      unlock();
      var seq = [392, 329.63, 261.63, 196];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === 3 ? 0.55 : 0.2, 'triangle', 0.17, null, i * 0.16);
    },

    /* new record: quick sparkle */
    newBest: function () {
      unlock();
      var seq = [1046.5, 1318.51, 1567.98, 2093, 1567.98, 2093, 2637.02];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.34 : 0.1, 'square', 0.11, null, i * 0.075);
    }
  };
  return S;
});
