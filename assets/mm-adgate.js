/* MonoMint rewarded-ad gate v1.0.1 (1221-54 §4 · 1221-58)
 *
 * One hook in front of every "watch an ad, get a reward" button. There is no
 * ad SDK and no key in here: a real provider is plugged in with setProvider()
 * after the owner approves it. With no provider every offer is 'unavailable'
 * and the game hides the button, so no fake ad screen is ever shown.
 *
 *   MMAdGate.setProvider({
 *     ready: function (placement) { return true; },
 *     // call started() once the ad is on screen: it stops the 8 s load timer
 *     show: function (placement, started) { return Promise<'rewarded'|'skipped'|'failed'>; }
 *   });
 *   MMAdGate.available(app, placement, limit)   // show the button?
 *   MMAdGate.offer({ app, placement, limit, give: { ko, en }, onReward, onClose })
 *     → Promise<'rewarded'|'skipped'|'failed'|'unavailable'|'limit'>
 *   MMAdGate.state(placement) · resetRound(app) · cancel() · enter(go)
 *
 * The reward is paid once, only on 'rewarded'; nothing else uses up the limit.
 * ?adtest=1 plugs in a fake provider that always rewards (local checks only).
 * GA4: ad_offer · ad_reward · ad_fail with app and placement, nothing else.
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.1';
  var LOAD_MS = 8000;

  var TEXT = {
    ko: {
      label: '광고 보상', get: '광고를 끝까지 보면 {give}', watch: '보고 받기', no: '괜찮아요', close: '닫기',
      loading: '광고를 불러오는 중이에요', failed: '지금은 광고를 불러오지 못했어요', retry: '다시 시도',
      got: '{give} 받았어요', skipped: '끝까지 보면 받을 수 있어요'
    },
    en: {
      label: 'Ad reward', get: 'Watch the full ad to get {give}', watch: 'Watch', no: 'No thanks', close: 'Close',
      loading: 'Loading ad…', failed: "Couldn't load an ad right now", retry: 'Try again',
      got: 'You got {give}', skipped: 'Finish the ad to get it'
    }
  };

  var CSS = '.mm-ad{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(6,8,9,.72)}' +
    '.mm-ad-sheet{position:relative;box-sizing:border-box;width:100%;max-width:480px;padding:24px 16px calc(16px + env(safe-area-inset-bottom,0px));' +
    'background:#0b0f10;color:#f0f4f2;border:1px solid rgba(255,255,255,.15);border-bottom:0;border-radius:16px 16px 0 0;font-size:16px;line-height:1.5;animation:mm-ad-up .2s ease-out}' +
    '.mm-ad-msg{margin:0 44px 16px 0;font-size:18px;font-weight:700;word-break:keep-all}' +
    '.mm-ad-sheet button{font:inherit;cursor:pointer;border-radius:12px}' +
    '.mm-ad-go,.mm-ad-no{display:block;width:100%}' +
    '.mm-ad-go{min-height:52px;border:0;background:#38f2c7;color:#04120e;font-weight:800}' +
    '.mm-ad-go[disabled]{background:rgba(255,255,255,.1);color:#b6c1be;cursor:default}' +
    '.mm-ad-no{min-height:44px;margin-top:8px;border:1px solid rgba(255,255,255,.15);background:transparent;color:#b6c1be}' +
    '.mm-ad-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;background:transparent;color:#b6c1be}' +
    '.mm-ad-sheet button:focus-visible{outline:2px solid #38f2c7;outline-offset:2px}' +
    '.mm-ad-toast{position:fixed;left:50%;bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:9001;transform:translateX(-50%);box-sizing:border-box;max-width:calc(100% - 32px);' +
    'padding:12px 16px;border-radius:12px;background:#f0f4f2;color:#060809;font-size:16px;font-weight:700;text-align:center;pointer-events:none}' +
    '@keyframes mm-ad-up{from{transform:translateY(100%)}to{transform:none}}' +
    '@media (prefers-reduced-motion:reduce){.mm-ad-sheet{animation:none}}';

  var provider = null;
  var used = {};      // 'app|placement' → rewards taken this round
  var states = {};    // placement → 'idle' | 'loading' | 'rewarded' | 'failed'
  var open = null;    // the one offer on screen
  var styled = false;
  var toastEl = null;
  var toastTimer = 0;

  function lang() {
    var d = root.document;
    return d && /^en/i.test(d.documentElement.lang || '') ? 'en' : 'ko';
  }
  function text(key, give) {
    var l = lang();
    var g = give && typeof give === 'object' ? give[l] : give;
    return TEXT[l][key].replace('{give}', g || '');
  }
  function track(name, o) {
    try {
      if (typeof root.gtag === 'function') { root.gtag('event', name, { app: o.app, app_id: o.app, placement: o.placement }); }
    } catch (e) { /* a blocked gtag never breaks the game */ }
  }
  function ready(placement) {
    try { return !!(provider && provider.ready(placement)); } catch (e) { return false; }
  }
  function count(app, placement) { return used[app + '|' + placement] || 0; }
  function spent(app, placement, limit) { return limit > 0 && count(app, placement) >= limit; }

  function toast(msg) {
    var d = root.document;
    if (!d) { return; }
    if (!toastEl) {
      toastEl = d.createElement('div');
      toastEl.className = 'mm-ad-toast';
      toastEl.setAttribute('role', 'status');
    }
    toastEl.textContent = msg;
    d.body.appendChild(toastEl);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.remove(); }, 2000);
  }

  /* Close the sheet, put the focus back, then pay out (or not). */
  function finish(o, result, quiet) {
    if (open !== o) { return; }
    open = null;
    o.run += 1;                      // a late provider answer is now stale
    clearTimeout(o.timer);
    if (o.el) { o.el.remove(); }
    if (o.back && o.back.focus) { try { o.back.focus(); } catch (e) { /* gone */ } }
    states[o.placement] = result === 'rewarded' || result === 'failed' ? result : 'idle';
    if (result === 'rewarded') {
      used[o.app + '|' + o.placement] = count(o.app, o.placement) + 1;
      track('ad_reward', o);
      if (o.onReward) { o.onReward(); }
      if (o.give) { toast(text('got', o.give)); }
    } else if (result === 'skipped' && !quiet) {
      toast(text('skipped'));
    }
    if (o.onClose) { o.onClose(result); }
    o.resolve(result);
  }

  function fail(o) {
    clearTimeout(o.timer);
    o.run += 1;
    states[o.placement] = 'failed';
    track('ad_fail', o);
    if (o.el) { paint(o, 'failed'); } else { finish(o, 'failed'); }
  }

  function watch(o) {
    var run = ++o.run;
    var live = function () { return open === o && o.run === run; };
    states[o.placement] = 'loading';
    paint(o, 'loading');
    o.timer = setTimeout(function () { if (live()) { fail(o); } }, LOAD_MS);
    var shown;
    try {
      shown = Promise.resolve(provider.show(o.placement, function () { if (live()) { clearTimeout(o.timer); } }));
    } catch (e) { shown = Promise.resolve('failed'); }
    shown.then(function (r) {
      if (!live()) { return; }
      if (r === 'rewarded' || r === 'skipped') { finish(o, r); } else { fail(o); }
    }, function () { if (live()) { fail(o); } });
  }

  /* view: 'idle' (what you get) · 'loading' · 'failed' */
  function paint(o, view) {
    if (!o.el) { return; }
    var q = function (c) { return o.el.querySelector(c); };
    var go = q('.mm-ad-go');
    q('.mm-ad-msg').textContent = view === 'failed' ? text('failed') : text('get', o.give);
    go.textContent = text(view === 'loading' ? 'loading' : view === 'failed' ? 'retry' : 'watch');
    go.disabled = view === 'loading';
    q('.mm-ad-no').textContent = text(view === 'failed' ? 'close' : 'no');
    o.view = view;
    (go.disabled ? q('.mm-ad-no') : go).focus();
  }

  function sheet(o) {
    var d = root.document;
    if (!styled) {
      var st = d.createElement('style');
      st.textContent = CSS;
      d.head.appendChild(st);
      styled = true;
    }
    o.back = d.activeElement;
    var el = d.createElement('div');
    el.className = 'mm-ad';
    el.innerHTML = '<div class="mm-ad-sheet" role="dialog" aria-modal="true"><p class="mm-ad-msg" aria-live="polite"></p>' +
      '<button type="button" class="mm-ad-go"></button><button type="button" class="mm-ad-no"></button>' +
      '<button type="button" class="mm-ad-x"><span aria-hidden="true">✕</span></button></div>';
    el.firstChild.setAttribute('aria-label', text('label'));
    el.querySelector('.mm-ad-x').setAttribute('aria-label', text('close'));
    var leave = function () { finish(o, o.view === 'failed' ? 'failed' : 'skipped', true); };
    el.querySelector('.mm-ad-go').addEventListener('click', function () { watch(o); });
    el.querySelector('.mm-ad-no').addEventListener('click', leave);
    el.querySelector('.mm-ad-x').addEventListener('click', leave);
    /* Keys stay in the sheet: the game underneath must not drop or restart. */
    el.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); leave(); return; }
      if (e.key !== 'Tab') { return; }
      var f = el.querySelectorAll('button:not([disabled])');
      var edge = e.shiftKey ? f[0] : f[f.length - 1];
      if (d.activeElement === edge) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
    });
    o.el = el;
    d.body.appendChild(el);
    paint(o, 'idle');
  }

  var api = {
    VERSION: VERSION,
    setProvider: function (p) { provider = p && typeof p.show === 'function' && typeof p.ready === 'function' ? p : null; },
    available: function (app, placement, limit) { return ready(placement) && !spent(app, placement, limit); },
    offer: function (opt) {
      var o = { app: opt.app, placement: opt.placement, give: opt.give, onReward: opt.onReward, onClose: opt.onClose, run: 0, timer: 0 };
      var no = !ready(o.placement) || open ? 'unavailable' : spent(o.app, o.placement, opt.limit) ? 'limit' : '';
      if (no) {
        if (o.onClose) { o.onClose(no); }
        return Promise.resolve(no);
      }
      return new Promise(function (resolve) {
        o.resolve = resolve;
        open = o;
        states[o.placement] = 'idle';
        track('ad_offer', o);
        if (root.document) { sheet(o); } else { watch(o); }   // no DOM (tests): straight to the provider
      });
    },
    state: function (placement) { return ready(placement) ? (states[placement] || 'idle') : 'unavailable'; },
    resetRound: function (app) {
      api.cancel();
      for (var k in used) { if (k.indexOf(app + '|') === 0) { delete used[k]; } }
    },
    cancel: function () { if (open) { finish(open, 'skipped', true); } },
    enter: function (go) { go(); }
  };

  if (root.document) {
    root.document.addEventListener('visibilitychange', function () {
      if (root.document.hidden) { api.cancel(); }
    });
    if (/[?&]adtest=1(&|$)/.test(root.location.search)) {
      api.setProvider({ ready: function () { return true; }, show: function () { return Promise.resolve('rewarded'); } });
    }
  }

  root.MMAdGate = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(typeof window !== 'undefined' ? window : globalThis);
