#!/usr/bin/env python3
"""Build the 04 1초 결정기 preset landings (B2) from the tool's own page.

Source of truth:
  apps/04-quick-decision/presets.js   window.QD_CONFIG = {...};  ("landings" list)
  apps/04-quick-decision/index.html   the tool page used as the template

For every landing it writes apps/04-quick-decision/<slug>/index.html: the same
tool, with its own title, description, canonical URL, h1, short intro and three
tips, and <body data-qd-landing="slug"> so app.js starts in that preset.

  python3 tools/build_qd_landings.py          # write the pages
  python3 tools/build_qd_landings.py --check  # exit 1 if a page is out of date
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "apps" / "04-quick-decision"
CONFIG = APP / "presets.js"
TEMPLATE = APP / "index.html"
BASE_URL = "https://monomint-lab.github.io/Monomint.Web-Arcade/apps/04-quick-decision/"
MARK = "<!-- 자동 생성: tools/build_qd_landings.py — 이 파일은 고치지 말고 presets.js·index.html을 고친 뒤 다시 실행 -->"


def load_config(path: Path = CONFIG) -> dict:
    src = path.read_text(encoding="utf-8")
    m = re.search(r"^window\.QD_CONFIG\s*=\s*(\{.*\})\s*;\s*\Z", src, re.S | re.M)
    if not m:
        raise SystemExit("presets.js: `window.QD_CONFIG = {...};` 형식을 찾지 못했습니다")
    return json.loads(m.group(1))


def check_landing(cfg: dict, L: dict) -> None:
    need = ("slug", "mode", "eyebrow", "h1", "title", "description", "lede", "tips")
    miss = [k for k in need if not L.get(k)]
    if miss:
        raise SystemExit("landing %r: 빠진 값 %s" % (L.get("slug"), ", ".join(miss)))
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", L["slug"]):
        raise SystemExit("landing %r: slug는 소문자·숫자·하이픈만" % L["slug"])
    if L["mode"] == "roulette":
        if L.get("preset") not in cfg.get("roulette", {}):
            raise SystemExit("landing %s: roulette.%s 없음" % (L["slug"], L.get("preset")))
    elif L["mode"] == "coin":
        if L.get("coin") not in cfg.get("coin", {}):
            raise SystemExit("landing %s: coin.%s 없음" % (L["slug"], L.get("coin")))
    else:
        raise SystemExit("landing %s: mode는 roulette 또는 coin" % L["slug"])
    for f in L.get("faq", []):
        if not (isinstance(f, dict) and f.get("q") and f.get("a")):
            raise SystemExit("landing %s: faq 항목은 q·a가 모두 있어야 함" % L["slug"])


def sub1(pattern: str, repl: str, text: str, flags: int = 0) -> str:
    out, n = re.subn(pattern, lambda _m: repl, text, count=1, flags=flags)
    if n != 1:
        raise SystemExit("index.html 템플릿에서 찾지 못함: %s" % pattern)
    return out


def esc(s: str) -> str:
    return html.escape(s, quote=True)


def jstr(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def render(cfg: dict, L: dict, tpl: str) -> str:
    url = BASE_URL + L["slug"] + "/"
    t, d = esc(L["title"]), esc(L["description"])
    s = tpl

    s = sub1(r"<head>\n", "<head>\n" + MARK + "\n", s)
    s = sub1(r'<meta name="description" content="[^"]*">', '<meta name="description" content="%s">' % d, s)
    s = sub1(r'<meta property="og:title" content="[^"]*">', '<meta property="og:title" content="%s">' % t, s)
    s = sub1(r'<meta property="og:description" content="[^"]*">', '<meta property="og:description" content="%s">' % d, s)
    s = sub1(r'<meta property="og:url" content="[^"]*">', '<meta property="og:url" content="%s">' % url, s)
    s = sub1(r'<meta name="twitter:title" content="[^"]*">', '<meta name="twitter:title" content="%s">' % t, s)
    s = sub1(r'<meta name="twitter:description" content="[^"]*">', '<meta name="twitter:description" content="%s">' % d, s)
    s = sub1(r"<title>[^<]*</title>", "<title>%s</title>" % t, s)
    s = sub1(r'<link rel="canonical" href="[^"]*">', '<link rel="canonical" href="%s">' % url, s)

    # JSON-LD: the WebApplication entry and one more breadcrumb step.
    s = sub1(r'"@id": "%s#app"' % re.escape(BASE_URL), '"@id": "%s#app"' % url, s)
    s = sub1(r'"name": "1초 결정기",\n(\s*)"url": "%s",' % re.escape(BASE_URL),
             '"name": %s,\n      "url": "%s",' % (jstr(L["h1"]), url), s)
    s = sub1(r'"description": "[^"]*",\n(\s*)"applicationCategory"',
             '"description": %s,\n      "applicationCategory"' % jstr(L["description"]), s)
    s = sub1(r'(\{ "@type": "ListItem", "position": 2, "name": "1초 결정기", "item": "%s" \})' % re.escape(BASE_URL),
             '{ "@type": "ListItem", "position": 2, "name": "1초 결정기", "item": "%s" },\n'
             '        { "@type": "ListItem", "position": 3, "name": %s, "item": "%s" }'
             % (BASE_URL, jstr(L["h1"]), url), s)

    # One folder deeper: every relative path gets one more ../
    s = s.replace('href="../../', 'href="../../../').replace('src="../../', 'src="../../../')
    for name in ("style.css", "manifest.webmanifest", "guide.html"):
        s = s.replace('href="%s' % name, 'href="../%s' % name)
    for name in ("presets.js", "app.js"):
        s = s.replace('src="%s' % name, 'src="../%s' % name)

    s = sub1(r"<body>", '<body data-qd-landing="%s">' % esc(L["slug"]), s)
    s = sub1(r'<p class="qd-eyebrow">[^<]*</p>', '<p class="qd-eyebrow">%s</p>' % esc(L["eyebrow"]), s)
    s = sub1(r'<h1 class="mm-h1">[^<]*</h1>', '<h1 class="mm-h1">%s</h1>' % esc(L["h1"]), s)
    s, n = re.subn(r'(<h1 class="mm-h1">[^<]*</h1>\n\s*)<p class="mm-body">[^<]*</p>',
                   lambda m: m.group(1) + '<p class="mm-body">%s</p>' % esc(L["lede"]), s, count=1)
    if n != 1:
        raise SystemExit("index.html 템플릿에서 h1 아래 소개 문단을 찾지 못함")

    tips = "\n".join("      <li>%s</li>" % esc(x) for x in L["tips"])
    # 랜딩마다 다른 질문·답 — 본문이 부모 도구와 거의 같아 Google이 중복으로 묶던 것(1221-7)을 줄입니다.
    faq = "".join(
        '    <h3 class="qd-landing-q">%s</h3>\n    <p class="qd-landing-a">%s</p>\n' % (esc(f["q"]), esc(f["a"]))
        for f in L.get("faq", [])
    )
    if faq:
        faq = '    <h2 class="mm-h2 qd-landing-faq">자주 묻는 질문</h2>\n' + faq
    block = (
        '  <section class="card qd-landing" aria-labelledby="qdLandingTitle">\n'
        '    <h2 class="mm-h2" id="qdLandingTitle">이렇게 써 보세요</h2>\n'
        '    <ul class="qd-landing-tips">\n%s\n    </ul>\n'
        '%s'
        '    <a class="qd-landing-link" href="../">룰렛·동전·주사위·제비뽑기 전체 보기 →</a>\n'
        '  </section>\n\n</main>' % (tips, faq)
    )
    s = sub1(r"\n</main>", "\n" + block, s)
    s = sub1(r"항목은 이 기기에만 저장됩니다\.", "이 페이지는 기기에 아무것도 저장하지 않습니다.", s)
    return s


def build(check: bool = False) -> list[str]:
    cfg = load_config()
    tpl = TEMPLATE.read_text(encoding="utf-8")
    stale = []
    for L in cfg.get("landings", []):
        check_landing(cfg, L)
        out = APP / L["slug"] / "index.html"
        page = render(cfg, L, tpl)
        old = out.read_text(encoding="utf-8") if out.exists() else None
        if old != page:
            stale.append(str(out.relative_to(ROOT)))
            if not check:
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(page, encoding="utf-8")
    return stale


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="쓰지 않고, 최신이 아니면 exit 1")
    a = ap.parse_args(argv)
    stale = build(check=a.check)
    if a.check:
        for p in stale:
            print("out of date:", p)
        return 1 if stale else 0
    for p in stale:
        print("wrote", p)
    if not stale:
        print("up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main())
