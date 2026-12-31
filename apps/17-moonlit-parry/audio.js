/* MonoMint · NO.17 달빛 슬래시 (Moonlit Slash) — Web Audio synth v2.1.0
   Web Audio runtime synthesis only: oscillators and a tiny noise buffer.
   No audio files, no dependencies. The mute flag lives in the game's own
   record (monomint.moonlitslash.v2); this module only follows whatever value
   game.js hands it.

   Guards (enforced in one place, getContext()):
   · No AudioContext is built before the first user gesture (pointerdown /
     keydown / touchstart) — automation or page load never creates one.
   · While muted, getContext() returns null: nothing is built, nothing sounds.
   · The BGM loop runs only while the sound is on and the tab is visible;
     it suspends when the tab is hidden and resumes when it comes back.

   v2.1.0: a dreamy night-sword BGM (76 BPM, 8-bar, A minor pentatonic koto
   pluck over a moon-mist pad, soft taiko pulse and silver bell) that starts
   from 시작하기 / the first touch on the opening, plus the slash / parry /
   combo / hurt / boss / new-best effects from v2.0.0 polished. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MoonParryAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MASTER_GAIN = 0.26;
  var BGM_LEVEL = 0.9;

  var ctx = null, master = null, bgmGain = null, muted = false, noiseBuf = null;
  var gestureSeen = false;
  var bgmOn = false, bgmTimer = null, bgmNext = 0, bgmStep = 0, hiddenPaused = false;

  /* a gesture is anything a phone or a keyboard can do first */
  if (typeof document !== 'undefined' && document.addEventListener) {
    var markGesture = function () { gestureSeen = true; };
    document.addEventListener('pointerdown', markGesture, { passive: true });
    document.addEventListener('keydown', markGesture);
    document.addEventListener('touchstart', markGesture, { passive: true });
  }

  function getContext() {
    if (muted || !gestureSeen) return null;
    if (!ctx) {
      try {
        var AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime);
        master.connect(ctx.destination);
        bgmGain = ctx.createGain();
        bgmGain.gain.setValueAtTime(BGM_LEVEL, ctx.currentTime);
        bgmGain.connect(master);
      } catch (e) { ctx = null; master = null; bgmGain = null; return null; }
    }
    return ctx;
  }

  function ensureNoise() {
    if (!ctx) return null;
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      var seed = 12345;
      for (var i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = ((seed >> 16) & 1) ? 0.5 : -0.5; }
    }
    return noiseBuf;
  }

  function unlock() {
    if (muted || !gestureSeen) return;
    var c = getContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        var p = c.resume();
        if (p && p.then) p.then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* no audio device */ });
      } catch (e) { /* stay silent */ }
    } else if (bgmOn && !hiddenPaused && !bgmTimer) {
      startBgm();
    }
  }

  /* one oscillator note at an absolute time (delay relative to now) */
  function voice(freq, at, dur, type, gain, rampTo, pan, bus) {
    if (muted || !ctx || !master) return;
    try {
      var dest = bus || master;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, at);
      if (rampTo) { try { osc.frequency.exponentialRampToValueAtTime(Math.max(20, rampTo), at + dur); } catch (e) { /* ignore */ } }
      var pk = (gain === undefined ? 0.3 : gain);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pk), at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      if (pan && ctx.createStereoPanner) {
        var p = ctx.createStereoPanner();
        p.pan.value = pan;
        osc.connect(g); g.connect(p); p.connect(dest);
      } else {
        osc.connect(g); g.connect(dest);
      }
      osc.start(at); osc.stop(at + dur + 0.03);
    } catch (e) { /* the game never stops for sound */ }
  }

  /* one oscillator note now (delay in seconds from now) */
  function tone(freq, dur, type, gain, rampTo, delay) {
    if (muted || !gestureSeen) return;
    var c = getContext();
    if (!c || !master) return;
    voice(freq, c.currentTime + (delay || 0), dur, type, gain, rampTo, 0, master);
  }

  /* pitched noise burst at an absolute time */
  function noiseAt(at, dur, gain, freq, ftype, bus) {
    if (muted || !ctx || !master) return;
    try {
      var buf = ensureNoise();
      if (!buf) return;
      var src = ctx.createBufferSource(); src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = ftype || 'highpass';
      f.frequency.setValueAtTime(freq || 1200, at);
      var g = ctx.createGain();
      g.gain.setValueAtTime(gain === undefined ? 0.2 : gain, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(f); f.connect(g); g.connect(bus || master);
      src.start(at); src.stop(at + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  /* pitched noise burst now (delay in seconds from now) */
  function noise(dur, gain, delay, hp) {
    if (muted || !gestureSeen) return;
    var c = getContext();
    if (!c || !master) return;
    noiseAt(c.currentTime + (delay || 0), dur, gain, hp || 1200, 'highpass', master);
  }

  /* ---------- BGM: dreamy night-sword loop ----------
     8 bars of 4/4 at 76 BPM (eighth note = 0.395 s → 25.3 s loop).
     A minor pentatonic koto pluck (triangle + octave sine with a soft pitch
     fall), a cold moon-mist pad, a low sine drone with a soft taiko pulse,
     a background wind breath and one silver bell per bar. */
  var BGM_BPM = 76;
  var BGM_STEP = 60 / BGM_BPM / 2;
  var BGM_STEPS = 64;

  var BGM_CHORDS = [
    { bass: 110.00, pad: [220.00, 329.63] },          /* Am  · A2 */
    { bass: 110.00, pad: [261.63, 392.00] },          /* Am  · C4 G4 */
    { bass: 146.83, pad: [293.66, 440.00] },          /* Dm  · D3 */
    { bass: 130.81, pad: [261.63, 392.00] },          /* C   · C3 */
    { bass: 110.00, pad: [220.00, 329.63, 440.00] },  /* Am  · A3 E4 A4 */
    { bass: 98.00, pad: [196.00, 293.66] },           /* G   · G2 */
    { bass: 146.83, pad: [293.66, 440.00] },          /* Dm  · D3 */
    { bass: 110.00, pad: [220.00, 329.63] }           /* Am  · A3 */
  ];

  /* one line per bar, 8 eighth-note slots (0 = rest), A C D E G */
  var BGM_MELODY = [
    [440.00, 0, 523.25, 587.33, 0, 659.25, 0, 587.33],
    [523.25, 0, 440.00, 0, 392.00, 440.00, 0, 0],
    [587.33, 0, 659.25, 0, 783.99, 659.25, 587.33, 0],
    [523.25, 0, 587.33, 440.00, 0, 392.00, 0, 329.63],
    [440.00, 0, 659.25, 523.25, 587.33, 0, 659.25, 0],
    [783.99, 0, 659.25, 587.33, 0, 523.25, 587.33, 0],
    [440.00, 0, 523.25, 587.33, 659.25, 0, 783.99, 0],
    [659.25, 0, 587.33, 523.25, 440.00, 0, 0, 0]
  ];

  var BGM_BELL = { 7: 880.00, 15: 659.25, 23: 783.99, 31: 587.33, 39: 880.00, 47: 659.25, 55: 1046.50, 63: 783.99 };

  function koto(freq, at, gain, pan) {
    /* plucked koto: bright attack, quick fall, quiet octave shimmer */
    voice(freq, at, 0.62, 'triangle', gain, freq * 0.992, pan, bgmGain);
    voice(freq * 2, at, 0.24, 'sine', gain * 0.24, null, pan, bgmGain);
    voice(freq * 0.5, at, 0.5, 'sine', gain * 0.18, null, pan, bgmGain);
  }

  function stopTimer() {
    if (bgmTimer) {
      if (typeof clearInterval === 'function') clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function scheduleBgm() {
    if (!ctx || ctx.state !== 'running' || muted || !bgmOn || hiddenPaused) { stopTimer(); return; }
    while (bgmNext < ctx.currentTime + 0.35) {
      var step = bgmStep % BGM_STEPS;
      var bar = Math.floor(step / 8), s = step % 8;
      var ch = BGM_CHORDS[bar];
      if (s === 0) {
        voice(ch.bass, bgmNext, 1.3, 'sine', 0.24, null, 0, bgmGain);
        voice(72, bgmNext, 0.24, 'sine', 0.2, 44, 0, bgmGain);
        noiseAt(bgmNext, 0.18, 0.05, 160, 'lowpass', bgmGain);
        for (var i = 0; i < ch.pad.length; i++) {
          voice(ch.pad[i], bgmNext, 2.2, 'triangle', 0.05, null, (i - 1) * 0.28, bgmGain);
        }
        if (bar === 0 || bar === 4) noiseAt(bgmNext, 1.5, 0.02, 520, 'bandpass', bgmGain);
      }
      if (s === 4) {
        voice(ch.bass * 1.5, bgmNext, 0.4, 'sine', 0.09, null, 0, bgmGain);
        voice(64, bgmNext, 0.16, 'sine', 0.1, 46, 0, bgmGain);
      }
      var f = BGM_MELODY[bar][s];
      if (f) koto(f, bgmNext, 0.17, ((step % 4) - 1.5) * 0.08);
      var bell = BGM_BELL[step];
      if (bell) voice(bell, bgmNext, 0.95, 'sine', 0.05, null, 0.3, bgmGain);
      bgmNext += BGM_STEP;
      bgmStep++;
    }
  }

  function startBgm() {
    if (bgmTimer || !ctx || ctx.state !== 'running' || muted || !bgmOn || hiddenPaused) return;
    bgmStep = 0;
    bgmNext = ctx.currentTime + 0.08;
    scheduleBgm();
    if (typeof setInterval === 'function') bgmTimer = setInterval(scheduleBgm, 110);
  }

  function bgmStart() {
    bgmOn = true;
    if (muted || !gestureSeen) return;   /* silent mode: never builds a context */
    var c = getContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        var p = c.resume();
        if (p && p.then) p.then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* ignore */ });
      } catch (e) { /* ignore */ }
    } else if (!bgmTimer) {
      startBgm();
    }
  }

  function bgmStop() {
    bgmOn = false;
    stopTimer();
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) {
        hiddenPaused = true;
        stopTimer();
        try { ctx.suspend(); } catch (e) { /* no-op */ }
      } else {
        hiddenPaused = false;
        if (muted) return;
        try {
          ctx.resume().then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* ignore */ });
        } catch (e) { /* old browser */ }
      }
    });
  }

  /* --- slingshot pull: one sustained saw that tightens as the pull grows --- */
  var pullOsc = null, pullGain = null;
  function stopPull() {
    if (pullOsc) { try { pullOsc.stop(); } catch (e) { /* ignore */ } try { pullOsc.disconnect(); } catch (e2) { /* ignore */ } pullOsc = null; }
    if (pullGain) { try { pullGain.disconnect(); } catch (e3) { /* ignore */ } pullGain = null; }
  }
  function pullStart() {
    unlock();
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    stopPull();
    try {
      pullOsc = c.createOscillator(); pullGain = c.createGain();
      pullOsc.type = 'sawtooth';
      pullOsc.frequency.setValueAtTime(84, c.currentTime);
      pullGain.gain.setValueAtTime(0.0001, c.currentTime);
      pullGain.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 0.05);
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(700, c.currentTime);
      pullOsc.connect(f); f.connect(pullGain); pullGain.connect(master);
      pullOsc.start();
    } catch (e) { stopPull(); }
  }
  function pullSet(ratio) {
    if (!pullOsc || !ctx) return;
    try { pullOsc.frequency.setTargetAtTime(84 + Math.max(0, Math.min(1, ratio)) * 250, ctx.currentTime, 0.025); } catch (e) { /* ignore */ }
  }
  function pullEnd() { stopPull(); }

  /* rising pentatonic ladder: each combo step climbs one scale degree */
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36, 38, 40, 43, 45, 48];
  function noteOf(combo) {
    var n = Math.max(0, Math.min(SCALE.length - 1, (combo || 1) - 1));
    return 392 * Math.pow(2, SCALE[n] / 12);
  }

  var S = {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      if (muted) {
        stopPull();
        stopTimer();
        if (ctx) { try { ctx.suspend(); } catch (e) { /* ignore */ } }
      }
      try { if (master && ctx) master.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime); } catch (e) { /* ignore */ }
      if (!muted && bgmOn && ctx) {
        try {
          ctx.resume().then(function () { if (bgmOn && !muted && !hiddenPaused) startBgm(); }).catch(function () { /* ignore */ });
        } catch (e) { /* ignore */ }
      }
      return muted;
    },
    bgmStart: bgmStart,
    bgmStop: bgmStop,
    getState: function () {
      return {
        muted: muted, bgm: bgmOn, timer: !!bgmTimer, hasCtx: !!ctx,
        ctxState: ctx ? ctx.state : 'none', gesture: gestureSeen, step: bgmStep,
        hidden: hiddenPaused
      };
    },

    ui: function () { unlock(); tone(660, 0.06, 'square', 0.14, 880); },

    /* run begins: 3-note rise */
    start: function () {
      unlock();
      var seq = [392, 523.25, 659.25];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === 2 ? 0.16 : 0.09, 'triangle', 0.2, null, i * 0.07);
    },

    /* slingshot tension */
    pullStart: pullStart,
    pullSet: pullSet,
    pullEnd: pullEnd,

    /* launch: whoosh + thump (golden adds a bright chime) */
    fire: function (golden) {
      unlock();
      stopPull();
      noise(0.14, 0.18, 0, 1400);
      tone(golden ? 523.25 : 330, 0.16, 'square', 0.16, golden ? 1046.5 : 660);
      tone(golden ? 1046.5 : 220, 0.2, 'triangle', 0.14, null, 0.02);
      if (golden) { tone(1318.51, 0.24, 'triangle', 0.14, null, 0.05); tone(1567.98, 0.3, 'square', 0.1, null, 0.1); }
    },

    /* slash on a combo hit: frequency climbs the scale with the combo count */
    slash: function (combo, golden) {
      unlock();
      var f = noteOf(combo);
      tone(f, 0.075, 'square', 0.17);
      tone(f * 1.5, 0.1, 'triangle', 0.12, null, 0.03);
      noise(0.045, 0.11, 0, 2800);
      tone(f * 3, 0.06, 'sine', 0.05, null, 0.01);          /* blade shimmer */
      if ((combo || 1) >= 3) tone(f * 2, 0.09, 'square', 0.08, null, 0.02);
      if (golden) { tone(f * 2, 0.14, 'triangle', 0.12, null, 0.04); tone(f * 3, 0.16, 'square', 0.07, null, 0.07); }
    },

    /* bouncing off an arena wall: short woody boing */
    wallBounce: function () {
      unlock();
      tone(196, 0.07, 'triangle', 0.16, 294, 0);
      noise(0.03, 0.07, 0, 2000);
    },
    /* last rebound used up: soft poof before the hero zips home */
    endBounce: function () {
      unlock();
      tone(330, 0.1, 'triangle', 0.12, 196, 0);
      noise(0.05, 0.06, 0, 2400);
    },

    hitFoe: function () { unlock(); tone(262, 0.06, 'square', 0.1, 196); noise(0.04, 0.08, 0, 1600); },
    kill: function () {
      unlock();
      var seq = [659.25, 880, 1174.66];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.08, 'square', 0.13, null, i * 0.045);
      noise(0.12, 0.12, 0, 1200);
    },
    bossHurt: function () { unlock(); tone(130.81, 0.14, 'sawtooth', 0.13, 82); },

    /* the guardian's ward deflects: dull glassy knock (parry clang) */
    ward: function () {
      unlock();
      tone(330, 0.1, 'triangle', 0.14, 220);
      tone(494, 0.12, 'triangle', 0.1, 370, 0.03);
      tone(1480, 0.16, 'sine', 0.06, 1180, 0.01);
      noise(0.05, 0.06, 0, 3000);
    },

    /* combo milestones 3 / 5 / 10+ */
    combo: function (n) {
      unlock();
      var big = (n || 10) >= 10;
      var f = big ? 783.99 : 659.25;
      tone(f, 0.08, 'triangle', 0.16);
      tone(f * 1.25, 0.08, 'triangle', 0.14, null, 0.06);
      tone(f * 1.5, 0.12, 'triangle', 0.14, null, 0.12);
      if (big) { tone(f * 2, 0.22, 'square', 0.12, null, 0.18); noise(0.2, 0.1, 0.16, 2600); }
    },

    /* gauge full: next shot is the golden awakened shot */
    feverReady: function () {
      unlock();
      var seq = [659.25, 880, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.26 : 0.07, 'square', 0.12, null, i * 0.05);
      tone(1046.5, 0.4, 'triangle', 0.1, null, 0.28);
      noise(0.25, 0.08, 0.2, 2400);
    },
    feverShot: function () {
      unlock();
      var seq = [523.25, 783.99, 1046.5, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.09, 'square', 0.14, null, i * 0.05);
      tone(2093, 0.32, 'triangle', 0.12, null, 0.2);
      noise(0.3, 0.12, 0, 1800);
    },
    feverEnd: function () {
      unlock();
      tone(783.99, 0.1, 'triangle', 0.12);
      tone(523.25, 0.2, 'triangle', 0.1, null, 0.09);
    },

    /* mini charging up: short blip that climbs with its charge ratio */
    charge: function (ratio) {
      unlock();
      var f = 294 + Math.max(0, Math.min(1, ratio || 0)) * 220;
      tone(f, 0.1, 'sawtooth', 0.12, f * 1.25);
    },
    /* a mini fires its line attack */
    foeFire: function () {
      unlock();
      tone(180, 0.22, 'sawtooth', 0.2, 70);
      noise(0.16, 0.14, 0.01, 700);
    },
    /* all minis dazed after an awakened shot */
    dazed: function () {
      unlock();
      var seq = [880, 740, 622, 523.25];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.1, 'triangle', 0.12, null, i * 0.06);
    },

    /* hero loses a heart */
    hurt: function () {
      unlock();
      tone(196, 0.26, 'sawtooth', 0.22, 70);
      tone(98, 0.32, 'square', 0.14, 46, 0.02);
      noise(0.2, 0.15, 0.01, 400);
    },
    heal: function () {
      unlock();
      tone(523.25, 0.1, 'triangle', 0.14);
      tone(659.25, 0.1, 'triangle', 0.13, null, 0.08);
      tone(783.99, 0.2, 'triangle', 0.13, null, 0.16);
    },

    /* a wave is cleared and the synergy draft opens */
    waveClear: function () {
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.1, 'square', 0.14, null, i * 0.075);
      tone(523.25, 0.32, 'triangle', 0.14, null, 0.3);
      noise(0.2, 0.08, 0.3, 2400);
    },
    synergyPick: function () {
      unlock();
      var seq = [783.99, 987.77, 1174.66, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.12, 'triangle', 0.14, null, i * 0.055);
      noise(0.08, 0.06, 0.02, 3000);
    },

    /* the guardian changes phase: deep gong + whoosh */
    phaseUp: function (p) {
      unlock();
      var base = p === 2 ? 73.42 : 98;
      tone(base, 0.7, 'triangle', 0.26, base * 0.9);
      tone(base * 2, 0.5, 'sawtooth', 0.08, base * 1.5, 0.02);
      tone(base * 3, 0.35, 'square', 0.07, null, 0.12);
      noise(0.5, 0.14, 0.02, 300);
    },

    /* the guardian dissolves into moon dust */
    bossDown: function () {
      unlock();
      var seq = [1046.5, 880, 783.99, 659.25, 523.25, 392];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.16, 'square', 0.12, null, i * 0.07);
      tone(130.81, 0.9, 'triangle', 0.22, 65, 0.1);
      noise(0.6, 0.16, 0.1, 500);
    },

    /* victory fanfare */
    win: function () {
      unlock();
      var seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.5 : 0.12, 'square', 0.14, null, i * 0.095);
      tone(523.25, 0.7, 'triangle', 0.16, null, 0.48);
      tone(659.25, 0.7, 'triangle', 0.13, null, 0.48);
      tone(783.99, 0.7, 'triangle', 0.12, null, 0.48);
      noise(0.4, 0.1, 0.48, 2600);
    },

    /* defeat: falling notes */
    lose: function () {
      unlock();
      var seq = [392, 329.63, 261.63, 196];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === 3 ? 0.55 : 0.2, 'triangle', 0.17, null, i * 0.16);
    },

    /* new record: quick sparkle */
    newBest: function () {
      unlock();
      var seq = [1046.5, 1318.51, 1567.98, 2093, 1567.98, 2093, 2637.02];
      for (var i = 0; i < seq.length; i++) tone(seq[i], i === seq.length - 1 ? 0.34 : 0.1, 'square', 0.11, null, i * 0.075);
    }
  };
  return S;
});
