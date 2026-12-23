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
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import itch_pack as ip  # noqa: E402  (same folder; shared build and checks)

# 토스 묶음 목록. 키는 itch_pack.GAMES 의 키와 같아야 합니다.
TOSS = {
    "01": {"zip": "orbit-merge-toss.zip"},
    "19": {"zip": "queenraged-toss.zip"},
    "20": {"zip": "pushover-toss.zip"},
}

DEFAULT_OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(ip.ROOT)), "downloads")


def pack(game):
    """(zip bytes, entries, problems) for one game. Nothing is written here."""
    data = ip.build(game)
    entries = ip.read_zip(io.BytesIO(data))
    bad = (["%s: in the app folder but not packed" % n for n in ip.unlisted(game)]
           + ip.verify_entries(entries))
    return data, entries, bad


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
        return ip.main(["--verify", *args.verify])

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
        data, entries, bad = pack(game)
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
