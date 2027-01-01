/* MonoMint 로고 오프닝. 이 파일 하나만 있으면 된다 (다른 라이브러리·글꼴·음원 필요 없음)
     <script src="monomint-opening.js"></script>
     MonoMint.play().then(() => 게임시작());
   옵션: MonoMint.play({ sound: false, voice: 'xylophone', skip: false, seconds: 3.4, byline: 'BY  CARPE.DIEM', parent: 요소, onDone: 함수 }) */
(function (root) {
  'use strict';
  const MINT = '#38f2c7', WHITE = '#f1f5f9', FONT = 'Arial,Helvetica,sans-serif', TAU = Math.PI * 2;
  const cl = x => Math.max(0, Math.min(1, x)), ease = x => { x = cl(x); return x * x * (3 - 2 * x); }, part = (u, a, b) => ease((u - a) / (b - a));
  /* u: 0~1 진행. 가로 화면은 아이콘 옆에, 세로 화면은 아이콘 아래에 글자가 나온다 */
  function draw(c, W, H, u, byline = 'BY  CARPE.DIEM') {
    const tall = H > W, VW = tall ? 1080 : 1920, VH = tall ? 1920 : 1080, z = Math.min(W / VW, H / VH), move = part(u, .42, .6), cx = tall ? 0 : -440 * move, cy = tall ? -170 * move : 0;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#060809'); bg.addColorStop(.5, '#0a0d16'); bg.addColorStop(1, '#120f33'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.translate(W / 2, H / 2); c.scale(z, z); c.lineCap = c.lineJoin = 'round';
    const h = c.createRadialGradient(cx, cy, 0, cx, cy, 560); h.addColorStop(0, '#38f2c744'); h.addColorStop(1, '#38f2c700'); c.globalAlpha = part(u, .1, .4); c.fillStyle = h; c.fillRect(cx - 560, cy - 560, 1120, 1120);
    c.save(); c.translate(cx, cy); c.scale(1.05, 1.05); c.translate(-256, -256);
    c.globalAlpha = part(u, 0, .12); c.fillStyle = '#0d1216'; c.strokeStyle = '#1c252b'; c.lineWidth = 4; c.beginPath(); c.roundRect(39, 39, 433, 433, 88); c.fill(); c.stroke(); c.globalAlpha = 1;
    const line = (d, len, k, col, w) => { if (k <= 0) return; c.strokeStyle = col; c.lineWidth = w; c.setLineDash([len, len]); c.lineDashOffset = len * (1 - k); c.stroke(new Path2D(d)); c.setLineDash([]); };
    line('M256 95H371A46 46 0 0 1 417 141V371A46 46 0 0 1 371 417H141A46 46 0 0 1 95 371V141A46 46 0 0 1 141 95H257', 1212, part(u, .05, .32), MINT, 34); line('M162 331V184L256 283L350 184V331', 568, part(u, .16, .4), WHITE, 37);
    const v = cl((u - .38) / .22), pop = v <= 0 ? 0 : v >= 1 ? 1 : 1 - Math.cos(v * 7) * Math.exp(-v * 5), g = part(u, .38, .58); if (pop > 0) { c.fillStyle = MINT; c.beginPath(); c.arc(354, 148, 14 * pop, 0, TAU); c.fill(); }
    if (g > 0 && g < 1) { c.globalAlpha = 1 - g; c.strokeStyle = MINT; c.lineWidth = 5; c.beginPath(); c.arc(354, 148, 14 + g * 70, 0, TAU); c.stroke(); } c.restore();
    const w = part(u, .52, .7); if (w > 0) {
      c.textAlign = 'left'; c.globalAlpha = w; c.font = `700 190px ${FONT}`; const a = c.measureText('Mono').width, b = c.measureText('Mint').width, x = (tall ? -(a + b) / 2 : -130) - (1 - w) * 60, y = tall ? 290 : 45;
      c.fillStyle = WHITE; c.fillText('Mono', x, y); c.fillStyle = MINT; c.fillText('Mint', x + a, y); c.globalAlpha = part(u, .64, .78); c.fillStyle = '#8a979c'; c.font = `700 44px ${FONT}`; c.textAlign = tall ? 'center' : 'left'; c.fillText(byline, tall ? 0 : -124, y + 85);
    }
    c.globalAlpha = 1;
  }
  /* 「빠·라·바·밤」: 채로 두드린 막대 소리를 직접 계산한다 (음원 파일 없음).
     막대 = 기본음 + 높은 배음 둘(금방 사라짐) + 채가 닿는 짧은 소리, 여기에 작은 공연장 울림 */
  const VOICES = { /* 배음 [배율, 세기, 사라지는 시간(초)], 채 소리, 옥타브 */
    xylophone: { bars: [[1, 1, .42], [3, .34, .13], [6.1, .13, .045]], tap: .3, oct: 1 },
    marimba: { bars: [[1, 1, .6], [3.98, .2, .1], [9.6, .05, .03]], tap: .14, oct: .5 },
    bell: { bars: [[1, 1, .95], [2.76, .3, .4], [5.4, .16, .16]], tap: .1, oct: 1 }
  };
  const HITS = [[0, 784, .62, -.35], [.13, 1046.5, .7, -.1], [.26, 1318.5, .78, .15], [.5, 1568, .95, .25], [.505, 1046.5, .6, -.25], [.51, 1318.5, .5, 0], [.5, 523.25, .5, 0], [.62, 2093, .2, .4]]; /* 초, 음, 세기, 좌우 */
  const CUE = .38, LEN = 2.1;
  function render(sr = 48000, voice = 'marimba') {
    const V = VOICES[voice] || VOICES.marimba, n = Math.ceil(sr * LEN), out = [new Float32Array(n), new Float32Array(n)]; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
    for (const [t0, f0, vel, pan] of HITS) {
      const f = f0 * V.oct, s0 = Math.round(t0 * sr), gl = vel * Math.cos((pan + 1) * Math.PI / 4), gr = vel * Math.sin((pan + 1) * Math.PI / 4), low = Math.sqrt(1046 / f); let lp = 0;
      for (let i = 0; s0 + i < n; i++) {
        const t = i / sr; let v = 0; for (const [m, a, d] of V.bars) if (f * m < sr * .45) v += a * Math.exp(-t / (d * low)) * Math.sin(TAU * f * m * t);
        v *= Math.min(1, t / .0012); if (t < .02) { lp += (rnd() - lp) * .45; v += V.tap * lp * Math.exp(-t / .003); } out[0][s0 + i] += v * gl; out[1][s0 + i] += v * gr;
      }
    }
    out.forEach((dry, ch) => { /* 울림 */
      const wet = new Float32Array(n), D = [.0297, .0371, .0411, .0437].map(d => Math.round((d + ch * .0007) * sr));
      for (const d of D) { const b = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { const y = i >= d ? b[i - d] : 0; lp += (y - lp) * .55; b[i] = dry[i] + lp * .8; wet[i] += y * .25; } }
      for (const s of [.005, .0017]) { const d = Math.round(s * sr), x = wet.slice(), y = new Float32Array(n); for (let i = 0; i < n; i++) { y[i] = -.6 * x[i] + (i >= d ? x[i - d] + .6 * y[i - d] : 0); } wet.set(y); }
      for (let i = 0; i < n; i++) dry[i] = (dry[i] + wet[i] * .3) * Math.min(1, (n - i) / (sr * .3));
    });
    let peak = 0; for (const c of out) for (const v of c) peak = Math.max(peak, Math.abs(v)); for (const c of out) for (let i = 0; i < n; i++) c[i] *= .8 / peak; return out;
  }
  /* 브라우저는 사용자가 화면을 한 번 누른 뒤에만 소리를 허락한다. 이미 쓰는 AudioContext와 출력을 넘겨도 된다 */
  function chime(voice, ctx, dest) {
    try {
      const ac = ctx || new (root.AudioContext || root.webkitAudioContext)(); if (ac.state !== 'running') { if (!ctx) ac.close(); return; }
      const [l, r] = render(ac.sampleRate, voice), b = ac.createBuffer(2, l.length, ac.sampleRate), s = ac.createBufferSource(); b.copyToChannel(l, 0); b.copyToChannel(r, 1); s.buffer = b; s.connect(dest || ac.destination); s.onended = () => { s.disconnect(); if (!ctx) ac.close(); }; s.start();
    } catch { }
  }
  function play({ seconds = 3.4, sound = true, voice = 'marimba', skip = true, byline, parent = document.body, onDone } = {}) {
    return new Promise(done => {
      const box = document.createElement('div'), cv = document.createElement('canvas'), c = cv.getContext('2d'), full = parent === document.body; let raf = 0, t0 = 0, rang = false, over = false;
      box.style.cssText = `position:${full ? 'fixed' : 'absolute'};inset:0;z-index:2147483000;background:#060809;overflow:hidden;touch-action:manipulation`; cv.style.cssText = 'display:block;width:100%;height:100%'; box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'MonoMint'); box.append(cv); parent.append(box);
      const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); removeEventListener('keydown', key); box.remove(); onDone?.(); done(); }, key = e => { if (['Enter', 'Escape', ' '].includes(e.key)) end(); };
      if (skip) { box.addEventListener('click', end); addEventListener('keydown', key); }
      const frame = now => {
        t0 ||= now; const t = (now - t0) / 1000, k = Math.min(2, root.devicePixelRatio || 1), W = Math.round(box.clientWidth * k), H = Math.round(box.clientHeight * k); if (t >= seconds) return end(); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        if (W && H) draw(c, W, H, t / seconds, byline); cv.style.opacity = cl(t / .45); box.style.opacity = cl((seconds - t) / .35); if (!rang && t >= seconds * CUE) { rang = true; if (sound) chime(voice); } raf = requestAnimationFrame(frame);
      }; raf = requestAnimationFrame(frame);
    });
  }
  root.MonoMint = { play, draw, chime, render, CUE };
})(window);
