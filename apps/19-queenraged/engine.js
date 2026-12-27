/* 킹받는 퀸 (Queenraged) — engine.js v1.0.0
   규칙 검사·힌트 단계기. 브라우저와 Node 테스트가 같은 파일을 씁니다(순수 함수, DOM 없음).
   힌트 단계기는 1221-70 스크립트 q.py의 Board.step(R1 → R2 → R3)을 그대로 옮긴 것입니다.
   칸 상태: 'empty' | 'mark'(×) | 'place'(왕관). 칸 좌표는 [행, 열], 0부터. */
(function (root) {
  'use strict';

  function k(r, c) { return r * 64 + c; }
  function same(a, b) { return a[0] === b[0] && a[1] === b[1]; }

  function neighbors(n, r, c) {
    var out = [];
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && r + dr >= 0 && r + dr < n && c + dc >= 0 && c + dc < n) { out.push([r + dr, c + dc]); }
      }
    }
    return out;
  }

  /* 묶음 순서가 hints[]와 같아야 한다: 행 0·열 0·행 1·열 1 … 그다음 구역 글자(처음 나온 순서) */
  function groups(reg) {
    var n = reg.length, g = [], idx = {}, r, c;
    for (r = 0; r < n; r++) {
      var row = [], col = [];
      for (c = 0; c < n; c++) { row.push([r, c]); col.push([c, r]); }
      g.push({ key: 'r' + r, kind: 'r', cells: row });
      g.push({ key: 'c' + r, kind: 'c', cells: col });
    }
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        var ch = reg[r].charAt(c);
        if (idx[ch] === undefined) { idx[ch] = g.length; g.push({ key: 'g' + ch, kind: 'g', cells: [] }); }
        g[idx[ch]].cells.push([r, c]);
      }
    }
    return g;
  }

  function Board(reg) {
    this.reg = reg; this.n = reg.length; this.G = groups(reg);
    this.cand = {}; this.q = {};
    for (var r = 0; r < this.n; r++) { for (var c = 0; c < this.n; c++) { this.cand[k(r, c)] = true; } }
  }
  Board.prototype.copy = function () {
    var b = Object.create(Board.prototype);
    b.reg = this.reg; b.n = this.n; b.G = this.G;
    b.cand = Object.assign({}, this.cand); b.q = Object.assign({}, this.q);
    return b;
  };
  Board.prototype.place = function (cell) {
    var r = cell[0], c = cell[1], n = this.n, reg = this.reg, self = this;
    this.q[k(r, c)] = true;
    for (var x = 0; x < n; x++) {
      for (var y = 0; y < n; y++) {
        if (x === r || y === c || reg[x].charAt(y) === reg[r].charAt(c)) { delete self.cand[k(x, y)]; }
      }
    }
    neighbors(n, r, c).forEach(function (p) { delete self.cand[k(p[0], p[1])]; });
  };
  Board.prototype.has = function (cells) { var q = this.q; return cells.some(function (p) { return q[k(p[0], p[1])]; }); };
  Board.prototype.candIn = function (cells) { var cd = this.cand; return cells.filter(function (p) { return cd[k(p[0], p[1])]; }); };
  /* 왕관도 후보 칸도 없는 첫 묶음(줄·열·구역) — 없으면 null */
  Board.prototype.deadGroup = function () {
    for (var i = 0; i < this.G.length; i++) {
      var cells = this.G[i].cells;
      if (!this.has(cells) && this.candIn(cells).length === 0) { return this.G[i]; }
    }
    return null;
  };
  Board.prototype.dead = function () { return !!this.deadGroup(); };
  /* 이 칸을 막는 왕관들(같은 줄·열·구역 또는 이웃 8칸). 손으로 친 ×는 왕관이 아니라서 빠진다 */
  Board.prototype.blockersOf = function (cells) {
    var reg = this.reg, out = [], seen = {};
    Object.keys(this.q).map(Number).sort(function (a, b) { return a - b; }).forEach(function (q) {
      var qr = Math.floor(q / 64), qc = q % 64;
      var hit = cells.some(function (p) {
        return p[0] === qr || p[1] === qc || reg[p[0]].charAt(p[1]) === reg[qr].charAt(qc) ||
          (Math.abs(p[0] - qr) <= 1 && Math.abs(p[1] - qc) <= 1);
      });
      if (hit && !seen[q]) { seen[q] = true; out.push([qr, qc]); }
    });
    return out;
  };

  /* 다음 논리 한 걸음. 못 찾으면 null.
     { rule:'R1'|'R2'|'R3', act:'place'|'cross', cells:[[r,c]…], group:[[r,c]…](「어디」에 보여 줄 묶음), explain }
     explain(1.13.0, 덧붙이기만 — 예전 필드는 그대로):
       R1 { group, groupKind, groupKey, cell, closed(그 묶음의 닫힌 칸), blockers(닫은 왕관) }
       R2 { srcGroup, srcKind, srcKey, keep(후보가 몰린 칸), targetGroup, targetKind, targetKey, extra(× 칠 칸) }
       R3 { cell(왕관을 두면 안 되는 칸), deadGroup(그때 자리가 없어지는 묶음), deadKind, deadKey } */
  Board.prototype.step = function (maxRule) {
    var G = this.G, i, j, cs;
    for (i = 0; i < G.length; i++) {                         /* R1 한 칸만 남음 */
      if (this.has(G[i].cells)) { continue; }
      cs = this.candIn(G[i].cells);
      if (cs.length === 1) {
        var closed = G[i].cells.filter(function (p) { return !same(p, cs[0]); });
        return { rule: 'R1', act: 'place', cells: [cs[0]], group: G[i].cells, kind: G[i].kind,
          explain: { rule: 'R1', group: G[i].cells, groupKind: G[i].kind, groupKey: G[i].key, cell: cs[0], closed: closed, blockers: this.blockersOf(closed) } };
      }
    }
    if (maxRule < 2) { return null; }
    for (i = 0; i < G.length; i++) {                         /* R2 가둠 */
      if (this.has(G[i].cells)) { continue; }
      cs = this.candIn(G[i].cells);
      if (!cs.length) { continue; }
      for (j = 0; j < G.length; j++) {
        if (j === i) { continue; }
        var inB = {};
        G[j].cells.forEach(function (p) { inB[k(p[0], p[1])] = true; });
        if (cs.every(function (p) { return inB[k(p[0], p[1])]; })) {
          var keep = {};
          cs.forEach(function (p) { keep[k(p[0], p[1])] = true; });
          var extra = this.candIn(G[j].cells).filter(function (p) { return !keep[k(p[0], p[1])]; });
          if (extra.length) {
            return { rule: 'R2', act: 'cross', cells: extra, group: G[i].cells, kind: G[i].kind, into: G[j].kind,
              explain: { rule: 'R2', srcGroup: G[i].cells, srcKind: G[i].kind, srcKey: G[i].key, keep: cs, targetGroup: G[j].cells, targetKind: G[j].kind, targetKey: G[j].key, extra: extra } };
          }
        }
      }
    }
    if (maxRule < 3) { return null; }
    var cand = Object.keys(this.cand).map(Number).sort(function (a, b) { return a - b; });   /* (행, 열) 순 */
    for (i = 0; i < cand.length; i++) {                      /* R3 미리 보기 */
      var cell = [Math.floor(cand[i] / 64), cand[i] % 64], t = this.copy();
      t.place(cell);
      var dg = t.deadGroup();
      if (dg) {
        return { rule: 'R3', act: 'cross', cells: [cell], group: [cell], kind: 'x',
          explain: { rule: 'R3', cell: cell, deadGroup: dg.cells, deadKind: dg.kind, deadKey: dg.key } };
      }
    }
    return null;
  };
  Board.prototype.apply = function (s) {
    var self = this;
    if (s.act === 'place') { this.place(s.cells[0]); }
    else { s.cells.forEach(function (p) { delete self.cand[k(p[0], p[1])]; }); }
  };

  function nextStep(b) {
    for (var m = 1; m <= 3; m++) { var s = b.step(m); if (s) { return s; } }
    return null;
  }

  /* 빈 판에서 끝까지 돌린 힌트 목록 — 저장된 hints[]와 같아야 한다(테스트) */
  function hintsFromEmpty(reg) {
    var b = new Board(reg), out = [], s;
    while (Object.keys(b.q).length < b.n && (s = nextStep(b))) {
      out.push([s.rule, s.act, s.cells.map(function (p) { return [p[0], p[1]]; })]);
      b.apply(s);
    }
    return out;
  }

  /* 지금 판(상태 2차원 배열)에서 후보 칸을 다시 세워 Board를 만든다 */
  function boardFrom(reg, state) {
    var b = new Board(reg), n = b.n, r, c;
    for (r = 0; r < n; r++) { for (c = 0; c < n; c++) { if (state[r][c] === 'mark') { delete b.cand[k(r, c)]; } } }
    for (r = 0; r < n; r++) { for (c = 0; c < n; c++) { if (state[r][c] === 'place') { b.place([r, c]); } } }
    return b;
  }

  /* 왕관끼리 부딪히는 칸들(줄·열·구역·이웃 8칸). 부딪히는 왕관 모두를 돌려줌 */
  function conflicts(reg, state) {
    var n = reg.length, crowns = [], out = [], r, c, i, j;
    for (r = 0; r < n; r++) { for (c = 0; c < n; c++) { if (state[r][c] === 'place') { crowns.push([r, c]); } } }
    for (i = 0; i < crowns.length; i++) {
      for (j = 0; j < crowns.length; j++) {
        if (i === j) { continue; }
        var a = crowns[i], b = crowns[j];
        if (a[0] === b[0] || a[1] === b[1] || reg[a[0]].charAt(a[1]) === reg[b[0]].charAt(b[1]) ||
            (Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1)) { out.push(a); break; }
      }
    }
    return out;
  }

  /* 한 번 놓은 왕관 하나가 이미 놓인 다른 왕관과 부딪히는가(실수 +1 판정) */
  function clashes(reg, state, r, c) {
    var n = reg.length, x, y;
    for (x = 0; x < n; x++) {
      for (y = 0; y < n; y++) {
        if ((x === r && y === c) || state[x][y] !== 'place') { continue; }
        if (x === r || y === c || reg[x].charAt(y) === reg[r].charAt(c) || (Math.abs(x - r) <= 1 && Math.abs(y - c) <= 1)) { return true; }
      }
    }
    return false;
  }

  function crownCount(state) {
    var n = 0;
    state.forEach(function (row) { row.forEach(function (s) { if (s === 'place') { n += 1; } }); });
    return n;
  }
  function solved(reg, state) { return crownCount(state) === reg.length && conflicts(reg, state).length === 0; }

  /* 힌트 한 걸음. 틀린 왕관·해 칸 위 ×가 있으면 그 칸을 먼저 가리킨다(1221-53 §5).
     → { type:'fix', cells:[[r,c]] , why:'wrongCrown'|'wrongMark' } | { type:'step', step } | null */
  function hint(reg, state, solution) {
    var n = reg.length, r, c;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        if (state[r][c] === 'place' && solution[r] !== c) { return { type: 'fix', why: 'wrongCrown', cells: [[r, c]] }; }
        if (state[r][c] === 'mark' && solution[r] === c) { return { type: 'fix', why: 'wrongMark', cells: [[r, c]] }; }
      }
    }
    var b = boardFrom(reg, state), s = nextStep(b);
    return s ? { type: 'step', step: s } : null;
  }

  var Engine = {
    VERSION: '1.1.0', groups: groups, Board: Board, nextStep: nextStep, hintsFromEmpty: hintsFromEmpty,
    boardFrom: boardFrom, conflicts: conflicts, clashes: clashes, solved: solved, crownCount: crownCount, hint: hint
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Engine; }
  root.QueenEngine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
