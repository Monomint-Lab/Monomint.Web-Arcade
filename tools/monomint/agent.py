"""MonoMint app agent — 무료 모델로 유료급 결과물.

앱의 **셸**(상단 바·푸터·GA4·`assets/brand.css`·og/twitter 메타·44px 터치 규칙·
모바일 뷰포트)은 이 파일의 템플릿이 고정으로 만든다. 무료 모델은 앱마다 실제로
달라지는 네 부품(`css_extra`, `body_html`, `app_js`, 가이드 문구)만 JSON으로 쓰고,
`build_app()`이 그것을 4개 파일로 조립한다. 모델이 작아도 결과물이 DESIGN.md 밖으로
나가지 않는 이유가 이것이다.

    build_app(plan)          앱 신규 제작 → apps/{slug}/index.html · style.css · app.js · guide.html
    improve_app(slug, 지시)  기존 앱 부분 개선(템플릿 마커가 있는 앱)
    patch_app(slug, 지시)    손으로 만든 앱도 고치는 find/replace 패치(마커 불필요)
    verify_and_heal(slug)    최종 결과물 G1~G5 일괄 판정 → 불합격 항목 전체 일괄 수리

부품은 파일 안의 마커 사이에 들어 있어, 나중에 그 부분만 다시 읽고 고칠 수 있다.

    <!--MM:BODY-->   … body_html …   <!--/MM:BODY-->
    /* MM:EXTRA */    … css_extra …   /* /MM:EXTRA */

`patch_app()`은 그 마커가 없는 앱(01~04)을 위한 길이다. 모델은 파일 전체가 아니라
`{"edits":[{"file":"index.html","find":"원문","replace":"바꾼 원문"}]}`만 내고,
find가 그 파일에 **정확히 한 번** 나올 때만 적용된다. 적용 뒤에는 **최종 결과물을 G1~G5로
한 번에 판정**하고(`gate.py` 기준표), 불합격이면 그 항목 전부를 모델에 한 번에 넘겨
전체를 고치게 한다. 재시도 상한(`MAX_EDIT_RETRIES`·`MAX_HEAL_ROUNDS`)을 넘으면
`revert_app()`이 스냅샷으로 되돌리고 `재시도 상한 2회 초과 롤백 — [검증 실패 · G2 ...]`를 남긴다
(커밋 전에 막힌다).
"""

from __future__ import annotations


import html as _html
import json
import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

from tools.monomint import collector, gate, router

ROOT = Path(__file__).resolve().parents[2]
APPS = ROOT / "apps"
MAX_EDIT_RETRIES = 2      # 모델 시도 상한(최초 1회 + 재시도 1회). 넘으면 스냅샷 롤백.
MAX_HEAL_ROUNDS = 2       # G1~G5 평가 횟수 상한(최초 1회 + 수리 1회). 넘으면 롤백.
BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade"
BRAND_VER = "1.9.1"   # assets/brand.css · 아이콘 쿼리 (사이트 버전)
APP_VER = "v1.0.0"    # 새 앱의 첫 버전
KIT_VER = "1.0.0"     # assets/mm-kit.js (리텐션·공유 모듈) 쿼리 — 파일 머리 주석 버전과 같게

BODY_OPEN, BODY_CLOSE = "<!--MM:BODY-->", "<!--/MM:BODY-->"
CSS_OPEN, CSS_CLOSE = "/* MM:EXTRA */", "/* /MM:EXTRA */"
PART_LIMIT = 24000    # 프롬프트에 넣는 부품 1개의 최대 글자. 넘으면 나눠 고치지 않고 통째로 넘긴다.

_json = lambda t: _parse_json(t)
_apps = lambda: sorted(p.name for p in APPS.iterdir() if p.is_dir())


def _stats() -> str:
    fs = sorted((ROOT / "stats").glob("*.json")) if (ROOT / "stats").exists() else []
    if not fs:
        return "데이터 없음"
    d = json.loads(fs[-1].read_text(encoding="utf-8"))
    g = ", ".join(f"{r['path']}({r['users']}명/{r['views']}뷰)" for r in d.get("ga4", {}).get("top_pages", [])[:3]) or "없음"
    q = ", ".join(f"{r['query']}({r['clicks']}/{r['impr']})" for r in d.get("gsc", {}).get("top_queries", [])[:3]) or "수집중"
    return f"GA4: {g} | GSC: {q}"


# ---------------------------------------------------------------------------
# 고정 셸
# ---------------------------------------------------------------------------

MARK_SVG = """<svg class="mm-mark" viewBox="0 0 48 48" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="6" fill="none" stroke="#38f2c7" stroke-width="3.4"/>
        <path d="M12.6 33.4V15L24 27.1 35.4 15v18.4" fill="none" stroke="#f1f5f9"
              stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="36.2" cy="10.6" r="1.9" fill="#38f2c7"/>
      </svg>"""

GA4 = """<!-- Google Analytics 4 (G-SLP33NQ8TS): 익명 페이지뷰만 집계합니다. -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-SLP33NQ8TS"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-SLP33NQ8TS');
</script>"""

# AdSense: 사이트 소유 확인(meta) + Auto ads 로더. 새 앱 셸에도 기본 포함된다.
# 이 태그가 빠지면 구글 쪽에서 사이트 확인이 풀리므로 지우지 않는다.
ADSENSE = """<!-- AdSense — site ownership + Auto ads. Do not remove: without this tag Google cannot verify the site. -->
<meta name="google-adsense-account" content="ca-pub-4329093663684341">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4329093663684341" crossorigin="anonymous"></script>"""

ICONS = """<link rel="icon" type="image/svg+xml" href="../../assets/icon.svg?v={{BRANDV}}">
<link rel="icon" type="image/png" sizes="192x192" href="../../assets/icon-192.png?v={{BRANDV}}">
<link rel="apple-touch-icon" href="../../assets/icon-192.png?v={{BRANDV}}">"""

FOOT = """<footer class="mm-foot">
  <p class="mm-foot-line"><b>MonoMint</b> — 100% 오리지널 코드 · 서버 없음 · 개인정보 수집 없음</p>
  <p class="mm-foot-note">MonoMint by Carpe.diem · {{TITLE}} {{VER}} · 기록은 이 기기에만 저장됩니다.</p>
  <p class="mm-foot-links">
    <a href="{{UP}}privacy.html">개인정보처리방침</a>
    <span aria-hidden="true">·</span>
    <a href="{{UP}}terms.html">이용약관</a>
    <span aria-hidden="true">·</span>
    <a href="{{UP}}">포털</a>
  </p>
</footer>"""

# 앱 페이지 CSS의 고정 부분. 색·타이포·셸 토큰은 brand.css가 이긴다.
# 여기에는 이 페이지의 레이아웃과, 모델이 쓸 수 있는 컴포넌트만 있다.
BASE_CSS = r"""/* MonoMint app — layout + components. 생성: tools/monomint/agent.py
   색·타이포·셸 토큰은 ../../assets/brand.css 에서 옵니다(뒤에 로드되어 이깁니다). */

*, *::before, *::after { box-sizing: border-box; }
html, body { max-width: 100%; }

body {
  margin: 0;
  min-height: 100dvh;
  background: var(--mm-bg);
  color: var(--mm-ink);
  font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue",
    Arial, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;
  font-size: clamp(14px, 3.7vw, 15.5px);
  line-height: 1.72;
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
  word-break: keep-all;
  overflow-wrap: break-word;
}

.mm-main {
  display: block;
  max-width: 720px;
  margin: 0 auto;
  padding: 20px calc(18px + env(safe-area-inset-left)) 32px calc(18px + env(safe-area-inset-right));
}
@media (max-width: 380px) {
  .mm-main { padding-left: 14px; padding-right: 14px; }
}
.mm-footwrap {
  max-width: 880px;
  margin: 0 auto;
  padding: 0 calc(18px + env(safe-area-inset-left)) 0 calc(18px + env(safe-area-inset-right));
}

/* ---------- 글자 ---------- */
p { margin: 0 0 10px; color: var(--mm-soft); }
p:last-child { margin-bottom: 0; }
h1, h2, h3 { margin: 0 0 10px; color: var(--mm-ink); }
a { color: #9fe9d9; }
b, strong { color: var(--mm-ink); }
img, svg, canvas, video, iframe { max-width: 100%; }
.center { text-align: center; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }

/* 모든 링크·버튼은 44px 이상 (DESIGN.md one-hand rules) */
.mm-main a:not(.btn):not(.mm-btn):not(.mm-navlink) { display: inline-block; min-height: 44px; vertical-align: middle; }
button, [role="button"], summary, select,
input[type="button"], input[type="submit"] { min-width: 44px; min-height: 44px; }
a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible,
textarea:focus-visible, summary:focus-visible {
  outline: 2px solid rgba(56, 242, 199, .62);
  outline-offset: 2px;
}

/* ---------- 카드 ---------- */
.card {
  background: var(--mm-card);
  border: 1px solid var(--mm-line);
  border-radius: 20px;
  padding: 18px 20px;
  margin-bottom: 12px;
}
.card--mint { border-color: rgba(56, 242, 199, .34); }
.card h2, .card h3 { margin-bottom: 8px; }
.card .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }

/* ---------- 격자 ---------- */
.grid { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid > .card { margin-bottom: 0; }
@media (max-width: 460px) { .grid { grid-template-columns: minmax(0, 1fr); } }

/* ---------- 수치 ---------- */
.stat { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.stat-k { font-size: 11.5px; line-height: 1.4; letter-spacing: .04em; color: var(--mm-dim); }
.stat-v {
  font-size: clamp(20px, 6vw, 26px); line-height: 1.2; font-weight: 800; letter-spacing: -.02em;
  font-variant-numeric: tabular-nums; color: var(--mm-ink);
}
.stat-v--mint { color: var(--mm-mint); }
.big-num {
  font-size: clamp(38px, 15vw, 64px); font-weight: 800; letter-spacing: -.03em;
  line-height: 1.05; font-variant-numeric: tabular-nums; text-align: center; color: var(--mm-ink);
}

/* ---------- 버튼 ---------- */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-width: 44px; min-height: 44px; padding: 0 18px;
  border: 0; border-radius: 13px;
  background: linear-gradient(180deg, var(--mm-mint), var(--mm-mint-deep));
  color: var(--mm-mint-ink);
  font: inherit; font-size: 13.5px; font-weight: 800; line-height: 1.2;
  text-decoration: none; cursor: pointer;
  box-shadow: 0 14px 32px -18px rgba(56, 242, 199, .9);
  transition: transform 180ms ease, filter 180ms ease;
}
.btn:hover { filter: brightness(1.04); }
.btn:active { transform: scale(.985); }
.btn--ghost {
  background: transparent; color: var(--mm-ink);
  border: 1px solid var(--mm-line-2); box-shadow: none; font-weight: 700;
}
.btn--wide { display: flex; width: 100%; }
.btn[disabled], .btn[aria-disabled="true"] { opacity: .48; cursor: default; filter: none; }

.chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.chip {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 44px; padding: 0 14px; border-radius: 999px;
  border: 1px solid var(--mm-line-2); background: transparent; color: var(--mm-soft);
  font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
  transition: border-color 180ms ease, color 180ms ease;
}
.chip--on { background: var(--mm-mint); border-color: var(--mm-mint); color: var(--mm-mint-ink); }
.tag {
  display: inline-flex; align-items: center; min-height: 26px; padding: 0 10px;
  border-radius: 999px; border: 1px solid var(--mm-line); color: var(--mm-soft);
  font-size: 11.5px; font-weight: 700;
}

/* ---------- 입력 ---------- */
.field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
.field > label { font-size: 12px; font-weight: 700; color: var(--mm-dim); letter-spacing: .02em; }
input[type="number"], input[type="text"], input[type="search"], input[type="date"], select, textarea {
  width: 100%; min-height: 44px; padding: 0 12px;
  background: var(--mm-bg-2); color: var(--mm-ink);
  border: 1px solid var(--mm-line-2); border-radius: 12px;
  font: inherit; font-variant-numeric: tabular-nums;
}
input[type="range"] { width: 100%; min-height: 44px; accent-color: var(--mm-mint); }
input[type="checkbox"], input[type="radio"] { width: 18px; height: 18px; accent-color: var(--mm-mint); }

/* ---------- 플레이 영역 ---------- */
.board {
  position: relative; width: 100%; max-width: 560px; margin: 0 auto 12px;
  border: 1px solid var(--mm-line); border-radius: 20px; overflow: hidden;
  background: radial-gradient(120% 80% at 50% 0%, #0d1614 0%, var(--mm-bg-2) 58%, var(--mm-bg) 100%);
}
.board canvas, .board svg { display: block; width: 100%; height: auto; }
.hud-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 12px 14px; border-bottom: 1px solid var(--mm-line);
  font-variant-numeric: tabular-nums;
}

/* ---------- 목록·표 ---------- */
.list { margin: 0 0 10px; padding-left: 18px; color: var(--mm-soft); }
.list li { margin-bottom: 6px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
th, td { padding: 10px 8px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--mm-line); line-height: 1.5; }
th { color: var(--mm-dim); font-size: 12px; font-weight: 700; }
tr:last-child td { border-bottom: none; }

/* ---------- 접이식 ---------- */
details {
  background: var(--mm-card); border: 1px solid var(--mm-line);
  border-radius: 14px; padding: 14px 18px; margin-bottom: 10px;
}
summary { cursor: pointer; font-weight: 700; color: var(--mm-ink); display: flex; align-items: center; gap: 10px; }
summary::-webkit-details-marker { display: none; }
summary::after { content: "+"; margin-left: auto; color: var(--mm-dim); font-weight: 700; }
details[open] summary::after { content: "\\2212"; }
details p { margin: 8px 0 0; color: var(--mm-soft); font-size: 14px; }

/* ---------- 잔심부름 ---------- */
.note { font-size: 11.5px; line-height: 1.6; color: var(--mm-dim); }
.hidden, [hidden] { display: none !important; }
.toast {
  position: fixed; left: 50%; bottom: 22px; transform: translate(-50%, 12px);
  opacity: 0; pointer-events: none; z-index: 50;
  background: var(--mm-bg-2); border: 1px solid var(--mm-line-2); border-radius: 999px;
  padding: 10px 16px; font-size: 12.5px; font-weight: 700; color: var(--mm-ink);
  transition: opacity 180ms ease, transform 180ms ease;
}
.toast--show { opacity: 1; transform: translate(-50%, 0); }
/* 결과 공유 줄 — assets/mm-kit.js 의 MMKit.shareBar 가 버튼 2개를 채운다 (320px에서 한 줄) */
.mm-share { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.mm-share .btn { flex: 1 1 132px; min-width: 0; }
code, kbd { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .92em; }
pre {
  max-width: 100%; overflow-x: auto; margin: 0 0 10px;
  background: var(--mm-bg-2); border: 1px solid var(--mm-line);
  border-radius: 12px; padding: 12px 14px; font-size: 13px;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; }
}

/* MM:EXTRA */
/* /MM:EXTRA */
"""

INDEX_TPL = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#060809">
<meta name="description" content="{{DESC}}">
<meta name="robots" content="index,follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MonoMint">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{{TITLE}} · MonoMint">
<meta property="og:description" content="{{DESC}}">
<meta property="og:url" content="{{BASE}}/apps/{{SLUG}}/">
<meta property="og:image" content="{{BASE}}/assets/icon-512.png">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="{{TITLE}} · MonoMint">
<meta name="twitter:description" content="{{DESC}}">
<meta name="twitter:image" content="{{BASE}}/assets/icon-512.png">
<title>{{TITLE}} · MonoMint</title>
<link rel="canonical" href="{{BASE}}/apps/{{SLUG}}/">
<script type="application/ld+json">
{{JSONLD}}
</script>
{{GA4}}
{{ICONS}}
<link rel="stylesheet" href="style.css?v={{VER}}">
<link rel="stylesheet" href="../../assets/brand.css?v={{BRANDV}}">
{{ADSENSE}}
</head>
<body>

<header class="mm-top">
  <div class="mm-top-in">
    <a class="mm-brand" href="../../">
      {{MARK}}
      <span class="mm-brand-txt">
        <b>Mono<span>Mint</span></b>
        <i>NO.{{NO}} · {{NAME}}</i>
      </span>
    </a>
    <div class="mm-top-right">
      <span class="mm-pill">{{VER}}</span>
      <a class="mm-navlink" href="guide.html">가이드</a>
    </div>
  </div>
</header>

<main class="mm-main" id="app">
{{BODY}}
</main>

<div class="mm-footwrap">
{{FOOT}}
</div>

<script src="../../assets/mm-kit.js?v={{KITV}}" defer></script>
<script src="app.js?v={{VER}}" defer></script>

</body>
</html>
"""

GUIDE_TPL = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#060809">
<meta name="description" content="{{DESC}}">
<meta name="robots" content="index,follow">
<meta property="og:type" content="article">
<meta property="og:site_name" content="MonoMint">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{{TITLE}} 가이드 · MonoMint">
<meta property="og:description" content="{{DESC}}">
<meta property="og:url" content="{{BASE}}/apps/{{SLUG}}/guide.html">
<meta property="og:image" content="{{BASE}}/assets/icon-512.png">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="{{TITLE}} 가이드 · MonoMint">
<meta name="twitter:description" content="{{DESC}}">
<meta name="twitter:image" content="{{BASE}}/assets/icon-512.png">
<title>{{TITLE}} 가이드 · MonoMint</title>
<link rel="canonical" href="{{BASE}}/apps/{{SLUG}}/guide.html">
<script type="application/ld+json">
{{JSONLD}}
</script>
{{GA4}}
{{ICONS}}
<link rel="stylesheet" href="../../assets/brand.css?v={{BRANDV}}">
{{ADSENSE}}
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { max-width: 100%; }
  body {
    margin: 0; min-height: 100dvh;
    background: var(--mm-bg); color: var(--mm-ink);
    font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue",
      Arial, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;
    line-height: 1.72; overflow-x: hidden; word-break: keep-all; overflow-wrap: break-word;
    -webkit-font-smoothing: antialiased;
  }
  a { color: #9fe9d9; }
  .wrap { max-width: 880px; margin: 0 auto; padding: 24px calc(18px + env(safe-area-inset-left)) 8px calc(18px + env(safe-area-inset-right)); }
  @media (max-width: 380px) { .wrap { padding-left: 14px; padding-right: 14px; } }
  .hero { padding: 12px 0 24px; border-bottom: 1px solid var(--mm-line); margin-bottom: 28px; }
  .hero h1 { margin: 8px 0 10px; }
  .hero p { margin: 0; color: var(--mm-soft); }
  section { margin-bottom: 30px; }
  section h2 { margin: 0 0 12px; }
  .card { background: var(--mm-card); border: 1px solid var(--mm-line); border-radius: 20px; padding: 18px 20px; }
  .card p { margin: 0 0 8px; color: var(--mm-soft); }
  .card p:last-child { margin-bottom: 0; }
  .steps { margin: 0; padding-left: 20px; color: var(--mm-soft); }
  .steps li { margin-bottom: 10px; line-height: 1.7; }
  .steps li:last-child { margin-bottom: 0; }
  .steps b { color: var(--mm-ink); }
  details { background: var(--mm-card); border: 1px solid var(--mm-line); border-radius: 14px; padding: 14px 18px; margin-bottom: 10px; }
  summary { cursor: pointer; font-weight: 700; color: var(--mm-ink); min-height: 44px; display: flex; align-items: center; gap: 10px; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: "+"; margin-left: auto; color: var(--mm-dim); font-weight: 700; }
  details[open] summary::after { content: "−"; }
  details p { margin: 8px 0 0; color: var(--mm-soft); font-size: 14px; }
  .mm-foot { margin-top: 8px; }
</style>
</head>
<body>

<header class="mm-top">
  <div class="mm-top-in">
    <a class="mm-brand" href="../../">
      {{MARK}}
      <span class="mm-brand-txt">
        <b>Mono<span>Mint</span></b>
        <i>NO.{{NO}} · {{NAME}}</i>
      </span>
    </a>
    <div class="mm-top-right">
      <span class="mm-pill">{{VER}}</span>
      <a class="mm-navlink mm-navlink--mint" href="./">{{CTA}}</a>
    </div>
  </div>
</header>

<main class="wrap">
  <div class="hero">
    <p class="mm-cap">GUIDE · NO.{{NO}}</p>
    <h1 class="mm-h1">{{TITLE}} 가이드</h1>
    <p class="mm-body">{{INTRO}}</p>
  </div>

  <section>
    <h2 class="mm-h2">01 · 사용법</h2>
    <div class="card">
      <ol class="steps">
{{STEPS}}
      </ol>
    </div>
  </section>

  <section id="faq">
    <h2 class="mm-h2">02 · 자주 묻는 질문</h2>
{{FAQ}}
  </section>

  <div class="mm-dock">
    <a class="mm-btn" href="./">{{CTA}}</a>
  </div>

{{FOOT}}
</main>

</body>
</html>
"""


# ---------------------------------------------------------------------------
# 조립 도우미
# ---------------------------------------------------------------------------

def _attr(v: str) -> str:
    return _html.escape(str(v or ""), quote=True)


def _text(v: str) -> str:
    return _html.escape(str(v or ""), quote=False)


def _region(text: str, a: str, b: str) -> str | None:
    i = text.find(a)
    if i < 0:
        return None
    j = text.find(b, i + len(a))
    if j < 0:
        return None
    return text[i + len(a):j]


def _put_region(text: str, a: str, b: str, new: str) -> str | None:
    i = text.find(a)
    if i < 0:
        return None
    j = text.find(b, i + len(a))
    if j < 0:
        return None
    return text[:i + len(a)] + new + text[j:]


def _name_of(slug: str) -> str:
    core = re.sub(r"^\d{2}[-_]", "", slug)
    return re.sub(r"[-_]+", " ", core).strip().upper()[:24] or "APP"


def _no_of(slug: str) -> str:
    m = re.match(r"^(\d{2})", slug)
    return m.group(1) if m else "00"


def _safe_slug(slug: str, no: str) -> str:
    s = re.sub(r"[^a-z0-9-]+", "-", str(slug or "").lower()).strip("-")
    s = re.sub(r"-{2,}", "-", s)
    if not re.match(r"^\d{2}-", s):
        s = f"{no}-{s or 'app'}"
    return s[:60]


def _parse_json(raw: str) -> dict | None:
    """모델 응답에서 JSON 객체 하나를 꺼낸다. 코드펜스·앞뒤 설명·끝 쉼표를 견딘다."""
    if not raw:
        return None
    t = raw.strip()
    t = re.sub(r"^```[A-Za-z0-9_-]*[ \t]*\r?\n", "", t)
    t = re.sub(r"\r?\n?```\s*$", "", t).strip()
    cands = [t]
    i, j = t.find("{"), t.rfind("}")
    if 0 <= i < j:
        cands.append(t[i:j + 1])
    for cand in cands:
        for attempt in (cand, re.sub(r",\s*([}\]])", r"\1", cand)):
            try:
                v = json.loads(attempt, strict=False)
            except ValueError:
                continue
            if isinstance(v, dict):
                return v
    return None


def _as_list(v) -> list[str]:
    if isinstance(v, str):
        v = [v]
    if not isinstance(v, list):
        return []
    out = []
    for item in v:
        if isinstance(item, dict):
            item = item.get("text") or item.get("step") or item.get("title") or ""
        item = str(item).strip()
        if item:
            out.append(item)
    return out


def _as_faq(v) -> list[dict]:
    if not isinstance(v, list):
        return []
    out = []
    for item in v:
        if isinstance(item, dict):
            q = str(item.get("q") or item.get("question") or "").strip()
            a = str(item.get("a") or item.get("answer") or "").strip()
        elif isinstance(item, (list, tuple)) and len(item) >= 2:
            q, a = str(item[0]).strip(), str(item[1]).strip()
        else:
            continue
        if q and a:
            out.append({"q": q, "a": a})
    return out


def _fold(body: str, css: str, js: str) -> tuple[str, str, str]:
    """모델이 지시를 어기고 body 안에 style·script를 넣었으면 해당 파일로 옮긴다."""
    styles = re.findall(r"(?is)<style[^>]*>(.*?)</style>", body)
    if styles:
        css = (css + "\n" + "\n".join(s.strip() for s in styles)).strip()
    body = re.sub(r"(?is)<style[^>]*>.*?</style>", "", body)
    scripts = re.findall(r"(?is)<script\b[^>]*>(.*?)</script>", body)
    if scripts:
        js = (js + "\n" + "\n".join(s.strip() for s in scripts if s.strip())).strip()
    body = re.sub(r"(?is)<script\b[^>]*>.*?</script>", "", body)
    body = re.sub(r"(?is)<script\b[^>]*/?>", "", body)
    body = re.sub(r"(?is)<link\b[^>]*>", "", body)
    body = re.sub(r"(?is)</?(html|head|body|meta|title)\b[^>]*>", "", body)
    body = re.sub(r"(?is)<!doctype[^>]*>", "", body)
    body = body.replace(BODY_OPEN, "").replace(BODY_CLOSE, "")
    return body.strip(), css.strip(), js.strip()


def _jsonld(kind: str, title: str, desc: str, slug: str, faq: list[dict] | None = None) -> str:
    app_type = "GameApplication" if kind == "game" else "UtilitiesApplication"
    graph = [{
        "@type": "WebApplication",
        "name": title,
        "url": f"{BASE}/apps/{slug}/",
        "description": desc,
        "applicationCategory": app_type,
        "operatingSystem": "Any web browser (mobile or desktop)",
        "inLanguage": "ko",
        "isAccessibleForFree": True,
        "publisher": {"@type": "Organization", "name": "MonoMint", "url": f"{BASE}/"},
    }]
    if faq:
        graph.append({
            "@type": "FAQPage",
            "@id": f"{BASE}/apps/{slug}/guide.html#faq",
            "mainEntity": [
                {"@type": "Question", "name": f["q"],
                 "acceptedAnswer": {"@type": "Answer", "text": f["a"]}}
                for f in faq[:6]
            ],
        })
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=1)


def _fill(tpl: str, **kw) -> str:
    out = tpl
    for k, v in kw.items():
        out = out.replace("{{" + k + "}}", str(v))
    return out


def _render_index(plan: dict, parts: dict, ver: str) -> str:
    slug, title, desc = plan["slug"], plan["title"], plan.get("desc", "")
    return _fill(
        INDEX_TPL,
        SLUG=slug, TITLE=_text(title), DESC=_attr(desc),
        NO=_no_of(slug), NAME=_name_of(slug), VER=ver, BRANDV=BRAND_VER, KITV=KIT_VER,
        BASE=BASE, MARK=MARK_SVG, GA4=GA4, ADSENSE=ADSENSE,
        ICONS=_fill(ICONS, BRANDV=BRAND_VER),
        JSONLD=_jsonld(plan.get("kind", "app"), title, desc, slug),
        BODY=f"{BODY_OPEN}\n{parts.get('body_html', '').strip()}\n{BODY_CLOSE}",
        FOOT=_fill(FOOT, TITLE=_text(title), VER=ver, UP="../../"),
    )


def _render_style(css_extra: str) -> str:
    extra = (css_extra or "").strip()
    return BASE_CSS.replace(f"{CSS_OPEN}\n{CSS_CLOSE}",
                            f"{CSS_OPEN}\n{extra}\n{CSS_CLOSE}" if extra else f"{CSS_OPEN}\n{CSS_CLOSE}")


def _render_guide(plan: dict, parts: dict, ver: str) -> str:
    slug, title, desc = plan["slug"], plan["title"], plan.get("desc", "")
    faq = parts.get("faq") or []
    intro = parts.get("guide_intro") or desc
    steps = parts.get("guide_steps") or []
    if not steps:
        steps = ["앱을 열고 화면의 주 버튼으로 시작합니다."]
    steps_html = "\n".join(f"        <li>{_text(s)}</li>" for s in steps[:8])
    faq_html = "\n".join(
        f'    <details>\n      <summary>{_text(f["q"])}</summary>\n      <p>{_text(f["a"])}</p>\n    </details>'
        for f in faq[:6]
    ) or '    <div class="card"><p>자주 묻는 질문은 앱을 쓰면서 계속 보강합니다.</p></div>'
    cta = "지금 플레이" if plan.get("kind") == "game" else "바로 쓰기"
    return _fill(
        GUIDE_TPL,
        SLUG=slug, TITLE=_text(title), DESC=_attr(desc),
        NO=_no_of(slug), NAME=_name_of(slug), VER=ver, BRANDV=BRAND_VER, BASE=BASE,
        MARK=MARK_SVG, GA4=GA4, ADSENSE=ADSENSE, ICONS=_fill(ICONS, BRANDV=BRAND_VER),
        JSONLD=_jsonld(plan.get("kind", "app"), title, desc, slug, faq),
        INTRO=_text(intro), STEPS=steps_html, FAQ=faq_html, CTA=cta,
        FOOT=_fill(FOOT, TITLE=_text(title), VER=ver, UP="../../"),
    )


def _write_app(slug: str, plan: dict, parts: dict, ver: str = APP_VER) -> list[Path]:
    d = APPS / slug
    d.mkdir(parents=True, exist_ok=True)
    files = {
        "index.html": _render_index(plan, parts, ver),
        "style.css": _render_style(parts.get("css_extra", "")),
        "app.js": (parts.get("app_js") or "").strip() + "\n",
        "guide.html": _render_guide(plan, parts, ver),
    }
    written = []
    for name, body in files.items():
        p = d / name
        p.write_text(body, encoding="utf-8")
        written.append(p)
    return written


# ---------------------------------------------------------------------------
# 등록: qa.py · sitemap.xml · 포털 카드
# ---------------------------------------------------------------------------

def _register_qa(slug: str, ver: str = APP_VER) -> bool:
    p = ROOT / "tools" / "qa.py"
    t = p.read_text(encoding="utf-8")
    if f'"apps/{slug}/"' in t:
        return False
    anchor = '    {"path": "privacy.html"'
    if anchor not in t:
        raise RuntimeError("qa.py의 PAGES 등록 지점을 찾지 못했다")
    ins = (f'    {{"path": "apps/{slug}/", "label": "/apps/{slug}/", "pill": "{ver}"}},\n'
           f'    {{"path": "apps/{slug}/guide.html", "label": "/apps/{slug}/guide.html", "pill": "{ver}"}},\n')
    p.write_text(t.replace(anchor, ins + anchor, 1), encoding="utf-8")
    return True


def _sync_qa_pill(slug: str, ver: str) -> int:
    p = ROOT / "tools" / "qa.py"
    t = p.read_text(encoding="utf-8")
    new, n = re.subn(rf'("path": "apps/{re.escape(slug)}/[^"]*"[^}}]*?"pill": ")(v[\d.]+)',
                     lambda m: m.group(1) + ver, t)
    if n:
        p.write_text(new, encoding="utf-8")
    return n


def _register_sitemap(slug: str) -> list[str]:
    p = ROOT / "sitemap.xml"
    t = p.read_text(encoding="utf-8")
    today = date.today().isoformat()
    added = []
    for path, prio, freq in ((f"apps/{slug}/", "0.9", "weekly"), (f"apps/{slug}/guide.html", "0.8", "monthly")):
        loc = f"{BASE}/{path}"
        if f"<loc>{loc}</loc>" in t:
            t = re.sub(rf"<loc>{re.escape(loc)}</loc>\s*<lastmod>[^<]*</lastmod>",
                       f"<loc>{loc}</loc>\n    <lastmod>{today}</lastmod>", t)
            continue
        block = (f'  <url>\n    <loc>{loc}</loc>\n    <lastmod>{today}</lastmod>\n'
                 f'    <changefreq>{freq}</changefreq>\n    <priority>{prio}</priority>\n  </url>\n')
        if "</urlset>" not in t:
            raise RuntimeError("sitemap.xml에 </urlset>이 없다")
        t = t.replace("</urlset>", block + "</urlset>", 1)
        added.append(loc)
    p.write_text(t, encoding="utf-8")
    return added


def _card_html(plan: dict) -> str:
    slug, title, desc = plan["slug"], plan["title"], plan.get("desc", "")
    cta = "지금 플레이" if plan.get("kind") == "game" else "바로 쓰기"
    tags = _as_list(plan.get("tags"))[:5]
    tags_html = ("\n          <div class=\"tags\">" + "".join(f"<span>{_text(t)}</span>" for t in tags) + "</div>") if tags else ""
    return f"""    <!--MM:CARD:{slug}-->
    <div class="card card--live">
      <a class="card-main" href="apps/{slug}/" data-app-id="{slug}">
        <div class="card-body">
          <p class="kicker"><span class="dot"></span>NO.{_no_of(slug)} · PLAYABLE</p>
          <h2>{_text(title)}</h2>
          <p class="desc">{_text(desc)}</p>{tags_html}
          <span class="cta">{cta} <i aria-hidden="true">→</i></span>
        </div>
      </a>
      <div class="card-aux">
        <a class="card-guide mm-btn mm-btn--ghost mm-btn--chip" href="apps/{slug}/guide.html">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4.5 5.2c2.6-.9 5-.9 7.5.6v13c-2.5-1.5-4.9-1.5-7.5-.6zM19.5 5.2c-2.6-.9-5-.9-7.5.6v13c2.5-1.5 4.9-1.5 7.5-.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
          </svg>
          가이드·사용법
        </a>
        <a class="card-daily" href="apps/{slug}/">{cta} <i aria-hidden="true">→</i></a>
      </div>
    </div>
    <!--/MM:CARD:{slug}-->
"""


def _register_card(plan: dict) -> bool:
    p = ROOT / "index.html"
    t = p.read_text(encoding="utf-8")
    if f'data-app-id="{plan["slug"]}"' in t:
        return False
    anchor = '  </section>\n\n  <footer class="mm-foot">'
    if anchor not in t:
        raise RuntimeError("포털 index.html의 앱 그리드 끝을 찾지 못했다")
    p.write_text(t.replace(anchor, _card_html(plan) + "\n" + anchor, 1), encoding="utf-8")
    return True


def _bump_version(slug: str) -> str:
    """앱 패치 버전을 올리고 pill·?v=·qa.py 기대값·sitemap lastmod를 같이 맞춘다."""
    idx = APPS / slug / "index.html"
    t = idx.read_text(encoding="utf-8")
    m = re.search(r'<span class="mm-pill">(v\d+\.\d+\.\d+)</span>', t)
    if not m:
        return APP_VER
    old = m.group(1)
    major, minor, patch = old.lstrip("v").split(".")
    new = f"v{major}.{minor}.{int(patch) + 1}"
    for name in ("index.html", "guide.html"):
        f = APPS / slug / name
        if not f.exists():
            continue
        txt = f.read_text(encoding="utf-8")
        f.write_text(txt.replace(old, new), encoding="utf-8")
    _sync_qa_pill(slug, new)
    _register_sitemap(slug)
    return new


def _sync_pill_from_file(slug: str) -> str:
    """파일에 적힌 pill을 qa.py 기대값과 맞춘다(버전 올리기를 되돌렸을 때)."""
    idx = APPS / slug / "index.html"
    if not idx.exists():
        return ""
    m = re.search(r'<span class="mm-pill">(v\d+\.\d+\.\d+)</span>', idx.read_text(encoding="utf-8"))
    if m:
        _sync_qa_pill(slug, m.group(1))
        return m.group(1)
    return ""


# ---------------------------------------------------------------------------
# 되돌리기 — QA가 끝내 실패한 앱은 main에 남기지 않는다
# ---------------------------------------------------------------------------

def unregister_app(slug: str) -> list[str]:
    """qa.py · sitemap.xml · 포털 카드에서 이 앱의 등록만 걷어낸다(다른 변경은 그대로)."""
    undone = []
    qa_p = ROOT / "tools" / "qa.py"
    t = qa_p.read_text(encoding="utf-8")
    lines = t.splitlines(keepends=True)
    kept = [ln for ln in lines if f'"apps/{slug}/' not in ln]
    if len(kept) != len(lines):
        qa_p.write_text("".join(kept), encoding="utf-8")
        undone.append("qa.py 등록 해제")

    sm_p = ROOT / "sitemap.xml"
    t = sm_p.read_text(encoding="utf-8")
    new = t
    for path in (f"apps/{slug}/", f"apps/{slug}/guide.html"):
        loc = f"{BASE}/{path}"
        new = re.sub(rf"\s*<url>\s*<loc>{re.escape(loc)}</loc>.*?</url>", "", new, flags=re.S)
    if new != t:
        sm_p.write_text(new, encoding="utf-8")
        undone.append("sitemap.xml 해제")

    idx_p = ROOT / "index.html"
    t = idx_p.read_text(encoding="utf-8")
    new = re.sub(rf"    <!--MM:CARD:{re.escape(slug)}-->.*?    <!--/MM:CARD:{re.escape(slug)}-->\n\n",
                 "", t, flags=re.S)
    if new == t:
        new = _put_region(t, f"<!--MM:CARD:{slug}-->", f"<!--/MM:CARD:{slug}-->", "")
        if new is not None:
            new = re.sub(rf"\n[ \t]*<!--MM:CARD:{re.escape(slug)}-->\s*<!--/MM:CARD:{re.escape(slug)}-->[ \t]*\n",
                         "\n", new)
    if new is not None and new != t:
        idx_p.write_text(new, encoding="utf-8")
        undone.append("포털 카드 제거")
    return undone


def snapshot_app(slug: str) -> dict[str, str]:
    """개선 전 파일 내용을 메모리에 보관한다(git 상태와 무관하게 되돌리기 위해)."""
    d = APPS / slug
    if not d.exists():
        return {}
    return {p.name: p.read_text(encoding="utf-8") for p in sorted(d.iterdir())
            if p.is_file() and p.suffix in (".html", ".css", ".js")}


def restore_app(slug: str, snap: dict[str, str]) -> list[str]:
    d = APPS / slug
    restored = []
    for name, text in snap.items():
        p = d / name
        p.write_text(text, encoding="utf-8")
        restored.append(name)
    _sync_pill_from_file(slug)
    return restored


def revert_app(slug: str, new_app: bool, snapshot: dict[str, str] | None = None) -> list[str]:
    """새 앱이면 폴더째 지우고 등록을 해제, 기존 앱이면 개선 전 파일로 되돌린다."""
    undone = []
    if new_app:
        d = APPS / slug
        if d.exists():
            shutil.rmtree(d)
            undone.append(f"apps/{slug}/ 삭제")
        undone += unregister_app(slug)
        return undone
    if snapshot:
        undone += [f"{n} 복구" for n in restore_app(slug, snapshot)]
    else:
        res = subprocess.run(["git", "checkout", "--", f"apps/{slug}"], cwd=ROOT,
                             capture_output=True, text=True, encoding="utf-8", errors="replace")
        undone.append(f"apps/{slug}/ git checkout" if res.returncode == 0 else f"apps/{slug}/ 되돌리기 실패")
        _sync_pill_from_file(slug)
    return undone


# ---------------------------------------------------------------------------
# 부품 읽기·쓰기 (개선·수리용)
# ---------------------------------------------------------------------------

def _read_parts(slug: str) -> dict | None:
    d = APPS / slug
    idx_p, css_p, js_p = d / "index.html", d / "style.css", d / "app.js"
    if not idx_p.exists():
        return None
    body = _region(idx_p.read_text(encoding="utf-8"), BODY_OPEN, BODY_CLOSE)
    if body is None:
        return None
    css = css_p.read_text(encoding="utf-8") if css_p.exists() else ""
    extra = _region(css, CSS_OPEN, CSS_CLOSE)
    js = js_p.read_text(encoding="utf-8") if js_p.exists() else ""
    return {
        "body_html": (body or "").strip(),
        "css_extra": (extra or "").strip(),
        "app_js": js.strip(),
    }


def _write_part(slug: str, part: str, content: str) -> bool:
    d = APPS / slug
    content = (content or "").strip()
    if part == "app_js":
        low = content.lower()
        if "<!doctype" in low or "<html" in low:
            return False
        (d / "app.js").write_text(content + "\n", encoding="utf-8")
        return True
    if part == "css_extra":
        (d / "style.css").write_text(_render_style(content), encoding="utf-8")
        return True
    if part == "body_html":
        body, css_add, js_add = _fold(content, "", "")
        if not body:
            return False
        idx_p = d / "index.html"
        t = idx_p.read_text(encoding="utf-8")
        new = _put_region(t, BODY_OPEN, BODY_CLOSE, "\n" + body + "\n")
        if new is None:
            return False
        idx_p.write_text(new, encoding="utf-8")
        if css_add:
            cur = _read_parts(slug) or {}
            _write_part(slug, "css_extra", (cur.get("css_extra", "") + "\n" + css_add).strip())
        if js_add:
            cur = _read_parts(slug) or {}
            _write_part(slug, "app_js", (cur.get("app_js", "") + "\n" + js_add).strip())
        return True
    return False


def _clip(s: str) -> str:
    s = s or ""
    return s if len(s) <= PART_LIMIT else s[:PART_LIMIT] + "\n/* …이하 생략(파일이 너무 길어 앞부분만 전달) */"


def _title_of(slug: str) -> str:
    p = APPS / slug / "index.html"
    if not p.exists():
        return slug
    m = re.search(r"<title>(.*?)</title>", p.read_text(encoding="utf-8"), re.S)
    return re.sub(r"\s*·\s*MonoMint\s*$", "", m.group(1)).strip() if m else slug


# ---------------------------------------------------------------------------
# 프롬프트
# ---------------------------------------------------------------------------

CLASS_MENU = """- 카드: `.card` / 강조 `.card--mint` / 안쪽 2단 `.row`
- 격자: `.grid` (2열, 작은 화면 1열)
- 수치: `.stat` + `.stat-k`(라벨) + `.stat-v`(값) / `.stat-v--mint` / 큰 숫자 `.big-num`
- 버튼: `.btn`(민트 주 버튼) / `.btn--ghost`(보조) / `.btn--wide`(전체 폭)
- 선택: `.chips` + `.chip` / 켜짐 `.chip--on`
- 입력: `.field` + `<label>` + `input` / `input[type=range]`
- 플레이 영역: `.board`(테두리·라운드·안쪽 배경) / `.hud-row`(위쪽 정보 줄)
- 목록: `<ul class="list">` / 라벨 `.tag` / 작은 안내 `.note`
- 표: `table`·`th`·`td` 기본 스타일 있음 / 접이식: `details`+`summary`
- 유틸: `.center` / `.hidden` / `.toast`+`.toast--show` / `.mono` / `code`·`pre`
- 결과 공유: 결과 영역에 빈 `<div class="mm-share"></div>` 1개 → app_js에서 `MMKit.shareBar(그 요소, function () { return {title, big, lines, text}; })` 1회 호출(이미지 저장·공유 버튼과 워터마크 이미지는 셸이 만든다)
- 최근 기록·연속 사용: `var log = MMKit.log('앱 슬러그')` → 한 판 끝에 `log.add(점수)`, 화면에는 `log.recent(5)`·`log.best()`·`log.streak()`(낮을수록 좋은 점수는 `MMKit.log(슬러그, {lowerIsBetter: true})`)"""

RULES = """1. UI 문구는 한국어 짧은 문장(과장·감탄·마케팅 형용사 0개), 영어는 라벨·버전에만 쓴다.
2. 색은 민트 계열(--mm-mint) 하나를 쓰고, 게임 연출에만 금색 #ffd76a·코랄 #ff7a6b를 더한다.
3. 외부 요청 0건: 웹폰트·CDN·외부 이미지 0개, 그림은 CSS·인라인 SVG로 그린다.
4. 320px에서 가로 스크롤 0px(document.scrollWidth = clientWidth).
5. 누를 수 있는 요소는 너비·높이 각각 44px 이상.
6. 콘솔 에러 0건: querySelector 결과는 null을 확인한 뒤 쓰고, 모든 변수는 선언한 뒤 쓴다.
7. 기록은 localStorage 키 1개에 JSON으로 저장한다(최근 기록·최고 기록·연속 사용일은 MMKit.log가 따로 맡으니 직접 만들지 않는다).
8. 주 액션은 1개: 첫 화면에서 무엇을 하는 앱인지 바로 보이게 한다.
9. 조작 요소에는 id를 준다(예: id="start", id="score")."""


def _build_prompt(plan: dict, strict: bool = False) -> str:
    slug = plan["slug"]
    kind = plan.get("kind", "app")
    lead = ("이전 응답을 JSON으로 읽지 못했다. 이번에는 설명·코드블록 없이 "
            "'{' 로 시작해 '}' 로 끝나는 JSON 객체 하나만 출력하라.\n\n") if strict else ""
    return f"""{lead}[목표]
MonoMint 웹아케이드의 새 앱 apps/{slug}/ 4개 파일(index.html·style.css·app.js·guide.html)의 부품을 만들어,
G1~G5를 모두 충족하는 최종 결과물을 낸다.

[이유]
방문자가 320px 폰에서 바로 쓰는 공개 페이지다. 링크·광고(AdSense)·검색이 정상 동작해야 하고,
검증(G1~G5)을 통과한 결과만 배포된다.

[완료 기준 — 아래 G1~G5를 모두 충족한 최종 상태]
{gate.criteria_text()}

[지켜야 하는 단계 — 이 두 가지뿐이다]
1. 부품 전체를 JSON 하나로 낸다(각 부품은 시작부터 끝까지 완성된 실행 코드).
2. 조립된 4개 파일은 G1~G5로 한 번에 평가된다.

[이번 앱]
번호: NO.{_no_of(slug)}
슬러그: {slug}
제목: {plan.get('title','')}
설명: {plan.get('desc','')}
종류: {kind}  (game=놀거리, tool=계산·변환·도구)
핵심 동작: {plan.get('core_mechanic','')}
이미 있는 앱: {_apps()}

[출력 — JSON 객체 하나만, 코드블록 없이]
{{"css_extra": "이 앱에만 필요한 CSS", "body_html": "<main> 안쪽 마크업", "app_js": "이 앱의 자바스크립트", "guide_intro": "가이드 첫 문단 1~2문장", "guide_steps": ["사용법 1", "사용법 2", "사용법 3"], "faq": [{{"q": "질문", "a": "답"}}]}}

- css_extra: 기존 클래스로 부족한 부분만 담고, 색은 var(--mm-*) 토큰만 쓴다.
- body_html: `<main>` 안쪽 마크업만 담는다. 문서 뼈대(`<html>`·`<head>`·`<body>`·`<style>`·`<script>`·`<link>`·`<meta>`)·`<footer>`·상단 바는 고정 템플릿이 담당한다. 인라인 style 속성은 0개.
- app_js: `document.addEventListener('DOMContentLoaded', ...)` 안에서 초기화하고, 브라우저 기본 API만으로 동작한다. 셸이 `window.MMKit`을 app.js보다 먼저 불러온다(`if (window.MMKit)`로 확인 후 쓴다).
- guide_intro: 무슨 앱이고 한 판이 어떻게 흘러가는지 1~2문장.
- guide_steps: 3~6개, 각 40자 이내, 동작 순서대로.
- faq: 3~4개, 실제로 궁금할 것만.

[이미 있는 클래스 — 새로 만들지 말고 이걸 써라]
{CLASS_MENU}

[규칙 — 하나라도 어기면 폐기]
{RULES}

[참고 스타일 메모]
{collector.get_refs(600)}"""


def _heal_prompt(slug: str, issues: list[str], parts: dict, targets: list[str]) -> str:
    rows = "\n".join(f"- {i}" for i in issues[:12])
    return f"""[목표]
apps/{slug}/ ({_title_of(slug)})가 G1~G5를 모두 충족하는 최종 상태가 된다.
아래 불합격 항목 전부를 해소한 부품 전체를 한 번에 낸다.

[이유]
이 앱은 공개 페이지다. 방문자가 320px 폰에서 콘솔 에러 없이 쓰고, 누를 요소가 44px 이상이며, 링크·광고·버전 표시가 정상 동작해야 한다.

[완료 기준 — 아래 G1~G5를 모두 충족한 최종 상태]
{gate.criteria_text()}

[불합격 항목 — 파일·위치·사유]
{rows}

[우선 고칠 부품] {", ".join(targets)}

[현재 body_html]
{_clip(parts.get('body_html', ''))}

[현재 css_extra]
{_clip(parts.get('css_extra', ''))}

[현재 app_js]
{_clip(parts.get('app_js', ''))}

[출력 — JSON 하나만]
{{"app_js": "고친 전체 app_js", "css_extra": "고친 전체 css_extra", "body_html": "고친 전체 body_html"}}
실제로 바꾸는 부품만 키로 넣고, 그 부품은 시작부터 끝까지 완성된 실행 코드로 낸다.

[지켜야 하는 단계 — 이 두 가지뿐이다]
1. 불합격 항목 전부를 함께 고친 부품 전체를 낸다.
2. 그 결과는 G1~G5로 다시 한 번에 평가된다(재시도 최대 {MAX_HEAL_ROUNDS}회).

[작성 기준]
- 결과물은 완성된 실행 코드다: '…'·'(생략)'·'기존과 동일' 표기 0개.
- 고정 셸(상단 바·푸터·GA4·brand.css 링크)의 현재 마크업을 문자 단위로 그대로 보존한다.
- 색은 var(--mm-*) 토큰만 쓴다. UI 문구는 짧은 한국어다(감탄·과장 형용사 0개).
- 외부 요청 0건: script src·link href·img src는 페이지 안 코드와 저장소 상대경로만 쓴다.
- 320px 가로 스크롤 0px, 누를 요소 너비·높이 각각 44px 이상, 콘솔 에러 0건을 만족한다.
- body_html은 <main> 안쪽만 담고, 기존 id·클래스를 유지한다."""


def _improve_prompt(slug: str, instruction: str, parts: dict) -> str:
    return f"""[목표]
apps/{slug}/ ({_title_of(slug)})에 지시 1건을 반영한 최종 결과물을 만든다.
지시: {instruction}

[이유]
이 앱은 공개 페이지다. 방문자가 320px 폰에서 바로 쓰고, 링크·광고·버전 표시가 정상 동작해야 한다.

[완료 기준 — 아래 G1~G5를 모두 충족한 최종 상태]
{gate.criteria_text()}

[지켜야 하는 단계 — 이 두 가지뿐이다]
1. 지시를 반영한 부품 전체를 JSON 하나로 낸다(각 부품은 시작부터 끝까지 완성된 실행 코드).
2. 결과물은 G1~G5로 한 번에 평가된다.

[현재 body_html]
{_clip(parts.get('body_html', ''))}

[현재 css_extra]
{_clip(parts.get('css_extra', ''))}

[현재 app_js]
{_clip(parts.get('app_js', ''))}

[출력 — JSON 하나만]
{{"body_html": "고친 전체 body_html", "css_extra": "고친 전체 css_extra", "app_js": "고친 전체 app_js"}}
실제로 바꾸는 부품만 키로 넣고, 그 부품은 완성된 실행 코드로 낸다.

[작성 기준]
- 고정 셸(상단 바·푸터·GA4·brand.css 링크)의 현재 마크업을 문자 단위로 그대로 보존한다. body_html은 `<main>` 안쪽만 담는다.
- 지시와 관계없는 섹션·id·클래스는 그대로 보존한다.
{RULES}
- 출력은 JSON 객체 1개다(설명·코드블록 0개)."""


# ---------------------------------------------------------------------------
# 기획
# ---------------------------------------------------------------------------

def plan_app(idea: str = "") -> dict:
    apps = _apps()
    no = f"{len(apps) + 1:02d}"
    hint = idea or "Pick a viral 1-minute Korean browser micro-game or utility."
    p = (f'Plan next MonoMint Web Arcade app (#060809 dark, Korean UI). Existing: {apps}. '
         f'GA4: {_stats()}. Refs: {collector.get_refs(800)}. Idea: {hint}. '
         f'Return ONLY JSON: {{"slug":"{no}-kebab-name","title":"한국어 제목","desc":"1~2문장",'
         f'"kind":"game|tool","tags":["3~4개"],"core_mechanic":"핵심 동작"}}')
    prov, raw = router.ask(p, max_tokens=1500, temperature=0.4, use_cache=False, tier="hard", thinking_level="LOW")
    d = _json(raw) or {}
    if not d.get("slug") or not d.get("title"):
        raise RuntimeError(f"기획 JSON을 받지 못했다: {raw[:200]}")
    d["slug"] = _safe_slug(d["slug"], no)
    d["no"] = no
    d["provider"] = prov
    d.setdefault("kind", "game")
    d.setdefault("desc", "")
    return d


# ---------------------------------------------------------------------------
# 제작
# ---------------------------------------------------------------------------

def _validate_parts(data: dict | None) -> tuple[bool, str]:
    if not isinstance(data, dict):
        return False, "JSON 객체가 아니다"
    body = data.get("body_html")
    js = data.get("app_js")
    if not isinstance(body, str) or len(body.strip()) < 80:
        return False, "body_html이 없거나 너무 짧다"
    if not isinstance(js, str) or len(js.strip()) < 30:
        return False, "app_js가 없거나 너무 짧다"
    return True, ""


def _ask_parts(plan: dict) -> tuple[dict, str]:
    last = ""
    for attempt in (1, 2):
        p = _build_prompt(plan, strict=(attempt == 2))
        prov, raw = router.ask(p, max_tokens=8000, temperature=0.25 if attempt == 1 else 0.15,
                              use_cache=False, tier="hard", thinking_level="LOW")
        data = _parse_json(raw)
        ok, why = _validate_parts(data)
        if ok:
            return data, prov
        last = why
        print(f"[재시도 {attempt}/2] 부품 JSON 검증 실패: {why}", flush=True)
    raise RuntimeError(f"모델이 쓸 만한 부품 JSON을 주지 않았다: {last}")


def _normalize(data: dict) -> dict:
    body, css, js = _fold(str(data.get("body_html") or ""),
                          str(data.get("css_extra") or ""),
                          str(data.get("app_js") or ""))
    return {
        "body_html": body,
        "css_extra": css,
        "app_js": js,
        "guide_intro": str(data.get("guide_intro") or "").strip(),
        "guide_steps": _as_list(data.get("guide_steps"))[:8],
        "faq": _as_faq(data.get("faq"))[:6],
    }


def build_app(plan: dict) -> dict:
    slug = _safe_slug(plan["slug"], plan.get("no") or _no_of(plan["slug"]))
    plan = {**plan, "slug": slug}
    new_app = not (APPS / slug).exists()
    data, prov = _ask_parts(plan)
    parts = _normalize(data)
    files = _write_app(slug, plan, parts)
    qa_added = _register_qa(slug)
    sitemap_added = _register_sitemap(slug)
    card_added = _register_card(plan)
    print(f"[제작 완료] apps/{slug}/ ({prov}) "
          f"body {len(parts['body_html'])}자 · css {len(parts['css_extra'])}자 · js {len(parts['app_js'])}자 "
          f"| qa {'추가' if qa_added else '이미 있음'} · sitemap {len(sitemap_added)}건 · 카드 {'추가' if card_added else '이미 있음'}",
          flush=True)
    return {
        "slug": slug, "provider": prov, "new_app": new_app,
        "files": [str(f.relative_to(ROOT)) for f in files],
        "qa_registered": qa_added, "sitemap_added": sitemap_added, "card_added": card_added,
        "sizes": {k: len(v) if isinstance(v, str) else len(v) for k, v in parts.items()},
    }


# ---------------------------------------------------------------------------
# 개선
# ---------------------------------------------------------------------------

def improve_app(slug: str, instruction: str) -> dict:
    parts = _read_parts(slug)
    if parts is None:
        raise RuntimeError(f"apps/{slug}/ 에는 템플릿 마커가 없어 자동 개선할 수 없다(손으로 만든 앱)")
    if not instruction.strip():
        raise RuntimeError("개선 지시가 비었다")
    prov, raw = router.ask(_improve_prompt(slug, instruction, parts), max_tokens=8000,
                           temperature=0.25, use_cache=False, tier="hard", thinking_level="LOW")
    data = _parse_json(raw) or {}
    changed = []
    for k in ("css_extra", "body_html", "app_js"):
        v = data.get(k)
        if not isinstance(v, str) or not v.strip():
            continue
        if v.strip() == (parts.get(k) or "").strip():
            continue
        if _write_part(slug, k, v):
            changed.append(k)
    if not changed:
        print(f"[개선] {slug}: 적용된 변경 없음", flush=True)
        return {"slug": slug, "provider": prov, "changed": [], "version": None}
    ver = _bump_version(slug)
    print(f"[개선] {slug}: {', '.join(changed)} → {ver} ({prov})", flush=True)
    return {"slug": slug, "provider": prov, "changed": changed, "version": ver}


# ---------------------------------------------------------------------------
# 패치 개선 — 템플릿 마커가 없는 앱(01~04)도 고친다
# ---------------------------------------------------------------------------

PATCH_FILES = ("index.html", "style.css", "app.js", "guide.html")
PATCH_LIMIT = 12000      # 프롬프트에 넣는 파일 1개 최대 글자
PATCH_TOTAL = 26000      # 프롬프트에 넣는 파일 합계 상한(토큰 절약)
PATCH_MAX_EDITS = 3      # 한 번에 적용하는 find/replace 최대 개수
SHELL_MUST = ("google-adsense-account", "G-SLP33NQ8TS")   # 셸에서 사라지면 안 되는 표식

# 지시에 따라 미리 넣을 파일을 고른다(전부 넣으면 토큰이 4배 든다). index.html은 기본 포함.
# 가이드 지시는 guide.html을 먼저 넣는다 — index.html이 예산을 먹어 guide.html이 빠지면
# "허용 밖 파일"로 아무것도 못 고치고 '변경 없음'으로 끝난다(2026-12-13, 큐 3건 실측).
_GUIDE_HINT = re.compile(r"가이드|guide|설명|faq|문의")
_PATCH_HINTS = (
    (r"가이드|guide|설명|faq|문의", ("guide.html",)),
    (r"색|style|css|여백|간격|크기|글자|폰트|레이아웃|버튼|대비|강조|접근성|스크롤", ("style.css",)),
    (r"동작|기능|계산|저장|기록|복사|공유|클립보드|애니|타이|점수|js", ("app.js",)),
)


def _patch_files(slug: str, instruction: str = "") -> dict[str, str]:
    """패치 대상 파일과 지금 내용. 지시에 맞는 파일만 골라 토큰을 아끼고, 없으면 있는 것만."""
    d = APPS / slug
    low = str(instruction or "").lower()
    want: list[str] = []
    if _GUIDE_HINT.search(low):
        want.append("guide.html")
    if "index.html" not in want:
        want.append("index.html")
    for pattern, names in _PATCH_HINTS:
        if re.search(pattern, low):
            want += [n for n in names if n not in want]
    out: dict[str, str] = {}
    total = 0
    for name in want:
        p = d / name
        if not p.exists() or name in out:
            continue
        text = p.read_text(encoding="utf-8")
        if total + len(text) > PATCH_TOTAL and out:
            continue
        out[name] = text
        total += len(text)
    return out


def _feedback_block(fails: list[str]) -> str:
    """직전 시도 불합격 항목 전체 — 재시도 프롬프트에 그대로 들어간다."""
    fails = [f for f in (fails or []) if str(f).strip()]
    if not fails:
        return ""
    rows = "\n".join(f"- {f}" for f in fails[:12])
    return ("\n[직전 시도의 불합격 항목 — 아래 항목 전부를 해소한 최종 상태를 한 번에 낸다]\n"
            f"{rows}\n")


def _patch_prompt(slug: str, instruction: str, files: dict[str, str],
                  fails: list[str] | None = None) -> str:
    blocks = []
    for name in PATCH_FILES:
        if name not in files:
            continue
        text = files[name]
        if len(text) > PATCH_LIMIT:
            text = text[:PATCH_LIMIT] + "\n…(이하 생략)"
        blocks.append("### %s\n%s" % (name, text))
    sample = '{"edits":[{"file":"index.html","find":"파일에 그대로 있는 원문","replace":"바꾼 원문"}],"note":"바꾼 것을 한 줄로"}'
    return f"""[목표]
{_title_of(slug)}(apps/{slug}/)에 지시 1건을 반영한 최종 결과물을 만든다.
지시: {instruction}

[이유]
이 페이지는 MonoMint 웹아케이드의 공개 앱이다. 방문자가 320px 폰에서 바로 쓰고, 광고·검색·버전 표시가 정상 동작해야 한다.

[완료 기준 — 아래 G1~G5를 모두 충족한 최종 상태]
{gate.criteria_text()}

[지켜야 하는 단계 — 이 세 가지뿐이다]
1. 지시를 반영한 편집 전체를 한 번에 낸다(edits 1~{PATCH_MAX_EDITS}건, find는 400자 이내).
2. 편집이 적용된 최종 결과물은 G1~G5로 한 번에 평가된다.
3. 불합격이면 불합격 항목 전부가 이 프롬프트에 다시 들어온다. 그때는 모든 항목을 함께 고친 최종 상태를 낸다(재시도 최대 {MAX_EDIT_RETRIES}회).
{_feedback_block(fails)}
[지금 파일]
{chr(10).join(blocks)}

[출력 — JSON 객체 하나만, 코드블록 없이]
{sample}
- edits: 바뀌는 구간만 find/replace로 지정하고, find는 그 파일에 정확히 1회 나오는 원문을 쓴다.
- 결과물은 완성된 실행 코드다: '…'·'(생략)'·'기존과 동일' 표기 0개.
- 고정 셸(상단 바·푸터·GA4·AdSense·og 태그·brand.css 링크·mm-pill)의 현재 마크업을 문자 단위로 그대로 보존한다.
- 색은 var(--mm-*) 토큰만 쓴다. UI 문구는 짧은 한국어다(감탄·과장 형용사 0개).
- 외부 요청 0건: script src·link href·img src는 페이지 안 코드와 저장소 상대경로만 쓴다.
- 320px에서 가로 스크롤 0px, 누를 요소 너비·높이 각각 44px 이상, 콘솔 에러 0건을 만족한다."""


def _shell_ok(name: str, text: str) -> bool:
    """셸 표식이 그대로인가(index.html·guide.html만 검사)."""
    if name not in ("index.html", "guide.html"):
        return True
    return all(mark in text for mark in SHELL_MUST)


def _norm_file(raw) -> str:
    rel = str(raw or "").strip().replace("\\", "/")
    while rel.startswith("./"):
        rel = rel[2:]
    return rel if rel in PATCH_FILES else ""


def apply_patches(slug: str, edits, limit: int = PATCH_MAX_EDITS) -> tuple[list[str], list[str]]:
    """find가 파일에 정확히 한 번 나올 때만 바꾼다 → (적용한 파일, 건너뛴 이유)."""
    d = APPS / slug
    applied: list[str] = []
    skipped: list[str] = []
    for e in list(edits or [])[:max(1, int(limit))]:
        if not isinstance(e, dict):
            skipped.append("편집 항목이 객체가 아니다")
            continue
        rel = _norm_file(e.get("file"))
        if not rel:
            skipped.append("허용 밖 파일: %s" % str(e.get("file") or "?"))
            continue
        p = d / rel
        if not p.exists():
            skipped.append("파일 없음: %s" % rel)
            continue
        find = e.get("find")
        if not isinstance(find, str) or not find.strip():
            skipped.append("%s: find가 비었다" % rel)
            continue
        rep = e.get("replace")
        if not isinstance(rep, str):
            rep = ""
        text = p.read_text(encoding="utf-8")
        hits = text.count(find)
        if hits != 1:
            skipped.append("%s: find가 %d번 나온다" % (rel, hits))
            continue
        new = text.replace(find, rep, 1)
        if not _shell_ok(rel, new):
            skipped.append("%s: GA4·AdSense 표식이 사라진다" % rel)
            continue
        p.write_text(new, encoding="utf-8")
        applied.append(rel)
    return list(dict.fromkeys(applied)), skipped


def patch_app(slug: str, instruction: str, snapshot: dict[str, str] | None = None,
              retries: int = MAX_EDIT_RETRIES) -> dict:
    """마커 없는 앱을 find/replace 패치로 고친다. 판정은 **최종 결과물에 G1~G5 한 번**.

    불합격이면 불합격 항목 전부를 넘겨 전체를 다시 고치게 하고, 재시도 상한을 넘으면
    스냅샷으로 롤백해 `재시도 상한 2회 초과 롤백 — [검증 실패 · G2 ...]`를 남긴다.
    `changed`가 비면 개선이 없었다는 뜻이고, 있으면 버전(pill·qa.py·sitemap)을 올린다.
    """
    d = APPS / slug
    if not d.exists():
        raise RuntimeError(f"apps/{slug}/ 가 없다")
    if not str(instruction or "").strip():
        raise RuntimeError("개선 지시가 비었다")
    files = _patch_files(slug, instruction)
    if not files:
        raise RuntimeError(f"apps/{slug}/ 에 고칠 파일이 없다")
    snap = snapshot if snapshot is not None else snapshot_app(slug)
    fails: list[str] = []
    skipped: list[str] = []
    prov = ""
    rep: dict = {}
    note = ""
    for attempt in range(1, max(1, int(retries)) + 1):
        prov, raw = router.ask(_patch_prompt(slug, instruction, files, fails), max_tokens=2600,
                               temperature=0.2, use_cache=False, tier="hard",
                               thinking_level="LOW", want_json=True)
        data = _parse_json(raw) or {}
        edits = data.get("edits")
        if not isinstance(edits, list):
            edits = []
        applied, skipped = apply_patches(slug, edits)
        note = str(data.get("note") or "").strip()[:160]
        if not applied:
            if snap:
                restore_app(slug, snap)
            why = "; ".join(skipped[:3]) or "모델 응답에 적용된 편집 0건"
            fails = [gate.fail_line("G1", f"편집 미적용: {why}")]
            print(f"[패치 검증 {attempt}/{retries}] {slug}: {fails[0]}", flush=True)
            continue
        rep = gate.report(_static_gates(slug, applied, snap, with_qa_slots=True))
        if rep["ok"]:
            ver = _bump_version(slug)
            suffix = f" · 재시도 {attempt}/{retries}" if attempt > 1 else ""
            print(f"[패치] {slug}: {', '.join(applied)} → {ver} ({prov}) · G1~G3 PASS{suffix}",
                  flush=True)
            return {"slug": slug, "provider": prov, "changed": applied, "version": ver,
                    "note": note, "skipped": skipped, "gates": rep["gates"], "attempts": attempt}
        if snap:
            restore_app(slug, snap)
        fails = rep["failed"]
        print(f"[패치 검증 {attempt}/{retries}] {slug}: 불합격 {len(fails)}건", flush=True)
        for f in fails[:8]:
            print("   ", f, flush=True)
    if snap:
        restore_app(slug, snap)
    reason = fails[0] if fails else "검증 실패 사유 미기록"
    note = f"재시도 상한 {retries}회 초과 롤백 — {reason}"
    print(f"[패치] {slug}: {note} ({prov or '-'})", flush=True)
    return {"slug": slug, "provider": prov, "changed": [], "version": None, "note": note,
            "skipped": skipped, "gates": rep.get("gates") or [], "fails": fails,
            "attempts": int(retries)}


# ---------------------------------------------------------------------------
# 검증·핀셋 수리
# ---------------------------------------------------------------------------

def _qa_run() -> dict:
    res = subprocess.run([sys.executable, "tools/qa.py", "--json"], cwd=ROOT,
                         capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode == 2:
        raise RuntimeError("QA가 관측 자체에 실패했다: " + (res.stderr or res.stdout)[-400:])
    try:
        return json.loads(res.stdout)
    except ValueError:
        raise RuntimeError("QA JSON을 읽지 못했다: " + (res.stdout or "")[-300:])


def _app_issues(rep: dict, slug: str) -> tuple[list[str], list[str]]:
    fails, warns = [], []
    for f in rep.get("fails", []):
        if slug in f:
            fails.append(f)
    for page in rep.get("pages", []):
        if slug not in (page.get("path") or ""):
            continue
        for e in page.get("errors", []):
            fails.append(f"{page['path']} 콘솔/페이지 에러: {e}")
        if page.get("scroll_failures"):
            fails.append(f"{page['path']} 가로 스크롤 {page['scroll_failures']}회")
        for w, items in (page.get("tap_violations") or {}).items():
            for it in items:
                warns.append(f"{page['path']} {w}px 탭<44: {it.get('el')} "
                             f"{it.get('w')}x{it.get('h')} \"{it.get('text')}\"")
        for c in page.get("contrast_warnings", []):
            warns.append(f"{page['path']} 본문 대비 {c.get('ratio')}:1 \"{c.get('text')}\"")
        if page.get("pill") != page.get("pill_expected"):
            warns.append(f"{page['path']} pill {page.get('pill')} (기대 {page.get('pill_expected')})")
    # 중복 제거, 순서 유지
    return list(dict.fromkeys(fails)), list(dict.fromkeys(warns))


def _static_gates(slug: str, rels: list[str] | None = None,
                  snap: dict[str, str] | None = None, with_qa_slots: bool = False) -> list[dict]:
    """G1~G3 — 파일·셀 표식·구문·생략·새 외부 요청. rels가 없으면 앱에 있는 파일 전부.

    with_qa_slots=True면 G4·G5를 SKIP으로 함께 넣어 다섯 기준을 다 돌려준다
    (브라우저 관측은 verify_and_heal 단계가 맡는다).
    """
    d = APPS / slug
    names = list(dict.fromkeys(rels or [n for n in PATCH_FILES if (d / n).exists()]))
    g1, g2, g3, warn, g2_warn = [], [], [], [], []
    if not (d / "index.html").exists():
        g1.append("index.html: 파일이 없다")
    for name in names:
        p = d / name
        if not p.exists():
            g1.append(f"{name}: 파일이 없다")
            continue
        text = p.read_text(encoding="utf-8", errors="replace")
        orig = (snap or {}).get(name)
        g1 += [f"{name}: {m}" for m in gate.integrity_problems(name, text, orig)]
        if not _shell_ok(name, text):
            if orig is not None and _shell_ok(name, orig):
                g1.append(f"{name}: GA4(G-SLP33NQ8TS)·AdSense(google-adsense-account) 표식이 사라졌다")
            elif orig is None:
                warn.append(f"{name}: GA4·AdSense 표식 0개(이전 파일 기준 없이 기록만)")
        g2 += [f"{name}: {m}" for m in gate.syntax_problems(name, text)]
        if name.lower().endswith((".html", ".htm")):
            g2 += [f"{name}: {m}" for m in gate.link_problems(d, name, text, orig)]
            dead_new, dead_old = gate.dead_id_problems(text, gate.page_bundle(d, name), orig)
            g2 += [f"{name}: {m}" for m in dead_new]
            g2_warn += [f"{name}: {m}" for m in dead_old]
        g3 += [f"{name}: {m}" for m in gate.forbidden_problems(name, text, orig)]
    gates = [
        gate.gate("G1", "FAIL" if g1 else "PASS", g1, f"파일 {len(names)}개 · 셀 표식 유지", warn),
        gate.gate("G2", "FAIL" if g2 else "PASS", g2, "구문·태그·내부 링크·죽은 id 0건", g2_warn),
        gate.gate("G3", "FAIL" if g3 else "PASS", g3, "생략 표기·새 외부 요청 0건"),
    ]
    if with_qa_slots:
        gates += [gate.gate("G4", "SKIP", (), "qa.py 브라우저 관측은 verify_and_heal 단계가 판정"),
                  gate.gate("G5", "SKIP", (), "핵심 기능·QA 스크립트는 verify_and_heal 단계가 판정")]
    return gates


def _qa_gates(rep: dict, slug: str) -> list[dict]:
    """G4·G5 — qa.py 관측값. 320px 가로 스크롤·콘솔 에러·탭 44px·스모크를 그대로 옮긴다."""
    g4_fail, g4_warn, g5 = [], [], []
    for f in rep.get("fails", []):
        if slug in f:
            g5.append(str(f))
    for page in rep.get("pages", []):
        path = page.get("path") or ""
        if slug not in path:
            continue
        for e in page.get("errors", []):
            g4_fail.append(f"{path} 콘솔 에러: {e}")
        if page.get("scroll_failures"):
            g4_fail.append(f"{path} 가로 스크롤 {page['scroll_failures']}회(0회 기준)")
        for w, items in (page.get("tap_violations") or {}).items():
            for it in items[:4]:
                g4_warn.append(f"{path} {w}px 탭 44px 미만: {it.get('el')} "
                               f"{it.get('w')}x{it.get('h')} \"{it.get('text')}\"")
        for c in page.get("contrast_warnings", []):
            g4_warn.append(f"{path} 본문 대비 {c.get('ratio')}:1 \"{c.get('text')}\"")
        if page.get("pill") != page.get("pill_expected"):
            g4_warn.append(f"{path} pill {page.get('pill')} (기대 {page.get('pill_expected')})")
    if not rep.get("pages"):
        g4 = gate.gate("G4", "SKIP", (), "qa.py가 페이지 관측값을 주지 않았다")
    else:
        g4 = gate.gate("G4", "FAIL" if g4_fail else ("WARN" if g4_warn else "PASS"), g4_fail,
                       f"관측 {len(rep['pages'])}페이지 · 가로 스크롤 0회·콘솔 에러 0건 기준", g4_warn)
    g5_gate = gate.gate("G5", "PASS" if (rep.get("result") == "PASS" and not g5) else "FAIL",
                        g5[:8], f"result={rep.get('result')}")
    return [g4, g5_gate]


def _targets(issues: list[str]) -> list[str]:
    t = set()
    for i in issues:
        low = i.lower()
        if "콘솔" in low or "에러" in low or "error" in low or "script" in low or "app.js" in low:
            t.add("app_js")
        if "스크롤" in low or "scroll" in low or "탭" in low or "tap" in low or "대비" in low or "pill" in low:
            t.add("css_extra")
    return sorted(t) or ["app_js", "css_extra"]


def _heal(slug: str, issues: list[str], rnd: int) -> list[str]:
    parts = _read_parts(slug)
    if parts is None:
        print("[전체 수리 불가] 템플릿 마커가 없는 앱 — patch_app 경로가 담당한다", flush=True)
        return []
    targets = _targets(issues)
    prov, raw = router.ask(_heal_prompt(slug, issues, parts, targets), max_tokens=8000,
                           temperature=0.1, use_cache=False, tier="hard", thinking_level="LOW")
    data = _parse_json(raw) or {}
    applied = []
    for k in ("app_js", "css_extra", "body_html"):
        v = data.get(k)
        if not isinstance(v, str) or not v.strip():
            continue
        if v.strip() == (parts.get(k) or "").strip():
            continue
        if _write_part(slug, k, v):
            applied.append(k)
    print(f"[전체 수리 {rnd}] {slug}: {', '.join(applied) or '적용 0건'} ({prov})", flush=True)
    return applied


def _try_heal(slug: str, issues: list[str], rnd: int) -> list[str]:
    """모델·네트워크가 죽어 있어도 검증 루프가 같이 죽지 않게 감싼다."""
    try:
        return _heal(slug, issues, rnd)
    except Exception as e:
        print(f"[전체 수리 실패] {type(e).__name__}: {str(e)[:200]}", flush=True)
        return []


LAST_REPORT: dict[str, dict] = {}


def last_report(slug: str) -> dict:
    """가장 최근 `verify_and_heal`의 G1~G5 리포트(실패 이유를 부른 쪽이 그대로 쓴다)."""
    return LAST_REPORT.get(slug) or {}


def verify_and_heal(slug: str, max_rounds: int = MAX_HEAL_ROUNDS, fix_warnings: bool = True,
                    out: dict | None = None) -> bool:
    """최종 결과물을 G1~G5로 **한 번에** 판정한다.

    불합격이면 불합격 항목 전부를 모델에 한 번에 넘겨 전체를 고치게 하고,
    평가 횟수 상한(`max_rounds`, 기본 2)을 넘으면 False — 부른 쪽이 스냅샷 롤백한다.
    """
    rep: dict = {}
    for r in range(1, max(1, int(max_rounds)) + 1):
        qa = _qa_run()
        gates = _static_gates(slug) + _qa_gates(qa, slug)
        rep = gate.report(gates)
        warns = [i for g in rep["gates"] for i in (g.get("warns") or [])]
        if rep["ok"]:
            if warns and fix_warnings and r < max_rounds:
                print(f"[검증 WARN {r}/{max_rounds}] {slug}: {len(warns)}건 — 전체 수리 후 재평가", flush=True)
                for w in warns[:6]:
                    print("   ", w, flush=True)
                if _try_heal(slug, [f"[검증 실패 · G4 레이아웃·콘솔·탭44px] {w}" for w in warns], r):
                    continue
            print(f"[검증 PASS] {slug}" + (f" (WARN {len(warns)}건 기록)" if warns else ""), flush=True)
            for w in warns[:6]:
                print("    WARN", w, flush=True)
            LAST_REPORT[slug] = rep
            if out is not None:
                out.update(rep)
            return True
        print(f"[검증 FAIL {r}/{max_rounds}] {slug}: 불합격 {len(rep['failed'])}건", flush=True)
        print(gate.detail(rep), flush=True)
        unrelated = [x for x in (qa.get("fails") or []) if slug not in str(x)]
        if unrelated and not any(x["items"] for x in rep["gates"] if x["status"] == "FAIL"):
            print(f"[검증 중단] {slug}와 무관한 QA 실패가 있다 — 이 앱은 고치지 않는다", flush=True)
            for x in unrelated[:5]:
                print("   ", x, flush=True)
            break
        if r >= max_rounds:
            break
        if not _try_heal(slug, rep["failed"], r):
            print("[전체 수리 중단] 적용된 수정 0건", flush=True)
            break
    LAST_REPORT[slug] = rep
    if out is not None:
        out.update(rep)
    print(f"[검증 FAIL] {slug}: 재시도 상한 {max_rounds}회 초과 롤백 — "
          f"{(rep.get('failed') or ['사유 미기록'])[0]}", flush=True)
    return False
