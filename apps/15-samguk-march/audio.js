/* MonoMint · NO.15 삼국 대행진 — Audio engine (v1.1.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record (monomint.samguk.v1); this
   module only follows whatever value game.js hands it. Battle sounds are
   rate-limited so a crowded lane never turns into noise. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SamgukAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var last = {};

  function getContext() {
    if (!ctx) {
      var AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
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
    g.gain.setValueAtTime(gain === undefined ? 0.3 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  /* at most one of each kind every `gap` seconds */
  function limited(kind, gap) {
    var c = getContext();
    var now = c ? c.currentTime : Date.now() / 1000;
    if (last[kind] && now - last[kind] < gap) return false;
    last[kind] = now;
    return true;
  }

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
      return muted;
    },

    march: function () { unlock(); tone(392, 0.1, 'square', 0.08); tone(523.25, 0.16, 'square', 0.08, null, 0.1); },
    deploy: function (legend) {
      unlock();
      tone(legend ? 659.25 : 523.25, 0.1, 'triangle', 0.14);
      tone(legend ? 987.77 : 783.99, 0.14, 'triangle', 0.12, null, 0.07);
    },
    hit: function () { if (limited('hit', 0.09)) tone(180, 0.06, 'square', 0.05, 90); },
    down: function () { if (limited('down', 0.15)) tone(300, 0.18, 'triangle', 0.08, 120); },
    castle: function () { if (limited('castle', 0.25)) tone(110, 0.16, 'sawtooth', 0.07, 70); },
    cannon: function () { unlock(); tone(90, 0.5, 'sawtooth', 0.2, 40); tone(160, 0.3, 'square', 0.08, 60, 0.02); },
    farm: function () { unlock(); tone(587.33, 0.1, 'sine', 0.14); tone(880, 0.16, 'sine', 0.12, null, 0.08); },
    no: function () { unlock(); tone(200, 0.12, 'square', 0.06, 150); },
    win: function () {
      unlock();
      tone(523.25, 0.14, 'triangle', 0.14);
      tone(659.25, 0.14, 'triangle', 0.14, null, 0.13);
      tone(783.99, 0.14, 'triangle', 0.14, null, 0.26);
      tone(1046.5, 0.34, 'triangle', 0.14, null, 0.39);
    },
    swing: function () { if (limited('swing', 0.12)) tone(520, 0.05, 'triangle', 0.04, 260); },
    castleBig: function () { if (limited('castleBig', 0.5)) { tone(70, 0.3, 'sawtooth', 0.12, 40); tone(140, 0.12, 'square', 0.06, 80, 0.03); } },
    event: function () { unlock(); tone(440, 0.12, 'triangle', 0.1); tone(554.37, 0.12, 'triangle', 0.1, null, 0.1); tone(659.25, 0.2, 'triangle', 0.1, null, 0.2); },
    roll: function () { unlock(); for (var i = 0; i < 6; i++) tone(300 + i * 60, 0.06, 'square', 0.05, null, i * 0.07); },
    reveal: function (tier) {
      unlock();
      var top = tier === 'legend' ? 4 : (tier === 'hero' ? 3 : 2);
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < top; i++) tone(notes[i], 0.16, 'triangle', 0.13, null, i * 0.1);
      if (tier === 'legend') tone(1318.5, 0.5, 'sine', 0.12, null, 0.42);
    },
    levelUp: function () { unlock(); tone(659.25, 0.1, 'square', 0.08); tone(880, 0.1, 'square', 0.08, null, 0.08); tone(1174.7, 0.22, 'square', 0.08, null, 0.16); },
    lose: function () {
      unlock();
      tone(392, 0.2, 'triangle', 0.12);
      tone(329.63, 0.2, 'triangle', 0.12, null, 0.18);
      tone(261.63, 0.4, 'triangle', 0.12, null, 0.36);
    }
  };
});
