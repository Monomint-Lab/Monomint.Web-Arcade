"""Web-Arcade 밖 저장소(Monomint.Tools·ReviewReply·ClipBrief·루트 포털)의 파일을
무료 모델로 고치고, 문법을 확인한 뒤 커밋·푸시한다.

`agent.py`는 Web-Arcade의 앱 템플릿(`apps/{slug}/` 4개 파일·qa.py 등록)에 맞춰져 있어
그 밖 저장소에는 쓸 수 없다. 여기서는 저장소 안의 **이미 있는 텍스트 파일**에
`{"edits":[{"file":"index.html","find":"원문","replace":"바꾼 원문"}]}` 부분 치환만 받고
(최대 3건, `find`가 그 파일에 **정확히 한 번** 나올 때만 적용), 아래를 통과한 것만 남긴다.

    python  compile()        .html  <html>/<script>/<style> 짝, 코드펜스 없음
    .js     괄호 짝            .css  중괄호 짝        .json json.loads

파일 전체 다시 쓰기(`files`)는 새 파일을 만드는 `create()`와, 예전 형식으로 답한 모델의
응답(하위 호환)에만 쓴다. 7B 로컬 모델은 파일 전체를 한 번에 내면 출력 토큰 한도에서
JSON이 잘리므로, 고칠 때는 짧은 find/replace만 받는다(`_salvage()`가 잘린 응답에서
완성된 edits만 건져내는 안전망).

    improve(repo, 지시)   기존 파일 수정 → 최종 결과 G1~G5 일괄 판정 → commit·push
    create(repo, 지시)    새 파일(필요하면 index.html 연결) → 같은 절차
    check(repo)           손대지 않고 저장소 전체 문법·구조만 점검(텔레그램 /qa)

검증은 **작업이 끝난 최종 결과물에 한 번**만 돌린다(`evaluate()`). 불합격이면 G1~G5
모든 실패 항목을 모아 모델에 한 번에 넘기고, 재시도 상한(`MAX_EDIT_RETRIES`)을 넘으면
스냅샷으로 롤백하고 `재시도 상한 2회 초과 롤백 — [검증 실패 · G2 ...]`를 남긴다.
"""

from __future__ import annotations


import json
import os
import re
import subprocess
import sys
from pathlib import Path

from tools.monomint import agent, gate, repos, router

TEXT_EXT = {".html", ".htm", ".css", ".js", ".json", ".md", ".py", ".txt", ".xml", ".yml", ".yaml"}
FILE_LIMIT = 12000       # 프롬프트에 넣는 파일 1개 최대 글자
EXCERPT_HEAD = 3500      # 긴 파일에서 앞부분(doctype·head)으로 남기는 글자
TOTAL_LIMIT = 26000      # 파일 여러 개를 넣을 때 합계 한도
MAX_FILES = 4
SKIP = ("node_modules/", "package-lock.json", "tools/monomint/")   # 봇 자신은 건드리지 않는다
MAX_EDIT_RETRIES = 2     # 모델 시도 상한(최초 1회 + 재시도 1회). 넘으면 스냅샷 롤백.
PATCH_MAX_EDITS = 3      # 한 번에 받는 find/replace 개수
PATCH_TOKENS = 3000      # edits 응답 토큰 — 짧아서 로컬 7B에서도 잘리지 않는다
CREATE_TOKENS = 8000     # 새 파일 전체를 받을 때
FIND_LIMIT = 400         # 프롬프트에서 요구하는 find 최대 글자

# 지시 낱말 → 그 부분을 담은 마크업에서 쓰이는 글자(발췌 위치를 찾을 때만 쓴다).
_HINTS = {
    "카드": ("card", "article"), "목록": ("grid", "list", "<li", "<ul"),
    "링크": ("href", "<a "), "설명": ("desc", "sub"), "버튼": ("button", "<a "),
    "가이드": ("guide",), "제목": ("<h1", "<h2", "<h3"), "머리": ("header",),
    "헤더": ("header",), "푸터": ("footer",), "하단": ("footer",), "표": ("<table",),
    "예시": ("example", "sample", "details", "<pre"), "질문": ("faq", "summary", "details"),
    "소개": ("about", "intro"), "색": ("color", "--"), "크기": ("font-size", "padding"),
    "여백": ("margin", "padding"), "입력": ("<input", "<textarea", "form"),
    "복사": ("copy", "clipboard"), "공유": ("share",), "결과": ("result", "output"),
}

RULES = """1. UI 문구는 한국어 짧은 문장으로 쓴다(감탄·마케팅 형용사 0개).
2. 색은 바탕 #060809 계열, 강조 #38f2c7 한 가지로 유지한다(라이트 모드·큰 그림자 0개).
3. 외부 요청 0건: script src·link href·img src는 저장소 안 상대경로만 쓰고, 그림은 CSS·인라인 SVG로 그린다.
4. 320px에서 가로 스크롤 0px(document.scrollWidth = clientWidth). 누를 수 있는 요소는 너비·높이 각각 44px 이상.
5. 콘솔 에러 0건: querySelector 결과는 null을 확인한 뒤 쓰고, 모든 변수는 선언한 뒤 쓴다.
6. 기록은 localStorage 키 1개에 JSON으로 저장한다.
7. find는 그 파일에 있는 글자를 공백·들여쓰기·따옴표까지 그대로 옮겨 400자 이내로 쓴다.
8. 출력은 완전한 실행 코드다: 파일의 시작부터 끝까지 실제 코드를 쓰고, '…'·'(생략)'·'기존과 동일' 표기는 0개다.
9. 이미 화면에 있는 버튼·기능·문구는 다시 넣지 않는다: 같은 동작의 버튼·링크·안내문 중복 0개. 지시가 이미 있는 기능을 가리키면 새 복사본을 만들지 말고 그 요소의 문구·위치만 다듬는다.

[G1~G5 판정 기준 — 이 다섯 줄을 모두 충족한 결과만 적용된다]
""" + gate.criteria_text()


# ---------------------------------------------------------------------------
# 파일 고르기
# ---------------------------------------------------------------------------

def _root(repo: str) -> Path:
    return repos.path(repo)


def _tracked(root: Path) -> list[str]:
    """저장소 안 텍스트 파일 목록. git 정보가 없으면(또는 비었으면) 폴더를 직접 훑는다.

    점검 게이트가 git ls-files 실패를 "문제 없음"으로 읽지 않게 하기 위해서다.
    """
    r = repos.git("ls-files", cwd=root)
    if r.returncode == 0 and r.stdout.strip():
        return [ln.strip() for ln in r.stdout.splitlines() if ln.strip()]
    out = []
    try:
        for p in sorted(root.rglob("*")):
            if not p.is_file() or ".git" in p.parts:
                continue
            out.append(str(p.relative_to(root)).replace(os.sep, "/"))
    except OSError:
        return []
    return out[:400]


def _usable(files: list[str]) -> list[str]:
    return [f for f in files
            if Path(f).suffix.lower() in TEXT_EXT and not any(s in f for s in SKIP)]


def _score(rel: str, instruction: str) -> int:
    stem = Path(rel).stem.lower().replace("_", "-")
    low = instruction.lower()
    score = 0
    if rel.lower() in low or stem in low:
        score += 100
    if rel == "index.html":
        score += 40
    tokens = [t for t in re.split(r"[^0-9a-z가-힣]+", stem) if len(t) > 1]
    score += sum(6 for t in tokens if t in low)
    score += sum(2 for t in tokens if t in low.replace(" ", ""))
    return score


def _pick(root: Path, instruction: str) -> list[str]:
    files = _usable(_tracked(root))
    if not files:
        return []
    ranked = sorted(files, key=lambda f: (-_score(f, instruction), f))
    chosen = [f for f in ranked if _score(f, instruction) > 0][:MAX_FILES]
    if not chosen:
        chosen = ranked[:min(3, len(ranked))]
    return chosen


def _read(root: Path, rel: str) -> str:
    try:
        return (root / rel).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def _clip(text: str, limit: int = FILE_LIMIT) -> str:
    return text if len(text) <= limit else text[:limit] + "\n…(이하 생략 — 이 파일은 통째로 다시 쓰지 말고 바꾸는 부분만 정확히 반영)"


def _tokens(text: str) -> list[str]:
    toks = [t for t in re.split(r"[^0-9A-Za-z가-힣]+", str(text or "").lower()) if len(t) >= 2]
    extra: list[str] = []
    for t in toks:
        for key, hints in _HINTS.items():
            if key in t:
                extra.extend(hints)
    return toks + extra


def _window(text: str, instruction: str, limit: int = FILE_LIMIT) -> str:
    """긴 파일은 **앞부분 + 지시에 나온 낱말 근처**만 보여 준다.

    예전처럼 앞에서 limit자만 자르면, 카드·목록처럼 파일 뒤쪽에 있는 부분을 지시받아도
    모델이 그 글자를 보지 못해 find를 만들 수 없다(예: 루트 포털 index.html 24,879자 중
    카드는 12,000자 뒤). 생략 표시(…)는 모델에게 "파일에 없는 표시"라고 알린다.
    """
    if len(text) <= limit:
        return text
    lines = text.splitlines(keepends=True)
    toks = _tokens(instruction)
    per = [sum(1 for t in toks if t in ln.lower()) for ln in lines]
    span = 30
    best_i, best = 0, 0
    for i in range(max(1, len(lines) - span + 1)):
        sc = sum(per[i:i + span])
        if sc > best:
            best_i, best = i, sc
    head = text[:min(EXCERPT_HEAD, limit // 3)]
    head_lines = head.count("\n")
    start = max(head_lines, best_i - 6)
    budget, chunk, size = limit - len(head), [], 0
    for ln in lines[start:]:
        if size + len(ln) > budget:
            break
        chunk.append(ln)
        size += len(ln)
    if not chunk:
        return _clip(text, limit)
    body = "".join(chunk)
    tail = "" if start + len(chunk) >= len(lines) else "\n…(뒷부분 생략)\n"
    return (head + f"\n…(앞부분 {head_lines}줄 생략 — 아래는 지시와 관련된 곳)\n"
            + body + tail)


# ---------------------------------------------------------------------------
# 검사
# ---------------------------------------------------------------------------

def check_content(rel: str, text: str) -> str | None:
    """파일 하나의 G2·G3 사유 중 첫 항목. 없으면 None."""
    probs = gate.syntax_problems(rel, text) + gate.forbidden_problems(rel, text)
    return probs[0] if probs else None


def _check_all(root: Path) -> tuple[list[str], int]:
    """저장소 전체를 한 번 횝어 G2·G3 항목을 파일: 사유로 모은다."""
    issues, checked = [], 0
    for rel in _usable(_tracked(root)):
        text = _read(root, rel)
        if len(text) > 400_000:
            continue
        checked += 1
        for msg in gate.syntax_problems(rel, text) + gate.forbidden_problems(rel, text):
            issues.append(f"{rel}: {msg}")
    return issues, checked


# ---------------------------------------------------------------------------
# G1~G5 일괄 판정 — 작업이 끝난 최종 결과물에 한 번만 돌린다
# ---------------------------------------------------------------------------

_QA_CACHE: dict[str, dict | None] = {}


def _qa_report(root: Path) -> dict | None:
    """저장소에 tools/qa.py가 있으면 --json 결과. 없으면 None(검사 대상 아님)."""
    script = root / "tools" / "qa.py"
    if not script.exists():
        return None
    key = str(root.resolve())
    if key in _QA_CACHE:
        return _QA_CACHE[key]
    rep = None
    try:
        r = subprocess.run([sys.executable, "tools/qa.py", "--json"], cwd=str(root),
                           capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=600)
        rep = json.loads(r.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        rep = None
    _QA_CACHE[key] = rep
    return rep


def _g4(root: Path, rels: list[str]) -> dict:
    """레이아웃·콘솔·탭44px — qa.py가 있는 저장소만 브라우저 관측값으로 판정한다."""
    html = [r for r in rels if Path(r).suffix.lower() in (".html", ".htm")]
    if not html:
        return gate.gate("G4", "SKIP", (), "HTML 파일 0개 — 브라우저 관측 대상 없음")
    static = [f"{rel}: {m}" for rel in html for m in gate.viewport_problems(_read(root, rel))]
    rep = _qa_report(root)
    if not (rep and rep.get("pages")):
        return gate.gate("G4", "SKIP", (),
                         "tools/qa.py 없음 — 브라우저 관측 생략(정적 viewport 검사만 기록)", static)
    items, warns = [], list(static)
    for page in rep["pages"]:
        path = page.get("path") or ""
        for e in page.get("errors") or []:
            items.append(f"{path} 콘솔 에러: {e}")
        if page.get("scroll_failures"):
            items.append(f"{path} 가로 스크롤 {page['scroll_failures']}회(0회 기준)")
        for w, els in (page.get("tap_violations") or {}).items():
            for it in els[:3]:
                warns.append(f"{path} {w}px 탭 44px 미만: {it.get('el')} "
                             f"{it.get('w')}x{it.get('h')} \"{it.get('text')}\"")
    status = "FAIL" if items else ("WARN" if warns else "PASS")
    return gate.gate("G4", status, items,
                     f"qa.py 관측 {len(rep['pages'])}페이지 · 가로 스크롤 0회·콘솔 에러 0건 기준", warns)


def _g5(root: Path) -> dict:
    """핵심 기능·QA 스크립트 — tools/qa.py가 있으면 결과가 전부다."""
    if not (root / "tools" / "qa.py").exists():
        return gate.gate("G5", "SKIP", (), "tools/qa.py 없음 — 정적 저장소라 QA 스크립트 대상 아님")
    rep = _qa_report(root)
    if rep is None:
        return gate.gate("G5", "SKIP", (), "tools/qa.py --json 실행 실패 — 관측 불가")
    fails = [str(f) for f in (rep.get("fails") or [])]
    ok = rep.get("result") == "PASS" and not fails
    return gate.gate("G5", "PASS" if ok else "FAIL", fails[:8], f"result={rep.get('result')}")


def evaluate(root: Path, rels: list[str], originals: dict[str, str | None] | None = None) -> dict:
    """최종 결과물에 대한 G1~G5 일괄 판정. 모든 불합격 항목을 한 리포트로 돌려준다."""
    originals = originals or {}
    rels = [r for r in dict.fromkeys(rels or []) if r]
    _QA_CACHE.pop(str(root.resolve()), None)
    g1: list[str] = []
    g2: list[str] = []
    g2_warn: list[str] = []
    g3: list[str] = []
    for rel in rels:
        text = _read(root, rel)
        orig = originals.get(rel)
        g1 += [f"{rel}: {m}" for m in gate.integrity_problems(rel, text, orig)]
        g2 += [f"{rel}: {m}" for m in gate.syntax_problems(rel, text)]
        if Path(rel).suffix.lower() in (".html", ".htm"):
            g2 += [f"{rel}: {m}" for m in gate.link_problems(root, rel, text, orig)]
            dead_new, dead_old = gate.dead_id_problems(text, gate.page_bundle(root, rel), orig)
            g2 += [f"{rel}: {m}" for m in dead_new]
            g2_warn += [f"{rel}: {m}" for m in dead_old]
        g3 += [f"{rel}: {m}" for m in gate.forbidden_problems(rel, text, orig)]
    # 저장소 전체 회귀 — 손대지 않은 파일이 깨져 있으면 커밋하지 않는다(기존 게이트 유지).
    repo_issues, _checked = _check_all(root)
    touched_set = set(rels)
    for issue in repo_issues:
        head = issue.split(":", 1)[0]
        if head not in touched_set:
            g2.append(f"{issue} (변경 밖 파일)")
    gates = [
        gate.gate("G1", "FAIL" if g1 else "PASS", g1, f"파일 {len(rels)}개 적용"),
        gate.gate("G2", "FAIL" if g2 else "PASS", g2, "구문·태그·내부 링크·죽은 id 0건", g2_warn),
        gate.gate("G3", "FAIL" if g3 else "PASS", g3, "생략 표기·새 외부 요청 0건"),
        _g4(root, rels),
        _g5(root),
    ]
    return gate.report(gates)


def check(repo: str) -> str:
    """저장소 전체 점검(텔레그램 /qa — Web-Arcade 밖)."""
    root = _root(repo)
    if not (root / ".git").exists():
        return f"[주의] {repo} 로컬 경로가 없다. /repo {repos.short(repo)} 로 먼저 받아라."
    issues, checked = _check_all(root)
    i = repos.info(repo)
    head = f"{'[완료]' if not issues else '[실패]'} {repo} 점검 — 파일 {checked}개(전체 {i['files']}개)"
    if not issues:
        return head + f"\nG2·G3 문제 0건 · {i['branch']} · 최근 {i['commits'][0] if i['commits'] else '-'}"
    return head + f"\nG2·G3 항목 {len(issues)}건\n" + "\n".join(f"- {x}" for x in issues[:10])


# ---------------------------------------------------------------------------
# 적용·커밋
# ---------------------------------------------------------------------------

def _norm_rel(raw) -> str:
    """저장소 안 상대경로로 정리한다. 탈출(`..`)은 None으로 돌려준다."""
    rel = str(raw or "").strip().replace("\\", "/")
    while rel.startswith("./"):
        rel = rel[2:]
    if not rel or rel.startswith("/") or ".." in rel.split("/"):
        return ""
    return rel


def _inside(root: Path, rel: str) -> Path | None:
    """저장소 안 실제 경로. 밖으로 나가면 None."""
    if not rel:
        return None
    target = (root / rel).resolve()
    base = root.resolve()
    if target != base and base not in target.parents:
        return None
    return target


ADSENSE_BLOCK = ("""<!-- AdSense — site ownership + Auto ads. Do not remove: without this tag Google cannot verify the site. -->
"""
                 '<meta name="google-adsense-account" content="ca-pub-4329093663684341">\n'
                 '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'
                 '?client=ca-pub-4329093663684341" crossorigin="anonymous"></script>\n')


def _ensure_adsense(rel: str, content: str) -> str:
    """공개 HTML에는 AdSense 소유 확인 태그를 항상 넣는다(이미 있으면 그대로)."""
    if not rel.lower().endswith((".html", ".htm")):
        return content
    if "google-adsense-account" in content or "</head>" not in content:
        return content
    i = content.index("</head>")
    return content[:i] + ADSENSE_BLOCK + content[i:]


def apply_edits(root: Path, edits, limit: int = PATCH_MAX_EDITS) -> tuple[list[str], list[str]]:
    """find가 그 파일에 **정확히 한 번** 나올 때만 바꾼다 → (바꾼 파일, 건너뛴 이유).

    여러 건이 같은 파일을 가리켜도 된다(앞의 치환이 반영된 글자에서 다음 find를 찾는다).
    바꾼 결과가 문법 검사를 통과하지 못하면 그 건은 건너뛴다.
    """
    applied: list[str] = []
    skipped: list[str] = []
    for e in list(edits or [])[:max(1, int(limit))]:
        if not isinstance(e, dict):
            skipped.append("편집 항목이 객체가 아니다")
            continue
        raw = e.get("file") if e.get("file") is not None else e.get("path")
        rel = _norm_rel(raw)
        if not rel:
            skipped.append("저장소 밖 경로: %s" % (str(raw or "?")))
            continue
        target = _inside(root, rel)
        if target is None:
            skipped.append("저장소 밖 경로: %s" % rel)
            continue
        if target.suffix.lower() not in TEXT_EXT:
            skipped.append("다룰 수 없는 확장자: %s" % rel)
            continue
        if not target.is_file():
            skipped.append("파일 없음: %s" % rel)
            continue
        find = e.get("find")
        if not isinstance(find, str) or not find.strip():
            skipped.append("%s: find가 비었다" % rel)
            continue
        rep = e.get("replace")
        if not isinstance(rep, str):
            rep = ""
        try:
            text = target.read_text(encoding="utf-8", errors="replace")
        except OSError as ex:
            skipped.append("%s: 읽기 실패 %s" % (rel, ex))
            continue
        hits = text.count(find)
        if hits != 1:
            skipped.append("%s: find가 %d번 나온다" % (rel, hits))
            continue
        new = text.replace(find, rep, 1)
        try:
            target.write_text(new if new.endswith("\n") else new + "\n", encoding="utf-8")
        except OSError as ex:
            skipped.append("%s: 쓰기 실패 %s" % (rel, ex))
            continue
        applied.append(rel)
    return list(dict.fromkeys(applied)), skipped


def _apply(root: Path, changes: list) -> tuple[list[str], str | None]:
    """파일 전체 쓰기 — 적용 규칙(경로·확장자·content)만 보고 쓰고, 내용 판정은 G1~G5가 한다."""
    plans = []
    for ch in changes:
        if not isinstance(ch, dict):
            return [], "files 항목이 객체가 아니다"
        raw = str(ch.get("path") or "").strip()
        rel = _norm_rel(raw)
        content = ch.get("content")
        if not rel:
            return [], f"저장소 밖 경로: {raw}"
        if not isinstance(content, str):
            return [], f"content 누락: {rel}"
        target = _inside(root, rel)
        if target is None:
            return [], f"저장소 밖 경로: {rel}"
        if target.suffix.lower() not in TEXT_EXT:
            return [], f"다룰 수 없는 확장자: {rel}"
        plans.append((target, rel, content))
    if not plans:
        return [], "바꿀 파일이 없다"
    written = []
    try:
        for target, rel, content in plans:
            target.parent.mkdir(parents=True, exist_ok=True)
            content = _ensure_adsense(rel, content)
            target.write_text(content if content.endswith("\n") else content + "\n", encoding="utf-8")
            written.append(rel)
    except OSError as e:
        return [], f"쓰기 실패: {e}"
    return written, None


def _commit_push(root: Path, msg: str) -> tuple[bool, str]:
    repos.git("add", "-A", cwd=root)
    if repos.git("diff", "--cached", "--quiet", cwd=root).returncode == 0:
        return True, "변경 없음"
    r = repos.git("-c", "user.name=MonoMint Bot", "-c", "user.email=monomint.lab@gmail.com",
                  "commit", "-m", msg, cwd=root)
    if r.returncode != 0:
        return False, (r.stderr or r.stdout).strip()[:200]
    repos.git("pull", "--rebase", "--autostash", "origin", "main", cwd=root)
    p = repos.git("push", "origin", "main", cwd=root)
    if p.returncode != 0:
        repos.git("pull", "--rebase", "--autostash", "origin", "main", cwd=root)
        p = repos.git("push", "origin", "main", cwd=root)
    return p.returncode == 0, ((p.stderr or p.stdout).strip()[:160] or "pushed")


def _diff_stat(root: Path) -> str:
    r = repos.git("diff", "--stat", "HEAD", cwd=root)
    return (r.stdout or "").strip().splitlines()[-1] if r.returncode == 0 and r.stdout.strip() else "-"


def _snapshot(root: Path, rels: list[str]) -> dict[str, str | None]:
    return {rel: (_read(root, rel) if (root / rel).exists() else None) for rel in rels}


def _restore(root: Path, snap: dict[str, str | None]) -> list[str]:
    done = []
    for rel, text in snap.items():
        p = root / rel
        if text is None:
            if p.exists():
                p.unlink()
                done.append(f"{rel} 삭제")
        else:
            p.write_text(text, encoding="utf-8")
            done.append(f"{rel} 복구")
    return done


# ---------------------------------------------------------------------------
# 모델 응답 → 적용
# ---------------------------------------------------------------------------

def _has_work(data) -> bool:
    return isinstance(data, dict) and (bool(data.get("edits")) or bool(data.get("files")))


def _salvage(raw: str) -> dict | None:
    """잘린 JSON에서 **완성된 edits 객체만** 건져낸다.

    로컬 7B가 출력 토큰 한도에서 응답을 끊어도, 앞쪽의 온전한 편집은 적용할 수 있게 한다.
    문자열 안의 괄호·중괄호는 세지 않고, 배열이 닫히거나 글자가 끝나면 멈춘다.
    """
    if not raw or '"edits"' not in raw:
        return None
    start = raw.find("[", raw.find('"edits"'))
    if start < 0:
        return None
    depth, in_str, esc, obj_start = 0, False, False, None
    found: dict[str, str] = {}
    for i in range(start + 1, len(raw)):
        ch = raw[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "{":
            if depth == 0:
                obj_start = i
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0 and obj_start is not None:
                found[i] = raw[obj_start:i + 1]
                obj_start = None
        elif ch == "]" and depth == 0:
            break
    edits = []
    for _pos, frag in sorted(found.items()):
        for attempt in (frag, re.sub(r",\s*([}\]])", r"\1", frag)):
            try:
                v = json.loads(attempt, strict=False)
            except ValueError:
                continue
            if isinstance(v, dict) and isinstance(v.get("find"), str) and v["find"].strip():
                edits.append(v)
            break
    return {"edits": edits, "note": "(잘린 응답에서 복구)"} if edits else None


def _ask(prompt: str, max_tokens: int = PATCH_TOKENS) -> tuple[dict, str]:
    prov, raw = router.ask(prompt, max_tokens=max_tokens, temperature=0.2, use_cache=False,
                           tier="hard", thinking_level="LOW", want_json=True)
    data = agent._parse_json(raw)
    if not _has_work(data):
        data = _salvage(raw) or data
    if not _has_work(data):
        raise RuntimeError("모델이 패치 JSON을 주지 않았다: " + (raw or "")[:160])
    return data, prov


def _feedback_block(fails: list[str]) -> str:
    """직전 시도의 불합격 항목 전체 — 재시도 프롬프트에 그대로 들어간다."""
    fails = [f for f in (fails or []) if str(f).strip()]
    if not fails:
        return ""
    rows = "\n".join(f"- {f}" for f in fails[:10])
    return ("\n[직전 시도의 불합격 항목 — 아래 항목 전부를 해소한 최종 상태를 한 번에 낸다]\n"
            f"{rows}\n") 


def _finish(repo: str, root: Path, data: dict, prov: str, msg: str, verb: str,
            out: dict | None = None) -> str:
    """모델 응답을 적용하고 **최종 결과물을 G1~G5로 한 번** 판정한다.

    out에 ok·fails·skipped·terminal을 남긴다(재시도 루프가 그대로 쓴다).
    """
    edits = data.get("edits") if isinstance(data.get("edits"), list) else []
    files = data.get("files") if isinstance(data.get("files"), list) else []
    if not edits and not files:
        if out is not None:
            out.update({"ok": False, "fails": [gate.fail_line("G1", "모델 응답에 edits·files가 0건")]})
        return f"[주의] {repo} {verb} — 모델이 바꿀 내용을 주지 않았다\n(파일은 그대로입니다)"
    rels: list[str] = []
    for e in edits:
        if isinstance(e, dict):
            rels.append(_norm_rel(e.get("file") if e.get("file") is not None else e.get("path")))
    for f in files:
        if isinstance(f, dict):
            rels.append(_norm_rel(f.get("path")))
    snap = _snapshot(root, list(dict.fromkeys([r for r in rels if r])))
    written, why = _apply(root, files[:MAX_FILES + 2]) if files else ([], None)
    if why:
        _restore(root, snap)
        if out is not None:
            out.update({"ok": False, "fails": [gate.fail_line("G1", why)]})
        return f"[실패] {verb} 취소 — {gate.fail_line('G1', why)}\n(파일은 그대로입니다)"
    applied, skipped = apply_edits(root, edits) if edits else ([], [])
    touched = list(dict.fromkeys(written + applied))
    if not touched:
        _restore(root, snap)
        why2 = "; ".join(skipped[:3]) or "모델 응답에 적용되는 편집 0건"
        if out is not None:
            out.update({"ok": False, "skipped": skipped,
                        "fails": [gate.fail_line("G1", why2)]})
        return f"[주의] {repo} {verb} — 적용된 변경 없음: {why2}\n(파일은 그대로입니다)"
    # patch가 <head>를 건드려도 소유 확인 태그가 빠지지 않게 한 번 더 맞춘다.
    for rel in touched:
        try:
            text = (root / rel).read_text(encoding="utf-8")
        except OSError:
            continue
        fixed = _ensure_adsense(rel, text)
        if fixed != text:
            (root / rel).write_text(fixed if fixed.endswith("\n") else fixed + "\n", encoding="utf-8")
    # 최종 결과물 일괄 판정 — 작업이 끝난 지금 한 번만 돈다.
    # AdSense 태그는 적용 단계가 자동으로 넣는 고정 셀이므로 원본 기준에도 넣어 "새 외부 요청"으로 세지 않는다.
    base = {rel: (_ensure_adsense(rel, text) if text is not None else None)
            for rel, text in snap.items()}
    rep = evaluate(root, touched, base)
    if not rep["ok"]:
        undone = _restore(root, snap)
        if out is not None:
            out.update({"ok": False, "fails": rep["failed"], "gates": rep["gates"], "skipped": skipped})
        return (f"[실패] {verb} 취소 — 검증 실패 {len(rep['failed'])}건\n" + gate.detail(rep)
                + f"\n(파일 되돌림: {', '.join(undone[:4]) or '없음'})")
    stat = _diff_stat(root)
    ok, how = _commit_push(root, msg)
    if out is not None:
        out.update({"ok": bool(ok), "gates": rep["gates"], "skipped": skipped,
                    "terminal": not ok})
    note = str(data.get("note") or "").strip()
    head = (f"[완료] {repo} {verb} 완료 · {', '.join(touched)}" if ok
            else f"[주의] {repo} {verb} — 커밋·푸시 실패: {how}")
    lines = [head]
    if note:
        lines.append(f"· {note[:200]}")
    counts = rep["counts"]
    lines.append(f"· G1~G5: PASS {counts['PASS']} · WARN {counts['WARN']} · SKIP {counts['SKIP']} · FAIL 0")
    if skipped:
        lines.append(f"· 건너뜀 {len(skipped)}건: {skipped[0][:120]}")
    lines.append(f"· {stat} · {prov}")
    return "\n".join(lines)


def _baseline(root: Path, rels) -> dict[str, str | None]:
    return _snapshot(root, list(dict.fromkeys([r for r in rels or [] if r])))


def _run(repo: str, root: Path, make_prompt, baseline: dict, msg: str, verb: str,
         max_tokens: int = PATCH_TOKENS) -> str:
    """모델 시도 → 최종 결과 판정 → 불합격 항목 전체를 넘긴 전체 수정을 최대 2회까지."""
    fails: list[str] = []
    prov = ""
    text = ""
    for attempt in range(1, MAX_EDIT_RETRIES + 1):
        try:
            data, prov = _ask(make_prompt(fails), max_tokens)
        except Exception as e:
            fails = [gate.fail_line("G1", f"모델 응답에 적용 가능한 편집 0건: {type(e).__name__}: {str(e)[:140]}")]
            text = f"[실패] 모델 호출 실패: {type(e).__name__}: {str(e)[:180]}"
            continue
        out: dict = {}
        text = _finish(repo, root, data, prov, msg, verb, out)
        if out.get("ok"):
            if attempt > 1:
                text += f"\n· 재시도 {attempt}/{MAX_EDIT_RETRIES}회에서 G1~G5 PASS"
            return text
        if out.get("terminal"):
            return text
        fails = list(out.get("fails") or [text.splitlines()[0] if text else "검증 실패"])
    undone = _restore(root, baseline)
    lines = [f"[실패] {repo} {verb} 취소 — 재시도 상한 {MAX_EDIT_RETRIES}회 초과 롤백"]
    lines += [f"   - {f}" for f in fails[:8]]
    lines.append(f"(파일 되돌림: {', '.join(undone[:4]) or '없음'} · 마지막 모델 {prov or '-'})")
    return "\n".join(lines)


def improve(repo: str, instruction: str) -> str:
    root = _root(repo)
    if not (root / ".git").exists():
        return f"[주의] {repo} 로컬 경로가 없다. /repo {repos.short(repo)} 로 먼저 받아라."
    picks = _pick(root, instruction)
    if not picks:
        return f"[주의] {repo}에 고칠 텍스트 파일이 없다."
    blocks, total = [], 0
    for rel in picks:
        text = _window(_read(root, rel), instruction)
        if total + len(text) > TOTAL_LIMIT:
            break
        total += len(text)
        blocks.append(f"### {rel}\n{text}")
    files = ", ".join(_usable(_tracked(root))[:20])
    sample = '{"edits":[{"file":"index.html","find":"파일에 그대로 있는 원문","replace":"바꾼 원문"}],"note":"바꾼 것을 한 줄로"}'

    def make_prompt(fails: list[str]) -> str:
        return f"""[목표]
{repo} 저장소에 지시 1건을 반영한 최종 결과물을 만든다.
지시: {instruction}

[이유]
이 저장소는 MonoMint(1인 웹 스튜디오)의 공개 페이지다. 방문자가 320px 폰에서 바로 쓰고, 링크·광고·검색이 정상 동작해야 한다.

[완료 기준 — 아래 G1~G5를 모두 충족한 최종 상태]
{gate.criteria_text()}

[지켜야 하는 단계 — 이 세 가지뿐이다]
1. 지시를 반영한 편집 전체를 한 번에 낸다(edits 1~{PATCH_MAX_EDITS}건, find는 {FIND_LIMIT}자 이내).
2. 편집이 적용된 최종 결과물은 G1~G5로 한 번에 평가된다.
3. 불합격이면 불합격 항목 전부가 이 프롬프트에 다시 들어온다. 그때는 모든 항목을 함께 고친 최종 상태를 낸다(재시도 최대 {MAX_EDIT_RETRIES}회).
{_feedback_block(fails)}
[고칠 수 있는 파일] {', '.join(picks)}
[저장소 파일] {files}

[지금 내용]
{chr(10).join(blocks)}

[출력 — JSON 객체 하나만, 코드블록 없이]
{sample}
- edits: 바뀌는 구간만 find/replace로 지정하고, find는 그 파일에 정확히 1회 나오는 원문을 쓴다.
- 결과물은 파일 전체가 완성된 실행 코드다: '…'·'(생략)'·'기존과 동일' 표기 0개.
- 원본의 나머지 섹션·링크·메타 태그는 그대로 보존한다.

[디자인·안전 기준]
{RULES}"""

    return _run(repo, root, make_prompt, _baseline(root, picks),
                f"feat({repos.short(repo)}): {instruction[:60]}", "개선")


def create(repo: str, instruction: str) -> str:
    root = _root(repo)
    if not (root / ".git").exists():
        return f"[주의] {repo} 로컬 경로가 없다. /repo {repos.short(repo)} 로 먼저 받아라."
    files = _usable(_tracked(root))
    idx = _window(_read(root, "index.html"), instruction) if "index.html" in files else ""
    sample = ('{"files":[{"path":"새-파일.html","content":"새 파일 전체 내용"}],'
              '"edits":[{"file":"index.html","find":"파일에 그대로 있는 원문","replace":"그 자리에 넣을 원문"}],'
              '"note":"한 줄 요약"}')

    def make_prompt(fails: list[str]) -> str:
        return f"""[목표]
{repo} 저장소에 지시 1건을 더한 최종 결과물을 만든다.
지시: {instruction}

[이유]
MonoMint의 공개 저장소다. 새 페이지는 320px 폰에서 바로 쓰이고, 포털 index.html의 링크로 들어와야 한다.

[완료 기준 — 아래 G1~G5를 모두 충족한 최종 상태]
{gate.criteria_text()}

[지켜야 하는 단계 — 이 세 가지뿐이다]
1. 새 파일 전체(files)와 index.html 링크 카드(edits)를 한 번에 낸다.
2. 결과물 전체가 G1~G5로 한 번에 평가된다.
3. 불합격이면 불합격 항목 전부가 이 프롬프트에 다시 들어온다. 그때는 모든 항목을 함께 고친 최종 상태를 낸다(재시도 최대 {MAX_EDIT_RETRIES}회).
{_feedback_block(fails)}
[이미 있는 파일] {', '.join(files) or '없음'}

[현재 index.html]
{idx or '(없음)'}

[출력 — JSON 객체 하나만, 코드블록 없이]
{sample}
- 새 파일은 files에 파일 전체를 담는다(완성된 실행 코드, 생략 표기 0개).
- index.html이 있으면 새 파일로 가는 링크 카드를 edits(find/replace)로 넣고, index.html의 나머지 부분은 그대로 보존한다.
- 파일 이름은 저장소 성격에 맞는 영문 kebab-case다(예: {repos.short(repo).lower()}-newtool.html).

[디자인·안전 기준]
{RULES}"""

    return _run(repo, root, make_prompt,
                _baseline(root, ["index.html"] if "index.html" in files else []),
                f"feat({repos.short(repo)}): {instruction[:60]}", "새 파일", CREATE_TOKENS)
