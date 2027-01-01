/* MonoMint · NO.03 5초 감각 챌린지 — Audio Engine (v1.4.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   Strictly adheres to LEGAL.md & DESIGN.md.

   v1.3.0 — tension layer: 3·2·1·START countdown beeps, a soft double heartbeat
   from 4.00s (fades after a while), a FEVER rise, the NEW BEST fanfare and a
   shimmer on PERFECT. Mute stays in localStorage (fivesec.muted).

   v1.4.0 — 무료 자체 합성 BGM·효과음:
   · BGM: 16칸 × 0.3125초 = 꼭 5.000초를 한 바퀴 도는 절제된 긴장감 루프(낮은 A 펄스 +
     트라이앵글 아르페지오 + 아주 옅은 크로노그래프 틱). 판이 시작될 때 켜지고 멈출 때 멈춥니다.
   · 오프닝 앰비언스(openingMusic): 0.5초 틱·톡 + 낮은 숨결 + 반짝임, 5초 루프.
   · 효과음: countdown(카운트) · stopResult(정지·등급별 정확/오차) · heartbeat · exact(0ms 정확) ·
     errorCue(오차 방향) · newBest(신기록) · fever · dailyClear.
   · 가드: 사용자 제스처 전 AudioContext 생성 0(unlock/setMuted(false) 같은 사용자 동작 안에서만
     getContext), 음소거면 getContext 자체가 null을 돌려줘 AudioContext를 만들지 않습니다. */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FiveSecAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEY_MUTED = 'fivesec.muted';
  var ctx = null;
  var masterGain = null;
  var isMuted = false;

  /* v1.4.0 — BGM / 오프닝 앰비언스 루프 상태 */
  var bgmWanted = false, bgmTimer = null, bgmNext = 0, bgmStep = 0;
  var openWanted = false, openTimer = null, openNext = 0, openStep = 0;
  var noiseBuf = null;

  function loadMute() {
    try {
      isMuted = localStorage.getItem(KEY_MUTED) === '1';
    } catch (_) {
      isMuted = false;
    }
  }
  loadMute();

  function getContext() {
    if (isMuted) return null;                       /* 음소거면 AudioContext를 만들지 않습니다 */
    if (typeof window === 'undefined') return null; /* node 테스트 등 브라우저 밖 */
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(isMuted ? 0 : 0.35, ctx.currentTime);
      masterGain.connect(ctx.destination);
    }
    return ctx;
  }

  function resumeLoops() {
    if (!ctx || ctx.state !== 'running' || isMuted) return;
    if (bgmWanted) startBgmTimer();
    if (openWanted) startOpenTimer();
  }

  function unlock() {
    if (isMuted) return;                            /* 음소거 중에는 아무것도 만들지 않습니다 */
    var c = getContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        c.resume().then(resumeLoops).catch(function () {});
      } catch (_) {}
    } else {
      resumeLoops();
    }
  }

  function playTone(freq, duration, type, optGain, rampTo) {
    if (isMuted) return;
    var c = getContext();
    if (!c) return;

    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (rampTo) {
      osc.frequency.exponentialRampToValueAtTime(rampTo, c.currentTime + duration);
    }

    var vol = (optGain !== undefined ? optGain : 0.4);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);

    osc.connect(g);
    g.connect(masterGain);

    osc.start(c.currentTime);
    osc.stop(c.currentTime + duration);
  }

  /* a short filtered noise puff (PERFECT shimmer / FEVER / NEW BEST sparkle) */
  function noise(duration, gain, delay, highpass) {
    if (isMuted) return;
    var c = getContext();
    if (!c || !c.createBuffer) return;
    var len = Math.max(1, Math.floor(c.sampleRate * duration));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter ? c.createBiquadFilter() : null;
    var g = c.createGain();
    var at = c.currentTime + (delay || 0);
    g.gain.setValueAtTime(gain === undefined ? 0.1 : gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    if (f) {
      f.type = highpass ? 'highpass' : 'lowpass';
      f.frequency.setValueAtTime(highpass || 800, at);
      src.connect(f);
      f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(masterGain);
    src.start(at);
    src.stop(at + duration + 0.02);
  }

  /* ---- v1.4.0: 예약 시각(t0)에 맞춰 합성하는 루프용 헬퍼 ---------------- */
  function envTone(freq, t0, dur, type, vol, slideTo) {
    if (!ctx || isMuted) return;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(masterGain);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  function tickNoise(t0, duration, gain, highpass) {
    if (!ctx || isMuted || !ctx.createBuffer) return;
    if (!noiseBuf) {
      var len = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      var seed = 1234567;
      for (var i = 0; i < len; i++) {
        seed = (seed * 16807) % 2147483647;
        d[i] = (seed / 1073741824) - 1;
      }
    }
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain === undefined ? 0.02 : gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    if (f) {
      f.type = 'highpass';
      f.frequency.setValueAtTime(highpass || 3200, t0);
      src.connect(f);
      f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(masterGain);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  /* ---- BGM: 절제된 긴장감 루프 (16칸 × 0.3125초 = 꼭 5.000초) ------------ */
  var BGM_STEP = 0.3125;
  var BGM_STEPS = 16;
  /* [칸, 주파수(Hz), 볼륨, 길이(초)] — A 단조 위아래를 조용히 오가는 아르페지오 */
  var BGM_NOTES = [
    [0, 220.00, 0.085, 0.42], [2, 329.63, 0.055, 0.30], [3, 261.63, 0.05, 0.30],
    [5, 293.66, 0.05, 0.28], [6, 329.63, 0.055, 0.30], [8, 174.61, 0.07, 0.42],
    [10, 220.00, 0.06, 0.32], [11, 261.63, 0.05, 0.28], [13, 246.94, 0.05, 0.28],
    [14, 196.00, 0.055, 0.38]
  ];

  function scheduleBgm() {
    if (!ctx || ctx.state !== 'running' || isMuted || !bgmWanted) { stopBgmTimer(); return; }
    while (bgmNext < ctx.currentTime + 0.4) {
      var st = bgmStep % BGM_STEPS;
      for (var i = 0; i < BGM_NOTES.length; i++) {
        var n = BGM_NOTES[i];
        if (n[0] !== st) continue;
        envTone(n[1], bgmNext, n[3], 'triangle', n[2]);
        envTone(n[1] * 2, bgmNext, n[3] * 0.5, 'sine', n[2] * 0.22);
      }
      if (st % 4 === 0) {
        envTone(110, bgmNext, 0.46, 'sine', 0.15, 82);       /* 낮은 펄스 (1.25초마다) */
        tickNoise(bgmNext, 0.028, 0.012, 3200);              /* 옅은 크로노그래프 틱 */
      }
      bgmNext += BGM_STEP;
      bgmStep++;
    }
  }

  function startBgmTimer() {
    if (bgmTimer || !ctx || ctx.state !== 'running' || isMuted || !bgmWanted) return;
    bgmStep = 0;
    bgmNext = ctx.currentTime + 0.05;
    scheduleBgm();
    bgmTimer = setInterval(scheduleBgm, 120);
  }

  function stopBgmTimer() {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  }

  function bgmStart() {
    bgmWanted = true;
    unlock();
    if (ctx && ctx.state === 'running' && !isMuted) startBgmTimer();
  }

  function bgmStop() {
    bgmWanted = false;
    stopBgmTimer();
  }

  /* ---- 오프닝 앰비언스: 0.5초 틱·톡 + 낮은 숨결 + 반짝임 (10칸 = 5.000초) ---- */
  var OPEN_STEP = 0.5;
  var OPEN_STEPS = 10;

  function scheduleOpen() {
    if (!ctx || ctx.state !== 'running' || isMuted || !openWanted) { stopOpenTimer(); return; }
    while (openNext < ctx.currentTime + 0.4) {
      var st = openStep % OPEN_STEPS;
      if (st % 2 === 0) {
        /* 짝수 칸 = 맑은 '틱', 홀수 칸은 건너뛰고 4칸마다 조금 낮은 '톡' */
        var isTock = (st % 4 === 0);
        envTone(isTock ? 1174.66 : 880.00, openNext, 0.055, 'triangle', isTock ? 0.045 : 0.035);
        tickNoise(openNext, 0.02, 0.009, 4200);
      }
      if (st === 0) {
        envTone(110, openNext, 3.6, 'sine', 0.05);           /* 낮은 숨결 A2 */
        envTone(164.81, openNext, 3.2, 'sine', 0.028);       /* E3 */
        envTone(329.63, openNext + 1.5, 1.2, 'sine', 0.022); /* E4 반짝임 */
      }
      if (st === 5) { envTone(440.00, openNext, 1.0, 'sine', 0.02); }
      openNext += OPEN_STEP;
      openStep++;
    }
  }

  function startOpenTimer() {
    if (openTimer || !ctx || ctx.state !== 'running' || isMuted || !openWanted) return;
    openStep = 0;
    openNext = ctx.currentTime + 0.06;
    scheduleOpen();
    openTimer = setInterval(scheduleOpen, 120);
  }

  function stopOpenTimer() {
    if (openTimer) { clearInterval(openTimer); openTimer = null; }
  }

  function openingMusic(on) {
    openWanted = !!on;
    if (!openWanted) { stopOpenTimer(); return; }
    if (ctx && ctx.state === 'running' && !isMuted) startOpenTimer();
  }

  /* 탭이 숨어 있으면 루프를 멈추고, 돌아오면 이어 갑니다 */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopBgmTimer();
        stopOpenTimer();
      } else if (ctx && ctx.state === 'running' && !isMuted) {
        if (bgmWanted) startBgmTimer();
        if (openWanted) startOpenTimer();
      }
    });
  }

  var Sfx = {
    unlock: unlock,

    isMuted: function () {
      return isMuted;
    },

    setMuted: function (val) {
      isMuted = !!val;
      try {
        localStorage.setItem(KEY_MUTED, isMuted ? '1' : '0');
      } catch (_) {}
      if (isMuted) {
        stopBgmTimer();
        stopOpenTimer();
      } else {
        unlock();                                   /* 사용자 동작(소리 켜기) 안에서만 */
        if (bgmWanted) startBgmTimer();
        if (openWanted) startOpenTimer();
      }
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(isMuted ? 0 : 0.35, ctx.currentTime);
      }
      return isMuted;
    },

    toggleMuted: function () {
      return this.setMuted(!isMuted);
    },

    // 게임 시작 시 카운트업 출발음
    start: function () {
      unlock();
      if (isMuted) return;
      playTone(523.25, 0.12, 'triangle', 0.35); // C5
      setTimeout(function () {
        playTone(659.25, 0.16, 'triangle', 0.4); // E5
      }, 70);
    },

    // 3 · 2 · 1 · START! 카운트다운 비프 (step: 0,1,2,3)
    countdown: function (step, total) {
      unlock();
      if (isMuted) return;
      var steps = [392.00, 440.00, 523.25]; // G4 → A4 → C5
      if (step >= (total || 4) - 1) {
        playTone(783.99, 0.16, 'triangle', 0.42); // G5
        setTimeout(function () {
          playTone(1046.50, 0.26, 'triangle', 0.46); // C6
        }, 70);
      } else {
        playTone(steps[step] || 392.00, 0.1, 'triangle', 0.32);
      }
    },

    // 4.00초 이후 심박 맥동 — 낮고 둔탁한 두 박(lub-dub), 오래 지나면 살짝 여립니다
    heartbeat: function (beat) {
      if (isMuted) return;
      var c = getContext();
      if (!c) return;
      var fade = (beat > 8) ? Math.max(0.45, 1 - (beat - 8) * 0.08) : 1;
      playTone(64, 0.11, 'sine', 0.5 * fade, 48);
      setTimeout(function () {
        playTone(52, 0.12, 'sine', 0.3 * fade, 40);
      }, 120);
    },

    // 1초, 2초 시각 카운트 안내 틱 (2초 후 블라인드 진입 시엔 울리지 않음)
    tick: function (sec) {
      if (isMuted) return;
      var f = sec === 1 ? 440 : 493.88;
      playTone(f, 0.08, 'sine', 0.25);
    },

    // 블라인드 진입 경고음 (2.0초 시점)
    blindNotice: function () {
      if (isMuted) return;
      var c = getContext();
      if (!c) return;
      playTone(392.00, 0.25, 'sine', 0.2, 329.63); // G4 -> E4
    },

    // 정지 버튼을 눌렀을 때 등급별 피드백
    stopResult: function (tier) {
      unlock();
      if (isMuted) return;

      var c = getContext();
      if (!c) return;

      if (tier === 'PERFECT') {
        // 영롱한 C 메이저 아르페지오 (C5 -> E5 -> G5 -> C6) + 반짝임
        playTone(523.25, 0.2, 'sine', 0.4);
        setTimeout(function () { playTone(659.25, 0.22, 'triangle', 0.45); }, 60);
        setTimeout(function () { playTone(783.99, 0.25, 'sine', 0.5); }, 130);
        setTimeout(function () { playTone(1046.50, 0.45, 'triangle', 0.6); }, 200);
        noise(0.4, 0.04, 0.2, 5200);
      } else if (tier === 'GREAT') {
        // 밝은 상승 2음 (G5 -> C6)
        playTone(783.99, 0.18, 'triangle', 0.4);
        setTimeout(function () { playTone(1046.50, 0.32, 'triangle', 0.5); }, 80);
      } else if (tier === 'GOOD') {
        // 안정적인 단음 (E5 -> G5)
        playTone(659.25, 0.25, 'sine', 0.35);
      } else if (tier === 'NORMAL') {
        // 보통의 클릭음 (A4)
        playTone(440.00, 0.2, 'triangle', 0.3);
      } else {
        // MISS: 둔탁한 하강 저음 (C4 -> F3)
        playTone(261.63, 0.35, 'sawtooth', 0.25, 174.61);
      }
    },

    // v1.4.0 — 정확: 0.000초 EXACT(오차 0ms)일 때 등급음 위에 얹는 맑은 두 음
    exact: function () {
      unlock();
      if (isMuted) return;
      if (!getContext()) return;
      playTone(1318.51, 0.18, 'sine', 0.22);                                   // E6
      setTimeout(function () { playTone(1567.98, 0.24, 'sine', 0.18); }, 90);   // G6
      setTimeout(function () { playTone(2093.00, 0.3, 'triangle', 0.1); }, 180); // C7
      noise(0.3, 0.03, 0.06, 6200);
    },

    // v1.4.0 — 오차: MISS일 때 어느 쪽으로 빗나갔는지 알려주는 아주 짧은 방향 두 음
    //   diffMs < 0(빠름): 내려가는 두 음 / diffMs > 0(느림): 올라가는 두 음
    errorCue: function (diffMs) {
      unlock();
      if (isMuted) return;
      if (!getContext()) return;
      var fast = (diffMs || 0) < 0;
      playTone(fast ? 311.13 : 246.94, 0.16, 'sine', 0.2);
      setTimeout(function () {
        playTone(fast ? 233.08 : 329.63, 0.22, 'sine', 0.18);
      }, 110);
    },

    // 일일 챌린지 성공 팡파레
    dailyClear: function () {
      unlock();
      if (isMuted) return;
      var notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach(function (freq, idx) {
        setTimeout(function () {
          playTone(freq, 0.28, 'triangle', 0.45);
        }, idx * 75);
      });
    },

    // FEVER 진입 — 빠르게 올라가는 아르페지오와 반짝임
    fever: function () {
      unlock();
      if (isMuted) return;
      var notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
      notes.forEach(function (freq, idx) {
        setTimeout(function () {
          playTone(freq, idx === notes.length - 1 ? 0.34 : 0.16, 'triangle', 0.42);
        }, idx * 55);
      });
      noise(0.34, 0.05, 0.12, 4200);
    },

    // 신기록 팡파르
    newBest: function () {
      unlock();
      if (isMuted) return;
      var notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach(function (freq, idx) {
        setTimeout(function () {
          playTone(freq, idx === notes.length - 1 ? 0.4 : 0.16, 'triangle', 0.48);
          playTone(freq * 2, 0.12, 'sine', 0.12);
        }, idx * 90);
      });
      noise(0.4, 0.045, 0.27, 5600);
    },

    // v1.4.0 — 절제된 긴장감 루프 BGM (5.000초 한 바퀴)
    bgmStart: bgmStart,
    bgmStop: bgmStop,
    isBgmOn: function () { return !!bgmTimer; },

    // v1.4.0 — 오프닝 앰비언스 루프 (오프닝이 뜬 동안만)
    openingMusic: openingMusic,
    isOpeningMusicOn: function () { return !!openTimer; }
  };

  return Sfx;
});
