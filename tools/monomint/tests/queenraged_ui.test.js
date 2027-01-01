'use strict';
/* apps/19-queenraged/ui.js·i18n.js — 부딪힌 이유 문구가 실수 판정과 같은지, 튜토리얼 판이 규칙에 맞는지, KO/EN 짝이 맞는지 확인.
   실행: node --test tools/monomint/tests/queenraged_ui.test.js */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const E = require(path.join(APP, 'engine.js'));
const UI = require(path.join(APP, 'ui.js'));
const pack = require(path.join(APP, 'puzzles.json'));

const blank = (n) => Array.from({ length: n }, () => Array(n).fill('empty'));

test('clashReason agrees with engine.clashes for every pair of cells', () => {
  for (const id of ['q5-0001', 'q8-0001']) {
    const reg = pack.puzzles.find((p) => p.id === id).regions, n = reg.length;
    for (let a = 0; a < n * n; a++) {
      const st = blank(n);
      st[Math.floor(a / n)][a % n] = 'place';
      for (let b = 0; b < n * n; b++) {
        if (a === b) { continue; }
        const r = Math.floor(b / n), c = b % n;
        assert.equal(!!UI.clashReason(reg, st, r, c), E.clashes(reg, st, r, c), `${id} ${a} ${b}`);
      }
    }
  }
});

test('the tutorial board is solved by its own answer', () => {
  const st = blank(4);
  UI._demo.solution.forEach(([r, c]) => { st[r][c] = 'place'; });
  assert.equal(E.solved(UI._demo.regions, st), true);
});

test('every difficulty has practice boards that are not daily boards', () => {
  const daily = new Set(pack.daily.map((d) => d.id));
  const left = pack.puzzles.filter((p) => !daily.has(p.id)).map((p) => p.size);
  for (const sizes of [[5], [6], [7, 8]]) { assert.ok(left.filter((s) => sizes.includes(s)).length >= 7); }
});

test('KO and EN share the same keys and placeholders', () => {
  global.window = {};
  require(path.join(APP, 'i18n.js'));
  const { ko, en } = global.window.MM_I18N;
  delete global.window;
  const holes = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
  assert.deepEqual(Object.keys(ko).sort(), Object.keys(en).sort());
  Object.keys(ko).forEach((k) => assert.equal(holes(ko[k]), holes(en[k]), k));
});

test('grade follows the goal time and mistakes at every size', () => {
  for (const [n, g] of Object.entries(UI.goal)) {
    const size = Number(n);
    assert.equal(UI.grade(size, g, 0), 'gm');
    assert.equal(UI.grade(size, g, 1), 's');
    assert.equal(UI.grade(size, g + 1, 0), 's');
    assert.equal(UI.grade(size, g * 2 + 1, 0), 'a');
    assert.equal(UI.grade(size, g, 2), 'a');
    assert.equal(UI.grade(size, g * 4 + 1, 0), 'c');
    assert.equal(UI.grade(size, g, 4), 'c');
  }
});

test('auto × (empty cells that clash) never covers an answer cell while the crowns are right', () => {
  for (const p of pack.puzzles) {
    const st = blank(p.size);
    p.solution.forEach((c, r) => {
      st[r][c] = 'place';
      for (let x = r + 1; x < p.size; x++) { assert.equal(E.clashes(p.regions, st, x, p.solution[x]), false, p.id); }
    });
  }
});

test('edges(): ink line only where the region changes, outer edge marked separately', () => {
  const reg = ['AAB', 'ABB', 'CCB'];
  const e = UI.edges(reg);
  assert.equal(e[0][0], 'ot ol');          // corner, same region right and below
  assert.equal(e[0][1], 'ot r b');         // B on the right, B below
  assert.equal(e[1][1], 't b l');          // B cell: A above, C below, A left
  assert.equal(e[2][2], 'or ob l');        // B corner, C on the left
  for (const p of pack.puzzles) {
    const g = UI.edges(p.regions), n = p.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const has = (s) => g[r][c].split(' ').includes(s);
        if (c + 1 < n) { assert.equal(has('r'), p.regions[r][c] !== p.regions[r][c + 1], p.id); assert.equal(has('r'), g[r][c + 1].split(' ').includes('l'), p.id); }
        if (r + 1 < n) { assert.equal(has('b'), g[r + 1][c].split(' ').includes('t'), p.id); }
        assert.equal(has('ot'), r === 0); assert.equal(has('ol'), c === 0);
        assert.equal(has('ob'), r === n - 1); assert.equal(has('or'), c === n - 1);
      }
    }
  }
});

test('settled(): a right crown dims its row, column and region, a clashing one does not', () => {
  const p = pack.puzzles[0], n = p.size, st = blank(n);
  const r0 = 0, c0 = p.solution[0];
  st[r0][c0] = 'place';
  let d = UI.settled(p.regions, st);
  assert.equal(d[r0][c0], false);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (r === r0 && c === c0) { continue; }
      assert.equal(d[r][c], r === r0 || c === c0 || p.regions[r][c] === p.regions[r0][c0]);
    }
  }
  st[r0][(c0 + 1) % n] = 'place';               // two crowns in one row clash
  d = UI.settled(p.regions, st);
  assert.ok(d.every((row) => row.every((v) => v === false)));
});

/* 1.12.0 입력 방식 칩 · 젠 모드 · 하트 0 이어 풀기 */
test('cycleFor(): each input mode taps through its own states, unknown falls back to cycle', () => {
  assert.deepStrictEqual(UI.cycleFor('cycle'), ['empty', 'mark', 'place']);
  assert.deepStrictEqual(UI.cycleFor('mark'), ['mark', 'empty']);
  assert.deepStrictEqual(UI.cycleFor('crown'), ['place', 'empty']);
  assert.deepStrictEqual(UI.cycleFor('weird'), ['empty', 'mark', 'place']);
  const a = UI.cycleFor('mark'); a.push('x');
  assert.deepStrictEqual(UI.cycleFor('mark'), ['mark', 'empty'], 'returns a copy');
  // mm-grid tap(): next = cycle[(indexOf(state)+1) % len], a state outside the list goes to cycle[0]
  const tap = (mode, st) => { const c = UI.cycleFor(mode); return c[(c.indexOf(st) + 1) % c.length]; };
  assert.strictEqual(tap('mark', 'empty'), 'mark');
  assert.strictEqual(tap('mark', 'mark'), 'empty');
  assert.strictEqual(tap('mark', 'place'), 'mark', '× mode on a crown swaps it for ×');
  assert.strictEqual(tap('crown', 'empty'), 'place');
  assert.strictEqual(tap('crown', 'mark'), 'place');
  assert.strictEqual(tap('crown', 'place'), 'empty');
  assert.strictEqual(tap('cycle', 'empty'), 'mark');
  assert.strictEqual(tap('cycle', 'mark'), 'place');
  assert.strictEqual(tap('cycle', 'place'), 'empty');
});

test('modeOf(): stored values outside the three modes read as cycle', () => {
  assert.strictEqual(UI.modeOf('mark'), 'mark');
  assert.strictEqual(UI.modeOf('crown'), 'crown');
  for (const v of [undefined, null, 0, '', 'place', 'toString']) { assert.strictEqual(UI.modeOf(v), 'cycle', String(v)); }
});

test('zenAllowed(): practice and non-boss journey only — daily, archive and bosses keep the 3-heart rule', () => {
  assert.strictEqual(UI.zenAllowed('practice', false), true);
  assert.strictEqual(UI.zenAllowed('journey', false), true);
  assert.strictEqual(UI.zenAllowed('journey', true), false);
  assert.strictEqual(UI.zenAllowed('daily', false), false);
  assert.strictEqual(UI.zenAllowed('archive', false), false);
});

test('capGrade(): zen tops out at S, a refilled board counts as a finish only', () => {
  for (const g of ['gm', 's', 'a', 'c']) {
    assert.strictEqual(UI.capGrade(g, {}), g);
    assert.strictEqual(UI.capGrade(g, { assist: true }), 'c');
    assert.strictEqual(UI.capGrade(g, { assist: true, zen: true }), 'c');
  }
  assert.strictEqual(UI.capGrade('gm', { zen: true }), 's');
  assert.strictEqual(UI.capGrade('a', { zen: true }), 'a');
});

test('Phase 3 copy: every new key has a KO and an EN line, and the hearts-out line no longer says the board is wiped', () => {
  global.window = global.window || {};
  delete require.cache[require.resolve(path.join(APP, 'i18n.js'))];
  require(path.join(APP, 'i18n.js'));
  const D = global.window.MM_I18N;
  const keys = ['mode.group', 'mode.mark', 'mode.crown', 'mode.cycle', 'mode.say.mark', 'mode.say.crown', 'mode.say.cycle',
    'zen.btn', 'zen.title', 'zen.on', 'zen.off', 'zen.miss', 'zen.gradeWhy',
    'out.title', 'out.cx', 'out.go', 'out.goNote', 'out.reset', 'out.goSay', 'out.resetSay', 'out.gradeWhy'];
  for (const k of keys) {
    assert.ok(D.ko[k] && D.en[k], k);
    assert.ok(!/[가-힣]/.test(D.en[k]), 'EN has no Korean: ' + k);
  }
  assert.ok(!/비우/.test(D.ko['heart.out']) && !/Clearing/.test(D.en['heart.out']));
});

/* 1.13.0 리뉴얼 Phase 4 — 힌트 1단계 그림(hintPlan)과 스스로 풀었는지(hintProgress) */
test('hintPlan: focus, roles and the thick outline follow explain for R1 · R2 · R3 and fixes', () => {
  const p = pack.puzzles.find((q) => q.size === 8);
  const b = new E.Board(p.regions);
  const got = { R1: null, R2: null, R3: null };
  let s;
  while (Object.keys(b.q).length < p.size && (s = E.nextStep(b))) { if (!got[s.rule]) { got[s.rule] = s; } b.apply(s); }
  const key = (c) => c[0] + ',' + c[1];
  for (const rule of Object.keys(got)) {
    const st = got[rule];
    if (!st) { continue; }
    const plan = UI.hintPlan({ type: 'step', step: st }), e = st.explain;
    assert.strictEqual(plan.rule, rule);
    if (rule === 'R1') {
      e.group.forEach((c) => { assert.ok(plan.focus[key(c)]); assert.ok(plan.roles[key(c)].includes('grp')); assert.ok(plan.edge[key(c)] !== undefined); });
      e.blockers.forEach((c) => assert.ok(plan.roles[key(c)].includes('block')));
    } else if (rule === 'R2') {
      e.keep.forEach((c) => assert.ok(plan.roles[key(c)].includes('keep')));
      e.extra.forEach((c) => assert.ok(plan.roles[key(c)].includes('extra')));
      e.srcGroup.concat(e.targetGroup).forEach((c) => assert.ok(plan.focus[key(c)]));
    } else {
      assert.ok(plan.roles[key(e.cell)].includes('ghost'));
      e.deadGroup.forEach((c) => assert.ok(plan.roles[key(c)].includes('dead')));
    }
    /* 테두리는 묶음의 바깥 변만: 한 줄이면 칸마다 위·아래가 있고, 양 끝 칸만 왼쪽·오른쪽 */
    Object.keys(plan.edge).forEach((k) => assert.match(plan.edge[k], /^[trbl ]*$/));
  }
  const row = UI.hintPlan({ type: 'step', step: { rule: 'R1', act: 'place', cells: [[2, 1]], group: [[2, 0], [2, 1], [2, 2]], kind: 'r',
    explain: { rule: 'R1', group: [[2, 0], [2, 1], [2, 2]], cell: [2, 1], closed: [[2, 0], [2, 2]], blockers: [] } } });
  assert.strictEqual(row.edge['2,0'], 't b l');
  assert.strictEqual(row.edge['2,1'], 't b');
  assert.strictEqual(row.edge['2,2'], 't r b');
  const fix = UI.hintPlan({ type: 'fix', why: 'wrongCrown', cells: [[0, 0]] });
  assert.deepStrictEqual(fix.roles['0,0'], ['fix']);
  assert.strictEqual(UI.hintPlan(null), null);
});

test('hintProgress: done when the step is finished by hand, part while touching its cells, null elsewhere', () => {
  const st = blank(5);
  const place = { type: 'step', step: { rule: 'R1', act: 'place', cells: [[1, 2]] } };
  assert.strictEqual(UI.hintProgress(place, st, 0, 0), null);
  st[1][2] = 'mark';
  assert.strictEqual(UI.hintProgress(place, st, 1, 2), 'part');   /* 순환 모드는 × 다음에 왕관 */
  st[1][2] = 'place';
  assert.strictEqual(UI.hintProgress(place, st, 1, 2), 'done');
  const cross = { type: 'step', step: { rule: 'R2', act: 'cross', cells: [[3, 0], [3, 1]] } };
  const s2 = blank(5); s2[3][0] = 'mark';
  assert.strictEqual(UI.hintProgress(cross, s2, 3, 0), 'part');
  s2[3][1] = 'mark';
  assert.strictEqual(UI.hintProgress(cross, s2, 3, 1), 'done');
  const s3 = blank(5); s3[4][4] = 'place';
  assert.strictEqual(UI.hintProgress({ type: 'fix', why: 'wrongCrown', cells: [[4, 4]] }, s3, 0, 1), null);
  s3[4][4] = 'empty';
  assert.strictEqual(UI.hintProgress({ type: 'fix', why: 'wrongCrown', cells: [[4, 4]] }, s3, 4, 4), 'done');
  assert.strictEqual(UI.hintProgress(null, s3, 0, 0), null);
});

test('Phase 4 copy: hint explain lines exist in KO and EN with the same placeholders', () => {
  global.window = global.window || {};
  delete require.cache[require.resolve(path.join(APP, 'i18n.js'))];
  require(path.join(APP, 'i18n.js'));
  const D = global.window.MM_I18N;
  const keys = ['hint.applyFree', 'hint.applyBank', 'hint.applyAd', 'hint.self', 'hint.name.r', 'hint.name.c', 'hint.name.g',
    'hint.x.r1', 'hint.x.r1m', 'hint.x.r2', 'hint.x.r3'];
  const holes = (x) => (x.match(/\{\w+\}/g) || []).sort().join();
  for (const k of keys) {
    assert.ok(D.ko[k] && D.en[k], k);
    assert.ok(!/[가-힣]/.test(D.en[k]), 'EN has no Korean: ' + k);
    assert.strictEqual(holes(D.ko[k]), holes(D.en[k]), k);
  }
  assert.ok(/스스로 추리 성공/.test(D.ko['hint.self']));
});

/* 1.14.0 빠른 리본·보상 카드 */
test('ribbon: first-timer sees only the "today first" hint, later three pills with clamped counts', () => {
  assert.deepEqual(UI.ribbon({ first: true, jy: 3, jyAll: 72 }), { state: 'first', items: [] });
  const r = UI.ribbon({ jy: 12, jyAll: 72, dex: 50, dexAll: 42, streak: 7, risk: true });
  assert.equal(r.state, 'full');
  assert.deepEqual(r.items, [{ k: 'jy', a: 12, b: 72 }, { k: 'dex', a: 42, b: 42 }, { k: 'st', a: 7, risk: true }]);
  const none = UI.ribbon({ jy: -1, jyAll: 72, dex: NaN, dexAll: 42, streak: 0 });
  assert.deepEqual(none.items.map((x) => x.k), ['jy', 'dex'], 'no streak pill at 0');
  assert.equal(none.items[0].a, 0); assert.equal(none.items[1].a, 0);
});
test('reward: queen line follows the grade, bars are capped at 100% and quests come first', () => {
  const o = UI.reward({ grade: 'gm', quests: [{ done: true }, { done: false }, { done: true }], jy: 80, jyAll: 72, dex: 5, dexAll: 42 });
  assert.equal(o.mood, 'win'); assert.equal(o.say, 'rw.gm');
  assert.deepEqual(o.rows.map((r) => r.k), ['q', 'jy', 'dex']);
  assert.deepEqual(o.rows[0], { k: 'q', a: 2, b: 3, p: 67 });
  assert.equal(o.rows[1].a, 72); assert.equal(o.rows[1].p, 100);
  assert.equal(UI.reward({ grade: 'c', jy: 0, jyAll: 72, dex: 0, dexAll: 0 }).say, 'rw.c');
  assert.equal(UI.reward({ grade: 'zz', jy: 0, jyAll: 72, dex: 0, dexAll: 42 }).say, 'rw.c');
  assert.equal(UI.reward({ grade: 's', jy: 0, jyAll: 72, dex: 0, dexAll: 0 }).rows[1].p, 0, 'no divide by zero');
  for (const g of ['gm', 's', 'a', 'c']) { assert.ok(['win', 'combo', 'danger', 'miss'].includes(UI.reward({ grade: g }).mood)); }
});

/* 2.1.0 색별 진행 칩 · 시작점 안내 */
test('progress(): one chip per color A.. and done follows a placed crown in that color', () => {
  const p = pack.puzzles.find((q) => q.size === 5), n = p.size, st = blank(n);
  let list = UI.progress(p.regions, st);
  assert.deepEqual(list.map((x) => x.ch), ['A', 'B', 'C', 'D', 'E']);
  assert.ok(list.every((x) => x.done === false && x.i >= 0));
  const r = 2, c = p.solution[r];
  st[r][c] = 'place';
  list = UI.progress(p.regions, st);
  list.forEach((x) => assert.equal(x.done, x.ch === p.regions[r][c], x.ch));
  st[r][c] = 'mark';
  assert.ok(UI.progress(p.regions, st).every((x) => !x.done));
  for (const q of pack.puzzles) { assert.equal(UI.progress(q.regions, blank(q.size)).length, q.size, q.id); }
});

test('startCells(): single-cell colors first, else the first engine step; every board gets a start cell in range', () => {
  const single = pack.puzzles.find((q) => UI.singles(q.regions).length > 0);
  const s = UI.startCells(single.regions);
  assert.equal(s.kind, 'single');
  assert.deepEqual(s.cells, UI.singles(single.regions));
  s.cells.forEach(([r, c]) => assert.equal(single.solution[r], c));
  const noSingle = pack.puzzles.filter((q) => UI.singles(q.regions).length === 0);
  assert.ok(noSingle.length > 0);
  for (const q of noSingle.slice(0, 8)) {
    const g = UI.startCells(q.regions);
    assert.equal(g.kind, 'easy', q.id);
    assert.equal(g.cells.length, 1, q.id);
    const [r, c] = g.cells[0];
    assert.ok(r >= 0 && r < q.size && c >= 0 && c < q.size, q.id);
  }
});

test('2.1.0 copy: start label, chip tooltips and completion text exist in KO and EN', () => {
  global.window = global.window || {};
  delete require.cache[require.resolve(path.join(APP, 'i18n.js'))];
  require(path.join(APP, 'i18n.js'));
  const D = global.window.MM_I18N;
  const keys = ['start.label', 'first.easy', 'prog.label', 'prog.tip', 'prog.done', 'prog.todo', 'prog.all', 'stat.bestShort',
    'prog.name.0', 'prog.name.1', 'prog.name.2', 'prog.name.3', 'prog.name.4', 'prog.name.5', 'prog.name.6', 'prog.name.7'];
  const holes = (x) => (x.match(/\{\w+\}/g) || []).sort().join();
  for (const k of keys) {
    assert.ok(D.ko[k] && D.en[k], k);
    assert.ok(!/[\uac00-\ud7a3]/.test(D.en[k]), 'EN has no Korean: ' + k);
    assert.equal(holes(D.ko[k]), holes(D.en[k]), k);
  }
  assert.equal(D.ko['start.label'], '여기부터');
  assert.ok(D.ko['prog.all'].includes('왕관'));
});
