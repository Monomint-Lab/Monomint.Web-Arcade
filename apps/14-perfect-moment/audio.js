/* MonoMint · NO.14 딱 맞는 순간 — Audio engine (v1.2.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.moment.v1);
   this module only follows whatever value game.js hands it.

   v1.1.0 adds the rhythm layer: a quarter-lap beat tick (brighter in FEVER),
   a chord + climbing scale on PERFECT, a FEVER rise, a mood-up blip and a
   NEW BEST fanfare. Everything stays quiet and short so repeated hits never
   pile up into noise. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MomentAudio = factory();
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
      /* round off the bright edges */
      var soft = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
      if (soft) {
        soft.type = 'lowpass';
        soft.frequency.setValueAtTime(7000, ctx.currentTime);
        master.connect(soft);
        soft.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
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
    /* short fade-in so a note never starts with a click */
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain === undefined ? 0.4 : gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  /* a short filtered noise puff (for the MISS thud and the FEVER shimmer) */
  function noise(duration, gain, delay, highpass) {
    if (muted) return;
    var c = getContext();
    if (!c || !master || !c.createBuffer) return;
    var len = Math.max(1, Math.floor(c.sampleRate * duration));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter ? c.createBiquadFilter() : null;
    var g = c.createGain();
    var at = c.currentTime + (delay || 0);
    g.gain.setValueAtTime(gain === undefined ? 0.1 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    if (f) {
      f.type = highpass ? 'highpass' : 'lowpass';
      f.frequency.setValueAtTime(highpass || 800, at);
      src.connect(f);
      f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(master);
    src.start(at);
    src.stop(at + duration + 0.02);
  }

  /* a pentatonic climb: each hit in a combo rings one step higher */
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  /* major triad tones above each scale step for the PERFECT chord */
  var FIFTH = 1.4983, MAJOR3 = 1.2599;

  function stepFreq(combo) {
    var idx = SCALE.length ? Math.min(SCALE.length - 1, Math.max(0, combo - 1)) : 0;
    return SCALE[idx];
  }

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    go: function () { unlock(); tone(659.25, 0.12, 'triangle', 0.12); tone(987.77, 0.18, 'triangle', 0.12, null, 0.09); },

    /* the beat: once every quarter lap, a soft wooden tick; brighter in FEVER */
    tick: function (fever) {
      if (muted) return;
      var c = getContext();
      if (!c) return;
      if (fever) {
        tone(1318.51, 0.035, 'triangle', 0.035);
        tone(1975.53, 0.025, 'sine', 0.018, null, 0.012);
      } else {
        tone(880, 0.032, 'triangle', 0.024);
      }
    },

    /* PERFECT: a chord around the climbing scale step, plus a sparkle in FEVER */
    perfect: function (combo, fever) {
      unlock();
      var f = stepFreq(combo);
      tone(f, 0.18, 'sine', 0.2);
      tone(f * MAJOR3, 0.14, 'triangle', 0.085, null, 0.01);
      tone(f * FIFTH, 0.16, 'triangle', 0.075, null, 0.03);
      if (fever) {
        tone(f * 2, 0.12, 'sine', 0.06, null, 0.05);
        noise(0.22, 0.03, 0, 5200);
      }
    },

    /* GOOD: one soft step lower, no sparkle */
    good: function (combo) {
      unlock();
      var f = stepFreq(combo) / 2;
      tone(f, 0.12, 'triangle', 0.16);
      tone(f * 1.5, 0.1, 'sine', 0.05, null, 0.02);
    },

    miss: function () {
      unlock();
      tone(220, 0.24, 'triangle', 0.14, 110);
      noise(0.12, 0.05, 0, 0);
    },

    /* FEVER starts: a quick rising sweep into a bright chord */
    feverStart: function () {
      unlock();
      tone(523.25, 0.26, 'triangle', 0.13, 1046.5);
      tone(783.99, 0.18, 'sine', 0.09, null, 0.12);
      tone(1046.5, 0.22, 'triangle', 0.08, null, 0.2);
      noise(0.3, 0.035, 0.05, 4200);
    },

    /* background mood steps up (hits 5 / 10 / 15): two-note blip that climbs with the level */
    moodUp: function (level) {
      unlock();
      var base = 440 * Math.pow(2, Math.max(0, (level || 2) - 2) / 12);
      tone(base, 0.09, 'triangle', 0.08);
      tone(base * 1.5, 0.14, 'triangle', 0.09, null, 0.07);
    },

    /* live or final NEW BEST: a short fanfare */
    newBest: function () {
      unlock();
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], i === notes.length - 1 ? 0.34 : 0.14, 'triangle', 0.14, null, i * 0.085);
        tone(notes[i] * 2, 0.1, 'sine', 0.045, null, i * 0.085 + 0.01);
      }
      noise(0.35, 0.03, 0.22, 5600);
    },

    end: function () {
      unlock();
      tone(783.99, 0.14, 'triangle', 0.12);
      tone(659.25, 0.14, 'triangle', 0.12, null, 0.12);
      tone(523.25, 0.3, 'triangle', 0.12, null, 0.24);
    }
  };
});
