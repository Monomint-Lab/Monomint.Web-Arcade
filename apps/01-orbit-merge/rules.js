/* 별수없다 — score, combo and danger rules (v1.13.0).
   Pure functions with no DOM, so game.js and the node tests read the same
   numbers. The formulas are the ones game.js used before; only impact() and
   dangerStage() are new, and both drive effects only. */
(function (root) {
  'use strict';

  function base(lvl) { return 10 * Math.pow(1.55, lvl - 1); }

  /* Combo multiplier: the chain link, capped at 5, doubled in FEVER. */
  function comboMult(chain, fever) { return Math.min(chain, 5) * (fever ? 2 : 1); }

  function mergePoints(lvl, chain, fever) { return Math.round(base(lvl)) * comboMult(chain, fever); }

  function burstPoints(chain, fever) { return 600 * comboMult(chain, fever); }

  /* neighbours: 2 = DOUBLE (x1.5), 3 or more = TRIPLE (x2). */
  function multiPoints(lvl, neighbours, fever) {
    var kind = neighbours >= 3 ? 'triple' : 'double';
    var factor = kind === 'triple' ? 2 : 1.5;
    return { kind: kind, pts: Math.round(base(lvl) * (fever ? 2 : 1) * factor) };
  }

  /* One column: 0 = room to breathe, 1 = one drop from full, 2 = full. */
  function columnDanger(height, rows, dangerRows) {
    if (height >= rows) { return 2; }
    if (height >= dangerRows) { return 1; }
    return 0;
  }

  /* Whole board: 0 = calm, 1 = warning, 2 = match point (one column already
     full and either another is one short or the floor rises next drop). */
  function dangerStage(dangerCols, fullCols, riseIn) {
    if (fullCols >= 1 && (dangerCols >= 1 || riseIn <= 1)) { return 2; }
    return (dangerCols >= 1 || fullCols >= 1) ? 1 : 0;
  }

  /* How hard a moment hits. kind: 'chain' | 'multi' | 'burst'. */
  function impact(kind, n) {
    if (kind === 'burst') { return { stopMs: 80, shake: 14, stars: 26 }; }
    if (kind === 'multi') {
      return n >= 3 ? { stopMs: 65, shake: 11, stars: 18 } : { stopMs: 45, shake: 8, stars: 12 };
    }
    if (n < 2) { return null; }
    var step = Math.min(n, 5);
    return { stopMs: 22 + step * 11, shake: 3 + step * 1.6, stars: 4 + step * 3 };
  }

  /* Daily streak (1223-33). Keys are local 'YYYY-MM-DD'. The day before is taken
     from the run's own date, not from the clock, so a daily started before
     midnight and finished after it still continues yesterday's streak. */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function dayBefore(key) {
    var p = String(key).split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2] - 1);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  /* The streak after clearing the daily of runDate; prev is { last, count } or null. */
  function streakAfter(prev, runDate) {
    var last = prev && prev.last, count = (prev && prev.count) || 0;
    if (last === runDate) { return { last: runDate, count: Math.max(1, count) }; }
    if (last && last === dayBefore(runDate)) { return { last: runDate, count: count + 1 }; }
    return { last: runDate, count: 1 };
  }

  var api = {
    dayBefore: dayBefore,
    streakAfter: streakAfter,
    comboMult: comboMult,
    mergePoints: mergePoints,
    burstPoints: burstPoints,
    multiPoints: multiPoints,
    columnDanger: columnDanger,
    dangerStage: dangerStage,
    impact: impact
  };
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.OrbitRules = api; }
})(this);
