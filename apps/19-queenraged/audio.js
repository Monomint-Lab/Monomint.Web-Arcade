/*!
 * 킹받는 퀸 — audio.js — 궁정 왈츠 BGM + 왕관 스팅 (v2.3.0)
 * 전부 Web Audio 런타임 합성. 음원 파일·샘플·네트워크 요청 0.
 * 3/4 왈츠: 피치카토 베이스(1박) + 코드 스탭(2·3박) + 하프 아르페지오 +
 * 뮤직박스 멜로디 + 현 패드, 생성 임펄스 리버브로 궁전 홀 공간감.
 * 효과음(ui.js)과 같은 소리 스위치(mm.kit.19-queenraged.snd)를 따른다.
 */
(function () {
  'use strict';
  var KEY = 'mm.kit.19-queenraged.snd';
  var BPM = 96, STEPS = 48; /* 8마디 × 6 eighth(3/4) */
  var LEVEL = 0.15;
  var enabled = true;
  try { enabled = localStorage.getItem(KEY) !== '0'; } catch (e) { enabled = true; }

  var ctx = null, master = null, bgmGain = null, verb = null, noiseBuf = null;
  var playing = false, timer = 0, step = 0, next = 0, started = false;

  /* D장조 코드 진행: D · Bm · G · A · D · Bm · Em · A (MIDI 코드톤) */
  var CHORDS = [
    [50, 54, 57], [47, 50, 54], [43, 47, 50], [45, 49, 52],
    [50, 54, 57], [47, 50, 54], [40, 43, 47], [45, 49, 52]
  ];
  /* 뮤직박스 멜로디 (0=쉼). 코드톤 + 경과음으로 쓴 오리지널 선율. */
  var MELODY = [
    74, 0, 78, 81, 78, 0,   78, 0, 74, 71, 74, 0,
    79, 0, 74, 71, 74, 0,   76, 0, 73, 69, 73, 0,
    81, 0, 78, 74, 78, 0,   83, 0, 78, 74, 71, 0,
    76, 0, 79, 83, 79, 0,   81, 0, 76, 73, 69, 0
  ];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended' && ctx.resume) { ctx.resume(); } return ctx; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { return null; }
    try {
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 6;
      comp.attack.value = 0.004; comp.release.value = 0.24;
      master = ctx.createGain(); master.gain.value = 0.9;
      master.connect(comp); comp.connect(ctx.destination);
      bgmGain = ctx.createGain(); bgmGain.gain.value = LEVEL; bgmGain.connect(master);
      /* 생성 임펄스 리버브: 1.8초 지수 감쇠 노이즈, 스테레오 */
      verb = ctx.createConvolver();
      var len = Math.floor(ctx.sampleRate * 1.8);
      var ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch);
        for (var i = 0; i < len; i++) { d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      }
      verb.buffer = ir;
      var vg = ctx.createGain(); vg.gain.value = 0.5;
      verb.connect(vg); vg.connect(master);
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
  /* 한 음: 파형 + 배음 + 팬 + 리버브 센드. kind별 질감은 호출 쪽에서. */
  function voice(t, freq, dur, o) {
    o = o || {};
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(30, freq), t);
    if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + dur); }
    var peak = o.gain == null ? 0.1 : o.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (o.attack || 0.006));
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
    if (o.verb) {
      var s = ctx.createGain(); s.gain.value = o.verb;
      node.connect(s); s.connect(verb);
    }
    osc.start(t); osc.stop(t + dur + 0.03);
    if (o.harm) { /* 배음 한 겹: 뮤직박스·하프의 반짝임 */
      var h = ctx.createOscillator(), hg = ctx.createGain();
      h.type = 'sine'; h.frequency.setValueAtTime(freq * o.harm, t);
      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.exponentialRampToValueAtTime(peak * 0.28, t + 0.004);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.55);
      h.connect(hg); hg.connect(o.bus || bgmGain);
      h.start(t); h.stop(t + dur);
    }
  }
  function brush(t, gain) {
    var src = ctx.createBufferSource(); src.buffer = noise();
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(hp); hp.connect(g); g.connect(bgmGain);
    src.start(t); src.stop(t + 0.12);
  }
  function stepDur() { return 60 / BPM / 2; }
  function playStep(s, t) {
    var bar = Math.floor(s / 6), beat = s % 6, chord = CHORDS[bar], sd = stepDur();
    if (beat === 0) { /* 1박: 피치카토 베이스 + 현 패드 */
      voice(t, hz(chord[0] - 12), sd * 2.4, { type: 'sine', gain: 0.34, attack: 0.01, verb: 0.15 });
      voice(t, hz(chord[0]), sd * 1.2, { type: 'triangle', gain: 0.10, cutoff: 900 });
      chord.forEach(function (m) {
        voice(t, hz(m + 12), sd * 6.4, { type: 'sawtooth', gain: 0.028, attack: 0.4, cutoff: 1100, verb: 0.7 });
      });
    }
    if (beat === 2 || beat === 4) { /* 2·3박: 왈츠 코드 스탭 + 브러시 */
      chord.forEach(function (m, i) {
        voice(t + i * 0.012, hz(m + 12), sd * 1.7, { type: 'triangle', gain: 0.075, cutoff: 2400, verb: 0.35, pan: (i - 1) * 0.25 });
      });
      brush(t, 0.012);
    }
    /* 하프 아르페지오: 매 eighth 코드톤을 좌우로 오가며 */
    var arp = chord[s % 3] + 24;
    voice(t, hz(arp), sd * 1.9, { type: 'triangle', gain: 0.045, harm: 2, verb: 0.5, pan: (s % 2 ? 0.45 : -0.45) });
    var mel = MELODY[s];
    if (mel) {
      voice(t, hz(mel), sd * 2.6, { type: 'sine', gain: 0.16, harm: 3, verb: 0.65 });
    }
    if (s === STEPS - 2) { /* 루프 끝 하프 글리산도: 다음 마디로 미끄러진다 */
      [62, 66, 69, 74, 78, 81, 86].forEach(function (m, i) {
        voice(t + i * 0.045, hz(m), 0.5, { type: 'triangle', gain: 0.05, harm: 2, verb: 0.8, pan: -0.4 + i * 0.13 });
      });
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
    gv.exponentialRampToValueAtTime(LEVEL, t + 0.6);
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
    gv.exponentialRampToValueAtTime(0.0001, t + (fade || 0.25));
  }
  function duck(sec, to) {
    if (!ctx || !bgmGain || !playing) { return; }
    var t = ctx.currentTime, gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(Math.max(0.0001, gv.value || LEVEL), t);
    gv.exponentialRampToValueAtTime(LEVEL * (to || 0.35), t + 0.05);
    gv.exponentialRampToValueAtTime(LEVEL, t + (sec || 0.7));
  }
  /* 기존 효과음 위에 얹는 궁정 스팅. ui.js play()가 부른다. */
  function sting(kind, nth) {
    if (!enabled || !ensure()) { return; }
    var t = ctx.currentTime + 0.01;
    try {
      if (kind === 'crown') {
        var base = 62 + Math.min(Math.max(nth || 1, 1), 8) * 2;
        [0, 4, 7, 12].forEach(function (iv, i) {
          voice(t + i * 0.035, hz(base + iv), 0.55, { type: 'triangle', gain: 0.055, harm: 2, verb: 0.9, bus: master, pan: -0.3 + i * 0.2 });
        });
      } else if (kind === 'bad') {
        duck(0.8, 0.3);
        voice(t, hz(38), 0.5, { type: 'sawtooth', gain: 0.10, cutoff: 500, verb: 0.6, bus: master });
        voice(t + 0.02, hz(39), 0.45, { type: 'sawtooth', gain: 0.07, cutoff: 450, verb: 0.6, bus: master });
      } else if (kind === 'win') {
        duck(1.6, 0.25);
        [62, 66, 69, 74, 78, 81, 86].forEach(function (m, i) {
          voice(t + i * 0.07, hz(m), 0.8, { type: 'triangle', gain: 0.07, harm: 2, verb: 1, bus: master, pan: -0.45 + i * 0.15 });
        });
        [74, 78, 81].forEach(function (m) { /* 팡파레 마지막 화음 */
          voice(t + 0.52, hz(m), 1.1, { type: 'sawtooth', gain: 0.045, attack: 0.03, cutoff: 2600, verb: 1, bus: master });
        });
      }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  /* 첫 제스처에서만 시작(자동재생 정책). 소리가 꺼져 있으면 시작하지 않는다. */
  function unlock() { started = true; if (enabled) { start(); } }
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stop(0.12); }
    else if (started && enabled) { start(); }
  });

  window.QueenAudio = {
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
