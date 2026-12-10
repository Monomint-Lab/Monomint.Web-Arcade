from __future__ import annotations

import json, os, urllib.request
from pathlib import Path
from tools.monomint import router

def _get_chat_id(token: str) -> str:
    env = router.load_env()
    cid = env.get("TELEGRAM_CHAT_ID") or os.environ.get("TELEGRAM_CHAT_ID", "")
    if cid: return cid
    with urllib.request.urlopen(f"https://api.telegram.org/bot{token}/getUpdates", timeout=15) as r:
        data = json.loads(r.read().decode())
    for item in reversed(data.get("result", [])):
        msg = item.get("message") or item.get("my_chat_member") or {}
        if "chat" in msg:
            cid = str(msg["chat"]["id"])
            with open(Path.home() / ".config" / "monomint" / ".env", "a", encoding="utf-8") as f:
                f.write(f"\nTELEGRAM_CHAT_ID={cid}\n")
            return cid
    raise RuntimeError("봇 채팅방에서 '시작(Start)' 또는 아무 메시지나 먼저 한 번 보내주세요!")

def send(text: str, reply_markup: dict | None = None) -> bool:
    env = router.load_env()
    token = env.get("TELEGRAM_BOT_TOKEN") or os.environ.get("TELEGRAM_BOT_TOKEN", "")
    if not token: return False
    cid = _get_chat_id(token)
    payload = {"chat_id": cid, "text": text}
    if reply_markup:
        payload["reply_markup"] = reply_markup
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendMessage", data=body, headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode()).get("ok", False)

if __name__ == "__main__":
    print("전송 성공!" if send("🚀 MonoMint 알림 연결 완료! 이제 에이전트 보고를 이 톡으로 보내드릴게요.") else "토큰 없음")
