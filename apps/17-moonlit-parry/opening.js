/* MonoMint · NO.17 달빛 슬래시 (v2.1.0) — 첫 진입 무한 루프 오프닝
   Full-screen dreamy opening shown once per session on first entry:
   a full moon over moonlit mountain ridges, silver sword-light crescents
   sweeping across the sky, cherry blossom petals and stardust drifting
   through drifting moon mist — all painted on one <canvas> with no image
   files. 「시작하기」 closes it and starts the run through the game's own
   #startBtn click (so audio unlocks inside that gesture); 「건너뛰기」/Esc
   closes it to the start card; 「다시 안 보기」 remembers the choice in its
   own key (mm.kit.17-moonlit.open = '0'). The game's own save key
   (monomint.moonlitslash.v2) and every rule in game.js are never touched.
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
  var Snd = window.MoonParryAudio || null;

  var OPEN_KEY = 'mm.kit.17-moonlit.open';
  var SESSION_KEY = 'mm.kit.17-moonlit.open.seen';
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(mqReduce && mqReduce.matches);

  var STAR_COUNT = 86;
  var DUST_COUNT = 34;
  var PETAL_COUNT = 16;
  var CLOUD_COUNT = 7;
  var PETAL_COLORS = ['#ffd3de', '#ffbccd', '#ffe6ee', '#ffc4d4'];

  var w = 0, h = 0, dpr = 1, unit = 1;
  var stars = [], dusts = [], petals = [], clouds = [], slashes = [], ridges = [];
  var moon = { x: 0, y: 0, r: 0 };
  var t = 0, last = 0, raf = 0, alive = false;
  var glowSprite = null, cloudSprite = null;
  var slashTimer = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function makeGlow() {
    var c = document.createElement('canvas');
    c.width = c.height = 48;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    rg.addColorStop(0, 'rgba(255, 255, 255, 1)');
    rg.addColorStop(0.3, 'rgba(206, 232, 255, 0.72)');
    rg.addColorStop(0.65, 'rgba(150, 196, 255, 0.22)');
    rg.addColorStop(1, 'rgba(120, 160, 255, 0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 48, 48);
    return c;
  }

  /* a soft silver-blue cloud puff, drawn once and stamped with alpha */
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
      rg.addColorStop(0, 'rgba(214, 232, 255, 0.6)');
      rg.addColorStop(0.55, 'rgba(160, 196, 246, 0.32)');
      rg.addColorStop(1, 'rgba(120, 160, 230, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(p[0], p[1], p[2], 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  function seed() {
    stars.length = 0; dusts.length = 0; petals.length = 0; clouds.length = 0; slashes.length = 0;
    for (var i = 0; i < STAR_COUNT; i++) {
      stars.push({
        fx: Math.random(), fy: Math.random() * 0.74,
        r: rand(0.8, 2.1), ph: rand(0, 6.28), sp: rand(0.5, 2.1),
        warm: Math.random() < 0.22, big: Math.random() < 0.13
      });
    }
    for (var j = 0; j < DUST_COUNT; j++) {
      dusts.push({
        fx: Math.random(), fy: rand(0.3, 0.96),
        r: rand(1.4, 3.8), rise: rand(5, 15), sway: rand(5, 18),
        ph: rand(0, 6.28), tw: rand(0.8, 2.3), alpha: rand(0.3, 0.8)
      });
    }
    for (var k = 0; k < PETAL_COUNT; k++) {
      petals.push({
        fx: Math.random(), fy: Math.random(), x: 0, y: 0,
        fall: rand(16, 40), drift: rand(-12, 18),
        amp: rand(8, 26), freq: rand(0.5, 1.2), ph: rand(0, 6.28),
        size: rand(5, 10), rot: rand(0, 6.28), vr: rand(-1.0, 1.0),
        flip: rand(0.8, 1.9), fph: rand(0, 6.28),
        color: PETAL_COLORS[k % PETAL_COLORS.length], alpha: rand(0.62, 0.9)
      });
    }
    for (var c = 0; c < CLOUD_COUNT; c++) {
      clouds.push({
        fx: Math.random(), fy: rand(0.18, 0.70),
        s: rand(0.7, 1.55), vx: rand(3, 9) * (Math.random() < 0.5 ? -1 : 1),
        alpha: rand(0.16, 0.42), near: c >= CLOUD_COUNT - 2
      });
    }
    for (var d = 0; d < dusts.length; d++) { dusts[d].x = dusts[d].fx * w; dusts[d].y = dusts[d].fy * h; }
    for (var p = 0; p < petals.length; p++) { petals[p].x = petals[p].fx * w; petals[p].y = petals[p].fy * h; }
    for (var cl = 0; cl < clouds.length; cl++) { clouds[cl].x = clouds[cl].fx * w; clouds[cl].y = clouds[cl].fy * h; }
    slashTimer = 0.04;
    spawnSlash(true);
  }

  function ridgeShape(seedv, n) {
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var v = 0.5 + 0.5 * Math.sin(u * Math.PI * 2.3 + seedv) * 0.55
        + 0.28 * Math.sin(u * Math.PI * 5.1 + seedv * 1.7) * 0.5
        + 0.16 * Math.sin(u * Math.PI * 9.3 + seedv * 0.6) * 0.5;
      pts.push(Math.max(0, Math.min(1, v)));
    }
    return pts;
  }

  function buildRidges() {
    ridges = [
      {
        base: h * 0.80, amp: h * 0.075, pts: ridgeShape(0.6, 10),
        top: 'rgba(18, 30, 58, .96)', bottom: 'rgba(8, 13, 28, 1)', rim: 'rgba(160, 204, 255, .24)'
      },
      {
        base: h * 0.885, amp: h * 0.052, pts: ridgeShape(2.4, 8),
        top: 'rgba(10, 17, 36, .98)', bottom: 'rgba(5, 8, 18, 1)', rim: 'rgba(140, 186, 255, .17)'
      }
    ];
  }

  function resize() {
    if (!cv || !ctx) return;
    var rect = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: 0, height: 0 };
    w = Math.max(1, Math.round(rect.width || window.innerWidth || 360));
    h = Math.max(1, Math.round(rect.height || window.innerHeight || 640));
    unit = Math.min(w, h);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    moon.x = w * 0.70;
    moon.y = h * 0.355;
    moon.r = Math.max(26, Math.min(64, unit * 0.12));
    buildRidges();
    seed();
    draw();
  }

  /* ---------- silver sword-light crescents («검광») ---------- */
  function spawnSlash(initial) {
    var sweep = (Math.random() < 0.5 ? -1 : 1) * rand(0.95, 1.45);
    var a0 = rand(-Math.PI * 1.15, Math.PI * 0.85);
    slashes.push({
      cx: w * rand(0.32, 0.80),
      cy: h * rand(0.24, 0.46),
      r: unit * rand(0.20, 0.34),
      a0: a0, sweep: sweep,
      life: initial ? rand(0.35, 0.95) : 1.15, max: 1.15,
      width: unit * rand(0.024, 0.042),
      silver: Math.random() < 0.4
    });
    if (slashes.length > 4) slashes.shift();
  }

  function drawSlash(s) {
    var u = Math.max(0, Math.min(1, s.life / s.max));
    var prog = 1 - u;
    var lead = Math.min(1, prog * 1.5);
    var trail = Math.max(0, prog * 1.5 - 0.6);
    var a0 = s.a0 + s.sweep * trail;
    var a1 = s.a0 + s.sweep * lead;
    if (Math.abs(a1 - a0) < 0.02) return;
    var R = s.r * (0.9 + 0.1 * prog);
    var wmax = s.width * Math.sin(Math.PI * Math.min(1, u * 1.12));
    if (wmax < 0.4) return;
    var N = 22, outer = [], inner = [];
    for (var i = 0; i <= N; i++) {
      var k = i / N;
      var ang = a0 + (a1 - a0) * k;
      var thick = wmax * Math.sin(Math.PI * k);
      outer.push([s.cx + Math.cos(ang) * R, s.cy + Math.sin(ang) * R]);
      inner.push([s.cx + Math.cos(ang) * (R - thick), s.cy + Math.sin(ang) * (R - thick)]);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, u * 1.25);
    ctx.shadowColor = s.silver ? 'rgba(170, 215, 255, .95)' : 'rgba(216, 240, 255, .95)';
    ctx.shadowBlur = 16 * (unit / 390 + 0.4);
    ctx.fillStyle = s.silver ? 'rgba(190, 226, 255, .82)' : 'rgba(232, 244, 255, .86)';
    ctx.beginPath();
    ctx.moveTo(outer[0][0], outer[0][1]);
    for (var o = 1; o <= N; o++) ctx.lineTo(outer[o][0], outer[o][1]);
    for (var n = N; n >= 0; n--) ctx.lineTo(inner[n][0], inner[n][1]);
    ctx.closePath();
    ctx.fill();
    /* bright core line along the leading half */
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, .95)';
    ctx.lineWidth = Math.max(1, wmax * 0.3);
    ctx.beginPath();
    var c0 = Math.floor(N * 0.42);
    for (var c = c0; c <= N; c++) {
      var kk = c / N;
      var ang2 = a0 + (a1 - a0) * kk;
      var rr = R - wmax * Math.sin(Math.PI * kk) * 0.5;
      if (c === c0) ctx.moveTo(s.cx + Math.cos(ang2) * rr, s.cy + Math.sin(ang2) * rr);
      else ctx.lineTo(s.cx + Math.cos(ang2) * rr, s.cy + Math.sin(ang2) * rr);
    }
    ctx.stroke();
    /* sparkle at the leading tip */
    ctx.globalAlpha = Math.min(1, u * 1.6);
    var ts = unit * 0.04;
    ctx.drawImage(glowSprite, s.cx + Math.cos(a1) * R - ts, s.cy + Math.sin(a1) * R - ts, ts * 2, ts * 2);
    ctx.restore();
  }

  /* ---------- pieces ---------- */
  function drawStars() {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var a = reduced ? 0.7 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      var x = s.fx * w, y = s.fy * h;
      ctx.globalAlpha = Math.max(0.05, a * 0.9);
      if (s.big) {
        var rr = s.r * unit * 0.011;
        ctx.drawImage(glowSprite, x - rr * 2, y - rr * 2, rr * 4, rr * 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - rr * 3, y - 0.6, rr * 6, 1.2);
        ctx.fillRect(x - 0.6, y - rr * 3, 1.2, rr * 6);
      } else {
        ctx.fillStyle = s.warm ? '#ffe8c2' : '#dcebff';
        ctx.fillRect(x, y, s.r, s.r);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawMoon() {
    var mx = moon.x, my = moon.y, r = moon.r;
    if (!r) return;
    var pulse = reduced ? 0.82 : 0.78 + 0.22 * Math.sin(t * 0.8);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(mx, my, r * 0.4, mx, my, r * 3.4);
    halo.addColorStop(0, 'rgba(190, 222, 255, ' + (0.32 * pulse).toFixed(3) + ')');
    halo.addColorStop(0.4, 'rgba(130, 180, 255, 0.13)');
    halo.addColorStop(1, 'rgba(90, 140, 240, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(mx, my, r * 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    var g = ctx.createRadialGradient(mx - r * 0.32, my - r * 0.36, r * 0.12, mx, my, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#f1f7ff');
    g.addColorStop(0.82, '#d3e5fc');
    g.addColorStop(1, '#b3cff2');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill();
    /* soft craters so it reads as a full moon, never a flat disc */
    var cr = [[-0.32, -0.18, 0.2], [0.22, 0.12, 0.26], [-0.08, 0.34, 0.14], [0.36, -0.32, 0.12], [-0.44, 0.22, 0.1]];
    ctx.save(); ctx.beginPath(); ctx.arc(mx, my, r * 0.94, 0, Math.PI * 2); ctx.clip();
    for (var i = 0; i < cr.length; i++) {
      var c = cr[i];
      ctx.fillStyle = 'rgba(150, 184, 232, .32)';
      ctx.beginPath(); ctx.arc(mx + c[0] * r, my + c[1] * r, c[2] * r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, .34)';
      ctx.beginPath(); ctx.arc(mx + c[0] * r - c[2] * r * 0.22, my + c[1] * r - c[2] * r * 0.22, c[2] * r * 0.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(230, 242, 255, ' + (0.5 * pulse).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.beginPath(); ctx.arc(mx, my, r * 1.03, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawClouds(nearPass) {
    if (!cloudSprite) return;
    var scale = unit / 420;
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      if (!!c.near !== nearPass) continue;
      var cw = 240 * c.s * scale, ch = 96 * c.s * scale;
      ctx.globalAlpha = c.alpha * (nearPass ? 0.85 : 1);
      ctx.drawImage(cloudSprite, c.x - cw / 2, c.y - ch / 2, cw, ch);
    }
    ctx.globalAlpha = 1;
  }

  function drawRidges() {
    for (var r = 0; r < ridges.length; r++) {
      var rg = ridges[r], pts = rg.pts, n = pts.length - 1;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (var i = 0; i <= n; i++) {
        var x = (i / n) * w;
        var y = rg.base - pts[i] * rg.amp;
        if (i === 0) ctx.lineTo(x, y);
        else {
          var px = ((i - 1) / n) * w, py = rg.base - pts[i - 1] * rg.amp;
          ctx.quadraticCurveTo((px + x) / 2, Math.min(py, y) - rg.amp * 0.12, x, y);
        }
      }
      ctx.lineTo(w, h); ctx.closePath();
      var g = ctx.createLinearGradient(0, rg.base - rg.amp, 0, h);
      g.addColorStop(0, rg.top); g.addColorStop(1, rg.bottom);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rg.rim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var j = 0; j <= n; j++) {
        var xx = (j / n) * w, yy = rg.base - pts[j] * rg.amp;
        if (j === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawMist() {
    var g = ctx.createLinearGradient(0, h * 0.66, 0, h * 0.92);
    g.addColorStop(0, 'rgba(140, 180, 255, 0)');
    g.addColorStop(0.45, 'rgba(150, 190, 255, .11)');
    g.addColorStop(1, 'rgba(120, 160, 240, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.64, w, h * 0.3);
  }

  function drawDusts() {
    if (!glowSprite) return;
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      var tw = reduced ? 0.7 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph));
      var r = d.r * (2.4 + (reduced ? 0 : 0.5 * Math.sin(t * d.tw * 0.7 + d.ph)));
      ctx.globalAlpha = Math.max(0.05, d.alpha * tw * 0.85);
      ctx.drawImage(glowSprite, d.x - r, d.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawPetal(p) {
    var a = reduced ? p.alpha : p.alpha * (0.78 + 0.22 * Math.sin(t * 0.9 + p.ph));
    var x = p.x + (reduced ? 0 : Math.sin(t * p.freq + p.ph) * p.amp);
    var y = p.y;
    var squash = reduced ? 0.85 : (0.45 + 0.45 * Math.cos(t * p.flip + p.fph));
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, a);
    ctx.translate(x, y);
    ctx.rotate(reduced ? p.rot : p.rot + t * p.vr);
    ctx.scale(1, Math.max(0.35, Math.abs(squash)));
    var s = p.size;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.95, -s * 0.62, s * 0.86, s * 0.52, s * 0.14, s);
    ctx.bezierCurveTo(s * 0.06, s * 0.70, -s * 0.06, s * 0.70, -s * 0.14, s);
    ctx.bezierCurveTo(-s * 0.86, s * 0.52, -s * 0.95, -s * 0.62, 0, -s);
    ctx.fill();
    ctx.globalAlpha = Math.max(0.05, a * 0.55);
    ctx.strokeStyle = '#fff2f6';
    ctx.lineWidth = Math.max(0.6, s * 0.12);
    ctx.beginPath(); ctx.moveTo(0, -s * 0.55); ctx.lineTo(0, s * 0.7); ctx.stroke();
    ctx.restore();
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    drawStars();
    drawMoon();
    drawClouds(false);
    drawRidges();
    drawMist();
    drawClouds(true);
    for (var i = 0; i < slashes.length; i++) drawSlash(slashes[i]);
    drawDusts();
    for (var j = 0; j < petals.length; j++) drawPetal(petals[j]);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function step(dt) {
    var pace = unit / 390;
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      d.y -= d.rise * pace * dt;
      d.x += Math.sin(t * 0.5 + d.ph) * d.sway * pace * dt;
      if (d.y < h * 0.2) { d.y = h * 0.98; d.x = rand(0.04, 0.96) * w; }
      if (d.x < -8) d.x = w + 8;
      if (d.x > w + 8) d.x = -8;
    }
    for (var p = 0; p < petals.length; p++) {
      var pt = petals[p];
      pt.y += pt.fall * pace * dt;
      pt.x += (pt.drift + Math.sin(t * pt.freq + pt.ph) * pt.amp * 0.6) * pace * dt;
      if (pt.y > h + 18) { pt.y = -18; pt.x = rand(0, w); }
      if (pt.x > w + 18) pt.x = -18;
      if (pt.x < -18) pt.x = w + 18;
    }
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      cl.x += cl.vx * pace * dt;
      if (cl.x > w + 160) cl.x = -160;
      if (cl.x < -160) cl.x = w + 160;
    }
    for (var s = slashes.length - 1; s >= 0; s--) {
      slashes[s].life -= dt;
      if (slashes[s].life <= 0) slashes.splice(s, 1);
    }
    slashTimer -= dt;
    if (slashTimer <= 0) {
      spawnSlash(false);
      slashTimer = rand(1.5, 2.6);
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

  function openSound() {
    if (!Snd) return;
    if (typeof Snd.unlock === 'function') Snd.unlock();
    if (typeof Snd.bgmStart === 'function') Snd.bgmStart();
  }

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

  document.addEventListener('pointerdown', function () { if (isOpen()) openSound(); }, { passive: true });

  document.addEventListener('keydown', function (e) {
    if (!isOpen()) return;
    openSound();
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
  window.__moonOpening = {
    get visible() { return isOpen(); },
    get reduced() { return reduced; },
    get alive() { return alive; },
    get t() { return t; },
    get stars() { return stars.length; },
    get dust() { return dusts.length; },
    get petals() { return petals.length; },
    get clouds() { return clouds.length; },
    get slashes() { return slashes.length; },
    get ridges() { return ridges.length; },
    get moon() { return moon.r; }
  };
})();
