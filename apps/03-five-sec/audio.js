/* MonoMint · NO.03 5초 감각 챌린지 — Audio Engine (v1.3.0)
   Web Audio API runtime synthesis only. No external WAV/MP3 files, 0 dependencies.
   Strictly adheres to LEGAL.md & DESIGN.md.

   v1.3.0 adds the tension layer: 3·2·1·START countdown beeps, a soft double
   heartbeat from 4.00s (fades after a while), a FEVER rise, the NEW BEST
   fanfare and a shimmer on PERFECT. Everything is short and quiet so repeated
   beats never pile up into noise. Mute stays in localStorage (fivesec.muted). */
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

  function loadMute() {
    try {
      isMuted = localStorage.getItem(KEY_MUTED) === '1';
    } catch (_) {
      isMuted = false;
    }
  }
  loadMute();

  function getContext() {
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

  function unlock() {
    var c = getContext();
    if (c && c.state === 'suspended') {
      c.resume();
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
    }
  };

  return Sfx;
});
