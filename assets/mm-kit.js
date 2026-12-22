/* MonoMint 공용 리텐션·공유 모듈 — mm-kit.js v1.1.0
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

  var VERSION = '1.2.0';
  var RECENT_MAX = 10;
  var DAILY_MAX = 60;
  var RESTORE_EVERY = 7;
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

  /* 한국 시간(UTC+9, 서머타임 없음) 날짜 YYYY-MM-DD — 데일리·스트릭 기준(1221-54 확정 3) */
  function dayKeyKST(date) {
    var t = date instanceof Date ? date.getTime() : (typeof date === 'number' ? date : Date.now());
    var d = new Date(t + 9 * 3600000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  /* 날짜 키의 전날 */
  function dayKeyBefore(key) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]) - 86400000, d = new Date(t);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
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

  /* 데일리 결과 한 건: 시간·힌트·실수 + 힌트가 가리킨 줄 번호(0부터, 중복 없이 정렬). 옛 저장에 없는 값은 0·[] */
  function dailyEntry(x) {
    var rows = Array.isArray(x.hintRows) ? x.hintRows : [];
    return {
      time: Number(x.time),
      hints: x.hints > 0 ? Math.floor(x.hints) : 0,
      mistakes: x.mistakes > 0 ? Math.floor(x.mistakes) : 0,
      hintRows: rows.filter(function (r, i) {
        return typeof r === 'number' && r >= 0 && r < 100 && r === Math.floor(r) && rows.indexOf(r) === i;
      }).sort(function (a, b) { return a - b; })
    };
  }

  function clean(raw) {
    var d = raw && typeof raw === 'object' ? raw : {};
    var daily = {};
    if (d.daily && typeof d.daily === 'object') {
      Object.keys(d.daily).sort().slice(-DAILY_MAX).forEach(function (k) {
        var x = d.daily[k];
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && x && typeof x.time === 'number' && isFinite(x.time)) {
          daily[k] = dailyEntry(x);
        }
      });
    }
    return {
      v: 2,
      daily: daily,
      bestStreak: d.bestStreak > 0 ? Math.floor(d.bestStreak) : 0,
      restoredOn: typeof d.restoredOn === 'string' ? d.restoredOn : null,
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
    var keyOf = opts && opts.tz === 'KST' ? dayKeyKST : dayKey;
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
        var d = read(), today = keyOf(now);
        var better = d.best === null || (lowerIsBetter ? s < d.best : s > d.best);
        d.recent = pushRecent(d.recent, { d: today, s: s }, RECENT_MAX);
        if (better) { d.best = s; }
        d.plays += 1;
        d.streak = nextStreak(d.streak, today);
        d.bestStreak = Math.max(d.bestStreak, d.streak.count);
        write(d);
        return better;
      },
      /* 점수 없이 오늘 썼다는 것만 남길 때(도구형 앱) */
      visit: function (now) {
        var d = read();
        d.streak = nextStreak(d.streak, keyOf(now));
        d.bestStreak = Math.max(d.bestStreak, d.streak.count);
        write(d);
        return liveStreak(d.streak, keyOf(now));
      },
      recent: function (n) { return read().recent.slice(0, n || RECENT_MAX); },
      best: function () { return read().best; },
      plays: function () { return read().plays; },
      streak: function (now) { return liveStreak(read().streak, keyOf(now)); },
      /* 오늘 데일리 상태 */
      daily: function (now) {
        var k = keyOf(now), x = read().daily[k];
        return x ? { key: k, done: true, time: x.time, hints: x.hints, mistakes: x.mistakes, hintRows: x.hintRows.slice() }
          : { key: k, done: false, time: null, hints: 0, mistakes: 0, hintRows: [] };
      },
      /* 오늘 데일리 완료 + 스트릭 +1 (하루 한 번만, 두 번째부터 false) */
      finishDaily: function (res, now) {
        var d = read(), k = keyOf(now), r = res || {}, t = Number(r.time);
        if (!isFinite(t) || d.daily[k]) { return false; }
        d.daily[k] = dailyEntry(r);
        d.recent = pushRecent(d.recent, { d: k, s: t }, RECENT_MAX);
        if (d.best === null || (lowerIsBetter ? t < d.best : t > d.best)) { d.best = t; }
        d.plays += 1;
        d.streak = nextStreak(d.streak, k);
        d.bestStreak = Math.max(d.bestStreak, d.streak.count);
        write(d);
        return true;
      },
      /* 연속 기록 상태: alive(오늘 함) · atRisk(어제 함) · restorable(딱 하루 빠짐, 7일에 1번) · broken */
      streakInfo: function (now) {
        var d = read(), k = keyOf(now), st = d.streak;
        var out = { count: 0, best: d.bestStreak, state: 'broken', missed: 0 };
        if (!st || !st.last || !(st.count > 0)) { return out; }
        var gap = dayGap(st.last, k);
        if (gap === 0) { out.count = st.count; out.state = 'alive'; }
        else if (gap === 1) { out.count = st.count; out.state = 'atRisk'; }
        else if (gap === 2 && !(d.restoredOn && dayGap(d.restoredOn, k) < RESTORE_EVERY)) {
          out.count = st.count; out.state = 'restorable'; out.missed = 1;
        } else if (gap > 1) { out.missed = gap - 1; }
        return out;
      },
      /* 광고 보상(adGate streak_restore) 뒤에만 부른다. 빠진 하루를 채운 것으로 본다 */
      restoreStreak: function (now) {
        var d = read(), k = keyOf(now);
        if (this.streakInfo(now).state !== 'restorable') { return false; }
        d.streak = { last: dayKeyBefore(k), count: d.streak.count + 1 };
        d.bestStreak = Math.max(d.bestStreak, d.streak.count);
        d.restoredOn = k;
        write(d);
        return true;
      },
      reset: function () { var ls = storage(); mem = clean(null); if (ls) { try { ls.removeItem(key); } catch (e) { /* 무시 */ } } }
    };
  }

  /* ---------- 결과 이미지 (canvas) ---------- */

  function isEn() {
    var doc = root.document;
    return !!(doc && /^en/i.test(doc.documentElement.getAttribute('lang') || ''));
  }

  var WORDS = {
    ko: { save: '이미지 저장', share: '공유하기', copy: '링크 복사', saved: '이미지를 저장했어요', copied: '링크를 복사했어요', fail: '공유하지 못했어요' },
    en: { save: 'Save image', share: 'Share', copy: 'Copy link', saved: 'Image saved', copied: 'Link copied', fail: 'Could not share' }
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

  /* 1200×630 가로 카드 — 글자는 가운데 1080×510 안전영역 안에만(1221-54 §3) */
  function drawOg(ctx, app, url, lines, o) {
    var W = 1200, H = 630, P = 60, inner = W - P * 2;
    ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = COLORS.bg2; roundRect(ctx, 24, 24, W - 48, H - 48, 36); ctx.fill();
    ctx.strokeStyle = 'rgba(56, 242, 199, .34)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    fit(ctx, app, inner, 40, 24, 700); ctx.fillStyle = COLORS.mint; ctx.fillText(app, P + 12, 108);
    var title = String(o.title || '');
    if (title) { fit(ctx, title, inner - 24, 30, 20, 600); ctx.fillStyle = COLORS.soft; ctx.fillText(title, P + 12, 152); }
    var big = String(o.big == null ? '' : o.big);
    ctx.textAlign = 'center';
    if (big) { fit(ctx, big, inner, 150, 56, 900); ctx.fillStyle = COLORS.mint; ctx.fillText(big, W / 2, 330); }
    for (var i = 0; i < Math.min(lines.length, 2); i++) {
      fit(ctx, lines[i], inner, 38, 22, 600); ctx.fillStyle = COLORS.soft; ctx.fillText(lines[i], W / 2, 400 + i * 52);
    }
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(255, 255, 255, .085)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(P + 12, 506); ctx.lineTo(W - P - 12, 506); ctx.stroke();
    mark(ctx, P + 12, 520, 56);
    ctx.fillStyle = COLORS.ink; ctx.font = '800 30px ' + FONT; ctx.fillText('MonoMint', P + 82, 548);
    fit(ctx, url, inner - 94, 22, 16, 500); ctx.fillStyle = COLORS.dim; ctx.fillText(url, P + 82, 576);
    return ctx.canvas;
  }

  /* opts: { app, title, big, lines[], url, size?:'og' } → canvas에 1080×1080(기본) 또는 1200×630 결과 카드 */
  function drawCard(canvas, opts) {
    var o = opts || {};
    var doc = root.document;
    var app = String(o.app || (doc && doc.title ? doc.title.replace(/\s*·\s*MonoMint\s*$/, '') : 'MonoMint'));
    var url = shortUrl(o.url || (root.location ? root.location.href : ''));
    var lines = (o.lines || []).map(String).filter(Boolean).slice(0, 3);
    var og = o.size === 'og';
    canvas.width = og ? 1200 : SIZE; canvas.height = og ? 630 : SIZE;
    var ctx = canvas.getContext('2d');
    if (!ctx) { return canvas; }
    if (og) { return drawOg(ctx, app, url, lines, o); }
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
    if (opts && typeof opts.draw === 'function') { opts.draw(canvas); }   /* 게임 고유 색·그림 카드 */
    else { drawCard(canvas, opts); }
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
    var text = o.shareText || [o.title, o.big, o.text].filter(Boolean).join(' · ');
    return render(o).then(function (blob) {
      var file = null;
      try { file = blob && root.File ? new root.File([blob], fileName(o.id || o.app), { type: 'image/png' }) : null; } catch (e) { file = null; }
      if (file && nav.canShare && nav.share && nav.canShare({ files: [file] })) {
        return nav.share({ files: [file], title: o.title || '', text: o.shareText ? text : text + (url ? ' ' + url : '') })
          .then(function () { track(o.id || o.app, 'share_image'); return true; }, function () { return false; });
      }
      if (nav.share) {
        return nav.share({ title: o.title || '', text: text, url: url })
          .then(function () { track(o.id || o.app, 'share_link'); return true; }, function () { return false; });
      }
      if (nav.clipboard && nav.clipboard.writeText) {
        return nav.clipboard.writeText(o.shareText ? text : text + (url ? ' ' + url : '')).then(function () {
          toast(word('copied')); track(o.id || o.app, 'clipboard'); return true;
        }, function () { return saveImage(o); });
      }
      return saveImage(o);
    });
  }

  /* 결과 글(shareText)과 주소를 클립보드로 */
  function copyText(o) {
    var nav = root.navigator || {};
    var txt = o.shareText || [o.title, o.big, o.text].filter(Boolean).join(' · ');
    if (nav.clipboard && nav.clipboard.writeText) {
      return nav.clipboard.writeText(txt).then(function () { toast(word('copied')); track(o.id || o.app, 'copy'); return true; }, function () { toast(word('fail')); return false; });
    }
    toast(word('fail')); return Promise.resolve(false);
  }

  /* 결과 영역에 버튼 2개(이미지 저장·공유하기)를 그리고 눌렀을 때 getOpts()로 지금 결과를 읽는다 */
  function shareBar(target, getOpts, extra) {
    var doc = root.document;
    if (!doc || !target || typeof getOpts !== 'function') { return null; }
    target.classList.add('mm-share');
    target.textContent = '';
    var defs = [['save', 'btn btn--ghost', word('save')], ['share', 'btn', word('share')]];
    if (extra && extra.copy) { defs.push(['copy', 'btn btn--ghost', word('copy')]); }
    defs.forEach(function (d) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = d[1];
      b.setAttribute('data-mm-share', d[0]);
      b.textContent = d[2];
      b.addEventListener('click', function () {
        var o = getOpts() || {};
        if (d[0] === 'save') { saveImage(o); }
        else if (d[0] === 'copy') { copyText(o); }
        else { shareImage(o); }
      });
      target.appendChild(b);
    });
    return target;
  }

  var MMKit = {
    VERSION: VERSION,
    log: log,
    dayKeyKST: dayKeyKST,
    drawCard: drawCard,
    saveImage: saveImage,
    shareImage: shareImage,
    shareBar: shareBar,
    _pure: { dayKey: dayKey, dayKeyKST: dayKeyKST, dayKeyBefore: dayKeyBefore, dayGap: dayGap, nextStreak: nextStreak, liveStreak: liveStreak, pushRecent: pushRecent, shortUrl: shortUrl, fileName: fileName }
  };

  if (typeof module === 'object' && module.exports) { module.exports = MMKit; }
  root.MMKit = MMKit;
})(typeof window !== 'undefined' ? window : globalThis);
