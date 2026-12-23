#!/usr/bin/env python3
"""토스 제출용 zip 묶기 (골격, 1223). 목록: 01(궤도 합체), 19(킹받는 퀸), 20(썸 밀당).

    python3 tools/toss_pack.py 01                    # -> ../downloads/orbit-merge-toss.zip
    python3 tools/toss_pack.py 19 20 --out-dir /tmp/x  # 여러 개, 출력 폴더 지정
    python3 tools/toss_pack.py 01 --out /tmp/x.zip   # 파일 이름 지정
    python3 tools/toss_pack.py --verify a.zip        # 기존 zip만 검사

빌드·검사는 tools/itch_pack.py를 그대로 가져다 씁니다(복제 없음). 여기서 하는 일은
묶을 게임 목록(TOSS)과 출력 이름을 정하는 것뿐입니다. 라이브 파일은 건드리지 않고,
zip 안의 사본에서만 GA·AdSense·허브·다른 앱 링크를 뺍니다(itch_pack.portal_clean).
제출 규격(용량·진입 방식 등)은 여기서 판정하지 않습니다 — 미확인 항목으로 남깁니다.
업로드·제출은 하지 않습니다. 제출은 Carpe.diem 결정 후에 합니다.
종료 코드: 0 OK · 1 검사 실패(zip 안 씀) · 2 인자·파일 오류.
"""
import argparse
import io
import os
import re
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import itch_pack as ip  # noqa: E402  (same folder; shared build and checks)

# 토스 묶음 목록. 키는 itch_pack.GAMES 의 키와 같아야 합니다.
TOSS = {
    "01": {"zip": "orbit-merge-toss.zip"},
    "19": {"zip": "queenraged-toss.zip"},
    "20": {"zip": "pushover-toss.zip"},
}

DEFAULT_OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(ip.ROOT)), "downloads")


# ---- 1223-13: Toss-only changes, applied to the zip copy (live files and the itch zips stay) ----
LEGAL_DIR = os.path.join(ip.ROOT, "tools", "toss-legal")
NO_ADS = "이 버전에는 광고가 없어요."

# (file, old, new). Each must match: if the source changes, the build fails here.
REPLACE = {
    "01": [
        ("game.js", "var LIVE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/01-orbit-merge/';", "var LIVE_URL = '';"),
        ("game.js", "lines.push(t('share.play', { url: shareUrl() }));", ""),
        # 1223-21: the rescue/revive card never opens without an ad provider, but its words
        # still say "watch an ad". The Toss copy has no ads, so its words say nothing about ads.
        ("index.html", "한 열이 더 차면 끝나요. 광고를 보고 도움을 받을까요?", "한 열이 더 차면 끝나요."),
        ("index.html", "광고 보고 폭탄 · 높은 열 3칸 비우기", "폭탄 · 높은 열 3칸 비우기"),
        ("index.html", "광고 보고 코어 교체 · 남은 2번", "코어 교체 · 남은 2번"),
        ("i18n.js", "'rescue.sub': '한 열이 더 차면 끝나요. 광고를 보고 도움을 받을까요?',", "'rescue.sub': '한 열이 더 차면 끝나요.',"),
        ("i18n.js", "'rescue.bomb': '광고 보고 폭탄 · 높은 열 3칸 비우기',", "'rescue.bomb': '폭탄 · 높은 열 3칸 비우기',"),
        ("i18n.js", "'rescue.swap': '광고 보고 코어 교체 · 남은 {n}번',", "'rescue.swap': '코어 교체 · 남은 {n}번',"),
        ("i18n.js", "'revive.go': '광고 보고 이어 하기',", "'revive.go': '이어 하기',"),
        ("i18n.js", "'rescue.sub': 'One more full column ends the run. Watch an ad for help?',", "'rescue.sub': 'One more full column ends the run.',"),
        ("i18n.js", "'rescue.bomb': 'Watch an ad: bomb the tallest column',", "'rescue.bomb': 'Bomb the tallest column',"),
        ("i18n.js", "'rescue.swap': 'Watch an ad: swap core · {n} left',", "'rescue.swap': 'Swap core · {n} left',"),
        ("i18n.js", "'revive.go': 'Watch an ad to continue',", "'revive.go': 'Continue',"),
        ("guide.html", "<p>아니요. 링크만 열면 바로 플레이됩니다. 광고 시청이나 결제 없이 시작할 수 있고, 브라우저 메뉴의 <b>홈 화면에 추가</b>를 쓰면 앱처럼 전체 화면으로 열 수 있습니다.</p>",
         "<p>아니요. 링크만 열면 바로 플레이됩니다. 결제 없이 시작할 수 있습니다. " + NO_ADS + "</p>"),
    ],
    "19": [
        ("game.js", "var BASE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/19-queenraged/';", "var BASE_URL = '';"),
        ("game.js", "var url = BASE_URL + (daily || arch ? '?d=' + date : '?b=' + S.puzzle.id) + '&t=' + Math.round(S.elapsed / 1000);", ""),
        ("game.js", "emojiGrid() + '\\n' + url", "emojiGrid()"),
        ("guide.html", "광고 보상 버튼은 보상형 광고 공급자가 연결된 뒤에만 나타나며, 지금은 연결되어 있지 않습니다.", NO_ADS),
        ("guide.html", "광고 보상은 아직 연결되어 있지 않습니다.", NO_ADS),
        ("guide.html", "보상형 광고 버튼은 광고 공급자가 연결된 뒤에만 나타납니다.", ""),
        ("guide.html", "어제 빠뜨렸다면 다시 하루를 채워 이어 가는 복구가 있지만, 광고 보상이 연결된 뒤에 7일에 1번만 쓸 수 있습니다.", "어제 빠뜨리면 연속 일수는 1부터 다시 셉니다."),
        ("guide.html", " 저금은 이 기기에만 남고 광고로는 채워지지 않습니다.", " 저금은 이 기기에만 남습니다."),
        ("guide.html", "플레이 중에는 광고가 나오지 않고, 사이트 공통 광고는 화면 아래쪽에만 보일 수 있습니다.", NO_ADS),
    ],
    "20": [
        ("game.js", "var BASE_URL = 'https://monomint-lab.github.io/Monomint.Web-Arcade/apps/20-pushover/';", "var BASE_URL = '';"),
        ("game.js", "var url = BASE_URL + (dated ? '?d=' + date + '&t=' + w.turns : '?b=' + S.puzzle.id);", "var url = '';"),
        ("game.js", "statLine() + (streak ? ' · ' + streak : '') + '\\n' + url, url: url", "statLine() + (streak ? ' · ' + streak : ''), url: url"),
        ("game.js", "Kit.shareBar($('shareBar'), shareParts, { copy: true });", "Kit.shareBar($('shareBar'), shareParts, { copy: false });"),
        ("guide.html", "사이트 공통 광고가 화면에 보일 수 있습니다. 광고를 보고 보상을 받는 버튼은 보상형 광고가 연결된 뒤에만 나타나며, 지금은 연결되어 있지 않습니다.", NO_ADS),
    ],
}
# mm-kit falls back to the page address when a game gives no share link
KIT_REPLACE = [
    ("var url = shortUrl(o.url || (root.location ? root.location.href : ''));", "var url = '';"),
    ("var url = o.url || (root.location ? root.location.href.replace(/[?#].*$/, '') : '');", "var url = '';"),
    ("text: text, url: url })", "text: text })"),
]
ADTEST_RE = re.compile(r"[ \t]*if \(/\[\?&\]adtest=1.*?\n[ \t]*api\.setProvider\(.*?\n[ \t]*\}\n", re.S)
ADTEST_NOTE_RE = re.compile(r"[ \t]*\* \?adtest=1[^\n]*\n")
WEB_META_RES = [
    re.compile(r'[ \t]*<script type="application/ld\+json">.*?</script>[ \t]*\n?', re.S),
    re.compile(r'[ \t]*<link rel="canonical"[^>]*>[ \t]*\n?'),
    re.compile(r'[ \t]*<meta (?:property|name)="(?:og:url|og:image|twitter:image)"[^>]*>[ \t]*\n?'),
]
# 01 rescue section describes ads the Toss build does not have
RESCUE_RE = re.compile(r'[ \t]*<h3 class="mm-h3">위기 구조.*?</p>[ \t]*\n', re.S)
# short screens: the tagline and the tap legend give their room to the 8x8 board
TOSS_CSS = {
    "19": "\n@media (max-height: 760px) and (max-aspect-ratio: 5/4) {\n  .tagline, .chips { display: none; }\n"
          "  .frame { width: min(100%, max(248px, calc(100svh - 302px))); }\n}\n",
}
LEGAL_LINKS = ('<p style="text-align:center;padding:16px"><a style="display:inline-block;min-height:44px;margin:0 12px" href="terms.html">이용약관</a>'
               '<a style="display:inline-block;min-height:44px;margin:0 12px" href="privacy.html">개인정보처리방침</a></p>\n</body>')


def _sub(game, name, text, old, new):
    if old not in text:
        raise ValueError("%s %s: Toss replacement no longer matches: %s" % (game, name, old[:60]))
    return text.replace(old, new)


def toss_entries(game, entries):
    files = {n: b for n, b in entries}
    text = {n: b.decode("utf-8") for n, b in files.items() if n.endswith((".html", ".js", ".css"))}
    for name, old, new in REPLACE[game]:
        text[name] = _sub(game, name, text[name], old, new)
    if "assets/mm-kit.js" in text:
        for old, new in KIT_REPLACE:
            text["assets/mm-kit.js"] = _sub(game, "mm-kit.js", text["assets/mm-kit.js"], old, new)
    gate = text["assets/mm-adgate.js"]
    gate, n = ADTEST_RE.subn("", gate)
    if n != 1:
        raise ValueError("%s mm-adgate.js: the adtest block no longer matches" % game)
    text["assets/mm-adgate.js"] = ADTEST_NOTE_RE.sub("", gate)
    for name in [n for n in text if n.endswith(".js")]:
        text[name] = text[name].replace("?adtest=1", "a test flag")  # comments only, the code is gone
    if game == "01":
        text["game.js"] = _sub(game, "game.js", text["game.js"], "xml(cardHost())", "''")
        text["guide.html"], n = RESCUE_RE.subn("", text["guide.html"])
        if n != 1:
            raise ValueError("01 guide.html: the rescue section no longer matches")
    for name in [n for n in text if n.endswith(".html")]:
        for pattern in WEB_META_RES:
            text[name] = pattern.sub("", text[name])
    text["style.css"] += TOSS_CSS.get(game, "")
    text["guide.html"] = _sub(game, "guide.html", text["guide.html"], "</body>", LEGAL_LINKS)
    files.update({n: t.encode("utf-8") for n, t in text.items()})
    for name in ("terms.html", "privacy.html"):
        with open(os.path.join(LEGAL_DIR, name), "rb") as f:
            files[name] = f.read()
    return list(files.items())


BLANK_MARK = "[빈칸"  # tools/toss-legal 약관·방침 빈칸 표기. 운영 주체·문의처·시행일은 대표 결정 후 채웁니다.


def toss_problems(entries, game=None):
    bad = []
    for name, raw in entries:
        if name.endswith((".html", ".js", ".json", ".css", ".webmanifest")):
            words = ("monomint-lab.github.io", "adtest", "사이트 공통 광고")
            if game == "01" and not name.startswith("assets/"):  # 1223-21: 01 only; the shared ad gate keeps its never-shown labels
                words += ("광고 보고", "광고를 보고", "Watch an ad")
            for word in words:
                if word in raw.decode("utf-8"):
                    bad.append("%s: %s left in the Toss copy" % (name, word))
        if name in ("terms.html", "privacy.html"):
            blanks = raw.decode("utf-8").count(BLANK_MARK)
            if blanks:
                bad.append("%s: %d blank(s) %s left in the legal page (대표 결정 전)" % (name, blanks, BLANK_MARK))
    return bad


def pack(game):
    """(zip bytes, entries, problems) for one game. Nothing is written here."""
    entries = toss_entries(game, ip.read_zip(io.BytesIO(ip.build(game))))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, raw in entries:
            z.writestr(name, raw)
    bad = (["%s: in the app folder but not packed" % n for n in ip.unlisted(game)]
           + ip.verify_entries(entries) + toss_problems(entries, game))
    return buf.getvalue(), entries, bad


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build and check the Toss zips (01, 19, 20).")
    ap.add_argument("games", nargs="*", metavar="GAME", help="01 (default: all listed in TOSS)")
    ap.add_argument("--out-dir", default=DEFAULT_OUT_DIR)
    ap.add_argument("--out", help="exact zip path (needs exactly one GAME)")
    ap.add_argument("--verify", nargs="+", metavar="ZIP", help="check existing zips, build nothing")
    args = ap.parse_args(argv)

    if args.verify:
        if args.games or args.out:
            ap.error("--verify does not build: drop GAME and --out")
        code = ip.main(["--verify", *args.verify])
        for path in args.verify:
            if code == 2:
                break
            guess = next((g for g, t in TOSS.items() if os.path.basename(path) == t["zip"]), None)
            if ip.report(path, toss_problems(ip.read_zip(path), guess)):
                code = 1
        return code

    games = list(dict.fromkeys(args.games)) or sorted(TOSS)
    unknown = [g for g in games if g not in TOSS]
    if unknown:
        ap.error("not in the Toss list (TOSS): %s" % ", ".join(unknown))
    if args.out and len(games) != 1:
        ap.error("--out needs exactly one GAME")

    code = 0
    for game in games:
        missing = [src for _n, src in ip.files_of(game) if not os.path.isfile(src)]
        if missing:
            print("missing files: %s" % ", ".join(missing), file=sys.stderr)
            return 2
        try:
            data, entries, bad = pack(game)
        except (KeyError, ValueError) as e:
            print(e, file=sys.stderr)
            code = 1
            continue
        if ip.report(game, bad):
            code = 1
            continue
        out = args.out or os.path.join(args.out_dir, TOSS[game]["zip"])
        os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
        with open(out, "wb") as f:
            f.write(data)
        print("%s  (%d files, %.0f KB, checked)" % (out, len(entries), len(data) / 1024.0))
    return code


if __name__ == "__main__":
    sys.exit(main())
