#!/usr/bin/env python3
"""01-orbit-merge → itch.io HTML5 zip.

    python3 tools/itch_pack.py                 # → downloads/orbit-merge-itch.zip
    python3 tools/itch_pack.py --out /tmp/x.zip

itch.io serves the zip root as the game's origin, so the page cannot use the
live site's `../../assets/` paths. This copies the app folder and rewrites
those paths to `assets/`. For portal submissions the copy is also cleaned:
GA4/AdSense tags are removed and outbound links (hub, legal pages, GitHub)
are dropped or unlinked so the game never sends the player off the portal.
Everything else stays as the site serves it.

Run it again after any change to apps/01-orbit-merge/ or the shared files it
loads (assets/i18n.js, assets/portal.js, assets/mm-adgate.js,
assets/mm-cross.js).
"""
import argparse
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "01-orbit-merge")
ASSETS = os.path.join(ROOT, "assets")
LIVE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"

# Files that go into the zip, in the order they are written.
FILES = [
    ("index.html", os.path.join(APP, "index.html")),
    ("guide.html", os.path.join(APP, "guide.html")),
    ("style.css", os.path.join(APP, "style.css")),
    ("audio.js", os.path.join(APP, "audio.js")),
    ("rules.js", os.path.join(APP, "rules.js")),
    ("game.js", os.path.join(APP, "game.js")),
    ("i18n.js", os.path.join(APP, "i18n.js")),
    ("manifest.webmanifest", os.path.join(APP, "manifest.webmanifest")),
    ("assets/brand.css", os.path.join(ASSETS, "brand.css")),
    ("assets/i18n.js", os.path.join(ASSETS, "i18n.js")),
    ("assets/portal.js", os.path.join(ASSETS, "portal.js")),
    ("assets/mm-adgate.js", os.path.join(ASSETS, "mm-adgate.js")),
    ("assets/mm-cross.js", os.path.join(ASSETS, "mm-cross.js")),
    ("assets/icon.svg", os.path.join(ASSETS, "icon.svg")),
    ("assets/icon-192.png", os.path.join(ASSETS, "icon-192.png")),
    ("assets/icon-512.png", os.path.join(ASSETS, "icon-512.png")),
    ("assets/icon-maskable-512.png", os.path.join(ASSETS, "icon-maskable-512.png")),
]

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

# Links that leave the game: the hub, the legal pages, GitHub.
EXTERNAL_HREF_RE = re.compile(r'\bhref="(?:https?:)?//', re.I)
ANCHOR_RE = re.compile(r'<a\b([^>]*)>(.*?)</a>', re.S)
DATA_OFFSITE_RE = re.compile(
    r'[ \t]*<(?:a|span)\b[^>]*\bdata-offsite\b[^>]*>.*?</(?:a|span)>[ \t]*\n?', re.S)
FOOTER_LINKS_RE = re.compile(
    r'[ \t]*<p\b[^>]*\bclass="[^"]*\bmm-foot-links\b[^"]*"[^>]*>.*?</p>[ \t]*\n?', re.S)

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
    # every other outbound anchor: drop the button, or unlink the brand mark
    return ANCHOR_RE.sub(_defuse_anchor, out)


def portal_clean(out):
    for pattern in GOOGLE_TAG_RES:
        out = pattern.sub('', out)
    return strip_external_links(out)


def rewritten(name, text):
    if name.endswith(".webmanifest"):
        # icon src entries sit inside the one level the zip serves as its root
        return text.replace("../../assets/", "assets/")
    if not name.endswith(".html"):
        return text
    out = text
    for pattern, repl in HTML_REWRITES:
        out = re.sub(pattern, repl, out)
    return portal_clean(out)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build the itch.io HTML5 zip for 01-orbit-merge.")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.dirname(ROOT)), "downloads",
                                                   "orbit-merge-itch.zip"))
    args = ap.parse_args(argv)

    missing = [src for _n, src in FILES if not os.path.isfile(src)]
    if missing:
        print("missing files: %s" % ", ".join(missing), file=sys.stderr)
        return 2

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with zipfile.ZipFile(args.out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, src in FILES:
            with open(src, "rb") as f:
                raw = f.read()
            if name.endswith((".html", ".webmanifest")):
                raw = rewritten(name, raw.decode("utf-8")).encode("utf-8")
            z.writestr(name, raw)
    size = os.path.getsize(args.out)
    print("%s  (%d files, %.0f KB)" % (args.out, len(FILES), size / 1024.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())
