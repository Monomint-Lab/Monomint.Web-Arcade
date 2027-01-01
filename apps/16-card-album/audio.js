/* MonoMint · NO.16 세계 신화 카드 — Audio (v2.0.0)
   Web Audio API synthesis only: no sound files, no library. Pack foil is
   filtered noise (crinkle ticks, a rip that sweeps up, a soft slide); a card
   snap is a short high click; rare cards get a rising "tell" before the flip
   and a chord after it that grows with rarity. The mute flag lives in the
   game's record (monomint.cardalbum.v2); this module follows game.js.
   Every sound is a few short layers: a noise transient for the "touch", a
   tonal body, and for big moments a low sub thump. Scoring notes, coins and
   chords feed one shared, quiet echo (a single DelayNode with feedback) and
   are spread a little left/right when StereoPannerNode exists. Nothing is
   created at load time and nothing is scheduled while muted. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CardAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ctx = null, master = null, echoIn = null, muted = false, noiseBuf = null;
  var LEVEL = 0.32;
  var NOISE_SEC = 1.8;

  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* one shared echo: in → delay ⇄ feedback, delay → soft lowpass → wet → master.
     Skipped quietly on browsers without a delay node. */
  function buildEcho(c) {
    var mk = c.createDelay ? 'createDelay' : (c.createDelayNode ? 'createDelayNode' : null);
    if (!mk) return null;
    try {
      var inp = c.createGain(), d = c[mk](1), fb = c.createGain(), wet = c.createGain();
      d.delayTime.setValueAtTime(0.17, c.currentTime);
      fb.gain.setValueAtTime(0.3, c.currentTime);
      wet.gain.setValueAtTime(0.2, c.currentTime);
      inp.connect(d); d.connect(fb); fb.connect(d);
      var tail = d;
      if (c.createBiquadFilter) {
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3200, c.currentTime);
        d.connect(lp); tail = lp;
      }
      tail.connect(wet); wet.connect(master);
      return inp;
    } catch (e) { return null; }
  }

  function getContext() {
    if (!ctx) {
      var A = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!A) return null;
      try { ctx = new A(); } catch (e) { ctx = null; return null; }
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : LEVEL, ctx.currentTime);
      if (ctx.createDynamicsCompressor) {
        var comp = ctx.createDynamicsCompressor();
        master.connect(comp); comp.connect(ctx.destination);
      } else master.connect(ctx.destination);
      echoIn = buildEcho(ctx);
    }
    return ctx;
  }
  function unlock() {
    var c = getContext();
    if (c && c.state === 'suspended' && c.resume) {
      try { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
  }
  function noise() {
    var c = getContext();
    if (!noiseBuf) {
      var n = Math.floor(c.sampleRate * NOISE_SEC);
      noiseBuf = c.createBuffer(1, n, c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = c.createBufferSource(); s.buffer = noiseBuf; return s;
  }
  function ok() { if (muted) return null; var c = getContext(); return c && master ? c : null; }

  /* route a voice's gain node: optional stereo pan, optional echo send */
  function route(c, g, pan, echo) {
    var out = master;
    if (pan && c.createStereoPanner) {
      try {
        var p = c.createStereoPanner();
        p.pan.value = clamp(pan, -1, 1);
        p.connect(master); out = p;
      } catch (e) { out = master; }
    }
    g.connect(out);
    if (echo && echoIn) {
      var s = c.createGain();
      s.gain.value = clamp(echo, 0, 1);
      g.connect(s); s.connect(echoIn);
    }
  }
  /* envelope: quick (or slow, for swells) rise to peak, exponential fall */
  function env(param, at, dur, peak, attack) {
    var a = clamp(attack || 0.012, 0.004, dur * 0.9);
    param.setValueAtTime(0.0001, at);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + a);
    param.exponentialRampToValueAtTime(0.0001, at + dur);
  }

  /* tone(freq, dur, type, gain, rampTo, delay, o)
     o: { pan, echo (send 0–1), cut (lowpass Hz), cutTo, attack, detune } */
  function tone(freq, dur, type, gain, rampTo, delay, o) {
    var c = ok(); if (!c) return;
    o = o || {};
    freq = clamp(num(freq, 440), 20, 18000);
    dur = clamp(num(dur, 0.1), 0.02, 2);
    var at = c.currentTime + Math.max(0, num(delay, 0));
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (rampTo) osc.frequency.exponentialRampToValueAtTime(clamp(num(rampTo, freq), 20, 18000), at + dur);
    if (o.detune && osc.detune) osc.detune.setValueAtTime(o.detune, at);
    env(g.gain, at, dur, gain === undefined ? 0.2 : gain, o.attack);
    if (o.cut && c.createBiquadFilter) {
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(clamp(o.cut, 40, 18000), at);
      if (o.cutTo) f.frequency.exponentialRampToValueAtTime(clamp(o.cutTo, 40, 18000), at + dur);
      osc.connect(f); f.connect(g);
    } else osc.connect(g);
    route(c, g, o.pan, o.echo);
    osc.start(at); osc.stop(at + dur + 0.03);
  }
  /* filtered noise burst: type bandpass/highpass/lowpass, f0→f1 sweep
     o: { pan, echo, attack } */
  function hiss(dur, ftype, f0, f1, gain, delay, q, o) {
    var c = ok(); if (!c) return;
    o = o || {};
    dur = clamp(num(dur, 0.1), 0.01, 1.5);
    var at = c.currentTime + Math.max(0, num(delay, 0));
    var s = noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = ftype; f.Q.value = q || 0.9;
    f.frequency.setValueAtTime(clamp(num(f0, 1000), 20, 18000), at);
    if (f1) f.frequency.exponentialRampToValueAtTime(clamp(num(f1, f0), 20, 18000), at + dur);
    env(g.gain, at, dur, gain, o.attack || Math.min(0.02, dur / 3));
    s.connect(f); f.connect(g);
    route(c, g, o.pan, o.echo);
    s.start(at, Math.random() * Math.max(0, NOISE_SEC - dur - 0.05)); s.stop(at + dur + 0.03);
  }
  /* a short low thump that you feel more than hear */
  function sub(freq, dur, gain, delay) { tone(freq, dur, 'sine', gain, Math.max(30, freq * 0.4), delay, { attack: 0.005 }); }

  var CHORD = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];

  function tierOf(t, hi) { return clamp(Math.floor(num(t, 0)), 0, hi); }

  return {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : LEVEL, ctx.currentTime);
      return muted;
    },
    /* foil being pinched: a few tiny crackles scattered left and right */
    crinkle: function () {
      if (muted) return; unlock();
      for (var i = 0; i < 6; i++) {
        hiss(0.03 + Math.random() * 0.03, 'bandpass', 3600 + Math.random() * 3000, 0, 0.15,
          i * 0.04 + Math.random() * 0.02, 2.5, { pan: rnd(-0.45, 0.45) });
      }
      hiss(0.22, 'highpass', 6500, 9000, 0.035, 0.01, 0.7);
    },
    /* the top strip tearing off: noise sweeping up plus a low pull and a final snap */
    tear: function () {
      if (muted) return; unlock();
      hiss(0.34, 'bandpass', 900, 5200, 0.4, 0, 1.4, { pan: -0.15 });
      hiss(0.22, 'highpass', 3000, 7000, 0.12, 0.08, 0.9, { pan: 0.2 });
      hiss(0.03, 'bandpass', 2600, 0, 0.22, 0.32, 3);
      tone(110, 0.18, 'sine', 0.16, 70);
      sub(90, 0.14, 0.14, 0.3);
    },
    /* a card sliding out: a soft papery swish with a light touch at the start */
    slide: function () {
      if (muted) return; unlock();
      hiss(0.022, 'highpass', 3200, 0, 0.1);
      hiss(0.2, 'lowpass', 2600, 650, 0.2, 0.005, 0.9, { attack: 0.03 });
    },
    /* the rarity tell: a rising whoosh, longer and brighter for rarer cards */
    tell: function (tier) {
      if (muted) return; unlock();
      var t = tierOf(tier, 5), d = 0.3 + t * 0.15;
      hiss(d, 'bandpass', 500, 2400 + t * 900, 0.13 + t * 0.012, 0, 2.6, { attack: d * 0.8 });
      tone(200 + t * 40, d, 'sine', 0.07, 420 + t * 130, 0, { attack: d * 0.75 });
      if (t >= 3) tone(300 + t * 60, d * 0.9, 'triangle', 0.03, 640 + t * 200, d * 0.1, { attack: d * 0.7, cut: 1800, cutTo: 5200 });
    },
    /* the card snap; from tier 2 a chord that grows and brightens with rarity */
    flip: function (tier) {
      if (muted) return; unlock();
      var t = tierOf(tier, 5);
      hiss(0.045, 'highpass', 2000 + t * 900, 0, 0.28);
      tone(300 + t * 30, 0.06, 'triangle', 0.08, 180, 0, { cut: 1200 + t * 1400 });
      if (t >= 2) {
        var n = Math.min(CHORD.length, t + 2), cut = 1600 + t * 1500;
        for (var i = 0; i < n; i++) {
          var at = 0.04 + i * 0.05, len = Math.min(0.65 + t * 0.1, 1.15 - at);   // whole chord ends by 1.15 s
          tone(CHORD[i], len, 'sine', 0.065, null, at, { pan: (i % 2 ? 0.3 : -0.3) * (i / n), echo: 0.25 });
          tone(CHORD[i] * 2, len * 0.6, 'triangle', 0.018, null, at + 0.01, { cut: cut, pan: (i % 2 ? -0.2 : 0.2) });
        }
      }
      if (t >= 4) {
        hiss(1.05, 'highpass', 6000, 9000, 0.05, 0.1, 0.7, { pan: 0.25, attack: 0.2 });
        tone(130.81, 1.15, 'sine', 0.11, null, 0.02, { attack: 0.03 });
        sub(80, 0.25, 0.12, 0.01);
      }
    },
    /* a bright two-note shimmer, the second note a little to the right */
    coin: function () {
      if (muted) return; unlock();
      hiss(0.02, 'highpass', 5500, 0, 0.07, 0, 0.8, { pan: -0.2 });
      tone(1318.51, 0.08, 'square', 0.03, null, 0, { cut: 6000, pan: -0.25 });
      tone(1318.51 * 2, 0.06, 'sine', 0.025, null, 0.005, { pan: -0.25 });
      tone(1975.53, 0.2, 'square', 0.032, null, 0.06, { cut: 7000, cutTo: 2600, pan: 0.3, echo: 0.3 });
      tone(1975.53 * 2, 0.14, 'sine', 0.025, null, 0.065, { pan: 0.3, echo: 0.2 });
    },
    /* one note per scoring beat, climbing a pentatonic scale; multipliers ring brighter */
    note: function (k, bit) {
      if (muted) return; unlock();
      var i = clamp(Math.floor(num(k, 0)), 0, SCALE.length - 1), f = SCALE[i];
      var pan = (i / (SCALE.length - 1) - 0.5) * 0.4;
      if (bit === 'ch') {
        tone(f, 0.16, 'triangle', 0.13, null, 0, { pan: pan, echo: 0.22 });
        tone(f * 2, 0.08, 'sine', 0.03, null, 0.005, { pan: pan });
      } else {
        tone(f, 0.17, 'square', 0.045, null, 0, { cut: 3000 + i * 300, cutTo: 1400, pan: pan, echo: 0.25 });
        tone(f * 2, 0.12, 'sine', 0.06, null, 0.02, { pan: -pan, echo: 0.2 });
      }
      if (bit === 'tm') {
        tone(f * 1.5, 0.26, 'sawtooth', 0.035, null, 0.04, { cut: 4200, cutTo: 1500, pan: -pan * 1.5, echo: 0.35 });
        hiss(0.05, 'highpass', 5000, 0, 0.05, 0.03, 0.8);
      }
    },
    /* a low thump under a big hit, deeper for an overkill */
    boom: function (big) {
      if (muted) return; unlock();
      hiss(0.03, 'bandpass', 1800, 0, 0.18, 0, 1.2);
      tone(120, 0.42, 'sine', 0.3, 48, 0, { attack: 0.005 });
      hiss(0.45, 'lowpass', 800, 90, 0.17, 0.005, 0.9);
      if (big) {
        tone(62, 0.7, 'sine', 0.26, 32, 0.06, { attack: 0.01 });
        hiss(0.85, 'lowpass', 420, 60, 0.14, 0.05, 1.1, { attack: 0.05 });
        hiss(0.04, 'highpass', 2500, 0, 0.1, 0.06, 0.8);
      }
    },
    /* a clean hit: a small crack, a bright two-tone body and a short thump */
    hit: function () {
      if (muted) return; unlock();
      hiss(0.03, 'bandpass', 2600, 0, 0.16, 0, 1.6);
      tone(783.99, 0.18, 'triangle', 0.15, null, 0, { echo: 0.15 });
      tone(1174.66, 0.15, 'sine', 0.08, null, 0.04, { pan: 0.2, echo: 0.15 });
      sub(150, 0.12, 0.16, 0);
    },
    /* a miss: a dull, falling buzz with a soft breath of air */
    miss: function () {
      if (muted) return; unlock();
      tone(240, 0.22, 'sawtooth', 0.05, 130, 0, { cut: 1400, cutTo: 500 });
      hiss(0.12, 'lowpass', 900, 300, 0.06, 0, 0.8);
    },
    /* a short major arpeggio, a sparkle on top and a soft pad that fades out */
    fanfare: function () {
      if (muted) return; unlock();
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        tone(f, 0.4, 'triangle', 0.11, null, i * 0.12, { pan: (i - 1.5) * 0.15, echo: 0.25 });
        hiss(0.025, 'highpass', 4500, 0, 0.04, i * 0.12, 0.8);
      });
      tone(1567.98, 0.9, 'sine', 0.09, null, 0.5, { echo: 0.3 });
      [261.63, 392, 523.25, 659.25].forEach(function (f, i) {
        tone(f, 1.4, 'triangle', 0.035, null, 0.42, { attack: 0.3, cut: 1800, cutTo: 700, pan: (i % 2 ? 0.25 : -0.25), detune: i % 2 ? 6 : -6 });
      });
      sub(110, 0.2, 0.1, 0.36);
    }
  };
});
