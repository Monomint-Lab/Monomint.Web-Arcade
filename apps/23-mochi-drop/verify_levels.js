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
console.log('=== 23 모찌 배달 v0.1.1 — 5판 물리 검증 ===');
rows.forEach(function (r) { console.log(r); });
console.log('RESULT: ' + pass + '/' + LEVELS.length + ' PASS');
process.exit(pass === LEVELS.length ? 0 : 1);
