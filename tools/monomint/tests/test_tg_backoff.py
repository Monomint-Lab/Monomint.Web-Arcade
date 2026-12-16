"""텔레그램 폴링 백오프 mock 테스트 — 네트워크·텔레그램 없이 판정 로직만 본다.

429/타임아웃에서 sendMessage 경고를 쏘지 않고, 충분히 쉬면서도 인박스 주기를
굶기지 않는지 확인한다.

    python3 -m unittest discover -s tools/monomint/tests -v
    python3 -m unittest tools.monomint.tests.test_tg_backoff -v
"""

from __future__ import annotations

import io
import socket
import time
import unittest
import urllib.error
from email.message import Message
from unittest import mock

from tools.monomint import autoloop, tg_bot

PERSONAL = "1248692946"


def http_error(code=429, body=b"", headers=None):
    """urllib.error.HTTPError 하나(본문·헤더 포함)."""
    msg = Message()
    for k, v in (headers or {}).items():
        msg[k] = v
    return urllib.error.HTTPError("https://api.telegram.org/botT/getUpdates", code,
                                  f"HTTP Error {code}: Too Many Requests", msg, io.BytesIO(body))


def too_many(seconds=17):
    return http_error(429, ('{"ok":false,"error_code":429,"description":"Too Many Requests",'
                            f'"parameters":{{"retry_after":{seconds}}}}}').encode())


class Backoff(unittest.TestCase):
    def setUp(self):
        self._until = tg_bot._RATE_LIMIT_UNTIL
        self._warned = dict(tg_bot._warned)
        tg_bot._RATE_LIMIT_UNTIL = 0.0
        tg_bot._warned.clear()

    def tearDown(self):
        tg_bot._RATE_LIMIT_UNTIL = self._until
        tg_bot._warned.clear()
        tg_bot._warned.update(self._warned)


# ---------------------------------------------------------------------------
# retry_after 읽기
# ---------------------------------------------------------------------------

class RetryAfter(Backoff):
    def test_body_parameters(self):
        self.assertEqual(tg_bot._retry_after(too_many(17)), 17.0)

    def test_header_when_body_missing(self):
        self.assertEqual(tg_bot._retry_after(http_error(429, b"", {"Retry-After": "9"})), 9.0)

    def test_header_when_body_unreadable(self):
        err = http_error(429, b"<html>bad gateway</html>", {"Retry-After": "4"})
        self.assertEqual(tg_bot._retry_after(err), 4.0)

    def test_nothing_known(self):
        self.assertIsNone(tg_bot._retry_after(http_error(429, b"", {})))

    def test_body_wins_over_header(self):
        err = http_error(429, b'{"parameters":{"retry_after":12}}', {"Retry-After": "99"})
        self.assertEqual(tg_bot._retry_after(err), 12.0)


# ---------------------------------------------------------------------------
# 예외 분류
# ---------------------------------------------------------------------------

class Classify(Backoff):
    def test_429_uses_retry_after_plus_pad(self):
        # 최소 30초가 바닥이라 그 위 구간에서 여유(+2)를 확인한다
        self.assertEqual(tg_bot._telegram_error(too_many(17)), ("rate_limit", 30.0))
        self.assertEqual(tg_bot._telegram_error(too_many(40)), ("rate_limit", 42.0))

    def test_429_minimum_30s(self):
        self.assertEqual(tg_bot._telegram_error(too_many(1)), ("rate_limit", 30.0))

    def test_429_without_hint_is_30s(self):
        self.assertEqual(tg_bot._telegram_error(http_error(429, b"", {})), ("rate_limit", 30.0))

    def test_429_maximum_300s(self):
        self.assertEqual(tg_bot._telegram_error(too_many(1000)), ("rate_limit", 300.0))

    def test_gateway_codes_are_transient(self):
        for code in (502, 503, 504):
            kind, wait = tg_bot._telegram_error(http_error(code))
            self.assertEqual(kind, "transient", code)
            self.assertTrue(10 <= wait <= 15, wait)

    def test_timeouts_are_transient(self):
        for err in (TimeoutError("timed out"), socket.timeout("timed out"),
                    urllib.error.URLError(socket.timeout("timed out")),
                    ConnectionResetError(104, "reset"), socket.gaierror(-3, "dns")):
            kind, wait = tg_bot._telegram_error(err)
            self.assertEqual(kind, "transient", repr(err))
            self.assertTrue(10 <= wait <= 15, wait)

    def test_other_errors_keep_warning(self):
        self.assertEqual(tg_bot._telegram_error(http_error(401))[0], "other")
        self.assertEqual(tg_bot._telegram_error(RuntimeError("boom"))[0], "other")


# ---------------------------------------------------------------------------
# 조각내어 쉬기
# ---------------------------------------------------------------------------

class Rest(Backoff):
    def setUp(self):
        super().setUp()
        self._slice = tg_bot.SLEEP_SLICE
        tg_bot.SLEEP_SLICE = 0.01

    def tearDown(self):
        tg_bot.SLEEP_SLICE = self._slice
        super().tearDown()

    def test_waits_and_ticks(self):
        ticks = []
        t0 = time.time()
        tg_bot._rest(0.1, lambda: ticks.append(time.time()))
        self.assertGreaterEqual(time.time() - t0, 0.1)
        self.assertGreaterEqual(len(ticks), 3)      # 0.1초를 0.01초씩 나눠 쉰다

    def test_stop_is_checked_each_slice(self):
        ticks = []
        t0 = time.time()
        with mock.patch.object(tg_bot.cli, "is_stopped", return_value=True):
            tg_bot._rest(30, lambda: ticks.append(1))
        self.assertLess(time.time() - t0, 1.0)
        self.assertEqual(ticks, [])

    def test_tick_failure_does_not_escape(self):
        def boom():
            raise RuntimeError("tick")
        tg_bot._rest(0.03, boom)                    # 예외가 새어 나오면 테스트 실패

    def test_zero_or_negative_returns_at_once(self):
        t0 = time.time()
        tg_bot._rest(0)
        tg_bot._rest(-5)
        self.assertLess(time.time() - t0, 0.5)


# ---------------------------------------------------------------------------
# 경고는 429 동안 침묵
# ---------------------------------------------------------------------------

class Warn(Backoff):
    def test_warn_sends_usually(self):
        sent = []
        with mock.patch.object(tg_bot, "_tell", side_effect=lambda t, m=None: sent.append(t)):
            tg_bot._warn("telegram", "⚠️ 끊김")
        self.assertEqual(len(sent), 1)

    def test_warn_silent_during_rate_limit(self):
        sent = []
        tg_bot._RATE_LIMIT_UNTIL = time.time() + 60
        with mock.patch.object(tg_bot, "_tell", side_effect=lambda t, m=None: sent.append(t)):
            tg_bot._warn("telegram", "⚠️ 끊김")
            tg_bot._warn("inbox", "⚠️ 인박스")
        self.assertEqual(sent, [])
        self.assertEqual(tg_bot._warned, {})        # 보류했으니 억제 시각도 남기지 않는다

    def test_warn_after_cooldown_sends_again(self):
        sent = []
        tg_bot._RATE_LIMIT_UNTIL = time.time() + 60
        with mock.patch.object(tg_bot, "_tell", side_effect=lambda t, m=None: sent.append(t)):
            tg_bot._warn("telegram", "⚠️ 끊김")
            tg_bot._RATE_LIMIT_UNTIL = 0.0
            tg_bot._warn("telegram", "⚠️ 끊김")
        self.assertEqual(len(sent), 1)


# ---------------------------------------------------------------------------
# run() 전체 — 429에서 조용히 쉬고 인박스는 계속 돈다
# ---------------------------------------------------------------------------

class RunLoop(Backoff):
    def _run(self, error, stops=(False, True), rest_ticks=1):
        """_api가 `error`를 한 번 던지고, 그 뒤 while 조건에서 멈추는 상황."""
        sent, rests, work = [], [], {"inbox": 0}
        state = {"i": 0}

        def stopped():
            i = state["i"]
            state["i"] = min(i + 1, len(stops) - 1)
            return stops[i]

        def fake_rest(sec, tick=None):
            rests.append(float(sec))
            for _ in range(rest_ticks):
                if tick:
                    tick()

        def fake_inbox():
            work["inbox"] += 1

        env = {"TELEGRAM_BOT_TOKEN": "123:T", "TELEGRAM_CHAT_ID": PERSONAL}
        with mock.patch.object(tg_bot.router, "load_env", return_value=env), \
                mock.patch.object(tg_bot, "_me", return_value="monomint_bot"), \
                mock.patch.object(tg_bot, "_tell", side_effect=lambda t, m=None: sent.append(t)), \
                mock.patch.object(tg_bot, "_api", side_effect=error), \
                mock.patch.object(tg_bot, "_rest", side_effect=fake_rest), \
                mock.patch.object(tg_bot, "_process_inbox", side_effect=fake_inbox), \
                mock.patch.object(tg_bot, "_sitecheck_tick"), \
                mock.patch.object(tg_bot, "_warn") as warn, \
                mock.patch.object(tg_bot.muse, "tick"), \
                mock.patch.object(autoloop, "tick"), \
                mock.patch.object(autoloop, "revive_legacy_errors", return_value=[]), \
                mock.patch.object(tg_bot.cli, "is_stopped", side_effect=stopped):
            tg_bot.run()
        return sent, rests, work, warn

    def test_429_rests_quietly_and_keeps_inbox(self):
        sent, rests, work, warn = self._run(too_many(40))
        self.assertEqual(rests, [42.0])             # retry_after 40 + 2
        self.assertEqual(len(sent), 1)              # online 인사 한 통만
        self.assertIn("online", sent[0])
        self.assertFalse(warn.called)               # 429에는 경고를 쏘지 않는다
        self.assertEqual(work["inbox"], 1)          # 쉬는 동안 인박스가 돌았다
        self.assertGreater(tg_bot._RATE_LIMIT_UNTIL, time.time())

    def test_429_without_hint_rests_30s(self):
        _, rests, _, warn = self._run(http_error(429, b"", {}))
        self.assertEqual(rests, [30.0])
        self.assertFalse(warn.called)

    def test_timeout_rests_12s_without_warning(self):
        _, rests, _, warn = self._run(urllib.error.URLError(socket.timeout("timed out")))
        self.assertEqual(rests, [12.0])
        self.assertFalse(warn.called)
        self.assertLess(tg_bot._RATE_LIMIT_UNTIL, time.time())   # 담장은 429에만 세운다

    def test_gateway_error_rests_without_warning(self):
        _, rests, _, warn = self._run(http_error(502))
        self.assertEqual(rests, [12.0])
        self.assertFalse(warn.called)

    def test_other_error_still_warns(self):
        _, rests, _, warn = self._run(http_error(401))
        self.assertEqual(rests, [5.0])
        self.assertEqual(warn.call_count, 1)
        self.assertEqual(warn.call_args[0][0], "telegram")


if __name__ == "__main__":
    unittest.main()
