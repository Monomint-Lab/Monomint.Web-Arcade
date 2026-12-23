/* 웹게임 3종 콘텐츠 검사 (1222-46) — node --test tools/monomint/tests/content_check.test.js
   앞부분은 공개 데이터 전수 검사, 뒷부분은 일부러 망가뜨린 표본을 검사기가 잡는지 확인한다. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const C = require('../../content_check.js');
const G = require('../../content_candidates.js');

const real = C.load();
const copy = () => JSON.parse(JSON.stringify(real));
const NOON = Date.parse('2026-12-25T03:00:00Z');         /* 한국 12-25 정오: 12-22~25가 공개된 날 */
const codes = (d, now = NOON) => [...new Set(C.run(d, now).fails.map(f => f.code))].sort();
const queen = (d, date) => d.queens.puzzles.find(p => p.id === d.queens.daily.find(x => x.date === date).id);
const push = (d, date) => d.mildang.puzzles.find(p => p.id === d.mildang.daily.find(x => x.date === date).id);

test('공개 데이터: 3종 전수 검사 통과', () => {
  const r = C.run(real);
  assert.ok(r.ok, '\n' + C.report(r));
});

/* [이름, 나와야 할 코드, 망가뜨리기] */
const BROKEN = [
  ['퀸 판 크기가 다름', 'Q1', d => { d.queens.puzzles[40].regions.pop(); }],
  ['퀸 색 구역이 끊김', 'Q1', d => { const p = d.queens.puzzles[0]; p.regions[4] = 'AADDA'; p.regions[0] = 'EBCCC'; }],
  ['퀸 정답이 규칙에 어긋남', 'Q2', d => { d.queens.puzzles[40].solution.reverse(); }],
  ['퀸 정답이 여러 개', 'Q3', d => { d.queens.puzzles[0].regions = ['ABCDE', 'ABCDE', 'ABCDE', 'ABCDE', 'ABCDE']; d.queens.puzzles[0].solution = [0, 2, 4, 1, 3]; }],
  ['퀸 힌트가 엔진과 다름', 'Q4', d => { d.queens.puzzles[40].hints.pop(); }],
  ['퀸 난이도 표기가 틀림', 'Q4', d => { d.queens.puzzles[0].grade = 'hard3'; }],
  ['퀸 같은 판을 뒤집어 넣음', 'Q5', d => { const p = d.queens.puzzles[1], o = d.queens.puzzles[2]; o.regions = p.regions.map(r => [...r].reverse().join('')); o.solution = p.solution.map(c => p.size - 1 - c); }],
  ['퀸 요일 크기가 틀림', 'D4', d => { const a = d.queens.daily; [a[20].id, a[21].id] = [a[21].id, a[20].id]; }],
  ['밀당 말이 구멍 위에 있음', 'M1', d => { const p = d.mildang.puzzles[20]; p.board[p.units[0].r] = 'OOOOO'; }],
  ['밀당 저장된 정답이 틀림', 'M2', d => { d.mildang.puzzles[20].solution = [{ u: '-', a: 'wait' }]; }],
  ['밀당 이길 방법이 없음', 'M2', d => { const p = d.mildang.puzzles[20]; p.board = ['.....', '.....', '.....', '.....', '.....']; p.goal = 'clear'; p.turns = 1; p.units = [{ id: 'a1', r: 0, c: 0 }, { id: 'e1', r: 4, c: 3, hp: 2, atk: { type: 'melee', dir: 'S' } }]; }],
  ['밀당 par가 틀림', 'M3', d => { d.mildang.puzzles[20].par += 1; }],
  ['밀당 기다리기만 해도 이김', 'M4', d => { const p = d.mildang.puzzles[20]; p.goal = 'survive'; p.turns = p.par = 1; p.units = [{ id: 'a1', r: 0, c: 0 }, { id: 'e1', r: 4, c: 4, hp: 1, atk: { type: 'melee', dir: 'S' } }]; p.board = ['.....', '.....', '.....', '.....', '.....']; p.solution = p.hintPath = [{ u: '-', a: 'wait' }]; }],
  ['밀당 같은 판을 돌려 넣음', 'M5', d => {
    const p = JSON.parse(JSON.stringify(d.mildang.puzzles[3])), turn = { N: 'E', E: 'S', S: 'W', W: 'N' }, go = l => l.map(x => x.d ? Object.assign({}, x, { d: turn[x.d] }) : x);
    p.board = [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => p.board[4 - c][r]).join(''));
    p.units.forEach(u => { [u.r, u.c] = [u.c, 4 - u.r]; if (u.atk) { u.atk.dir = turn[u.atk.dir]; } });
    p.solution = go(p.solution); p.hintPath = go(p.hintPath);
    d.mildang.puzzles[21] = Object.assign(p, { id: d.mildang.puzzles[21].id });
  }],
  ['날짜가 하루 빠짐', 'D1', d => { d.queens.daily.splice(15, 1); }],
  ['날짜가 겹침', 'D1', d => { d.mildang.daily[15].date = d.mildang.daily[14].date; }],
  ['없는 판을 가리킴', 'D2', d => { d.mildang.daily[15].id = 'p5-9999'; }],
  ['같은 판을 이틀에 씀', 'D3', d => { d.mildang.daily[18].id = d.mildang.daily[15].id; }],
  ['별수없다 시드가 매번 다름', 'O1', d => { d.orbitSrc = d.orbitSrc.replace('a = (a + 0x6D2B79F5) | 0;', 'a = (a + 0x6D2B79F5 + Math.random() * 1e9) | 0;'); }],
  ['별수없다 날짜가 세계 표준시로 바뀜', 'O2', d => { d.orbitSrc = d.orbitSrc.replace("return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());", 'return d.toISOString().slice(0, 10);'); }],
  ['별수없다 어제를 24시간 전으로 계산 (서머타임)', 'O2', d => { d.orbitSrc = d.orbitSrc.replace('d.setDate(d.getDate() - 1);', 'd.setTime(d.getTime() - 86400000);'); }],
  ['별수없다 목표가 표에 없음', 'O3', d => { d.orbitSrc = d.orbitSrc.replace('return DAILY_TARGETS[hashSeed(key) % DAILY_TARGETS.length];', 'return DAILY_TARGETS[hashSeed(key) % DAILY_TARGETS.length] + 1;'); }],
  ['한국 시간 계산이 틀림', 'K1', d => { d.kitSrc = d.kitSrc.replace('new Date(t + 9 * 3600000)', 'new Date(t + 8 * 3600000)'); }],
  ['공개된 퀸 판을 바꿈', 'F1', d => { const a = d.queens.daily, i = a.findIndex(x => x.date === '2026-12-23'), j = a.findIndex((x, k) => k > 3 && queen(d, x.date).size === queen(d, a[i].date).size); [a[i].id, a[j].id] = [a[j].id, a[i].id]; }],
  ['공개된 밀당 판의 적 방향을 바꿈', 'F1', d => { push(d, '2026-12-24').units.find(u => u.atk).atk.type = 'melee'; push(d, '2026-12-24').units.find(u => u.atk).hp = 2; }],
  ['오늘 별수없다 시드를 바꿈', 'F1', d => { d.orbitSrc = d.orbitSrc.replace("hashSeed('orbit-' + key)", "hashSeed('orbit2-' + key)"); }],
  ['공개된 날짜를 지움', 'F2', d => { d.queens.daily.shift(); }],
  ['장부에 없는 날짜', 'F3', d => { delete d.ledger.mildang['2027-01-20']; }]
];
BROKEN.forEach(([name, code, breakIt]) => {
  test('고장 표본: ' + name + ' → ' + code, () => {
    const d = copy(), before = JSON.stringify(d);
    breakIt(d);
    assert.notEqual(JSON.stringify(d), before, '표본이 실제로 바뀌지 않음 (원본 코드 모양이 달라짐)');
    const got = codes(d);
    assert.ok(got.includes(code), code + '를 기대했는데 ' + got.join(','));
  });
});

test('망가뜨리지 않은 표본은 어느 날짜에 돌려도 통과', () => {
  ['2026-12-21T15:00:00Z', '2027-01-20T14:59:59Z', '2027-06-01T00:00:00Z'].forEach(t => {
    assert.deepEqual(codes(copy(), Date.parse(t)), [], t);
  });
});

test('판이 얼마 안 남으면 실패가 아니라 주의', () => {
  const r = C.run(copy(), Date.parse('2027-04-08T00:00:00Z'));
  assert.equal(r.ok, true);
  assert.equal(r.warns.length, 2);
});

test('장부 갱신: 공개 전 교체는 받고, 공개된 판이 바뀌면 거부', () => {
  const later = copy(), a = later.queens.daily, i = a.findIndex(x => x.date === '2027-01-05'), j = a.findIndex((x, k) => k > i && queen(later, x.date).size === queen(later, a[i].date).size);
  [a[i].id, a[j].id] = [a[j].id, a[i].id];
  assert.deepEqual(codes(later), ['F3']);
  const ok = C.freeze(later, NOON);
  assert.equal(ok.ok, true);
  assert.deepEqual(codes(Object.assign(later, { ledger: ok.ledger })), []);

  const past = copy();
  past.queens.daily.shift();
  assert.equal(C.freeze(past, NOON).ok, false);
});

test('후보 생성기: 같은 시드면 같은 결과, 붙이면 전수 검사 통과', () => {
  ['queens', 'mildang'].forEach(g => {
    const x = G.make(g, 7, 3, copy());
    assert.deepEqual(G.make(g, 7, 3, copy()), x);
    const d = copy();
    d[g].puzzles.push(...x.puzzles); d[g].daily.push(...x.daily);
    assert.deepEqual(codes(d), ['F3'], g);
    d.ledger = C.freeze(d, NOON).ledger;
    assert.deepEqual(codes(d), [], g);
  });
});

test('후보 생성기: 공개 데이터 폴더와 있는 파일에는 쓰지 않음', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'content-'));
  try {
    fs.symlinkSync(path.join(C.ROOT, 'apps/19-queenraged'), path.join(tmp, 'link'));
    fs.writeFileSync(path.join(tmp, 'old.json'), '{}');
    assert.throws(() => G.safeOut(path.join(C.ROOT, 'apps/19-queenraged/new.json')));
    assert.throws(() => G.safeOut(path.join(tmp, 'link/new.json')));
    assert.throws(() => G.safeOut(path.join(tmp, 'old.json')));
    assert.equal(path.basename(G.safeOut(path.join(tmp, 'new.json'))), 'new.json');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
