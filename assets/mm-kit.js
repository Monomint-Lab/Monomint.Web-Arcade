/* MonoMint 공용 리텐션·공유 모듈 — mm-kit.js v1.0.0
   봇(tools/monomint/agent.py)이 새로 만드는 앱의 셸이 app.js보다 먼저 불러옵니다.
   외부 라이브러리·외부 요청 0건, 브라우저 기본 API(localStorage·canvas·Web Share)만 씁니다.

   쓰는 법 (app.js 안에서)
     var log = MMKit.log('09-my-app');      // 이 앱 전용 기록 (localStorage 'mm.kit.09-my-app')
     log.add(1234);                          // 한 판 끝: 최근 기록·최고 기록·연속 사용일 갱신
     log.recent(5);  log.best();  log.streak();  log.plays();
     MMKit.shareBar(document.querySelector('.mm-share'), function () {
       return { title: '오늘의 기록', big: '1,234점', lines: ['최고 2,000점', '3일 연속'], text: '나도 해 보기' };
     });
   결과 이미지는 1080×1080 PNG로 그리고, 맨 아래에 MonoMint 워터마크와 이 페이지 주소를 넣습니다. */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var RECENT_MAX = 10;
  var SIZE = 1080;
  var COLORS = { bg: '#060809', bg2: '#0b0f10', ink: '#f0f4f2', soft: '#b6c1be', dim: '#7f8a87', mint: '#38f2c7' };
  var FONT = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, -apple-system, "Segoe UI", sans-serif';

  /* ---------- 날짜·기록 (순수 함수, Node 테스트 대상) ---------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* 기기 현지 날짜 YYYY-MM-DD — 연속 사용은 사람이 사는 하루 기준 */
  function dayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* 두 날짜 키 사이의 날 수 (b - a). 형식이 틀리면 NaN */
  function dayGap(a, b) {
    var re = /^(\d{4})-(\d{2})-(\d{2})$/;
    var x = re.exec(a || ''), y = re.exec(b || '');
    if (!x || !y) { return NaN; }
    var ta = Date.UTC(+x[1], +x[2] - 1, +x[3]);
    var tb = Date.UTC(+y[1], +y[2] - 1, +y[3]);
    return Math.round((tb - ta) / 86400000);
  }

  /* 오늘 썼을 때의 다음 연속 기록 */
  function nextStreak(prev, today) {
    var p = prev && typeof prev === 'object' ? prev : null;
    if (!p || !p.last || !(p.count > 0)) { return { last: today, count: 1 }; }
    var gap = dayGap(p.last, today);
    if (gap === 0) { return { last: p.last, count: p.count }; }
    if (gap === 1) { return { last: today, count: p.count + 1 }; }
    return { last: today, count: 1 };
  }

  /* 지금 보이는 연속 일수: 마지막 사용이 오늘·어제면 이어지는 중, 그보다 오래면 0 */
  function liveStreak(st, today) {
    if (!st || !st.last || !(st.count > 0)) { return 0; }
    var gap = dayGap(st.last, today);
    return gap === 0 || gap === 1 ? st.count : 0;
  }

  /* 최근 기록 목록에 한 판을 넣는다(최신이 앞, 최대 max개) */
  function validRecent(list) {
    return Array.isArray(list) ? list.filter(function (r) { return r && typeof r.s === 'number' && isFinite(r.s); }) : [];
  }
  function pushRecent(list, entry, max) {
    var out = validRecent(list);
    out.unshift(entry);
    return out.slice(0, max || RECENT_MAX);
  }

  function clean(raw) {
    var d = raw && typeof raw === 'object' ? raw : {};
    return {
      v: 1,
      recent: validRecent(d.recent).slice(0, RECENT_MAX),
      best: typeof d.best === 'number' && isFinite(d.best) ? d.best : null,
      plays: d.plays > 0 ? Math.floor(d.plays) : 0,
      streak: d.streak && d.streak.last ? { last: String(d.streak.last), count: Math.max(0, d.streak.count | 0) } : null
    };
  }

  /* ---------- 저장 ---------- */

  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  function log(appId, opts) {
    var id = String(appId || 'app').replace(/[^\w.-]/g, '').slice(0, 40) || 'app';
    var key = 'mm.kit.' + id;
    var lowerIsBetter = !!(opts && opts.lowerIsBetter);
    var mem = null;

    function read() {
      if (mem) { return mem; }
      var ls = storage(), raw = null;
      if (ls) { try { raw = JSON.parse(ls.getItem(key) || 'null'); } catch (e) { raw = null; } }
      mem = clean(raw);
      return mem;
    }
    function write(d) {
      mem = d;
      var ls = storage();
      if (ls) { try { ls.setItem(key, JSON.stringify(d)); } catch (e) { /* 저장 공간이 없어도 화면은 계속 */ } }
    }

    return {
      key: key,
      /* 한 판 끝 — 점수 1개(숫자). 최고 기록이 바뀌면 true */
      add: function (score, now) {
        var s = Number(score);
        if (!isFinite(s)) { return false; }
        var d = read(), today = dayKey(now);
        var better = d.best === null || (lowerIsBetter ? s < d.best : s > d.best);
        d.recent = pushRecent(d.recent, { d: today, s: s }, RECENT_MAX);
        if (better) { d.best = s; }
        d.plays += 1;
        d.streak = nextStreak(d.streak, today);
        write(d);
        return better;
      },
      /* 점수 없이 오늘 썼다는 것만 남길 때(도구형 앱) */
      visit: function (now) {
        var d = read();
        d.streak = nextStreak(d.streak, dayKey(now));
        write(d);
        return liveStreak(d.streak, dayKey(now));
      },
      recent: function (n) { return read().recent.slice(0, n || RECENT_MAX); },
      best: function () { return read().best; },
      plays: function () { return read().plays; },
      streak: function (now) { return liveStreak(read().streak, dayKey(now)); },
      reset: function () { var ls = storage(); mem = clean(null); if (ls) { try { ls.removeItem(key); } catch (e) { /* 무시 */ } } }
    };
  }

  /* ---------- 결과 이미지 (canvas) ---------- */

  function isEn() {
    var doc = root.document;
    return !!(doc && /^en/i.test(doc.documentElement.getAttribute('lang') || ''));
  }

  var WORDS = {
    ko: { save: '이미지 저장', share: '공유하기', saved: '이미지를 저장했어요', copied: '링크를 복사했어요', fail: '공유하지 못했어요' },
    en: { save: 'Save image', share: 'Share', saved: 'Image saved', copied: 'Link copied', fail: 'Could not share' }
  };
  function word(k) { return (isEn() ? WORDS.en : WORDS.ko)[k]; }

  /* 페이지 주소를 워터마크용으로 짧게: https·쿼리·해시를 뺀 host + path */
  function shortUrl(href) {
    var s = String(href || '').replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/index\.html$/, '');
    return s.length > 80 ? s.slice(0, 38) + '…' + s.slice(-40) : s;
  }

  /* 글자가 maxW 안에 들어가도록 글자 크기를 줄인다(최소 min) */
  function fit(ctx, text, maxW, size, min, weight) {
    var px = size;
    for (; px > min; px -= 2) {
      ctx.font = (weight || 700) + ' ' + px + 'px ' + FONT;
      if (ctx.measureText(text).width <= maxW) { return px; }
    }
    ctx.font = (weight || 700) + ' ' + min + 'px ' + FONT;
    return min;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* MonoMint 표식(사각 + M) — 아이콘 파일 없이 직접 그림 */
  function mark(ctx, x, y, s) {
    var k = s / 48;
    ctx.save();
    ctx.translate(x, y); ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.mint; ctx.lineWidth = 3.4;
    roundRect(ctx, 4, 4, 40, 40, 6); ctx.stroke();
    ctx.strokeStyle = COLORS.ink; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(12.6, 33.4); ctx.lineTo(12.6, 15); ctx.lineTo(24, 27.1); ctx.lineTo(35.4, 15); ctx.lineTo(35.4, 33.4); ctx.stroke();
    ctx.fillStyle = COLORS.mint; ctx.beginPath(); ctx.arc(36.2, 10.6, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* opts: { app, title, big, lines[], url } → canvas에 1080×1080 결과 카드 */
  function drawCard(canvas, opts) {
    var o = opts || {};
    var doc = root.document;
    var app = String(o.app || (doc && doc.title ? doc.title.replace(/\s*·\s*MonoMint\s*$/, '') : 'MonoMint'));
    var url = shortUrl(o.url || (root.location ? root.location.href : ''));
    var lines = (o.lines || []).map(String).filter(Boolean).slice(0, 3);
    canvas.width = SIZE; canvas.height = SIZE;
    var ctx = canvas.getContext('2d');
    if (!ctx) { return canvas; }
    var W = SIZE, P = 72, inner = W - P * 2;

    ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, W, W);
    ctx.fillStyle = COLORS.bg2; roundRect(ctx, 36, 36, W - 72, W - 72, 44); ctx.fill();
    ctx.strokeStyle = 'rgba(56, 242, 199, .34)'; ctx.lineWidth = 3; ctx.stroke();

    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    /* 위: 앱 이름 */
    fit(ctx, app, inner, 40, 24, 700); ctx.fillStyle = COLORS.mint; ctx.fillText(app, P, 150);
    /* 제목 */
    var title = String(o.title || '');
    if (title) { fit(ctx, title, inner, 58, 30, 800); ctx.fillStyle = COLORS.ink; ctx.fillText(title, P, 250); }
    /* 큰 숫자 */
    var big = String(o.big == null ? '' : o.big);
    if (big) {
      ctx.textAlign = 'center';
      fit(ctx, big, inner, 190, 56, 900); ctx.fillStyle = COLORS.mint; ctx.fillText(big, W / 2, 540);
      ctx.textAlign = 'left';
    }
    /* 보조 줄 3개까지 */
    for (var i = 0; i < lines.length; i++) {
      fit(ctx, lines[i], inner, 44, 24, 600); ctx.fillStyle = COLORS.soft;
      ctx.textAlign = 'center'; ctx.fillText(lines[i], W / 2, 660 + i * 66); ctx.textAlign = 'left';
    }
    /* 아래 워터마크 띠 */
    ctx.strokeStyle = 'rgba(255, 255, 255, .085)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(P, 884); ctx.lineTo(W - P, 884); ctx.stroke();
    mark(ctx, P, 914, 64);
    ctx.fillStyle = COLORS.ink; ctx.font = '800 34px ' + FONT; ctx.fillText('MonoMint', P + 84, 948);
    fit(ctx, url, inner - 84, 26, 18, 500); ctx.fillStyle = COLORS.dim; ctx.fillText(url, P + 84, 986);
    return canvas;
  }

  /* ---------- 저장·공유 ---------- */

  function track(app, method) {
    if (typeof root.gtag === 'function') {
      try { root.gtag('event', 'share_result', { app_id: app, method: method }); } catch (e) { /* 무시 */ }
    }
  }

  function toast(msg) {
    var doc = root.document;
    if (!doc || !doc.body) { return; }
    var el = doc.createElement('div');
    el.className = 'toast toast--show';
    el.setAttribute('role', 'status');
    el.textContent = msg;
    doc.body.appendChild(el);
    root.setTimeout(function () { if (el.parentNode) { el.parentNode.removeChild(el); } }, 2200);
  }

  function fileName(app) {
    return String(app || 'monomint').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) + '-result.png';
  }

  function toBlob(canvas) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) { canvas.toBlob(function (b) { resolve(b); }, 'image/png'); return; }
      resolve(null);
    });
  }

  function download(blob, name) {
    var doc = root.document, URL_ = root.URL;
    if (!blob || !doc || !URL_ || !URL_.createObjectURL) { return false; }
    var a = doc.createElement('a');
    a.href = URL_.createObjectURL(blob);
    a.download = name;
    a.rel = 'noopener';
    doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
    root.setTimeout(function () { URL_.revokeObjectURL(a.href); }, 4000);
    return true;
  }

  function render(opts) {
    var canvas = root.document.createElement('canvas');
    drawCard(canvas, opts);
    return toBlob(canvas);
  }

  function saveImage(opts) {
    var o = opts || {};
    return render(o).then(function (blob) {
      var ok = download(blob, fileName(o.id || o.app));
      toast(ok ? word('saved') : word('fail'));
      if (ok) { track(o.id || o.app, 'image'); }
      return ok;
    });
  }

  function shareImage(opts) {
    var o = opts || {};
    var nav = root.navigator || {};
    var url = o.url || (root.location ? root.location.href.replace(/[?#].*$/, '') : '');
    var text = [o.title, o.big, o.text].filter(Boolean).join(' · ');
    return render(o).then(function (blob) {
      var file = null;
      try { file = blob && root.File ? new root.File([blob], fileName(o.id || o.app), { type: 'image/png' }) : null; } catch (e) { file = null; }
      if (file && nav.canShare && nav.share && nav.canShare({ files: [file] })) {
        return nav.share({ files: [file], title: o.title || '', text: text + (url ? ' ' + url : '') })
          .then(function () { track(o.id || o.app, 'share_image'); return true; }, function () { return false; });
      }
      if (nav.share) {
        return nav.share({ title: o.title || '', text: text, url: url })
          .then(function () { track(o.id || o.app, 'share_link'); return true; }, function () { return false; });
      }
      if (nav.clipboard && nav.clipboard.writeText) {
        return nav.clipboard.writeText(text + (url ? ' ' + url : '')).then(function () {
          toast(word('copied')); track(o.id || o.app, 'clipboard'); return true;
        }, function () { return saveImage(o); });
      }
      return saveImage(o);
    });
  }

  /* 결과 영역에 버튼 2개(이미지 저장·공유하기)를 그리고 눌렀을 때 getOpts()로 지금 결과를 읽는다 */
  function shareBar(target, getOpts) {
    var doc = root.document;
    if (!doc || !target || typeof getOpts !== 'function') { return null; }
    target.classList.add('mm-share');
    target.textContent = '';
    var defs = [['save', 'btn btn--ghost', word('save')], ['share', 'btn', word('share')]];
    defs.forEach(function (d) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = d[1];
      b.setAttribute('data-mm-share', d[0]);
      b.textContent = d[2];
      b.addEventListener('click', function () {
        var o = getOpts() || {};
        if (d[0] === 'save') { saveImage(o); } else { shareImage(o); }
      });
      target.appendChild(b);
    });
    return target;
  }

  var MMKit = {
    VERSION: VERSION,
    log: log,
    drawCard: drawCard,
    saveImage: saveImage,
    shareImage: shareImage,
    shareBar: shareBar,
    _pure: { dayKey: dayKey, dayGap: dayGap, nextStreak: nextStreak, liveStreak: liveStreak, pushRecent: pushRecent, shortUrl: shortUrl, fileName: fileName }
  };

  if (typeof module === 'object' && module.exports) { module.exports = MMKit; }
  root.MMKit = MMKit;
})(typeof window !== 'undefined' ? window : globalThis);
