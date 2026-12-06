/*!
 * Orbit Merge — audio.js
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

    blocked: function () {
      note({ freq: 150, to: 96, dur: 0.13, type: 'square', gain: 0.10 });
    },

    /* Pitch rises with the level and with the combo step. */
    merge: function (level, chain) {
      var base = 300 * Math.pow(1.115, Math.max(0, level - 1));
      var step = Math.min(chain || 1, 6);
      var lift = 1 + (step - 1) * 0.06;
      note({ freq: base * lift, to: base * lift * 1.9, dur: 0.13, type: 'triangle', gain: 0.20 });
      note({ freq: base * 2 * lift, to: base * 2.6 * lift, dur: 0.10, type: 'sine', gain: 0.10, delay: 0.045 });
    },

    burst: function () {
      noise(0.5, 0.35, 1800);
      note({ freq: 180, to: 60, dur: 0.5, type: 'sawtooth', gain: 0.16 });
      note({ freq: 700, to: 1400, dur: 0.35, type: 'sine', gain: 0.12, delay: 0.04 });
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
