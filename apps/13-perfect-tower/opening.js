/* MonoMint · NO.13 퍼펙트 타워 (v1.4.0) — 첫 진입 무한 루프 오프닝
   A full-screen golden-dusk opening shown once per session on first entry:
   a tower silhouette rising out of a cloud bank, rising light dust, twinkling
   stars, a crescent moon and a gold beacon — all painted on one <canvas> with
   no image files. 「시작하기」 closes it and starts the round (through the
   game's own #startBtn click so audio unlocks inside that gesture);
   「건너뛰기」/Esc closes it to the start card; 「다시 안 보기」 remembers the
   choice in its own key (mm.kit.13-tower.open = '0'). The game's own save key
   (monomint.tower.v1) and the game files' rules are never touched.
   prefers-reduced-motion: reduce → one still frame, no loop. */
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

  var OPEN_KEY = 'mm.kit.13-tower.open';
  var SESSION_KEY = 'mm.kit.13-tower.open.seen';
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(mqReduce && mqReduce.matches);

  var STAR_COUNT = 92;
  var DUST_COUNT = 30;
  var CLOUD_COUNT = 8;
  var SLABS = 11;

  var w = 0, h = 0, dpr = 1;
  var stars = [], dusts = [], clouds = [], tower = null;
  var t = 0, last = 0, raf = 0, alive = false;
  var glowSprite = null, cloudSprite = null;
  var lastFocus = null;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function makeGlow() {
    var c = document.createElement('canvas');
    c.width = c.height = 32;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255, 250, 224, 1)');
    rg.addColorStop(0.32, 'rgba(255, 226, 150, .78)');
    rg.addColorStop(0.68, 'rgba(255, 186, 130, .26)');
    rg.addColorStop(1, 'rgba(255, 170, 120, 0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 32, 32);
    return c;
  }

  /* a soft pink-cream cumulus puff, drawn once and stamped with alpha */
  function makeCloud() {
    var c = document.createElement('canvas');
    c.width = 240; c.height = 96;
    var g = c.getContext('2d');
    var puffs = [
      [46, 62, 40], [84, 48, 46], [128, 42, 52], [172, 52, 44], [204, 64, 34], [118, 68, 60]
    ];
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      var rg = g.createRadialGradient(p[0], p[1], 2, p[0], p[1], p[2]);
      rg.addColorStop(0, 'rgba(255, 236, 226, .95)');
      rg.addColorStop(0.58, 'rgba(255, 214, 206, .62)');
      rg.addColorStop(1, 'rgba(255, 196, 196, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(p[0], p[1], p[2], 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  function seed() {
    stars.length = 0; dusts.length = 0; clouds.length = 0;
    for (var i = 0; i < STAR_COUNT; i++) {
      stars.push({
        fx: Math.random(), fy: Math.random() * 0.56,
        r: rand(0.8, 2.2), ph: rand(0, 6.28), sp: rand(0.7, 2.6),
        warm: Math.random() < 0.35
      });
    }
    for (var j = 0; j < DUST_COUNT; j++) {
      dusts.push({
        fx: Math.random(), fy: rand(0.34, 0.72),
        r: rand(1.6, 4.6), rise: rand(5, 15), sway: rand(6, 22),
        ph: rand(0, 6.28), tw: rand(0.8, 2.2), alpha: rand(0.35, 0.85)
      });
    }
    for (var k = 0; k < CLOUD_COUNT; k++) {
      clouds.push({
        fx: Math.random(), fy: rand(0.56, 0.70),
        s: rand(0.7, 1.5), vx: rand(4, 11) * (Math.random() < 0.5 ? -1 : 1),
        alpha: rand(0.42, 0.8)
      });
    }
    /* a centred spire: widths shrink toward the top, nudged a hair so it
       reads like hand-stacked slabs rather than a perfect triangle */
    var baseW = Math.min(Math.max(w * 0.58, 168), 262);
    var slabH = Math.max(11, baseW * 0.088);
    var list = [];
    for (var s = 0; s < SLABS; s++) {
      var wi = baseW * (1 - s * 0.074);
      var off = s === 0 ? 0 : (((s * 37) % 11) - 5) * 0.0045 * baseW;
      list.push({ w: wi, off: off });
    }
    tower = {
      baseW: baseW, slabH: slabH,
      baseY: h * 0.655,
      slabs: list,
      hue: 268
    };
    /* dust positions follow the current size */
    for (var d = 0; d < dusts.length; d++) {
      dusts[d].x = dusts[d].fx * w;
      dusts[d].y = dusts[d].fy * h;
    }
    for (var c = 0; c < clouds.length; c++) {
      clouds[c].x = clouds[c].fx * w;
      clouds[c].y = clouds[c].fy * h;
    }
  }

  function resize() {
    if (!cv || !ctx) return;
    var rect = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: 0, height: 0 };
    var nw = Math.max(1, Math.round(rect.width || window.innerWidth || 360));
    var nh = Math.max(1, Math.round(rect.height || window.innerHeight || 640));
    w = nw; h = nh;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    draw();
  }

  function drawStars() {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var a = reduced ? 0.7 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      var y = s.fy * h;
      ctx.globalAlpha = Math.max(0.05, a * 0.85);
      ctx.fillStyle = s.warm ? '#ffe6b8' : '#fff6ea';
      if (s.r > 1.8) {
        ctx.beginPath();
        ctx.arc(s.fx * w, y, s.r * 0.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(s.fx * w, y, s.r, s.r);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawMoon() {
    var mx = w * 0.87, my = h * 0.07, r = Math.max(9, Math.min(15, w * 0.036));
    ctx.save();
    ctx.globalAlpha = reduced ? 0.14 : 0.12 + 0.05 * Math.sin(t * 0.8);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(mx, my, r * 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = '#fff1cc';
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2, false);
    ctx.arc(mx + r * 0.52, my - r * 0.08, r * 0.9, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    ctx.restore();
  }

  function drawBeams(cx, topY) {
    var swing = reduced ? 0 : Math.sin(t * 0.55) * 0.16;
    var len = Math.min(h * 0.42, 320);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var side = -1; side <= 1; side += 2) {
      var ang = side * (0.5 + swing * side);
      ctx.save();
      ctx.translate(cx, topY);
      ctx.rotate(ang);
      var g = ctx.createLinearGradient(0, 0, 0, -len);
      g.addColorStop(0, 'rgba(255, 226, 150, .26)');
      g.addColorStop(0.5, 'rgba(255, 200, 140, .09)');
      g.addColorStop(1, 'rgba(255, 190, 140, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-len * 0.20, -len);
      ctx.lineTo(len * 0.20, -len);
      ctx.lineTo(4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawTower() {
    if (!tower) return;
    var baseY = tower.baseY;
    var slabH = tower.slabH;
    var cx = w * 0.5;
    /* the spire's top slab center + beacon */
    var topY = baseY - SLABS * slabH;
    drawBeams(cx, topY + slabH * 0.5);

    for (var i = 0; i < SLABS; i++) {
      var s = tower.slabs[i];
      var x = cx - s.w / 2 + s.off;
      var y = baseY - (i + 1) * slabH;
      var g = ctx.createLinearGradient(0, y, 0, y + slabH);
      var lift = i / SLABS;
      g.addColorStop(0, i === 0 ? '#4a2a66' : 'rgb(' + Math.round(54 + lift * 44) + ',' + Math.round(32 + lift * 28) + ',' + Math.round(94 + lift * 30) + ')');
      g.addColorStop(1, i === 0 ? '#2a1648' : 'rgb(' + Math.round(30 + lift * 30) + ',' + Math.round(17 + lift * 18) + ',' + Math.round(60 + lift * 22) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, s.w, slabH - 0.6);
      /* gold rim light on the top edge — warmest near the beacon */
      ctx.fillStyle = 'rgba(255, 214, 150, ' + (0.34 + lift * 0.42) + ')';
      ctx.fillRect(x, y, s.w, Math.max(1.2, slabH * 0.11));
      /* shaded underside */
      ctx.fillStyle = 'rgba(12, 4, 30, .35)';
      ctx.fillRect(x, y + slabH - 2.2, s.w, 1.8);
      /* tiny warm windows on the taller lower slabs */
      if (i > 0 && i < SLABS - 1 && s.w > 70) {
        var n = s.w > 150 ? 3 : 2;
        for (var k = 0; k < n; k++) {
          var wx = x + s.w * (0.28 + 0.44 * (n === 1 ? 0.5 : k / (n - 1)));
          var tw = reduced ? 0.65 : 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.7 + k * 2.1));
          ctx.fillStyle = 'rgba(255, 224, 150, ' + (0.35 + 0.5 * tw) + ')';
          ctx.fillRect(wx - 1.4, y + slabH * 0.38, 2.8, slabH * 0.3);
        }
      }
    }

    /* gold beacon at the summit + a slow halo ring */
    var bx = cx + (tower.slabs[SLABS - 1].off || 0), by = topY + slabH * 0.4;
    var pulse = reduced ? 0.75 : 0.68 + 0.32 * Math.sin(t * 1.6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var br = Math.max(16, tower.baseW * 0.13) * (0.9 + 0.18 * (reduced ? 0 : Math.sin(t * 1.6)));
    ctx.globalAlpha = 0.95;
    ctx.drawImage(glowSprite, bx - br, by - br, br * 2, br * 2);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.85 * pulse;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(bx, by, tower.baseW * 0.26, tower.baseW * 0.095, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#fff6d6';
    ctx.beginPath();
    var dsz = Math.max(4.5, tower.baseW * 0.032);
    ctx.moveTo(bx, by - dsz * 1.4);
    ctx.lineTo(bx + dsz, by);
    ctx.lineTo(bx, by + dsz * 1.4);
    ctx.lineTo(bx - dsz, by);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawClouds() {
    if (!cloudSprite) return;
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      var cw = 240 * c.s, ch = 96 * c.s;
      ctx.globalAlpha = c.alpha;
      ctx.drawImage(cloudSprite, c.x - cw / 2, c.y - ch / 2, cw, ch);
    }
    ctx.globalAlpha = 1;
  }

  function drawDust() {
    if (!glowSprite) return;
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      var tw = reduced ? 0.68 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph));
      var r = d.r * (2.2 + (reduced ? 0 : 0.35 * Math.sin(t * d.tw * 0.7 + d.ph)));
      ctx.globalAlpha = Math.max(0.05, d.alpha * tw * 0.8);
      ctx.drawImage(glowSprite, d.x - r, d.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    drawStars();
    drawMoon();
    drawTower();
    drawClouds();
    drawDust();
  }

  function step(dt) {
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      d.y -= d.rise * dt;
      d.x += Math.sin(t * 0.5 + d.ph) * d.sway * dt;
      if (d.y < h * 0.22) { d.y = h * 0.72; d.x = rand(0.06, 0.94) * w; }
      if (d.x < -8) d.x = w + 8;
      if (d.x > w + 8) d.x = -8;
    }
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      cl.x += cl.vx * dt;
      if (cl.x > w + 130) cl.x = -130;
      if (cl.x < -130) cl.x = w + 130;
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
    t += dt;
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
      var f = document.getElementById('startBtn');
      if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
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
  cloudSprite = makeCloud();
  if (window.ResizeObserver && cv) new ResizeObserver(resize).observe(cv);
  else window.addEventListener('resize', resize);

  if (shouldOpen()) {
    el.hidden = false;
    root.classList.add('op-lock');
    resize();
    if (reduced) draw(); else start();
    try { if (startBtnOp) startBtnOp.focus({ preventScroll: true }); } catch (e) { /* no focus */ }
  } else {
    el.hidden = true;
  }

  /* 읽기 전용 상태 창 (QA·검증용) */
  window.__towerOpening = {
    get visible() { return isOpen(); },
    get reduced() { return reduced; },
    get alive() { return alive; },
    get t() { return t; },
    get stars() { return stars.length; },
    get dust() { return dusts.length; },
    get clouds() { return clouds.length; },
    get slabs() { return tower ? tower.slabs.length : 0; }
  };
})();
