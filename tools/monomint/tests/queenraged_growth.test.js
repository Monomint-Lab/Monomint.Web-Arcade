'use strict';
/* apps/19-queenraged/growth.js — 퍼널 한 번씩·재방문, 홈 화면 안내 조건, 여왕 자랑 글.
   실행: node --test tools/monomint/tests/queenraged_growth.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const G = require(path.join(APP, 'growth.js'));
const Dex = require(path.join(APP, 'collection.js'));

const names = list => list.map(x => x.name);

test('funnel steps fire once per device and every solve is counted', () => {
  const s = G.normalize(null);
  assert.deepEqual(G.visit(s, '2026-12-27', false), []);
  assert.deepEqual(names(G.step(s, 'tap', '2026-12-27')), ['funnel_first_tap']);
  assert.deepEqual(G.step(s, 'tap', '2026-12-27'), []);
  assert.deepEqual(names(G.step(s, 'solve', '2026-12-27')), ['funnel_first_solve']);
  assert.deepEqual(G.step(s, 'solve', '2026-12-27'), []);
  assert.equal(s.solves, 2);
  assert.deepEqual(names(G.step(s, 'share', '2026-12-28')), ['funnel_first_share']);
  assert.deepEqual(G.step(s, 'share', '2026-12-28'), []);
  assert.deepEqual(G.step(s, 'nonsense', '2026-12-28'), []);
});

test('return fires once per new day with days since first visit', () => {
  const s = G.normalize(null);
  G.visit(s, '2026-12-27', false);
  assert.deepEqual(G.visit(s, '2026-12-27', false), []);
  assert.deepEqual(G.visit(s, '2026-12-28', false), [{ name: 'funnel_return', params: { day_n: 1, gap: 1, cohort: 'new' } }]);
  assert.deepEqual(G.visit(s, '2026-12-28', false), []);
  assert.deepEqual(G.visit(s, '2027-01-03', false)[0].params, { day_n: 7, gap: 6, cohort: 'new' });
  assert.deepEqual(G.visit(s, '2026-12-01', false), [], 'a clock set back sends nothing');
});

test('players from before this file do not count as new first taps or solves', () => {
  const s = G.normalize(null);
  G.visit(s, '2026-12-27', true);
  assert.deepEqual(G.step(s, 'tap', '2026-12-27'), []);
  assert.deepEqual(G.step(s, 'solve', '2026-12-27'), []);
  assert.equal(s.solves, 2, 'their next solve already qualifies for the home screen card');
  assert.equal(G.visit(s, '2026-12-28', true)[0].params.cohort, 'old');
});

test('broken storage values are cleaned', () => {
  const s = G.normalize({ first: 'x', solves: -3, no: 'two', until: 5 });
  assert.deepEqual([s.first, s.solves, s.no, s.until], ['', 0, 0, '']);
});

test('home screen card: from the second solve, not installed or on a portal, snoozed then gone', () => {
  const s = G.normalize(null);
  const env = { standalone: false, portal: false, how: 'prompt' };
  s.solves = 1;
  assert.equal(G.nudgeWanted(s, env, '2026-12-27'), false);
  s.solves = 2;
  assert.equal(G.nudgeWanted(s, env, '2026-12-27'), true);
  for (const bad of [{ standalone: true }, { portal: true }, { how: '' }]) {
    assert.equal(G.nudgeWanted(s, Object.assign({}, env, bad), '2026-12-27'), false, JSON.stringify(bad));
  }
  G.dismiss(s, '2026-12-27');
  assert.equal(G.nudgeWanted(s, env, '2027-01-09'), false);
  assert.equal(G.nudgeWanted(s, env, '2027-01-10'), true);
  G.dismiss(s, '2027-01-10');
  assert.equal(G.nudgeWanted(s, env, '2028-01-01'), false);
  assert.equal(G.nudgeWanted(Object.assign(G.normalize(null), { solves: 5, installed: true }), env, '2026-12-27'), false);
});

test('manual instructions only in iOS Safari, never in an in-app view', () => {
  const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  assert.equal(G.iosSafari(safari, 5), true);
  assert.equal(G.iosSafari(safari + ' KAKAOTALK 10.0', 5), false);
  assert.equal(G.iosSafari(safari.replace('Version/18.0', 'CriOS/130.0'), 5), false);
  assert.equal(G.iosSafari('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 5), false);
  assert.equal(G.iosSafari('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36', 5), false);
  assert.equal(G.iosSafari(safari.replace('iPhone; CPU iPhone OS 18_0 like Mac OS X', 'Macintosh; Intel Mac OS X 10_15_7'), 0), false);
});

test('queen card text: KO and EN, real collection counts, no URL when there is none', () => {
  assert.deepEqual(Object.keys(G.TEXT.ko).sort(), Object.keys(G.TEXT.en).sort());
  for (const lang of ['ko', 'en']) {
    for (const q of Dex.QUEENS) {
      const info = G.bragInfo(q, Dex.TIERS, 3, Dex.QUEENS.length, lang);
      const text = G.bragText(info, lang, 'https://example.test/');
      assert.ok(text.includes(info.name) && text.includes('3/' + Dex.QUEENS.length) && text.endsWith('https://example.test/'), q.id);
      assert.doesNotMatch(text, /\{\w+\}|undefined/);
      assert.doesNotMatch(G.bragText(info, lang, ''), /https?:/);
      assert.match(G.svgDoc(Dex.art(q)), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="600" height="600" /);
    }
  }
});

test('the page loads growth before game.js and game.js calls the three hooks', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(html.indexOf('growth.js?v=1.9.0') > 0 && html.indexOf('growth.js?v=1.9.0') < html.indexOf('game.js?v='));
  assert.ok(html.includes('growth.css?v=1.9.0'));
  const game = fs.readFileSync(path.join(APP, 'game.js'), 'utf8');
  for (const hook of ['QueenGrowth.on(name)', 'Growth.init(', 'Growth.result(reward)']) assert.ok(game.includes(hook), hook);
});
