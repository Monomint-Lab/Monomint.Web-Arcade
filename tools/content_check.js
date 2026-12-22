#!/usr/bin/env node
/* 웹게임 3종(킹받는 퀸·밀당·별수없다) 데일리 콘텐츠 전수 검사 (1222-46)
   게임이 실제로 쓰는 engine.js·game.js·mm-kit.js를 그대로 불러 검사한다. 의존성 없음.

     node tools/content_check.js            전수 검사 (exit 0 통과 / 1 고장 / 2 파일 오류)
     node tools/content_check.js --json     기계용 결과
     node tools/content_check.js --freeze   앞으로 나올 날짜의 지문을 장부에 적기
                                            (이미 공개된 날짜가 바뀌어 있으면 거부)

   장부 tools/content_published.json = 날짜마다 판의 지문. 공개된 날(한국 시간 오늘까지)의
   판이 바뀌면 실패한다. CI에서는 tools/monomint/tests/content_check.test.js가 같은 검사를 돌린다. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const LEDGER = path.join(__dirname, 'content_published.json');
const Queen = require(path.join(ROOT, 'apps/19-queenraged/engine.js'));
const Push = require(path.join(ROOT, 'apps/20-pushover/engine.js'));
const DAY = 86400000;
const LOW_SUPPLY = 14;                         /* 남은 날이 이보다 적으면 경고 */
const DOW_SIZE = [8, 5, 6, 7, 6, 7, 8];        /* 일..토, 첫날(2026-12-22)만 5 */
const CYCLE = ['easy', 'normal', 'hard'];

const FIX = {
  Q1: '판 글자·크기를 고치세요', Q2: '정답이 규칙에 맞지 않아요. 판을 다시 만드세요',
  Q3: '정답이 1개인 판으로 바꾸세요', Q4: '힌트·난이도를 엔진 결과로 다시 저장하세요',
  Q5: '돌리거나 뒤집어도 다른 판으로 바꾸세요',
  M1: '판·말 자리를 고치세요', M2: '저장된 정답을 다시 만드세요', M3: 'par를 가장 짧은 해의 턴 수로 맞추세요',
  M4: '아무것도 안 해도 이기는 판이에요. 바꾸세요', M5: '돌리거나 뒤집어도 다른 판으로 바꾸세요',
  D1: '날짜를 하루도 빠짐없이 순서대로 적으세요', D2: 'daily의 id가 puzzles에 있는지 보세요',
  D3: '같은 판을 두 날에 쓰지 마세요', D4: '요일별 크기·난이도 순서를 맞추세요',
  O1: '같은 날짜면 같은 순서가 나와야 해요. 시드 계산을 되돌리세요', O2: '날짜가 자정에 바뀌는지 보세요',
  O3: '목표 점수 표를 보세요', K1: '한국 시간 자정 계산(mm-kit.js)을 보세요',
  F1: '공개된 판은 바꾸지 않아요. 원래 판으로 되돌리세요', F2: '공개된 날짜를 지우지 마세요',
  F3: 'node tools/content_check.js --freeze 로 장부를 갱신하세요'
};

const sha = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const isoAt = t => new Date(t).toISOString().slice(0, 10);
const kstToday = now => isoAt((now === undefined ? Date.now() : now) + 9 * 3600000);
const utc = key => Date.parse(key + 'T00:00:00Z');

/* ---------- 읽기 ---------- */
function load() {
  const json = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
  return {
    queens: json('apps/19-queenraged/puzzles.json'),
    mildang: json('apps/20-pushover/puzzles.json'),
    orbitSrc: fs.readFileSync(path.join(ROOT, 'apps/01-orbit-merge/game.js'), 'utf8'),
    kitSrc: fs.readFileSync(path.join(ROOT, 'assets/mm-kit.js'), 'utf8'),
    ledger: fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : { queens: {}, mildang: {}, orbit: {} }
  };
}

/* game.js·mm-kit.js에서 필요한 함수만 떼어 실제 코드로 돌린다 */
function slice(src, from, to, what) {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  if (a < 0 || b < 0) { throw new Error(what + '에서 "' + from.trim() + '"를 찾지 못함 (코드 모양이 바뀜 — content_check.js도 맞추세요)'); }
  return src.slice(a, b);
}
function orbitApi(src) {
  const targets = /var DAILY_TARGETS = \[[^\]]+\];/.exec(src);
  const seed = /mulberry32\(hashSeed\('([^']*)' \+ key\)\)/.exec(src);
  if (!targets || !seed) { throw new Error('01 game.js에서 데일리 시드·목표를 찾지 못함'); }
  const code = targets[0] + slice(src, 'function pad2(', 'function currentStreak(', '01 game.js') +
    ';({dateKey:dateKey,yesterdayKey:yesterdayKey,hashSeed:hashSeed,mulberry32:mulberry32,dailyTarget:dailyTarget,targets:DAILY_TARGETS})';
  const make = Clock => Object.assign(vm.runInNewContext(code, { Date: Clock || Date, Math }), { seed: seed[1] });
  return Object.assign(make(), { withClock: make });
}
function kitApi(src) {
  return vm.runInNewContext(slice(src, 'function pad(n)', '/* 두 날짜 키', 'mm-kit.js') +
    ';({dayKeyKST:dayKeyKST,dayKeyBefore:dayKeyBefore})', { Date });
}

/* ---------- 지문: 플레이어가 푸는 내용만 (힌트 문구·난이도 표기는 고쳐도 됨) ---------- */
const queenPrint = p => sha([p.size, p.regions, p.solution]);
const pushPrint = p => sha([p.board, p.units, p.goal, p.turns]);
function orbitPrint(api, key) {
  const r = api.mulberry32(api.hashSeed(api.seed + key)), draws = [];
  for (let i = 0; i < 200; i++) { draws.push(r()); }
  return sha([api.dailyTarget(key), draws]);
}

/* ---------- 킹받는 퀸 ---------- */
function queenCount(reg, limit) {
  const n = reg.length, col = Array(n).fill(false), used = {}; let found = 0;
  (function rec(r, last) {
    if (found >= limit) { return; }
    if (r === n) { found++; return; }
    for (let c = 0; c < n; c++) {
      const g = reg[r][c];
      if (col[c] || used[g] || Math.abs(last - c) <= 1) { continue; }
      col[c] = used[g] = true; rec(r + 1, c); col[c] = used[g] = false;
    }
  })(0, -9);
  return found;
}
function eightWays(n) {                        /* 좌표 변환 8가지: 새 자리 → 옛 자리 */
  const m = n - 1, rot = [(r, c) => [r, c], (r, c) => [m - c, r], (r, c) => [m - r, m - c], (r, c) => [c, m - r]];
  return rot.concat(rot.map(f => (r, c) => f(r, m - c)));
}
function queenKey(p) {
  const reg = p.regions, n = reg.length;
  return eightWays(n).map(f => {
    const name = {}; let k = 0, s = '';
    for (let r = 0; r < n; r++) { for (let c = 0; c < n; c++) {
      const [a, b] = f(r, c), g = reg[a][b];
      if (!(g in name)) { name[g] = k++; }
      s += name[g];
    } }
    return s;
  }).sort()[0];
}
function contiguous(reg) {
  const n = reg.length, seen = new Set(), roots = new Set();
  for (let r = 0; r < n; r++) { for (let c = 0; c < n; c++) {
    if (seen.has(r * n + c)) { continue; }
    if (roots.has(reg[r][c])) { return false; }
    roots.add(reg[r][c]);
    const st = [[r, c]]; seen.add(r * n + c);
    while (st.length) {
      const [a, b] = st.pop();
      [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]].forEach(([x, y]) => {
        if (x >= 0 && y >= 0 && x < n && y < n && !seen.has(x * n + y) && reg[x][y] === reg[r][c]) { seen.add(x * n + y); st.push([x, y]); }
      });
    }
  } }
  return roots.size === n;
}
const gradeOf = hints => hints.some(h => h[0] === 'R3') ? 'hard3' : hints.some(h => h[0] === 'R2') ? 'mid' : 'easy';
const scoreOf = hints => hints.reduce((t, h) => t + Number(h[0][1]), 0);

function checkQueen(p) {                       /* → [코드, 설명] 목록 */
  const n = p.size, reg = p.regions, out = [];
  if (!(n >= 5 && n <= 8) || !Array.isArray(reg) || reg.length !== n || reg.some(r => typeof r !== 'string' || r.length !== n) || !contiguous(reg)) {
    return [['Q1', '판이 ' + n + '×' + n + '이 아니거나 색 구역이 끊겨 있음']];
  }
  const state = reg.map(() => Array(n).fill('empty'));
  if (!Array.isArray(p.solution) || p.solution.length !== n || p.solution.some(c => !(c >= 0 && c < n))) { return [['Q2', '정답 형식이 틀림']]; }
  p.solution.forEach((c, r) => { state[r][c] = 'place'; });
  if (!Queen.solved(reg, state)) { out.push(['Q2', '저장된 정답을 놓아도 게임이 완료로 보지 않음']); }
  const k = queenCount(reg, 2);
  if (k !== 1) { out.push(['Q3', k ? '정답이 2개 이상' : '정답이 없음']); return out; }
  const h = Queen.hintsFromEmpty(reg);
  if (JSON.stringify(h) !== JSON.stringify(p.hints)) { out.push(['Q4', '저장된 힌트가 엔진 힌트와 다름']); }
  else if (gradeOf(h) !== p.grade) { out.push(['Q4', '난이도 표기 ' + p.grade + ', 실제 ' + gradeOf(h)]); }
  return out;
}

/* ---------- 밀당 ---------- */
function pushKey(p) {
  const n = p.size, dirs = { N: [-1, 0], S: [1, 0], W: [0, -1], E: [0, 1] };
  const nameOf = v => Object.keys(dirs).find(d => dirs[d][0] === v[0] && dirs[d][1] === v[1]);
  return eightWays(n).map(f => {
    const o = f(0, 0), grid = [];
    const at = {};                             /* 옛 자리 → 새 자리 */
    for (let r = 0; r < n; r++) { let s = ''; for (let c = 0; c < n; c++) { const [a, b] = f(r, c); at[a + ',' + b] = [r, c]; s += p.board[a][b]; } grid.push(s); }
    const dirMap = {};
    Object.keys(dirs).forEach(d => {           /* 새 방향 d가 옛 방향 무엇인지 */
      const q = f(dirs[d][0], dirs[d][1]);
      dirMap[nameOf([q[0] - o[0], q[1] - o[1]])] = d;
    });
    const units = p.units.map(u => [u.id[0], at[u.r + ',' + u.c], u.hp || 1, u.atk ? u.atk.type + dirMap[u.atk.dir] : '']).map(x => JSON.stringify(x)).sort();
    return JSON.stringify([grid, units, p.goal, p.turns]);
  }).sort()[0];
}
function play(p, line) {
  let s = Push.create(p), result = null;
  for (const a of line) {
    if (!Push.actions(s).some(b => Push.same(a, b))) { return 'illegal'; }
    ({ state: s, result } = Push.turn(s, a));
    if (result) { return result; }
  }
  return result;
}
function pushForm(p) {
  if (p.size !== 5 || !Array.isArray(p.board) || p.board.length !== 5 || p.board.some(r => !/^[.OX]{5}$/.test(r))) { return false; }
  const seen = new Set();
  return Array.isArray(p.units) && p.units.some(u => u.id[0] === 'a') && p.units.some(u => u.id[0] === 'e') && p.units.every(u => {
    const k = u.r + ',' + u.c, ok = p.board[u.r] && p.board[u.r][u.c] === '.' && !seen.has(k) &&
      (u.id[0] === 'a' || (u.atk && 'NESW'.includes(u.atk.dir) && ['melee', 'line'].includes(u.atk.type)));
    seen.add(k); return ok;
  });
}
/* 첫 수를 두고 살아 있지만 이미 이길 수 없는 경우의 비율 (난이도 참고값, 고장 아님) */
function deadEnds(p) {
  const s = Push.create(p), list = Push.actions(s); let dead = 0, alive = 0;
  list.forEach(a => { const o = Push.turn(s, a); if (!o.result) { alive++; if (!Push.solve(o.state)) { dead++; } } });
  return { first: list.length, alive, dead };
}
function checkPush(p) {
  if (!pushForm(p)) { return [['M1', '판·말 형식이 틀리거나 말이 구멍·바위·다른 말과 겹침']]; }
  const out = [], best = Push.solve(Push.create(p));
  if (!best) { return [['M2', '이기는 방법이 없음']]; }
  if (play(p, p.solution) !== 'win') { out.push(['M2', '저장된 정답으로 이기지 못함']); }
  if (play(p, p.hintPath) !== 'win') { out.push(['M2', '저장된 힌트 길로 이기지 못함']); }
  if (best.length !== p.par || p.solution.length !== p.par) { out.push(['M3', 'par ' + p.par + ', 가장 짧은 해 ' + best.length + '턴']); }
  if (play(p, Array(p.turns).fill(Push.WAIT)) === 'win') { out.push(['M4', '기다리기만 해도 이김']); }
  return out;
}

/* ---------- 날짜표 ---------- */
function checkDaily(pack, rule) {
  const out = [], byId = {}, used = {};
  pack.puzzles.forEach(p => { byId[p.id] = p; });
  if (!pack.daily.length) { return [['-', 'D1', '날짜표가 비어 있음']]; }
  pack.daily.forEach((x, i) => {
    const want = isoAt(utc(pack.daily[0].date) + i * DAY);
    if (x.date !== want) { out.push([x.date, 'D1', want + '이 와야 할 자리']); return; }
    if (!byId[x.id]) { out.push([x.date, 'D2', '없는 판 ' + x.id]); return; }
    if (used[x.id]) { out.push([x.date, 'D3', x.id + '를 ' + used[x.id] + '에도 씀']); }
    used[x.id] = x.date;
    const bad = rule(byId[x.id], i, new Date(utc(x.date)).getUTCDay());
    if (bad) { out.push([x.date, 'D4', bad]); }
  });
  return out;
}
const queenRule = (p, i, dow) => { const w = i === 0 ? 5 : DOW_SIZE[dow]; return p.size === w ? null : w + '×' + w + ' 차례인데 ' + p.size + '×' + p.size; };
const pushRule = (p, i) => p.difficulty === CYCLE[i % 3] ? null : CYCLE[i % 3] + ' 차례인데 ' + p.difficulty;

/* ---------- 시간대 ---------- */
const ZONES = ['Asia/Seoul', 'UTC', 'America/New_York', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'];
function inZone(tz, fn) {
  const old = process.env.TZ; process.env.TZ = tz;
  try { return fn(); } finally { if (old === undefined) { delete process.env.TZ; } else { process.env.TZ = old; } new Date().getTimezoneOffset(); }
}
/* 별수없다는 기기 날짜, 퀸·밀당은 한국 날짜로 바뀐다 (지금 규칙 그대로 검사) */
function checkClock(orbit, kit) {
  const out = [];
  /* 평일, 연말, 미국 서머타임 시작·끝 */
  const days = [[2026, 11, 22], [2026, 11, 31], [2027, 1, 28], [2027, 2, 14], [2027, 10, 7]];
  ZONES.forEach(tz => inZone(tz, () => {
    days.forEach(([y, m, d]) => {
      const key = isoAt(Date.UTC(y, m, d)), next = isoAt(Date.UTC(y, m, d + 1));
      const last = new Date(y, m, d, 23, 59, 59), first = new Date(y, m, d + 1, 0, 0, 0);
      if (orbit.dateKey(last) !== key || orbit.dateKey(first) !== next) { out.push([tz, 'O2', key + ' 자정에 날짜가 바뀌지 않음']); }
      [first, new Date(y, m, d + 1, 23, 30)].forEach(at => {
        class Clock extends Date { constructor(...a) { if (a.length) { super(...a); } else { super(at.getTime()); } } }
        if (orbit.withClock(Clock).yesterdayKey() !== key) { out.push([tz, 'O2', next + '의 어제가 ' + key + '이 아님 (연속 기록이 끊김)']); }
      });
      const mid = Date.UTC(y, m, d + 1) - 9 * 3600000;
      if (kit.dayKeyKST(mid - 1) !== key || kit.dayKeyKST(mid) !== next || kit.dayKeyBefore(next) !== key) { out.push([tz, 'K1', key + ' 한국 자정에 날짜가 바뀌지 않음']); }
    });
  }));
  return out;
}

/* ---------- 전체 ---------- */
function prints(data, api) {
  const map = (pack, print) => {
    const byId = {}; pack.puzzles.forEach(p => { byId[p.id] = p; });
    const o = {}; pack.daily.forEach(x => { if (byId[x.id]) { o[x.date] = print(byId[x.id]); } });
    return o;
  };
  const q = map(data.queens, queenPrint), m = map(data.mildang, pushPrint), o = {};
  Object.keys(Object.assign({}, q, m, data.ledger.orbit)).sort().forEach(d => { o[d] = orbitPrint(api, d); });
  return { queens: q, mildang: m, orbit: o };
}
const NAME = { queens: '킹받는 퀸', mildang: '밀당', orbit: '별수없다' };

function run(data, now) {
  const fails = [], warns = [], table = {}, today = kstToday(now);
  const add = (game, where, code, msg) => fails.push({ game: NAME[game], where, code, msg, fix: FIX[code] });
  const api = orbitApi(data.orbitSrc), kit = kitApi(data.kitSrc);

  [['queens', checkQueen, queenKey, 'Q5', 'Q1', queenRule], ['mildang', checkPush, pushKey, 'M5', 'M1', pushRule]].forEach(([g, check, key, dup, form, rule]) => {
    const seen = {}, ids = {};
    data[g].puzzles.forEach(p => {
      const bad = check(p);
      bad.forEach(([c, m]) => add(g, p.id, c, m));
      if (ids[p.id]) { add(g, p.id, form, '같은 id가 두 번 있음'); }
      ids[p.id] = true;
      if (bad.some(b => b[0] === form)) { return; }
      const k = key(p);
      if (seen[k]) { add(g, p.id, dup, seen[k] + '와 같은 판(돌리기·뒤집기 포함)'); }
      seen[k] = p.id;
    });
    checkDaily(data[g], rule).forEach(([d, c, m]) => add(g, d, c, m));
    const end = data[g].daily.length ? data[g].daily[data[g].daily.length - 1].date : today;
    const left = Math.max(0, Math.round((utc(end) - utc(today)) / DAY));
    if (left < LOW_SUPPLY) { warns.push(NAME[g] + ': 내일부터 쓸 판이 ' + left + '일분 남음 (' + end + '까지)'); }
    table[g] = { puzzles: data[g].puzzles.length, daily: data[g].daily.length, end, left };
  });

  const good = (g, code) => !fails.some(f => f.game === NAME[g] && f.code === code);
  const tally = list => list.reduce((o, k) => { o[k] = (o[k] || 0) + 1; return o; }, {});
  table.queens.grade = tally(data.queens.puzzles.map(p => p.size + '×' + p.size + ' ' + p.grade));
  if (good('queens', 'Q1')) {
    const byId = {}; data.queens.puzzles.forEach(p => { byId[p.id] = p; });
    const t = data.queens.daily.filter(x => byId[x.id]).map(x => ({ date: x.date, t: scoreOf(byId[x.id].hints) }));
    table.queens.hardest = t.sort((a, b) => b.t - a.t).slice(0, 3);
  }
  table.mildang.grade = tally(data.mildang.puzzles.map(p => p.difficulty + ' ' + p.goal));
  if (good('mildang', 'M1')) {
    const d = data.mildang.puzzles.map(p => Object.assign({ id: p.id }, deadEnds(p)));
    table.mildang.deadEnd = { alive: d.reduce((s, x) => s + x.alive, 0), dead: d.reduce((s, x) => s + x.dead, 0) };
  }

  /* 별수없다: 3년치 시드·목표 */
  const seeds = new Map(), targets = {}; let same = 0, longest = 0, prev = null;
  for (let i = 0; i < 1096; i++) {
    const d = isoAt(utc('2026-12-22') + i * DAY), s = api.hashSeed(api.seed + d), t = api.dailyTarget(d);
    if (seeds.has(s)) { add('orbit', d, 'O1', seeds.get(s) + '와 시드가 같음'); }
    seeds.set(s, d); targets[t] = (targets[t] || 0) + 1;
    if (!api.targets.includes(t)) { add('orbit', d, 'O3', '목표 ' + t + '가 표에 없음'); }
    same = t === prev ? same + 1 : 1; prev = t; longest = Math.max(longest, same);
  }
  if (orbitPrint(api, today) !== orbitPrint(api, today)) { add('orbit', today, 'O1', '두 번 계산하면 순서가 다름'); }
  table.orbit = { days: seeds.size, targets, longestSameTarget: longest };
  checkClock(api, kit).forEach(([w, c, m]) => add(c === 'K1' ? 'queens' : 'orbit', w, c, m));

  /* 공개된 날짜 불변 */
  const nowPrints = prints(data, api);
  ['queens', 'mildang', 'orbit'].forEach(g => {
    const book = data.ledger[g] || {}, cur = nowPrints[g];
    Object.keys(book).forEach(d => {
      const pub = d <= today;
      if (!(d in cur)) { add(g, d, pub ? 'F2' : 'F3', pub ? '이미 공개된 날짜가 사라짐' : '예정된 날짜가 사라짐'); }
      else if (cur[d] !== book[d]) { add(g, d, pub ? 'F1' : 'F3', pub ? '이미 공개된 판이 바뀜' : '아직 공개 전인 판이 바뀜 (의도한 교체면 장부 갱신)'); }
    });
    const missing = Object.keys(cur).filter(d => !(d in book));
    if (missing.length) { add(g, missing[0], 'F3', '장부에 없는 날짜 ' + missing.length + '일'); }
  });
  return { ok: !fails.length, today, fails, warns, table, prints: nowPrints };
}

/* 장부 갱신: 공개된 날짜가 바뀌었거나 사라졌으면 거부한다 */
function freeze(data, now) {
  const r = run(data, now);
  const block = r.fails.filter(f => f.code !== 'F3');
  return block.length ? { ok: false, fails: block } : { ok: true, ledger: Object.assign({ note: '날짜별 판 지문. 손으로 고치지 말고 node tools/content_check.js --freeze 로만 갱신' }, r.prints) };
}

function report(r) {
  const q = r.table.queens, m = r.table.mildang, o = r.table.orbit, L = [];
  const list = x => Object.keys(x).sort().map(k => k + ' ' + x[k]).join(' · ');
  L.push('웹게임 3종 콘텐츠 검사 · 한국 날짜 ' + r.today);
  L.push('킹받는 퀸  ' + q.puzzles + '판, 날짜 ' + q.daily + '일(' + q.end + '까지, ' + q.left + '일 남음) · ' + list(q.grade));
  L.push('밀당      ' + m.puzzles + '판, 날짜 ' + m.daily + '일(' + m.end + '까지, ' + m.left + '일 남음) · ' + list(m.grade) +
    (m.deadEnd ? ' · 첫 수 뒤 막다른 길 ' + m.deadEnd.dead + '/' + m.deadEnd.alive : ''));
  L.push('별수없다   시드 ' + o.days + '일 · 목표 ' + list(o.targets) + ' · 같은 목표 최대 ' + o.longestSameTarget + '일 연속');
  r.warns.forEach(w => L.push('주의  ' + w));
  r.fails.slice(0, 30).forEach(f => L.push('실패  [' + f.code + '] ' + f.game + ' ' + f.where + ': ' + f.msg + ' → ' + f.fix));
  if (r.fails.length > 30) { L.push('… 나머지 ' + (r.fails.length - 30) + '건은 --json으로 보세요'); }
  L.push(r.ok ? '통과' : '실패 ' + r.fails.length + '건');
  return L.join('\n');
}

module.exports = { load, run, freeze, report, checkQueen, checkPush, queenKey, pushKey, queenCount, gradeOf, scoreOf, deadEnds, DOW_SIZE, CYCLE, isoAt, LEDGER, ROOT };

if (require.main === module) {
  const args = process.argv.slice(2);
  try {
    if (args.some(a => !['--json', '--freeze'].includes(a))) { throw new Error('모르는 옵션: ' + args.join(' ')); }
    const data = load();
    if (args.includes('--freeze')) {
      const f = freeze(data);
      if (!f.ok) { f.fails.forEach(x => console.log('거부  [' + x.code + '] ' + x.game + ' ' + x.where + ': ' + x.msg)); process.exit(1); }
      fs.writeFileSync(LEDGER, JSON.stringify(f.ledger, null, 1) + '\n');
      console.log('장부 갱신: ' + ['queens', 'mildang', 'orbit'].map(g => NAME[g] + ' ' + Object.keys(f.ledger[g]).length + '일').join(' · '));
    } else {
      const r = run(data);
      if (args.includes('--json')) { delete r.prints; console.log(JSON.stringify(r, null, 1)); } else { console.log(report(r)); }
      process.exitCode = r.ok ? 0 : 1;
    }
  } catch (e) { console.log('파일 오류  ' + e.message); process.exitCode = 2; }
}
