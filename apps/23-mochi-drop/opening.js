/* 23 모찌 배달 (Mochi Drop) v0.3.0 — 몽환 무한 루프 오프닝
 * 원화(assets/opening-bg.webp) 위에 벚꽃잎 12장 · 금빛 먼지 20개를 canvas로 띄우고,
 * 오르골/바람결 루프를 열며, 오프닝 소리 버튼을 HUD 소리 버튼(#sndBtn)과 맞춘다.
 * 게임 본편(game.js · physics.js · levels.js)은 건드리지 않는다. */
(function () {
  'use strict';

  const elMenu = document.getElementById('menu');
  if (!elMenu) return;
  const cv = document.getElementById('openingFx');
  const ctx = cv ? cv.getContext('2d') : null;
  const elSnd = document.getElementById('sndBtn');
  const opSnd = document.getElementById('opSndBtn');
  const mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = !!(mqReduce && mqReduce.matches);

  const PETAL_COUNT = 12;   // 10~14장
  const DUST_COUNT = 20;    // 16~24개
  const PETAL_COLORS = ['#ffd3de', '#ffbccd', '#ffe6ee', '#ffc4d4'];

  let w = 0, h = 0, dpr = 1;
  const petals = [], dusts = [];
  let t = 0, last = 0, raf = 0, alive = false;
  let glow = null;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function seed() {
    petals.length = 0; dusts.length = 0;
    for (let i = 0; i < PETAL_COUNT; i++) {
      petals.push({
        fx: Math.random(), fy: Math.random(), x: 0, y: 0,
        fall: rand(22, 48), drift: rand(6, 22),
        amp: rand(10, 30), freq: rand(0.5, 1.15), ph: rand(0, 6.28),
        size: rand(5.5, 10.5), rot: rand(0, 6.28), vr: rand(-0.7, 0.7),
        flip: rand(0.8, 1.9), fph: rand(0, 6.28),
        color: PETAL_COLORS[i % PETAL_COLORS.length], alpha: rand(0.68, 0.92)
      });
    }
    for (let j = 0; j < DUST_COUNT; j++) {
      dusts.push({
        fx: Math.random(), fy: Math.random(), x: 0, y: 0,
        vx: rand(2, 10), vy: rand(-13, -3),
        r: rand(1.1, 2.8), ph: rand(0, 6.28), tw: rand(0.9, 2.4),
        alpha: rand(0.35, 0.85)
      });
    }
    for (let i = 0; i < petals.length; i++) { petals[i].x = petals[i].fx * w; petals[i].y = petals[i].fy * h; }
    for (let j = 0; j < dusts.length; j++) { dusts[j].x = dusts[j].fx * w; dusts[j].y = dusts[j].fy * h; }
  }

  function resize() {
    if (!cv || !ctx) return;
    const ow = w, oh = h;
    const rect = cv.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (ow > 0 && oh > 0) {
      const sx = w / ow, sy = h / oh;
      for (let i = 0; i < petals.length; i++) { petals[i].x *= sx; petals[i].y *= sy; }
      for (let j = 0; j < dusts.length; j++) { dusts[j].x *= sx; dusts[j].y *= sy; }
    }
    if (reduced) draw();
  }

  function makeGlow() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255,248,220,1)');
    rg.addColorStop(0.35, 'rgba(255,232,160,.75)');
    rg.addColorStop(1, 'rgba(255,220,130,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 32, 32);
    return c;
  }

  function drawPetal(p) {
    const c = ctx;
    const a = reduced ? p.alpha : p.alpha * (0.78 + 0.22 * Math.sin(t * 0.9 + p.ph));
    const x = p.x + (reduced ? 0 : Math.sin(t * p.freq + p.ph) * p.amp);
    const y = p.y;
    const squash = reduced ? 0.85 : (0.45 + 0.45 * Math.cos(t * p.flip + p.fph));
    c.save();
    c.globalAlpha = Math.max(0.05, a);
    c.translate(x, y);
    c.rotate((reduced ? p.rot : p.rot + t * p.vr));
    c.scale(1, Math.max(0.35, Math.abs(squash)));
    const s = p.size;
    c.fillStyle = p.color;
    c.beginPath();
    c.moveTo(0, -s);
    c.bezierCurveTo(s * 0.95, -s * 0.62, s * 0.86, s * 0.52, s * 0.14, s);
    c.bezierCurveTo(s * 0.06, s * 0.70, -s * 0.06, s * 0.70, -s * 0.14, s);
    c.bezierCurveTo(-s * 0.86, s * 0.52, -s * 0.95, -s * 0.62, 0, -s);
    c.fill();
    c.globalAlpha = Math.max(0.05, a * 0.5);
    c.strokeStyle = '#fff2f6';
    c.lineWidth = Math.max(0.6, s * 0.12);
    c.beginPath(); c.moveTo(0, -s * 0.55); c.lineTo(0, s * 0.7); c.stroke();
    c.restore();
  }

  function drawDust(d) {
    const c = ctx;
    const tw = reduced ? 0.7 : (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph)));
    const rr = d.r * (2.6 + (reduced ? 0 : 0.6 * Math.sin(t * d.tw * 0.7 + d.ph)));
    c.globalAlpha = Math.max(0.05, d.alpha * tw);
    c.drawImage(glow, d.x - rr, d.y - rr, rr * 2, rr * 2);
    c.globalAlpha = 1;
  }

  function step(dt) {
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      p.y += p.fall * dt;
      p.x += (p.drift + Math.sin(t * p.freq + p.ph) * p.amp * 0.6) * dt;
      if (p.y > h + 18) { p.y = -18; p.x = rand(0, w); }
      if (p.x > w + 18) p.x = -18;
    }
    for (let j = 0; j < dusts.length; j++) {
      const d = dusts[j];
      d.y += d.vy * dt;
      d.x += (d.vx + Math.sin(t * 0.4 + d.ph) * 4) * dt;
      if (d.y < -10) { d.y = h + 10; d.x = rand(0, w); }
      if (d.x > w + 10) d.x = -10;
    }
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    for (let j = 0; j < dusts.length; j++) drawDust(dusts[j]);
    for (let i = 0; i < petals.length; i++) drawPetal(petals[i]);
  }

  function frame(ts) {
    if (!alive) return;
    if (elMenu.hidden) { halt(); return; }
    raf = requestAnimationFrame(frame);
    if (!last) last = ts;
    let dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.05) dt = 0.05;
    t += dt;
    step(dt);
    draw();
  }

  function start() {
    if (alive || reduced || elMenu.hidden) return;
    alive = true;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function halt() {
    alive = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  // ───── 소리: 오프닝 버튼 ↔ HUD 소리 버튼(#sndBtn) 동기화 ─────
  function soundOn() { return elSnd ? elSnd.getAttribute('aria-pressed') !== 'false' : true; }
  function syncSound() {
    const on = soundOn();
    if (opSnd) {
      opSnd.setAttribute('aria-pressed', on ? 'true' : 'false');
      opSnd.classList.toggle('off', !on);
    }
    if (window.MochiAudio && window.MochiAudio.openingMusic) {
      window.MochiAudio.openingMusic(on && !elMenu.hidden);
    }
  }
  if (opSnd) opSnd.addEventListener('click', function () {
    if (window.MochiAudio) window.MochiAudio.unlock();
    if (elSnd) elSnd.click();     // 저장·음소거·HUD 아이콘은 기존 소리 버튼 한 곳에서 처리
  });
  function unlock() { if (window.MochiAudio) window.MochiAudio.unlock(); }
  document.addEventListener('pointerdown', function () { if (!elMenu.hidden) unlock(); }, { passive: true });
  document.addEventListener('keydown', function () { if (!elMenu.hidden) unlock(); });

  if (window.MutationObserver) {
    new MutationObserver(function () {
      if (elMenu.hidden) { halt(); syncSound(); }
    }).observe(elMenu, { attributes: true, attributeFilter: ['hidden'] });
    if (elSnd) {
      new MutationObserver(function () { syncSound(); })
        .observe(elSnd, { attributes: true, attributeFilter: ['aria-pressed', 'class'] });
    }
  }

  function onReduceChange() {
    reduced = !!(mqReduce && mqReduce.matches);
    if (reduced) { halt(); draw(); }
    else if (!elMenu.hidden) start();
  }
  if (mqReduce) {
    if (mqReduce.addEventListener) mqReduce.addEventListener('change', onReduceChange);
    else if (mqReduce.addListener) mqReduce.addListener(onReduceChange);
  }

  // ───── 시작 ─────
  glow = makeGlow();
  seed();
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  else window.addEventListener('resize', resize);
  syncSound();
  if (reduced) draw(); else start();
  // game.js boot가 저장된 소리 상태를 #sndBtn에 반영한 뒤 한 번 더 맞춘다
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(syncSound, 0); });
  else setTimeout(syncSound, 0);

  /* 읽기 전용 상태 창 (QA·검증용) */
  window.__mochiOpening = {
    get petals() { return petals.length; },
    get dust() { return dusts.length; },
    get reduced() { return reduced; },
    get alive() { return alive; },
    get t() { return t; }
  };
})();
