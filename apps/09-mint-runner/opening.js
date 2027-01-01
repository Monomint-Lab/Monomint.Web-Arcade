/* MonoMint · NO.09 민트 러너 — opening.js v1.2.0 민트빛 새벽 언덕 무한 질주 오프닝
   첫 진입(탭 세션 1회) 때 한 번 뜨는 전체 화면 오프닝. 새 이미지 0장 — 캔버스 코드·CSS만 씁니다.
   - 민트빛 새벽 언덕을 민토가 끝없이 달리는 패럴랙스 무한 루프
     (별·해·빛살·구름·먼 산등성이·중간 언덕·나무·민토가 달리는 언덕·코인·앞풀·반딧불).
   - 「시작하기」: 오프닝을 걷고 바로 첫 판을 시작한다. 그 클릭 안에서 BGM(audio.js)을 켠다
     (사용자 동작 안에서만, 음소거면 아무것도 만들지 않는다).
   - 「건너뛰기」(Esc): 이번만 건너뛰고 시작 화면으로. 「다시 안 보기」를 체크하면
     localStorage monomint.runner.open = '0'으로 남긴다.
   - 같은 세션에서는 다시 뜨지 않는다(sessionStorage monomint.runner.opSess = '1').
     게임 저장 키(monomint.runner.v1)는 건드리지 않는다.
   - 오프닝 동안 html.rn-open-lock으로 스크롤을 잠그고 .app에 inert를 걸며, Tab은 오프닝 안에서만 돈다.
   - 다 걷힌 뒤 document에 'runner:opening-closed'(detail: {reason, never}) 이벤트를 보낸다.
     game.js가 「시작하기」일 때 첫 판을 시작한다. */
(function (root) {
  'use strict';

  var KEY_NEVER = 'monomint.runner.open';    /* '0' = 다시 안 보기 */
  var KEY_SESS = 'monomint.runner.opSess';   /* '1' = 이번 세션에 이미 봤음 */
  var LOCK_CLASS = 'rn-open-lock';
  var HIDE_MS = 340;
  var STAR_N = 64;
  var DUST_N = 22;
  var CLOUD_N = 6;
  var TREE_N = 9;
  var NEAR_SPEED = 72;     /* px/s 민토가 달리는 앞 언덕 */
  var MID_SPEED = 30;
  var FAR_SPEED = 13;
  var FG_SPEED = 150;

  var el = null, cv = null, ctx = null, startBtn = null, skipBtn = null, neverBox = null, appEl = null;
  var open = false, closing = false, alive = false, raf = 0, last = 0, t = 0, hideT = 0;
  var w = 0, h = 0, dpr = 1;
  var stars = [], dusts = [], clouds = [], trees = [], puffs = [];
  var glowSprite = null, warmSprite = null, cloudSprite = null;
  var puffAcc = 0;

  function calm() {
    try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }
  function readLS() { try { return root.localStorage.getItem(KEY_NEVER); } catch (e) { return null; } }
  function writeLS(v) { try { root.localStorage.setItem(KEY_NEVER, v); } catch (e) { /* 저장 못 해도 이번 방문은 적용 */ } }
  function readSS() { try { return root.sessionStorage.getItem(KEY_SESS); } catch (e) { return null; } }
  function writeSS(v) { try { root.sessionStorage.setItem(KEY_SESS, v); } catch (e) { /* 무시 */ } }

  function shouldShow() {
    if (readLS() === '0') return false;
    if (readSS() === '1') return false;
    return true;
  }
  function isOpen() { return open; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------- 캔버스: 민트빛 새벽 언덕 ---------- */
  function makeGlow(r, g, b) {
    var c = root.document.createElement('canvas');
    c.width = c.height = 32;
    var x = c.getContext('2d');
    var rg = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
    rg.addColorStop(0.35, 'rgba(' + r + ',' + g + ',' + b + ',.62)');
    rg.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = rg;
    x.fillRect(0, 0, 32, 32);
    return c;
  }

  /* a soft mint-cream cloud stamped from one small sprite (no image files) */
  function makeCloudSprite() {
    var c = root.document.createElement('canvas');
    c.width = 240; c.height = 96;
    var g = c.getContext('2d');
    var puffs0 = [[54, 62, 38], [94, 46, 44], [134, 40, 50], [176, 48, 42], [206, 64, 30], [124, 66, 56]];
    for (var i = 0; i < puffs0.length; i++) {
      var p = puffs0[i];
      var rg = g.createRadialGradient(p[0], p[1], 2, p[0], p[1], p[2]);
      rg.addColorStop(0, 'rgba(226,255,244,.95)');
      rg.addColorStop(0.55, 'rgba(206,252,236,.5)');
      rg.addColorStop(1, 'rgba(196,250,232,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(p[0], p[1], p[2], 0, 6.283);
      g.fill();
    }
    return c;
  }

  function horizonY() { return h * 0.46; }

  /* 언덕 곡선: worldX가 커지면(시간이 흐르면) 화면에서는 왼쪽으로 흐른다.
     민토가 달리는 앞 언덕은 타이틀과 아래 도크 사이의 빈 띠(≈0.62h)에 놓인다. */
  function hillY(kind, worldX) {
    var base, amp, lam;
    if (kind === 'far') { base = h * 0.46; amp = h * 0.05; lam = 360; }
    else if (kind === 'mid') { base = h * 0.525; amp = h * 0.04; lam = 250; }
    else { base = Math.min(h * 0.62, h - 185); amp = h * 0.028; lam = 215; }
    return base + Math.sin(worldX / lam) * amp + Math.sin(worldX / (lam * 0.37) + 1.7) * amp * 0.32;
  }

  function seed() {
    stars.length = 0; dusts.length = 0; clouds.length = 0; trees.length = 0; puffs.length = 0;
    for (var i = 0; i < STAR_N; i++) {
      stars.push({ fx: Math.random(), fy: Math.random() * 0.5, r: rand(0.8, 2.1), ph: rand(0, 6.28), sp: rand(0.7, 2.4) });
    }
    for (var j = 0; j < DUST_N; j++) {
      dusts.push({
        fx: Math.random(), fy: rand(0.3, 0.72), r: rand(1.4, 3.8),
        vy: rand(-11, -4), sway: rand(8, 22), ph: rand(0, 6.28), tw: rand(0.8, 2.2), alpha: rand(0.35, 0.8)
      });
    }
    for (var k = 0; k < CLOUD_N; k++) {
      clouds.push({
        fx: Math.random(), fy: rand(0.05, 0.32), s: rand(0.75, 1.5), sp: rand(5, 13),
        alpha: rand(0.1, 0.24), n: 3 + (k % 2)
      });
    }
    for (var m = 0; m < TREE_N; m++) {
      trees.push({ x: m * (w + 160) / TREE_N + rand(0, 60), s: rand(0.7, 1.25), kind: m % 3 });
    }
  }

  function resize() {
    if (!cv || !ctx) return;
    var rect = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: 0, height: 0 };
    w = Math.max(1, Math.round(rect.width || root.innerWidth || 360));
    h = Math.max(1, Math.round(rect.height || root.innerHeight || 640));
    dpr = Math.min(2, root.devicePixelRatio || 1);
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    draw();
  }

  function drawSky() {
    var hy = horizonY();
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#03131c');
    g.addColorStop(0.22, '#072a35');
    g.addColorStop(0.36, '#0d4a4c');
    g.addColorStop(0.43, '#2a8d7b');
    g.addColorStop(0.47, '#9cecc9');
    g.addColorStop(0.56, '#1d7a6c');
    g.addColorStop(0.82, '#083130');
    g.addColorStop(1, '#04201f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    /* 해 주변의 따뜻한 새벽 기운 */
    var sx = w * 0.72, sy = hy - h * 0.03;
    var rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 0.62);
    rg.addColorStop(0, 'rgba(210,255,224,.46)');
    rg.addColorStop(0.32, 'rgba(140,240,205,.16)');
    rg.addColorStop(1, 'rgba(140,240,205,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  function drawStars() {
    var hy = horizonY();
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var y = s.fy * hy * 0.9;
      var fade = Math.max(0, 1 - y / (hy * 0.85));
      var a = (calm() ? 0.65 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph))) * fade;
      if (a <= 0.02) continue;
      ctx.globalAlpha = Math.max(0.04, a * 0.85);
      ctx.fillStyle = '#eafff6';
      if (s.r > 1.7) { ctx.beginPath(); ctx.arc(s.fx * w, y, s.r * 0.75, 0, 6.283); ctx.fill(); }
      else ctx.fillRect(s.fx * w, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawSun() {
    var hy = horizonY();
    var sx = w * 0.72, sy = hy - h * 0.035 + (calm() ? 0 : Math.sin(t * 0.6) * 3);
    var r = Math.max(20, Math.min(40, Math.min(w, h) * 0.062));
    ctx.save();
    if (ctx.globalCompositeOperation !== undefined) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.95;
    if (warmSprite) ctx.drawImage(warmSprite, sx - r * 4.2, sy - r * 4.2, r * 8.4, r * 8.4);
    ctx.restore();
    /* 빛살 다섯 줄 — 아주 천천히 흔들린다 */
    ctx.save();
    if (ctx.globalCompositeOperation !== undefined) ctx.globalCompositeOperation = 'lighter';
    var swing = calm() ? 0 : Math.sin(t * 0.35) * 0.1;
    for (var i = 0; i < 5; i++) {
      var ang = (-0.9 + i * 0.45) + swing * (i % 2 ? 1 : -1);
      var len = Math.min(w, h) * (i % 2 ? 0.42 : 0.54);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      var lg = ctx.createLinearGradient(0, 0, 0, -len);
      lg.addColorStop(0, 'rgba(190,255,224,.20)');
      lg.addColorStop(1, 'rgba(190,255,224,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(-3, 0);
      ctx.lineTo(-len * 0.11, -len);
      ctx.lineTo(len * 0.11, -len);
      ctx.lineTo(3, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    /* 해 본체 */
    ctx.fillStyle = '#f4ffe6';
    ctx.globalAlpha = 0.96;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#fff4c8';
    ctx.beginPath(); ctx.arc(sx, sy, r * 1.22, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawClouds() {
    if (!cloudSprite) return;
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      var span = w + 260;
      var x = ((c.fx * span - (calm() ? 0 : t * c.sp)) % span + span) % span - 130;
      var y = c.fy * h;
      var sc = c.s * Math.max(0.7, Math.min(1.3, w / 420));
      var cw = 240 * sc, ch = 96 * sc;
      ctx.globalAlpha = c.alpha * 1.7;
      ctx.drawImage(cloudSprite, x - cw / 2, y - ch / 2, cw, ch);
    }
    ctx.globalAlpha = 1;
  }

  function hillPath(kind, scroll) {
    ctx.beginPath();
    ctx.moveTo(-8, h + 8);
    for (var x = -8; x <= w + 8; x += 12) {
      var wx = x + scroll;
      ctx.lineTo(x, hillY(kind, wx));
    }
    ctx.lineTo(w + 8, h + 8);
    ctx.closePath();
  }

  function drawHills() {
    var sFar = calm() ? 0 : t * FAR_SPEED;
    var sMid = calm() ? 0 : t * MID_SPEED;
    var sNear = calm() ? 0 : t * NEAR_SPEED;

    /* 먼 산등성이 — 옅은 민트 안개 */
    var gf = ctx.createLinearGradient(0, h * 0.5, 0, h * 0.72);
    gf.addColorStop(0, 'rgba(52,150,132,.72)');
    gf.addColorStop(1, 'rgba(18,86,82,.9)');
    ctx.fillStyle = gf;
    hillPath('far', sFar);
    ctx.fill();

    /* 중간 언덕 + 나무 실루엣 */
    var gm = ctx.createLinearGradient(0, h * 0.6, 0, h * 0.82);
    gm.addColorStop(0, '#125752');
    gm.addColorStop(1, '#0a3735');
    ctx.fillStyle = gm;
    hillPath('mid', sMid);
    ctx.fill();
    drawTrees(sMid);

    /* 민토가 달리는 앞 언덕 */
    var gn = ctx.createLinearGradient(0, h * 0.7, 0, h + 10);
    gn.addColorStop(0, '#1e8a76');
    gn.addColorStop(0.35, '#0f5f56');
    gn.addColorStop(1, '#041b1c');
    ctx.fillStyle = gn;
    hillPath('near', sNear);
    ctx.fill();
    /* 언덕 마루의 민트빛 이슬 선 */
    ctx.save();
    ctx.strokeStyle = 'rgba(166,251,232,.75)';
    ctx.lineWidth = Math.max(1.4, h * 0.0028);
    if (ctx.shadowBlur !== undefined) { ctx.shadowColor = 'rgba(56,242,199,.8)'; ctx.shadowBlur = 10; }
    ctx.beginPath();
    for (var x = -8; x <= w + 8; x += 12) {
      var y = hillY('near', x + sNear);
      if (x === -8) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawTrees(sMid) {
    if (!trees.length) return;
    var span = w + 160;
    for (var i = 0; i < trees.length; i++) {
      var tr = trees[i];
      var x = ((tr.x - (calm() ? 0 : t * MID_SPEED)) % span + span) % span - 70;
      if (x < -30 || x > w + 30) continue;
      var base = hillY('mid', x + sMid) + 2;
      var s = tr.s * Math.max(0.7, Math.min(1.2, w / 420));
      ctx.fillStyle = '#082b2b';
      ctx.fillRect(x - 1.3 * s, base - 20 * s, 2.6 * s, 20 * s);
      if (tr.kind === 0) {
        ctx.beginPath(); ctx.arc(x, base - 26 * s, 9 * s, 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.arc(x - 6 * s, base - 22 * s, 6.5 * s, 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 6 * s, base - 22 * s, 6.5 * s, 0, 6.283); ctx.fill();
      } else if (tr.kind === 1) {
        ctx.beginPath();
        ctx.moveTo(x, base - 40 * s);
        ctx.lineTo(x + 9 * s, base - 18 * s);
        ctx.lineTo(x - 9 * s, base - 18 * s);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.ellipse(x, base - 24 * s, 8 * s, 12 * s, 0, 0, 6.283); ctx.fill();
      }
    }
  }

  function drawCoins(sNear) {
    if (calm()) return;
    var rx = w * 0.3;
    var span = 174;
    for (var k = 0; k < 3; k++) {
      /* 화면 오른쪽에서 민토 쪽으로 흘러 들어오는 코인 세 개 */
      var x = rx + 86 + k * 58 - ((t * NEAR_SPEED) % span);
      if (x < rx + 30 || x > w + 20) continue;
      var y = hillY('near', x + sNear) - 24 - Math.sin(t * 3 + k * 1.1) * 2.5;
      var spin = Math.abs(Math.cos(t * 4 + k * 0.8)) * 0.7 + 0.3;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(spin, 1);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#38f2c7';
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#7efbe1';
      ctx.beginPath(); ctx.arc(0, 0, 6.2, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#e9fffa';
      ctx.beginPath(); ctx.ellipse(-1.6, -2.1, 2, 1.3, -0.5, 0, 6.283); ctx.fill();
      ctx.restore();
    }
  }

  /* 민토: 둥근 민트 젤리 몸 · 두 눈 · 잎사귀 하나 — 본편과 같은 얼굴로 언덕을 달린다 */
  function drawRunner(sNear) {
    var rx = w * 0.3;
    var gy = hillY('near', rx + sNear);
    var sz = Math.max(30, Math.min(46, w * 0.08));
    var bw = sz * 0.86, bh = sz * 1.08;
    var phase = calm() ? 0.7 : t * 11;
    var bob = calm() ? 0 : Math.abs(Math.sin(phase)) * 2.6;
    var x = rx - bw / 2, y = gy - bh - bob + 2;

    /* 바닥 그림자 */
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.beginPath();
    ctx.ellipse(rx, gy + 2.5, bw * 0.52 - bob * 0.8, 3.6, 0, 0, 6.283);
    ctx.fill();
    /* 몸 뒤 은은한 민트빛 후광 */
    if (glowSprite) {
      var gr = sz * 2.1;
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glowSprite, rx - gr, gy - bh * 0.55 - gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1;
    }

    /* 달리며 남기는 먼지 */
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      var a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a * 0.55;
      ctx.fillStyle = '#b6fce9';
      ctx.beginPath(); ctx.arc(p.x, p.y - p.vy * 0, p.r + (1 - a) * 4, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 발 두 개 — 번갈아 달리는 동작 */
    var f = Math.sin(phase);
    ctx.fillStyle = '#14b896';
    ctx.beginPath(); ctx.ellipse(x + bw * 0.28 + f * 3.4, gy - 1, 4.6, 3, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + bw * 0.72 - f * 3.4, gy - 1, 4.6, 3, 0, 0, 6.283); ctx.fill();

    /* 몸통 */
    var g = ctx.createLinearGradient(0, y, 0, y + bh);
    g.addColorStop(0, '#eafff8');
    g.addColorStop(0.45, '#8efae3');
    g.addColorStop(1, '#14b896');
    ctx.fillStyle = g;
    var rad = Math.min(bw, bh) * 0.42;
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + bw - rad, y);
    ctx.quadraticCurveTo(x + bw, y, x + bw, y + rad);
    ctx.lineTo(x + bw, y + bh - 3);
    ctx.quadraticCurveTo(x + bw, y + bh, x + bw - 4, y + bh);
    ctx.lineTo(x + 4, y + bh);
    ctx.quadraticCurveTo(x, y + bh, x, y + bh - 3);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.fill();
    ctx.strokeStyle = 'rgba(201,255,243,.85)';
    ctx.lineWidth = 1;
    ctx.stroke();

    /* 젤리 광택 두 겹 */
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(x + bw * 0.3, y + bh * 0.2, bw * 0.12, bh * 0.085, -0.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath(); ctx.ellipse(x + bw * 0.72, y + bh * 0.62, bw * 0.1, bh * 0.2, 0.35, 0, 6.283); ctx.fill();

    /* 눈 — 앞을 본다 */
    var ey = y + bh * 0.42, ex1 = x + bw * 0.52, ex2 = x + bw * 0.8;
    ctx.fillStyle = '#04120e';
    ctx.beginPath(); ctx.ellipse(ex1, ey, 2.3, 3.8, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(ex2, ey, 2.3, 3.8, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ex1 + 0.3, ey - 3.2, 1.2, 1.4);
    ctx.fillRect(ex2 + 0.3, ey - 3.2, 1.2, 1.4);
    /* 볼터치 */
    ctx.fillStyle = 'rgba(255,150,140,.42)';
    ctx.beginPath(); ctx.ellipse(x + bw * 0.88, ey + 5.5, 2.6, 1.7, 0, 0, 6.283); ctx.fill();

    /* 잎사귀 — 달리며 바람에 흔들린다 */
    var lx = x + bw * 0.42, ly = y + 1;
    var sway = calm() ? 0.1 : Math.sin(t * 9) * 0.22 - 0.12;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(-0.5 + sway);
    ctx.fillStyle = '#38f2c7';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-3.4, -10, 2.2, -14.5);
    ctx.quadraticCurveTo(7.8, -9, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(4,40,32,.4)';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(0.6, -2); ctx.quadraticCurveTo(1.2, -7, 2.4, -12); ctx.stroke();
    ctx.restore();
  }

  function drawForeground() {
    /* 앞풀 실루엣 — 가장 빠르게 흐르며 화면 아래를 받친다 */
    var sFg = calm() ? 0 : t * FG_SPEED;
    var span = 96;
    ctx.fillStyle = '#03181a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h);
    for (var x = -8; x <= w + 8; x += 8) {
      var wx = x + sFg;
      var blade = Math.sin(wx / 22) * 0.5 + 0.5;
      var y = h - 10 - blade * 22 - Math.sin(wx / 7) * 5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 8, h);
    ctx.closePath();
    ctx.fill();
    /* 앞풀 위 작은 반딧불 점 */
    ctx.fillStyle = 'rgba(166,251,232,.5)';
    for (var k = 0; k < 8; k++) {
      var px = ((k * 137 - sFg * 0.9) % (w + 40) + w + 40) % (w + 40) - 20;
      var py = h - 30 - ((k * 53) % 40) - Math.sin(t * 2 + k) * 4;
      ctx.beginPath(); ctx.arc(px, py, 1.5, 0, 6.283); ctx.fill();
    }
  }

  function drawDust() {
    if (!glowSprite) return;
    for (var i = 0; i < dusts.length; i++) {
      var d = dusts[i];
      var tw = calm() ? 0.66 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph));
      var r = d.r * (2.3 + (calm() ? 0 : 0.4 * Math.sin(t * d.tw * 0.7 + d.ph)));
      var x = d.fx * w + (calm() ? 0 : Math.sin(t * 0.4 + d.ph) * d.sway);
      var y = d.fy * h;
      ctx.globalAlpha = Math.max(0.05, d.alpha * tw * 0.8);
      ctx.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!ctx || !w || !h) return;
    ctx.clearRect(0, 0, w, h);
    drawSky();
    drawStars();
    drawSun();
    drawClouds();
    drawHills();
    var sNear = calm() ? 0 : t * NEAR_SPEED;
    drawCoins(sNear);
    drawRunner(sNear);
    drawForeground();
    drawDust();
  }

  function step(dt) {
    /* 민토 발밑 먼지 */
    puffAcc += dt;
    if (puffAcc >= 0.13) {
      puffAcc = 0;
      var rx = w * 0.3 - 12;
      puffs.push({ x: rx, y: hillY('near', rx + t * NEAR_SPEED) - 2, life: 0.5, max: 0.5, r: 1.6 + Math.random() * 1.8, vy: 7 + Math.random() * 8 });
    }
    for (var i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i];
      p.life -= dt;
      p.x -= NEAR_SPEED * 0.5 * dt;
      p.y -= p.vy * dt;
      if (p.life <= 0) puffs.splice(i, 1);
    }
  }

  function frame(ts) {
    if (!alive) return;
    if (!open || (el && el.hidden)) { halt(); return; }
    raf = root.requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.05) dt = 0.05;
    t += dt;
    step(dt);
    draw();
  }
  function start() {
    if (alive || calm() || !ctx || !open) return;
    alive = true;
    last = 0;
    raf = root.requestAnimationFrame(frame);
  }
  function halt() {
    alive = false;
    if (raf) { if (root.cancelAnimationFrame) root.cancelAnimationFrame(raf); raf = 0; }
  }

  /* ---------- 닫기·열기 ---------- */
  function controls() {
    var out = [];
    if (startBtn) out.push(startBtn);
    if (neverBox) out.push(neverBox);
    if (skipBtn) out.push(skipBtn);
    return out;
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close('skip'); return; }
    if (e.key !== 'Tab') return;
    var list = controls();
    if (!list.length) return;
    var i = list.indexOf(root.document.activeElement);
    e.preventDefault();
    if (e.shiftKey) list[(i <= 0 ? list.length : i) - 1].focus();
    else list[(i < 0 || i >= list.length - 1) ? 0 : i + 1].focus();
  }

  function show() {
    if (!el || open) return;
    open = true;
    closing = false;
    writeSS('1');
    if (root.clearTimeout) root.clearTimeout(hideT);
    el.hidden = false;
    if (el.classList) el.classList.remove('is-out');
    root.document.documentElement.classList.add(LOCK_CLASS);
    if (appEl) appEl.setAttribute('inert', '');
    resize();
    if (calm()) draw(); else start();
    if (startBtn && startBtn.focus) { try { startBtn.focus({ preventScroll: true }); } catch (e) { /* 무시 */ } }
  }

  function close(reason) {
    if (!el || !open || closing) return;
    closing = true;
    var never = !!(neverBox && neverBox.checked);
    if (never) writeLS('0');
    /* 「시작하기」를 누른 그 동작 안에서 BGM을 켠다(음소거면 audio.js가 아무것도 만들지 않는다) */
    if (reason === 'start' && root.RunnerAudio && root.RunnerAudio.bgm) {
      try {
        var RA = root.RunnerAudio;
        if (!RA.isMuted || !RA.isMuted()) { RA.unlock(); RA.bgm(true); }
      } catch (e) { /* 소리가 안 나도 오프닝은 걷힌다 */ }
    }
    if (el.classList) el.classList.add('is-out');
    root.document.documentElement.classList.remove(LOCK_CLASS);
    halt();
    var finish = function () {
      hideT = 0;
      if (!closing) return;
      open = false;
      closing = false;
      el.hidden = true;
      if (el.classList) el.classList.remove('is-out');
      if (appEl) appEl.removeAttribute('inert');
      var ev;
      try {
        ev = new root.CustomEvent('runner:opening-closed', { detail: { reason: reason, never: never } });
      } catch (e2) {
        ev = root.document.createEvent('CustomEvent');
        ev.initCustomEvent('runner:opening-closed', false, false, { reason: reason, never: never });
      }
      try { root.document.dispatchEvent(ev); } catch (e3) { /* 무시 */ }
      if (reason !== 'start') {
        var back = root.document.getElementById('startBtn');
        if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e4) { /* 무시 */ } }
      }
    };
    if (root.clearTimeout) root.clearTimeout(hideT);
    hideT = root.setTimeout(finish, calm() ? 0 : HIDE_MS);
  }

  function mount() {
    var doc = root.document;
    if (!doc || el) return;
    el = doc.getElementById('opening');
    if (!el) return;
    cv = doc.getElementById('opFx');
    ctx = (cv && cv.getContext) ? cv.getContext('2d') : null;
    startBtn = doc.getElementById('opStart');
    skipBtn = doc.getElementById('opSkip');
    neverBox = doc.getElementById('opNever');
    appEl = doc.querySelector('.app');
    if (!startBtn || !skipBtn) return;
    startBtn.addEventListener('click', function () { close('start'); });
    skipBtn.addEventListener('click', function () { close('skip'); });
    doc.addEventListener('keydown', function (e) { if (open) onKey(e); });
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) halt();
      else if (open && !calm()) start();
    });
    try {
      var mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
      if (mq) {
        var onReduce = function () {
          if (calm()) { halt(); draw(); }
          else if (open && !alive) start();
        };
        if (mq.addEventListener) mq.addEventListener('change', onReduce);
        else if (mq.addListener) mq.addListener(onReduce);
      }
    } catch (e) { /* 무시 */ }
    glowSprite = makeGlow(196, 255, 236);
    warmSprite = makeGlow(255, 248, 210);
    cloudSprite = makeCloudSprite();
    if (root.ResizeObserver && cv) { try { new root.ResizeObserver(function () { resize(); }).observe(cv); } catch (e) { /* 무시 */ } }
    else if (root.addEventListener) root.addEventListener('resize', resize);
    if (shouldShow()) show();
    else { el.hidden = true; }
  }

  if (root.document && root.document.addEventListener) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else {
      mount();
    }
  }

  var RO = {
    KEY_NEVER: KEY_NEVER,
    KEY_SESS: KEY_SESS,
    LOCK_CLASS: LOCK_CLASS,
    isOpen: isOpen,
    shouldShow: shouldShow,
    show: show,
    close: close,
    get reduced() { return calm(); },
    get alive() { return alive; },
    get t() { return t; },
    get stars() { return stars.length; },
    get dust() { return dusts.length; },
    get clouds() { return clouds.length; },
    get trees() { return trees.length; },
    _mount: mount
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = RO; }
  root.RunnerOpening = RO;
})(typeof window !== 'undefined' ? window : globalThis);
