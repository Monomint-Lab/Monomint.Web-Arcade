/*!
 * Orbit Merge — audio.js — v1.6.2
 * All sound is synthesised at runtime with the Web Audio API.
 * No audio files, no samples, no network requests.
 * MIT License — see /LEGAL.md
 */
(function () {
  'use strict';

  var KEY = 'orbitmerge.muted';
  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var enabled = true;

  try { enabled = localStorage.getItem(KEY) !== '1'; } catch (e) { /* storage blocked */ }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) { ctx.resume(); }
      return ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { return null; }
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.30;
      master.connect(ctx.destination);
    } catch (e) {
      ctx = null;
      return null;
    }
    return ctx;
  }

  /* One shaped oscillator note. */
  function note(o) {
    if (!enabled) { return; }
    var c = ensure();
    if (!c) { return; }
    var t0 = c.currentTime + (o.delay || 0);
    var dur = o.dur || 0.12;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(30, o.freq), t0);
    if (o.to && o.to !== o.freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + dur);
    }
    var peak = (o.gain == null ? 0.22 : o.gain);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise(dur, gain, filterHz) {
    if (!enabled) { return; }
    var c = ensure();
    if (!c) { return; }
    if (!noiseBuf) {
      var len = Math.floor(c.sampleRate * 0.8);
      noiseBuf = c.createBuffer(1, len, c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
    }
    var t0 = c.currentTime;
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var bp = c.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(filterHz || 900, t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(120, (filterHz || 900) * 0.25), t0 + dur);
    var g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  var Sfx = {
    unlock: function () { ensure(); },

    isEnabled: function () { return enabled; },

    setEnabled: function (v) {
      enabled = !!v;
      try { localStorage.setItem(KEY, enabled ? '0' : '1'); } catch (e) { /* ignore */ }
      if (enabled) { ensure(); note({ freq: 520, to: 760, dur: 0.1, type: 'triangle', gain: 0.14 }); }
      return enabled;
    },

    toggle: function () { return Sfx.setEnabled(!enabled); },

    tap: function () {
      note({ freq: 300, to: 420, dur: 0.06, type: 'triangle', gain: 0.12 });
    },

    drop: function () {
      note({ freq: 420, to: 210, dur: 0.11, type: 'sine', gain: 0.18 });
    },

    /* The core meeting the stack: a short woody thump whose weight follows how
       far it fell. Kept quiet so the merge tones stay on top. */
    land: function (dropCells) {
      var d = Math.min(Math.max(dropCells == null ? 4 : dropCells, 0), 8);
      note({ freq: 168 + d * 5, to: 84, dur: 0.09, type: 'sine', gain: 0.14 });
      note({ freq: 300 + d * 10, to: 170, dur: 0.045, type: 'triangle', gain: 0.045, delay: 0.004 });
    },

    /* Slam drop: the falling core pressed down the rest of the way — a quick
       downward sweep under the landing thump. */
    slam: function () {
      note({ freq: 620, to: 240, dur: 0.1, type: 'triangle', gain: 0.1 });
    },

    /* Two or more cores merged in one landing: an open chord above the normal
       merge tone, a step brighter when three neighbours joined in. */
    multi: function (n) {
      var lift = (n >= 3) ? 1.5 : 1.0;
      var ratios = [1, 1.25, 1.5, 2];
      var gains = [0.15, 0.1, 0.08, 0.055];
      for (var i = 0; i < ratios.length; i++) {
        note({
          freq: 392 * lift * ratios[i],
          dur: 0.24 + i * 0.012,
          type: i === 0 ? 'triangle' : 'sine',
          gain: gains[i],
          delay: i * 0.028
        });
      }
    },

    blocked: function () {
      note({ freq: 150, to: 96, dur: 0.13, type: 'square', gain: 0.10 });
    },

    /* Core swapped into (or out of) the hold slot: a quick two-step slide. */
    hold: function () {
      note({ freq: 470, to: 700, dur: 0.08, type: 'triangle', gain: 0.13 });
      note({ freq: 700, to: 560, dur: 0.1, type: 'sine', gain: 0.09, delay: 0.05 });
    },

    /* Ceiling danger: two low steps, distinct from the game-over fall. */
    warn: function () {
      note({ freq: 196, to: 174, dur: 0.16, type: 'triangle', gain: 0.14 });
      note({ freq: 165, to: 147, dur: 0.2, type: 'sine', gain: 0.11, delay: 0.15 });
    },

    /* Rising floor: a short upward grind under a low thump, so the push reads
       as the board itself moving rather than a core landing. */
    rise: function () {
      note({ freq: 118, to: 236, dur: 0.2, type: 'sawtooth', gain: 0.055 });
      note({ freq: 168, to: 120, dur: 0.14, type: 'triangle', gain: 0.12, delay: 0.02 });
      note({ freq: 72, to: 48, dur: 0.26, type: 'sine', gain: 0.2, delay: 0.03 });
      noise(0.2, 0.08, 560);
    },

    /* Pitch rises with the level and with the combo step. */
    merge: function (level, chain) {
      var base = 300 * Math.pow(1.115, Math.max(0, level - 1));
      var step = Math.min(chain || 1, 6);
      var lift = 1 + (step - 1) * 0.06;
      note({ freq: base * lift, to: base * lift * 1.9, dur: 0.13, type: 'triangle', gain: 0.20 });
      note({ freq: base * 2 * lift, to: base * 2.6 * lift, dur: 0.10, type: 'sine', gain: 0.10, delay: 0.045 });
    },

    /* 6 + 6 core explosion: heavy sub-bass thump plus a bright sparkle tail.
       Nothing sampled — the weight comes from a fast pitch drop and a low
       triangle, the sparkle from four short high sines. */
    burst: function () {
      noise(0.55, 0.34, 1700);
      note({ freq: 150, to: 44, dur: 0.62, type: 'sine', gain: 0.30 });
      note({ freq: 96, to: 40, dur: 0.46, type: 'triangle', gain: 0.17, delay: 0.012 });
      note({ freq: 180, to: 60, dur: 0.5, type: 'sawtooth', gain: 0.13 });
      [1046.5, 1318.5, 1568.0, 2093.0].forEach(function (f, i) {
        note({ freq: f, to: f * 1.01, dur: 0.17, type: 'sine', gain: 0.055, delay: 0.05 + i * 0.045 });
      });
    },

    /* Chain chord: one triad per drop, rising a step for every extra link in
       the chain (×1 → ×5+). Root notes climb a major scale so the reward is
       audible even when the cores themselves are small. */
    chain: function (step) {
      var s = Math.min(Math.max(step || 1, 1), 5);
      var roots = [392.00, 440.00, 493.88, 587.33, 659.25];
      var root = roots[s - 1];
      var ratios = [1, 1.25, 1.5];
      var gains = [0.15, 0.10, 0.075];
      for (var i = 0; i < 3; i++) {
        note({
          freq: root * ratios[i],
          dur: 0.2 + s * 0.012,
          type: i === 0 ? 'triangle' : 'sine',
          gain: gains[i],
          delay: i * 0.032
        });
      }
      if (s >= 3) {
        note({ freq: root * 2, to: root * 2.2, dur: 0.18, type: 'sine', gain: 0.06, delay: 0.06 });
      }
    },

    /* Small confirm chime for copying a result. */
    chime: function () {
      note({ freq: 880, to: 1174.7, dur: 0.13, type: 'sine', gain: 0.12 });
      note({ freq: 1318.5, dur: 0.16, type: 'sine', gain: 0.07, delay: 0.08 });
    },

    /* Difficulty phase up: two rising notes, distinct from fever. */
    phase: function () {
      note({ freq: 520, to: 780, dur: 0.14, type: 'triangle', gain: 0.14 });
      note({ freq: 780, to: 1170, dur: 0.18, type: 'sine', gain: 0.10, delay: 0.09 });
    },

    fever: function () {
      [0, 0.08, 0.16, 0.24].forEach(function (d, i) {
        note({ freq: 440 * Math.pow(1.26, i), dur: 0.16, type: 'triangle', gain: 0.16, delay: d });
      });
    },

    /* Live record break: short bright arpeggio, distinct from FEVER. */
    newBest: function () {
      [0, 0.075, 0.15, 0.24].forEach(function (d, i) {
        note({ freq: 523.25 * Math.pow(1.26, i), dur: 0.19, type: 'triangle', gain: 0.17, delay: d });
      });
      note({ freq: 1046.5, to: 1568, dur: 0.3, type: 'sine', gain: 0.09, delay: 0.25 });
    },

    /* Daily target reached. */
    goal: function () {
      note({ freq: 659.25, to: 987.77, dur: 0.16, type: 'triangle', gain: 0.14 });
      note({ freq: 987.77, dur: 0.22, type: 'sine', gain: 0.10, delay: 0.11 });
    },

    start: function () {
      [0, 0.09, 0.18].forEach(function (d, i) {
        note({ freq: 392 * Math.pow(1.26, i), dur: 0.18, type: 'sine', gain: 0.15, delay: d });
      });
    },

    over: function () {
      note({ freq: 330, to: 165, dur: 0.55, type: 'triangle', gain: 0.20 });
      note({ freq: 220, to: 110, dur: 0.7, type: 'sine', gain: 0.16, delay: 0.12 });
      noise(0.6, 0.14, 700);
    }
  };

  window.Sfx = Sfx;
})();
