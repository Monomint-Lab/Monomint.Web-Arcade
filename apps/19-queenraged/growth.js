/* MonoMint · NO.19 킹받는 퀸 — growth.js v1.9.0 (성장·재방문)
   1) 퍼널 측정: 첫 칸 누름 → 첫 클리어 → 첫 공유 → 다시 방문. 첫 세 단계는 기기마다 한 번, 다시 방문은 하루(KST) 한 번.
   2) 홈 화면에 추가 안내: 두 번째 클리어부터 결과 화면 안의 카드 하나. 「나중에」는 14일 쉬고, 두 번째부터는 다시 묻지 않는다.
   3) 방금 모신 여왕 자랑 카드: 도감 그림(collection.js의 SVG)을 1080×1080 이미지로 만들어 보낸다.
   서버·알림·가짜 숫자는 없다. 저장은 이 기기 localStorage 한 칸. 위쪽은 순수 함수(Node 테스트 대상), 아래쪽만 화면을 만진다. */
(function (root) {
  'use strict';

  var KEY = 'mm.kit.19-queenraged.growth';
  var APP = '19-queenraged';
  var DAY_MS = 86400000;
  var SNOOZE_DAYS = 14;
  var SOLVES_BEFORE_NUDGE = 2;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function count(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0; }
  function day(v) { return typeof v === 'string' && DATE_RE.test(v) ? v : ''; }
  function between(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY_MS); }

  function normalize(raw) {
    var d = raw && typeof raw === 'object' ? raw : {};
    return {
      v: 1, first: day(d.first), last: day(d.last), old: !!d.old, tap: !!d.tap, solve: !!d.solve, share: !!d.share,
      solves: count(d.solves), no: count(d.no), until: day(d.until), installed: !!d.installed
    };
  }

  /* 방문. legacy = 이 코드가 생기기 전에 이미 한 판이라도 푼 기기: 첫 단계들을 새로 센 것처럼 보내지 않는다 */
  function visit(s, today, legacy) {
    if (!s.first) {
      s.first = today; s.last = today;
      if (legacy) { s.old = true; s.tap = true; s.solve = true; s.solves = 1; }
      return [];
    }
    if (today <= s.last) { return []; }
    var gap = between(s.last, today);
    s.last = today;
    return [{ name: 'funnel_return', params: { day_n: between(s.first, today), gap: gap, cohort: s.old ? 'old' : 'new' } }];
  }

  /* 퍼널 한 걸음. step: tap | solve | share. 처음일 때만 이벤트를 돌려준다 */
  var STEP_EVENT = { tap: 'funnel_first_tap', solve: 'funnel_first_solve', share: 'funnel_first_share' };
  function step(s, name, today) {
    if (name === 'solve') { s.solves += 1; }
    if (s[name] || !STEP_EVENT[name]) { return []; }
    s[name] = true;
    return [{ name: STEP_EVENT[name], params: { day_n: s.first ? between(s.first, today) : 0, cohort: s.old ? 'old' : 'new' } }];
  }

  /* env: { standalone, portal, how: 'prompt' | 'ios' | '' } */
  function nudgeWanted(s, env, today) {
    if (!env.how || env.standalone || env.portal || s.installed) { return false; }
    if (s.solves < SOLVES_BEFORE_NUDGE || s.no >= 2) { return false; }
    return !s.until || today >= s.until;
  }
  function dismiss(s, today) {
    s.no += 1;
    s.until = new Date(Date.parse(today + 'T00:00:00Z') + SNOOZE_DAYS * DAY_MS).toISOString().slice(0, 10);
  }

  /* 홈 화면에 추가를 손으로 할 수 있는 iOS Safari만. 카카오톡 같은 앱 속 화면은 UA에 'Version/…Safari/'가 없거나 앱 이름이 붙는다 */
  function iosSafari(ua, touches) {
    ua = String(ua || '');
    var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touches > 1);
    return ios && /Version\/[\d.]+.*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER|DaumApps|TossApp/i.test(ua);
  }

  var TEXT = {
    ko: {
      'a2hs.title': '내일 판도 바로 열기', 'a2hs.body': '홈 화면에 추가하면 아이콘 한 번으로 오늘의 왕관이 열려요.',
      'a2hs.ios': 'Safari의 공유 버튼을 누른 다음 「홈 화면에 추가」를 고르세요.',
      'a2hs.add': '홈 화면에 추가', 'a2hs.later': '나중에', 'a2hs.ok': '알겠어요',
      'brag': '이 여왕 자랑하기', 'brag.head': '내가 모신 여왕', 'brag.book': '성깔 여왕 도감 {a}/{b}', 'brag.ask': '너는 누가 나올까?',
      'brag.text': '👑 「{name}」를 모셨어요 ({tier})\n“{quote}”\n도감 {a}/{b} · 너는 누가 나올까?',
      'brag.copied': '자랑 글을 복사했어요', 'brag.shared': '보냈어요', 'brag.fail': '복사가 안 돼요. 화면을 캡처해 주세요'
    },
    en: {
      'a2hs.title': "Open tomorrow's board in one tap", 'a2hs.body': "Add this game to your home screen and today's crowns are one icon away.",
      'a2hs.ios': 'Tap the Share button in Safari, then choose "Add to Home Screen".',
      'a2hs.add': 'Add to home screen', 'a2hs.later': 'Later', 'a2hs.ok': 'Got it',
      'brag': 'Show off this queen', 'brag.head': 'My queen', 'brag.book': 'Sassy Queen Book {a}/{b}', 'brag.ask': 'Who would you get?',
      'brag.text': '👑 I got {name} ({tier})\n“{quote}”\nQueen book {a}/{b} · Who would you get?',
      'brag.copied': 'Copied', 'brag.shared': 'Sent', 'brag.fail': 'Could not copy. Take a screenshot instead'
    }
  };
  function tr(lang, key, vars) {
    var s = TEXT[lang === 'en' ? 'en' : 'ko'][key];
    return s.replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }

  function bragInfo(q, tiers, have, total, lang) {
    var tier = tiers.filter(function (t) { return t.id === q.tier; })[0];
    return { name: lang === 'en' ? q.en : q.ko, quote: lang === 'en' ? q.qen : q.qko, tier: tier[lang === 'en' ? 'en' : 'ko'], color: tier.color, a: have, b: total };
  }
  function bragText(info, lang, url) { return tr(lang, 'brag.text', info) + (url ? ' 👇\n' + url : ''); }
  /* 도감 SVG를 <img>에 실을 수 있는 독립 문서로 */
  function svgDoc(svg) { return svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" '); }

  var G = {
    KEY: KEY, TEXT: TEXT, normalize: normalize, visit: visit, step: step, nudgeWanted: nudgeWanted, dismiss: dismiss,
    iosSafari: iosSafari, bragInfo: bragInfo, bragText: bragText, svgDoc: svgDoc
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = G; }
  root.QueenGrowth = G;

  var doc = root.document;
  if (!doc || !doc.getElementById('result')) { return; }

  /* ---------- 화면 ---------- */

  var opt = null, mem = null, promptEvent = null, loadedAt = Date.now(), shownCounted = false, brag = null;

  function load() {
    if (mem) { return mem; }
    var raw = null;
    try { raw = JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch (e) { /* 새로 시작 */ }
    return normalize(raw);
  }
  function save(s) {
    try { root.localStorage.setItem(KEY, JSON.stringify(s)); mem = null; } catch (e) { mem = s; }
  }
  function today() { return opt.dayKey(); }
  function send(name, params) {
    params = params || {};
    params.app_id = APP;
    try { if (typeof root.gtag === 'function') { root.gtag('event', name, params); } } catch (e) { /* 무시 */ }
  }
  function advance(name) {
    var s = load(), out = step(s, name, today());
    save(s);
    out.forEach(function (x) { x.params.sec = Math.round((Date.now() - loadedAt) / 1000); send(x.name, x.params); });
  }

  /* game.js 의 track() 이 부른다: 이미 보내는 이벤트에서 클리어·공유 걸음을 읽는다 */
  G.on = function (name) {
    if (!opt) { return; }
    if (name === 'game_over') { advance('solve'); }
    else if (name === 'share_result') { advance('share'); }
  };

  function standalone() {
    try { if (root.matchMedia('(display-mode: standalone)').matches) { return true; } } catch (e) { /* 무시 */ }
    return root.navigator.standalone === true;
  }
  function env() {
    var nav = root.navigator;
    return {
      standalone: standalone(), portal: !!(opt.portal && opt.portal.onPortal),
      how: promptEvent ? 'prompt' : iosSafari(nav.userAgent, nav.maxTouchPoints || 0) ? 'ios' : ''
    };
  }

  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) { e.className = cls; } if (text != null) { e.textContent = text; } return e; }
  function button(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }

  function renderNudge() {
    var old = doc.getElementById('gwNudge'), result = doc.getElementById('result');
    var s = load(), e = env();
    if (old) { old.remove(); }
    if (result.hidden || !nudgeWanted(s, e, today())) { return; }
    var L = opt.lang(), box = el('div', 'gw-nudge'), row = el('div', 'gw-row');
    box.id = 'gwNudge';
    box.appendChild(el('h3', '', tr(L, 'a2hs.title')));
    box.appendChild(el('p', '', tr(L, e.how === 'ios' ? 'a2hs.ios' : 'a2hs.body')));
    if (e.how === 'prompt') {
      row.appendChild(button('mm-btn mm-btn--ghost gw-add', tr(L, 'a2hs.add'), function () {
        var p = promptEvent;
        if (!p) { return; }
        promptEvent = null;
        send('a2hs_click', {});
        p.prompt();
        Promise.resolve(p.userChoice).then(function (c) {
          var st = load();
          if (c && c.outcome === 'accepted') { st.installed = true; } else { dismiss(st, today()); send('a2hs_dismiss', { how: 'prompt' }); }
          save(st); renderNudge();
        });
      }));
    }
    row.appendChild(button('mm-btn mm-btn--ghost gw-later', tr(L, e.how === 'ios' ? 'a2hs.ok' : 'a2hs.later'), function () {
      var st = load(); dismiss(st, today()); save(st); send('a2hs_dismiss', { how: e.how }); box.remove();
    }));
    box.appendChild(row);
    result.insertBefore(box, doc.getElementById('resultNext').nextSibling);
    if (!shownCounted) { shownCounted = true; send('a2hs_show', { how: e.how }); }
  }

  /* ---------- 여왕 자랑 카드 ---------- */

  function drawBrag(info, img, lang, site) {
    var W = 1080, canvas = doc.createElement('canvas'), ctx, FONT = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
    canvas.width = W; canvas.height = W;
    ctx = canvas.getContext('2d');
    if (!ctx) { return null; }
    function write(str, y, size, weight, color) {
      do { ctx.font = weight + ' ' + size + 'px ' + FONT; size -= 2; } while (ctx.measureText(str).width > W - 120 && size > 20);
      ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(str, W / 2, y);
    }
    ctx.fillStyle = '#f3dfb8'; ctx.fillRect(0, 0, W, W);
    write(tr(lang, 'brag.head'), 96, 54, 900, '#c93a27');
    ctx.drawImage(img, 240, 130, 600, 600);
    write(info.tier, 794, 36, 800, info.color);
    write(info.name, 864, 66, 900, '#2b1d12');
    write('“' + info.quote + '”', 926, 38, 700, '#5c462c');
    write(tr(lang, 'brag.book', info) + ' · ' + tr(lang, 'brag.ask'), 992, 36, 800, '#2b1d12');
    write(site, 1046, 26, 600, '#5c462c');
    return canvas;
  }

  function shareUrl() {
    var p = opt.portal;
    return p && p.onPortal ? (p.pageUrl || '') : opt.base;
  }

  /* 그림은 결과가 뜰 때 미리 만든다: 누른 뒤에 만들면 아이폰에서 공유 창이 막힌다 */
  function prepareBrag(q, lang) {
    var dex = root.QueenDex, have = Object.keys(dex.load().owned).length;
    var info = bragInfo(q, dex.TIERS, have, dex.QUEENS.length, lang);
    var card = { text: bragText(info, lang, shareUrl()), file: null };
    var img = new root.Image();
    img.onload = function () {
      var canvas = drawBrag(info, img, lang, shareUrl().replace(/^https:\/\/|\/$/g, ''));
      if (!canvas) { return; }
      canvas.toBlob(function (blob) {
        try { card.file = blob && new root.File([blob], 'queenraged-queen.png', { type: 'image/png' }); } catch (e) { card.file = null; }
      }, 'image/png');
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgDoc(dex.art(q)));
    return card;
  }

  function shareBrag(say) {
    var card = brag, L = opt.lang(), nav = root.navigator;
    function done(method, key) { say(tr(L, key)); send('share_result', { method: method, kind: 'queen' }); advance('share'); }
    function copy() {
      root.QueenShare.copy(card.text).then(function (ok) {
        if (ok) { done('copy', 'brag.copied'); } else { say(tr(L, 'brag.fail')); }
      });
    }
    if (!card) { return; }
    send('share_click', { method: nav.share ? 'native' : 'copy', kind: 'queen' });
    if (!nav.share) { copy(); return; }
    var data = { text: card.text };
    try { if (card.file && nav.canShare && nav.canShare({ files: [card.file] })) { data.files = [card.file]; } } catch (e) { /* 글만 보낸다 */ }
    var failed = function (e) { if (!e || e.name !== 'AbortError') { copy(); } };
    try { nav.share(data).then(function () { done(data.files ? 'share_image' : 'share_link', 'brag.shared'); }, failed); } catch (e) { failed(e); }
  }

  function renderBrag(reward) {
    var box = doc.getElementById('dexReward');
    brag = null;
    if (!box || box.hidden || !reward || !root.QueenDex || !root.QueenShare) { return; }
    var L = opt.lang(), msg = el('p', 'gw-msg'), b = button('mm-btn mm-btn--ghost gw-brag', tr(L, 'brag'), function () {
      shareBrag(function (m) { msg.textContent = m; });
    });
    msg.setAttribute('role', 'status');
    brag = prepareBrag(reward.queen, L);
    box.appendChild(b);
    box.appendChild(msg);
  }

  /* o: { lang(), dayKey(), base, portal, legacy } */
  G.init = function (o) {
    opt = o;
    var s = load(), out = visit(s, today(), o.legacy);
    save(s);
    out.forEach(function (x) { x.params.standalone = standalone() ? 1 : 0; send(x.name, x.params); });
    var board = doc.getElementById('board');
    var tapped = function (e) {
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') { return; }
      board.removeEventListener('pointerdown', tapped);
      board.removeEventListener('keydown', tapped, true);
      advance('tap');
    };
    board.addEventListener('pointerdown', tapped);
    board.addEventListener('keydown', tapped, true);
  };
  /* game.js 의 showResult 끝에서 */
  G.result = function (reward) {
    if (!opt) { return; }
    renderBrag(reward);
    renderNudge();
  };

  root.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    promptEvent = e;
    if (opt) { renderNudge(); }
  });
  root.addEventListener('appinstalled', function () {
    if (!opt) { return; }
    var s = load(); s.installed = true; save(s);
    send('a2hs_installed', {});
    renderNudge();
  });
})(typeof window !== 'undefined' ? window : globalThis);
