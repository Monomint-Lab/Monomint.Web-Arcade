#!/usr/bin/env node
/* 킹받는 퀸·밀당 데일리 후보 만들기 (1222-46). 검사는 content_check.js와 같은 함수를 쓴다.

     node tools/content_candidates.js queens  --count 14 --seed 1 --out /tmp/queens-new.json
     node tools/content_candidates.js mildang --count 14 --seed 1 --out /tmp/mildang-new.json

   - 지금 날짜표의 다음 날부터 요일별 크기·난이도 순서에 맞춰 후보를 고른다.
   - 같은 옵션이면 언제나 같은 결과가 나온다.
   - 공개 데이터(apps/)에는 절대 쓰지 않는다. 사람이 풀어 보고 고른 뒤 PR로 넣는다. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const C = require('./content_check.js');
const Queen = require(path.join(C.ROOT, 'apps/19-queenraged/engine.js'));
const Push = require(path.join(C.ROOT, 'apps/20-pushover/engine.js'));
const DAY = 86400000;
const LIMIT = 400000;                          /* 하루치에 이만큼 시도해도 없으면 멈춤 */

/* 요일별 퀸 난이도 (1222-27): [일..토] = 등급, 점수 범위 */
const QUEEN_BAND = [['mid', 10, 16], ['easy', 5, 5], ['easy', 6, 6], ['mid', 9, 11], ['mid', 8, 12], ['mid', 12, 17], ['hard3', 16, 34]];

function rngOf(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = n => Math.floor(next() * n);
  return { next, int, pick: l => l[int(l.length)], shuffle: l => { for (let i = l.length - 1; i > 0; i--) { const j = int(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; } };
}

function queenTry(n, R) {
  const sol = [...Array(n).keys()];
  do { R.shuffle(sol); } while (sol.some((c, i) => i && Math.abs(c - sol[i - 1]) <= 1));
  const g = sol.map((c, r) => { const row = Array(n).fill(''); row[c] = 'ABCDEFGH'[r]; return row; });
  let left = n * n - n;
  while (left) {
    const r = R.int(n), c = R.int(n);
    if (g[r][c]) { continue; }
    const near = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => g[a] && g[a][b]);
    if (near.length) { const [a, b] = R.pick(near); g[r][c] = g[a][b]; left--; }
  }
  const name = {}; let k = 0;                  /* 구역 글자는 왼쪽 위부터 A, B, … */
  const regions = g.map(row => row.map(x => { if (!name[x]) { name[x] = 'ABCDEFGH'[k++]; } return name[x]; }).join(''));
  if (C.queenCount(regions, 2) !== 1) { return null; }
  const hints = Queen.hintsFromEmpty(regions);
  return hints ? { v: 1, size: n, regions, solution: sol, grade: C.gradeOf(hints), steps: hints.length, hints } : null;
}

function pushTry(turns, R) {
  const cells = R.shuffle([...Array(25).keys()]), b = Array.from({ length: 5 }, () => Array(5).fill('.'));
  const take = () => { const x = cells.pop(); return [Math.floor(x / 5), x % 5]; };
  for (let i = 1 + R.int(3); i; i--) { const [r, c] = take(); b[r][c] = 'O'; }
  for (let i = R.int(3); i; i--) { const [r, c] = take(); b[r][c] = 'X'; }
  const units = [];
  for (let i = 1, n = 1 + R.int(2); i <= n; i++) { const [r, c] = take(); units.push({ id: 'a' + i, r, c }); }
  for (let i = 1, n = (turns === 3 ? 2 : 1) + R.int(2); i <= n; i++) {
    const [r, c] = take(); units.push({ id: 'e' + i, r, c, hp: i === 1 && R.next() < 0.3 ? 2 : 1, atk: { type: R.pick(['melee', 'line']), dir: R.pick(Push.DIRS) } });
  }
  const p = { v: 1, size: 5, board: b.map(r => r.join('')), units, goal: 'clear', turns };
  const s = Push.create(p);
  if (units.some(u => u.atk && !Push.telegraph(s, u.id).cells.length)) { return null; }
  const line = Push.solve(s);
  if (!line || line.length !== turns) { return null; }
  /* 이기는 첫 수가 하나뿐이고, 바로 지지 않는 다른 첫 수가 2개 이상이어야 생각할 거리가 있다 */
  let win = 0, safe = 0;
  Push.actions(s).forEach(a => { const o = Push.turn(s, a); if (o.result !== 'lose') { safe++; } if (o.result === 'win' || (!o.result && Push.solve(o.state))) { win++; } });
  if (win !== 1 || (turns > 1 && safe < 3)) { return null; }
  return Object.assign(p, { par: turns, solution: line, hintPath: line, difficulty: C.CYCLE[turns - 1] });
}

function make(game, count, seed, data) {
  const pack = data[game], R = rngOf(seed), seen = new Set(), key = game === 'queens' ? C.queenKey : C.pushKey, check = game === 'queens' ? C.checkQueen : C.checkPush;
  pack.puzzles.forEach(p => seen.add(key(p)));
  const nums = {};                             /* 크기별 마지막 번호 */
  pack.puzzles.forEach(p => { const [a, b] = p.id.slice(1).split('-'); nums[a] = Math.max(nums[a] || 0, Number(b)); });
  const last = Date.parse(pack.daily[pack.daily.length - 1].date + 'T00:00:00Z'), out = { game, seed, puzzles: [], daily: [] };
  for (let i = 1; i <= count; i++) {
    const at = last + i * DAY, dow = new Date(at).getUTCDay(); let p = null;
    for (let k = 0; k < LIMIT && !p; k++) {
      let x;
      if (game === 'queens') {
        x = queenTry(C.DOW_SIZE[dow], R);
        const [grade, lo, hi] = QUEEN_BAND[dow];
        if (!x || x.grade !== grade || C.scoreOf(x.hints) < lo || C.scoreOf(x.hints) > hi) { continue; }
      } else { x = pushTry((pack.daily.length + i - 1) % 3 + 1, R); if (!x) { continue; } }
      if (seen.has(key(x)) || check(x).length) { continue; }
      p = x;
    }
    if (!p) { throw new Error(C.isoAt(at) + '에 맞는 후보를 찾지 못함. --seed를 바꿔 보세요'); }
    seen.add(key(p)); nums[p.size] = (nums[p.size] || 0) + 1;
    const id = (game === 'queens' ? 'q' : 'p') + p.size + '-' + String(nums[p.size]).padStart(4, '0');
    out.puzzles.push(Object.assign({ id }, p)); out.daily.push({ date: C.isoAt(at), id });
  }
  return out;
}

/* 공개 데이터 폴더에는 쓰지 못하게 막는다 (심볼릭 링크로 돌아가는 길도) */
function safeOut(file) {
  const dir = fs.realpathSync(path.dirname(path.resolve(file))), apps = fs.realpathSync(path.join(C.ROOT, 'apps'));
  if (dir === apps || dir.startsWith(apps + path.sep)) { throw new Error('apps/ 안에는 쓰지 않습니다. --out을 다른 폴더로 정하세요'); }
  const full = path.join(dir, path.basename(file));
  if (fs.existsSync(full)) { throw new Error('이미 있는 파일은 덮어쓰지 않습니다: ' + file); }
  return full;
}

module.exports = { make, safeOut };

if (require.main === module) {
  try {
    const [game, ...rest] = process.argv.slice(2), o = { count: 14, seed: 1 };
    for (let i = 0; i < rest.length; i += 2) {
      const k = rest[i].replace(/^--/, '');
      if (!['count', 'seed', 'out'].includes(k) || rest[i + 1] === undefined) { throw new Error('모르는 옵션: ' + rest[i]); }
      o[k] = k === 'out' ? rest[i + 1] : Number(rest[i + 1]);
    }
    if (!['queens', 'mildang'].includes(game) || !o.out || !(o.count >= 1 && o.count <= 200) || !Number.isInteger(o.count) || !Number.isInteger(o.seed)) {
      throw new Error('사용법: node tools/content_candidates.js queens|mildang --count 14 --seed 1 --out 파일.json');
    }
    const file = safeOut(o.out), r = make(game, o.count, o.seed, C.load());
    fs.writeFileSync(file, JSON.stringify(r, null, 1) + '\n', { flag: 'wx' });
    r.daily.forEach((d, i) => { const p = r.puzzles[i]; console.log(d.date + '  ' + d.id + '  ' + (p.regions ? p.size + '×' + p.size + ' ' + p.grade + ' 점수 ' + C.scoreOf(p.hints) : p.difficulty + ' ' + p.turns + '턴')); });
    console.log('후보 ' + r.puzzles.length + '판 → ' + file + ' (공개 데이터는 그대로)');
  } catch (e) { console.log('실패  ' + e.message); process.exitCode = 1; }
}
