/* 밀당 v1.17.0 손맛·도감·출석·도전장 — node --test tools/monomint/tests/pushover_extra.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const app = path.join(__dirname, '../../../apps/20-pushover');
const E = require(path.join(app, 'engine.js'));
const A = require(path.join(app, 'album.js'));
const Fx = require(path.join(app, 'fx.js'));
const Share = require(path.join(app, 'share.js'));
const daily = require(path.join(app, 'puzzles.json'));
const base = require(path.join(app, 'boards.json'));

test('album: 12 friends and 8 endings with unique ids and KO+EN text', () => {
  assert.strictEqual(A.FRIENDS.length, 12);
  assert.strictEqual(A.ENDINGS.length, 8);
  assert.strictEqual(new Set(A.FRIENDS.concat(A.ENDINGS).map(x => x[0])).size, A.TOTAL);
  for (const f of A.FRIENDS) { for (let i = 2; i <= 7; i++) { assert.ok(f[i], f[0] + ' ' + i); } }
  for (const e of A.ENDINGS) { for (let i = 1; i <= 5; i++) { assert.ok(e[i], e[0] + ' ' + i); } }
});

test('album: analysing turns does not change the state and matches real solutions', () => {
  let sent = 0, pond = 0;
  for (const p of daily.puzzles) {
    let s = E.create(p);
    for (const act of p.solution) {
      const before = JSON.stringify(s), out = E.turn(s, act);
      const x = A.analyze(E, s, act, out, []);
      assert.strictEqual(JSON.stringify(s), before);
      sent += x.sent; pond += x.pond;
      s = out.state;
      if (out.result) break;
    }
  }
  assert.ok(sent > 0 && pond > 0);
});

test('album: every turn friend is reachable on the shipped boards', () => {
  const seen = new Set();
  for (const p of daily.puzzles.concat(base.boards)) {
    const s = E.create(p);
    for (const act of E.actions(s, 'shove')) {
      const walls = E.changes(s, act).filter(m => {
        if (!m.hurt || m.id !== act.t || (act.a !== 'push' && act.a !== 'shove')) return false;
        const r = m.to[0] + E.DV[act.d][0], c = m.to[1] + E.DV[act.d][1];
        return r >= 0 && c >= 0 && r < s.size && c < s.size && s.board[r].charAt(c) === 'X';
      }).map(m => m.id);
      const x = A.analyze(E, s, act, E.turn(s, act), walls);
      A.friendsForTurn(x, A.nextCombo(0, x)).forEach(id => seen.add(id));
    }
  }
  assert.deepStrictEqual([...seen].sort(), ['basic', 'clash', 'combo', 'friendly', 'pond', 'swap', 'wall']);
});

test('album: finish → friends and ending', () => {
  assert.deepStrictEqual(A.forFinish({ mode: 'daily', result: 'win', rank: 'ace', turn: 3, turns: 3, hour: 2 }), { friends: ['last', 'night'], ending: 'ace' });
  assert.deepStrictEqual(A.forFinish({ mode: 'base', result: 'win', rank: 'iron', turn: 5, turns: 5, hour: 12 }), { friends: ['survive'], ending: 'iron' });
  assert.deepStrictEqual(A.forFinish({ mode: 'daily', result: 'lose', cause: 'fall' }), { friends: [], ending: 'fall' });
  assert.deepStrictEqual(A.forFinish({ mode: 'tutorial', result: 'win', rank: '' }), { friends: [], ending: '' });
  assert.deepStrictEqual(A.friendsForStreak(2), []);
  assert.deepStrictEqual(A.friendsForStreak(7), ['streak3', 'streak7']);
});

test('calendar: month grid and week strip', () => {
  const g = A.monthGrid(2026, 12, { '2026-12-25': 1 }, '2026-12-26');
  assert.strictEqual(g.length, 2 + 31);          /* 2026-12-01 is a Tuesday */
  assert.strictEqual(g[2 + 24].done, true);
  assert.strictEqual(g[2 + 25].today, true);
  assert.strictEqual(g[2 + 26].future, true);
  const w = A.week({ '2025-12-31': 1 }, '2026-01-02');
  assert.deepStrictEqual([w[0].key, w[4].done, w[6].today], ['2025-12-27', true, true]);
});

test('fx: moods and combo labels', () => {
  const x = { pond: 0, wall: 0, friendly: 0, clash: 0 };
  assert.strictEqual(Fx.mood(x, 'shove', false), 'push');
  assert.strictEqual(Fx.mood({ ...x, pond: 1 }, 'pull', false), 'pond');
  assert.strictEqual(Fx.mood(x, 'pull', true), 'hurt');
  assert.strictEqual(Fx.mood(x, 'wait', false), 'wait');
  for (const k of ['ally', 'wait', 'undo', 'hint', 'idle', 'near', 'combo2', 'combo3', 'replyPond', 'replyWall', 'replyWin']) { assert.ok(Fx.LINES[k].length >= 2, k); }
  assert.strictEqual(Fx.comboLabel(1, 'ko'), '');
  assert.match(Fx.comboLabel(2, 'en'), /^COMBO ×2 /);
  for (const list of Object.values(Fx.LINES)) { for (const l of list) { assert.ok(l[0] && l[1]); } }
});

test('share: challenge text keeps the link and never names the solution', () => {
  const o = { mode: 'daily', en: false, date: '2026-12-26', turns: 2, par: 3, undos: 0, rank: '되감기 장인', ending: '⏪', streak: 3, found: 5, total: 20, url: 'https://x.test/?d=2026-12-26&t=2' };
  const t = Share.text(o);
  assert.match(t, /💗💗🤍 2\/3턴/);
  assert.match(t, /연속 3일/);
  assert.ok(t.endsWith(o.url));
  assert.doesNotMatch(t, /밀기|당기기|바꾸기/);
  assert.match(Share.text({ ...o, en: true }), /can you beat me/);
  assert.match(Share.text({ ...o, mode: 'base', board: 4, par: 5 }), /기본 판 4/);
  assert.match(Share.verdict(1, 2, false), /이겼다/);
  assert.match(Share.verdict(2, 2, true), /tie/);
  assert.match(Share.verdict(3, 2, false), /친구가 더 빨랐/);
});

test('album: next friend to meet skips the ones already met', () => {
  assert.strictEqual(A.nextTarget({}), 'wall');
  assert.strictEqual(A.nextTarget({ wall: 1, pond: 1 }), 'swap');
  const all = Object.fromEntries(A.FRIENDS.map(f => [f[0], 1]));
  assert.strictEqual(A.nextTarget(all), '');       /* 순서표에 12명이 다 있어야 한다 */
  for (const f of A.FRIENDS) { assert.strictEqual(A.nextTarget({ ...all, [f[0]]: 0 }), f[0]); }
});

test('fx: a bubble that would leave the board top goes under the piece', () => {
  assert.strictEqual(Fx.flips(200, 40, 180), true);
  assert.strictEqual(Fx.flips(260, 40, 180), false);
});

test('reload: a saved run is restored only for the same board, mode and date', () => {
  const src = require('node:fs').readFileSync(path.join(app, 'game.js'), 'utf8');
  const validRun = new Function(src.match(/function validRun[\s\S]*?\n  \}\n/)[0] + 'return validRun;')();
  const p = daily.puzzles[0], st = E.turn(E.create(p), E.WAIT).state;
  const run = JSON.parse(JSON.stringify({ id: p.id, mode: 'daily', date: '2026-12-27', st, saves: [{ st: E.create(p) }] }));
  assert.strictEqual(validRun(run, p, 'daily', '2026-12-27'), true);
  assert.strictEqual(validRun(run, p, 'daily', '2026-12-28'), false);
  assert.strictEqual(validRun(run, p, 'past', '2026-12-27'), false);
  assert.strictEqual(validRun(run, daily.puzzles[1], 'daily', '2026-12-27'), false);
  assert.strictEqual(validRun(null, p, 'daily', '2026-12-27'), false);
  assert.strictEqual(validRun({ ...run, st: { ...run.st, units: { zz: {} } } }, p, 'daily', '2026-12-27'), false);
  assert.strictEqual(validRun({ ...run, saves: [null] }, p, 'daily', '2026-12-27'), false);
});

test('styles: no @keyframes name is defined twice (a later one silently replaces the earlier)', () => {
  const css = ['style.css', 'extra.css'].map(f => require('node:fs').readFileSync(path.join(app, f), 'utf8')).join('\n');
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  assert.deepStrictEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('v1.16.0: EN share reads turn/turns right and the turn gauge is wired', () => {
  const fs = require('node:fs');
  const o = { mode: 'daily', en: true, date: '2026-12-30', turns: 1, par: 3, undos: 0, rank: 'x', ending: '', streak: 0, found: 0, total: 20, url: 'https://x.test/?d=2026-12-30&t=1' };
  assert.match(Share.text(o), /in 1 turn —/);
  assert.match(Share.text({ ...o, turns: 2 }), /in 2 turns —/);
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  const css = fs.readFileSync(path.join(app, 'extra.css'), 'utf8');
  assert.match(html, /id="turnGauge"/);
  assert.match(html, /v1\.19\.0/);
  assert.match(js, /VER = '1\.19\.0'/);
  assert.match(js, /function renderGauge\(/);
  assert.match(css, /\.po-gauge \.po-h\.on\.last/);
});

test('v1.16.0: a stale or half-written saved run is rejected, not restored into a dead board', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  const validRun = new Function(src.match(/function validRun[\s\S]*?\n  }\n/)[0] + 'return validRun;')();
  const p = daily.puzzles[0], good = E.turn(E.create(p), E.WAIT).state;
  const mk = (st) => ({ id: p.id, mode: 'daily', date: '2026-12-30', st, saves: [{ st: E.create(p) }] });
  assert.strictEqual(validRun(mk(good), p, 'daily', '2026-12-30'), true);
  const { order, ...noOrder } = good;
  assert.strictEqual(validRun(mk(noOrder), p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun(mk({ ...good, order: undefined }), p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun(mk({ id: p.id, turns: p.turns, turn: 1, units: {}, guard: {} }), p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun(mk({ ...good, units: { ...good.units, zz: { r: 0, c: 0, hp: 1 } } }), p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun(mk({ ...good, units: { ...good.units, a1: { r: 99, c: 1, hp: 1, atk: null } } }), p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun(mk({ ...good, goal: 'survive' }), p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun(mk({ ...good, board: ['....'] }), p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun({ ...mk(good), saves: [{ st: noOrder }] }, p, 'daily', '2026-12-30'), false);
  assert.strictEqual(validRun({ ...mk(good), saves: 'nope' }, p, 'daily', '2026-12-30'), false);
});

test('v1.16.0: the rules card is in the markup with KO and EN text', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const src = fs.readFileSync(path.join(app, 'i18n.js'), 'utf8');
  const box = {}; new Function('window', src)(box);
  assert.match(html, /id="ruleCard"/);
  assert.match(html, /id="ruleOk"/);
  for (const k of ['rules.title', 'rules.tag', 'rules.1.b', 'rules.1.s', 'rules.2.b', 'rules.2.s', 'rules.3.b', 'rules.3.s', 'rules.goal', 'rules.ok', 'rules.again']) {
    assert.ok(box.MM_I18N.ko[k], 'ko ' + k);
    assert.ok(box.MM_I18N.en[k], 'en ' + k);
  }
});

test('v1.17.0: lose panel shows a "one turn different" tip for every cause in KO and EN', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  const src = fs.readFileSync(path.join(app, 'i18n.js'), 'utf8');
  const box = {}; new Function('window', src)(box);
  assert.match(html, /id="loseTip"/);
  assert.match(html, /id="loseTipTx"/);
  assert.match(html, /data-i18n="lose\.tipTitle"/);
  assert.match(js, /lose\.tip\.' \+ \(S\.cause === 'fall'/);
  for (const k of ['lose.tipTitle', 'lose.tip.hit', 'lose.tip.fall', 'lose.tip.turns', 'btn.undoFree', 'copy.done']) {
    assert.ok(box.MM_I18N.ko[k], 'ko ' + k);
    assert.ok(box.MM_I18N.en[k], 'en ' + k);
  }
  assert.match(box.MM_I18N.ko['lose.tipTitle'], /한 턴만 다르게!/);
  assert.match(box.MM_I18N.en['lose.tipTitle'], /One turn different!/);
  assert.match(box.MM_I18N.ko['btn.undoFree'], /한 턴만 다르게/);
});

test('v1.17.0: perfect clear gets a gold crown badge and result cannons, muted under reduced motion', () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  const fx = fs.readFileSync(path.join(app, 'fx.js'), 'utf8');
  const css = fs.readFileSync(path.join(app, 'extra.css'), 'utf8');
  assert.match(js, /S\.perfect = scored && \(rank\(\) === 'ace' \|\| rank\(\) === 'iron'\)/);
  assert.match(js, /is-gold/);
  assert.match(js, /rb\.appendChild\(document\.createTextNode\(t\('rank\.' \+ rk\)\)\)/);
  assert.doesNotMatch(js, /rb\.innerHTML = Chars\.icon\('crown', 'po-ic--crown'\) \+ '<span>/);
  assert.match(js, /fresh: !!S\.fresh, perfect: perfect/);
  assert.match(fx, /function celebrate\(perfect\)/);
  assert.match(fx, /if \(d\.fresh && d\.info\) \{ celebrate\(!!d\.perfect\); \}/);
  assert.match(fx, /if \(calm\(\)\) \{ return; \}/);
  assert.match(css, /\.result-rank\.is-gold b/);
  assert.match(css, /\.po-fete/);
  assert.match(css, /@keyframes po-cannon/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*\.po-fete \{ display: none; \}/);
});

test('v1.17.0: pick/skill/heart/perfect sounds exist and muting never creates an AudioContext', () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  for (const k of ['tap', 'heart', 'heartUp', 'shove', 'guard', 'turn', 'perfect']) {
    assert.match(js, new RegExp('\\n    ' + k + ': \\['), k);
  }
  const play = js.match(/function play\(kind(?:, dir)?\) \{[\s\S]*?\n  \}/)[0];
  assert.ok(play.indexOf('if (!sndOn) { return; }') < play.indexOf('new (window.AudioContext'), 'mute guard comes before AudioContext');
  assert.ok(play.indexOf('if (!sndOn) { return; }') < play.indexOf('CrushAudio.sting'), 'mute guard comes before BGM sting');
  assert.match(js, /play\('tap'\)/);
  assert.match(js, /play\(\+prev > left \? 'heart' : 'heartUp'\)/);
  assert.match(js, /play\(S\.perfect \? 'perfect' : 'win'\)/);
});

test('v1.19.0: characters blink at idle and every game file is stamped 1.19.0', () => {
  const fs = require('node:fs');
  const chars = fs.readFileSync(path.join(app, 'chars.js'), 'utf8');
  const css = fs.readFileSync(path.join(app, 'extra.css'), 'utf8');
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const guide = fs.readFileSync(path.join(app, 'guide.html'), 'utf8');
  const qa = fs.readFileSync(path.join(__dirname, '../../../tools/qa.py'), 'utf8');
  const qmd = fs.readFileSync(path.join(__dirname, '../../../QA.md'), 'utf8');
  assert.match(chars, /<g class="po-eye">/);
  assert.match(css, /\.po-eye \{ transform-box: fill-box/);
  assert.match(css, /@keyframes po-blink/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.po-eye \{ animation: none; \}/);
  for (const f of ['style.css?v=1.19.0', 'extra.css?v=1.19.0', 'game.js?v=1.19.0', 'fx.js?v=1.19.0', 'share.js?v=1.19.0', 'chars.js?v=1.19.0', 'audio.js?v=1.19.0']) assert.ok(html.includes(f), f);
  assert.ok(html.includes('>v1.19.0<'));
  assert.ok(guide.includes('>v1.19.0<') && guide.includes('guide-i18n.js?v=1.19.0'));
  /* 공용 QA.md·tools/qa.py 는 이번 라운드에서 건드리지 않는다(병렬 작업과 충돌 방지) — 20 항목이 있는지만 본다 */
  assert.ok(qa.includes('"path": "apps/20-pushover/"'));
  assert.ok(qmd.includes('| 20 앱·20 가이드 pill |'));
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  assert.deepStrictEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('v1.17.0: share wording stays playful and readable in KO and EN', () => {
  const o = { mode: 'daily', en: false, date: '2026-12-30', turns: 2, par: 3, undos: 0, rank: '되감기 장인', ending: '⏪', streak: 0, found: 0, total: 20, url: 'https://x.test/?d=2026-12-30&t=2' };
  assert.match(Share.text(o), /너는 몇 턴에 넘어갈래/);
  assert.match(Share.text({ ...o, en: true }), /Confessed in 2 turns — can you beat me\?/);
  assert.match(Share.text({ ...o, mode: 'base', board: 4, par: 5 }), /버틸 수 있어/);
  assert.match(Share.text({ ...o, mode: 'base', board: 4, par: 5, en: true }), /hold out too/);
  assert.match(Share.verdict(2, 2, false), /한 판 더/);
});

test('v1.18.0: validStats rebuilds broken storage safely and stats badges are wired', () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const src = fs.readFileSync(path.join(app, 'i18n.js'), 'utf8');
  const box = {}; new Function('window', src)(box);
  const validStats = new Function(js.match(/function validStats\([\s\S]*?\n  }\n/)[0] + 'return validStats;')();
  assert.deepStrictEqual(validStats(null), { clears: 0, streak: 0, best: 0 });
  assert.deepStrictEqual(validStats(undefined), { clears: 0, streak: 0, best: 0 });
  assert.deepStrictEqual(validStats('broken'), { clears: 0, streak: 0, best: 0 });
  assert.deepStrictEqual(validStats([1, 2, 3]), { clears: 0, streak: 0, best: 0 });
  assert.deepStrictEqual(validStats({ clears: '9', streak: -2, best: NaN }), { clears: 0, streak: 0, best: 0 });
  assert.deepStrictEqual(validStats({ clears: Infinity, streak: 2, best: 3 }), { clears: 0, streak: 0, best: 0 });
  assert.deepStrictEqual(validStats({ clears: 5, streak: 3, best: 4 }), { clears: 5, streak: 3, best: 4 });
  assert.deepStrictEqual(validStats({ clears: 3.9, streak: 2.2, best: 10 }), { clears: 3, streak: 2, best: 3 });
  assert.deepStrictEqual(validStats({ clears: 2, streak: 7 }), { clears: 2, streak: 2, best: 2 });
  assert.deepStrictEqual(validStats({ clears: 9, streak: 4, best: 12 }), { clears: 9, streak: 4, best: 9 });
  assert.deepStrictEqual(validStats({ clears: 12, streak: 0, best: 5 }), { clears: 12, streak: 0, best: 5 });
  assert.strictEqual(validStats({ clears: 1e12 }).clears, 999999);
  /* 저장 키·기록 훅·배지 마크업 */
  assert.match(js, /var STKEY = 'mm\.kit\.' \+ APP \+ '\.stats'/);
  for (const s of ['function loadStats\\(', 'function saveStats\\(', 'function recordClear\\(', 'function recordLoss\\(']) assert.match(js, new RegExp(s));
  assert.match(js, /if \(result === 'lose'\) \{[\s\S]*?if \(S\.mode === 'daily' \|\| S\.mode === 'base'\) \{ recordLoss\(\); \}/);
  assert.match(js, /if \(S\.mode === 'daily' \|\| S\.mode === 'base'\) \{ recordClear\(\); \}/);
  assert.match(js, /S\.mode === 'past'\) \{ S\.pastWon[^\n]*\n[\s\S]{0,200}recordClear/);   /* 지난 판 연습은 기록하지 않는다 */
  assert.match(js, /rec\.hidden = !\(daily \|\| base\)/);
  assert.match(js, /t\('stats\.clears', \{ n: stats\.clears \}\)/);
  assert.match(js, /t\('stats\.best', \{ n: stats\.best \}\)/);
  assert.match(html, /id="resultStats"/);
  assert.match(html, /id="statClears"/);
  assert.match(html, /id="statBest"/);
  assert.match(html, /id="recBest"/);
  for (const k of ['stats.clears', 'stats.best', 'copy.copied']) {
    assert.ok(box.MM_I18N.ko[k], 'ko ' + k);
    assert.ok(box.MM_I18N.en[k], 'en ' + k);
  }
  assert.match(box.MM_I18N.ko['stats.clears'], /누적 클리어 \{n\}판/);
  assert.match(box.MM_I18N.ko['stats.best'], /최고 \{n\}연승/);
  assert.match(box.MM_I18N.en['stats.clears'], /Clears \{n\}/);
  assert.match(box.MM_I18N.en['stats.best'], /Best streak \{n\}/);
});

test('v1.18.0: copy uses the clipboard API first and falls back to execCommand("copy")', async () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  const makeCopy = new Function('document', 'navigator', js.match(/function copyText\([\s\S]*?\n  }\n/)[0] + 'return copyText;');
  function mockDoc(ok) {
    const calls = { appended: 0, removed: 0, selected: 0, exec: 0 };
    const ta = { value: '', style: {}, setAttribute: function () {}, select: function () { calls.selected += 1; }, setSelectionRange: function () {} };
    const doc = {
      createElement: function (tag) { calls.tag = tag; return ta; },
      body: { appendChild: function () { calls.appended += 1; }, removeChild: function () { calls.removed += 1; } },
      execCommand: function (cmd) { calls.exec += 1; calls.cmd = cmd; return ok; }
    };
    return { doc, calls, ta };
  }
  /* 1) clipboard API 없음 → execCommand 폴백으로 실제 복사 */
  let m = mockDoc(true);
  assert.strictEqual(await makeCopy(m.doc, {})(`도전장 글`), true);
  assert.strictEqual(m.ta.value, '도전장 글');
  assert.strictEqual(m.calls.cmd, 'copy');
  assert.strictEqual(m.calls.exec, 1);
  assert.strictEqual(m.calls.appended, 1);
  assert.strictEqual(m.calls.removed, 1);
  assert.strictEqual(m.calls.selected, 1);
  /* 2) clipboard API 성공 → 폴백 안 탐 */
  m = mockDoc(false);
  let used = 0;
  let ok = await makeCopy(m.doc, { clipboard: { writeText: function (t) { used += 1; assert.strictEqual(t, 'hello'); return Promise.resolve(); } } })('hello');
  assert.strictEqual(ok, true);
  assert.strictEqual(used, 1);
  assert.strictEqual(m.calls.exec, 0);
  /* 3) clipboard API 거부(reject) → execCommand 폴백 */
  m = mockDoc(true);
  ok = await makeCopy(m.doc, { clipboard: { writeText: function () { return Promise.reject(new Error('denied')); } } })('fallback');
  assert.strictEqual(ok, true);
  assert.strictEqual(m.calls.exec, 1);
  /* 4) 폴백도 실패 → false */
  m = mockDoc(false);
  ok = await makeCopy(m.doc, {})('nope');
  assert.strictEqual(ok, false);
});

test('v1.18.0: copy button flips to "복사 완료!" for 1.7s and the dare button does the same', () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  const share = fs.readFileSync(path.join(app, 'share.js'), 'utf8');
  const src = fs.readFileSync(path.join(app, 'i18n.js'), 'utf8');
  const box = {}; new Function('window', src)(box);
  assert.match(js, /COPY_MS = 1700/);
  assert.match(js, /function flashCopied\(btn, restore\)/);
  assert.match(js, /btn\.textContent = t\('copy\.copied'\)/);
  assert.match(js, /btn\.classList\.add\('is-copied'\)/);
  assert.match(js, /if \(btn\._copySeq !== seq\) \{ return; \}[\s\S]*?btn\.classList\.remove\('is-copied'\)/);
  assert.match(js, /flashCopied\(btn, restore\)/);
  assert.match(js, /toast\(t\('copy\.done'\), true\)/);
  assert.match(js, /toast\(t\('copy\.fail'\), false\)/);
  assert.strictEqual(box.MM_I18N.ko['copy.copied'], '복사 완료!');
  assert.match(box.MM_I18N.ko['copy.done'], /^복사 완료!/);
  assert.match(box.MM_I18N.en['copy.done'], /^Copied!/);
  /* 도전장 버튼(share.js)도 같은 폴백 + 라벨 1.7초 + 복사 완료 문구 */
  assert.match(share, /COPY_MS = 1700/);
  assert.match(share, /doc\.execCommand\('copy'\)/);
  assert.match(share, /function flashCopied\(b, en\)/);
  assert.match(share, /span\.textContent = en \? 'Copied!' : '복사 완료!'/);
  assert.match(share, /b\.classList\.add\('is-copied'\)/);
  assert.match(share, /copyText\(msg\)\.then\(function \(ok\)/);
  assert.match(share, /도전장 복사 완료!/);
});

test('v1.18.0: quick taps never select text, touch-action and keyboard focus rings are set', () => {
  const fs = require('node:fs');
  const css = fs.readFileSync(path.join(app, 'extra.css'), 'utf8');
  const js = fs.readFileSync(path.join(app, 'game.js'), 'utf8');
  assert.match(css, /body \{ -webkit-user-select: none; user-select: none;/);
  assert.match(css, /input, textarea, \[contenteditable="true"\], \.po-selectable \{ -webkit-user-select: text; user-select: text;/);
  assert.match(css, /touch-action: manipulation;/);
  assert.match(css, /#board \.mmg-cell \{ touch-action: manipulation; \}/);
  assert.match(css, /:where\(a, button, input, summary, \[role="button"\]\):focus-visible \{ outline: 3px solid #8a1a3e; outline-offset: 2px; \}/);
  assert.match(css, /#board \.mmg-cell:focus-visible \{ outline: 3px solid #8a1a3e !important; outline-offset: -3px; \}/);
  assert.match(css, /\.po-records \{/);
  assert.match(css, /\.share \.btn\.is-copied, \.result \.po-dare\.is-copied/);
  assert.match(css, /@keyframes po-copypop/);
  assert.match(css, /@keyframes po-rechot/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.po-rec--best\.is-hot, \.share \.btn\.is-copied, \.result \.po-dare\.is-copied \{ animation: none; \}/);
  /* Esc: 규칙 카드 → 고른 말 순서로 닫고, 닫으면 판으로 초점 */
  assert.match(js, /if \(!\$\('ruleCard'\)\.hidden\) \{ prog\.rules = 1; rulesOpen = false; saveProg\(\); renderRules\(\); focusBoard\(\); return; \}/);
  assert.match(js, /renderRules\(\); play\('pick'\); focusBoard\(\); \}\)/);
  /* 결과 카드 한 화면 수납(390×844)용 축약 규칙 */
  assert.match(css, /@media \(max-width: 639px\) \{\s*\.result \{ gap: 3px; padding: 8px 12px 10px; \}/);
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  assert.deepStrictEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('v1.18.0: guide explains the new records and lists the stats storage key in KO and EN', () => {
  const fs = require('node:fs');
  const guide = fs.readFileSync(path.join(app, 'guide.html'), 'utf8');
  const gsrc = fs.readFileSync(path.join(app, 'guide-i18n.js'), 'utf8');
  const box = {}; new Function('window', gsrc)(box);
  assert.match(guide, /data-i18n-html="g\.new118"/);
  for (const k of ['g.new118', 'g.47', 'g.54']) {
    assert.ok(box.MM_I18N.ko[k], 'ko ' + k);
    assert.ok(box.MM_I18N.en[k], 'en ' + k);
  }
  assert.match(box.MM_I18N.ko['g.new118'], /v1\.18\.0/);
  assert.match(box.MM_I18N.ko['g.new118'], /복사 완료!/);
  assert.match(box.MM_I18N.en['g.new118'], /v1\.18\.0/);
  assert.match(box.MM_I18N.ko['g.47'], /mm\.kit\.20-pushover\.stats/);
  assert.match(box.MM_I18N.en['g.47'], /mm\.kit\.20-pushover\.stats/);
  assert.match(box.MM_I18N.ko['g.54'], /v1\.19\.0/);
  assert.match(box.MM_I18N.en['g.54'], /v1\.19\.0/);
  assert.match(guide, /guide-i18n\.js\?v=1\.19\.0/);
  assert.match(guide, /mm\.kit\.20-pushover\.stats/);
});
