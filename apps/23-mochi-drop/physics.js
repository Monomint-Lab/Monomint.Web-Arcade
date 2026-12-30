/* 23 모찌 배달 (Mochi Drop) v0.2.0 — Verlet 로프·모찌 물리 엔진
 * 브라우저 전역(MochiPhysics) + Node(module.exports) 겸용. 화면과 무관한 순수 시뮬레이션.
 * v0.1.1: 절단 순간 양쪽 잘린 끝이 쫀득하게 되감기는 반동(recoil) 추가.
 * v0.2.0: 다시 묶기 부드럽게 감기 · 매달린 채로도 충돌 · 진자 감쇠 완화 · 두 줄일 때 모찌 이중 적분 수정.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MochiPhysics = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CFG = {
    W: 900, H: 1350,
    FPS: 60, SUB: 8,
    G: 1650,
    SEG: 16,
    MOCHI_R: 40,
    MAGNET: 150,
    STAR_R: 20,
    GOAL_R: 58,
    RING_RANGE: 220,
    BUBBLE_RISE: 178,
    BUBBLE_KICK: 300,
    RETIE_LIMIT: 1,
    ROPE_DAMP: 0.9999,   // 서브스텝마다 남는 속도 — 진자가 오래 살아 있게
    REEL_TIME: 0.35,     // 다시 묶은 실이 목표 길이로 감기는 시간(초)
    RETIE_MIN: 60,
    STUCK_SPEED: 26,
    STUCK_FRAMES: 85
  };

  function clonePt(p) { return { x: p.x, y: p.y, px: p.px, py: p.py }; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

  function createWorld(level) {
    const w = {
      level: level,
      W: CFG.W, H: CFG.H,
      t: 0, ticks: 0,
      ropes: [], remnants: [], stars: [], bumpers: [], bubbles: [],
      ring: null, reTies: level.reTies == null ? 0 : level.reTies,
      goal: { x: level.goal.x, y: level.goal.y, r: level.goal.r || CFG.GOAL_R },
      status: 'play', endReason: '',
      stat: { stuck: 0, cuts: 0, bumps: 0, reties: 0, bubbles: 0 }
    };
    const mx0 = level.mochi.x, my0 = level.mochi.y;
    const node = { x: mx0, y: my0, px: mx0, py: my0 };
    w.mochi = {
      node: node, x: mx0, y: my0, r: CFG.MOCHI_R,
      mode: level.ropes.length ? 'rope' : 'free',
      attached: [], bubbleId: -1, vx: 0, vy: 0, spin: 0
    };

    (level.ropes || []).forEach(function (r, i) {
      const dx = mx0 - r.ax, dy = my0 - r.ay;
      const d = Math.hypot(dx, dy) || 1;
      const n = r.n || Math.max(6, Math.round(d / CFG.SEG));
      const rest = (d / n) * (r.slack || 1);
      const pts = [];
      for (let j = 0; j < n; j++) {
        const u = j / n;
        pts.push({ x: r.ax + dx * u, y: r.ay + dy * u, px: r.ax + dx * u, py: r.ay + dy * u });
      }
      pts.push(node); // 공유 모찌 노드
      w.ropes.push({ id: i, ax: r.ax, ay: r.ay, pts: pts, rest: rest, alive: true, tension: 1, color: r.color || 0 });
      w.mochi.attached.push(i);
    });

    w.stars = (level.stars || []).map(function (s, i) {
      return { x: s.x, y: s.y, hx: s.x, hy: s.y, r: s.r || CFG.STAR_R, taken: false, idx: i, pop: 0 };
    });
    w.bumpers = (level.bumpers || []).map(function (b) {
      return { x: b.x, y: b.y, r: b.r || 64, e: b.e == null ? 0.97 : b.e, squash: 0, squashDir: 0 };
    });
    w.bubbles = (level.bubbles || []).map(function (b, i) {
      return {
        x: b.x, y: b.y, hx: b.x, hy: b.y, r: b.r || 72,
        ceiling: b.ceiling == null ? 130 : b.ceiling,
        state: 'idle', phase: i * 1.7 + 0.4, vx: 0, vy: 0
      };
    });
    if (level.ring) {
      const rl = level.ring.len || 0;
      w.ring = {
        x: level.ring.x, y: level.ring.y, r: 36, len: rl,
        range: level.ring.range || (rl ? rl + 25 : CFG.RING_RANGE), used: false
      };
    }
    return w;
  }

  // ---------- 제약 풀이 ----------
  function solveRope(r) {
    const pts = r.pts, rest = r.rest;
    pts[0].x = r.ax; pts[0].y = r.ay; pts[0].px = r.ax; pts[0].py = r.ay;
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j], b = pts[j + 1];
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1e-6) continue;
      const diff = (d - rest) / d;
      if (j === 0) { b.x -= dx * diff; b.y -= dy * diff; }
      else {
        dx *= diff * 0.5; dy *= diff * 0.5;
        a.x += dx; a.y += dy; b.x -= dx; b.y -= dy;
      }
    }
  }

  function solveRemnant(rem, w) {
    const pts = rem.pts;
    if (pts.length < 2) return;
    if (rem.pin === 'anchor') { pts[0].x = rem.ax; pts[0].y = rem.ay; pts[0].px = rem.ax; pts[0].py = rem.ay; }
    else if (rem.pin === 'mochi') {
      const nd = w.mochi.node;
      pts[0].x = nd.x; pts[0].y = nd.y;
      pts[0].px = pts[0].x - (nd.x - nd.px); pts[0].py = pts[0].y - (nd.y - nd.py);
    }
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j], b = pts[j + 1];
      let dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1e-6) continue;
      const diff = (d - rem.rest) / d;
      const aPinned = (j === 0 && (rem.pin === 'anchor' || rem.pin === 'mochi'));
      if (aPinned) { b.x -= dx * diff; b.y -= dy * diff; }
      else { dx *= diff * 0.5; dy *= diff * 0.5; a.x += dx; a.y += dy; b.x -= dx; b.y -= dy; }
    }
  }

  function ropeTension(r) {
    let max = 1;
    for (let j = 0; j < r.pts.length - 1; j++) {
      const a = r.pts[j], b = r.pts[j + 1];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d / r.rest > max) max = d / r.rest;
    }
    return max;
  }

  /** 다시 묶은 실을 목표 길이까지 조금씩 감거나 푼다. */
  function reelRope(r, dts) {
    r.reel.t = Math.min(1, r.reel.t + dts / CFG.REEL_TIME);
    const k = r.reel.t * r.reel.t * (3 - 2 * r.reel.t);
    r.rest = r.reel.from + (r.reel.to - r.reel.from) * k;
    if (r.reel.t >= 1) r.reel = null;
  }
  /** 실에 묶인 모찌를 태운 비눗방울은 실 길이 밖으로 나가지 못한다. */
  function tetherBubble(w, b) {
    for (let i = 0; i < w.mochi.attached.length; i++) {
      const r = w.ropes[w.mochi.attached[i]];
      const len = r.rest * (r.pts.length - 1);
      const dx = b.x - r.ax, dy = b.y - r.ay, d = Math.hypot(dx, dy);
      if (d > len) { b.x = r.ax + dx / d * len; b.y = r.ay + dy / d * len; }
    }
  }

  function lose(w, reason, ev) {
    if (w.status !== 'play') return;
    w.status = 'lost'; w.endReason = reason;
    ev.push({ type: 'lose', reason: reason });
  }

  function step(w) {
    const ev = [];
    if (w.status !== 'play') { w.t += 1 / CFG.FPS; return ev; }
    const dt = 1 / CFG.FPS, dts = dt / CFG.SUB;
    const g = w.level.gravity || CFG.G;
    const m = w.mochi, nd = m.node;
    const prevX = nd.x, prevY = nd.y;

    for (let s = 0; s < CFG.SUB; s++) {
      const tNow = w.t + s * dts;

      // 로프 자유 점 적분
      for (let ri = 0; ri < w.ropes.length; ri++) {
        const r = w.ropes[ri];
        if (!r.alive) continue;
        if (r.reel) reelRope(r, dts);
        for (let j = 1; j < r.pts.length - 1; j++) { // 끝점(모찌)은 아래에서 한 번만 적분
          const p = r.pts[j];
          const vx = (p.x - p.px) * CFG.ROPE_DAMP, vy = (p.y - p.py) * CFG.ROPE_DAMP;
          p.px = p.x; p.py = p.y;
          p.x += vx; p.y += vy + g * dts * dts;
        }
      }
      // 모찌 적분 (실이 몇 가닥이든 한 번만)
      if (m.mode === 'free' || m.mode === 'rope') {
        const damp = m.mode === 'rope' ? CFG.ROPE_DAMP : 0.9997;
        const vx = (nd.x - nd.px) * damp, vy = (nd.y - nd.py) * damp;
        nd.px = nd.x; nd.py = nd.y;
        nd.x += vx; nd.y += vy + g * dts * dts;
      }
      // 절단 잔해 적분
      for (let i = 0; i < w.remnants.length; i++) {
        const rem = w.remnants[i];
        for (let j = 1; j < rem.pts.length; j++) {
          const p = rem.pts[j];
          const vx = (p.x - p.px) * rem.drag, vy = (p.y - p.py) * rem.drag;
          p.px = p.x; p.py = p.y;
          p.x += vx; p.y += vy + g * dts * dts;
        }
      }

      // 제약 반복
      for (let it = 0; it < 3; it++) {
        for (let ri = 0; ri < w.ropes.length; ri++) if (w.ropes[ri].alive) solveRope(w.ropes[ri]);
        for (let i = 0; i < w.remnants.length; i++) solveRemnant(w.remnants[i], w);
      }

      // 비눗방울이 모찌를 싣고 부양
      if (m.mode === 'bubble') {
        const b = w.bubbles[m.bubbleId];
        if (!b || b.state !== 'holding') { m.mode = m.attached.length ? 'rope' : 'free'; m.bubbleId = -1; }
        else {
          const bidx = m.bubbleId;
          const ox = b.x, oy = b.y;
          b.vy = -CFG.BUBBLE_RISE;
          b.vx = Math.sin(tNow * 2.1 + b.phase) * 46;
          b.x += b.vx * dts;
          b.y += b.vy * dts;
          tetherBubble(w, b); // 실이 달려 있으면 실 길이까지만 떠오른다
          nd.px = nd.x - (b.x - ox); nd.py = nd.y - (b.y - oy);
          nd.x = b.x; nd.y = b.y;
          if (b.y <= b.ceiling) {
            b.state = 'popped';
            m.mode = m.attached.length ? 'rope' : 'free'; m.bubbleId = -1;
            nd.py = nd.y - (b.vy * 0.55) * dts; // 살짝 위로 튀며 터짐
            nd.px = nd.x - b.vx * dts;
            ev.push({ type: 'bubblePop', x: b.x, y: b.y, auto: true, idx: bidx });
            w.stat.bubbles++;
          }
        }
      }

      // 충돌 (와플 범퍼 / 비눗방울 진입) — 실에 매달려 있어도 똑같이 닿는다
      if (m.mode === 'free' || m.mode === 'rope') {
        const roped = m.mode === 'rope';
        for (let bi = 0; bi < w.bumpers.length; bi++) {
          const bp = w.bumpers[bi];
          const dx = nd.x - bp.x, dy = nd.y - bp.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          const minD = bp.r + m.r;
          if (d < minD) {
            const nx = d > 0.001 ? dx / d : 0, ny = d > 0.001 ? dy / d : -1;
            let vx = nd.x - nd.px, vy = nd.y - nd.py;
            const vn = vx * nx + vy * ny;
            if (vn < 0) {
              const e = bp.e;
              vx -= (1 + e) * vn * nx; vy -= (1 + e) * vn * ny;
              const outVn = vx * nx + vy * ny;
              const minOut = roped ? 0 : 190 * dts; // 최소 반발 속도 (매달린 채 기대면 떨지 않게 0)
              if (outVn < minOut) { vx += (minOut - outVn) * nx; vy += (minOut - outVn) * ny; }
              nd.x = bp.x + nx * minD; nd.y = bp.y + ny * minD;
              nd.px = nd.x - vx; nd.py = nd.y - vy;
              const speed = Math.sqrt(vx * vx + vy * vy) / dts;
              if (roped && -vn / dts < 60) continue; // 살짝 기댄 것은 튕김으로 세지 않는다
              bp.squash = Math.min(1, 0.55 + speed / 2200);
              bp.squashDir = Math.atan2(ny, nx);
              w.stat.bumps++;
              ev.push({ type: 'bumper', idx: bi, x: bp.x + nx * bp.r, y: bp.y + ny * bp.r, speed: speed });
            }
          }
        }
        for (let bi = 0; bi < w.bubbles.length; bi++) {
          const b = w.bubbles[bi];
          if (b.state !== 'idle') continue;
          if (dist(nd.x, nd.y, b.x, b.y) < b.r - m.r * 0.35) {
            b.state = 'holding';
            m.mode = 'bubble'; m.bubbleId = bi;
            nd.px = nd.x; nd.py = nd.y;
            ev.push({ type: 'bubbleGrab', idx: bi, x: b.x, y: b.y });
          }
        }
      }
    }

    // --- 프레임 단위 판정 ---
    m.vx = (nd.x - prevX) * CFG.FPS;
    m.vy = (nd.y - prevY) * CFG.FPS;

    // 팽팽함
    for (let ri = 0; ri < w.ropes.length; ri++) if (w.ropes[ri].alive) w.ropes[ri].tension = ropeTension(w.ropes[ri]);

    // 별 자석 흡입
    if (m.mode !== 'dead' && m.mode !== 'goal') {
      for (let i = 0; i < w.stars.length; i++) {
        const st = w.stars[i];
        if (st.taken) continue;
        const dx = nd.x - st.x, dy = nd.y - st.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < CFG.MAGNET) {
          const pull = Math.min(d, (260 + (CFG.MAGNET - d) * 3.2) * dt);
          if (d > 0.001) { st.x += dx / d * pull; st.y += dy / d * pull; }
          st.pop = Math.min(1, st.pop + dt * (1 - d / CFG.MAGNET) * 5);
          if (d < m.r * 0.72 + st.r * 0.6) {
            st.taken = true; st.pop = 1;
            ev.push({ type: 'star', idx: i, x: st.x, y: st.y, count: w.stars.filter(function (s) { return s.taken; }).length });
          }
        } else {
          st.pop = Math.max(0, st.pop - dt * 3);
        }
      }
    }

    // 골인
    if (m.mode !== 'goal' && dist(nd.x, nd.y, w.goal.x, w.goal.y) < w.goal.r) {
      m.mode = 'goal';
      w.status = 'won';
      const got = w.stars.filter(function (s) { return s.taken; }).length;
      ev.push({ type: 'win', stars: got, x: w.goal.x, y: w.goal.y });
    }

    // 이탈 / 정지 실패
    if (w.status === 'play') {
      if (nd.y > w.H + 140 || nd.x < -190 || nd.x > w.W + 190 || nd.y < -240) lose(w, 'fell', ev);
      else if (m.mode === 'free') {
        const sp = Math.hypot(nd.x - prevX, nd.y - prevY) * CFG.FPS;
        if (sp < CFG.STUCK_SPEED) w.stat.stuck++; else w.stat.stuck = 0;
        if (w.stat.stuck > CFG.STUCK_FRAMES) lose(w, 'stuck', ev);
      }
    }

    // 잔해 수명
    for (let i = w.remnants.length - 1; i >= 0; i--) {
      w.remnants[i].life -= dt;
      if (w.remnants[i].life <= 0) w.remnants.splice(i, 1);
    }
    // 범퍼 스쿼시 감쇠
    for (let i = 0; i < w.bumpers.length; i++) w.bumpers[i].squash *= 0.9;

    w.t += dt; w.ticks++;
    return ev;
  }

  // ---------- 입력 동작 ----------
  function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    // 바운딩 박스가 떨어져 있으면 교차 없음
    if (Math.max(ax, bx) < Math.min(cx, dx) || Math.max(cx, dx) < Math.min(ax, bx)) return false;
    if (Math.max(ay, by) < Math.min(cy, dy) || Math.max(cy, dy) < Math.min(ay, by)) return false;
    function cross(ox, oy, px, py, qx, qy) { return (px - ox) * (qy - oy) - (py - oy) * (qx - ox); }
    const d1 = cross(ax, ay, bx, by, cx, cy), d2 = cross(ax, ay, bx, by, dx, dy);
    const d3 = cross(cx, cy, dx, dy, ax, ay), d4 = cross(cx, cy, dx, dy, bx, by);
    // 끝점이 정확히 실 위에 걸린 경우(d=0)도 절단으로 인정
    const s1 = d1 > 0 ? 1 : (d1 < 0 ? -1 : 0), s2 = d2 > 0 ? 1 : (d2 < 0 ? -1 : 0);
    const s3 = d3 > 0 ? 1 : (d3 < 0 ? -1 : 0), s4 = d4 > 0 ? 1 : (d4 < 0 ? -1 : 0);
    return (s1 === 0 || s2 === 0 || s1 !== s2) && (s3 === 0 || s4 === 0 || s3 !== s4);
  }

  function cutRope(w, rope, k) {
    if (!rope.alive || w.status !== 'play') return false;
    const ev = [];
    rope.alive = false;
    const n = rope.pts.length - 1;
    const pa = rope.pts[k], pb = rope.pts[k + 1];
    const cx = (pa.x + pb.x) / 2, cy = (pa.y + pb.y) / 2;
    // 쫀득한 실 반동: 잘린 양쪽 끝이 각자의 고정점 쪽으로 말려 들어가며 튄다
    const dts = 1 / (CFG.FPS * CFG.SUB);
    const sdx = pb.x - pa.x, sdy = pb.y - pa.y;
    const sl = Math.hypot(sdx, sdy) || 1;
    const ux = sdx / sl, uy = sdy / sl;   // 절단점에서 모찌 쪽으로 뻗은 실 방향
    const nx = -uy, ny = ux;              // 직각 방향
    const side = (k % 2 ? 1 : -1);
    // 고정된 쪽 잔해
    if (k >= 1) {
      const pts = [];
      for (let j = 0; j <= k; j++) pts.push(clonePt(rope.pts[j]));
      const tip = pts[pts.length - 1];
      const fl = 210, sd = side * 95;
      tip.px = tip.x - (-ux * fl + nx * sd) * dts;
      tip.py = tip.y - (-uy * fl + ny * sd) * dts;
      if (pts.length > 2) {
        const mid = pts[pts.length - 2];
        mid.px = mid.x - (-ux * fl * 0.35 + nx * sd * 0.5) * dts;
        mid.py = mid.y - (-uy * fl * 0.35 + ny * sd * 0.5) * dts;
      }
      w.remnants.push({ pts: pts, rest: rope.rest, pin: 'anchor', ax: rope.ax, ay: rope.ay, life: 1.55, max: 1.55, kind: 'up', drag: 0.997, recoil: true });
    }
    // 모찌 쪽 꼬리 잔해
    if (k < n && w.mochi.attached.indexOf(rope.id) >= 0) {
      const tail = [];
      const nd = w.mochi.node;
      tail.push({ x: nd.x, y: nd.y, px: nd.px, py: nd.py });
      for (let j = n - 1; j >= k + 1; j--) tail.push(clonePt(rope.pts[j]));
      if (tail.length > 1) {
        const tip = tail[tail.length - 1];
        const fl = 190, sd = -side * 85;
        tip.px = tip.x - (ux * fl + nx * sd) * dts;
        tip.py = tip.y - (uy * fl + ny * sd) * dts;
        w.remnants.push({ pts: tail, rest: rope.rest, pin: 'mochi', life: 1.05, max: 1.05, kind: 'tail', drag: 0.994, recoil: true });
      }
      w.mochi.attached = w.mochi.attached.filter(function (id) { return id !== rope.id; });
      if (w.mochi.attached.length === 0 && w.mochi.mode === 'rope') w.mochi.mode = 'free';
    }
    w.stat.cuts++;
    ev.push({ type: 'cut', ropeId: rope.id, k: k, x: cx, y: cy, ax: rope.ax, ay: rope.ay });
    return { ev: ev, x: cx, y: cy };
  }

  /** 칼날 스와이프(월드 좌표 두 점)와 겹치는 살아 있는 로프를 자른다. */
  function swipeCut(w, ax, ay, bx, by) {
    if (w.status !== 'play') return [];
    const out = [];
    for (let ri = 0; ri < w.ropes.length; ri++) {
      const r = w.ropes[ri];
      if (!r.alive) continue;
      for (let j = 0; j < r.pts.length - 1; j++) {
        const p = r.pts[j], q = r.pts[j + 1];
        if (segIntersect(ax, ay, bx, by, p.x, p.y, q.x, q.y)) {
          const res = cutRope(w, r, j);
          if (res) { for (let i = 0; i < res.ev.length; i++) out.push(res.ev[i]); break; }
        }
      }
    }
    return out;
  }

  /** Re-tie: 빛나는 황금 고리에 1회만 새 실을 묶는다. */
  function tryReTie(w) {
    if (w.status !== 'play' || !w.ring || w.ring.used || w.reTies <= 0) return null;
    const m = w.mochi, nd = m.node;
    if (m.mode !== 'free') return null;
    const d = dist(nd.x, nd.y, w.ring.x, w.ring.y);
    if (d > w.ring.range || d < CFG.RETIE_MIN) return null;
    // 지금 거리 그대로 팽팽하게 묶은 뒤, 고리의 실 길이(len)까지 부드럽게 감는다
    const n = clamp(Math.round((w.ring.len || d) / CFG.SEG), 6, 22);
    const rest = d / n;
    const reel = w.ring.len ? { t: 0, from: rest, to: w.ring.len / n } : null;
    const ux = (nd.x - w.ring.x) / d, uy = (nd.y - w.ring.y) / d;
    const pts = [];
    const vx = nd.x - nd.px, vy = nd.y - nd.py;
    for (let j = 0; j < n; j++) {
      const x = w.ring.x + ux * rest * j, y = w.ring.y + uy * rest * j, k = j / n;
      pts.push({ x: x, y: y, px: x - vx * k, py: y - vy * k });
    }
    pts.push(nd);
    const id = w.ropes.length;
    w.ropes.push({ id: id, ax: w.ring.x, ay: w.ring.y, pts: pts, rest: rest, alive: true, tension: 1, color: 1, retie: true, reel: reel });
    m.attached = [id];
    m.mode = 'rope';
    w.ring.used = true;
    w.reTies = Math.max(0, w.reTies - 1);
    w.stat.reties++;
    return { type: 'retie', ropeId: id, x: w.ring.x, y: w.ring.y };
  }

  /** 비눗방울 터뜨리기 */
  function popBubble(w, idx) {
    if (w.status !== 'play') return null;
    const b = w.bubbles[idx];
    if (!b || b.state === 'popped') return null;
    const dts = 1 / (CFG.FPS * CFG.SUB);
    b.state = 'popped';
    if (w.mochi.mode === 'bubble' && w.mochi.bubbleId === idx) {
      const nd = w.mochi.node;
      w.mochi.mode = w.mochi.attached.length ? 'rope' : 'free'; w.mochi.bubbleId = -1;
      const vy = -CFG.BUBBLE_KICK, vx = b.vx * 0.5;
      nd.px = nd.x - vx * dts; nd.py = nd.y - vy * dts;
    }
    w.stat.bubbles++;
    return { type: 'bubblePop', idx: idx, x: b.x, y: b.y };
  }

  /** 화면의 점 하나 주변에서 터뜨릴 수 있는 비눗방울 찾기 */
  function bubbleAt(w, x, y, pad) {
    pad = pad || 26;
    for (let i = 0; i < w.bubbles.length; i++) {
      const b = w.bubbles[i];
      if (b.state === 'popped') continue;
      if (dist(x, y, b.x, b.y) <= b.r + pad) return i;
    }
    return -1;
  }

  function ringActive(w) {
    if (!w.ring || w.ring.used || w.reTies <= 0) return false;
    if (w.mochi.mode !== 'free') return false;
    const d = dist(w.mochi.node.x, w.mochi.node.y, w.ring.x, w.ring.y);
    return d <= w.ring.range && d >= CFG.RETIE_MIN;
  }

  /** 길게 누른 실처럼 로프 세그먼트 목록(렌더링/힌트용) */
  function ropeSegments(w) {
    const segs = [];
    for (let ri = 0; ri < w.ropes.length; ri++) {
      const r = w.ropes[ri];
      if (!r.alive) continue;
      for (let j = 0; j < r.pts.length - 1; j++) {
        segs.push({ ropeId: r.id, k: j, ax: r.pts[j].x, ay: r.pts[j].y, bx: r.pts[j + 1].x, by: r.pts[j + 1].y });
      }
    }
    return segs;
  }

  function starsGot(w) { return w.stars.filter(function (s) { return s.taken; }).length; }

  return {
    CFG: CFG, createWorld: createWorld, step: step, swipeCut: swipeCut,
    tryReTie: tryReTie, popBubble: popBubble, bubbleAt: bubbleAt, ringActive: ringActive,
    ropeSegments: ropeSegments, starsGot: starsGot, segIntersect: segIntersect, dist: dist
  };
});
