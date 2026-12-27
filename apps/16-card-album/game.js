/* MonoMint · NO.16 세계 신화 카드 — Game (v2.1.0)
   Home (pick a region) → pack → tear along the top → a stack of five,
   revealed one at a time with the rarest last → summary → album.
   Reveal choreography follows N3TWORK's "Choreographed Emotion": a beat of
   anticipation, a rarity "tell" on the card back before the flip (longer and
   brighter for rarer cards), the reveal, a moment to savour, and a skip.
   Rules and numbers live in cards.js (MMCards); this file is screens,
   effects and the save (localStorage 'monomint.cardalbum.v2'; a v1 album is
   turned into coins once, see C.migrate). No server, payment or ad network.
   window.__cards is the QA hook used by tools/qa.py. */
(function () {
  'use strict';

  var C = window.MMCards;
  var B = window.MMBattle;
  var SND = window.CardAudio || null;
  var I18N = window.MonoMintI18n || null;
  var DEV_FLAG = 'monomint.cardalbum.devon';
  var DEV = (function () {
    var m = /[?&]dev=([01])/.exec(location.search || '');
    try {
      if (m && m[1] === '1') sessionStorage.setItem(DEV_FLAG, '1');
      if (m && m[1] === '0') sessionStorage.removeItem(DEV_FLAG);
      return sessionStorage.getItem(DEV_FLAG) === '1';
    } catch (e) { return !!(m && m[1] === '1'); }
  })();
  var KEY = DEV ? 'monomint.cardalbum.dev' : 'monomint.cardalbum.v2';   /* 개발자 모드 keeps its own save */
  var OLD_KEY = 'monomint.cardalbum.v1';
  var VERSION = '2.16.0';
  var $ = function (id) { return document.getElementById(id); };
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var rnd = Math.random;

  /* ---------- i18n ---------- */
  function lang() { return I18N && I18N.lang === 'en' ? 'en' : 'ko'; }
  function t(key, vars) {
    if (I18N) { var s = I18N.t(key, vars); if (s !== key) return s; }
    var d = (window.MM_I18N && window.MM_I18N.ko) || {}, v = d[key] || key;
    if (vars) for (var k in vars) v = v.split('{' + k + '}').join(vars[k]);
    return v;
  }
  function en() { return lang() === 'en'; }
  function nameOf(c) { return en() ? c.en : c.ko; }
  function lineOf(c) { return en() ? c.den : c.dko; }
  function regName(id) { var r = C.REG[id]; return en() ? r.en : r.ko; }
  function elName(id) { var e = C.ELEMENTS[id]; return en() ? e.en : e.ko; }
  function rar(c) { var r = C.RARITIES[c.tier]; return c.keep ? t('keepRar') : (en() ? r.en : r.ko); }
  function skillName(c) { return en() ? c.sen : c.sko; }
  function skillDesc(c) { var s = C.SKILLS[c.skill]; return en() ? s.en : s.ko; }
  function fmt(n) { return Number(n).toLocaleString(en() ? 'en-US' : 'ko-KR'); }
  function pad3(n) { return ('00' + n).slice(-3); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  var RC = { common: '#b8b2a4', shiny: '#c9d6e3', rare: '#e2c27a', hero: '#f0a35e', legend: '#ffd98a', rainbow: '#c7b2ff' };

  /* ---------- save ---------- */
  var st = C.newState(), muted = false;
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (raw) { st = C.sanitize(raw); muted = !!raw.muted; return; }
    if (DEV) return;
    var old = null;
    try { old = JSON.parse(localStorage.getItem(OLD_KEY) || 'null'); } catch (e) { old = null; }
    if (old) { st = C.migrate(old); muted = !!old.muted; save(); }   // v1 stays as it was
  }
  function save() {
    var o = {};
    for (var k in st) o[k] = st[k];
    o.muted = muted;
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }

  /* Ads: the launch build shows one ad before the mini game. Not wired yet. */
  var AdGate = { enter: function (go) { go(); } };

  /* ---------- screens ---------- */
  var SCREENS = { home: 'startScreen', pack: 'packScreen', album: 'albumScreen', mini: 'playScreen', result: 'resultPanel', deck: 'deckScreen', battle: 'battleScreen', map: 'mapScreen',
    hub: 'miniHub', mem: 'memScreen', quiz: 'quizScreen', run: 'runScreen', poker: 'pokerScreen', ten: 'tenScreen' };
  var TAB_SCREENS = { home: 'home', album: 'album', deck: 'deck', run: 'run', hub: 'home', map: 'home' };
  var screen = 'home';
  var view = 'kr';           // region the album shows
  function show(name) {
    screen = name;
    clearFloating(name);
    for (var k in SCREENS) $(SCREENS[k]).hidden = (k !== name);
    $('app').classList.toggle('is-pack', name === 'pack');
    $('app').setAttribute('data-screen', name);   /* the odds table and links show on home and album only */
    try { window.scrollTo(0, 0); } catch (e) {}
    if (name === 'home') renderHome();
    if (name === 'album') renderAlbum();
    if (name === 'deck') renderDeck();
    if (name === 'map') renderMap();
    if (name === 'run') renderRun();
    if (name === 'poker') renderPoker();
    renderWallets();
    renderGoalEntry();
    renderTabs();
    lockScroll();
    if (name !== 'pack' && name !== 'ten') goalCheck();   /* never over a pack reveal: it waits for the next screen */
  }
  /* words and numbers still floating from the last screen don't follow to the next one */
  function clearFloating(name) {
    var sel = '.skill-cast, .dmg' + (name === 'pack' || name === 'ten' ? ', .gl-toast' : ''), els = document.body.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) els[i].parentNode.removeChild(els[i]);
  }
  function renderTabs() {
    var nav = $('tabbar'), on = TAB_SCREENS[screen];
    nav.hidden = !on;
    document.body.classList.toggle('has-tabs', !!on);
    var bs = nav.querySelectorAll('[data-tab]');
    for (var i = 0; i < bs.length; i++) {
      if (bs[i].getAttribute('data-tab') === on) bs[i].setAttribute('aria-current', 'page'); else bs[i].removeAttribute('aria-current');
    }
  }
  /* one scrollbar only: while a sheet is open (or a pack is being opened) the page behind doesn't scroll */
  function lockScroll() {
    var open = !!document.querySelector('.sheet:not([hidden])');
    if (open) { var toast = document.querySelector('.gl-toast'); if (toast) toast.parentNode.removeChild(toast); }
    document.documentElement.classList.toggle('is-locked', open || screen === 'pack');
  }

  /* ---------- card markup (printed trading card) ---------- */
  function cardHTML(id, o) {
    o = o || {};
    var c = C.BY_ID[id], R = C.RARITIES[c.tier], rg = C.REG[c.reg];
    var foot = c.keep ? rg.code + ' · KEEPSAKE' : rg.code + ' ' + pad3(c.n) + '/' + pad3(C.REGION_SIZE);
    /* collected copies show on the card: Lv5 a silver frame, Lv9 a gold one (same picture) */
    var hp = o.stats ? o.stats.hp : c.hp, atk = o.stats ? o.stats.atk : c.atk;
    var cnt = c.keep || o.plain ? 0 : (st.owned[id] || 0), vr = cnt >= 9 ? 2 : cnt >= 5 ? 1 : 0;
    return '<div class="mc r-' + c.r + (c.keep ? ' is-keep' : '') + (vr ? ' vr-' + vr : '') + (o.sm ? ' mc--sm' : '') + (o.md ? ' mc--md' : '') + '" style="--el:' + C.ELEMENTS[c.el].color + '">' +
      '<div class="mc-face"><div class="mc-in">' +
        '<p class="mc-top"><span class="mc-name">' + esc(nameOf(c)) + '</span><span class="mc-hp num">' + t('hp') + ' <em>' + hp + '</em></span></p>' +
        '<div class="mc-art">' + C.art(id, false, 'card') + '<i class="mc-foil"></i></div>' +
        '<p class="mc-type"><i class="pip"></i>' + elName(c.el) + '<span class="reg">' + esc(regName(c.reg)) + '</span></p>' +
        '<p class="mc-skill"><b>' + esc(skillName(c)) + '</b><span>' + esc(skillDesc(c)) + '</span></p>' +
        '<p class="mc-stats"><span>' + t('atk') + '<b class="mc-atk-v">' + atk + '</b></span><span>' + t('hp') + '<b class="mc-hp-v">' + hp + '</b></span></p>' +
        '<p class="mc-foot"><span>' + foot + '</span><span class="mc-rar">' + R.code + ' ' + R.mark + '</span></p>' +
      '</div><i class="mc-foil"></i><i class="mc-glitter"></i><span class="mc-frame">' + C.frame(id) + '<i class="mc-rim"></i></span></div>' +
      '<i class="mc-glare"></i>' + (vr ? '<i class="mc-vr" aria-hidden="true"></i><b class="mc-vr-tag">' + (vr === 2 ? 'Lv9' : 'Lv5') + '</b>' : '') + (o.isNew ? '<b class="mc-new">' + t('newBadge') + '</b>' : '') + '</div>';
  }
  function backHTML() { return '<div class="pc-back"><div class="mc-back">' + C.back() + '</div></div>'; }
  var PACK_COL = {
    kr: ['#2c6e5e', '#0a1f1a'], jp: ['#3b418e', '#0c0e26'], cn: ['#a02c26', '#280806'], sea: ['#2f7c4c', '#0a2013'], gr: ['#2f60b0', '#09152e'],
    nor: ['#4c6c8e', '#0d151f'], bri: ['#3a6e40', '#0b1a0d'], sla: ['#6c3c8e', '#190b23'], mid: ['#ad7e2c', '#291b05'], ame: ['#2a7c7c', '#071d1d']
  };
  function packHTML(reg, kind) {
    var col = PACK_COL[reg] || PACK_COL.kr, sec = C.BY_REGION[reg][C.REGION_SIZE - 1];
    return '<div class="pack' + (kind === 'premium' ? ' is-gold' : '') + '" style="--pk:' + col[0] + ';--pk2:' + col[1] + '">' +
      '<div class="pack-top"></div><div class="pack-body">' +
      '<span class="pack-brand">MONOMINT · MYTHIC</span>' +
      '<div class="pack-art">' + C.art(sec.id) + '</div>' +
      '<div class="pack-band"><span>' + esc(regName(reg)) + '</span></div>' +
      '<div class="pack-meta"><span>' + C.REG[reg].code + '</span><span>' + (kind === 'premium' ? 'GOLD · ' : '') + '5 CARDS</span></div>' +
      '</div></div>';
  }

  /* ---------- wallet ---------- */
  function renderWallets() {
    ['coinHome', 'coinAlbum', 'coinMini', 'coinDeck', 'coinHub'].forEach(function (id) { var e = $(id); if (e) e.textContent = fmt(st.coins); });
    ['walletHome', 'walletAlbum', 'walletMini', 'walletDeck', 'walletHub'].forEach(function (id) { var e = $(id); if (e) e.setAttribute('aria-label', t('a11y.wallet', { n: fmt(st.coins) })); });
  }
  function walletEl() {
    var ids = { home: 'coinHome', album: 'coinAlbum', mini: 'coinMini', result: 'coinMini', deck: 'coinDeck', hub: 'coinHub' };
    var e = $(ids[screen] || 'coinHome');
    return e && e.offsetParent ? e : null;
  }

  /* ---------- region chips ---------- */
  function regionChips(box, current) {
    box.innerHTML = C.REGIONS.map(function (r) {
      var have = C.ownedCount(st, r.id);
      return '<button class="rg' + (st.done[r.id] ? ' is-done' : '') + '" type="button" data-region="' + r.id + '" aria-pressed="' + (r.id === current) + '" aria-label="' +
        esc(t('a11y.region', { name: regName(r.id), have: have, all: C.REGION_SIZE })) + '"><i>' + r.code + '</i><b>' + esc(regName(r.id)) + '</b><span>' + have + '/' + C.REGION_SIZE + '</span></button>';
    }).join('');
    var on = box.querySelector('[aria-pressed="true"]');
    if (on && box.scrollTo) { var x = on.offsetLeft - 16; box.scrollLeft = Math.max(0, x - (box.clientWidth - on.offsetWidth) / 2); }
    box.classList.toggle('has-more', box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
  }

  /* ---------- 전시관 지도: the ten regions as stops along one path ---------- */
  function renderMap() {
    var path = 'M25 5';
    $('mapList').innerHTML = C.REGIONS.map(function (r, i) {
      var have = C.ownedCount(st, r.id), face = C.BY_REGION[r.id][C.REGION_SIZE - 1];
      if (i) path += ' C' + ((i - 1) % 2 ? 75 : 25) + ' ' + (i * 10) + ' ' + (i % 2 ? 75 : 25) + ' ' + (i * 10 - 5) + ' ' + (i % 2 ? 75 : 25) + ' ' + (i * 10 + 5);
      return '<button class="stop' + (have ? '' : ' is-empty') + (st.done[r.id] ? ' is-done' : '') + '" type="button" data-region="' + r.id + '" aria-current="' + (r.id === st.region) + '" aria-label="' +
        esc(t('a11y.region', { name: regName(r.id), have: have, all: C.REGION_SIZE })) + '"><span class="stop-art">' + C.art(face.id) + '</span><b>' + esc(regName(r.id)) + '</b><span class="num">' + have + '/' + C.REGION_SIZE + '</span></button>';
    }).join('');
    $('mapPath').setAttribute('d', path);
  }
  function pickStop(e) {
    var b = e.target.closest ? e.target.closest('[data-region]') : null;
    if (!b) return;
    C.setRegion(st, b.getAttribute('data-region')); view = st.region; save(); show('home');
  }

  /* ---------- home ---------- */
  function renderHome() {
    var reg = st.region, n = C.ownedCount(st, reg);
    regionChips($('regionList'), reg);
    $('packHero').innerHTML = packHTML(reg, 'basic');
    $('packHero').setAttribute('aria-label', t('a11y.openPack', { name: regName(reg) }));
    $('homeName').textContent = t('albumLine', { name: regName(reg) });
    $('homeCount').textContent = n + '/' + C.REGION_SIZE;
    $('homeBar').style.width = (n / C.REGION_SIZE * 100) + '%';
    $('albumSub').textContent = C.ownedCount(st) + '/' + C.ALL.length;
    $('battleSub').textContent = t('battleSub', { n: st.stage });
    var can = st.coins >= C.PACK_PRICE, btn = $('startBtn');
    btn.innerHTML = '<span>' + (can ? t('openPack') : t('earnCoins')) + '</span>';
    btn.classList.toggle('has-price', can);
    btn.setAttribute('data-mode', can ? 'pack' : 'mini');
    $('packHint').textContent = !can ? t('needCoins', { n: fmt(C.PACK_PRICE - st.coins) })
      : (n === C.REGION_SIZE ? t('guaranteeDone') : t('guarantee', { n: C.packsToGuarantee(st, reg) }));
    var pb = $('premiumBtn');
    pb.disabled = st.coins < C.PREMIUM_PRICE;
    /* say why it is greyed out instead of leaving a dead button */
    pb.firstElementChild.textContent = pb.disabled ? t('premiumNeed', { n: fmt(C.PREMIUM_PRICE - st.coins) }) : t('openPremium');
    pb.classList.toggle('has-price', !pb.disabled);
    pb.setAttribute('aria-label', pb.disabled ? t('premiumNeed', { n: fmt(C.PREMIUM_PRICE - st.coins) }) : t('a11y.premium', { p: fmt(C.PREMIUM_PRICE) }));
    var tb = $('tenBtn'), tenPrice = C.PACK_PRICE * C.TEN, tenShort = tenPrice - st.coins;
    tb.disabled = tenShort > 0;
    tb.firstElementChild.textContent = tb.disabled ? t('ten.need', { n: fmt(tenShort) }) : t('ten.open');
    tb.classList.toggle('has-price', !tb.disabled);
    renderAtt();
    renderWkCount();
    var se = C.season(st, today()), ready = C.seasonReady(st, today());
    $('seasonSub').textContent = t('season.sub', { n: Math.floor(se.stars / C.SEASON_PER_TIER), all: C.SEASON_TIERS, d: C.seasonDaysLeft(today()) });
    tileBadge($('seasonBtn'), ready, t('season.readyA11y', { n: ready }));
    fadeRegions();
    var dp = P && P.dailyPlan(today());
    if (dp) {
      var dOpen = P.dailyOpen(st, today()), wOpen = P.weekendOpen(st, wkToday());
      $('runSub').textContent = dOpen && wOpen ? t('runSubBoth') : wOpen ? t('runSubWk', { reg: regName(P.weekendPlan(P.weekendKey(wkToday())).reg) })
        : dOpen ? t('runSubDaily', { reg: regName(dp.reg) }) : t('runSub');
    }
    homeExtras();
  }
  /* how long until the weekend boss, or how long it still stays */
  function renderWkCount() {
    var box = $('wkCount'); if (!box || !P) return;
    var d = wkToday(), wk = P.weekendKey(d);
    if (wk) {
      var w = st.weekend && st.weekend.wk === wk ? st.weekend : null;
      var sunday = new Date(Date.parse(wk) + 86400000).toISOString().slice(0, 10);
      var end = new Date(sunday + 'T23:59:59'), h = Math.max(1, Math.ceil((end - new Date()) / 3600000));
      box.textContent = w && w.won ? t('wkc.won') : t('wkc.open', { n: Math.min(48, h) });
    } else {
      var left = Math.round((Date.parse(P.nextWeekend(d)) - Date.parse(d)) / 86400000);
      box.textContent = t('wkc.in', { n: left });
    }
  }
  /* a fade on the right edge says the region strip scrolls */
  function fadeRegions() {
    ['regionList', 'albumRegions', 'runRegions'].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.classList.toggle('has-more', el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    });
  }
  /* home extras: "something waiting" badges, a first-session guide and a wallet bump.
     Nothing new is saved: the guide reads st.packs / owned cards and keeps its step in
     sessionStorage; every bubble is pointer-events:none and sits in the page flow, so it
     never covers or swallows a tap on the pack, #startBtn or the tiles. */
  var COACH_KEY = 'monomint.cardalbum.coach', homeCoins = null, coachWired = false, coachSaid = 0;
  function coachGet() { try { return sessionStorage.getItem(COACH_KEY) || ''; } catch (e) { return ''; } }
  function coachSet(v) { try { sessionStorage.setItem(COACH_KEY, v); } catch (e) {} }
  function coachDone() { if (coachGet() === '1') coachSet('done'); var b = $('coachTip'); if (b && b.parentNode) b.parentNode.removeChild(b); }
  function tileBadge(tile, n, label) {
    if (!tile) return;
    var el = tile.querySelector('.hb');
    if (!n) { if (el) tile.removeChild(el); return; }
    if (!el) { el = document.createElement('i'); tile.appendChild(el); }
    el.className = 'hb' + (n === true ? ' hb--dot' : '');
    el.innerHTML = (n === true ? '' : '<b aria-hidden="true">' + (n > 99 ? '99+' : n) + '</b>') + '<span class="sr-only">' + esc(label) + '</span>';
  }
  function homeExtras() {
    /* badges: today's expedition, duplicates the album can sell (up to 영웅, like 겹친 카드 팔기) */
    var d = today(), dupes = 0;
    tileBadge($('runBtn'), !!(P && (P.dailyOpen(st, d) || P.weekendOpen(st, wkToday()))), t('hbRun'));
    C.REGIONS.forEach(function (r) { dupes += C.bulkPreview(st, r.id).cards; });
    tileBadge($('albumBtn'), dupes, t('hbDupes', { n: dupes }));
    renderGoalEntry();
    /* first session only: no pack opened and no card owned when the guide starts */
    var old = $('coachTip'), step = 0, fresh = st.packs === 0 && C.ownedCount(st) === 0, mark = coachGet();
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (fresh && mark !== 'done') { step = 1; coachSet('1'); }
    else if (mark === '1' && st.packs > 0) step = 2;
    if (step) {
      var tip = document.createElement('p'), at = step === 1 ? $('packHero') : document.querySelector('#startScreen .home-row');
      tip.id = 'coachTip'; tip.className = 'coach coach--' + step + (reduce ? ' is-still' : '');
      tip.setAttribute('aria-hidden', 'true');   /* the same hint is said once through #liveText */
      tip.textContent = step === 1 ? t('coachPack') : t('coachNext');
      if (at && at.parentNode) { at.parentNode.insertBefore(tip, at); if (coachSaid !== step) { coachSaid = step; $('liveText').textContent = tip.textContent; } }
    }
    if (!coachWired) {
      coachWired = true;
      ['albumBtn', 'runBtn', 'battleBtn'].forEach(function (id) { var b = $(id); if (b) b.addEventListener('click', coachDone); });
    }
    /* the home wallet gives a small bump when the coin count moved since the last look */
    var w = $('walletHome');
    if (w && homeCoins !== null && homeCoins !== st.coins && !reduce) {
      var up = st.coins > homeCoins;
      w.classList.remove('is-bump', 'is-up');
      setTimeout(function () { void w.offsetWidth; w.classList.add('is-bump'); if (up) w.classList.add('is-up'); }, up ? 520 : 0);
    }
    homeCoins = st.coins;
    $('packHero').classList.toggle('is-idle', !reduce);
  }
  /* 7-day check-in strip: days need not be in a row, day 7 is a free golden pack */
  function renderAtt() {
    var box = $('attBox'); if (!box) return;
    var a = st.att || { n: 0, last: '' }, can = C.canAttend(st, today()), html = '';
    for (var i = 0; i < C.ATT_DAYS; i++) {
      var got = i < a.n, now = can && i === a.n, last = i === C.ATT_DAYS - 1;
      html += '<li class="att-d' + (got ? ' is-got' : '') + (now ? ' is-now' : '') + (last ? ' is-gold' : '') + '"><b>' + (i + 1) + '</b><span>' + (last ? esc(t('attGold')) : '+' + C.ATT_COINS[i]) + '</span></li>';
    }
    box.innerHTML = '<p class="att-h"><em class="att-tt">' + esc(t('attTitle')) + (can ? '<i class="hb hb--dot hb--in" aria-hidden="true"></i><i class="sr-only">' + esc(t('hbAtt')) + '</i>' : '') + '</em><span>' + esc(t('attCount', { n: a.n })) + '</span></p><ol class="att-row">' + html + '</ol>' +
      '<button class="btn-ghost att-btn" id="attBtn" type="button"' + (can ? '' : ' disabled') + '>' + esc(can ? (a.n === C.ATT_DAYS - 1 ? t('attClaimGold') : t('attClaim', { n: C.ATT_COINS[a.n] })) : t('attDone')) + '</button>';
  }
  function claimAtt() {
    var res = C.attend(st, rnd, today());
    if (!res) return;
    C.addStars(st, 1, today());
    save();
    if (SND) SND.coin();
    var btn = $('attBtn');
    if (res.coins) { coinsFly(btn, 8); renderWallets(); renderHome(); $('liveText').textContent = t('attGot', { n: res.coins }); return; }
    if (res.pack) { flash(); showPack(res.pack, 'premium'); }
  }

  /* ---------- 도감 목표: 30 goals, a badge and 50–300 coins each (rules in cards.js) ---------- */
  var glSeen = null;   /* ready count at the last screen change; a rise shows the toast once */
  function goalName(id) { return t('goal.' + id); }
  function renderGoalEntry() {
    var ready = C.goalsReady(st).length, got = C.goalsClaimed(st), all = C.GOALS.length;
    var sub = $('glSub'); if (sub) sub.textContent = t('goal.tileSub', { n: got, all: all });
    tileBadge($('glBtn'), ready, t('goal.ready', { n: ready }));
    var pill = $('glAlbumBtn');
    if (pill) pill.innerHTML = esc(t('goal.pill', { n: got })) + (ready ? '<i class="gl-dot" aria-hidden="true"></i><span class="sr-only">' + esc(t('goal.ready', { n: ready })) + '</span>' : '');
  }
  function goalCheck() {
    var n = C.goalsReady(st).length;
    if (glSeen !== null && n > glSeen) goalToast();
    glSeen = n;
  }
  /* goals that filled up by a QA / developer tool don't announce themselves */
  function quietGoals() { glSeen = C.goalsReady(st).length; }
  function goalToast() {
    var old = document.querySelector('.gl-toast'); if (old && old.parentNode) old.parentNode.removeChild(old);
    var b = document.createElement('p'); b.className = 'gl-toast' + (reduce ? ' is-still' : ''); b.setAttribute('aria-hidden', 'true');
    b.innerHTML = '<span>' + esc(t('goal.toast')) + '</span>';
    document.body.appendChild(b); kill(b, 2600);
    $('liveText').textContent = t('goal.toast');
  }
  function goalBadge() {
    return '<span class="gl-badge" aria-hidden="true"><svg viewBox="0 0 32 32"><path class="gl-rib" d="M10 2h12l-3.5 9h-5z"/><circle class="gl-disc" cx="16" cy="20" r="10"/>' +
      '<path class="gl-star" d="M16 14.6l1.7 3.4 3.8.5-2.8 2.6.7 3.7-3.4-1.8-3.4 1.8.7-3.7-2.8-2.6 3.8-.5z"/></svg></span>';
  }
  function goalRank(g) { return st.ach[g.id] ? 2 : C.goalProgress(st, g).done ? 0 : 1; }
  function goalRow(g) {
    var p = C.goalProgress(st, g), got = !!st.ach[g.id], ready = p.done && !got, nm = goalName(g.id);
    return '<li class="gl-row' + (got ? ' is-got' : ready ? ' is-ready' : '') + '" data-id="' + g.id + '">' + goalBadge() +
      '<span class="gl-main"><b class="gl-name">' + esc(nm) + '</b>' +
      '<span class="gl-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + p.need + '" aria-valuenow="' + p.have + '" aria-label="' + esc(nm) + '"><i style="width:' + (p.have / p.need * 100) + '%"></i></span>' +
      '<span class="gl-meta"><span class="num">' + fmt(p.have) + '/' + fmt(p.need) + '</span><span class="gl-coin num"><i class="coin" aria-hidden="true"></i>' + fmt(g.coins) + '</span></span></span>' +
      (ready ? '<button class="btn-ghost btn-ghost--gold gl-claim" type="button" data-id="' + g.id + '" aria-label="' + esc(t('goal.claim') + ' · ' + nm + ' · ' + t('goal.coins', { n: fmt(g.coins) })) + '">' + esc(t('goal.claim')) + '</button>'
        : got ? '<span class="gl-done">' + esc(t('goal.claimed')) + '</span>' : '') + '</li>';
  }
  function goalGroupHead(k) {
    var list = C.GOALS.filter(function (g) { return g.group === k; }), got = list.filter(function (g) { return st.ach[g.id]; }).length;
    return '<span>' + esc(t('goal.g.' + k)) + '</span><span class="num">' + got + '/' + list.length + '</span>';
  }
  /* grouped; inside a group ready first, then in progress, then earned; groups with a ready goal come first */
  function renderGoals() {
    var keys = [], by = {};
    C.GOALS.forEach(function (g, i) { if (!by[g.group]) { by[g.group] = []; keys.push(g.group); } by[g.group].push({ g: g, i: i, r: goalRank(g) }); });
    var groups = keys.map(function (k, i) {
      var list = by[k].sort(function (a, b) { return a.r - b.r || a.i - b.i; });
      return { k: k, i: i, list: list, top: list[0].r };
    }).sort(function (a, b) { return a.top - b.top || a.i - b.i; });
    /* rewards that are waiting come first, in their own block */
    var ready = C.GOALS.filter(function (g) { return goalRank(g) === 0; });
    var html = ready.length ? '<section class="gl-group gl-ready" data-group="ready"><h3 class="gl-h"><span>' + esc(t('goal.g.ready')) + '</span><span class="num">' + ready.length + '</span></h3><ol class="gl-rows">' +
      ready.map(goalRow).join('') + '</ol></section>' : '';
    html += groups.map(function (o) {
      var rows = o.list.filter(function (x) { return x.r !== 0; });
      return rows.length ? '<section class="gl-group" data-group="' + o.k + '"><h3 class="gl-h">' + goalGroupHead(o.k) + '</h3><ol class="gl-rows">' +
        rows.map(function (x) { return goalRow(x.g); }).join('') + '</ol></section>' : '';
    }).join('');
    $('glList').innerHTML = html;
    var all = $('glAllBtn');
    all.hidden = !ready.length;
    all.textContent = t('goal.claimAll', { n: ready.length });
  }
  function claimAllUi() {
    var res = C.claimAllGoals(st, today());
    if (!res.ids.length) return 0;
    save();
    if (SND) SND.coin();
    buzz(12);
    coinsFly($('glAllBtn'), 10);
    renderWallets();
    renderGoals();
    $('liveText').textContent = t('goal.gotAll', { c: res.ids.length, n: fmt(res.coins) });
    quietGoals();
    renderGoalEntry();
    try { $('glClose').focus({ preventScroll: true }); } catch (e) {}
    return res.coins;
  }
  function openGoals() {
    renderGoals();
    $('glSheet').hidden = false;
    var b = $('glList').querySelector('.gl-claim') || $('glClose');
    try { b.focus({ preventScroll: true }); } catch (e) {}
  }
  function closeGoals() { $('glSheet').hidden = true; renderGoalEntry(); }
  function claimGoalUi(id) {
    var btn = $('glList').querySelector('.gl-claim[data-id="' + id + '"]');
    var n = C.claimGoal(st, id, today());
    if (!n) return 0;
    save();
    if (SND) SND.coin();
    buzz(12);
    if (btn) coinsFly(btn, 8);
    renderWallets();
    var li = btn && btn.closest('.gl-row');
    if (li) {
      var box = document.createElement('ol'); box.innerHTML = goalRow(C.GOAL[id]);
      var row = box.firstChild; if (!reduce) row.classList.add('gl-pop');
      li.parentNode.replaceChild(row, li);
      var sec = row.closest('.gl-group'); if (sec && sec.getAttribute('data-group') !== 'ready') sec.querySelector('.gl-h').innerHTML = goalGroupHead(sec.getAttribute('data-group'));
      var left = C.goalsReady(st).length;
      $('glAllBtn').hidden = !left; $('glAllBtn').textContent = t('goal.claimAll', { n: left });
    }
    $('liveText').textContent = t('goal.got', { name: goalName(id), n: fmt(n) });
    glSeen = C.goalsReady(st).length;
    renderGoalEntry();
    var next = $('glList').querySelector('.gl-claim') || $('glClose');
    try { next.focus({ preventScroll: true }); } catch (e) {}
    return n;
  }

  /* ---------- effects (≤ 60 particles live, transform/opacity only) ---------- */
  var FX_MAX = 60;
  function centerOf(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function kill(el, ms) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms); }
  function burst(x, y, n, colors, dist) {
    var fx = $('fx');
    if (reduce) n = Math.min(n, 6);
    n = Math.min(n, FX_MAX - fx.childElementCount);
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i'), a = Math.random() * Math.PI * 2, d = (dist || 140) * (0.4 + Math.random() * 0.75);
      var s = 0.5 + Math.random() * 1.1, col = colors[i % colors.length];
      p.className = 'spark';
      p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.background = col; p.style.color = col;
      fx.appendChild(p);
      var dur = 700 + Math.random() * 600;
      if (p.animate) p.animate([
        { transform: 'translate(-50%,-50%) scale(' + s + ')', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + Math.round(Math.cos(a) * d) + 'px), calc(-50% + ' + Math.round(Math.sin(a) * d + 40) + 'px)) scale(.2)', opacity: 0 }
      ], { duration: dur, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
      kill(p, dur + 60);
    }
  }
  /* a short buzz on phones that have it (never with reduced motion) */
  function buzz(p) { try { if (!reduce && navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function flash() {
    if (reduce) return;
    var f = document.createElement('i'); f.className = 'flash';
    $('fx').appendChild(f); kill(f, 600);
  }
  function coinsFly(from, n) {
    var to = walletEl();
    if (!to || !from) return;
    var a = centerOf(from), b = centerOf(to);
    n = reduce ? 2 : Math.min(n, FX_MAX - $('fx').childElementCount);
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i'); p.className = 'coin-fly';
      p.style.left = (a.x - 8) + 'px'; p.style.top = (a.y - 8) + 'px';
      document.body.appendChild(p);
      var mx = Math.random() * 80 - 40, d = 650 + i * 60;
      if (p.animate) p.animate([
        { transform: 'translate(0,0)', opacity: 1 },
        { transform: 'translate(' + mx + 'px,' + (-50 - Math.random() * 30) + 'px)', opacity: 1, offset: .35 },
        { transform: 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px) scale(.6)', opacity: .2 }
      ], { duration: d, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
      kill(p, d + 40);
    }
  }
  /* tearing: foil scraps fly off the strip and a beam of light rises from the seam */
  function shards(pk, glow) {
    var fx = $('fx'), r = pk.getBoundingClientRect(), y = r.top + r.height * 0.07;
    var beam = document.createElement('i'); beam.className = 'seam-beam';
    beam.style.left = r.left + 'px'; beam.style.width = r.width + 'px'; beam.style.top = (y - r.height * 0.9) + 'px'; beam.style.height = (r.height * 0.9) + 'px';
    beam.style.setProperty('--glow', glow);
    fx.appendChild(beam); kill(beam, 1100);
    var n = Math.min(14, FX_MAX - fx.childElementCount), cols = ['#fff8e6', '#e9d9b0', '#c9d6e3', glow];
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i'), x = r.left + r.width * (0.08 + 0.84 * i / Math.max(1, n - 1));
      p.className = 'shard';
      p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.background = cols[i % cols.length];
      fx.appendChild(p);
      var dx = (Math.random() - 0.3) * 120, dy = -60 - Math.random() * 110, rot = Math.round(Math.random() * 540 - 270), dur = 650 + Math.random() * 450;
      if (p.animate) p.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + Math.round(dx) + 'px), calc(-50% + ' + Math.round(dy) + 'px)) rotate(' + rot + 'deg)', opacity: 1, offset: .55 },
        { transform: 'translate(calc(-50% + ' + Math.round(dx * 1.3) + 'px), calc(-50% + ' + Math.round(dy * 0.4 + 90) + 'px)) rotate(' + (rot * 1.6) + 'deg)', opacity: 0 }
      ], { duration: dur, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
      kill(p, dur + 60);
    }
  }
  /* a ring of light from the card (SR and up) and a banner across the stage (UR, SEC) */
  function wave(x, y, col) {
    var w = document.createElement('i'); w.className = 'ring-wave';
    w.style.left = x + 'px'; w.style.top = y + 'px'; w.style.color = col;
    $('fx').appendChild(w); kill(w, 900);
  }
  function banner(c) {
    var old = $('packStage').querySelector('.pull-banner'); if (old) old.parentNode.removeChild(old);
    var b = document.createElement('p'); b.className = 'pull-banner t-' + c.r; b.setAttribute('aria-hidden', 'true');
    b.innerHTML = '<span>' + esc(t(c.tier >= 5 ? 'pull.sec' : 'pull.ur')) + '</span>';
    $('packStage').appendChild(b); kill(b, 1700);
  }

  /* one bright centre per reveal; at most one flash (≤ 3 flashes a second) */
  var TIER_FX = [
    { n: 0 }, { n: 8, c: ['#eef3f8', '#c9d6e3'] }, { n: 22, c: ['#fff1c0', '#e2c27a', '#ffffff'] },
    { n: 34, c: ['#ffd2a8', '#f0a35e', '#fff1c0'], flash: true }, { n: 50, c: ['#fff4c8', '#ffd98a', '#e2c27a', '#ffffff'], flash: true, rays: true },
    { n: 60, c: ['#ff9ab4', '#ffd27a', '#9be3a8', '#8fc8ff', '#c7b2ff', '#ffffff'], flash: true, rays: true }
  ];

  /* ---------- pack ---------- */
  var pack = null;          // { res, kind, top, flipped, torn, busy }
  var lastKind = 'basic';
  /* 꾹 누르기: a UR/SEC on top can be held until a ring fills (a plain tap still opens it) */
  var HOLD_PRE = 160, HOLD_MS = 850, hold = null, holdEat = false;
  function cardAt(i) { return pack && pack.res.cards[i] ? C.BY_ID[pack.res.cards[i].id] : null; }
  /* the card on top gives itself away a little: SR and up glow in their colour, UR/SEC tremble */
  function hintTop() {
    if (!pack || $('fan').classList.contains('is-summary')) return;
    var pc = $('fan').children[pack.top], c = cardAt(pack.top);
    if (!pc || !c || pc.classList.contains('is-flip')) return;
    pc.style.setProperty('--tc', RC[c.r]);
    pc.classList.toggle('is-hint', c.tier >= 3);
    pc.classList.toggle('is-hint-hot', c.tier >= 4);
    $('packSum').textContent = t(c.tier >= 4 && !reduce ? 'holdHint' : 'tapReveal');
  }
  function holdStart(e) {
    holdEat = false;
    if (!pack || pack.busy || reduce || hold || (e.button && e.button !== 0)) return;
    if ($('fan').classList.contains('is-summary')) return;
    var b = e.target && e.target.closest ? e.target.closest('.pc') : null;
    if (!b || +b.getAttribute('data-i') !== pack.top || b.classList.contains('is-flip')) return;
    var c = cardAt(pack.top); if (!c || c.tier < 4) return;
    var i = pack.top;
    /* a short tap never sees the ring: it only shows once the press lasts a moment */
    hold = { el: b, ring: null, pre: setTimeout(function () {
      if (!hold || hold.el !== b) return;
      var ring = document.createElement('i');
      ring.className = 'pc-hold'; ring.setAttribute('aria-hidden', 'true');
      ring.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="f" cx="50" cy="50" r="44"/></svg>';
      b.style.setProperty('--tc', RC[c.r]);
      b.style.setProperty('--hold', HOLD_MS + 'ms');
      b.appendChild(ring); hold.ring = ring;
      b.classList.add('is-hold');
      $('rays').className = 'rays on t-' + c.r;
      if (SND) SND.tell(c.tier);
      buzz(10);
    }, HOLD_PRE), timer: setTimeout(function () {
      holdEnd();
      if (pack && pack.top === i && !b.classList.contains('is-flip')) { holdEat = true; reveal(i, false, true); }
    }, HOLD_PRE + HOLD_MS) };
  }
  function holdEnd() {
    if (!hold) return;
    clearTimeout(hold.pre); clearTimeout(hold.timer);
    hold.el.classList.remove('is-hold');
    if (hold.ring && hold.ring.parentNode) hold.ring.parentNode.removeChild(hold.ring);
    hold = null;
  }
  /* NEW lands like a stamp; a copy shows what it adds (+1 → Lv N) */
  function lvAt(i) {
    var id = pack.res.cards[i].id, later = 0;
    for (var j = i + 1; j < pack.res.cards.length; j++) if (pack.res.cards[j].id === id) later++;
    return Math.max(1, (st.owned[id] || 0) - later);
  }
  function markCard(pc, i) {
    var x = pack.res.cards[i];
    if (x.isNew) {
      pc.classList.add('is-stamp');
      if (!reduce) setTimeout(function () { if (SND) SND.note(9, 'ch'); buzz(8); }, 430);
      return;
    }
    var lv = lvAt(i), chip = document.createElement('b');
    chip.className = 'pc-up' + (lv === 5 || lv === 9 ? ' is-lv' : '');
    chip.setAttribute('aria-hidden', 'true');
    chip.textContent = t('dupLv', { n: lv });
    pc.appendChild(chip); kill(chip, 1900);
  }
  /* SEC: the room goes dark, the rays take over and the card steps forward */
  function secClear() {
    var d = $('packStage').querySelector('.sec-dim'); if (d && d.parentNode) d.parentNode.removeChild(d);
    $('packScreen').classList.remove('is-sec');
    var on = $('fan').querySelectorAll('.pc.is-sec');
    for (var k = 0; k < on.length; k++) on[k].classList.remove('is-sec');
  }
  function secMoment(pc, i) {
    secClear();
    var stg = $('packStage'), d = document.createElement('i');
    d.className = 'sec-dim'; d.setAttribute('aria-hidden', 'true');
    stg.insertBefore(d, stg.firstChild); kill(d, 2000);
    $('packScreen').classList.add('is-sec');
    pc.classList.add('is-sec'); pc.style.zIndex = '30'; pc.style.setProperty('--s', '1.12');
    if (SND && SND.boom) SND.boom(true);
    setTimeout(function () { var p = centerOf(pc); wave(p.x, p.y, '#ffffff'); burst(p.x, p.y, 18, TIER_FX[5].c, 220); }, 380);
    setTimeout(function () {
      if (!pc.classList.contains('is-sec')) return;
      secClear();
      if (pack && pack.top === i && !$('fan').classList.contains('is-summary')) { pc.style.setProperty('--s', '1'); pc.style.zIndex = '20'; }
    }, 1800);
  }
  (function () {
    var fan = $('fan'); if (!fan) return;
    fan.addEventListener('pointerdown', holdStart);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { fan.addEventListener(ev, holdEnd); });
    fan.addEventListener('contextmenu', function (e) { if (hold) e.preventDefault(); });
    fan.addEventListener('keydown', function () { holdEat = false; });
  })();
  /* 주말 보스 day: today, or in 개발자 모드 the Saturday that the dev button made today count as */
  var WK_DEV_KEY = 'monomint.cardalbum.devwk';
  function wkToday() {
    var d = today();
    if (!DEV) return d;
    try { var o = JSON.parse(localStorage.getItem(WK_DEV_KEY) || 'null'); if (o && o.real === d && P && P.weekendKey(o.as)) return o.as; } catch (e) {}
    return d;
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function buy(kind) {
    kind = kind === 'premium' ? 'premium' : 'basic';
    if (st.coins < C.priceOf(kind)) { if (kind === 'basic') show('hub'); return null; }
    var res = C.openPack(st, rnd, st.region, kind, today());
    if (!res) return null;
    lastKind = kind;
    C.addStars(st, 1, today());
    save();
    showPack(res, kind);
    return res;
  }
  function showPack(res, kind) {
    holdEnd(); holdEat = false;
    pack = { res: res, kind: kind, top: 0, flipped: 0, torn: false, busy: false };
    var wrap = $('packOpen');
    wrap.innerHTML = '<span class="tear-guide" aria-hidden="true"><i id="tearLine"></i></span>' + packHTML(res.reg, kind);
    wrap.hidden = false; wrap.disabled = false;
    $('fan').innerHTML = ''; $('fan').className = 'fan';
    $('countDots').innerHTML = '';
    $('packTip').hidden = false;
    $('revealTag').textContent = ''; $('revealTag').className = 'reveal-tag';
    $('rays').className = 'rays';
    secClear();
    $('packSum').textContent = '';
    if ($('packProg')) $('packProg').hidden = true;
    ['flipAllBtn', 'packDoneBtn', 'packAgainBtn'].forEach(function (id) { $(id).hidden = true; });
    $('countDots').hidden = false;
    $('packScreen').classList.remove('is-done');
    show('pack');
    if (SND) SND.crinkle();
    setTimeout(function () { try { wrap.focus({ preventScroll: true }); } catch (e) {} }, 50);
  }
  /* drag along the top strip to tear; a tap tears too */
  var drag = null;
  function tearDown(e) {
    if (!pack || pack.torn) return;
    var r = $('packOpen').getBoundingClientRect();
    drag = { x: e.clientX, w: r.width, moved: 0 };
    if (SND) SND.crinkle();
  }
  function tearMove(e) {
    var pk = $('packOpen').querySelector('.pack');
    if (pk && !reduce) {
      var r = $('packOpen').getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      pk.style.setProperty('--mx', Math.round(px * 100) + '%');
      pk.style.setProperty('--ry', ((px - 0.5) * 14).toFixed(1) + 'deg');
      pk.style.setProperty('--rx', ((0.5 - py) * 10).toFixed(1) + 'deg');
    }
    if (!drag || !pack || pack.torn) return;
    var p = Math.max(0, Math.min(1, Math.abs(e.clientX - drag.x) / (drag.w * 0.7)));
    drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x));
    var line = $('tearLine'); if (line) line.style.setProperty('--tear', Math.round(p * 100) + '%');
    if (p >= 1) { drag = null; tear(); }
  }
  function tearUp() {
    if (!drag) return;
    var line = $('tearLine'); if (line && pack && !pack.torn) line.style.setProperty('--tear', '0%');
    drag = null;
  }
  function tear() {
    if (!pack || pack.torn) return false;
    pack.torn = true;
    var pk = $('packOpen').querySelector('.pack');
    $('packTip').hidden = true;
    if (SND) SND.tear();
    if (pk) {
      /* the light in the seam takes the colour of the best card inside */
      var best = pack.res.cards[pack.res.cards.length - 1];
      pk.style.setProperty('--glow', RC[C.BY_ID[best.id].r]);
      pk.classList.add('is-shake'); pk.classList.add('is-torn');
      if (C.BY_ID[best.id].tier >= 4) pk.classList.add('is-hot');   /* something big inside: the pack trembles harder */
      if (!reduce) shards(pk, RC[C.BY_ID[best.id].r]);
      buzz(C.BY_ID[best.id].tier >= 4 ? [20, 60, 30] : 15);
    }
    setTimeout(deal, reduce ? 60 : 520);
    return true;
  }
  function stackPos(pc, p) {
    pc.style.setProperty('--x', '0px');
    pc.style.setProperty('--y', (p * 5) + 'px');
    pc.style.setProperty('--rot', (p === 0 ? 0 : (p % 2 ? -1.4 : 1.2) * p) + 'deg');
    pc.style.setProperty('--s', '1');
    pc.style.zIndex = String(20 - p);
  }
  function deal() {
    if (!pack) return;
    var wrap = $('packOpen'), pk = wrap.querySelector('.pack');
    if (pk) pk.classList.add('is-gone');
    var fan = $('fan'), dots = $('countDots'), html = '', dh = '';
    pack.res.cards.forEach(function (x, i) {
      html += '<button class="pc" type="button" data-i="' + i + '" aria-label="' + esc(t('a11y.cardBack', { i: i + 1 })) + '"><span class="pc-in">' + backHTML() + cardHTML(x.id, { isNew: x.isNew }) + '</span></button>';
      dh += '<i></i>';
    });
    fan.innerHTML = html; dots.innerHTML = dh;
    var pcs = fan.children;
    for (var i = 0; i < pcs.length; i++) {
      stackPos(pcs[i], i);
      if (!reduce && pcs[i].animate) pcs[i].animate([{ opacity: 0, translate: '0 60px' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: i * 50, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    }
    fan.classList.add('is-on');
    if (SND) SND.slide();
    setTimeout(function () { wrap.hidden = true; }, reduce ? 0 : 560);
    $('flipAllBtn').hidden = false;
    $('packSum').textContent = t('tapReveal');
    hintTop();
    setTimeout(function () { if (pcs[0]) try { pcs[0].focus({ preventScroll: true }); } catch (e) {} }, 80);
  }
  function setTag(c) {
    var R = C.RARITIES[c.tier], tag = $('revealTag');
    tag.className = 'reveal-tag t-' + c.r;
    tag.innerHTML = esc(rar(c)) + ' · ' + R.code + ' ' + R.mark + '<b>' + esc(nameOf(c)) + '</b>';
  }
  function reveal(i, quick, held) {
    var pc = $('fan').children[i];
    if (!pc || pc.classList.contains('is-flip')) return;
    var x = pack.res.cards[i], c = C.BY_ID[x.id], fx = TIER_FX[c.tier];
    function doFlip() {
      pc.classList.remove('is-tell', 'is-tell-hot', 'is-hint', 'is-hint-hot');
      pc.classList.add('is-flip');
      pc.setAttribute('aria-label', t('a11y.card', { name: nameOf(c), rar: rar(c) }));
      pack.flipped += 1;
      var dot = $('countDots').children[i]; if (dot) dot.className = 'on';
      if (quick) return;
      if (SND) SND.flip(c.tier);
      setTag(c);
      $('rays').className = 'rays' + (fx.rays ? ' on t-' + c.r : '');
      var p = centerOf(pc);
      if (fx.n) burst(p.x, p.y, fx.n, fx.c, 120 + c.tier * 30);
      if (fx.flash) flash();
      if (!reduce && c.tier >= 3) wave(p.x, p.y, RC[c.r]);
      if (!reduce && c.tier >= 4) banner(c);
      if (c.tier >= 3) buzz(c.tier >= 4 ? [15, 50, 15, 50, 40] : 20);
      pc.classList.toggle('is-big', c.tier >= 4);
      $('liveText').textContent = nameOf(c) + ' · ' + rar(c);
      $('packSum').textContent = t('tapReveal');
      markCard(pc, i);
      if (!reduce && c.tier >= 5) secMoment(pc, i);
    }
    if (held) { pack.busy = true; doFlip(); setTimeout(function () { if (pack) pack.busy = false; }, c.tier >= 5 ? 700 : 320); return; }
    if (quick || reduce || c.tier < 2) { doFlip(); return; }
    pack.busy = true;
    pc.style.setProperty('--tc', RC[c.r]);
    pc.classList.add('is-tell');
    if (c.tier >= 4) pc.classList.add('is-tell-hot');
    if (c.tier >= 4) $('rays').className = 'rays on t-' + c.r;
    if (SND) SND.tell(c.tier);
    setTimeout(function () { doFlip(); setTimeout(function () { if (pack) pack.busy = false; }, 260); }, c.tier >= 4 ? 950 : c.tier >= 3 ? 700 : 440);
  }
  function next() {
    var fan = $('fan'), pcs = fan.children, cur = pcs[pack.top];
    if (!cur) return;
    var w = $('packStage').clientWidth || 390;
    cur.style.setProperty('--x', (-w * 0.9) + 'px');
    cur.style.setProperty('--rot', '-14deg');
    cur.classList.add('is-out');
    if (SND) SND.slide();
    pack.top += 1;
    for (var i = pack.top; i < pcs.length; i++) stackPos(pcs[i], i - pack.top);
    if (pack.top >= pcs.length) summary();
    else { hintTop(); try { pcs[pack.top].focus({ preventScroll: true }); } catch (e) {} }
  }
  function tapCard(i) {
    if (holdEat) { holdEat = false; return; }   /* the click that ends a finished hold */
    if (!pack || pack.busy) return;
    if ($('fan').classList.contains('is-summary')) { openDetail(pack.res.cards[i].id); return; }
    if (i !== pack.top) return;
    var pc = $('fan').children[i];
    if (!pc.classList.contains('is-flip')) reveal(i);
    else next();
  }
  function flipAll() {
    if (!pack) return;
    if (!pack.torn) { pack.torn = true; $('packTip').hidden = true; deal(); }
    holdEnd();
    var pcs = $('fan').children, k = 0;
    for (var i = 0; i < pcs.length; i++) {
      if (pcs[i].classList.contains('is-flip')) continue;
      /* a quick cascade: the flips start one after another (the count is final at once) */
      var pin = pcs[i].querySelector('.pc-in');
      if (!reduce && pin) { pin.style.transitionDelay = (k * 90) + 'ms'; (function (d) { setTimeout(function () { if (SND) SND.flip(0); }, d); })(k * 90); }
      reveal(i, true); k++;
    }
    pack.busy = false;
    summary();
    if (reduce || !k) return;
    var bi = bestIndex(), bc = cardAt(bi), cur = pack;
    setTimeout(function () {
      if (pack !== cur) return;
      for (var j = 0; j < pcs.length; j++) { var q = pcs[j].querySelector('.pc-in'); if (q) q.style.transitionDelay = ''; }
    }, k * 90 + 700);
    if (!bc || bc.tier < 2) return;
    setTimeout(function () {
      if (pack !== cur || !pcs[bi]) return;
      var p = centerOf(pcs[bi]);
      if (SND) SND.flip(bc.tier);
      burst(p.x, p.y, TIER_FX[bc.tier].n, TIER_FX[bc.tier].c, 100 + bc.tier * 24);
      if (bc.tier >= 3) wave(p.x, p.y, RC[bc.r]);
      if (bc.tier >= 4) buzz([15, 50, 30]);
    }, k * 90 + 520);
  }
  /* the best card of the pack (the highest tier; the later one on a tie) */
  function bestIndex() {
    var b = 0, cs = pack.res.cards;
    for (var i = 1; i < cs.length; i++) if (C.BY_ID[cs[i].id].tier >= C.BY_ID[cs[b].id].tier) b = i;
    return b;
  }
  function layoutSummary() {
    var pcs = $('fan').children, stage = $('packStage');
    var W = stage.clientWidth || 390, H = stage.clientHeight || 600;
    var base = pcs[0] ? pcs[0].offsetWidth || 240 : 240;
    var gap = 10, w = Math.min(124, (W - 28) / 3, (H - 96) / 2 * 63 / 88), s = w / base, h = w * 88 / 63;
    var top = -h / 2 - gap / 2 + 24;   /* the two rows sit in the middle, under the header */
    /* the best card takes the middle of the top row, under a spotlight */
    var bi = pack ? bestIndex() : -1, slots = [], free = [0, 2, 3, 4];
    for (var j = 0; j < pcs.length; j++) slots[j] = j === bi && pcs.length === 5 ? 1 : (pcs.length === 5 ? free.shift() : j);
    for (var i = 0; i < pcs.length; i++) {
      var sl = slots[i], row = sl < 3 ? 0 : 1, inRow = row ? 2 : 3, col = row ? sl - 3 : sl, isB = i === bi;
      var x = (col - (inRow - 1) / 2) * (w + gap), y = top + row * (h + gap + 4);
      pcs[i].classList.remove('is-out');
      pcs[i].style.setProperty('--x', Math.round(x) + 'px');
      pcs[i].style.setProperty('--y', Math.round(y) + 'px');
      pcs[i].style.setProperty('--rot', '0deg');
      pcs[i].style.setProperty('--s', (isB ? s * 1.08 : s).toFixed(3));
      pcs[i].style.zIndex = String(isB ? 16 : 10 + i);
      pcs[i].classList.toggle('is-best', isB);
      if (isB) { var bc = cardAt(i); if (bc) pcs[i].style.setProperty('--tc', RC[bc.r]); }
    }
  }
  function summary() {
    var fan = $('fan');
    holdEnd(); secClear();
    fan.classList.add('is-summary');
    $('packScreen').classList.add('is-done');
    $('countDots').hidden = true;
    layoutSummary();
    $('rays').className = 'rays';
    var best = cardAt(bestIndex()), tag = $('revealTag');
    tag.className = 'reveal-tag is-result t-' + best.r;
    tag.innerHTML = '<b>' + esc(t('packResult')) + '</b><small>' + esc(t('packBest', { rar: rar(best), name: nameOf(best) })) + '</small>';
    /* a copy stays in the album; say so on the card itself */
    var pcs = fan.children;
    pack.res.cards.forEach(function (x, i) {
      var old = pcs[i] && pcs[i].querySelector('.pc-dup'); if (old) old.parentNode.removeChild(old);
      var up = pcs[i] && pcs[i].querySelector('.pc-up'); if (up) up.parentNode.removeChild(up);
      if (x.isNew || !pcs[i]) return;
      var d = document.createElement('b'); d.className = 'pc-dup';
      d.textContent = t('dupBadge', { n: lvAt(i) });
      pcs[i].appendChild(d);
    });
    var nNew = pack.res.cards.filter(function (x) { return x.isNew; }).length;
    var txt = t('sumNew', { n: nNew }) + ' · ' + t('sumDup', { n: pack.res.cards.length - nNew });
    if (pack.res.guaranteed) txt += ' · ' + t('sumGuarantee');
    if (pack.res.cards.length > nNew) txt += ' · ' + t('dupKept');
    /* a copy that pushes a card to 5 or 9 turns its frame silver or gold: say so */
    var seenUp = {}, ups = [];
    pack.res.cards.forEach(function (x) {
      if (seenUp[x.id]) return; seenUp[x.id] = 1;
      var after = st.owned[x.id] || 0, got = pack.res.cards.filter(function (y) { return y.id === x.id; }).length, before = after - got;
      if (before < 9 && after >= 9) ups.push(t('sumUp9', { name: nameOf(C.BY_ID[x.id]) }));
      else if (before < 5 && after >= 5) ups.push(t('sumUp5', { name: nameOf(C.BY_ID[x.id]) }));
    });
    if (ups.length) txt += ' · ' + ups.slice(0, 2).join(' · ');
    $('packSum').textContent = txt;
    if (ups.length && SND) SND.flip(3);
    packProgress();
    $('flipAllBtn').hidden = true;
    $('packDoneBtn').hidden = false;
    var ag = $('packAgainBtn'), price = C.priceOf(lastKind);
    ag.hidden = st.coins < price;
    ag.setAttribute('data-price', fmt(price));
    ag.innerHTML = '<span>' + t(lastKind === 'premium' ? 'againPremium' : 'again') + '</span>';
    if (pack.res.completed) setTimeout(function () { showDone(pack ? pack.res.reg : st.region); }, reduce ? 0 : 900);
  }
  /* the album line climbs from what you had to what you have now */
  function packProgress() {
    var reg = pack.res.reg, after = C.ownedCount(st, reg), nNew = pack.res.cards.filter(function (x) { return x.isNew; }).length, before = Math.max(0, after - nNew);
    var box = $('packProg'); if (!box) return;
    box.hidden = false;
    box.innerHTML = '<span class="pp-l">' + esc(t('albumLine', { name: regName(reg) })) + '</span><b class="pp-n num">' + before + '/' + C.REGION_SIZE + '</b>' +
      (nNew ? '<em class="pp-up">+' + nNew + '</em>' : '') + '<span class="pp-bar"><i style="width:' + (before / C.REGION_SIZE * 100) + '%"></i></span>';
    if (!nNew) return;
    var num = box.querySelector('.pp-n'), bar = box.querySelector('.pp-bar i'), k = before;
    setTimeout(function () { bar.style.width = (after / C.REGION_SIZE * 100) + '%'; }, reduce ? 0 : 200);
    (function up() {
      if (k >= after || !pack) { num.textContent = after + '/' + C.REGION_SIZE; return; }
      k++; num.textContent = k + '/' + C.REGION_SIZE; num.classList.remove('is-bump'); void num.offsetWidth; num.classList.add('is-bump');
      if (SND) SND.note(Math.min(10, k % 11), 'ch');
      setTimeout(up, reduce ? 0 : 220);
    })();
  }
  function packDone() {
    if (!pack) { show('album'); return; }
    view = pack.res.reg;
    pack = null;
    show('album');
  }

  /* ---------- 10팩 한 번에 ---------- */
  var ten = null, tenTimers = [], tenPending = null;
  function tenCelebrate() { if (!tenPending) return false; var reg = tenPending; tenPending = null; showDone(reg); return true; }
  function tenStop() { tenTimers.forEach(clearTimeout); tenTimers = []; }
  function buyTen() {
    if (tenCelebrate()) return null;
    var owned = {};
    for (var id in st.owned) owned[id] = st.owned[id];
    var packs = C.openTen(st, rnd, st.region, today());
    if (!packs || !packs.length) return null;
    C.addStars(st, packs.length, today());
    save();
    showTen(packs, owned);
    return packs;
  }
  function showTen(packs, before) {
    tenStop();
    var cards = [], nNew = 0, shardsGot = 0, dupN = 0, guar = 0, completed = null;
    packs.forEach(function (p) {
      p.cards.forEach(function (x) {
        var c = C.BY_ID[x.id];
        cards.push({ id: x.id, isNew: x.isNew });
        if (x.isNew) nNew++; else { dupN++; shardsGot += C.SHARD_GET[c.tier]; }
      });
      if (p.guaranteed) guar++;
      if (p.completed) completed = p.reg;
    });
    /* weakest first, so the best card turns last and sits at the end */
    cards.sort(function (a, b) { return C.BY_ID[a.id].tier - C.BY_ID[b.id].tier || (a.isNew ? 1 : 0) - (b.isNew ? 1 : 0); });
    var ups = [];
    Object.keys(st.owned).forEach(function (id) {
      var a = before[id] || 0, b = st.owned[id] || 0;
      if (b === a || !C.BY_ID[id] || C.BY_ID[id].keep) return;
      if (a < 9 && b >= 9) ups.push(t('sumUp9', { name: nameOf(C.BY_ID[id]) }));
      else if (a < 5 && b >= 5) ups.push(t('sumUp5', { name: nameOf(C.BY_ID[id]) }));
    });
    var reg = packs[0].reg;
    ten = { cards: cards, reg: reg, done: false, nNew: nNew, dupN: dupN, shards: shardsGot, ups: ups, guar: guar, completed: completed };
    $('tenGrid').innerHTML = cards.map(function (x, i) {
      var c = C.BY_ID[x.id];
      return '<button class="tc r-' + c.r + '" type="button" data-i="' + i + '" style="--tc:' + RC[c.r] + '" aria-label="' + esc(t('a11y.cardBack', { i: i + 1 })) + '"><span class="pc-in">' + backHTML() + cardHTML(x.id, { sm: true }) + '</span>' +
        '<b class="tc-tag' + (x.isNew ? ' is-new' : '') + '">' + esc(x.isNew ? t('newBadge') : t('dupShort')) + '</b></button>';
    }).join('');
    $('tenSum').textContent = t('ten.opening', { name: regName(reg) });
    $('tenSkip').hidden = false; $('tenDone').hidden = true; $('tenAgain').hidden = true;
    show('ten');
    if (SND) SND.tear();
    if (reduce) { tenFinish(); return; }
    var at = 300;
    cards.forEach(function (x, i) {
      var tier = C.BY_ID[x.id].tier;
      at += tier >= 4 ? 620 : tier >= 3 ? 380 : tier >= 2 ? 160 : 55;
      tenTimers.push(setTimeout(function () { tenFlip(i, true); if (i === cards.length - 1) tenTimers.push(setTimeout(tenFinish, 420)); }, at));
    });
  }
  function tenFlip(i, loud) {
    var el = $('tenGrid').children[i];
    if (!el || !ten || el.classList.contains('is-flip')) return;
    var c = C.BY_ID[ten.cards[i].id];
    el.classList.add('is-flip');
    el.setAttribute('aria-label', t('a11y.card', { name: nameOf(c), rar: rar(c) }));
    if (!loud) return;
    if (SND) SND.flip(c.tier);
    if (c.tier >= 3) {
      try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
      var p = centerOf(el); burst(p.x, p.y, TIER_FX[c.tier].n, TIER_FX[c.tier].c, 80 + c.tier * 16); wave(p.x, p.y, RC[c.r]);
      buzz(c.tier >= 4 ? [15, 50, 30] : 18);
    }
  }
  function tenFinish() {
    if (!ten) return;
    tenStop();
    for (var i = 0; i < ten.cards.length; i++) tenFlip(i, false);
    if (ten.done) return;
    ten.done = true;
    var last = ten.cards.length - 1, el = $('tenGrid').children[last];
    if (el && C.BY_ID[ten.cards[last].id].tier >= 2) el.classList.add('is-best');
    var parts = [t('ten.new', { n: ten.nNew }), t('ten.dup', { n: ten.dupN, s: fmt(ten.shards) })];
    if (ten.guar) parts.push(t('ten.guar', { n: ten.guar }));
    $('tenSum').innerHTML = '<b>' + esc(parts[0]) + '</b><span>' + esc(parts.slice(1).join(' · ')) + '</span>' +
      (ten.ups.length ? '<span class="ten-up">' + esc(ten.ups.slice(0, 3).join(' · ') + (ten.ups.length > 3 ? ' +' + (ten.ups.length - 3) : '')) + '</span>' : '');
    $('tenSkip').hidden = true; $('tenDone').hidden = false;
    $('tenAgain').hidden = st.coins < C.PACK_PRICE * C.TEN;
    if (SND && ten.nNew) SND.coin();
    if (ten.completed) { tenPending = ten.completed; tenTimers.push(setTimeout(tenCelebrate, reduce ? 0 : 600)); }
  }
  function tenDone() { if (ten) view = ten.reg; ten = null; tenStop(); show('album'); tenCelebrate(); }

  /* ---------- 4주 시즌 길 ---------- */
  function rewardText(w) {
    return w.pack ? t('season.rPack') : w.coins ? t('season.rCoins', { n: w.coins }) : t('season.rShards', { n: w.shards });
  }
  function renderSeason() {
    var d = today(), se = C.season(st, d), reached = Math.floor(se.stars / C.SEASON_PER_TIER), ready = C.seasonReady(st, d), html = '';
    $('seasonHead').textContent = t('season.head', { s: se.stars, all: C.SEASON_TIERS * C.SEASON_PER_TIER, d: C.seasonDaysLeft(d) });
    for (var i = 1; i <= C.SEASON_TIERS; i++) {
      var w = C.seasonReward(i), state = i <= se.claimed ? 'got' : i <= reached ? 'ready' : 'lock';
      html += '<li class="sn-' + state + (w.pack ? ' is-pack' : '') + '"><b class="num">' + i + '</b><span>' + esc(rewardText(w)) + '</span><em>' + esc(t(state === 'got' ? 'season.gotState' : 'season.' + state)) + '</em></li>';
    }
    $('seasonList').innerHTML = html;
    $('seasonClaim').disabled = !ready;
    $('seasonClaim').textContent = ready ? t('season.claimN', { n: ready }) : t('season.claim');
  }
  function openSeason() {
    renderSeason();
    $('seasonSheet').hidden = false;
    var cur = $('seasonList').querySelector('.sn-ready') || $('seasonList').querySelector('.sn-lock');
    if (cur && st.season && st.season.claimed > 3) try { cur.scrollIntoView({ block: 'center' }); } catch (e) {}
    else $('seasonSheet').querySelector('.sheet-in').scrollTop = 0;
    try { $('seasonClose').focus({ preventScroll: true }); } catch (e) {}
  }
  function closeSeason() { $('seasonSheet').hidden = true; if (screen === 'home') renderHome(); }
  function claimSeasonUi() {
    var out = C.claimSeason(st, rnd, today());
    if (!out) return null;
    save();
    if (SND) SND.fanfare();
    renderWallets(); renderSeason();
    $('liveText').textContent = t('season.got', { n: out.steps, c: fmt(out.coins), s: fmt(out.shards) });
    if (out.pack) { closeSeason(); flash(); showPack(out.pack, 'premium'); }
    return out;
  }

  /* ---------- completion ---------- */
  function showDone(reg) {
    var k = C.keepsakeOf(reg);
    $('doneTitle').textContent = t('doneTitle', { name: regName(reg) });
    $('doneBody').textContent = t('doneBody', { n: fmt(C.COMPLETE_BONUS) });
    $('doneCard').innerHTML = cardHTML(k.id, { sm: true });
    $('doneKeep').textContent = t('doneKeep', { name: nameOf(k) });
    $('doneSheet').hidden = false;
    $('doneSheet').setAttribute('data-region', reg);
    if (SND) SND.fanfare();
    var p = centerOf($('doneCard')); burst(p.x, p.y, 40, TIER_FX[5].c, 180);
    $('doneOk').focus();
  }

  /* ---------- album ---------- */
  /* 보기(전체/중복/아직 없음) and two more ways to narrow the region: by rarity (the
     progress chips double as filters) and by element. Cards that came in since this
     tab opened and were not opened big yet carry a green dot; that list lives in
     sessionStorage only, so the save stays as it was. */
  var filter = 'all', fRar = null, fEl = null, albumIds = [], rarWas = {}, toolsOpen = false, shHelp = false;
  function setText(b) {
    if (!b.tier) return t('set.none', { n: b.next });
    var line = t('set.on', { d: Math.round(b.duel * 100), c: Math.round(b.chip * 100) });
    return line + ' · ' + (b.next ? t('set.next', { n: b.next, have: b.have }) : t('set.max'));
  }
  function setLine(el, reg) {
    var b = C.setBonus(st, reg);
    el.className = 'set-line' + (b.tier ? ' is-on' : '');
    el.innerHTML = '<b>' + esc(t('set.title', { reg: regName(reg) })) + '</b><span>' + esc(setText(b)) + '</span>';
  }
  var FRESH_KEY = 'monomint.cardalbum.' + (DEV ? 'devfresh' : 'fresh'), known = null;
  function knownMap() {
    if (known) return known;
    try { known = JSON.parse(sessionStorage.getItem(FRESH_KEY) || 'null'); } catch (e) { known = null; }
    if (!known || typeof known !== 'object') {
      known = {};
      for (var id in st.owned) if (st.owned[id] > 0) known[id] = 1;
      keepKnown();
    }
    return known;
  }
  function keepKnown() { try { sessionStorage.setItem(FRESH_KEY, JSON.stringify(known)); } catch (e) {} }
  function isFresh(id) { var c = C.BY_ID[id]; return !!c && !c.keep && (st.owned[id] || 0) > 0 && !knownMap()[id]; }
  function markSeen(id) { var k = knownMap(); if (k[id] || !(st.owned[id] > 0)) return; k[id] = 1; keepKnown(); }
  setTimeout(knownMap, 0);   /* after load(): what you own when the tab opens is not new */
  function rarLabel(id) { var r = C.RARITIES[C.R_INDEX[id]]; return en() ? r.en : r.ko; }
  function renderAlbum() {
    var reg = view, list = C.cardsOf(reg), n = C.ownedCount(st, reg);
    regionChips($('albumRegions'), reg);
    $('albumName').textContent = t('albumLine', { name: regName(reg) });
    $('albumCount').textContent = n + '/' + C.REGION_SIZE;
    $('albumBar').style.width = (n / C.REGION_SIZE * 100) + '%';
    $('albumLeft').textContent = n === C.REGION_SIZE ? t('leftDone') : t('left', { n: C.REGION_SIZE - n });
    var bars = [];
    $('rarRow').innerHTML = C.RARITIES.map(function (r) {
      var k = C.rarityCount(st, reg, r.id), now = k.all ? k.have / k.all : 0, key = reg + ':' + r.id;
      var was = rarWas[key] === undefined || reduce ? (reduce ? now : 0) : rarWas[key];
      rarWas[key] = now; bars.push(now);
      return '<button class="rar-chip' + (k.all && k.have === k.all ? ' is-full' : '') + '" type="button" data-rar="' + r.id + '" aria-pressed="' + (fRar === r.id) + '"' +
        ' aria-label="' + esc(t('rarPick', { rar: rarLabel(r.id), have: k.have, all: k.all })) + '" style="--rc:' + RC[r.id] + '">' +
        '<b>' + r.code + ' ' + r.mark + '</b><span class="num">' + k.have + '/' + k.all + '</span>' +
        '<i class="rar-bar" aria-hidden="true"><i style="transform:scaleX(' + was.toFixed(3) + ')"></i></i></button>';
    }).join('');
    /* the little bars grow from where they were the last time you looked */
    if (!reduce) requestAnimationFrame(function () { requestAnimationFrame(function () {
      var fills = $('rarRow').querySelectorAll('.rar-bar i');
      for (var i = 0; i < fills.length; i++) fills[i].style.transform = 'scaleX(' + bars[i].toFixed(3) + ')';
    }); });
    $('elRow').innerHTML = C.EL_ORDER.map(function (el) {
      var all = list.filter(function (c) { return c.el === el; });
      if (!all.length) return '';
      var have = all.filter(function (c) { return st.owned[c.id] > 0; }).length;
      return '<button class="el-chip" type="button" data-el="' + el + '" aria-pressed="' + (fEl === el) + '" aria-label="' + esc(t('elPick', { el: elName(el), have: have, all: all.length })) + '" style="--el:' + C.ELEMENTS[el].color + '">' +
        '<i class="el-dot" aria-hidden="true"></i>' + esc(elName(el)) + '<span class="num">' + have + '/' + all.length + '</span></button>';
    }).join('');
    var stamp = $('doneStamp');
    stamp.hidden = !st.done[reg];
    if (st.done[reg]) stamp.textContent = t('stamp', { date: st.done[reg] });
    var k = C.keepsakeOf(reg);
    $('keepSlot').innerHTML = '<div class="keep-wrap">' + (st.owned[k.id]
      ? '<button class="cell" type="button" data-id="' + k.id + '" aria-label="' + esc(t('a11y.card', { name: nameOf(k), rar: rar(k) })) + '">' + cardHTML(k.id, { sm: true }) + '</button><p>' + t('keepOwned') + '</p>'
      : '<div class="pocket">' + C.art(k.id, true) + '<span class="no">★</span></div><p>' + t('keepLocked') + '</p>') + '</div>';
    setLine($('albumSet'), reg);
    var open = toolsOpen || !!fRar || !!fEl;
    $('albumTools').hidden = !open;
    $('albumToolsBtn').setAttribute('aria-expanded', String(open));
    $('shHelp').hidden = !shHelp;
    $('shHelp').textContent = shHelp ? t('shHelp', { n: fmt(st.shards || 0) }) : '';
    var bp = C.bulkPreview(st, reg), sb = $('sellAllBtn');
    sb.disabled = bp.cards < 1;
    sb.textContent = bp.cards < 1 ? t('sellAllNone') : t('sellAll', { p: fmt(bp.coins) });
    shRender(reg);
    var shown = list.filter(function (c) {
      var have = st.owned[c.id] || 0;
      if (fRar && c.r !== fRar) return false;
      if (fEl && c.el !== fEl) return false;
      return filter === 'dup' ? have > 1 : filter === 'miss' ? have < 1 : true;
    });
    albumIds = shown.filter(function (c) { return st.owned[c.id] > 0; }).map(function (c) { return c.id; });
    var html = '', fresh = 0;
    for (var p = 0; p < shown.length; p += 9) {
      html += '<div class="binder-page" data-page="' + esc(t('page', { n: p / 9 + 1 })) + '">';
      shown.slice(p, p + 9).forEach(function (c) {
        var have = st.owned[c.id] || 0, nw = isFresh(c.id);
        if (nw) fresh++;
        if (have > 0) html += '<button class="cell' + (nw ? ' is-fresh' : '') + '" type="button" data-id="' + c.id + '" aria-label="' + esc(t('a11y.card', { name: nameOf(c), rar: rar(c) }) + (nw ? ', ' + t('a11y.fresh') : '')) + '">' + cardHTML(c.id, { sm: true }) + (have > 1 ? '<span class="qty num">×' + have + '</span>' : '') + (nw ? '<i class="cell-new" aria-hidden="true"></i>' : '') + '</button>';
        else html += '<button class="pocket miss" type="button" data-id="' + c.id + '" aria-label="' + esc(t('a11y.missing', { no: pad3(c.n) })) + '">' + C.art(c.id, true) + '<span class="no">No.' + pad3(c.n) + '</span></button>';
      });
      html += '</div>';
    }
    $('grid').innerHTML = html || '<p class="grid-empty">' + esc(t('gridEmpty')) + '</p>';
    var picked = [];
    if (fRar) picked.push(rarLabel(fRar));
    if (fEl) picked.push(elName(fEl));
    $('albumShown').hidden = !picked.length;
    $('albumShownText').textContent = picked.length ? t('shownLine', { what: picked.join(' · '), n: shown.length }) : '';
    $('albumFresh').hidden = !fresh;
    $('albumFresh').textContent = fresh ? t('freshLine', { n: fresh }) : '';
    var segs = document.querySelectorAll('.seg-btn[data-filter]');
    for (var i = 0; i < segs.length; i++) segs[i].classList.toggle('is-on', segs[i].getAttribute('data-filter') === filter);
  }
  function sellAll() {
    var bp = C.bulkPreview(st, view);
    if (bp.cards < 1) return;
    confirmAsk(t('sellAllConfirm', { n: bp.cards, p: fmt(bp.coins) }), function () {
      var got = C.sellAllDupes(st, view);
      save(); renderAlbum(); renderWallets();
      if (SND) SND.coin();
      coinsFly($('sellAllBtn'), 8);
      $('liveText').textContent = t('sold', { p: fmt(got.coins) });
    });
  }
  /* ---------- 카드 교환소: 중복 → 조각 → 고른 카드 ---------- */
  var shJust = null;
  function shRender(reg) {
    var pill = $('shPill'), n = st.shards || 0;
    pill.textContent = t('shPill', { n: fmt(n) });
    pill.setAttribute('aria-label', t('shPillA11y', { n: fmt(n) }));
    var sp = C.shardPreview(st, reg), b = $('shAllBtn');
    b.disabled = sp.cards < 1;
    b.textContent = sp.cards < 1 ? t('shAllNone') : t('shAll', { n: fmt(sp.shards) });
  }
  function shBump() {
    var pill = $('shPill');
    if (reduce || !pill) return;
    pill.classList.remove('is-bump'); void pill.offsetWidth; pill.classList.add('is-bump');
  }
  function shardAll() {
    var sp = C.shardPreview(st, view);
    if (sp.cards < 1) return;
    confirmAsk(t('shAllConfirm', { n: sp.cards, s: fmt(sp.shards) }), function () {
      var got = C.shardAllDupes(st, view);
      save(); renderAlbum(); shBump();
      if (SND) SND.flip(2);
      $('liveText').textContent = t('shGot', { n: fmt(got.shards) });
    }, 'shYes');
  }
  function tryShard() {
    var c = C.BY_ID[detailId];
    if (!c || c.keep || C.dupes(st, c.id) < 1) return;
    var n = C.SHARD_GET[c.tier];
    if (c.tier >= C.R_INDEX.legend) confirmAsk(t('shOneConfirm', { rar: rar(c), name: nameOf(c), n: fmt(n) }), doShard, 'shYes');
    else doShard();
  }
  function doShard() {
    var got = C.toShardOne(st, detailId);
    if (!got) return;
    save(); renderDetail();
    if (screen === 'album') renderAlbum();
    if (SND) SND.flip(1);
    $('liveText').textContent = t('shGot', { n: fmt(got) });
  }
  function tryCraft() {
    var id = detailId, c = C.BY_ID[id];
    if (!c || !C.canCraft(st, id)) return;
    var res = C.craft(st, id, today());
    if (!res) return;
    save(); markSeen(id);
    shJust = id; back = false;
    navIds = navFor(id);
    renderDetail(); renderWallets();
    if (screen === 'album') renderAlbum();
    var dc = $('detailCard'), fx = TIER_FX[c.tier].c || TIER_FX[1].c;
    if (!reduce) { void dc.offsetWidth; dc.classList.add('sh-reveal'); }
    if (SND) SND.flip(c.tier);
    buzz(c.tier >= 3 ? [20, 40, 30] : 18);
    var p = centerOf(dc); burst(p.x, p.y, 10 + c.tier * 6, fx, 150);
    $('liveText').textContent = t('shMade', { name: nameOf(c) });
    if (res.completed) setTimeout(function () {
      if (detailId === id) closeDetail();
      showDone(c.reg);
    }, reduce ? 0 : 900);
  }
  var confirmGo = null;
  function confirmAsk(text, go, yesKey) {
    confirmGo = go;
    $('confirmText').textContent = text;
    $('confirmYes').textContent = t(yesKey || 'sellYes');
    $('confirmSheet').hidden = false;
    $('confirmNo').focus();
  }

  /* ---------- big card ---------- */
  /* ‹ › and a sideways swipe walk through the cards the album was showing (or the
     region's collected cards when opened from elsewhere); the story folds to three
     lines with 더 보기; a line counts copies toward the silver (5) and gold (9) frame. */
  var detailId = null, back = false, press = null, navIds = [], taleOpen = false, swipe = null;
  function navFor(id) {
    if (screen === 'album' && albumIds.indexOf(id) >= 0) return albumIds.slice();
    var c = C.BY_ID[id];
    if (!c || c.keep) return [id];
    var ids = C.cardsOf(c.reg).filter(function (x) { return st.owned[x.id] > 0; }).map(function (x) { return x.id; });
    return ids.indexOf(id) >= 0 ? ids : [id];
  }
  function openDetail(id) {
    detailId = id; back = false;
    navIds = navFor(id);
    markSeen(id);
    renderDetail();
    $('detail').hidden = false;
    fitTale();
    $('detail').querySelector('.sheet-in').scrollTop = 0;   // the card first, not the buttons
    try { $('detailClose').focus({ preventScroll: true }); } catch (e) { $('detailClose').focus(); }
  }
  function stepDetail(d) {
    if (!detailId || navIds.length < 2 || $('detail').hidden) return;
    var i = navIds.indexOf(detailId);
    if (i < 0) return;
    i = (i + d + navIds.length) % navIds.length;
    detailId = navIds[i]; back = false;
    markSeen(detailId);
    renderDetail();
    var dc = $('detailCard');
    if (!reduce) { void dc.offsetWidth; dc.classList.add(d > 0 ? 'is-in-r' : 'is-in-l'); }
    if (SND) SND.flip(0);
    $('liveText').textContent = nameOf(C.BY_ID[detailId]) + ' · ' + t('navPos', { i: i + 1, n: navIds.length });
  }
  function fitTale() {
    var box = $('detailTale'), s = $('detailStory'), m = $('taleMore');
    box.classList.add('is-clamp');
    /* measure when the sheet is on screen; before that, go by the length of the text */
    var over = s.clientHeight > 0 ? s.scrollHeight > s.clientHeight + 2 : s.textContent.length > (en() ? 130 : 66);
    box.classList.toggle('is-clamp', over && !taleOpen);
    m.hidden = !over;
    m.textContent = t(taleOpen ? 'taleLess' : 'taleMore');
    m.setAttribute('aria-expanded', String(taleOpen));
  }
  /* a card not collected yet: only its sleeve, its rarity and what it costs in shards */
  function renderMissing(c) {
    var dc = $('detailCard');
    dc.className = 'detail-card sh-miss';
    dc.style.transform = '';
    dc.innerHTML = '<div class="pocket sh-pocket">' + C.art(c.id, true) + '<span class="no">No.' + pad3(c.n) + '</span></div>';
    $('detailNav').hidden = true;
    $('detailPos').textContent = '';
    $('detailTip').textContent = t('shMissHint');
    $('detailName').textContent = t('shMissName');
    $('detailEn').textContent = '';
    var R = C.RARITIES[c.tier];
    $('detailMeta').innerHTML = '<span class="tag tag--rar" style="--rc:' + RC[c.r] + '">' + esc(rar(c)) + ' · ' + R.code + ' ' + R.mark + '</span>' +
      '<span class="tag">' + esc(regName(c.reg)) + ' · No.' + pad3(c.n) + '</span>';
    $('detailTale').hidden = true; $('detailLore').hidden = true; $('detailSkill').hidden = true;
    $('detailOwn').innerHTML = '<p class="own-n">' + esc(t('shPillA11y', { n: fmt(st.shards || 0) })) + '</p>';
    $('sellBtn').hidden = true; $('shOneBtn').hidden = true;
    var cost = C.craftCost(c.id), short = cost - (st.shards || 0), cb = $('shCraftBtn'), note = $('shNote');
    cb.hidden = false;
    cb.disabled = short > 0;
    cb.textContent = t('shCraft', { n: fmt(cost) });
    note.hidden = short <= 0;
    note.textContent = short > 0 ? t('shShort', { n: fmt(short) }) : '';
  }
  function renderDetail() {
    var c = C.BY_ID[detailId];
    if (!c) return;
    if (!c.keep && !(st.owned[c.id] > 0)) { renderMissing(c); return; }
    $('detailTale').hidden = false; $('detailSkill').hidden = false;
    $('sellBtn').hidden = false; $('shCraftBtn').hidden = true; $('shNote').hidden = true;
    var dc = $('detailCard');
    dc.className = 'detail-card' + (back ? ' is-back' : '');
    dc.style.transform = '';
    var just = shJust === c.id; shJust = null;
    dc.innerHTML = '<div class="flipper">' + cardHTML(c.id, { isNew: just }) + backHTML() + '</div>';
    var pos = navIds.indexOf(c.id), many = navIds.length > 1 && pos >= 0;
    $('detailNav').hidden = !many;
    $('detailPos').textContent = many ? t('navPos', { i: pos + 1, n: navIds.length }) : '';
    $('detailTip').textContent = t('holoTip') + (many ? ' · ' + t('swipeTip') : '');
    $('detailName').textContent = nameOf(c);
    $('detailEn').textContent = en() ? c.ko : c.en;
    var R = C.RARITIES[c.tier];
    $('detailMeta').innerHTML = '<span class="tag tag--rar" style="--rc:' + RC[c.r] + '">' + esc(rar(c)) + ' · ' + R.code + ' ' + R.mark + '</span>' +
      '<span class="tag">' + elName(c.el) + '</span><span class="tag">' + esc(regName(c.reg)) + (c.keep ? '' : ' · No.' + pad3(c.n)) + '</span>';
    $('detailStory').textContent = lineOf(c);
    fitTale();
    var lore = en() ? c.len : c.lko;
    $('detailLore').hidden = !lore;
    $('detailLoreText').textContent = lore || '';
    $('detailSkill').innerHTML = '<b>' + t('skill') + ' · ' + esc(skillName(c)) + '</b>' + esc(skillDesc(c)) + ' · ' + t('atk') + ' ' + c.atk + ' · ' + t('hp') + ' ' + c.hp;
    var have = st.owned[c.id] || 0, own = '<p class="own-n">' + esc(t('own', { n: have })) + '</p>';
    if (!c.keep) {
      var next = have < 5 ? t('toSilver', { n: 5 - have }) : have < 9 ? t('toGold', { n: 9 - have }) : t('frameTop'), pips = '';
      for (var i = 0; i < 9; i++) pips += '<i class="' + (i < have ? 'on' : '') + (i === 4 ? ' is-silver' : i === 8 ? ' is-gold' : '') + '"></i>';
      own += '<p class="own-next' + (have >= 9 ? ' is-gold' : have >= 5 ? ' is-silver' : '') + '">' + esc(next) + '</p><span class="own-pips" aria-hidden="true">' + pips + '</span>';
      if (have === 5 || have === 9) own += '<p class="own-warn">' + esc(t(have === 9 ? 'loseGold' : 'loseSilver')) + '</p>';
    }
    $('detailOwn').innerHTML = own;
    var sb = $('sellBtn');
    if (c.keep) { sb.disabled = true; sb.textContent = t('keepNoSell'); }
    else if (have < 2) { sb.disabled = true; sb.textContent = t('sellNo'); }
    else { sb.disabled = false; sb.textContent = t('sellOne', { p: fmt(C.sellPrice(c.id)) }); }
    var ob = $('shOneBtn');
    ob.hidden = c.keep || have < 2;
    if (!ob.hidden) ob.textContent = t('shOne', { n: fmt(C.SHARD_GET[c.tier]) });
  }
  function closeDetail() { $('detail').hidden = true; detailId = null; if (screen === 'album') renderAlbum(); }
  function trySell() {
    var c = C.BY_ID[detailId];
    if (!c || c.keep || C.dupes(st, c.id) < 1) return;
    if (c.tier >= C.R_INDEX.legend) confirmAsk(t('confirm', { rar: rar(c), name: nameOf(c), p: fmt(C.sellPrice(c.id)) }), doSell);
    else doSell();
  }
  function doSell() {
    var got = C.sellOne(st, detailId);
    if (!got) return;
    save(); renderDetail(); renderWallets();
    if (SND) SND.coin();
    $('liveText').textContent = t('sold', { p: fmt(got) });
  }
  function tilt(el, ev) {
    var mc = el.querySelector('.mc');
    if (!mc || reduce) return;
    var r = el.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width, py = (ev.clientY - r.top) / r.height;
    px = Math.max(0, Math.min(1, px)); py = Math.max(0, Math.min(1, py));
    mc.style.setProperty('--mx', Math.round(px * 100) + '%');
    mc.style.setProperty('--my', Math.round(py * 100) + '%');
    mc.style.setProperty('--fx', Math.round(30 + px * 40) + '%');
    mc.style.setProperty('--fy', Math.round(30 + py * 40) + '%');
    if (!reduce) {
      mc.style.setProperty('--ry', ((px - 0.5) * 24).toFixed(1) + 'deg');
      mc.style.setProperty('--rx', ((0.5 - py) * 20).toFixed(1) + 'deg');
    }
  }
  function untilt(el) {
    var mc = el.querySelector('.mc');
    if (!mc) return;
    ['--rx', '--ry'].forEach(function (k) { mc.style.setProperty(k, '0deg'); });
  }
  /* album + big card listeners (the shared ones stay in wire()) */
  (function albumWire() {
    $('rarRow').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rar]');
      if (!b) return;
      var r = b.getAttribute('data-rar');
      fRar = fRar === r ? null : r;
      renderAlbum();
      var again = $('rarRow').querySelector('[data-rar="' + r + '"]');
      if (again) again.focus();
    });
    $('elRow').addEventListener('click', function (e) {
      var b = e.target.closest('[data-el]');
      if (!b) return;
      var el = b.getAttribute('data-el');
      fEl = fEl === el ? null : el;
      renderAlbum();
      var again = $('elRow').querySelector('[data-el="' + el + '"]');
      if (again) again.focus();
    });
    $('filterClear').addEventListener('click', function () { fRar = null; fEl = null; renderAlbum(); });
    $('albumToolsBtn').addEventListener('click', function () {
      toolsOpen = !($('albumToolsBtn').getAttribute('aria-expanded') === 'true');
      if (!toolsOpen) { fRar = null; fEl = null; }
      renderAlbum();
    });
    /* the shard count leads to what it is for: the missing cards and how to make one */
    $('shPill').addEventListener('click', function () {
      shHelp = !shHelp; filter = shHelp ? 'miss' : 'all'; renderAlbum();
    });
    $('detailPrev').addEventListener('click', function () { stepDetail(-1); });
    $('detailNext').addEventListener('click', function () { stepDetail(1); });
    $('taleMore').addEventListener('click', function () { taleOpen = !taleOpen; fitTale(); });
    var dc = $('detailCard');
    dc.addEventListener('pointerdown', function (e) {
      swipe = { x: e.clientX, y: e.clientY }; dc.classList.add('is-drag');
      try { dc.setPointerCapture(e.pointerId); } catch (err) {}   /* the tilt keeps following while you drag */
    });
    dc.addEventListener('pointermove', function (e) {
      if (!swipe || reduce || navIds.length < 2) return;
      var dx = e.clientX - swipe.x;
      dc.style.transform = 'translateX(' + Math.max(-60, Math.min(60, dx * 0.35)).toFixed(1) + 'px)';
    });
    function endSwipe(e) {
      var s = swipe;
      swipe = null;
      dc.classList.remove('is-drag');
      dc.style.transform = '';
      if (!s || !e || e.clientX === undefined) return;
      var dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) { untilt(dc); stepDetail(dx < 0 ? 1 : -1); }
    }
    dc.addEventListener('pointerup', endSwipe);
    dc.addEventListener('pointercancel', function () { endSwipe(null); untilt(dc); });
    document.addEventListener('keydown', function (e) {
      if ($('detail').hidden || !$('confirmSheet').hidden) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); stepDetail(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepDetail(-1); }
    });
  })();


  /* ---------- card duel ---------- */
  var deckStage = 1, pickLimit = 40, battle = null, bBusy = false, codeFoe = null;
  /* ×2 and auto play: only the waits get shorter, the rules and the dice are the same */
  var DUEL_KEY = 'monomint.cardalbum.' + (DEV ? 'devduel' : 'duel'), duelOpt = { x2: false, auto: false }, autoTimer = 0;
  try { var dopt = JSON.parse(localStorage.getItem(DUEL_KEY) || 'null'); if (dopt) duelOpt = { x2: !!dopt.x2, auto: !!dopt.auto }; } catch (e) {}
  function spd() { return duelOpt.x2 ? 2 : 1; }
  function saveDuelOpt() { try { localStorage.setItem(DUEL_KEY, JSON.stringify(duelOpt)); } catch (e) {} }
  function duelTools() {
    $('speedBtn').setAttribute('aria-pressed', String(duelOpt.x2));
    $('speedBtn').textContent = t('duel.x2');
    $('autoBtn').setAttribute('aria-pressed', String(duelOpt.auto));
    $('arena').style.setProperty('--spd', String(spd()));
  }
  function autoStop() { clearTimeout(autoTimer); autoTimer = 0; }
  function autoNext() {
    autoStop();
    if (!duelOpt.auto || !battle || battle.over || bBusy || screen !== 'battle') return;
    var b0 = battle;
    autoTimer = setTimeout(function () {
      autoTimer = 0;
      if (battle !== b0 || !duelOpt.auto || bBusy || screen !== 'battle' || !$('matchSheet').hidden || !$('battleSheet').hidden) return;
      move(B.autoMove(battle));
    }, 420 / spd());
  }
  function power(c) { return c.atk * 2 + c.hp; }
  function ownedCards() { return C.ALL.filter(function (c) { return st.owned[c.id] > 0; }); }
  function openDeck() {
    if (!B.validDeck(st.owned, st.deck) && ownedCards().length >= B.DECK && st.deck.length < B.DECK) {
      var fill = B.bestDeck(st.owned).filter(function (id) { return st.deck.indexOf(id) < 0; });
      while (st.deck.length < B.DECK && fill.length) st.deck.push(fill.shift());
      save();
    }
    deckStage = Math.min(B.STAGES, st.stage + 1);
    pickLimit = 40;
    show('deck');
  }
  function renderDeck() {
    var sg = B.stage(deckStage), cleared = deckStage <= st.stage, open = deckStage <= st.stage + 1;
    var info = $('stageInfo');
    info.className = 'stage-info' + (open ? '' : ' is-locked');
    info.innerHTML = '<b>' + esc(t('stage', { n: sg.n })) + (sg.boss ? '<span class="boss">' + t('boss') + '</span>' : '') + '</b><span>' +
      esc(open ? t(cleared ? 'stageInfoDone' : 'stageInfo', { reg: regName(sg.reg), c: fmt(B.reward(sg.n, !cleared)) }) : t('locked')) + '</span>';
    $('stagePrev').disabled = deckStage <= 1;
    $('stageNext').disabled = deckStage >= Math.min(B.STAGES, st.stage + 1);
    $('foeRow').innerHTML = sg.ids.map(function (id) { return '<span class="foe" style="--el:' + C.ELEMENTS[C.BY_ID[id].el].color + '">' + C.art(id, true) + '<i></i></span>'; }).join('');
    var slots = '';
    for (var i = 0; i < B.DECK; i++) {
      var id = st.deck[i];
      if (id) { var c = C.BY_ID[id]; slots += '<button class="slot has" type="button" data-id="' + id + '" aria-label="' + esc(t('a11y.inDeck', { name: nameOf(c) })) + '"><span class="no">' + (i + 1) + '</span>' + cardHTML(id, { sm: true }) + '</button>'; }
      else slots += '<button class="slot" type="button" disabled aria-label="' + esc(t('a11y.slot', { i: i + 1 })) + '">' + (i + 1) + '</button>';
    }
    $('deckSlots').innerHTML = slots;
    var regs = [], seenReg = {};
    st.deck.forEach(function (id) { var r = C.BY_ID[id].reg, b = C.setBonus(st, r); if (b.tier && !seenReg[r]) { seenReg[r] = 1; regs.push(regName(r) + ' +' + Math.round(b.duel * 100) + '%'); } });
    $('deckSet').className = 'set-line' + (regs.length ? ' is-on' : '');
    $('deckSet').innerHTML = '<b>' + esc(t('set.deck')) + '</b><span>' + esc(regs.length ? regs.join(' · ') : t('set.deckNone')) + '</span>';
    $('codeCopy').disabled = !B.validDeck(st.owned, st.deck);
    $('codeMine').textContent = '';
    $('deckCount').textContent = st.deck.length + '/' + B.DECK;
    var mine = ownedCards().sort(function (x, y) { return power(y) - power(x) || x.no - y.no; });
    $('deckHint').textContent = mine.length < B.DECK ? t('deckNeed', { n: mine.length }) : t('deckHint');
    $('pickGrid').innerHTML = mine.slice(0, pickLimit).map(function (c) {
      var inD = st.deck.indexOf(c.id) >= 0;
      return '<button class="pick' + (inD ? ' is-in' : '') + '" type="button" data-id="' + c.id + '" style="--el:' + C.ELEMENTS[c.el].color + '" aria-pressed="' + inD + '" aria-label="' +
        esc(t(inD ? 'a11y.inDeck' : 'a11y.pick', { name: nameOf(c) })) + '">' + cardHTML(c.id, { sm: true }) + '<i class="el"></i></button>';
    }).join('');
    $('pickMore').hidden = mine.length <= pickLimit;
    $('fightBtn').disabled = !(B.validDeck(st.owned, st.deck) && open);
    $('autoDeckBtn').disabled = mine.length < B.DECK;
  }
  function toggleDeck(id) {
    var i = st.deck.indexOf(id);
    if (i >= 0) st.deck.splice(i, 1);
    else if (st.deck.length < B.DECK && st.owned[id] > 0) st.deck.push(id);
    else return;
    save(); renderDeck();
  }
  function copyCode() {
    var code = B.encodeDeck(st.owned, st.deck);
    if (!code) return '';
    $('codeMine').textContent = code;
    copyText(code, $('codeCopy'));
    return code;
  }
  function codeFight(text) {
    var msg = $('codeMsg');
    var got = B.decodeDeck(text === undefined ? $('codeInput').value : text);
    if (!got) { msg.textContent = t('code.bad'); msg.className = 'code-msg is-bad'; return false; }
    if (!B.validDeck(st.owned, st.deck)) { msg.textContent = t('code.needDeck'); msg.className = 'code-msg is-bad'; return false; }
    msg.textContent = ''; msg.className = 'code-msg';
    codeFoe = got.ids;
    return startFight(true);
  }
  function autoDeck() { if (ownedCards().length < B.DECK) return; st.deck = B.bestDeck(st.owned); save(); renderDeck(); }
  /* duel feel (display only — rules and rewards live in battle.js):
     hp bars drain with a lagging chip, hits land at the lunge's peak, a skill
     shows its name over the card, a fallen card shatters. Stars by turns and
     the win streak are shown on the result sheet and never saved. */
  var STAR_TURNS = [10, 16];               /* ≤ 10 turns ★★★ · ≤ 16 ★★ · more ★ */
  var hpShown = { p: null, e: null }, lastTurn = 0, actSide = 'p', duelStreak = 0, duelLive = false, starTimers = [];
  function duelStars(turns) { return turns <= STAR_TURNS[0] ? 3 : turns <= STAR_TURNS[1] ? 2 : 1; }
  function startFight(code) {
    code = code === true && !!codeFoe;
    if (!B.validDeck(st.owned, st.deck) || (!code && deckStage > st.stage + 1)) return false;
    autoStop();
    if (duelLive) duelStreak = 0;          /* the last duel was left before it ended */
    battle = code ? B.newCodeBattle(st.deck, codeFoe) : B.newBattle(st.deck, deckStage, { st: st });
    if (!code) { st.battles += 1; save(); }
    bBusy = false; duelLive = true; actSide = 'p'; lastTurn = 0;
    hpShown = { p: null, e: null };
    $('sideE').innerHTML = ''; $('sideP').innerHTML = '';
    show('battle');
    duelTools();
    renderBattle();
    clashMatch();
    if (SND) SND.crinkle();
    autoNext();
    return true;
  }
  function shownUnit(k) { var s = battle[k]; return B.front(s) || s.team[s.team.length - 1]; }
  function unitById(k, id) { var tm = battle[k].team; for (var i = 0; i < tm.length; i++) if (tm[i].id === id) return tm[i]; return null; }
  function hpPct(hp, max) { return Math.max(0, Math.min(100, hp / max * 100)); }
  function sideHTML(k) {
    var u = shownUnit(k), c = C.BY_ID[u.id];
    var w = hpPct(u.hp, u.max).toFixed(1) + '%';
    return '<div class="fighter" id="fighter' + k + '" data-id="' + u.id + '" data-lang="' + lang() + '" data-turn="' + esc(t(k === 'p' ? 'duel.yourTurn' : 'duel.foeTurn')) + '">' + cardHTML(u.id, { md: true, plain: k !== 'p', stats: { atk: Math.round(B.atkOf(u)), hp: u.max } }) + '</div>' +
      '<div class="side-info"><p class="nm">' + esc(nameOf(c)) + '</p><div class="hpbar"><b class="hp-chip" style="width:' + w + '"></b><i class="' + (u.hp / u.max < 0.3 ? 'low' : '') + '" style="width:' + w + '"></i></div>' +
      '<p class="hp-num"></p><div class="chips"></div><div class="pips"></div></div>';
  }
  /* the parts of a side that change while the same card stays in front */
  function sideInfo(k, el) {
    var s = battle[k], u = shownUnit(k);
    /* the card shows the same fight numbers as the box beside it */
    var av = el.querySelector('.mc-atk-v'), hv = el.querySelector('.mc-hp-v'), he = el.querySelector('.mc-hp em');
    if (av) av.textContent = Math.round(B.atkOf(u));
    if (hv) hv.textContent = u.max;
    if (he) he.textContent = u.max;
    el.querySelector('.side-info').setAttribute('data-label', t(k === 'p' ? 'duel.yourTurn' : 'duel.foeTurn'));
    var chips = ['burn', 'poison', 'stun', 'curse', 'rage', 'shield'].filter(function (x) { return u[x] > 0; })
      .concat(u.dodge ? ['dodge'] : []).concat(u.reflect ? ['reflect'] : []);
    el.querySelector('.hp-num').innerHTML = t('hp') + ' <span class="hp-v">' + u.hp + '</span> / ' + u.max + ' · ' + t('atk') + ' ' + Math.round(B.atkOf(u)) + ' · ' + elName(u.el);
    el.querySelector('.chips').innerHTML = chips.map(function (x) { return '<span>' + t('st.' + x) + '</span>'; }).join('');
    el.querySelector('.pips').innerHTML = s.team.map(function (m, i) { return '<i class="' + (m.hp <= 0 ? 'down' : i === s.i ? 'on' : '') + '" style="--el:' + C.ELEMENTS[m.el].color + '"></i>'; }).join('');
    setBar(k, u.id, u.hp);
  }
  /* move one side's bar to hp (the card shown must still be `id`); the white chip follows late */
  function setBar(k, id, hp) {
    var fe = $('fighter' + k);
    if (!battle || !fe || fe.getAttribute('data-id') !== id) return;
    var u = unitById(k, id), side = fe.parentNode, fill = side.querySelector('.hpbar i'), chip = side.querySelector('.hp-chip'), v = side.querySelector('.hp-v');
    if (!u || !fill) return;
    var pct = hpPct(hp, u.max), prev = hpShown[k] && hpShown[k].id === id ? hpShown[k].hp : hp;
    fill.style.width = pct.toFixed(1) + '%';
    fill.className = hp / u.max < 0.3 ? 'low' : '';
    if (chip) {
      chip.classList.toggle('is-up', hp >= prev);   /* a heal: the chip jumps, a hit: it drains late */
      chip.style.width = pct.toFixed(1) + '%';
    }
    if (v) v.textContent = Math.max(0, Math.round(hp));
    hpShown[k] = { id: id, hp: hp };
  }
  function renderSide(k) {
    var el = $(k === 'p' ? 'sideP' : 'sideE'), fe = $('fighter' + k), u = shownUnit(k);
    if (!fe || fe.getAttribute('data-id') !== u.id || fe.getAttribute('data-lang') !== lang()) {
      el.innerHTML = sideHTML(k);
      hpShown[k] = { id: u.id, hp: u.hp };
      if (lastTurn) anim($('fighter' + k), 'is-enter');
    }
    sideInfo(k, el);
  }
  function renderBattle() {
    if (!battle) return;
    if (battle.code) $('battleTitle').textContent = t('code.battle');
    else { var sg = B.stage(battle.stage); $('battleTitle').textContent = t('stage', { n: sg.n }) + ' · ' + regName(sg.reg); }
    var tt = $('turnText');
    tt.textContent = t('turn', { n: battle.turn });
    if (lastTurn && battle.turn !== lastTurn) anim(tt, 'is-pulse');
    lastTurn = battle.turn;
    renderSide('e');
    renderSide('p');
    $('arena').setAttribute('data-act', battle.over ? '' : bBusy ? actSide : 'p');
    var me = shownUnit('p'), c = C.BY_ID[me.id];
    var sb = $('skillBtn'), ab = $('atkBtn'), stun = !battle.over && !bBusy && B.stunned(battle);
    if (stun) { sb.disabled = true; btnText(sb, t('skillStun'), ''); }
    else if (me.skill === 'revive') { sb.disabled = true; btnText(sb, t('skillPassive'), ''); }
    else if (me.cd > 0) { sb.disabled = true; btnText(sb, t('skillCd', { n: me.cd }), previewText(me, 'skill')); }
    else { sb.disabled = bBusy; btnText(sb, t('skillReady', { name: skillName(c) }), previewText(me, 'skill')); }
    sb.classList.toggle('is-ready', !sb.disabled && !battle.over);
    ab.classList.toggle('is-stun', stun);
    if (stun) btnText(ab, t('passTurn'), t('passWhy')); else btnText(ab, t('attack'), previewText(me, 'attack'));
    ab.disabled = bBusy || !!battle.over;
    if (battle.over) { sb.disabled = true; sb.classList.remove('is-ready'); }
  }
  function btnText(btn, main, sub) { btn.innerHTML = '<span>' + esc(main) + '</span>' + (sub ? '<small>' + esc(sub) + '</small>' : ''); }
  /* one line on what a move does to the card in front */
  function previewText(u, kind) {
    if (battle.over) return '';
    var p = B.preview(battle, kind), parts = [];
    if (!p) return '';
    if (p.dmg) parts.push(t('pv.dmg', { n: p.dmg }));
    if (p.heal) parts.push(t('pv.heal', { n: p.heal }));
    if (p.poison) parts.push(t('pv.poison', { n: p.poison }));
    if (kind === 'skill') {
      if (/^(burn|stun|curse|rage|dodge|shield|reflect)$/.test(u.skill) && !(/^(burn|stun|curse)$/.test(u.skill) && B.front(battle.e).dodge)) parts.push(t('pv.' + u.skill));
      if (u.skill === 'heal' && !p.heal) parts.push(t('pv.heal', { n: 0 }));
      parts.push(t('pv.cd', { n: p.cd }));
    }
    return parts.join(' · ');
  }
  function openMatch() {
    $('matchList').innerHTML = C.EL_ORDER.map(function (el) {
      var to = C.ELEMENTS[el].beats;
      return '<li><b style="--el:' + C.ELEMENTS[el].color + '">' + esc(elName(el)) + '</b><i aria-hidden="true">▶</i><b style="--el:' + C.ELEMENTS[to].color + '">' + esc(elName(to)) + '</b><span>×1.5</span></li>';
    }).join('');
    autoStop();
    $('matchSheet').hidden = false; $('matchClose').focus();
  }
  function closeMatch() { $('matchSheet').hidden = true; autoNext(); }
  function clashMatch(prefix) {
    var me = B.front(battle.p), foe = B.front(battle.e);
    if (!me || !foe) return;
    var m = C.matchup(me.el, foe.el), txt = m > 1 ? '<b>' + t('adv') + '</b>' : m < 1 ? esc(t('disadv')) : '';
    $('clashText').innerHTML = (prefix ? esc(prefix) + (txt ? ' · ' : '') : '') + (txt || (prefix ? '' : '\u00a0'));
  }
  function popAt(el, text, cls, tag, dx) {
    if (!el) return;
    var p = centerOf(el), d = document.createElement('b');
    d.className = 'dmg' + (cls ? ' ' + cls : ''); d.textContent = text;
    if (tag) { var s = document.createElement('small'); s.textContent = tag; d.appendChild(s); }
    d.style.left = (p.x - 20 + (dx || 0)) + 'px'; d.style.top = (p.y - 30) + 'px';
    document.body.appendChild(d);
    var big = /\b(adv|big|ko)\b/.test(cls || '');
    if (!reduce && d.animate) d.animate(big ? [
      { transform: 'translateY(6px) scale(.4)', opacity: 0 }, { transform: 'translateY(-8px) scale(1.35)', opacity: 1, offset: .18 },
      { transform: 'translateY(-14px) scale(1)', opacity: 1, offset: .45 }, { transform: 'translateY(-54px) scale(.95)', opacity: 0 }
    ] : [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-46px)', opacity: 0 }], { duration: big ? 1100 : 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    kill(d, big ? 1120 : 920);
  }
  function anim(el, cls, ms) { if (!el || reduce) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(function () { el.classList.remove(cls); }, (ms || 360) / spd()); }
  /* the skill's name over the card that uses it */
  function skillCast(fe, who, c) {
    if (!fe || !c) return;
    var p = centerOf(fe), b = document.createElement('p');
    b.className = 'skill-cast is-' + who; b.setAttribute('aria-hidden', 'true');
    b.style.setProperty('--el', C.ELEMENTS[c.el].color);
    b.innerHTML = '<span>' + esc(skillName(c)) + '</span>';
    b.style.left = p.x + 'px'; b.style.top = p.y + 'px';
    document.body.appendChild(b); kill(b, reduce ? 900 : 1000);
    var hw = b.offsetWidth / 2, vw = window.innerWidth || 0;   /* keep a long name on screen */
    if (hw && vw) b.style.left = Math.max(hw + 6, Math.min(vw - hw - 6, p.x)) + 'px';
  }
  /* a fallen card breaks into a few glass pieces */
  function koShatter(fe, col) {
    var fx = $('fx'), mc = fe && fe.querySelector('.mc');
    if (!mc || reduce) return;
    var r = mc.getBoundingClientRect(), n = Math.min(8, FX_MAX - fx.childElementCount);
    var cuts = ['0 0,100% 0,40% 100%', '0 0,100% 30%,0 100%', '50% 0,100% 100%,0 70%', '0 20%,100% 0,70% 100%'];
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i'), cx = (i % 2) * 0.5 + 0.25, cy = Math.floor(i / 2) * 0.25 + 0.125;
      p.className = 'ko-shard';
      p.style.left = (r.left + r.width * cx) + 'px'; p.style.top = (r.top + r.height * cy) + 'px';
      p.style.width = (r.width * 0.42) + 'px'; p.style.height = (r.height * 0.22) + 'px';
      p.style.setProperty('--el', col); p.style.clipPath = 'polygon(' + cuts[i % cuts.length] + ')';
      fx.appendChild(p);
      var dx = (cx - 0.5) * 2 * (60 + Math.random() * 70), dy = (cy - 0.5) * 120 - 20 - Math.random() * 40, rot = Math.round(Math.random() * 300 - 150), dur = 620 + Math.random() * 320;
      if (p.animate) p.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + Math.round(dx) + 'px), calc(-50% + ' + Math.round(dy) + 'px)) rotate(' + rot + 'deg)', opacity: 1, offset: .5 },
        { transform: 'translate(calc(-50% + ' + Math.round(dx * 1.25) + 'px), calc(-50% + ' + Math.round(dy + 110) + 'px)) rotate(' + (rot * 1.7) + 'deg)', opacity: 0 }
      ], { duration: dur, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
      kill(p, dur + 60);
    }
  }
  /* plays one side's events; hits land in order at the lunge's peak. Returns how long it takes (ms). */
  function describe(ev) {
    var lines = [], b0 = battle, at = 0, nHit = { p: 0, e: 0 };
    var run = { p: hpShown.p ? hpShown.p.hp : 0, e: hpShown.e ? hpShown.e.hp : 0 }, gone = { p: false, e: false };
    var later = function (ms, fn) { if (reduce || ms <= 0) fn(); else setTimeout(function () { if (battle === b0) fn(); }, ms / spd()); };
    var bar = function (k, hp, ms) {
      if (gone[k] || !hpShown[k]) return;
      var id = hpShown[k].id; run[k] = hp;
      later(ms, function () { setBar(k, id, hp); });
    };
    ev.forEach(function (e) {
      var u = B.front(battle[e.who]), nm = u ? nameOf(C.BY_ID[e.id || u.id]) : '';
      var fe = $('fighter' + e.who), when = at;
      if (e.t === 'attack' || e.t === 'skill') {
        actSide = e.who;
        $('arena').setAttribute('data-act', e.who);
        if (e.t === 'skill') { skillCast(fe, e.who, C.BY_ID[e.id]); if (SND && e.who === 'e') SND.tell(1); }
        later(when, function () { anim(fe, 'is-lunge-' + e.who, 420); });
        at += e.t === 'skill' ? 260 : 170;
      }
      if (e.t === 'skill') lines.push(t('ev.skill', { name: nm, skill: skillName(C.BY_ID[e.id]) }));
      if (e.t === 'hit') {
        var tu = hpShown[e.who] && unitById(e.who, hpShown[e.who].id), max = tu ? tu.max : 1;
        var big = e.amt >= max * 0.3, cls = e.adv > 0 ? 'adv' : e.adv < 0 ? 'weak' : big ? 'big' : '';
        var ix = nHit[e.who]++, dx = ix ? (ix % 2 ? 24 : -24) : 0;   /* a multi-hit fans its numbers out */
        later(when, function () {
          anim(fe, 'is-hurt', 380);
          popAt(fe, '-' + e.amt, cls, e.adv > 0 ? t('duel.crit') : '', dx);
          if (SND) SND.hit();
          if (fe) { var hp = centerOf(fe); burst(hp.x, hp.y, e.adv > 0 ? 14 : big ? 10 : 5, e.adv > 0 ? ['#fff4c8', '#ffd98a', '#ff9e5a'] : ['#fff', '#ffe9a8'], e.adv > 0 ? 100 : 70); }
          if (e.adv > 0 || big) { shake($('arena') || fe, 2); buzz(18); }
        });
        bar(e.who, Math.max(0, run[e.who] - e.amt), when);
        at += 140;
      }
      if (e.t === 'miss') { later(when, function () { popAt(fe, t('st.dodge'), 'miss'); if (SND) SND.miss(); }); lines.push(t('ev.miss', { name: nm })); at += 120; }
      if (e.t === 'heal' && e.amt) { later(when, function () { popAt(fe, '+' + e.amt, 'heal'); }); bar(e.who, run[e.who] + e.amt, when); lines.push(t('ev.heal', { name: nm, n: e.amt })); at += 120; }
      if (e.t === 'reflect') { later(when, function () { anim(fe, 'is-hurt', 380); popAt(fe, '-' + e.amt); }); bar(e.who, Math.max(0, run[e.who] - e.amt), when); lines.push(t('ev.reflect', { n: e.amt })); at += 140; }
      if (e.t === 'dot') { later(when, function () { popAt(fe, '-' + e.amt, 'dot'); }); bar(e.who, Math.max(0, run[e.who] - e.amt), when); lines.push(t('ev.dot', { name: nm, s: t('st.' + e.s), n: e.amt })); at += 140; }
      if (e.t === 'status') lines.push(t('st.' + e.s));
      if (e.t === 'stunned') lines.push(t('ev.stunned', { name: nm }));
      if (e.t === 'revive') {
        lines.push(t('ev.revive', { name: nm }));
        bar(e.who, e.amt, when);
        later(when, function () { var p = centerOf(fe); burst(p.x, p.y, 20, TIER_FX[4].c, 90); wave(p.x, p.y, '#c7b2ff'); });
        at += 200;
      }
      if (e.t === 'ko') {
        lines.push(t('ev.ko', { name: nameOf(C.BY_ID[e.id]) }));
        bar(e.who, 0, when);
        gone[e.who] = true;
        var col = C.ELEMENTS[C.BY_ID[e.id].el].color, last = !!battle.over && (battle.over === 'win') === (e.who === 'e');
        later(when + 80, function () {
          if (fe) { fe.classList.add('is-ko'); var kp = centerOf(fe); koShatter(fe, col); burst(kp.x, kp.y, 26, ['#fff', '#ffe9a8', '#ff7a59'], 130); wave(kp.x, kp.y, '#fff1c9'); popAt(fe, t('duel.ko'), 'ko'); }
          shake($('arena') || fe, last ? 3 : 2); if (last) flash();
          if (SND) SND.boom(last); buzz([20, 40, 30]);
        });
        at += 560;
      }
      if (e.t === 'enter') lines.push(t('ev.enter', { name: nameOf(C.BY_ID[e.id]) }));
    });
    var entered = ev.some(function (e) { return e.t === 'enter'; });
    if (entered) clashMatch(lines.slice(-1).join(''));
    else if (lines.length) $('clashText').textContent = lines.slice(-2).join(' · ');
    return reduce ? 0 : at / spd();
  }
  function move(kind) {
    if (!battle || battle.over || bBusy) return;
    if (SND) SND.unlock();
    actSide = 'p'; bBusy = true; renderBattle();
    if (kind === 'skill' && SND) SND.tell(2);
    var b0 = battle;
    var ev = B.playerTurn(battle, kind, rnd);
    var dur = describe(ev), gap = reduce ? 120 : Math.max(650 / spd(), dur + 260 / spd());
    setTimeout(function () {
      if (battle !== b0) return;
      renderBattle();
      if (battle.over) { endFight(); return; }
      setTimeout(function () {
        if (battle !== b0) return;
        actSide = 'e'; renderBattle();
        var ev2 = B.enemyTurn(battle, rnd);
        var dur2 = describe(ev2), gap2 = reduce ? 120 : Math.max(650 / spd(), dur2 + 260 / spd());
        setTimeout(function () {
          if (battle !== b0) return;
          bBusy = false; actSide = 'p'; renderBattle();
          if (battle.over) endFight(); else autoNext();
        }, gap2);
      }, reduce ? 60 : 260 / spd());
    }, gap);
  }
  function endFight() {
    /* a fight pays out once (B.settleFight): a late animation timer, auto play or ×2 can't pay again */
    var out = B.settleFight(st, battle);
    if (!out) return;
    autoStop();
    var b = battle, win = out.win, got = out.got;
    var turns = b.turn - 1, stars = win ? duelStars(turns) : 0, was = duelStreak;
    if (win && !out.code) C.addStars(st, 2, today());
    if (win) {
      save();
      if (SND) SND.fanfare();
      var p = centerOf($('sideP')); burst(p.x, p.y, 36, TIER_FX[4].c, 160);
    } else if (SND) SND.miss();
    if (duelLive) duelStreak = win ? duelStreak + 1 : 0;
    duelLive = false;
    bBusy = false;
    $('matchSheet').hidden = true;
    $('arena').setAttribute('data-act', '');
    $('bResTitle').textContent = t(win ? 'win' : 'lose');
    $('bResBody').textContent = out.code ? t(win ? 'code.win' : 'code.lose', { turns: turns }) : win ? t('winBody', { turns: turns, n: fmt(got) }) : t('loseBody');
    resultStars(stars, turns);
    var sk = $('bResStreak'), stxt = win && duelStreak >= 2 ? t('duel.streak', { n: duelStreak }) : !win && was >= 2 ? t('duel.streakEnd', { n: was }) : '';
    if (sk) { sk.hidden = !stxt; sk.textContent = stxt; sk.classList.toggle('is-end', !win); }
    $('bResNext').hidden = !(win && !out.code && b.stage < B.STAGES);
    $('battleSheet').hidden = false;
    $('battleSheet').setAttribute('data-result', b.over);
    ($('bResNext').hidden ? $('bResAgain') : $('bResNext')).focus();
    renderWallets();
  }
  /* 1–3 stars for a win, by turns taken (display only); they pop in one by one */
  function resultStars(n, turns) {
    var box = $('bResStars'), hint = $('bResStarHint');
    starTimers.forEach(clearTimeout); starTimers = [];
    if (!box) return;
    box.hidden = !n; if (hint) hint.hidden = !n;
    if (!n) return;
    box.setAttribute('aria-label', t('duel.stars', { n: n }));
    box.innerHTML = [0, 1, 2].map(function (i) { return '<i class="' + (i < n && reduce ? 'on' : '') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg></i>'; }).join('');
    if (hint) hint.textContent = n >= 3 ? t('duel.starTop') : t('duel.starNext', { n: STAR_TURNS[3 - n - 1] });
    if (reduce) return;
    for (var i = 0; i < n; i++) (function (i) {
      starTimers.push(setTimeout(function () {
        var s = box.children[i]; if (!s || box.hidden) return;
        s.classList.add('on', 'is-pop');
        if (SND) SND.note(i * 2 + 2, i === 2 ? 'tm' : '');
        var p = centerOf(s); burst(p.x, p.y, 8, ['#fff4c8', '#ffd98a', '#e2c27a'], 50);
      }, 520 + i * 260));
    })(i);
  }

  /* ---------- mini game: 달빛 타이밍 ---------- */
  var mini = null, raf = 0;
  var ZONES = [0.2, 0.18, 0.16, 0.14, 0.13];
  function startMini() {
    AdGate.enter(function () {
      mini = { round: 0, hits: 0, combo: 0, x: 0, dir: 1, speed: 0.5, zone: 0.4, w: ZONES[0], wait: false, last: 0, done: false };
      newRound();
      var dots = $('miniDots').children;
      for (var i = 0; i < dots.length; i++) dots[i].className = '';
      $('miniJudge').textContent = '\u00a0'; mgClear($('miniJudge'));
      mgCombo($('miniCombo'), 0);
      show('mini');
      $('tapBtn').disabled = false;
      $('tapBtn').focus();
      cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    });
  }
  function newRound() {
    mini.w = ZONES[mini.round];
    mini.speed = 0.5 + mini.round * 0.13;
    mini.zone = 0.12 + rnd() * (0.76 - mini.w);
    var z = $('zone');
    z.setAttribute('stroke-dasharray', (mini.w * ARC) + ' 360');
    z.setAttribute('transform', 'rotate(' + (ringDeg(mini.zone) - 90) + ' 50 50)');
  }
  /* 0..1 along the ring: a 300° arc, open at the bottom; 0 degrees is the top */
  var ARC = 300;
  function ringDeg(x) { return x * ARC - ARC / 2; }
  function placeNut() {
    var a = ringDeg(mini.x) * Math.PI / 180, n = $('nut');
    n.style.left = (50 + 42 * Math.sin(a)) + '%';
    n.style.top = (50 - 42 * Math.cos(a)) + '%';
  }
  function loop(ts) {
    if (!mini || mini.done || screen !== 'mini') return;
    if (!mini.last) mini.last = ts;
    var dt = Math.min(0.05, (ts - mini.last) / 1000);
    mini.last = ts;
    if (!mini.wait) {
      mini.x += mini.dir * mini.speed * dt;
      if (mini.x > 0.96) { mini.x = 0.96; mini.dir = -1; }
      if (mini.x < 0.04) { mini.x = 0.04; mini.dir = 1; }
      placeNut();
    }
    raf = requestAnimationFrame(loop);
  }
  function miniTap(force) {
    if (!mini || mini.wait || mini.done) return;
    var inZone = mini.x >= mini.zone && mini.x <= mini.zone + mini.w;
    if (force === true) inZone = true;
    if (force === false) inZone = false;
    mini.wait = true;
    var dot = $('miniDots').children[mini.round], j = $('miniJudge');
    if (inZone) {
      /* PERFECT when the orb sits in the middle 40% of the gold arc; both count as one hit */
      var off = Math.abs(mini.x - (mini.zone + mini.w / 2)) / (mini.w / 2), perfect = off <= 0.4;
      mini.hits += 1; mini.combo += 1; dot.className = 'hit';
      j.textContent = t(perfect ? 'mg.perfect' : 'mg.good');
      mgPop(j, perfect ? 'is-perfect' : 'is-good'); mgPop(dot);
      if (SND) { SND.hit(); SND.note(mini.combo * 2 - (perfect ? 0 : 1), perfect ? 'tm' : ''); }
      var p = centerOf($('nut'));
      burst(p.x, p.y, perfect ? 18 : 10, perfect ? ['#fff4c8', '#ffd98a', '#ffffff'] : ['#fff4c8', '#e2c27a'], perfect ? 100 : 70);
      if (!reduce) wave(p.x, p.y, perfect ? '#ffd98a' : '#e2c27a');
      if (perfect) buzz(18);
      mgCombo($('miniCombo'), mini.combo);
    } else {
      mini.combo = 0; dot.className = 'miss'; j.textContent = t('miss');
      mgPop(j, 'is-miss');
      if (SND) SND.miss();
      shake($('track'), 1); buzz([30, 40, 30]);
      mgCombo($('miniCombo'), 0);
    }
    mini.round += 1;
    setTimeout(function () {
      if (!mini) return;
      if (mini.round >= 5) { finishMini(mini.hits, 'timing'); return; }
      newRound(); mini.wait = false;
      j.textContent = '\u00a0'; mgClear(j);
    }, reduce ? 150 : 650);
  }
  /* every mini game ends here with a score of 0–5 (C.miniReward) */
  var lastGame = 'timing';
  function finishMini(hits, game) {
    if (mini) mini.done = true;
    cancelAnimationFrame(raf);
    game = game || 'timing'; lastGame = game;
    var r = C.miniReward(hits), fail = r.coins === 0;
    st.coins += r.coins; st.plays += 1; if (!fail) C.addStars(st, 1, today()); save();
    $('resultGrade').textContent = t('grade.' + r.grade);
    $('resultHits').textContent = t('score', { n: hits });
    $('resultCoins').textContent = fail ? t('noCoins') : '+' + r.coins;
    $('resultCoins').parentNode.classList.toggle('is-fail', fail);
    $('resultNext').textContent = fail ? t('failNote') : st.coins >= C.PACK_PRICE ? t('nextPackReady') : t('nextPack', { n: fmt(C.PACK_PRICE - st.coins) });
    $('againBtn').textContent = t(fail ? 'backHome' : 'collect');
    mini = null; mem = null; quiz = null;
    show('result');
    mgResult(hits, r.coins, fail);
    (fail ? $('miniAgainBtn') : $('againBtn')).focus();
  }
  /* result juice: the score lights up star by star with a rising note, the coins count up,
     5 of 5 gets a flash and a fanfare. Display only: the coins were already added above. */
  var mgTok = 0;
  function mgResult(hits, coins, fail) {
    var tok = ++mgTok, stars = $('resultStars').children, el = $('resultCoins'), i;
    hits = Math.max(0, Math.min(5, Math.floor(hits) || 0));
    for (i = 0; i < stars.length; i++) stars[i].className = '';
    mgPop($('resultGrade'));
    var live = function () { return tok === mgTok && screen === 'result'; };
    function coinsDone() {
      el.textContent = '+' + coins;
      if (!live()) return;
      if (SND) SND.coin();
      var p = centerOf(el); burst(p.x, p.y, 16, ['#ffe9a8', '#e2c27a', '#b8913f'], 110);
      mgPop(el.parentNode);
    }
    if (fail) { if (SND) SND.miss(); }
    else if (reduce) coinsDone();
    else {
      var t0 = 0, dur = 480;
      el.textContent = '+0';
      var tick = function (ts) {
        if (tok !== mgTok) return;
        if (!t0) t0 = ts;
        var k = Math.min(1, (ts - t0) / dur);
        if (k >= 1 || screen !== 'result') { coinsDone(); return; }
        el.textContent = '+' + Math.round(coins * (1 - Math.pow(1 - k, 3)));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    if (reduce) { for (i = 0; i < hits; i++) stars[i].className = 'is-on'; return; }
    function lit(n) {
      if (!live()) return;
      if (n >= hits) {
        if (hits === 5) { flash(); if (SND) SND.fanfare(); buzz([20, 40, 60]); }
        return;
      }
      stars[n].className = 'is-on'; mgPop(stars[n]);
      if (SND) SND.note(n * 2 + 1, n === 4 ? 'tm' : '');
      var p = centerOf(stars[n]); burst(p.x, p.y, 6, ['#fff4c8', '#ffd98a'], 46);
      setTimeout(function () { lit(n + 1); }, 170);
    }
    setTimeout(function () { lit(0); }, 120);
  }
  /* restart a short pop animation on el; cls (optional) marks the judgement colour */
  function mgClear(el) { if (el) el.classList.remove('mg-pop', 'is-perfect', 'is-good', 'is-miss'); }
  function mgPop(el, cls) {
    if (!el) return;
    mgClear(el); if (cls) el.classList.add(cls);
    if (reduce) return;
    void el.offsetWidth; el.classList.add('mg-pop');
  }
  /* the streak badge: hidden under 2 in a row */
  function mgCombo(el, n) {
    if (!el) return;
    if (n < 2) { el.textContent = ''; el.classList.remove('is-on'); return; }
    el.textContent = t('mg.combo', { n: n }); el.classList.add('is-on'); mgPop(el);
  }
  function startGame(game) { (game === 'memory' ? startMemory : game === 'quiz' ? startQuiz : startMini)(); }

  /* ---------- 신수 짝 맞추기: 12 face-down cards, 6 pairs, 50 seconds ---------- */
  var mem = null, memTimer = 0, MEM_TIME = 50;
  function startMemory() {
    AdGate.enter(function () {
      var pool = C.ALL.slice(), pick = [];
      for (var i = 0; i < 6; i++) pick.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0].id);
      var deck = pick.concat(pick);
      for (var j = deck.length - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)), tmp = deck[j]; deck[j] = deck[k]; deck[k] = tmp; }
      mem = { deck: deck, open: [], done: {}, pairs: 0, misses: 0, streak: 0, left: MEM_TIME, busy: false, over: false };
      $('memGrid').innerHTML = deck.map(function (id, n) {
        return '<button class="mem-card" type="button" data-n="' + n + '" aria-label="' + esc(t('a11y.memCard', { i: n + 1 })) + '"><span class="mem-in"><span class="mem-back">' + C.back() + '</span><span class="mem-face">' + C.art(id) + '</span></span></button>';
      }).join('');
      $('memJudge').textContent = '\u00a0'; mgClear($('memJudge'));
      memInfo();
      show('mem');
      clearInterval(memTimer);
      memTimer = setInterval(function () {
        if (!mem || mem.over || screen !== 'mem') { clearInterval(memTimer); return; }
        mem.left -= 1; memInfo();
        if (mem.left > 0 && mem.left <= 5 && SND) SND.note(0, 'ch');   /* the last seconds tick */
        if (mem.left <= 0) endMemory();
      }, 1000);
    });
  }
  function memInfo() {
    $('memInfo').textContent = mem.pairs + '/6';
    $('memTime').style.width = Math.max(0, mem.left / MEM_TIME * 100) + '%';
    $('memTime').classList.toggle('low', mem.left <= 10);
  }
  /* score: all six pairs in time → 5 minus one point for every 3 misses (at least 2); time out → 0 */
  function memScore() { return mem.pairs < 6 ? 0 : Math.max(2, 5 - Math.floor(mem.misses / 3)); }
  function endMemory() {
    if (!mem || mem.over) return;
    mem.over = true; clearInterval(memTimer);
    var s = memScore();
    setTimeout(function () { finishMini(s, 'memory'); }, reduce ? 100 : 600);
  }
  function memTap(n) {
    if (!mem || mem.over || mem.busy || mem.done[n] || mem.open.indexOf(n) >= 0) return;
    var b = $('memGrid').children[n];
    b.classList.add('is-open'); if (SND) SND.flip(0);
    mem.open.push(n);
    if (mem.open.length < 2) return;
    var a = mem.open[0], c = mem.open[1], ba = $('memGrid').children[a];
    if (mem.deck[a] === mem.deck[c]) {
      mem.done[a] = mem.done[c] = 1; mem.pairs += 1; mem.open = [];
      ba.classList.add('is-done'); b.classList.add('is-done');
      mem.streak += 1;
      $('memJudge').textContent = t('memPair', { name: nameOf(C.BY_ID[mem.deck[a]]) }) + (mem.streak >= 2 ? ' · ' + t('mg.combo', { n: mem.streak }) : '');
      mgPop($('memJudge'), 'is-good');
      if (SND) { SND.hit(); SND.note(Math.min(10, mem.streak * 2), mem.streak >= 3 ? 'tm' : ''); }
      [ba, b].forEach(function (el) {
        mgPop(el, 'is-match');
        var q = centerOf(el); burst(q.x, q.y, mem.streak >= 2 ? 10 : 7, ['#fff4c8', '#e2c27a', '#ffffff'], 60);
      });
      var p = centerOf(b);
      if (!reduce) wave(p.x, p.y, '#ffd98a');
      if (mem.streak >= 2) buzz(16);
      memInfo();
      if (mem.pairs === 6) {
        flash();
        var g = centerOf($('memGrid')); burst(g.x, g.y, 24, ['#fff4c8', '#ffd98a', '#e2c27a', '#ffffff'], 150);
        endMemory();
      }
    } else {
      mem.misses += 1; mem.busy = true; mem.streak = 0;
      $('memJudge').textContent = t('memMiss', { n: mem.misses });
      mgPop($('memJudge'), 'is-miss');
      setTimeout(function () { if (!mem || mem.over) return; shake(ba, 1); shake(b, 1); if (SND) SND.miss(); }, reduce ? 0 : 380);
      setTimeout(function () {
        if (!mem) return;
        ba.classList.remove('is-open'); b.classList.remove('is-open');
        mem.open = []; mem.busy = false;
      }, reduce ? 300 : 750);
    }
  }

  /* ---------- 그림자 맞히기: 5 silhouettes, pick the name out of three ---------- */
  var quiz = null;
  function startQuiz() {
    AdGate.enter(function () {
      var pool = C.ALL.slice(), qs = [];
      for (var i = 0; i < 5; i++) {
        var ans = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
        var same = C.cardsOf(ans.reg).filter(function (c) { return c.id !== ans.id; }), opts = [ans.id];
        while (opts.length < 3) { var o = same[Math.floor(rnd() * same.length)].id; if (opts.indexOf(o) < 0) opts.push(o); }
        for (var j = opts.length - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)), tmp = opts[j]; opts[j] = opts[k]; opts[k] = tmp; }
        qs.push({ ans: ans.id, opts: opts });
      }
      quiz = { qs: qs, i: 0, right: 0, streak: 0, busy: false };
      var dots = $('quizDots').children;
      for (var d = 0; d < dots.length; d++) dots[d].className = '';
      show('quiz');
      quizShow();
    });
  }
  function quizShow() {
    var q = quiz.qs[quiz.i], c = C.BY_ID[q.ans];
    $('quizInfo').textContent = (quiz.i + 1) + '/5';
    $('quizArt').className = 'quiz-art';
    $('quizArt').innerHTML = C.art(q.ans, true);
    $('quizHint').textContent = t('quizHint', { reg: regName(c.reg), el: elName(c.el) });
    $('quizJudge').textContent = '\u00a0'; mgClear($('quizJudge'));
    $('quizChoices').innerHTML = q.opts.map(function (id) { return '<button class="btn-ghost quiz-opt" type="button" data-id="' + id + '">' + esc(nameOf(C.BY_ID[id])) + '</button>'; }).join('');
    quiz.busy = false;
  }
  function quizPick(id) {
    if (!quiz || quiz.busy) return;
    quiz.busy = true;
    var q = quiz.qs[quiz.i], ok = id === q.ans, dot = $('quizDots').children[quiz.i];
    if (ok) { quiz.right += 1; quiz.streak += 1; } else quiz.streak = 0;
    dot.className = ok ? 'hit' : 'miss'; mgPop(dot);
    var art = $('quizArt');
    /* the shadow turns into the full-colour card: a white flash on a right answer, a shake on a wrong one */
    art.className = 'quiz-art is-shown ' + (ok ? 'is-reveal' : 'is-wrong');
    art.innerHTML = C.art(q.ans);
    var btns = $('quizChoices').children;
    for (var i = 0; i < btns.length; i++) {
      var bid = btns[i].getAttribute('data-id');
      btns[i].classList.toggle('is-right', bid === q.ans);
      btns[i].classList.toggle('is-wrong', bid === id && !ok);
      btns[i].disabled = true;
    }
    $('quizJudge').textContent = ok ? t('mg.right', { name: nameOf(C.BY_ID[q.ans]) }) + (quiz.streak >= 2 ? ' · ' + t('mg.combo', { n: quiz.streak }) : '') : t('quizWas', { name: nameOf(C.BY_ID[q.ans]) });
    mgPop($('quizJudge'), ok ? 'is-good' : 'is-miss');
    if (ok) {
      if (SND) { SND.hit(); SND.note(Math.min(10, quiz.streak * 2), quiz.streak >= 3 ? 'tm' : ''); }
      var ap = centerOf(art); burst(ap.x, ap.y, 16, ['#fff4c8', '#ffd98a', '#ffffff'], 110);
      if (!reduce) wave(ap.x, ap.y, '#ffd98a');
      buzz(18);
    } else {
      if (SND) SND.miss();
      shake(art, 2); buzz([30, 40, 30]);
      for (var w = 0; w < btns.length; w++) if (btns[w].getAttribute('data-id') === id) shake(btns[w], 1);
    }
    setTimeout(function () {
      if (!quiz) return;
      quiz.i += 1;
      if (quiz.i >= 5) finishMini(quiz.right, 'quiz'); else quizShow();
    }, reduce ? 400 : 1100);
  }

  function collect() {
    var from = $('resultCoins'), a = from ? centerOf(from) : null;
    show('home');
    if (a) { var ghost = document.createElement('i'); ghost.style.cssText = 'position:fixed;left:' + a.x + 'px;top:' + a.y + 'px;width:1px;height:1px'; document.body.appendChild(ghost); coinsFly(ghost, 8); kill(ghost, 100); }
  }

  /* ---------- odds table ---------- */
  function renderOdds() {
    var rows = '<thead><tr><th>' + t('oddsRar') + '</th><th>' + t('oddsRate') + '</th><th>' + t('oddsPrem') + '</th><th>' + t('oddsSell') + '</th></tr></thead><tbody>';
    C.RARITIES.forEach(function (r) {
      rows += '<tr style="--rc:' + RC[r.id] + '"><td><b>' + r.code + ' ' + r.mark + '</b> ' + (en() ? r.en : r.ko) + '</td><td>' + r.rate + '%</td><td>' + r.prem + '%</td><td>' + fmt(r.sell) + '</td></tr>';
    });
    $('oddsTable').innerHTML = rows + '</tbody>';
  }
  function setMuteUi() {
    if (SND) SND.setMuted(muted);
    var b = $('soundBtn');
    b.setAttribute('aria-pressed', String(!muted));
    b.setAttribute('aria-label', t(muted ? 'a11y.soundOn' : 'a11y.soundOff'));
  }
  function showMigration() {
    if (!(st.refund > 0)) return;
    $('migBody').textContent = t('migBody', { n: fmt(st.refund) });
    $('migSheet').hidden = false;
    $('migOk').focus();
  }
  function refreshTexts() {
    renderOdds(); setMuteUi();
    if (screen === 'home') renderHome();
    if (screen === 'album') renderAlbum();
    if (screen === 'deck') renderDeck();
    if (screen === 'battle') renderBattle();
    if (screen === 'run') renderRun();
    if (screen === 'poker') renderPoker();
    if (detailId) renderDetail();
    renderWallets();
    renderGoalEntry();
    if (!$('glSheet').hidden) renderGoals();
    if (!$('seasonSheet').hidden) renderSeason();
    duelTools();
  }

  /* ---------- 신화 원정 + 족보 배틀 ---------- */
  var P = window.MMPoker, RUN_KEY = DEV ? 'monomint.cardalbum.devrun' : 'monomint.cardalbum.run';
  var run = null, rd = null, picked = [], pBusy = false, runReg = null;
  /* map feel (display only, nothing here is saved): the gold and charms last shown, so a change can count up or fly in */
  var seenRun = null, seenGold = 0, seenRelics = [], shopGoldShown = null, stepping = false, roadWired = false, flyFrom = null;
  function saveRun() { try { if (run && !run.over) localStorage.setItem(RUN_KEY, JSON.stringify(run)); else localStorage.removeItem(RUN_KEY); } catch (e) {} }
  function loadRun() { var raw = null; try { raw = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); } catch (e) {} return P ? P.checkRun(raw) : null; }
  function relicName(id) { var R = P.RELICS[id]; return en() ? R.en : R.ko; }
  function relicDesc(id) { var R = P.RELICS[id]; return en() ? R.ed : R.kd; }
  function handName(id) { var H = P.HAND[id]; return en() ? H.en : H.ko; }
  function road(n) { return t('roadGold', { n: fmt(n) }); }

  var runPeek = false;   /* on the pick screen while an expedition is still running */
  function openRun() {
    runPeek = false;
    if (!run) run = loadRun();
    if (run && run.fight) { startPoker(P.fightRound(st, run, rnd)); return; }   /* left mid-battle: the same battle again */
    if (run && run.shop) { show('run'); openShop(); return; }
    if (run && run.event) { show('run'); openEvent(run.event); return; }
    show('run');
  }
  /* the foe health of a fight or boss node */
  function nodeHp(node, r) { return P.target(node.t === 'boss' ? P.bossN(run) : P.fightN(run, r)); }
  /* what a node does, for the hint line under the progress bar */
  function nodeInfo(node, r) {
    var s = t('node.' + node.t) + ' · ' + t('nodeInfo.' + node.t);
    return node.t === 'fight' || node.t === 'boss' ? s + ' · ' + t('nodeHp', { n: fmt(nodeHp(node, r)) }) : s;
  }
  function roadHintDefault() {
    var r = run.row + 1, row = run.map[r];
    if (!row) return '';
    return t('roadHint', { list: P.choices(run).map(function (i) {
      var n = row[i]; return t('node.' + n.t) + (n.t === 'fight' || n.t === 'boss' ? ' (' + t('nodeHp', { n: fmt(nodeHp(n, r)) }) + ')' : '');
    }).join(' · ') });
  }
  function wireRoad() {
    if (roadWired) return; roadWired = true;
    var box = $('road');
    function tell(e) {
      var b = e.target.closest && e.target.closest('.node'); if (!b || !run || run.over) return;
      var r = +b.getAttribute('data-row'), node = run.map[r] && run.map[r][+b.getAttribute('data-col')];
      if (node) $('roadHint').textContent = nodeInfo(node, r);
    }
    function back() { if (run && !run.over) $('roadHint').textContent = roadHintDefault(); }
    box.addEventListener('focusin', tell); box.addEventListener('mouseover', tell);
    box.addEventListener('mouseleave', back); box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) back(); });
  }
  /* effects of an event choice or the waiting next-battle boosts, as short chips: gains in mint, costs in coral */
  var SPRING_FX = { a: { plusPlay: 1 }, b: { gold: 20 } };   /* mirrors P.choose for the spring, for the labels only */
  function fxChips(fx, pre) {
    var out = [];
    function add(cls, txt) { out.push('<span class="fxc fx--' + cls + '">' + esc(txt) + '</span>'); }
    function nx(s) { return pre ? t('fxNext', { x: s }) : s; }
    if (fx.gold > 0) add('up', t('fxGoldGet', { n: fmt(fx.gold) }));
    if (fx.gold < 0) add('cost', t('fxGoldPay', { n: fmt(-fx.gold) }));
    if (fx.relic) add('up', t('fxRelic'));
    if (fx.plusPlay) add('up', nx(t('fxPlay', { n: fx.plusPlay })));
    if (fx.plusSwap) add('up', nx(t('fxSwap', { n: fx.plusSwap })));
    if (fx.chipBoost) add('up', nx(t('fxChip', { n: Math.round((fx.chipBoost - 1) * 100) })));
    if (fx.hpMul) add('cost', nx(t('fxHp', { n: Math.round((fx.hpMul - 1) * 100) })));
    return out.join('');
  }
  /* a number that counts from a to b in el (text made by f); the last frame is always exact */
  function countTo(el, a, b, f) {
    if (reduce || a === b || !window.requestAnimationFrame) { el.textContent = f(b); return; }
    var t0 = null, ms = 520, tok = (el._ct = (el._ct || 0) + 1);
    el.textContent = f(a);
    (function tick(now) {
      if (el._ct !== tok) return;
      if (t0 === null) t0 = now;
      var k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = f(k >= 1 ? b : Math.round(a + (b - a) * e));
      if (k < 1) requestAnimationFrame(tick);
    })(performance.now());
    setTimeout(function () { if (el._ct === tok) el.textContent = f(b); }, ms + 120);   /* a hidden tab may pause the frames */
  }
  function goldPop(el, d) {
    if (!d || !el || !el.parentNode) return;
    var p = document.createElement('span'); p.className = 'gold-pop ' + (d > 0 ? 'is-up' : 'is-down'); p.setAttribute('aria-hidden', 'true');
    p.textContent = (d > 0 ? '+' : '−') + fmt(Math.abs(d));
    el.parentNode.appendChild(p); kill(p, 1000);
  }
  function renderRun() {
    if (!P) return;
    var live = !!(run && !run.over), going = live && !runPeek;
    $('runPick').hidden = going; $('runMap').hidden = !going;
    $('runGold').hidden = !going;
    $('runResume').hidden = !(live && runPeek);
    $('runStart').hidden = live && runPeek;
    if (!going) {
      runReg = runReg || st.region;
      if (live) $('runResume').innerHTML = '<p>' + esc(t('runResume', { reg: regName(run.reg), n: run.row + 1, m: run.map.length })) + '</p><button class="btn-main" id="runResumeBtn" type="button">' + esc(t('runResumeBtn')) + '</button>';
      setLine($('runSet'), runReg);
      $('runTitle').textContent = t('runTitle');
      regionChips($('runRegions'), runReg);
      var d = P.runDiff(st, runReg), boss = C.cardsOf(runReg)[C.REGION_SIZE - 1], first = !(st.runClear && st.runClear[runReg]);
      $('runBoss').innerHTML = '<div class="run-boss-card">' + cardHTML(boss.id, { sm: true }) + '</div><p><b>' + esc(t('runBossLine', { name: nameOf(boss) })) + '</b>' +
        esc(t('runDiffLine', { d: d + 1 })) + '<br>' + esc(t('runRewardLine', { n: fmt(P.runReward(d, first)) })) + (first ? ' · ' + esc(t('runFirst')) : '') + '</p>';
      renderDaily();
      renderWk();
      if (live) ['dailyStart', 'wkStart'].forEach(function (id) { var x = $(id); if (x) x.disabled = true; });
      fadeRegions();
      return;
    }
    wireRoad();
    if (!$('runScreen').hidden) tourShow('run', $('runScreen'));
    var fresh = seenRun !== run;
    if (fresh) { seenRun = run; seenGold = run.gold; seenRelics = run.relics.slice(); }
    $('runTitle').textContent = run.weekend ? t('wkOn', { reg: regName(run.reg) }) : run.daily ? t('dailyOn', { reg: regName(run.reg) }) : t('runOn', { reg: regName(run.reg) });
    var g0 = seenGold; seenGold = run.gold;
    countTo($('runGold'), g0, run.gold, road);
    if (!fresh && !$('runScreen').hidden) goldPop($('runGold'), run.gold - g0);
    /* 3 / 7 칸: rows done of the whole road, boss included */
    var all = run.map.length, done = run.row + 1, segs = '';
    for (var s = 0; s < all; s++) segs += '<i class="' + (s < done ? 'is-on' : '') + (s === all - 1 ? ' is-boss' : '') + '"></i>';
    $('runProg').innerHTML = '<b class="num">' + esc(t('runProg', { n: done, m: all })) + '</b><span class="rp-bar" aria-hidden="true">' + segs + '</span>';
    var nx = run.next || {}, wait = fxChips(nx, false);
    $('runNext').hidden = !wait;
    $('runNext').innerHTML = wait ? '<b>' + esc(t('runNextFx')) + '</b>' + wait : '';
    $('runRelics').innerHTML = run.relics.length ? run.relics.map(function (id) { return '<span class="relic" data-id="' + id + '" title="' + esc(relicDesc(id)) + '"><b>' + esc(relicName(id)) + '</b>' + esc(relicDesc(id)) + '</span>'; }).join('') : '<span class="relic relic--none">' + esc(t('noRelic')) + '</span>';
    /* charms got since the last look fly into the bar (after the trader's sheet is closed) */
    if ($('shopSheet').hidden) {
      var got = run.relics.filter(function (id) { return seenRelics.indexOf(id) < 0; });
      seenRelics = run.relics.slice();
      got.forEach(function (id, k) { setTimeout(function () { flyRelic(id); }, k * 160); });
    }
    var can = P.choices(run), html = '';
    for (var r = run.map.length - 1; r >= 0; r--) {
      html += '<li class="road-row">' + run.map[r].map(function (node, i) {
        var here = r === run.row && i === run.col, next = r === run.row + 1 && can.indexOf(i) >= 0, past = r <= run.row && !here;
        var label = t('node.' + node.t) + (node.t === 'fight' || node.t === 'boss' ? ' · ' + t('nodeHp', { n: fmt(nodeHp(node, r)) }) : '');
        return '<button class="node n-' + node.t + (here ? ' is-here' : '') + (next ? ' is-next' : '') + (past ? ' is-past' : '') + '" type="button" data-row="' + r + '" data-col="' + i + '"' + (next ? '' : ' disabled') + ' aria-label="' + esc(label) + '">' +
          '<i aria-hidden="true">' + NODE_ICON[node.t] + '</i><span>' + esc(t('node.' + node.t)) + '</span></button>';
      }).join('') + '</li>';
    }
    $('road').innerHTML = html;
    $('road').classList.toggle('is-start', run.row < 0);
    $('roadHint').textContent = roadHintDefault();
    drawLinks();
    placeToken();
    var nxb = $('road').querySelector('.node.is-next');
    if (nxb) setTimeout(function () { try { nxb.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); nxb.focus({ preventScroll: true }); } catch (e) {} }, 60);
  }
  /* the paths between nodes, drawn behind them; the ones you can take now are gold and flow toward the next row */
  function drawLinks() {
    var box = $('road'), br = box.getBoundingClientRect(), lines = '';
    if (!br.width) return;
    function at(r, i) { var e = box.querySelector('.node[data-row="' + r + '"][data-col="' + i + '"]'); if (!e) return null; var q = e.getBoundingClientRect(); return { x: q.left - br.left + q.width / 2, y: q.top - br.top + q.height / 2 }; }
    run.map.forEach(function (row, r) {
      row.forEach(function (node, i) {
        var a = at(r, i);
        node.next.forEach(function (j) {
          var b = at(r + 1, j); if (!a || !b) return;
          var hot = r === run.row && i === run.col, done = r < run.row, took = done && i === pathCol(r) && j === pathCol(r + 1);
          lines += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" class="' + (hot ? 'hot' : took ? 'took' : done ? 'done' : '') + '"/>';
        });
      });
    });
    /* the very first step: a short gold path from the start up to the first node */
    if (run.row < 0) { var f = at(0, 0); if (f) lines += '<line x1="' + f.x + '" y1="' + (br.height - 16) + '" x2="' + f.x + '" y2="' + f.y + '" class="hot"/>'; }
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'road-links'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', br.width); svg.setAttribute('height', br.height);
    svg.innerHTML = lines;
    box.insertBefore(svg, box.firstChild);
  }
  /* the column you stood on in a row you passed: the nodes you stepped on are marked seen */
  function pathCol(r) {
    if (r === run.row) return run.col;
    var row = run.map[r] || [], seen = [];
    row.forEach(function (n, i) { if (n.seen) seen.push(i); });
    return seen.length === 1 ? seen[0] : -1;
  }
  /* your marker on the map: sits on the node you stand on (below the first one at the start) */
  function tokenAt(r, c) {
    var box = $('road'), br = box.getBoundingClientRect(), e = box.querySelector('.node[data-row="' + r + '"][data-col="' + c + '"]');
    if (!br.width || !e) return null;
    var q = e.getBoundingClientRect();
    return { x: q.left - br.left + q.width / 2, y: q.top - br.top, h: q.height, w: q.width };
  }
  function placeToken() {
    var box = $('road'), p = run.row < 0 ? tokenAt(0, 0) : tokenAt(run.row, run.col);
    if (!p) return;
    if (run.row < 0) p.y += p.h + 22;   /* the start, just under the first node (the road keeps room for it) */
    else p.x += p.w / 2 - 6;            /* on a node: a badge on its top right corner, clear of the icon */
    var tk = document.createElement('span'); tk.className = 'road-token'; tk.id = 'roadToken'; tk.setAttribute('aria-hidden', 'true');
    tk.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
    box.appendChild(tk);
  }
  /* slide the marker onto the node you picked; returns how long the slide takes (0 = no slide) */
  function moveToken(r, c, ms) {
    var tk = $('roadToken'), p = tokenAt(r, c);
    if (reduce || !tk || !p || $('runScreen').hidden) return 0;
    p.x += p.w / 2 - 6;
    tk.style.transitionDuration = ms + 'ms';
    tk.classList.add('is-moving');
    tk.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
    var b = $('road').querySelector('.node[data-row="' + r + '"][data-col="' + c + '"]');
    if (b) b.classList.add('is-arrive');
    return ms;
  }
  /* a charm flies from where you got it into its place in the bar, and glows there */
  function flyRelic(id) {
    var dst = $('runRelics').querySelector('.relic[data-id="' + id + '"]');
    if (!dst) return;
    dst.classList.add('is-new');
    setTimeout(function () { dst.classList.remove('is-new'); }, 1600);
    if (reduce || $('runScreen').hidden) return;
    var q = dst.getBoundingClientRect(); if (!q.width) return;
    var from = flyFrom || { x: window.innerWidth / 2, y: window.innerHeight * 0.55 };
    var f = document.createElement('span'); f.className = 'relic-fly'; f.setAttribute('aria-hidden', 'true'); f.textContent = relicName(id);
    f.style.left = (q.left + q.width / 2) + 'px'; f.style.top = (q.top + q.height / 2) + 'px';
    document.body.appendChild(f);
    var dx = from.x - (q.left + q.width / 2), dy = from.y - (q.top + q.height / 2);
    if (f.animate) f.animate([
      { transform: 'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px) scale(1.25)', opacity: 0 },
      { transform: 'translate(-50%,-50%) translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 40) + 'px) scale(1.15)', opacity: 1, offset: 0.45 },
      { transform: 'translate(-50%,-50%) scale(.7)', opacity: 0.2 }
    ], { duration: 720, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    kill(f, 760);
    flyFrom = null;
  }
  /* 오늘의 원정 card on the expedition screen: everyone gets the same map today, one try */
  function dateLabel(d) { var p = d.split('-'); return en() ? (+p[1]) + '/' + (+p[2]) : (+p[1]) + '월 ' + (+p[2]) + '일'; }
  function renderDaily() {
    var box = $('dailyBox'); if (!box || !P) return;
    var d = today(), p = P.dailyPlan(d), boss = C.BY_ID[p.boss], open = P.dailyOpen(st, d), rec = st.daily && st.daily.date === d ? st.daily : null;
    box.innerHTML = '<div class="daily-card">' + cardHTML(boss.id, { sm: true, plain: true }) + '</div><div class="daily-txt">' +
      '<p class="daily-h">' + esc(t('dailyTitle')) + ' <span>' + esc(dateLabel(d)) + '</span></p>' +
      '<p class="daily-b">' + esc(t('dailyLine', { reg: regName(p.reg), name: nameOf(boss) })) + '</p>' +
      (open ? '<p class="daily-r">' + esc(t('dailyReward', { n: p.coins, name: nameOf(boss) })) + '</p>'
        : '<p class="daily-r">' + esc(t(rec && rec.won ? 'dailyWonLine' : 'dailyTriedLine', { n: fmt(rec ? rec.best : 0) })) + '</p>') +
      '<button class="btn-ghost btn-ghost--gold daily-btn" id="dailyStart" type="button"' + (open ? '' : ' disabled') + '>' + esc(open ? t('dailyStart') : t('dailyTomorrow')) + '</button></div>';
  }
  function startDaily() {
    if (!P || (run && !run.over)) return;
    var r = P.newDailyRun(st, today());
    if (!r) { renderDaily(); return; }
    run = r; stepping = false; save(); saveRun(); renderRun();
    if (SND) SND.slide();
  }
  /* 주말 보스 card: Saturday and Sunday only, the same region 신화 for everyone, one try a day */
  function josaGa(w) { var c = w.charCodeAt(w.length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '이' : '가'; }
  function wkDays(sat) { var p = sat.split('-'), sun = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + 1)).toISOString().slice(0, 10); return dateLabel(sat) + ' ~ ' + dateLabel(sun); }
  function renderWk() {
    var box = $('wkBox'); if (!box || !P) return;
    var d = wkToday(), wk = P.weekendKey(d), sat = wk || P.nextWeekend(d), p = P.weekendPlan(sat), boss = C.BY_ID[p.boss];
    var open = P.weekendOpen(st, d), w = wk && st.weekend && st.weekend.wk === wk ? st.weekend : null, nm = nameOf(boss), v = { reg: regName(p.reg), name: nm, j: en() ? '' : josaGa(nm) };
    var status, btn;
    if (!wk) {
      var left = Math.round((Date.parse(sat) - Date.parse(d)) / 86400000);
      status = t('wkReward'); btn = left <= 1 ? t('wkLocked1') : t('wkLocked', { n: left });
    } else if (open) { status = t('wkReward'); btn = t('wkStart'); }
    else if (w && w.won) { status = t('wkWonLine'); btn = t('wkNextWk'); }
    else if (w && (w.tries || 0) >= P.WEEKEND_TRIES) { status = t('wkOutLine'); btn = t('wkNextWk'); }
    else if (d === wk) { status = t('wkTriedLine'); btn = t('wkTomorrow'); }
    else { status = t('wkTriedDone'); btn = t('wkNextWk'); }
    box.classList.toggle('wk-off', !wk);
    box.innerHTML = '<div class="daily-card wk-card">' + cardHTML(boss.id, { sm: true, plain: true }) + '</div><div class="daily-txt">' +
      '<p class="daily-h wk-h">' + esc(t('wkTitle')) + ' <span>' + esc(wkDays(sat)) + '</span></p>' +
      '<p class="daily-b">' + esc(t(wk ? 'wkLine' : 'wkSoonLine', v)) + '</p>' +
      '<p class="daily-r">' + esc(status) + '</p>' +
      '<button class="btn-ghost wk-btn daily-btn" id="wkStart" type="button"' + (open ? '' : ' disabled') + '>' + esc(btn) + '</button></div>';
  }
  function startWk() {
    if (!P || (run && !run.over)) return;
    var r = P.newWeekendRun(st, wkToday());
    if (!r) { renderWk(); return; }
    run = r; stepping = false; save(); saveRun(); renderRun();
    if (SND) SND.slide();
  }
  var NODE_ICON = { fight: '⚔', event: '?', shop: '◈', spring: '♨', boss: '♛' };
  function startRun() {
    if (!P) return;
    run = P.newRun(st, rnd, runReg || st.region); stepping = false;
    saveRun(); renderRun();
    if (SND) SND.slide();
  }
  function stepTo(col) {
    if (!run || run.over || stepping) return;
    var r = run.row + 1, onMap = !$('runScreen').hidden && !!$('road').querySelector('.node.is-next[data-row="' + r + '"][data-col="' + col + '"]');
    var res = P.step(st, run, col, rnd);
    if (!res) return;
    saveRun();
    var me = run;
    function go() {
      stepping = false;
      if (run !== me || run.over) return;
      if (res.kind === 'fight') { startPoker(res.round); return; }
      renderRun();
      if (res.kind === 'shop') openShop();
      else openEvent(res.kind === 'event' ? res.id : 'spring');
    }
    /* the marker slides first: briefly before a battle (it must be up at once), a little longer before a trader or an event */
    var ms = onMap ? moveToken(r, col, res.kind === 'fight' ? 120 : 260) : 0;
    if (!ms) { go(); return; }
    stepping = true;
    setTimeout(function () {
      if ($('runScreen').hidden || runPeek) { stepping = false; return; }   /* left the map meanwhile: opening it again picks up where the save is */
      go();
    }, ms);
  }
  function choiceHTML(label, fx, short) {
    var cut = label.indexOf(' · '), act = cut > 0 ? label.slice(0, cut) : label;
    return '<b>' + esc(act) + '</b><span class="fx-row">' + fxChips(fx, true) + '</span>' + (short ? '<small class="choice-short">' + esc(t('shortGold', { n: fmt(short) })) + '</small>' : '');
  }
  function openEvent(id) {
    var k = id === 'spring' ? 'spring' : 'ev.' + id, ev = id === 'spring' ? SPRING_FX : (P.EVENTS[id] || {});
    $('eventTitle').textContent = t(k + '.t'); $('eventBody').textContent = t(k + '.b');
    $('eventGold').textContent = t('haveGold', { g: road(run ? run.gold : 0) });
    [['eventA', 'a', '.a'], ['eventB', 'b', '.b2']].forEach(function (x) {
      var fx = ev[x[1]] || {}, short = fx.gold < 0 && run && run.gold + fx.gold < 0 ? -fx.gold - run.gold : 0, b = $(x[0]);
      b.innerHTML = choiceHTML(t(k + x[2]), fx, short);
      b.disabled = !!short;
      b.classList.toggle('is-short', !!short);
    });
    $('eventSheet').hidden = false;
    ($('eventA').disabled ? $('eventB') : $('eventA')).focus();
  }
  function pickEvent(which) {
    var btn = $(which === 'a' ? 'eventA' : 'eventB');
    try { var q = btn.getBoundingClientRect(); if (q.width) flyFrom = { x: q.left + q.width / 2, y: q.top + q.height / 2 }; } catch (e) {}
    var out = P.choose(run, which, rnd);
    if (out && !out.ok) { $('eventBody').textContent = t('noGold'); return; }
    $('eventSheet').hidden = true;
    if (out && out.relic) $('liveText').textContent = t('gotRelic', { name: relicName(out.relic) });
    if (!(out && out.relic)) flyFrom = null;
    saveRun(); renderRun();
    if (out && out.relic) toastRelic(out.relic);
  }
  function toastRelic(id) {
    var b = document.createElement('p'); b.className = 'pull-banner'; b.setAttribute('aria-hidden', 'true');
    b.innerHTML = '<span>' + esc(t('gotRelic', { name: relicName(id) })) + '</span>';
    $('runScreen').appendChild(b); kill(b, 1700);
  }
  function openShop() {
    var g = $('shopGold'), was = $('shopSheet').hidden ? run.gold : (shopGoldShown === null ? run.gold : shopGoldShown);
    shopGoldShown = run.gold;
    countTo(g, was, run.gold, road);
    $('shopList').innerHTML = (run.shop || []).map(function (id) {
      var p = P.RELICS[id].price, short = run.gold < p ? p - run.gold : 0;
      return '<button class="btn-ghost btn-ghost--gold shop-item' + (short ? ' is-short' : '') + '" type="button" data-id="' + id + '"' + (short ? ' disabled' : '') + '><b>' + esc(relicName(id)) + '</b><span>' + esc(relicDesc(id)) + '</span>' +
        '<em class="price">' + esc(road(p)) + (short ? ' · ' + esc(t('shortGold', { n: fmt(short) })) : '') + '</em></button>';
    }).join('') || '<p class="event-body">' + esc(t('shopEmpty')) + '</p>';
    $('shopSheet').hidden = false; $('shopDone').focus();
  }
  function buyRelic(id) {
    var btn = $('shopList').querySelector('.shop-item[data-id="' + id + '"]'), p = P.RELICS[id] ? P.RELICS[id].price : 0, at = null;
    try { var q = btn && btn.getBoundingClientRect(); if (q && q.width) at = { x: q.left + q.width / 2, y: q.top + q.height / 2 }; } catch (e) {}
    if (!P.buy(run, id)) return;
    if (SND) SND.coin();
    saveRun(); openShop(); renderRun();
    if (at) flyFrom = at;
    $('liveText').textContent = t('boughtRelic', { name: relicName(id), n: fmt(p) });
    /* a little pop over the trader's list: what you bought and what it cost */
    var box = $('shopList'), pop = document.createElement('p');
    pop.className = 'buy-pop'; pop.setAttribute('aria-hidden', 'true');
    pop.innerHTML = '<b>' + esc(t('boughtRelic', { name: relicName(id), n: fmt(p) })) + '</b>';
    box.parentNode.insertBefore(pop, box); kill(pop, 1400);
  }
  function giveUp() {
    confirmAsk(t('runGiveUpAsk'), function () { run.over = 'lose'; st.runs = (st.runs || 0) + 1; save(); run = null; stepping = false; saveRun(); renderRun(); }, 'giveUpYes');
  }

  /* ---------- first-time guide: three short bubbles for the map and the hand battle, once each ----------
     It sits in the page flow (nothing is covered) and can be skipped. */
  var TOUR_KEY = 'monomint.cardalbum.' + (DEV ? 'devtour' : 'tour'), tour = null;
  function tourSeen() { try { return JSON.parse(localStorage.getItem(TOUR_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function tourShow(kind, host) {
    if (tour && tour.kind === kind && tour.el.parentNode) { tourText(); return; }
    tourClose(false);
    if (tourSeen()[kind]) return;
    var el = document.createElement('div');
    el.className = 'tour'; el.setAttribute('role', 'note');
    el.innerHTML = '<p class="tour-t" aria-live="polite"></p><div class="tour-b"><span class="tour-n num"></span><button type="button" class="tour-skip"></button><button type="button" class="tour-next"></button></div>';
    var bar = host.querySelector('.bar');
    bar.parentNode.insertBefore(el, bar.nextSibling);
    tour = { kind: kind, step: 1, el: el };
    el.querySelector('.tour-skip').addEventListener('click', function () { tourClose(true); });
    el.querySelector('.tour-next').addEventListener('click', function () { if (tour.step >= 3) { tourClose(true); return; } tour.step++; tourText(); });
    tourText();
  }
  function tourText() {
    var el = tour.el;
    el.querySelector('.tour-t').textContent = t('tour.' + tour.kind + tour.step);
    el.querySelector('.tour-n').textContent = tour.step + '/3';
    el.querySelector('.tour-skip').textContent = t('tour.skip');
    el.querySelector('.tour-next').textContent = t(tour.step >= 3 ? 'tour.ok' : 'tour.next');
  }
  function tourClose(remember) {
    if (!tour) return;
    if (remember) { var s = tourSeen(); s[tour.kind] = 1; try { localStorage.setItem(TOUR_KEY, JSON.stringify(s)); } catch (e) {} }
    if (tour.el.parentNode) tour.el.parentNode.removeChild(tour.el);
    tour = null;
  }

  /* ---------- the battle ---------- */
  /* the hand can be shown sorted; buttons keep data-i = their place in rd.hand, so a sort
     only changes the order on screen. The dealt order is the default (null). */
  var pSort = null, pWired = false;
  function regIx(id) { for (var q = 0; q < C.REGIONS.length; q++) if (C.REGIONS[q].id === id) return q; return 99; }
  function viewOrder() {
    var ix = rd.hand.map(function (_, i) { return i; });
    if (!pSort) return ix;
    return ix.map(function (i) {
      var c = C.BY_ID[rd.hand[i].id], e = P.CYCLE.indexOf(c.el);
      return { i: i, k: pSort === 'rar' ? [-c.tier, e, i] : pSort === 'el' ? [e, -c.tier, i] : [regIx(c.reg), -c.tier, i] };
    }).sort(function (a, b) { for (var q = 0; q < 3; q++) if (a.k[q] !== b.k[q]) return a.k[q] - b.k[q]; return 0; })
      .map(function (o) { return o.i; });
  }
  function hcEl(i) { return $('hand').querySelector('.hc[data-i="' + i + '"]'); }
  function wirePoker() {
    if (pWired || !$('pkTools')) return;
    pWired = true;
    $('pkTools').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.id === 'bestBtn') doBest(); else if (b.getAttribute('data-sort')) sortHand(b.getAttribute('data-sort'));
    });
  }
  /* sort buttons and the hint follow the battle: off while a hand is counting */
  function toolsState() {
    var off = !rd || pBusy || !!rd.over, bs = document.querySelectorAll('#pkTools .pk-tool');
    for (var q = 0; q < bs.length; q++) {
      var k = bs[q].getAttribute('data-sort');
      bs[q].disabled = off || (!k && !rd.hand.length);
      if (k) bs[q].setAttribute('aria-pressed', String(pSort === k));
    }
  }
  /* tap a sort to order the hand by it, tap it again for the dealt order; cards glide to their new place */
  function sortHand(k) {
    if (!rd || pBusy || rd.over) return;
    var was = {}, hs = $('hand').querySelectorAll('.hc');
    for (var q = 0; q < hs.length; q++) was[hs[q].getAttribute('data-i')] = hs[q].getBoundingClientRect();
    pSort = pSort === k ? null : k;
    if (SND) SND.slide();
    renderPoker();
    if (reduce) return;
    hs = $('hand').querySelectorAll('.hc');
    for (q = 0; q < hs.length; q++) {
      var el = hs[q], a = was[el.getAttribute('data-i')]; if (!a || !el.animate) continue;
      var b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top, up = el.classList.contains('is-up') ? -12 : 0;
      if (dx || dy) el.animate([{ transform: 'translate(' + dx + 'px,' + (dy + up) + 'px)' }, { transform: 'translate(0,' + up + 'px)' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  /* the best play in hand right now: every pick of 1–5 cards scored the same way a play is,
     the highest total wins, fewer cards on a tie. It only picks the cards; you still play them. */
  function bestPick() {
    var n = rd.hand.length, top = null;
    for (var m = 1; m < (1 << n); m++) {
      var idx = [];
      for (var b = 0; b < n; b++) if (m & (1 << b)) idx.push(b);
      if (idx.length > P.MAX_PLAY) continue;
      var tot = P.score(st, rd, idx.map(function (i) { return rd.hand[i]; })).total;
      if (!top || tot > top.tot || (tot === top.tot && idx.length < top.idx.length)) top = { idx: idx, tot: tot };
    }
    return top ? top.idx : [];
  }
  function syncPicked() {
    var hs = $('hand').querySelectorAll('.hc');
    for (var q = 0; q < hs.length; q++) {
      var on = picked.indexOf(+hs[q].getAttribute('data-i')) >= 0;
      hs[q].classList.toggle('is-up', on); hs[q].setAttribute('aria-pressed', String(on));
    }
  }
  function doBest() {
    if (!rd || pBusy || rd.over || !rd.hand.length) return;
    picked = bestPick();
    if (SND) SND.flip(1);
    syncPicked();
    preview();
  }
  /* the preview hit as a pale piece of the foe's health bar */
  function hpGhost(n) {
    var g = $('foeHpGhost'); if (!g || !rd) return;
    var hp = Math.max(0, rd.hp), d = Math.min(hp, Math.max(0, n || 0));
    g.style.left = ((hp - d) / rd.maxHp * 100) + '%'; g.style.width = (d / rd.maxHp * 100) + '%';
    g.classList.toggle('is-ko', d > 0 && d >= hp);
  }
  /* this battle's hands so far, with their totals; the biggest one is marked */
  function renderLog() {
    var box = $('pkLogBox'); if (!box) return;
    var log = rd.log || [], best = log.reduce(function (m, x) { return Math.max(m, x.total); }, 0);
    box.hidden = !log.length;
    $('pkLogHead').textContent = t('pkLog');
    $('pkLog').innerHTML = log.map(function (x) {
      return '<li' + (log.length > 1 && x.total === best ? ' class="is-best"' : '') + '><span>' + esc(handName(x.hand)) + '</span> <b class="num">' + esc(fmt(x.total)) + '</b></li>';
    }).join('');
  }
  function startPoker(r) {
    rd = r; picked = []; pBusy = false;
    show('poker');
    tourShow('poker', $('pokerScreen'));
    if (SND) SND.slide();
    if (r.boss) bossIntro(r);
  }
  /* the boss steps in: the card fills the screen with its name and rule, a tap or 2 s moves on */
  function bossIntro(r) {
    var old = document.getElementById('bossIntro'); if (old) old.parentNode.removeChild(old);
    if (reduce) return;
    var foe = C.BY_ID[r.foe], rule = r.rule ? P.RULES[[5, 10, 15, 20, 25, 30].filter(function (k) { return P.RULES[k].id === r.rule; })[0]] : null;
    var o = document.createElement('div'); o.id = 'bossIntro'; o.className = 'boss-intro'; o.setAttribute('aria-hidden', 'true');
    o.innerHTML = '<div class="bi-in">' + (run && run.weekend ? '<p class="bi-kicker wk-kicker">' + esc(t('wkKicker')) + '</p>' : '') + '<p class="bi-kicker">' + esc(t('bossCome')) + '</p><div class="bi-card">' + cardHTML(foe.id, { md: true, plain: true }) + '</div>' +
      '<p class="bi-name">' + esc(nameOf(foe)) + '</p><p class="bi-hp">' + esc(t('hpLeft', { n: fmt(r.hp), m: fmt(r.maxHp) })) + '</p>' +
      (rule ? '<p class="bi-rule">' + esc(t('bossRule', { r: en() ? rule.en : rule.ko })) + '</p>' : '') + '</div>';
    document.body.appendChild(o);
    var gone = false;
    function close() { if (gone) return; gone = true; o.classList.add('is-out'); setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 380); }
    o.addEventListener('click', close);
    setTimeout(close, 2200);
    if (SND) { SND.tell(4); setTimeout(function () { if (!gone && SND) SND.boom(true); }, 420); }
    buzz([30, 60, 40]);
  }
  function renderPoker() {
    if (!rd) return;
    var foe = C.BY_ID[rd.foe];
    $('pokerTitle').textContent = rd.boss ? t('bossFight') : t('fightN', { n: run ? run.row + 1 : rd.n });
    $('pokerCount').textContent = t('pokerCount', { p: rd.plays, s: rd.swaps });
    $('foeCard').innerHTML = cardHTML(foe.id, { sm: true, plain: true });
    $('foeName').textContent = nameOf(foe) + ' · ' + elName(foe.el);
    $('foeHp').style.width = Math.max(0, rd.hp / rd.maxHp * 100) + '%';
    $('foeHpText').textContent = t('hpLeft', { n: fmt(rd.hp), m: fmt(rd.maxHp) });
    var rule = rd.rule ? P.RULES[[5, 10, 15, 20, 25, 30].filter(function (k) { return P.RULES[k].id === rd.rule; })[0]] : null;
    $('foeRule').hidden = !rule; if (rule) $('foeRule').textContent = t('bossRule', { r: en() ? rule.en : rule.ko });
    wirePoker();
    $('hand').innerHTML = viewOrder().map(function (i) {
      var p = rd.hand[i], c = C.BY_ID[p.id], m = C.matchup(c.el, foe.el), lv = P.level(st, c.id), lab = esc(nameOf(c) + ', ' + rar(c) + ', ' + elName(c.el) + ', ' + regName(c.reg) + (p.lent ? ', ' + t('lent') : ''));
      return '<button class="hc' + (picked.indexOf(i) >= 0 ? ' is-up' : '') + (p.lent ? ' is-lent' : '') + '" type="button" data-i="' + i + '" aria-pressed="' + (picked.indexOf(i) >= 0) + '" data-l="' + lab + '" aria-label="' + lab + '">' +
        cardHTML(c.id, { sm: true }) + '<span class="hc-strip">' + (p.lent ? '<b class="hc-lent">' + esc(t('lent')) + '</b>' : lv ? '<b class="hc-lv">Lv' + (lv + 1) + '</b>' : '<b></b>') +
        (m > 1 ? '<b class="hc-tag up">▲</b>' : m < 1 ? '<b class="hc-tag down">▼</b>' : '') + '</span></button>';
    }).join('');
    ['rar', 'el', 'reg'].forEach(function (k) { var b = document.querySelector('#pkTools [data-sort="' + k + '"]'); if (b) b.textContent = t('sort.' + k); });
    if ($('bestBtn')) $('bestBtn').textContent = t('bestBtn');
    renderLog();
    preview();
  }
  function preview() {
    var ok = picked.length > 0 && !pBusy && !rd.over;
    $('playBtn').disabled = !ok || rd.plays < 1; $('swapBtn').disabled = !ok || rd.swaps < 1;
    $('playBtn').textContent = t('playBtn', { n: rd.plays });
    /* with cards up, the swap button says how many go back */
    $('swapBtn').textContent = picked.length && rd.swaps > 0 ? t('swapPick', { k: picked.length, n: rd.swaps }) : t('swapBtn', { n: rd.swaps });
    toolsState();
    var hc = $('hand').querySelectorAll('.hc');
    for (var q = 0; q < hc.length; q++) { hc[q].classList.remove('is-idle', 'is-fit'); hc[q].setAttribute('aria-label', hc[q].getAttribute('data-l') || ''); }
    if (!picked.length) { $('comboName').textContent = t('pickCards'); $('comboCalc').textContent = ''; hpGhost(0); return; }
    var picks = picked.map(function (i) { return rd.hand[i]; }).filter(Boolean);
    if (!picks.length) { picked = []; hpGhost(0); return; }
    var s = P.score(st, rd, picks);
    /* picked cards that don't make the hand score nothing: dim them so the hand reads at a glance */
    var left = s.cards.slice();
    picked.forEach(function (i) { var p = rd.hand[i], k = p ? left.indexOf(p.id) : -1, el = hcEl(i); if (k >= 0) left.splice(k, 1); else if (el) el.classList.add('is-idle'); });
    /* cards still in hand that would lift this hand to a better one get a mark */
    if (picks.length < P.MAX_PLAY && !pBusy && !rd.over) {
      var cur = P.HAND[s.hand].rank, base = picks.map(function (p) { return C.BY_ID[p.id]; });
      rd.hand.forEach(function (p, i) {
        if (picked.indexOf(i) >= 0) return;
        var el = hcEl(i); if (!el) return;
        if (P.HAND[P.judge(base.concat([C.BY_ID[p.id]])).id].rank > cur) { el.classList.add('is-fit'); el.setAttribute('aria-label', el.getAttribute('data-l') + ', ' + t('fitHint')); }
      });
    }
    $('comboName').innerHTML = esc(handName(s.hand)) + (s.total >= rd.hp ? ' <span class="combo-ko">' + esc(t('canKo')) + '</span>' : '');
    $('comboCalc').textContent = t('calc', { c: fmt(s.chips), m: s.mult, n: fmt(s.total) });
    hpGhost(pBusy ? 0 : s.total);
  }
  function tapHand(i) {
    if (pBusy || rd.over) return;
    var at = picked.indexOf(i);
    if (at >= 0) picked.splice(at, 1);
    else if (picked.length < P.MAX_PLAY) picked.push(i);
    if (SND) SND.flip(0);
    var b = hcEl(i);
    if (b) { b.classList.toggle('is-up', picked.indexOf(i) >= 0); b.setAttribute('aria-pressed', String(picked.indexOf(i) >= 0)); }
    preview();
  }
  function doSwap() {
    if (pBusy || !picked.length) return;
    if (P.swap(rd, picked.slice().sort(function (a, b) { return a - b; }))) { picked = []; if (SND) SND.slide(); renderPoker(); }
  }
  function doPlay() {
    if (pBusy || !picked.length || rd.plays < 1) return;
    pBusy = true;
    var idx = picked.slice().sort(function (a, b) { return a - b; }).filter(function (i) { return i < rd.hand.length; });
    var ids = idx.map(function (i) { return rd.hand[i] && rd.hand[i].id; });
    var me = rd, hp0 = rd.hp, res = P.play(st, rd, idx);
    picked = [];
    if (!res) { pBusy = false; return; }
    /* count it up, one beat per scoring card, then skills and charms, then the hit.
       Each beat lifts its card, floats its number and plays the next note up. */
    var steps = res.steps, k = 0, chips = 0, mult = P.HAND[res.hand].mult;
    var slots = [], fits = $('hand').querySelectorAll('.hc.is-fit');
    for (var q = 0; q < fits.length; q++) fits[q].classList.remove('is-fit');
    idx.forEach(function (i, j) {
      var el = hcEl(i); if (!el) return;
      el.classList.add('is-play');
      el.style.setProperty('--tilt', ((j % 2 ? 1 : -1) * (1 + (j * 7 % 3))) + 'deg');
      slots.push({ id: ids[j], el: el, used: false });
    });
    function slotFor(id, fresh) {
      var s = null;
      slots.forEach(function (o) { if (o.id === id && (!fresh || !o.used) && !s) s = o; });
      if (s && fresh) s.used = true;
      return s ? s.el : null;
    }
    $('comboName').textContent = handName(res.hand);
    $('playBtn').disabled = true; $('swapBtn').disabled = true;
    toolsState();
    if (SND) SND.tell(Math.min(4, Math.floor(P.HAND[res.hand].rank / 3)));
    function tick() {
      if (rd !== me) return;   /* the battle was left or reset while counting */
      if (k < steps.length && !reduce) {
        var s = steps[k++], el = s.kind === 'card' ? slotFor(s.id, true) : s.kind === 'skill' ? slotFor(s.id, false) : null;
        var bit = s.chips ? 'ch' : s.times ? 'tm' : 'mu';
        if (s.chips) chips += s.chips;
        if (s.mult) mult += s.mult;
        if (s.times) mult *= s.times;
        calcRun(chips, mult, bit, s.kind === 'card' ? nameOf(C.BY_ID[s.id]) : s.kind === 'skill' ? skillName(C.BY_ID[s.id]) : relicName(s.relic));
        if (el) { el.classList.remove('is-beat'); void el.offsetWidth; el.classList.add('is-beat'); }
        floatNum(el || $('combo'), s.chips ? '+' + fmt(s.chips) : s.times ? '×' + s.times : '+' + s.mult, bit);
        if (SND) SND.note(k - 1, bit);
        setTimeout(tick, Math.max(90, 210 - k * 16));
        return;
      }
      rollTotal(res, function () {
        if (rd !== me) return;
        slots.forEach(function (o) { o.el.classList.add('is-gone'); });
        hitFoe(res.total, hp0, res.hand);
        setTimeout(function () { if (rd === me) afterPlay(); }, reduce ? 200 : 1000);
      });
    }
    setTimeout(tick, reduce ? 0 : 260);
  }
  /* the running sum: chips in blue, multiplier in red, the last one bumps */
  function calcRun(c, m, bit, what) {
    var mm = Math.round(m * 10) / 10;
    $('comboCalc').innerHTML = '<em class="ch' + (bit === 'ch' ? ' is-bump' : '') + '">' + esc(fmt(c)) + '</em> × <em class="mu' + (bit !== 'ch' ? ' is-bump' : '') + '">' + esc(String(mm)) + '</em>' + (what ? ' <small>' + esc(what) + '</small>' : '');
  }
  function floatNum(el, text, bit) {
    if (reduce || !el) return;
    var p = el.getBoundingClientRect(), b = document.createElement('i');
    b.className = 'float-num ' + bit; b.textContent = text;
    b.style.left = (p.left + p.width / 2) + 'px'; b.style.top = (p.top + p.height * 0.4) + 'px';
    $('fx').appendChild(b); kill(b, 900);
  }
  /* the total rolls up like a counter and overshoots a little, bigger hits roll longer */
  function rollTotal(res, done) {
    var box = $('comboCalc');
    if (reduce || !window.requestAnimationFrame) { box.textContent = t('calc', { c: fmt(res.chips), m: res.mult, n: fmt(res.total) }); done(); return; }
    var dur = Math.min(900, 380 + Math.log(res.total + 1) * 45), t0 = 0, n = res.total;
    box.innerHTML = '<em class="ch">' + esc(fmt(res.chips)) + '</em> × <em class="mu">' + esc(String(res.mult)) + '</em> = <strong class="tot">0</strong>';
    var out = box.querySelector('.tot');
    function step(ts) {
      if (!t0) t0 = ts;
      var x = Math.min(1, (ts - t0) / dur), e = 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
      out.textContent = fmt(Math.max(0, Math.round(n * Math.min(e, 1.04))));
      if (x < 1) { if (SND && Math.random() < 0.35) SND.flip(1); requestAnimationFrame(step); return; }
      out.textContent = fmt(n); out.classList.add('is-bump');
      done();
    }
    requestAnimationFrame(step);
  }
  /* shake a block by a strength 1..3 (never with reduced motion) */
  function shake(el, lv) {
    if (reduce || !el || !el.animate || !lv) return;
    var a = [0, 3, 6, 10][lv], r = lv >= 3 ? 1 : 0;
    el.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(' + (-a) + 'px,' + (a / 2) + 'px) rotate(' + (-r) + 'deg)' },
      { transform: 'translate(' + a + 'px,' + (-a / 2) + 'px) rotate(' + r + 'deg)' }, { transform: 'translate(' + (-a / 2) + 'px,0)' },
      { transform: 'translate(' + (a / 3) + 'px,0)' }, { transform: 'translate(0,0)' }
    ], { duration: [0, 220, 340, 520][lv], easing: 'ease-out' });
  }
  /* a word slams across the stage for a big hit, a finish or an overkill */
  function hitWord(text, lv, sub) {
    var host = $('pokerScreen'), old = host.querySelector('.hit-word'); if (old) old.parentNode.removeChild(old);
    var w = document.createElement('p'); w.className = 'hit-word lv' + lv; w.setAttribute('aria-hidden', 'true');
    w.innerHTML = '<span>' + esc(text) + '</span>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    host.appendChild(w); kill(w, 1500);
  }
  function hitFoe(n, hp0, hand) {
    var f = $('foeCard'), p = centerOf(f), ratio = hp0 ? n / hp0 : 0, ko = rd.hp <= 0;
    var lv = ko && ratio >= 2 ? 3 : ko || ratio >= 0.5 ? 2 : 1;
    if (!reduce && f.animate) f.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px) rotate(-3deg)' }, { transform: 'translateX(6px) rotate(2deg)' }, { transform: 'translateX(0)' }], { duration: 320 + lv * 60 });
    burst(p.x, p.y, Math.min(40, 8 + Math.floor(Math.log(n + 1) * 2) + lv * 6), lv >= 3 ? ['#fff', '#ffe9a8', '#ff7a59', '#c9a2ff'] : ['#fff4c8', '#ffd98a', '#ff9e5a'], 110 + lv * 30);
    if (lv >= 2) wave(p.x, p.y, lv >= 3 ? '#ffd27a' : '#fff1c9');
    var b = document.createElement('i'); b.className = 'dmg' + (lv >= 2 ? ' adv' : ''); b.textContent = '-' + fmt(n);
    b.style.left = p.x + 'px'; b.style.top = p.y + 'px';
    $('fx').appendChild(b); kill(b, 1000);
    $('foeHp').style.width = Math.max(0, rd.hp / rd.maxHp * 100) + '%';
    $('foeHpText').textContent = t('hpLeft', { n: fmt(rd.hp), m: fmt(rd.maxHp) });
    hpGhost(0);
    shake($('pokerScreen'), lv);
    if (SND) { SND.hit(); if (lv >= 2) SND.boom(lv >= 3); }
    if (lv >= 3) flash();
    buzz(lv >= 3 ? [30, 40, 60] : lv >= 2 ? [20, 40, 30] : 12);
    /* records: this run's best and the album's best ever */
    var rec = n > (st.pokerBest || 0) && (st.pokerBest || 0) > 0;
    if (n > (st.pokerBest || 0)) { st.pokerBest = n; save(); }
    if (run && n > (run.best || 0)) { run.best = n; run.bestHand = hand; saveRun(); }
    /* a hit bigger than the last one in this battle keeps a rising streak going */
    if (rd.lastHit && n > rd.lastHit) rd.streak = (rd.streak || 1) + 1; else rd.streak = 1;
    rd.lastHit = n;
    var word = lv >= 3 ? t('hit.over') : ko ? t('hit.ko') : lv >= 2 ? t('hit.big') : rd.streak >= 2 ? t('hit.streak', { n: rd.streak }) : '';
    if (word || rec) hitWord(word || t('hit.rec'), word ? lv : 2, word && rec ? t('hit.rec') : '');
  }
  function afterPlay() {
    pBusy = false;
    if (!rd || !run) return;
    if (!rd.over) { renderPoker(); return; }
    var out = P.afterFight(st, run, rd, rnd);
    if (!out.lost) C.addStars(st, out.coins || out.daily || out.weekend ? 3 : 1, today());
    save(); saveRun();
    if (out.lost) {
      showRunEnd(t('runLostT'), t('runLostB', { name: nameOf(C.BY_ID[rd.foe]) }), false);
      if (SND) SND.miss();
    } else if (out.weekend) {
      wkPack = out.pack;
      showRunEnd(t('wkWonT'), out.pack ? t('wkWonB') : '', true, rd.foe);
      if (SND) SND.fanfare();
      flash();
      renderWallets();
    } else if (out.daily) {
      var dcard = out.card ? C.BY_ID[out.card.id] : null;
      showRunEnd(t('dailyWonT'), t('dailyWonB', { n: fmt(out.coins), name: dcard ? nameOf(dcard) : '' }) + (out.card && out.card.isNew ? ' ' + t('dailyNewCard') : ''), true, out.card ? out.card.id : null);
      if (SND) SND.fanfare();
      flash();
      renderWallets();
    } else if (out.coins) {
      showRunEnd(t('runWonT', { reg: regName(run.reg) }), t('runWonB', { n: fmt(out.coins) }) + (out.first ? ' ' + t('runFirstB') : ''), true, rd.foe);
      if (SND) SND.coin();
      flash();
      renderWallets();
    } else {
      if (SND) SND.coin();
      $('liveText').textContent = t('fightWon', { n: fmt(out.gold) });
      rd = null; show('run');
    }
  }
  function showRunEnd(title, body, won, cardId) {
    $('runEndTitle').textContent = title; $('runEndBody').textContent = body;
    var r = run;
    $('runEndCard').innerHTML = won && cardId ? cardHTML(cardId, { md: true }) : '';
    if (won) confetti();
    shareText = r && r.weekend ? t('shareWk', { date: dateLabel(r.weekend), reg: regName(r.reg), res: t(won ? 'shareWon' : 'shareLost'), n: fmt(r.best || 0), hand: r.bestHand ? handName(r.bestHand) : '-', url: pageUrl() })
      : r && r.daily ? t('shareDaily', { date: dateLabel(r.daily), reg: regName(r.reg), res: t(won ? 'shareWon' : 'shareLost'), n: fmt(r.best || 0), hand: r.bestHand ? handName(r.bestHand) : '-', url: pageUrl() })
      : r ? t('shareRun', { reg: regName(r.reg), res: t(won ? 'shareWon' : 'shareLost'), d: r.d || 0, n: fmt(r.best || 0), hand: r.bestHand ? handName(r.bestHand) : '-', url: pageUrl() }) : '';
    $('runEndBest').textContent = r && r.best ? t('runBest', { n: fmt(r.best), hand: r.bestHand ? handName(r.bestHand) : '' }) : '';
    $('runEndCopy').hidden = !shareText; $('runEndCopy').textContent = t('copyResult');
    $('runEndAgain').hidden = !(r && !r.daily && !r.weekend);
    $('runEndSheet').hidden = false; $('runEndOk').focus();
  }
  /* paper strips fall across the whole screen after a cleared expedition */
  function confetti() {
    if (reduce) return;
    var fx = $('fx'), W = window.innerWidth || 400, H = window.innerHeight || 700, cols = ['#ffd98a', '#ff9e5a', '#8fd3ff', '#c9a2ff', '#a6f0c9', '#fff'];
    var n = Math.min(46, FX_MAX - fx.childElementCount);
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i'); p.className = 'confetti';
      var x = Math.random() * W, dur = 1400 + Math.random() * 1200, rot = Math.round(Math.random() * 720 - 360), dx = Math.random() * 120 - 60;
      p.style.left = x + 'px'; p.style.top = '-20px'; p.style.background = cols[i % cols.length];
      fx.appendChild(p);
      if (p.animate) p.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + dx + 'px,' + (H * 0.6) + 'px) rotate(' + rot + 'deg)', opacity: 1, offset: .7 },
        { transform: 'translate(' + (dx * 1.5) + 'px,' + (H + 40) + 'px) rotate(' + (rot * 1.4) + 'deg)', opacity: 0 }
      ], { duration: dur, delay: Math.random() * 300, easing: 'cubic-bezier(.3,.6,.5,1)', fill: 'both' });
      kill(p, dur + 400);
    }
  }
  var shareText = '';
  function pageUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
  function copyText(txt, btn) {
    function ok() { btn.textContent = t('copied'); if (SND) SND.coin(); }
    function old() {
      var a = document.createElement('textarea'); a.value = txt; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0';
      document.body.appendChild(a); a.select();
      try { document.execCommand('copy'); ok(); } catch (e) {}
      document.body.removeChild(a);
    }
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, old); else old(); } catch (e) { old(); }
  }
  var wkPack = null;   /* the 주말 보스 gold pack, opened when the win sheet closes */
  function closeRunEnd() {
    $('runEndSheet').hidden = true; rd = null; run = null; saveRun(); show('run');
    if (wkPack) { var res = wkPack; wkPack = null; flash(); showPack(res, 'premium'); }
  }
  function openHands() {
    $('handsTable').innerHTML = '<thead><tr><th>' + esc(t('handsCol')) + '</th><th>' + esc(t('handsWhen')) + '</th><th>' + esc(t('handsMult')) + '</th></tr></thead><tbody>' +
      P.HANDS.slice().reverse().map(function (H) { return '<tr><td>' + esc(handName(H.id)) + '</td><td>' + esc(en() ? H.ed : H.kd) + '</td><td>×' + H.mult + '</td></tr>'; }).join('') + '</tbody>';
    $('handsSheet').hidden = false; $('handsClose').focus();
  }

  /* ---------- wiring ---------- */
  function wire() {
    $('startBtn').addEventListener('click', function () {
      if (SND) SND.unlock();
      if ($('startBtn').getAttribute('data-mode') === 'mini') show('hub'); else buy('basic');
    });
    $('premiumBtn').addEventListener('click', function () { if (SND) SND.unlock(); buy('premium'); });
    $('packHero').addEventListener('click', function () { if (SND) SND.unlock(); if (st.coins >= C.PACK_PRICE) buy('basic'); else show('hub'); });
    $('packHero').addEventListener('pointermove', function (e) {
      var pk = this.querySelector('.pack');
      if (!pk || reduce) return;
      var r = this.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      pk.style.setProperty('--mx', Math.round(px * 100) + '%');
      pk.style.setProperty('--ry', ((px - 0.5) * 16).toFixed(1) + 'deg');
      pk.style.setProperty('--rx', ((0.5 - py) * 12).toFixed(1) + 'deg');
    });
    $('packHero').addEventListener('pointerleave', function () { var pk = this.querySelector('.pack'); if (pk) { pk.style.setProperty('--rx', '0deg'); pk.style.setProperty('--ry', '0deg'); } });
    function pickRegion(e) {
      var b = e.target.closest('[data-region]');
      if (!b) return;
      var id = b.getAttribute('data-region');
      if (this.id === 'regionList') { C.setRegion(st, id); save(); renderHome(); if (SND) SND.crinkle(); }
      else { view = id; C.setRegion(st, id); save(); renderAlbum(); }
    }
    $('regionList').addEventListener('click', pickRegion);
    $('mapBtn').addEventListener('click', function () { show('map'); });
    $('mapBack').addEventListener('click', function () { show('home'); });
    $('mapList').addEventListener('click', pickStop);
    $('albumRegions').addEventListener('click', pickRegion);
    $('albumBtn').addEventListener('click', function () { view = st.region; show('album'); });
    $('miniBtn').addEventListener('click', function () { show('hub'); });
    $('runBtn').addEventListener('click', openRun);
    /* back from the map goes to the expedition pick screen, and from there home */
    $('runBack').addEventListener('click', function () {
      if (run && !run.over && !runPeek) { runPeek = true; runReg = run.reg; renderRun(); return; }
      show('home');
    });
    $('runResume').addEventListener('click', function (e) { if (e.target.closest('#runResumeBtn')) { runPeek = false; renderRun(); } });
    $('runStart').addEventListener('click', startRun);
    $('runGiveUp').addEventListener('click', giveUp);
    $('runRegions').addEventListener('click', function (e) { var b = e.target.closest('[data-region]'); if (b) { runReg = b.getAttribute('data-region'); renderRun(); } });
    $('road').addEventListener('click', function (e) { var b = e.target.closest('.node.is-next'); if (b) stepTo(+b.getAttribute('data-col')); });
    $('eventA').addEventListener('click', function () { pickEvent('a'); });
    $('eventB').addEventListener('click', function () { pickEvent('b'); });
    $('shopList').addEventListener('click', function (e) { var b = e.target.closest('.shop-item'); if (b) buyRelic(b.getAttribute('data-id')); });
    $('shopDone').addEventListener('click', function () { P.leaveShop(run); saveRun(); $('shopSheet').hidden = true; renderRun(); });
    $('runEndOk').addEventListener('click', closeRunEnd);
    $('dailyBox').addEventListener('click', function (e) { if (e.target.closest('#dailyStart')) startDaily(); });
    $('wkBox').addEventListener('click', function (e) { if (e.target.closest('#wkStart')) startWk(); });
    $('attBox').addEventListener('click', function (e) { if (e.target.closest('#attBtn')) claimAtt(); });
    $('runEndCopy').addEventListener('click', function () { if (shareText) copyText(shareText, $('runEndCopy')); });
    $('runEndAgain').addEventListener('click', function () { var reg = run && run.reg; closeRunEnd(); if (reg) { runReg = reg; startRun(); } });
    $('hand').addEventListener('click', function (e) { var b = e.target.closest('.hc'); if (b) tapHand(+b.getAttribute('data-i')); });
    $('playBtn').addEventListener('click', doPlay);
    $('swapBtn').addEventListener('click', doSwap);
    $('pokerHelp').addEventListener('click', openHands);
    $('handsClose').addEventListener('click', function () { $('handsSheet').hidden = true; });
    $('glBtn').addEventListener('click', openGoals);
    $('glAlbumBtn').addEventListener('click', openGoals);
    $('glClose').addEventListener('click', closeGoals);
    $('glSheet').addEventListener('click', function (e) { if (e.target === this) closeGoals(); });
    $('glList').addEventListener('click', function (e) { var b = e.target.closest('.gl-claim'); if (b) claimGoalUi(b.getAttribute('data-id')); });
    $('hubBack').addEventListener('click', function () { show('home'); });
    $('miniTiming').addEventListener('click', startMini);
    $('miniMemory').addEventListener('click', startMemory);
    $('miniQuiz').addEventListener('click', startQuiz);
    $('memBack').addEventListener('click', function () { if (mem) mem.over = true; clearInterval(memTimer); mem = null; show('hub'); });
    $('quizBack').addEventListener('click', function () { quiz = null; show('hub'); });
    $('memGrid').addEventListener('click', function (e) { var b = e.target.closest('.mem-card'); if (b) memTap(+b.getAttribute('data-n')); });
    $('quizChoices').addEventListener('click', function (e) { var b = e.target.closest('.quiz-opt'); if (b) quizPick(b.getAttribute('data-id')); });
    $('toHubBtn').addEventListener('click', function () { show('hub'); });
    $('battleBtn').addEventListener('click', openDeck);
    $('deckBack').addEventListener('click', function () { show('home'); });
    $('stagePrev').addEventListener('click', function () { if (deckStage > 1) { deckStage--; renderDeck(); } });
    $('stageNext').addEventListener('click', function () { if (deckStage < Math.min(B.STAGES, st.stage + 1)) { deckStage++; renderDeck(); } });
    $('deckSlots').addEventListener('click', function (e) { var b = e.target.closest('.slot.has'); if (b) toggleDeck(b.getAttribute('data-id')); });
    $('pickGrid').addEventListener('click', function (e) { var b = e.target.closest('.pick'); if (b) toggleDeck(b.getAttribute('data-id')); });
    $('pickMore').addEventListener('click', function () { pickLimit += 40; renderDeck(); });
    $('autoDeckBtn').addEventListener('click', autoDeck);
    $('fightBtn').addEventListener('click', function () { startFight(); });
    $('codeCopy').addEventListener('click', copyCode);
    $('codeFight').addEventListener('click', function () { if (SND) SND.unlock(); codeFight(); });
    $('speedBtn').addEventListener('click', function () { duelOpt.x2 = !duelOpt.x2; saveDuelOpt(); duelTools(); });
    $('autoBtn').addEventListener('click', function () { duelOpt.auto = !duelOpt.auto; saveDuelOpt(); duelTools(); if (duelOpt.auto) autoNext(); else autoStop(); });
    $('matchBtn').addEventListener('click', openMatch);
    $('matchClose').addEventListener('click', closeMatch);
    $('matchSheet').addEventListener('click', function (e) { if (e.target === this) closeMatch(); });
    $('tenBtn').addEventListener('click', function () { if (SND) SND.unlock(); buyTen(); });
    $('tenSkip').addEventListener('click', tenFinish);
    $('tenDone').addEventListener('click', tenDone);
    $('tenAgain').addEventListener('click', buyTen);
    $('tenGrid').addEventListener('click', function (e) { var b = e.target.closest('.tc'); if (!b || !ten) return; if (!ten.done) tenFinish(); else openDetail(ten.cards[+b.getAttribute('data-i')].id); });
    $('seasonBtn').addEventListener('click', openSeason);
    $('seasonClose').addEventListener('click', closeSeason);
    $('seasonSheet').addEventListener('click', function (e) { if (e.target === this) closeSeason(); });
    $('seasonClaim').addEventListener('click', claimSeasonUi);
    $('glAllBtn').addEventListener('click', claimAllUi);
    $('tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]'); if (!b) return;
      var k = b.getAttribute('data-tab');
      coachDone();
      if (k === 'run') openRun();
      else if (k === 'deck') openDeck();
      else if (k === 'album') { view = st.region; show('album'); }
      else show('home');
    });
    ['regionList', 'albumRegions', 'runRegions'].forEach(function (id) { $(id).addEventListener('scroll', fadeRegions, { passive: true }); });
    /* every sheet gets the same ✕ at its top right; it does what that sheet's safe button does */
    [['detail', 'detailClose'], ['glSheet', 'glClose'], ['handsSheet', 'handsClose'], ['shopSheet', 'shopDone'], ['runEndSheet', 'runEndOk'], ['confirmSheet', 'confirmNo'],
      ['doneSheet', 'doneOk'], ['battleSheet', 'bResDeck'], ['migSheet', 'migOk'], ['matchSheet', 'matchClose'], ['seasonSheet', 'seasonClose']].forEach(function (p) {
      var box = $(p[0]).querySelector('.sheet-in'), x = document.createElement('button');
      x.type = 'button'; x.className = 'sheet-x'; x.setAttribute('aria-label', t('close')); x.setAttribute('data-i18n-aria-label', 'close');
      x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
      x.addEventListener('click', function (e) { e.stopPropagation(); $(p[1]).click(); });
      box.insertBefore(x, box.firstChild);
    });
    if (window.MutationObserver) {
      var mo = new MutationObserver(lockScroll), sheets = document.querySelectorAll('.sheet');
      for (var si = 0; si < sheets.length; si++) mo.observe(sheets[si], { attributes: true, attributeFilter: ['hidden'] });
    }
    $('atkBtn').addEventListener('click', function () { move('attack'); });
    $('skillBtn').addEventListener('click', function () { move('skill'); });
    $('battleBack').addEventListener('click', function () { autoStop(); if (battle && battle.over && !battle.ended) { endFight(); return; } battle = null; bBusy = false; show('deck'); });
    $('bResNext').addEventListener('click', function () { $('battleSheet').hidden = true; deckStage = Math.min(B.STAGES, battle.stage + 1); startFight(); });
    $('bResAgain').addEventListener('click', function () { $('battleSheet').hidden = true; var code = battle.code; if (!code) deckStage = battle.stage; startFight(code); });
    $('bResDeck').addEventListener('click', function () { $('battleSheet').hidden = true; battle = null; show('deck'); });
    $('soundBtn').addEventListener('click', function () { muted = !muted; setMuteUi(); save(); });

    var po = $('packOpen');
    po.addEventListener('pointerdown', tearDown);
    po.addEventListener('pointermove', tearMove);
    po.addEventListener('pointerup', tearUp);
    po.addEventListener('pointercancel', tearUp);
    po.addEventListener('click', function () { if (pack && !pack.torn) tear(); });
    $('fan').addEventListener('click', function (e) {
      var b = e.target.closest('.pc');
      if (b) tapCard(+b.getAttribute('data-i'));
    });
    $('fan').addEventListener('pointermove', function (e) {
      if (!pack || $('fan').classList.contains('is-summary')) return;
      var b = $('fan').children[pack.top];
      if (b && b.classList.contains('is-flip')) tilt(b, e);
    });
    $('flipAllBtn').addEventListener('click', flipAll);
    $('packDoneBtn').addEventListener('click', packDone);
    $('packAgainBtn').addEventListener('click', function () { buy(lastKind); });
    $('albumBack').addEventListener('click', function () { show('home'); });
    $('miniBack').addEventListener('click', function () { mini = null; cancelAnimationFrame(raf); show('hub'); });
    $('tapBtn').addEventListener('click', function () { miniTap(); });
    $('track').addEventListener('pointerdown', function () { miniTap(); });
    $('againBtn').addEventListener('click', collect);
    $('miniAgainBtn').addEventListener('click', function () { startGame(lastGame); });
    var segs = document.querySelectorAll('.seg-btn[data-filter]');
    for (var i = 0; i < segs.length; i++) segs[i].addEventListener('click', function () { filter = this.getAttribute('data-filter'); renderAlbum(); });
    $('sellAllBtn').addEventListener('click', sellAll);
    $('shAllBtn').addEventListener('click', shardAll);
    $('shOneBtn').addEventListener('click', tryShard);
    $('shCraftBtn').addEventListener('click', tryCraft);
    function cellClick(e) { var b = e.target.closest('button.cell, button.miss'); if (b) openDetail(b.getAttribute('data-id')); }
    $('grid').addEventListener('click', cellClick);
    $('keepSlot').addEventListener('click', cellClick);
    $('detailClose').addEventListener('click', closeDetail);
    $('detail').addEventListener('click', function (e) { if (e.target === this) closeDetail(); });
    $('sellBtn').addEventListener('click', trySell);
    $('confirmYes').addEventListener('click', function () { $('confirmSheet').hidden = true; var go = confirmGo; confirmGo = null; if (go) go(); });
    $('confirmNo').addEventListener('click', function () { $('confirmSheet').hidden = true; confirmGo = null; });
    $('doneOk').addEventListener('click', function () {
      $('doneSheet').hidden = true;
      view = $('doneSheet').getAttribute('data-region') || st.region;
      if (screen === 'pack') packDone(); else show('album');
    });
    $('migOk').addEventListener('click', function () { $('migSheet').hidden = true; st.refund = 0; save(); });
    var dc = $('detailCard');
    dc.addEventListener('pointerdown', function (e) { press = { x: e.clientX, y: e.clientY }; tilt(dc, e); });
    dc.addEventListener('pointermove', function (e) { tilt(dc, e); });
    dc.addEventListener('pointerleave', function () { untilt(dc); });
    dc.addEventListener('click', function (e) {
      if (press && Math.abs(e.clientX - press.x) + Math.abs(e.clientY - press.y) > 10) { press = null; return; }
      press = null; back = !back; dc.classList.toggle('is-back', back); if (SND) SND.flip(0);
    });
    dc.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); back = !back; dc.classList.toggle('is-back', back); } });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('confirmSheet').hidden) { $('confirmSheet').hidden = true; return; }
        if (!$('detail').hidden) { closeDetail(); return; }
        if (!$('matchSheet').hidden) { closeMatch(); return; }
        if (!$('seasonSheet').hidden) { closeSeason(); return; }
        if (!$('glSheet').hidden) { closeGoals(); return; }
      }
      if (screen === 'battle' && !bBusy && $('battleSheet').hidden && $('matchSheet').hidden && (e.key === 'a' || e.key === 'A')) move('attack');
      if (screen === 'mini' && (e.key === ' ' || e.code === 'Space') && document.activeElement !== $('tapBtn')) { e.preventDefault(); miniTap(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && mini && screen === 'mini') { mini.last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    });
    window.addEventListener('resize', function () { if (screen === 'pack' && pack && $('fan').classList.contains('is-summary')) layoutSummary(); });
    if (I18N && I18N.onChange) I18N.onChange(refreshTexts);
  }

  load();
  view = st.region;
  wire();
  setMuteUi();
  renderOdds();
  show('home');
  showMigration();

  /* ---------- v2.8.0 개발자 모드 (hidden) ----------
     Open it with ?dev=1 in the address, or tap the version pill at the foot of the
     page 7 times. It keeps its own save (monomint.cardalbum.dev / .devrun), so nothing
     done here touches the real album. ?dev=0 or the panel's button turns it off. */
  function devPack(tier) {
    var reg = st.region, list = C.cardsOf(reg), kind = tier >= 3 ? 'premium' : 'basic';
    st.coins = Math.max(st.coins, 100000);
    var res = C.openPack(st, rnd, reg, kind, today());
    if (!res) return null;
    if (tier !== undefined && tier !== null) {
      var pool = list.filter(function (c) { return c.tier === tier; }), id = pool[Math.floor(rnd() * pool.length) % pool.length].id;
      res.cards[res.cards.length - 1] = { id: id, isNew: !st.owned[id], guaranteed: false };
      st.owned[id] = (st.owned[id] || 0) + 1;
    }
    lastKind = kind; save(); quietGoals();
    showPack(res, kind);
    return res;
  }
  function devFillAll() { Object.keys(C.REG).forEach(function (r) { C.cardsOf(r).forEach(function (c) { st.owned[c.id] = Math.max(1, st.owned[c.id] || 0); }); }); save(); quietGoals(); }
  function devFrame(tier) {
    var c = C.cardsOf(st.region).filter(function (x) { return x.tier === tier; })[0];
    if (!c) return;
    st.owned[c.id] = Math.max(1, st.owned[c.id] || 0); save();
    devClose(); openDetail(c.id);
  }
  function devDuel(n) {
    n = Math.max(1, Math.min(B.STAGES, n | 0 || 1));
    if (ownedCards().length < B.DECK) devFillAll();
    st.stage = Math.max(st.stage, n - 1); st.deck = B.bestDeck(st.owned); save(); quietGoals();
    deckStage = n; devClose(); startFight();
  }
  function devFight(n) {
    if (!P) return;
    n = Math.max(1, Math.min(P.STAGES, n | 0 || 1));
    run = P.newRun(st, rnd, st.region); run.row = 0; run.col = 0;
    var node = run.map[0][0]; node.t = 'fight'; node.seen = 1;
    var list = C.cardsOf(run.reg), tier = Math.min(5, Math.floor((n - 1) / 6)), pool = list.filter(function (c) { return c.tier === tier; });
    run.fight = { foe: pool[0].id, next: {} };
    saveRun(); devClose();
    startPoker(P.newRound(st, rnd, n, { foe: run.fight.foe, relics: run.relics }));
  }
  function devRun(d, boss) {
    if (!P) return;
    st.runClear = st.runClear || {};
    st.runClear[st.region] = Math.max(0, Math.min(9, d | 0)); save();
    runReg = st.region; devClose();
    run = P.newRun(st, rnd, st.region); saveRun();
    if (boss) { run.row = P.ROWS - 1; run.col = 0; saveRun(); stepTo(0); }
    else show('run');
  }
  function devClose() { var s = $('devSheet'); if (s) s.hidden = true; }
  function devOff() {
    try { sessionStorage.removeItem(DEV_FLAG); } catch (e) {}
    var q = location.search.replace(/([?&])dev=[^&]*&?/, '$1').replace(/[?&]$/, '');
    location.href = location.pathname + q + (q ? '&' : '?') + 'dev=0';
  }
  function devUi() {
    var K = en() ? { t: 'Developer mode', s: 'Separate save · your real album is untouched', cards: 'Cards & coins', all: 'Open all 400 cards', coin: 'Coins +10,000', reset: 'Reset this save',
      pack: 'Pack opening (top card of this tier)', frame: 'Frame by rarity (opens the big card)', mini: 'Mini games', duel: 'Card duel stage', go: 'Start', run: 'Myth expedition', diff: 'Level', start: 'New expedition', boss: 'Straight to boss',
      daily: 'Daily rewards', attNext: 'Check-in: next day', dailyReset: 'Reopen today\'s expedition', wkOpen: 'Open weekend boss', season: 'Season stars +10', lv5: 'All owned ×5 (silver)', lv9: 'All owned ×9 (gold)',
      poker: 'Hand battle stage', off: 'Turn developer mode off', close: 'Close', badge: 'DEV', note: 'Region: the one picked on the home screen' }
      : { t: '개발자 모드', s: '저장은 따로 · 진짜 앨범은 그대로예요', cards: '카드 · 코인', all: '400장 모두 열기', coin: '코인 +10,000', reset: '이 저장 초기화',
      pack: '팩 뜯기 연출 (이 등급이 맨 위에)', frame: '등급별 액자 (큰 카드로 열기)', mini: '미니게임', duel: '카드 대결 스테이지', go: '시작', run: '신화 원정', diff: '난이도', start: '새 원정', boss: '보스 바로',
      daily: '매일 보상', attNext: '출석 하루 넘기기', dailyReset: '오늘의 원정 다시 열기', wkOpen: '주말 보스 열기', season: '시즌 별 +10', lv5: '가진 카드 5장씩 (은빛)', lv9: '가진 카드 9장씩 (금빛)',
      poker: '족보 배틀 스테이지', off: '개발자 모드 끄기', close: '닫기', badge: 'DEV', note: '지역은 첫 화면에서 고른 지역이에요' };
    var tiers = C.RARITIES.map(function (r, i) { return '<button class="btn-ghost dev-b" type="button" data-dev="%" data-n="' + i + '">' + esc(en() ? r.en : r.ko) + '</button>'; }).join('');
    var html = '<div class="sheet-in dev-in" role="dialog" aria-modal="true" aria-labelledby="devTitle">' +
      '<p class="done-title" id="devTitle">' + K.t + '</p><p class="event-body">' + K.s + '<br>' + K.note + '</p>' +
      '<h3 class="dev-h">' + K.cards + '</h3><div class="dev-row"><button class="btn-ghost dev-b" type="button" data-dev="all">' + K.all + '</button><button class="btn-ghost dev-b" type="button" data-dev="coin">' + K.coin + '</button><button class="btn-ghost dev-b" type="button" data-dev="reset">' + K.reset + '</button></div>' +
      '<h3 class="dev-h">' + K.pack + '</h3><div class="dev-row">' + tiers.replace(/%/g, 'pack') + '</div>' +
      '<h3 class="dev-h">' + K.frame + '</h3><div class="dev-row">' + tiers.replace(/%/g, 'frame') + '</div>' +
      '<h3 class="dev-h">' + K.mini + '</h3><div class="dev-row"><button class="btn-ghost dev-b" type="button" data-dev="m1">' + esc(t('miniTitle')) + '</button><button class="btn-ghost dev-b" type="button" data-dev="m2">' + esc(t('memTitle')) + '</button><button class="btn-ghost dev-b" type="button" data-dev="m3">' + esc(t('quizTitle')) + '</button></div>' +
      '<h3 class="dev-h">' + K.duel + '</h3><div class="dev-row"><input class="dev-num" id="devDuelN" type="number" min="1" max="30" value="1" aria-label="' + K.duel + '"><button class="btn-ghost dev-b" type="button" data-dev="duel">' + K.go + '</button></div>' +
      '<h3 class="dev-h">' + K.run + '</h3><div class="dev-row"><label class="dev-lab">' + K.diff + ' <input class="dev-num" id="devRunD" type="number" min="0" max="9" value="0"></label><button class="btn-ghost dev-b" type="button" data-dev="run">' + K.start + '</button><button class="btn-ghost dev-b" type="button" data-dev="boss">' + K.boss + '</button></div>' +
      '<h3 class="dev-h">' + K.daily + '</h3><div class="dev-row"><button class="btn-ghost dev-b" type="button" data-dev="attNext">' + K.attNext + '</button><button class="btn-ghost dev-b" type="button" data-dev="dailyReset">' + K.dailyReset + '</button><button class="btn-ghost dev-b" type="button" data-dev="wkOpen">' + K.wkOpen + '</button><button class="btn-ghost dev-b" type="button" data-dev="season">' + K.season + '</button><button class="btn-ghost dev-b" type="button" data-dev="lv5">' + K.lv5 + '</button><button class="btn-ghost dev-b" type="button" data-dev="lv9">' + K.lv9 + '</button></div>' +
      '<h3 class="dev-h">' + K.poker + '</h3><div class="dev-row"><input class="dev-num" id="devPokerN" type="number" min="1" max="30" value="1" aria-label="' + K.poker + '"><button class="btn-ghost dev-b" type="button" data-dev="poker">' + K.go + '</button></div>' +
      '<div class="dev-row dev-end"><button class="btn-ghost dev-b" type="button" data-dev="off">' + K.off + '</button><button class="btn-ghost btn-ghost--gold dev-b" type="button" data-dev="close">' + K.close + '</button></div></div>';
    var sheet = document.createElement('div'); sheet.className = 'sheet'; sheet.id = 'devSheet'; sheet.hidden = true; sheet.innerHTML = html;
    document.body.appendChild(sheet);
    var btn = document.createElement('button'); btn.type = 'button'; btn.id = 'devBtn'; btn.className = 'dev-fab'; btn.textContent = K.badge; btn.setAttribute('aria-label', K.t);
    document.body.appendChild(btn);
    document.body.classList.add('is-dev');
    btn.addEventListener('click', function () { sheet.hidden = false; });
    sheet.addEventListener('click', function (e) {
      if (e.target === sheet) { devClose(); return; }
      var b = e.target.closest('[data-dev]'); if (!b) return;
      var k = b.getAttribute('data-dev'), n = +b.getAttribute('data-n');
      if (k === 'all') { devFillAll(); devClose(); view = st.region; show('album'); }
      else if (k === 'coin') { st.coins += 10000; save(); renderWallets(); if (screen === 'home') renderHome(); }
      else if (k === 'reset') { devClose(); window.__cards.reset(); }
      else if (k === 'pack') { devClose(); devPack(n); }
      else if (k === 'frame') devFrame(n);
      else if (k === 'm1') { devClose(); startMini(); }
      else if (k === 'm2') { devClose(); startMemory(); }
      else if (k === 'm3') { devClose(); startQuiz(); }
      else if (k === 'duel') devDuel(+$('devDuelN').value);
      else if (k === 'run') devRun(+$('devRunD').value, false);
      else if (k === 'boss') devRun(+$('devRunD').value, true);
      else if (k === 'poker') devFight(+$('devPokerN').value);
      else if (k === 'attNext') { if (st.att) st.att.last = ''; save(); devClose(); show('home'); }
      else if (k === 'dailyReset') { st.daily = null; save(); devClose(); show('run'); }
      else if (k === 'wkOpen') { var dn = today(); try { localStorage.setItem(WK_DEV_KEY, JSON.stringify({ real: dn, as: P.nextWeekend(dn) })); } catch (e) {} st.weekend = null; save(); devClose(); show('run'); }
      else if (k === 'season') { var se = C.season(st, today()); se.stars = Math.min(C.SEASON_TIERS * C.SEASON_PER_TIER, se.stars + 10); save(); devClose(); show('home'); openSeason(); }
      else if (k === 'lv5' || k === 'lv9') { var m = k === 'lv9' ? 9 : 5; for (var id in st.owned) if (st.owned[id] > 0 && C.BY_ID[id] && !C.BY_ID[id].keep) st.owned[id] = Math.max(st.owned[id], m); save(); quietGoals(); devClose(); view = st.region; show('album'); }
      else if (k === 'off') devOff();
      else devClose();
    });
  }
  /* the hidden door: 7 quick taps on the version pill */
  (function () {
    var pill = document.querySelector('.foot .mm-pill'), taps = 0, last = 0;
    if (!pill) return;
    pill.addEventListener('click', function () {
      var now = Date.now(); taps = now - last < 1500 ? taps + 1 : 1; last = now;
      if (taps >= 7 && !DEV) {
        try { sessionStorage.setItem(DEV_FLAG, '1'); } catch (e) {}
        var q = location.search.replace(/([?&])dev=[^&]*&?/, '$1').replace(/[?&]$/, '');
        location.href = location.pathname + q + (q ? '&' : '?') + 'dev=1';
      }
    });
  })();
  if (DEV) devUi();

  /* QA hook (tools/qa.py) — drives the same functions the buttons call. */
  window.__cards = {
    version: VERSION, dev: DEV, devPack: devPack, devFight: devFight, devRun: devRun, devDuel: devDuel, devFillAll: devFillAll,
    setSeed: function (n) { rnd = C.mulberry32(n >>> 0); },
    reset: function () { autoStop(); tenStop(); ten = null; tenPending = null; runPeek = false; st = C.newState(); muted = false; save(); pack = null; mini = null; battle = null; run = null; rd = null; picked = []; pBusy = false; saveRun(); view = st.region; $('migSheet').hidden = true; $('battleSheet').hidden = true; show('home'); },
    grant: function (n) { st.coins += n; save(); renderWallets(); if (screen === 'home') renderHome(); },
    buy: buy, buyPremium: function () { return buy('premium'); }, tear: tear, reveal: function () { tapCard(pack ? pack.top : 0); }, flipAll: flipAll, done: packDone,
    home: function () { show('home'); }, map: function () { show('map'); }, album: function (reg) { if (reg && C.REG[reg]) view = reg; show('album'); },
    region: function (reg) { C.setRegion(st, reg); view = st.region; save(); if (screen === 'home') renderHome(); if (screen === 'album') renderAlbum(); },
    /* own every card of a region but one (QA: reach the completion flow quickly) */
    fillRegion: function (reg, leave) {
      C.cardsOf(reg).forEach(function (c, i) { if (i !== leave) st.owned[c.id] = Math.max(1, st.owned[c.id] || 0); });
      save(); quietGoals(); if (screen === 'home') renderHome();
    },
    guaranteeNext: function () { st.sinceNew[st.region] = C.GUARANTEE_EVERY - 1; save(); },
    filter: function (f) { filter = f; renderAlbum(); },
    detail: openDetail, close: closeDetail, sell: trySell, confirm: function () { $('confirmYes').click(); },
    sellAll: sellAll, mini: startMini, tap: miniTap, finishMini: finishMini, hub: function () { show('hub'); },
    memory: startMemory, memTap: memTap, memSolve: function () { if (!mem) return; var seen = {}; mem.deck.forEach(function (id, n) { if (seen[id] !== undefined) { memTap(seen[id]); memTap(n); } else seen[id] = n; }); },
    quiz: startQuiz, quizAnswer: function (right) { if (!quiz) return; var q = quiz.qs[quiz.i]; quizPick(right ? q.ans : q.opts.filter(function (x) { return x !== q.ans; })[0]); },
    deck: openDeck, autoDeck: autoDeck, fight: startFight, move: move,
    /* finish the duel on the rules alone (QA: no waiting on animations) */
    resolve: function (kind) { if (!battle) return null; var k = 0; while (!battle.over && k++ < 300) B.round(battle, kind || 'attack', rnd); bBusy = false; renderBattle(); endFight(); return battle.over; },
    stageTo: function (n) { st.stage = Math.max(0, Math.min(B.STAGES, n)); save(); quietGoals(); },
    buyTen: buyTen, tenSkip: tenFinish, code: copyCode, codeFight: codeFight, duelOpt: function (o) { if (o) { duelOpt = { x2: !!o.x2, auto: !!o.auto }; saveDuelOpt(); duelTools(); autoNext(); } return duelOpt; },
    season: openSeason, seasonClaim: claimSeasonUi, claimAll: claimAllUi,
    goals: function () { return { ready: C.goalsReady(st), claimed: C.goalsClaimed(st), ach: JSON.parse(JSON.stringify(st.ach)), rows: $('glList').querySelectorAll('.gl-row').length, open: !$('glSheet').hidden }; },
    openGoals: openGoals, closeGoals: closeGoals, claimGoal: claimGoalUi,
    state: function () {
      var reg = st.region;
      return {
        screen: screen, coins: st.coins, owned: C.ownedCount(st), packs: st.packs, plays: st.plays, region: reg, view: view,
        ownedRegion: C.ownedCount(st, reg), done: !!st.done[reg], doneView: !!st.done[view], doneMap: st.done, sinceNew: st.sinceNew[reg],
        wallet: $('walletHome').getAttribute('aria-label'), fan: $('fan').children.length, flipped: pack ? pack.flipped : null,
        pack: pack ? pack.res.cards.map(function (x) { return x.id; }) : null, kind: pack ? pack.kind : null,
        keep: !!st.owned['k' + reg], keepCell: !!$('keepSlot').querySelector('button.cell'),
        premiumOff: $('premiumBtn').disabled, doneCard: !!$('doneCard').querySelector('.mc.is-keep'),
        cells: $('grid').querySelectorAll('button.cell').length, missing: $('grid').querySelectorAll('.miss').length,
        pages: $('grid').querySelectorAll('.binder-page').length, regions: $('regionList').children.length,
        detail: detailId, detailOpen: !$('detail').hidden, confirm: !$('confirmSheet').hidden, doneSheet: !$('doneSheet').hidden,
        migOpen: !$('migSheet').hidden, refund: st.refund, round: mini ? mini.round : null, fx: $('fx').childElementCount,
        runRow: run ? run.row : null, runOver: run ? run.over : null, handN: rd && rd.hand ? rd.hand.length : 0, foeHp: rd ? rd.hp : null, nextNodes: $('road').querySelectorAll('.node.is-next').length,
        memPairs: mem ? mem.pairs : null, memCards: $('memGrid').children.length, quizI: quiz ? quiz.i : null, quizRight: quiz ? quiz.right : null, hubTiles: $('miniHub').querySelectorAll('.game-tile').length,
        deck: st.deck.slice(), stage: st.stage, deckStage: deckStage, fightOff: $('fightBtn').disabled, battles: st.battles, wins: st.wins,
        battle: battle ? { stage: battle.stage, turn: battle.turn, over: battle.over, pAlive: B.alive(battle.p), eAlive: B.alive(battle.e) } : null,
        battleSheet: !$('battleSheet').hidden, picks: $('pickGrid').children.length
      };
    }
  };
})();
