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

    improve(repo, 지시)   기존 파일 수정 → 검사 → git diff → commit·push
    create(repo, 지시)    새 파일(필요하면 index.html 연결) → 같은 절차
    check(repo)           손대지 않고 저장소 전체 문법·구조만 점검(텔레그램 /qa)
"""

from __future__ import annotations


import json
import os
import re
from pathlib import Path

from tools.monomint import agent, repos, router

TEXT_EXT = {".html", ".htm", ".css", ".js", ".json", ".md", ".py", ".txt", ".xml", ".yml", ".yaml"}
FILE_LIMIT = 12000       # 프롬프트에 넣는 파일 1개 최대 글자
EXCERPT_HEAD = 3500      # 긴 파일에서 앞부분(doctype·head)으로 남기는 글자
TOTAL_LIMIT = 26000      # 파일 여러 개를 넣을 때 합계 한도
MAX_FILES = 4
SKIP = ("node_modules/", "package-lock.json", "tools/monomint/")   # 봇 자신은 건드리지 않는다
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

RULES = """1. UI 문구는 한국어. 짧고 직설적으로. 과장·감탄·마케팅 형용사 금지.
2. 색은 딥 차콜(#060809 계열) 바탕에 민트(#38f2c7) 하나. 라이트 모드·유리효과·큰 그림자 금지.
3. 외부 요청 0. 웹폰트·CDN·외부 이미지·fetch·import 금지. 그림은 CSS나 인라인 SVG로 그린다.
4. 320px에서 가로 스크롤 0. 누를 수 있는 것은 모두 44×44px 이상.
5. 콘솔 에러 0. 모든 querySelector 결과를 null 체크하고, 선언하지 않은 변수를 쓰지 않는다.
6. 기록은 localStorage 키 하나에 JSON으로만. 서버 전송·쿠키 금지.
7. find에는 그 파일에 실제로 있는 글자를 그대로 쓴다(공백·들여쓰기·따옴표 포함).
   파일 전체를 다시 쓰지 말고, 생략 표시(...)나 말줄임으로 줄이지 않는다.
8. '…(앞부분·뒷부분 생략)' 같은 표시는 파일에 없는 안내다. find·content에 넣지 않는다."""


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
    """파일 하나의 문법·구조. 문제가 있으면 이유 한 줄, 없으면 None."""
    ext = Path(rel).suffix.lower()
    if not (text or "").strip():
        return "내용이 비었다"
    if ext == ".py":
        try:
            compile(text, rel, "exec")
        except SyntaxError as e:
            return f"파이썬 문법 오류 {e.lineno}행: {e.msg}"
    elif ext in (".html", ".htm"):
        for marker in ("기존과 동일", "본문 내용은 기존", "내용 생략", "코드 생략", "…(생략)", "...(생략)", "<!-- (본문"):
            if marker in text:
                return f"생략 주석 발견: {marker}"
        low = text.lower()
        if "<" not in text:
            return None   # 검색엔진 확인 토큰 파일처럼 태그가 없는 .html은 그대로 둔다
        if "<html" not in low and "<!doctype" not in low:
            return "html 태그가 없다"
        if "<html" in low and "</html>" not in low:
            return "</html> 누락"
        for tag in ("script", "style", "svg", "body"):
            if low.count(f"<{tag}") != low.count(f"</{tag}>"):
                return f"<{tag}> 짝이 맞지 않는다"
        if text.lstrip().startswith("```"):
            return "코드펜스가 남아 있다(파일이 ```로 시작)"
    elif ext == ".js":
        for a, b in (("{", "}"), ("(", ")"), ("[", "]")):
            if text.count(a) != text.count(b):
                return f"{a}{b} 짝이 맞지 않는다"
    elif ext == ".css":
        if text.count("{") != text.count("}"):
            return "중괄호 짝이 맞지 않는다"
    elif ext == ".json":
        try:
            json.loads(text)
        except ValueError as e:
            return f"JSON 오류: {e}"
    return None


def _check_all(root: Path) -> tuple[list[str], int]:
    issues, checked = [], 0
    for rel in _usable(_tracked(root)):
        text = _read(root, rel)
        if len(text) > 400_000:
            continue
        checked += 1
        err = check_content(rel, text)
        if err:
            issues.append(f"{rel}: {err}")
    return issues, checked


def check(repo: str) -> str:
    """저장소 전체 점검(텔레그램 /qa — Web-Arcade 밖)."""
    root = _root(repo)
    if not (root / ".git").exists():
        return f"⚠️ {repo} 로컬 경로가 없다. /repo {repos.short(repo)} 로 먼저 받아라."
    issues, checked = _check_all(root)
    i = repos.info(repo)
    head = f"{'✅' if not issues else '❌'} {repo} 점검 — 파일 {checked}개(전체 {i['files']}개)"
    if not issues:
        return head + f"\n문법·구조 문제 없음 · {i['branch']} · 최근 {i['commits'][0] if i['commits'] else '-'}"
    return head + "\n" + "\n".join(f"- {x}" for x in issues[:10])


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
        err = check_content(rel, new)
        if err:
            skipped.append("%s: %s" % (rel, err))
            continue
        try:
            target.write_text(new if new.endswith("\n") else new + "\n", encoding="utf-8")
        except OSError as ex:
            skipped.append("%s: 쓰기 실패 %s" % (rel, ex))
            continue
        applied.append(rel)
    return list(dict.fromkeys(applied)), skipped


def _apply(root: Path, changes: list) -> tuple[list[str], str | None]:
    """검증을 먼저 하고, 통과하면 쓴다. 하나라도 실패하면 아무것도 쓰지 않는다."""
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
        if target.is_file():
            try:
                orig_text = target.read_text(encoding="utf-8")
                if len(orig_text) > 1000 and len(content) < len(orig_text) * 0.6:
                    return [], f"{rel}: 파일 크기 급감 ({len(orig_text)} -> {len(content)})"
                if "<main" in orig_text and "<main" not in content:
                    return [], f"{rel}: <main> 태그 누락"
                if 'class="card"' in orig_text and 'class="card"' not in content:
                    return [], f"{rel}: 카드 컴포넌트 누락"
            except Exception:
                pass
        err = check_content(rel, content)
        if err:
            return [], f"{rel}: {err}"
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


def _finish(repo: str, root: Path, data: dict, prov: str, msg: str, verb: str) -> str:
    """모델 응답을 적용한다 — `edits`(find/replace, 기본) 또는 `files`(하위 호환·새 파일)."""
    edits = data.get("edits") if isinstance(data.get("edits"), list) else []
    files = data.get("files") if isinstance(data.get("files"), list) else []
    if not edits and not files:
        return f"⚠️ {repo} {verb} — 모델이 바꿀 내용을 주지 않았다\n(파일은 그대로입니다)"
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
        return f"❌ {verb} 취소 — {why}\n(파일은 그대로입니다)"
    applied, skipped = apply_edits(root, edits) if edits else ([], [])
    touched = list(dict.fromkeys(written + applied))
    if not touched:
        _restore(root, snap)
        why2 = "; ".join(skipped[:2]) or "모델이 쓸 만한 패치를 주지 않았다"
        return f"⚠️ {repo} {verb} — 적용된 변경 없음: {why2}\n(파일은 그대로입니다)"
    # patch가 <head>를 건드려도 소유 확인 태그가 빠지지 않게 한 번 더 맞춘다.
    for rel in touched:
        try:
            text = (root / rel).read_text(encoding="utf-8")
        except OSError:
            continue
        fixed = _ensure_adsense(rel, text)
        if fixed != text:
            (root / rel).write_text(fixed if fixed.endswith("\n") else fixed + "\n", encoding="utf-8")
    # 적용 뒤 저장소 전체 문법·구조 검증 — 하나라도 깨졌으면 커밋하지 않고 되돌린다.
    issues, _checked = _check_all(root)
    if issues:
        undone = _restore(root, snap)
        return (f"❌ {verb} 취소 — 적용 뒤 점검 실패: {issues[0]}\n"
                f"(파일 되돌림: {', '.join(undone[:4]) or '없음'})")
    stat = _diff_stat(root)
    ok, how = _commit_push(root, msg)
    note = str(data.get("note") or "").strip()
    head = (f"✅ {repo} {verb} 완료 · {', '.join(touched)}" if ok
            else f"⚠️ {repo} {verb} — 커밋·푸시 실패: {how}")
    lines = [head]
    if note:
        lines.append(f"· {note[:200]}")
    if skipped:
        lines.append(f"· 건너뜀 {len(skipped)}건: {skipped[0][:120]}")
    lines.append(f"· {stat} · {prov}")
    return "\n".join(lines)


def improve(repo: str, instruction: str) -> str:
    root = _root(repo)
    if not (root / ".git").exists():
        return f"⚠️ {repo} 로컬 경로가 없다. /repo {repos.short(repo)} 로 먼저 받아라."
    picks = _pick(root, instruction)
    if not picks:
        return f"⚠️ {repo}에 고칠 텍스트 파일이 없다."
    blocks, total = [], 0
    for rel in picks:
        text = _window(_read(root, rel), instruction)
        if total + len(text) > TOTAL_LIMIT:
            break
        total += len(text)
        blocks.append(f"### {rel}\n{text}")
    files = ", ".join(_usable(_tracked(root))[:20])
    prompt = f"""[역할]
너는 MonoMint(1인 웹 스튜디오)의 저장소 편집 담당이다. 아래 저장소에서 지시 하나만 반영하는 **작은 패치**를 만든다.

[저장소] {repo} (파일: {files})
[지시]
{instruction}

[지금 내용]
{chr(10).join(blocks)}

[출력 — JSON 객체 하나만, 코드블록 없이]
{{"edits":[{{"file":"{picks[0]}","find":"파일에 그대로 있는 원문","replace":"바꾼 원문"}}],"note":"무엇을 바꿨는지 한 줄"}}

[규칙 — 하나라도 어기면 그 항목은 적용되지 않는다]
1. edits는 1~3개. find는 그 파일에 **정확히 한 번** 나오는 {FIND_LIMIT}자 이내 문자열이어야 한다.
2. 파일 전체를 다시 쓰지 마라. 바꾸는 줄만 find/replace로 지정한다(생략·말줄임 금지).
3. 고칠 수 있는 파일은 {', '.join(picks)} 뿐이다. 새 파일은 만들지 않는다.
4. 지시와 관계없는 부분은 그대로 둔다.

[규칙 — 디자인·안전]
{RULES}"""
    try:
        data, prov = _ask(prompt)
    except Exception as e:
        return f"⚠️ 모델 호출 실패: {type(e).__name__}: {str(e)[:180]}"
    return _finish(repo, root, data, prov, f"feat({repos.short(repo)}): {instruction[:60]}", "개선")


def create(repo: str, instruction: str) -> str:
    root = _root(repo)
    if not (root / ".git").exists():
        return f"⚠️ {repo} 로컬 경로가 없다. /repo {repos.short(repo)} 로 먼저 받아라."
    files = _usable(_tracked(root))
    idx = _window(_read(root, "index.html"), instruction) if "index.html" in files else ""
    prompt = f"""[역할]
너는 MonoMint(1인 웹 스튜디오)의 제작 담당이다. 아래 저장소에 무엇을 더할지 지시 하나만 반영한다.

[저장소] {repo}
[이미 있는 파일] {', '.join(files) or '없음'}
[지시]
{instruction}

[현재 index.html]
{idx or '(없음)'}

[출력 — JSON 객체 하나만, 코드블록 없이]
{{"files":[{{"path":"새-파일.html","content":"새 파일 전체 내용"}}],"edits":[{{"file":"index.html","find":"파일에 그대로 있는 원문","replace":"그 자리에 넣을 원문"}}],"note":"한 줄 요약"}}
- 새 파일은 files에만 담는다(파일 전체, 생략 금지).
- index.html이 있으면 새 파일로 가는 링크 카드는 **edits(find/replace)** 로만 넣는다. index.html 전체를 다시 출력하지 않는다.
- 파일 이름은 저장소 성격에 맞는 영문 kebab-case (예: {repos.short(repo).lower()}-newtool.html).

[규칙 — 디자인·안전]
{RULES}"""
    try:
        data, prov = _ask(prompt, max_tokens=CREATE_TOKENS)
    except Exception as e:
        return f"⚠️ 모델 호출 실패: {type(e).__name__}: {str(e)[:180]}"
    return _finish(repo, root, data, prov, f"feat({repos.short(repo)}): {instruction[:60]}", "새 파일")
