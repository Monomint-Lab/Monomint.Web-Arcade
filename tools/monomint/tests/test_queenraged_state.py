"""apps/19-queenraged 상태·저장 통합 버그 회귀 테스트 (실제 Chromium + 가짜 시계).
실행: python3 -m unittest tools.monomint.tests.test_queenraged_state   (포트 지정: QR_PORT=8206)"""
import functools
import http.server
import json
import os
import threading
import unittest
from datetime import datetime, timezone

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
KEY = "mm.kit.19-queenraged"
NOON = datetime(2026, 12, 27, 3, 0, tzinfo=timezone.utc)  # 한국 시간 12:00


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@unittest.skipIf(sync_playwright is None, "playwright 없음")
class QueenState(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(
            ("127.0.0.1", int(os.environ.get("QR_PORT", "0"))), functools.partial(Quiet, directory=ROOT))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = "http://127.0.0.1:%d/apps/19-queenraged/" % cls.server.server_address[1]
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.ctx = self.browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR")
        self.ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith("http://127.0.0.1") else r.abort())
        self.ctx.add_init_script("localStorage.setItem('%s.tour','1')" % KEY)
        self.errors = []

    def tearDown(self):
        self.ctx.close()
        self.assertEqual(self.errors, [])

    def open(self, query=""):
        page = self.ctx.new_page()
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        page.clock.install(time=NOON)
        page.goto(self.base + query)
        page.wait_for_selector("#board .mmg-cell")
        return page

    # ---------- 손 ----------
    def S(self, page, expr):
        return page.evaluate("() => { const S = window.QueenrageDebug.state(); return %s; }" % expr)

    def cell(self, page, r, c):
        return page.locator('#board .mmg-cell[data-r="%d"][data-c="%d"]' % (r, c))

    def crown(self, page, r, c):
        self.cell(page, r, c).press("Enter")
        self.cell(page, r, c).press("Enter")

    def wrong(self, page, k):
        sol = self.S(page, "S.puzzle.solution")
        for r in range(k):
            self.crown(page, r, (sol[r] + 1) % len(sol))

    def solve(self, page):
        for r, c in enumerate(self.S(page, "S.puzzle.solution")):
            self.crown(page, r, c)

    def crowns(self, page):
        return page.locator("#board .mmg-s-place").count()

    def menu(self, page, item):
        page.click("#menuBtn")
        page.click(item)

    def level(self, page, lv):
        page.click('#levels button[data-lv="%s"]' % lv)

    def visibility(self, page, hidden):
        page.evaluate("h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });"
                      " document.dispatchEvent(new Event('visibilitychange')); }", hidden)

    # ---------- 하트를 다 잃은 판 ----------
    # 1.12.0: 하트 0개면 판을 비우지 않고 판 위에 세 갈래(실수 취소 · 이어 풀기 · 처음부터)를 띄운다
    def test_zero_hearts_survive_mode_switch(self):
        page = self.open()
        self.wrong(page, 3)
        self.assertEqual(self.S(page, "S.hearts"), 0)
        self.level(page, "easy")
        self.level(page, "daily")
        self.assertEqual(self.crowns(page), 3, "하트 0개 판은 다른 난이도를 다녀와도 그대로 남는다")
        self.assertEqual(self.S(page, "[S.hearts, S.mistakes, S.grid.isLocked()]"), [0, 3, True])
        self.assertTrue(page.is_visible("#outBox"))

    def test_zero_hearts_tools_do_not_unlock(self):
        page = self.open()
        self.cell(page, 4, 0).press("x")
        self.wrong(page, 3)
        for sel in ("#clearBtn", "#undoBtn", "#hintBtn"):
            self.assertTrue(page.is_disabled(sel), sel)
        self.assertTrue(self.S(page, "S.grid.isLocked()"))
        page.clock.run_for(4100)
        self.assertEqual(self.S(page, "[S.hearts, S.grid.isLocked()]"), [0, True], "시간이 지나도 저절로 비우지 않는다")
        page.click("#outGo")
        self.assertEqual(self.S(page, "[S.hearts, S.grid.isLocked(), S.assist]"), [3, False, True])
        self.assertEqual(self.crowns(page), 3)
        self.assertFalse(page.is_disabled("#hintBtn"))

    def test_zero_hearts_language_toggle_keeps_lock(self):
        page = self.open()
        self.wrong(page, 3)
        page.evaluate("() => window.MonoMintI18n.setLang('en')")
        self.assertTrue(self.S(page, "S.grid.isLocked()"))
        self.assertTrue(page.is_visible("#outBox"))

    def test_zero_hearts_cancel_then_reset(self):
        page = self.open()
        self.wrong(page, 3)
        page.click("#outCx")                      # 무료 실수 취소 1번
        self.assertEqual(self.S(page, "[S.hearts, S.canceled, S.grid.isLocked()]"), [1, True, False])
        sol = self.S(page, "S.puzzle.solution")
        self.crown(page, 3, (sol[3] + 1) % len(sol))  # 다시 0 → 취소 버튼은 이미 썼다
        self.assertTrue(page.is_hidden("#outCx"))
        page.click("#outReset")
        self.assertEqual(self.S(page, "[S.hearts, S.grid.isLocked()]"), [3, False])
        self.assertEqual(self.crowns(page), 0)

    # ---------- 타이머 ----------
    def test_timer_stays_paused_behind_dialog_after_tab_switch(self):
        page = self.open()
        self.cell(page, 0, 0).press("x")
        page.click("#rulesBtn")
        self.visibility(page, True)
        self.visibility(page, False)
        before = self.S(page, "S.elapsed")
        page.clock.run_for(5000)
        self.assertEqual(self.S(page, "S.elapsed"), before)
        page.click('#helpDlg [data-q="close"]')
        page.wait_for_function("() => window.QueenrageDebug.state().running")

    def test_timer_stops_when_returning_to_finished_daily(self):
        page = self.open()
        self.solve(page)
        page.clock.run_for(1700)
        self.level(page, "easy")
        self.cell(page, 0, 0).press("x")
        self.level(page, "daily")
        before = self.S(page, "[S.elapsed, S.running]")
        page.clock.run_for(5000)
        self.assertEqual(self.S(page, "[S.elapsed, S.running]"), [before[0], False])

    # ---------- 보상·기록 ----------
    def test_journey_star_counts_cancelled_mistake(self):
        page = self.open()
        self.menu(page, "#menuJourney")
        page.click("#jyDlg .jy-foot button")
        self.wrong(page, 1)
        page.click("#cxBtn")
        self.solve(page)
        saved = page.evaluate("() => JSON.parse(localStorage.getItem('%s.journey'))" % KEY)
        self.assertEqual(saved["s"]["1"]["st"], 2, "실수 취소를 쓴 판은 '실수·힌트 0' 별이 없다")
        page.clock.run_for(1700)
        self.assertEqual(page.locator(".jy-conds li.on").count(), 2)

    def test_reload_does_not_pay_twice(self):
        page = self.open()
        self.solve(page)
        page.clock.run_for(1700)
        snap = "() => ['bank','habit','dex'].map(k => localStorage.getItem('%s.' + k)).concat(localStorage.getItem('%s'))" % (KEY, KEY)
        before = page.evaluate(snap)
        page.reload()
        page.wait_for_selector("#result:not([hidden])")
        self.assertEqual(page.evaluate(snap), before)

    def test_midnight_keeps_started_day(self):
        page = self.open()
        self.cell(page, 0, 0).press("x")
        page.clock.fast_forward("12:00:00")       # 자정을 넘김
        self.cell(page, 0, 0).press("x")
        self.solve(page)
        daily = page.evaluate("() => JSON.parse(localStorage.getItem('%s')).daily" % KEY)
        self.assertEqual(list(daily), ["2026-12-27"])
        page.clock.run_for(1700)
        self.level(page, "daily")
        self.assertEqual(self.S(page, "[S.over, S.mode, S.elapsed]"), [False, "daily", 0])

    # ---------- 광고 공급자가 있을 때만 닿는 길 (?adtest=1 가짜 공급자) ----------
    def test_mistake_ad_at_zero_hearts_unlocks(self):
        page = self.open("?adtest=1")
        self.wrong(page, 3)
        page.click("#mistakeAd")
        page.click(".mm-ad-go")
        page.clock.run_for(5000)
        self.assertEqual(self.S(page, "[S.hearts > 0, S.grid.isLocked()]"), [True, False])

    def test_streak_restore_keeps_board_in_progress(self):
        self.ctx.add_init_script(
            "localStorage.getItem('%s') || localStorage.setItem('%s', JSON.stringify({v:2, plays:3, streak:{last:'2026-12-25', count:3}}))" % (KEY, KEY))
        page = self.open("?adtest=1")
        self.cell(page, 0, 0).press("x")
        page.click("#bannerAd")
        page.click(".mm-ad-go")
        page.wait_for_function("() => window.QueenrageDebug.state().started")
        self.assertEqual(page.locator("#board .mmg-s-mark").count(), 1)

    def test_mode_chain_keeps_daily_progress(self):
        page = self.open()
        self.cell(page, 0, 0).press("x")
        self.wrong(page, 1)
        page.clock.run_for(3000)
        keep = self.S(page, "[S.hearts, S.mistakes, S.canceled, S.lastMiss.r, S.lastMiss.c]")
        self.level(page, "easy")
        self.menu(page, "#archBtn")
        page.click("#helpDlg .q-days button >> nth=0")
        self.menu(page, "#menuJourney")
        page.click("#jyDlg .jy-foot button")
        self.menu(page, "#menuJourney")
        page.click('#jyDlg [data-jy="close"]')
        elapsed = self.S(page, "S.stash.elapsed")
        self.level(page, "daily")
        self.assertEqual(self.S(page, "[S.hearts, S.mistakes, S.canceled, S.lastMiss.r, S.lastMiss.c]"), keep)
        self.assertEqual(self.crowns(page), 1)
        self.assertLess(abs(self.S(page, "S.elapsed") - elapsed), 500)

    # ---------- 저장 ----------
    def test_backup_restores_every_new_key(self):
        page = self.open()
        self.solve(page)
        page.clock.run_for(1700)
        self.menu(page, "#menuJourney")
        page.click("#jyDlg .jy-foot button")
        self.solve(page)
        dump = "() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('%s')).sort().map(k => [k, localStorage.getItem(k)]))" % KEY
        before = page.evaluate(dump)
        for name in ("journey", "habit", "dex", "bank"):
            self.assertIn("%s.%s" % (KEY, name), before)
        before[KEY + ".cx"] = '{"2026-12-27":1}'
        page.evaluate("v => localStorage.setItem('%s.cx', v)" % KEY, before[KEY + ".cx"])
        code = page.evaluate("() => window.QueenComfort.exportCode(localStorage)")
        page.evaluate("() => localStorage.clear()")
        self.assertTrue(page.evaluate("c => window.QueenComfort.applyData(localStorage, window.QueenComfort.parseCode(c))", code))
        self.assertEqual(page.evaluate(dump), before)

    def test_upgrade_from_v170_storage(self):
        old = {"": {"v": 2, "plays": 2, "bestStreak": 2, "streak": {"last": "2026-12-26", "count": 2},
                    "daily": {"2026-12-25": {"time": 40}, "2026-12-26": {"time": 50, "hints": 1}}},
               ".best": {"d5": 40}, ".arch": {"2026-12-24": {"time": 70, "mistakes": 0}}, ".bank": {"n": 2, "day": "2026-12-26"}}
        self.ctx.add_init_script("(o => { if (!localStorage.getItem('%s')) Object.entries(o).forEach(([k, v]) => localStorage.setItem('%s' + k, JSON.stringify(v))); })(%s)"
                                 % (KEY, KEY, json.dumps(old)))
        page = self.open()
        self.solve(page)
        page.clock.run_for(1700)
        self.assertTrue(page.is_visible("#result"))
        get = lambda name: page.evaluate("() => JSON.parse(localStorage.getItem('%s%s'))" % (KEY, name))
        self.assertEqual(sorted(get(".habit")["days"]), ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"])
        self.assertEqual(get("")["streak"]["count"], 3)
        self.assertEqual(get(".bank")["n"], 3)
        self.assertEqual(len(get(".dex")["owned"]), 1)

    def test_broken_stats_do_not_block_result_or_sheet(self):
        self.ctx.add_init_script(
            "localStorage.setItem('%s.habit', JSON.stringify({sizes:{'5':null,'6':'x','7':null,'8':7}, days:[], q:3}))" % KEY)
        page = self.open()
        self.solve(page)
        page.clock.run_for(1700)
        self.assertTrue(page.is_visible("#result"))
        self.menu(page, "#habitBtn")
        self.assertTrue(page.is_visible("#helpDlg .qh-sheet"))


if __name__ == "__main__":
    unittest.main()
