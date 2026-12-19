#!/usr/bin/env python3
"""01-orbit-merge → itch.io HTML5 zip.

    python3 tools/itch_pack.py                 # → downloads/orbit-merge-itch.zip
    python3 tools/itch_pack.py --out /tmp/x.zip

itch.io serves the zip root as the game's origin, so the page cannot use the
live site's `../../assets/` paths. This copies the app folder, rewrites only
those paths (plus the portal / legal links, which do not exist inside the zip),
and keeps everything else byte for byte — the same zip the site itself serves.

Run it again after any change to apps/01-orbit-merge/ or the shared files it
loads (assets/i18n.js, assets/portal.js, assets/mm-cross.js).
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
    ("game.js", os.path.join(APP, "game.js")),
    ("i18n.js", os.path.join(APP, "i18n.js")),
    ("manifest.webmanifest", os.path.join(APP, "manifest.webmanifest")),
    ("assets/brand.css", os.path.join(ASSETS, "brand.css")),
    ("assets/i18n.js", os.path.join(ASSETS, "i18n.js")),
    ("assets/portal.js", os.path.join(ASSETS, "portal.js")),
    ("assets/mm-cross.js", os.path.join(ASSETS, "mm-cross.js")),
    ("assets/icon.svg", os.path.join(ASSETS, "icon.svg")),
    ("assets/icon-192.png", os.path.join(ASSETS, "icon-192.png")),
    ("assets/icon-512.png", os.path.join(ASSETS, "icon-512.png")),
    ("assets/icon-maskable-512.png", os.path.join(ASSETS, "icon-maskable-512.png")),
]

HTML_REWRITES = [
    # shared site assets live inside the zip
    (r'(href|src)="\.\./\.\./assets/', r'\1="assets/'),
    # the portal and the legal pages are not in the zip: point at the live site
    (r'href="\.\./\.\./"', 'href="%starget="_blank" rel="noopener"' % LIVE),
    (r'href="\.\./\.\./privacy\.html"',
     'href="%sprivacy.html" target="_blank" rel="noopener"' % LIVE),
    (r'href="\.\./\.\./terms\.html"',
     'href="%sterms.html" target="_blank" rel="noopener"' % LIVE),
]

# The canvas renders Korean glyphs, so the English page still needs a font that
# has them: the CSS already lists the system Korean stacks. Nothing to do here;
# this note exists so the next reader does not "fix" the font list.


def rewritten(name, text):
    if name.endswith(".webmanifest"):
        # icon src entries sit inside the one level the zip serves as its root
        return text.replace("../../assets/", "assets/")
    if not name.endswith(".html"):
        return text
    out = text
    for pattern, repl in HTML_REWRITES:
        out = re.sub(pattern, repl, out)
    return out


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
