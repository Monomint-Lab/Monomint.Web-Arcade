"""수박이 노션 직접 연동 — 햄찌 중계 없이 [풀 1] 배정상황판을 갱신한다.

1220-108. 맥미니에서만 돈다. 토큰은 코드·노션·커밋에 적지 않고
맥미니 로컬 설정에서만 읽는다.

설정 (환경변수 또는 ~/.config/monomint/.env)
    NOTION_TOKEN        노션 통합 토큰 (맥미니 .env 로컬 설정만)
    NOTION_POOL1_PAGE   배정상황판 페이지 ID (없으면 아래 기본값)

쓰는 법
    python3 -m tools.monomint.notion_status check
    python3 -m tools.monomint.notion_status set-row 수박이 "착수 · 12-20 점검 시작"
    python3 -m tools.monomint.notion_status set-basis "기준: 12-20 19:00 수박이 직접 갱신"

set-row는 상황판 표에서 담당 이름이 들어간 행의 상태 칸(4번째 칸)만 바꾼다.
다른 칸·다른 규칙은 건드리지 않는다. 토큰이 없으면 아무것도 하지 않고
"명령으로 못 함" 한 줄을 남긴다.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

POOL1_PAGE_ID = "43ce8ab3-314b-81f2-880f-ddddc2b1d93d"
API_BASE = "https://api.notion.com/v1"
NOTION_VERSION = "2022-06-28"
ENV_FILE = Path.home() / ".config" / "monomint" / ".env"


def load_env(path: Path = ENV_FILE) -> Dict[str, str]:
    values: Dict[str, str] = {}
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return values
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def config() -> Dict[str, str]:
    merged = load_env()
    merged.update({k: v for k, v in os.environ.items() if v})
    return merged


def _request(method: str, url: str, token: str, body: Optional[dict] = None) -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + token)
    req.add_header("Notion-Version", NOTION_VERSION)
    req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def rich_text_plain(rich: List[dict]) -> str:
    return "".join(part.get("plain_text", "") for part in rich or [])


def text_rich(text: str) -> List[dict]:
    return [{"type": "text", "text": {"content": text}}]


class NotionStatus:
    def __init__(self, token: str, page_id: str = POOL1_PAGE_ID,
                 request: Callable[..., dict] = _request) -> None:
        self.token = token
        self.page_id = page_id
        self.request = request

    def children(self, block_id: str) -> List[dict]:
        out: List[dict] = []
        cursor = None
        while True:
            url = f"{API_BASE}/blocks/{block_id}/children?page_size=100"
            if cursor:
                url += f"&start_cursor={cursor}"
            data = self.request("GET", url, self.token)
            out.extend(data.get("results", []))
            if not data.get("has_more"):
                return out
            cursor = data.get("next_cursor")

    def table_rows(self) -> List[dict]:
        for block in self.children(self.page_id):
            if block.get("type") == "table":
                return self.children(block["id"])
        return []

    def check(self) -> str:
        rows = self.table_rows()
        if not rows:
            return "명령으로 못 함: 배정상황판 표를 찾지 못함"
        names = []
        for row in rows[1:]:
            cells = row.get("table_row", {}).get("cells", [])
            if cells:
                names.append(rich_text_plain(cells[0]))
        return "배정상황판 직접 읽기 확인: " + ", ".join(names)

    def set_row_status(self, assignee: str, status: str) -> str:
        for row in self.table_rows()[1:]:
            cells = row.get("table_row", {}).get("cells", [])
            if len(cells) < 4 or assignee not in rich_text_plain(cells[0]):
                continue
            new_cells = [list(cell) for cell in cells]
            new_cells[3] = text_rich(status)
            self.request("PATCH", f"{API_BASE}/blocks/{row['id']}", self.token,
                         {"table_row": {"cells": new_cells}})
            return f"{assignee} 상태 칸 직접 갱신: {status}"
        return f"명령으로 못 함: {assignee} 행을 찾지 못함"

    def set_basis(self, text: str) -> str:
        for block in self.children(self.page_id):
            if block.get("type") != "paragraph":
                continue
            plain = rich_text_plain(block.get("paragraph", {}).get("rich_text", []))
            if plain.startswith("기준:"):
                self.request("PATCH", f"{API_BASE}/blocks/{block['id']}", self.token,
                             {"paragraph": {"rich_text": text_rich(text)}})
                return "기준 줄 직접 갱신: " + text
        return "명령으로 못 함: 기준 줄을 찾지 못함"


def explain_http(code: int) -> str:
    if code in (403, 404):
        return (f"명령으로 못 함: 노션 오류 {code} — 배정상황판 페이지에 노션 통합이 연결되지 않음"
                " (페이지 ⋯ → 연결 → 수박이 통합 추가 필요)")
    if code == 401:
        return "명령으로 못 함: 노션 오류 401 — 맥미니 .env의 NOTION_TOKEN이 틀렸거나 만료됨"
    return f"명령으로 못 함: 노션 오류 {code}"


SELF = "수박이"


def command(arg: str = "") -> str:
    """텔레그램 `/상황판` — 인자 없으면 읽기 확인, 있으면 수박이 줄 상태 칸만 바꾼다."""
    token = config().get("NOTION_TOKEN", "")
    if not token:
        return "명령으로 못 함: 맥미니 .env에 NOTION_TOKEN이 없음"
    client = NotionStatus(token, config().get("NOTION_POOL1_PAGE", POOL1_PAGE_ID))
    status = (arg or "").strip()
    try:
        if not status:
            return client.check()
        return client.set_row_status(SELF, status[:200])
    except urllib.error.HTTPError as exc:
        return explain_http(exc.code)
    except (urllib.error.URLError, OSError, ValueError) as exc:
        return f"명령으로 못 함: 노션 API 실패 ({type(exc).__name__})"


def main(argv: Optional[List[str]] = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    cfg = config()
    token = cfg.get("NOTION_TOKEN", "")
    if not token:
        print("명령으로 못 함: 맥미니 .env에 NOTION_TOKEN이 없음")
        return 2
    client = NotionStatus(token, cfg.get("NOTION_POOL1_PAGE", POOL1_PAGE_ID))
    try:
        if argv[:1] == ["check"]:
            print(client.check())
        elif argv[:1] == ["set-row"] and len(argv) == 3:
            print(client.set_row_status(argv[1], argv[2]))
        elif argv[:1] == ["set-basis"] and len(argv) == 2:
            print(client.set_basis(argv[1]))
        else:
            print("쓰는 법: check | set-row <담당> <상태> | set-basis <기준 줄>")
            return 2
    except urllib.error.HTTPError as exc:
        print(explain_http(exc.code))
        return 1
    except (urllib.error.URLError, OSError, ValueError) as exc:
        print(f"명령으로 못 함: 노션 API 실패 ({type(exc).__name__})")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
