/*!
 * 킹받는 퀸 — audio.js — 궁정 미뉴에트 BGM + 왕관 스팅 (v2.3.0)
 * 전부 Web Audio 런타임 합성. 음원 파일·샘플·네트워크 요청 0.
 *
 * 작곡 요지:
 *  - 조성 C장조: ui.js 왕관 종 음계(C5 D5 E5 G5 A5 C6 D6 E6)와 같은 조성이라
 *    종소리가 BGM의 음이 된다. 
 *  - 76BPM 3/4, 16마디(약 38초) A/B 악구 + 마지막 마디는 쉼(호흡) 마디.
 *    매 8분음표 아르페지오·브러시를 걷어내 논리 퍼즐 집중을 방해하지 않는다.
 *  - 적응형 레이어: ui.js play(kind, nth)의 nth=현재 왕관 수를 받아
 *    왕관이 쌓일수록 궁정 악기가 한 겹씩 들어온다(마디 경계에서만 전환).
 *      L0(왕관 0~1) 베이스+패드+멜로디 / L1(2~3) +코드 스탭·하프
 *      L2(4~5) +하프 아르페지오·내성부 / L3(6+) +베이스 5도·악구 끝 글리산도
 *  - 실수하면 2마디 동안 멜로디·레이어가 물러나(hush) 생각할 틈을 준다.
 *  - 40초 넘게 손이 멈추면(긴 궁리) 음악도 한 겹 물러난다.
 *  - 완성 팡파레는 종소리 조성에 맞춘 절제된 하프 글리산도+화음.
 * 효과음(ui.js)과 같은 소리 스위치(mm.kit.19-queenraged.snd)를 따른다.
 * 공개 API는 v2.3.0과 동일: QueenAudio.setEnabled / sting / state.
 */
(function () {
  'use strict';
  var KEY = 'mm.kit.19-queenraged.snd';
  var BPM = 76, BARS = 16, STEPS = BARS * 6; /* 16마디 × 6 eighth(3/4) */
  var LEVEL = 0.12;
  var enabled = true;
  try { enabled = localStorage.getItem(KEY) !== '0'; } catch (e) { enabled = true; }

  var ctx = null, master = null, bgmGain = null, verb = null;
  var playing = false, timer = 0, step = 0, absStep = 0, next = 0, started = false;
  /* 적응형 상태: crowns=마지막으로 본 왕관 수, layer는 마디 경계에서만 바뀐다 */
  var crowns = 0, layerTarget = 0, layer = 0, layerEff = 0, melodyOn = true;
  var hushUntil = -1;      /* 이 absStep까지 멜로디·레이어 물러남 */
  var lastAction = -1e9;   /* 마지막 보드 조작 시각(ctx 시간). 긴 궁리 감지용 */

  /* C장조 16마디. 각 마디 [베이스, 패드/스탭 코드톤 3개].
     A악구 C·Am·F·G / C·Am·Dm·G(반종지), B악구 F·C·Am·Em / F·G·C·C(쉼) */
  var CHORDS = [
    [48, 60, 64, 67], [45, 60, 64, 69], [41, 60, 65, 69], [43, 59, 62, 67],
    [48, 60, 64, 67], [45, 60, 64, 69], [45, 62, 65, 69], [43, 59, 62, 67],
    [41, 60, 65, 69], [48, 60, 64, 67], [45, 60, 64, 69], [47, 59, 64, 67],
    [41, 60, 65, 69], [43, 59, 62, 67], [48, 60, 64, 67], [48, 60, 64, 67]
  ];
  /* 뮤직박스 멜로디 (0=쉼). 박 위에만 얹고 쉼을 길게 둔 오리지널 선율.
     왕관 종 음계와 같은 C장조 5음계 중심이라 스팅과 겹쳐도 부딪히지 않는다. */
  var MELODY = [
    76, 0, 79, 0, 76, 0,   76, 0, 72, 0, 69, 0,
    72, 0, 77, 0, 76, 0,   74, 0, 71, 0, 74, 0,
    76, 0, 79, 0, 81, 0,   81, 0, 79, 0, 76, 0,
    74, 0, 77, 0, 74, 0,   71, 0, 74, 0, 0, 0,
    77, 0, 76, 0, 72, 0,   76, 0, 72, 0, 74, 0,
    69, 0, 72, 0, 76, 0,   76, 0, 71, 0, 74, 0,
    72, 0, 77, 0, 81, 0,   79, 0, 74, 0, 71, 74,
    72, 0, 0, 76, 0, 0,    0, 0, 0, 0, 0, 0
  ];
  /* ui.js SCALE(523,587,659,784,880,1047,1175,1319Hz)와 같은 음들 */
  var PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function layerFor(n) { return n >= 6 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0; }

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended' && ctx.resume) { (ctx.resume() || Promise.resolve()).catch(function () {}); } return ctx; }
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
      /* 생성 임펄스 리버브: 1.4초 지수 감쇠 노이즈, 스테레오 (홀은 작게) */
      verb = ctx.createConvolver();
      var len = Math.floor(ctx.sampleRate * 1.4);
      var ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch);
        for (var i = 0; i < len; i++) { d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8); }
      }
      verb.buffer = ir;
      var vg = ctx.createGain(); vg.gain.value = 0.38;
      verb.connect(vg); vg.connect(master);
    } catch (e) { ctx = null; return null; }
    return ctx;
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
    if (o.harm) { /* 배음 한 겹: 뮤직박스·하프의 반짝임, 폰 스피커 가청역 보강 */
      var h = ctx.createOscillator(), hg = ctx.createGain();
      h.type = 'sine'; h.frequency.setValueAtTime(freq * o.harm, t);
      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.exponentialRampToValueAtTime(peak * 0.28, t + 0.004);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.55);
      h.connect(hg); hg.connect(o.bus || bgmGain);
      h.start(t); h.stop(t + dur);
    }
  }
  function stepDur() { return 60 / BPM / 2; }

  /* 마디 경계에서만 레이어·멜로디 유무를 정한다(마디 중간에 악기가 뚝 끊기지 않게) */
  function settleBar(t) {
    layer = layerTarget;
    var hush = absStep < hushUntil;
    var idle = (t - lastAction) > 40; /* 긴 궁리: 음악이 한 겹 물러난다 */
    layerEff = hush ? 0 : idle ? Math.min(layer, 1) : layer;
    melodyOn = !hush && !idle;
  }
  function playStep(s, t) {
    var bar = Math.floor(s / 6), beat = s % 6, chord = CHORDS[bar], sd = stepDur();
    var breath = bar === BARS - 1; /* 마지막 마디는 베이스+패드만: 루프의 쉼표 */
    if (beat === 0) {
      settleBar(t);
      /* 1박: 피치카토 베이스(폰에서도 들리는 음역) + 현 패드 */
      voice(t, hz(chord[0]), sd * 2.6, { type: 'sine', gain: breath ? 0.13 : 0.20, attack: 0.01, harm: 2, verb: 0.12 });
      for (var i = 1; i <= 3; i++) {
        voice(t, hz(chord[i]), sd * 6.6, { type: 'sawtooth', gain: 0.016, attack: 0.7, cutoff: 900, verb: 0.6 });
      }
    }
    if (breath) { return; }
    if (layerEff >= 1 && (beat === 2 || beat === 4)) { /* 2·3박: 부드러운 코드 스탭 */
      for (var j = 1; j <= 3; j++) {
        voice(t + (j - 1) * 0.014, hz(chord[j]), sd * 1.8, {
          type: 'triangle', gain: layerEff >= 3 ? 0.045 : 0.038, cutoff: 2000, verb: 0.3, pan: (j - 2) * 0.22
        });
      }
    }
    if (layerEff >= 2) { /* 하프 아르페지오: 왕관이 4개부터, 조용히 */
      var arpIdx = [1, 2, 3, 2, 3, 2][beat];
      voice(t, hz(chord[arpIdx] + 12), sd * 1.9, { type: 'triangle', gain: 0.02, harm: 2, verb: 0.45, pan: beat % 2 ? 0.22 : -0.22 });
      if (beat === 4) { /* 내성부: 코드 중간음을 길게 */
        voice(t, hz(chord[2]), sd * 2.2, { type: 'triangle', gain: 0.03, cutoff: 1200, verb: 0.4 });
      }
    } else if (layerEff === 1 && (beat === 2 || beat === 4)) { /* L1 하프는 박마다 한 음 */
      voice(t, hz(chord[beat === 2 ? 2 : 3] + 12), sd * 1.9, { type: 'triangle', gain: 0.03, harm: 2, verb: 0.45, pan: beat === 2 ? -0.2 : 0.2 });
    }
    if (layerEff >= 3 && beat === 4) { /* 완성 직전: 베이스 5도가 왈츠의 들뜸을 만든다 */
      voice(t, hz(chord[0] + 7), sd * 1.6, { type: 'sine', gain: 0.10, attack: 0.01, harm: 2, verb: 0.12 });
    }
    if (layerEff >= 3 && beat === 4 && (bar === 7 || bar === 13)) { /* 악구 끝 하프 글리산도 */
      [72, 76, 79, 84].forEach(function (m, k) {
        voice(t + k * 0.05, hz(m), 0.5, { type: 'triangle', gain: 0.028, harm: 2, verb: 0.7, pan: -0.3 + k * 0.2 });
      });
    }
    var mel = MELODY[s];
    if (mel && melodyOn) {
      voice(t, hz(mel), sd * 3.2, { type: 'sine', gain: 0.085, harm: 2, verb: 0.55 });
    }
  }
  function pump() {
    if (!playing || !ctx) { return; }
    var horizon = ctx.currentTime + 0.18, guard = 0;
    while (next < horizon && guard < 32) {
      guard += 1;
      playStep(step, next);
      next += stepDur(); step = (step + 1) % STEPS; absStep += 1;
    }
  }
  function start() {
    if (!enabled || playing || !ensure()) { return false; }
    var t = ctx.currentTime, gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(Math.max(0.0001, gv.value || 0.0001), t);
    gv.exponentialRampToValueAtTime(LEVEL, t + 0.8);
    playing = true; next = t + 0.08; /* step은 유지: 탭 복귀·켜기에서 루프가 처음부터 다시 시작하지 않는다 */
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
  /* BGM이 잠깐 물러났다가 돌아온다. sec 동안 낮게 머무는 구간을 둔다. */
  function duck(sec, to) {
    if (!ctx || !bgmGain || !playing) { return; }
    var t = ctx.currentTime, gv = bgmGain.gain, low = LEVEL * (to || 0.35);
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(Math.max(0.0001, gv.value || LEVEL), t);
    gv.exponentialRampToValueAtTime(low, t + 0.06);
    gv.setValueAtTime(low, t + sec * 0.55);
    gv.exponentialRampToValueAtTime(LEVEL, t + sec);
  }
  /* 기존 효과음 위에 얹는 궁정 스팅. ui.js play()가 부른다.
     nth는 game.js가 넘기는 현재 왕관 수(mark/erase/bad에도 함께 온다).
     소리 버튼 미리듣기처럼 nth가 없으면 진행도는 건드리지 않는다. */
  function sting(kind, nth) {
    if (!enabled || !ensure()) { return; }
    var t = ctx.currentTime + 0.01;
    lastAction = ctx.currentTime;
    if (typeof nth === 'number' && isFinite(nth) && kind !== 'win') {
      crowns = Math.max(0, Math.min(8, Math.floor(nth)));
      layerTarget = layerFor(crowns);
    }
    try {
      if (kind === 'crown') {
        /* 종소리(ui.js)가 주인공. 하프가 그 음으로 미끄러져 올라와 받쳐 준다. */
        var n = typeof nth === 'number' && isFinite(nth) ? Math.max(1, Math.min(8, Math.floor(nth))) : 1;
        var bell = PENTA[5 + n - 1];
        voice(t, hz(PENTA[3 + n - 1]), 0.5, { type: 'triangle', gain: 0.030, harm: 2, verb: 0.8, bus: master, pan: -0.25 });
        voice(t + 0.045, hz(PENTA[4 + n - 1]), 0.55, { type: 'triangle', gain: 0.035, harm: 2, verb: 0.8, bus: master, pan: -0.08 });
        voice(t + 0.09, hz(bell), 0.7, { type: 'triangle', gain: 0.032, harm: 2, verb: 0.9, bus: master, pan: 0.1 });
      } else if (kind === 'bad') {
        /* 벌주는 소리 대신 음악이 물러난다: 덕킹 + 2마디 hush + 낮은 현의 한숨.
           둔탁한 쿵은 ui.js가 이미 낸다. */
        duck(1.1, 0.2);
        hushUntil = absStep + 12;
        voice(t, hz(53), 0.55, { type: 'triangle', gain: 0.07, cutoff: 650, to: hz(50), verb: 0.5, bus: master });
        voice(t, hz(41), 0.5, { type: 'sine', gain: 0.06, verb: 0.4, bus: master });
      } else if (kind === 'win') {
        /* 절제된 팡파레: ui.js 완성 아르페지오(C E G C)와 같은 조성의 하프+화음.
           다음 판을 위해 레이어를 처음으로 되돌리고 1마디 쉰다. */
        duck(1.8, 0.22);
        crowns = 0; layerTarget = 0; hushUntil = absStep + 6;
        [60, 64, 67, 72, 76, 79, 84].forEach(function (m, i) {
          voice(t + i * 0.06, hz(m), 0.8, { type: 'triangle', gain: 0.05, harm: 2, verb: 0.9, bus: master, pan: -0.4 + i * 0.13 });
        });
        [60, 64, 67].forEach(function (m) {
          voice(t + 0.45, hz(m), 1.5, { type: 'triangle', gain: 0.035, attack: 0.05, cutoff: 1800, verb: 1, bus: master });
        });
        [72, 76, 79].forEach(function (m) {
          voice(t + 0.45, hz(m), 1.5, { type: 'sine', gain: 0.04, attack: 0.05, harm: 2, verb: 1, bus: master });
        });
      }
      /* mark/erase는 ui.js 연필·지우개 소리로 충분하다. 여기서는 진행도만 받는다. */
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  /* 첫 제스처에서만 시작(자동재생 정책). 소리가 꺼져 있으면 시작하지 않는다. */
  function unlock() {
    started = true;
    if (enabled) { start(); }
    if (ctx) { lastAction = ctx.currentTime; }
  }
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
    state: function () {
      return {
        enabled: enabled, playing: playing, bpm: BPM, step: step,
        bar: Math.floor(step / 6), bars: BARS, crowns: crowns,
        layer: layer, layerTarget: layerTarget, layerEff: layerEff,
        hush: absStep < hushUntil, melodyOn: melodyOn
      };
    }
  };
})();
