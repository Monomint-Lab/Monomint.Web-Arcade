"""1220-108 수박이 노션 직접 연동 검사 — 실제 API 없이 가짜 응답으로 본다."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from tools.monomint.notion_status import NotionStatus, load_env, rich_text_plain


def cell(text):
    return [{"type": "text", "plain_text": text, "text": {"content": text}}]


def fake_request_factory(calls):
    def fake(method, url, token, body=None):
        calls.append((method, url, body))
        assert token == "test-token"
        if url.endswith("/blocks/page1/children?page_size=100"):
            return {"results": [
                {"id": "basis1", "type": "paragraph",
                 "paragraph": {"rich_text": cell("기준: 옛 줄")}},
                {"id": "table1", "type": "table"},
            ], "has_more": False}
        if url.endswith("/blocks/table1/children?page_size=100"):
            return {"results": [
                {"id": "head", "type": "table_row",
                 "table_row": {"cells": [cell("담당"), cell("번호"), cell("저장소"), cell("상태"), cell("기한")]}},
                {"id": "row1", "type": "table_row",
                 "table_row": {"cells": [cell("수박이 (햄찌 중계)"), cell("없음"), cell("—"), cell("옛 상태"), cell("—")]}},
            ], "has_more": False}
        return {"ok": True}
    return fake


def test_check_reads_assignees():
    calls = []
    client = NotionStatus("test-token", "page1", fake_request_factory(calls))
    assert "수박이" in client.check()


def test_set_row_status_only_changes_status_cell():
    calls = []
    client = NotionStatus("test-token", "page1", fake_request_factory(calls))
    result = client.set_row_status("수박이", "착수 · 직접 갱신")
    assert "직접 갱신" in result
    patch = [c for c in calls if c[0] == "PATCH"]
    assert len(patch) == 1 and patch[0][1].endswith("/blocks/row1")
    cells = patch[0][2]["table_row"]["cells"]
    assert rich_text_plain(cells[0]) == "수박이 (햄찌 중계)"
    assert cells[3][0]["text"]["content"] == "착수 · 직접 갱신"


def test_set_basis():
    calls = []
    client = NotionStatus("test-token", "page1", fake_request_factory(calls))
    assert "기준 줄" in client.set_basis("기준: 새 줄")
    patch = [c for c in calls if c[0] == "PATCH"]
    assert patch[0][1].endswith("/blocks/basis1")


def test_missing_row_reports_cannot():
    calls = []
    client = NotionStatus("test-token", "page1", fake_request_factory(calls))
    assert client.set_row_status("없는담당", "x").startswith("명령으로 못 함")


def test_load_env(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# 주석\nNOTION_TOKEN=abc\nNOTION_POOL1_PAGE='page9'\n", encoding="utf-8")
    values = load_env(env)
    assert values["NOTION_TOKEN"] == "abc"
    assert values["NOTION_POOL1_PAGE"] == "page9"



def test_command_no_token(monkeypatch):
    from tools.monomint import notion_status
    monkeypatch.setattr(notion_status, "config", lambda: {})
    assert "NOTION_TOKEN" in notion_status.command("")


def test_command_403_explains_connection(monkeypatch):
    import urllib.error
    from tools.monomint import notion_status

    def boom(self):
        raise urllib.error.HTTPError("u", 403, "x", {}, None)

    monkeypatch.setattr(notion_status, "config", lambda: {"NOTION_TOKEN": "t"})
    monkeypatch.setattr(notion_status.NotionStatus, "table_rows", boom)
    assert "연결" in notion_status.command("")


def test_command_sets_only_own_row(monkeypatch):
    from tools.monomint import notion_status
    seen = {}

    def fake(self, who, status):
        seen["who"] = who
        return "ok"

    monkeypatch.setattr(notion_status, "config", lambda: {"NOTION_TOKEN": "t"})
    monkeypatch.setattr(notion_status.NotionStatus, "set_row_status", fake)
    notion_status.command("햄찌 착수")
    assert seen["who"] == "수박이"
