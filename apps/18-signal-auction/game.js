/* MonoMint · NO.18 시그널 경매전 — screens (v1.1.1)
   Rules live in engine.js (MMSignal). This file only draws the five screens
   (start · bid · pass · reveal · result), keeps the record in localStorage
   (monomint.signal.v1) and answers keys: ←/→ ±1, ↑/↓ ±5, 1–4 mark a card,
   Enter confirm, Esc pause, M mute. v1.1.0 adds only the opening/audio
   hooks (BGM start/stop, signal/best/lose/round-end effects) — no rule,
   score, seed or save-key change. v1.1.1 fixes the Korean particles in the
   result 「결정적 순간」 line (이(가)/을(를) → 받침에 맞는 이/가·을/를) only. */
(function () {
  'use strict';

  var E = window.MMSignal;
  var A = window.SignalAudio || { unlock: function () {}, setMuted: function () {}, isMuted: function () { return false; } };
  var I = window.MonoMintI18n;
  var STORE = 'monomint.signal.v1';
  var doc = document;
  var $ = function (id) { return doc.getElementById(id); };

  function t(key, vars) {
    if (I && I.t) return I.t(key, vars);
    var s = (window.MM_I18N && window.MM_I18N.ko[key]) || key;
    return s.replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] !== undefined ? vars[k] : ''; });
  }
  function sfx(name, arg) { try { if (A[name]) A[name](arg); } catch (e) { /* no audio: silent */ } }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- record ---- */
  function load() {
    try {
      var r = JSON.parse(localStorage.getItem(STORE) || '{}');
      return r && typeof r === 'object' ? r : {};
    } catch (e) { return {}; }
  }
  var rec = load();
  rec.best = Math.max(0, Number(rec.best) || 0);
  rec.plays = Math.max(0, Number(rec.plays) || 0);
  rec.daily = rec.daily && typeof rec.daily === 'object' ? rec.daily : {};
  rec.streak = rec.streak && typeof rec.streak === 'object' ? rec.streak : { last: 0, n: 0 };
  function save() { try { localStorage.setItem(STORE, JSON.stringify(rec)); } catch (e) { /* private mode */ } }
  A.setMuted(!!rec.muted);

  /* ---- state ---- */
  var mode = 'bots';
  var g = null;
  var turn = 0;               /* which human is bidding */
  var bids = [];
  var wishes = {};
  var bid = 0;
  var mark = null;
  var revealing = null;
  var lastEntry = null;

  var BOT_SVG = {
    fire: '<svg viewBox="0 0 30 30" aria-hidden="true"><path d="M5 22 L15 6 L25 22 Z" fill="#FF7A6B"/></svg>',
    rock: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect x="6" y="6" width="18" height="18" rx="4" fill="#3FD9B5"/></svg>',
    fox: '<svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="9" fill="#B79CFF"/></svg>',
    human: '<svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="11" r="5" fill="#FFC24B"/><path d="M6 25 Q15 14 24 25 Z" fill="#FFC24B"/></svg>'
  };
  var SEAT_COLOR = { fire: 'coral', rock: 'mint', fox: 'lav', human: 'amber' };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function seatName(s) {
    if (s.kind === 'human') return g && g.humans === 2 ? t(s.idx === 0 ? 'p1' : 'p2') : t('me');
    return t('bot.' + s.kind);
  }
  function seatFull(s) {
    return s.kind === 'human' ? seatName(s) : t('bot.' + s.kind) + ' · ' + t('botType.' + s.kind);
  }
  function cardName(c) { return t('color.' + c.color) + ' ' + c.n; }

  /* 한국어 조사 — 앞말의 받침에 따라 이/가, 을/를을 고른다.
     숫자는 읽는 소리 기준(0 영·1 일·3 삼·6 육·7 칠·8 팔은 받침 있음,
     2 이·4 사·5 오·9 구는 없음). 영문 이름은 받침이 없다고 본다. */
  function josa(word, pair) {
    var s = String(word || '').replace(/\s+$/, '');
    if (!s) return pair === '이' ? '가' : '를';
    var ch = s.charAt(s.length - 1);
    var code = ch.charCodeAt(0);
    var hasFinal;
    if (code >= 0xAC00 && code <= 0xD7A3) hasFinal = (code - 0xAC00) % 28 !== 0;
    else if (ch >= '0' && ch <= '9') hasFinal = '013678'.indexOf(ch) >= 0;
    else hasFinal = false;
    if (pair === '이') return hasFinal ? '이' : '가';
    return hasFinal ? '을' : '를';
  }

  function show(id) {
    ['startScreen', 'bidScreen', 'passScreen', 'revealScreen', 'resultPanel'].forEach(function (s) {
      $(s).hidden = s !== id;
    });
    doc.body.setAttribute('data-screen', id);
    window.scrollTo(0, 0);
  }

  /* ---- start ---- */
  function todayKey() { return E.daySeed(); }
  function renderStart() {
    var duo = mode === 'duo';
    $('rivalsHead').textContent = t(duo ? 'rivalsDuo' : 'rivals');
    var kinds = duo ? E.BOTS_2P : E.BOT_ORDER;
    $('botsList').innerHTML = kinds.map(function (k) {
      return '<div class="bot"><span class="av av--' + SEAT_COLOR[k] + '">' + BOT_SVG[k] + '</span>' +
        esc(t('bot.' + k)) + ' · ' + esc(t('botType.' + k)) + '</div>';
    }).join('');
    doc.querySelectorAll('.mode').forEach(function (b) {
      var on = b.getAttribute('data-mode') === mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    var line;
    if (mode === 'daily') {
      var d = rec.daily[todayKey()];
      line = d ? t('bestDaily', { n: d, d: rec.streak.n || 1 }) : t('bestDailyNone', { seed: E.seedLabel(todayKey()) });
    } else {
      line = rec.best ? t('best', { n: rec.best }) : t('bestNone');
    }
    $('bestLine').textContent = line;
  }

  function newSeed() {
    var a = new Uint32Array(1);
    try { (window.crypto || window.msCrypto).getRandomValues(a); } catch (e) { a[0] = (Date.now() ^ (Math.random() * 4294967295)) >>> 0; }
    return a[0] || 1;
  }

  function startGame() {
    A.unlock();
    if (A.bgmStart) A.bgmStart();
    g = E.newGame({ seed: mode === 'daily' ? todayKey() : newSeed(), humans: mode === 'duo' ? 2 : 1 });
    beginRound();
  }

  /* ---- bid ---- */
  function humanSeat() { return g.seats[turn]; }

  function beginRound() {
    turn = 0;
    bids = g.seats.map(function () { return null; });
    wishes = {};
    sfx('signal');
    beginTurn();
  }

  function beginTurn() {
    bid = 0;
    mark = null;
    renderBid();
    show('bidScreen');
  }

  function renderBid() {
    var me = humanSeat();
    $('roundLabel').textContent = t('roundOf', { r: g.round + 1, t: E.ROUNDS });
    $('myCoins').textContent = me.coins;
    $('walletPill').setAttribute('aria-label', t('leftCoins', { n: me.coins }));
    var tl = $('turnLabel');
    tl.hidden = g.humans !== 2;
    if (g.humans === 2) tl.textContent = t('turn', { who: seatName(me) });
    $('rivals').innerHTML = g.seats.filter(function (s) { return s !== me; }).map(function (s) {
      return '<div class="rv rv--' + SEAT_COLOR[s.kind] + '"><b>' + esc(seatName(s)) + '</b><small><i class="coin" aria-hidden="true"></i>' +
        esc(t('rivalLine', { c: s.coins, n: s.hand.length })) + '</small></div>';
    }).join('');
    var cards = E.roundCards(g);
    $('cards').innerHTML = cards.map(function (c, i) {
      var on = mark === c.id;
      var label = t(on ? 'a11y.cardOn' : 'a11y.card', { color: t('color.' + c.color), n: c.n, bonus: c.bonus ? t('a11y.bonus') : '' });
      return '<button class="card card--' + c.color + (on ? ' is-sel' : '') + '" type="button" data-card="' + c.id + '" data-key="' + (i + 1) +
        '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '">' +
        (c.bonus ? '<span class="bonus">+5</span>' : '') +
        '<span class="n">' + c.n + '</span><span class="t">' + esc(t('color.' + c.color)) + '</span></button>';
    }).join('');
    renderMine();
    renderAmount();
  }

  function renderMine() {
    var me = humanSeat();
    var html = '<span class="mine-label">' + esc(t('mineLabel')) + '</span>';
    if (!me.hand.length) html = '';
    me.hand.forEach(function (c) {
      html += '<span class="mc mc--' + c.color + '">' + c.n + '</span>';
    });
    var card = mark && E.roundCards(g).filter(function (c) { return c.id === mark; })[0];
    if (card) {
      var before = E.score(me.hand, 0), after = E.score(me.hand.concat([card]), 0);
      var name = cardName(card), msg;
      if (after.color > before.color && after.colorCount >= 4) msg = t('previewSet4', { card: name });
      else if (after.color > before.color) msg = t('previewSet3', { card: name });
      else if (after.run > before.run) msg = t('previewRun', { card: name });
      else msg = t('previewGain', { card: name, v: after.total - before.total });
      html += '<span class="arrow" aria-hidden="true">→</span><b class="mine-gain c--' + card.color + '">' + esc(msg) + '</b>';
    } else if (!me.hand.length) {
      html = '<span>' + esc(t('mineNone')) + '</span>';
    }
    $('mine').innerHTML = html;
  }

  function renderAmount() {
    var me = humanSeat();
    bid = E.clampBid(bid, me.coins);
    $('bidAmt').textContent = bid;
    $('leftAmt').textContent = t('leftCoins', { n: me.coins - bid });
    $('bidBar').style.width = (me.coins ? Math.round(bid / me.coins * 100) : 0) + '%';
    $('minusBtn').disabled = bid <= 0;
    $('plusBtn').disabled = bid >= me.coins;
  }

  function setBid(v, s) {
    var before = bid;
    bid = v;
    renderAmount();
    if (bid !== before) sfx(s || (bid > before ? 'up' : 'down'));
  }

  function markCard(id) {
    mark = mark === id ? null : id;
    sfx('tap');
    renderBid();
  }

  function confirmBid() {
    sfx('lock');
    bids[turn] = bid;
    if (mark) wishes[turn] = mark;
    if (turn + 1 < g.humans) {
      turn += 1;
      $('passTitle').textContent = t('passTitle', { who: seatName(g.seats[turn]) });
      show('passScreen');
      return;
    }
    lastEntry = E.playRound(g, bids, wishes);
    reveal(lastEntry);
  }

  /* ---- reveal: one bid at a time, then the winners ---- */
  function reveal(e) {
    $('revealRound').textContent = t('revealOf', { r: e.round + 1, t: E.ROUNDS });
    $('nextBtn').textContent = t(g.done ? 'toResult' : 'next');
    var rows = e.ranked.map(function (seat) {
      var s = g.seats[seat];
      var w = e.wins.filter(function (x) { return x.seat === seat; })[0];
      var b = e.bids[seat];
      return '<div class="rrow rrow--' + SEAT_COLOR[s.kind] + (w ? ' is-win' : '') + '" data-seat="' + seat + '">' +
        '<span class="av av--' + SEAT_COLOR[s.kind] + '">' + BOT_SVG[s.kind === 'human' ? 'human' : s.kind] + '</span>' +
        '<b class="who">' + esc(seatName(s)) + '</b>' +
        '<span class="tile"><span class="face face--back" aria-hidden="true">?</span><span class="face face--front">' +
        esc(b > 0 ? t('bidOf', { c: b }) : t('skip')) + '</span></span>' +
        (w ? '<span class="got mc mc--' + w.card.color + '" aria-hidden="true">' + w.card.n + '</span>' : '<span class="got got--none"></span>') +
        '</div>';
    });
    /* flip in a shuffled-looking but fixed order: lowest bid first, highest last */
    $('revealList').innerHTML = rows.join('');
    $('wonList').innerHTML = '';
    show('revealScreen');
    var list = Array.prototype.slice.call($('revealList').children).reverse();
    var i = 0;
    function step() {
      if (i < list.length) {
        list[i].classList.add('is-open');
        sfx('flip', i);
        i += 1;
        revealing = setTimeout(step, 420);
        return;
      }
      finishReveal(e);
    }
    if (reduce) { list.forEach(function (r) { r.classList.add('is-open'); }); finishReveal(e); }
    else revealing = setTimeout(step, 260);
  }

  function finishReveal(e) {
    clearTimeout(revealing);
    revealing = null;
    Array.prototype.forEach.call($('revealList').children, function (r) { r.classList.add('is-open', 'is-done'); });
    var lines = e.wins.map(function (w) {
      var s = g.seats[w.seat];
      return '<p class="won-line c--' + w.card.color + '">' +
        esc(t(w.place === 1 ? 'won1' : 'won2', { who: seatName(s), card: cardName(w.card), pay: w.pay })) + '</p>';
    });
    if (!lines.length) lines.push('<p class="won-line">' + esc(t('noWin')) + '</p>');
    $('wonList').innerHTML = lines.join('');
    var humanWon = e.wins.some(function (w) { return g.seats[w.seat].kind === 'human'; });
    var combo = e.wins.some(function (w) {
      if (g.seats[w.seat].kind !== 'human') return false;
      var h = g.seats[w.seat].hand;
      var a = E.score(h, 0), b = E.score(h.slice(0, -1), 0);
      return a.color > b.color || a.run > b.run;
    });
    var humanBid = e.bids.some(function (b, i) { return g.seats[i].kind === 'human' && b > 0; });
    if (combo) sfx('combo'); else if (humanWon) sfx('win'); else if (humanBid) sfx('lose');
  }

  function next() {
    if (revealing) { finishReveal(lastEntry); return; }
    if (g.done) { sfx('tap'); renderResult(true); return; }
    sfx('roundEnd');
    beginRound();
  }

  /* ---- result ---- */
  var lastResult = null;
  var resultBest = false;
  var newBestNow = false;
  function renderResult(commit) {
    var st = E.standings(g);
    var focus;
    var title, sub;
    if (commit) newBestNow = false;
    if (g.humans === 2) {
      var hs = st.filter(function (x) { return x.kind === 'human'; });
      focus = hs[0];
      title = t('duoWin', { who: seatName(g.seats[focus.seat]), s: focus.score.total });
      var a = st.filter(function (x) { return x.seat === 0; })[0].score.total;
      var b = st.filter(function (x) { return x.seat === 1; })[0].score.total;
      sub = t('subDuo', { a: a, b: b });
    } else {
      focus = st.filter(function (x) { return x.seat === 0; })[0];
      var place = st.indexOf(focus) + 1;
      title = t('place', { p: place, s: focus.score.total });
      sub = mode === 'daily' ? t('subDaily', { seed: E.seedLabel(g.seed) }) : t('subBots');
      var isBest = commit ? false : resultBest;
      if (commit) {
      rec.plays += 1;
      if (focus.score.total > rec.best) { rec.best = focus.score.total; isBest = true; }
      if (mode === 'daily') {
        var k = todayKey();
        if (!rec.daily[k] || focus.score.total > rec.daily[k]) { rec.daily[k] = focus.score.total; isBest = true; }
        var keys = Object.keys(rec.daily).sort();
        if (keys.length > 14) keys.slice(0, keys.length - 14).forEach(function (x) { delete rec.daily[x]; });
        if (rec.streak.last !== k) {
          var y = new Date(); y.setDate(y.getDate() - 1);
          rec.streak.n = rec.streak.last === E.daySeed(y) ? (rec.streak.n || 0) + 1 : 1;
          rec.streak.last = k;
        }
      }
      save();
      resultBest = isBest;
      newBestNow = !!isBest;
      }
      if (isBest) sub += ' · ' + t('newBest');
    }
    $('resultTitle').textContent = title;
    $('resultSub').textContent = sub;
    $('ranks').innerHTML = st.map(function (x, i) {
      var s = g.seats[x.seat];
      var mine = x.seat === focus.seat;
      return '<li class="rank' + (mine ? ' is-me' : '') + '"><b>' + (i + 1) + '</b><span class="c--' + SEAT_COLOR[s.kind] + '">' +
        esc(seatFull(s)) + '</span><span class="s">' + x.score.total + '</span></li>';
    }).join('');
    $('breakHead').textContent = g.humans === 2 ? t('breakdownWho', { who: seatName(g.seats[focus.seat]) }) : t('breakdown');
    var sc = focus.score, tags = [];
    if (g.seats[focus.seat].hand.length) tags.push('<span class="tag">' + esc(t('tagSum', { n: sc.sum })) + '</span>');
    else tags.push('<span class="tag">' + esc(t('tagNone')) + '</span>');
    if (sc.color) tags.push('<span class="tag c--' + sc.colorOf + '">' + esc(t('tagSet', { color: t('color.' + sc.colorOf), k: sc.colorCount, v: sc.color })) + '</span>');
    if (sc.run) tags.push('<span class="tag">' + esc(t('tagRun')) + '</span>');
    if (sc.bonus) tags.push('<span class="tag">' + esc(t('tagBonus', { n: sc.bonus })) + '</span>');
    tags.push('<span class="tag">' + esc(t('tagCoins', { n: sc.coins })) + '</span>');
    $('combo').innerHTML = tags.join('');
    var m = E.keyMoment(g, focus.seat), line = '';
    if (m && m.mine) {
      var myCard = cardName(m.win.card), myCardJ = josa(myCard, '을');
      if (m.rival !== null && m.rivalBid > m.win.bid) {
        var rvName = seatName(g.seats[m.rival]);
        line = t('momentWin', { r: m.entry.round + 1, rival: rvName, rivalJ: josa(rvName, '이'), rb: m.rivalBid, card: myCard, cardJ: myCardJ, pay: m.win.pay });
      } else {
        line = t('momentWinSolo', { r: m.entry.round + 1, card: myCard, cardJ: myCardJ, pay: m.win.pay, v: m.win.gain });
      }
    } else if (m) {
      var winName = seatName(g.seats[m.win.seat]), winCard = cardName(m.win.card);
      line = t('momentLose', { r: m.entry.round + 1, who: winName, whoJ: josa(winName, '이'), bid: m.win.bid, card: winCard, cardJ: josa(winCard, '을') });
    }
    $('moment').textContent = line;
    $('copied').textContent = '';
    lastResult = { place: st.indexOf(focus) + 1, s: sc.total, set: sc.color ? t('copySet', { color: t('color.' + sc.colorOf), k: sc.colorCount }) : '' };
    show('resultPanel');
    if (!commit) return;
    if (newBestNow) sfx('best'); else sfx('end', st.indexOf(focus) === 0);
    try { if (window.gtag) window.gtag('event', 'game_end', { game: 'signal_auction', mode: mode, score: sc.total }); } catch (e) { /* no analytics */ }
  }

  function copyResult() {
    if (!lastResult) return;
    var text = t('copyText', { seed: g.humans === 2 ? '2P' : (mode === 'daily' ? E.seedLabel(g.seed) : t('subBots')), place: lastResult.place, s: lastResult.s, set: lastResult.set }) +
      '\n' + 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/18-signal-auction/';
    function ok() { $('copied').textContent = t('copied'); sfx('tap'); }
    function fail() { $('copied').textContent = t('copyFail'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, function () { legacy() ? ok() : fail(); });
    } else if (legacy()) ok(); else fail();
    function legacy() {
      try {
        var ta = doc.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        doc.body.appendChild(ta); ta.select();
        var r = doc.execCommand('copy');
        doc.body.removeChild(ta);
        return r;
      } catch (e) { return false; }
    }
  }

  /* ---- pause / sound ---- */
  function pause(on) {
    $('pauseOverlay').hidden = !on;
    if (on) $('resumeBtn').focus();
  }
  function renderSound() {
    var m = A.isMuted();
    var b = $('soundBtn');
    b.setAttribute('aria-pressed', m ? 'false' : 'true');
    b.setAttribute('aria-label', t(m ? 'a11y.soundOn' : 'a11y.soundOff'));
    b.classList.toggle('is-muted', m);
  }
  function toggleSound() {
    rec.muted = !A.isMuted();
    A.setMuted(rec.muted);
    save();
    renderSound();
    if (!rec.muted) sfx('tap');
  }
  function goHome() {
    pause(false);
    clearTimeout(revealing); revealing = null;
    if (A.bgmStop) A.bgmStop();
    g = null;
    renderStart();
    show('startScreen');
  }

  /* ---- wiring ---- */
  doc.querySelectorAll('.mode').forEach(function (b) {
    b.addEventListener('click', function () { mode = b.getAttribute('data-mode'); sfx('tap'); renderStart(); });
  });
  $('startBtn').addEventListener('click', startGame);
  $('soundBtn').addEventListener('click', toggleSound);
  $('cards').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-card]');
    if (b) markCard(b.getAttribute('data-card'));
  });
  $('minusBtn').addEventListener('click', function () { setBid(bid - 1); });
  $('plusBtn').addEventListener('click', function () { setBid(bid + 1); });
  doc.querySelectorAll('[data-chip]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-chip');
      if (k === 'zero') setBid(0);
      else if (k === 'half') setBid(Math.floor(humanSeat().coins / 2));
      else setBid(bid + Number(k));
    });
  });
  $('confirmBtn').addEventListener('click', confirmBid);
  $('passBtn').addEventListener('click', function () { sfx('tap'); beginTurn(); });
  $('nextBtn').addEventListener('click', next);
  $('againBtn').addEventListener('click', startGame);
  $('homeBtn').addEventListener('click', goHome);
  $('copyBtn').addEventListener('click', copyResult);
  $('pauseBtn').addEventListener('click', function () { pause(true); });
  $('resumeBtn').addEventListener('click', function () { pause(false); });
  $('restartBtn').addEventListener('click', function () { pause(false); startGame(); });
  $('quitBtn').addEventListener('click', goHome);

  doc.addEventListener('keydown', function (ev) {
    if (window.__auctionOpening && window.__auctionOpening.visible) return;
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var k = ev.key;
    if (k === 'm' || k === 'M') { toggleSound(); return; }
    var paused = !$('pauseOverlay').hidden;
    if (k === 'Escape') {
      if (!$('bidScreen').hidden || paused) { pause(!paused); ev.preventDefault(); }
      return;
    }
    if (paused) return;
    if (!$('bidScreen').hidden) {
      if (k === 'ArrowRight') { setBid(bid + 1); ev.preventDefault(); }
      else if (k === 'ArrowLeft') { setBid(bid - 1); ev.preventDefault(); }
      else if (k === 'ArrowUp') { setBid(bid + 5); ev.preventDefault(); }
      else if (k === 'ArrowDown') { setBid(bid - 5); ev.preventDefault(); }
      else if (/^[1-4]$/.test(k)) { var c = E.roundCards(g)[Number(k) - 1]; if (c) markCard(c.id); }
      else if (k === 'Enter' && ev.target.tagName !== 'BUTTON') { confirmBid(); ev.preventDefault(); }
    } else if (k === 'Enter' && ev.target.tagName !== 'BUTTON' && ev.target.tagName !== 'A') {
      if (!$('startScreen').hidden) startGame();
      else if (!$('passScreen').hidden) beginTurn();
      else if (!$('revealScreen').hidden) next();
      else if (!$('resultPanel').hidden) startGame();
    }
  });

  function rerender() {
    renderSound();
    if (!$('startScreen').hidden) renderStart();
    else if (!$('bidScreen').hidden) renderBid();
    else if (!$('resultPanel').hidden && g) renderResult();
    else renderStart();
  }
  if (I && I.onChange) I.onChange(rerender);

  renderSound();
  renderStart();
  show('startScreen');

  /* QA hook (tools/qa.py): plays a whole game with fixed bids, no animation. */
  window.__signalQA = {
    autoplay: function (m) {
      mode = m || 'bots';
      reduce = true;
      startGame();
      var guard = 0;
      while (g && !g.done && guard++ < 20) {
        for (var h = 0; h < g.humans; h++) {
          if (h > 0) beginTurn();
          setBid(Math.min(12, humanSeat().coins));
          confirmBid();
        }
        if (!g.done) next();
      }
      next();
      return { screen: doc.body.getAttribute('data-screen'), title: $('resultTitle').textContent, ranks: $('ranks').children.length, moment: $('moment').textContent };
    }
  };
})();
