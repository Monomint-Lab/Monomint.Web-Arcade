/* MonoMint · NO.11 초성 스피드 60초 — Audio engine (v1.1.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.chosung.v1);
   this module only follows whatever value game.js hands it.
   v1.1.0: fever arpeggio, hint ping, typo blip, live new-best chime and the
   end-of-round fanfare. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChosungAudio = factory();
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

  /* a game-show scale: each answer in a combo climbs one step */
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    /* 3·2·1: short beeps, GO: a higher one */
    count: function () { unlock(); tone(660, 0.12, 'square', 0.08); },
    go: function () { unlock(); tone(1320, 0.22, 'square', 0.1); },
    /* a right answer: a ding that climbs with the combo; FEVER answers ring an
       octave brighter with a doubled wave */
    correct: function (combo, fever) {
      unlock();
      var f = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))];
      if (fever) {
        tone(f, 0.13, 'square', 0.08);
        tone(f * 1.5, 0.16, 'triangle', 0.09, null, 0.04);
        tone(f * 2, 0.12, 'sine', 0.05, null, 0.08);
      } else {
        tone(f, 0.14, 'triangle', 0.16);
        tone(f * 1.5, 0.16, 'sine', 0.08, null, 0.05);
      }
    },
    /* every 5 in a row: the +3 s fanfare */
    bonus: function () {
      unlock();
      tone(783.99, 0.1, 'square', 0.08, null, 0);
      tone(1046.5, 0.1, 'square', 0.08, null, 0.08);
      tone(1567.98, 0.22, 'square', 0.08, null, 0.16);
    },
    /* FEVER entry: an ascending run plus a shimmer */
    fever: function () {
      unlock();
      var run = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < run.length; i++) {
        tone(run[i], 0.14, 'square', 0.075, null, i * 0.055);
        tone(run[i] * 2, 0.1, 'sine', 0.04, null, i * 0.055 + 0.02);
      }
      tone(1567.98, 0.34, 'triangle', 0.07, null, 0.3);
    },
    /* 6 s on one question: the first syllable hint */
    hint: function () {
      unlock();
      tone(880, 0.1, 'sine', 0.07);
      tone(1174.66, 0.16, 'sine', 0.07, null, 0.09);
    },
    /* a typed syllable that fits its tile */
    key: function () { unlock(); tone(1200, 0.03, 'sine', 0.04); },
    /* a typed syllable that does not fit the tile */
    typo: function () { unlock(); tone(150, 0.05, 'sawtooth', 0.05, 115); },
    /* a pass: a short low "boop" */
    pass: function () { unlock(); tone(220, 0.16, 'sawtooth', 0.1, 160); },
    /* Enter on a wrong word */
    wrong: function () { unlock(); tone(180, 0.12, 'square', 0.08, 150); },
    /* the last five seconds */
    tick: function () { unlock(); tone(1000, 0.04, 'square', 0.05); },
    /* the score passes the old best mid-round: a fast three-note chime */
    newBest: function () {
      unlock();
      tone(659.25, 0.11, 'triangle', 0.14, null, 0);
      tone(880, 0.11, 'triangle', 0.14, null, 0.09);
      tone(1318.51, 0.24, 'triangle', 0.14, null, 0.18);
    },
    /* a new record at the end: a short fanfare */
    fanfare: function () {
      unlock();
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.22, 'square', 0.075, null, 0.12 + i * 0.11);
        tone(notes[i] / 2, 0.22, 'triangle', 0.06, null, 0.12 + i * 0.11);
      }
      tone(1567.98, 0.5, 'triangle', 0.09, null, 0.7);
      tone(2093, 0.5, 'sine', 0.05, null, 0.7);
    },
    /* time up: the buzzer */
    end: function () {
      unlock();
      tone(392, 0.5, 'sawtooth', 0.1, 330);
      tone(196, 0.5, 'square', 0.06, 165);
    }
  };
});
