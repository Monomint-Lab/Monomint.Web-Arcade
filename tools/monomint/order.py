"""텔레그램 `/지시` → 노션 「뮤즈 작업 기록」에 `[지시→쪼꼬]` 1줄.

대표님 개인 대화에서만 부른다(tg_bot._handle_update). 단톡방·인박스·버튼에서는 실행하지 않는다.
작업 기록은 공개 현황판에 그대로 나오므로, 키·개인정보 검사를 할 수 없으면 올리지 않는다.
맨 위 줄(전원 중단/재개)은 건드리지 않고 바로 아래에 넣는다.
"""

from __future__ import annotations

import importlib.util
import json
import re
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

from tools.monomint import router

PAGE = "433e8ab3314b81048b55c4bcd966a8d1"
GUARD = Path.home() / "MonomintServer/bin/guard.py"
MAX = 500
USAGE = "이렇게 보내 주세요: /지시 무엇을 해줘 (대상, 기한이 있으면 함께)"


def is_order(text: str) -> bool:
    return (text or "").split(maxsplit=1)[:1] in (["/지시"], ["/order"])


def _problems(text: str) -> list[str]:
    spec = importlib.util.spec_from_file_location("mm_guard", GUARD)
    g = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(g)
    words = [w.strip() for w in g.lines(g.CONF / "guard-words.txt") if w.strip() and not w.startswith("#")]
    return g.problems("", text, words, g.secrets())


def _api(method: str, path: str, body: dict | None = None) -> dict:
    token = router.load_env().get("NOTION_TOKEN", "")
    if not token:
        raise RuntimeError("노션 키 없음")
    req = urllib.request.Request(
        "https://api.notion.com/v1/" + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {token}", "Notion-Version": "2022-06-28",
                 "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def register(text: str, now: datetime | None = None) -> str:
    body = re.sub(r"\s+", " ", (text or "").partition(" ")[2] if is_order(text) else "").strip()
    if not body:
        return USAGE
    if len(body) > MAX:
        return f"[실패] {MAX}자를 넘습니다. 짧게 나눠 보내 주세요."
    try:
        bad = _problems(body)
    except Exception:
        return "[실패] 개인정보 검사를 할 수 없어 올리지 않았습니다."
    if bad:
        return "[실패] 공개되면 안 되는 내용이 있어 올리지 않았습니다: " + ", ".join(bad)
    line = f"[지시→쪼꼬] {(now or datetime.now()):%m-%d %H:%M} · 대표님 · {body}"
    try:
        top = _api("GET", f"blocks/{PAGE}/children?page_size=1")["results"][0]
        _api("PATCH", f"blocks/{PAGE}/children", {"after": top["id"], "children": [{
            "object": "block", "type": "bulleted_list_item",
            "bulleted_list_item": {"rich_text": [{"type": "text", "text": {"content": line}}]}}]})
    except urllib.error.HTTPError as e:
        why = "노션 연결에 쓰기 권한이 없습니다" if e.code == 403 else f"노션 오류 {e.code}"
        return f"[실패] {why}. 등록하지 않았습니다."
    except Exception as e:
        return f"[실패] 노션 연결 문제({type(e).__name__}). 등록됐는지 작업 기록을 확인해 주세요."
    head = "".join(t.get("plain_text", "") for t in (top.get(top.get("type")) or {}).get("rich_text", []))
    note = "\n지금은 전원 중단이라 재개 뒤에 처리합니다." if re.match(r"\W*\[[^\]]*중단", head) else ""
    return f"노션에 등록했습니다.\n{line}{note}"
