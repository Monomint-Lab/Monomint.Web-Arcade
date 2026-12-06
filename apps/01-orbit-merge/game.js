/*!
 * Orbit Merge — game.js — v1.0.0
 * A drop-and-merge arcade puzzle. 100% original vanilla JavaScript,
 * no libraries, no external assets, no network calls.
 * MIT License — see /LEGAL.md
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Config
   * ------------------------------------------------------------------ */
  var COLS = 5;
  var ROWS = 8;
  var MAX_LEVEL = 6;

  var FALL_MS = 140;
  var POP_MS = 230;
  var LAUNCH_ROWS = 0.95;   // height of the launcher band, in cells
  var PAD_X = 10;
  var PAD_Y = 8;

  var FEVER_MS = 7000;
  var FEVER_PER_MERGE = 0.13;
  var CHAIN_SHOW_MS = 1500;

  var KEY_BEST = 'orbitmerge.best';

  /* level → palette. Original neon set, no brand colours. */
  var LEVELS = [null,
    { a: '#a6f7ff', b: '#0b566e', g: '#39d9ff' },
    { a: '#b7cbff', b: '#17387f', g: '#5b8dff' },
    { a: '#d9b3ff', b: '#41197a', g: '#a765ff' },
    { a: '#ffb3dc', b: '#711544', g: '#ff5fa8' },
    { a: '#ffc39a', b: '#7d3208', g: '#ff8a4c' },
    { a: '#ffe6a0', b: '#7f5a08', g: '#ffc93c' }
  ];

  /* ------------------------------------------------------------------ *
   * DOM
   * ------------------------------------------------------------------ */
  var stage = document.getElementById('stage');
  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');

  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var chainEl = document.getElementById('chain');
  var feverEl = document.getElementById('fever');
  var soundBtn = document.getElementById('sound');
  var nextLvEl = document.getElementById('nextLv');
  var nextDotEl = document.getElementById('nextDot');

  var startScr = document.getElementById('oscr');
  var overScr = document.getElementById('oscrOver');
  var startBtn = document.getElementById('startBtn');
  var againBtn = document.getElementById('againBtn');
  var finalScoreEl = document.getElementById('finalScore');
  var finalBestEl = document.getElementById('finalBest');
  var newRecordEl = document.getElementById('newRecord');

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */
  var S = {
    mode: 'idle',        // idle | playing | over
    cols: [],            // cols[c] = array of cores, index 0 = bottom row
    score: 0,
    best: 0,
    current: 1,
    next: 1,
    aim: 2,
    chain: 0,
    chainAt: -9999,
    feverGauge: 0,
    feverActive: false,
    feverUntil: 0,
    particles: [],
    floats: [],
    shake: 0,
    flash: 0,
    t: 0
  };

  var G = { w: 0, h: 0, dpr: 1, cell: 40, gx: 0, gy: 0, gridW: 0, gridH: 0, launchY: 0 };

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function colX(c) { return G.gx + (c + 0.5) * G.cell; }
  function rowY(i) { return G.gy + (ROWS - 1 - i + 0.5) * G.cell; }

  function rr(x, y, w, h, r) {
    var k = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + w - k, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + k);
    ctx.lineTo(x + w, y + h - k);
    ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
    ctx.lineTo(x + k, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - k);
    ctx.lineTo(x, y + k);
    ctx.quadraticCurveTo(x, y, x + k, y);
    ctx.closePath();
  }

  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ------------------------------------------------------------------ *
   * Persistence (best score only — nothing leaves the device)
   * ------------------------------------------------------------------ */
  function loadBest() {
    try { return parseInt(localStorage.getItem(KEY_BEST) || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem(KEY_BEST, String(v)); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ *
   * Layout
   * ------------------------------------------------------------------ */
  function resize() {
    var rect = stage.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    G.w = Math.max(1, Math.round(rect.width));
    G.h = Math.max(1, Math.round(rect.height));
    G.dpr = dpr;

    canvas.width = Math.round(G.w * dpr);
    canvas.height = Math.round(G.h * dpr);
    canvas.style.width = G.w + 'px';
    canvas.style.height = G.h + 'px';

    var cellW = (G.w - PAD_X * 2) / COLS;
    var cellH = (G.h - PAD_Y * 2) / (ROWS + LAUNCH_ROWS);
    G.cell = Math.max(18, Math.min(cellW, cellH));

    G.gridW = G.cell * COLS;
    G.gridH = G.cell * ROWS;
    var totalH = G.gridH + G.cell * LAUNCH_ROWS;
    G.gx = (G.w - G.gridW) / 2;
    G.gy = (G.h - totalH) / 2 + G.cell * LAUNCH_ROWS;
    G.launchY = G.gy - G.cell * LAUNCH_ROWS * 0.5;
  }

  /* ------------------------------------------------------------------ *
   * Game flow
   * ------------------------------------------------------------------ */
  function rollLevel() {
    var t = clamp(S.score / 6000, 0, 1);      // gentle ramp
    var w1 = 0.50 - 0.14 * t;
    var w2 = 0.30;
    var w3 = 0.13 + 0.06 * t;
    var w4 = 0.07 + 0.08 * t;
    var r = Math.random();
    if (r < w1) { return 1; }
    if (r < w1 + w2) { return 2; }
    if (r < w1 + w2 + w3) { return 3; }
    if (r < w1 + w2 + w3 + w4) { return 4; }
    return 4;
  }

  function reset() {
    S.cols = [];
    for (var c = 0; c < COLS; c++) { S.cols.push([]); }
    S.score = 0;
    S.chain = 0;
    S.chainAt = -9999;
    S.feverGauge = 0;
    S.feverActive = false;
    S.feverUntil = 0;
    S.particles.length = 0;
    S.floats.length = 0;
    S.shake = 0;
    S.flash = 0;
    S.aim = Math.floor(COLS / 2);
    S.current = rollLevel();
    S.next = rollLevel();
  }

  function startGame() {
    reset();
    S.mode = 'playing';
    startScr.classList.add('hidden');
    overScr.classList.add('hidden');
    if (window.Sfx) { Sfx.unlock(); Sfx.start(); }
    updateHud();
    S.flash = 0.25;
  }

  function gameOver() {
    if (S.mode !== 'playing') { return; }
    S.mode = 'over';
    var isRecord = S.score > S.best;
    if (isRecord) { S.best = S.score; saveBest(S.best); }
    finalScoreEl.textContent = fmt(S.score);
    finalBestEl.textContent = fmt(S.best);
    newRecordEl.classList.toggle('hidden', !isRecord);
    overScr.classList.remove('hidden');
    /* Guard against the last fast tap landing on "다시 하기" and skipping the score. */
    overScr.style.pointerEvents = 'none';
    setTimeout(function () { overScr.style.pointerEvents = ''; }, 700);
    updateHud();
    if (window.Sfx) { Sfx.over(); }
    S.shake = 8;
  }

  function updateHud() {
    scoreEl.textContent = fmt(S.score);
    bestEl.textContent = fmt(Math.max(S.best, S.score));
    chainEl.textContent = 'CHAIN \u00d7' + (S.chain >= 2 ? Math.min(S.chain, 9) : 0);
    chainEl.classList.toggle('is-on', S.chain >= 2);
    feverEl.style.width = Math.round(S.feverGauge * 100) + '%';
    feverEl.classList.toggle('is-full', S.feverActive);
    var lv = LEVELS[S.next] || LEVELS[1];
    nextLvEl.textContent = String(S.next);
    nextDotEl.style.background = lv.a;
    nextDotEl.style.color = lv.g;
  }

  function startFever() {
    S.feverActive = true;
    S.feverUntil = S.t + FEVER_MS;
    S.feverGauge = 1;
    feverEl.classList.add('is-full');
    addFloat(G.gx + G.gridW / 2, G.gy + G.gridH * 0.42, 'FEVER', '#ffe08a', 26);
    S.flash = 0.4;
    if (window.Sfx) { Sfx.fever(); }
  }

  /* ------------------------------------------------------------------ *
   * Board rules
   * ------------------------------------------------------------------ */

  /* First adjacent pair of equal level. Row scan is deterministic. */
  function findPair() {
    for (var c = 0; c < COLS; c++) {
      var col = S.cols[c];
      for (var i = 0; i < col.length; i++) {
        if (i + 1 < col.length && col[i + 1].lvl === col[i].lvl) {
          return { a: { c: c, i: i }, b: { c: c, i: i + 1 } };
        }
        var right = S.cols[c + 1];
        if (right && right[i] && right[i].lvl === col[i].lvl) {
          return { a: { c: c, i: i }, b: { c: c + 1, i: i } };
        }
      }
    }
    return null;
  }

  function applyMerge(pair, chain) {
    var A = pair.a, B = pair.b;
    var ca = S.cols[A.c][A.i];
    var cb = S.cols[B.c][B.i];
    if (!ca || !cb) { return 0; }

    var lvl = ca.lvl;
    /* New core appears at the lower position (smaller row index). */
    var t = (A.i < B.i || (A.i === B.i && A.c <= B.c)) ? A : B;
    var tx = colX(t.c);
    var ty = rowY(t.i);

    /* Remove the higher index first so lower indices stay valid. */
    var order = [A, B].sort(function (p, q) { return p.c - q.c || q.i - p.i; });
    for (var k = 0; k < order.length; k++) {
      S.cols[order[k].c].splice(order[k].i, 1);
    }

    var mult = Math.min(chain, 5) * (S.feverActive ? 2 : 1);

    if (lvl >= MAX_LEVEL) {
      var bonus = 600 * mult;
      S.score += bonus;
      addFloat(tx, ty, '+' + fmt(bonus), '#ffe9a8', 22);
      burst(tx, ty, LEVELS[MAX_LEVEL].g, 42);
      S.shake = Math.max(S.shake, 13);
      S.flash = 0.55;
      if (window.Sfx) { Sfx.burst(); }
      return bonus;
    }

    var newLvl = lvl + 1;
    var target = S.cols[t.c];
    var at = Math.min(t.i, target.length);
    target.splice(at, 0, { lvl: newLvl, t0: S.t, fromRow: null, pop: true });

    var pts = Math.round(10 * Math.pow(1.55, lvl - 1)) * mult;
    S.score += pts;
    addFloat(colX(t.c), rowY(at), '+' + fmt(pts), LEVELS[newLvl].a, 16 + lvl);
    burst(colX(t.c), rowY(at), LEVELS[newLvl].g, 10 + lvl * 3);
    S.shake = Math.max(S.shake, 1.5 + lvl);
    if (window.Sfx) { Sfx.merge(lvl, chain); }
    return pts;
  }

  function resolveDrop() {
    var chain = 0;
    var guard = 0;
    while (guard++ < 128) {
      var pair = findPair();
      if (!pair) { break; }
      chain++;
      applyMerge(pair, chain);
    }
    S.chain = chain;
    if (chain > 0) {
      S.chainAt = S.t;
      S.feverGauge = clamp(S.feverGauge + chain * FEVER_PER_MERGE, 0, 1);
      if (S.feverGauge >= 1 && !S.feverActive) { startFever(); }
    }
    return chain;
  }

  function drop() {
    if (S.mode !== 'playing') { return; }
    var c = S.aim;
    if (S.cols[c].length >= ROWS) {
      S.shake = Math.max(S.shake, 6);
      addFloat(colX(c), G.gy + G.cell * 0.7, 'FULL', '#ff6b7a', 15);
      if (window.Sfx) { Sfx.blocked(); }
      return;
    }

    S.cols[c].push({ lvl: S.current, t0: S.t, fromRow: -1.15, pop: false });
    if (window.Sfx) { Sfx.drop(); }

    resolveDrop();

    S.current = S.next;
    S.next = rollLevel();

    var full = true;
    for (var i = 0; i < COLS; i++) {
      if (S.cols[i].length < ROWS) { full = false; break; }
    }
    updateHud();
    if (full) { gameOver(); }
  }

  /* ------------------------------------------------------------------ *
   * Effects
   * ------------------------------------------------------------------ */
  function burst(x, y, color, n) {
    if (S.particles.length > 320) { S.particles.splice(0, S.particles.length - 320); }
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = rand(40, 230);
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: rand(0.25, 0.7),
        max: 0.7,
        size: rand(1.2, 3.4),
        color: color
      });
    }
  }

  function addFloat(x, y, text, color, size) {
    S.floats.push({ x: x, y: y, text: text, color: color, size: size || 15, life: 1.0, max: 1.0 });
  }

  /* ------------------------------------------------------------------ *
   * Update
   * ------------------------------------------------------------------ */
  function update(dt) {
    S.shake = Math.max(0, S.shake - dt * 26);
    S.flash = Math.max(0, S.flash - dt * 2.2);

    for (var i = S.particles.length - 1; i >= 0; i--) {
      var p = S.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.vx *= 0.985;
      p.life -= dt;
      if (p.life <= 0) { S.particles.splice(i, 1); }
    }
    for (var j = S.floats.length - 1; j >= 0; j--) {
      var f = S.floats[j];
      f.life -= dt;
      if (f.life <= 0) { S.floats.splice(j, 1); }
    }

    if (S.feverActive) {
      S.feverGauge = clamp((S.feverUntil - S.t) / FEVER_MS, 0, 1);
      feverEl.style.width = (S.feverGauge * 100).toFixed(1) + '%';
      if (S.feverGauge <= 0) {
        S.feverActive = false;
        feverEl.classList.remove('is-full');
      }
    }

    if (S.chain >= 2 && S.t - S.chainAt > CHAIN_SHOW_MS) {
      chainEl.classList.remove('is-on');
    }
  }

  /* ------------------------------------------------------------------ *
   * Render
   * ------------------------------------------------------------------ */
  function drawBackdrop() {
    var bg = ctx.createRadialGradient(G.w / 2, G.h * 0.32, 8, G.w / 2, G.h * 0.58, Math.max(G.w, G.h) * 0.9);
    if (S.feverActive) {
      bg.addColorStop(0, '#2c1150');
      bg.addColorStop(0.55, '#0d0a1e');
      bg.addColorStop(1, '#04060e');
    } else {
      bg.addColorStop(0, '#0e1c37');
      bg.addColorStop(0.55, '#070c18');
      bg.addColorStop(1, '#04060e');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, G.w, G.h);

    ctx.save();
    ctx.translate(G.w / 2, G.gy + G.gridH * 0.5);
    var spin = S.t / 24000;
    for (var k = 0; k < 3; k++) {
      var dir = (k % 2) ? -1 : 1;
      var r = G.cell * (2.3 + k * 1.7);
      var start = spin * dir + k * 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, start + 1.9);
      ctx.strokeStyle = 'rgba(92,182,255,' + (0.055 - k * 0.012) + ')';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrid() {
    var radius = G.cell * 0.2;
    for (var row = 0; row < ROWS; row++) {
      for (var c = 0; c < COLS; c++) {
        var x = G.gx + c * G.cell + G.cell * 0.07;
        var y = G.gy + row * G.cell + G.cell * 0.07;
        var s = G.cell * 0.86;
        rr(x, y, s, s, radius);
        ctx.fillStyle = 'rgba(255,255,255,.022)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.05)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    rr(G.gx, G.gy, G.gridW, G.gridH, G.cell * 0.12);
    ctx.strokeStyle = 'rgba(120,200,255,.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawAim() {
    if (S.mode !== 'playing') { return; }
    var c = S.aim;
    var x = G.gx + c * G.cell;
    var full = S.cols[c] && S.cols[c].length >= ROWS;

    rr(x + 1.5, G.gy, G.cell - 3, G.gridH, G.cell * 0.16);
    ctx.fillStyle = full
      ? 'rgba(255,90,110,.10)'
      : 'rgba(90,220,255,' + (S.feverActive ? 0.10 : 0.055) + ')';
    ctx.fill();

    ctx.save();
    ctx.setLineDash([4, 7]);
    ctx.lineDashOffset = -(S.t / 55) % 11;
    ctx.beginPath();
    ctx.moveTo(x + G.cell / 2, G.launchY + G.cell * 0.34);
    ctx.lineTo(x + G.cell / 2, G.gy + G.gridH);
    ctx.strokeStyle = full ? 'rgba(255,110,130,.45)' : 'rgba(120,230,255,.33)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawCore(cx, cy, r, level, alpha, boost) {
    var L = LEVELS[level] || LEVELS[1];
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;

    ctx.shadowColor = L.g;
    ctx.shadowBlur = (9 + level * 2.2) * (1 + (boost || 0));

    var sides = 3 + level;
    var rot = -Math.PI / 2 + level * 0.2;
    ctx.beginPath();
    for (var k = 0; k < sides; k++) {
      var a = rot + (k * Math.PI * 2) / sides;
      var px = cx + Math.cos(a) * r;
      var py = cy + Math.sin(a) * r;
      if (k === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
    }
    ctx.closePath();

    var grd = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grd.addColorStop(0, L.a);
    grd.addColorStop(1, L.b);
    ctx.fillStyle = grd;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.strokeStyle = 'rgba(255,255,255,.6)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.22)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.stroke();

    ctx.fillStyle = 'rgba(5,13,24,.84)';
    ctx.font = '800 ' + Math.round(r * 0.88) + 'px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(level), cx, cy + r * 0.05);
    ctx.restore();
  }

  function drawCores() {
    for (var c = 0; c < COLS; c++) {
      var col = S.cols[c];
      for (var i = 0; i < col.length; i++) {
        var core = col[i];
        var y = rowY(i);
        var scale = 1;
        var age = S.t - core.t0;

        if (core.fromRow != null && age < FALL_MS) {
          var k = easeOut(clamp(age / FALL_MS, 0, 1));
          var from = rowY(core.fromRow);
          y = from + (y - from) * k;
          scale = 0.88 + 0.12 * k;
        } else if (core.pop && age < POP_MS) {
          scale = 0.55 + 0.45 * easeOutBack(clamp(age / POP_MS, 0, 1));
        }

        drawCore(colX(c), y, G.cell * 0.38 * scale, core.lvl, 1, S.feverActive ? 0.5 : 0);
      }
    }
  }

  function drawLauncher() {
    if (S.mode !== 'playing') { return; }
    var x = colX(S.aim);
    var bob = Math.sin(S.t / 380) * G.cell * 0.02;
    var full = S.cols[S.aim] && S.cols[S.aim].length >= ROWS;

    ctx.beginPath();
    ctx.arc(x, G.launchY, G.cell * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = full ? 'rgba(255,110,130,.10)' : 'rgba(120,230,255,.07)';
    ctx.fill();

    drawCore(x, G.launchY + bob, G.cell * 0.36, S.current, 1, S.feverActive ? 0.7 : 0);
  }

  function drawFx() {
    var i, p, f, k;
    for (i = 0; i < S.particles.length; i++) {
      p = S.particles[i];
      k = Math.max(0, p.life / p.max);
      ctx.globalAlpha = k * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < S.floats.length; i++) {
      f = S.floats[i];
      k = Math.max(0, f.life / f.max);
      ctx.globalAlpha = k;
      ctx.fillStyle = f.color;
      ctx.font = '800 ' + Math.round(f.size) + 'px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.text, f.x, f.y - (1 - k) * 28);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, G.w, G.h);
    drawBackdrop();

    ctx.save();
    if (S.shake > 0.05) {
      ctx.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake));
    }
    drawGrid();
    drawAim();
    drawCores();
    drawLauncher();
    drawFx();
    ctx.restore();

    if (S.flash > 0.01) {
      ctx.fillStyle = 'rgba(255,242,205,' + (S.flash * 0.45) + ')';
      ctx.fillRect(0, 0, G.w, G.h);
    }
  }

  /* ------------------------------------------------------------------ *
   * Loop
   * ------------------------------------------------------------------ */
  var lastTs = 0;
  function frame(ts) {
    if (!lastTs) { lastTs = ts; }
    var dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    S.t = ts;

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ *
   * Input
   * ------------------------------------------------------------------ */
  var pointerDown = false;

  function laneFromClientX(clientX) {
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left;
    return clamp(Math.floor((x - G.gx) / G.cell), 0, COLS - 1);
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (window.Sfx) { Sfx.unlock(); }
    if (S.mode !== 'playing') { return; }
    pointerDown = true;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    S.aim = laneFromClientX(e.clientX);
    if (window.Sfx) { Sfx.tap(); }
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointermove', function (e) {
    if (!pointerDown || S.mode !== 'playing') { return; }
    var lane = laneFromClientX(e.clientX);
    if (lane !== S.aim) { S.aim = lane; }
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointerup', function (e) {
    if (!pointerDown) { return; }
    pointerDown = false;
    if (S.mode !== 'playing') { return; }
    S.aim = laneFromClientX(e.clientX);
    drop();
    e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointercancel', function () { pointerDown = false; });

  document.addEventListener('keydown', function (e) {
    if (e.repeat) { return; }
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      S.aim = clamp(S.aim - 1, 0, COLS - 1);
      e.preventDefault();
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      S.aim = clamp(S.aim + 1, 0, COLS - 1);
      e.preventDefault();
    } else if (k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'ArrowDown' || k === 's' || k === 'S') {
      if (S.mode === 'playing') { drop(); e.preventDefault(); }
    } else if (k === 'm' || k === 'M') {
      toggleSound();
      e.preventDefault();
    } else if (k === 'r' || k === 'R') {
      if (S.mode !== 'idle') { startGame(); }
      e.preventDefault();
    }
  });

  /* ------------------------------------------------------------------ *
   * Buttons
   * ------------------------------------------------------------------ */
  function syncSoundBtn() {
    var on = window.Sfx ? Sfx.isEnabled() : false;
    soundBtn.classList.toggle('is-off', !on);
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기');
  }

  function toggleSound() {
    if (!window.Sfx) { return; }
    Sfx.toggle();
    syncSoundBtn();
  }

  soundBtn.addEventListener('click', function () {
    toggleSound();
    if (window.Sfx && Sfx.isEnabled()) { Sfx.tap(); }
  });

  startBtn.addEventListener('click', function () {
    startGame();
  });

  againBtn.addEventListener('click', function () {
    startGame();
  });

  /* Pause the rAF clock reference when the tab is hidden. */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { lastTs = 0; }
  });

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */
  S.best = loadBest();
  reset();
  S.current = 1;
  S.next = 1;
  resize();
  updateHud();
  syncSoundBtn();

  if (window.ResizeObserver) {
    new ResizeObserver(function () { resize(); }).observe(stage);
  } else {
    window.addEventListener('resize', function () { resize(); });
  }
  window.addEventListener('orientationchange', function () {
    setTimeout(resize, 120);
  });

  requestAnimationFrame(frame);
})();
