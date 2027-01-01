/* MonoMint · NO.19 킹받는 퀸 — habit.js v1.8.0 (재방문)
   도장 달력 · 연속 기록 칭호 · 내 통계 · 오늘의 3가지 임무 · 내일 미리보기.
   연속 일수는 새로 세지 않는다: assets/mm-kit.js 의 log.streakInfo 를 그대로 읽는다.
   힌트 보상도 game.js 의 힌트 저금통(최대 3개)에 넣는다. 저금통이 차 있으면 owed 에 두었다가 자리가 나면 넣는다.
   날짜는 모두 한국 시간 날짜 키(YYYY-MM-DD). 위쪽은 순수 함수(Node 테스트 대상), 아래쪽만 화면을 만진다. */
(function (root) {
  'use strict';

  var KEY = 'mm.kit.19-queenraged.habit';
  var MILESTONES = [{ d: 3, r: 1 }, { d: 7, r: 1 }, { d: 14, r: 2 }, { d: 30, r: 3 }, { d: 100, r: 3 }];
  var POOL = ['nohint', 'clean', 'practice', 'fast', 'two', 'arch'];
  var QUEST_REWARD = 1;
  var WEEK_KEEP = 21;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function addDays(key, n) {
    var d = new Date(Date.parse(key + 'T00:00:00Z') + n * 86400000);
    return d.toISOString().slice(0, 10);
  }

  /* ---------- 기록 ---------- */

  function count(v) { return typeof v === 'number' && v > 0 && isFinite(v) ? Math.floor(v) : 0; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function normalize(raw) {
    var d = obj(raw);
    /* 깨진 통계 칸은 버린다: 하나라도 남으면 결과 화면이 멈춘다 */
    var sizes = {};
    Object.keys(obj(d.sizes)).forEach(function (k) {
      var a = obj(d.sizes[k]);
      if (count(a.n) && isFinite(a.sum)) { sizes[k] = a; }
    });
    return { v: 1, days: obj(d.days), sizes: sizes, wk: obj(d.wk), q: obj(d.q), claimed: obj(d.claimed), owed: count(d.owed) };
  }

  function addSize(s, size, time, hints) {
    if (!size) { return; }
    var a = s.sizes[size] || { n: 0, sum: 0, best: null, nh: 0 };
    a.n += 1; a.sum += time;
    if (a.best === null || time < a.best) { a.best = time; }
    if (!hints) { a.nh += 1; }
    s.sizes[size] = a;
  }
  function addWeek(s, date) {
    s.wk[date] = count(s.wk[date]) + 1;
    Object.keys(s.wk).sort().slice(0, -WEEK_KEEP).forEach(function (k) { delete s.wk[k]; });
  }

  /* 이 기능이 생기기 전의 기록(mm-kit 의 데일리, 지난 판 저장)을 한 번씩만 옮긴다. 이미 있는 날짜는 건너뛴다 */
  function merge(s, daily, arch, sizeOf) {
    var changed = false;
    function take(map, kind) {
      Object.keys(obj(map)).forEach(function (date) {
        var x = map[date], size = sizeOf ? sizeOf(date) : null;
        if (!DATE_RE.test(date) || !x || !isFinite(x.time) || s.days[date] || !size) { return; }
        s.days[date] = kind;
        addSize(s, size, x.time, x.hints);
        addWeek(s, date);
        changed = true;
      });
    }
    take(daily, 'on');
    /* 지난 판 저장에는 힌트 수가 없어서 '힌트 없이'로 세지 않는다 */
    var late = {};
    Object.keys(obj(arch)).forEach(function (k) { var x = arch[k]; if (x) { late[k] = { time: x.time, hints: 1 }; } });
    take(late, 'late');
    return changed;
  }

  /* 한 판 끝. ev: { mode, date(오늘), puzzleDate(지난 판), size, time, hints, mistakes, goal } */
  function record(s, ev) {
    var date = ev.date;
    if (ev.mode === 'daily') {
      if (s.days[date] === 'on') { return false; }
      s.days[date] = 'on';
    } else if (ev.mode === 'archive' && ev.puzzleDate && !s.days[ev.puzzleDate]) {
      s.days[ev.puzzleDate] = 'late';
    }
    addSize(s, ev.size, ev.time, ev.hints);
    addWeek(s, date);
    if (!s.q.date || date >= s.q.date) {
      if (s.q.date !== date) { s.q = { date: date }; }
      var q = s.q;
      q.games = count(q.games) + 1;
      if (!ev.hints) { q.nohint = 1; }
      if (!ev.mistakes) { q.clean = 1; }
      if (ev.mode === 'practice') { q.practice = 1; }
      if (ev.mode === 'archive') { q.arch = 1; }
      if (ev.goal && ev.time <= ev.goal) { q.fast = 1; }
    }
    return true;
  }

  /* ---------- 오늘의 3가지 임무 ---------- */

  /* 첫 번째는 늘 오늘 판, 나머지 둘은 날짜로 정해진다(기기가 달라도 같고, 내일 것도 미리 보인다) */
  function questsFor(date) {
    var h = 2166136261, i;
    for (i = 0; i < date.length; i++) { h = Math.imul(h ^ date.charCodeAt(i), 16777619) >>> 0; }
    var rest = POOL.slice(), out = ['daily'];
    out.push(rest.splice(h % rest.length, 1)[0]);
    out.push(rest.splice((h >>> 8) % rest.length, 1)[0]);
    return out;
  }
  function questStatus(s, date) {
    var q = s.q.date === date ? s.q : {};
    return questsFor(date).map(function (id) {
      var done = id === 'daily' ? s.days[date] === 'on' : id === 'two' ? count(q.games) >= 2 : !!q[id];
      return { id: id, done: done };
    });
  }

  /* ---------- 칭호 · 보상 ---------- */

  /* 새로 얻은 것만 돌려주고 보상은 owed 에 쌓는다. 두 번 불러도 한 번만 */
  function settle(s, date, bestStreak) {
    var news = [];
    MILESTONES.forEach(function (m) {
      if (bestStreak >= m.d && !s.claimed[m.d]) {
        s.claimed[m.d] = date; s.owed += m.r;
        news.push({ type: 'title', d: m.d, r: m.r });
      }
    });
    if (questStatus(s, date).every(function (x) { return x.done; })) {
      if (s.q.date !== date) { s.q = { date: date }; }
      if (!s.q.paid) {
        s.q.paid = 1; s.owed += QUEST_REWARD;
        news.push({ type: 'quests', r: QUEST_REWARD });
      }
    }
    return news;
  }
  function pay(s, bankAdd) {
    if (!s.owed || !bankAdd) { return 0; }
    var got = count(bankAdd(s.owed));
    s.owed = Math.max(0, s.owed - got);
    return got;
  }
  function titleDays(s) {
    var top = 0;
    MILESTONES.forEach(function (m) { if (s.claimed[m.d]) { top = m.d; } });
    return top;
  }
  function nextMilestone(s, streak) {
    return MILESTONES.filter(function (m) { return !s.claimed[m.d] && m.d > streak; })[0] || null;
  }

  /* ---------- 통계 · 달력 ---------- */

  function totals(s) {
    var out = { n: 0, nh: 0 };
    Object.keys(s.sizes).forEach(function (k) { out.n += count(s.sizes[k].n); out.nh += count(s.sizes[k].nh); });
    return out;
  }
  function week(s, today) {
    var days = [], now = 0, before = 0, i;
    for (i = 13; i >= 0; i--) {
      var d = addDays(today, -i), n = count(s.wk[d]);
      if (i < 7) { days.push({ date: d, n: n }); now += n; } else { before += n; }
    }
    return { days: days, now: now, before: before };
  }
  /* ym: 'YYYY-MM'. 일요일부터 시작하는 칸, 빈 칸은 null */
  function monthCells(ym) {
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7), out = [], i;
    var first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), len = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (i = 0; i < first; i++) { out.push(null); }
    for (i = 1; i <= len; i++) { out.push(ym + '-' + (i < 10 ? '0' : '') + i); }
    return out;
  }
  function shiftMonth(ym, n) {
    var d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1));
    return d.toISOString().slice(0, 7);
  }

  /* ---------- 문구 (이 파일에만) ---------- */

  var TXT = {
    ko: {
      open: '내 기록', title: '내 기록', close: '닫기', streak: '연속 {n}일', best: '최고 {n}일', noTitle: '칭호 없음 · 3일 연속하면 첫 칭호!',
      prev: '이전 달', next: '다음 달', ym: '{y}년 {m}월', dows: '일,월,화,수,목,금,토',
      legend: '꽉 찬 도장 = 그날 푼 판 · 점선 도장 = 나중에 다시 푼 판', onDay: '{d}일 도장', lateDay: '{d}일 다시 푼 도장', today: '오늘',
      s0: '눈꽃', s1: '벚꽃', s2: '햇님', s3: '단풍', stamp: '{m}월의 {s} 도장 {n}개',
      titles: '연속 기록 칭호', t3: '작심삼일 파괴자', t7: '일주일 근위병', t14: '보름 재상', t30: '한 달 폐하', t100: '백일 황제',
      need: '{d}일 연속 · 힌트 {r}개', got: '획득',
      quests: '오늘의 3가지 임무', questsTom: '내일의 임무', questReward: '셋 다 하면 힌트 {r}개!',
      daily: '오늘 판 풀기', nohint: '힌트 없이 한 판', clean: '실수 없이 한 판', practice: '난이도 판 한 판', fast: '목표 시간 안에 한 판', two: '두 판 풀기', arch: '지난 판 한 판',
      done: '완료', todo: '아직',
      stats: '내 통계', played: '푼 판 {n}', nh: '힌트 없이 {n}', size: '판', cnt: '횟수', bestT: '최고', avgT: '평균', noStats: '한 판 풀면 여기에 쌓여!',
      weekly: '최근 7일', weekly2: '최근 7일 {a}판 · 그 전 7일 {b}판',
      tomorrow: '내일 오면 …', tomBoard: '{n}×{n} 새 판 · 목표 {g}', tomPlain: '새 퍼즐 한 판', tomStamp: '{s} 도장 하나 더',
      tomTitle: '연속 {d}일 → 「{t}」 + 힌트 {r}개', tomFar: '「{t}」까지 {n}일',
      newTitle: '새 칭호 「{t}」! 힌트 {r}개 받았어 ㅋ', newQuests: '임무 3개 완료! 힌트 {r}개 받았어 ㅋ', owed: '힌트 {n}개는 저금통에 자리 나면 들어갈게!', bank: '힌트 저금 {n}/3', stampNow: '오늘 도장 쾅!',
      sec: '{n}초', min: '{n}분'
    },
    en: {
      open: 'My record', title: 'My record', close: 'Close', streak: '{n}-day streak', best: 'best {n}', noTitle: 'No title yet · your first comes at a 3-day streak!',
      prev: 'Previous month', next: 'Next month', ym: '{mon} {y}', dows: 'Su,Mo,Tu,We,Th,Fr,Sa',
      legend: 'Solid stamp = solved that day · dashed = solved later', onDay: 'Day {d}, stamped', lateDay: 'Day {d}, solved later', today: 'today',
      s0: 'snow', s1: 'blossom', s2: 'sun', s3: 'leaf', stamp: '{n} {s} stamps in {mon}',
      titles: 'Streak titles', t3: 'Three-Day Breaker', t7: 'Week Guard', t14: 'Fortnight Chancellor', t30: 'Monthly Majesty', t100: 'Hundred-Day Emperor',
      need: '{d} days · {r} hint(s)', got: 'Earned',
      quests: "Today's 3 quests", questsTom: "Tomorrow's quests", questReward: 'All three: {r} hint!',
      daily: "Solve today's puzzle", nohint: 'One game, no hints', clean: 'One game, no mistakes', practice: 'One level game', fast: 'One game within goal time', two: 'Solve two games', arch: 'One past puzzle',
      done: 'Done', todo: 'Not yet',
      stats: 'My stats', played: 'Solved {n}', nh: 'No hints {n}', size: 'Size', cnt: 'Games', bestT: 'Best', avgT: 'Avg', noStats: 'Solve one and it piles up here!',
      weekly: 'Last 7 days', weekly2: 'Last 7 days: {a} · week before: {b}',
      tomorrow: 'Come back tomorrow …', tomBoard: 'New {n}×{n} board · goal {g}', tomPlain: 'A new puzzle', tomStamp: 'One more {s} stamp',
      tomTitle: '{d}-day streak → “{t}” + {r} hint(s)', tomFar: '{n} days to “{t}”',
      newTitle: 'New title “{t}”! +{r} hint(s) for you!', newQuests: 'All 3 quests done! +{r} hint!', owed: '{n} hint(s) will drop into your bank once there\'s room!', bank: 'Hint bank {n}/3', stampNow: 'Stamped today!',
      sec: '{n}s', min: '{n}m'
    }
  };

  var H = {
    KEY: KEY, MILESTONES: MILESTONES, POOL: POOL, TXT: TXT, normalize: normalize, merge: merge, record: record, questsFor: questsFor,
    questStatus: questStatus, settle: settle, pay: pay, titleDays: titleDays, nextMilestone: nextMilestone, totals: totals,
    week: week, monthCells: monthCells, shiftMonth: shiftMonth, addDays: addDays
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = H; }
  root.QueenHabit = H;
  if (!root.document) { return; }

  /* ---------- 화면 ---------- */

  var doc = root.document, opt = null, fresh = [], month = null, state = null;

  function lang() { return opt && opt.lang() === 'en' ? 'en' : 'ko'; }
  function t(k, vars) {
    var s = TXT[lang()][k];
    return String(s).replace(/\{(\w+)\}/g, function (m, v) { return vars && vars[v] != null ? vars[v] : m; });
  }
  function readJson(k) { try { return JSON.parse(root.localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function load() { if (!state) { state = normalize(readJson(KEY)); } return state; }
  function save() { try { root.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 저장을 못 해도 화면은 계속 */ } }
  function today() { return opt.dayKey(); }

  /* 옛 기록 옮기기 → 칭호·임무 정산 → 힌트 넣기. 여러 번 불러도 같다 */
  function refresh(date) {
    if (!opt) { return; }
    var s = load(), d = date || today(), kit = readJson(opt.log.key);
    merge(s, kit && kit.daily, readJson('mm.kit.19-queenraged.arch'), opt.sizeOf);
    fresh = fresh.concat(settle(s, d, opt.log.streakInfo().best));
    if (pay(s, opt.bankAdd)) { opt.onBank(); }
    save();
  }
  function onFinish(ev) {
    if (!opt) { return; }
    fresh = [];
    record(load(), ev);
    refresh(ev.date);
  }

  /* 계절 도장: 겨울 눈꽃 · 봄 벚꽃 · 여름 햇님 · 가을 단풍 */
  function season(ym) { var m = +ym.slice(5, 7); return m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3; }
  var SHAPES = [
    '<path class="qh-line" d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
    [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="12" cy="6.8" rx="3.7" ry="5" transform="rotate(' + a + ' 12 12)"/>'; }).join('') + '<circle class="qh-dot" cx="12" cy="12" r="2.2"/>',
    '<circle cx="12" cy="12" r="5.5"/><path class="qh-line" d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    '<path d="M12 2l2.2 4.6 3.6-1.4-1 5.2 4.2.6-3 3.6 1.6 2.8-6.6-.6V22h-2v-5.2l-6.6.6 1.6-2.8-3-3.6 4.2-.6-1-5.2 3.6 1.4z"/>'
  ];
  function stampSvg(sn, late) { return '<svg class="qh-stamp s' + sn + (late ? ' late' : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + SHAPES[sn] + '</svg>'; }

  function fmt(sec) { sec = Math.round(sec); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  function goalText(n) { var g = opt.goal[n] || 180; return g < 60 ? t('sec', { n: g }) : t('min', { n: g / 60 }); }
  function titleName(d) { return t('t' + d); }

  function questList(list, preview) {
    return '<ul class="qh-quests">' + list.map(function (x) {
      return '<li class="' + (x.done ? 'on' : '') + '"><i aria-hidden="true">' + (x.done ? '✓' : '') + '</i><span>' + t(x.id) + '</span>' +
        (preview ? '' : '<em>' + t(x.done ? 'done' : 'todo') + '</em>') + '</li>';
    }).join('') + '</ul>';
  }
  function newsLines() {
    var s = load(), out = fresh.map(function (x) {
      return '<p class="qh-news">' + (x.type === 'title' ? t('newTitle', { t: titleName(x.d), r: x.r }) : t('newQuests', { r: x.r })) + '</p>';
    }).join('');
    /* 저금통이 가득 차 아직 못 넣은 보상은 "받았어요" 뒤에 사실대로 알린다 */
    return out + (s.owed ? '<p class="qh-note">' + t('owed', { n: s.owed }) + '</p>' : '');
  }

  function tomorrowHtml() {
    var s = load(), d = today(), tom = addDays(d, 1), size = opt.sizeOf(tom);
    var si = opt.log.streakInfo(), doneToday = s.days[d] === 'on', run = doneToday ? si.count : 0;
    var items = [size ? t('tomBoard', { n: size, g: goalText(size) }) : t('tomPlain'), t('tomStamp', { s: t('s' + season(tom.slice(0, 7))) })];
    var next = nextMilestone(s, run);
    if (doneToday && next) {
      items.push(next.d === run + 1 ? t('tomTitle', { d: next.d, t: titleName(next.d), r: next.r }) : t('tomFar', { t: titleName(next.d), n: next.d - run }));
    }
    return '<div class="qh-tom"><h3>' + t('tomorrow') + '</h3><ul>' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
      '<p class="qh-note">' + t('questsTom') + ': ' + questsFor(tom).map(function (id) { return t(id); }).join(' · ') + '</p></div>';
  }

  function onResult() {
    if (!opt) { return; }
    refresh();
    var box = doc.getElementById('habitResult'), s = load(), d = today();
    var stamped = s.days[d] === 'on' ? '<p class="qh-stampnow">' + stampSvg(season(d.slice(0, 7))) + '<span>' + t('stampNow') + '</span></p>' : '';
    box.innerHTML = stamped + newsLines() +
      '<div class="qh-card"><h3>' + t('quests') + '</h3>' + questList(questStatus(s, d)) + '<p class="qh-note">' + t('questReward', { r: QUEST_REWARD }) + '</p></div>' +
      tomorrowHtml() +
      '<button type="button" class="mm-btn mm-btn--ghost qh-open">' + t('open') + '</button>';
    box.querySelector('.qh-open').addEventListener('click', openSheet);
  }

  function calendarHtml() {
    var s = load(), d = today(), sn = season(month), n = 0, m = +month.slice(5, 7);
    var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
    var cells = monthCells(month).map(function (key) {
      if (!key) { return '<span class="qh-day none"></span>'; }
      var k = s.days[key], num = +key.slice(8), label = k ? t(k === 'on' ? 'onDay' : 'lateDay', { d: num }) : String(num);
      if (k) { n += 1; }
      return '<span class="qh-day' + (key === d ? ' now' : '') + (k ? ' has' : '') + '" role="img" aria-label="' + label + (key === d ? ', ' + t('today') : '') + '">' +
        (k ? stampSvg(sn, k === 'late') : '') + '<b>' + num + '</b></span>';
    }).join('');
    var firsts = Object.keys(s.days).sort(), lo = firsts.length ? firsts[0].slice(0, 7) : d.slice(0, 7);
    return '<div class="qh-month"><button type="button" data-m="-1" aria-label="' + t('prev') + '"' + (month <= lo ? ' disabled' : '') + '>‹</button>' +
      '<strong>' + t('ym', { y: month.slice(0, 4), m: m, mon: mon }) + '</strong>' +
      '<button type="button" data-m="1" aria-label="' + t('next') + '"' + (month >= d.slice(0, 7) ? ' disabled' : '') + '>›</button></div>' +
      '<div class="qh-grid">' + t('dows').split(',').map(function (x) { return '<span class="qh-dow">' + x + '</span>'; }).join('') + cells + '</div>' +
      '<p class="qh-note">' + t('stamp', { m: m, mon: mon, s: t('s' + sn), n: n }) + '<br>' + t('legend') + '</p>';
  }

  function statsHtml() {
    var s = load(), sum = totals(s), best = readJson('mm.kit.19-queenraged.best') || {}, w = week(s, today());
    var rows = Object.keys(s.sizes).sort().map(function (n) {
      var a = s.sizes[n], b = [a.best, best['d' + n], best['p' + n]].filter(function (v) { return typeof v === 'number' && isFinite(v); });
      return '<tr><th scope="row">' + n + '×' + n + '</th><td>' + a.n + '</td><td>' + (b.length ? fmt(Math.min.apply(null, b)) : '-') + '</td><td>' + fmt(a.sum / a.n) + '</td></tr>';
    }).join('');
    var top = Math.max.apply(null, w.days.map(function (x) { return x.n; }).concat(1));
    return '<p class="qh-sum"><span>' + t('played', { n: sum.n }) + '</span><span>' + t('nh', { n: sum.nh }) + '</span></p>' +
      (rows ? '<table class="qh-table"><thead><tr><th scope="col">' + t('size') + '</th><th scope="col">' + t('cnt') + '</th><th scope="col">' + t('bestT') + '</th><th scope="col">' + t('avgT') + '</th></tr></thead><tbody>' + rows + '</tbody></table>'
        : '<p class="qh-note">' + t('noStats') + '</p>') +
      '<h4>' + t('weekly') + '</h4><div class="qh-bars" aria-hidden="true">' + w.days.map(function (x) {
        return '<span><em>' + x.n + '</em><i style="height:' + Math.round(x.n / top * 48 + 3) + 'px"></i><b>' + (+x.date.slice(8)) + '</b></span>';
      }).join('') + '</div><p class="qh-note">' + t('weekly2', { a: w.now, b: w.before }) + '</p>';
  }

  function sheetHtml() {
    var s = load(), si = opt.log.streakInfo(), top = titleDays(s);
    return '<div class="q-sheet qh-sheet"><h2 id="helpTitle" tabindex="-1">' + t('title') + '</h2>' +
      '<div class="qh-head"><strong>' + t('streak', { n: si.count }) + '</strong><span>' + t('best', { n: si.best }) + '</span>' +
      '<p>' + (top ? '「' + titleName(top) + '」' : t('noTitle')) + '</p><span>' + t('bank', { n: opt.bankCount() }) + '</span></div>' + newsLines() +
      '<div id="habitCal">' + calendarHtml() + '</div>' +
      '<h3>' + t('quests') + '</h3>' + questList(questStatus(s, today())) + '<p class="qh-note">' + t('questReward', { r: QUEST_REWARD }) + '</p>' +
      '<h3>' + t('titles') + '</h3><ul class="qh-titles">' + MILESTONES.map(function (m) {
        return '<li class="' + (s.claimed[m.d] ? 'on' : '') + '"><b>' + titleName(m.d) + '</b><span>' + (s.claimed[m.d] ? t('got') : t('need', { d: m.d, r: m.r })) + '</span></li>';
      }).join('') + '</ul>' +
      '<h3>' + t('stats') + '</h3>' + statsHtml() +
      '<div class="q-btns"><button class="mm-btn" type="button" data-q="close">' + t('close') + '</button></div></div>';
  }

  function openSheet() {
    var d = doc.getElementById('helpDlg');
    opt.pause();
    refresh();
    month = today().slice(0, 7);
    d.innerHTML = sheetHtml();
    d.querySelector('[data-q="close"]').addEventListener('click', function () { d.close(); });
    var cal = d.querySelector('#habitCal');
    cal.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-m]');
      if (!b) { return; }
      var step = +b.getAttribute('data-m');
      month = shiftMonth(month, step);
      cal.innerHTML = calendarHtml();
      var again = cal.querySelector('button[data-m="' + step + '"]:not(:disabled)') || cal.querySelector('button:not(:disabled)');
      if (again) { again.focus(); }
    });
    if (!d.open) { d.showModal(); }
    d.scrollTop = 0;
    d.querySelector('h2').focus({ preventScroll: true });
  }

  /* o: { log, lang(), dayKey(), sizeOf(date), goal, bankAdd(k), bankCount(), onBank(), pause() } */
  function init(o) {
    opt = o;
    var result = doc.getElementById('result'), box = doc.createElement('div');
    box.id = 'habitResult'; box.className = 'qh';
    result.insertBefore(box, doc.getElementById('crossSlot'));
    var btn = doc.createElement('button'), right = doc.querySelector('.hud-right');
    btn.type = 'button'; btn.id = 'habitBtn'; btn.className = 'icon-btn';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21h14M6 17.500h12V15l-4-1.500c-1-2 1.500-3.500 1.500-6.500a3.500 3.500 0 0 0-7 0c0 3 2.500 4.500 1.500 6.500L6 15z"/></svg>';
    function label() { btn.setAttribute('aria-label', t('open')); btn.title = t('open'); }
    label();
    btn.addEventListener('click', openSheet);
    right.insertBefore(btn, right.firstChild);
    doc.addEventListener('monomint:langchange', label);
  }

  /* 1.14.0 결과 보상 카드의 「오늘 임무」 막대: [{id, done}] 세 개 */
  function quests() { return opt ? questStatus(load(), today()) : []; }

  H.init = init; H.refresh = refresh; H.finish = onFinish; H.result = onResult; H.open = openSheet; H.quests = quests;
})(typeof window !== 'undefined' ? window : globalThis);
