/* MonoMint · NO.15 삼국 대행진 — Audio engine (v1.18.0)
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

  /* a short burst of filtered noise: the thud under a blow */
  var noiseBuf = null;
  function noise(duration, gain, cutoff, delay) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.4), c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var at = c.currentTime + (delay || 0);
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff || 1200, at);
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

    march: function () { unlock(); tone(392, 0.1, 'square', 0.08); tone(523.25, 0.16, 'square', 0.08, null, 0.1); },
    deploy: function (legend) {
      unlock();
      tone(legend ? 659.25 : 523.25, 0.1, 'triangle', 0.14);
      tone(legend ? 987.77 : 783.99, 0.14, 'triangle', 0.12, null, 0.07);
    },
    hit: function (big) {
      if (!limited(big ? 'hitBig' : 'hit', big ? 0.12 : 0.07)) return;
      var f = 160 + Math.random() * 50;                 // a little different every time
      tone(f, 0.06, 'square', 0.05, f / 2);
      noise(big ? 0.12 : 0.05, big ? 0.22 : 0.1, big ? 900 : 2200);
      if (big) tone(70, 0.14, 'sawtooth', 0.09, 40);
    },
    kill: function () { if (limited('kill', 0.08)) { tone(620, 0.05, 'square', 0.06, 990); noise(0.1, 0.16, 700); } },
    streak: function (n) {
      unlock();
      var b = 523.25 * Math.pow(1.122, Math.min(6, (n || 2) - 2));
      tone(b, 0.08, 'square', 0.07);
      tone(b * 1.5, 0.14, 'square', 0.07, null, 0.07);
    },
    land: function () { if (limited('land', 0.1)) { tone(130, 0.08, 'triangle', 0.1, 60); noise(0.08, 0.08, 500); } },
    down: function () { if (limited('down', 0.15)) tone(300, 0.18, 'triangle', 0.08, 120); },
    thunder: function () { if (limited('thunder', 0.5)) { noise(0.06, 0.3, 3000); noise(0.5, 0.22, 260); tone(55, 0.45, 'sawtooth', 0.08, 35, 0.04); } },   // v1.6.0 a crack, then the rumble
    castle: function () { if (limited('castle', 0.2)) { tone(110, 0.16, 'sawtooth', 0.07, 70); noise(0.14, 0.14, 600); } },
    cannon: function () { unlock(); tone(90, 0.5, 'sawtooth', 0.2, 40); tone(160, 0.3, 'square', 0.08, 60, 0.02); noise(0.5, 0.35, 500); },
    farm: function () { unlock(); tone(587.33, 0.1, 'sine', 0.14); tone(880, 0.16, 'sine', 0.12, null, 0.08); },
    no: function () { unlock(); tone(200, 0.12, 'square', 0.06, 150); },
    win: function () {
      unlock();
      tone(523.25, 0.14, 'triangle', 0.14);
      tone(659.25, 0.14, 'triangle', 0.14, null, 0.13);
      tone(783.99, 0.14, 'triangle', 0.14, null, 0.26);
      tone(1046.5, 0.34, 'triangle', 0.14, null, 0.39);
    },
    /* v1.6.0: heavy weapons whoosh lower and longer than swords and spears */
    swing: function (kind) {
      if (!limited('swing', 0.12)) return;
      if (kind === 'mace' || kind === 'guandao' || kind === 'halberd') { noise(0.12, 0.08, 900); tone(180, 0.1, 'sawtooth', 0.05, 90); }
      else if (kind === 'fan') tone(880, 0.08, 'sine', 0.04, 1320);
      else { noise(0.06, 0.05, 2400); tone(520, 0.05, 'triangle', 0.04, 260); }
    },
    shoot: function (magic) { if (limited('shoot', 0.1)) { if (magic) tone(990, 0.12, 'sine', 0.04, 1480); else { tone(700, 0.04, 'triangle', 0.05, 320); noise(0.05, 0.04, 3000); } } },
    block: function () { if (limited('block', 0.12)) { tone(1240, 0.06, 'square', 0.04, 900); noise(0.05, 0.06, 4000); } },
    castleBig: function () { if (limited('castleBig', 0.5)) { tone(70, 0.3, 'sawtooth', 0.12, 40); tone(140, 0.12, 'square', 0.06, 80, 0.03); noise(0.3, 0.3, 400); } },
    /* v1.4.0 lead special: a rising call, a bell on top when the weather doubles it */
    special: function (boost) {
      unlock(); tone(330, 0.12, 'square', 0.08, 660); tone(523.25, 0.16, 'square', 0.08, null, 0.1); noise(0.18, 0.12, 900);
      if (boost) { tone(1046.5, 0.22, 'sine', 0.1, null, 0.22); tone(1318.5, 0.3, 'sine', 0.08, null, 0.3); }
    },
    event: function () { unlock(); tone(440, 0.12, 'triangle', 0.1); tone(554.37, 0.12, 'triangle', 0.1, null, 0.1); tone(659.25, 0.2, 'triangle', 0.1, null, 0.2); },
    roll: function () { unlock(); for (var i = 0; i < 6; i++) tone(300 + i * 60, 0.06, 'square', 0.05, null, i * 0.07); },
    reveal: function (tier) {
      unlock();
      var top = tier === 'legend' ? 4 : (tier === 'hero' ? 3 : 2);
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < top; i++) tone(notes[i], 0.16, 'triangle', 0.13, null, i * 0.1);
      if (tier === 'legend') tone(1318.5, 0.5, 'sine', 0.12, null, 0.42);
    },
    /* v1.11.0 gacha film: the capsule's thud as it lands, a rising note for each grade step,
       and the pop when it opens (brighter for higher grades) */
    capDrop: function () { if (limited('capDrop', 0.06)) { unlock(); tone(240, 0.07, 'triangle', 0.08, 150); noise(0.04, 0.05, 900); } },
    capUp: function (step) { unlock(); var n = [0, 659.25, 830.61, 1046.5][step] || 659.25; tone(n, 0.14, 'square', 0.06); tone(n * 1.5, 0.18, 'sine', 0.05, null, 0.05); },
    capPop: function (tier) {
      if (!limited('capPop', 0.05)) return;
      unlock(); noise(0.08, 0.1, 3000); tone(tier === 'legend' ? 1318.5 : tier === 'hero' ? 1046.5 : 784, 0.12, 'triangle', 0.08, null, 0.02);
    },
    /* v1.11.0: a soft wooden tap when the screen changes, and coins dropping into the purse */
    tap: function () { if (limited('tap', 0.08)) { unlock(); tone(880, 0.035, 'triangle', 0.05, 660); noise(0.03, 0.03, 2400); } },
    coin: function () { unlock(); for (var i = 0; i < 3; i++) { tone(1568 + i * 196, 0.07, 'square', 0.04, null, i * 0.07); tone(2093, 0.05, 'sine', 0.03, null, i * 0.07 + 0.03); } },
    levelUp: function () { unlock(); tone(659.25, 0.1, 'square', 0.08); tone(880, 0.1, 'square', 0.08, null, 0.08); tone(1174.7, 0.22, 'square', 0.08, null, 0.16); },
    lose: function () {
      unlock();
      tone(392, 0.2, 'triangle', 0.12);
      tone(329.63, 0.2, 'triangle', 0.12, null, 0.18);
      tone(261.63, 0.4, 'triangle', 0.12, null, 0.36);
    }
  };
});
