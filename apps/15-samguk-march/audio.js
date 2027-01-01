/* MonoMint · NO.15 삼국 대행진 — Audio engine (v1.35.0)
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
  var away = false;            // the page is in the background: nothing sounds
  var LEVEL = 0.45;            // v1.35.0: louder than 0.28 for phone speakers, with a limiter after it

  function getContext() {
    if (!ctx) {
      var AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : LEVEL, ctx.currentTime);
      var limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = 0.003;
      master.connect(limit);
      limit.connect(ctx.destination);
      ctx.onstatechange = sync;
    }
    return ctx;
  }

  function unlock() {
    if (away) return;
    var c = getContext();
    if (!c) return;
    if (c.state !== 'running' && c.state !== 'closed') { var p = c.resume(); if (p && p.then) p.then(sync, function () {}); }
    else sync();
  }

  function tone(freq, duration, type, gain, rampTo, delay) {
    if (muted || away) return;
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
    if (muted || away) return;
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

  /* ---------- v1.35.0 background music: two synthesized loops, no audio files ----------
     Notes are MIDI numbers, one per eighth note, eight bars each; 0 is a rest. */
  var SONGS = {
    lobby: {
      bpm: 84, lead: 'triangle', leadGain: 0.11, hold: 2.4, bassType: 'sine', bassGain: 0.13,
      melody: [
        74, 0, 76, 79, 0, 76, 74, 0,   71, 0, 74, 0, 69, 0, 0, 0,
        67, 0, 69, 71, 0, 74, 71, 0,   69, 0, 0, 0, 0, 0, 64, 67,
        74, 0, 76, 79, 0, 81, 79, 0,   76, 0, 74, 0, 71, 0, 0, 0,
        69, 0, 71, 74, 0, 71, 69, 0,   67, 0, 0, 0, 0, 0, 0, 0
      ],
      bass: [43, 50, 40, 47, 36, 43, 38, 45]       // two per bar pair, on beats 1 and 3
    },
    battle: {
      bpm: 132, lead: 'square', leadGain: 0.05, hold: 1.5, bassType: 'sawtooth', bassGain: 0.07, drums: true,
      melody: [
        69, 0, 69, 72, 74, 0, 72, 69,   76, 0, 74, 72, 74, 0, 0, 0,
        69, 0, 69, 72, 74, 0, 76, 79,   81, 0, 79, 76, 74, 0, 0, 0,
        81, 81, 0, 79, 76, 0, 74, 76,   79, 0, 76, 74, 72, 0, 0, 0,
        74, 0, 72, 69, 72, 0, 74, 76,   69, 0, 0, 67, 69, 0, 0, 0
      ],
      bass: [45, 45, 41, 43, 45, 48, 43, 45]       // one per bar, pulsing
    }
  };
  var want = null, playing = null, bus = null, timer = null, step = 0, nextAt = 0, wait = 0;

  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function voice(freq, at, duration, type, gain, rampTo) {
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (rampTo) osc.frequency.exponentialRampToValueAtTime(rampTo, at + duration);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g); g.connect(bus);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  function playStep(song, i, at, len) {
    var bar = Math.floor(i / 8), beat = i % 8, note = song.melody[i];
    if (note) voice(hz(note), at, len * song.hold, song.lead, song.leadGain);
    if (song.drums) {
      voice(hz(song.bass[bar]) * (beat % 4 === 3 ? 2 : 1), at, len * 0.8, song.bassType, song.bassGain);
      if (beat === 0 || beat === 4) voice(120, at, 0.16, 'sine', 0.3, 45);     // war drum
      if (beat === 2 || beat === 6 || (bar === 7 && beat > 3)) voice(330, at, 0.07, 'triangle', 0.09, 160);
    } else if (beat === 0 || beat === 4) {
      var root = song.bass[bar];
      voice(hz(beat ? root + 7 : root), at, len * 4, song.bassType, song.bassGain);
    }
  }

  function schedule() {
    if (!playing) return;
    var song = SONGS[playing], len = 30 / song.bpm;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;   // a slow timer never piles notes up
    while (nextAt < ctx.currentTime + 0.35) {
      playStep(song, step, nextAt, len);
      step = (step + 1) % song.melody.length;
      nextAt += len;
    }
  }

  function stopSong() {
    if (timer) { clearInterval(timer); timer = null; }
    if (bus) {
      var old = bus;
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
      setTimeout(function () { old.disconnect(); }, 500);
      bus = null;
    }
    playing = null;
  }

  /* what should be heard now: nothing while muted, hidden or before the first touch */
  function sync() {
    var should = (!muted && !away && ctx && ctx.state === 'running') ? want : null;
    if (should === playing) return;
    stopSong();
    if (!should) return;
    playing = should;
    bus = ctx.createGain();
    bus.gain.setValueAtTime(0.7, ctx.currentTime);
    bus.connect(master);
    step = 0;
    nextAt = ctx.currentTime + 0.05 + wait;
    wait = 0;
    schedule();
    timer = setInterval(schedule, 100);
  }

  function setAway(val) {
    away = !!val;
    sync();
    if (!ctx) return;
    if (away) { var s = ctx.suspend(); if (s && s.catch) s.catch(function () {}); }
    else if (!muted) unlock();
  }

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    away = document.hidden;
    document.addEventListener('visibilitychange', function () { setAway(document.hidden); });
    window.addEventListener('pagehide', function () { setAway(true); });
    window.addEventListener('pageshow', function () { setAway(document.hidden); });
    /* browsers only allow sound after a touch or a key */
    ['pointerup', 'click', 'keydown'].forEach(function (type) {
      document.addEventListener(type, function () { if (!muted) unlock(); }, true);
    });
  }

  return {
    unlock: unlock,
    /* 'lobby' | 'battle' | null; `delay` seconds leaves room for the win or lose jingle */
    music: function (name, delay) {
      if (name === want) return;
      want = name; wait = delay || 0;
      sync();
    },
    info: function () { return { state: ctx ? ctx.state : 'none', want: want, playing: playing, muted: muted, away: away }; },
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) master.gain.setValueAtTime(muted ? 0 : LEVEL, ctx.currentTime);
      sync();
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
