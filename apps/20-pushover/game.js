/* MonoMint · NO.20 밀당 (Pushover) — game.js v1.19.0
   화면·입력·턴 진행·온보딩·결과 (1221-72 §2 · 1221-63).
   v1.17.0: 완벽 클리어 축포·금빛 칭호 뱃지 · 실패 「한 턴만 다르게!」 원탭 재도전 · 하트·선택·스킬 소리 보강.
   v1.18.0: 결과 복사(execCommand 폴백 + 「복사 완료!」 라벨 1.7초 전환) · 누적 클리어·최고 연승 배지(validStats) · 터치·포커스 링 마감.
   v1.19.0: 두 사람 눈치 듀엣 BGM(audio.js) · 위험 긴장 레이어(setTension) · 방향 스팅.
   규칙은 engine.js, 판은 assets/mm-grid.js, 기록·공유는 assets/mm-kit.js,
   광고 보상 훅은 assets/mm-adgate.js(공급자가 없으면 버튼을 숨김)가 맡습니다. */
(function () {
  'use strict';

  var APP = '20-pushover', VER = '1.19.0';
  var PACK_V = 'mildang-pack-1.0.0', BASE_V = 'pushover-base-1.0.0', TUTORIAL = 'p5-0001';
  /* 연습 2판(밀기): 눈치 없는 친구를 도도 철벽에 박는다. 데일리·기본 판 팩과 따로 */
  var PUSH_LESSON = {
    id: 'tut-push', size: 5, board: ['.....', '.....', '...X.', '.....', '.....'],
    goal: 'clear', turns: 1, par: 1,
    units: [{ id: 'a1', r: 2, c: 1 }, { id: 'f1', r: 2, c: 2, hp: 1, atk: { type: 'melee', dir: 'W' } }],
    hintPath: [{ u: 'a1', a: 'push', t: 'f1', d: 'E' }]
  };
  var BASE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/20-pushover/';
  var DAY_MS = 86400000, FREE_UNDO = 1, AD_UNDO = 2, STEP_MS = 330, COPY_MS = 1700;
  var ARROW = { N: '↑', E: '→', S: '↓', W: '←' };
  var TURN_DEG = { N: 0, E: 90, S: 180, W: 270 };
  var DV = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
  var FLIP = { N: 'S', S: 'N', E: 'W', W: 'E' };
  var Chars = window.PushChars;
  var E = window.PushoverEngine, Kit = window.MMKit, Gate = window.MMAdGate, Grid = window.MMGrid;
  var I18N = window.MonoMintI18n || null;

  function $(id) { return document.getElementById(id); }
  function t(key, vars) {
    var d = window.MM_I18N && window.MM_I18N.ko;
    var s = I18N ? I18N.t(key, vars) : (d && d[key] != null ? d[key] : key);
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; });
  }
  function lang() { return I18N ? I18N.lang : 'ko'; }
  function track(name, params) {
    params = params || {};
    if (params.app && !params.app_id) { params.app_id = params.app; }  /* 1222-45: 3종 같은 이름 app_id */
    if (name === 'game_start' && VIA_DARE) { params.via = 'dare'; }  /* 도전 링크로 들어온 판 */
    try { if (typeof window.gtag === 'function') { window.gtag('event', name, params); } } catch (e) { /* 무시 */ }
  }
  var VIA_DARE = /[?&]t=\d/.test(window.location.search);
  /* 1222-45: 스크립트 오류 측정 — 앱 이름과 문구 앞 80자만(주소는 지움), 같은 오류는 한 번 */
  var seenErr = {};
  window.addEventListener('error', function (e) {
    var m = String((e && e.message) || 'error').replace(/https?:\S+/g, '').slice(0, 80);
    if (seenErr[m]) { return; }
    seenErr[m] = 1;
    track('app_error', { app_id: APP, message: m });
  });

  /* v1.10.0 연출·도감·공유(fx.js·album.js·share.js)는 이 알림만 듣는다 */
  function emit(name, detail) { document.dispatchEvent(new CustomEvent('pushover:' + name, { detail: detail || {} })); }
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  var P = window.MMPortal || { onPortal: false, pageUrl: null, gameplayStart: function () {}, gameplayStop: function () {}, hideOffsite: function () {} };
  P.hideOffsite();
  var log = Kit.log(APP, { lowerIsBetter: true, tz: 'KST' });

  /* 안내를 봤는지·기본 판 몇 번째인지. 기록 키와 따로 두고, 못 써도 화면은 계속 */
  var PKEY = 'mm.kit.' + APP + '.p', prog = { tut: 0, base: 0, clash: 0, wall: 0, surv: 0, rules: 0, won: null };
  try {
    var saved = JSON.parse(window.localStorage.getItem(PKEY)) || {};
    ['tut', 'base', 'clash', 'wall', 'surv'].forEach(function (k) { if (saved[k] > 0) { prog[k] = Math.floor(saved[k]); } });
    if (saved.rules > 0) { prog.rules = 1; }
    prog.won = saved.won || null;
  } catch (e) { /* 무시 */ }
  function saveProg() { try { window.localStorage.setItem(PKEY, JSON.stringify(prog)); } catch (e) { /* 무시 */ } }

  /* v1.18.0: 누적 클리어·연속 클리어(연승) 기록. 깨진 저장 데이터여도 절대 오류 없이 0부터 다시 센다 */
  var STKEY = 'mm.kit.' + APP + '.stats';
  function validStats(raw) {
    var out = { clears: 0, streak: 0, best: 0 };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { return out; }
    var num = function (v) {
      if (typeof v !== 'number' || !isFinite(v) || v <= 0) { return 0; }
      return Math.min(999999, Math.floor(v));
    };
    out.clears = num(raw.clears);
    out.streak = num(raw.streak);
    out.best = num(raw.best);
    if (out.streak > out.clears) { out.streak = out.clears; }
    if (out.best < out.streak) { out.best = out.streak; }
    if (out.best > out.clears) { out.best = out.clears; }
    return out;
  }
  function loadStats() {
    try {
      var raw = window.localStorage.getItem(STKEY);
      return validStats(raw ? JSON.parse(raw) : null);
    } catch (e) { return validStats(null); }
  }
  function saveStats() { try { window.localStorage.setItem(STKEY, JSON.stringify(stats)); } catch (e) { /* 무시 */ } }
  var stats = loadStats();
  function recordClear() { stats.clears += 1; stats.streak += 1; if (stats.streak > stats.best) { stats.best = stats.streak; } saveStats(); }
  function recordLoss() { if (stats.streak) { stats.streak = 0; saveStats(); } }

  /* 새로고침해도 풀던 판이 이어지게 한 칸만 저장한다(처음 안내 제외). 이기면 지운다 */
  var RKEY = 'mm.kit.' + APP + '.run';
  /* v1.16.0: 예전 버전이나 어중간에 저장된 판(필드가 빠졌거나 깨진 판)이 그대로 복원돼 화면이 멈추던 문제 —
     엔진 상태 모양(order·units·board·guard·mode·allies…)을 전부 확인하고 조금이라도 이상하면 버린다 */
  function validRun(r, puzzle, mode, date) {
    if (!r || r.id !== puzzle.id || r.mode !== mode || r.date !== date) { return false; }
    var ok = function (st) {
      if (!st || typeof st !== 'object') { return false; }
      if (st.id !== puzzle.id || st.turns !== puzzle.turns || st.size !== puzzle.size) { return false; }
      if (st.turn !== Math.floor(st.turn) || st.turn < 0 || st.turn > st.turns) { return false; }
      if (st.mode !== (puzzle.size === 6 ? 'base' : 'daily') || st.goal !== puzzle.goal) { return false; }
      if (!Array.isArray(st.board) || st.board.length !== puzzle.size) { return false; }
      if (!st.units || typeof st.units !== 'object' || !Array.isArray(st.order) || !st.guard || typeof st.guard !== 'object') { return false; }
      var known = {}, want = {}, allies = 0, i;
      for (i = 0; i < puzzle.units.length; i++) { known[puzzle.units[i].id] = 1; if (puzzle.units[i].id.charAt(0) === 'a') { allies++; } }
      for (i = 0; i < st.order.length; i++) {
        var id = st.order[i], u = st.units[id];
        if (typeof id !== 'string' || !known[id] || want[id]) { return false; }
        want[id] = 1;
        if (u == null) { continue; }   /* 쓰러진 말은 units 에서 빠지고 order 에만 남는다 */
        if (typeof u !== 'object') { return false; }
        if (typeof u.r !== 'number' || typeof u.c !== 'number' || u.r !== Math.floor(u.r) || u.c !== Math.floor(u.c)) { return false; }
        if (u.r < 0 || u.c < 0 || u.r >= st.size || u.c >= st.size) { return false; }
        if (typeof u.hp !== 'number' || u.hp < 1 || u.hp !== Math.floor(u.hp)) { return false; }
        if (u.atk) {
          if (!u.atk.type || (u.atk.type !== 'melee' && u.atk.type !== 'line')) { return false; }
          if ('NESW'.indexOf(u.atk.dir) < 0 || u.atk.dir.length !== 1) { return false; }
        }
      }
      var keys = Object.keys(st.units);
      for (i = 0; i < keys.length; i++) { if (!want[keys[i]]) { return false; } }
      for (var g in st.guard) { if (Object.prototype.hasOwnProperty.call(st.guard, g) && (!want[g] || !st.guard[g])) { return false; } }
      return st.allies === allies;
    };
    return ok(r.st) && Array.isArray(r.saves) && r.saves.every(function (s) { return s && ok(s.st); });
  }
  function runDate(mode) { return mode === 'daily' ? Kit.dayKeyKST(S.now) : mode === 'past' ? S.pastDate : ''; }
  function saveRun(now) {
    if (S.tut || S.mode === 'tutorial' || !S.puzzle) { return; }
    var st = now ? now.st : S.st;
    try {
      window.localStorage.setItem(RKEY, JSON.stringify({ id: S.puzzle.id, mode: S.mode, date: runDate(S.mode), st: st,
        saves: S.saves, skill: now ? now.skill : S.skill, hurt: now ? now.hurt : S.hurt, undos: S.undos, hints: S.hints,
        elapsed: S.elapsed + (S.since ? Date.now() - S.since : 0), over: now ? now.over : S.over, cause: now ? now.cause : S.cause }));
    } catch (e) { /* 저장 못 해도 판은 계속 */ }
  }
  function clearRun() { try { window.localStorage.removeItem(RKEY); } catch (e) { /* 무시 */ } }
  function loadRun(puzzle, mode) {
    try {
      var r = JSON.parse(window.localStorage.getItem(RKEY));
      return validRun(r, puzzle, mode, runDate(mode)) ? r : null;
    } catch (e) { return null; }
  }

  var S = {
    pack: null, bases: null, puzzle: null, mode: null, grid: null, maxHp: {},
    st: null, saves: [], skill: null, pool: null,
    ally: null, target: null, act: null, busy: false, over: null, run: 0,
    undos: 0, hints: 0, hurt: false, cause: '', tut: 0, lesson: 0, note: '',
    elapsed: 0, since: 0, now: Date.now(), countdown: 0,
    pastDate: null, pastWon: null, baseIdx: null, loading: false,
    fresh: false, perfect: false
  };

  /* ---------- 날짜·시간 ---------- */

  function dayLabel(key) {
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(key || '');
    if (!m) { return ''; }
    if (lang() === 'en') {
      return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[1] - 1] + ' ' + (+m[2]);
    }
    return (+m[1]) + '월 ' + (+m[2]) + '일';
  }
  function two(n) { return ('0' + n).slice(-2); }
  function fmtTime(sec) { return Math.floor(sec / 60) + ':' + two(Math.floor(sec % 60)); }
  function fmtLeft(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 3600) + ':' + two(Math.floor((s % 3600) / 60)) + ':' + two(s % 60);
  }
  function clockOn() { if (!S.since && !S.over && S.st) { S.since = Date.now(); } }
  function clockOff() { if (S.since) { S.elapsed += Date.now() - S.since; S.since = 0; } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clockOff(); } else if (S.elapsed && !document.querySelector('dialog[open]')) { clockOn(); }
  });

  /* ---------- 판 그리기 ---------- */

  function el(cls, html) {
    var s = document.createElement('span');
    s.className = 'po-l ' + cls;
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = html || '';
    return s;
  }
  function pips(hp, max) {
    var h = '';
    for (var i = 0; i < max; i++) { h += '<i' + (i < hp ? ' class="on"' : '') + '></i>'; }
    return '<span class="po-pips">' + h + '</span>';
  }
  /* 우리 편 = 썸녀(a1)·썸남(a2), 훼방꾼 = 눈치 없는 친구. 친구의 배지가 끼어드는 방향과 거리(긴 화살표 = 한 줄) */
  function whoIs(id) { return E.isAlly(id) ? (id === 'a2' ? 'him' : 'her') : 'bug'; }
  function unitEl(st, id, cls) {
    var u = st.units[id];
    var mood = /is-(gone|slam)/.test(cls || '') ? 'dizzy' : id === S.ally ? 'heart' : id === S.target ? 'scared' : '';
    var svg = Chars.svg(whoIs(id), id === S.ally, mood);
    if (!E.isAlly(id)) {
      svg += '<svg class="po-aim po-aim--' + u.atk.dir + '" viewBox="0 0 24 24"><g transform="rotate(' + TURN_DEG[u.atk.dir] + ' 12 12)">' +
        (u.atk.type === 'line' ? '<path d="M12 3l7 8h-4.5v10h-5V11H5z"/>' : '<path d="M12 5l8 11H4z"/>') + '</g></svg>';
    } else if (st.guard[id]) {
      svg += '<svg class="po-shield" viewBox="0 0 24 24"><path d="M12 1l9 3.4v7.4c0 5.6-3.8 9.400-9 11.200-5.2-1.800-9-5.600-9-11.200V4.400z"/></svg>';
    }
    var showHp = !E.isAlly(id) || st.mode === 'base';
    var s = el('po-unit ' + (E.isAlly(id) ? 'is-ally' : 'is-foe') + (cls ? ' ' + cls : ''), svg + (E.isAlly(id) ? '<span class="po-mine">♥ ' + t('unit.mine') + '</span>' : '') + (showHp ? pips(u.hp, S.maxHp[id]) : ''));
    s.setAttribute('data-id', id);
    if (u.atk) { s.setAttribute('data-atk', u.atk.dir); }
    s.style.setProperty('--bob', ((id.charCodeAt(0) * 7 + id.length * 13) % 10) / 5 + 's');
    s.style.setProperty('--blink', ((id.charCodeAt(0) * 5 + id.length * 11) % 40) / 10 + 's');
    s.style.setProperty('--tilt', (((id.charCodeAt(0) * 3) % 5) - 2) * 0.6 + 'deg');
    return s;
  }

  function cellAt(p) { return S.grid.cellEl(p[0], p[1]); }

  /* 밀어서 철벽에 박았으면 그 방향, 아니면 '' */
  function wallDir(st, act, m) {
    if (!act || (act.a !== 'push' && act.a !== 'shove') || m.id !== act.t || !m.hurt) { return ''; }
    var r = m.to[0] + DV[act.d][0], c = m.to[1] + DV[act.d][1];
    return r >= 0 && c >= 0 && r < st.size && c < st.size && st.board[r].charAt(c) === 'X' ? act.d : '';
  }

  function draw(st, opt) {
    opt = opt || {};
    var g = S.grid, before = {}, danger = {}, moves = opt.moves || [];
    Array.prototype.forEach.call($('board').querySelectorAll('.po-unit[data-id]:not(.is-from)'), function (n) {
      before[n.getAttribute('data-id')] = n.getBoundingClientRect();
    });
    Array.prototype.forEach.call($('board').querySelectorAll('.po-l'), function (n) { n.remove(); });
    g.clearOverlay();
    Array.prototype.forEach.call($('board').querySelectorAll('.po-clang'), function (n) { n.classList.remove('po-clang'); });
    if (!opt.keepHint) { g.clearFlags(); }

    /* 적이 다음에 칠 칸: 빗금 + 들어오는 쪽 화살표, 맞을 말에는 느낌표 */
    if (!opt.noAim) {
      E.ids(st, false).forEach(function (id) {
        var tg = E.telegraph(st, id), dir = st.units[id].atk.dir;
        g.overlay(tg.cells, 'hatch');
        g.overlay(tg.cells, 'arrow:' + dir);
        tg.cells.forEach(function (p) {
          danger[p] = true;
          Array.prototype.forEach.call(cellAt(p).querySelectorAll('.mmg-ov-arrow:not([data-dir])'), function (n) { n.setAttribute('data-dir', dir); });
        });
        /* v1.5.0 철벽이 막은 공격: 공격이 들어오는 쪽 벽 가장자리에 흰 방패 불꽃 */
        var last = tg.cells.length ? tg.cells[tg.cells.length - 1] : [st.units[id].r, st.units[id].c];
        var nr = last[0] + DV[dir][0], nc = last[1] + DV[dir][1];
        if (!tg.hit && nr >= 0 && nc >= 0 && nr < st.size && nc < st.size && st.board[nr].charAt(nc) === 'X') {
          cellAt([nr, nc]).appendChild(el('po-block po-block--' + FLIP[dir], ''));
        }
        if (tg.hit) {
          var h = st.units[tg.hit];
          if (!cellAt([h.r, h.c]).querySelector('.po-bang')) { cellAt([h.r, h.c]).appendChild(el('po-bang', '!')); }
        }
      });
    }

    var changed = {};
    moves.forEach(function (m) { changed[m.id] = m; });
    st.order.forEach(function (id) {
      var u = st.units[id];
      if (!u) { return; }
      var ghost = opt.preview && changed[id] && (changed[id].to + '' !== changed[id].from + '');
      cellAt([u.r, u.c]).appendChild(unitEl(st, id, ghost ? 'is-ghost' : ''));
    });

    /* 점선 미리보기: 있던 자리(흐림) → 갈 자리(점선), 구덩이·피해 표시 */
    moves.forEach(function (m) {
      if (opt.preview) {
        if (m.to + '' !== m.from + '') {
          if (!E.unitAt(st, m.from[0], m.from[1])) { cellAt(m.from).appendChild(unitEl(S.st, m.id, 'is-from')); }
          g.overlay([m.to], 'dash');
          var dir = m.to[0] < m.from[0] ? 'N' : m.to[0] > m.from[0] ? 'S' : m.to[1] > m.from[1] ? 'E' : 'W';
          cellAt(m.from).appendChild(el('po-go go-' + dir, ARROW[dir]));
        }
        if (m.fell) { g.overlay([m.to], 'fall'); cellAt(m.to).appendChild(unitEl(S.st, m.id, 'is-ghost')); cellAt(m.to).appendChild(el('po-tag', t('tag.fall'))); }
        if (m.hurt) { cellAt(m.to).appendChild(el('po-tag' + (m.dead ? '' : ' po-tag--bump'), m.dead ? t('tag.out') : t('tag.bump'))); g.overlay([m.to], 'dash'); }
      } else {
        var wd = wallDir(S.st, opt.act, m);
        if (wd) {
          var wall = cellAt([m.to[0] + DV[wd][0], m.to[1] + DV[wd][1]]);
          wall.classList.add('po-clang');
          wall.appendChild(el('po-huff', t('tag.huff')));
          cellAt(m.to).appendChild(el('po-shards po-shards--' + wd, '<i></i><i></i><i></i><i></i><i></i>'));
        }
        if (m.dead && !calm()) {
          var gone = unitEl(S.st, m.id, wd ? 'is-slam' : 'is-gone');
          gone.removeAttribute('data-id');
          cellAt(m.to).appendChild(gone);
          if (gone.animate) {
            var fr = cellAt(m.from).getBoundingClientRect(), tr = cellAt(m.to).getBoundingClientRect();
            var gx = fr.left - tr.left, gy = fr.top - tr.top;
            gone.animate(m.fell ? [
              { transform: 'translate(' + gx + 'px,' + gy + 'px)', opacity: 1, offset: 0 },
              { transform: 'translate(' + gx * 0.4 + 'px,' + (gy * 0.4 - 18) + 'px) rotate(14deg)', opacity: 1, offset: 0.55 },
              { transform: 'translate(0,4px) rotate(24deg) scale(.92)', opacity: 1, offset: 0.8 },
              { transform: 'translate(0,16px) rotate(10deg) scale(.55)', opacity: 0, offset: 1 }
            ] : [
              { transform: 'translate(' + gx + 'px,' + gy + 'px)', opacity: 1, offset: 0 },
              { transform: 'translate(0,-8px) scale(1.05)', opacity: 1, offset: 0.6 },
              { transform: 'scale(.2)', opacity: 0, offset: 1 }
            ], { duration: m.fell ? 520 : 380, easing: 'ease-out' });
          }
        }
        /* v1.5.0 부딪힘은 「쿵! −1」, 어장은 물방울 + 「풍덩」. 모션 줄이기에서도 글자는 보이고 움직임만 뺀다 */
        if (m.fell) { cellAt(m.to).appendChild(el('po-splash', '<i></i><i></i><i></i><i></i><i></i><i></i>')); cellAt(m.to).appendChild(el('po-tag po-tag--pop', t('tag.fall'))); }
        else if (m.hurt && !m.dead) {
          cellAt(m.to).appendChild(el('po-tag po-tag--bump po-tag--pop', t('tag.bump')));
          var hit = cellAt(m.to).querySelector('.po-unit[data-id="' + m.id + '"]');
          if (hit) { hit.classList.add(wd ? 'is-slammed' : 'is-bump'); if (wd) { hit.classList.add('slam-' + wd); } }
        }
      }
    });

    if (!opt.preview && !calm()) {
      Array.prototype.forEach.call($('board').querySelectorAll('.po-unit[data-id]'), function (n) {
        var b = before[n.getAttribute('data-id')], a = n.getBoundingClientRect();
        if (b && n.animate && (Math.abs(b.left - a.left) > 2 || Math.abs(b.top - a.top) > 2)) {
          var dx = b.left - a.left, dy = b.top - a.top, dist = Math.hypot(dx, dy), cell = a.width || 56;
          var act = opt.act, id = n.getAttribute('data-id');
          var hop = Math.min(26, 8 + dist * 0.16) * (act && act.a === 'swap' ? 1.5 : 1);
          var tilt = Math.max(-16, Math.min(16, -dx * 0.14)) * (act && (act.a === 'push' || act.a === 'shove') && id === act.t ? 1.8 : 1);
          var dur = Math.round(Math.min(520, 300 + dist / cell * 80));
          n.animate([
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1.07,.9)', offset: 0 },
            { transform: 'translate(' + dx * 0.72 + 'px,' + (dy * 0.72 - hop * 0.55) + 'px) rotate(' + tilt + 'deg) scale(.96,1.06)', offset: 0.3 },
            { transform: 'translate(' + dx * 0.32 + 'px,' + (dy * 0.32 - hop) + 'px) rotate(' + (-tilt * 0.5) + 'deg)', offset: 0.58 },
            { transform: 'translate(0,' + (-hop * 0.22) + 'px) scale(1,1)', offset: 0.82 },
            { transform: 'translate(0,2px) scale(1.12,.86)', offset: 0.92 },
            { transform: 'none', offset: 1 }
          ], { duration: dur, easing: 'cubic-bezier(.3,.7,.3,1)' });
          /* v1.5.0 지나온 쪽으로 분홍 잔상 3줄 */
          var trail = el('po-trail po-trail--' + (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N')), '<i></i><i></i><i></i>');
          n.appendChild(trail);
          window.setTimeout(function (x) { return function () { x.remove(); }; }(trail), 420);
        }
      });
    }

    var targets = S.ally && !S.busy && !S.over ? legal().filter(function (a) { return a.u === S.ally && a.t !== S.ally; }).map(function (a) { return a.t; }) : [];
    for (var r = 0; r < st.size; r++) {
      for (var c = 0; c < st.size; c++) {
        var node = g.cellEl(r, c), id = E.unitAt(st, r, c), real = E.unitAt(S.st, r, c);
        node.classList.toggle('po-me', !!S.ally && real === S.ally);
        node.classList.toggle('po-can', !!real && targets.indexOf(real) >= 0);
        node.classList.toggle('po-target', !!real && !!S.target && real === S.target);
        node.classList.toggle('po-safe', !danger[[r, c]]);
        var tail = real && (real === S.ally || real === S.target) ? ', ' + t('cell.picked') : real && targets.indexOf(real) >= 0 ? ', ' + t('cell.can') : '';
        node.setAttribute('aria-label', cellLabel(st, r, c, id, danger[[r, c]]) + tail);
      }
    }
  }

  function unitName(id) {
    if (id === 'a1' || id === 'a2') { return t(id === 'a2' ? 'unit.him' : 'unit.her'); }
    var n = S.puzzle.units.filter(function (u) { return E.isAlly(u.id) === E.isAlly(id); }).map(function (u) { return u.id; }).indexOf(id) + 1;
    return t(E.isAlly(id) ? 'unit.me' : 'unit.foe', { n: n });
  }
  function unitInfo(st, id) {
    var u = st.units[id], s = unitName(id);
    if (!E.isAlly(id) || st.mode === 'base') { s += ', ' + t('unit.hp', { n: u.hp }); }
    if (u.atk) { s += ', ' + t(u.atk.type === 'line' ? 'unit.line' : 'unit.melee', { d: t('dir.' + u.atk.dir) }); }
    if (st.guard[id]) { s += ', ' + t('skill.guard'); }
    return s;
  }
  function cellLabel(st, r, c, id, hit) {
    var ch = st.board[r].charAt(c);
    var what = id ? unitInfo(st, id) : t(ch === 'X' ? 'cell.rock' : ch === 'O' ? 'cell.pit' : 'cell.empty');
    return t('cell.at', { r: r + 1, c: c + 1 }) + ', ' + what + (hit ? ', ' + t('cell.danger') : '');
  }

  /* 격자의 flag()는 칸 설명을 덮어쓰므로, 게임의 설명에 「힌트」를 붙여 다시 넣는다 */
  function flagHint(cells) {
    var labels = cells.map(function (p) { return cellAt(p).getAttribute('aria-label'); });
    S.grid.flag(cells, 'hint');
    cells.forEach(function (p, i) { cellAt(p).setAttribute('aria-label', labels[i] + ', ' + t('cell.hint')); });
  }

  function buildGrid() {
    if (S.grid) { S.grid.destroy(); }
    var n = S.puzzle.size;
    $('board').setAttribute('data-n', String(n));
    S.grid = Grid.create($('board'), { rows: n, cols: n, cycle: null, drag: null, label: t('a11y.board'), onSelect: onCell });
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var ch = S.puzzle.board[r].charAt(c);
        if (ch !== '.') {
          var cell = S.grid.cellEl(r, c);
          cell.classList.add(ch === 'X' ? 'po-rock' : 'po-pit');
          cell.setAttribute('data-name', t(ch === 'X' ? 'cell.rock' : 'cell.pit'));
        }
      }
    }
  }

  /* ---------- 글·버튼 ---------- */

  function legal() { return E.actions(S.st, S.skill || undefined); }
  function say(msg, on) { S.note = msg; $('sayLine').textContent = msg; $('sayLine').classList.toggle('on', !!on); }
  function left() { return S.st.turns - S.st.turn; }
  function goalText() { return t(S.st.mode === 'base' ? 'goal.base' : S.st.goal === 'clear' ? 'goal.clear' : 'goal.survive', { n: left() }); }
  function tutText() {
    var step = S.tut === 2 ? 'ally' : S.tut === 4 ? 'go' : S.target ? 'act' : 'friend';
    return t('tut.' + (S.lesson === 2 ? 'push.' : 'pull.') + step);
  }
  /* 점선 미리보기를 말로도: 「적 1 당기기: 구덩이로 낙하. 확정할까요?」 */
  function confirmText(a) {
    var res;
    if (a.a === 'guard') { res = t('res.guard'); }
    else if (a.a === 'turn') { res = t('res.turn', { d: t('dir.' + a.d) }); }
    else {
      res = E.changes(S.st, a).filter(function (m) { return m.id === a.t || m.hurt; }).map(function (m) {
        var s = m.fell ? t('res.fall') : m.dead ? t('res.out') : m.hurt ? t('res.hurt') : t('res.move', { r: m.to[0] + 1, c: m.to[1] + 1 });
        return m.id === a.t ? s : unitName(m.id) + ' ' + s;
      }).join(', ');
    }
    return t('say.confirm', { t: unitName(a.t), a: t('act.' + a.a), r: res });
  }
  function defaultSay() {
    if (S.tut) { say(tutText(), true); return; }
    /* v1.5.0 처음으로 점선이 부딪힘(−1)을 보여 줄 때 철벽 규칙을 한 번만 */
    if (S.act && !prog.wall && E.changes(S.st, S.act).some(function (m) { return m.hurt && !m.dead; })) {
      prog.wall = 1; saveProg(); say(t('tip.wall'), true); return;
    }
    say(S.act ? confirmText(S.act) : S.target ? t('say.action') : S.ally ? t('say.target') : t('say.start'), true);
  }

  function renderGoal() {
    var foes = E.ids(S.st, false).length;
    $('goalLine').textContent = goalText() + (S.st.mode !== 'base' && S.st.goal === 'clear' ? ' · ' + t('goal.foes', { n: foes }) : '');
  }
  /* v1.16.0 밀당 게이지: 남은 턴을 하트로 보여 준다. 턴이 줄면 방금 쓴 하트가 톡 꺼지고, 마지막 한 턴은 빨갛게 뛴다 */
  function renderGauge() {
    var g = $('turnGauge');
    if (!g || !S.st) { return; }
    var total = S.st.turns, left = Math.max(0, total - S.st.turn), prev = g.getAttribute('data-left');
    if (g.getAttribute('data-total') !== String(total) || g.children.length !== total) {
      var h = '';
      for (var i = 0; i < total; i++) { h += '<span class="po-h">' + Chars.icon('heart') + '</span>'; }
      g.innerHTML = h;
      g.setAttribute('data-total', String(total));
      g.removeAttribute('data-left');
      prev = null;
    }
    Array.prototype.forEach.call(g.children, function (n, i) {
      var on = i < left;
      n.classList.toggle('on', on);
      n.classList.toggle('last', on && left === 1 && total > 1);
    });
    if (prev !== null && prev !== String(left)) {
      g.classList.remove('is-spend', 'is-gain'); void g.offsetWidth;
      g.classList.add(+prev > left ? 'is-spend' : 'is-gain');
      var hit = g.children[+prev > left ? left : left - 1];
      if (hit) { hit.classList.remove('pop'); void hit.offsetWidth; hit.classList.add('pop'); }
      /* v1.17.0: 하트가 꺼지고 켜질 때 소리 (끝난 판·결과로 넘어갈 때는 승/패 소리만) */
      if (!S.over) { play(+prev > left ? 'heart' : 'heartUp'); }
    }
    g.setAttribute('data-left', String(left));
  }
  function renderStat() {
    var scored = S.mode === 'daily';
    $('dateVal').textContent = scored ? dayLabel(Kit.dayKeyKST(S.now)) : S.mode === 'past' ? t('stat.past', { d: dayLabel(S.pastDate) }) : S.mode === 'base' ? t('stat.base', { n: S.baseNo }) : t('stat.tutorial');
    var si = scored ? log.streakInfo(S.now) : { state: '' }, txt = '';
    if (si.state === 'alive') { txt = t('stat.streak', { n: si.count }); }
    if (si.state === 'atRisk') { txt = t('stat.streakNext', { n: si.count, m: si.count + 1 }); }
    $('streakVal').textContent = txt;
    $('streakVal').hidden = !txt;
    /* v1.9.0 턴이 바뀌면 턴 표시를 한 번 튕기고, 마지막 턴은 분홍으로 */
    var tv = $('turnVal');
    if (tv.getAttribute('data-n') !== String(S.st.turn)) {
      tv.classList.remove('bump');
      if (S.st.turn) { void tv.offsetWidth; tv.classList.add('bump'); }
      tv.setAttribute('data-n', String(S.st.turn));
    }
    tv.classList.toggle('last', S.st.turns - S.st.turn === 1);
    tv.textContent = t('stat.turn', { n: Math.min(S.st.turn + 1, S.st.turns), m: S.st.turns });
    renderGauge();
    $('skipBtn').hidden = !S.tut;
    $('restartBtn').hidden = !!S.tut;
    $('skillLine').hidden = !S.skill || !!S.over;
    if (S.skill) { $('skillLine').textContent = t('skill.now', { s: t('skill.' + S.skill), d: t('skill.' + S.skill + '.desc') }); }
  }

  function renderActs() {
    var list = [];
    if (S.ally && !S.busy && !S.over) {
      list = legal().filter(function (a) { return a.u === S.ally && (S.target ? a.t === S.target : a.t === S.ally); });
      if (S.tut) { list = list.filter(function (a) { return a.a === S.puzzle.hintPath[0].a; }); }
    }
    var box = $('chips'), sig = JSON.stringify(list) + lang() + (S.target || '') + '|' + (S.ally || '');
    if (box.getAttribute('data-sig') !== sig) {
      box.setAttribute('data-sig', sig);
      box.textContent = '';
      list.forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'chip is-in';
        b.setAttribute('data-act', a.a);
        var ic = { push: 'push', shove: 'shove', pull: 'pull', swap: 'swap', guard: 'guard' }[a.a];
        if (ic) {
          b.innerHTML = '<span class="chip-ic" aria-hidden="true"></span><span class="chip-tx"><b></b><small></small></span>';
          b.querySelector('.chip-ic').innerHTML = Chars.icon(ic);
          b.querySelector('.chip-tx b').textContent = t('act.' + a.a);
          b.querySelector('.chip-tx small').textContent = t('act.' + a.a + '.sub');
          b.setAttribute('aria-label', t('act.' + a.a) + ' — ' + t('act.' + a.a + '.sub'));
        } else { b.textContent = t('act.' + a.a); }
        if (a.a === 'turn') {
          /* 좁은 화면에서는 둘째 화살표부터 「틀기」 글자를 접는다(style.css .chip--more) */
          b.innerHTML = '<span class="chip-ic" aria-hidden="true"></span><span class="chip-w"></span>' + ARROW[a.d];
          b.querySelector('.chip-ic').innerHTML = Chars.icon('turn');
          b.querySelector('.chip-w').textContent = t('act.turn') + ' ';
          b.classList.toggle('chip--more', !!box.querySelector('[data-act="turn"]'));
          b.setAttribute('aria-label', t('act.turnTo', { d: t('dir.' + a.d) }));
        }
        b._act = a;
        b.style.setProperty('--i', String(box.children.length));
        b.addEventListener('click', function () { onChip(a); });
        box.appendChild(b);
      });
      /* 다른 우리 말은 대상도 되고 새로 고를 말도 된다 */
      if (S.target && E.isAlly(S.target)) {
        var other = S.target, p = document.createElement('button');
        p.type = 'button'; p.className = 'chip chip--pick is-in';
        p.innerHTML = '<span class="chip-ic" aria-hidden="true"></span><span class="chip-tx"><b></b></span>';
        p.querySelector('.chip-ic').innerHTML = Chars.icon('pick');
        p.querySelector('.chip-tx b').textContent = t('act.pick');
        p.style.setProperty('--i', String(box.children.length));
        p.addEventListener('click', function () { pickAlly(other); });
        box.appendChild(p);
      }
    }
    if (!list.length && !S.over && !box.querySelector('.chips-empty')) {
      var ph = document.createElement('span');
      ph.className = 'chips-empty';
      ph.textContent = t(S.ally ? 'say.actionWait' : 'say.chipsWait');
      box.appendChild(ph);
    }
    Array.prototype.forEach.call(box.children, function (b) {
      b.setAttribute('aria-pressed', b._act && S.act && E.same(b._act, S.act) ? 'true' : 'false');
      /* 처음 안내: 고를 수 있는 행동이 하나뿐이면 그 칩을 콩닥콩닥 링으로 가리킨다 */
      b.classList.toggle('is-hint', !!S.tut && !S.act && !S.over && list.length === 1);
    });
    $('goBtn').disabled = !S.act || S.busy || !!S.over;
  }

  function undoState() {      /* free | ad | none */
    if (S.undos < FREE_UNDO) { return 'free'; }
    return Gate.available(APP, 'undo', AD_UNDO) ? 'ad' : 'none';
  }
  function fillTool(btn, iconName, title, sub) {
    btn.innerHTML = Chars.icon(iconName) + '<span class="tool-tx"><b></b><small></small></span>';
    btn.querySelector('b').textContent = title;
    btn.querySelector('small').textContent = sub;
  }
  function renderTools() {
    var u = undoState(), idle = !S.busy && !S.over;
    fillTool($('undoBtn'), 'undo', t(u === 'ad' ? 'tool.undoAd' : 'tool.undo'), t(u === 'ad' ? 'tool.undoAdSub' : 'tool.undoSub'));
    fillTool($('waitBtn'), 'wait', t('tool.wait'), t('tool.waitSub'));
    $('undoBtn').disabled = !idle || !S.saves.length || u === 'none';
    $('waitBtn').disabled = !idle || !!S.tut;
    $('restartBtn').disabled = S.busy;
    var third = $('thirdBtn');
    if (S.mode === 'base') {
      third.hidden = !Gate.available(APP, 'skill_reroll', 1) || S.pool.length < 2;
      third.innerHTML = Chars.icon('reroll') + '<span class="tool-tx"><b></b></span>';
      third.querySelector('b').textContent = t('tool.reroll');
      third.disabled = !idle;
    } else {
      third.hidden = !!S.tut;
      fillTool(third, 'hint', t(S.hints ? 'tool.hintUsed' : 'tool.hint'), t('tool.hintSub'));
      third.disabled = !idle || S.hints > 0;
    }
    $('tools').hidden = !!S.over || !!S.tut;   /* 처음 안내에는 쓸 도구가 없다 */
    $('acts').hidden = !!S.over;
  }
  function renderStep() {
    var step = S.target ? 3 : S.ally ? 2 : 1, q = document.querySelector('.quick');
    if (!q) { return; }
    q.setAttribute('data-step', step);
    Array.prototype.forEach.call(q.children, function (li, i) {
      li.classList.toggle('is-now', i + 1 === step);
      li.classList.toggle('is-done', i + 1 < step);
      if (i + 1 === step) { li.setAttribute('aria-current', 'step'); } else { li.removeAttribute('aria-current'); }
    });
    var danger = !!(S.act && E.turn(S.st, S.act).state && E.ids(S.st, true).some(function (id) {
      var after = E.turn(S.st, S.act).state.units[id];
      return !after || after.hp < S.st.units[id].hp;
    }));
    $('goBtn').classList.toggle('is-danger', danger);
    $('goBtn').classList.toggle('is-ready', !!S.act && !danger);
    $('goBtn').classList.toggle('is-hint', !!S.act && !S.busy && !S.over && !!S.tut);
    var gb = $('goBtn');
    gb.innerHTML = Chars.icon(danger && S.act ? 'warn' : 'check') + '<span class="go-tx"><b></b><small></small></span>';
    gb.querySelector('b').textContent = danger && S.act ? t('act.goDangerShort') : t('act.go');
    gb.querySelector('small').textContent = t('act.goSub');
    $('sayLine').classList.toggle('is-danger', danger);
    $('sayLine').setAttribute('data-step', step);
    if (danger && S.act) { $('goBtn').setAttribute('aria-label', t('act.goDanger')); } else { $('goBtn').removeAttribute('aria-label'); }
    /* BGM 위험 레이어(audio.js): 확정하면 맞음=2, 빗금 안에 우리 편인데 아직 수 미정=1,
       안전한 수를 골랐거나 판이 끝났으면 0으로 풀린다. 규칙·판은 건드리지 않는다. */
    if (window.CrushAudio && CrushAudio.setTension) {
      var inHatch = !S.act && !S.over && E.ids(S.st, false).some(function (id) {
        var hit = E.telegraph(S.st, id).hit;
        return hit && E.isAlly(hit);
      });
      CrushAudio.setTension(S.over ? 0 : danger ? 2 : inHatch ? 1 : 0);
    }
  }
  function nearMiss(from, out) {
    if (out.result || E.ids(out.state, true).some(function (id) { return !out.state.units[id] || out.state.units[id].hp < from.units[id].hp; })) { return false; }
    var danger = {};
    E.ids(from, false).forEach(function (id) { E.telegraph(from, id).cells.forEach(function (c) { danger[c[0] + ',' + c[1]] = 1; }); });
    return E.ids(out.state, true).some(function (id) {
      var u = out.state.units[id];
      return [[1,0],[-1,0],[0,1],[0,-1]].some(function (d) { return danger[(u.r+d[0]) + ',' + (u.c+d[1])]; });
    });
  }
  /* v1.16.0 한눈에 규칙 카드: 처음 온 사람에게만 판 위에 먼저 보여 주고, 「알겠어, 시작!」을 누르면 접는다 */
  var rulesOpen = false;
  function renderRules() {
    var card = $('ruleCard');
    if (!card) { return; }
    var show = (!prog.rules || rulesOpen) && !!S.st && !S.over && !$('play').hidden && $('result').hidden;
    card.hidden = !show;
    document.body.classList.toggle('po-showrules', show);
  }
  function render(keepHint) {
    if (S.act) { draw(E.apply(S.st, S.act), { preview: true, moves: E.changes(S.st, S.act) }); }
    else { draw(S.st, { keepHint: keepHint }); }
    renderStat(); renderGoal(); renderActs(); renderTools(); renderStep();
    $('board').classList.toggle('po-tut', !!S.tut);
    $('board').setAttribute('data-tut', S.tut || 0);
    renderRules();
  }

  /* ---------- 고르기 ---------- */

  function clearPick() { S.ally = S.target = S.act = null; }
  function pickAlly(id) {
    /* 처음 안내: 적에게 닿지 않는 말이면 반짝이던 말로 다시 이끈다 */
    if (S.tut && !legal().some(function (a) { return a.u === id && !E.isAlly(a.t); })) {
      clearPick(); S.tut = 2; render(); flagTut(); say(t('tut.other'), true);
      return;
    }
    S.ally = id; S.target = S.act = null;
    if (S.tut && S.tut < 3) { S.tut = 3; }
    defaultSay(); render(); if (S.tut) { flagTut(); } emitPick(id);
  }
  function emitPick(id) { var u = S.st.units[id]; if (!S.tut) { play('tap'); emit(E.isAlly(id) ? 'ally' : 'pick', { cell: cellAt([u.r, u.c]) }); } }

  function nope(r, c) {
    var cell = cellAt([r, c]);
    cell.classList.remove('po-nope'); void cell.offsetWidth; cell.classList.add('po-nope');
    window.setTimeout(function () { cell.classList.remove('po-nope'); }, 380);
  }
  function onCell(r, c) {
    if (S.busy || S.over || !S.st) { return; }
    clockOn();
    var id = E.unitAt(S.st, r, c);
    if (!id) {
      var had = S.ally;
      clearPick(); if (S.tut) { S.tut = 2; } defaultSay();
      if (!had && !S.tut) { say(t('say.none'), true); nope(r, c); }
      render(); if (S.tut) { flagTut(); } return;
    }
    if (id === S.ally) { clearPick(); if (S.tut) { S.tut = 2; } defaultSay(); render(); if (S.tut) { flagTut(); } return; }
    var can = S.ally && legal().some(function (a) { return a.u === S.ally && a.t === id; });
    if (can) { S.target = id; S.act = null; if (S.tut) { S.tut = 3; } defaultSay(); render(); emitPick(id); return; }
    if (E.isAlly(id)) { pickAlly(id); return; }
    /* 닿지 않는 적: 무엇을 하는 적인지 읽어 준다 */
    S.target = S.act = null;
    render(); nope(r, c);
    say(S.ally ? t('say.far') : unitInfo(S.st, id), true);
  }

  function onChip(a) {
    if (S.busy || S.over) { return; }
    if (S.act && E.same(S.act, a)) { say(t('say.tapGo'), true); return; }
    S.act = a;
    play('pick');
    if (S.tut) { S.tut = 4; }
    defaultSay(); render();
  }

  /* ---------- 효과음·진동 (누른 뒤에만, 기본 켬 · Web Audio 합성, 파일 없음) ---------- */

  var SKEY = 'mm.kit.20-pushover.snd', ac = null, sndOn = true;
  try { sndOn = window.localStorage.getItem(SKEY) !== '0'; } catch (e) { sndOn = true; }
  function tone(f0, f1, at, len, type, vol) {
    var o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + len);
    g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
    o.connect(g); g.connect(ac.destination); o.start(s); o.stop(s + len + 0.02);
  }
  var NOTES = {          /* [시작음, 끝음, 늦추기, 길이, 파형, 크기] */
    tap: [[660, 880, 0, 0.045, 'sine', 0.05]],
    pick: [[520, 620, 0, 0.05, 'triangle', 0.05]],
    heart: [[880, 520, 0, 0.09, 'sine', 0.06], [440, 330, 0.05, 0.08, 'triangle', 0.04]],
    heartUp: [[440, 660, 0, 0.07, 'sine', 0.05], [660, 990, 0.05, 0.09, 'sine', 0.05]],
    push: [[190, 95, 0, 0.14, 'triangle', 0.18]],
    shove: [[170, 80, 0, 0.16, 'triangle', 0.2], [320, 140, 0.02, 0.08, 'sine', 0.07]],
    pull: [[240, 430, 0, 0.14, 'triangle', 0.12]],
    swap: [[392, 587, 0, 0.1, 'triangle', 0.1], [587, 392, 0.07, 0.1, 'triangle', 0.1]],
    guard: [[440, 660, 0, 0.08, 'sine', 0.08], [660, 880, 0.06, 0.1, 'triangle', 0.06]],
    turn: [[520, 392, 0, 0.08, 'sine', 0.07], [392, 587, 0.07, 0.09, 'triangle', 0.06]],
    wait: [[330, 300, 0, 0.08, 'sine', 0.06]],
    hurt: [[150, 62, 0, 0.2, 'triangle', 0.2]],
    bump: [[180, 90, 0, 0.12, 'square', 0.08], [120, 70, 0.05, 0.12, 'triangle', 0.12]],
    clang: [[140, 55, 0, 0.16, 'square', 0.14], [1250, 880, 0, 0.09, 'square', 0.05], [1870, 1500, 0.03, 0.14, 'triangle', 0.06]],
    splash: [[900, 300, 0, 0.18, 'sine', 0.08], [500, 180, 0.06, 0.22, 'sine', 0.06]],
    combo: [[659, 880, 0, 0.09, 'triangle', 0.1], [988, 1319, 0.08, 0.14, 'triangle', 0.1]],
    lose: [[330, 247, 0, 0.2, 'triangle', 0.1], [247, 165, 0.18, 0.3, 'triangle', 0.1]],
    win: [[523, 523, 0, 0.3, 'triangle', 0.1], [659, 659, 0.09, 0.3, 'triangle', 0.1], [784, 784, 0.18, 0.3, 'triangle', 0.1], [1047, 1047, 0.27, 0.36, 'triangle', 0.1]],
    perfect: [[659, 659, 0, 0.22, 'triangle', 0.1], [784, 784, 0.08, 0.22, 'triangle', 0.1], [988, 988, 0.16, 0.24, 'triangle', 0.1], [1319, 1319, 0.24, 0.3, 'triangle', 0.1], [1568, 1568, 0.34, 0.36, 'sine', 0.08], [2093, 2093, 0.44, 0.44, 'sine', 0.05]]
  };
  var BUZZ = { push: 15, shove: 20, pull: 15, swap: 15, bump: 25, clang: [45, 30, 20], splash: 20, hurt: [20, 40, 20], lose: [20, 40, 20], win: 30, perfect: [25, 40, 25, 40, 60] };
  function play(kind, dir) {
    if (sndOn && BUZZ[kind] && navigator.vibrate) { try { navigator.vibrate(BUZZ[kind]); } catch (e) { /* 무시 */ } }
    if (!sndOn) { return; }
    /* BGM 스팅(audio.js)을 기존 효과음 위에 얹는다. dir은 방향감용.
       perfect는 audio.js에 전용 가지가 없어 win 스팅(해결 화음)으로 보낸다. */
    if (window.CrushAudio) { CrushAudio.sting(kind === 'perfect' ? 'win' : kind, dir); }
    if (!NOTES[kind]) { return; }
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') { ac.resume(); }
      NOTES[kind].forEach(function (n) { tone.apply(null, n); });
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }
  function renderSound() { $('sndBtn').setAttribute('aria-pressed', sndOn ? 'true' : 'false'); }
  function toggleSound() {
    sndOn = !sndOn;
    try { window.localStorage.setItem(SKEY, sndOn ? '1' : '0'); } catch (e) { /* 저장 못 해도 이번 판은 적용 */ }
    if (window.CrushAudio) { CrushAudio.setEnabled(sndOn); }
    renderSound(); play('pick');
  }

  /* ---------- 한 턴 ---------- */

  function snapshot() { return { st: S.st, skill: S.skill, hurt: S.hurt }; }
  function wait(ms, fn) {
    var run = S.run;
    window.setTimeout(function () { if (run === S.run) { fn(); } }, calm() ? 0 : ms);
  }

  /* v1.16.0: 연출 도중 예외가 나도 판이 잠기지 않게 감싼다(예전에는 S.busy가 켜진 채 멈춰 아무것도 못 눌렀다) */
  function commit(act) {
    if (S.busy || S.over || !act) { return; }
    try { commitDo(act); }
    catch (err) {
      S.run += 1; S.busy = false;
      try { clearPick(); render(); defaultSay(); } catch (e2) { /* 무시 */ }
      try { track('app_error', { app_id: APP, message: 'commit' }); } catch (e3) { /* 무시 */ }
    }
  }
  function commitDo(act) {
    clockOn();
    var from = S.st, out = E.turn(from, act), mid = E.apply(from, act), moves = E.changes(from, act);
    S.lastAct = act.a;
    var hadFocus = $('acts').contains(document.activeElement);
    S.saves.push(snapshot());
    S.busy = true;
    /* 연출 도중 새로고침해도 둔 수는 남는다(안 그러면 공짜 되돌리기가 된다) */
    if (out.result !== 'win') {
      var lost = function (st) { return E.ids(st, true).reduce(function (n, id) { return n + st.units[id].hp; }, 0); };
      var less = lost(out.state) < lost(from);
      saveRun({ st: out.state, skill: S.pool && !out.result ? E.skillFor(out.state, S.pool) : S.skill, hurt: S.hurt || less, over: out.result || null,
        cause: moves.some(function (m) { return m.fell && E.isAlly(m.id); }) ? 'fall' : less ? 'hit' : 'turns' });
    }
    play(act.a, act.d);
    say(t('phase.mine'), true);
    clearPick();
    renderActs(); renderTools();
    draw(mid, { moves: moves, act: act });
    if (!calm() && act.u && mid.units[act.u]) {
      var au = mid.units[act.u], an = cellAt([au.r, au.c]).querySelector('.po-unit[data-id="' + act.u + '"]');
      if (an && an.animate) {
        if (act.a === 'wait') {
          an.animate([{ transform: 'none' }, { transform: 'translateY(4px) scale(1.06,.9)', offset: 0.35 }, { transform: 'translateY(-3px) scale(.97,1.04)', offset: 0.65 }, { transform: 'none' }], { duration: 460, easing: 'ease-in-out' });
        } else if (act.t && from.units[act.t]) {
          var fu = from.units[act.u], ft = from.units[act.t];
          var vx = Math.sign(ft.c - fu.c) * 11, vy = Math.sign(ft.r - fu.r) * 11;
          if (act.a === 'pull') { vx = -vx; vy = -vy; }
          an.animate([
            { transform: 'translate(' + (-vx * 0.45) + 'px,' + (-vy * 0.45 + 2) + 'px) scale(1.05,.93)', offset: 0 },
            { transform: 'translate(' + vx + 'px,' + vy + 'px) scale(.95,1.06)', offset: 0.42 },
            { transform: 'translate(' + (vx * 0.3) + 'px,' + (vy * 0.3) + 'px)', offset: 0.72 },
            { transform: 'none', offset: 1 }
          ], { duration: 420, easing: 'cubic-bezier(.3,.8,.3,1)' });
        }
      }
    }
    if (window.PushAlbum) {
      var walls = moves.filter(function (m) { return wallDir(from, act, m); }).map(function (m) { return m.id; });
      var info = window.PushAlbum.analyze(E, from, act, out, walls);
      S.combo = window.PushAlbum.nextCombo(S.combo, info);
      var tu = act.t && from.units[act.t], end = moves.filter(function (m) { return m.id === act.t; })[0];
      var hpOf = function (st) { return E.ids(st, true).reduce(function (n, id) { return n + st.units[id].hp; }, 0); };
      emit('turn', { act: act, info: info, combo: S.combo, allyHurt: hpOf(out.state) < hpOf(from), nearMiss: nearMiss(from, out), play: play,
        targetCell: tu ? cellAt([tu.r, tu.c]) : null, endCell: end ? cellAt(end.to) : tu ? cellAt([tu.r, tu.c]) : null });
    }
    /* v1.5.0 말이 도착할 때쯤 부딪힘 「쿵」·어장 「풍덩」 소리 */
    var clang = moves.some(function (m) { return wallDir(from, act, m); });
    var hold = clang ? 280 : 0;        /* 히트스톱: 부딪힌 그림이 보일 만큼 다음 진행을 늦춘다 */
    var fx = clang ? 'clang' : moves.some(function (m) { return m.fell; }) ? 'splash' : moves.some(function (m) { return m.hurt && !m.dead; }) ? 'bump' : '';
    if (fx) { wait(180, function () { play(fx); }); }
    var stop = E.lost(mid) || (out.result === 'win' && E.cleared(mid));
    var fell = moves.some(function (m) { return m.fell && E.isAlly(m.id); });
    var foeHitsFoe = !stop && E.ids(mid, false).some(function (id) { var h = E.telegraph(mid, id).hit; return h && !E.isAlly(h); });
    if (!stop) {
      wait(STEP_MS + hold, function () {
        say(t('phase.foe'), true);
        $('board').classList.add('po-fire');
        wait(STEP_MS, function () { $('board').classList.remove('po-fire'); settle(); });
      });
    } else { wait(STEP_MS + hold, settle); }

    function settle() {
      try { settleDo(); }
      catch (err) {
        S.busy = false;
        try { clearPick(); render(); defaultSay(); } catch (e2) { /* 무시 */ }
        try { track('app_error', { app_id: APP, message: 'settle' }); } catch (e3) { /* 무시 */ }
      }
    }
    function settleDo() {
      var hp = function (st) { return E.ids(st, true).reduce(function (n, id) { return n + st.units[id].hp; }, 0); };
      var lostHp = hp(from) - hp(out.state);
      var hitIds = E.ids(from, true).filter(function (id) { return !out.state.units[id] || out.state.units[id].hp < from.units[id].hp; });
      S.st = out.state; S.busy = false;
      if (lostHp > 0) { S.hurt = true; if (!out.result) { play('hurt'); } }
      function markHits() {
        hitIds.forEach(function (id) {
          var n = $('board').querySelector('.po-unit[data-id="' + id + '"]');
          if (n) { n.classList.add('is-hit'); }
        });
      }
      if (out.result) {
        S.cause = fell ? 'fall' : lostHp > 0 ? 'hit' : 'turns';
        finish(out.result); markHits();
        return;
      }
      if (S.pool) { S.skill = E.skillFor(S.st, S.pool); }
      render(); markHits(); defaultSay();
      if (lostHp > 0) { say(t('say.hurt', { n: hp(S.st) })); }
      else if (foeHitsFoe && !prog.clash) { prog.clash = 1; saveProg(); say(t('say.clash'), true); }
      if (hadFocus) { focusBoard(); }
    }
  }
  function focusBoard() {
    var id = E.ids(S.st, true)[0], u = id && S.st.units[id];
    if (u) { S.grid.cellEl(u.r, u.c).focus({ preventScroll: true }); }
  }

  /* 직전 턴 시작으로. 무료 1번 → 광고 보상 2번 (횟수는 판이 바뀔 때만 다시 센다) */
  function rewind() {
    var s = S.saves.pop();
    if (!s) { return; }
    if (S.over) { P.gameplayStart(); } /* 끝난 판(stop을 보낸 판)을 이어 할 때만 */
    S.undos += 1; S.over = null; S.busy = false; S.run += 1;
    S.st = s.st; S.skill = s.skill; S.hurt = s.hurt; S.combo = 0; emit('start');
    clearPick(); $('lose').hidden = true;
    if (S.tut) { S.tut = 2; }
    render(); defaultSay(); clockOn(); saveRun();
    if (!S.tut) { emit('undo', {}); }
    if (S.undos === FREE_UNDO && !S.tut) { say(t('say.undoUsed')); }
    focusBoard();
  }
  function offer(placement, limit, give, onReward) {
    clockOff();
    Gate.offer({
      app: APP, placement: placement, limit: limit, give: { ko: t(give), en: t(give) }, onReward: onReward
    }).then(function () { if (!S.over) { clockOn(); } renderTools(); if (S.over === 'lose') { renderLose(); } });
  }
  function undo() {
    if (S.busy || S.over || !S.saves.length) { return; }
    var u = undoState();
    if (u === 'free') { rewind(); } else if (u === 'ad') { offer('undo', AD_UNDO, 'ad.undoGive', rewind); }
  }

  function restart() {
    if (S.busy || !S.puzzle) { return; }
    if (S.over) { P.gameplayStart(); }
    S.run += 1; S.over = null; S.saves = []; S.hurt = false; S.combo = 0; S.fresh = false; S.perfect = false; emit('start');
    var gone = $('lose').contains(document.activeElement);
    $('lose').hidden = true;
    S.st = E.create(S.puzzle);
    S.skill = S.pool ? E.skillFor(S.st, S.pool) : null;
    clearPick();
    if (S.tut) { S.tut = 2; }
    render(); defaultSay(); clockOn(); saveRun();
    if (gone) { focusBoard(); }
  }

  function third() {
    if (S.busy || S.over) { return; }
    if (S.mode === 'base') {
      offer('skill_reroll', 1, 'ad.rerollGive', function () {
        S.skill = E.rerollSkill(S.st, S.skill, S.pool); clearPick(); render(); defaultSay(); saveRun();
      });
      return;
    }
    clockOn();
    clearPick(); render();
    /* 시작 상태면 저장된 힌트 길, 그 뒤에는 지금 판에서 다시 푼다 */
    var line = S.st.turn === 0 ? S.puzzle.hintPath : E.solve(S.st);
    if (!line) { say(t('hint.stuck'), true); return; }
    S.hints = 1; saveRun(); emit('hint', {});
    var a = line[0];
    renderTools();
    if (a.a === 'wait') { say(t('hint.wait'), true); return; }
    var me = S.st.units[a.u], tg = S.st.units[a.t];
    flagHint([[me.r, me.c], [tg.r, tg.c]]);
    say(t('hint.do', { u: unitName(a.u), t: unitName(a.t), a: t('act.' + a.a) }), true);
  }

  /* ---------- 끝 ---------- */

  function finish(result) {
    clockOff();
    S.over = result;
    if (result === 'win') { clearRun(); }
    P.gameplayStop();
    render();
    track('game_over', { app: APP, mode: S.mode, result: result, undos: S.undos, hints: S.hints });
    if (result === 'lose') {
      /* v1.18.0: 실패하면 연승은 끊긴다(누적 클리어·최고 연승은 그대로) */
      if (S.mode === 'daily' || S.mode === 'base') { recordLoss(); }
      play('lose');
      emitFinish(result);
      showLose();
      return;
    }
    /* 연습 1(당기기)을 마치면 결과 화면 없이 바로 연습 2(밀기) */
    if (S.tut && S.lesson === 1) {
      if (!prog.rules) { prog.rules = 1; saveProg(); }
      play('win');
      emitFinish(result);
      say(t('tut.pull.done'), true);
      wait(1100, function () { start(PUSH_LESSON, 'tutorial', true, true); });
      return;
    }
    if (S.lesson === 2) { prog.wall = 1; }
    if (S.tut || S.mode === 'tutorial') { track('tutorial_end', { app: APP, app_id: APP, how: 'done' }); prog.tut = 1; saveProg(); S.tut = 0; }
    if (S.mode === 'daily') { var first = log.finishDaily({ time: Math.round(S.elapsed / 1000), hints: S.hints }, S.now); S.won = { turns: S.st.turn, undos: S.undos, last: S.lastAct }; if (first) { saveWon(); } }
    /* 지난 판은 기록·연속에 넣지 않고 이번 결과만 들고 있는다 */
    if (S.mode === 'past') { S.pastWon = { turns: S.st.turn, undos: S.undos, last: S.lastAct }; }
    /* v1.18.0: 누적 클리어·연속 클리어 기록(오늘의 퍼즐·기본 판만 · 지난 판 연습·처음 안내는 제외) */
    if (S.mode === 'daily' || S.mode === 'base') { recordClear(); }
    /* v1.17.0: 완벽 클리어(최소 턴·무피해)는 전용 팡파르 + 결과 카드 축포 */
    var scored = S.mode === 'daily' || S.mode === 'past' || S.mode === 'base';
    S.perfect = scored && (rank() === 'ace' || rank() === 'iron');
    S.fresh = true;
    play(S.perfect ? 'perfect' : 'win');
    emitFinish(result);
    say(t('say.win'), true);
    /* v1.5.0 고백 성공: 우리 편 말 위로 하트 3개 */
    if (!calm()) {
      E.ids(S.st, true).forEach(function (id) { var u = S.st.units[id]; cellAt([u.r, u.c]).appendChild(el('po-hearts', '<i>♥</i><i>♥</i><i>♥</i>')); });
    }
    wait(600, function () { showResult(); $('resultTitle').focus({ preventScroll: true }); });
  }

  function sayLose() { say(S.cause === 'turns' ? t('lose.turns', { n: E.ids(S.st, false).length }) : t('lose.' + S.cause), true); }
  function showLose() {
    sayLose();
    renderLose();
    var box = $('lose');
    box.hidden = false;
    box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    ($('loseUndo').hidden ? $('loseRestart') : $('loseUndo')).focus({ preventScroll: true });
  }

  function emitFinish(result) {
    var scored = S.mode === 'daily' || S.mode === 'past' || S.mode === 'base';
    emit('finish', { mode: S.mode, result: result, cause: S.cause, rank: result === 'win' && scored ? rank() : '',
      turn: S.st.turn, turns: S.st.turns, hour: new Date(Date.now() + 9 * 3600000).getUTCHours() });
  }

  /* 지면: 무료 되돌리기 → 광고 이어하기(1) → 광고 되돌리기. 처음부터는 늘 무료 */
  function loseWay() {
    if (S.undos < FREE_UNDO) { return 'free'; }
    if (Gate.available(APP, 'revive', 1)) { return 'revive'; }
    return undoState();
  }
  function renderLose() {
    var w = loseWay(), b = $('loseUndo');
    b.hidden = w === 'none';
    b.innerHTML = Chars.icon(w === 'revive' ? 'wait' : 'undo') + '<span></span>';
    b.querySelector('span').textContent = t(w === 'free' ? 'btn.undoFree' : w === 'revive' ? 'btn.revive' : 'tool.undoAd');
    $('loseRestart').classList.toggle('mm-btn--ghost', w !== 'none');
    var tip = $('loseTipTx');
    if (tip) { tip.textContent = t('lose.tip.' + (S.cause === 'fall' ? 'fall' : S.cause === 'turns' ? 'turns' : 'hit')); }
  }
  function onLoseUndo() {
    var w = loseWay();
    if (w === 'free') { rewind(); }
    else if (w === 'revive') { offer('revive', 1, 'ad.undoGive', rewind); }
    else if (w === 'ad') { offer('undo', AD_UNDO, 'ad.undoGive', rewind); }
  }

  /* 오늘 결과(쓴 턴·되돌리기)는 다시 열었을 때도 같은 카드가 보이게 남긴다 */
  function saveWon() {
    prog.won = { d: Kit.dayKeyKST(S.now), t: S.won.turns, u: S.won.undos, a: S.won.last };
    saveProg();
  }
  function loadWon() {
    var w = prog.won;
    return w && w.d === Kit.dayKeyKST(S.now) && w.t > 0 ? { turns: Math.floor(w.t), undos: Math.max(0, Math.floor(w.u) || 0), last: w.a } : { turns: S.puzzle.par, undos: 0 };
  }

  /* v1.9.0 엔딩 칭호·한 줄. 판의 정답·배치는 담지 않는다 */
  function rank() {
    if (S.mode === 'base') { return S.hurt ? 'tough' : 'iron'; }
    var w = wonNow();
    if (w.turns > S.puzzle.par) { return 'slow'; }
    return w.undos ? 'retry' : 'ace';
  }
  function rankLine() { var k = rank(); return t('rank.' + k) + ' — ' + t('rank.' + k + '.quip'); }
  function toast(msg, ok) {
    var e = document.createElement('div');
    e.className = 'po-toast ' + (ok ? 'po-toast--ok' : 'po-toast--fail'); e.setAttribute('role', 'status'); e.textContent = msg;
    document.body.appendChild(e);
    window.setTimeout(function () { e.remove(); }, 2200);
  }
  /* v1.18.0: 클립보드 복사 — navigator.clipboard 먼저, 막히면 textarea + execCommand('copy') 폴백 */
  function copyText(text) {
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.left = '0'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        if (ta.setSelectionRange) { ta.setSelectionRange(0, text.length); }
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return !!ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(); });
    }
    return Promise.resolve(legacy());
  }
  /* 복사한 버튼 라벨을 「복사 완료!」로 바꿨다가 1.7초 뒤 원래대로 (그사이 버튼이 다시 그려지면 옛 타이머는 무시) */
  function flashCopied(btn, restore) {
    if (!btn) { return; }
    if (btn._copyTimer) { window.clearTimeout(btn._copyTimer); }
    var seq = (btn._copySeq = (btn._copySeq || 0) + 1);
    btn.textContent = t('copy.copied'); btn.classList.add('is-copied');
    btn._copyTimer = window.setTimeout(function () {
      if (btn._copySeq !== seq) { return; }
      btn.textContent = restore; btn.classList.remove('is-copied'); btn._copyTimer = 0;
    }, COPY_MS);
  }
  function copyResult(btn) {
    var o = shareParts(), restore = t('btn.copy');
    copyText(o.shareText).then(function (ok) {
      if (!ok) { toast(t('copy.fail'), false); return; }
      toast(t('copy.done'), true); track('share', { app: APP, method: 'copy' });
      flashCopied(btn, restore);
    });
  }
  function retry() {
    if (S.over) { start(S.puzzle, S.mode); }
  }

  function statLine() {
    if (S.mode === 'base') { return t('result.base', { n: S.st.turn, m: S.st.turns }) + ' · ' + t(S.hurt ? 'result.hurt' : 'result.clean'); }
    var w = wonNow();
    return t('result.daily', { n: w.turns, m: S.puzzle.par, u: w.undos });
  }
  function wonNow() { return (S.mode === 'past' ? S.pastWon : S.won) || { turns: 0, undos: 0 }; }
  /* v1.3.0 공유 주소(1223-4 규격): 오늘·지난 판은 ?d=날짜&t=쓴 턴, 기본 판은 ?b=판 번호. 이름·기기·정답은 넣지 않는다 */
  function shareParts() {
    var daily = S.mode === 'daily', past = S.mode === 'past', dated = daily || past;
    var date = past ? S.pastDate : Kit.dayKeyKST(S.now), w = wonNow();
    var head = t('share.app') + ' · ' + (dated ? date : t('stat.base', { n: S.baseNo }));
    var streak = daily ? t('stat.streak', { n: log.streakInfo(S.now).count }) : '';
    var url = P.onPortal ? (P.pageUrl || '') : BASE_URL + (dated ? '?d=' + date + '&t=' + w.turns : '?b=' + S.puzzle.id);
    var big = dated ? w.turns + '/' + S.puzzle.par : S.st.turn + '/' + S.st.turns;
    var parts = {
      id: APP, app: t('share.app'), title: dated ? date : t('stat.base', { n: S.baseNo }),
      big: big, size: 'og',
      draw: function (canvas) { Chars.card(canvas, head, big, [statLine()].concat(streak ? [streak] : []), url); },
      lines: [statLine()].concat(streak ? [streak] : []),
      /* 도전 문장은 오늘·지난 판만. 기본 판(?b=) 공유에는 넣지 않는다 */
      shareText: (dated ? t('share.dare', { n: w.turns }) + '\n' : '') + 'MonoMint ' + head + '\n' + rankLine() + '\n' + statLine() + (streak ? ' · ' + streak : '') + (url ? '\n' + url : ''), url: url
    };
    return window.PushShare ? window.PushShare.decorate(parts, shareInfo(url)) : parts;
  }
  function shareInfo(url) {
    var w = wonNow(), a = window.PushAlbum, k = rank();
    return {
      mode: S.mode, en: lang() === 'en', date: S.mode === 'past' ? S.pastDate : Kit.dayKeyKST(S.now), board: S.baseNo,
      turns: w.turns, par: S.mode === 'base' ? S.st.turns : S.puzzle.par, undos: w.undos, hurt: S.hurt,
      rank: t('rank.' + k), ending: a ? a.ENDINGS.filter(function (e) { return e[0] === k; })[0][1] : '',
      streak: log.streakInfo(S.now).count, found: a ? a.count() : 0, total: a ? a.TOTAL : 0, url: url
    };
  }

  function showResult() {
    var base = S.mode === 'base', past = S.mode === 'past', daily = S.mode === 'daily' || past, nx = $('resultNext');
    window.clearInterval(S.countdown);
    $('play').hidden = true; $('result').hidden = false;
    /* 결과 카드에 친구와의 비교·다음 판 버튼이 다 있으니 위 안내 줄은 접는다(같은 말 두 번 방지) */
    hideBanner();
    $('resultTitle').textContent = t(base ? 'result.baseTitle' : daily ? 'result.title' : 'result.tutorial');
    var won = daily || S.mode === 'tutorial';
    $('resultDuo').hidden = !won;
    $('resultCheer').hidden = !won;
    var last = daily ? wonNow().last : S.lastAct;
    var cheer = last === 'pull' ? 'say.cheer' : last === 'push' || last === 'shove' ? 'say.cheerPush' : 'say.cheerSafe';
    $('resultCheer').setAttribute('data-i18n', cheer); $('resultCheer').textContent = t(cheer);
    if (daily || base) {
      var bigN = daily ? wonNow().turns : S.st.turn, bigM = daily ? S.puzzle.par : S.st.turns;
      $('resultBig').innerHTML = '<b></b><small></small>';
      $('resultBig').querySelector('b').textContent = String(bigN);
      $('resultBig').querySelector('small').textContent = '/' + bigM;
    } else { $('resultBig').textContent = '✓'; }
    $('resultLine').textContent = daily || base ? statLine() : t('result.tutorialLine');
    var d = daily && !past ? log.daily(S.now) : null, si = log.streakInfo(S.now);
    $('resultMore').textContent = d ? [t('result.time', { t: fmtTime(d.time || 0) }), si.count ? t('stat.streak', { n: si.count }) : ''].filter(Boolean).join(' · ') : '';
    $('resultMore').hidden = !d;
    $('shareBar').hidden = !(daily || base);
    if (daily || base) { Kit.shareBar($('shareBar'), shareParts, { copy: true }); }
    /* 공용 「링크 복사」는 이 앱에서 「결과 복사」로 바꾼다(칭호·점수까지 담긴 글) */
    var cp = $('shareBar').querySelector('[data-mm-share="copy"]');
    if (cp) {
      var mine = cp.cloneNode(false);
      mine.textContent = t('btn.copy'); mine.addEventListener('click', function () { copyResult(mine); }); cp.replaceWith(mine);
    }
    /* v1.18.0: 누적 클리어·최고 연승 배지 — localStorage 기록을 방어적으로 읽어 표시 */
    var rec = $('resultStats');
    if (rec) {
      rec.hidden = !(daily || base);
      if (daily || base) {
        $('statClears').textContent = t('stats.clears', { n: stats.clears });
        $('statBest').textContent = t('stats.best', { n: stats.best });
        $('recBest').classList.toggle('is-hot', stats.streak > 1 && stats.streak === stats.best);
      }
    }
    $('resultRank').hidden = $('retryBtn').hidden = !(daily || base);
    var rk = daily || base ? rank() : '';
    var perfect = (daily || base) && (rk === 'ace' || rk === 'iron');
    if (daily || base) {
      $('resultRank').innerHTML = '<b></b><span></span>';
      var rb = $('resultRank').querySelector('b');
      if (perfect) {
        /* v1.17.0: 완벽 클리어·무피해는 금빛 왕관 칭호 뱃지 (안쪽에 span을 넣지 않아야 아래 quip 선택자가 안 가려진다) */
        rb.innerHTML = Chars.icon('crown', 'po-ic--crown');
        rb.appendChild(document.createTextNode(t('rank.' + rk)));
      } else { rb.textContent = t('rank.' + rk); }
      $('resultRank').querySelector('span').textContent = t('rank.' + rk + '.quip');
      $('resultRank').classList.toggle('is-gold', perfect);
    }
    $('result').classList.toggle('is-perfect', perfect);
    $('result').classList.toggle('is-fresh', !!S.fresh);
    $('nextBtn').innerHTML = Chars.icon('next') + '<span></span>';
    $('nextBtn').querySelector('span').textContent = t(base ? 'btn.nextBase' : daily && !past ? 'btn.base' : 'btn.today');
    $('nextBtn').classList.toggle('mm-btn--ghost', daily || base);
    nx.hidden = !d;
    if (d) {
      var tickLeft = function () {
        var n = Date.now(), mid = (Math.floor((n + 9 * 3600000) / DAY_MS) + 1) * DAY_MS - 9 * 3600000;
        nx.textContent = t('result.next', { left: fmtLeft(mid - n) });
      };
      tickLeft(); S.countdown = window.setInterval(tickLeft, 1000);
    }
    var dare = /^\d{1,2}$/.test(new URLSearchParams(window.location.search).get('t') || '') ? Number(new URLSearchParams(window.location.search).get('t')) : 0;
    renderRules();
    emit('result', { info: daily || base ? shareInfo(shareParts().url) : null, dare: dare > S.st.turns && !base ? 0 : dare, fresh: !!S.fresh, perfect: perfect });
    S.fresh = false;
  }

  /* ---------- 온보딩 (연습 1: 당기기 2탭 → 연습 2: 밀기 4탭) ---------- */

  /* 처음 안내: 지금 눌러야 할 칸에 노란 반짝이 — 내 말 차례면 내 말, 대상 차례면 그 친구 */
  function flagTut() {
    var h = S.puzzle.hintPath && S.puzzle.hintPath[0];
    if (!h || !S.st) { return; }
    var id = S.ally ? (S.target ? '' : h.t) : h.u;
    var a = id && S.st.units[id];
    if (a) { flagHint([[a.r, a.c]]); }
  }
  function skipTut() {
    track('tutorial_end', { app: APP, app_id: APP, how: 'skip' });
    prog.tut = 1; saveProg(); S.tut = 0;
    if (S.mode === 'tutorial') { route(); return; }
    clearPick(); render(); defaultSay();
  }

  /* ---------- 판 시작·진입 ---------- */

  function start(puzzle, mode, tut, quiet) {
    S.run += 1;
    window.clearInterval(S.countdown);
    S.puzzle = puzzle; S.mode = mode; S.over = null; S.busy = false; S.saves = []; S.combo = 0; S.fresh = false; S.perfect = false; emit('start');
    S.undos = 0; S.hints = 0; S.hurt = false; S.elapsed = 0; S.since = 0; S.tut = tut ? 2 : 0; S.lesson = tut ? (puzzle === PUSH_LESSON ? 2 : 1) : 0;
    rulesOpen = false;
    S.maxHp = {};
    puzzle.units.forEach(function (u) { S.maxHp[u.id] = u.hp || 1; });
    S.st = E.create(puzzle);
    S.pool = null; S.skill = null;
    if (mode === 'base') {
      /* 공유받은 기본 판(?b=)은 그 판의 자리로 열고, 내 진행(prog.base)은 건드리지 않는다 */
      var bi = S.baseIdx != null ? S.baseIdx : prog.base;
      S.baseNo = bi + 1;
      S.pool = bi === 0 ? ['shove'] : E.POOL[S.st.allies];
      S.skill = E.skillFor(S.st, S.pool);
    }
    clearPick();
    Gate.resetRound(APP);
    P.gameplayStart();
    var gone = $('result').contains(document.activeElement);
    $('result').hidden = true; $('lose').hidden = true; $('play').hidden = false;
    var run = tut || quiet ? null : loadRun(puzzle, mode);
    if (run) {
      try {
        S.st = run.st; S.saves = run.saves; S.skill = run.skill || S.skill; S.hurt = !!run.hurt;
        S.undos = run.undos || 0; S.hints = run.hints || 0; S.elapsed = run.elapsed || 0;
      } catch (e) { run = null; }
    }
    var drawOk = false;
    try { buildGrid(); render(); defaultSay(); drawOk = true; } catch (e) { drawOk = false; }
    if (!drawOk) {
      /* 복원한 판이 화면을 못 그리면 그 판을 버리고 새 판으로 — 빈 판에서 멈추지 않는다 */
      run = null; clearRun();
      S.st = E.create(puzzle); S.saves = []; S.undos = 0; S.hints = 0; S.hurt = false; S.skill = S.pool ? E.skillFor(S.st, S.pool) : null;
      buildGrid(); render(); defaultSay();
    }
    if (run && run.over === 'lose') {
      S.over = 'lose'; S.cause = run.cause; P.gameplayStop(); render(); showLose();
    }
    if (gone && !(run && run.over === 'lose')) { focusBoard(); }   /* 결과 화면 버튼이 사라지면 키보드 초점을 판으로 */
    /* v1.5.1 버티기 판을 처음 만나면 「모두 보내기」와 다르다는 걸 한 번만 */
    if (!tut && !quiet && mode !== 'base' && S.st.goal === 'survive' && !prog.surv) {
      prog.surv = 1; saveProg(); say(t('tip.survive', { n: S.st.turns }), true);
    }
    if (S.lesson === 1) {
      /* 당기기 2탭: 말과 친구를 미리 골라 두고 「당기기」→「이대로 확정」만 누른다 */
      var h = puzzle.hintPath[0];
      S.ally = h.u; S.target = h.t; S.tut = 3; render(); defaultSay(); flagTut();
    } else if (S.lesson === 2) { flagTut(); }
    if (!quiet) { track('game_start', { app: APP, mode: mode }); }
  }

  /* 처음 3판은 말 1개, 그다음부터 1개·2개 번갈아 */
  function orderBases(list) {
    var by = function (n) { return list.filter(function (b) { return b.units.filter(function (u) { return E.isAlly(u.id); }).length === n; }); };
    var one = by(1), pair = by(2), out = one.splice(0, 3);
    while (one.length || pair.length) {
      if (one.length) { out.push(one.shift()); }
      if (pair.length) { out.push(pair.shift()); }
    }
    return out;
  }
  function startBase(idx) {
    hideBanner();
    S.baseIdx = idx == null ? null : idx;
    start(S.bases[idx == null ? prog.base % S.bases.length : idx], 'base');
  }
  /* 주소의 d·b·t를 지우고 오늘로 돌아간다(새로 불러오지 않음) */
  function clearLink() {
    var u = new URL(window.location.href);
    ['d', 'b', 't'].forEach(function (k) { u.searchParams.delete(k); });
    try { window.history.replaceState(null, '', u.toString()); } catch (e) { /* 주소를 못 고쳐도 판은 계속 */ }
  }
  function goToday() { clearLink(); route(); }

  /* 문구는 함수로 받는다: 언어를 바꾸면 같은 안내를 다시 그린다 */
  function banner(msg, label, fn) {
    S.banner = [msg, label, fn];
    $('banner').hidden = false;
    $('bannerMsg').textContent = msg();
    $('bannerBtn').hidden = !label; $('bannerBtn').textContent = label ? label() : ''; $('bannerBtn').onclick = fn || null;
  }
  function tr(key, vars) { return function () { return t(key, vars); }; }
  function hideBanner() { $('banner').hidden = true; }

  function route() {
    S.now = Date.now();
    hideBanner();
    var q = new URLSearchParams(window.location.search);
    var today = Kit.dayKeyKST(S.now), d = q.get('d'), bid = q.get('b');
    /* 도전 링크의 t는 친구가 쓴 턴 수. 숫자가 아니면 무시하고, 다른 안내가 없을 때만 한 줄 띄운다 */
    var dare = /^\d{1,2}$/.test(q.get('t') || '') ? Number(q.get('t')) : 0;
    var dareLine = function () { if (dare > 0 && $('banner').hidden) { banner(tr('banner.dare', { n: dare })); } };
    if (!S.pack) {
      $('play').hidden = true; $('result').hidden = true;
      banner(tr('banner.load'), tr('btn.retry'), init);
      return;
    }
    var p = S.pack.byDate[today], first = !prog.tut && !log.plays();
    /* 처음 온 사람은 공유 주소로 와도 안내 판부터. 안내가 끝나면 같은 주소로 다시 골라 그 판이 열린다 */
    if (first) {
      start(S.pack.byId[TUTORIAL], 'tutorial', true);
      /* v1.5.0 도전 링크로 처음 온 사람도 안내 중에 친구 숫자를 본다 */
      if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today && !S.pack.byDate[d]) { banner(tr('banner.pastTut')); }
      else if (dare > 0) { banner(tr('banner.dareTut', { n: dare })); }
      return;
    }
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today) {
      /* v1.3.0 지난 날짜 주소: 팩에 있는 날이면 그 판을 연습으로 연다(기록·연속에는 넣지 않음). 없으면 이유 한 줄과 오늘 버튼 */
      if (!S.pack.byDate[d]) {
        $('play').hidden = true; $('result').hidden = true;
        banner(tr('banner.past'), tr('btn.today'), goToday);
        return;
      }
      S.pastDate = d; S.pastWon = null;
      start(S.pack.byDate[d], 'past');
      if (S.st && dare > S.st.turns) { dare = 0; }  /* 1223-34 (소피 P3) 손으로 고친 주소의 턴 수가 판의 턴 수보다 크면 보이지 않음 */
      banner(dare ? tr('banner.pastDare', { n: dare }) : tr('banner.pastOpen'), tr('btn.today'), goToday);
      return;
    }
    if (bid) {
      var bi = -1;
      S.bases.forEach(function (b, i) { if (bi < 0 && b.id === bid) { bi = i; } });
      if (bi >= 0) { startBase(bi); return; }
    }
    var lost = !!bid;
    if (!p) { startBase(); banner(function () { return lost ? t('banner.lost') + ' · ' + t('banner.out') : t('banner.out'); }); return; }
    if (log.daily(S.now).done) {
      start(p, 'daily', false, true);
      if (S.st && dare > S.st.turns) { dare = 0; }
      S.over = 'win'; S.hints = log.daily(S.now).hints; S.won = S.won || loadWon();
      /* 친구 링크로 왔으면 결과 카드의 「친구 N턴 vs 나 M턴」 줄(share.js)이 비교해 준다 */
      showResult();
      return;
    }
    start(p, 'daily');
    if (S.st && dare > S.st.turns) { dare = 0; }
    var si = log.streakInfo(S.now);
    if (si.state === 'restorable' && Gate.available(APP, 'streak_restore', 1)) {
      banner(tr('banner.streak', { n: si.count }), tr('ad.streak'), function () {
        offer('streak_restore', 1, 'ad.streakGive', function () { log.restoreStreak(S.now); hideBanner(); renderStat(); });
      });
    } else if (lost) { banner(tr('banner.lostToday')); }
    dareLine();
  }

  function getJson(name, version, key) {
    return fetch(name + '?v=' + VER, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) { throw new Error(name); }
      return r.json();
    }).then(function (d) {
      if (d.version !== version || d.v !== 1 || !Array.isArray(d[key])) { throw new Error(name); }
      return d;
    });
  }
  function init() {
    if (!S.pack) { S.loading = true; $('play').hidden = true; $('result').hidden = true; banner(tr('banner.loading')); }
    Promise.all([getJson('puzzles.json', PACK_V, 'puzzles'), getJson('boards.json', BASE_V, 'boards')]).then(function (r) {
      var byId = {}, byDate = {};
      r[0].puzzles.forEach(function (p) { byId[p.id] = p; });
      r[0].daily.forEach(function (x) { byDate[x.date] = byId[x.id]; });
      S.pack = { byId: byId, byDate: byDate };
      S.bases = orderBases(r[1].boards);
    }, function () { S.pack = null; track('load_error', { app_id: APP }); }).then(function () { S.loading = false; route(); });
  }

  /* ---------- 이벤트 ---------- */

  $('goBtn').addEventListener('click', function () { commit(S.act); });
  $('undoBtn').addEventListener('click', undo);
  $('waitBtn').addEventListener('click', function () { commit(E.WAIT); });
  $('thirdBtn').addEventListener('click', third);
  $('restartBtn').addEventListener('click', restart);
  $('skipBtn').addEventListener('click', skipTut);
  $('loseUndo').addEventListener('click', onLoseUndo);
  $('loseRestart').addEventListener('click', restart);
  $('sndBtn').addEventListener('click', toggleSound);
  var helpClock = false;
  $('helpBtn').addEventListener('click', function () { helpClock = !!S.since; clockOff(); $('helpDlg').showModal(); });
  $('ruleOk').addEventListener('click', function () { prog.rules = 1; rulesOpen = false; saveProg(); renderRules(); play('pick'); focusBoard(); });
  $('rulesAgain').addEventListener('click', function () {
    if ($('helpDlg').open) { $('helpDlg').close(); }
    rulesOpen = true; renderRules(); window.scrollTo(0, 0);
  });
  $('helpDlg').addEventListener('close', function () { if (helpClock) { clockOn(); } });
  $('helpDlg').addEventListener('click', function (e) { if (e.target === this) { this.close(); } });
  var albumClock = false;
  document.addEventListener('pushover:pause', function () { albumClock = !!S.since; clockOff(); });
  document.addEventListener('pushover:resume', function () { if (albumClock) { clockOn(); } });
  renderSound();
  var duo = Chars.svg('her') + '<b>♥</b>' + Chars.svg('him', true);
  $('duo').innerHTML = duo; $('resultDuo').innerHTML = Chars.svg('her', true) + Chars.svg('him');
  $('retryBtn').addEventListener('click', retry);
  $('nextBtn').addEventListener('click', function () {
    if (S.mode === 'tutorial') { route(); return; }
    if (S.mode === 'past') { goToday(); return; }
    /* 공유받은 판을 마치면 내 진행 순서로 돌아간다(내 판 번호는 올리지 않음) */
    if (S.mode === 'base' && S.baseIdx != null) { clearLink(); startBase(); return; }
    if (S.mode === 'base') { prog.base += 1; saveProg(); }
    startBase();
  });
  $('againTut').addEventListener('click', function () {
    if (!S.pack) { return; }
    hideBanner();
    start(S.pack.byId[TUTORIAL], 'tutorial', true);
    window.scrollTo(0, 0);
  });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !S.st || $('play').hidden || document.querySelector('dialog[open]')) { return; }
    if (e.key === 'Escape') {
      /* v1.18.0: Esc는 규칙 카드 → 고른 말 순서로 한 단계씩 닫고 판으로 초점을 돌린다 */
      if (!$('ruleCard').hidden) { prog.rules = 1; rulesOpen = false; saveProg(); renderRules(); focusBoard(); return; }
      if (S.ally && !S.busy && !S.over) { clearPick(); if (S.tut) { S.tut = 2; } render(); defaultSay(); }
    }
    else if (e.key === 'z' || e.key === 'Z') { undo(); }
  });
  function relang() {
    if (!$('banner').hidden && S.banner) { banner.apply(null, S.banner); }
    if (S.loading || !S.st) { return; }
    if (!$('result').hidden) { showResult(); return; }
    if (S.busy) { wait(800, relang); return; }   /* 말이 움직이는 중이면 끝난 뒤에 */
    buildGrid(); render(); defaultSay();
    if (S.tut) { flagTut(); }
    if (S.over === 'lose') { sayLose(); renderLose(); }  /* 언어를 바꿔도 진 이유가 남게 */
  }
  document.addEventListener('monomint:langchange', relang);

  /* QA용 읽기 전용 손잡이 */
  window.PushoverDebug = { state: function () { return S; }, orderBases: orderBases };

  init();
})();
