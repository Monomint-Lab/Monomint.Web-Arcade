'use strict';
/* 데일리 만료 안전성(01·19·20) — node --test tools/monomint/tests/daily_expiry.test.js
   날짜표 마지막 날, 끝난 다음 날, 한국 자정 경계에서 게임이 고르는 판을 본다.
   판 선택 함수는 game.js 안에만 있어서 그 함수 원문을 꺼내 가짜 화면과 함께 돌린다. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const apps = path.join(__dirname, '../../../apps');
const Kit = require('../../../assets/mm-kit.js');
const read = (app, f) => fs.readFileSync(path.join(apps, app, f), 'utf8');
const json = (app, f) => JSON.parse(read(app, f));
function fn(src, name) {
  const m = src.match(new RegExp('^  function ' + name + '\\([\\s\\S]*?^  }$', 'm'));
  assert.ok(m, 'game.js에 ' + name + '() 없음');
  return m[0];
}
const noon = key => Date.parse(key + 'T12:00:00+09:00');
const nextDay = key => Kit.dayKeyKST(noon(key) + 864e5);
const params = q => new URLSearchParams(q || '');

/* ---------- 날짜표 ---------- */
for (const app of ['19-queenraged', '20-pushover']) {
  test(app + ': 날짜표는 빈 날·겹친 날 없이 이어지고 판이 모두 있다', () => {
    const p = json(app, 'puzzles.json'), ids = new Set(p.puzzles.map(x => x.id));
    p.daily.forEach((d, i) => {
      assert.ok(ids.has(d.id), d.date + ' 판 없음');
      if (i) assert.equal(d.date, nextDay(p.daily[i - 1].date));
    });
    assert.equal(new Set(p.daily.map(d => d.id)).size, p.daily.length, '같은 판이 두 번 나옴');
  });
}

test('데일리는 한국 자정에 바뀐다', () => {
  assert.equal(Kit.dayKeyKST(Date.parse('2027-03-31T14:59:59Z')), '2027-03-31');
  assert.equal(Kit.dayKeyKST(Date.parse('2027-03-31T15:00:00Z')), '2027-04-01');
});

/* ---------- 19 킹받는 퀸 ---------- */
const qSrc = read('19-queenraged', 'game.js'), qData = json('19-queenraged', 'puzzles.json');
const qLast = qData.daily[qData.daily.length - 1].date;
function queens(now, query, done) {
  const byId = {}, byDate = {}, used = new Set(qData.daily.map(x => x.id));
  qData.puzzles.forEach(p => { byId[p.id] = p; });
  qData.daily.forEach(x => { byDate[x.date] = byId[x.id]; });
  const pack = { byId, byDate, practice: qData.puzzles.filter(p => !used.has(p.id)) };
  const levels = qSrc.match(/^ {2}var LEVELS = .*$/m)[0];
  const pick = new Function('Kit', 'log', 'store',
    levels + fn(qSrc, 'nextPractice') + fn(qSrc, 'pickBoard') + '\nreturn pickBoard;'
  )(Kit, { daily: () => ({ done: !!done }) }, () => null);
  return { pick: pick(pack, now, params(query)), byDate, practice: pack.practice };
}

test('19: 마지막 날은 데일리, 다음 날부터는 연습 판으로 넘어간다', () => {
  const last = queens(noon(qLast));
  assert.equal(last.pick.mode, 'daily');
  assert.equal(last.pick.puzzle, last.byDate[qLast]);
  assert.equal(queens(noon(qLast), '', true).pick.mode, 'done');
  for (const day of [nextDay(qLast), '2028-02-29']) {
    const out = queens(noon(day));
    assert.equal(out.pick.mode, 'out', day);
    assert.ok(out.practice.includes(out.pick.puzzle), day + ' 연습 판이 아님');
  }
});

test('19: 끝난 뒤에도 지난 판 주소는 열리고, 앞날 주소로 미리 볼 수 없다', () => {
  const past = queens(noon(nextDay(qLast)), 'd=' + qLast);
  assert.equal(past.pick.mode, 'archive');
  assert.equal(past.pick.puzzle, past.byDate[qLast]);
  const peek = queens(noon('2027-01-10'), 'd=' + qLast);
  assert.equal(peek.pick.mode, 'daily');
  assert.equal(peek.pick.puzzle, peek.byDate['2027-01-10']);
  const locked = queens(noon('2027-01-10'), 'b=' + peek.byDate[qLast].id);
  assert.equal(locked.pick.mode, 'daily', '?b=로 앞날 데일리 판이 열림');
});

/* ---------- 20 썸 밀당 ---------- */
const mSrc = read('20-pushover', 'game.js'), mData = json('20-pushover', 'puzzles.json');
const mBase = json('20-pushover', 'boards.json').boards;
const mLast = mData.daily[mData.daily.length - 1].date;
/* 처음 온 사람은 안내 판부터 시작하므로 plays를 1로 둔다 */
function mildang(now, plays = 1, base = 0) {
  const calls = { banner: [], start: [] }, byId = {}, byDate = {};
  mData.puzzles.forEach(p => { byId[p.id] = p; });
  mData.daily.forEach(x => { byDate[x.date] = byId[x.id]; });
  const tutorial = mSrc.match(/TUTORIAL = '([^']+)'/)[1];
  const env = {
    S: { pack: { byId, byDate }, bases: mBase }, Kit, TUTORIAL: tutorial, prog: { base, tut: plays > 0 },
    log: { plays: () => plays, daily: () => ({ done: false }), streakInfo: () => ({ state: 'none' }) },
    Date: { now: () => now }, window: { location: { search: '' } }, t: k => k, $: () => ({}), init() {},
    Gate: {}, APP: '', offer() {}, renderStat() {}, hideBanner() {}, showResult() {}, loadWon() {},
    lang: 'ko', tr: k => () => k, banner: text => calls.banner.push(typeof text === 'function' ? text() : text), start: (p, mode) => calls.start.push([p, mode])
  };
  new Function(...Object.keys(env), fn(mSrc, 'startBase') + '\n' + fn(mSrc, 'route') + '\nroute();')(...Object.values(env));
  return { calls, byId, byDate, tutorial };
}

test('20: 마지막 날은 데일리, 다음 날부터는 안내와 함께 기본 판으로 넘어간다', () => {
  const last = mildang(noon(mLast));
  assert.deepEqual(last.calls.banner, []);
  assert.deepEqual(last.calls.start, [[last.byDate[mLast], 'daily']]);
  for (const base of [0, mBase.length, mBase.length * 3 + 5]) {
    const out = mildang(noon(nextDay(mLast)), 1, base);
    assert.deepEqual(out.calls.banner, ['banner.out']);
    assert.deepEqual(out.calls.start, [[mBase[base % mBase.length], 'base']]);
  }
});

test('20: 데일리가 끝난 뒤 처음 온 사람도 안내 판으로 시작한다', () => {
  const r = mildang(noon(nextDay(mLast)), 0);
  assert.deepEqual(r.calls.start, [[r.byId[r.tutorial], 'tutorial']]);
});

test('19·20: 만료 안내 문구가 한국어·영어에 다 있다', () => {
  for (const app of ['19-queenraged', '20-pushover']) {
    const hits = read(app, 'i18n.js').match(/'banner\.out':\s*['"][^'"]+/g) || [];
    assert.equal(hits.length, 2, app);
  }
});

/* ---------- 01 별수없다 ---------- */
test('01: 목표 점수는 날짜로 계산해서 끝나는 날이 없다', () => {
  const src = read('01-orbit-merge', 'game.js');
  const list = src.match(/^ {2}var DAILY_TARGETS = \[[^\]]*\];/m)[0];
  const [target, targets] = new Function(
    list + fn(src, 'hashSeed') + fn(src, 'dailyTarget') + '\nreturn [dailyTarget, DAILY_TARGETS];')();
  let key = '2026-12-23';
  for (let i = 0; i < 1500; i++, key = nextDay(key)) {
    assert.ok(targets.includes(target(key)), key);
  }
});
