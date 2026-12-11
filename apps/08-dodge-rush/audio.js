/* MonoMint · NO.08 닷지 러시 — Audio engine (v1.0.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.dodgerush.v1);
   this module only follows whatever value game.js hands it. */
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
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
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

  var Sfx = {
    unlock: unlock,

    isMuted: function () { return muted; },

    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      return muted;
    },

    /* An orb collected: one short bright ping. */
    orb: function () {
      unlock();
      if (muted) return;
      tone(880, 0.1, 'sine', 0.3);
      tone(1318.51, 0.12, 'sine', 0.16, null, 0.045);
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
