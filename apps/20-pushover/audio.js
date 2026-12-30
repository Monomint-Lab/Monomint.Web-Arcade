/*!
 * 썸 밀당 — audio.js — 두 사람 눈치 듀엣 BGM + 방향 스팅 (재작곡)
 * 전부 Web Audio 런타임 합성. 음원 파일·샘플·네트워크 요청 0.
 *
 * 작곡 의도 (기존 4/4 캔디 팝 116BPM 교체):
 *  - 턴제 사고 게임이라 밀도를 낮췄다. 96BPM, 심장박동 킥(1박·2박 뒤) +
 *    느린 패드 + 베이스 2음만 깔고, 나머지는 쉼표가 주인공이다.
 *  - 멜로디는 한 명이 아니라 두 명이다. 썸녀(마림바, 왼쪽·높음)가 묻고
 *    썸남(펠트 피아노, 오른쪽·낮음)이 쉼표 자리에서 답한다. 후반 8마디는
 *    주고받는 간격이 좁아지고 마지막 2마디만 같이 연주한다(가까워짐).
 *  - 화성은 Fmaj9–Em7–Dm9–Cadd9 로 베이스가 한 음씩 내려가다(멀어짐)
 *    G9sus 에서 풀리지 않은 채 처음으로 당겨진다. 아직 안 사귀는 썸이라
 *    루프가 시원하게 해결되지 않는다. 해결은 승리 스팅에서만 한다.
 *  - 16마디(40초) 루프, 세 번째 루프는 멜로디를 비우는 "숨 고르는 루프"라
 *    같은 편곡이 120초에 한 번만 정확히 반복된다.
 *  - 위험 예고(빗금 안에 우리 편 / 확정하면 맞음)는 game.js가
 *    CrushAudio.setTension(0|1|2)로 알려 준다. 음정은 귀엽게 두고
 *    저음 펄스 리듬만 조인다. 1=4분음표 펄스, 2=8분음표 펄스+틱.
 * 효과음(game.js)과 같은 소리 스위치(mm.kit.20-pushover.snd)를 따른다.
 * 기존 공개 API(setEnabled·sting·state)는 그대로, setTension만 추가됐다.
 */
(function () {
  'use strict';
  var KEY = 'mm.kit.20-pushover.snd';
  var BPM = 96, STEPS = 128; /* 16마디 × 8 eighth(4/4), 루프 40초 */
  var LEVEL = 0.18;
  var enabled = true;
  try { enabled = localStorage.getItem(KEY) !== '0'; } catch (e) { enabled = true; }

  var ctx = null, master = null, bgmGain = null, dangerGain = null, delayIn = null, noiseBuf = null;
  var playing = false, timer = 0, step = 0, next = 0, started = false, loop = 0;
  var tension = 0; /* 0 평온 · 1 빗금 안에 우리 편 · 2 확정하면 맞음 */

  /* Fmaj9 · Em7 · Dm9 · Cadd9 | Fmaj9 · Em7 · Dm9 · G9sus (×2, 후반은 편곡만 다름)
     r=베이스 루트(MIDI), p=패드 코드톤. 베이스 F→E→D→C 하행이 "멀어짐"이다. */
  var F9 = { r: 41, p: [53, 57, 60, 64] };
  var EM7 = { r: 40, p: [52, 55, 59, 62] };
  var DM9 = { r: 38, p: [53, 57, 60, 64] };
  var C9 = { r: 36, p: [52, 55, 60, 62] };
  var G9S = { r: 43, p: [53, 55, 60, 62] };
  var CHORDS = [F9, EM7, DM9, C9, F9, EM7, DM9, G9S,
                F9, EM7, DM9, C9, F9, EM7, DM9, G9S];

  /* 두 목소리 멜로디. [스텝(마디*8+8분위치), MIDI, 0=썸녀/1=썸남, 길이(스텝)]
     전반: 2마디씩 묻고 답한다. 후반(9마디~): 1마디씩 주고받고,
     15~16마디만 3도 화음으로 같이 연주한 뒤 쉼표로 루프에 당겨진다. */
  var PHRASE = [
    /* 1~2마디 썸녀의 질문 (F9→Em7, 끝은 B음으로 풀리지 않음) */
    [0, 77, 0, 2.2], [3, 81, 0, 1.8], [5, 79, 0, 2.2],
    [8, 76, 0, 2.2], [11, 74, 0, 1.8], [14, 71, 0, 2.6],
    /* 3~4마디 썸남의 대답 (Dm9→Cadd9, 낮은 음역에서 천천히) */
    [17, 69, 1, 2.6], [20, 72, 1, 1.8], [22, 74, 1, 2.6],
    [24, 76, 1, 2.6], [28, 72, 1, 1.8], [30, 67, 1, 1.6],
    /* 5~6마디 썸녀, 조금 더 높이 다시 묻는다 */
    [32, 81, 0, 1.8], [34, 79, 0, 1.8], [37, 77, 0, 2.6],
    [40, 79, 0, 2.2], [43, 76, 0, 1.8], [46, 74, 0, 2.6],
    /* 7~8마디 썸남 대답 + G9sus에서 썸녀가 F음으로 매달린다 */
    [49, 74, 1, 2.6], [52, 69, 1, 1.8], [54, 72, 1, 2.2],
    [56, 74, 1, 2.2], [59, 72, 1, 2.2], [62, 77, 0, 2.8],
    /* 9~14마디 후반: 1마디씩 주고받으며 음역이 겹쳐 온다 */
    [64, 77, 0, 2.2], [68, 81, 0, 2.6],
    [73, 71, 1, 2.2], [77, 76, 1, 2.6],
    [80, 74, 0, 1.8], [83, 77, 0, 1.8], [86, 81, 0, 2.2],
    [88, 79, 1, 2.2], [92, 76, 1, 1.8], [95, 74, 1, 1.4],
    [96, 81, 0, 1.8], [99, 84, 0, 1.6], [101, 81, 0, 2.6],
    [104, 76, 1, 2.2], [107, 71, 1, 1.8], [110, 74, 1, 2.2],
    /* 15~16마디: 처음으로 같이 (3도 화음), G9sus에서 멈추고 쉼표 */
    [112, 77, 0, 2.6], [112, 74, 1, 2.6], [116, 81, 0, 3.2], [116, 77, 1, 3.2],
    [120, 79, 0, 2.6], [120, 74, 1, 2.6], [124, 77, 0, 3.4], [124, 72, 1, 3.4]
  ];
  var MEL = {};
  PHRASE.forEach(function (n) { (MEL[n[0]] = MEL[n[0]] || []).push(n); });

  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended' && ctx.resume) { (ctx.resume() || Promise.resolve()).catch(function () {}); } return ctx; }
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
      /* 위험 펄스 전용 버스. 평소 0, setTension이 부드럽게 연다. */
      dangerGain = ctx.createGain();
      dangerGain.gain.value = tension === 0 ? 0 : tension === 1 ? 0.55 : 1;
      dangerGain.connect(bgmGain);
      /* 점8분 딜레이: 썸녀 음이 뒤에서 작게 한 번 더 — 대답처럼 들리게 약하게 */
      var dl = ctx.createDelay(1); dl.delayTime.value = 60 / BPM * 0.75;
      var fb = ctx.createGain(); fb.gain.value = 0.22;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      var wet = ctx.createGain(); wet.gain.value = 0.22;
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
    if ((o.pan || o.panTo != null) && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner();
      p.pan.setValueAtTime(o.pan || 0, t);
      if (o.panTo != null && p.pan.linearRampToValueAtTime) {
        p.pan.linearRampToValueAtTime(o.panTo, t + dur); /* 밀면 멀어지고 당기면 다가오는 방향감 */
      }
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
  function noiseHit(t, dur, gain, type, freq, q, toFreq, bus, pan, panTo) {
    var src = ctx.createBufferSource(); src.buffer = noise();
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (q) { f.Q.value = q; }
    if (toFreq) { f.frequency.exponentialRampToValueAtTime(toFreq, t + dur); }
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g);
    var node = g;
    if ((pan || panTo != null) && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan || 0, t);
      if (panTo != null && p.pan.linearRampToValueAtTime) { p.pan.linearRampToValueAtTime(panTo, t + dur); }
      node.connect(p); node = p;
    }
    node.connect(bus || bgmGain);
    src.start(t); src.stop(t + dur + 0.03);
  }
  function stepDur() { return 60 / BPM / 2; }
  function playStep(s, t) {
    var bar = Math.floor(s / 8), beat = s % 8, chord = CHORDS[bar], sd = stepDur();
    var breathe = loop % 3 === 2; /* 세 번째 루프: 멜로디를 비우고 숨 고르기 */
    if (beat === 0) {
      /* 패드: 마디 내내 느리게 부풀었다 가라앉는다 (사고 시간을 채우지 않는 배경) */
      chord.p.forEach(function (m) {
        voice(t, hz(m), sd * 8, { type: 'triangle', gain: 0.028, attack: sd * 1.6, cutoff: 1100 });
      });
      /* 심장박동 킥 + 베이스 루트 (당김) */
      voice(t, 118, 0.17, { type: 'sine', gain: 0.38, to: 44 });
      voice(t, hz(chord.r), sd * 3.4, { type: 'triangle', gain: 0.22, cutoff: 620 });
    }
    if (beat === 3) { voice(t, 104, 0.13, { type: 'sine', gain: 0.16, to: 42 }); } /* 두근, 두 번째 박 */
    if (beat === 7) { /* 4박 뒤 베이스 예고음: 다음 마디로 밀어 넣는 "밀기" */
      voice(t, hz(chord.r), sd * 1.1, { type: 'triangle', gain: 0.13, cutoff: 620 });
    }
    if (bar >= 8 && !breathe) { /* 후반에만 아주 얇은 리듬: 림(3박) + 셰이커(2·4박) */
      if (beat === 4) { noiseHit(t, 0.035, 0.018, 'bandpass', 1900, 2.2); }
      if (beat === 2 || beat === 6) { noiseHit(t, 0.04, 0.007, 'highpass', 7500); }
    }
    /* 주고받는 플럭: 짝수 마디는 왼쪽(2박), 홀수 마디는 오른쪽(4박 뒤) 한 음만 */
    if (!breathe && !MEL[s]) {
      if (bar % 2 === 0 && beat === 2) {
        voice(t, hz(chord.p[2] + 12), sd * 1.6, { type: 'sine', gain: 0.045, harm: 4, pan: -0.45 });
      } else if (bar % 2 === 1 && beat === 7) {
        voice(t, hz(chord.p[3] + 12), sd * 1.6, { type: 'triangle', gain: 0.04, cutoff: 2200, pan: 0.45 });
      }
    }
    /* 두 목소리 멜로디. 숨 고르는 루프에서는 2마디 첫 음만 남긴다. */
    var notes = MEL[s];
    if (notes && (!breathe || s % 16 === 0)) {
      notes.forEach(function (n) {
        if (n[2] === 0) { /* 썸녀: 마림바, 왼쪽, 약한 딜레이 */
          voice(t, hz(n[1]), sd * n[3], { type: 'sine', gain: n[1] > 81 ? 0.12 : 0.16, harm: 4, pan: -0.35, delay: 0.32 });
        } else { /* 썸남: 펠트 피아노(삼각파+로우패스), 오른쪽, 길게 */
          voice(t, hz(n[1]), sd * n[3], { type: 'triangle', gain: 0.15, cutoff: 1900, pan: 0.35, delay: 0.12 });
        }
      });
    }
    /* 위험 레이어: 음정은 그대로, 저음 펄스 리듬만 조인다 */
    if (tension >= 1 && beat % 2 === 0) {
      voice(t, hz(chord.r + 12), 0.2, { type: 'triangle', gain: 0.15, cutoff: 520, bus: dangerGain });
      voice(t, hz(chord.r), 0.2, { type: 'sine', gain: 0.12, bus: dangerGain });
    }
    if (tension >= 2 && beat % 2 === 1) {
      voice(t, hz(chord.r + 12), 0.14, { type: 'triangle', gain: 0.09, cutoff: 520, bus: dangerGain });
      voice(t, 1560, 0.035, { type: 'sine', gain: 0.028, bus: dangerGain }); /* 우드블록 틱 */
    }
  }
  function pump() {
    if (!playing || !ctx) { return; }
    var horizon = ctx.currentTime + 0.18, guard = 0;
    while (next < horizon && guard < 32) {
      guard += 1;
      playStep(step, next);
      next += stepDur(); step += 1;
      if (step >= STEPS) { step = 0; loop += 1; }
    }
  }
  function start(resume) {
    if (!enabled || playing || !ensure()) { return false; }
    var t = ctx.currentTime, gv = bgmGain.gain;
    gv.cancelScheduledValues(t);
    gv.setValueAtTime(Math.max(0.0001, gv.value || 0.0001), t);
    gv.exponentialRampToValueAtTime(LEVEL, t + 0.5);
    playing = true;
    if (!resume) { step = 0; loop = 0; } /* 탭 복귀는 듣던 자리에서 이어진다 */
    next = t + 0.08;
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
  function setTension(v) {
    var n = Math.max(0, Math.min(2, Math.floor(+v) || 0));
    if (n === tension) { return tension; }
    tension = n;
    if (ctx && dangerGain) {
      var target = n === 0 ? 0 : n === 1 ? 0.55 : 1;
      if (dangerGain.gain.setTargetAtTime) {
        dangerGain.gain.setTargetAtTime(target, ctx.currentTime, 0.18);
      } else {
        dangerGain.gain.value = target;
      }
    }
    return tension;
  }
  /* 기존 효과음 위에 얹는 스팅. game.js play(kind, dir)가 부른다.
     dir(N/E/S/W)가 오면 패닝·음높이로 방향감을 준다. 없으면 가운데. */
  function sting(kind, dir) {
    if (!enabled || !ensure()) { return; }
    var t = ctx.currentTime + 0.01;
    var px = dir === 'E' ? 0.65 : dir === 'W' ? -0.65 : 0; /* 동/서 패닝 */
    var lift = dir === 'N' ? 1.12 : dir === 'S' ? 0.9 : 1; /* 북은 밝게, 남은 낮게 */
    try {
      if (kind === 'pick') { /* 고르기: 하트 블립 한 번, 칩을 눌러도 안 시끄럽게 */
        voice(t, hz(77), 0.09, { type: 'sine', gain: 0.032, harm: 4, bus: master });
        voice(t + 0.045, hz(81), 0.1, { type: 'sine', gain: 0.026, harm: 4, bus: master });
      } else if (kind === 'push' || kind === 'shove') { /* 밀기: 소리가 멀어지며 떨어진다 */
        var strong = kind === 'shove';
        noiseHit(t, strong ? 0.2 : 0.16, strong ? 0.065 : 0.045, 'bandpass', 480 * lift, 2.5, 1700 * lift, master, -px * 0.6, px);
        voice(t, (strong ? 300 : 340) * lift, 0.17, { type: 'sine', gain: strong ? 0.085 : 0.06, to: 140 * lift, bus: master, pan: -px * 0.6, panTo: px });
        if (strong) { voice(t, 112, 0.14, { type: 'sine', gain: 0.1, to: 46, bus: master }); }
      } else if (kind === 'pull') { /* 당기기: 반대쪽에서 가운데로 다가오며 올라온다 + 두근 */
        noiseHit(t, 0.16, 0.04, 'bandpass', 1700 * lift, 2.5, 520 * lift, master, px, -px * 0.25);
        voice(t, 240 * lift, 0.17, { type: 'sine', gain: 0.055, to: 520 * lift, bus: master, pan: px, panTo: -px * 0.25 });
        voice(t + 0.1, 118, 0.13, { type: 'sine', gain: 0.09, to: 46, bus: master });
      } else if (kind === 'swap') { /* 바꾸기: 두 음이 좌우를 가로질러 자리를 바꾼다 */
        voice(t, hz(69), 0.13, { type: 'sine', gain: 0.055, harm: 4, bus: master, pan: -0.6, panTo: 0.6 });
        voice(t + 0.06, hz(76), 0.13, { type: 'triangle', gain: 0.055, cutoff: 2000, bus: master, pan: 0.6, panTo: -0.6 });
      } else if (kind === 'guard') { /* 지키기: F9 패드가 부드럽게 감싼다 */
        [53, 57, 60].forEach(function (m) {
          voice(t, hz(m), 0.55, { type: 'triangle', gain: 0.045, attack: 0.06, cutoff: 1300, bus: master });
        });
        voice(t + 0.05, hz(84), 0.3, { type: 'sine', gain: 0.028, harm: 4, bus: master });
      } else if (kind === 'turn') { /* 방향 틀기: 소리가 한 바퀴 돈다 */
        voice(t, 620 * lift, 0.14, { type: 'sine', gain: 0.045, to: 940 * lift, bus: master, pan: -0.7, panTo: 0.7 });
        voice(t + 0.13, 940 * lift, 0.14, { type: 'sine', gain: 0.045, to: 620 * lift, bus: master, pan: 0.7, panTo: -0.7 });
      } else if (kind === 'wait') { /* 기다리기: 한 음과 숨소리만. 기다림도 밀당이다 */
        voice(t, hz(69), 0.4, { type: 'triangle', gain: 0.045, attack: 0.03, cutoff: 1600, bus: master });
        noiseHit(t, 0.32, 0.013, 'lowpass', 620, 0.7, 380, master);
      } else if (kind === 'bump') {
        voice(t, 142, 0.13, { type: 'sine', gain: 0.07, to: 68, bus: master });
      } else if (kind === 'clang') { /* 철벽: 기존 금속음 아래 둔탁한 쿵만 보탠다 */
        voice(t, 128, 0.16, { type: 'sine', gain: 0.08, to: 52, bus: master });
        voice(t, 1320, 0.24, { type: 'sine', gain: 0.02, to: 1180, bus: master });
      } else if (kind === 'hurt') {
        duck(0.7, 0.3); setTension(0);
        voice(t, hz(76), 0.34, { type: 'triangle', gain: 0.065, to: hz(63), bus: master });
        voice(t, 118, 0.16, { type: 'sine', gain: 0.1, to: 44, bus: master });
      } else if (kind === 'combo') { /* 콤보: F9 아르페지오가 가운데로 모인다 */
        [77, 81, 84, 88].forEach(function (m, i) {
          voice(t + i * 0.05, hz(m), 0.3, { type: 'sine', gain: 0.065, harm: 4, bus: master, pan: -0.45 + i * 0.3, panTo: 0 });
        });
      } else if (kind === 'splash') { /* 어장: 버블이 가라앉았다 떠오른다 */
        [[900, 480], [720, 420], [540, 780]].forEach(function (f, i) {
          voice(t + i * 0.07, f[0], 0.13, { type: 'sine', gain: 0.045, to: f[1], bus: master, pan: -0.4 + i * 0.4 });
        });
      } else if (kind === 'win') { /* 고백 성공: 두 목소리가 처음으로 해결된다 (Fmaj9) */
        duck(1.6, 0.22); setTension(0);
        [77, 81, 84, 89].forEach(function (m, i) {
          voice(t + i * 0.1, hz(m), 0.55, { type: 'sine', gain: 0.08, harm: 4, bus: master, pan: -0.32 });
        });
        [74, 77, 81, 84].forEach(function (m, i) {
          voice(t + i * 0.1, hz(m), 0.55, { type: 'triangle', gain: 0.07, cutoff: 2000, bus: master, pan: 0.32 });
        });
        [53, 57, 60, 64, 67].forEach(function (m) {
          voice(t + 0.42, hz(m), 1.1, { type: 'triangle', gain: 0.032, attack: 0.12, cutoff: 1200, bus: master });
        });
        [0.12, 0.26, 0.4, 0.54].forEach(function (d, i) {
          voice(t + d, 820 + i * 150, 0.08, { type: 'sine', gain: 0.035, to: 1420 + i * 160, bus: master, pan: i % 2 ? 0.55 : -0.55 });
        });
      } else if (kind === 'lose') { /* 실패: 두 목소리 다 풀리지 않은 채 멈춘다 */
        duck(1.2, 0.28); setTension(0);
        voice(t, hz(77), 0.34, { type: 'sine', gain: 0.06, harm: 4, bus: master, pan: -0.35 });
        voice(t + 0.22, hz(76), 0.42, { type: 'sine', gain: 0.055, harm: 4, bus: master, pan: -0.35 });
        voice(t + 0.22, hz(69), 0.42, { type: 'triangle', gain: 0.05, cutoff: 1700, bus: master, pan: 0.35 });
        voice(t + 0.5, hz(67), 0.55, { type: 'triangle', gain: 0.045, cutoff: 1500, bus: master, pan: 0.35 });
      }
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }

  function unlock() { started = true; if (enabled) { start(); } }
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stop(0.12); }
    else if (started && enabled) { start(true); }
  });

  window.CrushAudio = {
    setEnabled: function (v) {
      enabled = !!v;
      if (!enabled) { stop(0.15); }
      else if (started) { start(); }
      return enabled;
    },
    sting: sting,
    setTension: setTension,
    state: function () {
      return { enabled: enabled, playing: playing, bpm: BPM, step: step, tension: tension, loop: loop };
    }
  };
})();
