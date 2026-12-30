/*!
 * 별수없다 (Starstuck, 옛 이름 Orbit Merge) — audio.js
 * All sound is synthesised at runtime with the Web Audio API.
 * No audio files, no samples, no network requests.
 *
 * Recomposed for this game (replacing the generic cozy-lofi loop):
 *   "궤도 왈츠" (Orbit Waltz) — an original 6/8 piece in A major.
 *   · A four-note motif (E–C#–A–B, "별-수-없-다") orbits the stereo field:
 *     pan follows a circle and the note darkens as it passes behind you.
 *   · Merge levels 1–6 are the A-major pentatonic ladder A–B–C#–E–F#–A,
 *     so every merge lands in the key of the music instead of clashing.
 *   · Two cores converge in pitch and pan into one unison on a merge;
 *     chains stack major-seventh harmony and leave a harmony "glow" in
 *     the BGM for the next bar.
 *   · warn() opens a short tension layer (minor-second pedal + heartbeat
 *     pulse) under the music while the ceiling is in danger.
 *   · FEVER is a supernova: tempo up, bass pulse, octave-doubled motif,
 *     subdivided sparkle arpeggio, brighter pad.
 *   · 6+6 burst ducks the music and showers pentatonic starlight.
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
  var BGM_LEVEL = 0.14;        /* sub-gain under the 0.30 master */
  /* 6/8: bpm counts dotted-quarter beats (3 eighth-note steps each). */
  var BGM_BPM = 62;
  var BGM_BPM_FEVER = 72;
  var BGM_STEPS = 24;          /* eighth notes: four 6/8 bars per phrase */
  var bgmOn = true;

  try { bgmOn = localStorage.getItem(BGM_KEY) !== '0'; } catch (e) { /* storage blocked */ }

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* A-major pentatonic ladder: merge level 1..6 -> these pitches. */
  var LEVEL_MIDI = [69, 71, 73, 76, 78, 81]; /* A4 B4 C#5 E5 F#5 A5 */
  var MOTIF = [76, 73, 69, 71];               /* E5 C#5 A4 B4 — 별·수·없·다 */

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) { (ctx.resume() || Promise.resolve()).catch(function () {}); }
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

  /* ------------------------------------------------------------------ *
   * Space: a generated-impulse reverb plus a dotted-quarter ping-pong
   * delay (3 eighth steps = one dotted beat, so echoes land on the
   * waltz pulse and bounce left/right like a small moon). Built lazily
   * on the first sound; returns go to master, sends are per-voice.
   * ------------------------------------------------------------------ */
  var spaceIn = null;    /* reverb send */
  var delayIn = null;    /* ping-pong send */
  var delayNodes = [];

  function ensureSpace() {
    var c = ensure();
    if (!c) { return false; }
    if (spaceIn) { return true; }
    try {
      if (c.createConvolver) {
        var len = Math.floor(c.sampleRate * 1.6);
        var ir = c.createBuffer(2, len, c.sampleRate);
        for (var ch = 0; ch < 2; ch++) {
          var d = ir.getChannelData(ch);
          for (var i = 0; i < len; i++) {
            d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
          }
        }
        var conv = c.createConvolver();
        conv.buffer = ir;
        var wet = c.createGain(); wet.gain.value = 0.20;
        spaceIn = c.createGain();
        spaceIn.connect(conv); conv.connect(wet); wet.connect(master);
      }
      var sd = 60 / BGM_BPM / 3; /* one eighth step in seconds */
      var mkDelay = function (pan) {
        var dl = c.createDelay(1);
        dl.delayTime.value = sd * 3;
        var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
        var out = c.createGain(); out.gain.value = 0.34;
        dl.connect(lp);
        if (c.createStereoPanner) {
          var p = c.createStereoPanner(); p.pan.value = pan;
          lp.connect(p); p.connect(out);
        } else {
          lp.connect(out);
        }
        out.connect(master);
        delayNodes.push(dl);
        return { dl: dl, lp: lp };
      };
      var left = mkDelay(-0.62);
      var right = mkDelay(0.62);
      var fbL = c.createGain(); fbL.gain.value = 0.36;
      var fbR = c.createGain(); fbR.gain.value = 0.36;
      left.lp.connect(fbL); fbL.connect(right.dl);
      right.lp.connect(fbR); fbR.connect(left.dl);
      delayIn = c.createGain();
      delayIn.connect(left.dl);
    } catch (e) {
      spaceIn = spaceIn || null;
      delayIn = delayIn || null;
    }
    return true;
  }

  function setDelayTempo() {
    if (!ctx || !delayNodes.length) { return; }
    var t = 60 / (bgm.fever ? BGM_BPM_FEVER : BGM_BPM); /* dotted beat */
    for (var i = 0; i < delayNodes.length; i++) {
      var p = delayNodes[i].delayTime;
      if (p.setTargetAtTime) { p.setTargetAtTime(t, ctx.currentTime, 0.08); }
      else { p.value = t; }
    }
  }

  /* One shaped oscillator note. Options: freq/to (glide), midi/toMidi,
     dur, delay, type, gain, attack, pan (-1..1), cutoff, echo, verb. */
  function note(o) {
    if (!enabled) { return; }
    var c = ensure();
    if (!c) { return; }
    ensureSpace();
    var t0 = c.currentTime + (o.delay || 0);
    var dur = o.dur || 0.12;
    var freq = o.midi != null ? hz(o.midi) : o.freq;
    var to = o.toMidi != null ? hz(o.toMidi) : o.to;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (to && to !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    }
    var peak = (o.gain == null ? 0.22 : o.gain);
    var attack = o.attack == null ? Math.min(0.02, dur * 0.4) : o.attack;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    var node = gain;
    if (o.cutoff) {
      var lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(o.cutoff, t0);
      node.connect(lp); node = lp;
    }
    if (o.pan && c.createStereoPanner) {
      var p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan));
      node.connect(p); node = p;
    }
    node.connect(master);
    if (o.echo && delayIn) {
      var es = c.createGain(); es.gain.value = o.echo;
      node.connect(es); es.connect(delayIn);
    }
    if (o.verb && spaceIn) {
      var vs = c.createGain(); vs.gain.value = o.verb;
      node.connect(vs); vs.connect(spaceIn);
    }
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /* One shared noise buffer for effects and BGM comet ticks. */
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

  function noise(dur, gain, filterHz, opts) {
    if (!enabled) { return; }
    var c = ensure();
    if (!c || !getNoise()) { return; }
    ensureSpace();
    opts = opts || {};
    var t0 = c.currentTime + (opts.delay || 0);
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var f = c.createBiquadFilter();
    f.type = opts.highpass ? 'highpass' : 'lowpass';
    f.frequency.setValueAtTime(filterHz || 900, t0);
    if (!opts.highpass) {
      f.frequency.exponentialRampToValueAtTime(Math.max(120, (filterHz || 900) * 0.25), t0 + dur);
    }
    var g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g);
    var node = g;
    if (opts.pan && c.createStereoPanner) {
      var p = c.createStereoPanner(); p.pan.value = opts.pan;
      node.connect(p); node = p;
    }
    node.connect(opts.bus || master);
    if (opts.verb && spaceIn) {
      var vs = c.createGain(); vs.gain.value = opts.verb;
      node.connect(vs); vs.connect(spaceIn);
    }
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /* ------------------------------------------------------------------ *
   * 궤도 왈츠 (Orbit Waltz) — the composition
   *
   * A major, 6/8, dotted-quarter 62 (FEVER 72). Two four-bar phrases:
   *   phrase 1: Amaj7 – F#m7 – Dmaj7 – E7sus   (bass A–F#–D–E: gravity
   *             pulling down, then the dominant hauls it back up)
   *   phrase 2: C#m7 – F#m7 – Bm7 – E7        (a circle-of-fifths orbit
   *             that lands back on the tonic)
   * Layers:
   *   · motif pluck  — the composed E–C#–A–B line, orbiting in stereo
   *   · inner orbit  — chord tones arpeggiated counter to the motif
   *   · star pad     — detuned saw pair per chord tone, slow attack
   *   · gravity bass — sine root/fifth on the two dotted beats
   *   · comet tick   — filtered noise on the last eighth of each beat
   * FEVER (supernova): faster, bass pulses every eighth, motif doubled
   * an octave up, subdivided sparkle arp, pad filter opens.
   * Tension (ceiling danger, set by warn): minor-second pedal A/Bb and a
   * heartbeat pulse under everything for a few seconds.
   * Glow (set by chain): a harmony third shadows the motif next bar.
   * ------------------------------------------------------------------ */
  var bgmGain = null;
  var bgmPad = null;
  var bgm = {
    wanted: false,   /* a run asked for music (startBgm .. stopBgm) */
    playing: false,  /* the scheduler is running */
    timer: 0,
    step: 0,
    next: 0,
    phrase: 0,
    orbit: 0,        /* monotonic step count: drives the stereo orbit */
    fever: false,
    tensionUntil: 0, /* ctx time; ceiling-danger layer while t < this */
    glowUntil: 0,    /* ctx time; chain harmony shadow while t < this */
    glowStep: 0
  };

  /* bars: [bassMidi, [pad chord tones], [motif per eighth, 0 = rest]] */
  var PHRASES = [
    [
      [45, [57, 61, 64, 68], [76, 0, 73, 0, 69, 0]],   /* Amaj7 */
      [42, [54, 57, 61, 64], [71, 0, 73, 0, 76, 0]],   /* F#m7  */
      [38, [50, 54, 57, 61], [78, 0, 76, 0, 73, 0]],   /* Dmaj7 */
      [40, [52, 57, 59, 62], [71, 0, 68, 0, 69, 0]]    /* E7sus -> A */
    ],
    [
      [37, [52, 56, 59, 64], [76, 0, 71, 0, 68, 0]],   /* C#m7 */
      [42, [54, 57, 61, 64], [69, 0, 73, 0, 78, 0]],   /* F#m7 */
      [35, [50, 54, 57, 62], [78, 0, 74, 0, 71, 0]],   /* Bm7  */
      [40, [52, 56, 59, 62], [74, 0, 71, 0, 68, 0]]    /* E7 -> A */
    ]
  ];
  var ARP_IDX = [0, 1, 2, 3, 2, 1];       /* inner orbit contour per bar */
  var ARP_ACC = [1, 0.5, 0.72, 0.9, 0.5, 0.72];

  function bgmBus() {
    var c = ensure();
    if (!c) { return null; }
    ensureSpace();
    if (!bgmGain) {
      bgmGain = c.createGain();
      bgmGain.gain.value = BGM_LEVEL;
      bgmGain.connect(master);
    }
    return bgmGain;
  }

  /* A BGM voice: scheduled at absolute time t on the bgm bus. */
  function bgmVoice(t, midi, dur, type, gain, attack, cutoff, opts) {
    opts = opts || {};
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, hz(midi)), t);
    if (opts.detune && osc.detune) { osc.detune.value = opts.detune; }
    if (opts.glideTo != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, hz(opts.glideTo)), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    var node = g;
    if (cutoff) {
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(cutoff, t);
      node.connect(lp); node = lp;
    }
    if (opts.pan && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      node.connect(p); node = p;
    }
    node.connect(opts.bus || bgmGain);
    if (opts.echo && delayIn) {
      var es = ctx.createGain(); es.gain.value = opts.echo;
      node.connect(es); es.connect(delayIn);
    }
    if (opts.verb && spaceIn) {
      var vs = ctx.createGain(); vs.gain.value = opts.verb;
      node.connect(vs); vs.connect(spaceIn);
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
    hp.frequency.setValueAtTime(6800, t);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    src.connect(hp); hp.connect(g); g.connect(bgmGain);
    src.start(t);
    src.stop(t + 0.05);
  }

  function bgmStepDur() { return 60 / (bgm.fever ? BGM_BPM_FEVER : BGM_BPM) / 3; }

  /* Stereo orbit: one full circle per phrase (24 steps). Pan swings
     left/right; depth (cos) darkens and quiets the far side. */
  function orbitPos(counter, counterOrbit) {
    var ang = (counter % BGM_STEPS) / BGM_STEPS * Math.PI * 2;
    var pan = Math.sin(ang) * 0.65;
    var depth = Math.cos(ang); /* 1 = in front, -1 = behind */
    if (counterOrbit) { pan = -pan; depth = -depth; }
    return { pan: pan, bright: 0.5 + depth * 0.5 }; /* bright 0..1 */
  }

  function bgmPlayStep(step, t) {
    var bar = PHRASES[bgm.phrase][Math.floor(step / 6)];
    var bass = bar[0], chord = bar[1], motif = bar[2];
    var s = step % 6;
    var sd = bgmStepDur();
    var i;
    var pos = orbitPos(bgm.orbit, false);
    var counter = orbitPos(bgm.orbit, true);

    /* Star pad: detuned pair per chord tone, one bar long. */
    if (s === 0) {
      for (i = 0; i < chord.length; i++) {
        var cutoff = bgm.fever ? 1500 : 680;
        bgmVoice(t, chord[i], sd * 6.4, 'sawtooth', 0.045, sd * 1.6, cutoff,
          { bus: bgmPad, detune: -5, verb: 0.25 });
        bgmVoice(t, chord[i], sd * 6.4, 'sawtooth', 0.045, sd * 1.6, cutoff,
          { bus: bgmPad, detune: 5, verb: 0.25 });
      }
      /* The pad breathes with the waltz: dip on each dotted beat. */
      bgmPad.gain.setValueAtTime(0.72, t);
      bgmPad.gain.linearRampToValueAtTime(1, t + sd * 2.2);
      bgmPad.gain.setValueAtTime(0.78, t + sd * 3);
      bgmPad.gain.linearRampToValueAtTime(1, t + sd * 5.2);
    }

    /* Motif pluck, orbiting. Triangle body + sine octave sheen. */
    var m = motif[s];
    if (m) {
      var mg = 0.30 * (0.78 + pos.bright * 0.30);
      bgmVoice(t, m, sd * 2.6, 'triangle', mg, 0.012, 1100 + pos.bright * 1600,
        { pan: pos.pan, echo: 0.5, verb: 0.35 });
      bgmVoice(t, m + 12, sd * 1.6, 'sine', mg * 0.32, 0.01, 0,
        { pan: pos.pan, echo: 0.4, verb: 0.3 });
      if (bgm.fever) { /* supernova: motif doubled an octave up */
        bgmVoice(t, m + 12, sd * 2.2, 'triangle', 0.13, 0.01, 3200,
          { pan: -pos.pan, echo: 0.55, verb: 0.4 });
      }
      if (t < bgm.glowUntil) { /* chain harmony shadow */
        var harm = bgm.glowStep >= 3 ? 7 : 4;
        bgmVoice(t, m + harm, sd * 2.4, 'sine', 0.10, 0.015, 2400,
          { pan: counter.pan, echo: 0.45, verb: 0.35 });
      }
    }

    /* Inner orbit: chord tones counter-rotating under the motif. */
    var arpMidi = chord[ARP_IDX[s]] + 12;
    bgmVoice(t, arpMidi, sd * 1.9, 'triangle',
      0.115 * ARP_ACC[s] * (0.8 + counter.bright * 0.25), 0.01,
      900 + counter.bright * 1100,
      { pan: counter.pan, echo: 0.42, verb: 0.3 });

    /* Gravity bass on the two dotted beats; FEVER pulses every eighth. */
    if (s === 0 || s === 3) {
      var root = s === 0 ? bass : bass + 7;
      bgmVoice(t, root, sd * 2.7, 'sine', 0.42, 0.02, 0, {});
      bgmVoice(t, root + 12, sd * 1.8, 'triangle', 0.10, 0.015, 700, {});
    } else if (bgm.fever) {
      bgmVoice(t, bass + 12, sd * 0.9, 'sine', 0.16, 0.01, 0, { pan: pos.pan * 0.5 });
    }

    /* Comet tick closing each dotted beat. */
    if (s === 2 || s === 5 || (bgm.fever && (s === 1 || s === 4))) {
      bgmTick(t, bgm.fever ? 0.030 : 0.020);
    }

    /* FEVER sparkle: subdivided arp between the eighths. */
    if (bgm.fever) {
      var sp = chord[(s + 2) % 4] + 24;
      bgmVoice(t + sd * 0.5, sp, sd * 1.1, 'sine', 0.075, 0.008, 0,
        { pan: -pos.pan, echo: 0.5, verb: 0.4 });
    }

    /* Ceiling tension: minor-second pedal + heartbeat on dotted beats. */
    if (t < bgm.tensionUntil && (s === 0 || s === 3)) {
      bgmVoice(t, 45, sd * 2.4, 'triangle', 0.13, 0.03, 500, { pan: -0.25 });
      bgmVoice(t, 46, sd * 2.4, 'triangle', 0.11, 0.03, 500, { pan: 0.25 });
      bgmVoice(t, 33, 0.16, 'sine', 0.30, 0.008, 0, {});
      bgmVoice(t + sd * 0.9, 33, 0.13, 'sine', 0.20, 0.008, 0, {});
    }

    /* Phrase tail: starlight scattering upward before the loop returns. */
    if (step === BGM_STEPS - 1) {
      [85, 88, 93].forEach(function (mm, k) { /* C#6 E6 A6 */
        bgmVoice(t + k * sd * 0.45, mm, sd * 2.2, 'sine', 0.06, 0.01, 0,
          { pan: -0.55 + k * 0.55, echo: 0.6, verb: 0.5 });
      });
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
      bgm.orbit += 1;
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
    if (c.state === 'suspended' && c.resume) { (c.resume() || Promise.resolve()).catch(function () {}); }
    var t = c.currentTime;
    var gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(0.0001, t);
    gv.exponentialRampToValueAtTime(BGM_LEVEL, t + 0.22);
    /* A fresh pad bus, so long chords from before a halt never come back. */
    if (bgmPad) { bgmPad.disconnect(); }
    bgmPad = c.createGain();
    bgmPad.connect(bgmGain);
    bgm.playing = true;
    bgm.step = 0;
    bgm.phrase = 0;
    bgm.orbit = 0;
    bgm.next = t + 0.08;
    setDelayTempo();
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

  /* Momentary sidechain dip so a burst/fever sting owns the foreground. */
  function duckBgm(ratio, hold) {
    if (!bgm.playing || !bgmGain || !ctx) { return; }
    var t = ctx.currentTime;
    var gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    if (gv.setTargetAtTime) {
      gv.setTargetAtTime(BGM_LEVEL * ratio, t, 0.02);
      gv.setTargetAtTime(BGM_LEVEL, t + (hold || 0.25), 0.28);
    }
  }

  var Sfx = {
    /* Call from a real user gesture. Starts music that was requested while the
       context was still locked (autoplay policy). */
    unlock: function () {
      var c = ensure();
      if (c && c.state === 'suspended' && c.resume) { (c.resume() || Promise.resolve()).catch(function () {}); }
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
        note({ midi: MOTIF[0], dur: 0.14, type: 'triangle', gain: 0.14, echo: 0.4, verb: 0.3 });
        if (bgm.wanted && bgmOn) { bgmStart(); }
      }
      return enabled;
    },

    toggle: function () { return Sfx.setEnabled(!enabled); },

    tap: function () {
      note({ midi: 81, dur: 0.07, type: 'triangle', gain: 0.10, echo: 0.3, verb: 0.2 });
    },

    /* A core leaves the launcher: a short falling star, E5 down to A4. */
    drop: function () {
      note({ midi: 76, toMidi: 69, dur: 0.16, type: 'sine', gain: 0.15, verb: 0.25 });
      noise(0.12, 0.025, 3200, { highpass: true });
    },

    /* Landing: a soft gravity thump; deeper falls land heavier, with a
       quiet tonic/fifth ring so the stack feels tuned, not wooden. */
    land: function (dropCells) {
      var d = Math.min(Math.max(dropCells == null ? 4 : dropCells, 0), 8);
      note({ freq: 150 + d * 6, to: 74, dur: 0.10, type: 'sine', gain: 0.15 });
      note({ midi: d >= 5 ? 57 : 64, dur: 0.12, type: 'triangle', gain: 0.045, delay: 0.006, verb: 0.2 });
    },

    /* Slam: the comet dive — a fast pitch fall into the landing thump. */
    slam: function () {
      note({ midi: 81, toMidi: 57, dur: 0.11, type: 'triangle', gain: 0.11, cutoff: 2400 });
      noise(0.09, 0.04, 2600, { highpass: true });
    },

    /* Simultaneous merge: the tonic chord opens up, wider for a triple. */
    multi: function (n) {
      var tones = n >= 3 ? [69, 73, 76, 81, 85] : [69, 73, 76, 81];
      tones.forEach(function (m, i) {
        note({
          midi: m, dur: 0.30 + i * 0.02,
          type: i === 0 ? 'triangle' : 'sine',
          gain: 0.15 - i * 0.022, delay: i * 0.030,
          pan: -0.5 + i * (1 / Math.max(1, tones.length - 1)),
          echo: 0.45, verb: 0.4
        });
      });
    },

    /* Blocked column: a dull minor-second knock, clearly "no". */
    blocked: function () {
      note({ midi: 45, dur: 0.14, type: 'square', gain: 0.07, cutoff: 620 });
      note({ midi: 46, dur: 0.14, type: 'square', gain: 0.055, cutoff: 620 });
    },

    /* Undo / core swap: two notes trade places across the stereo field. */
    hold: function () {
      note({ midi: 76, dur: 0.12, type: 'triangle', gain: 0.12, pan: -0.6, echo: 0.35, verb: 0.25 });
      note({ midi: 73, dur: 0.16, type: 'triangle', gain: 0.11, delay: 0.07, pan: 0.6, echo: 0.35, verb: 0.25 });
    },

    /* Ceiling danger: a minor-second pulse now, plus a tension layer
       under the BGM for the next few seconds (see bgmPlayStep). */
    warn: function () {
      var c = ensure();
      if (c) { bgm.tensionUntil = Math.max(bgm.tensionUntil, c.currentTime + 3.4); }
      note({ midi: 57, dur: 0.22, type: 'triangle', gain: 0.13, pan: -0.25, cutoff: 900 });
      note({ midi: 58, dur: 0.22, type: 'triangle', gain: 0.11, pan: 0.25, cutoff: 900 });
      note({ midi: 45, dur: 0.16, type: 'sine', gain: 0.20, delay: 0.02 });
      note({ midi: 45, dur: 0.13, type: 'sine', gain: 0.14, delay: 0.34 });
    },

    /* Rising floor: the board itself grinds up a step — low saw sweep,
       rubble noise, and a bass note that lands a fourth higher. */
    rise: function () {
      note({ midi: 33, toMidi: 45, dur: 0.24, type: 'sawtooth', gain: 0.06, cutoff: 520 });
      note({ midi: 50, dur: 0.20, type: 'triangle', gain: 0.11, delay: 0.16, verb: 0.2 });
      note({ freq: 82, to: 49, dur: 0.28, type: 'sine', gain: 0.20, delay: 0.03 });
      noise(0.22, 0.075, 520, {});
    },

    /* Merge: two cores converge — pitch and pan — into one unison on the
       pentatonic ladder. Level is the pitch; a chain adds brightness. */
    merge: function (level, chain) {
      var lv = Math.min(Math.max(level || 1, 1), 6);
      var m = LEVEL_MIDI[lv - 1];
      var step = Math.min(Math.max(chain || 1, 1), 6);
      var bright = 0.16 + lv * 0.012 + (step - 1) * 0.012;
      note({ midi: m - 2, toMidi: m, dur: 0.13, type: 'triangle', gain: bright, pan: -0.45, verb: 0.25 });
      note({ midi: m + 2, toMidi: m, dur: 0.13, type: 'triangle', gain: bright * 0.9, pan: 0.45, verb: 0.25 });
      note({ midi: m, dur: 0.24, type: 'sine', gain: bright * 0.85, delay: 0.07, echo: 0.45, verb: 0.4 });
      note({ midi: m + 12, dur: 0.18, type: 'sine', gain: 0.055 + step * 0.008, delay: 0.09, echo: 0.5, verb: 0.45 });
    },

    /* 6+6 supernova: sub-bass collapse, noise flash, music ducks, and a
       pentatonic starlight shower falls back down the ladder. */
    burst: function () {
      duckBgm(0.35, 0.35);
      noise(0.55, 0.32, 1800, { verb: 0.5 });
      note({ freq: 132, to: 36, dur: 0.66, type: 'sine', gain: 0.30 });
      note({ midi: 45, toMidi: 33, dur: 0.5, type: 'triangle', gain: 0.16, delay: 0.012 });
      [93, 88, 85, 81, 78, 76].forEach(function (m, i) {
        note({
          midi: m, dur: 0.26, type: 'sine', gain: 0.065 - i * 0.006,
          delay: 0.06 + i * 0.055, pan: i % 2 ? 0.6 : -0.6,
          echo: 0.55, verb: 0.55
        });
      });
    },

    /* Chain: harmony stacks a major-seventh chord one voice per link,
       root climbing the ladder, and the BGM keeps a harmony shadow
       (glow) over the motif for the next bar or so. */
    chain: function (step) {
      var s = Math.min(Math.max(step || 1, 1), 5);
      var c = ensure();
      if (c) {
        bgm.glowUntil = Math.max(bgm.glowUntil, c.currentTime + 2.6);
        bgm.glowStep = s;
      }
      var root = LEVEL_MIDI[s - 1];
      var stack = [0, 4, 7, 11, 14];
      for (var i = 0; i < s; i++) {
        note({
          midi: root + stack[i], dur: 0.26 + s * 0.015,
          type: i === 0 ? 'triangle' : 'sine',
          gain: 0.14 - i * 0.02, delay: i * 0.034,
          pan: -0.4 + i * 0.2, echo: 0.45, verb: 0.4
        });
      }
    },

    /* Small confirm chime for copying a result: two high star notes. */
    chime: function () {
      note({ midi: 88, dur: 0.16, type: 'sine', gain: 0.11, pan: -0.3, echo: 0.45, verb: 0.4 });
      note({ midi: 85, dur: 0.20, type: 'sine', gain: 0.09, delay: 0.09, pan: 0.3, echo: 0.45, verb: 0.4 });
    },

    /* Difficulty phase up: the motif's tail, lifted — pressure rising. */
    phase: function () {
      [71, 76, 78].forEach(function (m, i) {
        note({ midi: m, dur: 0.18, type: 'triangle', gain: 0.13, delay: i * 0.09, pan: -0.3 + i * 0.3, echo: 0.4, verb: 0.3 });
      });
    },

    /* FEVER ignition: a supernova arpeggio up the tonic chord. */
    fever: function () {
      duckBgm(0.55, 0.3);
      [69, 73, 76, 80, 83, 88].forEach(function (m, i) {
        note({
          midi: m, dur: 0.24, type: 'triangle', gain: 0.15 - i * 0.012,
          delay: i * 0.055, pan: -0.6 + i * 0.24, echo: 0.5, verb: 0.45
        });
      });
      noise(0.4, 0.05, 5200, { highpass: true, verb: 0.5 });
    },

    /* Live record break: the motif, answered an octave brighter. */
    newBest: function () {
      [69, 73, 76, 81].forEach(function (m, i) {
        note({ midi: m, dur: 0.20, type: 'triangle', gain: 0.15, delay: i * 0.08, pan: -0.45 + i * 0.3, echo: 0.45, verb: 0.4 });
      });
      note({ midi: 85, dur: 0.34, type: 'sine', gain: 0.09, delay: 0.33, echo: 0.55, verb: 0.5 });
    },

    /* Daily target reached: full motif, then the tonic chord settles. */
    dailyClear: function () {
      MOTIF.forEach(function (m, i) {
        note({ midi: m + 12, dur: 0.20, type: 'triangle', gain: 0.14, delay: i * 0.10, pan: -0.45 + i * 0.3, echo: 0.45, verb: 0.4 });
      });
      [69, 73, 76, 81].forEach(function (m, i) {
        note({ midi: m, dur: 0.5, type: 'sine', gain: 0.10 - i * 0.015, delay: 0.42, pan: -0.4 + i * 0.27, echo: 0.4, verb: 0.5 });
      });
    },

    /* Run start: the motif itself — the game's name, sung once. */
    start: function () {
      MOTIF.forEach(function (m, i) {
        note({ midi: m, dur: 0.22, type: 'triangle', gain: 0.15, delay: i * 0.13, pan: -0.45 + i * 0.3, echo: 0.5, verb: 0.4 });
      });
    },

    /* Game over: the motif falls out of orbit and settles on low A. */
    over: function () {
      [76, 73, 69, 64].forEach(function (m, i) {
        note({ midi: m, dur: 0.34, type: 'triangle', gain: 0.15 - i * 0.02, delay: i * 0.17, pan: 0.45 - i * 0.3, echo: 0.4, verb: 0.45 });
      });
      note({ midi: 45, dur: 0.8, type: 'sine', gain: 0.17, delay: 0.62, verb: 0.4 });
      noise(0.6, 0.10, 640, { delay: 0.05, verb: 0.4 });
    },

    /* ---- 궤도 왈츠 BGM controls ---- */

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

    /* FEVER supernova: tempo 62 -> 72 dotted beats plus the extra layers
       in bgmPlayStep. Takes effect on the next scheduled step. */
    setBgmFever: function (on) {
      bgm.fever = !!on;
      setDelayTempo();
    },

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

  /* Tab hidden: stop at once, keep "wanted" so a visible return resumes
     when the game still wants music (game.js also pauses/stops on hide,
     and its resume path calls startBgm again — both routes agree). */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (bgm.playing) { bgmHalt(0.04); }
      } else if (bgm.wanted && bgmOn && enabled && !bgm.playing) {
        bgmStart();
      }
    });
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pagehide', function () {
      if (bgm.playing) { bgmHalt(0.04); }
    });
  }

  window.Sfx = Sfx;
})();
