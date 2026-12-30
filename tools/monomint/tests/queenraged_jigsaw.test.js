'use strict';
/* apps/19-queenraged/jigsaw.js — 모찌 흰냥 여왕 직소 8장(3×3 × 8 = 72판): 중복 없는 1칸 공개·자동 완성·올클리어·기존 저장 호환.
   실행: node --test tools/monomint/tests/queenraged_jigsaw.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const APP = path.join(__dirname, '../../../apps/19-queenraged');
const J = require(path.join(APP, 'jigsaw.js'));

/* 0 이상 1 미만 난수를 차례로 돌려주는 가짜 주사위 */
const dice = (list) => { let i = 0; return () => list[i++ % list.length]; };
const store = (init) => {
  const m = new Map(init === undefined ? [] : Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    m
  };
};

test('8장 × 9조각: 카드 이름·한마디·그림 파일이 모두 있고 서로 다르다', () => {
  assert.equal(J.CARDS.length, 8);
  assert.equal(J.N, 9);
  for (const k of ['id', 'src', 'ko', 'en', 'qko', 'qen']) {
    assert.equal(new Set(J.CARDS.map((c) => c[k])).size, 8, k);
    assert.ok(J.CARDS.every((c) => c[k]), k);
  }
  assert.equal(new Set(J.CARDS.map((c) => c.src)).size, 8);
  for (const c of J.CARDS) {
    assert.match(c.src, /^img\/jigsaw\/\d\d-[a-z]+\.webp$/);
    const file = path.join(APP, c.src);
    assert.ok(fs.existsSync(file), c.src + ' 없음');
    assert.ok(fs.statSync(file).size > 1000, c.src + ' 너무 작음');
  }
  assert.ok(fs.existsSync(path.join(APP, J.AVATAR)), 'mochi avatar 없음');
  assert.equal(J.KEY, 'mm.kit.19-queenraged.jigsaw');
});

test('한 칸씩 랜덤 공개 — 9조각이 중복 없이 0..8을 한 번씩 채운다', () => {
  let st = J.clean(null), seen = [];
  for (let i = 0; i < 9; i++) {
    const r = J.reveal(st, dice([0.999, 0, 0.5, 0.17, 0.83, 0.33, 0.66, 0.05, 0.42, 0.25]));
    assert.equal(r.cardIdx, 0);
    assert.ok(r.cell >= 0 && r.cell < 9);
    assert.equal(seen.indexOf(r.cell), -1, 'cell repeated: ' + r.cell);
    seen.push(r.cell);
    assert.equal(r.count, i + 1);
    assert.equal(r.completedNow, i === 8);
    assert.equal(r.allDone, false);
    st = r.state;
  }
  assert.deepEqual(seen.slice().sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(st.completed, [0]);
  assert.deepEqual(st.revealed['0'], [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(st.cardIdx, 1, '9칸이 차면 다음 카드로 넘어간다');
  assert.equal(J.reveal(st, dice([0])).cardIdx, 1, '다음 조각은 다음 카드의 몫');
});

test('주사위가 가리키는 칸만 열리고, 이미 열린 칸은 다시 안 나온다', () => {
  const a = J.reveal(J.clean(null), dice([0]));
  assert.equal(a.cell, 0, 'rnd 0 → 남은 칸 중 첫 번째');
  const b = J.reveal(J.clean(null), dice([0.999999]));
  assert.equal(b.cell, 8, 'rnd 1에 가까움 → 남은 칸 중 마지막');
  let st = a.state;
  const second = J.reveal(st, dice([0]));
  assert.equal(second.cell, 1, '0은 이미 열려서 건너뛴다');
  const last = J.reveal(J.clean({ revealed: { '0': [0, 1, 2, 3, 4, 5, 6, 7] } }), dice([0.2]));
  assert.equal(last.cell, 8, '마지막 남은 한 칸');
  assert.equal(last.count, 9);
  assert.equal(last.completedNow, true);
});

test('저장은 한 키에 { cardIdx, revealed, completed } 모양으로만 쓰고 다른 기록은 그대로 둔다', () => {
  const before = {
    'mm.kit.19-queenraged': JSON.stringify({ streak: { last: '2026-12-28', count: 3 }, plays: 9 }),
    'mm.kit.19-queenraged.dex': JSON.stringify({ v: 1, owned: { cat: 1 }, shards: 2 }),
    'mm.kit.19-queenraged.journey': JSON.stringify({ s: { 1: { st: 3, t: 40 } } })
  };
  const s = store(before);
  const r = J.claim(s, dice([0.5]));
  assert.equal(r.cell, 4);
  const raw = JSON.parse(s.getItem(J.KEY));
  assert.deepEqual(Object.keys(raw).sort(), ['cardIdx', 'completed', 'revealed']);
  assert.equal(raw.cardIdx, 0);
  assert.deepEqual(raw.revealed, { '0': [4] });
  assert.deepEqual(raw.completed, []);
  for (const k of Object.keys(before)) { assert.equal(s.getItem(k), before[k], k + ' 가 바뀌었다'); }
  assert.equal(s.m.size, 4);
  /* 다시 읽어도 같은 상태 */
  assert.deepEqual(J.load(s).revealed['0'], [4]);
});

test('망가진 저장값·빈 저장소는 기본값으로 안전하게 연다', () => {
  assert.deepEqual(J.clean(null), { cardIdx: 0, revealed: {}, completed: [] });
  assert.deepEqual(J.clean('oops'), { cardIdx: 0, revealed: {}, completed: [] });
  assert.deepEqual(J.clean({ cardIdx: 99, revealed: { 0: [9, -1, 'x', 3, 3], 99: [1], foo: [2] }, completed: [5, 5, 'x', 99] }),
    { cardIdx: 0, revealed: { 0: [3], 5: [0, 1, 2, 3, 4, 5, 6, 7, 8] }, completed: [5] });
  const s = store({ [J.KEY]: '{broken' });
  assert.deepEqual(J.load(s), { cardIdx: 0, revealed: {}, completed: [] });
  assert.equal(J.claim(s, dice([0])).cell, 0);
});

test('72판이면 8장이 모두 완성되고, 그 뒤 판은 아무것도 바꾸지 않는다', () => {
  const s = store();
  let r = null;
  for (let p = 0; p < 72; p++) {
    r = J.claim(s, dice([0.37, 0.61, 0.11, 0.93, 0.5, 0.02, 0.78, 0.24, 0.66]));
    if (p < 71) { assert.equal(r.allDone, false, 'board ' + p); }
  }
  assert.equal(r.allDone, true);
  assert.equal(r.completedNow, true);
  assert.equal(r.cardIdx, 7);
  const st = J.load(s);
  assert.deepEqual(st.completed, [0, 1, 2, 3, 4, 5, 6, 7]);
  for (let i = 0; i < 8; i++) { assert.equal(st.revealed[String(i)].length, 9, 'card ' + i); }
  assert.deepEqual(J.progress(st), { pieces: 72, total: 72, cards: 8, allCards: 8, allDone: true });
  const again = J.claim(s, dice([0.5]));
  assert.equal(again.allDone, true);
  assert.equal(again.cell, -1, '올클리어 뒤에는 새 조각 없음');
  assert.deepEqual(J.load(s), st, '상태가 그대로다');
});

test('진행 숫자: 카드마다 n/9, 완성 카드는 9로 센다', () => {
  const s = store();
  assert.deepEqual(J.progress(J.load(s)), { pieces: 0, total: 72, cards: 0, allCards: 8, allDone: false });
  for (let i = 0; i < 10; i++) { J.claim(s, dice([0])); }
  const pr = J.progress(J.load(s));
  assert.equal(pr.cards, 1);
  assert.equal(pr.pieces, 10);
  assert.equal(pr.allDone, false);
});

test('3×3 격자 HTML: 9칸, 열린 칸·방금 열린 칸만 표시', () => {
  const html = J.gridHtml(0, [0, 4, 8], 4, 'jz-grid--mini');
  assert.equal((html.match(/class="jz-cell/g) || []).length, 9);
  assert.equal((html.match(/is-open/g) || []).length, 3);
  assert.equal((html.match(/is-new/g) || []).length, 1);
  assert.ok(html.includes('--jz-img:url(\'img/jigsaw/01-picnic.webp\')'));
  assert.ok(html.includes('jz-grid--mini'));
  assert.ok(!/undefined|NaN/.test(J.gridHtml(7, [], -1)));
});

test('KO/EN 문구 키가 같고, 영어에는 한글이 없다', () => {
  const ko = J.TEXT.ko, en = J.TEXT.en;
  assert.deepEqual(Object.keys(ko).sort(), Object.keys(en).sort());
  const holes = (s) => [...new Set(String(s).match(/\{\w+\}/g) || [])].sort().join();
  for (const k of Object.keys(ko)) {
    assert.equal(holes(ko[k]), holes(en[k]), k);
    assert.ok(ko[k].length > 0 && en[k].length > 0, k);
    assert.ok(!/[\uac00-\ud7a3]/.test(en[k]), 'EN has Korean: ' + k);
  }
  assert.equal(J.tr('ko', 'cardAria', { name: '햇살 소풍', n: 3 }), '햇살 소풍, 9조각 중 3조각');
  assert.equal(J.tr('en', 'progressLine', { a: 1, b: 72, c: 0, d: 8 }), 'Pieces 1/72 · Cards 0/8');
});

test('페이지가 jigsaw.css·jigsaw.js를 싣고 결과 화면에 직소 프리뷰 자리가 있다', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(html.includes('href="jigsaw.css?v=2.3.0"'));
  assert.ok(html.includes('src="jigsaw.js?v=2.3.0"'));
  assert.ok(html.indexOf('src="jigsaw.js') < html.indexOf('src="game.js'));
  assert.ok(html.includes('id="jigsawReward"'));
  assert.ok(html.includes('id="jigsawBtn"'));
});
