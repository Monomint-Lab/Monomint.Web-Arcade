/* MonoMint · NO.19 킹받는 퀸 — journey.js v1.9.0 「왕국 정복 여정」
   스테이지 지도(6왕국 × 12판) · 보스 여왕 · 별 1~3개 · 잠금 해제 · 결과 화면의 「다음 스테이지」.
   규칙은 engine.js 그대로이고, 보스 판은 하트·힌트·자동 × 만 조인다. 진행 기록은 game.js가 localStorage에 둔다.

   스테이지 목록은 고정 ID 목록이다(판이 늘어도 진행 기록이 밀리지 않는다).
   뽑은 방법: 데일리에 없는 360판을 difficulty()(engine.js 풀이기 결과)로 줄 세워 72곳을 고르게 뽑았다.
   tools/monomint/tests/queenraged_journey.test.js가 「데일리 아님 · 난이도 오름차순」을 다시 확인한다. */
(function (root) {
  'use strict';

  var PER = 12;
  var IDS = [
    'q5-0006', 'q5-0071', 'q5-0087', 'q5-0097', 'q5-0113', 'q5-0007', 'q5-0012', 'q5-0085', 'q5-0120', 'q5-0077', 'q5-0096', 'q5-0121',
    'q5-0117', 'q5-0112', 'q6-0113', 'q6-0122', 'q6-0138', 'q6-0146', 'q6-0159', 'q6-0171', 'q6-0178', 'q6-0184', 'q6-0192', 'q6-0204',
    'q6-0151', 'q6-0148', 'q6-0010', 'q6-0140', 'q6-0201', 'q6-0127', 'q6-0163', 'q6-0200', 'q6-0165', 'q7-0116', 'q7-0123', 'q7-0128',
    'q7-0138', 'q7-0147', 'q7-0153', 'q7-0167', 'q7-0177', 'q7-0183', 'q7-0192', 'q6-0180', 'q6-0161', 'q7-0162', 'q5-0082', 'q7-0134',
    'q6-0166', 'q7-0165', 'q6-0158', 'q7-0133', 'q7-0196', 'q8-0124', 'q8-0137', 'q8-0148', 'q8-0165', 'q8-0180', 'q7-0155', 'q8-0114',
    'q8-0145', 'q8-0161', 'q8-0182', 'q8-0157', 'q8-0150', 'q8-0142', 'q8-0115', 'q8-0013', 'q8-0176', 'q8-0133', 'q6-0137', 'q8-0012'
  ];

  /* face: [얼굴색, 옷·왕관 강조색, 눈 모양, 입 모양] */
  var CHAPTERS = [
    { color: '#9fd486', face: ['#ffd9b8', '#e8689a', 'sleepy', 'yawn'], rule: { hearts: 2 },
      ko: { land: '꽃잠 들판', boss: '하품 여왕', intro: '하암… 2번 틀리기 전에 끝내 줄래?', miss: '하암, 슬슬 지루해지려고 해.', beaten: '…방금 눈 떴는데 벌써 졌어?' },
      en: { land: 'Napping Meadow', boss: 'Queen Yawnabel', intro: 'Yaaawn… wrap it up before you slip twice, \'kay?', miss: 'Yaaawn… you\'re boring me.', beaten: '…I just opened my eyes and I lost?' } },
    { color: '#ffd36b', face: ['#f2b98a', '#c9721f', 'wide', 'grin'], rule: { hearts: 2 },
      ko: { land: '모래시계 사막', boss: '재촉 여왕', intro: '아직? 아직?? 아직이냐고!', miss: '똑딱똑딱, 그 시간에 틀리기야?', beaten: '치, 모래시계를 거꾸로 놨네!' },
      en: { land: 'Hourglass Dunes', boss: 'Queen Hurrydot', intro: 'Done yet? Yet? I said, done YET?!', miss: 'Tick tock. All that time and still wrong?', beaten: 'Hmph. Someone flipped my hourglass!' } },
    { color: '#c0a47c', face: ['#e9c9a0', '#8a4fb0', 'side', 'smirk'], rule: { hearts: 3, noAuto: true },
      ko: { land: '버섯 수다 늪', boss: '참견 여왕', intro: '자동 ×는 압수! 내가 지켜볼게 ㅋ', miss: '어머어머, 거기 둔 거 다 소문낼 거야 ㅋ', beaten: '흥, 혼자서도 잘하네? 소문은 안 낼게 ㅋ' },
      en: { land: 'Gossip Marsh', boss: 'Queen Nosyweed', intro: 'Auto × is confiscated! And I\'ll be watching~', miss: 'Oh my. Everyone\'s going to hear about that move.', beaten: 'Fine, you manage alone. I\'ll keep it quiet. Maybe.' } },
    { color: '#8fc3f0', face: ['#e4eefc', '#3f7fc4', 'closed', 'flat'], rule: { hearts: 2, noAuto: true },
      ko: { land: '거울 얼음성', boss: '시치미 여왕', intro: '자동 ×? 그런 거 처음 듣는데?', miss: '난 아무것도 안 했거든? 네가 틀린 거야.', beaten: '진 게 아니라 져 준 거야. 아마도 ㅋ' },
      en: { land: 'Mirror Ice Keep', boss: 'Queen Shrugelle', intro: 'Auto ×? Never heard of such a thing.', miss: 'I did nothing! That mistake is all yours.', beaten: 'I didn\'t lose — I let you win. Probably.' } },
    { color: '#cdaaf0', face: ['#ffcfae', '#2f8f86', 'wink', 'grin'], rule: { hearts: 2, noHint: true },
      ko: { land: '뜬구름 항구', boss: '허풍 여왕', intro: '힌트 없이 날 이긴 사람이 만 명뿐이거든!', miss: '내가 눈 감고 둬도 그것보단 낫겠다!', beaten: '만 한 번째라니… 다시 세어 봐야겠네.' },
      en: { land: 'Pufftop Harbor', boss: 'Queen Blusterby', intro: 'Only ten thousand people have ever beaten me without hints!', miss: 'I could do better with my eyes shut!', beaten: 'Number ten thousand and one… I need a recount.' } },
    { color: '#ff9e8a', face: ['#ffd9b8', '#c93a27', 'angry', 'smirk'], rule: { hearts: 1, noHint: true },
      ko: { land: '별왕관 궁전', boss: '킹받네 대여왕', intro: '하트 하나, 힌트 없음. 울어도 안 봐줄 거야.', miss: '푸핫! 그걸 노렸던 거야?', beaten: '아 진짜 킹받네!! …이 왕관, 가질래?' },
      en: { land: 'Starcrown Palace', boss: 'Empress Grrrace', intro: 'One heart. No hints. Cry all you like.', miss: 'Ha! Was that your master plan?', beaten: 'Ugh, I am SO mad!! …Fine. Take the crown.' } }
  ];

  var TEXT = {
    ko: {
      title: '왕국 정복 여정', entry: '왕국 정복 여정', go: '이어서 도전 · {s}', again: '처음부터 다시 도전 · {s}', close: '닫기', total: '별 {a}/{b}',
      chapter: '{n}장 · {land}', boss: '보스', stage: '스테이지 {s}', locked: '잠김', cleared: '별 {n}개', now: '지금 차례',
      hook: '{s} · ★3: 실수·힌트 없이 {time} 안에', hookBoss: '보스 {s} {boss} · 하트 {h}개', board: '여정 {s}',
      twistHearts: '하트 {h}개', twistHint: '힌트 봉인', twistAuto: '자동 × 압수', hintOff: '힌트 봉인',
      win: '{s} 정복!', winBoss: '{boss} 격파!', winAll: '모든 왕국 정복!',
      c1: '클리어', c2: '실수·힌트 0', c3: '{time} 안에', stars: '별 3개 중 {n}개',
      next: '다음 스테이지 ▶ {s}', retry: '다시 도전', map: '지도 보기', newLand: '새 왕국 열림! {land}', left: '{boss}까지 {n}판'
    },
    en: {
      title: 'Kingdom Conquest', entry: 'Kingdom Conquest', go: 'Continue · {s}', again: 'Play again from {s}', close: 'Close', total: '{a}/{b} stars',
      chapter: 'Ch. {n} · {land}', boss: 'Boss', stage: 'Stage {s}', locked: 'locked', cleared: '{n} stars', now: 'up next',
      hook: '{s} · ★3: no misses, no hints, under {time}', hookBoss: 'Boss {s} {boss} · {h}♥', board: 'Journey {s}',
      twistHearts: '{h}♥ only', twistHint: 'no hints', twistAuto: 'no auto ×', hintOff: 'No hints',
      win: '{s} conquered!', winBoss: '{boss} defeated!', winAll: 'All kingdoms conquered!',
      c1: 'Cleared', c2: 'No misses or hints', c3: 'Under {time}', stars: '{n} of 3 stars',
      next: 'Next stage ▶ {s}', retry: 'Retry', map: 'Map', newLand: 'New kingdom unlocked: {land}', left: '{n} to {boss}'
    }
  };

  function txt(lang, key, vars) {
    var s = (TEXT[lang] || TEXT.ko)[key] || key;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return !vars || vars[k] == null ? m : String(vars[k]); });
  }

  var STAGES = IDS.map(function (id, i) {
    var ch = Math.floor(i / PER), idx = i % PER;
    return { no: i + 1, ch: ch, idx: idx, id: id, boss: idx === PER - 1, label: (ch + 1) + '-' + (idx + 1) };
  });
  function stage(no) { return STAGES[no - 1] || null; }
  function chapter(st, lang) { var c = CHAPTERS[st.ch]; return c[lang] || c.ko; }

  /* 판 조건. 보스만 다르고, 퍼즐 규칙 자체는 바꾸지 않는다 */
  function rules(st) {
    var r = st.boss ? CHAPTERS[st.ch].rule : {};
    return { hearts: r.hearts || 3, noHint: !!r.noHint, noAuto: !!r.noAuto, boss: st.boss };
  }

  /* 난이도: 크기가 가장 크고, 그다음 「가둠(R2)」·「미리 보기(R3)」 횟수, 첫 왕관 전에 해야 하는 × 수, 한 칸짜리 구역이 적을수록 어렵다 */
  function difficulty(puzzle, E) {
    var r2 = 0, r3 = 0, open = 0, placed = false, count = {}, singles = 0;
    E.hintsFromEmpty(puzzle.regions).forEach(function (s) {
      if (s[0] === 'R2') { r2 += 1; }
      if (s[0] === 'R3') { r3 += 1; }
      if (s[1] === 'place') { placed = true; } else if (!placed) { open += 1; }
    });
    puzzle.regions.join('').split('').forEach(function (ch) { count[ch] = (count[ch] || 0) + 1; });
    Object.keys(count).forEach(function (k) { if (count[k] === 1) { singles += 1; } });
    return 10 * (puzzle.size - 5) + 2 * r2 + 3 * r3 + open + (2 - Math.min(singles, 2)) * 1.5;
  }

  /* 별 3개의 목표 시간(초): 등급 목표의 2배 */
  var TIME = { 5: 60, 6: 120, 7: 240, 8: 360 };
  /* 실수 취소를 쓴 판은 「실수 0」 별을 주지 않는다 */
  function starMarks(res, size) {
    var marks = [true, res.mistakes === 0 && res.hints === 0 && !res.canceled, res.time <= TIME[size]];
    return { marks: marks, n: marks.filter(Boolean).length };
  }

  /* 지도에서 지금 풀던 판을 다시 고르면 처음부터가 아니라 이어서 */
  function resumes(run, st) { return run.mode === 'journey' && !run.over && !!run.stage && run.stage.no === st.no; }

  /* ---------- 진행 기록: { s: { 번호: { st: 최고 별, t: 최고 시간 } } } ---------- */

  function clean(raw) {
    var out = { s: {} };
    if (raw && typeof raw === 'object' && raw.s && typeof raw.s === 'object') {
      STAGES.forEach(function (x) {
        var v = raw.s[x.no];
        if (v && v.st >= 1 && v.st <= 3) { out.s[x.no] = { st: Math.floor(v.st), t: v.t >= 0 ? v.t : 0 }; }
      });
    }
    return out;
  }
  /* 앞 판을 깨야 열린다 */
  function unlocked(pr, no) { return no === 1 || !!pr.s[no - 1] || !!pr.s[no]; }
  /* 처음으로 안 깬 판. 다 깼으면 별 3개가 아닌 첫 판, 그것도 없으면 1번 */
  function current(pr) {
    var a = STAGES.filter(function (x) { return !pr.s[x.no]; })[0] ||
      STAGES.filter(function (x) { return pr.s[x.no].st < 3; })[0];
    return a || STAGES[0];
  }
  function total(pr) { return Object.keys(pr.s).reduce(function (n, k) { return n + pr.s[k].st; }, 0); }
  function record(pr, no, stars, time) {
    var old = pr.s[no], out = clean(pr);
    out.s[no] = { st: Math.max(stars, old ? old.st : 0), t: old ? Math.min(time, old.t) : time };
    return out;
  }

  /* ---------- 화면 ---------- */

  var EYES = {
    sleepy: '<path d="M17 30q4 3 8 0M39 30q4 3 8 0"/>', wide: '<circle cx="21" cy="30" r="3.4" fill="#2b1d12"/><circle cx="43" cy="30" r="3.4" fill="#2b1d12"/><path d="M16 23l9-3M48 23l-9-3"/>',
    side: '<path d="M17 28h9M38 28h9"/><circle cx="24" cy="31" r="2.4" fill="#2b1d12"/><circle cx="45" cy="31" r="2.4" fill="#2b1d12"/>', closed: '<path d="M17 30h8M39 30h8"/>',
    wink: '<circle cx="21" cy="30" r="3" fill="#2b1d12"/><path d="M39 31q4-5 8 0"/>', angry: '<path d="M16 24l10 5M48 24l-10 5"/><circle cx="22" cy="32" r="2.6" fill="#2b1d12"/><circle cx="42" cy="32" r="2.6" fill="#2b1d12"/>'
  };
  var MOUTH = {
    yawn: '<ellipse cx="32" cy="45" rx="4.500" ry="6" fill="#7a2418"/>', grin: '<path d="M22 42q10 12 20 0z" fill="#fff"/>',
    smirk: '<path d="M23 45q10 5 19-4"/>', flat: '<path d="M25 45h14"/>'
  };
  /* mood(라이브 HUD 1.11.0): 장마다 얼굴은 그대로 두고 눈·입만 바꾼다. 없으면 그 장의 기본 표정 */
  var MOODS = { hesitate: ['sleepy', 'flat'], place: [null, 'yawn'], combo: ['wide', 'yawn'], miss: [null, 'grin'], danger: ['side', 'smirk'], win: ['closed', 'flat'] };
  function faceSvg(ch, mood) {
    var f = CHAPTERS[ch].face.slice(), m = MOODS[mood];
    if (m) { f[2] = m[0] || f[2]; f[3] = m[1] || f[3]; }
    return '<svg class="jy-face" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
      '<circle cx="32" cy="36" r="24" fill="' + f[0] + '" stroke="#3a2410" stroke-width="2.4"/>' +
      '<path d="M15 17L13 3l11 7 8-9 8 9 11-7-2 14q-17-6-34 0z" fill="#ffd21f" stroke="#3a2410" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<circle cx="32" cy="11" r="2.6" fill="' + f[1] + '"/><circle cx="15" cy="40" r="3.4" fill="' + f[1] + '" opacity=".45"/><circle cx="49" cy="40" r="3.4" fill="' + f[1] + '" opacity=".45"/>' +
      '<g fill="none" stroke="#2b1d12" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + EYES[f[2]] + MOUTH[f[3]] + '</g></svg>';
  }
  function starsHtml(marks) {
    return marks.map(function (on) { return '<i class="' + (on ? 'on' : '') + '">★</i>'; }).join('');
  }
  function fmt(sec) { return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  function twists(st, lang) {
    var r = rules(st), out = [];
    if (r.hearts < 3) { out.push(txt(lang, 'twistHearts', { h: r.hearts })); }
    if (r.noHint) { out.push(txt(lang, 'twistHint')); }
    if (r.noAuto) { out.push(txt(lang, 'twistAuto')); }
    return out.join(' · ');
  }

  function renderEntry(btn, pr, lang, crown) {
    var cur = current(pr);
    btn.innerHTML = crown + '<span class="jy-entry-name">' + txt(lang, 'entry') + '</span><span class="jy-entry-at">' + cur.label + ' ▶</span>';
    btn.setAttribute('aria-label', txt(lang, 'entry') + ', ' + txt(lang, 'go', { s: cur.label }));
  }

  /* onPick(stage) · onClose() */
  function openMap(pr, lang, onPick, onClose) {
    var doc = root.document, d = doc.getElementById('jyDlg'), cur = current(pr);
    if (!d) {
      d = doc.createElement('dialog');
      d.id = 'jyDlg'; d.className = 'q-dlg jy-dlg'; d.setAttribute('aria-labelledby', 'jyTitle');
      doc.body.appendChild(d);
    }
    var all = STAGES.every(function (x) { return pr.s[x.no]; });
    var html = '<div class="jy-head"><div><h2 id="jyTitle" tabindex="-1">' + txt(lang, 'title') + '</h2>' +
      '<p>★ ' + txt(lang, 'total', { a: total(pr), b: STAGES.length * 3 }) + '</p></div>' +
      '<button type="button" class="jy-x" data-jy="close" aria-label="' + txt(lang, 'close') + '">✕</button></div>' +
      '<div class="jy-scroll">';
    CHAPTERS.forEach(function (c, ci) {
      var w = c[lang] || c.ko, list = STAGES.slice(ci * PER, ci * PER + PER), open = unlocked(pr, list[0].no), boss = list[PER - 1];
      html += '<section class="jy-land' + (open ? '' : ' jy-land--off') + '" style="--jy:' + c.color + '">' +
        '<div class="jy-queen">' + faceSvg(ci) + '<div><h3>' + txt(lang, 'chapter', { n: ci + 1, land: w.land }) + '</h3>' +
        '<p><b>' + w.boss + '</b> ' + (open ? '“' + (pr.s[boss.no] ? w.beaten : w.intro) + '”' : txt(lang, 'locked')) + '</p>' +
        '<p class="jy-twist">' + txt(lang, 'boss') + ': ' + twists(boss, lang) + '</p></div></div><ol class="jy-path">';
      list.forEach(function (st) {
        var done = pr.s[st.no], ok = unlocked(pr, st.no), now = st.no === cur.no;
        var row = Math.floor(st.idx / 4), col = st.idx % 4;   /* 지그재그: 홀수 줄은 오른쪽에서 왼쪽으로 */
        var label = txt(lang, 'stage', { s: st.label }) + (st.boss ? ', ' + txt(lang, 'boss') : '') + ', ' +
          (done ? txt(lang, 'cleared', { n: done.st }) : ok ? txt(lang, 'now') : txt(lang, 'locked'));
        html += '<li style="grid-row:' + (row + 1) + ';grid-column:' + ((row % 2 ? 3 - col : col) + 1) + '">' +
          '<button type="button" data-no="' + st.no + '" class="jy-node' + (done ? ' done' : '') + (st.boss ? ' boss' : '') + (now ? ' now' : '') + '"' +
          (ok ? '' : ' disabled') + ' aria-label="' + label + '"><b>' + (st.boss ? '♛' : st.idx + 1) + '</b>' +
          '<span class="jy-stars" aria-hidden="true">' + (done ? starsHtml([done.st > 0, done.st > 1, done.st > 2]) : ok ? '' : '🔒') + '</span></button></li>';
      });
      html += '</ol></section>';
    });
    html += '</div><div class="jy-foot"><button type="button" class="mm-btn" data-no="' + cur.no + '">' + txt(lang, all ? 'again' : 'go', { s: cur.label }) + '</button></div>';
    d.innerHTML = html;
    d.onclick = function (e) {
      var b = e.target.closest('button');
      if (e.target === d || (b && b.getAttribute('data-jy') === 'close')) { d.close(); return; }
      if (b && b.hasAttribute('data-no') && !b.disabled) { d.onclose = null; d.close(); onPick(stage(+b.getAttribute('data-no'))); }
    };
    d.onclose = onClose || null;
    d.showModal();
    d.querySelector('h2').focus({ preventScroll: true });
    var at = d.querySelector('.jy-node.now'), box = d.querySelector('.jy-scroll');
    if (at && box) { box.scrollTop = at.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2; }
  }

  /* 결과 화면 블록. o: { stage, res:{time,mistakes,hints}, size, firstClear, lang, onNext(stage), onRetry(), onMap() } */
  function renderResult(box, o) {
    var st = o.stage, lang = o.lang, w = chapter(st, lang), got = starMarks(o.res, o.size), next = stage(st.no + 1);
    var note = '';
    if (st.boss) { note = w.boss + ': “' + w.beaten + '”'; }
    else { note = txt(lang, 'left', { boss: w.boss, n: PER - 1 - st.idx }); }
    var land = st.boss && next && o.firstClear ? txt(lang, 'newLand', { land: chapter(next, lang).land }) : '';
    var labels = [txt(lang, 'c1'), txt(lang, 'c2'), txt(lang, 'c3', { time: fmt(TIME[o.size]) })];
    box.innerHTML = '<p class="jy-big" role="img" aria-label="' + txt(lang, 'stars', { n: got.n }) + '">' + starsHtml([got.n > 0, got.n > 1, got.n > 2]) + '</p>' +
      '<ul class="jy-conds">' + labels.map(function (l, i) { return '<li class="' + (got.marks[i] ? 'on' : '') + '">' + (got.marks[i] ? '✓' : '✗') + ' ' + l + '</li>'; }).join('') + '</ul>' +
      '<div class="jy-note' + (st.boss ? ' jy-note--boss' : '') + '">' + faceSvg(st.ch) + '<p>' + note + (land ? '<br><b>' + land + '</b>' : '') + '</p></div>' +
      (next ? '<button type="button" class="mm-btn jy-next" data-jy="next">' + txt(lang, 'next', { s: next.label }) + '</button>' : '<p class="jy-all">' + txt(lang, 'winAll') + '</p>') +
      '<div class="jy-row"><button type="button" class="mm-btn mm-btn--ghost" data-jy="retry">' + txt(lang, 'retry') + '</button>' +
      '<button type="button" class="mm-btn mm-btn--ghost" data-jy="map">' + txt(lang, 'map') + '</button></div>';
    box.onclick = function (e) {
      var b = e.target.closest('button'), k = b && b.getAttribute('data-jy');
      if (k === 'next') { o.onNext(next); }
      if (k === 'retry') { o.onRetry(); }
      if (k === 'map') { o.onMap(); }
    };
    box.hidden = false;
  }

  var Journey = {
    PER: PER, STAGES: STAGES, CHAPTERS: CHAPTERS, TEXT: TEXT, TIME: TIME, txt: txt, stage: stage, chapter: chapter, rules: rules,
    difficulty: difficulty, starMarks: starMarks, resumes: resumes, clean: clean, unlocked: unlocked, current: current, total: total, record: record,
    renderEntry: renderEntry, openMap: openMap, renderResult: renderResult, faceSvg: faceSvg
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Journey; }
  root.QueenJourney = Journey;
})(typeof window !== 'undefined' ? window : globalThis);
