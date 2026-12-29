/*!
 * 썸 밀당 — audio.js — 캔디 팝 BGM + 말랑 스팅 (v1.16.0)
 * 전부 Web Audio 런타임 합성. 음원 파일·샘플·네트워크 요청 0.
 * 4/4 캔디 팝: 마림바 멜로디(점8분 딜레이) + 우쿨렐레 스트럼 +
 * 통통 베이스 + 킥/셰이커/클랩 + 가끔 터지는 버블 팝.
 * 효과음(game.js)과 같은 소리 스위치(mm.kit.20-pushover.snd)를 따른다.
 */
(function () {
  'use strict';
  var KEY = 'mm.kit.20-pushover.snd';
  var BPM = 116, STEPS = 64; /* 8마디 × 8 eighth(4/4) */
  var LEVEL = 0.14;
  var enabled = true;
  try { enabled = localStorage.getItem(KEY) !== '0'; } catch (e) { enabled = true; }

  var ctx = null, master = null, bgmGain = null, delayIn = null, noiseBuf = null;
  var playing = false, timer = 0, step = 0, next = 0, started = false;

  /* C · G · Am · F · C · G · F · G (MIDI 코드톤) */
  var CHORDS = [
    [48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48],
    [48, 52, 55], [43, 47, 50], [41, 45, 48], [43, 47, 50]
  ];
  /* 마림바 멜로디 (0=쉼). 싱코페이션으로 통통 튀는 오리지널 선율. */
  var MELODY = [
    72, 0, 76, 79, 0, 76, 74, 0,   74, 0, 71, 74, 79, 0, 74, 0,
    76, 0, 72, 76, 81, 0, 76, 0,   77, 0, 76, 72, 74, 0, 72, 0,
    79, 0, 76, 72, 76, 0, 79, 0,   81, 0, 79, 74, 71, 0, 74, 0,
    77, 76, 74, 72, 74, 76, 77, 0, 79, 0, 74, 71, 74, 0, 0, 0
  ];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended' && ctx.resume) { ctx.resume(); } return ctx; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { return null; }
    try {
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -15; comp.knee.value = 10; comp.ratio.value = 6;
      comp.attack.value = 0.003; comp.release.value = 0.2;
      master = ctx.createGain(); master.gain.value = 0.9;
      master.connect(comp); comp.connect(ctx.destination);
      bgmGain = ctx.createGain(); bgmGain.gain.value = LEVEL; bgmGain.connect(master);
      /* 점8분 딜레이: 멜로디가 뒤에서 한 번 더 통통 튄다 */
      var dl = ctx.createDelay(1); dl.delayTime.value = 60 / BPM * 0.75;
      var fb = ctx.createGain(); fb.gain.value = 0.32;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800;
      var wet = ctx.createGain(); wet.gain.value = 0.35;
      delayIn = ctx.createGain(); delayIn.gain.value = 1;
      delayIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl);
      lp.connect(wet); wet.connect(bgmGain);
    } catch (e) { ctx = null; return null; }
    return ctx;
  }
  function noise() {
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
    }
    return noiseBuf;
  }
  function voice(t, freq, dur, o) {
    o = o || {};
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(30, freq), t);
    if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + dur); }
    var peak = o.gain == null ? 0.1 : o.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var node = g;
    if (o.cutoff) {
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.cutoff;
      g.connect(lp); node = lp;
    }
    if (o.pan && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner(); p.pan.value = o.pan;
      node.connect(p); node = p;
    }
    osc.connect(g);
    node.connect(o.bus || bgmGain);
    if (o.delay) {
      var s = ctx.createGain(); s.gain.value = o.delay;
      node.connect(s); s.connect(delayIn);
    }
    osc.start(t); osc.stop(t + dur + 0.03);
    if (o.harm) { /* 마림바 배음: 짧고 둥근 울림 */
      var h = ctx.createOscillator(), hg = ctx.createGain();
      h.type = 'sine'; h.frequency.setValueAtTime(freq * o.harm, t);
      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.003);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.4);
      h.connect(hg); hg.connect(o.bus || bgmGain);
      h.start(t); h.stop(t + dur);
    }
  }
  function noiseHit(t, dur, gain, type, freq, q, toFreq, bus) {
    var src = ctx.createBufferSource(); src.buffer = noise();
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (q) { f.Q.value = q; }
    if (toFreq) { f.frequency.exponentialRampToValueAtTime(toFreq, t + dur); }
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(bus || bgmGain);
    src.start(t); src.stop(t + dur + 0.03);
  }
  function stepDur() { return 60 / BPM / 2; }
  function playStep(s, t) {
    var bar = Math.floor(s / 8), beat = s % 8, chord = CHORDS[bar], sd = stepDur();
    if (beat === 0 || beat === 4) { /* 킥 + 통통 베이스 */
      voice(t, 130, 0.16, { type: 'sine', gain: 0.5, to: 48 });
      voice(t, hz(chord[0]), sd * 1.8, { type: 'triangle', gain: 0.30, cutoff: 700 });
    }
    if (beat === 2 || beat === 6) { /* 클랩 + 베이스 5도 */
      noiseHit(t, 0.09, 0.05, 'bandpass', 1700, 1.1);
      noiseHit(t + 0.018, 0.07, 0.035, 'bandpass', 1900, 1.1);
      voice(t, hz(chord[0] + 7), sd * 1.5, { type: 'triangle', gain: 0.20, cutoff: 700 });
    }
    if (beat % 2 === 1) { noiseHit(t, 0.04, 0.016, 'highpass', 7000); } /* 셰이커 */
    if (beat === 0 || beat === 3 || beat === 6) { /* 우쿨렐레 스트럼: 줄을 쓸어내리듯 */
      chord.concat([chord[0] + 12]).forEach(function (m, i) {
        voice(t + i * 0.014, hz(m + 12), sd * 1.6, { type: 'triangle', gain: 0.05, cutoff: 3200, pan: -0.3 + i * 0.2 });
      });
    }
    var mel = MELODY[s];
    if (mel) {
      voice(t, hz(mel), sd * 1.9, { type: 'sine', gain: 0.20, harm: 4, delay: 0.5 });
    } else if (s % 16 === 14) { /* 쉼표 자리 버블 팝 */
      voice(t, 620, 0.09, { type: 'sine', gain: 0.05, to: 1180, pan: (bar % 2 ? 0.5 : -0.5) });
    }
  }
  function pump() {
    if (!playing || !ctx) { return; }
    var horizon = ctx.currentTime + 0.18, guard = 0;
    while (next < horizon && guard < 32) {
      guard += 1;
      playStep(step, next);
      next += stepDur(); step = (step + 1) % STEPS;
    }
  }
  function start() {
    if (!enabled || playing || !ensure()) { return false; }
    var t = ctx.currentTime, gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(Math.max(0.0001, gv.value || 0.0001), t);
    gv.exponentialRampToValueAtTime(LEVEL, t + 0.5);
    playing = true; step = 0; next = t + 0.08;
    timer = setInterval(pump, 25); pump();
    return true;
  }
  function stop(fade) {
    if (timer) { clearInterval(timer); timer = 0; }
    playing = false;
    if (!ctx || !bgmGain) { return; }
    var t = ctx.currentTime, gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(Math.max(0.0001, Math.min(1, gv.value || 0.0001)), t);
    gv.exponentialRampToValueAtTime(0.0001, t + (fade || 0.22));
  }
  function duck(sec, to) {
    if (!ctx || !bgmGain || !playing) { return; }
    var t = ctx.currentTime, gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(Math.max(0.0001, gv.value || LEVEL), t);
    gv.exponentialRampToValueAtTime(LEVEL * (to || 0.35), t + 0.04);
    gv.exponentialRampToValueAtTime(LEVEL, t + (sec || 0.6));
  }
  /* 기존 효과음 위에 얹는 말랑 스팅. game.js play()가 부른다. */
  function sting(kind) {
    if (!enabled || !ensure()) { return; }
    var t = ctx.currentTime + 0.01;
    try {
      if (kind === 'push') {
        noiseHit(t, 0.16, 0.05, 'bandpass', 500, 2.5, 1600, master);
        voice(t, 300, 0.16, { type: 'sine', gain: 0.06, to: 150, bus: master });
      } else if (kind === 'pull') {
        noiseHit(t, 0.16, 0.045, 'bandpass', 1600, 2.5, 500, master);
        voice(t, 220, 0.16, { type: 'sine', gain: 0.05, to: 460, bus: master });
      } else if (kind === 'swap') {
        voice(t, 700, 0.1, { type: 'sine', gain: 0.06, to: 1150, bus: master, pan: -0.6 });
        voice(t + 0.07, 1150, 0.1, { type: 'sine', gain: 0.06, to: 700, bus: master, pan: 0.6 });
      } else if (kind === 'hurt') {
        duck(0.7, 0.3);
        voice(t, 880, 0.34, { type: 'triangle', gain: 0.07, to: 330, bus: master });
      } else if (kind === 'combo') {
        [76, 79, 84, 88].forEach(function (m, i) {
          voice(t + i * 0.05, hz(m), 0.3, { type: 'sine', gain: 0.07, harm: 4, bus: master, pan: -0.4 + i * 0.27 });
        });
      } else if (kind === 'splash') {
        [0, 0.07, 0.15].forEach(function (d, i) {
          voice(t + d, 500 + i * 180, 0.12, { type: 'sine', gain: 0.05, to: 950 + i * 220, bus: master, pan: -0.4 + i * 0.4 });
        });
      } else if (kind === 'win') {
        duck(1.5, 0.25);
        [72, 76, 79, 84, 79, 84].forEach(function (m, i) {
          voice(t + i * 0.09, hz(m), 0.45, { type: 'sine', gain: 0.09, harm: 4, bus: master, pan: -0.4 + (i % 3) * 0.4 });
        });
        [0.1, 0.22, 0.34, 0.46].forEach(function (d, i) {
          voice(t + d, 800 + i * 160, 0.08, { type: 'sine', gain: 0.04, to: 1400 + i * 180, bus: master, pan: i % 2 ? 0.6 : -0.6 });
        });
      } else if (kind === 'lose') {
        duck(1.1, 0.3);
        [64, 62, 60].forEach(function (m, i) {
          voice(t + i * 0.2, hz(m), 0.32, { type: 'sawtooth', gain: 0.035, cutoff: 900, to: hz(m) * 0.94, bus: master });
        });
      }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  function unlock() { started = true; if (enabled) { start(); } }
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stop(0.12); }
    else if (started && enabled) { start(); }
  });

  window.CrushAudio = {
    setEnabled: function (v) {
      enabled = !!v;
      if (!enabled) { stop(0.15); }
      else if (started) { start(); }
      return enabled;
    },
    sting: sting,
    state: function () { return { enabled: enabled, playing: playing, bpm: BPM, step: step }; }
  };
})();
