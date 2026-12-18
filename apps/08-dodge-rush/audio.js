/* MonoMint · NO.08 닷지 러시 — Audio engine (v1.3.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.dodgerush.v1);
   this module only follows whatever value game.js hands it.
   v1.3.0 adds the graze zip, combo pluck, FEVER riser and tail, new-record
   fanfare, stage chime, smash and countdown ticks on top of the orb / shield /
   block / crash / whoosh tones. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DodgeAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;

  function getContext() {
    if (!ctx) {
      try {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; return null; }
    }
    return ctx;
  }

  function unlock() {
    var c = getContext();
    if (c && c.state === 'suspended') {
      try {
        var p = c.resume();
        if (p && p.catch) p.catch(function () { /* no audio device: stay silent */ });
      } catch (e) { /* no audio device: stay silent */ }
    }
  }

  function tone(freq, duration, type, gain, rampTo, delay) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    try {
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
    } catch (e) { /* the game never stops for sound */ }
  }

  var Sfx = {
    unlock: unlock,

    isMuted: function () { return muted; },

    setMuted: function (val) {
      muted = !!val;
      try { if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime); } catch (e) { /* ignore */ }
      return muted;
    },

    /* An orb collected: one short bright ping (a touch brighter in FEVER). */
    orb: function (feverOn) {
      unlock();
      if (muted) return;
      if (feverOn) {
        tone(987.77, 0.09, 'triangle', 0.26);
        tone(1479.98, 0.12, 'sine', 0.16, null, 0.045);
      } else {
        tone(880, 0.1, 'sine', 0.3);
        tone(1318.51, 0.12, 'sine', 0.16, null, 0.045);
      }
    },

    /* A shield picked up: two rising notes. */
    shield: function () {
      unlock();
      if (muted) return;
      tone(659.25, 0.1, 'triangle', 0.28);
      tone(987.77, 0.18, 'triangle', 0.3, null, 0.08);
    },

    /* A barrier broken by the shield: one dull crack, no drama. */
    block: function () {
      unlock();
      if (muted) return;
      tone(196, 0.16, 'square', 0.16, 110);
    },

    /* A barrier shattered during FEVER: punchy crack plus a golden sparkle. */
    smash: function () {
      unlock();
      if (muted) return;
      tone(240, 0.12, 'square', 0.16, 90);
      tone(1318.51, 0.12, 'triangle', 0.12, null, 0.03);
      tone(1975.53, 0.16, 'sine', 0.09, null, 0.07);
    },

    /* A graze: a quick bright zip; the pitch climbs a little with the chain,
       and in FEVER it doubles with a shimmer on top. */
    graze: function (chain, feverOn) {
      unlock();
      if (muted) return;
      var step = Math.min(10, Math.max(0, (chain || 1) - 1));
      var f = 1174.66 * Math.pow(1.0595, step);
      tone(f, 0.06, 'triangle', 0.14, f * 1.5);
      tone(f * 2, 0.09, 'sine', feverOn ? 0.12 : 0.07, null, 0.04);
      if (feverOn) tone(f * 3, 0.12, 'sine', 0.06, null, 0.08);
    },

    /* Graze milestone / orb combo: a plucked note that climbs with the chain. */
    combo: function (n) {
      unlock();
      if (muted) return;
      var step = Math.min(12, Math.max(0, Math.floor((n || 3) / 2) - 1));
      var f = 659.25 * Math.pow(1.0595, step * 2);
      tone(f, 0.09, 'triangle', 0.12);
      tone(f * 1.5, 0.12, 'sine', 0.07, null, 0.05);
    },

    /* FEVER starts: a fast rising arpeggio with a warm chord on top. */
    fever: function () {
      unlock();
      if (muted) return;
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], i === seq.length - 1 ? 0.32 : 0.1, 'triangle', 0.14, null, i * 0.06);
      }
      tone(783.99, 0.42, 'sine', 0.09, null, 0.34);
      tone(1046.5, 0.42, 'sine', 0.07, null, 0.34);
    },

    /* FEVER ends: two soft falling notes so the player feels it drop off. */
    feverEnd: function () {
      unlock();
      if (muted) return;
      tone(783.99, 0.14, 'triangle', 0.1);
      tone(523.25, 0.22, 'sine', 0.09, null, 0.1);
    },

    /* A new record passed mid-run: a short ascending fanfare. */
    newBest: function () {
      unlock();
      if (muted) return;
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], i === seq.length - 1 ? 0.34 : 0.11, 'triangle', 0.13, null, i * 0.085);
      }
    },

    /* Stage up: a two-note chime — the board gets wider and a new neon tone. */
    stage: function () {
      unlock();
      if (muted) return;
      tone(392, 0.26, 'sine', 0.1);
      tone(587.33, 0.36, 'triangle', 0.1, null, 0.12);
    },

    /* Countdown: 3·2·1 ticks and the go note. */
    count: function (go) {
      unlock();
      if (muted) return;
      if (go) tone(880, 0.22, 'triangle', 0.14, 1174.66);
      else tone(440, 0.1, 'triangle', 0.1);
    },

    /* The run ends: a low thud. */
    crash: function () {
      unlock();
      if (muted) return;
      tone(160, 0.32, 'sawtooth', 0.26, 70);
      tone(96, 0.4, 'sine', 0.22, 60, 0.02);
    },

    /* A lane change: a very short, low whoosh. */
    whoosh: function () {
      unlock();
      if (muted) return;
      tone(300, 0.07, 'triangle', 0.09, 190);
    }
  };

  return Sfx;
});
