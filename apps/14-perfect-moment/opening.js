/* MonoMint · NO.14 딱 맞는 순간 (v1.3.0) — 첫 진입 무한 루프 오프닝
   A full-screen glass-dial opening shown once per session on first entry:
   a golden timing dot circles a glass dial (bezel, 60 ticks, gloss) while a
   mint target arc breathes; each time the dot passes the mint centre a mint
   wave rings out through the dial and the arc flashes — all painted on one
   <canvas> with no image files. 「시작하기」 closes it and starts the round
   through the game's own #startBtn click (so audio unlocks inside that
   gesture); 「건너뛰기」/Esc closes it to the start card; 「다시 안 보기」
   remembers the choice in its own key (mm.kit.14-moment.open = '0').
   The game's own save key (monomint.moment.v1) and the game files' rules
   are never touched. prefers-reduced-motion: reduce → one still frame. */
(function () {
  'use strict';

  var el = document.getElementById('opening');
  if (!el) return;
  var cv = document.getElementById('opFx');
  var ctx = cv && cv.getContext ? cv.getContext('2d') : null;
  var startBtnOp = document.getElementById('opStart');
  var skipBtn = document.getElementById('opSkip');
  var neverBox = document.getElementById('opNever');
  var gameStart = document.getElementById('startBtn');
  var root = document.documentElement;

  var OPEN_KEY = 'mm.kit.14-moment.open';
  var SESSION_KEY = 'mm.kit.14-moment.open.seen';
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(mqReduce && mqReduce.matches);

  var STAR_COUNT = 64;
  var DUST_COUNT = 26;
  var TICK_COUNT = 60;
  var ZONE_DEG = 42;        /* centre of the mint target arc, 0 = top, clockwise */
  var ZONE_HALF = 24;       /* half width of the green arc in degrees */
  var PERF_HALF = 8;
  var SPEED = 132;          /* degrees per second → one lap ≈ 2.7 s */
  var DEG = Math.PI / 180;

  var w = 0, h = 0, dpr = 1;
  var cx = 0, cy = 0, R = 0;
  var stars = [], dusts = [], ripples = [], sparks = [];
  var t = 0, last = 0, raf = 0, alive = false;
  var prevOff = -999;
  var glowSprite = null;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function angDiff(a, b) { var d = ((a - b) % 360 + 540) % 360 - 180; return d === -180 ? 180 : d; }
  function pt(a, r) {
    var rad = a * DEG;
    return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
  }

  function makeGlow() {
    var c = document.createElement('canvas');
    c.width = c.height = 32;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255, 248, 220, 1)');
    rg.addColorStop(0.35, 'rgba(255, 226, 140, .75)');
    rg.addColorStop(1, 'rgba(255, 210, 110, 0)');
    g.fillStyle = rg; g.fillRect(0, 0, 32, 32);
    return c;
  }

  function seed() {
    stars.length = 0; dusts.length = 0;
    for (var i = 0; i < STAR_COUNT; i++) {
      stars.push({
        fx: Math.random(), fy: Math.random() * 0.72,
        r: rand(0.7, 1.9), ph: rand(0, 6.28), sp: rand(0.7, 2.4),
        mint: Math.random() < 0.35
      });
    }
    for (var j = 0; j < DUST_COUNT; j++) {
      dusts.push({
        fx: Math.random(), fy: Math.random(),
        r: rand(1.2, 3.4), rise: rand(4, 14), sway: rand(5, 18),
        ph: rand(0, 6.28), tw: rand(0.8, 2.2), alpha: rand(0.3, 0.8),
        gold: Math.random() < 0.6
      });
    }
    for (var d = 0; d < dusts.length; d++) {
      dusts[d].x = dusts[d].fx * w;
      dusts[d].y = dusts[d].fy * h;
    }
  }

  function layout() {
    cx = w * 0.5;
    cy = h * 0.47;
    R = Math.max(70, Math.min(w * 0.33, h * 0.175, 148));
  }

  function resize() {
    if (!cv || !ctx) return;
    var rect = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: 0, height: 0 };
    w = Math.max(1, Math.round(rect.width || window.innerWidth || 360));
    h = Math.max(1, Math.round(rect.height || window.innerHeight || 640));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
    seed();
    ripples.length = 0; sparks.length = 0;
    draw();
  }

  function arcStroke(r, a0, a1, color, width, cap) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, (a0 - 90) * DEG, (a1 - 90) * DEG, false);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = cap || 'butt';
    ctx.stroke();
  }

  function drawBackdrop() {
    /* twinkling stars */
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var a = reduced ? 0.6 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      ctx.globalAlpha = Math.max(0.05, a * 0.75);
      ctx.fillStyle = s.mint ? '#8ff7cb' : '#e9eeff';
      ctx.beginPath();
      ctx.arc(s.fx * w, s.fy * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function zoneGlowAmount(angle) {
    var off = Math.abs(angDiff(angle, ZONE_DEG));
    if (off <= ZONE_HALF) return 1;
    if (off <= ZONE_HALF + 30) return 1 - (off - ZONE_HALF) / 30;
    return 0;
  }

  function drawDial(angle) {
    var breathe = reduced ? 0 : Math.sin(t * 1.55);
    var scale = 1 + 0.012 * breathe;
    var r = R * scale;
    var glow = zoneGlowAmount(angle);
    var breath = 0.5 + 0.5 * breathe;

    /* soft mint halo behind the whole dial */
    if (ctx.createRadialGradient) {
      var halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.1);
      halo.addColorStop(0, 'rgba(124, 245, 176, ' + (0.10 + 0.05 * breath + 0.05 * glow) + ')');
      halo.addColorStop(0.5, 'rgba(80, 130, 200, .05)');
      halo.addColorStop(1, 'rgba(80, 130, 200, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    /* glass face */
    if (ctx.createRadialGradient) {
      var face = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.05, cx, cy, r * 0.95);
      face.addColorStop(0, 'rgba(140, 160, 235, .16)');
      face.addColorStop(0.55, 'rgba(70, 84, 150, .07)');
      face.addColorStop(1, 'rgba(8, 11, 22, .46)');
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.885, 0, Math.PI * 2);
      ctx.fill();
    }

    /* dial ticks: 60 around the bezel, every 15° a longer one */
    for (var i = 0; i < TICK_COUNT; i++) {
      var a = i * (360 / TICK_COUNT);
      var major = i % 15 === 0;
      var p0 = pt(a, r * (major ? 1.135 : 1.155));
      var p1 = pt(a, r * 1.215);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = major ? 'rgba(214, 224, 255, ' + (0.55 + 0.2 * glow) + ')'
                              : 'rgba(174, 186, 230, ' + (0.28 + 0.18 * glow) + ')';
      ctx.lineWidth = Math.max(1.1, r * (major ? 0.026 : 0.015));
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    /* the glass track (groove) with a top gloss and a dark foot */
    var tw = r * 0.172;
    arcStroke(r, 0, 360, '#1e2438', tw);
    if (ctx.createLinearGradient) {
      var tg = ctx.createLinearGradient(0, cy - r - tw / 2, 0, cy + r + tw / 2);
      tg.addColorStop(0, 'rgba(88, 102, 152, .92)');
      tg.addColorStop(0.5, 'rgba(38, 46, 74, .96)');
      tg.addColorStop(1, 'rgba(15, 18, 34, .98)');
      arcStroke(r, 0, 360, tg, tw);
      var sh = ctx.createLinearGradient(0, cy - r - tw / 2, 0, cy + r + tw / 2);
      sh.addColorStop(0, 'rgba(255, 255, 255, .24)');
      sh.addColorStop(0.42, 'rgba(255, 255, 255, .02)');
      sh.addColorStop(0.6, 'rgba(0, 0, 0, .06)');
      sh.addColorStop(1, 'rgba(0, 0, 0, .34)');
      arcStroke(r, 0, 360, sh, tw);
    }

    /* outer rim highlight, inner shadow line and the top specular arc */
    arcStroke(r * 1.09, 0, 360, 'rgba(214, 224, 255, .34)', Math.max(1.4, r * 0.02));
    arcStroke(r * 1.09, 180, 360, 'rgba(10, 14, 28, .5)', Math.max(1.4, r * 0.02));
    arcStroke(r * 0.912, 0, 360, 'rgba(4, 6, 14, .6)', Math.max(1.2, r * 0.016));
    arcStroke(r, 198, 296, 'rgba(255, 255, 255, .13)', tw * 0.24, 'round');
    arcStroke(r * 0.765, 0, 360, 'rgba(190, 205, 255, .08)', Math.max(1, r * 0.012));

    /* mint target arc with a breathing glow, and its white centre */
    ctx.save();
    if (ctx.shadowColor !== undefined) {
      ctx.shadowColor = 'rgba(124, 245, 176, .9)';
      ctx.shadowBlur = r * (0.10 + 0.16 * glow + 0.04 * breath);
    }
    var zg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    zg.addColorStop(0, '#c8ffe6');
    zg.addColorStop(0.5, '#7cf5b0');
    zg.addColorStop(1, '#35cc8e');
    arcStroke(r, ZONE_DEG - ZONE_HALF, ZONE_DEG + ZONE_HALF, zg, tw);
    ctx.restore();
    arcStroke(r, ZONE_DEG - PERF_HALF, ZONE_DEG + PERF_HALF, 'rgba(255,255,255,.95)', tw * 0.44, 'round');
    if (glow > 0.02) {
      arcStroke(r, ZONE_DEG - ZONE_HALF, ZONE_DEG + ZONE_HALF, 'rgba(220,255,240,' + (0.32 * glow) + ')', tw * 1.16);
    }
  }

  function drawDot(angle) {
    var p = pt(angle, R);
    /* golden trail behind the dot (trailing = counter-clockwise) */
    var seg = 5, span = 6;
    for (var i = 0; i < seg; i++) {
      var a1 = angle - i * span;
      var a0 = a1 - span;
      arcStroke(R, a0, a1, 'rgba(255, 216, 77, ' + (0.26 * (1 - i / seg)) + ')', R * 0.085 * (1 - i / seg * 0.35));
    }
    var dr = R * 0.122;
    ctx.save();
    if (ctx.shadowColor !== undefined) {
      ctx.shadowColor = 'rgba(255, 216, 77, .95)';
      ctx.shadowBlur = R * 0.24;
    }
    var dg = ctx.createRadialGradient(p.x - dr * 0.35, p.y - dr * 0.4, dr * 0.1, p.x, p.y, dr);
    dg.addColorStop(0, '#fffce6');
    dg.addColorStop(0.36, '#ffe875');
    dg.addColorStop(0.76, '#ffc933');
    dg.addColorStop(1, '#e79a0c');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(p.x, p.y, dr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(p.x, p.y, dr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(16, 19, 31, .85)';
    ctx.lineWidth = Math.max(1.6, R * 0.022);
    ctx.stroke();
  }

  function drawEffects(dt) {
    /* expanding mint waves and zone ripples */
    for (var i = ripples.length - 1; i >= 0; i--) {
      var rp = ripples[i];
      if (rp.life < 0) continue;
      rp.life += dt;
      var k = Math.min(1, rp.life / rp.max);
      if (k >= 1) { ripples.splice(i, 1); continue; }
      var e = 1 - (1 - k) * (1 - k);
      var rad = rp.r0 + (rp.r1 - rp.r0) * e;
      ctx.beginPath();
      if (rp.zone) {
        var p = pt(ZONE_DEG, R);
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      } else {
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      }
      ctx.strokeStyle = 'rgba(124, 245, 176, ' + (rp.alpha * (1 - k)).toFixed(3) + ')';
      ctx.lineWidth = rp.w * (1 - k * 0.6);
      ctx.stroke();
    }
    /* gold + mint sparks flying from the hit point */
    for (var j = sparks.length - 1; j >= 0; j--) {
      var sp = sparks[j];
      sp.life += dt;
      if (sp.life >= sp.max) { sparks.splice(j, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      sp.vx *= (1 - 2.4 * dt); sp.vy *= (1 - 2.4 * dt);
      var kk = sp.life / sp.max;
      ctx.globalAlpha = Math.max(0.05, 1 - kk);
      ctx.fillStyle = sp.col;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (1 - kk * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawDust() {
    if (!glowSprite) return;
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      var tw = reduced ? 0.65 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph));
      var rr = d.r * (2.4 + (reduced ? 0 : 0.4 * Math.sin(t * d.tw * 0.7 + d.ph)));
      ctx.globalAlpha = Math.max(0.05, d.alpha * tw * 0.7);
      if (d.gold) ctx.drawImage(glowSprite, d.x - rr, d.y - rr, rr * 2, rr * 2);
      else {
        ctx.fillStyle = '#9ff8d2';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function dotAngle() {
    if (reduced) return ZONE_DEG;
    return (t * SPEED) % 360;
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    drawBackdrop();
    var a = dotAngle();
    drawDial(a);
    drawEffects(0);
    drawDot(a);
    drawDust();
  }

  function emitHit() {
    /* a mint wave through the whole dial + a ripple around the zone + sparks */
    ripples.push({ zone: false, r0: R * 0.9, r1: R * 1.55, life: 0, max: 0.95, w: Math.max(2, R * 0.022), alpha: 0.55 });
    ripples.push({ zone: true, r0: R * 0.06, r1: R * 0.62, life: -0.06, max: 0.62, w: Math.max(2, R * 0.026), alpha: 0.8 });
    ripples.push({ zone: true, r0: R * 0.06, r1: R * 0.44, life: -0.2, max: 0.55, w: Math.max(1.5, R * 0.02), alpha: 0.5 });
    var zp = pt(ZONE_DEG, R);
    for (var i = 0; i < 12; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = (30 + Math.random() * 90) * (R / 130);
      sparks.push({
        x: zp.x, y: zp.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        r: 1.4 + Math.random() * 2.2, life: 0, max: 0.4 + Math.random() * 0.3,
        col: i % 3 === 0 ? '#FFD84D' : '#9ff8d2'
      });
    }
  }

  function step(dt) {
    t += dt;
    var a = dotAngle();
    var off = angDiff(a, ZONE_DEG);
    /* the dot passes the centre of the mint arc → one bright wave */
    if (prevOff < 0 && off >= 0 && prevOff > -90) emitHit();
    prevOff = off;
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      d.y -= d.rise * dt;
      d.x += Math.sin(t * 0.5 + d.ph) * d.sway * dt;
      if (d.y < -10) { d.y = h + 10; d.x = rand(0, w); }
      if (d.x < -10) d.x = w + 10;
      if (d.x > w + 10) d.x = -10;
    }
    /* ripples advance inside drawEffects; step their life here */
    for (var j = ripples.length - 1; j >= 0; j--) {
      var rp = ripples[j];
      if (rp.life < 0) { rp.life += dt; continue; }
      rp.life += dt;
      if (rp.life >= rp.max) ripples.splice(j, 1);
    }
    for (var k = sparks.length - 1; k >= 0; k--) {
      var s = sparks[k];
      s.life += dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= (1 - 2.4 * dt); s.vy *= (1 - 2.4 * dt);
      if (s.life >= s.max) sparks.splice(k, 1);
    }
  }

  function frame(ts) {
    if (!alive) return;
    if (el.hidden) { halt(); return; }
    raf = requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.05) dt = 0.05;
    step(dt);
    draw();
  }

  function start() {
    if (alive || reduced || !ctx || el.hidden) return;
    alive = true;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function halt() {
    alive = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function isOpen() { return !el.hidden; }

  function close(viaStart) {
    if (!isOpen()) return;
    if (neverBox && neverBox.checked) {
      try { localStorage.setItem(OPEN_KEY, '0'); } catch (e) { /* private mode */ }
    }
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) { /* private mode */ }
    el.hidden = true;
    root.classList.remove('op-lock');
    halt();
    if (viaStart) {
      if (gameStart) gameStart.click();
    } else {
      if (gameStart && gameStart.focus) { try { gameStart.focus({ preventScroll: true }); } catch (e) { gameStart.focus(); } }
    }
  }

  /* ---------- first-entry check ---------- */
  function shouldOpen() {
    try {
      if (localStorage.getItem(OPEN_KEY) === '0') return false;
      if (sessionStorage.getItem(SESSION_KEY) === '1') return false;
    } catch (e) { /* storage blocked: show it this once */ }
    return true;
  }

  if (startBtnOp) startBtnOp.addEventListener('click', function () { close(true); });
  if (skipBtn) skipBtn.addEventListener('click', function () { close(false); });

  document.addEventListener('keydown', function (e) {
    if (!isOpen()) return;
    /* the first focus is placed by script; keep the ring for keyboard use */
    if (el.classList) el.classList.remove('op-no-ring');
    if (e.key === 'Escape') { e.preventDefault(); close(false); return; }
    if (e.key === 'Tab') {
      var stops = [];
      if (startBtnOp) stops.push(startBtnOp);
      if (skipBtn) stops.push(skipBtn);
      if (neverBox) stops.push(neverBox);
      if (!stops.length) return;
      var idx = stops.indexOf(document.activeElement);
      e.preventDefault();
      if (e.shiftKey) idx = idx <= 0 ? stops.length - 1 : idx - 1;
      else idx = idx < 0 || idx >= stops.length - 1 ? 0 : idx + 1;
      try { stops[idx].focus({ preventScroll: true }); } catch (err) { stops[idx].focus(); }
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { halt(); }
    else if (isOpen() && !reduced) { start(); }
  });

  function onReduceChange() {
    reduced = !!(mqReduce && mqReduce.matches);
    if (reduced) { halt(); draw(); }
    else if (isOpen()) start();
  }
  if (mqReduce) {
    if (mqReduce.addEventListener) mqReduce.addEventListener('change', onReduceChange);
    else if (mqReduce.addListener) mqReduce.addListener(onReduceChange);
  }

  /* ---------- boot ---------- */
  glowSprite = makeGlow();
  if (window.ResizeObserver && cv) new ResizeObserver(resize).observe(cv);
  else window.addEventListener('resize', resize);

  if (shouldOpen()) {
    el.hidden = false;
    root.classList.add('op-lock');
    resize();
    if (reduced) draw(); else start();
    if (el.classList) el.classList.add('op-no-ring');
    try { if (startBtnOp) startBtnOp.focus({ preventScroll: true }); } catch (e) { /* no focus */ }
  } else {
    el.hidden = true;
  }

  /* 읽기 전용 상태 창 (QA·검증용) */
  window.__momentOpening = {
    get visible() { return isOpen(); },
    get reduced() { return reduced; },
    get alive() { return alive; },
    get t() { return t; },
    get stars() { return stars.length; },
    get dust() { return dusts.length; },
    get ticks() { return TICK_COUNT; },
    get r() { return Math.round(R); },
    get zoneDeg() { return ZONE_DEG; },
    get waves() { return ripples.length + sparks.length; }
  };
})();
