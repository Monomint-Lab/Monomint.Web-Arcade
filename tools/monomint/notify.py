"""텔레그램 알림 — 개인방 하나 또는 여러 방(단톡방 포함)으로 보낸다.

`TELEGRAM_CHAT_ID`에 쉼표로 여러 ID를 넣을 수 있다. 단톡방 ID는 음수다.

    TELEGRAM_CHAT_ID=123456789,-1001234567890

    parse_chat_ids(raw)   "123, -456\n-789" → ['123','-456','-789'] (순서 유지·중복 제거)
    chat_ids()            .env·환경변수의 `TELEGRAM_CHAT_ID`를 위 규칙으로 편다
    send(text, markup)    설정된 모든 방으로 보낸다(하나라도 성공하면 True)
    send(text, chat="123") 지정한 방 하나로만

보내는 글은 `tgfmt`를 지난다 — 🍉 외 이모지는 지우고, 4096자를 넘으면 줄 경계에서
나눠 여러 통으로 보낸다(중간에서 글씨가 끊기지 않는다). 버튼은 마지막 통에 붙는다.

방이 하나도 없으면 지금까지처럼 `getUpdates`에서 찾아 `.env`에 고정한다(첫 실행 편의).
한 방이 실패해도(봇이 나간 방·차단) 나머지 방 전송은 계속하고, 전부 실패했을 때만
마지막 예외를 올린다 — 호출부(`tg_bot`)의 기존 예외 처리와 호환된다.
"""

from __future__ import annotations

import json
import os
import re
import urllib.request
from pathlib import Path

from tools.monomint import router, tgfmt

ENV_FILE = Path.home() / ".config" / "monomint" / ".env"
CID_RE = re.compile(r"-?\d+|@[A-Za-z0-9_]{3,}")


def parse_chat_ids(raw) -> list[str]:
    """`123,-456`·줄바꿈·공백 구분 → ['123','-456'].

    숫자 ID(개인방·단톡방)와 공개 채널/그룹의 `@이름`을 받는다. 그 밖의 조각은 버린다.
    """
    out: list[str] = []
    for part in re.split(r"[,\s;]+", str(raw or "")):
        cid = part.strip()
        if not cid or not CID_RE.fullmatch(cid):
            continue
        if cid not in out:
            out.append(cid)
    return out


def _raw_chat_ids() -> str:
    try:
        env = router.load_env()
    except Exception:
        env = {}
    return str(env.get("TELEGRAM_CHAT_ID") or os.environ.get("TELEGRAM_CHAT_ID", "") or "")


def chat_ids() -> list[str]:
    """지금 설정된 모든 방. 개인방을 앞에 둔다(설정 순서 그대로)."""
    return parse_chat_ids(_raw_chat_ids())


def _get_chat_id(token: str) -> str:
    """방이 하나도 설정돼 있지 않을 때만: getUpdates에서 찾아 `.env`에 남긴다."""
    ids = chat_ids()
    if ids:
        return ids[0]
    with urllib.request.urlopen(f"https://api.telegram.org/bot{token}/getUpdates", timeout=15) as r:
        data = json.loads(r.read().decode())
    for item in reversed(data.get("result", [])):
        msg = item.get("message") or item.get("my_chat_member") or {}
        if "chat" in msg:
            cid = str(msg["chat"]["id"])
            ENV_FILE.parent.mkdir(parents=True, exist_ok=True)
            with open(ENV_FILE, "a", encoding="utf-8") as f:
                f.write(f"\nTELEGRAM_CHAT_ID={cid}\n")
            return cid
    raise RuntimeError("봇 채팅방에서 '시작(Start)' 또는 아무 메시지나 먼저 한 번 보내주세요!")


def send(text: str, reply_markup: dict | None = None, chat: str | None = None) -> bool:
    """설정된 모든 방(또는 `chat` 하나)으로 보낸다. 하나라도 성공하면 True.

    긴 글은 줄 경계에서 나눠 순서대로 보내고, 버튼은 마지막 통에만 붙인다.
    """
    env = router.load_env()
    token = env.get("TELEGRAM_BOT_TOKEN") or os.environ.get("TELEGRAM_BOT_TOKEN", "")
    if not token:
        return False
    chunks = tgfmt.parts(text)
    if not chunks:
        return False
    targets = parse_chat_ids(chat) if chat else chat_ids()
    if not targets:
        targets = [_get_chat_id(token)]
    ok, last = False, None
    for cid in targets:
        for i, chunk in enumerate(chunks):
            payload = {"chat_id": cid, "text": chunk}
            if reply_markup and i == len(chunks) - 1:
                payload["reply_markup"] = reply_markup
            body = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendMessage", data=body,
                                         headers={"Content-Type": "application/json"}, method="POST")
            try:
                with urllib.request.urlopen(req, timeout=15) as r:
                    ok = bool(json.loads(r.read().decode()).get("ok", False)) or ok
            except Exception as e:
                last = e
                print(f"[알림 실패] {cid}: {e}", flush=True)
    if not ok and last is not None:
        raise last
    return ok


if __name__ == "__main__":
    print("전송 성공!" if send("🍉 MonoMint 알림 연결 완료! 이제 에이전트 보고를 이 톡으로 보내드릴게요.") else "토큰 없음")
