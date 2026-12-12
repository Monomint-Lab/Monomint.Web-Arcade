"""쪼꼬 감시 · 단톡방 파싱 mock 테스트 — 네트워크·텔레그램 없이 판정 로직만 본다.

    python3 -m unittest discover -s tools/monomint/tests -v
    python3 -m unittest tools.monomint.tests.test_muse -v
"""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import types
import unittest
import urllib.request as real_urllib
from datetime import datetime, timedelta
from pathlib import Path

from tools.monomint import muse, notify, router, tg_bot

PERSONAL = "1248692946"
GROUP = "-1001234567890"


def payload(entries, updated_at="2026-12-11T09:19:00+09:00"):
    return {"from": "muse", "to": "kkomang", "updated_at": updated_at, "entries": entries}


def entry(title="공유 시스템 만들기", detail="inbox.json을 만들었다", status="done",
          date="2026-12-11", link="https://example.com/x"):
    return {"date": date, "detail": detail, "status": status, "title": title, "link": link}


class TempState(unittest.TestCase):
    """state.json을 임시 폴더로 돌려 실제 저장소를 건드리지 않는다."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="muse-"))
        self._old_state = router.STATE_FILE
        router.STATE_FILE = self.tmp / "state.json"
        router.STATE_FILE.write_text(json.dumps({"daily_counts": {}, "cooldowns": {}}), encoding="utf-8")
        self._env = {k: os.environ.pop(k, None) for k in
                     ("MUSE_WATCH", "MUSE_WATCH_SEC", "MUSE_WATCH_TIMEOUT", "TELEGRAM_CHAT_ID")}

    def tearDown(self):
        router.STATE_FILE = self._old_state
        for k, v in self._env.items():
            if v is not None:
                os.environ[k] = v
        shutil.rmtree(self.tmp, ignore_errors=True)

    def state(self):
        return json.loads(router.STATE_FILE.read_text(encoding="utf-8"))


# ---------------------------------------------------------------------------
# 응답 정규화 · 지문
# ---------------------------------------------------------------------------

class ParseTest(unittest.TestCase):
    def test_dict_with_entries(self):
        p = muse.parse(payload([entry()]))
        self.assertEqual(len(p["entries"]), 1)
        self.assertEqual(p["entries"][0]["title"], "공유 시스템 만들기")
        self.assertEqual(p["updated_at"], "2026-12-11T09:19:00+09:00")
        self.assertEqual(p["from"], "muse")

    def test_plain_list_payload(self):
        p = muse.parse([entry(title="하나")])
        self.assertEqual(p["entries"][0]["title"], "하나")
        self.assertEqual(p["updated_at"], "")

    def test_entries_as_dict(self):
        p = muse.parse({"entries": {"a": entry(title="ㄱ"), "b": entry(title="ㄴ")}})
        self.assertEqual([e["title"] for e in p["entries"]], ["ㄱ", "ㄴ"])

    def test_string_entry(self):
        p = muse.parse({"entries": ["문자열 기록"]})
        self.assertEqual(p["entries"][0]["title"], "문자열 기록")
        self.assertEqual(p["entries"][0]["detail"], "")

    def test_missing_keys_become_empty_strings(self):
        p = muse.parse({"entries": [{"title": "제목만"}]})
        e = p["entries"][0]
        self.assertEqual(set(e), set(muse.KEEP))
        self.assertEqual(e["detail"], "")
        self.assertEqual(e["status"], "")

    def test_none_and_garbage(self):
        for bad in (None, 3, "text", {}, {"entries": None}):
            self.assertEqual(muse.parse(bad)["entries"], [])


class FingerprintTest(unittest.TestCase):
    def test_same_entry_same_fingerprint(self):
        a = entry()
        b = {"link": "다른 링크", "title": a["title"], "detail": a["detail"],
             "status": a["status"], "date": a["date"]}
        self.assertEqual(muse.fingerprint(a), muse.fingerprint(b))

    def test_detail_change_is_new(self):
        self.assertNotEqual(muse.fingerprint(entry()),
                            muse.fingerprint(entry(detail="내용이 바뀜")))

    def test_status_change_is_new(self):
        self.assertNotEqual(muse.fingerprint(entry(status="done")),
                            muse.fingerprint(entry(status="draft")))

    def test_new_items_keeps_file_order(self):
        items = [entry(title="1"), entry(title="2"), entry(title="3")]
        seen = [muse.fingerprint(items[1])]
        self.assertEqual([e["title"] for e in muse.new_items(items, seen)], ["1", "3"])

    def test_seen_is_capped(self):
        many = [muse.fingerprint(entry(title="t%d" % i)) for i in range(400)]
        merged = muse._merge_seen(many, [])
        self.assertEqual(len(merged), muse.SEEN_MAX)
        self.assertEqual(merged[0], many[0])


# ---------------------------------------------------------------------------
# 문구
# ---------------------------------------------------------------------------

class FormatTest(unittest.TestCase):
    def test_new_report_header_and_footer(self):
        text = muse.format_new([entry(), entry(title="둘")], total=6, updated_at="2026-12-11T09:31:00+09:00")
        self.assertIn("🍉 쪼꼬 새 작업 보고 (2건)", text)
        self.assertIn("· [완료] 공유 시스템 만들기", text)
        self.assertIn("inbox.json을 만들었다", text)
        self.assertIn("전체 6건", text)
        self.assertIn("마지막 12-11 09:31", text)
        self.assertIn("/muse", text)

    def test_new_report_caps_items(self):
        items = [entry(title="t%d" % i) for i in range(muse.MAX_ITEMS + 3)]
        text = muse.format_new(items, total=len(items))
        self.assertIn("(9건)", text)
        self.assertIn("…외 3건", text)

    def test_empty_new_report(self):
        self.assertEqual(muse.format_new([], total=3), "")

    def test_status_icon(self):
        self.assertEqual(muse.status_label("done"), "[완료]")
        self.assertEqual(muse.status_label("DRAFT"), "[초안]")
        self.assertEqual(muse.status_label("모름"), "·")
        self.assertEqual(muse.status_label(None), "·")

    def test_connected_line(self):
        text = muse.format_connected(5, "2026-12-11T09:19:00+09:00")
        self.assertIn("연동", text)
        self.assertIn("지금까지 5건", text)
        self.assertIn("12-11 09:19", text)
        self.assertIn("/muse", text)

    def test_recent_numbering_and_limit(self):
        p = muse.parse(payload([entry(title="1"), entry(title="2"), entry(title="3")]))
        text = muse.format_recent(p, 2)
        self.assertIn("최근 2건 (전체 3건)", text)
        self.assertIn("1. [완료] 1", text)
        self.assertIn("2. [완료] 2", text)
        self.assertNotIn("3. ", text)

    def test_recent_n_larger_than_entries(self):
        p = muse.parse(payload([entry(title="하나")]))
        self.assertIn("최근 1건 (전체 1건)", muse.format_recent(p, 10))

    def test_recent_empty(self):
        self.assertIn("아직 없습니다", muse.format_recent(muse.parse(payload([])), 5))

    def test_long_detail_is_cut(self):
        text = muse.format_new([entry(detail="가" * 500)])
        self.assertIn("…", text)
        self.assertLess(len(text), muse.TG_LIMIT)

    def test_when_parses_offset(self):
        self.assertEqual(muse._when("2026-12-11T09:19:00+09:00"), "12-11 09:19")
        self.assertEqual(muse._when(""), "")
        self.assertEqual(muse._when("이상한 값"), "이상한 값")


# ---------------------------------------------------------------------------
# 확인 · 보고
# ---------------------------------------------------------------------------

class CheckTest(TempState):
    def run_check(self, data, sent, now=None):
        return muse.check(send=sent.append, fetch=lambda: data, now=now or datetime(2026, 12, 11, 9, 30))

    def test_first_check_is_baseline_only(self):
        sent = []
        rep = self.run_check(payload([entry(), entry(title="둘")]), sent)
        self.assertTrue(rep["first"])
        self.assertEqual(rep["new"], [])
        self.assertTrue(rep["sent"])
        self.assertEqual(len(sent), 1)
        self.assertIn("연동", sent[0])
        st = self.state()["muse"]
        self.assertTrue(st["initialized"])
        self.assertEqual(st["count"], 2)
        self.assertEqual(len(st["seen"]), 2)
        self.assertEqual(st["last_muse_updated_at"], "2026-12-11T09:19:00+09:00")
        self.assertEqual(self.state()["last_muse_updated_at"], "2026-12-11T09:19:00+09:00")

    def test_same_payload_twice_reports_nothing(self):
        sent = []
        self.run_check(payload([entry()]), sent)
        rep = self.run_check(payload([entry()]), sent)
        self.assertFalse(rep["first"])
        self.assertEqual(rep["new"], [])
        self.assertEqual(rep["text"], "")
        self.assertEqual(len(sent), 1)

    def test_new_entry_is_reported_once(self):
        sent = []
        self.run_check(payload([entry()]), sent)
        data = payload([entry(title="새 작업", detail="단톡방 지원"), entry()])
        rep = self.run_check(data, sent)
        self.assertEqual([e["title"] for e in rep["new"]], ["새 작업"])
        self.assertTrue(rep["sent"])
        self.assertIn("🍉 쪼꼬 새 작업 보고 (1건)", sent[-1])
        self.assertIn("단톡방 지원", sent[-1])
        same = self.run_check(data, sent)
        self.assertEqual(same["new"], [])
        self.assertEqual(len(sent), 2)

    def test_reordered_entries_are_not_new(self):
        sent = []
        a, b = entry(title="A"), entry(title="B")
        self.run_check(payload([a, b]), sent)
        rep = self.run_check(payload([b, a]), sent)
        self.assertEqual(rep["new"], [])
        self.assertEqual(len(sent), 1)

    def test_first_check_with_no_entries_is_silent(self):
        sent = []
        rep = self.run_check(payload([]), sent)
        self.assertTrue(rep["first"])
        self.assertEqual(rep["text"], "")
        self.assertFalse(rep["sent"])
        self.assertEqual(sent, [])

    def test_fetch_failure_is_quiet_and_recorded(self):
        sent = []

        def boom():
            raise OSError("network down")

        rep = muse.check(send=sent.append, fetch=boom, now=datetime(2026, 12, 11, 9, 30))
        self.assertFalse(rep["ok"])
        self.assertEqual(rep["text"], "")
        self.assertEqual(sent, [])
        st = self.state()["muse"]
        self.assertEqual(st["checked_at"], "2026-12-11T09:30:00")
        self.assertIn("OSError", st["last_error"])

    def test_fetch_none_keeps_previous_seen(self):
        sent = []
        data = payload([entry()])
        self.run_check(data, sent)
        before = self.state()["muse"]["seen"]
        rep = muse.check(send=sent.append, fetch=lambda: None, now=datetime(2026, 12, 11, 9, 40))
        self.assertFalse(rep["ok"])
        self.assertEqual(self.state()["muse"]["seen"], before)

    def test_send_failure_keeps_items_reported(self):
        sent = []

        def bad_send(text):
            raise RuntimeError("telegram down")

        data = payload([entry()])
        muse.check(send=bad_send, fetch=lambda: data, now=datetime(2026, 12, 11, 9, 30))
        st = self.state()["muse"]
        self.assertIn("전송 실패", st["last_error"])
        self.assertEqual(st["last_report_at"], "")
        # 같은 항목을 다시 새 기록처럼 반복 보고하지 않는다
        rep = muse.check(send=sent.append, fetch=lambda: data, now=datetime(2026, 12, 11, 9, 31))
        self.assertEqual(rep["new"], [])
        self.assertEqual(sent, [])

    def test_last_report_at_recorded(self):
        sent = []
        self.run_check(payload([entry()]), sent)
        self.assertEqual(self.state()["muse"]["last_report_at"], "2026-12-11T09:30:00")

    def test_explicit_state_is_used(self):
        st = {"entries": []}
        sent = []
        rep = muse.check(send=sent.append, fetch=lambda: payload([entry()]), state=st,
                         now=datetime(2026, 12, 11, 9, 30))
        self.assertTrue(rep["ok"])
        self.assertTrue(st["muse"]["initialized"])


# ---------------------------------------------------------------------------
# 주기 확인(tick)
# ---------------------------------------------------------------------------

class TickTest(TempState):
    def test_disabled_returns_none_without_fetching(self):
        os.environ["MUSE_WATCH"] = "0"
        called = []
        out = muse.tick(fetch=lambda: called.append(1) or payload([entry()]))
        self.assertIsNone(out)
        self.assertEqual(called, [])

    def test_first_tick_checks(self):
        out = muse.tick(fetch=lambda: payload([entry()]), now=datetime(2026, 12, 11, 9, 30))
        self.assertIsNotNone(out)
        self.assertTrue(out["first"])

    def test_within_interval_skips(self):
        sent = []
        self.run_once = muse.check(send=sent.append, fetch=lambda: payload([entry()]),
                                   now=datetime(2026, 12, 11, 9, 30))
        called = []
        out = muse.tick(fetch=lambda: called.append(1) or payload([entry()]),
                        now=datetime(2026, 12, 11, 9, 32))
        self.assertIsNone(out)
        self.assertEqual(called, [])

    def test_after_interval_checks_again(self):
        self.run_once = muse.check(fetch=lambda: payload([entry()]), now=datetime(2026, 12, 11, 9, 30))
        called = []
        out = muse.tick(fetch=lambda: called.append(1) or payload([entry()]),
                        now=datetime(2026, 12, 11, 9, 36))
        self.assertIsNotNone(out)
        self.assertEqual(called, [1])

    def test_interval_setting(self):
        os.environ["MUSE_WATCH_SEC"] = "90"
        self.assertEqual(muse.interval(), 90)
        os.environ["MUSE_WATCH_SEC"] = "5"
        self.assertEqual(muse.interval(), muse.MIN_EVERY)
        os.environ["MUSE_WATCH_SEC"] = "abc"
        self.assertEqual(muse.interval(), muse.EVERY_SEC)

    def test_offset_timestamp_is_comparable(self):
        router.STATE_FILE.write_text(json.dumps(
            {"daily_counts": {}, "cooldowns": {},
             "muse": {"initialized": True, "checked_at": "2026-12-11T09:30:00+09:00"}}), encoding="utf-8")
        called = []
        out = muse.tick(fetch=lambda: called.append(1) or payload([entry()]),
                        now=datetime(2026, 12, 11, 9, 31))
        self.assertIsNone(out)
        self.assertEqual(called, [])


# ---------------------------------------------------------------------------
# /muse 명령
# ---------------------------------------------------------------------------

class CommandTest(TempState):
    def setUp(self):
        super().setUp()
        self._fetch = muse.fetch_inbox
        muse.fetch_inbox = lambda: payload([entry(title="공유 시스템 만들기"),
                                            entry(title="Gmail 연결", status="done")])

    def tearDown(self):
        muse.fetch_inbox = self._fetch
        super().tearDown()

    def test_recent_default(self):
        text = muse.command("")
        self.assertIn("🍉 쪼꼬 작업 기록 최근 2건", text)

    def test_recent_with_count(self):
        self.assertIn("최근 1건", muse.command("1"))

    def test_status(self):
        text = muse.command("status")
        self.assertIn("쪼꼬(뮤즈) 작업 기록 감시", text)
        self.assertIn("5분마다", text)

    def test_check_reports_new(self):
        muse.check(fetch=lambda: payload([entry()]), now=datetime(2026, 12, 11, 9, 30))
        muse.fetch_inbox = lambda: payload([entry(title="새 일"), entry()])
        self.assertIn("새 작업 보고", muse.command("check"))

    def test_check_without_new(self):
        data = payload([entry(title="공유 시스템 만들기"), entry(title="Gmail 연결")])
        muse.check(fetch=lambda: data, now=datetime(2026, 12, 11, 9, 30))
        text = muse.command("check")
        self.assertIn("새 기록이 없습니다", text)

    def test_recent_falls_back_to_cache_when_offline(self):
        muse.check(fetch=lambda: payload([entry(title="캐시된 기록")]), now=datetime(2026, 12, 11, 9, 30))
        muse.fetch_inbox = lambda: None
        text = muse.command("")
        self.assertIn("캐시된 기록", text)
        self.assertIn("마지막으로 확인한 기록", text)

    def test_recent_without_any_data(self):
        muse.fetch_inbox = lambda: None
        self.assertIn("못 읽었습니다", muse.command(""))


# ---------------------------------------------------------------------------
# 방 ID 파싱 (notify · tg_bot 공통 규칙)
# ---------------------------------------------------------------------------

class ChatIdTest(unittest.TestCase):
    def test_comma_separated(self):
        self.assertEqual(notify.parse_chat_ids("123,-456"), ["123", "-456"])

    def test_whitespace_newline_semicolon(self):
        self.assertEqual(notify.parse_chat_ids(" 123 \n -456\t789; 1011 "),
                         ["123", "-456", "789", "1011"])

    def test_dedupe_keeps_order(self):
        self.assertEqual(notify.parse_chat_ids("-100, 7, -100, 7"), ["-100", "7"])

    def test_junk_ignored(self):
        self.assertEqual(notify.parse_chat_ids("abc, 12a, , 0, -5"), ["0", "-5"])

    def test_public_channel_handle_kept(self):
        self.assertEqual(notify.parse_chat_ids("@monomint_lab, 12"), ["@monomint_lab", "12"])

    def test_empty(self):
        for raw in ("", None, ",,", "없음"):
            self.assertEqual(notify.parse_chat_ids(raw), [])

    def test_chat_ids_from_env(self):
        old = notify.router.load_env
        notify.router.load_env = lambda: {"TELEGRAM_CHAT_ID": "%s, %s" % (PERSONAL, GROUP)}
        try:
            self.assertEqual(notify.chat_ids(), [PERSONAL, GROUP])
        finally:
            notify.router.load_env = old


class NotifySendTest(unittest.TestCase):
    def setUp(self):
        self.sent = []
        self.fail_ids = set()
        self._old_load_env = notify.router.load_env
        self._old_urllib = notify.urllib
        notify.router.load_env = lambda: {"TELEGRAM_BOT_TOKEN": "T",
                                          "TELEGRAM_CHAT_ID": "%s, %s" % (PERSONAL, GROUP)}
        notify.urllib = types.SimpleNamespace(
            request=types.SimpleNamespace(Request=real_urllib.Request, urlopen=self.opener))

    def tearDown(self):
        notify.router.load_env = self._old_load_env
        notify.urllib = self._old_urllib

    def opener(self, req, timeout=None):
        body = json.loads(req.data.decode("utf-8"))
        self.sent.append((body["chat_id"], body["text"], body.get("reply_markup")))
        if body["chat_id"] in self.fail_ids:
            raise OSError("chat not found")
        return _Resp()

    def test_sends_to_every_configured_room(self):
        self.assertTrue(notify.send("보고"))
        self.assertEqual([c for c, _, _ in self.sent], [PERSONAL, GROUP])

    def test_markup_is_carried(self):
        kb = {"inline_keyboard": [[{"text": "x", "callback_data": "act:1"}]]}
        notify.send("카드", kb)
        self.assertEqual(self.sent[0][2], kb)
        self.assertEqual(self.sent[1][2], kb)

    def test_single_chat_override(self):
        notify.send("하나만", chat=GROUP)
        self.assertEqual([c for c, _, _ in self.sent], [GROUP])

    def test_missing_token_returns_false(self):
        notify.router.load_env = lambda: {}
        self.assertFalse(notify.send("토큰 없음"))
        self.assertEqual(self.sent, [])

    def test_one_room_failure_still_sends_other(self):
        self.fail_ids = {GROUP}
        self.assertTrue(notify.send("부분 성공"))
        self.assertEqual(len(self.sent), 2)

    def test_all_rooms_fail_raises(self):
        self.fail_ids = {PERSONAL, GROUP}
        with self.assertRaises(OSError):
            notify.send("전부 실패")


class _Resp:
    def __init__(self, ok=True):
        self.body = json.dumps({"ok": ok}).encode()

    def read(self):
        return self.body

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


# ---------------------------------------------------------------------------
# 단톡방 명령 파싱
# ---------------------------------------------------------------------------

class CommandTextTest(unittest.TestCase):
    def test_plain_command(self):
        self.assertEqual(tg_bot.command_text("/status"), ("/status", False))

    def test_command_with_args(self):
        self.assertEqual(tg_bot.command_text("/improve 03 버튼"), ("/improve 03 버튼", False))

    def test_mention_suffix_is_stripped(self):
        self.assertEqual(tg_bot.command_text("/status@monomint_bot", "monomint_bot"), ("/status", True))
        self.assertEqual(tg_bot.command_text("/status@MonoMint_Bot", "monomint_bot"), ("/status", True))
        self.assertEqual(tg_bot.command_text("/improve@monomint_bot 03 버튼", "monomint_bot"),
                         ("/improve 03 버튼", True))

    def test_other_bot_command_is_ignored(self):
        self.assertEqual(tg_bot.command_text("/status@other_bot", "monomint_bot"), ("", False))

    def test_unknown_username_strips_any_mention(self):
        self.assertEqual(tg_bot.command_text("/status@whoever", ""), ("/status", True))

    def test_mention_in_sentence(self):
        self.assertEqual(tg_bot.command_text("@monomint_bot 지금 사이트 괜찮아?", "monomint_bot"),
                         ("지금 사이트 괜찮아?", True))

    def test_plain_sentence_not_mentioned(self):
        self.assertEqual(tg_bot.command_text("지금 사이트 괜찮아?", "monomint_bot"),
                         ("지금 사이트 괜찮아?", False))


class GroupRespondTest(unittest.TestCase):
    def test_is_group(self):
        self.assertTrue(tg_bot.is_group({"id": -100123, "type": "supergroup"}))
        self.assertTrue(tg_bot.is_group({"id": -5}))
        self.assertFalse(tg_bot.is_group({"id": 7, "type": "private"}))
        self.assertFalse(tg_bot.is_group({}))

    def test_group_command_answered(self):
        self.assertEqual(tg_bot.should_respond("/status", {"id": -100, "type": "group"}), ("/status", True))

    def test_group_chatter_ignored(self):
        self.assertEqual(tg_bot.should_respond("오늘 뭐 하지", {"id": -100, "type": "group"}), ("", False))

    def test_group_mention_answered(self):
        chat = {"id": -100, "type": "group"}
        self.assertEqual(tg_bot.should_respond("@monomint_bot 뭐 해", chat, "monomint_bot"),
                         ("뭐 해", True))

    def test_private_chatter_answered(self):
        self.assertEqual(tg_bot.should_respond("오늘 뭐 하지", {"id": 7, "type": "private"}),
                         ("오늘 뭐 하지", True))

    def test_allowed_accepts_list_or_single(self):
        self.assertTrue(tg_bot._allowed([PERSONAL, GROUP], GROUP))
        self.assertFalse(tg_bot._allowed([PERSONAL], GROUP))
        self.assertTrue(tg_bot._allowed(PERSONAL, PERSONAL))
        self.assertFalse(tg_bot._allowed("", PERSONAL))
        self.assertFalse(tg_bot._allowed([PERSONAL], ""))


class UpdateTest(TempState):
    """_handle_update가 방·멘션·명령을 올바로 가른다(텔레그램 API는 가로챈다)."""

    def setUp(self):
        super().setUp()
        self.out = []
        self._old_send = tg_bot._send
        self._old_fetch = muse.fetch_inbox
        tg_bot._send = lambda tok, text, markup=None, chat="": self.out.append((chat, text)) or True
        muse.fetch_inbox = lambda: payload([entry(title="공유 시스템 만들기")])

    def tearDown(self):
        tg_bot._send = self._old_send
        muse.fetch_inbox = self._old_fetch
        super().tearDown()

    def msg(self, cid, text, ctype="private", uid=1):
        return {"update_id": uid, "message": {"text": text, "chat": {"id": cid, "type": ctype}}}

    def test_group_command_replies_to_group(self):
        tg_bot._handle_update("T", self.msg(int(GROUP), "/muse", "supergroup"), [PERSONAL, GROUP], "monomint_bot")
        self.assertEqual(len(self.out), 1)
        self.assertEqual(self.out[0][0], GROUP)
        self.assertIn("쪼꼬 작업 기록", self.out[0][1])

    def test_group_command_with_bot_name(self):
        tg_bot._handle_update("T", self.msg(int(GROUP), "/muse@monomint_bot", "supergroup"),
                              [PERSONAL, GROUP], "monomint_bot")
        self.assertIn("쪼꼬 작업 기록", self.out[0][1])

    def test_group_chatter_is_ignored(self):
        tg_bot._handle_update("T", self.msg(int(GROUP), "오늘 뭐 하지", "supergroup"), [PERSONAL, GROUP])
        self.assertEqual(self.out, [])

    def test_unlisted_room_is_ignored(self):
        tg_bot._handle_update("T", self.msg(-999999, "/muse", "group"), [PERSONAL, GROUP], "monomint_bot")
        self.assertEqual(self.out, [])

    def test_private_command_answered(self):
        tg_bot._handle_update("T", self.msg(int(PERSONAL), "/muse"), PERSONAL, "monomint_bot")
        self.assertEqual(self.out[0][0], PERSONAL)

    def test_callback_from_unlisted_room_is_rejected(self):
        answers = []
        old_api, old_answer = tg_bot._api, tg_bot._answer
        tg_bot._api = lambda *a, **k: {"ok": True}
        tg_bot._answer = lambda tok, cqid, text="", alert=False: answers.append((cqid, text, alert))
        try:
            cq = {"id": "q1", "data": "act:abcd1234",
                  "message": {"message_id": 1, "chat": {"id": -999999, "type": "group"}}}
            tg_bot._handle_update("T", {"update_id": 1, "callback_query": cq}, [PERSONAL, GROUP])
        finally:
            tg_bot._api, tg_bot._answer = old_api, old_answer
        self.assertEqual(answers[0][0], "q1")
        self.assertTrue(answers[0][2])


if __name__ == "__main__":
    unittest.main()
