/* 23 모찌 배달 (Mochi Drop) v0.1.1 — Web Audio 효과음 (외부 파일 없음, 합성 전용)
 * window.MochiAudio: unlock(), setMuted(bool), play(name, opts)
 */
(function (root) {
  'use strict';
  let ctx = null, master = null, muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') { c.resume().catch(function () {}); }
  }

  function setMuted(m) { muted = !!m; }

  function tone(freq, t0, dur, type, vol, slideTo, pan) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.2), t0 + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      o.connect(g); g.connect(p); p.connect(master);
    } else {
      o.connect(g); g.connect(master);
    }
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  let noiseBuf = null;
  function noise(t0, dur, vol, freq, q, type) {
    if (!ctx || muted) return;
    if (!noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let seed = 1234567;
      for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 1073741824) - 1; }
    }
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 2400; f.Q.value = q || 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  const STAR_NOTES = [523.25, 659.25, 783.99, 1046.5]; // 도-미-솔-(도)

  function play(name, opts) {
    opts = opts || {};
    const c = ensure();
    if (!c || muted) return;
    if (c.state === 'suspended') c.resume().catch(function () {});
    const now = c.currentTime + 0.005;
    switch (name) {
      case 'snap': // 실 끊김 — 날카로운 스냅 + 금속 칼날 울림 + 낮은 타격
        noise(now, 0.085, 0.36, 3600, 1.1);
        noise(now + 0.006, 0.05, 0.16, 5600, 2.2, 'highpass');
        tone(880, now, 0.12, 'triangle', 0.22, 240);
        tone(1760, now + 0.01, 0.07, 'sine', 0.1, 900);
        tone(2380, now + 0.012, 0.14, 'sine', 0.07, 1500);
        tone(150, now, 0.1, 'sine', 0.3, 58);
        break;
      case 'star': {
        // 획득할수록 도→미→솔→도로 이어 치며 피치 상승이 확실히 들린다
        const idx = Math.min(3, Math.max(0, opts.index || 0));
        for (let i = 0; i <= idx; i++) {
          const f = STAR_NOTES[i];
          const t = now + i * 0.055;
          tone(f, t, 0.36, 'sine', i === idx ? 0.3 : 0.12);
          if (i === idx) {
            tone(f * 2, t, 0.32, 'triangle', 0.13);
            tone(f * 3, t + 0.02, 0.24, 'sine', 0.05);
            tone(f * 1.5, t + 0.11, 0.22, 'sine', 0.09);
            noise(t, 0.14, 0.05, 7200, 0.8, 'highpass');
          }
        }
        break;
      }
      case 'bumper': // 와플 말랑 튕김
        tone(190, now, 0.22, 'sine', 0.36, 88);
        tone(95, now + 0.02, 0.2, 'triangle', 0.24, 58);
        noise(now, 0.05, 0.12, 500, 0.7, 'lowpass');
        break;
      case 'bubbleGrab':
        tone(320, now, 0.16, 'sine', 0.2, 540);
        tone(640, now + 0.06, 0.14, 'sine', 0.08, 820);
        break;
      case 'bubblePop':
        noise(now, 0.07, 0.3, 1900, 2.2);
        tone(740, now, 0.14, 'sine', 0.3, 180);
        tone(1320, now, 0.05, 'triangle', 0.1, 500);
        break;
      case 'retie': // 찰싹 + 반짝 금속
        noise(now, 0.05, 0.32, 3000, 1.5);
        tone(1318.5, now + 0.015, 0.34, 'triangle', 0.22, 1318.5);
        tone(1975.5, now + 0.03, 0.4, 'sine', 0.12);
        tone(220, now, 0.08, 'sine', 0.26, 130);
        break;
      case 'yum': // 냠냠
        tone(659.25, now, 0.14, 'triangle', 0.26);
        tone(880, now + 0.11, 0.2, 'triangle', 0.26);
        tone(1046.5, now + 0.22, 0.26, 'sine', 0.18);
        break;
      case 'win': { // 클리어 팡파르
        const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        seq.forEach(function (f, i) { tone(f, now + i * 0.085, 0.34, 'triangle', 0.24); tone(f * 2, now + i * 0.085, 0.2, 'sine', 0.07); });
        tone(1568, now + 0.52, 0.6, 'sine', 0.16);
        noise(now + 0.5, 0.32, 0.1, 6200, 0.9, 'highpass');
        break;
      }
      case 'grand': { // 15/15 전관왕 — 한 옥타브 위 종소리 팡파르
        const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
        seq.forEach(function (f, i) {
          tone(f, now + i * 0.075, 0.5, 'triangle', 0.22);
          tone(f * 2, now + i * 0.075, 0.34, 'sine', 0.1);
        });
        tone(1046.5, now + 0.62, 1.1, 'sine', 0.16);
        tone(1318.5, now + 0.62, 1.1, 'sine', 0.1);
        tone(1568, now + 0.62, 1.1, 'sine', 0.1);
        noise(now + 0.55, 0.5, 0.1, 6800, 0.9, 'highpass');
        break;
      }
      case 'lose': // 띠용
        tone(392, now, 0.2, 'triangle', 0.24, 370);
        tone(329.6, now + 0.17, 0.24, 'triangle', 0.24, 300);
        tone(261.6, now + 0.36, 0.42, 'triangle', 0.24, 196);
        break;
      case 'click':
        tone(920, now, 0.05, 'triangle', 0.12, 700);
        break;
      case 'pop-ui':
        tone(600, now, 0.08, 'sine', 0.14, 900);
        break;
      case 'swipe':
        noise(now, 0.07, 0.08, 1500, 0.8);
        break;
    }
  }

  root.MochiAudio = { unlock: unlock, setMuted: setMuted, play: play, isMuted: function () { return muted; } };
})(window);
