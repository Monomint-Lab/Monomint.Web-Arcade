/*!
 * 별수없다 (Starstuck, 옛 이름 Orbit Merge) — audio.js — v1.8.0
 * All sound is synthesised at runtime with the Web Audio API.
 * No audio files, no samples, no network requests.
 * v1.6.3 adds an original 8-bit arcade BGM loop (square lead, triangle bass,
 * chip pulse) on its own sub-gain, so the effects always stay on top.
 * (v1.6.4 retuned the daily goals, v1.6.5 the opening spawn odds and the
 * rescue mix, v1.6.6 the FEVER gauge, v1.6.7 the daily-result wording, all
 * in game.js; v1.6.8 only added search-index metadata (canonical, JSON-LD,
 * robots.txt, sitemap.xml) outside the scripts, and v1.6.9 added the
 * lifetime score histogram in game.js/style.css/index.html, and v1.7.0
 * the ceiling warning/aim redraw in game.js, and v1.7.1 the strip layout
 * above the board in game.js/style.css, and v1.7.2 the small-screen records
 * sheet in style.css, and v1.7.3 the run summary (best combo · bursts ·
 * drops) on the result panel in game.js/style.css/index.html, and v1.7.4 the
 * result panel's one-tap mode switch in game.js/style.css/index.html, and
 * v1.7.5 the ?mode=daily deep link plus the portal shortcut in
 * game.js/index.html/portal, and v1.7.6 the live DAILY CLEAR banner in
 * game.js/style.css/index.html — plus this file's Sfx.dailyClear fanfare.)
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

  /* Background music has its own preference and its own sub-gain, so turning
     the music off (records sheet) is separate from the whole-app mute (M). */
  var BGM_KEY = 'orbitmerge.bgm';
  var BGM_LEVEL = 0.12;        /* sub-gain under the 0.30 master */
  var BGM_BPM = 76;
  var BGM_BPM_FEVER = 88;
  var BGM_SEED = 1224;         /* same seed, same melody on every load */
  var BGM_STEPS = 32;          /* eighth notes: four 4/4 bars per phrase */
  var bgmOn = true;

  try { bgmOn = localStorage.getItem(BGM_KEY) !== '0'; } catch (e) { /* storage blocked */ }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) { ctx.resume(); }
      return ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { return null; }
    try {
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 6;
      comp.attack.value = 0.004; comp.release.value = 0.24;
      master = ctx.createGain();
      master.gain.value = 0.30;
      master.connect(comp); comp.connect(ctx.destination);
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

  /* One shared noise buffer for the effects and the BGM hi-hat ticks. */
  function getNoise() {
    var c = ensure();
    if (!c) { return null; }
    if (!noiseBuf) {
      var len = Math.floor(c.sampleRate * 0.8);
      noiseBuf = c.createBuffer(1, len, c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
    }
    return noiseBuf;
  }

  function noise(dur, gain, filterHz) {
    if (!enabled) { return; }
    var c = ensure();
    if (!c) { return; }
    if (!getNoise()) { return; }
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

  /* ------------------------------------------------------------------ *
   * Cozy lo-fi BGM (v1.16.0)
   *
   * An original D dorian loop, two four-bar phrases:
   *   · warm pad   — seventh chords through a low-pass, ducked on each beat
   *   · soft keys  — seeded arpeggio over the chord tones
   *   · bass/kick  — a round sine root and a muffled thump
   *   · FEVER      — a gentle high octave on top, 76 → 88 BPM
   * Everything is scheduled ahead of time on the audio clock and mixed into
   * bgmGain, a 0.12 sub-gain under master, so effects cut straight through.
   * ------------------------------------------------------------------ */
  var bgmGain = null;
  var bgmDelayIn = null; /* ping-pong delay send for the arp (v1.21.0) */
  var bgmPad = null;   /* pad bus: the sidechain dip lives here */
  var bgm = {
    wanted: false,   /* a run asked for music (startBgm .. stopBgm) */
    playing: false,  /* the scheduler is running */
    timer: 0,
    step: 0,
    next: 0,
    phrase: 0,
    fever: false
  };

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* D dorian sevenths as MIDI notes. */
  var DM7 = [50, 53, 57, 60];
  var G7 = [43, 47, 50, 53];
  var CMAJ7 = [48, 52, 55, 59];
  var AM7 = [45, 48, 52, 55];
  var PHRASES = [[DM7, G7, DM7, AM7], [CMAJ7, G7, DM7, DM7]];

  /* One seeded arpeggio per phrase: a chord-tone index per eighth, -1 rests. */
  var ARPS = (function (seed) {
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    return PHRASES.map(function () {
      var line = [];
      for (var i = 0; i < BGM_STEPS; i++) {
        line.push(i % 8 === 0 || rnd() < 0.55 ? Math.floor(rnd() * 4) : -1);
      }
      return line;
    });
  })(BGM_SEED);

  /* The BGM bus. Created on the first start so a page that never plays music
     (or has it turned off) never builds the node. */
  function bgmBus() {
    var c = ensure();
    if (!c) { return null; }
    if (!bgmGain) {
      bgmGain = c.createGain();
      bgmGain.gain.value = BGM_LEVEL;
      bgmGain.connect(master);
      /* Dotted-eighth ping-pong: arp notes bounce left/right into space. */
      var dl = c.createDelay(1); dl.delayTime.value = 60 / BGM_BPM * 0.75;
      var fb = c.createGain(); fb.gain.value = 0.34;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      var wet = c.createGain(); wet.gain.value = 0.4;
      bgmDelayIn = c.createGain();
      bgmDelayIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl);
      lp.connect(wet); wet.connect(bgmGain);
    }
    return bgmGain;
  }

  /* A soft voice: slow-enough attack, optional low-pass, any bus. */
  function bgmVoice(t, freq, dur, type, gain, attack, cutoff, bus, opts) {
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    var out = bus || bgmGain;
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    var node = g;
    if (cutoff) {
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(cutoff, t);
      g.connect(lp);
      node = lp;
    }
    if (opts && opts.pan && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner(); p.pan.value = opts.pan;
      node.connect(p); node = p;
    }
    node.connect(out);
    if (opts && opts.delay && bgmDelayIn) {
      var s = ctx.createGain(); s.gain.value = opts.delay;
      node.connect(s); s.connect(bgmDelayIn);
    }
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function bgmTick(t, gain) {
    var buf = getNoise();
    if (!buf) { return; }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, t);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(hp);
    hp.connect(g);
    g.connect(bgmGain);
    src.start(t);
    src.stop(t + 0.06);
  }

  function bgmStepDur() { return 60 / (bgm.fever ? BGM_BPM_FEVER : BGM_BPM) / 2; }

  function bgmPlayStep(step, t) {
    var chord = PHRASES[bgm.phrase][Math.floor(step / 8)];
    var sd = bgmStepDur();
    var i;
    if (step % 8 === 0) {
      for (i = 0; i < chord.length; i++) {
        bgmVoice(t, hz(chord[i] + 12), sd * 8, 'sawtooth', 0.09, 0.35, 750, bgmPad);
      }
    }
    var k = ARPS[bgm.phrase][step];
    /* A touch of swing on the off-beats. */
    var sw = step % 2 ? sd * 0.12 : 0;
    if (k >= 0) {
      bgmVoice(t + sw, hz(chord[k] + 24), sd * 2.2, 'triangle', 0.30, 0.02, 1800, null, { pan: step % 4 < 2 ? -0.35 : 0.35, delay: 0.55 });
    }
    if (step % 4 === 0) {
      bgmVoice(t, hz(chord[0] - 12), sd * 3, 'sine', 0.40, 0.03);
      bgmVoice(t, 70, 0.14, 'sine', 0.35, 0.006);
    }
    /* Sidechain feel: the pad ducks on every beat and swells back. */
    if (step % 2 === 0) {
      bgmPad.gain.setValueAtTime(0.6, t);
      bgmPad.gain.linearRampToValueAtTime(1, t + sd * 1.4);
    } else {
      bgmTick(t + sw, 0.035);
    }
    if (step === BGM_STEPS - 2) { /* 별 반짝임: 프레이즈 끝에서 위로 흩어진다 */
      [86, 89, 93].forEach(function (m, i) {
        bgmVoice(t + i * sd * 0.5, hz(m), sd * 2.4, 'sine', 0.07, 0.01, 0, null, { pan: -0.5 + i * 0.5, delay: 0.7 });
      });
    }
    if (bgm.fever && step % 2 === 0) {
      bgmVoice(t, hz(chord[(step / 2) % 4] + 36), sd, 'sine', 0.12, 0.02, 0, null, { pan: step % 4 ? 0.5 : -0.5, delay: 0.4 });
    }
  }

  /* Look-ahead scheduler: notes are queued on the audio clock ~180ms ahead,
     so a throttled timer can never make the loop stutter. */
  function bgmPump() {
    if (!bgm.playing || !ctx || !bgmGain) { return; }
    var horizon = ctx.currentTime + 0.18;
    var guard = 0;
    while (bgm.next < horizon && guard < 48) {
      guard += 1;
      bgmPlayStep(bgm.step, bgm.next);
      bgm.next += bgmStepDur();
      bgm.step += 1;
      if (bgm.step >= BGM_STEPS) {
        bgm.step = 0;
        bgm.phrase = bgm.phrase ? 0 : 1;
      }
    }
  }

  function bgmStart() {
    if (bgm.playing) { return false; }
    var c = ensure();
    if (!c || !bgmBus()) { return false; }
    if (c.state === 'suspended' && c.resume) { c.resume(); }
    var t = c.currentTime;
    var gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(0.0001, t);
    gv.exponentialRampToValueAtTime(BGM_LEVEL, t + 0.18);
    /* A fresh pad bus, so long chords from before a halt never come back. */
    if (bgmPad) { bgmPad.disconnect(); }
    bgmPad = c.createGain();
    bgmPad.connect(bgmGain);
    bgm.playing = true;
    bgm.step = 0;
    bgm.next = t + 0.08;
    bgm.timer = setInterval(bgmPump, 25);
    bgmPump();
    return true;
  }

  function bgmHalt(fade) {
    if (bgm.timer) { clearInterval(bgm.timer); bgm.timer = 0; }
    bgm.playing = false;
    if (!bgmGain || !ctx) { return; }
    var t = ctx.currentTime;
    var gv = bgmGain.gain;
    var now = Math.max(0.0001, Math.min(1, gv.value || 0.0001));
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(now, t);
    gv.exponentialRampToValueAtTime(0.0001, t + (fade || 0.05));
  }

  var Sfx = {
    /* Call from a real user gesture. Starts music that was requested while the
       context was still locked (autoplay policy). */
    unlock: function () {
      var c = ensure();
      if (c && c.state === 'suspended' && c.resume) { c.resume(); }
      if (bgm.wanted && bgmOn && enabled && c && !bgm.playing) { bgmStart(); }
    },

    isEnabled: function () { return enabled; },

    setEnabled: function (v) {
      enabled = !!v;
      try { localStorage.setItem(KEY, enabled ? '0' : '1'); } catch (e) { /* ignore */ }
      if (!enabled) {
        /* Whole-app mute: the music stops with everything else, but stays
           "wanted" so unmuting brings it back mid-run. */
        bgmHalt(0.04);
      } else {
        ensure();
        note({ freq: 520, to: 760, dur: 0.1, type: 'triangle', gain: 0.14 });
        if (bgm.wanted && bgmOn) { bgmStart(); }
      }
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

    /* v1.7.6 — today's target reached mid-run: a four-note fanfare climbing an
       octave, louder and more final than the record arpeggio. */
    dailyClear: function () {
      [0, 0.085, 0.17, 0.27].forEach(function (d, i) {
        note({ freq: 659.25 * Math.pow(1.335, i), dur: 0.2, type: 'triangle', gain: 0.17, delay: d });
      });
      note({ freq: 1318.5, to: 1760, dur: 0.34, type: 'sine', gain: 0.09, delay: 0.27 });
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
    },

    /* ---- 8-bit arcade BGM (v1.6.3) ---- */

    /* A run starts: ask for the loop. Silent when music is off or the whole
       app is muted, and it starts on the next unlock() if the context is
       still locked by the autoplay policy. */
    startBgm: function () {
      bgm.wanted = true;
      if (!bgmOn || !enabled) { return false; }
      return bgmStart();
    },

    stopBgm: function () {
      bgm.wanted = false;
      bgmHalt(0.06);
      return false;
    },

    isBgmEnabled: function () { return bgmOn; },

    setBgmEnabled: function (v) {
      bgmOn = !!v;
      try { localStorage.setItem(BGM_KEY, bgmOn ? '1' : '0'); } catch (e) { /* ignore */ }
      if (!bgmOn) {
        bgmHalt(0.05);
      } else if (bgm.wanted && enabled) {
        bgmStart();
      }
      return bgmOn;
    },

    /* FEVER: tempo 124 → 138 plus a high octave arpeggio. Takes effect on the
       next scheduled step, so the switch never cuts a note. */
    setBgmFever: function (on) { bgm.fever = !!on; },

    isBgmPlaying: function () { return bgm.playing; },

    /* Read-only state for the smoke tests (no setter). */
    bgmState: function () {
      return {
        enabled: bgmOn,
        playing: bgm.playing,
        fever: bgm.fever,
        bpm: bgm.fever ? BGM_BPM_FEVER : BGM_BPM,
        level: BGM_LEVEL,
        phrase: bgm.phrase,
        step: bgm.step
      };
    }
  };

  window.Sfx = Sfx;
})();
