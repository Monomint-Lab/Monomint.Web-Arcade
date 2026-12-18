/* MonoMint · NO.15 삼국 대행진 — Game (v1.0.0)
   Screens: start (stage map + 5-slot line-up) → line-up / codex → battle →
   result. The battle itself is engine.js (pure, also run by the node balance
   test); this file draws it on one <canvas> and wires the buttons.

   Pixel units come from units.js: each one is a 24×24 grid drawn by hand,
   placed on a 34×28 frame (idle / walk / attack). Everything is drawn with
   image smoothing off at two CSS pixels per art pixel, so a hero is about
   48 px tall at 390 px wide. Your side faces left, the enemy faces right.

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

  /* ---------- battle ---------- */
  var field = $('field');
  var fg = field.getContext('2d');
  var LW = 390, LH = 330;           // logical field size (engine x is 0..390)
  var SKY_H = 236, BASE_Y = 262, LANE_DY = 11;
  var battle = null, stage = null, raf = 0, last = 0, acc = 0, paused = false, seedOverride = 0;
  var fx = [], shake = 0, flash = 0;
  var deployBtns = [], lastUi = {};
  var STEP = 1 / 30;

  function startBattle(n) {
    stage = STAGES[n - 1];
    stageSel = n;
    var seed = seedOverride || (Date.now() & 0x7fffffff);
    battle = new E.Battle({ seed: seed, mine: rec.team.slice(), theirs: stage.theirs, enemyNation: stage.nation,
      enemyFoodMul: stage.foodMul, enemyCastle: stage.enemyCastle });
    fx = []; shake = 0; flash = 0; acc = 0; last = 0; paused = false; lastUi = {};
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
    if (u) { sfx('deploy', u.def.tier === 'legend'); say(t('a11y.sent', { name: nm(u.def) })); }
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

  /* turn engine events into things to see and hear */
  function laneY(lane) { return BASE_Y + lane * LANE_DY; }
  function eat(evs) {
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.k === 'hit') {
        if (fx.length < 60) fx.push({ k: 'num', x: e.x, y: laneY(e.lane) - 60, n: e.n, life: 0.7, t: 0, side: e.side });
        sfx('hit');
      } else if (e.k === 'heal') {
        if (fx.length < 60) fx.push({ k: 'heal', x: e.x, y: laneY(e.lane) - 60, n: e.n, life: 0.8, t: 0 });
      } else if (e.k === 'area') {
        fx.push({ k: 'ring', x: e.x, r: e.r, fire: e.fire, life: 0.35, t: 0 });
      } else if (e.k === 'down') {
        fx.push({ k: 'puff', x: e.x, y: laneY(e.lane) - 12, life: 0.5, t: 0 });
        sfx('down');
      } else if (e.k === 'castle') {
        fx.push({ k: 'cnum', side: e.side, n: e.n, life: 0.7, t: 0 });
        sfx('castle');
      } else if (e.k === 'cannon') {
        flash = 0.25; shake = REDUCED ? 0 : 0.3;
        sfx('cannon');
      }
    }
  }
  function ageFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t >= fx[i].life) fx.splice(i, 1); }
    if (shake > 0) shake = Math.max(0, shake - dt);
    if (flash > 0) flash = Math.max(0, flash - dt);
  }

  function sizeField() {
    var css = field.clientWidth || 390;
    var k = dpr();
    var w = Math.round(css * k), h = Math.round(css * LH / LW * k);
    if (field.width !== w || field.height !== h) { field.width = w; field.height = h; }
  }
  window.addEventListener('resize', function () { if (current === 'play') { sizeField(); draw(); } if (current === 'start') drawMap(0); });

  function drawCastle(g, s, x, side, hpFrac) {
    var c = side === 1 ? '#7A3B2E' : '#3F6E8C';
    var dark = side === 1 ? '#5C2A20' : '#2C5068';
    var top = 140, w = 70, h = BASE_Y - top + 4;
    g.fillStyle = c;
    g.fillRect(Math.round(x * s), Math.round(top * s), Math.round(w * s), Math.round(h * s));
    for (var k = 0; k < 4; k++) g.fillRect(Math.round((x + k * 20) * s), Math.round((top - 12) * s), Math.round(10 * s), Math.round(12 * s));
    g.fillStyle = dark;
    g.fillRect(Math.round((x + 25) * s), Math.round((BASE_Y - 40) * s), Math.round(20 * s), Math.round(44 * s));
    g.fillRect(Math.round(x * s), Math.round((top + 30) * s), Math.round(w * s), Math.max(1, Math.round(2 * s)));
    /* cracks as the castle weakens */
    if (hpFrac < 0.66) { g.fillRect(Math.round((x + 10) * s), Math.round((top + 46) * s), Math.round(3 * s), Math.round(14 * s)); }
    if (hpFrac < 0.33) { g.fillRect(Math.round((x + 52) * s), Math.round((top + 60) * s), Math.round(3 * s), Math.round(18 * s)); g.fillRect(Math.round((x + 49) * s), Math.round((top + 60) * s), Math.round(6 * s), Math.round(3 * s)); }
    /* flag */
    g.fillStyle = '#2B2118';
    g.fillRect(Math.round((x + 34) * s), Math.round((top - 40) * s), Math.max(1, Math.round(2 * s)), Math.round(28 * s));
    var flagNat = side === 1 ? stage.nation : (battle.sides[0].bonus || E.soldierNation(rec.team, 'shu'));
    g.fillStyle = U.NATIONS[flagNat].A;
    var fxp = side === 1 ? x + 36 : x + 18;
    g.fillRect(Math.round(fxp * s), Math.round((top - 40) * s), Math.round(16 * s), Math.round(11 * s));
    /* HP bar */
    g.fillStyle = '#5A4A3C';
    g.fillRect(Math.round(x * s), Math.round((top - 56) * s), Math.round(w * s), Math.round(6 * s));
    g.fillStyle = side === 1 ? '#D64032' : '#40A05A';
    g.fillRect(Math.round(x * s), Math.round((top - 56) * s), Math.round(w * hpFrac * s), Math.round(6 * s));
  }

  function draw() {
    if (!battle) return;
    var w = field.width, h = field.height, s = w / LW;
    var g = fg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    var sx = shake > 0 ? Math.round((Math.random() - 0.5) * 6 * s) : 0;
    g.fillStyle = '#CFE3F0'; g.fillRect(0, 0, w, h);
    g.translate(sx, 0);
    /* distant hills */
    g.fillStyle = '#B8D3C2';
    for (var hx = 0; hx < LW; hx += 78) g.fillRect(Math.round(hx * s), Math.round((SKY_H - 22) * s), Math.round(60 * s), Math.round(22 * s));
    g.fillStyle = '#C9B27C'; g.fillRect(-10, Math.round(SKY_H * s), w + 20, h);
    g.fillStyle = '#B79C63';
    g.fillRect(-10, Math.round(SKY_H * s), w + 20, Math.max(1, Math.round(2 * s)));
    for (var gx = 12; gx < LW; gx += 46) g.fillRect(Math.round(gx * s), Math.round((SKY_H + 74) * s), Math.round(10 * s), Math.max(1, Math.round(2 * s)));

    var me = battle.sides[0], foe = battle.sides[1];
    drawCastle(g, s, 4, 1, foe.castle / foe.castleMax);
    drawCastle(g, s, 316, 0, me.castle / me.castleMax);

    var px = Math.max(1, Math.round(2 * s));
    var units = battle.units.slice().sort(function (a, b) { return a.lane - b.lane || a.uid - b.uid; });
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      var kind = 'idle';
      if (!u.dead) {
        if (u.atkAnim > 0) kind = 'attack';
        else if (u.stun <= 0 && u.kb <= 0 && Math.floor(u.walkT * 6) % 2) kind = 'walk';
      }
      var img = sprite(u.def.id, u.nation, kind, u.side === 0, px);
      var by = laneY(u.lane);
      var dx = Math.round((u.x - 17) * s);
      var dy = Math.round(by * s) - FH * px;
      if (u.dead) { g.globalAlpha = Math.max(0, 1 - u.deadT / 0.8); dy += Math.round(u.deadT * 10 * s); }
      else if (u.hurt > 0) g.globalAlpha = 0.7;
      g.drawImage(img, dx, dy);
      g.globalAlpha = 1;
      if (u.dead) continue;
      /* HP bar: green = yours, red = enemy */
      var bw = 26, bx = u.x - 13, bY = by - 58;
      g.fillStyle = '#2B2118';
      g.fillRect(Math.round((bx - 1) * s), Math.round((bY - 1) * s), Math.round((bw + 2) * s), Math.round(5 * s));
      g.fillStyle = u.side === 0 ? '#40A05A' : '#D64032';
      g.fillRect(Math.round(bx * s), Math.round(bY * s), Math.max(1, Math.round(bw * Math.max(0, u.hp / u.maxHp) * s)), Math.round(3 * s));
      if (u.stun > 0) {
        g.fillStyle = '#FFD24A';
        var tw = Math.floor(battle.t * 8) % 2;
        g.fillRect(Math.round((u.x - 8 + tw * 4) * s), Math.round((by - 64) * s), Math.round(4 * s), Math.round(4 * s));
        g.fillRect(Math.round((u.x + 5 - tw * 4) * s), Math.round((by - 66) * s), Math.round(4 * s), Math.round(4 * s));
      }
      if (u.burnT > 0) {
        g.fillStyle = '#FF8A2A';
        g.fillRect(Math.round((u.x - 4) * s), Math.round((by - 14 - (Math.floor(battle.t * 10) % 3) * 3) * s), Math.round(3 * s), Math.round(3 * s));
      }
    }

    /* projectiles */
    for (var j = 0; j < battle.shots.length; j++) {
      var p = battle.shots[j];
      var py = laneY(p.lane) - 30;
      if (p.kind === 'arrow') {
        var d = p.tx > p.x ? 1 : -1;
        g.fillStyle = '#4E3A28';
        g.fillRect(Math.round((p.x - (d > 0 ? 10 : 0)) * s), Math.round(py * s), Math.round(10 * s), Math.max(1, Math.round(2 * s)));
        g.fillStyle = '#D5DCE3';
        g.fillRect(Math.round((p.x + (d > 0 ? 0 : -3)) * s), Math.round((py - 1) * s), Math.round(3 * s), Math.round(4 * s));
      } else {
        g.fillStyle = p.fire ? '#FF8A2A' : '#8E6CC0';
        g.fillRect(Math.round((p.x - 4) * s), Math.round((py - 4) * s), Math.round(8 * s), Math.round(8 * s));
        g.fillStyle = p.fire ? '#FFD24A' : '#D9C9F2';
        g.fillRect(Math.round((p.x - 2) * s), Math.round((py - 2) * s), Math.round(4 * s), Math.round(4 * s));
      }
    }

    /* effects */
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (var k = 0; k < fx.length; k++) {
      var f = fx[k], a = 1 - f.t / f.life;
      g.globalAlpha = Math.max(0, a);
      if (f.k === 'num' || f.k === 'heal') {
        g.font = '900 ' + Math.round(14 * s) + 'px system-ui, sans-serif';
        var ty = (f.y - f.t * 26) * s;
        g.lineWidth = Math.max(2, Math.round(3 * s));
        g.strokeStyle = '#2B2118';
        var txt = (f.k === 'heal' ? '+' : '-') + f.n;
        g.strokeText(txt, f.x * s, ty);
        g.fillStyle = f.k === 'heal' ? '#9AF0B0' : (f.side === 0 ? '#FFB3A8' : '#FFFFFF');
        g.fillText(txt, f.x * s, ty);
      } else if (f.k === 'ring') {
        g.strokeStyle = f.fire ? '#FF8A2A' : '#FFD24A';
        g.lineWidth = Math.max(2, Math.round(3 * s));
        var rr = f.r * (0.5 + 0.5 * (f.t / f.life));
        g.beginPath();
        g.ellipse(f.x * s, (BASE_Y + 20) * s, rr * s, rr * 0.35 * s, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (f.k === 'puff') {
        g.fillStyle = '#E8DCC0';
        var pr = 6 + f.t * 30;
        g.fillRect(Math.round((f.x - pr) * s), Math.round((f.y - 4) * s), Math.round(6 * s), Math.round(6 * s));
        g.fillRect(Math.round((f.x + pr - 6) * s), Math.round((f.y - 8) * s), Math.round(6 * s), Math.round(6 * s));
        g.fillRect(Math.round((f.x - 3) * s), Math.round((f.y - 8 - pr) * s), Math.round(6 * s), Math.round(6 * s));
      } else if (f.k === 'cnum') {
        g.font = '900 ' + Math.round(15 * s) + 'px system-ui, sans-serif';
        var cx = f.side === 1 ? 39 : 351;
        g.lineWidth = Math.max(2, Math.round(3 * s));
        g.strokeStyle = '#2B2118';
        g.strokeText('-' + f.n, cx * s, (170 - f.t * 24) * s);
        g.fillStyle = '#FFFFFF';
        g.fillText('-' + f.n, cx * s, (170 - f.t * 24) * s);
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
    version: '1.0.0',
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
