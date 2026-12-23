#!/usr/bin/env python3
"""토스 제출용 스크린샷 9장 (01·19·20 × 3장, 한국어, 1223-20).

    python3 tools/toss_capture.py                 # -> tools/toss-assets/{01,19,20}/1-…png ~ 3-…png
    python3 tools/toss_capture.py --out /tmp/caps # 다른 폴더에

저장소를 로컬 서버로 띄워 390×844 화면(deviceScaleFactor 2 → 780×1688 PNG)을
한국어로 엽니다. 장면과 캡션은 여왕1 1223-12 4절의 표를 따릅니다.

    01 별수없다   1 칸을 고르는 순간 · 2 합쳐지는 판 · 3 한 열이 거의 찬 판
    19 킹받는 퀸  1 풀이 중인 판 · 2 느낌표가 뜬 판 · 3 오늘 결과
    20 썸 밀당    1 오늘 판 첫 화면 · 2 점선 미리보기 · 3 6×6 기본 판

처음 안내(19 tour, 20 tut)는 저장소 값으로 건너뛰어 안내 창이 덮지 않게 합니다.
퀸·밀당은 퍼즐 데이터의 정답·힌트 경로로 두고, 별수없다는 실제로 끌어서 떨어뜨립니다.
게임 파일은 바꾸지 않습니다. 콘솔 오류가 있으면 그 장면 이름과 함께 exit 1.
"""
import argparse
import datetime
import functools
import json
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIEW = {"width": 390, "height": 844}


def serve():
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://127.0.0.1:%d/" % srv.server_address[1]


def today_kst():
    return (datetime.datetime.utcnow() + datetime.timedelta(hours=9)).strftime("%Y-%m-%d")


def load(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return json.load(f)


def daily(pack, day):
    by_id = {p["id"]: p for p in pack["puzzles"]}
    for d in pack["daily"]:
        if d["date"] == day:
            return by_id[d["id"]]
    raise SystemExit("no daily puzzle for %s" % day)


def cell(page, r, c):
    return page.locator('#board .mmg-cell[data-r="%d"][data-c="%d"]' % (r, c)).first


def shot(page, path, errs, name, bad):
    page.wait_for_timeout(500)
    page.screenshot(path=path)
    if errs:
        bad.append("%s: %s" % (name, errs[0][:160]))
    print("  %-34s %s" % (name, os.path.relpath(path, ROOT)))


def ctx_for(browser, store):
    ctx = browser.new_context(viewport=VIEW, device_scale_factor=2, locale="ko-KR", reduced_motion="reduce")
    if store:
        ctx.add_init_script("(() => { %s })()" % "".join(
            "try { localStorage.setItem(%s, %s); } catch (e) {}" % (json.dumps(k), json.dumps(v)) for k, v in store.items()))
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    # the toss copy has no GA; block it here too so a capture never waits on the network
    # (answered with an empty 204, so the page logs no failed request)
    page.route("**/*", lambda route: route.fulfill(status=204, body="") if any(
        h in route.request.url for h in ("googletagmanager", "google-analytics", "googlesyndication", "doubleclick"))
        else route.continue_())
    return ctx, page, errs


def orbit(browser, base, out, bad):
    ctx, page, errs = ctx_for(browser, {})
    page.goto(base + "apps/01-orbit-merge/?lang=ko", wait_until="load")
    page.locator("#startBtn").click()
    page.wait_for_timeout(600)
    box = page.locator("#board").bounding_box()
    g = (page.evaluate("() => window.orbitSnapshot && window.orbitSnapshot()") or {}).get("board") or {}
    cellw = g.get("cell") or box["width"] * 0.9 / 5
    left = box["x"] + (g["gx"] if "gx" in g else (box["width"] - cellw * 5) / 2)
    y = box["y"] + box["height"] * 0.55

    def col_x(i):
        return left + (i + 0.5) * cellw

    def drop(i):
        page.mouse.move(col_x(i), y)
        page.mouse.down()
        page.mouse.move(col_x(i) + 2, y)
        page.mouse.up()
        page.wait_for_timeout(700)

    # 1 칸을 고르는 순간: 끌고 있는 중
    page.mouse.move(col_x(1), y)
    page.mouse.down()
    page.mouse.move(col_x(2), y, steps=6)
    shot(page, os.path.join(out, "01", "1-pick.png"), errs, "01 칸을 고르는 순간", bad)
    page.mouse.up()
    page.wait_for_timeout(700)
    # 2 합쳐지는 판: 가운데·옆 열에 번갈아 쌓아 합치기가 일어나게
    for i in (1, 2, 1, 3, 2, 1, 3, 2):
        drop(i)
    shot(page, os.path.join(out, "01", "2-merge.png"), errs, "01 합쳐지는 판", bad)
    # 3 한 열이 거의 찬 판: 끝나기 전까지 한 열에 쌓음
    for _ in range(12):
        snap = page.evaluate("() => window.orbitSnapshot && window.orbitSnapshot()") or {}
        if snap.get("mode") != "playing":
            break
        if snap.get("dangerCols"):
            break
        drop(0)
    shot(page, os.path.join(out, "01", "3-tall.png"), errs, "01 한 열이 거의 찬 판", bad)
    ctx.close()


def queens(browser, base, out, bad):
    p = daily(load("apps/19-queenraged/puzzles.json"), today_kst())
    sol = p["solution"]
    n = len(sol)
    ctx, page, errs = ctx_for(browser, {"mm.kit.19-queenraged.tour": 1})
    page.goto(base + "apps/19-queenraged/?lang=ko", wait_until="load")
    page.wait_for_selector("#board .mmg-cell", timeout=15000)
    page.wait_for_timeout(400)

    def state(r, c):
        cls = cell(page, r, c).get_attribute("class") or ""
        return "place" if "mmg-s-place" in cls else "mark" if "mmg-s-mark" in cls else "empty"

    def set_to(r, c, want):  # the cell cycles empty -> mark -> place -> empty
        for _ in range(3):
            if state(r, c) == want:
                return
            cell(page, r, c).click()
            page.wait_for_timeout(160)

    half = max(2, n // 2)
    for r in range(half):
        set_to(r, sol[r], "place")
    last = n - 1
    set_to(last, (sol[last] + 1) % n, "mark")
    shot(page, os.path.join(out, "19", "1-solving.png"), errs, "19 풀이 중인 판", bad)
    # 2 느낌표: 첫 줄에 왕관을 하나 더
    c0 = (sol[0] + 2) % n
    set_to(0, c0, "place")
    shot(page, os.path.join(out, "19", "2-clash.png"), errs, "19 느낌표가 뜬 판", bad)
    set_to(0, c0, "empty")
    set_to(last, (sol[last] + 1) % n, "empty")
    # 3 결과: 정답으로 끝까지
    for r in range(half, n):
        set_to(r, sol[r], "place")
    page.wait_for_selector("#result:not([hidden])", timeout=8000)
    page.wait_for_timeout(1200)
    shot(page, os.path.join(out, "19", "3-result.png"), errs, "19 오늘 결과", bad)
    ctx.close()


def pushover(browser, base, out, bad):
    p = daily(load("apps/20-pushover/puzzles.json"), today_kst())
    boards = load("apps/20-pushover/boards.json")["boards"]
    pos = {u["id"]: (u["r"], u["c"]) for u in p["units"]}
    step = p["hintPath"][0]
    ctx, page, errs = ctx_for(browser, {"mm.kit.20-pushover.p": json.dumps({"tut": 1})})
    page.goto(base + "apps/20-pushover/?lang=ko", wait_until="load")
    page.wait_for_selector("#board .mmg-cell", timeout=15000)
    shot(page, os.path.join(out, "20", "1-today.png"), errs, "20 오늘 판 첫 화면", bad)
    # 2 점선 미리보기: 힌트 경로의 첫 수를 골라 「고백!」 직전까지
    if step.get("a") != "wait":
        cell(page, *pos[step["u"]]).click()
        page.wait_for_timeout(250)
        cell(page, *pos[step["t"]]).click()
        page.wait_for_timeout(250)
        label = page.evaluate("(k) => (window.MM_I18N && window.MM_I18N.ko && window.MM_I18N.ko[k]) || ''", "act." + step["a"])
        chip = page.locator("#chips .chip", has_text=label).first if label else page.locator("#chips .chip").first
        if chip.count():
            chip.click()
    shot(page, os.path.join(out, "20", "2-preview.png"), errs, "20 점선 미리보기", bad)
    ctx.close()
    # 3 6×6 기본 판 (공유 주소 ?b= 로 첫 기본 판)
    six = [b for b in boards if b.get("size") == 6]
    ctx, page, errs = ctx_for(browser, {"mm.kit.20-pushover.p": json.dumps({"tut": 1})})
    page.goto(base + "apps/20-pushover/?lang=ko&b=" + (six[0]["id"] if six else boards[0]["id"]), wait_until="load")
    page.wait_for_selector("#board .mmg-cell", timeout=15000)
    shot(page, os.path.join(out, "20", "3-base6.png"), errs, "20 6×6 기본 판", bad)
    ctx.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "tools", "toss-assets"))
    args = ap.parse_args()
    for g in ("01", "19", "20"):
        os.makedirs(os.path.join(args.out, g), exist_ok=True)
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    bad = []
    print("toss capture (%s KST, 390x844 @2x, ko)" % today_kst())
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-sandbox"])
        for fn in (orbit, queens, pushover):
            try:
                fn(browser, base, args.out, bad)
            except Exception as e:  # keep going so one broken scene does not hide the rest
                bad.append("%s: %s" % (fn.__name__, str(e)[:200]))
        browser.close()
    srv.shutdown()
    for b in bad:
        print("FAIL  " + b)
    print("RESULT: %s" % ("PASS" if not bad else "FAIL"))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
