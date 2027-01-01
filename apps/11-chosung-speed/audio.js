/* MonoMint · NO.11 초성 스피드 60초 — Audio engine (v1.2.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   The mute flag lives in the game's own record object (monomint.chosung.v1);
   this module only follows whatever value game.js hands it.
   v1.1.0: fever arpeggio, hint ping, typo blip, live new-best chime and the
   end-of-round fanfare.
   v1.2.0: 경쾌한 퀴즈쇼풍 무한 루프 BGM(C 장조 124 BPM · 16마디 = 64박 ≈ 31초: 리드 마림바 ·
   브라스 스타브 · 워킹 베이스 · 킥 · 스네어 · 셰이커)을 더했습니다.
   - 사용자 제스처 전에는 AudioContext를 만들지 않는다(bgm(true)·unlock() 모두 사용자 동작 안에서만).
   - 음소거(muted === true)면 어떤 경로도 AudioContext를 새로 만들지 않는다.
   - 탭이 숨겨지면 예약을 멈추고, 돌아오면 이어서 울린다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChosungAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = (typeof window !== 'undefined') ? window : null;

  /* a game-show scale: each answer in a combo climbs one step */
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

  /* ---------- BGM: 퀴즈쇼 루프 (C 장조 124 BPM · 16마디 = 64박 ≈ 30.97초) ---------- */
  var BGM_BPM = 124;
  var BGM_BEAT = 60 / BGM_BPM;      /* 한 박(4분음표)의 길이(초) ≈ 0.4839 */
  var BGM_BARS = 16;
  var BGM_BEATS = BGM_BARS * 4;     /* 64박 */
  var BGM_LOOP_SEC = BGM_BEATS * BGM_BEAT;
  var BGM_LOOKAHEAD = 0.34;         /* 앞으로 미리 예약해 둘 시간(초) */
  var BGM_TICK_MS = 110;
  var BGM_BUS = 0.6;                /* BGM 버스 게인 — 효과음보다 낮게 깔린다 */

  /* 16마디 멜로디 [midi, 박]. 마디마다 합이 정확히 4박. A 8마디 + B 8마디 */
  var BGM_MELODY = [
    [[76, 0.5], [79, 0.5], [84, 1], [79, 0.5], [76, 0.5], [79, 1]],
    [[81, 0.5], [79, 0.5], [76, 1], [72, 0.5], [76, 0.5], [79, 1]],
    [[77, 0.5], [81, 0.5], [84, 1], [81, 0.5], [77, 0.5], [81, 1]],
    [[79, 0.5], [83, 0.5], [86, 1], [83, 0.5], [79, 0.5], [83, 1]],
    [[84, 0.5], [79, 0.5], [76, 1], [79, 0.5], [84, 0.5], [88, 1]],
    [[86, 0.5], [84, 0.5], [81, 1], [79, 0.5], [76, 0.5], [79, 1]],
    [[77, 1], [81, 1], [83, 1], [86, 1]],
    [[84, 1], [79, 1], [76, 1], [72, 1]],
    [[77, 0.5], [77, 0.5], [81, 1], [79, 0.5], [77, 0.5], [74, 1]],
    [[79, 0.5], [79, 0.5], [83, 1], [81, 0.5], [79, 0.5], [74, 1]],
    [[76, 0.5], [76, 0.5], [79, 1], [83, 1], [79, 1]],
    [[81, 0.5], [79, 0.5], [76, 1], [72, 1], [76, 1]],
    [[77, 0.5], [81, 0.5], [84, 1], [81, 0.5], [77, 0.5], [81, 1]],
    [[83, 0.5], [86, 0.5], [83, 1], [79, 1], [74, 1]],
    [[84, 0.5], [83, 0.5], [79, 1], [76, 1], [72, 1]],
    [[74, 1], [79, 1], [83, 1], [86, 1]]
  ];
  /* 마디별 베이스 근음 + 스타브 화음 */
  var BGM_CHORDS = [
    { b: 48, t: [60, 64, 67] }, { b: 45, t: [57, 60, 64] }, { b: 41, t: [57, 60, 65] }, { b: 43, t: [59, 62, 67] },
    { b: 48, t: [60, 64, 67] }, { b: 45, t: [57, 60, 64] }, { b: 41, t: [57, 60, 65] }, { b: 48, t: [60, 64, 67] },
    { b: 41, t: [57, 60, 65] }, { b: 43, t: [59, 62, 67] }, { b: 40, t: [55, 59, 64] }, { b: 45, t: [57, 60, 64] },
    { b: 41, t: [57, 60, 65] }, { b: 43, t: [59, 62, 67] }, { b: 48, t: [60, 64, 67] }, { b: 43, t: [59, 62, 67] }
  ];

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* 악보 → 시간 순 사건 목록: { beat, f(Hz, 타악기 0), len(박), voice }
     voice: 'lead' 멜로디 · 'chord' 스타브 · 'bass' 베이스 · 'kick' · 'snare' · 'hat' 셰이커 */
  function buildScore() {
    var ev = [], bar, beat, note, i, ch, t, k;
    for (bar = 0; bar < BGM_BARS; bar++) {
      /* 리드 멜로디 */
      t = bar * 4;
      for (i = 0; i < BGM_MELODY[bar].length; i++) {
        note = BGM_MELODY[bar][i];
        if (note[0]) ev.push({ beat: t, f: hz(note[0]), len: note[1], voice: 'lead' });
        t += note[1];
      }
      ch = BGM_CHORDS[bar];
      /* 브라스 스타브: 2박·4박(박 번호 1·3)에 짧게 */
      for (k = 0; k < 2; k++) {
        for (i = 0; i < ch.t.length; i++) {
          ev.push({ beat: bar * 4 + 1 + k * 2, f: hz(ch.t[i]), len: 0.3, voice: 'chord' });
        }
      }
      /* 워킹 베이스: 1박 근음, 3박 근음, 4.5박에 5도 픽업 */
      ev.push({ beat: bar * 4, f: hz(ch.b), len: 0.9, voice: 'bass' });
      ev.push({ beat: bar * 4 + 2, f: hz(ch.b), len: 0.7, voice: 'bass' });
      ev.push({ beat: bar * 4 + 3.5, f: hz(ch.b + 7), len: 0.4, voice: 'bass' });
      /* 리듬: 킥 1·3박, 스네어 2·4박, 셰이커 여덟 번째마다 */
      ev.push({ beat: bar * 4, f: 0, len: 0.2, voice: 'kick' });
      ev.push({ beat: bar * 4 + 2, f: 0, len: 0.2, voice: 'kick' });
      ev.push({ beat: bar * 4 + 1, f: 0, len: 0.18, voice: 'snare' });
      ev.push({ beat: bar * 4 + 3, f: 0, len: 0.18, voice: 'snare' });
      for (i = 0; i < 8; i++) {
        ev.push({ beat: bar * 4 + i * 0.5, f: 0, len: 0.12, voice: 'hat' });
      }
    }
    ev.sort(function (a, b) { return a.beat - b.beat || (a.voice < b.voice ? -1 : 1); });
    return ev;
  }
  var BGM_SCORE = buildScore();

  /* ---------- 상태 ---------- */
  var ctx = null;
  var master = null;
  var muted = false;
  var bgmBus = null;
  var bgmOn = false;
  var loopTimer = 0;
  var cycleStart = 0;
  var nextIdx = 0;
  var noiseBuf = null;

  function getContext() {
    if (!ctx) {
      var AudioCtx = W && (W.AudioContext || W.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime);
      master.connect(ctx.destination);
    }
    return ctx;
  }

  /* 사용자 동작 안에서만 부른다. 음소거면 AudioContext를 만들지 않는다. */
  function unlock() {
    if (muted) return null;
    var c = getContext();
    if (c && c.state === 'suspended' && c.resume) { try { c.resume(); } catch (e) { /* autoplay policy */ } }
    return c;
  }

  function tone(freq, duration, type, gain, rampTo, delay) {
    if (muted) return;
    var c = getContext();
    if (!c || !master) return;
    var at = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (rampTo) osc.frequency.exponentialRampToValueAtTime(rampTo, at + duration);
    g.gain.setValueAtTime(gain === undefined ? 0.4 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  /* ---------- BGM 합성: 마림바 리드 · 브라스 스타브 · 베이스 · 킥 · 스네어 · 셰이커 ---------- */
  function voice(ac, dest, f, at, len, type, vol, attack) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    var tail = Math.max(len, 0.08);
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    g.gain.setValueAtTime(0.0001, at);
    if (attack > 0) {
      g.gain.exponentialRampToValueAtTime(vol, at + attack);
    } else {
      g.gain.setValueAtTime(vol, at);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, tail));
    o.connect(g);
    g.connect(dest);
    o.start(at);
    o.stop(at + tail + 0.05);
  }

  function getNoise(ac) {
    if (noiseBuf) return noiseBuf;
    try {
      var n = Math.floor(ac.sampleRate * 0.25);
      var buf = ac.createBuffer(1, n, ac.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      noiseBuf = buf;
    } catch (e) { noiseBuf = null; }
    return noiseBuf;
  }

  function noiseHit(ac, at, dur, vol, freq, q) {
    var buf = getNoise(ac);
    if (!buf) return;
    var src = ac.createBufferSource();
    src.buffer = buf;
    var f = ac.createBiquadFilter();
    f.type = q ? 'bandpass' : 'highpass';
    f.frequency.setValueAtTime(freq, at);
    if (q) f.Q.setValueAtTime(q, at);
    var g = ac.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bgmBus);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  /* 리드: 톡톡 튀는 실로폰/마림바 — 사인 + 한 옥타브 위 반짝임 + 아주 짧은 스퀘어 어택 */
  function lead(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, Math.max(d, 0.26) * 1.4, 'triangle', vol, 0.006);
    voice(ac, bgmBus, f * 2, at + 0.002, Math.max(d, 0.2) * 0.7, 'sine', vol * 0.34, 0.004);
    voice(ac, bgmBus, f * 2, at + 0.002, 0.07, 'square', vol * 0.08, 0.003);
  }
  /* 스타브: 짧게 끊는 브라스 화음 */
  function stab(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, 0.26, 'triangle', vol, 0.008);
    voice(ac, bgmBus, f, at, 0.15, 'square', vol * 0.32, 0.006);
  }
  /* 베이스: 둥근 워킹 */
  function bass(ac, at, f, d, vol) {
    voice(ac, bgmBus, f, at, d, 'triangle', vol, 0.012);
    voice(ac, bgmBus, f, at, d * 0.85, 'sine', vol * 0.7, 0.014);
  }
  /* 킥: 짧게 떨어지는 사인 */
  function kick(ac, at, vol) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(46, at + 0.11);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    o.connect(g);
    g.connect(bgmBus);
    o.start(at);
    o.stop(at + 0.24);
  }

  function playEvent(ac, at, e) {
    var d = e.len * BGM_BEAT;
    if (e.voice === 'lead') {
      lead(ac, at, e.f, d, 0.13);
    } else if (e.voice === 'chord') {
      stab(ac, at, e.f, d, 0.045);
    } else if (e.voice === 'bass') {
      bass(ac, at, e.f, d, 0.15);
    } else if (e.voice === 'kick') {
      kick(ac, at, 0.3);
    } else if (e.voice === 'snare') {
      noiseHit(ac, at, 0.13, 0.12, 1800, 0.8);
    } else if (e.voice === 'hat') {
      noiseHit(ac, at, 0.05, 0.035, 7200, 0);
    }
  }

  /* 다음 LOOKAHEAD 구간의 음을 미리 예약한다 */
  function pump() {
    if (!bgmOn || muted || !ctx || !bgmBus) return;
    var ac = ctx, now = ac.currentTime;
    if (cycleStart + BGM_LOOP_SEC < now) {
      /* 탭이 숨겨졌다 돌아오는 등 오래 멈춰 있으면 루프를 지금부터 다시 시작 */
      cycleStart = now + 0.06;
      nextIdx = 0;
    }
    var guard = 0;
    while (guard < 200) {
      guard += 1;
      if (nextIdx >= BGM_SCORE.length) {
        var nextCycle = cycleStart + BGM_LOOP_SEC;
        if (nextCycle >= now + BGM_LOOKAHEAD) break;
        cycleStart = nextCycle;
        nextIdx = 0;
        continue;
      }
      var e = BGM_SCORE[nextIdx], t = cycleStart + e.beat * BGM_BEAT;
      if (t >= now + BGM_LOOKAHEAD) break;
      if (t > now - 0.05) {
        try { playEvent(ac, Math.max(t, now + 0.005), e); } catch (err) { /* 한 음 실패해도 루프는 계속 */ }
      }
      nextIdx += 1;
    }
  }

  function startLoop() {
    if (loopTimer) return true;
    if (!bgmOn || muted) return false;     /* 음소거: 컨텍스트를 만들기 전에 멈춘다 */
    var c = unlock();
    if (!c || !master) return false;
    try {
      if (!bgmBus) {
        bgmBus = c.createGain();
        bgmBus.connect(master);
      }
      bgmBus.gain.setValueAtTime(BGM_BUS, c.currentTime);
      cycleStart = c.currentTime + 0.08;
      nextIdx = 0;
      loopTimer = setInterval(pump, BGM_TICK_MS);
      pump();
      return true;
    } catch (e) {
      loopTimer = 0;
      return false;
    }
  }

  function stopLoop() {
    if (loopTimer) { clearInterval(loopTimer); loopTimer = 0; }
    if (bgmBus && ctx) {
      try { bgmBus.gain.setValueAtTime(0.0001, ctx.currentTime); } catch (e) { /* 무시 */ }
    }
  }

  if (W && W.document && W.document.addEventListener) {
    W.document.addEventListener('visibilitychange', function () {
      if (!bgmOn || muted || !ctx) return;
      if (W.document.hidden) {
        if (loopTimer) { clearInterval(loopTimer); loopTimer = 0; }
      } else if (!loopTimer) {
        startLoop();
      }
    });
  }

  return {
    unlock: function () { unlock(); },

    isMuted: function () { return muted; },

    setMuted: function (val) {
      muted = !!val;
      if (master && ctx) {
        try { master.gain.setValueAtTime(muted ? 0 : 0.3, ctx.currentTime); } catch (e) { /* 무시 */ }
      }
      if (muted) {
        stopLoop();
      } else if (bgmOn && !loopTimer && ctx) {
        /* 이미 만들어 둔 컨텍스트가 있으면 이어서, 없으면 다음 사용자 동작에서 */
        startLoop();
      }
      return muted;
    },

    /* 퀴즈쇼 배경 음악 on/off. 사용자 동작(오프닝 시작하기·시작 버튼·소리 켜기) 안에서만 켠다. */
    bgm: function (on) {
      if (on) {
        if (muted) { bgmOn = false; return false; }     /* 음소거면 AudioContext 생성 0 */
        bgmOn = true;
        return startLoop();
      }
      bgmOn = false;
      stopLoop();
      return false;
    },

    /* 지금 실제로 울리고 있는가 — 음소거·정지 중이면 false */
    isBgm: function () { return !!(bgmOn && !muted && loopTimer); },

    /* 3·2·1: short beeps, GO: a higher one */
    count: function () { unlock(); tone(660, 0.12, 'square', 0.08); },
    go: function () { unlock(); tone(1320, 0.22, 'square', 0.1); },
    /* a right answer: a ding that climbs with the combo; FEVER answers ring an
       octave brighter with a doubled wave */
    correct: function (combo, fever) {
      unlock();
      var f = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))];
      if (fever) {
        tone(f, 0.13, 'square', 0.08);
        tone(f * 1.5, 0.16, 'triangle', 0.09, null, 0.04);
        tone(f * 2, 0.12, 'sine', 0.05, null, 0.08);
      } else {
        tone(f, 0.14, 'triangle', 0.16);
        tone(f * 1.5, 0.16, 'sine', 0.08, null, 0.05);
      }
    },
    /* every 5 in a row: the +3 s fanfare */
    bonus: function () {
      unlock();
      tone(783.99, 0.1, 'square', 0.08, null, 0);
      tone(1046.5, 0.1, 'square', 0.08, null, 0.08);
      tone(1567.98, 0.22, 'square', 0.08, null, 0.16);
    },
    /* FEVER entry: an ascending run plus a shimmer */
    fever: function () {
      unlock();
      var run = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < run.length; i++) {
        tone(run[i], 0.14, 'square', 0.075, null, i * 0.055);
        tone(run[i] * 2, 0.1, 'sine', 0.04, null, i * 0.055 + 0.02);
      }
      tone(1567.98, 0.34, 'triangle', 0.07, null, 0.3);
    },
    /* 6 s on one question: the first syllable hint */
    hint: function () {
      unlock();
      tone(880, 0.1, 'sine', 0.07);
      tone(1174.66, 0.16, 'sine', 0.07, null, 0.09);
    },
    /* a typed syllable that fits its tile */
    key: function () { unlock(); tone(1200, 0.03, 'sine', 0.04); },
    /* a typed syllable that does not fit the tile */
    typo: function () { unlock(); tone(150, 0.05, 'sawtooth', 0.05, 115); },
    /* a pass: a short low "boop" */
    pass: function () { unlock(); tone(220, 0.16, 'sawtooth', 0.1, 160); },
    /* Enter on a wrong word */
    wrong: function () { unlock(); tone(180, 0.12, 'square', 0.08, 150); },
    /* the last five seconds */
    tick: function () { unlock(); tone(1000, 0.04, 'square', 0.05); },
    /* the score passes the old best mid-round: a fast three-note chime */
    newBest: function () {
      unlock();
      tone(659.25, 0.11, 'triangle', 0.14, null, 0);
      tone(880, 0.11, 'triangle', 0.14, null, 0.09);
      tone(1318.51, 0.24, 'triangle', 0.14, null, 0.18);
    },
    /* a new record at the end: a short fanfare */
    fanfare: function () {
      unlock();
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 0.22, 'square', 0.075, null, 0.12 + i * 0.11);
        tone(notes[i] / 2, 0.22, 'triangle', 0.06, null, 0.12 + i * 0.11);
      }
      tone(1567.98, 0.5, 'triangle', 0.09, null, 0.7);
      tone(2093, 0.5, 'sine', 0.05, null, 0.7);
    },
    /* time up: the buzzer */
    end: function () {
      unlock();
      tone(392, 0.5, 'sawtooth', 0.1, 330);
      tone(196, 0.5, 'square', 0.06, 165);
    },

    /* 읽기 전용 BGM 정보 (QA·검증용) */
    BGM: Object.freeze({
      BPM: BGM_BPM, BEAT: BGM_BEAT, BARS: BGM_BARS, BEATS: BGM_BEATS, LOOP_SEC: BGM_LOOP_SEC, BUS: BGM_BUS
    }),
    bgmScore: function () {
      return BGM_SCORE.map(function (e) { return { beat: e.beat, f: e.f, len: e.len, voice: e.voice }; });
    },
    _reset: function () {
      stopLoop(); bgmOn = false; muted = false; ctx = null; master = null; bgmBus = null; noiseBuf = null;
    }
  };
});
