/* MonoMint · NO.19 킹받는 퀸 — comfort.js v1.8.0
   편의 기능: 실수 방지 탭 · 색약 모드 · 기록 백업/불러오기 · "추측 필요 없음" 배지.
   i18n.js 바로 뒤, assets/i18n.js 앞에서 읽는다(문구를 MM_I18N에 더한다). 백업 함수는 순수 함수라 Node 테스트가 같은 파일을 쓴다. */
(function (root) {
  'use strict';

  var TEXT = {
    ko: {
      'cf.btn': '편의 설정',
      'cf.title': '편의 설정',
      'cf.cb': '색약 모드',
      'cf.cbNote': '구역마다 다른 무늬와 큰 기호, 굵은 경계선',
      'cf.safe': '안전 탭',
      'cf.safeNote': '빠르게 두 번 누르면 왕관이 놓이지 않아요. ×를 찍고 잠깐 뒤에 눌러야 해요',
      'cf.tooFast': '안전 탭: 잠깐 뒤에 한 번 더 누르면 왕관이에요',
      'cf.backup': '기록 백업',
      'cf.backupNote': '아래 코드를 보관했다가 다른 기기나 브라우저에 붙여 넣으세요',
      'cf.make': '백업 코드 만들기',
      'cf.copy': '코드 복사',
      'cf.copied': '백업 코드를 복사했어요',
      'cf.manual': '코드를 길게 눌러 직접 복사하세요',
      'cf.restore': '기록 불러오기',
      'cf.paste': '백업 코드 붙여 넣기',
      'cf.check': '불러오기',
      'cf.bad': '올바른 백업 코드가 아니에요. 전체를 빠짐없이 붙여 넣었는지 확인하세요',
      'cf.confirm': '이 기기의 퀸 기록을 지우고 코드의 기록으로 덮어써요. 되돌릴 수 없어요',
      'cf.overwrite': '덮어쓰기',
      'cf.fail': '저장에 실패해서 원래 기록을 그대로 두었어요',
      'cx.btn': '실수 취소 (판마다 1번)',
      'cx.done': '실수를 취소했어요. 이 판은 S 등급까지예요',
      'cx.used': '실수 취소 1번 씀',
      'cx.cap': '실수 취소를 쓴 판은 S 등급까지예요',
      'trust.badge': '✓ 추측 필요 없음 · 유일해',
      'trust.note': '모든 판은 정답이 하나뿐이고, 힌트와 같은 논리만으로 끝까지 풀려요. 찍지 않아도 돼요.',
      'first.stuck': '×로 안 되는 칸부터 지워 보세요. 막히면 힌트(첫 번은 무료)!',
      'btn.easyFirst': '쉬운 5×5부터'
    },
    en: {
      'cf.btn': 'Comfort settings',
      'cf.title': 'Comfort settings',
      'cf.cb': 'Color-blind mode',
      'cf.cbNote': 'A different pattern and a big symbol per region, with thick borders',
      'cf.safe': 'Safe tap',
      'cf.safeNote': 'A quick double tap won\'t place a crown. Mark ×, pause, then tap again',
      'cf.tooFast': 'Safe tap: pause a moment, then tap again for a crown',
      'cf.backup': 'Back up progress',
      'cf.backupNote': 'Keep this code and paste it on another device or browser',
      'cf.make': 'Make backup code',
      'cf.copy': 'Copy code',
      'cf.copied': 'Backup code copied',
      'cf.manual': 'Press and hold the code to copy it',
      'cf.restore': 'Restore progress',
      'cf.paste': 'Paste a backup code',
      'cf.check': 'Restore',
      'cf.bad': 'That is not a valid backup code. Check that you pasted all of it',
      'cf.confirm': 'This replaces the Queenraged records on this device with the ones in the code. It can\'t be undone',
      'cf.overwrite': 'Overwrite',
      'cf.fail': 'Couldn\'t save, so your old records were kept',
      'cx.btn': 'Cancel mistake (1 per board)',
      'cx.done': 'Mistake canceled. This board tops out at S rank',
      'cx.used': 'used 1 mistake cancel',
      'cx.cap': 'A board with a canceled mistake tops out at S rank',
      'trust.badge': '✓ No guessing · one solution',
      'trust.note': 'Every board has exactly one answer and can be finished with the same logic the hints use. No guessing needed.',
      'first.stuck': 'Start by marking × where a crown can\'t go. Stuck? Hint (first one free)!',
      'btn.easyFirst': 'Start with easy 5×5'
    }
  };
  if (root.MM_I18N) {
    ['ko', 'en'].forEach(function (l) { Object.keys(TEXT[l]).forEach(function (k) { root.MM_I18N[l][k] = TEXT[l][k]; }); });
  }

  /* ---------- 백업 코드 (순수 함수) ---------- */

  /* 퀸 기록의 이름 머리글. 뒤에 새로 생기는 키도 머리글만 같으면 함께 담긴다 */
  var PREFIXES = ['mm.kit.19-queenraged', 'mm.19-queenraged', 'mm.queen'];
  var HEAD = 'QR1.', MAX = 300000;
  function ours(k) {
    return PREFIXES.some(function (p) { return k === p || (k.indexOf(p) === 0 && /^[.:_-]/.test(k.slice(p.length))); });
  }
  function keysOf(ls) {
    var out = [], i, k;
    for (i = 0; i < ls.length; i++) { k = ls.key(i); if (k !== null && ours(k)) { out.push(k); } }
    return out.sort();
  }
  function sum(s) {
    var h = 2166136261, i;
    for (i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function b64(s) { return root.btoa(unescape(encodeURIComponent(s))); }
  function unb64(s) { return decodeURIComponent(escape(root.atob(s))); }

  function exportCode(ls) {
    var data = {};
    keysOf(ls).forEach(function (k) { data[k] = ls.getItem(k); });
    var body = b64(JSON.stringify({ app: '19-queenraged', data: data }));
    return HEAD + body + '.' + sum(body);
  }
  /* 올바르면 { 키: 값 }, 아니면 null. 우리 머리글이 아닌 키·글자가 아닌 값·깨진 기록은 통째로 거절 */
  function parseCode(code) {
    var s = String(code || '').replace(/\s+/g, ''), m, o, keys, i, v, j;
    if (s.length > MAX) { return null; }
    m = /^QR1\.([A-Za-z0-9+\/]+=*)\.([0-9a-f]{8})$/.exec(s);
    if (!m || sum(m[1]) !== m[2]) { return null; }
    try { o = JSON.parse(unb64(m[1])); } catch (e) { return null; }
    if (!o || o.app !== '19-queenraged' || !o.data || typeof o.data !== 'object' || Array.isArray(o.data)) { return null; }
    keys = Object.keys(o.data);
    if (!keys.length) { return null; }
    for (i = 0; i < keys.length; i++) {
      v = o.data[keys[i]];
      if (!ours(keys[i]) || typeof v !== 'string') { return null; }
      if (keys[i] === PREFIXES[0]) {
        try { j = JSON.parse(v); } catch (e) { return null; }
        if (!j || typeof j !== 'object' || Array.isArray(j)) { return null; }
      }
    }
    return o.data;
  }
  /* 퀸 기록만 바꿔 끼운다. 저장이 중간에 실패하면 원래대로 돌리고 false */
  function applyData(ls, data) {
    var old = {};
    keysOf(ls).forEach(function (k) { old[k] = ls.getItem(k); });
    function put(d) {
      keysOf(ls).forEach(function (k) { ls.removeItem(k); });
      Object.keys(d).forEach(function (k) { ls.setItem(k, d[k]); });
    }
    try { put(data); return true; } catch (e) {
      try { put(old); } catch (e2) { /* 더 할 수 있는 것이 없음 */ }
      return false;
    }
  }

  /* ---------- 설정 ---------- */

  var CB = 'mm.kit.19-queenraged.cb', SAFE = 'mm.kit.19-queenraged.safe';
  function flag(key) { try { return root.localStorage.getItem(key) === '1'; } catch (e) { return false; } }
  var mem = { cb: flag(CB), safe: flag(SAFE) };
  function setFlag(name, key, v) { mem[name] = v; try { root.localStorage.setItem(key, v ? '1' : '0'); } catch (e) { /* 이번 방문만 적용 */ } }

  /* ---------- 실수 방지 탭 ---------- */

  /* ×를 찍은 직후의 같은 칸 탭: 80ms 안은 손떨림(이중 터치)으로 늘 무시, 안전 탭이 켜져 있으면 500ms까지 */
  var BOUNCE = 80, SLOW = 500, markAt = {};
  function marked(r, c, now) { markAt[r + ',' + c] = now; }
  function blocks(r, c, state, now, safe) {
    var at = markAt[r + ',' + c];
    if (state !== 'mark' || at === undefined) { return false; }
    return now - at < (safe ? SLOW : BOUNCE);
  }

  /* ---------- 화면 ---------- */

  function el(id) { return root.document.getElementById(id); }
  function paintCb() { var b = el('board'); if (b) { b.parentNode.classList.toggle('q-cb', mem.cb); } }

  /* h: { t, get(r,c), say(msg), pause() } — game.js가 한 번 부른다 */
  function mount(h) {
    var doc = root.document, frame = el('board').parentNode, t = h.t;
    paintCb();
    frame.addEventListener('pointerdown', function (e) {
      var cell = e.target.closest && e.target.closest('.mmg-cell');
      if (!cell) { return; }
      var r = +cell.getAttribute('data-r'), c = +cell.getAttribute('data-c'), now = Date.now();
      if (!blocks(r, c, h.get(r, c), now, mem.safe)) { return; }
      e.stopPropagation(); e.preventDefault();
      if (mem.safe && now - markAt[r + ',' + c] >= BOUNCE) { h.say(t('cf.tooFast')); }
    }, true);

    var gear = doc.createElement('button');
    gear.type = 'button'; gear.id = 'cfBtn'; gear.className = 'icon-btn';
    gear.setAttribute('aria-label', t('cf.btn')); gear.setAttribute('data-i18n-aria-label', 'cf.btn');
    gear.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/></svg>';
    el('sndBtn').parentNode.insertBefore(gear, el('sndBtn'));
    gear.addEventListener('click', function () { h.pause(); open(t); });

    var row = doc.createElement('div');
    row.className = 'q-trust';
    row.innerHTML = '<button type="button" id="trustBtn" aria-expanded="false" data-i18n="trust.badge">' + t('trust.badge') + '</button>' +
      '<p id="trustNote" hidden data-i18n="trust.note">' + t('trust.note') + '</p>';
    /* 2.1.0: 한 화면 수납을 위해 추측 없음 배지를 꼬리말 링크 줄에 나란히 — 줄 높이는 그대로 */
    var links = doc.querySelector('.foot .mm-foot-links');
    if (links) { links.appendChild(row); } else { el('tools').parentNode.insertBefore(row, el('result')); }
    el('trustBtn').addEventListener('click', function () {
      var p = el('trustNote');
      p.hidden = !p.hidden;
      this.setAttribute('aria-expanded', p.hidden ? 'false' : 'true');
    });
  }

  function open(t) {
    var d = el('helpDlg');
    function sw(id, name) {
      return '<button type="button" class="q-set" id="' + id + '" aria-pressed="' + mem[name] + '"><span><b>' + t('cf.' + name) + '</b><small>' + t('cf.' + name + 'Note') + '</small></span><i class="switch" aria-hidden="true"></i></button>';
    }
    d.innerHTML = '<div class="q-sheet"><h2 id="helpTitle" tabindex="-1">' + t('cf.title') + '</h2>' + sw('cfCb', 'cb') + sw('cfSafe', 'safe') +
      '<h3>' + t('cf.backup') + '</h3><p class="q-note">' + t('cf.backupNote') + '</p>' +
      '<textarea class="q-code" id="cfOut" readonly rows="3" hidden aria-label="' + t('cf.backup') + '"></textarea>' +
      '<div class="q-btns"><button class="mm-btn mm-btn--ghost q-line" type="button" id="cfMake">' + t('cf.make') + '</button></div>' +
      '<h3>' + t('cf.restore') + '</h3>' +
      '<textarea class="q-code" id="cfIn" rows="3" spellcheck="false" autocomplete="off" placeholder="' + t('cf.paste') + '" aria-label="' + t('cf.paste') + '"></textarea>' +
      '<p class="q-say" id="cfMsg" role="status"></p>' +
      '<div class="q-btns"><button class="mm-btn mm-btn--ghost q-line" type="button" id="cfCheck">' + t('cf.check') + '</button>' +
      '<button class="mm-btn mm-btn--ghost q-line" type="button" id="cfGo" hidden>' + t('cf.overwrite') + '</button></div>' +
      '<div class="q-btns"><button class="mm-btn" type="button" id="cfClose">' + t('btn.shut') + '</button></div></div>';
    function toggle(id, name, key) {
      el(id).addEventListener('click', function () { setFlag(name, key, !mem[name]); this.setAttribute('aria-pressed', mem[name]); paintCb(); });
    }
    toggle('cfCb', 'cb', CB); toggle('cfSafe', 'safe', SAFE);
    var msg = el('cfMsg'), data = null;
    function say(k, cls) { msg.className = 'q-say ' + (cls || ''); msg.textContent = k ? t(k) : ''; }
    el('cfMake').addEventListener('click', function () {
      var out = el('cfOut'), code;
      try { code = exportCode(root.localStorage); } catch (e) { say('cf.fail', 'warn'); return; }
      out.value = code; out.hidden = false; this.textContent = t('cf.copy'); out.focus(); out.select();
      var nav = root.navigator;
      if (nav.clipboard && nav.clipboard.writeText) {
        nav.clipboard.writeText(code).then(function () { say('cf.copied', 'ok'); }, function () { say('cf.manual'); });
      } else { say('cf.manual'); }
    });
    el('cfIn').addEventListener('input', function () { data = null; el('cfGo').hidden = true; say(''); });
    el('cfCheck').addEventListener('click', function () {
      data = parseCode(el('cfIn').value);
      el('cfGo').hidden = !data;
      say(data ? 'cf.confirm' : 'cf.bad', 'warn');
    });
    el('cfGo').addEventListener('click', function () {
      if (!data) { return; }
      if (applyData(root.localStorage, data)) { root.location.reload(); } else { say('cf.fail', 'warn'); }
    });
    el('cfClose').addEventListener('click', function () { d.close(); });
    if (!d.open) { d.showModal(); }
    d.scrollTop = 0;
    d.querySelector('h2').focus({ preventScroll: true });
  }

  var Comfort = {
    mount: mount, marked: marked, blocks: blocks, paint: paintCb, reset: function () { markAt = {}; },
    exportCode: exportCode, parseCode: parseCode, applyData: applyData, ours: ours, TEXT: TEXT
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Comfort; }
  root.QueenComfort = Comfort;
})(typeof window !== 'undefined' ? window : globalThis);
