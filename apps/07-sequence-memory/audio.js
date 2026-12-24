/* MonoMint · NO.07 순서 기억 — Audio engine (v1.5.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.seqmem.v1);
   this module only follows whatever value game.js hands it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SeqMemAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* One fixed note per tile, top-left → bottom-right, for every board size
     (3×3 = 9, 4×4 = 16, 5×5 = 25). A pentatonic ladder keeps any random order
     pleasant even when two neighbours repeat. */
  var NOTES = [
    261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99,
    880.00, 987.77, 1046.50, 1174.66, 1318.51, 1396.91, 1567.98, 1760.00, 1975.53,
    2093.00, 2349.32, 2637.02, 2793.83, 3135.96, 3520.00, 3951.07
  ];
  /* clear chord: a bright major triad climbing one octave */
  var CHORD = [523.25, 659.25, 783.99, 1046.50];
  /* FEVER entry: a quick golden arpeggio */
  var FEVER_ARP = [659.25, 783.99, 987.77, 1318.51];
  /* new-record fanfare */
  var FANFARE = [1046.50, 1318.51, 1567.98, 2093.00, 2637.02];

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
    /* 8ms attack: a tone that starts at full volume clicks. */
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain === undefined ? 0.4 : gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  var Sfx = {
    unlock: unlock,

    isMuted: function () { return muted; },

    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    /* A tile lighting up — also heard while a tap is echoed back.
       Each tile has its own pitch; in FEVER a light golden overtone rides on top. */
    tile: function (index, fever) {
      unlock();
      if (muted) return;
      var i = Math.max(0, Math.min(NOTES.length - 1, index | 0));
      var f = NOTES[i];
      /* The high tiles of 4×4 / 5×5 are turned down so they do not pierce. */
      var soft = f > 880 ? Math.sqrt(880 / f) : 1;
      tone(f, 0.28, 'sine', 0.34 * soft);
      tone(f * 2, 0.14, 'triangle', (fever ? 0.1 : 0.04) * soft, null, 0.01);
      if (fever) tone(f * 1.5, 0.16, 'triangle', 0.06 * soft, null, 0.03);
    },

    /* A level cleared: a bright rising major chord. */
    clear: function () {
      unlock();
      if (muted) return;
      for (var i = 0; i < CHORD.length; i++) {
        tone(CHORD[i], i === CHORD.length - 1 ? 0.42 : 0.26, 'triangle', 0.26, null, i * 0.075);
      }
    },

    /* A miss: two falling, slightly rough notes. */
    fail: function () {
      unlock();
      if (muted) return;
      tone(311.13, 0.2, 'sawtooth', 0.22, 233.08);
      tone(196.00, 0.34, 'sawtooth', 0.2, 146.83, 0.12);
    },

    /* Entering FEVER (level 5 and up): a short golden arpeggio. */
    fever: function () {
      unlock();
      if (muted) return;
      for (var i = 0; i < FEVER_ARP.length; i++) {
        tone(FEVER_ARP[i], 0.16, 'triangle', 0.2, null, i * 0.07);
      }
    },

    /* A brand-new best: a bright fanfare right after the clear chord. */
    newBest: function () {
      unlock();
      if (muted) return;
      for (var i = 0; i < FANFARE.length; i++) {
        tone(FANFARE[i], i === FANFARE.length - 1 ? 0.5 : 0.18, 'triangle', 0.24, null, 0.22 + i * 0.085);
      }
    }
  };

  return Sfx;
});
