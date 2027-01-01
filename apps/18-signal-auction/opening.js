/* MonoMint · NO.18 시그널 경매전 (v1.1.1) — 첫 진입 무한 루프 오프닝
   Full-screen opening shown once per session on first entry: a neon mint/gold
   auction radar sweeps out signal pulses, four glass signal cards orbit the
   dial, a live ticker scrolls the card market and stardust breathes over a
   midnight auction hall — all painted on one <canvas>, no image files.
   「시작하기」 closes it and starts the game through the game's own #startBtn
   click (so audio unlocks inside that gesture); 「건너뛰기」/Esc closes it to
   the start screen; 「다시 안 보기」 remembers the choice in its own key
   (mm.kit.18-signal-auction.open = '0'). The game's own save key
   (monomint.signal.v1) and every rule in engine.js are never touched.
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
  var Snd = window.SignalAudio || null;

  var OPEN_KEY = 'mm.kit.18-signal-auction.open';
  var SESSION_KEY = 'mm.kit.18-signal-auction.open.seen';
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(mqReduce && mqReduce.matches);

  var DUST_COUNT = 30;
  var BLIP_COUNT = 7;
  var CARD_COUNT = 4;
  var CARD_COLORS = ['#3FD9B5', '#FF7A6B', '#B79CFF', '#FFC24B'];
  var CARD_RGB = ['63,217,181', '255,122,107', '183,156,255', '255,194,75'];
  var CARD_NUMS = ['7', '3', '9', '8'];
  var CARD_BONUS = [true, false, true, false];
  /* the four cards sit around the lower half of the dial so they never cross the title */
  var CARD_ANG = [0.10, 0.42, 0.62, 0.90];
  var MINT = '63,217,181';
  var GOLD = '255,194,75';
  var TICKER = 'MINT 07 \u25B2 +5   \u00B7   CORAL 03 \u25BC   \u00B7   LAV 09 \u25B2 +5   \u00B7   AMBER 08 \u25B2   \u00B7   ' +
    'MINT 08 \u25BC   \u00B7   AMBER 03 \u25B2   \u00B7   CORAL 06 \u25BC +5   \u00B7   LAV 02 \u25B2   \u00B7   ';

  var w = 0, h = 0, dpr = 1, unit = 1;
  var radar = { x: 0, y: 0, r: 0 };
  var tickerY = 0, tickerSize = 12, tickerW = 0;
  var blips = [], waves = [], cards = [], dusts = [];
  var waveTimer = 0, waveCount = 0, waveSpawn = 0;
  var t = 0, last = 0, raf = 0, alive = false;
  var glowSprite = null;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function makeGlow() {
    var c = document.createElement('canvas');
    c.width = c.height = 48;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.32, 'rgba(190,255,238,.72)');
    rg.addColorStop(0.68, 'rgba(120,230,200,.2)');
    rg.addColorStop(1, 'rgba(90,200,170,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 48, 48);
    return c;
  }

  function seed() {
    blips.length = 0; dusts.length = 0; cards.length = 0;
    for (var i = 0; i < BLIP_COUNT; i++) {
      blips.push({
        a: (i / BLIP_COUNT) * Math.PI * 2 + rand(-0.3, 0.3),
        d: rand(0.34, 0.94),
        c: i % 2 ? GOLD : MINT,
        s: rand(2.4, 4.4),
        tw: rand(0.7, 1.9),
        ph: rand(0, 6.28),
        flash: rand(0, 0.8)
      });
    }
    for (var j = 0; j < DUST_COUNT; j++) {
      dusts.push({
        x: Math.random() * (w || 390), y: Math.random() * (h || 844),
        r: rand(1.3, 3.2), vy: rand(-16, -4), vx: rand(-5, 5),
        ph: rand(0, 6.28), tw: rand(0.7, 2.1), alpha: rand(0.3, 0.8)
      });
    }
    for (var k = 0; k < CARD_COUNT; k++) {
      cards.push({
        a: CARD_ANG[k] * Math.PI + rand(-0.05, 0.05),
        sp: rand(0.32, 0.52),
        ph: rand(0, 6.28),
        bob: rand(4, 10)
      });
    }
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
    radar.r = Math.max(64, Math.min(140, unit * 0.30));
    radar.x = w * 0.5;
    radar.y = Math.min(h * 0.46, Math.max(radar.r + 96, h * 0.42));
    tickerY = Math.min(h * 0.70, radar.y + radar.r + 56);
    tickerSize = Math.max(11, Math.min(16, Math.round(unit * 0.034)));
    ctx.font = '700 ' + tickerSize + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    try { tickerW = ctx.measureText(TICKER).width; } catch (e) { tickerW = 640; }
    if (!tickerW) tickerW = 640;
    draw();
  }

  function roundRect(x, y, ww, hh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + ww - r, y);
    ctx.quadraticCurveTo(x + ww, y, x + ww, y + r);
    ctx.lineTo(x + ww, y + hh - r);
    ctx.quadraticCurveTo(x + ww, y + hh, x + ww - r, y + hh);
    ctx.lineTo(x + r, y + hh);
    ctx.quadraticCurveTo(x, y + hh, x, y + hh - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawRadar() {
    if (!radar.r) return;
    var r = radar.r, cx = radar.x, cy = radar.y;
    var pulse = reduced ? 0.8 : 0.72 + 0.28 * Math.sin(t * 0.85);

    ctx.save();
    ctx.translate(cx, cy);

    /* breathing halo behind the dial */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.2);
    halo.addColorStop(0, 'rgba(' + MINT + ',' + (0.16 * pulse).toFixed(3) + ')');
    halo.addColorStop(0.55, 'rgba(' + MINT + ',0.05)');
    halo.addColorStop(1, 'rgba(' + MINT + ',0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    /* range rings + crosshair */
    for (var k = 1; k <= 4; k++) {
      ctx.beginPath();
      ctx.arc(0, 0, (r * k) / 4, 0, Math.PI * 2);
      ctx.strokeStyle = k === 4 ? 'rgba(' + MINT + ',.42)' : 'rgba(' + MINT + ',.16)';
      ctx.lineWidth = k === 4 ? 1.6 : 1;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(' + MINT + ',.10)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();

    /* sweep wedge: a trailing arc of small sectors, mint fading to gold at the edge */
    var ang = reduced ? 0.95 : (t * 0.92);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var N = 18, span = 0.062;
    for (var j = 0; j < N; j++) {
      var a1 = ang - j * span;
      var al = 0.34 * Math.pow(1 - j / N, 2.1);
      if (al < 0.004) continue;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, a1 - span, a1);
      ctx.closePath();
      ctx.fillStyle = j < 2 ? 'rgba(' + GOLD + ',' + al.toFixed(3) + ')' : 'rgba(' + MINT + ',' + al.toFixed(3) + ')';
      ctx.fill();
    }
    ctx.restore();

    /* leading edge of the sweep */
    ctx.save();
    ctx.strokeStyle = 'rgba(' + GOLD + ',.92)';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(' + GOLD + ',.9)';
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    ctx.stroke();
    ctx.restore();

    /* signal blips that light up as the sweep passes */
    for (var i = 0; i < blips.length; i++) {
      var b = blips[i];
      var bx = Math.cos(b.a) * r * b.d, by = Math.sin(b.a) * r * b.d;
      if (!reduced) {
        var diff = (ang - b.a) % (Math.PI * 2);
        if (diff < 0) diff += Math.PI * 2;
        if (diff < 0.055) b.flash = 1;
      }
      var tw = reduced ? 0.55 : 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * b.tw + b.ph));
      var al2 = Math.min(1, 0.18 + tw * 0.4 + b.flash * 0.6);
      var rr = b.s * (2.4 + (reduced ? 0 : 0.5 * Math.sin(t * b.tw * 0.8 + b.ph)) + b.flash * 1.6);
      ctx.globalAlpha = al2 * 0.75;
      ctx.drawImage(glowSprite, bx - rr, by - rr, rr * 2, rr * 2);
      ctx.globalAlpha = Math.min(1, 0.55 + b.flash * 0.45);
      ctx.fillStyle = 'rgba(' + b.c + ',1)';
      ctx.beginPath(); ctx.arc(bx, by, b.s * (0.62 + b.flash * 0.28), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* hub */
    ctx.save();
    ctx.shadowColor = 'rgba(' + GOLD + ',.95)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#FFD982';
    ctx.beginPath(); ctx.arc(0, 0, Math.max(4, r * 0.07), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(' + GOLD + ',.55)';
    ctx.beginPath(); ctx.arc(0, 0, Math.max(8, r * 0.14), 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  function drawWaves() {
    if (!radar.r) return;
    if (reduced) {
      for (var s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.arc(radar.x, radar.y, radar.r * (0.95 + s * 0.42), 0, Math.PI * 2);
        ctx.strokeStyle = s % 2 ? 'rgba(' + GOLD + ',' + (0.26 - s * 0.06).toFixed(3) + ')'
          : 'rgba(' + MINT + ',' + (0.3 - s * 0.06).toFixed(3) + ')';
        ctx.lineWidth = 2 - s * 0.4;
        ctx.stroke();
      }
      return;
    }
    for (var i = 0; i < waves.length; i++) {
      var wv = waves[i];
      var u = 1 - wv.life / wv.max;
      if (u < 0) continue;
      var rad = radar.r * (0.42 + 1.95 * u);
      var al = (1 - u) * 0.5;
      if (u < 0.1) al *= u / 0.1;
      if (al <= 0.002 || rad < 1) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(' + wv.c + ',' + al.toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.8, 2.8 * (1 - u * 0.72));
      ctx.shadowColor = 'rgba(' + wv.c + ',.8)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(radar.x, radar.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCards() {
    if (!radar.r) return;
    var cw = Math.max(38, Math.min(56, unit * 0.125));
    var ch = cw * 1.36;
    var rx = radar.r * 1.5, ry = radar.r * 0.74;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var a = c.a + (reduced ? 0 : Math.sin(t * c.sp + c.ph) * 0.18);
      var x = radar.x + Math.cos(a) * rx;
      var y = radar.y + Math.sin(a) * ry + (reduced ? 0 : Math.sin(t * 0.72 + c.ph) * c.bob);
      var breathe = reduced ? 0.92 : 0.8 + 0.2 * Math.sin(t * 0.95 + c.ph);
      var tilt = reduced ? 0 : Math.sin(t * 0.5 + c.ph) * 0.085;
      var col = CARD_COLORS[i], rgb = CARD_RGB[i];

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.globalAlpha = breathe;
      ctx.shadowColor = 'rgba(' + rgb + ',.62)';
      ctx.shadowBlur = 15;
      roundRect(-cw / 2, -ch / 2, cw, ch, cw * 0.2);
      ctx.fillStyle = 'rgba(' + rgb + ',.13)';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(' + rgb + ',.9)';
      ctx.lineWidth = Math.max(1.5, cw * 0.04);
      roundRect(-cw / 2, -ch / 2, cw, ch, cw * 0.2);
      ctx.stroke();
      /* top gloss */
      ctx.globalAlpha = breathe * 0.35;
      roundRect(-cw / 2 + 3, -ch / 2 + 3, cw - 6, ch * 0.32, cw * 0.14);
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fill();
      ctx.globalAlpha = breathe;

      /* the number */
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(cw * 0.52) + 'px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
      ctx.fillText(CARD_NUMS[i], 0, -ch * 0.08);

      /* little signal bars underneath */
      var bw = cw * 0.075, gap = cw * 0.055;
      var baseY = ch * 0.3;
      var hgt = [ch * 0.07, ch * 0.115, ch * 0.16];
      ctx.fillStyle = 'rgba(' + rgb + ',.82)';
      for (var bb = 0; bb < 3; bb++) {
        var bx = -bw * 1.5 - gap + bb * (bw + gap);
        ctx.fillRect(bx, baseY - hgt[bb], bw, hgt[bb]);
      }

      /* +5 gold chip */
      if (CARD_BONUS[i]) {
        var pw = cw * 0.42, phh = cw * 0.27;
        ctx.fillStyle = '#FFC24B';
        roundRect(cw / 2 - pw - 3, -ch / 2 + 3, pw, phh, phh * 0.45);
        ctx.fill();
        ctx.fillStyle = '#1A1300';
        ctx.font = '900 ' + Math.round(phh * 0.68) + 'px system-ui, sans-serif';
        ctx.fillText('+5', cw / 2 - pw / 2 - 3, -ch / 2 + 3 + phh * 0.54);
      }
      ctx.restore();
    }
  }

  function drawTicker() {
    if (!tickerW) return;
    var bandH = Math.max(22, tickerSize * 1.9);
    ctx.save();
    ctx.fillStyle = 'rgba(6,10,26,.66)';
    ctx.fillRect(0, tickerY - bandH / 2, w, bandH);
    var lg = ctx.createLinearGradient(0, 0, w, 0);
    lg.addColorStop(0, 'rgba(' + MINT + ',.0)');
    lg.addColorStop(0.2, 'rgba(' + MINT + ',.55)');
    lg.addColorStop(0.5, 'rgba(' + GOLD + ',.7)');
    lg.addColorStop(0.8, 'rgba(' + MINT + ',.55)');
    lg.addColorStop(1, 'rgba(' + MINT + ',.0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, tickerY - bandH / 2, w, 1.2);
    ctx.fillRect(0, tickerY + bandH / 2 - 1.2, w, 1.2);

    ctx.beginPath();
    ctx.rect(0, tickerY - bandH / 2, w, bandH);
    ctx.clip();
    ctx.font = '700 ' + tickerSize + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(198,242,228,.95)';
    var off = reduced ? 0 : (t * 30) % tickerW;
    for (var x = -off; x < w; x += tickerW) ctx.fillText(TICKER, x, tickerY + 0.5);
    ctx.restore();
  }

  function drawDust() {
    if (!glowSprite) return;
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      var tw = reduced ? 0.6 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph));
      var rr = d.r * (2.2 + (reduced ? 0 : 0.5 * Math.sin(t * d.tw * 0.7 + d.ph)));
      ctx.globalAlpha = Math.max(0.04, d.alpha * tw * 0.7);
      ctx.drawImage(glowSprite, d.x - rr, d.y - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    drawDust();
    drawWaves();
    drawCards();
    drawRadar();
    drawTicker();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function step(dt) {
    var pace = unit / 390;
    waveTimer -= dt;
    if (waveTimer <= 0) {
      waveCount += 1;
      waveSpawn += 1;
      waves.push({ c: waveCount % 2 ? MINT : GOLD, life: 3.1, max: 3.1 });
      if (waves.length > 4) waves.shift();
      waveTimer = 1.35;
    }
    for (var i = waves.length - 1; i >= 0; i--) {
      waves[i].life -= dt;
      if (waves[i].life <= 0) waves.splice(i, 1);
    }
    for (var b = 0; b < blips.length; b++) {
      if (blips[b].flash > 0) blips[b].flash = Math.max(0, blips[b].flash - dt * 0.8);
    }
    for (var d = 0; d < dusts.length; d++) {
      var p = dusts[d];
      p.y += p.vy * pace * dt;
      p.x += (p.vx + Math.sin(t * 0.5 + p.ph) * 3) * pace * dt;
      if (p.y < -8) { p.y = h + 8; p.x = rand(0, w); }
      if (p.x < -8) p.x = w + 8;
      if (p.x > w + 8) p.x = -8;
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
    if (Snd && typeof Snd.unlock === 'function') Snd.unlock();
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
    } else if (gameStart && gameStart.focus) {
      try { gameStart.focus({ preventScroll: true }); } catch (e) { gameStart.focus(); }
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
    if (document.hidden) halt();
    else if (isOpen() && !reduced) start();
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
  seed();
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
  window.__auctionOpening = {
    get visible() { return isOpen(); },
    get reduced() { return reduced; },
    get alive() { return alive; },
    get t() { return t; },
    get blips() { return blips.length; },
    get dust() { return dusts.length; },
    get cards() { return cards.length; },
    get rings() { return waveSpawn; },
    get radar() { return radar.r; },
    get ticker() { return tickerW; }
  };
})();
