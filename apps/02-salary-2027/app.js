/* ==========================================================================
   02-salary-2027 — 2026 vs 2027 take-home pay comparison
   MonoMint · 100% original vanilla JavaScript, no libraries, no network calls.

    Everything is computed in this tab. The only thing stored is the last set of
   inputs, in localStorage under 'monomint.salary2027.v1'; nothing is sent
   anywhere (GA4 gets anonymous event names + coarse buckets only, never the
   salary itself).

   Share links carry the condition in the query string so the person who opens
   one sees the same numbers: ?a=연봉(만 원)&m=monthly&t=비과세&f=부양가족&c=자녀&e=1
   Only keys that differ from the defaults are written. The address bar keeps
   the same query through history.replaceState, so copying the URL or adding it
   to the home screen reopens the condition. The query stays in the sender's own
   browser and in the link they chose to send; no request carries it.

   Calculation basis (2026-12, see guide.html for the full table):
     과세월급      = 월 급여(세전) − 비과세액(식대, 기본 20만)
     국민연금      = clamp(천원 미만 절사 과세월급, 41만~659만) × 4.75% (2026) / 5.00% (2027)
     건강보험      = 과세월급 × 3.595% (두 해 동일)
     장기요양      = 건강보험료 × 13.14% (2026) / 13.90% (2027)
     고용보험      = 과세월급 × 0.9% (2027 정부안 토글 시 1.0%)
     소득세        = 근로소득공제 → 인적공제 → 연금·보험료 공제 → 산출세액
                     → 자녀세액공제·근로소득세액공제 → ÷12
     지방소득세    = 월 소득세 × 10%
     모든 보험료·세금은 10원 미만 절사.
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'monomint.salary2027.v1';
  var LIVE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/02-salary-2027/';
  var PENSION_FLOOR = 410000;
  var PENSION_CAP = 6590000;

  /* Employee share of each premium. Health insurance is frozen at 7.19%
     (3.595% employee) in both years; long-term care is a share of the health
     premium, not of income. */
  var RATES = {
    2026: { pension: 0.0475, health: 0.03595, ltc: 0.1314 },
    2027: { pension: 0.0500, health: 0.03595, ltc: 0.1390 }
  };
  var EI_BASE = 0.009;    /* 현행 시행령 */
  var EI_RAISED = 0.010;  /* 2027 고용보험 1.0% 정부안(입법예고) */

  /* 소득세법 제55조 기본세율 — 2026·2027 동일 */
  var BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];

  var DEFAULTS = {
    mode: 'annual',   /* 'annual' | 'monthly' */
    amount: 4500,     /* 만 원, in the unit of `mode` */
    nontax: 20,       /* 만 원 / 월 */
    family: 1,        /* 본인 포함 */
    children: 0,      /* 8~20세 */
    ei1: false        /* 2027 고용보험 1.0% 정부안 */
  };

  /* ---------- helpers ---------- */

  function trunc10(v) {
    /* 10원 미만 절사. The epsilon keeps 107,850.00000000001 from becoming
       107,840. */
    return Math.floor((v + 1e-7) / 10) * 10;
  }

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function toInt(v) {
    var n = parseInt(String(v).replace(/[^0-9]/g, ''), 10);
    return isFinite(n) ? n : 0;
  }

  /* 근로소득공제 (소득세법 제47조) */
  function earnedIncomeDeduction(gross) {
    if (gross <= 5000000) { return Math.floor(gross * 0.70); }
    if (gross <= 15000000) { return 3500000 + Math.floor((gross - 5000000) * 0.40); }
    if (gross <= 45000000) { return 8000000 + Math.floor((gross - 15000000) * 0.15); }
    if (gross <= 100000000) { return 12000000 + Math.floor((gross - 45000000) * 0.05); }
    return Math.min(14750000 + Math.floor((gross - 100000000) * 0.02), 20000000);
  }

  /* 산출세액 = 과세표준 × 세율 − 누진공제 */
  function bracketTax(base) {
    if (base <= 0) { return 0; }
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) {
        return Math.max(0, Math.floor(base * BRACKETS[i][1] - BRACKETS[i][2]));
      }
    }
    return 0;
  }

  /* 자녀세액공제 (소득세법 제59조의2, 2025년 귀속분부터 상향) */
  function childTaxCredit(children) {
    var n = clamp(toInt(children), 0, 10);
    if (n <= 0) { return 0; }
    if (n === 1) { return 250000; }
    if (n === 2) { return 550000; }
    return 550000 + (n - 2) * 400000;
  }

  /* 근로소득세액공제 — 산출세액의 55%(130만 이하) 또는 71.5만 + 초과분 30%,
     총급여 구간별 한도 적용. */
  function wageTaxCredit(calcTax, gross) {
    if (calcTax <= 0) { return 0; }
    var credit = calcTax <= 1300000
      ? calcTax * 0.55
      : 715000 + (calcTax - 1300000) * 0.30;
    var cap = gross <= 33000000 ? 740000
      : gross <= 70000000 ? 660000
      : gross <= 120000000 ? 500000
      : 200000;
    return Math.floor(Math.min(credit, cap));
  }

  /* ---------- one year ---------- */

  function yearResult(year, input) {
    var taxable = Math.max(0, input.gross - input.nontax);
    var rates = RATES[year];

    /* 기준소득월액: 천 원 미만 절사 후 하한·상한 클램프 */
    var pensionBase = taxable > 0
      ? clamp(Math.floor(taxable / 1000) * 1000, PENSION_FLOOR, PENSION_CAP)
      : 0;

    var pension = trunc10(pensionBase * rates.pension);
    var health = trunc10(taxable * rates.health);
    var ltc = trunc10(health * rates.ltc);
    var eiRate = (year === 2027 && input.ei1) ? EI_RAISED : EI_BASE;
    var ei = trunc10(taxable * eiRate);

    /* 연간 총급여는 비과세 식대를 뺀 과세분의 12개월치 */
    var annualGross = taxable * 12;
    var pensionAnnual = pension * 12;
    var otherInsuranceAnnual = (health + ltc + ei) * 12;

    var deduction = earnedIncomeDeduction(annualGross);
    var personal = 1500000 * clamp(input.family, 1, 10);
    var taxBase = Math.max(0,
      annualGross - deduction - personal - pensionAnnual - otherInsuranceAnnual);

    var calcTax = bracketTax(taxBase);
    var childCredit = childTaxCredit(input.children);
    var workCredit = wageTaxCredit(calcTax, annualGross);
    var annualTax = Math.max(0, calcTax - childCredit - workCredit);

    var incomeTax = trunc10(annualTax / 12);
    var localTax = trunc10(incomeTax * 0.10);

    var net = input.gross - pension - health - ltc - ei - incomeTax - localTax;

    return {
      year: year,
      gross: input.gross,
      taxable: taxable,
      pensionBase: pensionBase,
      pension: pension,
      health: health,
      ltc: ltc,
      ei: ei,
      eiRate: eiRate,
      incomeTax: incomeTax,
      localTax: localTax,
      tax: incomeTax + localTax,
      net: net,
      annualGross: annualGross,
      incomeDeduction: deduction,
      personalDeduction: personal,
      taxBase: taxBase,
      calcTax: calcTax,
      childCredit: childCredit,
      workCredit: workCredit
    };
  }

  /* ---------- whole comparison ---------- */

  function normalize(raw) {
    var s = raw || {};
    var mode = (s.mode === 'monthly') ? 'monthly' : 'annual';
    var lo = mode === 'annual' ? 1200 : 100;
    var hi = mode === 'annual' ? 30000 : 2500;
    var amount = clamp(toInt(s.amount) || DEFAULTS.amount, lo, hi);
    var family = clamp(toInt(s.family) || 1, 1, 7);
    var children = clamp(toInt(s.children) || 0, 0, 4);
    if (children > family - 1) { children = Math.max(0, family - 1); }
    return {
      mode: mode,
      amount: amount,
      nontax: clamp(toInt(s.nontax), 0, 50),
      family: family,
      children: children,
      ei1: !!s.ei1
    };
  }

  function compute(raw) {
    var s = normalize(raw);
    var amountWon = s.amount * 10000;
    var annual = s.mode === 'annual' ? amountWon : amountWon * 12;
    var gross = Math.round(annual / 12);

    var input = {
      gross: gross,
      nontax: s.nontax * 10000,
      family: s.family,
      children: s.children,
      ei1: s.ei1
    };

    var a = yearResult(2026, input);
    var b = yearResult(2027, input);

    return {
      state: s,
      annual: annual,
      monthly: gross,
      input: input,
      y2026: a,
      y2027: b,
      diffMonth: b.net - a.net,
      diffYear: (b.net - a.net) * 12
    };
  }

  /* ---------- share link ----------
     The condition lives in the query string: ?a=<만 원>&m=monthly&t=&f=&c=&e=1.
     A link without `a` is the plain page, so an old share never invents inputs. */

  function queryString(s) {
    var q = [];
    if (s.mode === 'monthly') { q.push('m=monthly'); }
    if (s.amount !== DEFAULTS.amount || s.mode === 'monthly') { q.push('a=' + s.amount); }
    if (s.nontax !== DEFAULTS.nontax) { q.push('t=' + s.nontax); }
    if (s.family !== DEFAULTS.family) { q.push('f=' + s.family); }
    if (s.children !== DEFAULTS.children) { q.push('c=' + s.children); }
    if (s.ei1) { q.push('e=1'); }
    return q.join('&');
  }

  function queryState() {
    var raw = (location.search || '').replace(/^\?/, '');
    if (!raw) { return null; }
    var p = {};
    raw.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 1) { return; }
      try {
        p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
      } catch (_) { /* a mangled pair is ignored, never fatal */ }
    });
    if (!('a' in p)) { return null; }

    /* a value that is absent or empty keeps the default; 0 is a real value
       (비과세 0만 원) and must survive. */
    var num = function (key, dflt) {
      if (!(key in p)) { return dflt; }
      var digits = String(p[key]).replace(/[^0-9]/g, '');
      return digits === '' ? dflt : parseInt(digits, 10);
    };

    return normalize({
      mode: p.m === 'monthly' ? 'monthly' : 'annual',
      amount: num('a', DEFAULTS.amount),
      nontax: num('t', DEFAULTS.nontax),
      family: num('f', DEFAULTS.family),
      children: num('c', DEFAULTS.children),
      ei1: p.e === '1' || p.e === 'true'
    });
  }

  function shareUrl(s) {
    var q = queryString(s);
    return LIVE_URL + (q ? '?' + q : '');
  }

  /* Keep the address bar on the condition without adding history entries or
     reloading. A default condition leaves the clean URL behind. */
  function syncUrl(s) {
    if (!window.history || !history.replaceState) { return; }
    var q = queryString(s);
    try {
      history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
    } catch (_) { /* file:// or a sandboxed frame — the calculator keeps working */ }
  }

  /* ---------- formatting ---------- */

  function comma(n) {
    var v = Math.round(Math.abs(n));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function won(n) {
    return comma(n) + '원';
  }

  function signed(n) {
    if (Math.round(n) === 0) { return '0원'; }
    return (n > 0 ? '+' : '-') + comma(n) + '원';
  }

  /* ---------- DOM ---------- */

  var els = {};
  var last = null;
  var calcTimer = 0;
  var saveTimer = 0;
  var savePending = false;

  function $(id) { return document.getElementById(id); }

  function readUi() {
    return normalize({
      mode: els.tabMonthly.getAttribute('aria-pressed') === 'true' ? 'monthly' : 'annual',
      amount: els.amount.value,
      nontax: els.nontax.value,
      family: els.family.value,
      children: els.children.value,
      ei1: els.eiSwitch.getAttribute('aria-checked') === 'true'
    });
  }

  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') { window.gtag('event', name, params); }
    } catch (_) { /* an ad blocker must never break the calculator */ }
  }

  /* ---------- painting ---------- */

  function paintResult(r) {
    var a = r.y2026, b = r.y2027;

    els.net2027.textContent = comma(b.net);
    els.net2026.textContent = comma(a.net);
    els.netDiffMonth.textContent = signed(r.diffMonth) + ' / 월';
    els.netDiffYear.textContent = signed(r.diffYear) + ' / 년';

    els.netDiffMonth.className = 'diff-chip ' + (r.diffMonth < 0 ? 'is-down' : r.diffMonth > 0 ? 'is-up' : 'is-flat');
    els.netDiffYear.className = 'diff-year ' + (r.diffYear < 0 ? 'is-down' : r.diffYear > 0 ? 'is-up' : 'is-flat');

    /* gross line: 연봉 → 월급 conversion is shown so the user can sanity-check */
    els.grossLine.textContent = '월 급여 ' + won(b.gross) + ' (비과세 ' + won(r.input.nontax) + ' 제외 과세 ' + won(b.taxable) + ')';

    /* two bars, same origin */
    var max = Math.max(a.net, b.net, 1);
    els.bar2026.style.width = (a.net / max * 100).toFixed(2) + '%';
    els.bar2027.style.width = (b.net / max * 100).toFixed(2) + '%';
    els.bar2026Val.textContent = comma(a.net);
    els.bar2027Val.textContent = comma(b.net);

    /* table */
    setCells('gross', a.gross, b.gross, 'same');
    setCells('pension', a.pension, b.pension, 'cost');
    setCells('health', a.health, b.health, 'cost');
    setCells('ltc', a.ltc, b.ltc, 'cost');
    setCells('ei', a.ei, b.ei, 'cost');
    setCells('tax', a.tax, b.tax, 'cost');
    setCells('net', a.net, b.net, 'gain');

    /* rate labels stay honest when the 1.0% toggle is on */
    els.eiRateNote.textContent = r.state.ei1 ? '0.9% → 1.0%' : '0.9%';

    els.ariaSummary.textContent = '2027년 예상 월 실수령액 ' + won(b.net) + '. 2026년 ' +
      won(a.net) + '보다 월 ' + signed(r.diffMonth) + ', 연 ' + signed(r.diffYear) + '입니다.';
  }

  function setCells(key, a, b, kind) {
    var c26 = document.querySelector('[data-cell="' + key + '-26"]');
    var c27 = document.querySelector('[data-cell="' + key + '-27"]');
    var cd = document.querySelector('[data-cell="' + key + '-d"]');
    if (!c26 || !c27 || !cd) { return; }
    c26.textContent = comma(a);
    c27.textContent = comma(b);

    var d = b - a;
    cd.textContent = d === 0 ? '—' : (d > 0 ? '+' : '-') + comma(d);
    cd.className = 'num ' + (d === 0 ? 'is-none'
      : kind === 'cost' ? (d > 0 ? 'is-cost' : 'is-gain')
      : kind === 'gain' ? (d > 0 ? 'is-gain' : 'is-cost')
      : 'is-none');
  }

  function paintInputs(s) {
    els.amount.value = comma(s.amount);
    els.amountRange.value = String(s.amount);
    els.nontax.value = String(s.nontax);
    els.nontaxVal.textContent = s.nontax === 0 ? '없음' : s.nontax + '만 원';
    els.family.value = String(s.family);
    els.familyVal.textContent = s.family + '명';
    els.children.value = String(s.children);
    els.childrenVal.textContent = s.children + '명';
    els.eiSwitch.setAttribute('aria-checked', s.ei1 ? 'true' : 'false');
    els.eiSwitch.classList.toggle('is-on', s.ei1);
    els.eiHint.textContent = s.ei1 ? '2027년 1.0% 적용' : '기본 0.9% 적용';

    /* presets light up when they match the annual salary */
    var annual = s.mode === 'annual' ? s.amount : s.amount * 12;
    var chips = document.querySelectorAll('.preset');
    for (var i = 0; i < chips.length; i++) {
      var on = parseInt(chips[i].getAttribute('data-annual'), 10) === annual;
      chips[i].classList.toggle('is-on', on);
      chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    var isAnnual = s.mode === 'annual';
    els.tabAnnual.setAttribute('aria-pressed', isAnnual ? 'true' : 'false');
    els.tabMonthly.setAttribute('aria-pressed', isAnnual ? 'false' : 'true');
    els.tabAnnual.classList.toggle('is-on', isAnnual);
    els.tabMonthly.classList.toggle('is-on', !isAnnual);
    els.amountUnit.textContent = '만 원';
    els.amountLabel.textContent = isAnnual ? '연봉' : '월급';

    els.amountRange.min = isAnnual ? '1200' : '100';
    els.amountRange.max = isAnnual ? '30000' : '2500';
    els.amountRange.step = isAnnual ? '50' : '5';
    els.rangeLo.textContent = isAnnual ? '1,200만' : '100만';
    els.rangeHi.textContent = isAnnual ? '3억' : '2,500만';
  }

  /* ---------- state flow ---------- */

  function apply(s, opts) {
    opts = opts || {};
    var r = compute(s);
    last = r;
    if (!opts.skipInputs) { paintInputs(r.state); }
    paintResult(r);

    if (!opts.silent) { scheduleSave(r.state); scheduleCalcEvent(r); }
  }

  /* flush a pending save when the tab is hidden or closed, so the last inputs
     survive an immediate reload */
  function flushSave() {
    if (!savePending || !last) { return; }
    clearTimeout(saveTimer);
    savePending = false;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(last.state)); } catch (_) {}
  }
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { flushSave(); }
  });

  function scheduleSave(s) {
    clearTimeout(saveTimer);
    savePending = true;
    saveTimer = setTimeout(function () {
      savePending = false;
      try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (_) { /* private mode */ }
      els.resetBtn.hidden = false;
      syncUrl(s);
    }, 250);
  }

  function scheduleCalcEvent(r) {
    clearTimeout(calcTimer);
    calcTimer = setTimeout(function () {
      /* Coarse buckets only — the salary amount itself never leaves the tab. */
      var bucket = r.annual < 30000000 ? 'under3k'
        : r.annual < 50000000 ? '3k-5k'
        : r.annual < 80000000 ? '5k-8k'
        : r.annual < 120000000 ? '8k-12k' : 'over12k';
      track('calc_compare', {
        app_id: '02-salary-2027',
        salary_bucket: bucket,
        family: r.state.family,
        children: r.state.children,
        ei_raised: r.state.ei1
      });
    }, 1200);
  }

  function loadStored() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) { return null; }
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') { return null; }
      return normalize(s);
    } catch (_) { return null; }
  }

  function setMode(mode) {
    var s = readUi();
    if (s.mode === mode) { return; }
    var amountWon = s.amount * 10000;
    s.mode = mode;
    if (mode === 'monthly') {
      s.amount = clamp(Math.round(amountWon / 12 / 10000), 100, 2500); /* 만 원 */
    } else {
      s.amount = clamp(Math.round(s.amount * 12), 1200, 30000);
    }
    apply(s);
  }

  function toast(msg) {
    if (!els.toast) { return; }
    els.toast.textContent = msg;
    els.toast.classList.add('is-on');
    clearTimeout(els.toastTimer);
    els.toastTimer = setTimeout(function () { els.toast.classList.remove('is-on'); }, 2600);
  }

  function shareText(r) {
    var s = r.state;
    var salary = s.mode === 'annual' ? ('연봉 ' + comma(s.amount) + '만 원') : ('월급 ' + comma(s.amount) + '만 원');
    return '2026 → 2027 월급 실수령 비교\n' +
      salary + ' · 부양가족 ' + s.family + '명 · 비과세 식대 ' + (s.nontax > 0 ? s.nontax + '만 원' : '없음') +
      (s.ei1 ? ' · 고용보험 1.0% 반영' : '') + '\n' +
      '2026년 ' + won(r.y2026.net) + ' → 2027년 ' + won(r.y2027.net) + '\n' +
      '월 ' + signed(r.diffMonth) + ' · 연 ' + signed(r.diffYear) + '\n' +
      shareUrl(s) + '\n' +
      '(위 링크를 열면 같은 조건으로 바로 계산됩니다)';
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy failed'));
      } catch (e) { reject(e); }
    });
  }

  /* ---------- boot ---------- */

  function boot() {
    els = {
      amount: $('amount'), amountRange: $('amountRange'), amountUnit: $('amountUnit'),
      amountLabel: $('amountLabel'), rangeLo: $('rangeLo'), rangeHi: $('rangeHi'),
      nontax: $('nontax'), nontaxVal: $('nontaxVal'),
      family: $('family'), familyVal: $('familyVal'),
      children: $('children'), childrenVal: $('childrenVal'),
      eiSwitch: $('eiSwitch'), eiHint: $('eiHint'),
      tabAnnual: $('tabAnnual'), tabMonthly: $('tabMonthly'),      resetBtn: $('resetBtn'),
      linkHint: $('linkHint'),
      net2027: $('net2027'), net2026: $('net2026'),
      netDiffMonth: $('netDiffMonth'), netDiffYear: $('netDiffYear'),
      grossLine: $('grossLine'),
      bar2026: $('bar2026'), bar2027: $('bar2027'),
      bar2026Val: $('bar2026Val'), bar2027Val: $('bar2027Val'),
      eiRateNote: $('eiRateNote'),
      ariaSummary: $('ariaSummary'),
      toast: $('toast'), toastTimer: 0
    };
    if (!els.amount) { return; }

    /* A shared link wins over the stored condition: the sender's numbers are
       what the message promised. Opening it does not overwrite what this
       device had, until the visitor changes something. */
    var fromLink = queryState();
    var stored = loadStored();
    var start = fromLink || stored || DEFAULTS;

    /* the amounts the inputs may hold */
    els.family.max = '7';

    apply(start, { silent: true });

    if (fromLink) {
      els.resetBtn.hidden = false;
      if (els.linkHint) { els.linkHint.hidden = false; }
    }

    /* a stored set that differs from the defaults offers a one-tap reset */
    if (stored && !fromLink) {
      var differs = stored.mode !== DEFAULTS.mode || stored.amount !== DEFAULTS.amount ||
        stored.nontax !== DEFAULTS.nontax || stored.family !== DEFAULTS.family ||
        stored.children !== DEFAULTS.children || stored.ei1 !== DEFAULTS.ei1;
      els.resetBtn.hidden = !differs;
    }

    track('app_start', { app_id: '02-salary-2027' });

    /* -- presets -- */
    var chips = document.querySelectorAll('.preset');
    for (var i = 0; i < chips.length; i++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          var s = readUi();
          s.mode = 'annual';
          s.amount = clamp(toInt(chip.getAttribute('data-annual')), 1200, 30000);
          apply(s);
        });
      })(chips[i]);
    }

    /* -- tabs -- */
    els.tabAnnual.addEventListener('click', function () { setMode('annual'); });
    els.tabMonthly.addEventListener('click', function () { setMode('monthly'); });

    /* -- amount: text box (comma-friendly) and slider stay in sync -- */
    els.amount.addEventListener('input', function () {
      var s = readUi();
      var n = toInt(els.amount.value);
      s.amount = clamp(n, toInt(els.amountRange.min), toInt(els.amountRange.max));
      els.amountRange.value = String(s.amount);
      last = compute(s);
      paintResult(last);
      scheduleSave(last.state);
      scheduleCalcEvent(last);
    });
    els.amount.addEventListener('blur', function () {
      var s = readUi();
      apply(s);
    });
    els.amount.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { els.amount.blur(); }
    });

    els.amountRange.addEventListener('input', function () {
      var s = readUi();
      s.amount = clamp(toInt(els.amountRange.value), toInt(els.amountRange.min), toInt(els.amountRange.max));
      els.amount.value = String(s.amount);
      apply(s, { skipInputs: true });
      /* paintInputs would fight the thumb; only the chips need a refresh */
      var annual = s.mode === 'annual' ? s.amount : s.amount * 12;
      var all = document.querySelectorAll('.preset');
      for (var j = 0; j < all.length; j++) {
        var on = parseInt(all[j].getAttribute('data-annual'), 10) === annual;
        all[j].classList.toggle('is-on', on);
        all[j].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    });

    /* -- options -- */
    els.nontax.addEventListener('input', function () {
      var s = readUi();
      els.nontaxVal.textContent = s.nontax === 0 ? '없음' : s.nontax + '만 원';
      apply(s, { skipInputs: true });
    });

    document.querySelectorAll('[data-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var field = btn.getAttribute('data-step');
        var s = readUi();
        var d = parseInt(btn.getAttribute('data-dir'), 10) || 0;
        if (field === 'family') { s.family = clamp(s.family + d, 1, 7); }
        if (field === 'children') { s.children = clamp(s.children + d, 0, Math.min(4, s.family - 1)); }
        apply(s);
      });
    });

    els.eiSwitch.addEventListener('click', function () {
      var s = readUi();
      s.ei1 = !s.ei1;
      apply(s);
    });

    els.resetBtn.addEventListener('click', function () {
      try { localStorage.removeItem(STORE_KEY); } catch (_) {}
      els.resetBtn.hidden = true;
      if (els.linkHint) { els.linkHint.hidden = true; }
      /* the condition leaves the address bar too, so a reload is a clean page */
      if (window.history && history.replaceState) {
        try { history.replaceState(null, '', location.pathname + location.hash); } catch (_) {}
      }
      /* silent: the cleared state must not be written straight back, or the
         portal would keep showing a "last calculated" chip after a reset */
      apply(DEFAULTS, { silent: true });
      toast('기본값으로 되돌렸어요.');
    });

    /* -- share -- */
    var copyBtn = $('copyBtn');
    var shareBtn = $('shareBtn');

    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        if (!last) { return; }
        copyText(shareText(last)).then(function () {
          toast('결과를 복사했어요.');
          track('share_result', { app_id: '02-salary-2027', method: 'copy' });
        }).catch(function () {
          toast('복사가 막혔어요. 결과를 길게 눌러 복사해 주세요.');
        });
      });
    }

    if (shareBtn) {
      var canShare = !!(navigator.share);
      if (!canShare) { shareBtn.hidden = true; }
      shareBtn.addEventListener('click', function () {
        if (!last) { return; }
        var text = shareText(last);
        navigator.share({ title: '2026 vs 2027 월급 비교 · MonoMint', text: text })
          .then(function () {
            track('share_result', { app_id: '02-salary-2027', method: 'native' });
          })
          .catch(function (err) {
            /* Cancelled by the user is not a failure; a browser that has the
               API but no share target falls back to copying the result. */
            if (err && err.name === 'AbortError') { return; }
            copyText(text).then(function () {
              toast('공유가 막혀 결과를 복사했어요.');
              track('share_result', { app_id: '02-salary-2027', method: 'copy-fallback' });
            }).catch(function () {
              toast('이 브라우저에서는 공유를 지원하지 않아요.');
            });
          });
      });
    }

    /* expose a read-only snapshot for outside verification */
    window.salarySnapshot = function () { return JSON.parse(JSON.stringify(last)); };
    window.salaryCalc = function (raw) { return JSON.parse(JSON.stringify(compute(raw))); };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
