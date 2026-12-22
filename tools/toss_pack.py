#!/usr/bin/env python3
"""웹게임 3종(01·19·20) → 앱인토스 투입용 정적 묶음 (사전공사 골격).

    python3 tools/toss_pack.py --out /tmp/toss              # 3종 모두
    python3 tools/toss_pack.py --out /tmp/toss --app 19     # 하나만

게임마다 zip 1개를 만들고, 만든 파일을 스스로 검사합니다.
빠진 파일이나 밖으로 나가는 태그·링크가 있으면 zip을 쓰지 않고 exit 1.

- GA4·AdSense·외부 링크 제거와 경로 재작성은 itch_pack.py 규칙을 그대로 씁니다.
- 여기서 더하는 규칙은 PRE_RULES·POST_RULES뿐입니다.
- 원본 앱 파일은 바꾸지 않습니다. JS도 고치지 않고 담습니다.

아직 안 한 일(대형2): 앱인토스 제출 형식·SDK 적용. JS 안의 공유 주소는
라이브 사이트를 가리키며, 실행할 때마다 `share url` 줄로 알려 줍니다.
"""
import argparse
import os
import posixpath
import re
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import itch_pack  # noqa: E402

ROOT = itch_pack.ROOT
ICONS = ["icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png"]
PAGES = ["index.html", "guide.html", "style.css", "manifest.webmanifest"]

# mm-cross.js(다른 도구 추천)는 밖으로 나가는 링크를 만들므로 담지 않습니다.
GAMES = {
    "01": {"dir": "01-orbit-merge",
           "app": PAGES + ["audio.js", "rules.js", "game.js", "i18n.js"],
           "assets": ["brand.css", "i18n.js", "portal.js", "mm-adgate.js"]},
    "19": {"dir": "19-queenraged",
           "app": PAGES + ["engine.js", "ui.js", "game.js", "i18n.js", "puzzles.json"],
           "assets": ["brand.css", "i18n.js", "mm-kit.js", "mm-grid.js", "mm-adgate.js"]},
    "20": {"dir": "20-pushover",
           "app": PAGES + ["engine.js", "chars.js", "game.js", "i18n.js", "puzzles.json", "boards.json"],
           "assets": ["brand.css", "i18n.js", "mm-kit.js", "mm-grid.js", "mm-adgate.js"]},
}

# itch_pack 규칙보다 먼저: 원본 상대 경로가 남아 있을 때 지울 것
PRE_RULES = [
    # 다른 게임 추천 카드 묶음(가이드)
    (re.compile(r'[ \t]*<section>\s*<h2[^>]*>[^<]*</h2>\s*<div class="more-grid">'
                r'(?:(?!</section>).)*</section>[ \t]*\n?', re.S), ''),
    # 푸터의 "← MonoMint ·"
    (re.compile(r'[ \t]*<a href="\.\./\.\./"[^>]*>← MonoMint</a>\s*'
                r'<span aria-hidden="true"[^>]*>·</span>[ \t]*\n?'), ''),
    # 교차 추천 스크립트와 자리
    (re.compile(r'[ \t]*<script\b[^>]*\bmm-cross\.js[^>]*>\s*</script>[ \t]*\n?'), ''),
    (re.compile(r'[ \t]*<div\b[^>]*\bdata-mm-cross\b[^>]*>\s*</div>[ \t]*\n?'), ''),
]
# itch_pack 규칙 뒤: 묶음 안에서 뜻이 없는 것
POST_RULES = [
    (re.compile(r'[ \t]*<link\b[^>]*\brel="canonical"[^>]*>[ \t]*\n?'), ''),
    # 폴더 주소를 index.html로 풀어 주는 서버가 없을 수 있음
    (re.compile(r'href="\./"'), 'href="index.html"'),
]

TAG_URL_RE = re.compile(r'<(?!meta\b)\w+\b[^>]*?\s(?:href|src)="([^"]*)"', re.S)
MANIFEST_SRC_RE = re.compile(r'"src"\s*:\s*"([^"]*)"')
FETCH_RE = re.compile(r"""['"]([\w.-]+\.json)(?:\?[^'"]*)?['"]""")
SHARE_RE = re.compile(r"var (?:BASE_URL|LIVE_URL) = '([^']+)'")
OFFSITE_RE = re.compile(r'^(?:https?:)?//', re.I)


def file_list(game):
    """[(묶음 안 이름, 원본 경로)]"""
    app = os.path.join(ROOT, "apps", game["dir"])
    out = [(n, os.path.join(app, n)) for n in game["app"]]
    return out + [("assets/" + n, os.path.join(itch_pack.ASSETS, n)) for n in game["assets"] + ICONS]


def rewritten(name, text):
    if not name.endswith(".html"):
        return itch_pack.rewritten(name, text)
    for pattern, repl in PRE_RULES:
        text = pattern.sub(repl, text)
    text = itch_pack.rewritten(name, text)
    for pattern, repl in POST_RULES:
        text = pattern.sub(repl, text)
    return text


def build(game):
    """원본을 읽어 {이름: bytes}. 원본이 없으면 FileNotFoundError."""
    files = {}
    for name, src in file_list(game):
        with open(src, "rb") as f:
            raw = f.read()
        if name.endswith((".html", ".webmanifest")):
            raw = rewritten(name, raw.decode("utf-8")).encode("utf-8")
        files[name] = raw
    return files


def check(files):
    """문제 목록(비어 있으면 통과)."""
    bad = []
    for name, raw in files.items():
        if not name.endswith((".html", ".js", ".webmanifest")):
            continue
        text = raw.decode("utf-8")
        if name.endswith(".html"):
            urls = TAG_URL_RE.findall(text)
        elif name.endswith(".webmanifest"):
            urls = MANIFEST_SRC_RE.findall(text)
        else:
            urls = FETCH_RE.findall(text)
        for url in urls:
            if url.startswith(("#", "data:")):
                continue
            if OFFSITE_RE.match(url):
                bad.append("%s: 외부 주소 %s" % (name, url))
                continue
            path = re.sub(r'[?#].*$', '', url)
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), path))
            if target not in files:
                bad.append("%s: 묶음에 없는 파일 %s" % (name, url))
    return bad


def share_urls(files):
    return sorted({u for n, raw in files.items() if n.endswith(".js")
                   for u in SHARE_RE.findall(raw.decode("utf-8"))})


def main(argv=None):
    ap = argparse.ArgumentParser(description="앱인토스 투입용 정적 묶음을 만듭니다.")
    ap.add_argument("--out", required=True, help="zip을 둘 폴더(저장소 밖 권장)")
    ap.add_argument("--app", choices=sorted(GAMES), action="append", help="생략하면 3종 모두")
    args = ap.parse_args(argv)

    failed = False
    os.makedirs(args.out, exist_ok=True)
    for key in args.app or sorted(GAMES):
        game = GAMES[key]
        try:
            files = build(game)
        except FileNotFoundError as e:
            print("FAIL %s: 원본 없음 %s" % (key, e.filename), file=sys.stderr)
            failed = True
            continue
        bad = check(files)
        if bad:
            print("FAIL %s\n  %s" % (key, "\n  ".join(bad)), file=sys.stderr)
            failed = True
            continue
        path = os.path.join(args.out, game["dir"] + "-toss.zip")
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
            for name, raw in files.items():
                z.writestr(name, raw)
        print("OK %s %s (%d files, %.0f KB)" % (key, path, len(files), os.path.getsize(path) / 1024.0))
        for url in share_urls(files):
            print("   share url(미처리) %s" % url)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
