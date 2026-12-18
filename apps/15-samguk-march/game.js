/* MonoMint · NO.15 삼국 대행진 — Game (v1.1.0)
   Screens: start (stage map + 5-slot line-up) → line-up / codex → battle →
   result. The battle itself is engine.js (pure, also run by the node balance
   test); this file draws it on one <canvas> and wires the buttons.

   Pixel units come from units.js: each one is a 24×24 grid drawn by hand,
   placed on a 34×28 frame (idle / walk / attack). Everything is drawn with
   image smoothing off at two CSS pixels per art pixel, so a hero is about
   48 px tall at 390 px wide. Since v1.1.0 the battle is upright: enemy
   castle on top, yours at the bottom, with hit sparks, skill rings, screen
   shake, lunges, hurt flashes and falls drawn on top of the engine events.

   Record: localStorage 'monomint.samguk.v1' (line-up, best stars, mute).
   KO/EN: every dynamic string goes through the shared switch. */
(function () {
  'use strict';

  var U = window.SamgukUnits;
  var E = window.SamgukEngine;
  var A = window.SamgukAudio || null;
  if (!U || !E) return;

  var I18N = window.MonoMintI18n || null;
  function t(key, vars) {
    var s;
    if (I18N) s = I18N.t(key, vars);
    else {
      var d = window.MM_I18N && window.MM_I18N.ko;
      s = (d && d[key] != null) ? d[key] : key;
    }
    if (vars) {
      s = String(s).replace(/\{(\w+)\}/g, function (m, k) {
        return (vars[k] === undefined || vars[k] === null) ? m : String(vars[k]);
      });
    }
    return s;
  }
  function lang() { return (I18N && I18N.lang === 'en') ? 'en' : 'ko'; }
  function nm(d) { return lang() === 'en' ? d.en : d.ko; }
  function lbl(o) { return lang() === 'en' ? o.en : o.ko; }

  var $ = function (id) { return document.getElementById(id); };
  var app = $('app');
  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- stages (plan: 1 Wei soldiers + Xu Chu, 2 Wu, 3 Wei main army) ---------- */
  var STAGES = [
    { n: 1, nation: 'wei', theirs: ['spear', 'archer', 'cavalry', 'xuchu', 'xiahoudun'], foodMul: 0.8, enemyCastle: 2400 },
    { n: 2, nation: 'wu', theirs: ['spear', 'archer', 'ganning', 'taishici', 'zhouyu'], foodMul: 0.95, enemyCastle: 3000 },
    { n: 3, nation: 'wei', theirs: ['spear', 'archer', 'zhangliao', 'caocao', 'simayi'], foodMul: 1.0, enemyCastle: 3000 }
  ];
  var DEFAULT_TEAM = ['guanyu', 'zhangfei', 'zhaoyun', 'spear', 'archer'];

  /* ---------- record ---------- */
  var STORE = 'monomint.samguk.v1';
  function loadRec() {
    var r = null;
    try { r = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { r = null; }
    if (!r || typeof r !== 'object') r = {};
    var team = Array.isArray(r.team) ? r.team.filter(function (id, i, a) { return U.BY_ID[id] && a.indexOf(id) === i; }) : [];
    if (team.length !== 5) team = DEFAULT_TEAM.slice();
    var stars = r.stars && typeof r.stars === 'object' ? r.stars : {};
    return { team: team, stars: { 1: +stars[1] || 0, 2: +stars[2] || 0, 3: +stars[3] || 0 },
      muted: !!r.muted, plays: +r.plays || 0, wins: +r.wins || 0 };
  }
  var rec = loadRec();
  function saveRec() { try { localStorage.setItem(STORE, JSON.stringify(rec)); } catch (e) { /* private mode: play on */ } }
  function unlocked(n) { return n === 1 || rec.stars[n - 1] > 0; }

  var stageSel = 1;
  for (var si = 3; si >= 1; si--) if (unlocked(si) && !rec.stars[si]) { stageSel = si; break; }

  /* ---------- pixel sprites ---------- */
  var FW = U.FRAME_W, FH = U.FRAME_H;   // 34 × 28
  var frameCache = {};
  function frames(id, nation) {
    var key = id + '|' + nation;
    if (!frameCache[key]) frameCache[key] = U.buildFrames(U.BY_ID[id], nation);
    return frameCache[key];
  }
  var spriteCache = {};
  /* one frame as an offscreen canvas at `px` device pixels per art pixel */
  function sprite(id, nation, kind, flip, px) {
    var key = id + '|' + nation + '|' + kind + '|' + (flip ? 1 : 0) + '|' + px;
    var c = spriteCache[key];
    if (c) return c;
    var fr = frames(id, nation)[kind];
    c = document.createElement('canvas');
    c.width = FW * px; c.height = FH * px;
    var g = c.getContext('2d');
    for (var y = 0; y < fr.length; y++) {
      var row = fr[y];
      for (var x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        g.fillStyle = row[x];
        g.fillRect((flip ? FW - 1 - x : x) * px, y * px, px, px);
      }
    }
    spriteCache[key] = c;
    return c;
  }
  function dpr() { return Math.max(1, Math.min(3, window.devicePixelRatio || 1)); }
  /* a DOM canvas 68×56 CSS px showing one unit */
  function unitCanvas(id, nation, kind, flip, cssPx) {
    var css = cssPx || 2;
    var px = Math.max(1, Math.round(css * dpr()));
    var c = document.createElement('canvas');
    c.width = FW * px; c.height = FH * px;
    c.style.width = (FW * css) + 'px';
    c.style.height = (FH * css) + 'px';
    c.setAttribute('aria-hidden', 'true');
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(sprite(id, nation, kind, flip, px), 0, 0);
    return c;
  }
  function natOf(id, team) {
    var d = U.BY_ID[id];
    return d.nation === 'any' ? E.soldierNation(team || rec.team, 'shu') : d.nation;
  }

  /* ---------- screens ---------- */
  var screens = { start: $('startScreen'), roster: $('rosterScreen'), play: $('playScreen'), result: $('resultPanel') };
  var current = 'start';
  function show(name) {
    current = name;
    for (var k in screens) screens[k].hidden = k !== name;
    app.classList.toggle('is-play', name === 'play');
    if (name === 'start') { renderStart(); startMap(); } else stopMap();
    window.scrollTo(0, 0);
  }

  /* ---------- sound ---------- */
  var soundBtn = $('soundBtn');
  function reflectSound() {
    if (A) A.setMuted(rec.muted);
    soundBtn.classList.toggle('is-muted', rec.muted);
    soundBtn.setAttribute('aria-pressed', rec.muted ? 'false' : 'true');
    soundBtn.setAttribute('aria-label', t(rec.muted ? 'a11y.soundOn' : 'a11y.soundOff'));
  }
  soundBtn.addEventListener('click', function () { rec.muted = !rec.muted; saveRec(); reflectSound(); if (A && !rec.muted) A.unlock(); });
  function sfx(name, arg) { if (A && !rec.muted && A[name]) A[name](arg); }

  /* ---------- start ---------- */
  function starText(n) { var s = ''; for (var i = 1; i <= 3; i++) s += i <= n ? '★' : '☆'; return s; }

  function renderSlots(box, team, onTap) {
    box.textContent = '';
    for (var i = 0; i < 5; i++) {
      var id = team[i];
      var b = document.createElement('button');
      b.type = 'button';
      if (id) {
        var d = U.BY_ID[id];
        b.className = 'slot nat-' + d.nation;
        b.appendChild(unitCanvas(id, natOf(id, team), 'idle', true));
        var s = document.createElement('b'); s.textContent = nm(d); b.appendChild(s);
        b.setAttribute('aria-label', t('a11y.slot', { n: i + 1, name: nm(d) }));
      } else {
        b.className = 'slot slot--empty';
        b.textContent = '+';
        b.setAttribute('aria-label', t('a11y.slotEmpty', { n: i + 1 }));
      }
      (function (idx) { b.addEventListener('click', function () { onTap(idx); }); })(i);
      box.appendChild(b);
    }
  }

  function renderStart() {
    var list = $('stageList');
    list.textContent = '';
    STAGES.forEach(function (st) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stage-btn' + (st.n === stageSel ? ' is-on' : '');
      var open = unlocked(st.n);
      b.disabled = !open;
      b.setAttribute('aria-pressed', st.n === stageSel ? 'true' : 'false');
      var name = t('stage.' + st.n);
      var state = open ? starText(rec.stars[st.n]) : t('locked');
      var bt = document.createElement('b'); bt.textContent = st.n + ' ' + name; b.appendChild(bt);
      var bs = document.createElement('span'); bs.textContent = state; b.appendChild(bs);
      b.setAttribute('aria-label', t('a11y.stage', { n: st.n, name: name, state: open ? (rec.stars[st.n] + '/3') : t('locked') }));
      b.addEventListener('click', function () { if (!open) return; stageSel = st.n; renderStart(); });
      list.appendChild(b);
    });
    var allClear = rec.stars[1] && rec.stars[2] && rec.stars[3];
    $('mapNext').textContent = allClear && stageSel === 3 && rec.stars[3] === 3 ? t('allClear')
      : t('next', { n: stageSel, name: t('stage.' + stageSel + '.foe') });
    renderSlots($('teamSlots'), rec.team, function () { openRoster(); });
  }

  /* the little marching scene on the map card */
  var mapRaf = 0, mapT = 0, mapLast = 0;
  var mapCv = $('mapScene');
  function drawMap(dt) {
    var css = mapCv.clientWidth || 358;
    var k = dpr();
    var w = Math.round(css * k), h = Math.round(css * 150 / 358 * k);
    if (mapCv.width !== w || mapCv.height !== h) { mapCv.width = w; mapCv.height = h; }
    var g = mapCv.getContext('2d');
    g.imageSmoothingEnabled = false;
    var s = w / 358;
    g.fillStyle = '#CFE3F0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#C9B27C'; g.fillRect(0, Math.round(92 * s), w, h);
    g.fillStyle = '#B79C63'; g.fillRect(0, Math.round(92 * s), w, Math.max(1, Math.round(2 * s)));
    /* far castles */
    g.fillStyle = '#7A3B2E'; g.fillRect(0, Math.round(46 * s), Math.round(34 * s), Math.round(48 * s));
    g.fillStyle = '#3F6E8C'; g.fillRect(w - Math.round(34 * s), Math.round(46 * s), Math.round(34 * s), Math.round(48 * s));
    mapT += dt;
    var px = Math.max(1, Math.round(2 * s));
    var team = rec.team;
    for (var i = 0; i < team.length; i++) {
      var id = team[i];
      var x = 300 - i * 46 - (REDUCED ? 0 : (mapT * 12) % 46);
      var kind = (!REDUCED && Math.floor(mapT * 4 + i) % 2) ? 'walk' : 'idle';
      g.drawImage(sprite(id, natOf(id, team), kind, true, px), Math.round((x - 17) * s), Math.round(88 * s) - FH * px + Math.round(8 * s));
    }
    var foes = STAGES[stageSel - 1].theirs;
    for (var j = 0; j < 2; j++) {
      var fid = foes[foes.length - 1 - j];
      var fx = 52 + j * 44 + (REDUCED ? 0 : (mapT * 8) % 20);
      var fk = (!REDUCED && Math.floor(mapT * 4 + j) % 2) ? 'walk' : 'idle';
      g.drawImage(sprite(fid, natOf(fid, foes), fk, false, px), Math.round((fx - 17) * s), Math.round(88 * s) - FH * px + Math.round(8 * s));
    }
  }
  function mapLoop(now) {
    var dt = mapLast ? Math.min(0.1, (now - mapLast) / 1000) : 0;
    mapLast = now;
    drawMap(dt);
    if (!REDUCED) mapRaf = requestAnimationFrame(mapLoop);
  }
  function startMap() { stopMap(); mapLast = 0; mapRaf = requestAnimationFrame(mapLoop); }
  function stopMap() { if (mapRaf) cancelAnimationFrame(mapRaf); mapRaf = 0; }

  $('editBtn').addEventListener('click', function () { openRoster(); });
  $('startBtn').addEventListener('click', function () { startBattle(stageSel); });

  /* ---------- roster / codex ---------- */
  var draft = [], pick = null, rosterNote = '';
  function openRoster() {
    draft = rec.team.slice();
    pick = draft[0] || 'guanyu';
    rosterNote = '';
    show('roster');
    renderRoster();
  }
  function renderRoster() {
    $('slotCount').textContent = draft.length + '/5';
    var bn = E.bonusNation(draft);
    $('rosterHint').textContent = bn ? lbl(U.NATION_BONUS[bn]) : t('rosterHint');
    renderSlots($('rosterSlots'), draft, function (i) { if (draft[i]) { pick = draft[i]; rosterNote = ''; renderRoster(); } });
    var box = $('codex');
    box.textContent = '';
    U.UNITS.forEach(function (d) {
      var b = document.createElement('button');
      b.type = 'button';
      var inTeam = draft.indexOf(d.id) >= 0;
      b.className = 'u-card nat-' + d.nation + (inTeam ? ' is-in' : '') + (pick === d.id ? ' is-pick' : '');
      b.setAttribute('aria-pressed', pick === d.id ? 'true' : 'false');
      b.appendChild(unitCanvas(d.id, d.nation === 'any' ? natOf(d.id, draft.length ? draft : rec.team) : d.nation, 'idle', true));
      var name = document.createElement('b'); name.textContent = nm(d); b.appendChild(name);
      var tier = document.createElement('span');
      tier.className = 'tier tier--' + d.tier;
      tier.textContent = lbl(U.TIERS[d.tier]);
      b.appendChild(tier);
      if (inTeam) {
        var mk = document.createElement('span');
        mk.className = 'in-mark';
        mk.textContent = String(draft.indexOf(d.id) + 1);
        b.appendChild(mk);
      }
      b.setAttribute('aria-label', nm(d) + ', ' + lbl(U.TIERS[d.tier]) + (inTeam ? ', ' + (draft.indexOf(d.id) + 1) : ''));
      b.addEventListener('click', function () { pick = d.id; rosterNote = ''; renderRoster(); });
      box.appendChild(b);
    });
    renderDetail();
  }

  /* bar lengths: against the strongest unit in that stat */
  var MAXS = { hp: 0, atk: 0, range: 0, speed: 0 };
  U.UNITS.forEach(function (d) { MAXS.hp = Math.max(MAXS.hp, d.hp); MAXS.atk = Math.max(MAXS.atk, U.dps(d)); MAXS.range = Math.max(MAXS.range, d.range); MAXS.speed = Math.max(MAXS.speed, d.speed); });

  function renderDetail() {
    var box = $('detail');
    box.textContent = '';
    var d = U.BY_ID[pick];
    if (!d) return;
    var top = document.createElement('div'); top.className = 'd-top';
    top.appendChild(unitCanvas(d.id, d.nation === 'any' ? natOf(d.id, draft) : d.nation, 'attack', true, 3));
    var info = document.createElement('div');
    var h = document.createElement('p'); h.className = 'd-name'; h.textContent = nm(d); info.appendChild(h);
    var meta = document.createElement('p'); meta.className = 'd-meta';
    meta.textContent = [lbl(U.TIERS[d.tier]), d.nation === 'any' ? '' : lbl(U.NATIONS[d.nation]), lbl(U.CLASSES[d.cls])].filter(Boolean).join(' · ');
    info.appendChild(meta);
    var tag = document.createElement('p'); tag.className = 'd-tag'; tag.textContent = lang() === 'en' ? d.tagEn : d.tagKo; info.appendChild(tag);
    top.appendChild(info);
    box.appendChild(top);

    var mv = U.moves(d);
    var moves = document.createElement('p'); moves.className = 'd-moves';
    moves.textContent = t('moves', { main: lbl(U.EFFECT[mv[0]]), sub: mv[1] ? lbl(U.EFFECT[mv[1]]) : '—' });
    box.appendChild(moves);

    var grid = document.createElement('div'); grid.className = 'd-stats';
    function row(label, frac, val) {
      var a = document.createElement('span'); a.textContent = label;
      var bar = document.createElement('i'); var fill = document.createElement('i');
      fill.style.width = Math.max(4, Math.min(100, Math.round(frac * 100))) + '%';
      bar.appendChild(fill);
      var v = document.createElement('b'); v.textContent = val;
      grid.appendChild(a); grid.appendChild(bar); grid.appendChild(v);
    }
    row(t('st.hp'), d.hp / MAXS.hp, String(d.hp));
    row(t('st.atk'), U.dps(d) / MAXS.atk, String(d.atk));
    row(t('st.range'), d.range / MAXS.range, String(d.range));
    row(t('st.speed'), d.speed / MAXS.speed, String(d.speed));
    box.appendChild(grid);

    var line = document.createElement('p'); line.className = 'd-moves';
    line.textContent = t('st.rate') + ' ' + t('sec', { n: d.rate }) + ' · ' + t('st.cost') + ' ' + d.cost + ' · ' + t('st.cd') + ' ' + t('sec', { n: d.cd });
    box.appendChild(line);

    var strong = Object.keys(U.COUNTER[d.cls] || {}).map(function (c) { return lbl(U.CLASSES[c]); });
    var cl = document.createElement('p'); cl.className = 'd-moves';
    cl.textContent = strong.length ? t('counterLine', { cls: lbl(U.CLASSES[d.cls]), strong: strong.join(', ') }) : t('counterNone', { cls: lbl(U.CLASSES[d.cls]) });
    box.appendChild(cl);

    var inTeam = draft.indexOf(d.id) >= 0;
    var act = document.createElement('button');
    act.type = 'button';
    act.className = 'd-act' + (inTeam ? ' is-remove' : '');
    act.textContent = t(inTeam ? 'remove' : 'add');
    act.addEventListener('click', function () {
      var i = draft.indexOf(d.id);
      if (i >= 0) { draft.splice(i, 1); rosterNote = ''; }
      else if (draft.length >= 5) { rosterNote = t('full'); }
      else { draft.push(d.id); rosterNote = ''; }
      renderRoster();
    });
    box.appendChild(act);
    if (rosterNote) { var n = document.createElement('p'); n.className = 'd-note'; n.textContent = rosterNote; box.appendChild(n); }
  }
  function closeRoster(save) {
    if (save) {
      if (draft.length !== 5) { rosterNote = t('needFive'); renderDetail(); return; }
      rec.team = draft.slice(); saveRec();
    }
    show('start');
  }
  $('rosterDone').addEventListener('click', function () { closeRoster(true); });
  $('rosterBack').addEventListener('click', function () { if (draft.length === 5) { rec.team = draft.slice(); saveRec(); } show('start'); });

  /* ---------- battle ----------
     v1.1.0 portrait field: the enemy castle is on top, yours at the bottom,
     and your units march up. The engine's lane (x 0..390) is only drawn
     differently: engine x maps straight onto the screen's y between the two
     castle fronts, so range, speed and every balance number stay the same
     and only look stretched along the longer lane. The five sub-lanes the
     engine already rolls become five columns side by side. */
  var field = $('field');
  var fg = field.getContext('2d');
  var LW = 390, LH = 520;          // logical size; LH follows the CSS box
  var CT = 92;                     // depth of each castle at the two ends
  var LANE_X = [87, 141, 195, 249, 303];
  var battle = null, stage = null, raf = 0, last = 0, acc = 0, paused = false, seedOverride = 0;
  var fx = [], parts = [], shake = 0, shakeAmp = 0, flash = 0, hitCastle = [0, 0], smokeT = 0;
  var deployBtns = [], lastUi = {};
  var STEP = 1 / 30;
  var PART_MAX = REDUCED ? 40 : 150;
  var GOLD = '#F0C040';

  function trackY(x) {
    var a = E.LEFT_FRONT, b = E.RIGHT_FRONT;
    return CT + (x - a) / (b - a) * (LH - 2 * CT);
  }
  function trackK() { return (LH - 2 * CT) / (E.RIGHT_FRONT - E.LEFT_FRONT); }
  function laneX(lane, uid) { return LANE_X[lane] + (uid ? ((uid * 37) % 11) - 5 : 0); }

  function startBattle(n) {
    stage = STAGES[n - 1];
    stageSel = n;
    var seed = seedOverride || (Date.now() & 0x7fffffff);
    battle = new E.Battle({ seed: seed, mine: rec.team.slice(), theirs: stage.theirs, enemyNation: stage.nation,
      enemyFoodMul: stage.foodMul, enemyCastle: stage.enemyCastle });
    fx = []; parts = []; shake = 0; shakeAmp = 0; flash = 0; hitCastle = [0, 0]; smokeT = 0; acc = 0; last = 0; paused = false; lastUi = {};
    $('pauseOv').hidden = true;
    $('stageName').textContent = n + '. ' + t('stage.' + n);
    var bn = battle.sides[0].bonus;
    $('bonusLine').textContent = bn ? lbl(U.NATION_BONUS[bn]) : '';
    buildDeploy();
    show('play');
    sizeField();
    sfx('march');
    loopStart();
  }

  function buildDeploy() {
    var row = $('deployRow');
    row.textContent = '';
    deployBtns = [];
    battle.sides[0].slots.forEach(function (sl, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'd-btn nat-' + sl.def.nation;
      b.appendChild(unitCanvas(sl.id, sl.nation, 'idle', true));
      var cost = document.createElement('b'); cost.textContent = String(sl.def.cost); b.appendChild(cost);
      var wait = document.createElement('span'); wait.className = 'wait'; wait.hidden = true; b.appendChild(wait);
      var bar = document.createElement('i'); bar.className = 'cdbar'; b.appendChild(bar);
      b.addEventListener('click', function () { tryDeploy(i); });
      row.appendChild(b);
      deployBtns.push({ el: b, wait: wait, bar: bar, key: '' });
    });
  }

  function tryDeploy(i) {
    if (!battle || battle.over || paused) return;
    var u = battle.deploy(0, i);
    if (u) {
      sfx('deploy', u.def.tier === 'legend'); say(t('a11y.sent', { name: nm(u.def) }));
      var el = deployBtns[i] && deployBtns[i].el;
      if (el && !REDUCED) { el.classList.remove('is-go'); void el.offsetWidth; el.classList.add('is-go'); }
    }
    else sfx('no');
    updateUi(true);
  }
  $('farmBtn').addEventListener('click', function () {
    if (!battle || paused) return;
    if (battle.upgradeFarm(0)) sfx('farm'); else sfx('no');
    updateUi(true);
  });
  $('cannonBtn').addEventListener('click', function () {
    if (!battle || paused) return;
    if (battle.fireCannon(0)) say(t('a11y.cannon')); else sfx('no');
    updateUi(true);
  });

  var liveLast = 0;
  function say(s) {
    var now = Date.now();
    if (now - liveLast < 1200) return;
    liveLast = now;
    $('liveText').textContent = s;
  }

  function setPaused(p) {
    if (!battle || battle.over) return;
    paused = p;
    $('pauseOv').hidden = !p;
    if (p) loopStop(); else loopStart();
  }
  $('pauseBtn').addEventListener('click', function () { setPaused(!paused); });
  $('resumeBtn').addEventListener('click', function () { setPaused(false); });
  $('quitBtn').addEventListener('click', function () {
    if (!battle) return;
    battle.finish(1, 'quit');
    paused = false;
    $('pauseOv').hidden = true;
    endBattle();
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && current === 'play' && battle && !battle.over) setPaused(true); });

  document.addEventListener('keydown', function (e) {
    if (current !== 'play' || e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (k >= '1' && k <= '5') { tryDeploy(+k - 1); e.preventDefault(); }
    else if (k === 'f' || k === 'F') { $('farmBtn').click(); e.preventDefault(); }
    else if (k === 'c' || k === 'C') { $('cannonBtn').click(); e.preventDefault(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') { setPaused(!paused); e.preventDefault(); }
  });

  function loopStart() { loopStop(); last = 0; raf = requestAnimationFrame(frame); }
  function loopStop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function frame(now) {
    raf = 0;
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    advance(dt);
    draw();
    if (battle && !battle.over && !paused && current === 'play') raf = requestAnimationFrame(frame);
  }
  function advance(dt) {
    if (!battle || battle.over || paused) return;
    acc += dt;
    while (acc >= STEP && !battle.over) {
      battle.step(STEP);
      acc -= STEP;
      eat(battle.events);
      battle.events.length = 0;
      ageFx(STEP);
    }
    updateUi(false);
    if (battle.over) endBattle();
  }

  /* ---------- effects: engine events → things to see and hear ---------- */
  function burst(x, y, n, colors, spd, up, grav) {
    if (REDUCED) n = Math.min(n, 2);
    for (var i = 0; i < n && parts.length < PART_MAX; i++) {
      var a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.8);
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up || 0), g: grav === undefined ? 260 : grav,
        t: 0, life: 0.3 + Math.random() * 0.3, c: colors[i % colors.length], sz: 2 + Math.floor(Math.random() * 3) });
    }
  }
  function kick(time, amp) {
    if (REDUCED) return;
    shake = Math.max(shake, time);
    shakeAmp = Math.max(shake > 0 ? shakeAmp : 0, amp);
  }
  function fxAdd(o) { if (fx.length < 80) { o.t = 0; fx.push(o); } }

  function eat(evs) {
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.k === 'hit') {
        var hx = laneX(e.lane, e.uid), hy = trackY(e.x) - 24;
        fxAdd({ k: 'num', x: hx, y: hy - 30, n: e.n, life: 0.7, side: e.side, big: e.n >= 60 });
        fxAdd({ k: 'spark', x: hx, y: hy, life: 0.16 });
        burst(hx, hy, 4, e.side === 0 ? ['#FFB3A8', '#FFFFFF'] : ['#FFE27A', '#FFFFFF'], 90);
        sfx('hit');
      } else if (e.k === 'heal') {
        var lx = laneX(e.lane), ly = trackY(e.x) - 30;
        fxAdd({ k: 'heal', x: lx, y: ly - 26, n: e.n, life: 0.8 });
        burst(lx, ly, 3, ['#9AF0B0', '#E8FFE8'], 40, 60, -40);
      } else if (e.k === 'area') {
        var ay = trackY(e.x) - 8;
        fxAdd({ k: 'ring', y: ay, r: e.r, fire: e.fire, life: 0.45 });
        for (var b = 0; b < 3; b++) burst(LANE_X[1 + b], ay, 3, e.fire ? ['#FF8A2A', '#FFD24A', '#C8473A'] : ['#FFD24A', '#FFFFFF'], 120, 60);
        kick(0.12, 2);
        sfx('boom');
      } else if (e.k === 'swing') {
        fxAdd({ k: 'slash', x: laneX(e.lane), y: trackY(e.x) - 26, dir: e.side === 0 ? -1 : 1, life: 0.18 });
        sfx('swing');
      } else if (e.k === 'shot') {
        sfx('shoot', e.orb);
      } else if (e.k === 'stun') {
        fxAdd({ k: 'stars', x: laneX(e.lane), y: trackY(e.x) - 58, life: 0.5 });
        sfx('stun');
      } else if (e.k === 'spawn') {
        var sx = laneX(e.lane, e.uid), sy = trackY(e.x);
        burst(sx, sy, 5, ['#E8DCC0', '#C9B27C'], 60, 30, 120);
        var def = U.BY_ID[e.id];
        if (def && def.tier === 'legend') {
          fxAdd({ k: 'pillar', x: sx, y: sy, life: 0.7 });
          burst(sx, sy - 30, 8, [GOLD, '#FFFFFF', '#FFE7A0'], 110, 40, 60);
          kick(0.18, 3);
        }
      } else if (e.k === 'down') {
        var dx = laneX(e.lane, e.uid), dy = trackY(e.x);
        fxAdd({ k: 'soul', x: dx, y: dy - 28, life: 0.9 });
        burst(dx, dy - 6, 6, ['#E8DCC0', '#B8AC94', '#8E8272'], 70, 40, 160);
        sfx('down');
      } else if (e.k === 'castle') {
        fxAdd({ k: 'cnum', side: e.side, n: e.n, life: 0.7 });
        hitCastle[e.side] = 0.18;
        var cy = e.side === 1 ? CT - 6 : LH - CT + 30;
        burst(110 + Math.random() * 170, cy, 5, ['#8E7C62', '#D6C6A6', '#5A4A3C'], 110, 80);
        kick(0.1, 1.5);
        sfx('castle');
      } else if (e.k === 'cannon') {
        flash = 0.25;
        kick(0.4, 6);
        for (var j = 0; j < battle.units.length; j++) {
          var u = battle.units[j];
          if (u.side === e.side) continue;
          var ux = laneX(u.lane, u.uid), uy = trackY(u.x) - 20;
          fxAdd({ k: 'boom', x: ux, y: uy, life: 0.45 });
          burst(ux, uy, 6, ['#FF8A2A', '#FFD24A', '#2B2118'], 150, 60);
        }
        sfx('cannon');
      }
    }
  }

  function ageFx(dt) {
    var i;
    for (i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t >= fx[i].life) fx.splice(i, 1); }
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.t += dt;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (shake > 0) { shake = Math.max(0, shake - dt); if (!shake) shakeAmp = 0; }
    if (flash > 0) flash = Math.max(0, flash - dt);
    hitCastle[0] = Math.max(0, hitCastle[0] - dt);
    hitCastle[1] = Math.max(0, hitCastle[1] - dt);
    if (!battle || REDUCED) return;
    /* smoke from a castle that is losing, glowing trail behind orbs */
    smokeT += dt;
    if (smokeT >= 0.2) {
      smokeT = 0;
      for (var s = 0; s < 2; s++) {
        var sd = battle.sides[s], frac = sd.castle / sd.castleMax;
        if (frac < 0.45 && parts.length < PART_MAX) {
          var top = s === 1;
          parts.push({ x: 150 + Math.random() * 90, y: top ? CT - 60 : LH - CT + 6, vx: (Math.random() - 0.5) * 10, vy: -18,
            g: -6, t: 0, life: 1.4, c: frac < 0.2 ? '#4A4038' : '#8E8478', sz: 5, smoke: true });
        }
      }
    }
    for (i = 0; i < battle.shots.length && parts.length < PART_MAX; i++) {
      var sh = battle.shots[i];
      if (sh.kind !== 'orb') continue;
      parts.push({ x: shotLat(sh) + (Math.random() - 0.5) * 4, y: trackY(sh.x) - 28, vx: 0, vy: 0, g: 0, t: 0, life: 0.25,
        c: sh.fire ? '#FFB060' : '#C9B4EE', sz: 3 });
    }
  }

  function shotLat(p) {
    var from = laneX(p.lane, p.from && p.from.uid);
    var to = p.target ? laneX(p.target.lane, p.target.uid) : 195;
    var span = Math.abs(p.tx - (p.x0 === undefined ? p.x : p.x0)) || 1;
    var f = Math.max(0, Math.min(1, 1 - Math.abs(p.tx - p.x) / span));
    return from + (to - from) * f;
  }

  function sizeField() {
    var cw = field.clientWidth || 390, ch = field.clientHeight || 520;
    var k = dpr();
    LH = Math.max(300, Math.round(ch / cw * LW));
    var w = Math.round(cw * k), h = Math.round(cw * LH / LW * k);
    if (field.width !== w || field.height !== h) { field.width = w; field.height = h; }
  }
  window.addEventListener('resize', function () { if (current === 'play') { sizeField(); draw(); } if (current === 'start') drawMap(0); });

  /* ---------- drawing ---------- */
  var bgCv = null, bgKey = '';
  /* grass, the dirt road and roadside trees: drawn once per size */
  function background(w, h, s) {
    var key = w + 'x' + h;
    if (bgCv && bgKey === key) return bgCv;
    bgCv = bgCv || document.createElement('canvas');
    bgCv.width = w; bgCv.height = h;
    var g = bgCv.getContext('2d');
    function R(x, y, ww, hh, c) { g.fillStyle = c; g.fillRect(Math.round(x * s), Math.round(y * s), Math.max(1, Math.round(ww * s)), Math.max(1, Math.round(hh * s))); }
    var r = E.rng(15);
    R(0, 0, LW, LH, '#8DBF6A');
    for (var i = 0; i < 120; i++) R(r() * LW, r() * LH, 4, 2, i % 3 ? '#7AAE58' : '#A3CF80');
    R(54, 0, 282, LH, '#D9C08A');
    R(54, 0, 3, LH, '#B89C64'); R(333, 0, 3, LH, '#B89C64');
    for (i = 0; i < 90; i++) R(58 + r() * 274, r() * LH, 3, 2, i % 2 ? '#C7AC74' : '#E6D2A2');
    for (var l = 0; l < 5; l++) for (var y = CT + 10; y < LH - CT; y += 28) R(LANE_X[l] - 1, y, 2, 10, 'rgba(160, 128, 80, .28)');
    /* flowers and trees on both roadsides */
    for (i = 0; i < 14; i++) { var fxp = r() < 0.5 ? 6 + r() * 40 : 342 + r() * 40; R(fxp, CT + r() * (LH - 2 * CT), 3, 3, i % 2 ? '#F2D45C' : '#F4F1E8'); }
    for (y = CT + 30; y < LH - CT - 20; y += 74) {
      var tx = [26, 364];
      for (var k = 0; k < 2; k++) {
        var cx = tx[k] + (r() - 0.5) * 8, cy = y + r() * 20;
        R(cx - 2, cy + 6, 4, 10, '#7A5230');
        R(cx - 12, cy - 6, 24, 14, '#3E8A4A'); R(cx - 8, cy - 12, 16, 8, '#4FA05A'); R(cx - 4, cy - 15, 8, 4, '#62B46C');
        R(cx - 12, cy + 6, 24, 2, '#2F6E3A');
      }
    }
    bgKey = key;
    return bgCv;
  }

  /* a walled fort seen from the field: wall, crenellations, side towers,
     a two-roof gatehouse in the middle, banners and lanterns. It cracks,
     loses battlements, smokes and finally burns as its strength drops. */
  function drawFort(g, s, side, frac, ox, oy) {
    var nat = side === 1 ? stage.nation : (battle.sides[0].bonus || E.soldierNation(rec.team, 'shu'));
    var NC = U.NATIONS[nat];
    var top = side === 1;
    var wallTop = top ? CT - 34 : LH - CT + 30;
    var base = top ? CT : LH;
    function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round((x + ox) * s), Math.round((y + oy) * s), Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))); }
    var stone = '#B7A58A', stoneD = '#8E7C62', stoneL = '#D6C6A6', roof = '#34323C', roofL = '#4C4A58', wood = '#A8321F';
    var tt = battle.t;

    /* wall + brick courses */
    R(0, wallTop, LW, base - wallTop, stone);
    for (var yy = wallTop + 8, row = 0; yy < base; yy += 9, row++) {
      R(0, yy, LW, 1, stoneD);
      for (var xx = (row % 2) * 12; xx < LW; xx += 24) R(xx, yy - 8, 1, 8, stoneD);
    }
    R(0, wallTop, LW, 2, stoneL);
    /* battlements: lose some as the fort weakens */
    for (var cx = 0, ci = 0; cx < LW; cx += 18, ci++) {
      if (frac < 0.4 && (ci % 4 === 1 || ci % 7 === 3)) continue;
      R(cx, wallTop - 8, 10, 8, stone); R(cx, wallTop - 8, 10, 2, stoneL);
    }
    /* side towers with small roofs and banners */
    var towers = [8, 332];
    for (var ti = 0; ti < 2; ti++) {
      var tx = towers[ti];
      R(tx, wallTop - 20, 50, base - wallTop + 20, stone);
      R(tx, wallTop - 20, 50, 2, stoneL);
      R(tx + 20, wallTop - 8, 10, 12, '#2B2118');
      R(tx - 4, wallTop - 27, 58, 7, roof); R(tx - 8, wallTop - 31, 6, 6, roof); R(tx + 52, wallTop - 31, 6, 6, roof);
      R(tx + 6, wallTop - 33, 38, 6, roofL);
      /* banner pole + waving flag */
      var poleX = tx + 25, wave = REDUCED ? 0 : Math.round(Math.sin(tt * 5 + ti) * 2);
      R(poleX, wallTop - 56, 2, 24, '#2B2118');
      R(poleX + 2, wallTop - 56, 16 + wave, 10, NC.A);
      R(poleX + 2, wallTop - 47, 16 + wave, 1, NC.a);
      R(poleX + 8, wallTop - 53, 4, 4, NC.L);
    }
    /* gatehouse */
    var gx = 135, gw = 120, gTop = wallTop - 24;
    R(gx, gTop, gw, base - gTop, stoneD);
    R(gx + 6, gTop, gw - 12, 20, '#E8D8B8');
    R(gx + 10, gTop, 6, 20, wood); R(gx + gw - 16, gTop, 6, 20, wood); R(gx + gw / 2 - 3, gTop, 6, 20, wood);
    R(gx + 24, gTop + 6, 14, 8, '#2B2118'); R(gx + gw - 38, gTop + 6, 14, 8, '#2B2118');
    /* lower roof with turned-up eaves */
    R(gx - 16, gTop - 6, gw + 32, 6, roof); R(gx - 22, gTop - 10, 8, 6, roof); R(gx + gw + 14, gTop - 10, 8, 6, roof);
    R(gx - 10, gTop - 8, gw + 20, 2, roofL);
    /* upper hall and roof */
    R(gx + 26, gTop - 20, gw - 52, 14, '#E8D8B8');
    R(gx + 30, gTop - 20, 5, 14, NC.A); R(gx + gw - 35, gTop - 20, 5, 14, NC.A);
    R(gx + gw / 2 - 8, gTop - 17, 16, 9, NC.a); R(gx + gw / 2 - 4, gTop - 15, 8, 5, GOLD);
    R(gx + 12, gTop - 26, gw - 24, 6, roof); R(gx + 6, gTop - 30, 8, 6, roof); R(gx + gw - 14, gTop - 30, 8, 6, roof);
    R(gx + 30, gTop - 31, gw - 60, 5, roofL);
    R(gx + gw / 2 - 3, gTop - 36, 6, 5, GOLD);
    /* gate */
    var gateY = top ? base - 26 : wallTop + 2;
    R(gx + gw / 2 - 15, gateY, 30, 24, '#3A2A1E');
    R(gx + gw / 2 - 11, gateY - 3, 22, 3, '#3A2A1E');
    R(gx + gw / 2 - 1, gateY + 2, 2, 22, '#5A4030');
    for (var st = 0; st < 3; st++) { R(gx + gw / 2 - 10, gateY + 5 + st * 7, 2, 2, GOLD); R(gx + gw / 2 + 8, gateY + 5 + st * 7, 2, 2, GOLD); }
    /* lanterns that sway */
    var sway = REDUCED ? 0 : Math.round(Math.sin(tt * 3) * 1);
    R(gx + 18 + sway, gTop + 22, 8, 10, '#D64032'); R(gx + 20 + sway, gTop + 24, 4, 6, '#FFD24A');
    R(gx + gw - 26 + sway, gTop + 22, 8, 10, '#D64032'); R(gx + gw - 24 + sway, gTop + 24, 4, 6, '#FFD24A');

    /* damage */
    var dark = '#4A3A2C';
    if (frac < 0.7) { R(40, wallTop + 6, 2, 14, dark); R(42, wallTop + 18, 6, 2, dark); R(300, wallTop + 10, 2, 12, dark); }
    if (frac < 0.45) { R(92, wallTop + 4, 3, 18, dark); R(95, wallTop + 20, 8, 2, dark); R(276, wallTop + 2, 3, 20, dark); R(gx + 40, gTop + 2, 2, 12, dark); R(250, base - 14, 14, 4, 'rgba(43, 33, 24, .35)'); }
    if (frac < 0.22) {
      var fl = REDUCED ? 0 : Math.floor(tt * 10) % 3;
      for (var f = 0; f < 3; f++) {
        var fxp = gx + 20 + f * 38;
        R(fxp, gTop - 34 - fl * 2, 8, 10 + fl * 2, '#FF8A2A');
        R(fxp + 2, gTop - 30 - fl, 4, 6 + fl, '#FFD24A');
      }
    }
    /* flash white when hit */
    if (hitCastle[side] > 0) {
      g.globalAlpha = Math.min(0.55, hitCastle[side] * 3);
      R(0, wallTop - 8, LW, base - wallTop + 8, '#FFFFFF');
      g.globalAlpha = 1;
    }
    /* strength bar on the wall face (enemy: top, yours: bottom) */
    var by = top ? base - 9 : wallTop + 14;
    R(18, by - 1, LW - 36, 8, '#2B2118');
    R(20, by, LW - 40, 6, '#5A4A3C');
    R(20, by, Math.max(0, (LW - 40) * frac), 6, top ? '#D64032' : '#40A05A');
    R(20, by, Math.max(0, (LW - 40) * frac), 2, top ? '#F07A6C' : '#7ED494');
  }

  var whiteCache = {};
  function whiteSprite(key, img) {
    var c = whiteCache[key];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    var g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, c.width, c.height);
    whiteCache[key] = c;
    return c;
  }

  function draw() {
    if (!battle) return;
    var w = field.width, h = field.height, s = w / LW;
    var g = fg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#8DBF6A'; g.fillRect(0, 0, w, h);
    if (shake > 0) g.translate(Math.round((Math.random() - 0.5) * 2 * shakeAmp * s), Math.round((Math.random() - 0.5) * 2 * shakeAmp * s));
    g.drawImage(background(w, h, s), 0, 0);

    var me = battle.sides[0], foe = battle.sides[1];
    var jig = function (side) { return hitCastle[side] > 0 && !REDUCED ? (Math.random() - 0.5) * 2 : 0; };
    drawFort(g, s, 1, foe.castle / foe.castleMax, jig(1), 0);
    drawFort(g, s, 0, me.castle / me.castleMax, jig(0), 0);

    /* ground-level effects under the units */
    var k = trackK();
    for (var r0 = 0; r0 < fx.length; r0++) {
      var fr = fx[r0];
      if (fr.k !== 'ring') continue;
      var pr = fr.t / fr.life;
      g.globalAlpha = Math.max(0, 1 - pr);
      g.beginPath();
      g.ellipse(195 * s, fr.y * s, (90 + 70 * pr) * s, Math.max(8, fr.r * k * (0.5 + 0.5 * pr)) * s, 0, 0, Math.PI * 2);
      g.fillStyle = fr.fire ? 'rgba(255, 138, 42, .28)' : 'rgba(255, 210, 74, .25)';
      g.fill();
      g.strokeStyle = fr.fire ? '#FF8A2A' : '#FFD24A';
      g.lineWidth = Math.max(2, Math.round(3 * s));
      g.stroke();
      g.globalAlpha = 1;
    }

    var px = Math.max(1, Math.round(2 * s));
    var units = battle.units.slice().sort(function (a, b) { return a.x - b.x || a.uid - b.uid; });
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      var fy = trackY(u.x), ux = laneX(u.lane, u.uid);
      var up = u.side === 0 ? -1 : 1;
      var kind = 'idle', oy = 0, rot = 0, alpha = 1;
      if (!u.dead) {
        if (u.atkAnim > 0) {
          kind = 'attack';
          if (!REDUCED) oy = up * Math.sin((1 - u.atkAnim / 0.22) * Math.PI) * 7;
        } else if (u.stun <= 0 && u.kb <= 0 && Math.floor(u.walkT * 6) % 2) {
          kind = 'walk';
          if (!REDUCED) oy = -1;
        }
        if (u.kb > 0 && !REDUCED) rot = (u.side === 0 ? 1 : -1) * 0.2;
      } else {
        rot = (u.side === 0 ? -1 : 1) * Math.min(1, u.deadT / 0.4) * Math.PI / 2;
        alpha = Math.max(0, 1 - u.deadT / 0.8);
      }
      /* shadow, and a golden ring under anyone a buff reaches */
      g.globalAlpha = 0.25 * alpha;
      g.fillStyle = '#2B2118';
      g.beginPath(); g.ellipse(ux * s, fy * s, 15 * s, 4.5 * s, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      if (!u.dead && u.buff > 0) {
        g.strokeStyle = GOLD; g.lineWidth = Math.max(1, Math.round(2 * s));
        g.globalAlpha = 0.6 + 0.3 * Math.sin(battle.t * 8);
        g.beginPath(); g.ellipse(ux * s, fy * s, 18 * s, 6 * s, 0, 0, Math.PI * 2); g.stroke();
        g.globalAlpha = 1;
      }
      var flip = u.side === 0;
      var key = u.def.id + '|' + u.nation + '|' + kind + '|' + (flip ? 1 : 0) + '|' + px;
      var img = sprite(u.def.id, u.nation, kind, flip, px);
      g.save();
      g.globalAlpha = alpha;
      g.translate(Math.round(ux * s), Math.round((fy + oy) * s));
      if (rot) g.rotate(rot);
      var ix = -Math.round(FW * px / 2), iy = -FH * px + Math.round(2 * s);
      g.drawImage(img, ix, iy);
      if (!u.dead && u.hurt > 0) { g.globalAlpha = 0.75; g.drawImage(whiteSprite(key, img), ix, iy); }
      g.restore();
      if (u.dead) continue;
      /* HP bar: green = yours, red = enemy; a gold pip for legends */
      var bw = 26, bx = ux - 13, bY = fy - 58;
      g.fillStyle = '#2B2118';
      g.fillRect(Math.round((bx - 1) * s), Math.round((bY - 1) * s), Math.round((bw + 2) * s), Math.round(5 * s));
      g.fillStyle = u.side === 0 ? '#40A05A' : '#D64032';
      g.fillRect(Math.round(bx * s), Math.round(bY * s), Math.max(1, Math.round(bw * Math.max(0, u.hp / u.maxHp) * s)), Math.round(3 * s));
      if (u.def.tier === 'legend') { g.fillStyle = GOLD; g.fillRect(Math.round((bx - 6) * s), Math.round((bY - 1) * s), Math.round(4 * s), Math.round(5 * s)); }
      if (u.stun > 0) {
        g.fillStyle = '#FFD24A';
        for (var st = 0; st < 3; st++) {
          var an = battle.t * 6 + st * 2.094;
          g.fillRect(Math.round((ux + Math.cos(an) * 10 - 2) * s), Math.round((bY - 6 + Math.sin(an) * 3) * s), Math.round(4 * s), Math.round(4 * s));
        }
      }
      if (u.burnT > 0) {
        var fl = Math.floor(battle.t * 10) % 3;
        g.fillStyle = '#FF8A2A';
        g.fillRect(Math.round((ux - 6) * s), Math.round((fy - 16 - fl * 3) * s), Math.round(4 * s), Math.round(5 * s));
        g.fillStyle = '#FFD24A';
        g.fillRect(Math.round((ux + 3) * s), Math.round((fy - 22 + fl * 2) * s), Math.round(3 * s), Math.round(4 * s));
      }
    }

    /* projectiles fly up or down the lane */
    for (var j = 0; j < battle.shots.length; j++) {
      var p = battle.shots[j];
      var py = trackY(p.x) - 28, plx = shotLat(p);
      var d = p.tx > p.x ? 1 : -1;
      if (p.kind === 'arrow') {
        g.fillStyle = '#4E3A28';
        g.fillRect(Math.round((plx - 1) * s), Math.round((py - (d > 0 ? 12 : 0)) * s), Math.max(1, Math.round(2 * s)), Math.round(12 * s));
        g.fillStyle = '#D5DCE3';
        g.fillRect(Math.round((plx - 2) * s), Math.round((py + (d > 0 ? 0 : -3)) * s), Math.round(4 * s), Math.round(3 * s));
        g.fillStyle = '#F4F1E8';
        g.fillRect(Math.round((plx - 2) * s), Math.round((py - (d > 0 ? 13 : -10)) * s), Math.round(4 * s), Math.round(2 * s));
      } else {
        g.globalAlpha = 0.35;
        g.fillStyle = p.fire ? '#FF8A2A' : '#8E6CC0';
        g.beginPath(); g.arc(plx * s, py * s, 9 * s, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
        g.fillRect(Math.round((plx - 4) * s), Math.round((py - 4) * s), Math.round(8 * s), Math.round(8 * s));
        g.fillStyle = p.fire ? '#FFD24A' : '#D9C9F2';
        g.fillRect(Math.round((plx - 2) * s), Math.round((py - 2) * s), Math.round(4 * s), Math.round(4 * s));
      }
    }

    /* particles */
    for (var q = 0; q < parts.length; q++) {
      var pt = parts[q], pa = 1 - pt.t / pt.life;
      g.globalAlpha = Math.max(0, pt.smoke ? pa * 0.55 : pa);
      g.fillStyle = pt.c;
      var sz = pt.smoke ? pt.sz + pt.t * 8 : pt.sz;
      g.fillRect(Math.round((pt.x - sz / 2) * s), Math.round((pt.y - sz / 2) * s), Math.max(1, Math.round(sz * s)), Math.max(1, Math.round(sz * s)));
    }
    g.globalAlpha = 1;

    /* the rest of the effects, above the units */
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (var m = 0; m < fx.length; m++) {
      var f = fx[m], a = 1 - f.t / f.life, pr2 = f.t / f.life;
      g.globalAlpha = Math.max(0, a);
      if (f.k === 'num' || f.k === 'heal') {
        var fs = f.big ? 18 : 14;
        g.font = '900 ' + Math.round(fs * s) + 'px system-ui, sans-serif';
        var ty = (f.y - f.t * 26) * s;
        g.lineWidth = Math.max(2, Math.round(3 * s));
        g.strokeStyle = '#2B2118';
        var txt = (f.k === 'heal' ? '+' : '-') + f.n;
        g.strokeText(txt, f.x * s, ty);
        g.fillStyle = f.k === 'heal' ? '#9AF0B0' : f.big ? '#FFD24A' : (f.side === 0 ? '#FFB3A8' : '#FFFFFF');
        g.fillText(txt, f.x * s, ty);
      } else if (f.k === 'spark') {
        var sl = (1 - pr2) * 9;
        g.fillStyle = '#FFFFFF';
        g.fillRect(Math.round((f.x - sl) * s), Math.round((f.y - 1) * s), Math.round(sl * 2 * s), Math.max(1, Math.round(2 * s)));
        g.fillRect(Math.round((f.x - 1) * s), Math.round((f.y - sl) * s), Math.max(1, Math.round(2 * s)), Math.round(sl * 2 * s));
      } else if (f.k === 'slash') {
        g.strokeStyle = '#FFFFFF';
        g.lineWidth = Math.max(2, Math.round(3 * s));
        g.beginPath();
        var a0 = f.dir < 0 ? Math.PI * 1.1 : Math.PI * 0.1, a1 = f.dir < 0 ? Math.PI * 1.9 : Math.PI * 0.9;
        var sweep = a0 + (a1 - a0) * Math.min(1, pr2 * 1.6);
        g.arc(f.x * s, (f.y + f.dir * 4) * s, 16 * s, a0, sweep);
        g.stroke();
      } else if (f.k === 'stars') {
        g.fillStyle = '#FFD24A';
        for (var so = 0; so < 5; so++) {
          var sa = so * 1.257 + pr2 * 2, sr = 6 + pr2 * 14;
          g.fillRect(Math.round((f.x + Math.cos(sa) * sr - 2) * s), Math.round((f.y + Math.sin(sa) * sr * 0.6 - 2) * s), Math.round(4 * s), Math.round(4 * s));
        }
      } else if (f.k === 'pillar') {
        var pw = 22 * (1 - pr2) + 4;
        g.fillStyle = 'rgba(255, 226, 122, .55)';
        g.fillRect(Math.round((f.x - pw / 2) * s), 0, Math.round(pw * s), Math.round(f.y * s));
        g.fillStyle = 'rgba(255, 255, 255, .7)';
        g.fillRect(Math.round((f.x - pw / 6) * s), 0, Math.max(1, Math.round(pw / 3 * s)), Math.round(f.y * s));
      } else if (f.k === 'soul') {
        var sy2 = f.y - pr2 * 30;
        g.fillStyle = '#F4F1E8';
        g.fillRect(Math.round((f.x - 5) * s), Math.round((sy2 - 6) * s), Math.round(10 * s), Math.round(10 * s));
        g.fillRect(Math.round((f.x - 3 + Math.sin(f.t * 12) * 2) * s), Math.round((sy2 + 4) * s), Math.round(6 * s), Math.round(5 * s));
        g.fillStyle = '#2B2118';
        g.fillRect(Math.round((f.x - 3) * s), Math.round((sy2 - 3) * s), Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(2 * s)));
        g.fillRect(Math.round((f.x + 1) * s), Math.round((sy2 - 3) * s), Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(2 * s)));
      } else if (f.k === 'boom') {
        var br = 6 + pr2 * 22;
        g.fillStyle = 'rgba(255, 138, 42, .55)';
        g.beginPath(); g.arc(f.x * s, f.y * s, br * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255, 226, 122, .8)';
        g.beginPath(); g.arc(f.x * s, f.y * s, br * 0.5 * s, 0, Math.PI * 2); g.fill();
      } else if (f.k === 'cnum') {
        g.font = '900 ' + Math.round(16 * s) + 'px system-ui, sans-serif';
        var cy2 = f.side === 1 ? CT + 14 - f.t * 24 : LH - CT + 14 - f.t * 24;
        g.lineWidth = Math.max(2, Math.round(3 * s));
        g.strokeStyle = '#2B2118';
        g.strokeText('-' + f.n, 318 * s, cy2 * s);
        g.fillStyle = '#FFFFFF';
        g.fillText('-' + f.n, 318 * s, cy2 * s);
      }
      g.globalAlpha = 1;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (flash > 0) { g.fillStyle = 'rgba(255, 210, 74, ' + (flash * 1.6).toFixed(2) + ')'; g.fillRect(0, 0, w, h); }
  }

  function fmtClock(sec) {
    var r = Math.max(0, Math.ceil(sec));
    return Math.floor(r / 60) + ':' + ('0' + (r % 60)).slice(-2);
  }

  function updateUi(force) {
    if (!battle) return;
    var me = battle.sides[0], foe = battle.sides[1];
    var ep = Math.ceil(foe.castle / foe.castleMax * 100), mp = Math.ceil(me.castle / me.castleMax * 100);
    var clock = fmtClock(battle.roundS - battle.t);
    var food = Math.floor(me.food);
    var key = [ep, mp, clock, food, me.farm, Math.floor(me.cannon * 50)].join('|');
    if (!force && key === lastUi.top) { /* buttons below still need their cooldown bars */ }
    else {
      lastUi.top = key;
      $('enemyHp').textContent = t('enemyHp', { p: ep });
      $('myHp').textContent = t('myHp', { p: mp });
      $('clock').textContent = clock;
      $('foodLine').textContent = t('food', { n: food, max: E.foodCap(me.farm) });
      var fb = $('farmBtn');
      if (me.farm >= E.FARM_MAX) { $('farmLabel').textContent = t('farmMax', { a: me.farm }); $('farmCost').textContent = '—'; fb.classList.add('is-off'); }
      else {
        $('farmLabel').textContent = t('farm', { a: me.farm, b: me.farm + 1 });
        $('farmCost').textContent = t('farmCost', { n: E.farmCost(me.farm) });
        fb.classList.toggle('is-off', me.food < E.farmCost(me.farm));
      }
      $('cannonFill').style.width = Math.round(me.cannon * 100) + '%';
      $('cannonBtn').classList.toggle('is-ready', me.cannon >= 1);
      $('cannonBtn').classList.toggle('is-off', me.cannon < 1);
      $('cannonBtn').setAttribute('aria-label', t('cannon') + (me.cannon >= 1 ? ' ' + t('cannonReady') : ' ' + Math.round(me.cannon * 100) + '%'));
    }
    for (var i = 0; i < deployBtns.length; i++) {
      var sl = me.slots[i], b = deployBtns[i];
      var waitS = Math.ceil(sl.ready);
      var poor = me.food < sl.def.cost;
      var k2 = waitS + '|' + poor + '|' + Math.round(sl.ready / sl.cd * 40);
      if (!force && k2 === b.key) continue;
      b.key = k2;
      b.wait.hidden = sl.ready <= 0;
      b.wait.textContent = t('sec', { n: waitS });
      b.bar.style.width = sl.ready > 0 ? Math.round((1 - sl.ready / sl.cd) * 100) + '%' : '0';
      b.el.classList.toggle('is-poor', poor && sl.ready <= 0);
      b.el.setAttribute('aria-label', sl.ready > 0 ? t('a11y.wait', { name: nm(sl.def), s: waitS }) : t('a11y.deploy', { name: nm(sl.def), cost: sl.def.cost }));
    }
  }

  /* ---------- result ---------- */
  var lastResult = null;
  function endBattle() {
    loopStop();
    draw();
    var won = battle.winner === 0;
    var stars = battle.stars();
    rec.plays++;
    if (won) {
      rec.wins++;
      if (stars > (rec.stars[stage.n] || 0)) rec.stars[stage.n] = stars;
    }
    saveRec();
    var me = battle.sides[0];
    lastResult = { won: won, stars: stars, cause: battle.endCause, stage: stage.n, deployed: me.deployed, kills: me.kills, t: battle.t };
    var cause = battle.endCause;
    $('resultEnd').textContent = cause === 'quit' ? t('endQuit') : cause === 'castle' ? t(won ? 'endCastle' : 'endLost') : t(won ? 'endTimeWin' : 'endTimeLose');
    $('resultStars').textContent = won ? starText(stars) : '';
    $('resultStars').hidden = !won;
    var title = $('resultTitle');
    title.textContent = t(won ? 'win' : 'lose');
    title.classList.toggle('is-lose', !won);
    $('resultStats').textContent = t('stats', { d: me.deployed, k: me.kills, t: fmtClock(battle.t) });
    $('resultTip').textContent = won ? (stars < 3 ? t('tipWin') : t('tipStars', { n: rec.stars[stage.n] })) : t('tipLose');
    var next = $('nextBtn');
    var hasNext = won && stage.n < 3;
    next.textContent = t(hasNext ? 'nextStage' : 'again');
    nextStageN = hasNext ? stage.n + 1 : stage.n;
    if (hasNext) stageSel = stage.n + 1;
    sfx(won ? 'win' : 'lose');
    show('result');
  }
  var nextStageN = 1;
  $('nextBtn').addEventListener('click', function () { startBattle(nextStageN); });
  $('homeBtn').addEventListener('click', function () { show('start'); });

  /* ---------- language ---------- */
  function relabel() {
    reflectSound();
    if (current === 'start') renderStart();
    else if (current === 'roster') renderRoster();
    else if (current === 'play' && battle) {
      $('stageName').textContent = stage.n + '. ' + t('stage.' + stage.n);
      var bn = battle.sides[0].bonus;
      $('bonusLine').textContent = bn ? lbl(U.NATION_BONUS[bn]) : '';
      updateUi(true);
    }
  }
  if (I18N && I18N.onChange) I18N.onChange(relabel);

  /* ---------- test hook (tools/qa.py SAMGUK check) ---------- */
  window.__samguk = {
    version: '1.1.0',
    state: function () {
      var b = battle;
      return {
        screen: current, team: rec.team.slice(), stars: { 1: rec.stars[1], 2: rec.stars[2], 3: rec.stars[3] },
        stage: stage ? stage.n : stageSel, units: U.UNITS.length,
        battle: b ? { t: +b.t.toFixed(2), over: b.over, winner: b.winner, food: Math.floor(b.sides[0].food),
          mine: b.sides[0].castle, theirs: b.sides[1].castle, onField: b.units.length, deployed: b.sides[0].deployed } : null,
        result: lastResult, paused: paused
      };
    },
    setSeed: function (n) { seedOverride = n | 0; },
    start: function (n) { startBattle(n || 1); },
    /* run the battle forward without waiting for frames */
    tick: function (ms) {
      if (!battle || battle.over || paused) return;
      var n = Math.round((ms || 0) / 1000 / STEP);
      for (var i = 0; i < n && !battle.over; i++) { battle.step(STEP); eat(battle.events); battle.events.length = 0; ageFx(STEP); }
      updateUi(true); draw();
      if (battle.over) endBattle();
    },
    give: function (food) { if (battle) battle.sides[0].food += food; updateUi(true); },
    deploy: function (i) { tryDeploy(i); return battle ? battle.sides[0].deployed : 0; },
    winNow: function () { if (battle && !battle.over) { battle.sides[1].castle = 0; this.tick(50); } },
    pause: function (p) { setPaused(p !== false); },
    roster: function () { openRoster(); },
    reset: function () { try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ } rec = loadRec(); stageSel = 1; seedOverride = 0; battle = null; loopStop(); show('start'); reflectSound(); }
  };

  reflectSound();
  show('start');
})();
