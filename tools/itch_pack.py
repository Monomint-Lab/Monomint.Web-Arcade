#!/usr/bin/env python3
"""Web-game portal zips (itch.io, CrazyGames) for 01, 19, 20 (and 10, 12, 15).

    python3 tools/itch_pack.py                        # 01 19 20 -> downloads/
    python3 tools/itch_pack.py 10 12 15               # the sub games, by number
    python3 tools/itch_pack.py 19 20 --out-dir /tmp/x # some games, another folder
    python3 tools/itch_pack.py 01 --out /tmp/x.zip    # one game, exact file name
    python3 tools/itch_pack.py --verify a.zip b.zip   # only check existing zips

A portal serves the zip root as the game's origin, so the page cannot use the
live site's `../../assets/` paths. This copies the app folder and rewrites
those paths to `assets/`. The copy is also cleaned: GA4/AdSense tags and the
cross-promo banner are removed, and outbound links (hub, legal pages, GitHub,
other games) are dropped or unlinked so the game never sends the player off
the portal. Everything else stays as the site serves it.

Every build is verified before it is written (see verify_entries). Exit 0 ok,
1 the check found a problem (that zip is not written), 2 bad arguments/files.

Nothing is uploaded. Submitting to a portal is the owner's call.
"""
import argparse
from html.parser import HTMLParser
import io
import json
import os
import posixpath
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
LIVE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"

ICONS = ["icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png"]

# app: every file of the app folder (a new file that is not listed fails the
# build). assets: the shared files its pages load.
GAMES = {
    "01": {
        "dir": "01-orbit-merge", "zip": "orbit-merge-itch.zip",
        "app": ["index.html", "guide.html", "style.css", "audio.js", "rules.js", "game.js",
                "i18n.js", "guide-i18n.js", "manifest.webmanifest"],
        "assets": ["brand.css", "i18n.js", "portal.js", "mm-adgate.js", "feel.js"] + ICONS,
    },
    "10": {
        "dir": "10-perfect-circle", "zip": "perfect-circle-itch.zip",
        "app": ["index.html", "guide.html", "style.css", "audio.js", "game.js",
                "i18n.js", "manifest.webmanifest"],
        "assets": ["brand.css", "i18n.js"] + ICONS,
    },
    "12": {
        "dir": "12-odd-color", "zip": "odd-color-itch.zip",
        "app": ["index.html", "guide.html", "style.css", "audio.js", "game.js",
                "i18n.js", "manifest.webmanifest"],
        "assets": ["brand.css", "i18n.js"] + ICONS,
    },
    "15": {
        "dir": "15-samguk-march", "zip": "samguk-march-itch.zip",
        "app": ["index.html", "guide.html", "style.css", "audio.js", "units.js", "engine.js",
                "game.js", "i18n.js", "manifest.webmanifest"],
        "assets": ["brand.css", "i18n.js"] + ICONS,
    },
    "19": {
        "dir": "19-queenraged", "zip": "queenraged-itch.zip",
        "app": ["index.html", "guide.html", "style.css", "fx.css", "habit.css", "collection.css", "jigsaw.css", "journey.css", "share.css", "comfort.css", "growth.css",
                "engine.js", "ui.js", "fx.js", "habit.js", "collection.js", "jigsaw.js", "journey.js", "share.js", "comfort.js", "growth.js", "game.js",
                "i18n.js", "guide-i18n.js", "puzzles.json", "manifest.webmanifest",
                "img/mochi-queen-avatar.webp",
                "img/jigsaw/01-picnic.webp", "img/jigsaw/02-dessert.webp", "img/jigsaw/03-pajama.webp", "img/jigsaw/04-rainy.webp",
                "img/jigsaw/05-gaming.webp", "img/jigsaw/06-selfie.webp", "img/jigsaw/07-sakura.webp", "img/jigsaw/08-throne.webp"],
        "assets": ["brand.css", "i18n.js", "portal.js", "mm-kit.js", "mm-adgate.js", "mm-grid.js", "feel.js"] + ICONS,
    },
    "20": {
        "dir": "20-pushover", "zip": "pushover-itch.zip",
        "app": ["index.html", "guide.html", "style.css", "extra.css", "chars.js", "engine.js", "game.js", "fx.js", "album.js", "share.js",
                "i18n.js", "guide-i18n.js", "puzzles.json", "boards.json", "manifest.webmanifest"],
        "assets": ["brand.css", "i18n.js", "portal.js", "mm-kit.js", "mm-adgate.js", "mm-grid.js", "feel.js"] + ICONS,
    },
}

HTML_REWRITES = [
    # shared site assets live inside the zip
    (r'(href|src)="\.\./\.\./assets/', r'\1="assets/'),
    # the legal pages are not in the zip: point at the live site (valid href,
    # closed quote — the target/rel attributes go after the closing quote)
    (r'href="\.\./\.\./privacy\.html"',
     'href="%sprivacy.html" target="_blank" rel="noopener"' % LIVE),
    (r'href="\.\./\.\./terms\.html"',
     'href="%sterms.html" target="_blank" rel="noopener"' % LIVE),
    (r'href="\.\./\.\./"', 'href="%s" target="_blank" rel="noopener"' % LIVE),
    # a portal CDN has no directory index: name the file
    (r'href="\./"', 'href="index.html"'),
]

# Portal submissions (itch.io and the other web-game portals) must not load
# third-party analytics/ads or send the player out of the game, so the zip is
# stripped of them. The site pages keep GA4 and AdSense; only the copy inside
# this zip is cleaned.
GOOGLE_TAG_RES = [
    # GA4: explanatory comment, gtag.js loader, inline config
    re.compile(r'[ \t]*<!--[^>]*?Google Analytics[^>]*?-->[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*\bsrc="[^"]*googletagmanager\.com[^"]*"[^>]*>\s*</script>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*>(?:(?!</script>).)*?gtag\s*\((?:(?!</script>).)*?</script>[ \t]*\n?', re.S),
    # AdSense: explanatory comment, ownership meta, loader, inline push
    re.compile(r'[ \t]*<!--[^>]*?AdSense[^>]*?-->[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<meta\b[^>]*\bname="google-adsense-account"[^>]*>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*\bsrc="[^"]*(?:googlesyndication\.com|adsbygoogle)[^"]*"[^>]*>\s*</script>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<script\b[^>]*>(?:(?!</script>).)*?adsbygoogle(?:(?!</script>).)*?</script>[ \t]*\n?', re.S),
]

# The same for the scripts: comments naming the GA ID or gtag, and the guarded
# event calls. The track() wrappers stay as no-ops, so their callers still work.
# A call written another way is not removed here; verify_entries fails the build.
GA_JS_RES = [
    re.compile(r'[ \t]*/\*(?:(?!\*/).)*?(?:\bG-[A-Z0-9]{8,}|\bgtag\b)(?:(?!\*/).)*\*/(?:[ \t]*\n)?', re.S),
    re.compile(r"if \(typeof (?:window|root)\.gtag === 'function'\) \{\s*(?:try \{\s*)?"
               r"(?:window|root)\.gtag\([^;]*\);\s*(?:\} catch \(\w+\) \{[^{}]*\}\s*)?\}"),
    # the braceless one-liner (10, 12)
    re.compile(r"if \(typeof window\.gtag === 'function'\) window\.gtag\([^;{}]*\);"),
]
GA_LEFT_RE = re.compile(r'\bG-[A-Z0-9]{8,}|\bgtag\b')

# The cross-promo banner is nothing but links to other MonoMint pages.
CROSS_RES = [
    re.compile(r'[ \t]*<script\b[^>]*\bsrc="[^"]*mm-cross\.js[^"]*"[^>]*>\s*</script>[ \t]*\n?'),
    re.compile(r'[ \t]*<div\b[^>]*\bdata-mm-cross\b[^>]*>\s*</div>[ \t]*\n?'),
]
# The "more games" block of a guide: those games are not in the zip.
MORE_GAMES_RE = re.compile(
    r'[ \t]*<section\b[^>]*>(?:(?!</section>).)*?class="more-grid"(?:(?!</section>).)*</section>[ \t]*\n?', re.S)

# Links that leave the game: the hub, the legal pages, GitHub.
EXTERNAL_HREF_RE = re.compile(r'\bhref="(?:https?:)?//', re.I)
ANCHOR_RE = re.compile(r'<a\b([^>]*)>(.*?)</a>', re.S)
DATA_OFFSITE_RE = re.compile(
    r'[ \t]*<(?:a|span)\b[^>]*\bdata-offsite\b[^>]*>.*?</(?:a|span)>[ \t]*\n?', re.S)
FOOTER_LINKS_RE = re.compile(
    r'[ \t]*<p\b[^>]*\bclass="[^"]*\bmm-foot-links\b[^"]*"[^>]*>.*?</p>[ \t]*\n?', re.S)
# "<- MonoMint ." at the head of a footer row that also has in-game links
BACK_LINK_RE = re.compile(
    r'[ \t]*<a\b[^>]*\bhref="https?://[^"]*"[^>]*>\s*←[^<]*</a>\s*'
    r'(?:<span aria-hidden="true">·</span>[ \t]*\n?)?')

# The canvas renders Korean glyphs, so the English page still needs a font that
# has them: the CSS already lists the system Korean stacks. Nothing to do here;
# this note exists so the next reader does not "fix" the font list.


def _defuse_anchor(m):
    """Turn an external <a> into something that cannot leave the game."""
    attrs, inner = m.group(1), m.group(2)
    if not EXTERNAL_HREF_RE.search(attrs):
        return m.group(0)
    cls = re.search(r'\bclass="([^"]*)"', attrs)
    if cls and 'btn' in cls.group(1).split():
        # a ghost button that only led to the hub: drop it from the zip
        return ''
    # brand marks keep their look; the link attributes go
    attrs = re.sub(r'\s*\b(?:href|target|rel|aria-label|data-i18n-aria-label)="[^"]*"', '', attrs)
    return '<span%s>%s</span>' % (attrs, inner)


def _drop_external_footer(m):
    block = m.group(0)
    anchors = ANCHOR_RE.findall(block)
    if anchors and all(EXTERNAL_HREF_RE.search(a[0]) for a in anchors):
        # a footer row made only of outbound links (legal, GitHub, hub)
        return ''
    return block


def strip_external_links(out):
    # data-offsite marks the hub links portal.js hides on a portal; in the zip
    # they are simply not there.
    out = DATA_OFFSITE_RE.sub('', out)
    # the guide footer link row is all outbound links: remove the whole row
    out = FOOTER_LINKS_RE.sub(_drop_external_footer, out)
    out = MORE_GAMES_RE.sub('', out)
    out = BACK_LINK_RE.sub('', out)
    # every other outbound anchor: drop the button, or unlink the brand mark
    return ANCHOR_RE.sub(_defuse_anchor, out)


def portal_clean(out):
    for pattern in GOOGLE_TAG_RES + CROSS_RES:
        out = pattern.sub('', out)
    return strip_external_links(out)


# 10 and 12 share "this page's address", which inside a portal is the CDN frame
# URL, not the game page. The zip copy shares the text and score only.
SHARE_RES = [
    (re.compile(r'var url = shareUrl\((?:true)?\);'), "var url = '';"),
    (re.compile(r'url: url \}'), 'url: url || undefined }'),
    (re.compile(r"base = 'https://monomint-lab\.github\.io/[^']*';"), "base = '';"),
]


def script_clean(out):
    # only those two: shared scripts (mm-kit) also say `url: url }` and must stay
    if 'var url = shareUrl(' in out:
        for pattern, repl in SHARE_RES:
            out = pattern.sub(repl, out)
    for pattern in GA_JS_RES:
        out = pattern.sub('', out)
    return out


# The guide dictionary puts its own markup back with innerHTML, so the links cut
# from guide.html would return at run time. Clean the strings before i18n.js reads
# them; guide-i18n.js itself stays byte for byte.
GUIDE_DICT_RE = re.compile(r'<script src="guide-i18n\.js[^"]*"></script>')
GUIDE_DICT_CLEAN = r'''<script>Object.values(window.MM_I18N).forEach(function (d) {
  for (var k in d) d[k] = d[k].replace(/<a\b[^>]*href="(?:\.\.\/|https?:)[^>]*>[\s\S]*?<\/a>/g, '').replace(/href="\.\/"/g, 'href="index.html"');
});</script>'''


def rewritten(name, text):
    if name.endswith(".webmanifest"):
        # icon src entries sit inside the one level the zip serves as its root
        return text.replace("../../assets/", "assets/")
    if name.endswith(".js"):
        return script_clean(text)
    if not name.endswith(".html"):
        return text
    out = text
    for pattern, repl in HTML_REWRITES:
        out = re.sub(pattern, repl, out)
    out = portal_clean(out)
    return GUIDE_DICT_RE.sub(lambda m: m.group(0) + "\n" + GUIDE_DICT_CLEAN, out)


def files_of(game):
    """[(name in the zip, source path)] in the order they are written."""
    g = GAMES[game]
    app = os.path.join(ROOT, "apps", g["dir"])
    return ([(n, os.path.join(app, n)) for n in g["app"]] +
            [("assets/" + n, os.path.join(ASSETS, n)) for n in g["assets"]])


def unlisted(game):
    """App files on disk that the list above forgot."""
    g = GAMES[game]
    app = os.path.join(ROOT, "apps", g["dir"])
    found = []
    for base, dirs, names in os.walk(app):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        found += [os.path.relpath(os.path.join(base, n), app).replace(os.sep, "/")
                  for n in names if not n.startswith(".")]
    # planning note and the app's own change log / hand-off notes (CLAUDE.md: apps/<folder>/CHANGELOG.md), never packed
    return sorted(set(found) - set(g["app"]) - {"BRIEF.md", "CHANGELOG.md", "HANDOFF.md"})


# ---------------------------------------------------------------- verify

MAX_FILES = 1000                     # our ceilings, far above what we ship
MAX_BYTES = 20 * 1024 * 1024
TRACKERS = ("googletagmanager", "google-analytics", "googlesyndication", "adsbygoogle",
            "google-adsense-account")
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
    r'\s*\(\s*["\'`]([^"\'`]*)|\.src\s*=\s*["\'`]([^"\'`]+)|\bfrom\s+["\']([^"\']+)["\']')
JS_FILE_RE = re.compile(
    r'["\'`]((?:[\w.-]*/)*[\w.-]+\.(?:json|js|css|html|mp3|ogg|wav|webp|woff2?|wasm))(?:\?[^"\'`]*)?["\'`]')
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


def verify_entries(entries):
    """entries: [(name, bytes)]. Returns a list of problems, empty when clean.

    Script checks read string literals only: a URL glued together at run time
    is not seen, so a new game still needs one real run from the zip.
    """
    bad = []
    names = [n for n, _ in entries]
    have = set(names)
    if "index.html" not in have:
        bad.append("index.html is not at the zip root")
    for n in sorted(have):
        if names.count(n) > 1:
            bad.append("%s: listed twice" % n)
        if n.startswith("/") or "\\" in n or ":" in n or ".." in n.split("/"):
            bad.append("%s: unsafe path" % n)
    if len(names) > MAX_FILES:
        bad.append("too many files: %d" % len(names))
    if sum(len(b) for _, b in entries) > MAX_BYTES:
        bad.append("larger than %d MB unpacked" % (MAX_BYTES // 1048576))

    def ref(where, url, base):
        url = url.strip()
        if not url:
            bad.append("%s: empty reference" % where)
        elif INLINE_RE.match(url):
            return
        elif EXTERNAL_RE.match(url):
            bad.append("%s: external reference %s" % (where, url))
        elif url.startswith("/"):
            bad.append("%s: absolute path %s" % (where, url))
        else:
            path = re.split(r'[?#]', url)[0]
            if path and posixpath.normpath(posixpath.join(base, path)) not in have:
                bad.append("%s: missing file %s" % (where, url))

    def css(name, text, base):
        for m in CSS_URL_RE.finditer(COMMENT_RE.sub('', text)):
            ref(name, m.group(1) or m.group(2), base)

    def js(name, text):
        # script URLs resolve against the page, and every page is at the root
        text = COMMENT_RE.sub('', text)
        if name == "guide-i18n.js":
            # GUIDE_DICT_CLEAN drops these anchors before the page uses them
            text = re.sub(r'<a\s[^>]*href=\\"https?:[^>]*>.*?</a>', '', text)
        urls = [m.group(1) or m.group(2) or m.group(3) for m in JS_LOAD_RE.finditer(text)]
        urls += [m.group(1) for m in JS_FILE_RE.finditer(text)]
        for url in sorted(set(u for u in urls if u)):
            ref(name, url, "")
        for host in sorted(set(h.lower() for h in JS_HOST_RE.findall(text))):
            if host not in TEXT_HOSTS:
                bad.append("%s: external host %s" % (name, host))

    for name, raw in entries:
        base = posixpath.dirname(name)
        if not raw:
            bad.append("%s: empty file" % name)
            continue
        if not name.endswith((".html", ".css", ".js", ".json", ".webmanifest")):
            continue
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            bad.append("%s: not UTF-8" % name)
            continue
        if name.endswith((".html", ".js")):
            bad += ["%s: analytics left in the copy: %s" % (name, t)
                    for t in sorted(set(GA_LEFT_RE.findall(text)))]
        if name.endswith(".html"):
            bad += ["%s: tracker or ad tag %s" % (name, t) for t in TRACKERS if t in text]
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
        else:
            try:
                data = json.loads(text)
            except ValueError as e:
                bad.append("%s: broken JSON (%s)" % (name, e))
                continue
            if name.endswith(".webmanifest"):
                for icon in data.get("icons", []):
                    ref(name, icon.get("src", ""), base)
    return bad


def read_zip(src):
    with zipfile.ZipFile(src) as z:
        return [(i.filename, z.read(i)) for i in z.infolist() if not i.is_dir()]


def build(game):
    """Returns the finished zip as bytes."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, src in files_of(game):
            with open(src, "rb") as f:
                raw = f.read()
            if name.endswith((".html", ".js", ".webmanifest")):
                raw = rewritten(name, raw.decode("utf-8")).encode("utf-8")
            z.writestr(name, raw)
    return buf.getvalue()


def report(label, bad):
    for b in bad:
        print("FAIL %s  %s" % (label, b), file=sys.stderr)
    return 1 if bad else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build and check the portal zips (01, 19, 20).")
    ap.add_argument("games", nargs="*", metavar="GAME", help="01, 10, 12, 15, 19, 20 (default: 01 19 20)")
    ap.add_argument("--out-dir", default=os.path.join(os.path.dirname(os.path.dirname(ROOT)), "downloads"))
    ap.add_argument("--out", help="exact zip path (needs exactly one GAME)")
    ap.add_argument("--verify", nargs="+", metavar="ZIP", help="check existing zips, build nothing")
    args = ap.parse_args(argv)

    if args.verify:
        if args.games or args.out:
            ap.error("--verify does not build: drop GAME and --out")
        code = 0
        for path in args.verify:
            try:
                bad = verify_entries(read_zip(path))
            except (OSError, zipfile.BadZipFile) as e:
                print("cannot read %s: %s" % (path, e), file=sys.stderr)
                return 2
            code = max(code, report(path, bad))
            if not bad:
                print("OK   %s" % path)
        return code

    games = list(dict.fromkeys(args.games)) or ["01", "19", "20"]  # 10/12/15: by number only
    unknown = [g for g in games if g not in GAMES]
    if unknown:
        ap.error("unknown game: %s" % ", ".join(unknown))
    if args.out and len(games) != 1:
        ap.error("--out needs exactly one GAME")

    code = 0
    for game in games:
        missing = [src for _n, src in files_of(game) if not os.path.isfile(src)]
        if missing:
            print("missing files: %s" % ", ".join(missing), file=sys.stderr)
            return 2
        data = build(game)
        entries = read_zip(io.BytesIO(data))
        bad = ["%s: in the app folder but not packed" % n for n in unlisted(game)] + verify_entries(entries)
        if report(game, bad):
            code = 1
            continue
        out = args.out or os.path.join(args.out_dir, GAMES[game]["zip"])
        os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
        with open(out, "wb") as f:
            f.write(data)
        print("%s  (%d files, %.0f KB, checked)" % (out, len(entries), len(data) / 1024.0))
    return code


if __name__ == "__main__":
    sys.exit(main())
