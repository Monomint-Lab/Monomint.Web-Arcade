/* MonoMint · NO.21 고양이 상자 — 냥이 도감 12종 · 상자 테마 3종 · 데일리 연속 기록 */
(function () {
'use strict';
var DEX = 'mm.catbox.dex.v1', THEME = 'mm.catbox.theme.v1';
var SHAPE = {
  baby: [[0, 0], [1, 0]], diva: [[0, 0], [0, 1], [1, 1]], long: [[0, 0], [1, 0], [2, 0]],
  chonk: [[0, 0], [1, 0], [0, 1], [1, 1]], imp: [[0, 0], [1, 0], [2, 0], [1, 1]], wavy: [[0, 0], [1, 0], [1, 1], [2, 1]]
};
/* [id, 모양, 앉은 자리(없으면 모양 전체), 필요 마릿수, 이름 ko/en, 성격 ko/en, 조건 ko/en] */
var CATS = [
  ['baby', 'baby', '', 1, '아깽이', 'Kitten', '뭐든 처음이라 다 신기해요.', 'Everything is new and amazing.', '2칸 냥', '2-square cats'],
  ['diva', 'diva', '', 3, '삼색이', 'Calico', '사진은 왼쪽 얼굴만 허락해요.', 'Photos from the left side only.', '꺾인 냥', 'Bent cats'],
  ['long', 'long', '', 5, '치즈', 'Ginger', '어디까지가 몸인지 본인도 몰라요.', "Even it isn't sure where it ends.", '일자 냥', 'Straight cats'],
  ['chonk', 'chonk', '', 5, '뚱냥이', 'Chonk', '살이 아니라 털이라고 주장해요.', "Insists it's all fluff.", '네모 냥', 'Square cats'],
  ['imp', 'imp', '', 8, '까망이', 'Void', '컵을 보면 일단 밀어요.', 'Sees a cup, pushes the cup.', '갈래 냥', 'Branched cats'],
  ['wavy', 'wavy', '', 8, '액체냥', 'Liquid Cat', '담는 그릇이 곧 몸매예요.', 'Takes the shape of any container.', '물결 냥', 'Wavy cats'],
  ['baby_nook', 'baby', 'corner', 3, '구석 꼬물이', 'Nook Bean', '작은 몸으로 명당은 꼭 챙겨요.', 'Tiny, but always gets the best spot.', '아깽이를 구석에', 'Kittens in a corner'],
  ['chonk_bun', 'chonk', 'squish', 3, '만두냥', 'Dumpling', '꾹 눌릴수록 편안해해요.', 'The tighter the squeeze, the happier.', '뚱냥이를 한가운데', 'Chonks squeezed in the middle'],
  ['long_loaf', 'long', 'loaf', 3, '바게트냥', 'Baguette', '따끈한 바닥에서 발효 중이에요.', 'Proofing on the warm floor.', '치즈를 바닥에', 'Gingers on the floor'],
  ['diva_queen', 'diva', 'boss', 5, '여왕냥', 'Her Majesty', '내려다보지 않으면 잠이 안 와요.', "Can't nap unless looking down.", '삼색이를 맨 위에', 'Calicos at the top'],
  ['imp_lurk', 'imp', 'lean', 5, '벽 닌자', 'Wall Ninja', '들키지 않았다고 믿고 있어요.', 'Truly believes no one can see.', '까망이를 옆벽에', 'Voids on a side wall'],
  ['wavy_drip', 'wavy', 'corner', 3, '흘러냥', 'Melted', '구석에 고였다가 아침에 굳어요.', 'Pools in corners, sets by morning.', '최고 연속 3일 + 액체냥을 구석에', '3-day best streak + Liquid Cats in a corner']
];
/* [id, 이름 ko/en, 조건 ko/en] — 색은 style.css 의 body[data-theme] */
var THEMES = [
  ['parcel', '택배', 'Parcel', '기본', 'Default'],
  ['bento', '도시락', 'Bento', '연속 3일', '3-day streak'],
  ['carrier', '캐리어', 'Carrier', '연속 7일 또는 도감 8종', '7-day streak or 8 cats']
];

function read(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } }
function write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 저장 불가여도 진행 */ } }
var dex = read(DEX), pick = read(THEME).pick || 'parcel', log = null;
dex = { count: dex.count || {}, got: dex.got || {}, seen: Array.isArray(dex.seen) ? dex.seen : [] };

function en() { return !!window.MonoMintI18n && window.MonoMintI18n.lang === 'en'; }
function L(ko, e) { return en() ? e : ko; }
function $(id) { return document.getElementById(id); }
function best() { return log.streakInfo().best; }
function total() { return CATS.filter(function (c) { return dex.got[c[0]]; }).length; }
function open_(id) { return id === 'parcel' || (id === 'bento' && best() >= 3) || (id === 'carrier' && (best() >= 7 || total() >= 8)); }
function apply() { document.body.setAttribute('data-theme', open_(pick) ? pick : 'parcel'); }
function label() { $('dexBtn').textContent = L('도감 ', 'Cats ') + total() + '/' + CATS.length; }

/* 완성한 판만 센다. 같은 판(runKey)은 한 번. 새로 해금한 이름 목록을 돌려준다 */
function win(runKey, seated, day) {
  if (dex.seen.indexOf(runKey) >= 0) { return []; }
  dex.seen = dex.seen.concat(runKey).slice(-200);
  seated.forEach(function (c) {
    [c.kind, c.kind + ':' + c.mood].forEach(function (k) { dex.count[k] = (dex.count[k] || 0) + 1; });
  });
  var fresh = CATS.filter(function (c) {
    if (dex.got[c[0]] || have(c) < c[3] || (c[0] === 'wavy_drip' && best() < 3)) { return false; }
    dex.got[c[0]] = day;
    return true;
  });
  write(DEX, dex); apply(); label();
  return fresh.map(function (c) { return L(c[4], c[5]); });
}
function have(c) { return dex.count[c[2] ? c[1] + ':' + c[2] : c[1]] || 0; }

/* 첫 화면 1줄. 빠진 날 복구(광고)는 아직 없어 restorable 도 새로 시작으로 안내한다 */
function streakText() {
  var s = log.streakInfo();
  if (s.state === 'alive') { return L('연속 ' + s.count + '일 ✓', s.count + '-day streak ✓'); }
  if (s.state === 'atRisk') { return L('담으면 연속 ' + (s.count + 1) + '일', 'Pack for day ' + (s.count + 1)); }
  return s.best ? L('다시 1일부터', 'New streak today') : '';
}

function render() {
  var s = log.streakInfo(), now = document.body.getAttribute('data-theme');
  $('dexTitle').textContent = L('냥이 도감 ', 'Cat collection ') + total() + '/' + CATS.length;
  $('dexStreak').textContent = '🔥 ' + L('연속 ', 'Streak ') + (s.state === 'alive' || s.state === 'atRisk' ? s.count : 0) + L('일 · 최고 ', ' · Best ') + s.best + L('일', '');
  $('themes').innerHTML = THEMES.map(function (m) {
    var ok = open_(m[0]);
    return '<button type="button" data-theme-pick="' + m[0] + '" aria-pressed="' + (now === m[0]) + '"' + (ok ? '' : ' disabled') + '>' +
      L(m[1], m[2]) + (ok ? '' : '<small>🔒 ' + L(m[3], m[4]) + '</small>') + '</button>';
  }).join('');
  $('dexList').innerHTML = CATS.map(function (c) {
    var got = !!dex.got[c[0]], cells = SHAPE[c[1]];
    var w = Math.max.apply(null, cells.map(function (p) { return p[0]; })) + 1;
    var h = Math.max.apply(null, cells.map(function (p) { return p[1]; })) + 1;
    var art = '<svg viewBox="0 0 ' + w * 40 + ' ' + h * 40 + '" width="' + w * 20 + '" height="' + h * 20 + '" aria-hidden="true">' +
      window.CatChars.draw(cells, 40, window.CatChars.FUR[0], 0, c[2] || 'calm') + '</svg>';
    return '<li class="' + (got ? (c[2] ? 'rare' : '') : 'locked') + '">' + art + '<div><b>' + (got ? L(c[4], c[5]) : '???') + '</b><small>' +
      (got ? L(c[6], c[7]) : L(c[8], c[9]) + ' ' + Math.min(have(c), c[3]) + '/' + c[3]) + '</small></div></li>';
  }).join('');
  $('dexClose').textContent = L('닫기', 'Close');
}

function init(kitLog) {
  log = kitLog; apply(); label();
  $('dexBtn').addEventListener('click', function () { render(); $('dex').hidden = false; $('dexTitle').focus(); });
  $('dex').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) { return; }
    if (b.id === 'dexClose') { $('dex').hidden = true; $('dexBtn').focus(); return; }
    var id = b.getAttribute('data-theme-pick');
    if (id) { pick = id; write(THEME, { pick: id }); apply(); render(); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('dex').hidden = true; } });
  window.addEventListener('monomint:langchange', function () { label(); render(); });
}

window.CatMeta = { init: init, win: win, streakText: streakText };
}());
