/* MonoMint cross-promo banner v1.0.0 (B1)
 *
 * A small block at the bottom of a result screen that suggests one or two
 * other free MonoMint tools. The list below mirrors the cards on the root
 * hub (monomint-lab.github.io) and is the one place to edit when the hub
 * changes. Services/Tools pages load the same file:
 *
 *   <div data-mm-cross></div>
 *   <script src="/Monomint.Web-Arcade/assets/mm-cross.js?v=1.0.0" defer></script>
 *
 * Options on the element:
 *   data-mm-cross-watch="ovResult"  show only while #ovResult is visible
 *                                   (not .hidden and not [hidden])
 *   data-mm-cross-count="1"         one link instead of two
 *   data-mm-cross-kind="game"       suggest other games instead of tools
                                     (a game's result screen; added 2026-12-24)
 *
 * No network request, no storage, no outside library. Links open in the same
 * tab. A click sends one GA4 event (cross_click) when gtag is on the page.
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var HUB = 'https://monomint-lab.github.io';

  /* Same order and paths as the hub cards (all nineteen, 2027-01-01).
     kind: game | tool · kr: Korea-only tool (hidden for English visitors).
     Every path must answer 200 on the live origin — the 2026-12-26 repo renames
     (ReviewReply -> Tools-1, ClipBrief -> Tools-2/meeting-cost) and the 2027-01-01
     hiding of 04-quick-decision are mirrored here. */
  var LIST = [
    { path: '/Monomint.Web-Arcade/apps/01-orbit-merge/', kind: 'game', ko: '별수없다', en: 'Starstuck' },
    { path: '/Monomint.Web-Arcade/apps/03-five-sec/', kind: 'game', ko: '5초 감각 챌린지', en: '5-Second Sense Challenge' },
    { path: '/Monomint.Web-Arcade/apps/07-sequence-memory/', kind: 'game', ko: '순서 기억', en: 'Sequence Memory' },
    { path: '/Monomint.Web-Arcade/apps/08-dodge-rush/', kind: 'game', ko: '닷지 러시', en: 'Dodge Rush' },
    { path: '/Monomint.Web-Arcade/apps/09-mint-runner/', kind: 'game', ko: '민트 러너', en: 'Mint Runner' },
    { path: '/Monomint.Web-Arcade/apps/10-perfect-circle/', kind: 'game', ko: '완벽한 원 그리기', en: 'Perfect Circle' },
    { path: '/Monomint.Web-Arcade/apps/11-chosung-speed/', kind: 'game', ko: '초성 스피드 60초', en: 'Initials Speed 60s' },
    { path: '/Monomint.Web-Arcade/apps/13-perfect-tower/', kind: 'game', ko: '퍼펙트 타워', en: 'Perfect Tower' },
    { path: '/Monomint.Web-Arcade/apps/15-samguk-march/', kind: 'game', ko: '삼국 대행진', en: 'Three Kingdoms March' },
    { path: '/Monomint.Web-Arcade/apps/17-moonlit-parry/', kind: 'game', ko: '달빛 슬래시', en: 'Moonlit Slash' },
    { path: '/Monomint.Web-Arcade/apps/16-card-album/', kind: 'game', ko: '세계 신화 카드', en: 'Mythic Cards' },
    { path: '/Monomint.Web-Arcade/apps/18-signal-auction/', kind: 'game', ko: '시그널 경매전', en: 'Signal Auction' },
    { path: '/Monomint.Services/apps/02-salary-2027/', kind: 'tool', kr: true, ko: '2026 vs 2027 월급 실수령', en: 'Take-home Pay 2026 vs 2027' },
    { path: '/Monomint.Services/apps/05-prompt-builder/', kind: 'tool', ko: 'AI 프롬프트 조립기', en: 'AI Prompt Builder' },
    { path: '/Monomint.Services/apps/06-exam-maker/', kind: 'tool', ko: '빈칸·객관식 시험지', en: 'Fill-in & Quiz Maker' },
    { path: '/Monomint.Tools/', kind: 'tool', ko: '고정비·구독 누수 진단기', en: 'Subscription Leak Checker' },
    { path: '/Monomint.Tools-1/', kind: 'tool', kr: true, ko: '계약서 독소조항 체크기', en: 'Contract Red-Flag Checker' },
    { path: '/Monomint.Services/apps/meeting-cost/', kind: 'tool', kr: true, ko: '이 회의 얼마짜리? · 내 진짜 시급', en: 'Meeting Cost Timer · Real Hourly Wage' },
    { path: '/Monomint.Services/apps/10-severance-leave/', kind: 'tool', kr: true, ko: '퇴직금·연차수당 계산기', en: 'Severance & Leave Pay' }
  ];

  var WORDS = {
    ko: { head: '함께 써 볼 무료 도구', free: '무료' },
    en: { head: 'Try another free tool', free: 'Free' }
  };
  var WORDS_GAME = {
    ko: { head: '한 판 더? 다른 무료 게임', free: '바로 하기' },
    en: { head: 'One more round? Another free game', free: 'Play' }
  };

  /* "/x/apps/01/index.html?a=1#b" -> "/x/apps/01/" */
  function normPath(p) {
    p = String(p || '/').split('#')[0].split('?')[0];
    p = p.replace(/index\.html$/, '');
    if (p.charAt(p.length - 1) !== '/' && !/\.(html?|php|txt|json)$/i.test(p)) p += '/';
    return p;
  }

  function findSelf(path) {
    var n = normPath(path);
    for (var i = 0; i < LIST.length; i++) {
      if (n.indexOf(LIST[i].path) === 0) return LIST[i];
    }
    return null;
  }

  function dayNumber(now) {
    var d = now instanceof Date ? now : new Date(now || Date.now());
    return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  }

  /* Up to n items (at most two): not this page, Korea-only tools left out in
     English, tools first (the banner suggests another free tool; games only
     fill in when there are too few tools), rotating once a day so a repeat
     visitor sees a different pair. */
  function pick(path, lang, now, n, kind) {
    var self = findSelf(path);
    var tools = [];
    var games = [];
    for (var i = 0; i < LIST.length; i++) {
      var it = LIST[i];
      if (self && it.path === self.path) continue;
      if (lang === 'en' && it.kr) continue;
      (it.kind === 'tool' ? tools : games).push(it);
    }
    var pool = tools.concat(games);
    if (!pool.length) return [];
    var count = Math.max(1, Math.min(n || 2, 2, pool.length));
    var base = kind === 'game' ? (games.length >= count ? games : pool) : (tools.length >= count ? tools : pool);
    var start = dayNumber(now) % base.length;
    var out = [];
    for (var k = 0; k < count; k++) out.push(base[(start + k) % base.length]);
    return out;
  }

  function langOf(doc) {
    var i18n = root.MonoMintI18n;
    var l = (i18n && i18n.lang) || (doc && doc.documentElement && doc.documentElement.lang) || 'ko';
    return String(l).toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en';
  }

  var CSS = [
    '.mm-cross{margin:14px auto 0;max-width:330px;width:100%;text-align:left}',
    '.mm-cross[hidden]{display:none}',
    '.mm-cross-k{margin:0 0 6px;font-size:12px;letter-spacing:.04em;color:var(--mm-muted,#94a3b8)}',
    '.mm-cross ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}',
    '.mm-cross a{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:8px 12px;',
    'border:1px solid var(--mm-border,#222d35);border-radius:12px;background:var(--mm-surface-2,#13171a);',
    'color:inherit;text-decoration:none;font-size:14px;line-height:1.35;box-sizing:border-box}',
    '.mm-cross a:hover,.mm-cross a:focus-visible{border-color:var(--mm-accent,#38f2c7)}',
    '.mm-cross-t{min-width:0;overflow-wrap:anywhere}',
    '.mm-cross-f{flex:none;font-size:11px;color:var(--mm-accent,#38f2c7)}'
  ].join('');

  function addStyle(doc) {
    if (doc.getElementById('mm-cross-style')) return;
    var s = doc.createElement('style');
    s.id = 'mm-cross-style';
    s.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(s);
  }

  function track(from, to) {
    try {
      if (typeof root.gtag === 'function') root.gtag('event', 'cross_click', { from_path: from, to_path: to });
    } catch (e) { /* analytics never blocks the link */ }
  }

  function render(el, opts) {
    var doc = el.ownerDocument;
    opts = opts || {};
    var lang = opts.lang || langOf(doc);
    var path = opts.path || (root.location ? root.location.pathname : '/');
    var n = parseInt(el.getAttribute('data-mm-cross-count'), 10) || 2;
    var kind = el.getAttribute('data-mm-cross-kind') === 'game' ? 'game' : 'tool';
    var items = pick(path, lang, opts.now, n, kind);
    var w = (kind === 'game' ? WORDS_GAME : WORDS)[lang];
    el.classList.add('mm-cross');
    el.setAttribute('aria-label', w.head);
    el.textContent = '';
    if (!items.length) return items;
    var k = doc.createElement('p');
    k.className = 'mm-cross-k';
    k.textContent = w.head;
    el.appendChild(k);
    var ul = doc.createElement('ul');
    items.forEach(function (it) {
      var li = doc.createElement('li');
      var a = doc.createElement('a');
      a.href = HUB + it.path;
      a.setAttribute('data-mm-cross-to', it.path);
      var t = doc.createElement('span');
      t.className = 'mm-cross-t';
      t.textContent = it[lang];
      var f = doc.createElement('span');
      f.className = 'mm-cross-f';
      f.textContent = w.free;
      a.appendChild(t);
      a.appendChild(f);
      a.addEventListener('click', function () { track(normPath(path), it.path); });
      li.appendChild(a);
      ul.appendChild(li);
    });
    el.appendChild(ul);
    return items;
  }

  function isShown(target) {
    return !!target && !target.hidden && !target.classList.contains('hidden');
  }

  function mountOne(el) {
    var doc = el.ownerDocument;
    var watchId = el.getAttribute('data-mm-cross-watch');
    var target = watchId ? doc.getElementById(watchId) : null;
    function sync() {
      if (watchId) el.hidden = !isShown(target);
    }
    render(el);
    sync();
    if (target && typeof root.MutationObserver === 'function') {
      new root.MutationObserver(sync).observe(target, { attributes: true, attributeFilter: ['class', 'hidden'] });
    }
  }

  function mountAll(doc) {
    doc = doc || root.document;
    if (!doc) return 0;
    var els = doc.querySelectorAll('[data-mm-cross]');
    if (!els.length) return 0;
    addStyle(doc);
    for (var i = 0; i < els.length; i++) mountOne(els[i]);
    var again = function () { for (var j = 0; j < els.length; j++) render(els[j]); };
    doc.addEventListener('monomint:langchange', again);
    return els.length;
  }

  var api = {
    VERSION: VERSION,
    HUB: HUB,
    LIST: LIST,
    normPath: normPath,
    findSelf: findSelf,
    pick: pick,
    render: render,
    mountAll: mountAll
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MMCross = api;

  var doc = root.document;
  if (doc && doc.querySelectorAll) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { mountAll(doc); });
    else mountAll(doc);
  }
})(typeof window !== 'undefined' ? window : globalThis);
