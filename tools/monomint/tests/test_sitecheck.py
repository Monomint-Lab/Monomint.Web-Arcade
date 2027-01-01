"""매시간 서비스 점검(sitecheck)과 인박스 실패 판정 테스트 — 네트워크 없이 본다.

    python3 -m unittest tools.monomint.tests.test_sitecheck -v
"""

from __future__ import annotations

import json
import shutil
import tempfile
import unittest
import urllib.error
from datetime import datetime
from pathlib import Path
from unittest import mock

from tools.monomint import router, sitecheck, tg_bot, tgfmt

S = "https://monomint-lab.github.io/"
WA = S + "Monomint.Web-Arcade/"
SV = S + "Monomint.Services/"

SITEMAP = [
    WA, WA + "apps/01-orbit-merge/", WA + "apps/01-orbit-merge/guide.html", WA + "privacy.html",
    WA + "apps/04-quick-decision/", WA + "apps/04-quick-decision/guide.html",
    WA + "apps/04-quick-decision/lunch-roulette/",
    SV, SV + "apps/02-salary-2027/", SV + "apps/02-salary-2027/guide.html",
    S + "Monomint.Tools/",
]

GOOD = ('<html><head><title>궤도 합체</title><meta name="description" content="숫자를 합치는 게임">'
        '</head><body><a href="guide.html">가이드</a><a href="../../">허브</a>'
        '<a href="https://example.com/x">밖</a><a href="mailto:a@b.c">메일</a><a href="#top">위</a>'
        '<img src="icon.svg"></body></html>')


def site(pages=None, codes=None):
    """가짜 사이트: fetcher(url) · checker(url) 한 쌍."""
    pages = dict(pages or {})
    codes = dict(codes or {})

    def fetcher(url, timeout=15):
        if url in codes and not (200 <= codes[url] < 400):
            return codes[url], "", "HTTP %d" % codes[url]
        return 200, pages.get(url, GOOD), ""

    def checker(url, timeout=None):
        code = codes.get(url, 200)
        return {"url": url, "status": code, "ok": 200 <= code < 400, "error": ""}
    return fetcher, checker


def env_default(name, default=""):
    return default


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self._old_state = router.STATE_FILE
        router.STATE_FILE = self.tmp / "state.json"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        p = mock.patch.object(sitecheck, "_env", env_default)
        p.start()
        self.addCleanup(p.stop)

    def tearDown(self):
        router.STATE_FILE = self._old_state
        shutil.rmtree(self.tmp, ignore_errors=True)

    def state(self):
        return json.loads(router.STATE_FILE.read_text(encoding="utf-8")).get("site_check") or {}


class Services(Base):
    def test_roots_and_apps_with_guides(self):
        svcs = sitecheck.services_from_urls(SITEMAP)
        self.assertEqual([s["name"] for s in svcs],
                         ["Web-Arcade", "01-orbit-merge", "04-quick-decision", "Services", "02-salary-2027", "Tools"])
        by = {s["name"]: s for s in svcs}
        self.assertEqual(by["01-orbit-merge"]["guide"], WA + "apps/01-orbit-merge/guide.html")
        self.assertEqual(by["Tools"]["guide"], "")
        # 하위 페이지(룰렛 변형)는 서비스가 아니다
        self.assertFalse(any("lunch-roulette" in s["url"] for s in svcs))

    def test_hub_root(self):
        self.assertEqual(sitecheck.services_from_urls([S])[0]["name"], "hub")

    def test_unreadable_sitemap_is_reported_not_fatal(self):
        def reader(sm):
            if "Tools" in sm:
                raise RuntimeError("404")
            return [WA + "apps/01-orbit-merge/"]
        svcs, errors = sitecheck.load_services(reader=reader)
        self.assertEqual(len(svcs), 1)
        self.assertEqual(len(errors), 1)

    def test_pick_rotates_and_wraps(self):
        svcs = sitecheck.services_from_urls(SITEMAP)
        self.assertEqual(sitecheck.pick(svcs)["name"], "Web-Arcade")
        self.assertEqual(sitecheck.pick(svcs, WA)["name"], "01-orbit-merge")
        self.assertEqual(sitecheck.pick(svcs, S + "Monomint.Tools/")["name"], "Web-Arcade")
        self.assertEqual(sitecheck.pick(svcs, "없어진 주소")["name"], "Web-Arcade")
        self.assertEqual(sitecheck.pick(svcs, "", "salary")["name"], "02-salary-2027")
        self.assertIsNone(sitecheck.pick(svcs, "", "없는서비스"))


class Check(Base):
    SVC = {"key": WA + "apps/01-orbit-merge/", "name": "01-orbit-merge",
           "url": WA + "apps/01-orbit-merge/", "guide": WA + "apps/01-orbit-merge/guide.html"}

    def run_check(self, pages=None, codes=None):
        f, c = site(pages, codes)
        return sitecheck.check_service(self.SVC, f, c)

    def test_all_good(self):
        rep = self.run_check()
        self.assertTrue(rep["ok"], rep["problems"])
        # 링크 4개(가이드·허브·밖·그림) × 화면·가이드 두 페이지 — mailto·# 은 건너뜀
        self.assertEqual(rep["links"], 8)
        first = sitecheck.summary(rep, "2/6").splitlines()[0]
        self.assertTrue(first.startswith("점검 정상"))
        self.assertFalse(tgfmt.is_failure(first))

    def test_broken_same_site_image(self):
        rep = self.run_check(codes={WA + "apps/01-orbit-merge/icon.svg": 404})
        self.assertFalse(rep["ok"])
        self.assertIn("깨진 주소", rep["problems"][0])
        self.assertTrue(tgfmt.is_failure(sitecheck.summary(rep)))

    def test_external_block_is_unchecked_not_broken(self):
        rep = self.run_check(codes={"https://example.com/x": 403})
        self.assertTrue(rep["ok"], rep["problems"])
        self.assertTrue(rep["unchecked"])

    def test_external_404_is_broken(self):
        rep = self.run_check(codes={"https://example.com/x": 404})
        self.assertFalse(rep["ok"])

    def test_missing_title_and_description(self):
        bare = '<html><head><title> </title></head><body>내용</body></html>'
        rep = self.run_check(pages={self.SVC["url"]: bare})
        self.assertIn("화면 검색 제목 없음", rep["problems"])
        self.assertIn("화면 검색 설명 없음", rep["problems"])

    def test_page_and_guide_not_opening(self):
        rep = self.run_check(codes={self.SVC["url"]: 500, self.SVC["guide"]: 404})
        self.assertEqual(rep["problems"], ["화면 안 열림(500)", "가이드 안 열림(404)"])
        first = sitecheck.summary(rep).splitlines()[0]
        self.assertTrue(first.startswith("[실패] 점검 고장 · 01-orbit-merge"))
        self.assertIn("외 1건", first)

    def test_connection_failure_keeps_error_text(self):
        # 1219-46: 바깥 주소 연결 실패는 오류 문구까지 실패 기록에 남는다.
        f, _ = site()

        def checker(url, timeout=None):
            if url == "https://example.com/x":
                return {"url": url, "status": 0, "ok": False,
                        "error": "<urlopen error [Errno 8] nodename\n nor servname provided>"}
            return {"url": url, "status": 200, "ok": True, "error": ""}
        rep = sitecheck.check_service(self.SVC, f, checker)
        self.assertFalse(rep["ok"])
        want = "화면 깨진 주소 https://example.com/x (연결 실패: <urlopen error [Errno 8] nodename nor servname provided>)"
        self.assertEqual(rep["problems"][0], want)
        text = sitecheck.summary(rep)
        self.assertIn("연결 실패: <urlopen error [Errno 8]", text.splitlines()[0])
        self.assertIn("- " + want, text)

    def test_page_connection_failure_keeps_error_text(self):
        def fetcher(url, timeout=15):
            if url == self.SVC["url"]:
                return 0, "", "timed out"
            return 200, GOOD, ""
        _, c = site()
        rep = sitecheck.check_service(self.SVC, fetcher, c)
        self.assertEqual(rep["problems"], ["화면 안 열림(연결 실패: timed out)"])

    def test_connection_failure_without_text(self):
        self.assertEqual(sitecheck._why(0, ""), "연결 실패")
        self.assertEqual(sitecheck._why(404, "HTTP 404"), "404")
        self.assertEqual(len(sitecheck._why(0, "x" * 500)), len("연결 실패: ") + 100)

    def test_script_strings_are_not_links(self):
        html = ('<a href="ok.html">x</a><!-- <a href="old.html"> -->'
                '<script>el.innerHTML = \'<a href="\' + tool.href + \'">\';</script>')
        self.assertEqual(sitecheck.page_refs(html, WA), [WA + "ok.html"])

    def test_link_limit(self):
        many = "<title>t</title><meta name=description content=d>" + "".join(
            '<a href="p%d.html">x</a>' % i for i in range(10))
        f, c = site({self.SVC["url"]: many})
        rep = sitecheck.check_page(self.SVC["url"], "화면", f, c, limit=3)
        self.assertEqual(rep["links"], 3)
        self.assertTrue(rep["unchecked"])


class Command(Base):
    def test_rotates_and_remembers(self):
        f, c = site()
        loader = lambda: (sitecheck.services_from_urls(SITEMAP), [])
        out1 = sitecheck.command("", loader, f, c)
        out2 = sitecheck.command("", loader, f, c)
        self.assertIn("Web-Arcade (1/6)", out1)
        self.assertIn("01-orbit-merge (2/6)", out2)
        self.assertEqual(self.state()["last_key"], WA + "apps/01-orbit-merge/")

    def test_named_check_does_not_move_cursor(self):
        f, c = site()
        loader = lambda: (sitecheck.services_from_urls(SITEMAP), [])
        out = sitecheck.command("salary", loader, f, c)
        self.assertIn("02-salary-2027", out)
        self.assertNotIn("last_key", self.state())

    def test_empty_list_is_failure(self):
        out = sitecheck.command("", lambda: ([], ["사이트맵 못 읽음"]))
        self.assertTrue(tgfmt.is_failure(out))


class Tick(Base):
    def test_outside_hours_does_nothing(self):
        items = []
        self.assertIsNone(sitecheck.tick(items, datetime(2026, 12, 17, 8, 59)))
        self.assertIsNone(sitecheck.tick(items, datetime(2026, 12, 17, 23, 0)))
        self.assertEqual(items, [])

    def test_once_per_hour(self):
        items = []
        item = sitecheck.tick(items, datetime(2026, 12, 17, 9, 0, 5))
        self.assertEqual(item["cmd"], "/sitecheck")
        self.assertEqual(item["status"], "pending")
        self.assertTrue(item["quiet"])
        item["status"] = "done"
        self.assertIsNone(sitecheck.tick(items, datetime(2026, 12, 17, 9, 30)))
        self.assertIsNotNone(sitecheck.tick(items, datetime(2026, 12, 17, 10, 0)))
        self.assertEqual(len(items), 2)

    def test_queue_first(self):
        items = [{"id": "x", "cmd": "/qa", "status": "pending"}]
        self.assertIsNone(sitecheck.tick(items, datetime(2026, 12, 17, 9, 0)))
        self.assertEqual(len(items), 1)
        items[0]["status"] = "done"
        self.assertIsNotNone(sitecheck.tick(items, datetime(2026, 12, 17, 9, 1)))

    def test_daily_line_once_after_last_check(self):
        sent = []
        items = []
        for h in (9, 10, 21):
            it = sitecheck.tick(items, datetime(2026, 12, 17, h, 0), send=sent.append)
            if h == 21:
                # 21시 점검이 아직 대기 중이면 하루치 1줄을 미룬다
                self.assertIsNone(sitecheck.tick(items, datetime(2026, 12, 17, h, 1), send=sent.append))
                self.assertEqual(sent, [])
            it["status"] = "done"
            it["result"] = "점검 정상 · x"
        items[1]["status"] = "error"
        items[1]["result"] = "[실패] 점검 고장 · 03-five-sec (2/20) · 화면 안 열림(404)"
        sitecheck.tick(items, datetime(2026, 12, 17, 21, 2), send=sent.append)
        sitecheck.tick(items, datetime(2026, 12, 17, 21, 3), send=sent.append)
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0], "🍉 오늘 서비스 점검 3건 · 정상 2 · 고장 1 (03-five-sec)")

    def test_disabled(self):
        with mock.patch.object(sitecheck, "_env", lambda n, d="": "0" if n == "SITECHECK" else d):
            self.assertIsNone(sitecheck.tick([], datetime(2026, 12, 17, 9, 0)))


class FailureWords(unittest.TestCase):
    def test_failures_that_used_to_be_done(self):
        for text in ("PageSpeed 실패: 무료 한도 초과",
                     "QA FAIL (29.6s)\nFAIL CALC",
                     "QA: 결과를 읽지 못했다",
                     "IndexNow 실패: 403",
                     "변경 없음: 04-quick-decision (guide.html: find가 0번 나온다)",
                     "변경 없음: 07-sequence-memory (허용 밖 파일: apps/07-sequence-memory/guide.html)",
                     "apps/zz/ 를 찾지 못했다",
                     "형식: /improve <slug> <지시>",
                     "[?] `x` 를 저장소 이름으로 읽지 못했다.",
                     "❌ QA 관측 실패", "[실패] 롤백", "[주의] 새 작업 보류"):
            self.assertTrue(tgfmt.is_failure(text), text)

    def test_successes_stay_done(self):
        for text in ("IndexNow 접수 완료: URL 26개 (HTTP 200)",
                     "✅ 02-salary-2027 v1.1.2 QA PASS · index.html\n확인 후 머지: PR 올리기 실패",
                     "🍉 MonoMint 상태 (2026-12-13)\n서킷: 오류 없음",
                     "변경 없음: 02-salary-2027",
                     "중복 항목 — 같은 지시를 20261211-115822-18에서 처리했습니다",
                     "[ai_studio_1:gemini-3.5-flash-lite] 대표님, 실패한 테스트는 없습니다.",
                     "[완료] 개선 완료 · index.html", "점검 정상 · hub (1/20)", "", None):
            self.assertFalse(tgfmt.is_failure(text), text)


class QuietInbox(unittest.TestCase):
    def run_inbox(self, result):
        items = [{"id": "s1", "cmd": "/sitecheck", "status": "pending", "by": "sitecheck", "quiet": True}]
        told = []
        with mock.patch.object(tg_bot, "_pull"), \
                mock.patch.object(tg_bot, "_load_inbox", return_value=items), \
                mock.patch.object(tg_bot, "_save_inbox"), \
                mock.patch.object(tg_bot, "_commit_inbox", return_value=(True, "ok")), \
                mock.patch.object(tg_bot, "_acquire_lock", return_value=True), \
                mock.patch.object(tg_bot, "_release_lock"), \
                mock.patch.object(tg_bot, "dispatch", return_value=result), \
                mock.patch.object(tg_bot, "_tell", told.append):
            tg_bot._process_inbox()
        return items[0], told

    def test_ok_is_silent(self):
        item, told = self.run_inbox("점검 정상 · hub (1/20) · 링크·그림 12개\nhttps://x")
        self.assertEqual(item["status"], "done")
        self.assertEqual(told, [])

    def test_broken_sends_one_line(self):
        item, told = self.run_inbox("[실패] 점검 고장 · hub (1/20) · 화면 안 열림(404)\nhttps://x\n- 화면 안 열림(404)")
        self.assertEqual(item["status"], "error")
        self.assertEqual(told, ["🍉 [실패] 점검 고장 · hub (1/20) · 화면 안 열림(404)"])

    def test_dispatch_routes_sitecheck(self):
        with mock.patch.object(sitecheck, "command", return_value="점검 정상") as cmd:
            self.assertEqual(tg_bot.dispatch("/sitecheck salary"), "점검 정상")
        cmd.assert_called_once_with("salary")


# 아래는 sitecheck.py가 직접 갖게 된 확인·추출 함수의 시험(네트워크 없음).

GOOD_HTML = """<!doctype html>
<html lang="ko">
<head>
  <title>닷지 러시 — 세 차선 피하기 게임</title>
  <meta name="description" content="세 차선에서 장벽을 피하는 한 손 게임입니다. 구슬과 실드를 모아 점수를 올리고 최고 기록에 도전하세요.">
  <meta property="og:title" content="닷지 러시">
  <meta property="og:description" content="한 손 회피 게임">
  <meta property="og:image" content="/og.png">
  <link rel="canonical" href="https://example.com/game/">
  <script>var secret = "스크립트는 본문이 아니다";</script>
  <style>.a{color:red}</style>
</head>
<body>
  <h1>닷지 러시</h1>
  <p>세 차선을 탭으로 옮겨 장벽을 피합니다. 구슬을 먹으면 점수가 오르고, 실드는 장벽 하나를 부숩니다.</p>
  <p>오늘 점수를 복사해서 친구와 비교해 보세요. 할수있다는 마음으로 다시 도전하세요.</p>
  <img src="a.png" alt="게임 화면">
  <img src="b.png">
</body>
</html>"""


class FakeResp:
    def __init__(self, status=200, body=b""):
        self.status = status
        self._body = body

    def read(self):
        return self._body

    def getcode(self):
        return self.status

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class CheckUrlTest(unittest.TestCase):
    def test_ok(self):
        with mock.patch.object(sitecheck.urllib.request, "urlopen", return_value=FakeResp(200)):
            self.assertTrue(sitecheck.check_url("https://example.com")["ok"])

    def test_head_405_falls_back_to_get(self):
        methods = []

        def fake(req, timeout=None):
            methods.append(req.get_method())
            if req.get_method() == "HEAD":
                raise urllib.error.HTTPError(req.full_url, 405, "Method Not Allowed", {}, None)
            return FakeResp(200)

        with mock.patch.object(sitecheck.urllib.request, "urlopen", side_effect=fake):
            rep = sitecheck.check_url("https://example.com")
        self.assertTrue(rep["ok"])
        self.assertEqual(methods, ["HEAD", "GET"])

    def test_head_error_codes_fall_back_to_get(self):
        # 1220-136: HEAD만 404·403·5xx로 막는 정상 링크는 GET 200이면 정상
        for head_code in (404, 403, 500, 503):
            methods = []

            def fake(req, timeout=None):
                methods.append(req.get_method())
                if req.get_method() == "HEAD":
                    raise urllib.error.HTTPError(req.full_url, head_code, "HEAD blocked", {}, None)
                return FakeResp(200)

            with mock.patch.object(sitecheck.urllib.request, "urlopen", side_effect=fake):
                rep = sitecheck.check_url("https://example.com/%d" % head_code)
            self.assertTrue(rep["ok"], head_code)
            self.assertEqual((rep["status"], methods), (200, ["HEAD", "GET"]))

    def test_head_and_get_404_is_still_bad(self):
        def fake(req, timeout=None):
            raise urllib.error.HTTPError(req.full_url, 404, "Not Found", {}, None)

        with mock.patch.object(sitecheck.urllib.request, "urlopen", side_effect=fake):
            rep = sitecheck.check_url("https://example.com/gone")
        self.assertFalse(rep["ok"])
        self.assertEqual(rep["status"], 404)

    def test_404_and_500_are_bad(self):
        for code in (404, 500):
            with mock.patch.object(sitecheck.urllib.request, "urlopen",
                                   return_value=FakeResp(code)):
                rep = sitecheck.check_url("https://example.com/%d" % code)
            self.assertEqual(rep["status"], code)
            self.assertFalse(rep["ok"])

    def test_connection_error_is_bad_not_raised(self):
        with mock.patch.object(sitecheck.urllib.request, "urlopen",
                               side_effect=urllib.error.URLError("connection refused")):
            rep = sitecheck.check_url("https://example.com")
        self.assertFalse(rep["ok"])
        self.assertEqual(rep["status"], 0)
        self.assertIn("refused", rep["error"])

    def test_empty_url(self):
        self.assertFalse(sitecheck.check_url("")["ok"])


class SitemapTest(unittest.TestCase):
    def test_urlset(self):
        body = b'<?xml version="1.0"?><urlset><url><loc>https://a/1</loc></url><url><loc>https://a/2</loc></url></urlset>'
        with mock.patch.object(sitecheck.urllib.request, "urlopen", return_value=FakeResp(200, body)):
            self.assertEqual(sitecheck.sitemap_urls("https://a/sitemap.xml"), ["https://a/1", "https://a/2"])

    def test_sitemapindex_is_followed(self):
        index = b"<sitemapindex><sitemap><loc>https://a/s1.xml</loc></sitemap></sitemapindex>"
        child = b"<urlset><url><loc>https://a/page</loc></url></urlset>"

        def fake(req, timeout=None):
            return FakeResp(200, index if req.full_url.endswith("index.xml") else child)

        with mock.patch.object(sitecheck.urllib.request, "urlopen", side_effect=fake):
            self.assertEqual(sitecheck.sitemap_urls("https://a/index.xml"), ["https://a/page"])

    def test_unreadable_sitemap_raises(self):
        with mock.patch.object(sitecheck.urllib.request, "urlopen", side_effect=OSError("boom")):
            with self.assertRaises(sitecheck.SitemapError):
                sitecheck.sitemap_urls("https://a/sitemap.xml")


class HtmlTest(unittest.TestCase):
    def test_text_drops_script_style_and_tags(self):
        text = sitecheck.html_text(GOOD_HTML)
        self.assertIn("장벽을 피합니다", text)
        self.assertNotIn("스크립트는 본문이 아니다", text)
        self.assertNotIn("color:red", text)
        self.assertNotIn("<p>", text)

    def test_text_is_capped(self):
        self.assertLessEqual(len(sitecheck.html_text("<p>" + "가" * 9000 + "</p>")), sitecheck.MAX_TEXT_CHARS)

    def test_meta_is_collected(self):
        meta = sitecheck.html_meta(GOOD_HTML)
        self.assertEqual(meta["title"], "닷지 러시 — 세 차선 피하기 게임")
        self.assertIn("한 손 게임", meta["description"])
        self.assertEqual(meta["lang"], "ko")
        self.assertEqual(meta["h1"], ["닷지 러시"])
        self.assertEqual(meta["images"], 2)
        self.assertEqual(meta["img_missing_alt"], 1)
        self.assertTrue(meta["og"]["og:title"])
        self.assertTrue(meta["canonical"])

    def test_entities_are_decoded(self):
        meta = sitecheck.html_meta("<html><head><title>A &amp; B</title></head><body><h1>가 &lt;b&gt;</h1></body></html>")
        self.assertEqual(meta["title"], "A & B")
        self.assertEqual(meta["h1"], ["가 <b>"])


if __name__ == "__main__":
    unittest.main()
