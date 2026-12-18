/* MonoMint · NO.10 완벽한 원 그리기 — Audio engine (v1.2.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.circle.v1);
   this module only follows whatever value game.js hands it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CircleAudio = factory();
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

  /* the quarter ticks climb a major arpeggio: C E G */
  var QUARTER = [0, 523.25, 659.25, 783.99];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    /* the pen touches the paper: a tiny soft tick */
    start: function () { unlock(); tone(330, 0.05, 'triangle', 0.08, 300); },
    /* each quarter turn: one note higher */
    quarter: function (q) { unlock(); if (QUARTER[q]) tone(QUARTER[q], 0.09, 'sine', 0.14); },
    /* live feedback: a soft ping when the stroke locks into a perfect track,
       and a brighter one when it is on record pace */
    zone: function (kind) {
      unlock();
      if (kind === 'record') {
        tone(1046.5, 0.07, 'sine', 0.08, 1318.51, 0);
        tone(1318.51, 0.09, 'sine', 0.06, null, 0.055);
      } else {
        tone(880, 0.06, 'sine', 0.06, 988, 0);
      }
    },
    /* a finished circle: a chord whose top note rises with the score */
    finish: function (tenths) {
      unlock();
      var top = tenths >= 950 ? 1567.98 : tenths >= 900 ? 1318.51 : tenths >= 800 ? 1046.5 : 783.99;
      tone(523.25, 0.22, 'triangle', 0.14, null, 0);
      tone(659.25, 0.22, 'triangle', 0.12, null, 0.06);
      tone(783.99, 0.26, 'triangle', 0.12, null, 0.12);
      tone(top, tenths >= 900 ? 0.42 : 0.26, 'sine', 0.14, null, 0.2);
      if (tenths >= 950) {
        tone(2093, 0.18, 'sine', 0.06, null, 0.3);
        tone(2637.02, 0.22, 'sine', 0.05, null, 0.38);
      }
    },
    /* a new personal best: a quick rising fanfare over the finish chord */
    record: function () {
      unlock();
      var notes = [1046.5, 1318.51, 1567.98, 2093, 2637.02];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.2, 'triangle', 0.12, null, 0.42 + i * 0.085);
      }
    },
    /* a combo carrying on from the last try */
    combo: function (n) {
      unlock();
      var step = Math.min(4, Math.max(0, (n || 2) - 2));
      var base = 880 * Math.pow(1.06, step);
      tone(base, 0.1, 'sine', 0.09, null, 0.34);
      tone(base * 1.25, 0.14, 'sine', 0.08, null, 0.42);
    },
    /* a try that broke a rule: a short low buzz */
    fail: function () {
      unlock();
      tone(196, 0.2, 'sawtooth', 0.14, 110);
    }
  };
});
