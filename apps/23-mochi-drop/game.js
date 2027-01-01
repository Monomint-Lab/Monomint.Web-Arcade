/* 23 모찌 배달 (Mochi Drop) v0.4.0 — 화면·입력·연출·저장
 * 물리는 physics.js(MochiPhysics), 판은 levels.js(MochiLevels). 이 파일은 그림과 손맛만 담당한다.
 * v0.1.1: 고양이 입 벌리기 기대감(cat-anticipate) · 절단 히트스톱/스파크 · 별 획득 금빛 파동 ·
 * 15/15 전관왕 색종이·하트 축포 + 결과 복사 버튼.
 * v0.4.0: 인게임 배경을 오프닝과 이어지는 해변 베이커리 창가로(하늘 워시·구름·커튼·도일리·파도),
 *   황동·원목 핀, 금빛 후광 고리·별. 물리·판·저장 규칙은 그대로.
 */
(function () {
  'use strict';

  const P = window.MochiPhysics;
  const LEVELS = window.MochiLevels.LEVELS;
  const W = P.CFG.W, H = P.CFG.H;
  const SAVE_KEY = 'mm.kit.23-mochi-drop.v1';

  const SKINS = [
    { id: 'strawberry', file: 'img/mochi-strawberry.webp', need: 0 },
    { id: 'matcha', file: 'img/mochi-matcha.webp', need: 3 },
    { id: 'sesame', file: 'img/mochi-sesame.webp', need: 6 },
    { id: 'yuzu', file: 'img/mochi-yuzu.webp', need: 9 }
  ];
  const CAT_FILES = { wait: 'img/cat-wait.webp', yum: 'img/cat-yum.webp', win: 'img/cat-win.webp', sad: 'img/cat-sad.webp' };

  // ───────────────────────── DOM ─────────────────────────
  const $ = function (id) { return document.getElementById(id); };
  const cv = $('cv'), ctx = cv.getContext('2d');
  const boardEl = $('board');
  const elMenu = $('menu'), elResult = $('result'), elToast = $('toast');
  const elLevelList = $('levelList'), elSkinList = $('skinList'), elRailTotal = $('railTotal');
  const elStripLv = $('stripLv'), elHudStars = $('hudStars'), elRetie = $('retieBadge'), elRetieCount = $('retieCount');
  const elResKicker = $('resKicker'), elResTitle = $('resTitle'), elResStars = $('resStars'), elResLine = $('resLine');
  const elResRetry = $('resRetryBtn'), elResNext = $('resNextBtn');
  const elResCard = elResult.querySelector('.result-card');
  const elResMaster = $('resMaster'), elResShare = $('resShareBtn'), elResFx = $('resFx');
  const elFootTip = $('footTip'), elMenuStars = $('menuStars'), elStartBtn = $('startBtn');
  const elSnd = $('sndBtn'), elSheetBack = $('sheetBack');
  const railL = $('levelRail'), railR = $('skinRail');

  // ───────────────────────── 언어 ─────────────────────────
  let lang = 'ko';
  function i18nT(key, vars) {
    try { if (window.MonoMintI18n) return window.MonoMintI18n.t(key, vars); } catch (e) {}
    const d = window.MM_I18N && (window.MM_I18N[lang] || window.MM_I18N.ko);
    return (d && d[key]) || key;
  }

  // ───────────────────────── 저장 ─────────────────────────
  let save = { v: 1, stars: {}, skin: 'strawberry', sound: true };
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          save.stars = (o.stars && typeof o.stars === 'object') ? o.stars : {};
          save.skin = SKINS.some(function (s) { return s.id === o.skin; }) ? o.skin : 'strawberry';
          save.sound = o.sound !== false;
        }
      }
    } catch (e) {}
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function totalStars() { let n = 0; for (let i = 0; i < LEVELS.length; i++) n += Math.min(3, +save.stars[LEVELS[i].id] || 0); return n; }
  function levelUnlocked(i) { return i === 0 || (+save.stars[LEVELS[i - 1].id] || 0) > 0; }
  function skinUnlocked(sk) { return totalStars() >= sk.need; }
  function skinById(id) { return SKINS.find(function (s) { return s.id === id; }) || SKINS[0]; }

  // ───────────────────────── 이미지 ─────────────────────────
  const IMG = {};
  const IMG_SRC = {};
  SPRITES_FOR_EACH(function (name, src) { IMG_SRC[name] = src; });
  function SPRITES_FOR_EACH(cb) {
    Object.keys(CAT_FILES).forEach(function (k) { cb('cat-' + k, CAT_FILES[k]); });
    SKINS.forEach(function (s) { cb(s.id, s.file); });
  }
  function loadImages() {
    return Promise.all(Object.keys(IMG_SRC).map(function (k) {
      return new Promise(function (res) {
        const im = new Image();
        im.onload = function () { IMG[k] = im; res(); };
        im.onerror = function () { res(); };
        im.src = IMG_SRC[k];
      });
    }));
  }

  // ───────────────────────── 상태 ─────────────────────────
  let cur = 0;
  let world = null;
  let mode = 'menu';           // menu | play | win | lose
  let clock = 0, acc = 0, lastTs = 0;
  let particles = [], blade = [], trail = [];
  let shake = 0, flash = 0, flashHue = 0;
  let catExpr = 'wait', catBounce = 0, mochiSquish = 0, mochiGone = false;
  let resultTimer = 0, pendingResult = null;
  let winAnim = 0, loseShake = 0;
  let toastTimer = 0;
  let swiping = false, swipeStart = 0, lastPt = null, swipeStartPt = null;
  let starsShown = 0;
  let hintAlpha = 1;
  // v0.1.1 손맛·생동감 상태
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let hitstop = 0;                 // 칼날 절단 순간 2~3프레임 미세 정지
  let cutFlash = null;             // { x, y, ang, t } 절단 섬광
  let mochiSq = 0, mochiSqV = 0;   // 모찌 말랑 스쿼시/스트레치 스프링
  let mochiGlow = 0;               // 별 획득 금빛 반짝
  let catAnticipate = 0;           // 고양이 입 벌리기 기대감 0~1
  let catAntTimer = 0, catAntKind = 0, catNoticed = false;
  let lastSwipeAng = 0;
  let hudStarsOn = 0;
  let shareTimer = null;
  // v0.2.0 손맛 고치기
  const TAP_SLOP = 12;             // 이만큼(px)까지 흔들려도 탭으로 본다
  const RING_SLOW = 0.4;           // 고리에 묶을 수 있는 동안의 시간 빠르기
  let slow = 1;                    // 지금 시간 빠르기 (1 = 보통)
  let swipeCuts = 0, downClient = null;
  let stillT = 0, stillPeak = 0, everMoved = false; // 막힌 판 감지

  // ───────────────────────── 캔버스 크기 ─────────────────────────
  let viewScaleX = 1, viewScaleY = 1;
  function resize() {
    const rect = boardEl.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(120, Math.round(rect.width * dpr));
    const h = Math.max(180, Math.round(rect.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    viewScaleX = cv.width / W; viewScaleY = cv.height / H;
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(boardEl);
  window.addEventListener('resize', resize);

  // ───────────────────────── 정적 배경 (한 번만 그림) ─────────────────────────
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = W; bgCanvas.height = H;
  const bgTint = { img: null, ready: false };

  // 원화의 한 부분을 아주 작게 줄였다가 다시 키워 그리는 소프트 워시(흐림) — ctx.filter 없이 모든 브라우저에서 동작
  function blurredCrop(im, sx, sy, sw, sh, dw, dh, blurScale) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(dw / blurScale));
    c.height = Math.max(2, Math.round(dh / blurScale));
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    const sAsp = sw / sh, dAsp = dw / dh;
    let cx = sx, cy = sy, cw = sw, ch = sh;
    if (sAsp > dAsp) { cw = sh * dAsp; cx = sx + (sw - cw) / 2; }
    else { ch = sw / dAsp; cy = sy + (sh - ch) / 2; }
    x.drawImage(im, cx, cy, cw, ch, 0, 0, c.width, c.height);
    return c;
  }

  function paintBackground() {
    const b = bgCanvas.getContext('2d');
    b.clearRect(0, 0, W, H);
    // 따뜻한 크림 종이
    const g = b.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fff8ea'); g.addColorStop(0.55, '#fdeed4'); g.addColorStop(1, '#f7e2bd');
    b.fillStyle = g; b.fillRect(0, 0, W, H);

    // ── 창 너머 해변 하늘 워시 — 오프닝 원화(opening-bg.webp)의 하늘·바다·창가 부분을 흐리게 ──
    if (bgTint.ready) {
      const wash = document.createElement('canvas'); wash.width = W; wash.height = 690;
      const wx = wash.getContext('2d');
      wx.imageSmoothingEnabled = true; wx.imageSmoothingQuality = 'high';
      const sky = blurredCrop(bgTint.img, 110, 16, 646, 640, W, 690, 34);
      wx.globalAlpha = 0.58;
      wx.drawImage(sky, 0, 0, W, 690);
      wx.globalAlpha = 1;
      // 하늘빛이 아래로 잦아들며 크림빛 벽으로 (투명도 페이드 — 이음새 없음)
      wx.globalCompositeOperation = 'destination-out';
      const fade = wx.createLinearGradient(0, 24, 0, 684);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(0.4, 'rgba(0,0,0,.30)');
      fade.addColorStop(0.78, 'rgba(0,0,0,.84)');
      fade.addColorStop(1, 'rgba(0,0,0,1)');
      wx.fillStyle = fade; wx.fillRect(0, 0, W, 690);
      b.drawImage(wash, 0, 0);
    }

    // ── 은은한 수채화 구름 (창 너머) ──
    function puffCloud(cx, cy, s, a) {
      const cg = b.createRadialGradient(cx, cy, 6, cx, cy, 140 * s);
      cg.addColorStop(0, 'rgba(255,255,255,' + a + ')');
      cg.addColorStop(0.5, 'rgba(255,252,244,' + (a * 0.55) + ')');
      cg.addColorStop(1, 'rgba(255,250,236,0)');
      b.fillStyle = cg;
      b.beginPath(); b.ellipse(cx, cy, 172 * s, 84 * s, 0, 0, Math.PI * 2); b.fill();
    }
    puffCloud(140, 200, 1.05, 0.42); puffCloud(250, 244, 0.78, 0.32); puffCloud(46, 268, 0.74, 0.3);
    puffCloud(770, 168, 1.1, 0.4); puffCloud(672, 212, 0.74, 0.3); puffCloud(850, 250, 0.66, 0.28);
    puffCloud(468, 300, 0.82, 0.24); puffCloud(560, 368, 0.62, 0.2);

    // ── 창가의 시어 커튼 (위 양 모서리 — 플레이 영역은 비워 둔다) ──
    function curtain(flip) {
      b.save();
      if (flip) { b.translate(W, 0); b.scale(-1, 1); }
      b.beginPath();
      b.moveTo(-4, 42);
      b.lineTo(104, 42);
      b.bezierCurveTo(100, 128, 72, 214, 40, 306);
      b.bezierCurveTo(28, 326, 8, 332, -4, 322);
      b.closePath();
      const cg = b.createLinearGradient(0, 42, 96, 310);
      cg.addColorStop(0, 'rgba(255,251,240,.95)');
      cg.addColorStop(0.5, 'rgba(255,244,224,.84)');
      cg.addColorStop(1, 'rgba(248,226,192,.66)');
      b.fillStyle = cg; b.fill();
      // 주름
      b.strokeStyle = 'rgba(198,150,96,.28)'; b.lineWidth = 3; b.lineCap = 'round';
      b.beginPath(); b.moveTo(24, 46); b.bezierCurveTo(26, 130, 16, 232, 2, 302); b.stroke();
      b.beginPath(); b.moveTo(56, 46); b.bezierCurveTo(56, 130, 40, 218, 14, 292); b.stroke();
      b.beginPath(); b.moveTo(86, 46); b.bezierCurveTo(84, 120, 64, 202, 34, 288); b.stroke();
      // 레이스 가장자리
      b.strokeStyle = 'rgba(255,255,255,.88)'; b.lineWidth = 4; b.setLineDash([5, 7]);
      b.beginPath(); b.moveTo(104, 42); b.bezierCurveTo(100, 128, 72, 214, 40, 306); b.stroke();
      b.setLineDash([]);
      b.restore();
    }
    curtain(false); curtain(true);

    // 은은한 중앙 스포트라이트
    const rg = b.createRadialGradient(W / 2, H * 0.36, 40, W / 2, H * 0.42, H * 0.72);
    rg.addColorStop(0, 'rgba(255,255,255,.62)'); rg.addColorStop(0.55, 'rgba(255,250,235,.14)'); rg.addColorStop(1, 'rgba(240,205,150,.10)');
    b.fillStyle = rg; b.fillRect(0, 0, W, H);
    // 대각선 햇살 광선 (왼쪽 위 창가에서 비치는 은은한 warm sunbeam)
    b.save();
    b.beginPath(); b.rect(0, 0, W, 1194); b.clip();
    b.translate(W * 0.34, -140); b.rotate(-0.36);
    b.globalCompositeOperation = 'lighter';
    [
      { x: -300, w: 210, a: 0.13 },
      { x: -30, w: 110, a: 0.10 },
      { x: 150, w: 240, a: 0.12 },
      { x: 470, w: 100, a: 0.08 },
      { x: 640, w: 190, a: 0.11 }
    ].forEach(function (bm) {
      const bg = b.createLinearGradient(bm.x, 0, bm.x + bm.w, 0);
      bg.addColorStop(0, 'rgba(255,222,158,0)');
      bg.addColorStop(0.45, 'rgba(255,230,172,' + bm.a + ')');
      bg.addColorStop(0.58, 'rgba(255,238,190,' + bm.a + ')');
      bg.addColorStop(1, 'rgba(255,222,158,0)');
      b.fillStyle = bg;
      b.fillRect(bm.x, -260, bm.w, H * 2.2);
    });
    b.restore();
    // 도트 패턴 (도자기 접시 무늬) — 배경이 살아났으니 한 톤 낮춰 가시성 확보
    const cols = ['rgba(232,170,95,.12)', 'rgba(240,150,120,.10)', 'rgba(120,190,150,.09)', 'rgba(240,200,110,.13)'];
    let seed = 20261230;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (let y = 112; y < H - 120; y += 62) {
      for (let x = 30 + ((Math.floor(y / 62) % 2) * 31); x < W; x += 62) {
        const r = 2.2 + rnd() * 2.2;
        b.fillStyle = cols[Math.floor(rnd() * cols.length)];
        b.beginPath(); b.arc(x + (rnd() - 0.5) * 8, y + (rnd() - 0.5) * 8, r, 0, Math.PI * 2); b.fill();
      }
    }
    // ── 상단 스캘럽 파티시에 레이스/어닝 장식 ──
    const bandH = 42, scR = 46;
    // 스캘럽 아래 부드러운 그림자
    const scSh = b.createLinearGradient(0, bandH + scR * 0.4, 0, bandH + scR + 88);
    scSh.addColorStop(0, 'rgba(140, 88, 36, .18)'); scSh.addColorStop(1, 'rgba(140, 88, 36, 0)');
    b.fillStyle = scSh; b.fillRect(0, bandH + scR * 0.4, W, scR + 88);
    // 스트라이프 어닝 밴드
    b.save();
    b.beginPath(); b.rect(0, 0, W, bandH); b.clip();
    b.fillStyle = '#fff7e8'; b.fillRect(0, 0, W, bandH);
    b.fillStyle = 'rgba(232, 170, 104, .34)';
    for (let x = -20; x < W; x += 92) b.fillRect(x, 0, 46, bandH);
    const bandG = b.createLinearGradient(0, 0, 0, bandH);
    bandG.addColorStop(0, 'rgba(255,255,255,.75)'); bandG.addColorStop(1, 'rgba(206,150,86,.24)');
    b.fillStyle = bandG; b.fillRect(0, 0, W, bandH);
    b.restore();
    b.strokeStyle = 'rgba(178, 116, 52, .5)'; b.lineWidth = 3;
    b.beginPath(); b.moveTo(0, bandH); b.lineTo(W, bandH); b.stroke();
    // 스캘럽 한 줄 (레이스 점선 + 진주 방울)
    const scN = Math.ceil(W / (scR * 2)) + 1;
    for (let i = 0; i < scN; i++) {
      const cx = i * scR * 2 + scR;
      const sg = b.createLinearGradient(0, bandH, 0, bandH + scR);
      sg.addColorStop(0, '#fffaef'); sg.addColorStop(0.62, '#fbe9cb'); sg.addColorStop(1, '#f1d3a6');
      b.fillStyle = sg;
      b.beginPath(); b.arc(cx, bandH, scR, 0, Math.PI); b.closePath(); b.fill();
      b.strokeStyle = 'rgba(170, 108, 46, .42)'; b.lineWidth = 2.6;
      b.beginPath(); b.arc(cx, bandH, scR - 1.5, 0, Math.PI); b.stroke();
      b.save();
      b.strokeStyle = 'rgba(170, 108, 46, .36)'; b.lineWidth = 2.2; b.setLineDash([4, 7]);
      b.beginPath(); b.arc(cx, bandH, scR * 0.72, 0.22, Math.PI - 0.22); b.stroke();
      b.setLineDash([]);
      const py = bandH + scR * 0.44;
      b.fillStyle = 'rgba(255,255,255,.9)';
      b.beginPath(); b.arc(cx, py, 5.4, 0, Math.PI * 2); b.fill();
      b.fillStyle = 'rgba(198, 126, 58, .45)';
      b.beginPath(); b.arc(cx, py, 2.4, 0, Math.PI * 2); b.fill();
      b.restore();
    }
    // ── 바닥: 나무 선반 결 (꿀빛 바니시 카운터) ──
    const fy = 1192;
    const fg = b.createLinearGradient(0, fy, 0, H);
    fg.addColorStop(0, '#f4d5a4'); fg.addColorStop(0.16, '#eec48d'); fg.addColorStop(0.62, '#e0b277'); fg.addColorStop(1, '#cf9a5c');
    b.fillStyle = fg; b.fillRect(0, fy, W, H - fy);
    // 창가 햇살이 닿은 카운터의 밝은 결
    const sunPool = b.createRadialGradient(W * 0.36, fy + 34, 10, W * 0.36, fy + 34, 420);
    sunPool.addColorStop(0, 'rgba(255,246,220,.5)'); sunPool.addColorStop(0.55, 'rgba(255,240,208,.16)'); sunPool.addColorStop(1, 'rgba(255,238,200,0)');
    b.save(); b.beginPath(); b.rect(0, fy, W, H - fy); b.clip();
    b.fillStyle = sunPool; b.fillRect(0, fy, W, H - fy);
    b.restore();
    // 앞 모서리 하이라이트 + 상단 선
    const bev = b.createLinearGradient(0, fy, 0, fy + 16);
    bev.addColorStop(0, 'rgba(255,250,235,.86)'); bev.addColorStop(1, 'rgba(255,250,235,0)');
    b.fillStyle = bev; b.fillRect(0, fy, W, 16);
    b.fillStyle = 'rgba(120, 72, 28, .42)'; b.fillRect(0, fy, W, 3.5);
    // 널빤지 이음새
    b.strokeStyle = 'rgba(138, 88, 40, .22)'; b.lineWidth = 2.5;
    for (let x = 225; x < W; x += 225) { b.beginPath(); b.moveTo(x, fy + 8); b.lineTo(x + 3, H); b.stroke(); }
    // 나뭇결 물결
    let gseed = 778899;
    function grnd() { gseed = (gseed * 16807) % 2147483647; return gseed / 2147483647; }
    for (let i = 0; i < 15; i++) {
      const gy = fy + 26 + i * 9.4 + grnd() * 4;
      const amp = 2.2 + grnd() * 3.6, ph = grnd() * 6.28, th = 1.1 + grnd() * 2;
      b.strokeStyle = 'rgba(138, 86, 36,' + (0.08 + grnd() * 0.11).toFixed(3) + ')';
      b.lineWidth = th; b.lineCap = 'round';
      b.beginPath();
      for (let x = -12; x <= W + 12; x += 24) {
        const yy = gy + Math.sin(x * 0.012 + ph) * amp + Math.sin(x * 0.031 + ph * 1.7) * amp * 0.35;
        if (x === -12) b.moveTo(x, yy); else b.lineTo(x, yy);
      }
      b.stroke();
    }
    // 나무 옹이 3개
    [[178, 1268, 24], [632, 1310, 19], [826, 1248, 14]].forEach(function (k) {
      const kg = b.createRadialGradient(k[0], k[1], 1, k[0], k[1], k[2]);
      kg.addColorStop(0, 'rgba(124, 72, 28, .32)'); kg.addColorStop(0.55, 'rgba(124, 72, 28, .11)'); kg.addColorStop(1, 'rgba(124, 72, 28, 0)');
      b.save(); b.translate(k[0], k[1]); b.scale(1.7, 0.72);
      b.fillStyle = kg; b.beginPath(); b.arc(0, 0, k[2], 0, Math.PI * 2); b.fill();
      b.strokeStyle = 'rgba(118, 68, 26, .22)'; b.lineWidth = 2;
      b.beginPath(); b.arc(0, 0, k[2] * 0.56, 0, Math.PI * 2); b.stroke();
      b.beginPath(); b.arc(0, 0, k[2] * 0.28, 0, Math.PI * 2); b.stroke();
      b.restore();
    });
    // 아래 모서리 비네트
    const vg = b.createRadialGradient(W / 2, H * 0.45, H * 0.32, W / 2, H * 0.45, H * 0.78);
    vg.addColorStop(0, 'rgba(120,70,20,0)'); vg.addColorStop(1, 'rgba(120,70,20,.14)');
    b.fillStyle = vg; b.fillRect(0, 0, W, H);
  }
  paintBackground();
  // 오프닝 원화를 불러오면 하늘 워시를 한 번 더 그려 넣는다 (실패해도 크림 배경 그대로)
  (function loadBgTint() {
    const im = new Image();
    im.decoding = 'async';
    im.onload = function () { bgTint.img = im; bgTint.ready = true; paintBackground(); };
    im.onerror = function () {};
    im.src = 'assets/opening-bg.webp';
  })();

  // ───────────────────────── 천천히 흐르는 창가 구름 (앰비언트) ─────────────────────────
  const cloudSprites = [];
  (function makeCloudSprites() {
    function make(w, h) {
      const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
      const x = c.getContext('2d');
      let s = w * 7919 + 17;
      function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const bx = (0.16 + 0.68 * t) * w * 2 + (r() - 0.5) * w * 0.16;
        const by = (0.64 - Math.sin(t * Math.PI) * 0.28 + (r() - 0.5) * 0.1) * h * 2;
        const br = (0.15 + r() * 0.15) * w * 2;
        const g = x.createRadialGradient(bx, by, br * 0.12, bx, by, br);
        g.addColorStop(0, 'rgba(255,255,255,.92)');
        g.addColorStop(0.55, 'rgba(255,255,255,.44)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, Math.PI * 2); x.fill();
      }
      return c;
    }
    cloudSprites.push(make(230, 88), make(170, 64), make(120, 48));
  })();
  const driftClouds = [
    { sp: 0, x: 40, y: 96, w: 320, spd: 5.0, a: 0.38, ph: 0.0 },
    { sp: 1, x: 520, y: 70, w: 240, spd: 3.2, a: 0.32, ph: 1.7 },
    { sp: 2, x: 250, y: 232, w: 200, spd: 4.1, a: 0.24, ph: 3.1 },
    { sp: 1, x: 700, y: 316, w: 180, spd: 2.2, a: 0.2, ph: 4.4 }
  ];
  function drawDriftClouds(c) {
    for (let i = 0; i < driftClouds.length; i++) {
      const cl = driftClouds[i];
      const spr = cloudSprites[cl.sp];
      const range = W + cl.w * 2;
      const xx = REDUCED ? cl.x : ((cl.x + clock * cl.spd) % range) - cl.w * 0.5;
      const yy = cl.y + (REDUCED ? 0 : Math.sin(clock * 0.24 + cl.ph) * 5);
      c.save();
      c.globalAlpha = cl.a;
      c.drawImage(spr, xx, yy, cl.w, cl.w * (spr.height / spr.width));
      c.restore();
    }
  }

  // ───────────────────────── 부유 빵가루·반짝이 (앰비언트) ─────────────────────────
  const ambient = [];
  (function seedAmbient() {
    let s = 99173;
    function ar() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (let i = 0; i < 34; i++) {
      ambient.push({
        x: ar() * W, y: ar() * (H - 140), r: 1.7 + ar() * 3.0,
        sp: 3 + ar() * 9, drift: 8 + ar() * 20, ph: ar() * Math.PI * 2,
        kind: ar() < 0.68 ? 'crumb' : 'spark', a: 0.16 + ar() * 0.28
      });
    }
  })();
  function drawAmbient(c) {
    const top = 104, span = H - 170;
    for (let i = 0; i < ambient.length; i++) {
      const p = ambient[i];
      let yy = (p.y - clock * p.sp) % span; if (yy < 0) yy += span;
      const y = top + yy;
      const x = p.x + Math.sin(clock * 0.32 + p.ph) * p.drift;
      c.save();
      if (p.kind === 'crumb') {
        c.globalAlpha = p.a * (0.75 + 0.25 * Math.sin(clock * 0.9 + p.ph * 2));
        c.translate(x, y); c.rotate(p.ph + clock * 0.12);
        c.fillStyle = i % 3 === 0 ? '#e9b26c' : '#f4cf95';
        c.beginPath(); c.ellipse(0, 0, p.r * 1.25, p.r * 0.8, 0, 0, Math.PI * 2); c.fill();
      } else {
        const tw = 0.5 + 0.5 * Math.sin(clock * 1.7 + p.ph);
        c.globalAlpha = p.a * (0.35 + 0.65 * tw);
        c.translate(x, y); c.rotate(clock * 0.25 + p.ph);
        c.fillStyle = '#fff1bf'; c.shadowColor = 'rgba(255,214,120,.9)'; c.shadowBlur = 8;
        starPath(c, 0, 0, p.r * 2.3 * (0.6 + 0.4 * tw), 0.34, 0); c.fill();
      }
      c.restore();
    }
  }

  // ───────────────────────── 작은 유틸 ─────────────────────────
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function starPath(c, x, y, r, inner, rot) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (rot || 0) - Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 === 0 ? r : r * (inner || 0.46);
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  }
  function heartPath(c, x, y, s) {
    c.beginPath();
    c.moveTo(x, y + s * 0.32);
    c.bezierCurveTo(x - s * 1.1, y - s * 0.45, x - s * 0.42, y - s * 1.05, x, y - s * 0.42);
    c.bezierCurveTo(x + s * 0.42, y - s * 1.05, x + s * 1.1, y - s * 0.45, x, y + s * 0.32);
    c.closePath();
  }

  // ───────────────────────── 파티클 ─────────────────────────
  function addP(p) { if (particles.length < 420) particles.push(p); }
  function burst(x, y, n, opt) {
    opt = opt || {};
    for (let i = 0; i < n; i++) {
      const a = opt.angle != null ? opt.angle + rand(-(opt.spread || Math.PI), (opt.spread || Math.PI)) : rand(0, Math.PI * 2);
      const sp = rand(opt.sp0 || 60, opt.sp1 || 320);
      addP({
        x: x + rand(-6, 6), y: y + rand(-6, 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        g: opt.g != null ? opt.g : 720, drag: opt.drag != null ? opt.drag : 0.985,
        life: rand(opt.life0 || 0.35, opt.life1 || 0.8), max: 1, size: rand(opt.size0 || 3, opt.size1 || 7),
        color: Array.isArray(opt.colors) ? opt.colors[Math.floor(Math.random() * opt.colors.length)] : (opt.color || '#ffd257'),
        shape: opt.shape || 'dot', rot: rand(0, 6.28), vr: rand(-8, 8)
      });
      const p = particles[particles.length - 1]; p.max = p.life;
    }
  }
  function ringFx(x, y, size, color, dur) {
    addP({ x: x, y: y, vx: 0, vy: 0, g: 0, life: dur || 0.45, max: dur || 0.45, size: size || 120, color: color || '#ffe9a8', shape: 'ring' });
  }
  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += (p.g || 0) * dt;
      p.vx *= Math.pow(p.drag != null ? p.drag : 0.985, dt * 60);
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += (p.vr || 0) * dt;
    }
  }
  function drawParticles(c) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const k = p.life / p.max;
      c.save();
      c.globalAlpha = Math.max(0, Math.min(1, k < 0.25 ? k / 0.25 : 1));
      if (p.shape === 'ring') {
        const r = p.size * (1 - k * k);
        c.globalAlpha = k * 0.9;
        c.strokeStyle = p.color; c.lineWidth = 2 + 8 * k;
        c.beginPath(); c.arc(p.x, p.y, Math.max(2, r), 0, Math.PI * 2); c.stroke();
      } else if (p.shape === 'heart') {
        c.translate(p.x, p.y); c.rotate(p.rot * 0.3); c.fillStyle = p.color;
        heartPath(c, 0, 0, p.size * 1.4); c.fill();
      } else if (p.shape === 'spark') {
        c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.color; c.shadowColor = p.color; c.shadowBlur = 10;
        starPath(c, 0, 0, p.size * 1.7, 0.3, 0); c.fill();
      } else if (p.shape === 'scrap') {
        c.translate(p.x, p.y); c.rotate(p.rot);
        c.strokeStyle = p.color; c.lineWidth = p.size * 0.5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-p.size, 0); c.quadraticCurveTo(0, rand(-2, 2), p.size, 0); c.stroke();
      } else if (p.shape === 'confetti') {
        c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.color;
        c.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
      } else if (p.shape === 'streak') {
        // 절단 스파크 — 진행 방향으로 길게 번쩍이는 칼날 불똥
        c.translate(p.x, p.y); c.rotate(p.rot);
        const len = p.size * (0.5 + k * 1.5);
        c.strokeStyle = p.color; c.shadowColor = p.color; c.shadowBlur = 9;
        c.lineCap = 'round'; c.lineWidth = Math.max(1.2, p.size * 0.3 * k);
        c.beginPath(); c.moveTo(-len, 0); c.lineTo(len * 0.3, 0); c.stroke();
      } else if (p.shape === 'note') {
        // 고양이 설렘 음표 ♪
        c.translate(p.x, p.y); c.rotate(p.rot * 0.25);
        c.fillStyle = p.color; c.strokeStyle = p.color; c.lineWidth = Math.max(2, p.size * 0.36); c.lineCap = 'round';
        c.beginPath(); c.ellipse(-p.size * 0.2, p.size * 0.5, p.size * 0.52, p.size * 0.38, -0.4, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.moveTo(p.size * 0.24, p.size * 0.4); c.lineTo(p.size * 0.24, -p.size * 0.95);
        c.quadraticCurveTo(p.size * 0.98, -p.size * 0.62, p.size * 0.72, -p.size * 0.02); c.stroke();
      } else if (p.shape === 'drop') {
        c.translate(p.x, p.y);
        c.fillStyle = p.color; c.globalAlpha *= 0.85;
        c.beginPath(); c.arc(0, 0, p.size, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,.75)';
        c.beginPath(); c.arc(-p.size * 0.3, -p.size * 0.3, p.size * 0.32, 0, Math.PI * 2); c.fill();
      } else {
        c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.color;
        c.beginPath(); c.arc(0, 0, p.size * Math.max(0.3, k), 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
  }

  // ───────────────────────── 연출 헬퍼 ─────────────────────────
  function stringScraps(x, y, n) {
    burst(x, y, n || 10, { shape: 'scrap', colors: ['#fff3d8', '#ffe7b0', '#b9ffe9', '#fff'], sp0: 80, sp1: 380, size0: 5, size1: 11, g: 900, life0: 0.5, life1: 0.95 });
  }
  function crumbs(x, y, n, ang) {
    burst(x, y, n || 12, { shape: 'confetti', colors: ['#f6c66f', '#e9a94c', '#ffd98a', '#d98e3c'], sp0: 100, sp1: 420, size0: 3, size1: 6.5, g: 1100, angle: ang, spread: 1.1, life0: 0.45, life1: 0.9 });
  }
  function droplets(x, y, n) {
    burst(x, y, n || 14, { shape: 'drop', colors: ['#bfefff', '#8fd8f7', '#e6faff', '#ffffff'], sp0: 70, sp1: 360, size0: 3, size1: 7, g: 820, life0: 0.4, life1: 0.8 });
  }
  function starSparks(x, y, n) {
    burst(x, y, n || 10, { shape: 'spark', colors: ['#ffe27a', '#ffd034', '#fff3b8', '#ffffff'], sp0: 60, sp1: 260, size0: 3, size1: 6, g: 140, drag: 0.95, life0: 0.4, life1: 0.85 });
  }
  function hearts(x, y, n) {
    for (let i = 0; i < (n || 9); i++) {
      addP({ x: x + rand(-70, 70), y: y + rand(-40, 10), vx: rand(-60, 60), vy: rand(-260, -120), g: -30, drag: 0.985, life: rand(0.9, 1.7), max: 1, size: rand(8, 15), color: ['#ff7f9c', '#ff9db4', '#ff5f87', '#ffd1dc'][i % 4], shape: 'heart', rot: rand(-0.4, 0.4), vr: 0 });
      const p = particles[particles.length - 1]; p.max = p.life;
    }
  }
  function confettiBurst(x, y, n) {
    const cols = ['#ffd34d', '#ffe889', '#f7b733', '#ff8fa8', '#8ef0d0', '#fff'];
    for (let i = 0; i < (n || 46); i++) {
      addP({ x: x + rand(-90, 90), y: y + rand(-60, 10), vx: rand(-360, 360), vy: rand(-620, -180), g: 620, drag: 0.992, life: rand(1.0, 1.9), max: 1, size: rand(5, 9), color: cols[i % cols.length], shape: 'confetti', rot: rand(0, 6.28), vr: rand(-9, 9) });
      const p = particles[particles.length - 1]; p.max = p.life;
    }
  }
  function sighPuff(x, y) {
    burst(x, y, 5, { shape: 'dot', colors: ['rgba(255,255,255,.9)', '#efe6d6'], sp0: 25, sp1: 80, size0: 7, size1: 13, g: -40, drag: 0.96, life0: 0.6, life1: 1.0 });
  }
  // v0.1.1 절단 임팩트 — 칼날 방향으로 칼자국 불똥 + 금빛/민트 스파크
  function cutSparks(x, y, ang) {
    const cols = ['#ffffff', '#ffd257', '#ffb347', '#ff8a3d', '#2fc79c', '#fff1bf'];
    for (let i = 0; i < 16; i++) {
      const a = ang + rand(-1.15, 1.15) + (i % 3 === 0 ? Math.PI : 0);
      const sp = rand(200, 660);
      addP({
        x: x + rand(-4, 4), y: y + rand(-4, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        g: 340, drag: 0.93, life: rand(0.16, 0.4), max: 1, size: rand(6, 16),
        color: cols[i % cols.length], shape: 'streak', rot: a, vr: 0
      });
      const p = particles[particles.length - 1]; p.max = p.life;
    }
    burst(x, y, 10, { shape: 'spark', colors: cols, sp0: 120, sp1: 420, size0: 3, size1: 6.5, g: 220, drag: 0.94, life0: 0.25, life1: 0.55 });
  }
  // v0.1.1 고양이 기대감 반짝이 — 하트 / 음표 / 침 방울 / 반짝이를 번갈아
  function emitAnticipationFx(w) {
    const gx = w.goal.x, gy = w.goal.y;
    const kind = (catAntKind++) % 4;
    const x = gx + rand(-62, 62), y = gy - rand(52, 98);
    if (kind === 0) {
      addP({ x: x, y: y, vx: rand(-26, 26), vy: rand(-125, -72), g: -10, drag: 0.99, life: rand(0.75, 1.15), max: 1, size: rand(7, 11), color: ['#ff7f9c', '#ff9db4', '#ff5f87'][Math.floor(rand(0, 3))], shape: 'heart', rot: rand(-0.3, 0.3), vr: 0 });
    } else if (kind === 1) {
      addP({ x: x, y: y, vx: rand(-30, 30), vy: rand(-118, -66), g: 0, drag: 0.985, life: rand(0.7, 1.1), max: 1, size: rand(8, 12), color: ['#ffb347', '#e8873a', '#c96a2a'][Math.floor(rand(0, 3))], shape: 'note', rot: rand(-0.35, 0.35), vr: rand(-0.4, 0.4) });
    } else if (kind === 2) {
      addP({ x: gx + rand(-28, 28), y: gy + 22, vx: rand(-10, 10), vy: rand(-45, -12), g: 420, drag: 0.995, life: rand(0.55, 0.85), max: 1, size: rand(3.5, 5.5), color: ['#bfeaff', '#dff6ff', '#9ad9f6'][Math.floor(rand(0, 3))], shape: 'drop', rot: 0, vr: 0 });
    } else {
      addP({ x: x, y: y, vx: rand(-22, 22), vy: rand(-85, -42), g: -8, drag: 0.97, life: rand(0.45, 0.8), max: 1, size: rand(2.6, 4.4), color: '#ffe27a', shape: 'spark', rot: rand(0, 6.28), vr: rand(-2, 2) });
    }
    const p = particles[particles.length - 1]; p.max = p.life;
  }

  // ───────────────────────── 사운드 ─────────────────────────
  function sfx(name, opts) { if (window.MochiAudio) window.MochiAudio.play(name, opts); }

  // ───────────────────────── HUD·레일 ─────────────────────────
  function updateHud() {
    const lv = LEVELS[cur];
    const nm = lv.name[lang] || lv.name.ko;
    elStripLv.textContent = lv.id + '/5 · ' + nm;
    elFootTip.textContent = i18nT('foot.tip');
    // 별 HUD
    const got = world ? P.starsGot(world) : 0;
    const kids = elHudStars.children;
    for (let i = 0; i < 3; i++) {
      if (i < got && i >= hudStarsOn) { kids[i].classList.remove('pop'); void kids[i].offsetWidth; kids[i].classList.add('pop'); }
      kids[i].classList.toggle('on', i < got);
    }
    hudStarsOn = Math.max(hudStarsOn, got);
    // Re-tie 배지
    if (lv.ring) {
      elRetie.hidden = false;
      const left = world ? world.reTies : lv.reTies;
      elRetieCount.textContent = String(left);
      elRetie.classList.toggle('used', left <= 0);
    } else {
      elRetie.hidden = true;
    }
    elMenuStars.textContent = i18nT('menu.best', { n: totalStars() });
    elRailTotal.textContent = i18nT('rail.total', { n: totalStars() });
  }

  function renderLevelList() {
    elLevelList.innerHTML = '';
    LEVELS.forEach(function (lv, i) {
      const li = document.createElement('li');
      const unlocked = levelUnlocked(i);
      const st = Math.min(3, +save.stars[lv.id] || 0);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'level-btn' + (i === cur ? ' cur' : '') + (unlocked ? '' : ' locked');
      btn.setAttribute('aria-current', i === cur ? 'true' : 'false');
      btn.innerHTML = '<span class="lv-no">' + lv.id + '</span>' +
        '<span class="lv-main"><span class="lv-name">' + (lv.name[lang] || lv.name.ko) + '</span>' +
        '<span class="lv-stars">' + (unlocked ? ('<i class="' + (st > 0 ? 'on' : '') + '">★</i><i class="' + (st > 1 ? 'on' : '') + '">★</i><i class="' + (st > 2 ? 'on' : '') + '">★</i>') : '<em>' + i18nT('lv.locked') + '</em>') + '</span></span>' +
        (unlocked ? '' : '<span class="lv-lock" aria-hidden="true">🔒</span>');
      btn.addEventListener('click', function () {
        if (!unlocked) { showToast(i18nT('lv.locked'), 1500); sfx('click'); return; }
        closeSheets(); sfx('click'); startLevel(i);
      });
      li.appendChild(btn); elLevelList.appendChild(li);
    });
  }

  function renderSkinList() {
    elSkinList.innerHTML = '';
    const ts = totalStars();
    SKINS.forEach(function (sk) {
      const unlocked = ts >= sk.need;
      const active = save.skin === sk.id && unlocked;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'skin-btn' + (active ? ' on' : '') + (unlocked ? '' : ' locked');
      b.disabled = !unlocked;
      const stateTxt = active ? i18nT('skin.on') : (unlocked ? i18nT('skin.pick') : i18nT('skin.locked', { n: sk.need }));
      b.innerHTML = '<span class="skin-art"><img src="' + sk.file + '" alt="" width="86" height="86" loading="lazy"></span>' +
        '<span class="skin-meta"><b class="skin-name">' + i18nT('skin.' + sk.id) + '</b>' +
        '<small>' + (sk.need === 0 ? i18nT('skin.base') : i18nT('skin.s' + sk.need)) + '</small>' +
        '<span class="skin-state">' + stateTxt + '</span></span>';
      b.addEventListener('click', function () {
        if (!unlocked) return;
        save.skin = sk.id; persist(); sfx('pop-ui'); renderSkinList(); closeSheets();
        if (mode === 'menu') updateHud();
      });
      elSkinList.appendChild(b);
    });
  }

  function refreshAll() { updateHud(); renderLevelList(); renderSkinList(); }

  // ───────────────────────── 시트(모바일) ─────────────────────────
  function closeSheets() { railL.classList.remove('open'); railR.classList.remove('open'); elSheetBack.hidden = true; }
  function openSheet(which) {
    closeSheets();
    (which === 'levels' ? railL : railR).classList.add('open');
    elSheetBack.hidden = false;
  }
  elSheetBack.addEventListener('click', closeSheets);
  document.querySelectorAll('[data-close-sheet]').forEach(function (b) { b.addEventListener('click', closeSheets); });

  // ───────────────────────── 토스트 ─────────────────────────
  let toastKey = null;
  function showToast(text, ms, key) {
    toastKey = key || null;
    elToast.textContent = text;
    elToast.hidden = false;
    requestAnimationFrame(function () { elToast.classList.add('show'); });
    toastTimer = (ms || 2400) / 1000;
  }
  function hideToast() {
    elToast.classList.remove('show');
    setTimeout(function () { if (toastTimer <= 0) elToast.hidden = true; }, 240);
  }

  // ───────────────────────── 게임 흐름 ─────────────────────────
  function startLevel(i) {
    cur = clamp(i, 0, LEVELS.length - 1);
    const lv = LEVELS[cur];
    world = P.createWorld(lv);
    particles = []; blade = []; trail = [];
    shake = 0; flash = 0; catExpr = 'wait'; catBounce = 0; mochiSquish = 0; mochiGone = false;
    winAnim = 0; loseShake = 0; acc = 0; resultTimer = 0; pendingResult = null;
    hitstop = 0; cutFlash = null; mochiSq = 0; mochiSqV = 0; mochiGlow = 0;
    catAnticipate = 0; catAntTimer = 0; catAntKind = 0; catNoticed = false; lastSwipeAng = 0; hudStarsOn = 0;
    mode = 'play';
    lastResult = null; toastKey = null;
    if (shareTimer) { clearTimeout(shareTimer); shareTimer = null; }
    slow = 1; swipeCuts = 0; stillT = 0; stillPeak = 0; everMoved = false; setNudge(false);
    if (elResFx) elResFx.innerHTML = '';
    elResMaster.hidden = true; elResShare.hidden = true; elResShare.classList.remove('copied');
    elResCard.classList.remove('master');
    elMenu.hidden = true; elResult.hidden = true; hideToast();
    refreshAll();
    if (lv.id !== 1) showToast(i18nT('tip.' + lv.id), 2600, 'tip.' + lv.id);
  }

  /** 막힌 판이면 다시 하기 버튼이 반짝인다 */
  function setNudge(on) { $('retryBtn').classList.toggle('nudge', !!on); }
  /** 흔들리던 모찌가 거의 멈추면(3초 동안 느린 채) 다시 하기를 권한다 */
  function watchStill(dt) {
    const m = world.mochi, sp = Math.hypot(m.vx, m.vy);
    if (sp > 260) everMoved = true;
    if (!everMoved || m.mode !== 'rope') { stillT = 0; stillPeak = 0; return; }
    stillT += dt; stillPeak = Math.max(stillPeak, sp);
    if (stillT >= 3) { setNudge(stillPeak < 180); stillT = 0; stillPeak = 0; }
  }

  function retryLevel() {
    if (!world) return;
    sfx('click');
    startLevel(cur);
  }

  function goNext() {
    if (cur < LEVELS.length - 1) { startLevel(cur + 1); }
    else { startLevel(0); }
  }

  function showMenu() {
    mode = 'menu';
    closeSheets();
    elResult.hidden = true;
    elMenu.hidden = false;
    // 이어서 할 판: 아직 별이 없는 첫 판
    let go = 0;
    for (let i = 0; i < LEVELS.length; i++) { if (!(+save.stars[LEVELS[i].id] > 0)) { go = i; break; } }
    pendingStart = go;
    elStartBtn.textContent = i18nT(totalStars() > 0 ? 'menu.continue' : 'menu.start');
    refreshAll();
  }
  let pendingStart = 0;

  function onWin(stars) {
    if (mode !== 'play') return;
    mode = 'win';
    starsShown = stars;
    catExpr = stars >= 3 ? 'win' : 'yum';
    catBounce = 1;
    winAnim = 0.0001;
    const lv = LEVELS[cur];
    const prev = Math.min(3, +save.stars[lv.id] || 0);
    if (stars > prev) save.stars[lv.id] = stars;
    persist();
    const master = totalStars() >= LEVELS.length * 3;
    // 연출
    ringFx(world.goal.x, world.goal.y, 190, '#ffe9a0', 0.6);
    if (stars >= 3) {
      confettiBurst(world.goal.x, world.goal.y - 40, master ? 96 : 60);
      hearts(world.goal.x, world.goal.y - 30, master ? 16 : 8);
      sfx('yum'); setTimeout(function () { if (mode === 'win') sfx('win'); }, 220);
    if (master) setTimeout(function () { if (mode === 'win') sfx('grand'); }, 640);
    } else {
      hearts(world.goal.x, world.goal.y - 20, 12);
      sfx('yum');
      setTimeout(function () { if (mode === 'win') sfx('win'); }, 260);
    }
    flash = master ? 0.6 : 0.4; flashHue = 1;
    pendingResult = { win: true, stars: stars, master: master };
    resultTimer = master ? 1.3 : 1.05;
    refreshAll();
  }

  function onLose(reason) {
    if (mode !== 'play') return;
    mode = 'lose';
    catExpr = 'sad';
    loseShake = 1;
    sfx('lose');
    sighPuff(world.goal.x, world.goal.y - 55);
    pendingResult = { win: false, stars: P.starsGot(world) };
    resultTimer = 0.85;
  }

  let lastResult = null;
  function fillResult(res) {
    const lv = LEVELS[cur];
    const nm = lv.name[lang] || lv.name.ko;
    const master = !!res.win && totalStars() >= LEVELS.length * 3;
    elResKicker.textContent = lv.id + '판 · ' + nm;
    elResCard.classList.toggle('master', master);
    elResMaster.hidden = !master;
    if (master) elResMaster.textContent = i18nT('result.master');
    if (res.win) {
      elResTitle.textContent = i18nT(res.stars >= 3 ? 'result.win3' : 'result.win');
      elResLine.textContent = i18nT('result.stars', { n: res.stars });
      elResNext.hidden = false;
      elResNext.textContent = i18nT(cur < LEVELS.length - 1 ? 'result.next' : 'result.again');
    } else {
      elResTitle.textContent = i18nT('result.lose');
      elResLine.textContent = i18nT('result.loseSub');
      elResNext.hidden = true;
    }
    elResShare.hidden = !res.win;
    if (res.win) {
      if (shareTimer) { clearTimeout(shareTimer); shareTimer = null; }
      elResShare.classList.remove('copied');
      elResShare.textContent = i18nT('result.share');
    }
  }
  // v0.1.1 결과 축포 — 디저트 색종이 + 하트 (prefers-reduced-motion 이면 생략)
  function spawnResultFx(master) {
    if (!elResFx) return;
    elResFx.innerHTML = '';
    if (REDUCED) return;
    const cols = ['#ff9db4', '#ffd34d', '#8ef0d0', '#c9a0ff', '#ffb347', '#fff3b8', '#ff7f9c', '#7fdcff', '#f2a65a'];
    const n = master ? 72 : 40;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      const heart = master && i % 4 === 0;
      el.className = 'fx-piece' + (heart ? ' heart' : '');
      el.style.setProperty('--x', rand(-2, 102).toFixed(1) + '%');
      el.style.setProperty('--c', cols[i % cols.length]);
      el.style.setProperty('--w', rand(6, 11).toFixed(1) + 'px');
      el.style.setProperty('--h', rand(9, 16).toFixed(1) + 'px');
      el.style.setProperty('--r', Math.random() < 0.35 ? '999px' : '2px');
      el.style.setProperty('--drift', rand(-70, 70).toFixed(0) + 'px');
      el.style.setProperty('--spin', rand(-540, 540).toFixed(0) + 'deg');
      el.style.setProperty('--d', rand(master ? 1.7 : 1.5, master ? 2.7 : 2.3).toFixed(2) + 's');
      el.style.setProperty('--del', rand(0, master ? 0.5 : 0.35).toFixed(2) + 's');
      el.style.setProperty('--fs', rand(18, 30).toFixed(0) + 'px');
      frag.appendChild(el);
    }
    elResFx.appendChild(frag);
  }
  // v0.1.1 복사용 기록 한 줄 (15/15 전관왕이면 대표 문구)
  function shareLine() {
    const total = totalStars();
    if (total >= LEVELS.length * 3) return i18nT('result.shareFull');
    const lv = LEVELS[cur];
    const n = (lastResult && lastResult.win) ? lastResult.stars : Math.min(3, +save.stars[lv.id] || 0);
    return i18nT('result.shareOne', { lv: lv.id, n: n });
  }
  function copyText(txt) {
    function legacy() {
      try {
        const ta = document.createElement('textarea');
        ta.value = txt; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(txt).then(function () { return true; }, legacy);
    }
    return Promise.resolve(legacy());
  }
  function showResult() {
    if (!pendingResult) return;
    const res = pendingResult; pendingResult = null;
    lastResult = res;
    fillResult(res);
    const ks = elResStars.children;
    for (let i = 0; i < 3; i++) { ks[i].className = ''; }
    elResult.hidden = false;
    if (res.win && res.stars >= 3) spawnResultFx(!!res.master);
    else if (elResFx) elResFx.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      if (i < res.stars) {
        (function (i) { setTimeout(function () { if (elResStars.children[i]) { elResStars.children[i].className = 'on pop'; sfx('star', { index: i }); } }, 140 * i + 60); })(i);
      }
    }
    setTimeout(function () {
      if (!elResult.hidden) { try { elResNext.hidden ? elResRetry.focus({ preventScroll: true }) : elResNext.focus({ preventScroll: true }); } catch (e) {} }
    }, 60);
  }

  // ───────────────────────── 물리 이벤트 처리 ─────────────────────────
  function handleEvents(evs) {
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === 'cut') {
        sfx('snap');
        hitstop = Math.max(hitstop, 0.05);        // 3프레임 미세 정지
        shake = Math.max(shake, REDUCED ? 2 : 7);
        cutFlash = { x: e.x, y: e.y, ang: lastSwipeAng, t: clock };
        cutSparks(e.x, e.y, lastSwipeAng);
        stringScraps(e.x, e.y, 14);
        ringFx(e.x, e.y, 58, '#ffffff', 0.3);
        ringFx(e.x, e.y, 86, '#b9ffe9', 0.36);
        mochiSqV += 5.2;                          // 쫀득한 모찌 탄성
        updateHud();
      } else if (e.type === 'star') {
        sfx('star', { index: Math.max(0, e.count - 1) });
        starSparks(e.x, e.y, 18);
        ringFx(e.x, e.y, 120, '#ffe27a', 0.55);
        ringFx(e.x, e.y, 72, '#ffffff', 0.34);
        burst(e.x, e.y, 14, { shape: 'spark', colors: ['#ffe27a', '#ffd034', '#fff3b8', '#ffffff'], sp0: 140, sp1: 420, size0: 3, size1: 6, g: 60, drag: 0.94, life0: 0.45, life1: 0.95 });
        mochiGlow = 1; mochiSqV += 3.2;
        updateHud();
      } else if (e.type === 'bumper') {
        sfx('bumper'); shake = Math.max(shake, 6 + Math.min(6, e.speed / 400));
        crumbs(e.x, e.y, 12, Math.atan2(e.y - world.bumpers[e.idx].y, e.x - world.bumpers[e.idx].x));
        mochiSquish = 1; mochiSqV += 3.4;
      } else if (e.type === 'bubbleGrab') {
        sfx('bubbleGrab'); ringFx(e.x, e.y, 80, '#c9f2ff', 0.4);
      } else if (e.type === 'bubblePop') {
        sfx('bubblePop'); droplets(e.x, e.y, 16); ringFx(e.x, e.y, 110, '#c9f2ff', 0.45);
        shake = Math.max(shake, 3);
      } else if (e.type === 'retie') {
        sfx('retie'); flash = 0.55; flashHue = 0.5; shake = Math.max(shake, 4);
        ringFx(e.x, e.y, 150, '#ffd769', 0.55); starSparks(e.x + 40, e.y + 60, 14);
        updateHud();
      } else if (e.type === 'win') {
        onWin(e.stars);
      } else if (e.type === 'lose') {
        onLose(e.reason);
      }
    }
  }

  // ───────────────────────── 입력 (스와이프·탭) ─────────────────────────
  function toWorld(clientX, clientY) {
    const rect = cv.getBoundingClientRect();
    return { x: (clientX - rect.left) / rect.width * W, y: (clientY - rect.top) / rect.height * H };
  }
  function inPlay() { return mode === 'play' && world && world.status === 'play'; }

  function pointerDown(clientX, clientY) {
    window.MochiAudio && window.MochiAudio.unlock();
    if (!inPlay()) return;
    const p = toWorld(clientX, clientY);
    swipeCuts = 0; downClient = { x: clientX, y: clientY };
    if (pressNow(p.x, p.y)) return;     // 고리·방울은 누르는 순간 반응
    swiping = true; swipeStart = performance.now();
    lastPt = p; swipeStartPt = p;
    blade = [{ x: p.x, y: p.y, t: clock }];
  }
  function pointerMove(clientX, clientY) {
    if (!swiping || !inPlay()) return;
    const p = toWorld(clientX, clientY);
    const d = Math.hypot(p.x - lastPt.x, p.y - lastPt.y);
    if (d < 5) return;
    // 칼날 궤적
    const segs = Math.max(1, Math.ceil(d / 26));
    for (let s = 1; s <= segs; s++) {
      const q = { x: lerp(lastPt.x, p.x, s / segs), y: lerp(lastPt.y, p.y, s / segs) };
      blade.push({ x: q.x, y: q.y, t: clock });
      if (blade.length > 40) blade.shift();
    }
    // 실제 절단
    lastSwipeAng = Math.atan2(p.y - lastPt.y, p.x - lastPt.x);
    const evs = P.swipeCut(world, lastPt.x, lastPt.y, p.x, p.y);
    if (evs.length) { swipeCuts += evs.length; handleEvents(evs); }
    if (Math.random() < 0.6) {
      addP({ x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-40, 40), g: 0, drag: 0.94, life: 0.3, max: 0.3, size: rand(2, 4), color: '#ffffff', shape: 'spark', rot: 0, vr: 4 });
    }
    lastPt = p;
  }
  function pointerUp(clientX, clientY) {
    if (!swiping) return;
    swiping = false;
    if (!inPlay()) return;
    const dur = performance.now() - swipeStart;
    const moved = Math.hypot(clientX - downClient.x, clientY - downClient.y);
    if (!swipeCuts && moved <= TAP_SLOP && dur < 420) {
      handleTap(swipeStartPt.x, swipeStartPt.y);
    }
    lastPt = null;
  }

  /** 자를 실이 없어 긋기와 헷갈릴 일이 없을 때만 누르는 순간 처리한다 */
  function pressNow(x, y) {
    const w = world;
    if (P.ringActive(w) && Math.hypot(x - w.ring.x, y - w.ring.y) <= w.ring.r + 46) {
      const e = P.tryReTie(w);
      if (e) { handleEvents([e]); return true; }
    }
    if (w.mochi.mode === 'bubble' && !w.mochi.attached.length && P.bubbleAt(w, x, y, 30) === w.mochi.bubbleId) {
      const e = P.popBubble(w, w.mochi.bubbleId);
      if (e) { handleEvents([e]); return true; }
    }
    return false;
  }

  function handleTap(x, y) {
    // 1) 황금 고리 (Re-tie)
    if (world.ring && !world.ring.used && world.reTies > 0) {
      const rd = Math.hypot(x - world.ring.x, y - world.ring.y);
      if (rd <= world.ring.r + 46) {
        if (P.ringActive(world)) {
          const e = P.tryReTie(world);
          if (e) { handleEvents([e]); return; }
        } else if (world.mochi.mode === 'free') {
          // 아직 멀다 — 고리가 살짝 흔들림
          ringFx(world.ring.x, world.ring.y, 50, 'rgba(255,215,105,.7)', 0.3);
          sfx('click');
          return;
        }
      }
    }
    // 2) 비눗방울
    const bi = P.bubbleAt(world, x, y, 30);
    if (bi >= 0) {
      const e = P.popBubble(world, bi);
      if (e) { handleEvents([e]); return; }
    }
  }

  cv.addEventListener('pointerdown', function (e) {
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    pointerDown(e.clientX, e.clientY);
  });
  cv.addEventListener('pointermove', function (e) { if (swiping) { e.preventDefault(); pointerMove(e.clientX, e.clientY); } });
  cv.addEventListener('pointerup', function (e) { e.preventDefault(); pointerUp(e.clientX, e.clientY); });
  cv.addEventListener('pointercancel', function (e) { swiping = false; lastPt = null; });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') {
      if (!elMenu.hidden) return;
      e.preventDefault(); retryLevel();
    } else if (e.key === 'Enter' && !elResult.hidden) {
      e.preventDefault(); (elResNext.hidden ? elResRetry : elResNext).click();
    } else if (e.key === 'Escape') { closeSheets(); }
  });

  // 버튼들
  elStartBtn.addEventListener('click', function () { window.MochiAudio && window.MochiAudio.unlock(); sfx('pop-ui'); startLevel(pendingStart); });
  $('retryBtn').addEventListener('click', function () { if (world && mode !== 'menu') retryLevel(); });
  elResRetry.addEventListener('click', function () { sfx('click'); startLevel(cur); });
  elResNext.addEventListener('click', function () { sfx('click'); goNext(); });
  elResShare.addEventListener('click', function () {
    const txt = shareLine();
    sfx('click');
    copyText(txt).then(function (ok) {
      elResShare.classList.toggle('copied', !!ok);
      elResShare.textContent = i18nT(ok ? 'result.copied' : 'result.copyFail');
      if (shareTimer) clearTimeout(shareTimer);
      shareTimer = setTimeout(function () {
        shareTimer = null;
        if (!elResShare.hidden) { elResShare.classList.remove('copied'); elResShare.textContent = i18nT('result.share'); }
      }, 1700);
    });
  });
  $('lvBtn').addEventListener('click', function () { sfx('click'); railL.classList.contains('open') ? closeSheets() : openSheet('levels'); });
  $('skinBtn').addEventListener('click', function () { sfx('click'); railR.classList.contains('open') ? closeSheets() : openSheet('skins'); });
  $('menuLvBtn').addEventListener('click', function () { sfx('click'); openSheet('levels'); });
  $('menuSkinBtn').addEventListener('click', function () { sfx('click'); openSheet('skins'); });
  elSnd.addEventListener('click', function () {
    save.sound = !save.sound; persist();
    elSnd.setAttribute('aria-pressed', save.sound ? 'true' : 'false');
    elSnd.classList.toggle('off', !save.sound);
    if (window.MochiAudio) window.MochiAudio.setMuted(!save.sound);
    if (save.sound) sfx('pop-ui');
  });

  document.addEventListener('monomint:langchange', function (e) {
    lang = (e && e.detail && e.detail.lang) || (window.MonoMintI18n ? window.MonoMintI18n.lang : 'ko');
    refreshAll();
    elStartBtn.textContent = i18nT(totalStars() > 0 ? 'menu.continue' : 'menu.start');
    if (toastTimer > 0 && toastKey) elToast.textContent = i18nT(toastKey);
    if (!elResult.hidden && lastResult) fillResult(lastResult);
  });

  // ───────────────────────── 그리기: 로프/핀 ─────────────────────────
  function drawPins(c, w) {
    for (let i = 0; i < w.ropes.length; i++) {
      const r = w.ropes[i];
      if (!r.alive) continue;
      drawPin(c, r.ax, r.ay);
    }
  }
  function drawPin(c, x, y) {
    c.save();
    // 그림자
    c.fillStyle = 'rgba(80,44,16,.26)';
    c.beginPath(); c.ellipse(x + 4, y + 9, 21, 9, 0, 0, Math.PI * 2); c.fill();
    // 바깥 황동 테 (브러시드 브라스)
    const bg = c.createLinearGradient(x - 17, y - 17, x + 17, y + 17);
    bg.addColorStop(0, '#fff1bf'); bg.addColorStop(0.32, '#e8ba5c'); bg.addColorStop(0.7, '#b9802c'); bg.addColorStop(1, '#8a5a18');
    c.fillStyle = bg;
    c.beginPath(); c.arc(x, y, 17, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#6a4314'; c.lineWidth = 2.6; c.stroke();
    // 안쪽 나무 단추 (결이 살아 있는 자단빛 원목)
    const wg = c.createRadialGradient(x - 4, y - 5, 1, x, y, 11);
    wg.addColorStop(0, '#e8b680'); wg.addColorStop(0.58, '#b97c46'); wg.addColorStop(1, '#7a4a22');
    c.fillStyle = wg;
    c.beginPath(); c.arc(x, y, 10.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(95,53,22,.72)'; c.lineWidth = 1.8; c.stroke();
    // 나뭇결 호
    c.strokeStyle = 'rgba(126,72,28,.38)'; c.lineWidth = 1.4;
    c.beginPath(); c.arc(x, y + 1, 6.4, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
    // 실 구멍
    c.fillStyle = '#4a280e'; c.beginPath(); c.arc(x, y, 3.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(x - 1.3, y - 1.3, 1.1, 0, Math.PI * 2); c.fill();
    // 황동 광택
    c.strokeStyle = 'rgba(255,252,230,.92)'; c.lineWidth = 2.4; c.lineCap = 'round';
    c.beginPath(); c.arc(x, y, 13.4, Math.PI * 1.12, Math.PI * 1.48); c.stroke();
    c.fillStyle = 'rgba(255,240,190,.6)';
    c.beginPath(); c.arc(x + 8.8, y + 9, 2.2, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function strokeChain(c, pts, opt) {
    if (!pts || pts.length < 2) return;
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (opt.alpha != null) c.globalAlpha = opt.alpha;
    const path = function () {
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
        c.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      c.lineTo(last.x, last.y);
    };
    if (opt.glow) { c.shadowColor = opt.glow; c.shadowBlur = opt.glowBlur || 16; }
    // 외곽
    path(); c.strokeStyle = opt.outline || 'rgba(116,68,30,.5)'; c.lineWidth = (opt.width || 6.2) + 4.4; c.stroke();
    if (opt.glow) { c.shadowBlur = 0; c.shadowColor = 'transparent'; }
    // 속실
    path(); c.strokeStyle = opt.color || '#fff4d9'; c.lineWidth = opt.width || 6.2; c.stroke();
    // 하이라이트
    if (opt.alpha == null || opt.alpha > 0.5) {
      path(); c.strokeStyle = opt.hi || 'rgba(255,255,255,.55)'; c.lineWidth = 1.6; c.stroke();
    }
    c.restore();
  }

  function drawRopes(c, w) {
    for (let i = 0; i < w.ropes.length; i++) {
      const r = w.ropes[i];
      if (!r.alive) continue;
      const t = clamp((r.tension - 1) / 0.06, 0, 1); // 1.0~1.06 → 0~1
      const warm = r.retie;
      strokeChain(c, r.pts, {
        width: 5.6 + t * 1.8,
        color: warm ? (t > 0.4 ? '#ffe08a' : '#ffe9ad') : (t > 0.35 ? '#b9ffe9' : '#fff4d9'),
        outline: warm ? 'rgba(140,92,18,.55)' : 'rgba(116,68,30,.5)',
        glow: t > 0.3 ? (warm ? 'rgba(255,205,80,.85)' : 'rgba(95,245,205,.75)') : null,
        glowBlur: 10 + t * 14
      });
    }
  }
  function drawRemnants(c, w) {
    for (let i = 0; i < w.remnants.length; i++) {
      const rem = w.remnants[i];
      const a = clamp(rem.life / rem.max, 0, 1);
      const col = rem.kind === 'tail' ? '#ffe9ad' : '#fff4d9';
      strokeChain(c, rem.pts, { width: 5.4, color: col, alpha: Math.min(1, a * 1.5) * 0.95, outline: 'rgba(116,68,30,.4)' });
    }
  }

  // ───────────────────────── 그리기: 고리 ─────────────────────────
  function drawRing(c, w) {
    const ring = w.ring;
    if (!ring) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2);
    const active = P.ringActive(w);
    if (active) {
      // 지금 누르면 묶일 자리 — 고리에서 모찌까지 점선
      const nd = w.mochi.node;
      c.save();
      c.strokeStyle = '#b9740e'; c.lineWidth = 5; c.lineCap = 'round';
      c.setLineDash([3, 14]); c.lineDashOffset = -clock * 60;
      c.beginPath(); c.moveTo(ring.x, ring.y); c.lineTo(nd.x, nd.y); c.stroke();
      c.restore();
    }
    c.save();
    c.translate(ring.x, ring.y);
    if (ring.used) {
      c.globalAlpha = 0.28;
      c.strokeStyle = '#b79a5e'; c.lineWidth = 7;
      c.beginPath(); c.arc(0, 0, 27, 0.5, Math.PI * 1.55); c.stroke();
      c.restore(); return;
    }
    // 부드러운 금빛 후광 (디저트 크림 위에 번지는 따뜻한 빛)
    const haloR = 92 + pulse * 14;
    const hg = c.createRadialGradient(0, 0, 8, 0, 0, haloR);
    hg.addColorStop(0, 'rgba(255,216,104,' + (active ? 0.52 : 0.34) + ')');
    hg.addColorStop(0.45, 'rgba(255,198,74,' + (active ? 0.24 : 0.14) + ')');
    hg.addColorStop(1, 'rgba(255,190,60,0)');
    c.fillStyle = hg; c.beginPath(); c.arc(0, 0, haloR, 0, Math.PI * 2); c.fill();
    // 바깥 숨결
    if (active) {
      const rp = (clock * 1.4) % 1;
      c.globalAlpha = (1 - rp) * 0.85;
      c.strokeStyle = '#ffd54a'; c.lineWidth = 5;
      c.beginPath(); c.arc(0, 0, 40 + rp * 70, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    // 발광
    c.shadowColor = 'rgba(255,196,40,' + (active ? 0.95 : 0.55) + ')';
    c.shadowBlur = (active ? 34 : 18) + pulse * 12;
    const g = c.createLinearGradient(-28, -28, 28, 28);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(0.35, '#ffd34d'); g.addColorStop(0.7, '#e29a1c'); g.addColorStop(1, '#b9740e');
    c.strokeStyle = g; c.lineWidth = 10 + pulse * 1.6;
    c.beginPath(); c.arc(0, 0, 27 + pulse * 1.2, 0, Math.PI * 2); c.stroke();
    c.shadowBlur = 0;
    // 바깥 얇은 금테 + 안쪽 그림자 테두리
    c.strokeStyle = 'rgba(255,244,190,.85)'; c.lineWidth = 1.8;
    c.beginPath(); c.arc(0, 0, 34.5, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(150,92,16,.55)'; c.lineWidth = 1.8;
    c.beginPath(); c.arc(0, 0, 21.5, 0, Math.PI * 2); c.stroke();
    // 안쪽 하이라이트
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2.8;
    c.beginPath(); c.arc(0, 0, 31, Math.PI * 1.15, Math.PI * 1.55); c.stroke();
    // 궤도 반짝이
    for (let i = 0; i < 3; i++) {
      const a = clock * (active ? 2.2 : 1.1) + i * 2.094;
      const rx = Math.cos(a) * (46 + pulse * 4), ry = Math.sin(a) * (46 + pulse * 4);
      c.fillStyle = '#fff3b0'; c.shadowColor = '#ffd54a'; c.shadowBlur = 8;
      starPath(c, rx, ry, 6 + pulse * 2.4, 0.32, a); c.fill();
      c.shadowBlur = 0;
    }
    c.restore();
  }

  // ───────────────────────── 그리기: 비눗방울 ─────────────────────────
  function drawBubble(c, b, front) {
    if (b.state === 'popped') return;
    const holding = b.state === 'holding';
    const wob = holding ? 1 + 0.03 * Math.sin(clock * 7 + b.phase) : 1 + 0.02 * Math.sin(clock * 2.2 + b.phase);
    const r = b.r * wob;
    c.save();
    c.translate(b.x, b.y);
    if (!front) {
      // 몸통
      const g = c.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.08, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,.62)');
      g.addColorStop(0.55, 'rgba(200,240,255,.16)');
      g.addColorStop(0.86, 'rgba(140,215,250,.30)');
      g.addColorStop(1, 'rgba(255,255,255,.55)');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3.2;
      c.beginPath(); c.arc(0, 0, r - 1.5, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = 'rgba(110,190,235,.55)'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, r + 1.5, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
      // 내부 작은 방울들
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.beginPath(); c.arc(r * 0.34, r * 0.28, 5, 0, Math.PI * 2); c.arc(-r * 0.32, r * 0.42, 3.5, 0, Math.PI * 2); c.fill();
    } else {
      // 앞면 하이라이트
      c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 0, r * 0.74, Math.PI * 1.08, Math.PI * 1.42); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.85)';
      c.beginPath(); c.ellipse(-r * 0.42, -r * 0.46, 9, 5, -0.7, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // ───────────────────────── 그리기: 와플 범퍼 ─────────────────────────
  function drawBumper(c, b) {
    const q = clamp(b.squash, 0, 1);
    c.save();
    c.translate(b.x, b.y);
    // 그림자
    c.fillStyle = 'rgba(90,50,20,.16)';
    c.beginPath(); c.ellipse(6, b.r * 0.86, b.r * 0.9, b.r * 0.3, 0, 0, Math.PI * 2); c.fill();
    c.rotate(b.squashDir || 0);
    c.scale(1 + q * 0.2, 1 - q * 0.2);
    c.rotate(-(b.squashDir || 0));
    const s = b.r * 1.72;
    const r = b.r * 0.42;
    // 테두리(빵)
    rr(c, -s / 2, -s / 2, s, s, r);
    const g = c.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
    g.addColorStop(0, '#f8cf8b'); g.addColorStop(0.5, '#eab266'); g.addColorStop(1, '#d18d43');
    c.fillStyle = g; c.fill();
    c.strokeStyle = '#a9631f'; c.lineWidth = 7; c.stroke();
    // 격자
    c.save();
    rr(c, -s / 2 + 5, -s / 2 + 5, s - 10, s - 10, r - 4); c.clip();
    c.strokeStyle = 'rgba(150,86,24,.5)'; c.lineWidth = 5; c.lineCap = 'round';
    const step = s / 4.4;
    for (let i = -4; i <= 4; i++) {
      c.beginPath(); c.moveTo(-s / 2, i * step); c.lineTo(s / 2, i * step + 0.001); c.stroke();
      c.beginPath(); c.moveTo(i * step, -s / 2); c.lineTo(i * step + 0.001, s / 2); c.stroke();
    }
    c.strokeStyle = 'rgba(255,238,195,.55)'; c.lineWidth = 2;
    for (let i = -4; i <= 4; i++) {
      c.beginPath(); c.moveTo(-s / 2, i * step + 4); c.lineTo(s / 2, i * step + 4); c.stroke();
    }
    // 윤기
    const hg = c.createLinearGradient(-s / 2, -s / 2, 0, 0);
    hg.addColorStop(0, 'rgba(255,255,255,.42)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hg; c.beginPath(); c.ellipse(-s * 0.18, -s * 0.22, s * 0.24, s * 0.16, -0.6, 0, Math.PI * 2); c.fill();
    c.restore();
    c.restore();
  }

  // ───────────────────────── 그리기: 별 ─────────────────────────
  function drawStar(c, st) {
    if (st.taken) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3.4 + st.idx * 1.7);
    const R = st.r * 1.42 + pulse * 2 + st.pop * 6;
    c.save();
    c.translate(st.x, st.y);
    // 자석 흡입 고리
    if (st.pop > 0.02) {
      c.globalAlpha = 0.55 * st.pop;
      c.strokeStyle = '#ffd75e'; c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, R + 16 + 12 * st.pop, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    // 부드러운 후광 — 별 뒤로 번지는 꿀빛 동그라미
    const haloR = R * 2.5 + pulse * 6;
    const halo = c.createRadialGradient(0, 0, R * 0.5, 0, 0, haloR);
    halo.addColorStop(0, 'rgba(255,222,120,' + (0.34 + 0.1 * pulse + st.pop * 0.2) + ')');
    halo.addColorStop(0.5, 'rgba(255,208,96,.12)');
    halo.addColorStop(1, 'rgba(255,200,80,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(0, 0, haloR, 0, Math.PI * 2); c.fill();
    c.shadowColor = 'rgba(255,190,30,' + (0.65 + 0.3 * pulse) + ')';
    c.shadowBlur = 16 + pulse * 10 + st.pop * 14;
    const g = c.createLinearGradient(-R, -R, R, R);
    g.addColorStop(0, '#fff8c9'); g.addColorStop(0.45, '#ffd84a'); g.addColorStop(1, '#f2a80f');
    c.fillStyle = g;
    c.rotate(Math.sin(clock * 1.6 + st.idx) * 0.16 + st.pop * 0.5);
    starPath(c, 0, 0, R, 0.46, 0); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = '#b97a08'; c.lineWidth = 2.6; c.stroke();
    // 작은 광택
    c.fillStyle = 'rgba(255,255,255,.85)';
    c.beginPath(); c.ellipse(-R * 0.18, -R * 0.3, R * 0.16, R * 0.09, -0.6, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  // ───────────────────────── 그리기: 고양이 ─────────────────────────
  const CAT_SCALE_UP = 1.12; // 비주얼 마감: 캐릭터 존재감 +12%
  function drawCatSprite(c, img, x, baseY, hgt, opt) {
    opt = opt || {};
    const wdt = hgt * (img ? img.naturalWidth / img.naturalHeight : 0.74);
    // 부드러운 접지 그림자 (방사형 그라디언트)
    const shR = wdt * 0.52;
    c.save();
    c.translate(x, baseY - 1);
    c.scale(1, 0.24);
    const sg = c.createRadialGradient(0, 0, shR * 0.16, 0, 0, shR);
    sg.addColorStop(0, 'rgba(92,52,18,.26)'); sg.addColorStop(0.55, 'rgba(92,52,18,.13)'); sg.addColorStop(1, 'rgba(92,52,18,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(0, 0, shR, 0, Math.PI * 2); c.fill();
    c.restore();
    // 본체
    c.save();
    c.translate(x, baseY + (opt.bob || 0));
    const sc = opt.sc || 1;
    if (sc !== 1) c.scale(sc, sc);
    if (opt.rot) c.rotate(opt.rot);
    if (img) c.drawImage(img, -wdt / 2, -hgt, wdt, hgt);
    c.restore();
  }
  function drawCat(c, w, lv) {
    const img = IMG['cat-' + catExpr] || IMG['cat-wait'];
    const cat = lv.cat;
    const hgt = 330 * (cat.s || 0.72) * CAT_SCALE_UP;
    // 이미지 속 입 위치가 골인 지점에 오도록 스케일만큼 기저를 살짝 내린다
    const baseY = cat.y + (CAT_SCALE_UP - 1) * Math.max(0, cat.y - w.goal.y);
    // cat-anticipate: 모찌가 가까워질수록 고양이가 모찌 쪽으로 기울며 설렘에 들썩
    const ant = mode === 'play' ? catAnticipate : 0;
    let bob = 0, sc = 1 + catBounce * 0.07, rot = 0;
    if (mode === 'play') {
      if (ant > 0.01) {
        sc = 1 + 0.06 * ant;
        if (!REDUCED) {
          const dir = clamp((w.mochi.node.x - w.goal.x) / 220, -1, 1);
          rot = dir * 0.085 * ant + Math.sin(clock * 16) * 0.012 * ant;
          bob = Math.abs(Math.sin(clock * 13)) * 4.4 * ant;
          sc += 0.02 * ant * Math.sin(clock * 13);
        }
      }
    } else if (mode === 'lose') { sc = 1 - 0.03 * Math.min(1, loseShake); }
    if (catExpr === 'win') rot = Math.sin(clock * 10) * 0.03;
    // 입 골인 자리 은은한 빛 — 기대감이 차오르면 더 밝고 붉게 달아오름
    const gl = 0.5 + 0.5 * Math.sin(clock * (3 + ant * 4));
    const glowR = w.goal.r * (1.9 + ant * 0.8);
    const gg = Math.round(214 - ant * 58), gb = Math.round(110 - ant * 22);
    const rg = c.createRadialGradient(w.goal.x, w.goal.y, 4, w.goal.x, w.goal.y, glowR);
    rg.addColorStop(0, 'rgba(255,' + gg + ',' + gb + ',' + (mode === 'play' ? 0.32 + gl * 0.16 + ant * 0.2 : 0.25) + ')');
    rg.addColorStop(1, 'rgba(255,' + gg + ',' + gb + ',0)');
    c.fillStyle = rg;
    c.beginPath(); c.arc(w.goal.x, w.goal.y, glowR, 0, Math.PI * 2); c.fill();
    // 디저트 접시 도일리 — 고양이 발밑 크림 레이스
    drawDoily(c, cat.x, baseY + 5, hgt * 0.44, hgt * 0.086);
    drawCatSprite(c, img, cat.x, baseY, hgt, { sc: sc, bob: bob, rot: rot });
    if (mode === 'play' && ant > 0.05) drawCatAnticipation(c, w, ant);
  }

  // 고양이 발밑 디저트 도일리(레이스 페이퍼) — 베이커리 쇼케이스 접시 느낌
  function drawDoily(c, x, y, rx, ry) {
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(96,56,20,.16)';
    c.beginPath(); c.ellipse(0, ry * 0.34, rx * 1.02, ry * 0.9, 0, 0, Math.PI * 2); c.fill();
    // 스캘럽 레이스 테두리
    c.fillStyle = 'rgba(255,250,238,.88)';
    c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fill();
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      c.beginPath(); c.ellipse(Math.cos(a) * rx * 0.98, Math.sin(a) * ry * 0.98, rx * 0.085, ry * 0.2, a, 0, Math.PI * 2); c.fill();
    }
    // 안쪽 접시 테두리
    c.strokeStyle = 'rgba(214,168,112,.55)'; c.lineWidth = 2.6;
    c.beginPath(); c.ellipse(0, 0, rx * 0.82, ry * 0.76, 0, 0, Math.PI * 2); c.stroke();
    // 레이스 구멍 점
    c.fillStyle = 'rgba(206,158,104,.42)';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      c.beginPath(); c.ellipse(Math.cos(a) * rx * 0.68, Math.sin(a) * ry * 0.64, 3.2, 1.6, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // v0.1.1 cat-anticipate — 입 벌리기 기대감: 입가 숨결 고리 · 애타는 침 방울 · 와쿠와쿠 선
  function drawCatAnticipation(c, w, k) {
    const gx = w.goal.x, gy = w.goal.y, gr = w.goal.r;
    const beat = 0.5 + 0.5 * Math.sin(clock * 11);
    c.save();
    // 입 주변 금빛 기대감 파동 고리 (두 겹)
    c.strokeStyle = '#ffd257'; c.shadowColor = 'rgba(255,190,60,.9)'; c.shadowBlur = 14;
    c.globalAlpha = 0.55 * k; c.lineWidth = 3 + 2.2 * beat;
    c.beginPath(); c.arc(gx, gy, gr * (1.04 + 0.1 * beat * k), 0, Math.PI * 2); c.stroke();
    c.globalAlpha = 0.3 * k; c.lineWidth = 2.4;
    c.beginPath(); c.arc(gx, gy, gr * (1.34 + 0.18 * (1 - beat) * k), 0, Math.PI * 2); c.stroke();
    c.shadowBlur = 0;
    // 입가에 맺혀 출렁이는 침 방울
    const dx = gx + Math.sin(clock * 7) * 3 * k;
    const dy = gy + gr * 0.72 + Math.abs(Math.sin(clock * 5)) * 5 * k;
    const dr = 4.4 + 3.6 * k;
    c.globalAlpha = 0.88 * k;
    const dg = c.createRadialGradient(dx - dr * 0.3, dy - dr * 0.4, 0.5, dx, dy, dr * 1.7);
    dg.addColorStop(0, 'rgba(255,255,255,.95)'); dg.addColorStop(0.6, 'rgba(190,236,255,.85)'); dg.addColorStop(1, 'rgba(140,210,246,.15)');
    c.fillStyle = dg;
    c.beginPath();
    c.moveTo(dx, dy - dr * 1.8);
    c.bezierCurveTo(dx + dr * 1.15, dy - dr * 0.2, dx + dr * 0.95, dy + dr, dx, dy + dr);
    c.bezierCurveTo(dx - dr * 0.95, dy + dr, dx - dr * 1.15, dy - dr * 0.2, dx, dy - dr * 1.8);
    c.fill();
    // 두근두근 와쿠와쿠 선 (양 볼 옆 짧은 부채꼴)
    c.globalAlpha = 0.55 * k * (0.55 + 0.45 * beat);
    c.strokeStyle = '#ff8fa8'; c.lineWidth = 4; c.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      const bx = gx + side * (gr + 52), by = gy - 28;
      for (let i = 0; i < 3; i++) {
        const a = (side > 0 ? 0 : Math.PI) + side * (-0.55 + i * 0.55);
        const r0 = 10 + 4 * beat * k, r1 = r0 + 12 + 8 * k;
        c.beginPath();
        c.moveTo(bx + Math.cos(a) * r0, by + Math.sin(a) * r0);
        c.lineTo(bx + Math.cos(a) * r1, by + Math.sin(a) * r1);
        c.stroke();
      }
    }
    c.restore();
  }

  // ───────────────────────── 그리기: 타이틀 무대 (고양이·모찌 살짝 엿보기) ─────────────────────────
  function drawMenuScene(c) {
    // 고양이: 카드 아래에서 얼굴을 살짝 내밀고
    drawCatSprite(c, IMG['cat-wait'], W / 2, 1298, 330 * 0.72 * CAT_SCALE_UP, {
      sc: 1 + 0.018 * Math.sin(clock * 2.1), bob: Math.sin(clock * 2.1 + 0.5) * 2.5
    });
    // 모찌: 카드 위쪽 뒤로 살짝 (기본 딸기 모찌)
    const skin = skinById(save.skin);
    const mImg = IMG[skin.id] || IMG.strawberry;
    if (!mImg) return;
    const mh = 122 * CAT_SCALE_UP + 4;
    const mw = mh * (mImg.naturalWidth / mImg.naturalHeight);
    const mx = 655 + Math.sin(clock * 1.25) * 6;
    const my = 250 + Math.sin(clock * 1.9 + 0.8) * 5;
    c.save();
    const hg = c.createRadialGradient(mx, my, 8, mx, my, 92);
    hg.addColorStop(0, 'rgba(255,255,255,.6)'); hg.addColorStop(0.6, 'rgba(255,244,214,.24)'); hg.addColorStop(1, 'rgba(255,240,210,0)');
    c.fillStyle = hg; c.beginPath(); c.arc(mx, my, 92, 0, Math.PI * 2); c.fill();
    c.translate(mx, my); c.rotate(0.14 + Math.sin(clock * 1.05) * 0.045);
    c.drawImage(mImg, -mw / 2, -mh / 2, mw, mh);
    c.restore();
  }

  // ───────────────────────── 그리기: 모찌 ─────────────────────────
  function drawMochi(c, w, lv) {
    if (mochiGone) return;
    const skin = skinById(save.skin);
    const img = IMG[skin.id] || IMG.strawberry;
    if (!img) return;
    const nd = w.mochi.node;
    let x = nd.x, y = nd.y;
    const hgt0 = 122;
    let wdt = hgt0 * (img.naturalWidth / img.naturalHeight), hgt = hgt0;
    let tilt = clamp(w.mochi.vx * 0.00032, -0.55, 0.55);
    if (w.mochi.mode === 'bubble') tilt *= 0.3;
    // 비행 잔상
    if (w.mochi.mode === 'free') {
      trail.push({ x: x, y: y, t: clock });
      if (trail.length > 14) trail.shift();
      for (let i = 0; i < trail.length; i++) {
        const age = clock - trail[i].t;
        if (age > 0.22) continue;
        c.globalAlpha = (1 - age / 0.22) * 0.22;
        c.fillStyle = '#fff1cf';
        c.beginPath(); c.arc(trail[i].x, trail[i].y, 38 - age * 64, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    } else { trail.length = 0; }
    // 승리: 입으로 빨려 들어가며 사라짐
    let sc = 1;
    if (mode === 'win' && winAnim > 0) {
      const k = clamp(winAnim / 0.5, 0, 1);
      x = lerp(x, w.goal.x, easeOut(k)); y = lerp(y, w.goal.y, easeOut(k));
      sc = 1 - k * 0.82; tilt = lerp(tilt, 0, k);
      if (k >= 1) { mochiGone = true; return; }
    }
    // 튕김 스쿼시 + v0.1.1 말랑 스프링 탄성 + 비행 방향 스트레치
    const sq = clamp(mochiSquish * 0.9 + mochiSq, -0.45, 0.55);
    let st = 0;
    if (w.mochi.mode === 'free' && !REDUCED) {
      const spd = Math.hypot(w.mochi.vx, w.mochi.vy);
      st = clamp((Math.abs(w.mochi.vy) - Math.abs(w.mochi.vx)) / 14000, -0.07, 0.07) * clamp(spd / 320, 0, 1);
    }
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale((1 + sq * 0.16) * (1 - st), (1 - sq * 0.18) * (1 + st));
    c.scale(sc, sc);
    // 부드러운 후광
    const rg = c.createRadialGradient(0, 0, 12, 0, 0, 74);
    rg.addColorStop(0, 'rgba(255,255,255,.5)'); rg.addColorStop(0.7, 'rgba(255,240,210,.18)'); rg.addColorStop(1, 'rgba(255,240,210,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(0, 0, 74, 0, Math.PI * 2); c.fill();
    // 별 획득 금빛 반짝
    if (mochiGlow > 0.01) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.min(1, mochiGlow) * 0.85;
      const gg2 = c.createRadialGradient(0, 0, 8, 0, 0, 96);
      gg2.addColorStop(0, 'rgba(255,240,170,.95)'); gg2.addColorStop(0.45, 'rgba(255,208,80,.45)'); gg2.addColorStop(1, 'rgba(255,200,60,0)');
      c.fillStyle = gg2; c.beginPath(); c.arc(0, 0, 96, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    // 부드러운 접지 그림자
    c.save();
    c.translate(2, hgt * 0.3);
    c.scale(1, 0.34);
    const shR = wdt * 0.54;
    const sg = c.createRadialGradient(0, 0, shR * 0.12, 0, 0, shR);
    sg.addColorStop(0, 'rgba(104,60,22,.20)'); sg.addColorStop(0.6, 'rgba(104,60,22,.08)'); sg.addColorStop(1, 'rgba(104,60,22,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(0, 0, shR, 0, Math.PI * 2); c.fill();
    c.restore();
    c.drawImage(img, -wdt / 2, -hgt / 2, wdt, hgt);
    c.restore();
  }

  // ───────────────────────── 그리기: 칼날 궤적 ─────────────────────────
  function drawBlade(c) {
    if (!blade.length) return;
    const now = clock;
    // 오래된 점 제거
    while (blade.length && now - blade[0].t > 0.24) blade.shift();
    if (blade.length < 2) return;
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 1; i < blade.length; i++) {
      const a = blade[i - 1], b = blade[i];
      const age = now - b.t;
      const k = clamp(1 - age / 0.24, 0, 1);
      c.globalAlpha = k * 0.85;
      // 민트 빛
      c.strokeStyle = 'rgba(110,250,215,.9)'; c.shadowColor = 'rgba(110,250,215,.95)'; c.shadowBlur = 20;
      c.lineWidth = 4 + k * 12;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      // 흰 심
      c.shadowBlur = 0;
      c.strokeStyle = 'rgba(255,255,255,.98)'; c.lineWidth = 1.5 + k * 5.5;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    c.restore();
  }

  // ───────────────────────── 그리기: 절단 섬광 ─────────────────────────
  function drawCutFlash(c) {
    if (!cutFlash) return;
    const age = clock - cutFlash.t;
    if (age > 0.28) { cutFlash = null; return; }
    const k = 1 - age / 0.28;
    c.save();
    c.translate(cutFlash.x, cutFlash.y);
    c.rotate(cutFlash.ang || 0);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = k;
    // 칼이 지나간 자리 — 길게 번지는 민트·흰 칼자국 플래시
    const span = 120 * (1.2 - k * 0.5);
    const lg = c.createLinearGradient(-span, 0, span, 0);
    lg.addColorStop(0, 'rgba(185,255,233,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,.95)'); lg.addColorStop(1, 'rgba(185,255,233,0)');
    c.strokeStyle = lg; c.lineWidth = 3 + 9 * k; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-span, 0); c.lineTo(span, 0); c.stroke();
    // 4갈래 별 섬광
    c.globalAlpha = k * 0.9;
    c.fillStyle = '#fffbe6'; c.shadowColor = '#ffe9a8'; c.shadowBlur = 18;
    starPath(c, 0, 0, 46 * (0.5 + k * 0.9), 0.22, age * 2); c.fill();
    c.restore();
  }

  // ───────────────────────── 그리기: 힌트 (1판 점선 가위) ─────────────────────────
  function drawHint(c, w, lv) {
    if (!lv.hint) return;
    if (lv.hint.type === 'scissor') {
      const r = w.ropes[lv.hint.rope];
      if (!r || !r.alive) return;
      // 실을 따라 위아래로 움직이는 점선 절단선 + 가위
      const top = r.ay + 46, bot = Math.min(r.ay + 240, r.pts[r.pts.length - 1].y - 30);
      const cy = lerp(top, bot, 0.5 + 0.5 * Math.sin(clock * 2.3));
      const cx = r.ax;
      c.save();
      c.globalAlpha = 0.3 + 0.2 * Math.sin(clock * 5);
      c.strokeStyle = '#ffffff'; c.lineWidth = 3.4; c.setLineDash([14, 12]);
      c.lineDashOffset = -clock * 40;
      c.shadowColor = 'rgba(110,250,215,.8)'; c.shadowBlur = 10;
      c.beginPath(); c.moveTo(cx - 96, cy); c.lineTo(cx + 96, cy); c.stroke();
      c.restore();
      // 가위 아이콘 (오른쪽 끝)
      drawScissors(c, cx + 96 + 8 * Math.sin(clock * 2.3), cy, clock * 0.6);
    }
    // 비눗방울 힌트: 모찌를 싣고 있을 때 살짝 맥동
    for (let i = 0; i < w.bubbles.length; i++) {
      const b = w.bubbles[i];
      if (b.state !== 'holding' || w.status !== 'play') continue;
      const rp = (clock * 0.9) % 1;
      c.save();
      c.globalAlpha = (1 - rp) * 0.6;
      c.strokeStyle = '#bfefff'; c.lineWidth = 3;
      c.beginPath(); c.arc(b.x, b.y, b.r + 8 + rp * 42, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
  }
  function drawScissors(c, x, y, rot) {
    c.save();
    c.translate(x, y); c.rotate(Math.PI + rot * 0.25); c.scale(1, -1);
    c.shadowColor = 'rgba(90,50,20,.35)'; c.shadowBlur = 6;
    c.strokeStyle = '#7a4a22'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-4, -2); c.lineTo(22, 14); c.stroke();
    c.beginPath(); c.moveTo(-4, 2); c.lineTo(22, -14); c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = '#ffd34d'; c.lineWidth = 4;
    c.beginPath(); c.arc(-12, -8, 7, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(-12, 8, 7, 0, Math.PI * 2); c.stroke();
    c.restore();
  }

  // ───────────────────────── 메인 렌더 ─────────────────────────
  function render() {
    const c = ctx;
    c.setTransform(viewScaleX, 0, 0, viewScaleY, 0, 0);
    c.clearRect(0, 0, W, H);
    // 흔들림
    c.save();
    if (shake > 0.2) c.translate(rand(-1, 1) * shake, rand(-1, 1) * shake);
    c.drawImage(bgCanvas, 0, 0, W, H);
    drawDriftClouds(c);
    drawAmbient(c);
    if (!world) { c.restore(); return; }
    if (mode === 'menu') { drawMenuScene(c); c.restore(); return; }
    const lv = world.level;
    drawCat(c, world, lv);
    // 와플 범퍼
    for (let i = 0; i < world.bumpers.length; i++) drawBumper(c, world.bumpers[i]);
    // 비눗방울 (뒤)
    for (let i = 0; i < world.bubbles.length; i++) drawBubble(c, world.bubbles[i], false);
    // 고리
    drawRing(c, world);
    // 핀·로프·잔해
    drawPins(c, world);
    drawRemnants(c, world);
    drawRopes(c, world);
    // 별
    for (let i = 0; i < world.stars.length; i++) drawStar(c, world.stars[i]);
    // 모찌
    drawMochi(c, world, lv);
    // 비눗방울 (앞 하이라이트)
    for (let i = 0; i < world.bubbles.length; i++) drawBubble(c, world.bubbles[i], true);
    // 힌트
    if (mode === 'play') drawHint(c, world, lv);
    // 파티클·칼날·절단 섬광
    drawParticles(c);
    drawBlade(c);
    drawCutFlash(c);
    c.restore();

    // 플래시
    if (flash > 0.01) {
      c.save();
      if (flashHue >= 0.75) {
        const g = c.createRadialGradient(W / 2, H * 0.78, 20, W / 2, H * 0.78, H * 0.7);
        g.addColorStop(0, 'rgba(255,236,170,' + flash * 0.85 + ')'); g.addColorStop(1, 'rgba(255,236,170,0)');
        c.fillStyle = g;
      } else {
        c.fillStyle = 'rgba(255,240,190,' + flash * 0.6 + ')';
      }
      c.fillRect(0, 0, W, H);
      c.restore();
    }
  }

  // ───────────────────────── 루프 ─────────────────────────
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000; lastTs = ts;
    if (dt > 0.1) dt = 0.1;
    clock += dt;

    if (world && mode === 'play') {
      // cat-anticipate: 모찌가 고양이 입에 가까워질수록 기대감 상승
      const nd = world.mochi.node;
      const dGoal = Math.hypot(nd.x - world.goal.x, nd.y - world.goal.y);
      const reach = 520;
      let antTgt = clamp(1 - (dGoal - world.goal.r) / Math.max(60, reach - world.goal.r), 0, 1);
      if (world.mochi.vy > 60) antTgt = Math.min(1, antTgt + 0.08);
      catAnticipate += (antTgt - catAnticipate) * Math.min(1, dt * 10);
      if (catAnticipate > 0.3) {
        if (!catNoticed) {
          // 처음 눈치쳔 순간 — 하트·음표·침 방울이 톡 터진다
          catNoticed = true;
          if (!REDUCED) { emitAnticipationFx(world); emitAnticipationFx(world); emitAnticipationFx(world); }
        }
        catAntTimer -= dt;
        if (catAntTimer <= 0) {
          catAntTimer = lerp(0.3, 0.11, catAnticipate);
          if (!REDUCED) emitAnticipationFx(world);
        }
      } else {
        catAntTimer = 0;
        if (catAnticipate < 0.1) catNoticed = false;
      }
      if (hitstop > 0) {
        // 히트스톱: 2~3프레임 물리만 미세 정지 (파티클· Sparks는 계속 빛남)
        hitstop = Math.max(0, hitstop - dt);
      } else {
        // 고리에 묶을 수 있는 동안만 시간이 느려진다
        slow += ((P.ringActive(world) ? RING_SLOW : 1) - slow) * Math.min(1, dt * 22);
        acc += dt * slow;
        let guard = 0;
        while (acc >= 1 / 60 && guard < 4) {
          acc -= 1 / 60; guard++;
          const evs = P.step(world);
          if (evs.length) handleEvents(evs);
          if (mode !== 'play') break;
        }
        if (acc > 0.2) acc = 0;
        if (mode === 'play') watchStill(dt);
      }
    } else {
      catAnticipate += (0 - catAnticipate) * Math.min(1, dt * 8);
    }
    // 감쇠·스프링
    shake *= Math.pow(0.001, dt);
    flash = Math.max(0, flash - dt * 1.6);
    catBounce = Math.max(0, catBounce - dt * 2.2);
    mochiSquish = Math.max(0, mochiSquish - dt * 5.5);
    mochiSqV += (-340 * mochiSq - 16 * mochiSqV) * dt;
    mochiSq += mochiSqV * dt;
    mochiGlow = Math.max(0, mochiGlow - dt * 2.6);
    loseShake = Math.max(0, loseShake - dt * 1.5);
    if (winAnim > 0) winAnim += dt;

    updateParticles(dt);

    if (resultTimer > 0) {
      resultTimer -= dt;
      if (resultTimer <= 0) showResult();
    }
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) hideToast();
    }
    render();
  }

  // ───────────────────────── 시작 ─────────────────────────
  function boot() {
    loadSave();
    lang = (window.MonoMintI18n && window.MonoMintI18n.lang) || 'ko';
    if (window.MochiAudio) window.MochiAudio.setMuted(!save.sound);
    elSnd.setAttribute('aria-pressed', save.sound ? 'true' : 'false');
    elSnd.classList.toggle('off', !save.sound);
    resize();
    world = P.createWorld(LEVELS[0]); // 메뉴 배경용
    mode = 'menu';
    showMenu();
    loadImages().then(function () { render(); });
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* 읽기 전용 상태 창 (QA·검증 스크립트용 — 화면·조작에는 영향 없음) */
  window.__mochi = {
    get world() { return world; },
    get mode() { return mode; },
    get cur() { return cur; },
    get save() { return save; },
    get ready() { return Object.keys(IMG).length >= 8; },
    get anticipate() { return catAnticipate; },
    get hitstop() { return hitstop; },
    get slow() { return slow; },
    get reduced() { return REDUCED; },
    shareLine: shareLine,
    startLevel: startLevel,
    retry: retryLevel,
    P: P,
    LEVELS: LEVELS
  };
})();
