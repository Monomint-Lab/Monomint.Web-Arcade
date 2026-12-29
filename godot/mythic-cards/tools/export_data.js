/* 웹판(apps/16-card-album)의 카드·규칙 표·그림을 고돗판 data/로 옮긴다.
   node tools/export_data.js   (웹판 데이터를 바꾸면 다시 실행)
   - data/game.json : 카드 400장 + 완성 기념 10장, 등급·속성·기술·목표·족보·부적·사건 표
   - data/art.gz    : 카드 id → SVG 글자 (gzip) — 이미지 파일은 만들지 않는다
   - tests/parity.json : 같은 시드로 웹 규칙을 돌린 결과. 고돗 규칙이 똑같이 나와야 한다 */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..'), WEB = path.join(ROOT, '../../apps/16-card-album');
const C = require(path.join(WEB, 'cards.js')), B = require(path.join(WEB, 'battle.js')), P = require(path.join(WEB, 'poker.js'));
global.window = {}; require(path.join(WEB, 'i18n.js'));
const I = global.window.MM_I18N || {};

const card = c => ({ id: c.id, reg: c.reg, n: c.n, no: c.no, tier: c.tier, keep: !!c.keep, ko: c.ko, en: c.en, el: c.el, skill: c.skill,
  sko: c.sko, sen: c.sen, dko: c.dko, den: c.den, lko: c.lko || '', len: c.len || '', atk: c.atk, hp: c.hp });
const cards = C.ALL.concat(C.KEEPSAKES);
const pair = k => [(I.ko || {})[k] || '', (I.en || {})[k] || ''];
const game = {
  cards: cards.map(card), rarities: C.RARITIES, elements: C.ELEMENTS, skills: C.SKILLS, regions: C.REGIONS,
  goals: C.GOALS.map(g => Object.assign({}, g, { ko: pair('goal.' + g.id)[0], en: pair('goal.' + g.id)[1] })),
  hands: P.HANDS, effects: P.EFFECTS, rules: P.RULES, relics: P.RELICS, events: P.EVENTS,
  event_text: Object.fromEntries(Object.keys(P.EVENTS).map(id => [id, {}]))
};
const evKeys = Object.keys(I.ko || {}).filter(k => /^ev\.|^event/.test(k));
evKeys.forEach(k => { const m = /^(?:ev|event)\.(\w+)\.(\w+)$/.exec(k); if (m && game.event_text[m[1]]) game.event_text[m[1]][m[2]] = pair(k); });
fs.writeFileSync(path.join(ROOT, 'data/game.json'), JSON.stringify(game));

const art = {};
cards.forEach(c => {
  art[c.id] = C.art(c.id, false, 'card').replace(/ class="[^"]*"| aria-hidden="true"| focusable="false"/g, '')
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="168" ').replace(/_[0-9a-z]+(?=["\)])/g, '');
});
fs.writeFileSync(path.join(ROOT, 'data/art.gz'), zlib.gzipSync(JSON.stringify(art), { level: 9 }));

/* ---- 비교 테스트 값 ---- */
const out = { packs: [], duels: [], codes: [], stages: [], hands: [], runs: [], goals: null, daily: [], weekend: [], season: null };
for (const [seed, kind] of [[1, 'basic'], [2, 'premium'], [77, 'basic']]) {
  const s = C.newState(), r = C.mulberry32(seed); s.coins = 100000; const log = [];
  for (let i = 0; i < 90; i++) { const p = C.openPack(s, r, C.REGIONS[i % 3].id, kind, '2026-12-29'); log.push([p.cards.map(x => x.id + (x.isNew ? '+' : '') + (x.guaranteed ? '!' : '')).join(' '), p.completed]); }
  C.sellAllDupes(s, 'kr'); C.shardAllDupes(s, 'jp');
  out.packs.push({ seed, kind, log, coins: s.coins, shards: s.shards, own: C.ownedCount(s), ready: C.goalsReady(s) });
}
for (let n = 1; n <= 30; n++) { const g = B.stage(n); out.stages.push([g.reg, g.ids, g.mult, B.reward(n, true), P.target(n), P.foeOf(n).id]); }
for (let k = 0; k < 60; k++) {
  const s = C.newState(), r = C.mulberry32(500 + k); C.ALL.forEach((c, i) => { if ((i * 7 + k) % 5 < 2) s.owned[c.id] = 1 + (i % 9); });
  const pool = C.ALL.filter(c => s.owned[c.id]); const deck = [];
  while (deck.length < 5) { const c = pool[Math.floor(r() * pool.length)]; if (!deck.includes(c.id)) deck.push(c.id); }
  const b = B.newBattle(deck, 1 + k % 30, { st: s }), ev = [];
  let guard = 0; while (!b.over && guard++ < 200) { const mv = B.autoMove(b), pv = B.preview(b, mv); ev.push([mv, pv.dmg, pv.heal]); B.round(b, mv, r).forEach(e => ev.push([e.t, e.who, e.amt === undefined ? -1 : e.amt])); }
  out.duels.push({ seed: 500 + k, k, deck, n: b.stage, over: b.over, turn: b.turn, ev, first: b.p.team.map(u => [u.max, u.atk]) });
  out.codes.push([deck, deck.map(id => s.owned[id]), B.encodeDeck(s.owned, deck)]);
}
for (let k = 0; k < 40; k++) {
  const s = C.newState(), r = C.mulberry32(900 + k); C.ALL.forEach((c, i) => { if ((i * 11 + k) % 10 < 1 + k % 6) s.owned[c.id] = 1 + (i % 6); });
  const reg = C.REGIONS[k % 10].id; s.runClear[reg] = k % 5;
  const date = '2026-12-' + String(1 + k % 28).padStart(2, '0');
  const run = k % 4 === 3 ? P.newDailyRun(s, date) : P.newRun(s, r, reg), log = [JSON.stringify(run.map)];
  let g = 0;
  while (!run.over && g++ < 40) {
    const ch = P.choices(run), col = ch[Math.floor(r() * ch.length)], ev = P.step(s, run, col, r);
    if (ev.kind === 'fight') {
      const rd = ev.round; log.push(['fight', rd.foe, rd.maxHp, rd.hand.map(h => h.id + (h.lent ? '~' : '')).join(' ')].join('|'));
      while (!rd.over) {
        if (rd.swaps > 0 && r() < 0.4) { P.swap(rd, [0, 2]); continue; }
        const m = 1 + Math.floor(r() * Math.min(5, rd.hand.length)), idx = rd.hand.map((_, i) => i).slice(0, m), x = P.play(s, rd, idx);
        log.push([x.hand, x.chips, x.mult, x.total, x.cards.join(' '), x.steps.length].join('|'));
      }
      if (rd.over === 'lose' && run.row < 5) { rd.over = 'win'; }
      const a = P.afterFight(s, run, rd, r); log.push('after|' + (a.gold || 0) + '|' + (a.coins || 0));
    } else if (ev.kind === 'shop') { log.push('shop|' + ev.offer.join(' ')); if (P.buy(run, ev.offer[0])) log.push('buy|' + ev.offer[0]); P.leaveShop(run); }
    else { log.push(ev.kind + '|' + (ev.id || '')); const w = r() < 0.5 ? 'a' : 'b', o = P.choose(run, w, r); if (!o.ok) { P.choose(run, w === 'a' ? 'b' : 'a', r); } log.push('gold|' + run.gold + '|' + run.relics.join(' ')); }
  }
  out.runs.push({ k, reg, date, log, over: run.over, coins: s.coins });
}
['2026-12-29', '2027-01-02', '2027-01-03', '2027-02-28'].forEach(d => { const p = P.dailyPlan(d); out.daily.push([d, p.reg, p.boss, p.seed]); const wk = P.nextWeekend(d), w = P.weekendPlan(wk); out.weekend.push([d, P.weekendKey(d), wk, w.reg, w.boss]); });
{ const s = C.newState(); s.region = 'gr'; const r = C.mulberry32(5), l = []; for (let i = 0; i < 24; i++) { const d = new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10); const got = C.addStars(s, 5, d), a = C.attend(s, r, d), c = C.claimSeason(s, r, d); l.push([d, got, a.day, a.coins, c ? c.steps : 0, s.coins, s.shards, C.seasonDaysLeft(d)]); } out.season = l; }
fs.writeFileSync(path.join(ROOT, 'tests/parity.json'), JSON.stringify(out));
console.log('cards', cards.length, 'art KB', fs.statSync(path.join(ROOT, 'data/art.gz')).size >> 10, 'events', JSON.stringify(game.event_text).slice(0, 300));
