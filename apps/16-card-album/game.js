/* MonoMint · NO.16 숲속 카드 앨범 — Game (v1.2.0)
   Home → (mini game → coins) → card pack → flip 5 cards → album.
   Rules and numbers live in cards.js (MMCards); this file is screens,
   effects and the save. Everything stays in this browser (localStorage
   'monomint.cardalbum.v1'); no server, no payment, no ad network.
   window.__cards is the QA hook used by tools/qa.py. */
(function () {
  'use strict';

  var C = window.MMCards;
  var SND = window.CardAudio || null;
  var I18N = window.MonoMintI18n || null;
  var KEY = 'monomint.cardalbum.v1';
  var VERSION = '2.2.0';
  var $ = function (id) { return document.getElementById(id); };
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ---------- i18n ---------- */
  function lang() { return I18N && I18N.lang === 'en' ? 'en' : 'ko'; }
  function t(key, vars) {
    if (I18N) { var s = I18N.t(key, vars); if (s !== key) return s; }
    var d = (window.MM_I18N && window.MM_I18N.ko) || {}, v = d[key] || key;
    if (vars) for (var k in vars) v = v.split('{' + k + '}').join(vars[k]);
    return v;
  }
  function nameOf(c) { return lang() === 'en' ? c.en : c.ko; }
  function lineOf(c) { return lang() === 'en' ? c.den : c.dko; }
  function rarOf(id) { var r = C.RARITIES[C.R_INDEX[id]]; return lang() === 'en' ? r.en : r.ko; }
  /* rarity label of a card: 완성 기념 카드 say 기념 / Keepsake instead */
  function rarCard(c) { return c.keep ? t('keepRar') : rarOf(c.r); }
  function fmt(n) { return Number(n).toLocaleString(lang() === 'en' ? 'en-US' : 'ko-KR'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* which collection the album shows (the home screen always shows the active one) */
  var view = 1;

  /* ---------- save ---------- */
  var st = C.newState(), muted = false;
  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      st = C.sanitize(raw);
      muted = !!(raw && raw.muted);
    } catch (e) { st = C.newState(); }
  }
  function save() {
    try {
      var o = JSON.parse(JSON.stringify(st));
      o.muted = muted;
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) { /* private mode: the game still plays, it just won't remember */ }
  }

  var rnd = Math.random;

  /* ---------- ad slot (design only) ----------
     At launch (앱인토스) the mini game is entered after one rewarded ad.
     Which ad network and whether to run ads is the owner's decision, so for
     now this only calls straight through — no ad request is ever made. */
  var AdGate = { enter: function (go) { go(); } };

  /* ---------- screens ---------- */
  var SCREENS = { home: 'startScreen', pack: 'packScreen', album: 'albumScreen', mini: 'playScreen', result: 'resultPanel' };
  var screen = 'home';
  function show(name) {
    screen = name;
    for (var k in SCREENS) $(SCREENS[k]).hidden = (k !== name);
    var app = $('app');
    app.classList.toggle('is-pack', name === 'pack');
    try { window.scrollTo(0, 0); } catch (e) {}
    if (name === 'home') renderHome();
    if (name === 'album') renderAlbum();
    renderWallets();
  }

  /* ---------- card markup ---------- */
  function cardHTML(id) {
    var c = C.BY_ID[id];
    return '<div class="mc r-' + c.r + (c.keep ? ' is-keep' : '') + '">' +
      '<div class="mc-in"><p class="mc-top"><span class="mc-rar">' + rarCard(c) + '</span><span>' + (c.keep ? '★' : pad(c.n)) + '</span></p>' +
      '<div class="mc-art">' + C.art(id) + '</div>' +
      '<p class="mc-name">' + nameOf(c) + '</p><p class="mc-desc">' + lineOf(c) + '</p></div>' +
      '<i class="mc-holo"></i><i class="mc-spark" style="left:16%;top:22%"></i><i class="mc-spark" style="left:76%;top:12%"></i><i class="mc-spark" style="left:64%;top:60%"></i>' +
      '</div>';
  }

  /* ---------- wallet ---------- */
  function renderWallets() {
    ['coinHome', 'coinAlbum', 'coinMini'].forEach(function (id) { var e = $(id); if (e) e.textContent = fmt(st.coins); });
    var w = $('walletHome');
    if (w) w.setAttribute('aria-label', t('a11y.wallet', { n: fmt(st.coins) }));
  }
  function walletEl() {
    var ids = { home: 'coinHome', album: 'coinAlbum', mini: 'coinMini', result: 'coinMini', pack: 'coinHome' };
    var e = $(ids[screen] || 'coinHome');
    return e && e.offsetParent ? e : null;
  }
  function bumpWallet() {
    var e = walletEl();
    if (!e) return;
    var p = e.parentNode;
    p.classList.remove('is-bump'); void p.offsetWidth; p.classList.add('is-bump');
  }

  /* ---------- home ---------- */
  function renderHome() {
    var set = C.activeSet(st), n = C.ownedCount(st, set), total = C.cardsOf(set).length;
    $('homeCol').textContent = set === 3 ? (lang() === 'en' ? 'Set 3 · Sky Friends' : '3단계 · 하늘 친구들') : t(set === 2 ? 'col2' : 'col1');
    $('packWord').textContent = set === 3 ? 'SKY' : (set === 2 ? 'SEA' : 'FOREST');
    $('packHero').classList.toggle('is-sea', set === 2);
    $('packHero').classList.toggle('is-sky', set === 3);
    $('homeCount').textContent = n + '/' + total;
    $('albumSub').textContent = n + '/' + total;
    $('homeBar').style.width = (n / total * 100) + '%';
    var can = st.coins >= C.PACK_PRICE;
    var btn = $('startBtn');
    btn.textContent = can ? t('openPack') : t('earnCoins');
    btn.classList.toggle('has-price', can);
    btn.setAttribute('data-mode', can ? 'pack' : 'mini');
    $('packHero').classList.toggle('is-off', !can);
    $('packHint').textContent = !can ? t('needCoins', { n: fmt(C.PACK_PRICE - st.coins) })
      : (n === total ? t('guaranteeDone') : t('guarantee', { n: C.packsToGuarantee(st) }));
    var pb = $('premiumBtn');
    pb.disabled = st.coins < C.PREMIUM_PRICE;
    pb.setAttribute('aria-label', t('a11y.premium', { p: fmt(C.PREMIUM_PRICE) }));
  }

  /* ---------- effects (≤ 60 particles live) ---------- */
  var FX_MAX = 60;
  function centerOf(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function burst(x, y, n, colors, opt) {
    opt = opt || {};
    var fx = $('fx');
    if (reduce) n = Math.min(n, 8);
    n = Math.min(n, FX_MAX - fx.childElementCount);
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      p.className = 'fx-p' + (opt.star && i % 2 ? ' is-star' : '');
      var a = Math.random() * Math.PI * 2, d = (opt.dist || 120) * (0.45 + Math.random() * 0.7);
      p.style.left = x + 'px'; p.style.top = y + 'px';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px');
      p.style.setProperty('--dy', Math.round(Math.sin(a) * d - (opt.up || 0)) + 'px');
      p.style.setProperty('--rot', Math.round(Math.random() * 540 - 270) + 'deg');
      p.style.setProperty('--t', (0.7 + Math.random() * 0.5).toFixed(2) + 's');
      fx.appendChild(p);
      kill(p, 1300);
    }
  }
  function flash(bg) {
    if (reduce) return;
    var f = document.createElement('i');
    f.className = 'fx-flash'; f.style.background = bg;
    $('fx').appendChild(f); kill(f, 800);
  }
  function pop(x, y, text) {
    var e = document.createElement('b');
    e.className = 'fx-pop'; e.textContent = text;
    e.style.left = (x - 30) + 'px'; e.style.top = (y - 20) + 'px';
    $('fx').appendChild(e); kill(e, 1100);
  }
  function coinsFly(from, n) {
    var to = walletEl();
    if (!to) { bumpWallet(); return; }
    var a = centerOf(from), b = centerOf(to), fx = $('fx');
    n = Math.min(reduce ? 3 : n, FX_MAX - fx.childElementCount);
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      p.className = 'fx-p is-coin';
      p.style.left = (a.x - 9) + 'px'; p.style.top = (a.y - 9) + 'px';
      p.style.setProperty('--sx', Math.round(Math.random() * 80 - 40) + 'px');
      p.style.setProperty('--sy', Math.round(-30 - Math.random() * 40) + 'px');
      p.style.setProperty('--dx', Math.round(b.x - a.x) + 'px');
      p.style.setProperty('--dy', Math.round(b.y - a.y) + 'px');
      p.style.setProperty('--t', (0.75 + i * 0.06).toFixed(2) + 's');
      fx.appendChild(p); kill(p, 1400);
    }
    setTimeout(bumpWallet, reduce ? 0 : 750);
  }
  function kill(el, ms) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms); }
  function shake(el) {
    if (reduce) return;
    el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake');
  }

  var TIER_FX = [
    { n: 6, c: ['#DCE4CB', '#B9C7A5', '#FFFAF0'] },
    { n: 14, c: ['#FFFFFF', '#8FD3F0', '#D6F0FA'], star: true },
    { n: 24, c: ['#4F86E8', '#9CC0F5', '#FFFFFF'], star: true, flash: 'radial-gradient(circle at 50% 45%, rgba(156,192,245,.55), transparent 60%)' },
    { n: 36, c: ['#9B6CE0', '#D5BDF5', '#FFFFFF'], star: true, flash: 'radial-gradient(circle at 50% 45%, rgba(213,189,245,.7), transparent 65%)', shake: true },
    { n: 50, c: ['#FFE08A', '#E2B34A', '#FFF6DC', '#FFFFFF'], star: true, flash: 'radial-gradient(circle at 50% 45%, rgba(255,224,138,.9), transparent 70%)', shake: true },
    { n: 60, c: ['#FF8FA3', '#FFD27A', '#9BE3A8', '#8FC8FF', '#C3A3FF'], star: true, flash: 'conic-gradient(from 0deg at 50% 45%, rgba(255,143,163,.55), rgba(255,210,122,.55), rgba(155,227,168,.55), rgba(143,200,255,.55), rgba(195,163,255,.55), rgba(255,143,163,.55))', shake: true }
  ];

  /* ---------- pack ---------- */
  var pack = null;          // { kind, cards, guaranteed, completed, flipped, torn }
  var lastKind = 'basic';   // 한 팩 더 buys the same kind of pack again
  function slotPos(i) {
    var w = $('packStage').clientWidth || 390;
    var k = Math.min(1, (w - 12) / 372);
    var P = [[-118, -110, -12], [0, -130, 0], [118, -110, 12], [-62, 96, -6], [62, 96, 6]];
    return 'translate(' + Math.round(P[i][0] * k) + 'px,' + Math.round(P[i][1] * k) + 'px) rotate(' + P[i][2] + 'deg)';
  }
  function buy(kind) {
    kind = kind === 'premium' ? 'premium' : 'basic';
    if (st.coins < C.priceOf(kind)) return false;
    var res = C.openPack(st, rnd, null, kind);
    if (!res) return false;
    save();
    view = res.set; lastKind = kind;
    $('packWord2').textContent = (kind === 'premium' ? 'PREMIUM ' : '') + (res.set === 3 ? 'SKY' : (res.set === 2 ? 'SEA' : 'FOREST'));
    pack = { set: res.set, kind: kind, cards: res.cards, guaranteed: res.guaranteed, completed: res.completed, bonus: res.bonus, keepsake: res.keepsake, flipped: 0, torn: false };
    show('pack');
    var po = $('packOpen');
    po.className = 'pack-open' + (res.set === 2 ? ' is-sea' : '') + (res.set === 3 ? ' is-sky' : '') + (kind === 'premium' ? ' is-premium' : ''); po.hidden = false;
    $('packTip').textContent = t('tapTear'); $('packTip').hidden = false;
    $('rays').classList.remove('is-on');
    resetTearVisual();
    $('fan').innerHTML = '';
    $('packSum').textContent = '';
    ['flipAllBtn', 'packDoneBtn', 'packAgainBtn'].forEach(function (id) { $(id).hidden = true; });
    return true;
  }
  var tearDrag = { active: false, startX: 0, progress: 0, lastCrinkle: 0, moved: false };
  function resetTearVisual() {
    tearDrag = { active: false, startX: 0, progress: 0, lastCrinkle: 0, moved: false };
    var po = $('packOpen'), f = $('tearFill'), k = $('tearKnob');
    if (po) { po.classList.remove('is-dragging'); po.style.setProperty('--px', '0deg'); po.style.setProperty('--py', '0deg'); }
    if (f) f.style.width = '0%';
    if (k) { k.style.left = ''; k.style.animation = ''; }
  }
  function setTearProgress(p) {
    p = Math.max(0, Math.min(1, p));
    tearDrag.progress = p;
    var f = $('tearFill'), k = $('tearKnob');
    if (f) f.style.width = Math.round(p * 100) + '%';
    if (k) { k.style.animation = 'none'; k.style.left = Math.round(p * 100) + '%'; }
    var now = Date.now();
    if (SND && p > 0.08 && now - tearDrag.lastCrinkle > 65) {
      tearDrag.lastCrinkle = now;
      SND.crinkle(p);
    }
    if (p > 0.12 && !reduce) {
      var po = $('packOpen'), r = po.getBoundingClientRect();
      if (Math.random() < 0.45) {
        burst(r.left + r.width * (0.1 + p * 0.8), r.top + r.height * 0.14, 1, ['#FFFDF0', '#FFE08A', '#9AD07F'], { star: true, dist: 38 });
      }
    }
  }
  function tear() {
    if (!pack || pack.torn) return;
    pack.torn = true;
    var po = $('packOpen');
    po.classList.remove('is-dragging');
    var f = $('tearFill'), k = $('tearKnob');
    if (f) f.style.width = '100%';
    if (k) k.style.left = '100%';
    if (SND) SND.tear();
    var wait = reduce ? 0 : 480;
    if (!reduce) po.classList.add('is-shake');
    setTimeout(function () {
      po.classList.remove('is-shake'); po.classList.add('is-torn');
      $('rays').classList.add('is-on');
      var c = centerOf(po); burst(c.x, c.y - 68, 28, ['#FFF6DC', '#9AD07F', '#FFE08A', '#FFFFFF'], { star: true, dist: 165 });
      flash('radial-gradient(circle at 50% 42%, rgba(255,248,210,.55), transparent 62%)');
      setTimeout(function () { po.classList.add('is-gone'); deal(); }, reduce ? 0 : 380);
    }, wait);
  }
  function deal() {
    var fan = $('fan');
    fan.innerHTML = '';
    $('packTip').hidden = true;
    pack.cards.forEach(function (it, i) {
      var c = C.BY_ID[it.id], tier = C.R_INDEX[c.r];
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'slot' + (tier >= 3 ? ' is-suspense' : '');
      b.setAttribute('aria-label', t('a11y.cardBack', { n: i + 1 }));
      b.innerHTML = '<div class="flip"><div class="face face--back"><div class="mc-back' + (tier >= 2 ? ' glow-' + c.r : '') + '"><i></i></div></div>' +
        '<div class="face face--front">' + cardHTML(it.id) + '</div></div>' +
        (it.isNew ? '<span class="is-new-badge">NEW</span>' : '<span class="dup-badge">' + t('dupBadge', { p: C.sellPrice(it.id) }) + '</span>');
      b.addEventListener('click', function () { flip(i); });
      b.addEventListener('pointermove', function (ev) {
        if (!b.classList.contains('is-flipped')) return;
        var mc = b.querySelector('.mc');
        var fl = b.querySelector('.flip');
        if (!mc || !fl) return;
        var r = mc.getBoundingClientRect();
        var x = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
        var y = Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height));
        mc.style.setProperty('--mx', Math.round(x * 100) + '%');
        mc.style.setProperty('--my', Math.round(y * 100) + '%');
        if (!reduce) {
          fl.style.setProperty('--ry', ((x - 0.5) * 18).toFixed(1) + 'deg');
          fl.style.setProperty('--rx', ((0.5 - y) * 14).toFixed(1) + 'deg');
        }
      });
      b.addEventListener('pointerleave', function () {
        var fl = b.querySelector('.flip');
        if (fl) { fl.style.setProperty('--ry', '0deg'); fl.style.setProperty('--rx', '0deg'); }
      });
      fan.appendChild(b);
      setTimeout(function () {
        b.classList.add('is-out');
        b.style.transform = slotPos(i);
        if (SND && SND.deal) SND.deal(i);
      }, reduce ? 0 : 95 * i + 30);
    });
    $('packSum').textContent = t('tapCards');
    $('flipAllBtn').hidden = false;
  }
  function flip(i) {
    if (!pack) return;
    var slot = $('fan').children[i];
    if (!slot || slot.classList.contains('is-flipped')) return;
    var it = pack.cards[i], c = C.BY_ID[it.id], tier = C.R_INDEX[c.r];
    slot.classList.add('is-flipped');
    slot.setAttribute('aria-label', t('a11y.card', { name: nameOf(c), rar: rarCard(c) }) + (it.isNew ? ' · NEW' : ''));
    pack.flipped += 1;
    if (SND) SND.flip(tier);
    var fx = TIER_FX[tier];
    setTimeout(function () {
      var p = centerOf(slot);
      if (fx.flash) flash(fx.flash);
      if (fx.shake) shake($('packScreen'));
      burst(p.x, p.y, fx.n, fx.c, { star: fx.star, dist: 90 + tier * 30 });
      if (tier >= 4 && !reduce) showCutin(c.id, tier);
    }, reduce ? 0 : 260);
    $('liveText').textContent = nameOf(c) + ' · ' + rarOf(c.r) + (it.isNew ? ' · NEW' : '');
    if (pack.flipped === pack.cards.length) packFinished();
  }
  function showCutin(id, tier) {
    var cu = $('cutin');
    if (!cu) return;
    cu.className = 'cutin' + (tier >= 5 ? ' is-rainbow' : '');
    $('cutinBadge').textContent = tier >= 5 ? '✦ RAINBOW ✦' : '★ LEGEND ★';
    $('cutinCard').innerHTML = cardHTML(id);
    $('cutinTip').textContent = lang() === 'en' ? 'Tap anywhere to continue' : '탭해서 계속하기';
    cu.hidden = false;
  }
  function closeCutin() {
    var cu = $('cutin');
    if (cu) cu.hidden = true;
  }
  function flipAll() {
    if (!pack) return;
    if (!pack.torn) { tear(); return; }
    for (var i = 0; i < pack.cards.length; i++) (function (k) { setTimeout(function () { flip(k); }, reduce ? 0 : k * 160); })(i);
  }
  function packFinished() {
    var nNew = pack.cards.filter(function (x) { return x.isNew; }).length;
    var nDup = pack.cards.length - nNew;
    var parts = [];
    if (nNew) parts.push(t('sumNew', { n: nNew }));
    if (nDup) parts.push(t('sumDup', { n: nDup }));
    $('packSum').textContent = (pack.guaranteed ? t('sumGuarantee') + ' ' : '') + parts.join(' · ');
    $('flipAllBtn').hidden = true;
    $('packDoneBtn').hidden = false;
    var again = $('packAgainBtn');
    again.hidden = false;
    again.setAttribute('data-price', C.priceOf(pack.kind));
    again.querySelector('span').textContent = t(pack.kind === 'premium' ? 'againPremium' : 'again');
    again.disabled = st.coins < C.priceOf(pack.kind);
    if (pack.completed) { var ds = pack.set, db = pack.bonus; setTimeout(function () { showDone(ds, db); }, reduce ? 0 : 900); }
  }
  function packDone() {
    pack = null;
    $('rays').classList.remove('is-on');
    show('album');
  }

  var doneSet = 1;
  function showDone(set, bonus) {
    doneSet = set || 1;
    $('doneTitle').textContent = doneSet === 3 ? (lang() === 'en' ? 'Sky Friends Complete!' : '하늘 친구들 완성!') : t(doneSet === 2 ? 'doneTitle2' : 'doneTitle');
    var kc = C.keepsakeOf(doneSet);
    $('doneBody').textContent = doneSet === 3
      ? (lang() === 'en' ? 'Earned ' + fmt(bonus || 800) + ' bonus coins!' : '완성 보상 ' + fmt(bonus || 800) + '코인을 받았어요!')
      : t(doneSet === 2 ? 'doneBody2' : 'doneBody', { n: fmt(bonus || C.SETS[doneSet - 1].bonus) });
    $('doneKeep').textContent = t('doneKeep', { name: nameOf(kc) });
    $('doneCard').innerHTML = cardHTML(kc.id);
    $('doneSheet').hidden = false;
    if (SND) SND.fanfare();
    var w = window.innerWidth || 390;
    burst(w / 2, 220, 60, TIER_FX[5].c, { star: true, dist: 200 });
    var dk = doneSet === 3 ? 'doneAt3' : (doneSet === 2 ? 'doneAt2' : 'doneAt');
    if (!st[dk]) { st[dk] = new Date().toISOString().slice(0, 10); save(); }
    $('doneOk').focus();
  }

  /* ---------- album ---------- */
  var filter = 'all', sortBy = 'no';
  function renderAlbum() {
    if (!C.unlocked(st, view)) view = 1;
    var n = C.ownedCount(st, view), total = C.cardsOf(view).length, done = C.isDone(st, view);
    $('albumCount').textContent = n + '/' + total;
    $('albumBar').style.width = (n / total * 100) + '%';
    $('albumLeft').textContent = n === total ? t('leftDone') : t('left', { n: total - n });
    var stamp = $('doneStamp');
    stamp.hidden = !done;
    if (done) stamp.textContent = t('stamp', { date: C.doneAt(st, view) || '' });
    var kc = C.keepsakeOf(view), ks = $('keepSlot');
    ks.innerHTML = st.owned[kc.id]
      ? '<button class="cell keep-cell" type="button" data-id="' + kc.id + '" aria-label="' + t('a11y.card', { name: nameOf(kc), rar: rarCard(kc) }) + '">' + cardHTML(kc.id) +
        (!st.seen[kc.id] ? '<span class="new-dot">NEW</span>' : '') + '</button><p class="keep-txt">' + t('keepOwned') + '</p>'
      : '<div class="keep-cell keep-cell--lock" role="img" aria-label="' + t('keepLocked') + '"><div class="miss">' + C.art(kc.id, true) + '<b>★</b></div></div><p class="keep-txt">' + t('keepLocked') + '</p>';
    var t1 = $('tab1'), t2 = $('tab2'), t3 = $('tab3'), open2 = C.unlocked(st, 2), open3 = C.unlocked(st, 3);
    t1.classList.toggle('is-on', view === 1); t1.setAttribute('aria-selected', view === 1 ? 'true' : 'false');
    t2.classList.toggle('tab--lock', !open2);
    t2.classList.toggle('is-on', view === 2); t2.setAttribute('aria-selected', view === 2 ? 'true' : 'false');
    t2.setAttribute('aria-disabled', open2 ? 'false' : 'true');
    t2.querySelector('svg').style.display = open2 ? 'none' : '';
    t2.querySelector('span').textContent = open2 ? (lang() === 'en' ? '2 Sea' : '2 바다') : (lang() === 'en' ? '2 Sea 🔒' : '2 바다');
    if (t3) {
      t3.classList.toggle('tab--lock', !open3);
      t3.classList.toggle('is-on', view === 3); t3.setAttribute('aria-selected', view === 3 ? 'true' : 'false');
      t3.setAttribute('aria-disabled', open3 ? 'false' : 'true');
      t3.querySelector('svg').style.display = open3 ? 'none' : '';
      t3.querySelector('span').textContent = open3 ? (lang() === 'en' ? '3 Sky' : '3 하늘') : (lang() === 'en' ? '3 Sky' : '3 하늘');
    }

    var prev = C.bulkPreview(st, view), sa = $('sellAllBtn');
    sa.disabled = prev.cards === 0;
    sa.textContent = prev.cards ? t('sellAll', { n: prev.cards, c: fmt(prev.coins) }) : t('sellAllNone');

    var list = C.cardsOf(view).slice();
    if (sortBy === 'rar') list.sort(function (a, b) { return C.R_INDEX[b.r] - C.R_INDEX[a.r] || a.no - b.no; });
    list = list.filter(function (c) {
      var k = st.owned[c.id] || 0;
      return filter === 'all' || (filter === 'dup' && k > 1) || (filter === 'miss' && k === 0);
    });
    var html = '';
    list.forEach(function (c) {
      var k = st.owned[c.id] || 0;
      if (k) {
        html += '<button class="cell" type="button" data-id="' + c.id + '" aria-label="' + t('a11y.card', { name: nameOf(c), rar: rarOf(c.r) }) + '">' + cardHTML(c.id) +
          (k > 1 ? '<span class="cnt">×' + k + '</span>' : '') + (!st.seen[c.id] ? '<span class="new-dot">NEW</span>' : '') + '</button>';
      } else {
        html += '<div class="cell" role="img" aria-label="' + t('a11y.missing', { no: pad(c.n) }) + '"><div class="miss">' + C.art(c.id, true) +
          '<b>' + pad(c.n) + '</b><span class="miss-r">' + rarOf(c.r) + '</span></div></div>';
      }
    });
    if (!list.length) html = '<p class="grid-empty">' + (filter === 'dup' ? t('emptyDup') : t('emptyMiss')) + '</p>';
    $('grid').innerHTML = html;
    var segs = document.querySelectorAll('.seg-btn[data-filter]');
    for (var i = 0; i < segs.length; i++) segs[i].classList.toggle('is-on', segs[i].getAttribute('data-filter') === filter);
    $('sortBtn').textContent = sortBy === 'no' ? t('sortNo') : t('sortRar');
  }

  function sellAll() {
    var prev = C.bulkPreview(st, view);
    if (!prev.cards) return;
    var from = $('sellAllBtn');
    C.sellAllDupes(st, view); save();
    if (SND) SND.coin();
    var p = centerOf(from); pop(p.x, p.y, '+' + fmt(prev.coins));
    coinsFly(from, Math.min(12, 4 + prev.cards));
    renderWallets(); renderAlbum();
  }

  /* ---------- detail (with real 3D front ↔ back flip!) ---------- */
  var detailId = null, lastFocus = null, detailFlipped = false;
  function updateTurnBtn() {
    var tb = $('detailTurnBtn');
    if (!tb) return;
    tb.textContent = lang() === 'en'
      ? (detailFlipped ? '↻ Show Front' : '↻ Show Back')
      : (detailFlipped ? '↻ 앞면 보기' : '↻ 뒷면 보기');
  }
  function openDetail(id) {
    var c = C.BY_ID[id];
    if (!c || !st.owned[id]) return;
    detailId = id; lastFocus = document.activeElement; detailFlipped = false;
    if (!st.seen[id]) { st.seen[id] = 1; save(); }
    $('detailCard').innerHTML =
      '<div class="detail-flip is-anim" id="detailFlip">' +
        '<div class="detail-face detail-face--front">' + cardHTML(id) + '</div>' +
        '<div class="detail-face detail-face--back"><div class="mc-back' + (C.R_INDEX[c.r] >= 2 ? ' glow-' + c.r : '') + '"><i></i></div></div>' +
      '</div>';
    var nameEl = $('detailCard').querySelector('.mc-name');
    if (nameEl) nameEl.id = 'detailName';
    updateTurnBtn();
    renderDetail();
    $('detail').hidden = false;
    $('detailClose').focus();
  }
  function flipDetail() {
    var df = $('detailFlip');
    if (!df) return;
    detailFlipped = !detailFlipped;
    df.classList.add('is-anim');
    df.style.setProperty('--flip', detailFlipped ? '180deg' : '0deg');
    updateTurnBtn();
    if (SND && SND.cardTurn) SND.cardTurn();
  }
  function renderDetail() {
    var k = st.owned[detailId] || 0, d = Math.max(0, k - 1), keep = !!C.BY_ID[detailId].keep;
    $('detailOwn').textContent = keep ? t('keepOwned') : (d ? t('ownDup', { n: k, d: d }) : t('own', { n: k }));
    var b = $('sellBtn');
    b.disabled = keep || d === 0;
    b.textContent = keep ? t('keepNoSell') : (d ? t('sellOne', { p: fmt(C.sellPrice(detailId)) }) : t('sellNo'));
  }
  function closeDetail() {
    $('detail').hidden = true; detailId = null; detailFlipped = false;
    renderAlbum();
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {}
  }
  function trySell() {
    if (!detailId || C.BY_ID[detailId].keep || C.dupes(st, detailId) < 1) return;
    var c = C.BY_ID[detailId];
    if (C.R_INDEX[c.r] >= C.R_INDEX.legend) {
      $('confirmText').textContent = t('confirm', { rar: rarOf(c.r), name: nameOf(c), p: fmt(C.sellPrice(detailId)) });
      $('confirmSheet').hidden = false;
      $('confirmNo').focus();
      return;
    }
    doSell();
  }
  function doSell() {
    var got = C.sellOne(st, detailId);
    if (!got) return;
    save();
    if (SND) SND.coin();
    var from = $('sellBtn'), p = centerOf(from);
    pop(p.x, p.y, t('sold', { p: fmt(got) }));
    coinsFly(from, 6);
    renderWallets(); renderDetail();
  }
  function holo(ev) {
    var df = $('detailFlip');
    var mc = $('detailCard').querySelector('.mc');
    if (!df || !mc) return;
    var r = df.getBoundingClientRect();
    var x = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
    var y = Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height));
    mc.style.setProperty('--mx', Math.round(x * 100) + '%');
    mc.style.setProperty('--my', Math.round(y * 100) + '%');
    if (!reduce) {
      df.classList.remove('is-anim');
      df.style.setProperty('--ry', ((x - 0.5) * 22).toFixed(1) + 'deg');
      df.style.setProperty('--rx', ((0.5 - y) * 16).toFixed(1) + 'deg');
    }
    mc.classList.add('is-touch');
  }
  function holoEnd() {
    var df = $('detailFlip');
    var mc = $('detailCard').querySelector('.mc');
    if (!df || !mc) return;
    mc.classList.remove('is-touch');
    df.classList.add('is-anim');
    df.style.setProperty('--ry', '0deg'); df.style.setProperty('--rx', '0deg');
  }

  /* ---------- mini game: 도토리 타이밍 ---------- */
  var mini = null, raf = 0;
  var ZONES = [0.2, 0.18, 0.16, 0.14, 0.13];
  function startMini() {
    AdGate.enter(function () {
      mini = { round: 0, hits: 0, x: 0, dir: 1, speed: 0.5, zone: 0.4, w: ZONES[0], wait: false, last: 0, done: false };
      newRound();
      var dots = $('miniDots').children;
      for (var i = 0; i < dots.length; i++) dots[i].className = '';
      $('miniJudge').textContent = '\u00a0'; $('miniJudge').className = 'mini-judge';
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
    z.style.left = (mini.zone * 100) + '%'; z.style.width = (mini.w * 100) + '%';
    z.className = 'zone';
  }
  function placeNut() { $('nut').style.transform = 'translateX(' + Math.round(mini.x * $('track').clientWidth) + 'px)'; }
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
      mini.hits += 1; dot.className = 'is-hit'; j.textContent = t('hit'); j.className = 'mini-judge is-hit';
      $('zone').className = 'zone is-hit';
      if (SND) SND.hit();
      var p = centerOf($('nut')); burst(p.x, p.y, 10, ['#9AD07F', '#FFE08A', '#FFFFFF'], { star: true, dist: 70 });
    } else {
      dot.className = 'is-miss'; j.textContent = t('miss'); j.className = 'mini-judge is-miss';
      if (SND) SND.miss();
    }
    mini.round += 1;
    setTimeout(function () {
      if (!mini) return;
      if (mini.round >= 5) { finishMini(mini.hits); return; }
      newRound(); mini.wait = false;
      j.textContent = '\u00a0'; j.className = 'mini-judge';
    }, reduce ? 150 : 650);
  }
  function finishMini(hits) {
    if (mini) { mini.done = true; }
    cancelAnimationFrame(raf);
    var r = C.miniReward(hits);
    st.coins += r.coins; st.plays += 1; save();
    $('resultGrade').textContent = t('grade.' + r.grade);
    $('resultHits').textContent = t('hits', { n: hits });
    $('resultCoins').textContent = '+' + r.coins;
    $('resultNext').textContent = st.coins >= C.PACK_PRICE ? t('nextPackReady') : t('nextPack', { n: fmt(C.PACK_PRICE - st.coins) });
    mini = null;
    show('result');
    if (SND) SND.coin();
    var p = centerOf($('resultCoins'));
    burst(p.x, p.y, 16, ['#F2C14E', '#FFF3BF', '#C48A1C'], { dist: 110 });
    $('againBtn').focus();
  }
  function collect() {
    var from = $('resultCoins');
    show('home');
    coinsFly(from, 8);
  }

  /* ---------- odds table ---------- */
  function renderOdds() {
    var sw = { common: '#B9C7A5', shiny: '#8FD3F0', rare: '#4F86E8', hero: '#9B6CE0', legend: '#E2B34A', rainbow: 'linear-gradient(90deg,#FF8FA3,#FFD27A,#9BE3A8,#8FC8FF,#C3A3FF)' };
    var rows = '<thead><tr><th>' + t('oddsRar') + '</th><th>' + t('oddsRate') + '</th><th>' + t('oddsPrem') + '</th><th>' + t('oddsSell') + '</th></tr></thead><tbody>';
    C.RARITIES.forEach(function (r) {
      var n = C.cardsOf(C.activeSet(st)).filter(function (c) { return c.r === r.id; }).length;
      rows += '<tr><td><i class="sw" style="background:' + sw[r.id] + '"></i>' + (lang() === 'en' ? r.en : r.ko) + ' · ' + t('oddsCards', { n: n }) + '</td><td>' + r.rate + '%</td><td>' + r.prem + '%</td><td>' + fmt(r.sell) + '</td></tr>';
    });
    $('oddsTable').innerHTML = rows + '</tbody>';
  }

  /* ---------- wire ---------- */
  function setMuteUi() {
    var b = $('soundBtn');
    b.classList.toggle('is-muted', muted);
    b.setAttribute('aria-pressed', muted ? 'false' : 'true');
    b.setAttribute('aria-label', muted ? t('a11y.soundOn') : t('a11y.soundOff'));
    if (SND) SND.setMuted(muted);
  }
  function refreshTexts() {
    renderOdds(); renderWallets();
    if (screen === 'home') renderHome();
    if (screen === 'album') renderAlbum();
    if (detailId) { var id = detailId; openDetail(id); }
    setMuteUi();
  }

  function wire() {
    $('startBtn').addEventListener('click', function () {
      if (SND) SND.unlock();
      if (this.getAttribute('data-mode') === 'mini') startMini(); else buy();
    });
    $('premiumBtn').addEventListener('click', function () { if (SND) SND.unlock(); buy('premium'); });
    $('packHero').addEventListener('click', function () { if (st.coins >= C.PACK_PRICE) buy(); else startMini(); });
    /* Interactive 3D tilt on the home hero pack */
    $('packHero').addEventListener('pointermove', function (ev) {
      if (reduce) return;
      var r = this.getBoundingClientRect();
      var x = (ev.clientX - r.left) / r.width - 0.5;
      var y = (ev.clientY - r.top) / r.height - 0.5;
      this.style.setProperty('--py', (x * 20).toFixed(1) + 'deg');
      this.style.setProperty('--px', (-y * 14).toFixed(1) + 'deg');
    });
    $('packHero').addEventListener('pointerleave', function () {
      this.style.setProperty('--py', '0deg');
      this.style.setProperty('--px', '0deg');
    });
    /* Swipe-to-tear foil pack gesture (1-tap still works cleanly!) */
    var po = $('packOpen');
    po.addEventListener('pointerdown', function (ev) {
      if (!pack || pack.torn) return;
      if (SND) SND.unlock();
      tearDrag.active = true; tearDrag.startX = ev.clientX; tearDrag.moved = false;
      po.classList.add('is-dragging');
      try { po.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    po.addEventListener('pointermove', function (ev) {
      if (!pack || pack.torn) return;
      var r = po.getBoundingClientRect();
      if (!tearDrag.active) {
        if (!reduce) {
          po.style.setProperty('--py', (((ev.clientX - r.left) / r.width - 0.5) * 18).toFixed(1) + 'deg');
          po.style.setProperty('--px', ((0.5 - (ev.clientY - r.top) / r.height) * 12).toFixed(1) + 'deg');
        }
        return;
      }
      var dx = ev.clientX - tearDrag.startX;
      if (Math.abs(dx) > 8) tearDrag.moved = true;
      var p = dx / Math.max(100, r.width * 0.72);
      setTearProgress(p);
      if (p >= 0.62) { tearDrag.active = false; tear(); }
    });
    function endTearDrag() {
      if (!tearDrag.active) return;
      tearDrag.active = false;
      po.classList.remove('is-dragging');
      if (!pack || pack.torn) return;
      if (tearDrag.progress >= 0.38) { tear(); }
      else { resetTearVisual(); }
    }
    po.addEventListener('pointerup', endTearDrag);
    po.addEventListener('pointercancel', endTearDrag);
    po.addEventListener('click', function () {
      if (!pack || pack.torn) return;
      if (!tearDrag.moved) tear();
    });
    $('albumBtn').addEventListener('click', function () { view = C.activeSet(st); show('album'); });
    function pickSet(n) {
      if (!C.unlocked(st, n)) return;
      view = n; C.setActive(st, n); save();
      filter = 'all'; renderAlbum();
    }
    $('tab1').addEventListener('click', function () { pickSet(1); });
    $('tab2').addEventListener('click', function () { pickSet(2); });
    if ($('tab3')) $('tab3').addEventListener('click', function () { pickSet(3); });
    $('miniBtn').addEventListener('click', startMini);
    $('soundBtn').addEventListener('click', function () { muted = !muted; setMuteUi(); save(); });
    $('flipAllBtn').addEventListener('click', flipAll);
    $('packDoneBtn').addEventListener('click', packDone);
    $('packAgainBtn').addEventListener('click', function () { buy(lastKind); });
    $('albumBack').addEventListener('click', function () { show('home'); });
    $('miniBack').addEventListener('click', function () { mini = null; cancelAnimationFrame(raf); show('home'); });
    $('tapBtn').addEventListener('click', function () { miniTap(); });
    $('track').addEventListener('pointerdown', function () { miniTap(); });
    $('againBtn').addEventListener('click', collect);
    $('miniAgainBtn').addEventListener('click', startMini);
    $('sortBtn').addEventListener('click', function () { sortBy = sortBy === 'no' ? 'rar' : 'no'; renderAlbum(); });
    var segs = document.querySelectorAll('.seg-btn[data-filter]');
    for (var i = 0; i < segs.length; i++) segs[i].addEventListener('click', function () { filter = this.getAttribute('data-filter'); renderAlbum(); });
    $('sellAllBtn').addEventListener('click', sellAll);
    $('grid').addEventListener('click', function (e) {
      var cell = e.target.closest ? e.target.closest('button.cell') : null;
      if (cell) openDetail(cell.getAttribute('data-id'));
    });
    $('keepSlot').addEventListener('click', function (e) {
      var cell = e.target.closest ? e.target.closest('button.cell') : null;
      if (cell) openDetail(cell.getAttribute('data-id'));
    });
    $('detailClose').addEventListener('click', closeDetail);
    $('detailTurnBtn').addEventListener('click', flipDetail);
    $('detail').addEventListener('click', function (e) { if (e.target === this) closeDetail(); });
    $('sellBtn').addEventListener('click', trySell);
    $('confirmYes').addEventListener('click', function () { $('confirmSheet').hidden = true; doSell(); $('sellBtn').focus(); });
    $('confirmNo').addEventListener('click', function () { $('confirmSheet').hidden = true; $('sellBtn').focus(); });
    $('doneOk').addEventListener('click', function () { $('doneSheet').hidden = true; view = doneSet; if (screen === 'pack') packDone(); else show('album'); });
    $('cutin').addEventListener('click', closeCutin);
    var dc = $('detailCard');
    dc.addEventListener('pointermove', holo);
    dc.addEventListener('pointerdown', holo);
    dc.addEventListener('pointerleave', holoEnd);
    dc.addEventListener('pointerup', holoEnd);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('confirmSheet').hidden) { $('confirmSheet').hidden = true; return; }
        if (!$('detail').hidden) { closeDetail(); return; }
      }
      if (screen === 'mini' && (e.key === ' ' || e.code === 'Space') && document.activeElement !== $('tapBtn')) { e.preventDefault(); miniTap(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && mini && screen === 'mini') { mini.last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    });
    window.addEventListener('resize', function () {
      if (screen === 'pack' && pack) {
        var s = $('fan').children;
        for (var i = 0; i < s.length; i++) if (s[i].classList.contains('is-out')) s[i].style.transform = slotPos(i);
      }
    });
    if (I18N && I18N.onChange) I18N.onChange(refreshTexts);
  }

  load();
  wire();
  setMuteUi();
  renderOdds();
  show('home');

  /* QA hook (tools/qa.py) — drives the same functions the buttons call. */
  window.__cards = {
    version: VERSION,
    setSeed: function (n) { rnd = C.mulberry32(n >>> 0); },
    reset: function () { st = C.newState(); save(); pack = null; mini = null; show('home'); },
    grant: function (n) { st.coins += n; save(); renderWallets(); if (screen === 'home') renderHome(); },
    buy: buy, buyPremium: function () { return buy('premium'); }, tear: tear, flip: flip, flipAll: flipAll, done: packDone,
    home: function () { show('home'); }, album: function (n) { if (n && C.unlocked(st, n)) view = n; show('album'); },
    pickSet: function (n) { $(n === 2 ? 'tab2' : 'tab1').click(); },
    /* own every card of a set but one (QA: reach the completion flow quickly) */
    fillSet: function (n, leave) {
      C.cardsOf(n).forEach(function (c, i) { if (i !== leave) st.owned[c.id] = Math.max(1, st.owned[c.id] || 0); });
      save(); if (screen === 'home') renderHome();
    },
    /* next pack of the active set gets the 10th-pack guarantee */
    guaranteeNext: function () { st[C.activeSet(st) === 2 ? 'sinceNew2' : 'sinceNew'] = C.GUARANTEE_EVERY - 1; save(); },
    filter: function (f) { filter = f; renderAlbum(); },
    detail: openDetail, close: closeDetail, sell: trySell, confirm: function () { $('confirmYes').click(); },
    sellAll: sellAll, mini: startMini, tap: miniTap, finishMini: finishMini,
    state: function () {
      return {
        screen: screen, coins: st.coins, owned: C.ownedCount(st), packs: st.packs, sinceNew: st.sinceNew, plays: st.plays,
        done: st.done, set: C.activeSet(st), view: view, done2: st.done2, owned2: C.ownedCount(st, 2),
        wallet: $('walletHome').getAttribute('aria-label'), tab2Open: C.unlocked(st, 2), fan: $('fan').children.length, flipped: pack ? pack.flipped : null,
        pack: pack ? pack.cards.map(function (x) { return x.id; }) : null, kind: pack ? pack.kind : null,
        keep1: !!st.owned.k1, keep2: !!st.owned.k2, keepCell: !!$('keepSlot').querySelector('button.cell'),
        premiumOff: $('premiumBtn').disabled, doneCard: !!$('doneCard').querySelector('.mc.is-keep'),
        cells: $('grid').querySelectorAll('button.cell').length, missing: $('grid').querySelectorAll('.miss').length,
        detail: detailId, confirm: !$('confirmSheet').hidden, doneSheet: !$('doneSheet').hidden,
        round: mini ? mini.round : null, fx: $('fx').childElementCount
      };
    }
  };
})();
