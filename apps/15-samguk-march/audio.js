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

  /* short filtered noise: blows, dust, explosions (v1.1.0) */
  var noiseBuf = null;
  function noise(duration, gain, freq, delay) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var at = c.currentTime + (delay || 0);
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq || 1200, at);
    var g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(at);
    src.stop(at + duration + 0.02);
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

    march: function () { unlock(); tone(392, 0.1, 'square', 0.08); tone(523.25, 0.16, 'square', 0.08, null, 0.1); noise(0.08, 0.06, 400, 0.2); noise(0.08, 0.06, 400, 0.32); },
    deploy: function (legend) {
      unlock();
      tone(legend ? 659.25 : 523.25, 0.1, 'triangle', 0.14);
      tone(legend ? 987.77 : 783.99, 0.14, 'triangle', 0.12, null, 0.07);
      if (legend) { tone(1318.5, 0.3, 'sine', 0.08, null, 0.16); noise(0.25, 0.05, 3000, 0.1); }
    },
    swing: function () { if (limited('swing', 0.08)) { noise(0.07, 0.05, 2600); tone(620, 0.05, 'triangle', 0.03, 300); } },
    shoot: function (orb) {
      if (!limited(orb ? 'orb' : 'arrow', 0.12)) return;
      if (orb) tone(480, 0.14, 'sine', 0.05, 960); else { tone(980, 0.05, 'triangle', 0.04, 520); noise(0.04, 0.03, 4000); }
    },
    hit: function () { if (limited('hit', 0.09)) { tone(180, 0.06, 'square', 0.05, 90); noise(0.05, 0.05, 900); } },
    stun: function () { if (limited('stun', 0.25)) { tone(1320, 0.08, 'triangle', 0.06); tone(1760, 0.1, 'triangle', 0.05, null, 0.06); } },
    boom: function () { if (limited('boom', 0.2)) { noise(0.3, 0.12, 900); tone(120, 0.25, 'sine', 0.1, 50); } },
    down: function () { if (limited('down', 0.15)) { tone(300, 0.18, 'triangle', 0.08, 120); noise(0.12, 0.05, 600); } },
    castle: function () { if (limited('castle', 0.25)) { tone(110, 0.16, 'sawtooth', 0.07, 70); noise(0.18, 0.09, 500); } },
    cannon: function () { unlock(); noise(0.6, 0.25, 700); tone(90, 0.5, 'sawtooth', 0.2, 40); tone(160, 0.3, 'square', 0.08, 60, 0.02); },
    farm: function () { unlock(); tone(587.33, 0.1, 'sine', 0.14); tone(880, 0.16, 'sine', 0.12, null, 0.08); },
    no: function () { unlock(); tone(200, 0.12, 'square', 0.06, 150); },
    win: function () {
      unlock();
      noise(0.1, 0.1, 300); noise(0.1, 0.1, 300, 0.13);
      tone(523.25, 0.14, 'triangle', 0.14);
      tone(659.25, 0.14, 'triangle', 0.14, null, 0.13);
      tone(783.99, 0.14, 'triangle', 0.14, null, 0.26);
      tone(1046.5, 0.34, 'triangle', 0.14, null, 0.39);
      noise(0.3, 0.06, 3500, 0.39);
    },
    lose: function () {
      unlock();
      noise(0.4, 0.1, 400);
      tone(392, 0.2, 'triangle', 0.12);
      tone(329.63, 0.2, 'triangle', 0.12, null, 0.18);
      tone(261.63, 0.4, 'triangle', 0.12, null, 0.36);
    }
  };
});
