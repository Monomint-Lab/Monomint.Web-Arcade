#!/usr/bin/env python3
"""수박이 작업 큐 시드 — 상시 회전이 쉬지 않도록 개선·SEO 작업을 한 번에 적재한다.

    python3 -m tools.monomint.queue_seed            # 미리보기(실제로 넣는다) — 커밋은 안 함
    python3 -m tools.monomint.queue_seed --push     # inbox.json을 커밋·푸시까지
    python3 -m tools.monomint.queue_seed --dry-run  # 무엇이 들어갈지만 본다
    python3 -m tools.monomint.queue_seed --guide --push  # 가이드 SEO·다국어·릴스 큐 4건(2026-12-13)

`--guide`는 봇이 가이드 편집을 할 수 있게 된 뒤(agent._patch_files가 guide.html을 프롬프트에
넣는 커밋 fef74be)부터 쓴다. 그 전 코드는 index.html이 예산을 먹어 guide.html이 빠지고
"허용 밖 파일"로 끝나므로, 봇 재시작 전에는 넣지 않는다.

이미 `pending`/`running`으로 같은 명령이 있으면 건너뛴다(두 번 넣어도 안전).
각 명령은 봇이 실제로 처리할 수 있는 형태만 쓴다:

    /improve <슬러그> <지시>          Web-Arcade 앱(01~04) — 템플릿 마커가 없어도 patch_app 경로로 고친다
    /improve repo:<별칭> <지시>       다른 저장소(Tools·ReviewReply·ClipBrief·포털) — 활성 전환 없이 바로
    /indexnow                        sitemap.xml 전체를 IndexNow(Bing·네이버)에 알린다
    /qa                              qa.py 전체 검증
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[1]
INBOX = HERE / "inbox.json"
INBOX_REL = "tools/monomint/inbox.json"

# 수익화(광고 노출·검색 유입)·체류시간·재방문·접근성에 직접 닿는 것만 넣는다.
SEED = (
    # --- 01 orbit merge ---
    "/improve 01-orbit-merge 결과 화면에서 이번 판 점수와 최고 기록을 한 줄로 함께 보여주고, 바로 다시 시작하는 버튼을 그 아래 두어라",
    "/improve 01-orbit-merge 가이드 페이지 끝에 조작 방법(끌어 놓기·키보드)과 화면 낭독기 안내를 짧게 더해라",
    # --- 02 salary 2027 ---
    "/improve 02-salary-2027 결과 카드 아래에 이 계산이 쓰는 가정(4대보험 요율·소득세 기준)을 한 줄로 밝혀 신뢰를 높여라",
    "/improve 02-salary-2027 가이드 페이지 FAQ에 '월급으로 넣는 것과 연봉으로 넣는 것은 무엇이 다른가요' 문항을 더해라",
    # --- 03 five-sec ---
    "/improve 03-five-sec 결과 화면에 이번 오차와 최근 5판 평균 오차를 나란히 보여라",
    "/improve 03-five-sec 가이드 페이지에 기록을 지우는 방법과 그 링크를 넣어라",
    # --- 04 quick-decision ---
    "/improve 04-quick-decision 결과 카드에 이번에 고른 방식과 항목 수를 한 줄로 함께 보여라",
    "/improve 04-quick-decision 가이드 페이지에 회사·모임에서 쓰는 활용 예시 두 가지를 더해라",
    # --- Monomint.Tools ---
    "/improve repo:tools 첫 화면 도구 목록 카드마다 한 줄 효익 문구와 '무료·설치 없음' 표시를 넣어라",
    "/improve repo:tools 각 도구 페이지에서 다른 도구 두 개로 가는 내부 링크를 넣어 체류시간을 늘려라",
    # --- Monomint.ReviewReply ---
    "/improve repo:review 첫 화면에 리뷰 답글 예시 세 개를 details 블록으로 접어 넣어라",
    # --- Monomint.ClipBrief ---
    "/improve repo:clip 첫 화면에 입력 예시 한 줄과 결과 복사 안내를 넣어라",
    # --- 루트 포털 ---
    "/improve repo:root 포털 카드마다 한 줄 설명과 '바로 열기' 링크를 넣어 클릭률을 높여라",
    # --- 운영(SEO·검증) ---
    "/indexnow",
    "/qa",
)

# 가이드 지시 전용 시드 — 가이드 페이지의 첫 H2 **앞**을 앵커로 쓴다.
# 봇 프롬프트에는 파일당 앞 12,000자가 들어가므로, 첫 H2(8.5k~9.8k)보다 뒤쪽 앵커는
# 모델이 원문을 못 보고 실패한다. 그래서 "맨 끝"·"첫 H2 뒤쪽"은 쓰지 않는다.
GUIDE_SEED = (
    "/improve 04-quick-decision 가이드 페이지의 첫 H2 '01 · 네 가지 방식' 바로 앞에 'English summary' 섹션을 넣어라 — 영어 H2 하나, What it does 1문단, How to use 3단계 목록, FAQ 3문항(영어). 기존 한국어 본문은 지우거나 바꾸지 마라",
    "/improve 07-sequence-memory 가이드 페이지의 첫 H2 '01 · 순서 기억 게임이란' 바로 앞에 '기억력 훈련을 일상에 쓰는 법' 섹션을 넣어라 — H2 하나, 문단 3개(아침 준비·장보기·공부 순서), 끝에 짧은 FAQ 2문항",
    "/improve 08-dodge-rush 가이드 페이지의 첫 H2 '01 · 닷지 러시란' 바로 앞에 '9:16 세로 영상으로 찍기 좋은 장면 3가지' 섹션을 넣어라 — H2 하나, 장면마다 H3 소제목과 2~3줄 설명(무엇을 몇 초부터 녹화하면 되는지)",
    "/improve 03-five-sec 가이드 페이지의 첫 H2 '01 · 게임 방법' 바로 앞에 '5초 감각 훈련 3단계' 섹션을 넣어라 — H2 하나, 3단계 목록(각 2줄)과 짧은 FAQ 2문항",
)


def _load() -> list:
    try:
        data = json.loads(INBOX.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def seed(cmds=SEED, push: bool = False, dry_run: bool = False, status: str = "pending") -> list[str]:
    """큐에 없는 명령만 넣고(`status` 기본 pending), 넣은 id 목록을 돌려준다.

    `status="hold"`는 봇이 아직 처리할 수 없는 항목을 미리 적재하는 자리다 — 봇은 pending만
    집어 가므로 hold는 제자리에 남고, 준비되면 `release()`로 pending으로 푼다.
    """
    items = _load()
    now = datetime.now().isoformat(timespec="seconds")
    added = []
    for raw in cmds:
        one = " ".join(str(raw).split())
        if any(str(i.get("status")) in ("pending", "running", "hold") and str(i.get("cmd") or "").strip() == one
               for i in items):
            print("[seed] 이미 대기 중 — %s" % one)
            continue
        item = {"id": "%s-%d" % (datetime.now().strftime("%Y%m%d-%H%M%S"), len(items) + 1),
                "cmd": one, "status": status, "created_at": now, "done_at": None, "result": None}
        items.append(item)
        added.append(item["id"])
        print("[seed] %s ← %s" % (item["id"], one))
    if dry_run or not added:
        print("[seed] 새로 넣을 %d건 / pending %d건 · hold %d건" % (
            len(added), sum(1 for i in items if str(i.get("status")) == "pending"),
            sum(1 for i in items if str(i.get("status")) == "hold")))
        return added
    INBOX.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if push:
        _git(f"chore(inbox): seed {len(added)}건 (상시 회전)")
    print("[seed] %d건 적재 · pending %d건 · hold %d건" % (
        len(added), sum(1 for i in items if str(i.get("status")) == "pending"),
        sum(1 for i in items if str(i.get("status")) == "hold")))
    return added


def release(push: bool = False, dry_run: bool = False) -> list[str]:
    """hold 항목을 pending으로 풀고 푼 id를 돌려준다(봇 재시작 직후 한 번)."""
    items = _load()
    freed = [i for i in items if str(i.get("status")) == "hold"]
    for i in freed:
        i["status"] = "pending"
        i["done_at"] = None
        i["result"] = None
    print("[release] %d건을 pending으로 풀었다" % len(freed))
    if dry_run or not freed:
        return [i.get("id") for i in freed]
    INBOX.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if push:
        _git(f"chore(inbox): release {len(freed)}건 (hold → pending)")
    return [i.get("id") for i in freed]


def _git(msg: str) -> None:
    for args in (["add", INBOX_REL], ["commit", "-m", msg], ["push", "origin", "main"]):
        r = subprocess.run(["git", *args], cwd=str(REPO_ROOT), capture_output=True,
                           text=True, encoding="utf-8", errors="replace")
        print("git %s: %s" % (" ".join(args[:2]),
                              "ok" if r.returncode == 0 else (r.stderr or r.stdout).strip()[:200]))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="수박이 작업 큐 시드")
    ap.add_argument("--push", action="store_true", help="inbox.json을 커밋·푸시까지")
    ap.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 미리보기만")
    ap.add_argument("--guide", action="store_true",
                    help="가이드 SEO·다국어·릴스 큐(GUIDE_SEED)만 넣는다")
    ap.add_argument("--hold", action="store_true",
                    help="pending 대신 hold로 적재한다 — 봇 재시작 전에 미리 채워 둘 때")
    ap.add_argument("--release", action="store_true",
                    help="hold 항목을 pending으로 푼다 — 봇이 새 코드로 재시작한 뒤 한 번")
    a = ap.parse_args(argv)
    if a.release:
        release(push=a.push, dry_run=a.dry_run)
        return 0
    seed(cmds=GUIDE_SEED if a.guide else SEED, push=a.push, dry_run=a.dry_run,
         status="hold" if a.hold else "pending")
    return 0


if __name__ == "__main__":
    sys.exit(main())
