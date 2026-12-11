"""Web-Arcade 밖 저장소(Monomint.Tools·ReviewReply·ClipBrief·루트 포털)의 파일을
무료 모델로 고치고, 문법을 확인한 뒤 커밋·푸시한다.

`agent.py`는 Web-Arcade의 앱 템플릿(`apps/{slug}/` 4개 파일·qa.py 등록)에 맞춰져 있어
그 밖 저장소에는 쓸 수 없다. 여기서는 저장소 안의 **이미 있는 텍스트 파일 전체 내용**을
모델이 다시 쓰게 하고, 아래를 통과한 것만 남긴다.

    python  compile()        .html  <html>/<script>/<style> 짝, 코드펜스 없음
    .js     괄호 짝            .css  중괄호 짝        .json json.loads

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
TOTAL_LIMIT = 26000      # 파일 여러 개를 넣을 때 합계 한도
MAX_FILES = 4
SKIP = ("node_modules/", "package-lock.json", "tools/monomint/")   # 봇 자신은 건드리지 않는다

RULES = """1. UI 문구는 한국어. 짧고 직설적으로. 과장·감탄·마케팅 형용사 금지.
2. 색은 딥 차콜(#060809 계열) 바탕에 민트(#38f2c7) 하나. 라이트 모드·유리효과·큰 그림자 금지.
3. 외부 요청 0. 웹폰트·CDN·외부 이미지·fetch·import 금지. 그림은 CSS나 인라인 SVG로 그린다.
4. 320px에서 가로 스크롤 0. 누를 수 있는 것은 모두 44×44px 이상.
5. 콘솔 에러 0. 모든 querySelector 결과를 null 체크하고, 선언하지 않은 변수를 쓰지 않는다.
6. 기록은 localStorage 키 하나에 JSON으로만. 서버 전송·쿠키 금지.
7. 파일 전체를 출력한다. 생략 표시(...)·주석으로 줄을 줄이지 않는다."""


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
        target = (root / rel).resolve()
        if root.resolve() not in target.parents:
            return [], f"저장소 밖 경로: {rel}"
        if target.suffix.lower() not in TEXT_EXT:
            return [], f"다룰 수 없는 확장자: {rel}"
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


def _ask(prompt: str) -> tuple[dict, str]:
    prov, raw = router.ask(prompt, max_tokens=8000, temperature=0.2, use_cache=False,
                           tier="hard", thinking_level="LOW")
    data = agent._parse_json(raw)
    if not isinstance(data, dict) or not isinstance(data.get("files"), list) or not data["files"]:
        raise RuntimeError("모델이 파일 JSON을 주지 않았다: " + (raw or "")[:160])
    return data, prov


def _finish(repo: str, root: Path, data: dict, prov: str, msg: str, verb: str) -> str:
    changes = data["files"][:MAX_FILES + 2]
    rels = [_norm_rel(c.get("path")) for c in changes if isinstance(c, dict)]
    snap = _snapshot(root, [r for r in rels if r])
    written, why = _apply(root, changes)
    if why:
        _restore(root, snap)
        return f"❌ {verb} 취소 — {why}\n(파일은 그대로입니다)"
    # 적용 뒤 저장소 전체 문법·구조 검증 — 하나라도 깨졌으면 커밋하지 않고 되돌린다.
    issues, _checked = _check_all(root)
    if issues:
        undone = _restore(root, snap)
        return (f"❌ {verb} 취소 — 적용 뒤 점검 실패: {issues[0]}\n"
                f"(파일 되돌림: {', '.join(undone[:4]) or '없음'})")
    stat = _diff_stat(root)
    ok, how = _commit_push(root, msg)
    note = str(data.get("note") or "").strip()
    head = (f"✅ {repo} {verb} 완료 · {', '.join(written)}" if ok
            else f"⚠️ {repo} {verb} — 커밋·푸시 실패: {how}")
    lines = [head]
    if note:
        lines.append(f"· {note[:200]}")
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
        text = _clip(_read(root, rel))
        if total + len(text) > TOTAL_LIMIT:
            break
        total += len(text)
        blocks.append(f"### {rel}\n{text}")
    files = ", ".join(_usable(_tracked(root))[:20])
    prompt = f"""[역할]
너는 MonoMint(1인 웹 스튜디오)의 저장소 편집 담당이다. 아래 저장소에서 지시 하나만 반영한다.

[저장소] {repo} (파일: {files})
[지시]
{instruction}

[지금 내용]
{chr(10).join(blocks)}

[출력 — JSON 하나만, 코드블록 없이]
{{"files":[{{"path":"{picks[0]}","content":"고친 파일 전체 내용"}}],"note":"무엇을 바꿨는지 한 줄"}}
- content는 생략·말줄임 없이 파일 전체다. 바꾸지 않은 파일은 넣지 않는다.
- 새 파일은 만들지 않는다(위 파일 경로만).
- 지시와 관계없는 부분은 그대로 둔다.

[규칙]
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
    idx = _clip(_read(root, "index.html")) if "index.html" in files else ""
    prompt = f"""[역할]
너는 MonoMint(1인 웹 스튜디오)의 제작 담당이다. 아래 저장소에 무엇을 더할지 지시 하나만 반영한다.

[저장소] {repo}
[이미 있는 파일] {', '.join(files) or '없음'}
[지시]
{instruction}

[현재 index.html]
{idx or '(없음)'}

[출력 — JSON 하나만, 코드블록 없이]
{{"files":[{{"path":"새-파일.html","content":"파일 전체 내용"}},{{"path":"index.html","content":"새 항목을 연결한 index.html 전체"}}],"note":"한 줄 요약"}}
- 저장소 성격에 맞는 파일 이름(영문 kebab-case, 예: {repos.short(repo).lower()}-newtool.html).
- index.html이 있으면 새 파일로 가는 링크 카드를 함께 넣어 index.html 전체를 같이 출력한다.
- 파일 전체를 쓴다. 생략 금지.

[규칙]
{RULES}"""
    try:
        data, prov = _ask(prompt)
    except Exception as e:
        return f"⚠️ 모델 호출 실패: {type(e).__name__}: {str(e)[:180]}"
    return _finish(repo, root, data, prov, f"feat({repos.short(repo)}): {instruction[:60]}", "새 파일")
