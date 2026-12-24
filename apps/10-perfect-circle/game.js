/* MonoMint · NO.10 완벽한 원 그리기 — Game logic (v1.2.0)
   100% vanilla JS + one <canvas>, 0 dependencies, localStorage only.
   Loop: idle → ready → draw → over (→ draw again straight from the board).

   The board is a square of 1000 logical units with the dot at its centre, so
   a phone and a desktop are judged on the same scale. One stroke is one try:
   it ends by itself the moment it has gone once round the dot (360°).

   Score = how round the stroke is around the dot. Every segment is weighted by
   its length, the mean radius R is the radius of the "ideal" circle, and the
   score is 100 × (1 − 3 × RMS(r − R) / R), floored at 0, one decimal.
   The score does not depend on size: any circle that goes round the dot is
   scored. A failed try still shows a percentage: the roundness of what was
   drawn times how much of the turn was done (half a loop → at most 50%).

   v1.2.0 polish: live stroke colour + gold/mint glow on perfect stretches,
   a live state badge and record-pace call, after the finish a reference-circle
   overlay with the roundest and weakest of 8 sectors called out on paper and
   in the result card, S+..D rank badge, 85%+ combo streak, high-score confetti,
   subtle board impact, a NEW BEST stamp and a small Web Audio fanfare.

   KO/EN: every dynamic string goes through the shared switch
   (../../assets/i18n.js); if that file is missing the Korean dictionary in
   i18n.js still answers, and the markup keeps its own Korean text. */
(function () {
  'use strict';

  var I18N = window.MonoMintI18n || null;
  function t(key, vars) {
    var s;
    if (I18N) s = I18N.t(key, vars);
    else {
      var d = window.MM_I18N && window.MM_I18N.ko;
      s = (d && d[key] != null) ? d[key] : key;
    }
    if (vars) {
      s = String(s).replace(/\{(\w+)\}/g, function (m, k) {
        return (vars[k] === undefined || vars[k] === null) ? m : String(vars[k]);
      });
    }
    return s;
  }

  var Sfx = window.CircleAudio || null;
  var STORE = 'monomint.circle.v1';
  var APP = '10-perfect-circle';

  /* ---------- tuning (logical units, ms) ---------- */
  var SZ = 1000;               // the board is SZ × SZ logical units
  var CX = SZ / 2, CY = SZ / 2;
  var CLOSE = 30;              // a point this near the dot (touching it) ends the try
  var SLOW_MS = 10000;         // one full turn must take less than this
  var BACK = Math.PI / 4;      // turning back more than 45° ends the try
  var FULL = Math.PI * 2;
  var K = 3;                   // score = 100 × (1 − K × rel)
  var MIN_STEP = 3;            // ignore moves shorter than this (jitter)
  var TAP_LEN = 40;            // a "stroke" shorter than this is a tap, not a try
  var STROKE = 14;             // drawn line width in logical units
  var COUNT_MS = 600;          // score count-up; .rank-badge.is-stamp waits for it in style.css
  var AGAIN_MS = 350;          // a board tap starts a new try only this long after the result
  var PERFECT_Q = 0.86;        // local closeness that earns the golden glow (~3% of R)
  var COMBO_MIN = 850;         // 85%+ keeps the combo alive
  var ZONE_COUNT = 8;          // 8 compass sectors for the after-round analysis

  /* ---------- DOM ---------- */
  var appEl = document.querySelector('.app');
  var board = document.getElementById('board');
  var canvas = document.getElementById('paper');
  var ctx = canvas.getContext('2d');
  var liveEl = document.getElementById('liveVal');
  var liveStateEl = document.getElementById('liveState');
  var hintEl = document.getElementById('drawHint');
  var ovStart = document.getElementById('ovStart');
  var startBtn = document.getElementById('startBtn');
  var vsBanner = document.getElementById('vsBanner');
  var resultPanel = document.getElementById('resultPanel');
  var resultScore = document.getElementById('resultScore');
  var resultGrade = document.getElementById('resultGrade');
  var resultBest = document.getElementById('resultBest');
  var resultVs = document.getElementById('resultVs');
  var newBestBadge = document.getElementById('newBestBadge');
  var rankBadge = document.getElementById('rankBadge');
  var comboBadge = document.getElementById('comboBadge');
  var againBtn = document.getElementById('againBtn');
  var shareBtn = document.getElementById('shareBtn');
  var bestVal = document.getElementById('bestVal');
  var playsVal = document.getElementById('playsVal');
  var n90Val = document.getElementById('n90Val');
  var comboVal = document.getElementById('comboVal');
  var soundBtn = document.getElementById('soundBtn');
  var confettiEl = document.getElementById('confetti');
  var liveText = document.getElementById('liveText');
  var flashEl = document.getElementById('flash');
  var recordBurst = document.getElementById('recordBurst');
  var analysisBox = document.getElementById('analysisBox');
  var bestZoneEl = document.getElementById('bestZone');
  var worstZoneEl = document.getElementById('worstZone');
  var bestDevEl = document.getElementById('bestDev');
  var worstDevEl = document.getElementById('worstDev');
  var calloutBest = document.getElementById('calloutBest');
  var calloutWorst = document.getElementById('calloutWorst');
  var calloutBestTag = document.getElementById('calloutBestTag');
  var calloutWorstTag = document.getElementById('calloutWorstTag');
  var calloutBestZone = document.getElementById('calloutBestZone');
  var calloutWorstZone = document.getElementById('calloutWorstZone');

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* old browser */ }

  /* ---------- state ---------- */
  var S = {
    state: 'idle',          // idle | ready | draw | over
    pts: [],                // {x, y, t}
    dir: 0,                 // +1 clockwise on screen, −1 the other way, 0 not yet known
    angle: 0,               // signed turn so far (radians)
    lastAng: 0,
    maxProg: 0,
    quarter: 0,
    startT: 0,
    sumL: 0, sumRL: 0, sumR2L: 0,
    live: null,             // live score while drawing
    score: null,            // last finished score (null after a failed try)
    R: 0,
    partial: 0,             // a failed try's percentage in tenths (roundness × turn done)
    reason: '',             // '' | done | close | slow | short | back
    best: 0,                // in tenths (942 = 94.2%)
    plays: 0,
    n90: 0,
    combo: 0,               // consecutive finished tries at 85%+
    maxCombo: 0,
    muted: false,
    vs: 0,                  // a friend's score from ?vs= (tenths), 0 = none
    newBest: false,
    analysis: null,         // {best, worst, bestErr, worstErr, sectors}
    liveKey: '',            // which live state badge is showing
    lastZoneAt: 0,
    overAt: 0,
    fxTimer: 0,
    burstTimer: 0,
    flashTimer: 0,
    raf: 0,
    cssSize: 0
  };

  /* ---------- storage ---------- */
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object') {
      S.best = clampInt(raw.best, 0, 1000);
      S.plays = clampInt(raw.plays, 0, 1e9);
      S.n90 = clampInt(raw.n90, 0, 1e9);
      S.combo = clampInt(raw.combo, 0, 1e9);
      S.maxCombo = clampInt(raw.maxCombo, 0, 1e9);
      if (S.maxCombo < S.combo) S.maxCombo = S.combo;
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        best: S.best, plays: S.plays, n90: S.n90,
        combo: S.combo, maxCombo: S.maxCombo, muted: S.muted
      }));
    } catch (e) { /* private mode: the try still counts on screen, it just is not kept */ }
  }

  function clampInt(v, lo, hi) {
    var n = parseInt(v, 10);
    if (isNaN(n)) n = lo;
    return Math.max(lo, Math.min(hi, n));
  }

  /* ?vs=942 → a friend's 94.2% to beat */
  function readVs() {
    try {
      var m = /[?&]vs=(\d{1,4})(?:&|$)/.exec(window.location.search || '');
      if (m) {
        var n = parseInt(m[1], 10);
        if (n >= 1 && n <= 1000) return n;
      }
    } catch (e) { /* no query */ }
    return 0;
  }

  /* ---------- helpers ---------- */
  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params);
    } catch (e) { /* analytics must never break a try */ }
  }

  function buzz(p) {
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not on this device */ }
  }

  function pct(tenths) { return (tenths / 10).toFixed(1); }

  function wrap(a) {
    while (a > Math.PI) a -= FULL;
    while (a <= -Math.PI) a += FULL;
    return a;
  }

  function setPlaying(on) {
    if (appEl) appEl.classList.toggle('is-playing', !!on);
  }

  /* score in tenths of a percent from the running sums */
  function scoreFromSums(sumL, sumRL, sumR2L) {
    if (sumL <= 0) return { tenths: 0, R: 0, rel: 1 };
    var R = sumRL / sumL;
    var v = Math.max(0, sumR2L / sumL - R * R);
    var rel = R > 0 ? Math.sqrt(v) / R : 1;
    var raw = 100 * (1 - K * rel);
    var tenths = Math.max(0, Math.min(1000, Math.floor(raw * 10 + 1e-6)));
    return { tenths: tenths, R: R, rel: rel };
  }

  /* a failed try still gets a percentage: the roundness of what was drawn,
     scaled by how much of the full turn it covered */
  function partialTenths() {
    if (S.sumL <= 0) return 0;
    var done = Math.max(0, Math.min(1, S.maxProg / FULL));
    return Math.max(0, Math.min(1000, Math.floor(scoreFromSums(S.sumL, S.sumRL, S.sumR2L).tenths * done + 1e-6)));
  }

  /* closeness 0 (far) .. 1 (on the mean radius) for one segment */
  function segQ(err) {
    return Math.max(0, Math.min(1, 1 - K * err * 1.6));
  }

  /* a segment's colour: mint/green where its radius hugs the mean, through
     amber to a deep pink where it strays. Dark enough to read on paper. */
  function segColor(err) {
    var q = segQ(err);
    var hue = Math.round((338 + q * 187) % 360);   // 338 pink → 40 amber → 165 mint
    return 'hsl(' + hue + ', 82%, ' + (q > .82 ? 34 : (q > .55 ? 40 : 46)) + '%)';
  }

  function scoreColor(tenths) {
    if (tenths >= 900) return 'var(--good)';
    if (tenths >= 750) return 'var(--mid)';
    return 'var(--bad)';
  }

  function gradeKey(tenths) {
    if (tenths >= 980) return 'grade.god';
    if (tenths >= 950) return 'grade.compass';
    if (tenths >= 900) return 'grade.round';
    if (tenths >= 800) return 'grade.good';
    if (tenths >= 650) return 'grade.potato';
    return 'grade.egg';
  }

  function rankKey(tenths) {
    if (tenths >= 980) return 'rank.sp';
    if (tenths >= 950) return 'rank.s';
    if (tenths >= 900) return 'rank.a';
    if (tenths >= 800) return 'rank.b';
    if (tenths >= 650) return 'rank.c';
    return 'rank.d';
  }

  /* ---------- after-round analysis: 8 compass sectors ---------- */
  function sectorIndex(ang) {
    var a = ang;
    if (a < 0) a += FULL;
    var shifted = (a + Math.PI / ZONE_COUNT) % FULL;
    if (shifted < 0) shifted += FULL;
    return Math.floor(shifted / (FULL / ZONE_COUNT)) % ZONE_COUNT;
  }

  function analyzeStroke(R) {
    var sectors = [];
    for (var k = 0; k < ZONE_COUNT; k++) sectors.push({ len: 0, err: 0, rl: 0 });
    var pts = S.pts;
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L <= 0) continue;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      var r = Math.hypot(mx - CX, my - CY);
      var err = R > 0 ? Math.abs(r - R) / R : 0;
      var idx = sectorIndex(Math.atan2(my - CY, mx - CX));
      sectors[idx].len += L;
      sectors[idx].err += err * L;
      sectors[idx].rl += r * L;
    }
    var best = -1, worst = -1, bestErr = Infinity, worstErr = -1;
    for (var j = 0; j < ZONE_COUNT; j++) {
      if (sectors[j].len <= 0) continue;
      var e = sectors[j].err / sectors[j].len;
      if (best < 0 || e < bestErr) { best = j; bestErr = e; }
      if (worst < 0 || e > worstErr) { worst = j; worstErr = e; }
    }
    return {
      best: best,
      worst: worst,
      bestErr: best >= 0 ? bestErr : 0,
      worstErr: worst >= 0 ? worstErr : 0,
      sectors: sectors
    };
  }

  /* ---------- the stroke ---------- */
  function beginStroke(p) {
    clearConfetti();
    clearFx();
    setPlaying(true);
    S.state = 'draw';
    S.pts = [p];
    S.dir = 0;
    S.angle = 0;
    S.maxProg = 0;
    S.quarter = 0;
    S.lastAng = Math.atan2(p.y - CY, p.x - CX);
    S.startT = p.t;
    S.sumL = 0; S.sumRL = 0; S.sumR2L = 0;
    S.live = null;
    S.score = null;
    S.partial = 0;
    S.reason = '';
    S.newBest = false;
    S.analysis = null;
    S.liveKey = '';
    resultPanel.hidden = true;
    renderAnalysis();
    board.classList.remove('is-over', 'is-fail');
    board.classList.add('is-drawing');
    if (Sfx) Sfx.start();
    if (Math.hypot(p.x - CX, p.y - CY) < CLOSE) { fail('close'); return; }
    renderLive();
    requestDraw();
  }

  function moveStroke(p) {
    if (S.state !== 'draw') return;
    var last = S.pts[S.pts.length - 1];
    var seg = Math.hypot(p.x - last.x, p.y - last.y);
    if (seg < MIN_STEP) return;

    if (Math.hypot(p.x - CX, p.y - CY) < CLOSE) { S.pts.push(p); fail('close'); return; }
    if (p.t - S.startT > SLOW_MS) { fail('slow'); return; }

    var ang = Math.atan2(p.y - CY, p.x - CX);
    var d = wrap(ang - S.lastAng);
    var nextAngle = S.angle + d;
    if (!S.dir && Math.abs(nextAngle) > 0.25) S.dir = nextAngle > 0 ? 1 : -1;
    var prog = S.dir ? nextAngle * S.dir : Math.abs(nextAngle);

    /* past one full turn: cut the last segment exactly at 360° */
    if (S.dir && prog >= FULL) {
      var over = prog - FULL;
      var frac = Math.abs(d) > 1e-9 ? 1 - over / Math.abs(d) : 1;
      frac = Math.max(0, Math.min(1, frac));
      var cut = {
        x: last.x + (p.x - last.x) * frac,
        y: last.y + (p.y - last.y) * frac,
        t: last.t + (p.t - last.t) * frac
      };
      addSegment(last, cut);
      S.pts.push(cut);
      S.angle = S.dir * FULL;
      finish();
      return;
    }

    addSegment(last, p);
    S.pts.push(p);
    S.angle = nextAngle;
    S.lastAng = ang;
    if (prog > S.maxProg) S.maxProg = prog;
    if (S.maxProg - prog > BACK) { fail('back'); return; }

    var q = Math.floor(S.maxProg / (Math.PI / 2));
    if (q > S.quarter && q < 4) {
      S.quarter = q;
      buzz(8);
      if (Sfx) Sfx.quarter(q);
    }
    S.live = scoreFromSums(S.sumL, S.sumRL, S.sumR2L).tenths;
    renderLive();
    requestDraw();
  }

  function addSegment(a, b) {
    var L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L <= 0) return;
    var r = Math.hypot((a.x + b.x) / 2 - CX, (a.y + b.y) / 2 - CY);
    S.sumL += L;
    S.sumRL += r * L;
    S.sumR2L += r * r * L;
  }

  function endStroke() {
    if (S.state !== 'draw') return;
    if (S.sumL < TAP_LEN) {
      /* a tap, not a try: go back to waiting quietly */
      S.state = 'ready';
      S.pts = [];
      S.live = null;
      S.liveKey = '';
      board.classList.remove('is-drawing');
      renderLive();
      requestDraw();
      return;
    }
    fail('short');
  }

  function finish() {
    var res = scoreFromSums(S.sumL, S.sumRL, S.sumR2L);
    S.R = res.R;
    S.state = 'over';
    S.overAt = Date.now();
    S.reason = 'done';
    S.score = res.tenths;
    S.live = res.tenths;
    S.plays += 1;
    if (S.score >= 900) S.n90 += 1;
    S.newBest = S.score > S.best;
    if (S.newBest) S.best = S.score;
    if (S.score >= COMBO_MIN) {
      S.combo += 1;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    } else {
      S.combo = 0;
    }
    S.analysis = analyzeStroke(S.R);
    save();

    board.classList.remove('is-drawing');
    board.classList.add('is-over');
    var record = S.newBest && S.plays > 1;
    var high = S.score >= 900;
    if (Sfx) {
      Sfx.finish(S.score);
      if (record) Sfx.record();
      else if (S.combo >= 2) Sfx.combo(S.combo);
    }
    buzz(record ? [30, 50, 30, 50, 60] : high ? [20, 40, 40] : 25);
    var pieces = record ? 40 : (S.score >= 950 ? 36 : high ? 28 : 0);
    if (pieces) confetti(pieces);
    if (high || record) impactFx(record, S.score >= 950);
    if (record) recordBurstFx();
    track('game_over', { app: APP, score: S.score / 10, cause: 'done' });
    renderLive();
    renderResult();
    countUpScore(S.score);
    if (rankBadge) rankBadge.classList.add('is-stamp');
    renderAnalysis();
    renderHud();
    requestDraw();
  }

  function fail(reason) {
    S.state = 'over';
    S.overAt = Date.now();
    S.reason = reason;
    S.score = null;
    S.partial = partialTenths();
    S.newBest = false;
    S.analysis = null;
    S.combo = 0;
    save();
    clearFx();
    board.classList.remove('is-drawing');
    board.classList.add('is-over', 'is-fail');
    if (Sfx) Sfx.fail();
    buzz(40);
    track('game_over', { app: APP, score: 0, cause: reason });
    renderLive();
    renderResult();
    renderAnalysis();
    renderHud();
    requestDraw();
  }

  /* ---------- rendering ---------- */
  function layout() {
    var rect = board.getBoundingClientRect();
    var size = Math.max(1, Math.round(rect.width));
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    S.cssSize = size;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr * size / SZ, 0, 0, dpr * size / SZ, 0, 0);
    draw();
  }

  function requestDraw() {
    if (S.raf) return;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    S.raf = raf(function () { S.raf = 0; draw(); });
  }

  function strokeSeg(a, b, color, width) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  /* golden/mint neon glow under a run of near-perfect segments */
  function strokeGlowRun(run) {
    if (!run.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255, 200, 40, .95)';
    ctx.shadowBlur = 18;
    ctx.lineWidth = STROKE + 12;
    ctx.strokeStyle = 'rgba(255, 210, 63, .58)';
    ctx.beginPath();
    ctx.moveTo(run[0].a.x, run[0].a.y);
    for (var i = 0; i < run.length; i++) ctx.lineTo(run[i].b.x, run[i].b.y);
    ctx.stroke();
    ctx.restore();
  }

  /* a wide colour under the analysed best/worst sector */
  function strokeSectorUnderlay(idx, color, width, blur) {
    if (idx < 0 || S.pts.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    if (blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
    ctx.beginPath();
    for (var i = 1; i < S.pts.length; i++) {
      var a = S.pts[i - 1], b = S.pts[i];
      var ang = Math.atan2((a.y + b.y) / 2 - CY, (a.x + b.x) / 2 - CX);
      if (sectorIndex(ang) === idx) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  /* mint dashed circle at the mean radius: the "perfect reference" to compare against */
  function drawReference(R) {
    if (!(R > 0)) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, R, 0, FULL);
    ctx.lineWidth = STROKE + 22;
    ctx.strokeStyle = 'rgba(0, 160, 142, .09)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CX, CY, R, 0, FULL);
    ctx.setLineDash([18, 15]);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0, 160, 142, .9)';
    ctx.stroke();
    ctx.restore();
  }

  function drawZoneMarkers(a) {
    if (!a) return;
    var order = [a.best, a.worst];
    for (var k = 0; k < order.length; k++) {
      var idx = order[k];
      if (idx < 0) continue;
      if (k === 1 && idx === a.best) continue;
      var sec = a.sectors[idx];
      if (!sec || sec.len <= 0) continue;
      var ang = idx * (FULL / ZONE_COUNT);
      var meanR = sec.rl / sec.len;
      var px = CX + Math.cos(ang) * meanR;
      var py = CY + Math.sin(ang) * meanR;
      if (k === 1) {
        var rx = CX + Math.cos(ang) * S.R;
        var ry = CY + Math.sin(ang) * S.R;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(196, 17, 79, .85)';
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, k === 0 ? 14 : 13, 0, FULL);
      ctx.fillStyle = k === 0 ? '#ffd23f' : '#ff3d7f';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1d2433';
      ctx.stroke();
      ctx.restore();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, SZ, SZ);
    var pts = S.pts;
    var R = S.sumL > 0 ? S.sumRL / S.sumL : 0;
    var done = S.state === 'over' && S.reason === 'done' && S.R > 0;

    /* the ideal reference circle, after a finished try */
    if (done) drawReference(S.R);

    /* the stroke, coloured by how far each segment strays from the mean */
    if (pts.length > 1) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var isFail = S.state === 'over' && S.reason !== 'done';

      if (done && S.analysis) {
        strokeSectorUnderlay(S.analysis.best, 'rgba(255, 204, 51, .88)', STROKE + 16, 12);
        if (S.analysis.worst !== S.analysis.best && S.analysis.worst >= 0) {
          strokeSectorUnderlay(S.analysis.worst, 'rgba(255, 61, 127, .42)', STROKE + 14, 0);
        }
      }

      var run = [];
      var flushRun = function () {
        if (!run.length) return;
        strokeGlowRun(run);
        for (var k = 0; k < run.length; k++) strokeSeg(run[k].a, run[k].b, run[k].c, STROKE);
        run = [];
      };

      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i];
        var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        var r = Math.hypot(mx - CX, my - CY);
        var err = R > 0 ? Math.abs(r - R) / R : 0;
        var q = segQ(err);
        if (!isFail && q >= PERFECT_Q) {
          run.push({ a: a, b: b, c: segColor(err) });
        } else {
          flushRun();
          strokeSeg(a, b, isFail ? '#9aa1ad' : segColor(err), STROKE);
        }
      }
      flushRun();

      if (done && S.analysis) drawZoneMarkers(S.analysis);
    }

    /* the dot: a pink ring and an ink centre */
    ctx.beginPath();
    ctx.arc(CX, CY, 22, 0, FULL);
    ctx.fillStyle = 'rgba(255, 61, 127, .16)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ff3d7f';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CX, CY, 9, 0, FULL);
    ctx.fillStyle = '#1d2433';
    ctx.fill();

    /* where the "too close" line is, while drawing */
    if (S.state === 'draw') {
      ctx.save();
      ctx.setLineDash([6, 10]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 61, 127, .35)';
      ctx.beginPath();
      ctx.arc(CX, CY, CLOSE, 0, FULL);
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderLiveState() {
    if (!liveStateEl) return;
    if (S.state !== 'draw' || S.live === null) {
      liveStateEl.hidden = true;
      S.liveKey = '';
      return;
    }
    var prog = Math.max(0, Math.min(1, S.maxProg / FULL));
    var key;
    if (prog >= 0.5 && S.best > 0 && S.live >= S.best && S.live >= 500) key = 'record';
    else if (S.live >= 950) key = 'perfect';
    else if (S.live >= 900) key = 'great';
    else if (S.live >= 780) key = 'good';
    else key = 'bent';

    if (key !== S.liveKey) {
      S.liveKey = key;
      liveStateEl.className = 'live-state live-state--' + key;
      liveStateEl.textContent = t('live.' + key);
      liveStateEl.hidden = false;
      var now = Date.now();
      if (Sfx && Sfx.zone && (key === 'perfect' || key === 'record') && prog >= 0.15 && now - S.lastZoneAt > 1100) {
        S.lastZoneAt = now;
        Sfx.zone(key);
      }
    }
  }

  function renderLive() {
    if (S.state === 'draw' && S.live !== null) {
      liveEl.textContent = pct(S.live) + '%';
      liveEl.style.color = scoreColor(S.live);
      liveEl.hidden = false;
    } else if (S.state === 'over' && S.reason === 'done') {
      liveEl.textContent = pct(S.score) + '%';
      liveEl.style.color = scoreColor(S.score);
      liveEl.hidden = false;
    } else if (S.state === 'over') {
      liveEl.textContent = pct(S.partial) + '%';
      liveEl.style.color = 'var(--bad)';
      liveEl.hidden = false;
    } else {
      liveEl.hidden = true;
    }
    renderLiveState();
    if (hintEl) hintEl.hidden = S.state !== 'ready';
  }

  function positionCallout(el, idx, a) {
    if (!el) return;
    el.hidden = false;
    var sec = a.sectors[idx];
    var meanR = sec && sec.len > 0 ? sec.rl / sec.len : S.R;
    var ang = idx * (FULL / ZONE_COUNT);
    var rr = meanR + 88;
    if (rr > 430) rr = Math.max(160, meanR - 98);
    var x = CX + Math.cos(ang) * rr;
    var y = CY + Math.sin(ang) * rr;
    x = Math.max(145, Math.min(855, x));
    y = Math.max(135, Math.min(865, y));
    el.style.left = (x / 10) + '%';
    el.style.top = (y / 10) + '%';
  }

  function renderAnalysis() {
    var a = (S.state === 'over' && S.reason === 'done') ? S.analysis : null;
    if (!a || a.best < 0) {
      if (analysisBox) analysisBox.hidden = true;
      if (calloutBest) calloutBest.hidden = true;
      if (calloutWorst) calloutWorst.hidden = true;
      return;
    }
    var bz = t('zone.' + a.best), wz = t('zone.' + a.worst);
    if (analysisBox) analysisBox.hidden = false;
    if (bestZoneEl) bestZoneEl.textContent = bz;
    if (worstZoneEl) worstZoneEl.textContent = wz;
    if (bestDevEl) bestDevEl.textContent = t('analysis.dev', { v: (a.bestErr * 100).toFixed(1) });
    if (worstDevEl) worstDevEl.textContent = t('analysis.dev', { v: (a.worstErr * 100).toFixed(1) });
    var tight = a.worstErr * 100 < 0.5;
    if (calloutBestTag) calloutBestTag.textContent = t('analysis.bestShort');
    if (calloutWorstTag) calloutWorstTag.textContent = t(tight ? 'analysis.worstShortOk' : 'analysis.worstShort');
    if (calloutBestZone) calloutBestZone.textContent = bz;
    if (calloutWorstZone) calloutWorstZone.textContent = wz;
    if (analysisBox) analysisBox.classList.toggle('is-tight', tight);
    if (calloutWorst) calloutWorst.classList.toggle('is-tight', tight);
    positionCallout(calloutBest, a.best, a);
    positionCallout(calloutWorst, a.worst, a);
    if (calloutWorst) calloutWorst.hidden = (a.worst === a.best);
  }

  /* score counts up once, right after a finished circle (not on language re-render) */
  function countUpScore(target) {
    if (reduceMotion || !window.requestAnimationFrame) return;
    var start = 0;
    function step(now) {
      if (!start) start = now;
      var p = Math.min(1, (now - start) / COUNT_MS);
      resultScore.textContent = pct(Math.round(target * (1 - Math.pow(1 - p, 3)))) + '%';
      if (p < 1) S.countRaf = window.requestAnimationFrame(step);
    }
    resultScore.textContent = pct(0) + '%';
    S.countRaf = window.requestAnimationFrame(step);
  }

  function renderResult() {
    if (window.cancelAnimationFrame) window.cancelAnimationFrame(S.countRaf);
    resultPanel.hidden = false;
    resultPanel.classList.toggle('is-fail', S.reason !== 'done');
    if (S.reason === 'done') {
      resultScore.textContent = pct(S.score) + '%';
      resultScore.style.color = scoreColor(S.score);
      resultGrade.textContent = t(gradeKey(S.score));
      var rk = rankKey(S.score);
      if (rankBadge) {
        rankBadge.textContent = t(rk);
        rankBadge.className = 'rank-badge rank-badge--' + rk.split('.')[1];
        rankBadge.hidden = false;
      }
      if (comboBadge) {
        comboBadge.hidden = S.combo < 2;
        if (S.combo >= 2) comboBadge.textContent = t('result.combo', { n: S.combo });
        comboBadge.classList.toggle('is-hot', S.combo >= 3);
      }
      liveText.textContent = t('a11y.done', { score: pct(S.score) });
      shareBtn.hidden = false;
    } else {
      resultScore.textContent = pct(S.partial) + '%';
      resultScore.style.color = 'var(--bad)';
      resultGrade.textContent = t('fail.title') + ' ' + t('fail.' + S.reason);
      if (rankBadge) rankBadge.hidden = true;
      if (comboBadge) comboBadge.hidden = true;
      liveText.textContent = t('a11y.fail', { score: pct(S.partial), why: t('fail.' + S.reason) });
      shareBtn.hidden = true;
    }
    resultBest.textContent = S.best > 0 ? t('result.best', { best: pct(S.best) }) : t('result.noBest');
    newBestBadge.hidden = !S.newBest;
    if (S.vs && S.reason === 'done') {
      resultVs.hidden = false;
      resultVs.textContent = S.score > S.vs
        ? t('vs.win', { vs: pct(S.vs) })
        : (S.score === S.vs ? t('vs.tie', { vs: pct(S.vs) }) : t('vs.lose', { vs: pct(S.vs), gap: pct(S.vs - S.score) }));
      resultVs.classList.toggle('is-win', S.score > S.vs);
    } else {
      resultVs.hidden = true;
    }
  }

  function renderHud() {
    bestVal.textContent = S.best > 0 ? pct(S.best) + '%' : '—';
    playsVal.textContent = String(S.plays);
    n90Val.textContent = String(S.n90);
    if (comboVal) comboVal.textContent = String(S.combo);
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', S.muted ? 'false' : 'true');
      soundBtn.setAttribute('aria-label', S.muted ? t('a11y.soundOn') : t('a11y.soundOff'));
      soundBtn.classList.toggle('is-muted', S.muted);
    }
    if (vsBanner) {
      vsBanner.hidden = !S.vs;
      if (S.vs) vsBanner.textContent = t('vs.banner', { vs: pct(S.vs) });
    }
  }

  /* ---------- celebration: confetti, impact, stamp ---------- */
  function confetti(count) {
    if (reduceMotion || !confettiEl) return;
    clearConfetti();
    var colors = ['#ff3d7f', '#ffd23f', '#00b39f', '#3d7bff', '#ff8a3d'];
    var total = count || 28;
    for (var i = 0; i < total; i++) {
      var s = document.createElement('i');
      s.style.left = (6 + Math.random() * 88) + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.25) + 's';
      s.style.setProperty('--dx', ((Math.random() - 0.5) * 150) + 'px');
      s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      if (i % 3 === 0) { s.style.width = '8px'; s.style.height = '8px'; s.style.borderRadius = '50%'; }
      confettiEl.appendChild(s);
    }
    setTimeout(clearConfetti, 1900);
  }
  function clearConfetti() { if (confettiEl) confettiEl.textContent = ''; }

  function impactFx(record, flash) {
    if (!board) return;
    board.classList.remove('is-impact', 'is-record');
    void board.offsetWidth;
    board.classList.add('is-impact');
    if (record) board.classList.add('is-record');
    if (flash && flashEl && !reduceMotion) {
      flashEl.classList.remove('is-on');
      void flashEl.offsetWidth;
      flashEl.classList.add('is-on');
      clearTimeout(S.flashTimer);
      S.flashTimer = setTimeout(function () { if (flashEl) flashEl.classList.remove('is-on'); }, 680);
    }
    clearTimeout(S.fxTimer);
    S.fxTimer = setTimeout(function () { board.classList.remove('is-impact', 'is-record'); }, 640);
  }

  function recordBurstFx() {
    if (!recordBurst || reduceMotion) return;
    recordBurst.textContent = t('result.newBest');
    recordBurst.hidden = false;
    recordBurst.classList.remove('is-on');
    void recordBurst.offsetWidth;
    recordBurst.classList.add('is-on');
    clearTimeout(S.burstTimer);
    S.burstTimer = setTimeout(function () {
      recordBurst.hidden = true;
      recordBurst.classList.remove('is-on');
    }, 1500);
  }

  function clearFx() {
    clearTimeout(S.fxTimer); clearTimeout(S.burstTimer); clearTimeout(S.flashTimer);
    S.fxTimer = S.burstTimer = S.flashTimer = 0;
    if (board) board.classList.remove('is-impact', 'is-record');
    if (flashEl) flashEl.classList.remove('is-on');
    if (recordBurst) { recordBurst.hidden = true; recordBurst.classList.remove('is-on'); }
  }

  /* ---------- input ---------- */
  var pointerId = null;

  function toLogical(e) {
    var rect = canvas.getBoundingClientRect();
    var w = rect.width || 1, h = rect.height || 1;
    return {
      x: (e.clientX - rect.left) / w * SZ,
      y: (e.clientY - rect.top) / h * SZ,
      t: (window.performance && performance.now) ? performance.now() : Date.now()
    };
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (S.state === 'idle') return;
    if (S.state === 'draw') return;
    if (S.state === 'over' && Date.now() - S.overAt < AGAIN_MS) return;
    if (e.button !== undefined && e.button > 0) return;
    e.preventDefault();
    pointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
    if (Sfx) Sfx.unlock();
    beginStroke(toLogical(e));
  });

  canvas.addEventListener('pointermove', function (e) {
    if (S.state !== 'draw' || e.pointerId !== pointerId) return;
    e.preventDefault();
    var list = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : null;
    if (list && list.length) {
      for (var i = 0; i < list.length && S.state === 'draw'; i++) moveStroke(toLogical(list[i]));
    } else {
      moveStroke(toLogical(e));
    }
  });

  function release(e) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    endStroke();
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  function goReady() {
    clearFx();
    clearConfetti();
    setPlaying(true);
    S.state = 'ready';
    S.pts = [];
    S.live = null;
    S.reason = '';
    S.analysis = null;
    S.liveKey = '';
    ovStart.classList.add('hidden');
    resultPanel.hidden = true;
    board.classList.remove('is-over', 'is-fail', 'is-drawing');
    if (Sfx) Sfx.unlock();
    renderLive();
    renderAnalysis();
    requestDraw();
  }

  startBtn.addEventListener('click', function () {
    goReady();
    track('game_start', { app: APP, vs: S.vs ? 1 : 0 });
  });
  againBtn.addEventListener('click', function () {
    goReady();
    track('game_start', { app: APP, vs: S.vs ? 1 : 0, again: 1 });
  });

  if (soundBtn) {
    soundBtn.addEventListener('click', function () {
      S.muted = !S.muted;
      if (Sfx) { Sfx.unlock(); Sfx.setMuted(S.muted); }
      save();
      renderHud();
    });
  }

  /* ---------- share: a dare link with my score ---------- */
  function shareUrl(withScore) {
    var base;
    try { base = window.location.origin + window.location.pathname; }
    catch (e) { base = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/10-perfect-circle/'; }
    return withScore ? base + '?vs=' + S.score : base;
  }

  function shareResult() {
    if (S.reason !== 'done') return;
    var url = shareUrl(true);
    var text = t('share.text', { score: pct(S.score), grade: t(gradeKey(S.score)) });
    var done = function (method) {
      var old = shareBtn.textContent;
      if (method === 'clipboard') {
        shareBtn.textContent = t('copied');
        setTimeout(function () { shareBtn.textContent = old; }, 1600);
      }
      track('share_result', { app: APP, method: method, score: S.score / 10 });
    };
    if (navigator.share && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
      navigator.share({ title: t('doc.title'), text: text, url: url })
        .then(function () { done('share_link'); }, function () { /* the user closed the sheet */ });
      return;
    }
    var full = text + ' ' + url;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(function () { done('clipboard'); }, function () { fallbackCopy(full, done); });
    } else {
      fallbackCopy(full, done);
    }
  }

  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done('clipboard');
    } catch (e) { /* nothing else to try; the score stays on screen */ }
  }

  shareBtn.addEventListener('click', shareResult);

  /* ---------- QA hook (no visible UI) ---------- */
  function syntheticCircle(o) {
    o = o || {};
    var r = o.r === undefined ? 300 : Number(o.r);
    var n = o.n || 240;
    var turns = o.turns === undefined ? 1.1 : Number(o.turns);
    var dir = o.dir === -1 ? -1 : 1;
    var sx = o.sx || 1, sy = o.sy || 1;
    var cx = o.cx === undefined ? CX : Number(o.cx);
    var cy = o.cy === undefined ? CY : Number(o.cy);
    var ms = o.ms === undefined ? 1500 : Number(o.ms);
    var a0 = o.a0 || 0;
    var noise = o.noise || 0;
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; }
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var a = a0 + dir * FULL * turns * i / n;
      var rr = r * (1 + noise * rnd());
      pts.push([cx + Math.cos(a) * rr * sx, cy + Math.sin(a) * rr * sy, ms * i / n]);
    }
    return pts;
  }

  window.__circle = {
    get state() { return S.state; },
    get live() { return S.live === null ? null : S.live / 10; },
    get score() { return S.score === null ? null : S.score / 10; },
    get partial() { return S.partial / 10; },
    get reason() { return S.reason; },
    get best() { return S.best / 10; },
    get plays() { return S.plays; },
    get n90() { return S.n90; },
    get combo() { return S.combo; },
    get maxCombo() { return S.maxCombo; },
    get radius() { return Math.round(S.R); },
    get turn() { return Math.round(Math.abs(S.angle) / FULL * 360); },
    get points() { return S.pts.length; },
    get vs() { return S.vs / 10; },
    get newBest() { return S.newBest; },
    get liveState() { return S.liveKey; },
    get analysis() { return S.analysis; },
    ready: function () { goReady(); return S.state; },
    /* stroke(points, release): points = [[x, y, ms], ...] in board units
       (0..1000, dot at 500,500); runs one whole stroke synchronously */
    stroke: function (points, release) {
      if (S.state === 'idle') goReady();
      if (!points || !points.length) return S.state;
      var t0 = 100000 + Math.random();
      var p0 = points[0];
      beginStroke({ x: p0[0], y: p0[1], t: t0 + (p0[2] || 0) });
      for (var i = 1; i < points.length && S.state === 'draw'; i++) {
        var p = points[i];
        moveStroke({ x: p[0], y: p[1], t: t0 + (p[2] === undefined ? i * 6 : p[2]) });
      }
      if (release !== false) endStroke();
      draw();
      return S.state;
    },
    /* circle(opts): a generated stroke; opts r, n, turns, dir, sx, sy, cx, cy, ms, a0, noise */
    circle: function (o) {
      var pts = syntheticCircle(o);
      this.stroke(pts, !(o && o.hold));
      return { state: S.state, score: this.score, reason: S.reason };
    },
    points3: syntheticCircle,
    reset: function () {
      setPlaying(false);
      clearFx();
      clearConfetti();
      S.state = 'idle';
      S.pts = [];
      S.live = null;
      S.score = null;
      S.reason = '';
      S.analysis = null;
      S.liveKey = '';
      S.overAt = 0;
      ovStart.classList.remove('hidden');
      resultPanel.hidden = true;
      board.classList.remove('is-over', 'is-fail', 'is-drawing');
      renderLive();
      renderAnalysis();
      renderHud();
      draw();
      return true;
    }
  };

  /* ---------- boot ---------- */
  load();
  S.vs = readVs();
  renderHud();
  renderLive();
  renderAnalysis();
  layout();
  window.addEventListener('resize', layout);
  if (window.ResizeObserver) {
    try { new ResizeObserver(layout).observe(board); } catch (e) { /* resize event still works */ }
  }
  if (I18N && I18N.onChange) {
    I18N.onChange(function () {
      S.liveKey = '';
      renderHud();
      renderLive();
      if (S.state === 'over') {
        renderResult();
        renderAnalysis();
      }
    });
  }
})();
