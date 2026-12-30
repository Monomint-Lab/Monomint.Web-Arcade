#!/usr/bin/env node
/* 23 모찌 배달 — 5판 실제 물리 클리어 검증기
 * 사용: node apps/23-mochi-drop/verify_levels.js
 * 각 판의 solution 스크립트를 physics.js의 실제 스텝(60Hz×8서브스텝)으로 재생해
 * 스와이프 절단(swipeCut)·Re-tie·비눗방울 팝만으로 3성 클리어가 되는지 확인한다.
 */
'use strict';
const path = require('path');
const P = require(path.join(__dirname, 'physics.js'));
const LEVELS = require(path.join(__dirname, 'levels.js')).LEVELS;

function cutAcross(w, ropeId, k) {
  const r = w.ropes.find(function (x) { return x.id === ropeId && x.alive; });
  if (!r) return [];
  const p = r.pts[k], q = r.pts[Math.min(k + 1, r.pts.length - 1)];
  let nx = -(q.y - p.y), ny = (q.x - p.x);
  const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
  const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
  return P.swipeCut(w, mx - nx * 30, my - ny * 30, mx + nx * 30, my + ny * 30);
}

function play(level, script, maxTick) {
  const w = P.createWorld(level);
  const events = [];
  const byTick = {};
  script.forEach(function (a) { (byTick[a.tick] = byTick[a.tick] || []).push(a); });
  let t = 0;
  for (; t < (maxTick || 900); t++) {
    const acts = byTick[t] || [];
    for (const a of acts) {
      if (a.cut) { const ev = cutAcross(w, a.cut.rope, a.cut.k == null ? 10 : a.cut.k); ev.forEach(function (e) { events.push(Object.assign({ t: t }, e)); }); }
      if (a.retie) { const e = P.tryReTie(w); if (e) events.push(Object.assign({ t: t }, e)); }
      if (a.pop != null) { const e = P.popBubble(w, a.pop); if (e) events.push(Object.assign({ t: t }, e)); }
    }
    const ev = P.step(w);
    ev.forEach(function (e) { events.push(Object.assign({ t: t }, e)); });
    if (w.status !== 'play') break;
  }
  return { w: w, events: events, ticks: t };
}

let pass = 0;
const rows = [];
LEVELS.forEach(function (lv) {
  const res = play(lv, lv.solution);
  const got = P.starsGot(res.w);
  const ok = res.w.status === 'won' && got === 3;
  if (ok) pass++;
  const types = res.events.filter(function (e) { return ['cut', 'retie', 'bubblePop', 'bubbleGrab', 'bumper', 'star', 'win', 'lose'].indexOf(e.type) >= 0; })
    .map(function (e) { return e.t + ':' + e.type + (e.type === 'star' ? '#' + (e.count) : ''); }).join(' ');
  rows.push((ok ? 'PASS' : 'FAIL') + ' · ' + lv.id + '판 ' + lv.name.ko + ' — ' + res.w.status +
    (res.w.status === 'lost' ? '(' + res.w.endReason + ')' : '') + ' · 별 ' + got + '/3 · ' + (res.ticks / 60).toFixed(2) + '초\n     ' + types);
});
console.log('=== 23 모찌 배달 v0.3.0 — 5판 물리 검증 ===');
rows.forEach(function (r) { console.log(r); });
console.log('RESULT: ' + pass + '/' + LEVELS.length + ' PASS');

// ───────────── 손맛 기준 (v0.2.0) ─────────────
// 정답 하나가 아니라, 타이밍 여유 · 끌려감 · 꼼수까지 본다.
const RING_SLOW = 0.4; // game.js 와 같은 값: 고리에 묶을 수 있는 동안의 시간 빠르기
let bad = 0;
function check(ok, label) { if (!ok) bad++; console.log((ok ? 'PASS' : 'FAIL') + ' · ' + label); }
function longest(ticks) { let best = 0, run = 0, prev = -9; ticks.forEach(function (t) { run = t === prev + 1 ? run + 1 : 1; prev = t; best = Math.max(best, run); }); return best; }
console.log('=== 손맛 기준 ===');
LEVELS.forEach(function (lv) {
  const last = lv.solution.length - 1, wins = [], full = [];
  for (let t = 0; t <= 150; t++) {
    if (last && t <= lv.solution[last - 1].tick) continue;
    const s = lv.solution.map(function (a, i) { return i === last ? Object.assign({}, a, { tick: t }) : a; });
    const w = play(lv, s, t + 500).w;
    if (w.status === 'won') { wins.push(t); if (P.starsGot(w) === 3) full.push(t); }
  }
  const k = lv.solution[last].retie ? 60 * RING_SLOW : 60;
  const a = longest(wins) / k, b = longest(full) / k;
  check(a >= 0.4 && b >= 0.2, lv.id + '판 마지막 동작 여유: 골인 ' + a.toFixed(2) + '초(≥0.40) · 별 3개 ' + b.toFixed(2) + '초(≥0.20)');
});
// 완전히 멈춘 뒤 자르면 골인되지 않아야 한다 (2·3판)
[2, 3].forEach(function (id) {
  const lv = LEVELS[id - 1], w = P.createWorld(lv);
  if (id === 3) { P.step(w); cutAcross(w, 0, 15); }
  for (let i = 0; i < 60 * 240; i++) P.step(w);
  cutAcross(w, id === 3 ? 1 : 0, 9);
  for (let i = 0; i < 400 && w.status === 'play'; i++) P.step(w);
  check(w.status === 'lost', id + '판 멈출 때까지 기다리기만 하면 골인 안 됨');
});
// 다시 묶기: 고리를 안 쓰면 별 3개 불가 · 묶은 뒤 한 프레임 이동량이 묶기 직전 속도를 크게 넘지 않음
[4, 5].forEach(function (id) {
  const lv = LEVELS[id - 1], base = lv.solution.filter(function (a) { return !a.retie; });
  let cheat = false;
  for (let p = 36; p < (id === 5 ? 200 : 37); p++) {
    const w = play(lv, base.map(function (a) { return a.pop != null ? { tick: p, pop: a.pop } : a; })).w;
    if (w.status === 'won' && P.starsGot(w) === 3) cheat = true;
  }
  check(!cheat, id + '판 황금 고리 없이 별 3개 불가');
  let worst = 0;
  for (let t = 20; t < 200; t++) {
    const w = P.createWorld(lv);
    let left = -1, v0 = 0;
    for (let i = 0; i < t + 24 && w.status === 'play'; i++) {
      base.forEach(function (a) { if (a.tick === i) { if (a.cut) cutAcross(w, a.cut.rope, a.cut.k); if (a.pop != null) P.popBubble(w, a.pop); } });
      if (i === t) { v0 = Math.hypot(w.mochi.vx, w.mochi.vy); if (!P.tryReTie(w)) break; left = 0; }
      P.step(w);
      if (left >= 0) worst = Math.max(worst, Math.hypot(w.mochi.vx, w.mochi.vy) / Math.max(v0, 600));
    }
  }
  check(worst < 2.2, id + '판 다시 묶은 뒤 최고 속도 ' + worst.toFixed(2) + '배(<2.2)');
});
console.log('FEEL: ' + (bad ? bad + ' FAIL' : 'ALL PASS'));
process.exit(pass === LEVELS.length && !bad ? 0 : 1);
