/* MonoMint · NO.10 완벽한 원 그리기 — Game logic (v1.1.0)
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
  var AGAIN_MS = 350;          // a board tap starts a new try only this long after the result

  /* ---------- DOM ---------- */
  var board = document.getElementById('board');
  var canvas = document.getElementById('paper');
  var ctx = canvas.getContext('2d');
  var liveEl = document.getElementById('liveVal');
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
  var againBtn = document.getElementById('againBtn');
  var shareBtn = document.getElementById('shareBtn');
  var bestVal = document.getElementById('bestVal');
  var playsVal = document.getElementById('playsVal');
  var n90Val = document.getElementById('n90Val');
  var soundBtn = document.getElementById('soundBtn');
  var confettiEl = document.getElementById('confetti');
  var liveText = document.getElementById('liveText');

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
    muted: false,
    vs: 0,                  // a friend's score from ?vs= (tenths), 0 = none
    newBest: false,
    overAt: 0,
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
      S.muted = !!raw.muted;
    }
    if (Sfx) Sfx.setMuted(S.muted);
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ best: S.best, plays: S.plays, n90: S.n90, muted: S.muted }));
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

  /* a segment's colour: green where its radius matches the mean, through
     amber to a deep pink where it strays. Dark enough to read on paper. */
  function segColor(err) {
    var q = Math.max(0, Math.min(1, 1 - K * err * 1.6));
    var hue = Math.round(338 + q * 142) % 360;   // 338 pink → 120 green (via 0/40 orange)
    return 'hsl(' + hue + ', 82%, ' + (q > .6 ? 36 : 46) + '%)';
  }

  function scoreColor(tenths) {
    if (tenths >= 900) return 'var(--good)';
    if (tenths >= 700) return 'var(--mid)';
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

  /* ---------- the stroke ---------- */
  function beginStroke(p) {
    clearConfetti();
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
    resultPanel.hidden = true;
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
    save();

    board.classList.remove('is-drawing');
    board.classList.add('is-over');
    if (Sfx) Sfx.finish(S.score);
    buzz(S.newBest ? [30, 50, 30, 50, 60] : S.score >= 900 ? [20, 40, 40] : 25);
    if (S.newBest && S.plays > 1) confetti();
    track('game_over', { app: APP, score: S.score / 10, cause: 'done' });
    renderLive();
    renderResult();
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
    board.classList.remove('is-drawing');
    board.classList.add('is-over', 'is-fail');
    if (Sfx) Sfx.fail();
    buzz(40);
    track('game_over', { app: APP, score: 0, cause: reason });
    renderLive();
    renderResult();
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

  function draw() {
    ctx.clearRect(0, 0, SZ, SZ);

    /* the ideal circle, after a finished try */
    if (S.state === 'over' && S.reason === 'done' && S.R > 0) {
      ctx.save();
      ctx.setLineDash([18, 16]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(29, 36, 51, .32)';
      ctx.beginPath();
      ctx.arc(CX, CY, S.R, 0, FULL);
      ctx.stroke();
      ctx.restore();
    }

    /* the stroke, coloured by how far each segment strays from the mean */
    var pts = S.pts;
    if (pts.length > 1) {
      var R = S.sumL > 0 ? S.sumRL / S.sumL : 0;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      /* a soft marker shadow first, then the ink */
      ctx.lineWidth = STROKE + 10;
      ctx.strokeStyle = 'rgba(255, 214, 64, .28)';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
      ctx.stroke();

      ctx.lineWidth = STROKE;
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i];
        var r = Math.hypot((a.x + b.x) / 2 - CX, (a.y + b.y) / 2 - CY);
        var err = R > 0 ? Math.abs(r - R) / R : 0;
        ctx.strokeStyle = (S.state === 'over' && S.reason !== 'done') ? '#9aa1ad' : segColor(err);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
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
    if (hintEl) hintEl.hidden = S.state !== 'ready';
  }

  function renderResult() {
    resultPanel.hidden = false;
    resultPanel.classList.toggle('is-fail', S.reason !== 'done');
    if (S.reason === 'done') {
      resultScore.textContent = pct(S.score) + '%';
      resultScore.style.color = scoreColor(S.score);
      resultGrade.textContent = t(gradeKey(S.score));
      liveText.textContent = t('a11y.done', { score: pct(S.score) });
      shareBtn.hidden = false;
    } else {
      resultScore.textContent = pct(S.partial) + '%';
      resultScore.style.color = 'var(--bad)';
      resultGrade.textContent = t('fail.title') + ' ' + t('fail.' + S.reason);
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

  /* ---------- new-best confetti (CSS only, a few dozen spans) ---------- */
  function confetti() {
    if (reduceMotion || !confettiEl) return;
    clearConfetti();
    var colors = ['#ff3d7f', '#ffd23f', '#00b39f', '#3d7bff', '#ff8a3d'];
    for (var i = 0; i < 28; i++) {
      var s = document.createElement('i');
      s.style.left = (8 + Math.random() * 84) + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.25) + 's';
      s.style.setProperty('--dx', ((Math.random() - 0.5) * 140) + 'px');
      s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      confettiEl.appendChild(s);
    }
    setTimeout(clearConfetti, 1800);
  }
  function clearConfetti() { if (confettiEl) confettiEl.textContent = ''; }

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
    S.state = 'ready';
    S.pts = [];
    S.live = null;
    S.reason = '';
    ovStart.classList.add('hidden');
    resultPanel.hidden = true;
    board.classList.remove('is-over', 'is-fail', 'is-drawing');
    clearConfetti();
    if (Sfx) Sfx.unlock();
    renderLive();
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
    get radius() { return Math.round(S.R); },
    get turn() { return Math.round(Math.abs(S.angle) / FULL * 360); },
    get points() { return S.pts.length; },
    get vs() { return S.vs / 10; },
    get newBest() { return S.newBest; },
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
      S.state = 'idle';
      S.pts = [];
      S.live = null;
      S.score = null;
      S.reason = '';
      ovStart.classList.remove('hidden');
      resultPanel.hidden = true;
      board.classList.remove('is-over', 'is-fail', 'is-drawing');
      renderLive();
      draw();
      return true;
    }
  };

  /* ---------- boot ---------- */
  load();
  S.vs = readVs();
  renderHud();
  renderLive();
  layout();
  window.addEventListener('resize', layout);
  if (window.ResizeObserver) {
    try { new ResizeObserver(layout).observe(board); } catch (e) { /* resize event still works */ }
  }
  if (I18N && I18N.onChange) {
    I18N.onChange(function () {
      renderHud();
      if (S.state === 'over') renderResult();
    });
  }
})();
