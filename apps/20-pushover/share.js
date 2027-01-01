/* MonoMint · NO.20 썸 밀당 — 결과 카드·친구 도전장 (v1.18.0: 클립보드 execCommand 폴백 · 도전장 버튼 「복사 완료!」 1.7초 라벨 전환)
   글에는 날짜·턴·칭호·연속·도감 수만 담고 정답(말·방향)은 담지 않는다. */
(function (root) {
  'use strict';

  /* info: { mode:'daily'|'past'|'base', en, date, board, turns, par, undos, hurt, rank, ending, streak, found, total, url } */
  function hearts(used, max) {
    var s = '';
    for (var i = 0; i < Math.max(used, max); i++) { s += i < used ? '💗' : '🤍'; }
    return s;
  }
  function text(o) {
    var en = o.en, base = o.mode === 'base';
    var head = (en ? 'Crush Pushover ' : '썸 밀당 ') + (base ? (en ? 'Board ' : '기본 판 ') + o.board : o.date);
    var score = base
      ? (o.hurt ? '🩹' : '🛡️') + (en ? ' Held out ' + o.par + ' turns!' : ' ' + o.par + '턴 버티기 성공!')
      : hearts(o.turns, o.par) + (en ? ' Turns ' + o.turns + '/' + o.par + ' · undos ' + o.undos : ' ' + o.turns + '/' + o.par + '턴 · 되돌리기 ' + o.undos);
    var extra = [];
    if (o.mode === 'daily' && o.streak) { extra.push('🔥 ' + (en ? o.streak + '-day streak' : '연속 ' + o.streak + '일')); }
    if (o.found) { extra.push('📖 ' + (en ? 'Album ' : '도감 ') + o.found + '/' + o.total); }
    var call = base ? (en ? 'One thumb, no install — can you hold out too? 👉' : '설치 없이 한 손으로! 너도 버틸 수 있어? 👉')
      : (en ? 'Confessed in ' + o.turns + (o.turns === 1 ? ' turn' : ' turns') + ' — can you beat me? One thumb, no install 👉' : '나 ' + o.turns + '턴에 고백 성공 ㅋ 너는 몇 턴에 넘어갈래? 설치 없이 한 손으로 👉');
    return [head + ' 💘', (o.ending ? o.ending + ' ' : '') + o.rank, score, extra.join(' · '), call, o.url].filter(Boolean).join('\n');
  }
  function verdict(mine, friend, en) {
    var k = mine < friend ? 0 : mine === friend ? 1 : 2;
    var v = en ? ['You win! 🏆', "It's a tie 🤝 rematch?", 'Your friend was faster 😤'] : ['내가 이겼다! 🏆', '비겼어 🤝 한 판 더?', '친구가 더 빨랐어 😤 다음엔 이기자'];
    return (en ? 'Friend ' + friend + ' vs me ' + mine + ' — ' : '친구 ' + friend + '턴 vs 나 ' + mine + '턴 — ') + v[k];
  }

  var api = { text: text, hearts: hearts, verdict: verdict };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.PushShare = api;

  var doc = root.document, last = null;
  var pics = {};
  function pic(key, svg) {
    var img = new root.Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" '));
    pics[key] = img;
  }
  pic('her', root.PushChars.svg('her', true)); pic('him', root.PushChars.svg('him')); pic('bug', root.PushChars.svg('bug'));

  function card(canvas, o) {
    var W = 1200, H = 630, font = '"Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif';
    canvas.width = W; canvas.height = H;
    var x = canvas.getContext('2d');
    if (!x) { return; }
    var bg = x.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#ff8fb6'); bg.addColorStop(1, '#ffd9a8');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = '#fff8fb'; x.beginPath();
    if (x.roundRect) { x.roundRect(30, 30, W - 60, H - 60, 44); } else { x.rect(30, 30, W - 60, H - 60); }
    x.fill();
    function draw(key, px, py, s) { var i = pics[key]; if (i.complete && i.naturalWidth) { x.drawImage(i, px, py, s, s); } }
    draw('her', 56, 190, 250); draw('him', 894, 190, 250); draw('bug', 1010, 44, 130);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    function line(t, px, y, color, weight, max) { x.font = weight + ' ' + px + 'px ' + font; x.fillStyle = color; x.fillText(t, W / 2, y, max || 580); }
    var base = o.mode === 'base';
    line((o.en ? 'Crush Pushover · ' : '썸 밀당 · ') + (base ? (o.en ? 'Board ' : '기본 판 ') + o.board : o.date), 34, 100, '#5a1836', 800, 760);
    line(o.rank, 52, 186, '#c92a5c', 900);
    line(base ? o.par + '/' + o.par : o.turns + '/' + o.par, 150, 338, '#5a1836', 900);
    line(base ? (o.hurt ? '🩹' : '🛡️') : hearts(o.turns, o.par), 46, 404, '#c92a5c', 700);
    var chips = [];
    if (o.mode === 'daily' && o.streak) { chips.push('🔥 ' + (o.en ? o.streak + '-day streak' : '연속 ' + o.streak + '일')); }
    if (o.found) { chips.push('📖 ' + (o.en ? 'Album ' : '도감 ') + o.found + '/' + o.total); }
    line(chips.join('   '), 30, 458, '#7a3553', 700);
    x.fillStyle = '#c92a5c'; x.beginPath();
    if (x.roundRect) { x.roundRect(250, 484, 700, 70, 35); } else { x.rect(250, 484, 700, 70); }
    x.fill();
    line(base ? (o.en ? 'Can you hold out too? ㅋ' : '너도 버틸 수 있어? ㅋ') : (o.en ? 'Can you beat my turn count? ㅋ' : '너는 몇 턴에 고백할래? ㅋ'), 34, 531, '#fff', 800, 650);
    line('MonoMint · ' + String(o.url).replace(/^https?:\/\//, '').replace(/\?.*$/, ''), 20, 584, '#8a5468', 500, 900);
  }

  function toast(msg, ok) {
    var n = doc.createElement('div');
    n.className = 'po-toast ' + (ok ? 'po-toast--ok' : 'po-toast--fail'); n.setAttribute('role', 'status'); n.textContent = msg;
    doc.body.appendChild(n);
    root.setTimeout(function () { n.remove(); }, 2200);
  }
  /* v1.18.0: 클립보드 복사 — navigator.clipboard 먼저, 막히면 textarea + execCommand('copy') 폴백 */
  var COPY_MS = 1700, copySeq = 0;
  function legacyCopy(txt) {
    try {
      var ta = doc.createElement('textarea');
      ta.value = txt; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.left = '0'; ta.style.opacity = '0';
      doc.body.appendChild(ta); ta.select();
      if (ta.setSelectionRange) { ta.setSelectionRange(0, txt.length); }
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      doc.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }
  function copyText(txt) {
    var nav = root.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      return nav.clipboard.writeText(txt).then(function () { return true; }, function () { return legacyCopy(txt); });
    }
    return Promise.resolve(legacyCopy(txt));
  }
  /* 복사한 버튼 라벨을 「복사 완료!」로 바꿨다가 1.7초 뒤 원래대로 */
  function flashCopied(b, en) {
    if (!b) { return; }
    var span = b.querySelector('span');
    if (!span) { return; }
    if (!b._copyBase) { b._copyBase = span.textContent; }
    copySeq += 1;
    var seq = copySeq, base = b._copyBase;
    span.textContent = en ? 'Copied!' : '복사 완료!';
    b.classList.add('is-copied');
    root.setTimeout(function () {
      if (seq !== copySeq) { return; }
      b.classList.remove('is-copied'); span.textContent = base;
    }, COPY_MS);
  }
  function send() {
    if (!last) { return; }
    var en = last.info.en, msg = text(last.info), nav = root.navigator;
    function note(method) {
      try { if (typeof root.gtag === 'function') { root.gtag('event', 'share', { app_id: '20-pushover', method: method }); } } catch (e) { /* 무시 */ }
    }
    function copied() { toast(en ? 'Dare copied — go make them sweat! ㅋ' : '도전장 복사 완료! 이제 보내 버려 ㅋ', true); flashCopied(btn, en); note('dare_copy'); }
    function failed() { toast(en ? 'Could not copy…' : '복사 실패…', false); }
    function copy() { copyText(msg).then(function (ok) { if (ok) { copied(); } else { failed(); } }); }
    if (nav && nav.share) { nav.share({ text: msg }).then(function () { note('dare_share'); }, function (err) { if (!err || err.name !== 'AbortError') { copy(); } }); return; }
    copy();
  }

  /* game.js shareParts()의 그림·글을 바꿔 끼운다 */
  api.decorate = function (parts, info) {
    parts.shareText = text(info);
    parts.draw = function (canvas) { card(canvas, info); };
    return parts;
  };
  api.card = card;

  var btn = null, vs = null;
  doc.addEventListener('pushover:result', function (e) {
    var d = e.detail, result = doc.getElementById('result'), retry = doc.getElementById('retryBtn');
    if (!btn) {
      btn = doc.createElement('button'); btn.type = 'button'; btn.className = 'mm-btn po-dare'; btn.id = 'dareBtn';
      btn.addEventListener('click', send);
      vs = doc.createElement('p'); vs.className = 'po-vs'; vs.id = 'dareVs';
      result.insertBefore(btn, retry);
      result.insertBefore(vs, doc.getElementById('resultRank'));
    }
    last = d.info ? d : null;
    btn.hidden = !last;
    retry.classList.toggle('mm-btn--ghost', !!last);
    copySeq += 1; btn.classList.remove('is-copied'); btn._copyBase = '';
    if (last) { btn.innerHTML = root.PushChars.icon('mail') + '<span>' + (d.info.en ? 'Challenge a friend' : '친구에게 도전장 보내기') + '</span>'; }
    vs.hidden = !(last && d.dare > 0 && d.info.mode !== 'base');
    if (!vs.hidden) { vs.textContent = verdict(d.info.turns, d.dare, d.info.en); }
  });
})(typeof window !== 'undefined' ? window : this);
