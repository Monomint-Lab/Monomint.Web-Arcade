/* MonoMint Web Arcade — PortalAdapter (shared, v1.0.0)
   ---------------------------------------------------------------------------
   Same adapter as Mint Dungeon v2.1.0 (Monomint.MintDungeon/portal.js), kept
   here once so every arcade game can load it from ../../assets/portal.js.
   It tells a game which web-game portal it runs on. Four portals are known:

     itch          itch.io        (game frame on *.itch.zone / *.hwcdn.net)
     poki          Poki           (window.PokiSDK when the portal adds it)
     crazygames    CrazyGames     (window.CrazyGames.SDK when the portal adds it)
     playgama      Playgama       (window.bridge, the Playgama Bridge)
     gamedistribution GameDistribution (window.gdsdk)

   Anything else is 'web' (our own site, localhost, a file).

   Detection order (first hit wins)
     1. ?portal=<id> in the URL           (QA and screenshots only)
     2. the portal's SDK object on window (only if the portal itself loaded it)
     3. this frame's own host name
     4. the parent page: location.ancestorOrigins, then document.referrer

   What a game does with it (01 Orbit Merge v1.10.0 first)
     - on a portal, links out to the MonoMint hub and the other-game banner
       are hidden ([data-offsite], [data-mm-cross])
     - the share text and score card point to the portal page, not to
       github.io

   Rewarded ads: a slot only. ADS_ON is false, no SDK script is loaded and no
   ad key is in this file, so rewardedReady() is always false and
   showRewarded() always resolves false. Turning ads on, and deciding what a
   reward is, is the owner's call (account, keys and portal contracts).

   No network requests, no storage, no tracking. Works in Node for tests. */
(function (root, factory) {
  var P = factory();
  if (typeof module === 'object' && module.exports) module.exports = P;
  else root.MMPortal = P.init(root);
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var VERSION = '1.1.0';
  var ADS_ON = false;   // the slot stays closed until the owner decides

  var PORTALS = {
    itch: { name: 'itch.io', hosts: /(^|\.)(itch\.io|itch\.zone|hwcdn\.net)$/ },
    crazygames: { name: 'CrazyGames', hosts: /(^|\.)crazygames\.[a-z.]+$/ },
    poki: { name: 'Poki', hosts: /(^|\.)poki(-gdn)?\.com$/ },
    playgama: { name: 'Playgama', hosts: /(^|\.)playgama\.[a-z.]+$/ },
    gamedistribution: { name: 'GameDistribution', hosts: /(^|\.)gamedistribution\.com$/ }
  };
  var IDS = Object.keys(PORTALS);

  function hostOf(url) {
    if (!url) return '';
    var m = String(url).match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i);
    return m ? m[1].toLowerCase() : '';
  }
  function byHost(host) {
    if (!host) return null;
    for (var i = 0; i < IDS.length; i++) if (PORTALS[IDS[i]].hosts.test(host)) return IDS[i];
    return null;
  }
  function bySdk(g) {
    if (!g) return null;
    try {
      if (g.CrazyGames && g.CrazyGames.SDK) return 'crazygames';
      if (g.PokiSDK) return 'poki';
      if (g.gdsdk && typeof g.gdsdk.showAd === 'function') return 'gamedistribution';
      if (g.bridge && g.bridge.advertisement) return 'playgama';
    } catch (e) { /* a cross-origin getter can throw; treat as absent */ }
    return null;
  }

  /* env: { param, host, ancestors: [origin…], referrer, globals }
     Returns { id, name, onPortal, pageUrl }. pageUrl is the portal page to
     share (the referrer when it belongs to the same portal), or null. */
  function detect(env) {
    env = env || {};
    var id = null, param = env.param ? String(env.param).toLowerCase() : '';
    if (param && PORTALS[param]) id = param;
    if (!id && param === 'web') id = 'web';
    if (!id) id = bySdk(env.globals);
    if (!id) id = byHost(env.host);
    var anc = env.ancestors || [];
    for (var i = 0; !id && i < anc.length; i++) id = byHost(hostOf(anc[i]));
    if (!id) id = byHost(hostOf(env.referrer));
    if (!id) id = 'web';
    var on = id !== 'web';
    var ref = env.referrer && byHost(hostOf(env.referrer)) === id ? String(env.referrer).split('#')[0] : null;
    /* itch.io's game frame is on a CDN host; the page people visit is the
       *.itch.io referrer, never the frame itself */
    if (ref && id === 'itch' && !/(^|\.)itch\.io$/.test(hostOf(ref))) ref = null;
    return { id: id, name: on ? PORTALS[id].name : 'MonoMint', onPortal: on, pageUrl: on ? ref : null };
  }

  /* Rewarded-ad slot. ready() is false unless ADS_ON and the portal's own
     SDK is there; show() resolves true only when a reward was granted. */
  function rewarded(id, g, adsOn) {
    function sdk() {
      if (!adsOn || !g) return null;
      try {
        if (id === 'crazygames' && g.CrazyGames && g.CrazyGames.SDK && g.CrazyGames.SDK.ad) return 'crazygames';
        if (id === 'gamedistribution' && g.gdsdk && typeof g.gdsdk.showAd === 'function') return 'gamedistribution';
        if (id === 'playgama' && g.bridge && g.bridge.advertisement) return 'playgama';
      } catch (e) { /* ignore */ }
      return null;
    }
    function ready() { return !!sdk(); }
    function show() {
      var kind = sdk();
      if (!kind) return Promise.resolve(false);
      return new Promise(function (resolve) {
        var done = false;
        function end(ok) { if (!done) { done = true; resolve(!!ok); } }
        try {
          if (kind === 'crazygames') {
            g.CrazyGames.SDK.ad.requestAd('rewarded', { adFinished: function () { end(true); }, adError: function () { end(false); } });
          } else if (kind === 'gamedistribution') {
            g.gdsdk.showAd('rewarded').then(function () { end(true); }, function () { end(false); });
          } else {
            var ad = g.bridge.advertisement;
            var on = function (state) {
              if (state === 'rewarded') end(true);
              else if (state === 'closed' || state === 'failed') end(false);
            };
            if (typeof ad.on === 'function') ad.on('rewarded_state_changed', on);
            ad.showRewarded();
          }
        } catch (e) { end(false); }
        setTimeout(function () { end(false); }, 60000);   // never leave the game waiting
      });
    }
    return { ready: ready, show: show };
  }

  /* Portal lifecycle hooks. This file never loads an SDK: each call reaches
     window.PokiSDK only when the page is on Poki and the SDK is already there,
     and is a no-op everywhere else. */
  function bridge(id, g) {
    function call(name) {
      try {
        if (id === 'poki' && g && g.PokiSDK && typeof g.PokiSDK[name] === 'function') return g.PokiSDK[name]();
      } catch (e) { /* a broken SDK must not stop the game */ }
    }
    return {
      gameplayStart: function () { call('gameplayStart'); },
      gameplayStop: function () { call('gameplayStop'); },
      commercialBreak: function () {
        return Promise.resolve(call('commercialBreak')).then(function () {}, function () {});
      }
    };
  }

  /* On a portal: no links out to the MonoMint hub or the other games. */
  function hideOffsite(d) {
    Array.prototype.forEach.call(d.querySelectorAll('[data-offsite]'), function (e) { e.hidden = true; });
    Array.prototype.forEach.call(d.querySelectorAll('[data-mm-cross]'), function (e) { e.parentNode.removeChild(e); });
    var brand = d.querySelector('.hud-brand');
    if (brand) ['href', 'data-i18n-aria-label', 'aria-label'].forEach(function (a) { brand.removeAttribute(a); });
  }

  function init(w) {
    var loc = w.location || {}, d = w.document || {}, param = null, anc = [];
    try { param = new URLSearchParams(loc.search || '').get('portal'); } catch (e) { param = null; }
    try { if (loc.ancestorOrigins) for (var i = 0; i < loc.ancestorOrigins.length; i++) anc.push(loc.ancestorOrigins[i]); } catch (e) { anc = []; }
    var p = detect({ param: param, host: String(loc.hostname || '').toLowerCase(), ancestors: anc, referrer: d.referrer || '', globals: w });
    var r = rewarded(p.id, w, ADS_ON);
    p.VERSION = VERSION;
    p.rewardedReady = r.ready;
    p.showRewarded = r.show;
    var b = bridge(p.id, w);
    p.gameplayStart = b.gameplayStart;
    p.gameplayStop = b.gameplayStop;
    p.commercialBreak = b.commercialBreak;
    p.hideOffsite = function () { if (p.onPortal && w.document) hideOffsite(w.document); };
    return p;
  }

  return { VERSION: VERSION, ADS_ON: ADS_ON, PORTALS: PORTALS, detect: detect, hostOf: hostOf, rewarded: rewarded, bridge: bridge, init: init };
});
