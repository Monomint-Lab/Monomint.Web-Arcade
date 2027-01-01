#!/usr/bin/env python3
"""삼국 대행진(15) Google Play 앱용 www 빌드 — 표준 라이브러리만 씁니다.

    python3 tools/app/build_samguk_www.py                  # 저장소 dist/samguk-www
    python3 tools/app/build_samguk_www.py --out /tmp/www   # 다른 출력 폴더
    python3 tools/app/build_samguk_www.py --verify /tmp/www  # 이미 만든 폴더만 검사

`apps/15-samguk-march/`의 게임 파일과 그 페이지가 불러오는 공용 `assets/`를
WebView(Capacitor 등)의 www 루트 하나로 복사합니다. 앱은 www의 루트에 오므로
`../../assets/...`는 `assets/...`로 바뀝니다(웹판 원본은 그대로).

앱 빌드 사본에서만 다음을 뺍니다:
  - GA4·AdSense 태그(gtag, googletagmanager, googlesyndication, adsbygoogle ...)
  - 교차 추천 배너(mm-cross.js), 허브(../../) 링크, 다른 게임 카드 링크
  - CHANGELOG.md·HANDOFF.md 같은 개발 이력 문서

출력 폴더를 다시 만들 때는 이 도구가 만든 폴더(표식 파일 `.samguk-www-build.json`)
이거나 빈 폴더일 때만 지우고 다시 씁니다. 저장소 원본·위험 경로는 거부합니다.
모든 복사는 임시 폴더에서 끝낸 뒤 검사를 통과하면 출력 폴더로 옮깁니다.

종료 코드: 0 통과, 1 출력 검사에서 문제 발견, 2 인자·파일 오류.
업로드·서명·스토어 제출은 하지 않습니다.
"""
import argparse
import functools
import json
import os
import posixpath
import re
import shutil
import sys
import tempfile
import threading
import time
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
APP_DIR = os.path.join(ROOT, "apps", "15-samguk-march")
ASSETS = os.path.join(ROOT, "assets")
DEFAULT_OUT = os.path.join(ROOT, "dist", "samguk-www")
MARKER = ".samguk-www-build.json"

# --------------------------------------------------------------- cleaning

# GA4: explanatory comment, gtag.js loader, inline config
# AdSense: explanatory comment, ownership meta, loader, inline push
GOOGLE_TAG_RES = [
    re.compile(r'[ \t]*<!--[^>]*?Google Analytics[^>]*?-->[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*\bsrc="[^"]*googletagmanager\.com[^"]*"[^>]*>\s*</script>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*>(?:(?!</script>).)*?gtag\s*\((?:(?!</script>).)*?</script>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<!--[^>]*?AdSense[^>]*?-->[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<meta\b[^>]*\bname="google-adsense-account"[^>]*>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*\bsrc="[^"]*(?:googlesyndication\.com|adsbygoogle)[^"]*"[^>]*>\s*</script>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*>(?:(?!</script>).)*?adsbygoogle(?:(?!</script>).)*?</script>[ \t]*\n?', re.S),
]

# The same for scripts: comments naming the GA ID or gtag, and the guarded event
# calls. The track() wrappers stay as no-ops, so their callers still work.
GA_JS_RES = [
    re.compile(r'[ \t]*/\*(?:(?!\*/).)*?(?:\bG-[A-Z0-9]{8,}|\bgtag\b)(?:(?!\*/).)*\*/(?:[ \t]*\n)?', re.S),
    re.compile(r"if \(typeof (?:window|root)\.gtag === 'function'\) \{\s*(?:try \{\s*)?"
               r"(?:window|root)\.gtag\([^;]*\);\s*(?:\} catch \(\w+\) \{[^{}]*\}\s*)?\}"),
]
GA_LEFT_RE = re.compile(r'\bG-[A-Z0-9]{8,}\b|\bgtag\b')

TRACKERS = ("googletagmanager", "google-analytics", "googlesyndication",
            "adsbygoogle", "google-adsense-account", "ca-pub-",
            "data-ad-client", "data-ad-slot", "pagead2.googlesyndication")

# The cross-promo banner is nothing but links to other MonoMint pages.
CROSS_RES = [
    re.compile(r'[ \t]*<script\b[^>]*\bsrc="[^"]*mm-cross\.js[^"]*"[^>]*>\s*</script>[ \t]*\n?'),
    re.compile(r'[ \t]*<div\b[^>]*\bdata-mm-cross\b[^>]*>\s*</div>[ \t]*\n?'),
]

# guide.html brand mark: keep the logo/text, drop the hub link
BRAND_LINK_RE = re.compile(r'<a class="mm-brand" href="\.\./\.\./">(.*?)</a>', re.S)
# cards/links to a sibling app (../13-perfect-tower/ etc.) — the card goes away
OTHER_APP_ANCHOR_RE = re.compile(
    r'[ \t]*<a\b[^>]*\bhref="\.\./(?!\.\./)[^"]*"[^>]*>.*?</a>[ \t]*\n?', re.S)
# hub link (../../) and the separator that followed it
HUB_ANCHOR_RE = re.compile(
    r'[ \t]*<a\b[^>]*\bhref="\.\./\.\./"[^>]*>.*?</a>[ \t]*'
    r'(?:\n[ \t]*<span aria-hidden="true">·</span>)?[ \t]*\n?', re.S)
FOOT_LINKS_RE = re.compile(
    r'[ \t]*<p\b[^>]*\bclass="[^"]*\bmm-foot-links\b[^"]*"[^>]*>.*?</p>[ \t]*\n?', re.S)
MORE_GRID_EMPTY_RE = re.compile(r'[ \t]*<div class="more-grid">\s*</div>[ \t]*\n?')
MORE_TITLE_RE = re.compile(
    r'[ \t]*<h2\b[^>]*\bclass="[^"]*\bmore-title\b[^"]*"[^>]*>.*?</h2>[ \t]*\n?', re.S)
MORE_SECTION_ATTR_RE = re.compile(r'<section class="more" aria-labelledby="moreTitle">')
GUIDE_MORE_TITLE_RE = re.compile(r'[ \t]*<h2 class="mm-h2">함께 하는 게임</h2>[ \t]*\n?')
EMPTY_SECTION_RE = re.compile(r'[ \t]*<section>\s*</section>[ \t]*\n?')

ANCHOR_RE = re.compile(r'<a\b([^>]*)>(.*?)</a>', re.S)
OUTBOUND_HREF_RE = re.compile(r'\bhref="(?:\.\./|(?:https?:)?//)', re.I)


def _drop_external_footer(m):
    block = m.group(0)
    anchors = ANCHOR_RE.findall(block)
    if anchors and all(OUTBOUND_HREF_RE.search(a[0]) for a in anchors):
        # a footer row made only of outbound links (legal, hub)
        return ''
    return block


def _defuse_anchor(m):
    """Turn an outbound <a> into something that cannot leave the app."""
    attrs, inner = m.group(1), m.group(2)
    if not OUTBOUND_HREF_RE.search(attrs):
        return m.group(0)
    cls = re.search(r'\bclass="([^"]*)"', attrs)
    if cls and 'btn' in cls.group(1).split():
        return ''
    attrs = re.sub(r'\s*\b(?:href|target|rel|aria-label|data-i18n-aria-label)="[^"]*"', '', attrs)
    return '<span%s>%s</span>' % (attrs, inner)


def script_clean(text):
    for pattern in GA_JS_RES:
        text = pattern.sub('', text)
    return text


def transform_html(text):
    out = text
    for pattern in GOOGLE_TAG_RES + CROSS_RES:
        out = pattern.sub('', out)
    # a footer row of only outbound links (guide.html's legal/portal row)
    out = FOOT_LINKS_RE.sub(_drop_external_footer, out)
    # guide brand mark: keep the mark and name, stop linking to the hub
    out = BRAND_LINK_RE.sub(r'<span class="mm-brand">\1</span>', out)
    # another game's card/link
    out = OTHER_APP_ANCHOR_RE.sub('', out)
    # hub link and the dot after it
    out = HUB_ANCHOR_RE.sub('', out)
    # what is left of the "other games" block: empty grid, heading, empty section
    out = MORE_GRID_EMPTY_RE.sub('', out)
    out = MORE_TITLE_RE.sub('', out)
    out = MORE_SECTION_ATTR_RE.sub('<section class="more">', out)
    out = GUIDE_MORE_TITLE_RE.sub('', out)
    out = EMPTY_SECTION_RE.sub('', out)
    # anything outbound that is still here becomes text (buttons are dropped)
    out = ANCHOR_RE.sub(_defuse_anchor, out)
    # the app folder is the web root now, so assets/ is a sibling
    out = out.replace('../../assets/', 'assets/')
    out = re.sub(r'href="\./"', 'href="index.html"', out)
    return out


def transform_manifest(text):
    return text.replace('../../assets/', 'assets/')


def text_clean(name, text):
    """Applies the right per-file rewrites for an app or shared text file."""
    if name.endswith(".html"):
        return transform_html(text)
    if name.endswith(".js"):
        return script_clean(text.replace("../../assets/", "assets/"))
    if name.endswith(".webmanifest"):
        return transform_manifest(text)
    if name.endswith(".css"):
        return text.replace("../../assets/", "assets/")
    return text


# --------------------------------------------------------------- app files

def is_dev_doc(name):
    """CHANGELOG.md, HANDOFF.md, README.md, BRIEF.md ... — never in the app."""
    base = posixpath.basename(name)
    up = base.upper()
    return base.lower().endswith(".md") or up.startswith(("CHANGELOG", "HANDOFF"))


def app_files():
    """Relative names of every file of the app folder that goes into the build."""
    out = []
    for base, dirs, names in os.walk(APP_DIR):
        dirs[:] = sorted(d for d in dirs if not d.startswith("."))
        for n in sorted(names):
            if n.startswith("."):
                continue
            rel = os.path.relpath(os.path.join(base, n), APP_DIR).replace(os.sep, "/")
            if is_dev_doc(rel):
                continue
            out.append(rel)
    return out


# --------------------------------------------------------------- references

MAX_FILES = 1000                     # our ceilings, far above what we ship
MAX_BYTES = 20 * 1024 * 1024
# Hosts a script may name as text: our own share link and the SVG namespace.
TEXT_HOSTS = ("monomint-lab.github.io", "www.w3.org")
LOAD_TAGS = ("script", "img", "iframe", "source", "audio", "video", "embed", "track", "input")
META_RELS = {"canonical", "alternate"}
EXTERNAL_RE = re.compile(r'(?:[a-z][a-z0-9+.-]*:)?//', re.I)
INLINE_RE = re.compile(r'(?:data|blob|about|javascript|mailto):|#', re.I)
CSS_URL_RE = re.compile(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)|@import\s+["\']([^"\']+)["\']', re.I)
COMMENT_RE = re.compile(r'/\*.*?\*/', re.S)
JS_LOAD_RE = re.compile(
    r'(?:\bfetch|\bimport|\bimportScripts|\bnew\s+(?:Worker|Audio|EventSource|WebSocket)|\.register)'
    r'\s*\(\s*["\'`]([^"\'`]*)|\bsrc\s*=\s*["\'`]([^"\'`]+)|\bfrom\s+["\']([^"\']+)["\']')
JS_FILE_RE = re.compile(
    r'["\'`]((?:[\w.-]*/)*[\w.-]+\.(?:json|js|css|html|mp3|ogg|wav|webp|woff2?|wasm))(?:[?#][^"\'`]*)?["\'`]')
JS_HOST_RE = re.compile(r'\b(?:https?|wss?)://([a-z0-9.-]+)', re.I)


class _Refs(HTMLParser):
    def __init__(self):
        HTMLParser.__init__(self)
        self.refs, self.css, self.js, self._in = [], [], [], None

    def handle_starttag(self, tag, attrs):
        a = dict((k, v or "") for k, v in attrs)
        if tag == "link":
            if not META_RELS & set(a.get("rel", "").lower().split()):
                self.refs.append(a.get("href", ""))
        elif tag in ("a", "area", "use", "image", "base"):
            self.refs += [a[k] for k in ("href", "xlink:href") if k in a]
        elif tag == "form" and a.get("action"):
            self.refs.append(a["action"])
        elif tag in LOAD_TAGS:
            self.refs += [a[k] for k in ("src", "poster") if k in a]
        if a.get("srcset"):
            self.refs += [p.split()[0] for p in a["srcset"].split(",") if p.strip()]
        if a.get("style"):
            self.css.append(a["style"])
        if tag == "style":
            self._in = self.css
        elif tag == "script" and "src" not in a and "json" not in a.get("type", ""):
            self._in = self.js

    def handle_endtag(self, tag):
        if tag in ("style", "script"):
            self._in = None

    def handle_data(self, data):
        if self._in is not None:
            self._in.append(data)


def js_refs(text, name=""):
    text = COMMENT_RE.sub('', text)
    urls = [m.group(1) or m.group(2) or m.group(3) for m in JS_LOAD_RE.finditer(text)]
    urls += [m.group(1) for m in JS_FILE_RE.finditer(text)]
    hosts = sorted(set(h.lower() for h in JS_HOST_RE.findall(text)))
    return [u for u in urls if u], hosts


def refs_of(name, text):
    """Relative reference strings a browser could load or follow from this file."""
    if name.endswith(".html"):
        page = _Refs()
        page.feed(text)
        page.close()
        return list(page.refs)
    if name.endswith(".css"):
        return [m.group(1) or m.group(2) for m in CSS_URL_RE.finditer(COMMENT_RE.sub('', text))]
    if name.endswith(".webmanifest"):
        try:
            data = json.loads(text)
        except ValueError:
            return []
        return [i.get("src", "") for i in data.get("icons", [])]
    if name.endswith(".js"):
        return js_refs(text)[0]
    return []


def _is_inline(url):
    return bool(not url.strip() or INLINE_RE.match(url.strip()))


def verify_entries(entries):
    """entries: [(name, bytes)]. Returns a list of problems, empty when clean."""
    bad = []
    names = [n for n, _ in entries]
    have = set(names)
    if "index.html" not in have:
        bad.append("index.html is not at the output root")
    for n in sorted(have):
        if names.count(n) > 1:
            bad.append("%s: listed twice" % n)
        if n.startswith("/") or "\\" in n or ":" in n or ".." in n.split("/"):
            bad.append("%s: unsafe path" % n)
        if is_dev_doc(n):
            bad.append("%s: development doc in the build" % n)
        if posixpath.basename(n).startswith("mm-cross"):
            bad.append("%s: cross-promo banner in the build" % n)
    if len(names) > MAX_FILES:
        bad.append("too many files: %d" % len(names))
    if sum(len(b) for _, b in entries) > MAX_BYTES:
        bad.append("larger than %d MB unpacked" % (MAX_BYTES // 1048576))

    def ref(where, url, base):
        url = url.strip()
        if _is_inline(url):
            return
        if EXTERNAL_RE.match(url):
            bad.append("%s: external reference %s" % (where, url))
        elif url.startswith("/"):
            bad.append("%s: absolute path %s" % (where, url))
        else:
            path = re.split(r'[?#]', url)[0]
            if not path:
                return
            target = posixpath.normpath(posixpath.join(base, path))
            if target == ".." or target.startswith("../"):
                bad.append("%s: reference leaves the output folder %s" % (where, url))
            elif target not in have:
                bad.append("%s: missing file %s" % (where, url))

    def css(name, text, base):
        for m in CSS_URL_RE.finditer(COMMENT_RE.sub('', text)):
            ref(name, m.group(1) or m.group(2), base)

    def js(name, text):
        # script URLs resolve against the page, and every page is at the root
        urls, hosts = js_refs(text, name)
        for url in sorted(set(u for u in urls if u)):
            ref(name, url, "")
        for host in hosts:
            if host not in TEXT_HOSTS:
                bad.append("%s: external host %s" % (name, host))

    for name, raw in entries:
        base = posixpath.dirname(name)
        if not raw:
            bad.append("%s: empty file" % name)
            continue
        if name.endswith((".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff", ".woff2", ".mp4")):
            continue
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            bad.append("%s: not UTF-8" % name)
            continue
        if name.endswith((".html", ".js", ".css", ".webmanifest", ".json")):
            low = text.lower()
            bad += ["%s: tracker or ad tag %s" % (name, t) for t in TRACKERS if t in low]
            if name.endswith((".html", ".js", ".css")):
                bad += ["%s: analytics left in the copy: %s" % (name, t)
                        for t in sorted(set(GA_LEFT_RE.findall(text)))]
        if name.endswith(".html"):
            page = _Refs()
            page.feed(text)
            page.close()
            for url in page.refs:
                ref(name, url, base)
            css(name, "\n".join(page.css), base)
            js(name, "\n".join(page.js))
        elif name.endswith(".css"):
            css(name, text, base)
        elif name.endswith(".js"):
            js(name, text)
        elif name.endswith(".json") or name.endswith(".webmanifest"):
            try:
                data = json.loads(text)
            except ValueError as e:
                bad.append("%s: broken JSON (%s)" % (name, e))
                continue
            if name.endswith(".webmanifest"):
                for icon in data.get("icons", []):
                    ref(name, icon.get("src", ""), base)
    return bad


# --------------------------------------------------------------- build

def build_entries():
    """Returns [(name, bytes)] of the whole www root, not yet written."""
    entries = {}
    for rel in app_files():
        src = os.path.join(APP_DIR, *rel.split("/"))
        with open(src, "rb") as f:
            raw = f.read()
        if rel.endswith((".html", ".js", ".css", ".webmanifest")):
            raw = text_clean(rel, raw.decode("utf-8")).encode("utf-8")
        entries[rel] = raw

    # shared files the pages/scripts load (assets/...) and what those load in turn
    pending = []
    for name, raw in entries.items():
        if name.endswith((".html", ".css", ".webmanifest", ".js")):
            for url in refs_of(name, raw.decode("utf-8", "replace")):
                if _is_inline(url) or EXTERNAL_RE.match(url.strip()):
                    continue
                url = url.strip().split("#")[0].split("?")[0]
                if not url:
                    continue
                pending.append(posixpath.normpath(posixpath.join(posixpath.dirname(name), url)))
    while pending:
        rel = pending.pop()
        if rel in entries or not rel.startswith("assets/"):
            continue
        src = os.path.join(ROOT, *rel.split("/"))
        if not os.path.isfile(src):
            continue  # verify reports the missing file by name
        with open(src, "rb") as f:
            raw = f.read()
        if rel.endswith((".html", ".js", ".css", ".webmanifest")):
            raw = text_clean(rel, raw.decode("utf-8")).encode("utf-8")
        entries[rel] = raw
        if rel.endswith((".html", ".css", ".webmanifest", ".js")):
            for url in refs_of(rel, raw.decode("utf-8", "replace")):
                if _is_inline(url) or EXTERNAL_RE.match(url.strip()):
                    continue
                url = url.strip().split("#")[0].split("?")[0]
                if url:
                    pending.append(posixpath.normpath(posixpath.join(posixpath.dirname(rel), url)))

    info = {
        "tool": "tools/app/build_samguk_www.py",
        "app": "15-samguk-march",
        "files": len(entries) + 1,
    }
    entries[MARKER] = (json.dumps(info, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    return sorted(entries.items())


# --------------------------------------------------------------- output folder safety

PROTECTED = (
    os.path.join(ROOT, "apps"),
    os.path.join(ROOT, "assets"),
    os.path.join(ROOT, "tools"),
    os.path.join(ROOT, "scripts"),
    os.path.join(ROOT, "docs"),
    os.path.join(ROOT, ".git"),
    os.path.join(ROOT, ".github"),
    os.path.join(ROOT, ".claude"),
)


def _inside(child, parent):
    child, parent = os.path.realpath(child), os.path.realpath(parent)
    return child == parent or child.startswith(parent + os.sep)


def check_out_path(out):
    """Returns an error line for an unsafe --out, or None when it is safe."""
    if os.path.islink(out):
        return "--out is a symlink: %s" % out
    real = os.path.realpath(out)
    if real == os.path.sep:
        return "--out must not be the filesystem root"
    if _inside(ROOT, real):
        return "--out would replace the repository or one of its parents: %s" % out
    for p in PROTECTED:
        if _inside(real, p):
            return "--out is inside a source folder (not allowed): %s" % out
    if os.path.exists(out):
        if not os.path.isdir(out):
            return "--out exists and is not a directory: %s" % out
        names = os.listdir(out)
        if names and MARKER not in names:
            return ("refusing to replace %s: not empty and has no %s marker "
                    "(a folder this tool did not build)" % (out, MARKER))
    return None


def write_dir(out, entries):
    """Writes entries into a temp sibling folder, verifies it, then swaps into out."""
    parent = os.path.dirname(os.path.abspath(out))
    os.makedirs(parent, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix=".samguk-www-", dir=parent)
    try:
        for name, raw in entries:
            dest = os.path.join(tmp, *name.split("/"))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "wb") as f:
                f.write(raw)
        bad = verify_entries(entries)
        if bad:
            for b in bad:
                print("FAIL  %s" % b, file=sys.stderr)
            return 1
        if os.path.exists(out):
            shutil.rmtree(out)
        os.replace(tmp, out)
    finally:
        if os.path.isdir(tmp):
            shutil.rmtree(tmp, ignore_errors=True)
    return 0


def read_dir(path):
    entries = []
    for base, dirs, names in os.walk(path):
        dirs[:] = sorted(dirs)
        for n in sorted(names):
            full = os.path.join(base, n)
            rel = os.path.relpath(full, path).replace(os.sep, "/")
            with open(full, "rb") as f:
                entries.append((rel, f.read()))
    return entries


def report(label, bad):
    for b in bad:
        print("FAIL %s  %s" % (label, b), file=sys.stderr)
    return 1 if bad else 0


# --------------------------------------------------------------- local smoke (optional)

class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def serve_dir(path):
    handler = functools.partial(_QuietHandler, directory=path)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://127.0.0.1:%d/" % srv.server_address[1]


def smoke(path):
    """Playwright 390x844: no console error, no 404, start screen shows. Needs Playwright."""
    lib_dirs = [d for d in ("/workspace/.libs/usr/lib/x86_64-linux-gnu",
                            "/workspace/tmp/libfix/root/usr/lib/x86_64-linux-gnu")
                if os.path.isdir(d)]
    if lib_dirs:
        os.environ["LD_LIBRARY_PATH"] = ":".join(
            lib_dirs + [p for p in os.environ.get("LD_LIBRARY_PATH", "").split(":") if p])
    from playwright.sync_api import sync_playwright

    srv, base = serve_dir(path)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR")
            problems = []
            for page_path in ("index.html", "guide.html"):
                page = ctx.new_page()
                errs, bad_resp, offsite = [], [], []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.on("response", lambda r: bad_resp.append("%s %s" % (r.status, r.url))
                        if r.status >= 400 else None)
                page.on("request", lambda r: offsite.append(r.url)
                        if not r.url.startswith(base) and not r.url.startswith("data:") else None)
                resp = page.goto(base + page_path, wait_until="load", timeout=30000)
                page.wait_for_timeout(600)
                if resp is None or resp.status != 200:
                    problems.append("%s: status %s" % (page_path, resp.status if resp else None))
                if page_path == "index.html":
                    state = page.evaluate("""() => {
                      const vis = id => { const e = document.getElementById(id);
                        return !!e && !e.hidden && e.getBoundingClientRect().height > 0; };
                      const btn = document.getElementById('startBtn');
                      return { start: vis('startScreen'), btn: !!btn && vis('startBtn'),
                               text: btn ? btn.innerText.trim() : null,
                               api: !!window.__samguk };
                    }""")
                    if not (state.get("start") and state.get("btn") and state.get("api")):
                        problems.append("index.html: start screen not visible (%s)" % state)
                    if state.get("text") != "출진!":
                        problems.append("index.html: start button reads %r" % state.get("text"))
                for e in errs:
                    problems.append("%s: console error %s" % (page_path, e))
                for b in bad_resp:
                    problems.append("%s: HTTP %s" % (page_path, b))
                for o in offsite:
                    problems.append("%s: offsite request %s" % (page_path, o))
                page.close()
            ctx.close()
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()
    if problems:
        for p in problems:
            print("FAIL  %s" % p, file=sys.stderr)
        return 1
    print("SMOKE OK  390x844 index.html·guide.html: console error 0 · HTTP 4xx/5xx 0 · "
          "외부 요청 0 · 시작 화면 '출진!' 표시")
    return 0


# --------------------------------------------------------------- CLI

def main(argv=None):
    ap = argparse.ArgumentParser(
        description="삼국 대행진(15) Google Play 앱용 www 빌드 (광고·통계·다른 게임/허브 링크 제거)")
    ap.add_argument("--out", default=DEFAULT_OUT,
                    help="출력 폴더 (기본: 저장소 dist/samguk-www)")
    ap.add_argument("--verify", metavar="DIR",
                    help="빌드하지 않고 이미 있는 출력 폴더만 검사")
    ap.add_argument("--smoke", action="store_true",
                    help="빌드 뒤 Playwright 390x844로 로컬 확인 (Playwright 필요)")
    args = ap.parse_args(argv)

    if args.verify:
        if not os.path.isdir(args.verify):
            ap.error("--verify: not a directory: %s" % args.verify)
        entries = read_dir(args.verify)
        bad = verify_entries(entries)
        code = report(args.verify, bad)
        if not bad:
            print("OK   %s  (%d files, checked)" % (args.verify, len(entries)))
        return code

    out = os.path.abspath(args.out)
    err = check_out_path(out)
    if err:
        print("FAIL  %s" % err, file=sys.stderr)
        return 2
    missing = [os.path.join(APP_DIR, r) for r in app_files()
               if not os.path.isfile(os.path.join(APP_DIR, r))]
    if missing:
        print("missing files: %s" % ", ".join(missing), file=sys.stderr)
        return 2
    entries = build_entries()
    code = write_dir(out, entries)
    if code:
        return code
    size = sum(len(b) for _, b in entries)
    print("OK   %s  (%d files, %.0f KB, checked)" % (out, len(entries), size / 1024.0))
    if args.smoke:
        return smoke(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
