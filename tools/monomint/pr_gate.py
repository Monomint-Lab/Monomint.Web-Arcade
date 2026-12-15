"""수박이의 화면 변경을 `main`이 아니라 PR로만 올린다.

`propose()`는 지정한 변경만 임시 인덱스로 커밋해 `bot/…` 브랜치로 푸시하고 PR을 연다.
작업 폴더는 원래 상태로 돌려놓는다. 머지는 사람이 한다(라벨·자동 머지를 걸지 않는다).
`blocked()`는 저장소마다 열린 봇 PR이 MAX_OPEN개 이상이거나 확인할 수 없으면 사유를 준다.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from datetime import datetime
from pathlib import Path

MAX_OPEN = 2
PREFIX = "bot/"
AUTHOR = {"GIT_AUTHOR_NAME": "MonoMint Bot", "GIT_AUTHOR_EMAIL": "bot@users.noreply.github.com",
          "GIT_COMMITTER_NAME": "MonoMint Bot", "GIT_COMMITTER_EMAIL": "bot@users.noreply.github.com"}
BODY = """수박이(자동 개선 봇)가 만든 변경입니다. **사람이 확인한 뒤 머지하세요.**

- 지시: {msg}
- 바뀐 파일: {files}
- 봇 검증(G1~G5) 통과. 법률·세금·금액·통계 문구는 봇이 새로 쓸 수 없습니다.
"""


def _run(cmd: list[str], root: Path, env: dict | None = None, timeout: int = 120):
    try:
        return subprocess.run(cmd, cwd=str(root), capture_output=True, text=True, encoding="utf-8",
                              errors="replace", timeout=timeout, env={**os.environ, **(env or {})})
    except Exception as e:
        return subprocess.CompletedProcess(cmd, 1, "", str(e))


def _why(r) -> str:
    return ((r.stderr or r.stdout or "").strip() or f"exit {r.returncode}")[-160:]


def blocked(root: Path) -> str:
    """새 PR을 만들면 안 되는 사유. 만들어도 되면 빈 문자열."""
    r = _run(["gh", "pr", "list", "--state", "open", "--limit", "100", "--json", "headRefName"], root, timeout=40)
    try:
        if r.returncode != 0:
            raise ValueError(_why(r))
        n = sum(1 for p in json.loads(r.stdout) if str(p.get("headRefName") or "").startswith(PREFIX))
    except (ValueError, TypeError, AttributeError) as e:
        return f"열린 PR을 확인하지 못했다: {str(e)[:100]}"
    return f"확인을 기다리는 봇 PR이 {n}개다. 머지하거나 닫으면 다시 만든다" if n >= MAX_OPEN else ""


def _restore(root: Path, changes: list[tuple[str, str]]) -> None:
    for status, rel in changes:
        if status == "A":
            (root / rel).unlink(missing_ok=True)
        else:
            _run(["git", "checkout", "HEAD", "--", rel], root)


def propose(root: Path, msg: str, paths: list[str] | None = None) -> tuple[bool, str]:
    """변경을 `bot/…` 브랜치 PR로 올린다. (성공, PR 주소 또는 사유)"""
    root = Path(root)
    with tempfile.TemporaryDirectory() as tmp:
        env = {**AUTHOR, "GIT_INDEX_FILE": str(Path(tmp) / "index")}
        for cmd in (["git", "read-tree", "HEAD"], ["git", "add", "-A", "--", *(paths or ["."])]):
            r = _run(cmd, root, env)
            if r.returncode != 0:
                return False, _why(r)
        tree = _run(["git", "write-tree"], root, env).stdout.strip()
        if not tree:
            return False, "변경을 묶지 못했다"
        if tree == _run(["git", "rev-parse", "HEAD^{tree}"], root).stdout.strip():
            return True, "변경 없음"
        c = _run(["git", "commit-tree", tree, "-p", "HEAD", "-m", msg], root, env)
    sha = c.stdout.strip()
    if c.returncode != 0 or not sha:
        return False, _why(c)
    raw = _run(["git", "diff-tree", "--no-commit-id", "--name-status", "--no-renames", "-r", "-z", sha], root).stdout
    cells = raw.split("\0")[:-1]
    changes = list(zip(cells[::2], cells[1::2]))
    slug = re.sub(r"[^a-z0-9]+", "-", (re.search(r"\(([^)]+)\)", msg) or [msg, msg])[1].lower()).strip("-")[:40]
    branch = f"{PREFIX}{slug or 'change'}-{datetime.now():%Y%m%d-%H%M%S}"
    # 푸시가 실패해도 결과가 남도록 로컬 브랜치부터 만들고, 작업 폴더는 원래대로 돌린다.
    r = _run(["git", "branch", branch, sha], root)
    if r.returncode != 0:
        return False, _why(r)
    _restore(root, changes)
    r = _run(["git", "push", "origin", f"{sha}:refs/heads/{branch}"], root)
    if r.returncode != 0:
        return False, f"푸시 실패({branch}에 보관): {_why(r)}"
    body = BODY.format(msg=msg, files=", ".join(f"`{f}`" for _s, f in changes[:12]))
    r = _run(["gh", "pr", "create", "--base", "main", "--head", branch, "--title", msg[:120], "--body", body], root)
    url = next((x for x in r.stdout.split() if "/pull/" in x), "")
    return (True, url) if r.returncode == 0 and url else (False, f"PR 생성 실패({branch}): {_why(r)}")
