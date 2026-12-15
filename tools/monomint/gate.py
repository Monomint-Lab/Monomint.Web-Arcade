"""검증 기준표(G1~G5) — 합격·불합격을 다섯 기준으로 나눠 판정한다.

판정은 **작업이 끝난 최종 결과물에 대해 한 번** 돌린다. 실패는 전부 모아
`[검증 실패 · G2 JS·HTML 구문] 파일: 사유` 형식으로 남기고, 그 목록 전체를
모델에 한 번에 넘겨 전체를 고친다(재시도 최대 2회).

    G1 편집·무결성        편집 적용(정확히 1회 일치) · 0자 아님 · 원본 대비 60% 이상 · 구조 유지
    G2 JS·HTML 구문       태그 1쌍 이상 · <script>/<style>/<svg> 개수 동일 · .js/.css/.json 문법 · 내부 링크 대상
                          · 새로 생긴 버튼·입력·출력 id가 JS·CSS·문서에서 한 번도 안 불리면 차단(죽은 id)
    G3 금지문구·생략·급감 생략 표기 0건 · 파일 시작 코드펜스 0건 · 원본에 없던 외부 요청 0건
    G4 레이아웃·콘솔·탭44px 320/390px 가로 스크롤 0px · 콘솔 에러 0건 · 누를 요소 44px 이상
    G5 핵심 기능·QA 스크립트 tools/qa.py result=PASS · fails 0건 (없으면 SKIP + 사유)

이 모듈은 agent.py·repo_agent.py가 함께 쓴다(순환 import 없음).
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

# ---------------------------------------------------------------------------
# 기준표 — 판정은 이 다섯 줄이 전부다
# ---------------------------------------------------------------------------

GATES = (
    ("G1", "편집·무결성",
     "편집이 대상 파일에 정확히 1회 일치해 적용되고, 파일이 0자가 아니며, 원본 대비 60% 이상이고, "
     "원본에 있던 <main>·class=\"card\"·</html>가 그대로 남아 있다"),
    ("G2", "JS·HTML 구문",
     "<html>/<head>/<body>/</html> 각 1쌍 이상, <script>/<style>/<svg>/<body> 열고 닫는 개수 동일, "
     "<script> 본문과 .js 파일이 node --check 0건 오류, 한 페이지의 인라인 <script>끼리 전역 선언 충돌 0건, "
     "HTML id 중복 0건, .css 중괄호 개수 동일, .json json.loads 통과, 내부 href 대상 파일이 저장소에 존재, "
     "새로 생긴 버튼·입력·출력 id가 JS·CSS·HTML 어느 곳에서도 참조되지 않으면 0건(죽은 id)"),
    ("G3", "금지문구·생략·급감",
     "'기존과 동일'·'내용 생략'·'…(생략)'·'<!-- (본문' 0건, 파일 시작 ``` 0건, "
     "원본에 없던 외부 요청(script src·link href·img src·url()·fetch·import의 http(s)) 0건, "
     "원본에 없던 법률·세금·금액·통계·시점(이번 주·최신·2026년 등) 문구와 검색 키워드 나열 0건"),
    ("G4", "레이아웃·콘솔·탭44px",
     "320px·390px에서 가로 스크롤 0px, 콘솔 에러 0건, 누를 수 있는 요소(a·button·summary·[role=button])의 "
     "너비와 높이 각각 44px 이상, <meta name=\"viewport\"> 1개"),
    ("G5", "핵심 기능·QA 스크립트",
     "저장소에 tools/qa.py가 있으면 `python3 tools/qa.py --json`의 result가 PASS이고 fails 0건. "
     "없으면 SKIP(사유를 기록한다)"),
)
GATE_NAME = {gid: name for gid, name, _cond in GATES}
GATE_ORDER = tuple(gid for gid, _name, _cond in GATES)
STATUSES = ("PASS", "WARN", "FAIL", "SKIP")

# 과장·말줄임·코드펜스 — G3
OMIT_MARKERS = ("기존과 동일", "본문 내용은 기존", "내용 생략", "코드 생략", "…(생략)", "...(생략)",
                "<!-- (본문", "…(이하 생략)", "(앞부분 생략)", "(뒷부분 생략)", "이하 생략")

EXTERNAL_TAG = re.compile(r"<(script|link|img|iframe|source)\b[^>]*>", re.I)
ATTR_URL = re.compile(r"\b(src|href)\s*=\s*[\"']([^\"']+)[\"']", re.I)
CSS_URL = re.compile(r"url\(\s*[\"']?(https?://[^)\"']+)", re.I)
JS_REMOTE = re.compile(r"\b(?:fetch|import)\s*\(\s*[\"']https?://", re.I)
SCRIPT_BLOCK = re.compile(r"<script\b(?![^>]*\bsrc\s*=)([^>]*)>(.*?)</script>", re.I | re.S)
HREF = re.compile(r"\bhref\s*=\s*[\"']([^\"']+)[\"']", re.I)
# `data-id=`·`aria-id=` 같은 다른 속성은 id가 아니다 — 앞 글자가 단어·하이픈이면 제외.
ID_ATTR = re.compile(r"(?<![\w:-])id\s*=\s*[\"']([^\"']+)[\"']", re.I)
SCRIPT_ANY = re.compile(r"<script\b[^>]*>.*?</script>", re.I | re.S)
HTML_COMMENT = re.compile(r"<!--.*?-->", re.S)
TEMPLATE_BLOCK = re.compile(r"<template\b[^>]*>.*?</template>", re.I | re.S)
STYLE_ANY = re.compile(r"<style\b[^>]*>.*?</style>", re.I | re.S)
TAG_OPEN = re.compile(r"<([a-zA-Z][\w:-]*)\b([^>]*)>", re.S)
SCRIPT_SRC = re.compile(r"<script\b[^>]*\bsrc\s*=\s*[\"']([^\"']+)[\"']", re.I)
INLINE_SCRIPT = re.compile(r"<script\b(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script>", re.I | re.S)
QUOTED = re.compile(r"[\"'`]([^\"'`\n]{3,60})[\"'`]")
# 죽은 id 검사 대상 — 스스로 동작을 기대하는 요소(버튼·입력·출력)와 그런 이름의 id
DEAD_TAGS = ("button", "input", "select", "textarea", "output")
OUTPUT_ID = re.compile(
    r"(?:label|value|text|count|score|best|total|result|out|display|timer|time|level|stage"
    r"|moves|status|msg|message|toast|hint|chip|stat|nickname|name)$", re.I)
# node가 PATH에 없을 때(launchd·cron 등) 찾아볼 자리
NODE_FALLBACKS = ("/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node")
VIEWPORT = re.compile(r"<meta[^>]+name\s*=\s*[\"']viewport[\"']", re.I)


def criteria_text() -> str:
    """프롬프트에 넣는 G1~G5 기준표(수치·태그명·파일명만)."""
    return "\n".join(f"{gid} {name} — {cond}" for gid, name, cond in GATES)


# ---------------------------------------------------------------------------
# 판정 객체
# ---------------------------------------------------------------------------

def gate(gid: str, status: str, items=(), note: str = "", warns=()) -> dict:
    """기준 하나의 판정. status는 PASS/WARN/FAIL/SKIP 네 가지 중 하나.

    items는 불합격 사유(FAIL일 때만 모인다), warns는 기록만 하는 경고다.
    """
    st = status if status in STATUSES else "FAIL"
    return {"id": gid, "name": GATE_NAME.get(gid, gid), "status": st,
            "items": [str(x).strip() for x in items if str(x).strip()][:12],
            "warns": [str(x).strip() for x in warns if str(x).strip()][:12],
            "note": str(note or "").strip()}


def fail_line(gid: str, item: str) -> str:
    """실패 한 줄 — `[검증 실패 · G2 JS·HTML 구문] app.js: 12행 ...`."""
    return f"[검증 실패 · {gid} {GATE_NAME.get(gid, gid)}] {item}"


def report(gates: list[dict]) -> dict:
    """G1~G5 일괄 리포트. failed에는 불합격 기준의 **모든** 항목이 들어간다."""
    ordered = sorted(gates, key=lambda g: GATE_ORDER.index(g["id"]) if g["id"] in GATE_ORDER else 99)
    fails = [g for g in ordered if g["status"] == "FAIL"]
    table = []
    for g in ordered:
        line = f"{g['id']} {g['name']} {g['status']}"
        first = (g["items"] or g.get("warns") or [g["note"] or ""])[0]
        if first:
            line += f" — {first}"
        table.append(line)
    failed = [fail_line(g["id"], it)
              for g in fails
              for it in (g["items"] or [g["note"] or "사유 미기록"])]
    return {"ok": not fails, "gates": ordered, "table": table, "failed": failed,
            "counts": {s: sum(1 for g in ordered if g["status"] == s) for s in STATUSES}}


def detail(rep: dict) -> str:
    """리포트를 텔레그램·로그용 여러 줄로."""
    lines = [f"· {ln}" for ln in rep.get("table") or []]
    for f in rep.get("failed") or []:
        lines.append(f"   - {f}")
    for g in rep.get("gates") or []:
        for w in g.get("warns") or []:
            lines.append(f"   [주의] {g['id']} {w}")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# G2 — 구문·태그·링크
# ---------------------------------------------------------------------------

def node_path() -> str | None:
    """node 실행 파일. PATH에 없으면 Homebrew·/usr/local 자리를 더 찾아본다."""
    exe = shutil.which("node")
    if exe:
        return exe
    for cand in NODE_FALLBACKS:
        if Path(cand).is_file():
            return cand
    return None


def node_available() -> bool:
    return node_path() is not None


def node_error(code: str, label: str = "script") -> str | None:
    """node --check로 JS 구문만 본다. node가 없으면 None(검사 불가)."""
    exe = node_path()
    if not exe:
        return None
    path = ""
    try:
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
            f.write(code or "")
            path = f.name
        r = subprocess.run([exe, "--check", path], capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return None
    finally:
        if path:
            try:
                Path(path).unlink()
            except OSError:
                pass
    if r.returncode == 0:
        return None
    err = (r.stderr or "").strip().splitlines()
    lineno, msg = 0, "문법 오류"
    for ln in err:
        m = re.search(r":(\d+)\s*$", ln.strip())
        if m and not lineno:
            lineno = int(m.group(1))
        if "Error" in ln:
            msg = ln.strip().replace(path, label)
    return f"{label} 자바스크립트 구문 오류 {lineno}행: {msg}" if lineno else f"{label} 자바스크립트 구문 오류: {msg}"


def _strip_js(code: str) -> str:
    """문자열·주석을 빈칸으로 바꾼 JS 본문 — 괄호 개수는 코드 부분만 센다."""
    out, i, n = [], 0, len(code)
    while i < n:
        ch = code[i]
        if ch in "\"'`":
            q = ch
            i += 1
            while i < n:
                if code[i] == "\\":
                    i += 2
                    continue
                if code[i] == q:
                    i += 1
                    break
                i += 1
            continue
        if ch == "/" and i + 1 < n and code[i + 1] == "/":
            while i < n and code[i] != "\n":
                i += 1
            continue
        if ch == "/" and i + 1 < n and code[i + 1] == "*":
            i += 2
            while i + 1 < n and not (code[i] == "*" and code[i + 1] == "/"):
                i += 1
            i += 2
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def js_problems(code: str, label: str = "script") -> list[str]:
    """node가 있으면 node --check 하나로, 없으면 문자열·주석을 뺀 괄호 개수로 본다."""
    if node_available():
        err = node_error(code, label)
        return [err] if err else []
    body = _strip_js(code or "")
    out = []
    for a, b in (("{", "}"), ("(", ")"), ("[", "]")):
        if body.count(a) != body.count(b):
            out.append(f"{label} {a}{b} 짝이 맞지 않는다(각 {body.count(a)}개/{body.count(b)}개)")
    return out


def syntax_problems(rel: str, text: str) -> list[str]:
    """파일 하나의 G2 항목(사유 문장). 위치는 호출한 쪽이 `파일: 사유`로 붙인다."""
    text = text or ""
    ext = Path(rel).suffix.lower()
    out: list[str] = []
    if ext == ".py":
        try:
            compile(text, rel, "exec")
        except SyntaxError as e:
            out.append(f"파이썬 문법 오류 {e.lineno}행: {e.msg}")
    elif ext in (".html", ".htm"):
        low = text.lower()
        if "<" not in text:
            return out          # 검색엔진 확인 토큰 파일
        if "<html" not in low and "<!doctype" not in low:
            out.append("html 태그가 없다")
        if "<html" in low and "</html>" not in low:
            out.append("</html> 누락")
        for tag in ("script", "style", "svg", "body"):
            open_n, close_n = low.count(f"<{tag}"), low.count(f"</{tag}>")
            if open_n != close_n:
                out.append(f"<{tag}> 열고 닫는 개수가 다르다({open_n}개/{close_n}개)")
        classic: list[str] = []
        js_bad = False
        for i, m in enumerate(SCRIPT_BLOCK.finditer(text), 1):
            body = m.group(2) or ""
            if not body.strip():
                continue
            kind = (m.group(1) or "").lower()
            if "ld+json" in kind:
                try:
                    json.loads(body)
                except ValueError as e:
                    out.append(f"{i}번째 <script type=\"application/ld+json\"> JSON 오류: {e}")
                continue
            if "json" in kind or "text/template" in kind or "text/html" in kind:
                continue
            probs = js_problems(body, f"{i}번째 <script>")
            js_bad = js_bad or bool(probs)
            out += probs
            if "module" not in kind:
                classic.append(body)
        if not js_bad:
            out += script_scope_problems(classic)
        out += duplicate_ids(text)
    elif ext == ".js":
        out += js_problems(text, Path(rel).name or "script")
    elif ext == ".css":
        if text.count("{") != text.count("}"):
            out.append(f"중괄호 짝이 맞지 않는다({{ {text.count('{')}개/}} {text.count('}')}개)")
    elif ext == ".json":
        try:
            json.loads(text)
        except ValueError as e:
            out.append(f"JSON 오류: {e}")
    return out


def link_problems(root: Path, rel: str, text: str, orig: str | None = None) -> list[str]:
    """내부 href 대상이 저장소에 있는지(G2). orig가 있으면 새로 생긴 링크만 본다."""
    out = []
    base = (root / rel).parent
    old = set(HREF.findall(orig or "")) if orig is not None else set()
    for raw in HREF.findall(text or ""):
        if raw in old:
            continue
        u = raw.strip()
        if not u or u.startswith("#"):
            continue
        # 다른 스킴(mailto:·tel:·sms:·javascript:·data:·https://…)은 저장소 안 파일이 아니다.
        # JS의 `location.href = 'sms:?body='`도 HREF 정규식에 걸리므로 스킴은 통째로 건너뛴다.
        if re.match(r"^[a-z][a-z0-9+.-]*:", u, re.I) or u.startswith("//"):
            continue
        path_part = u.split("#", 1)[0].split("?", 1)[0]
        if not path_part:
            continue
        target = (base / path_part.lstrip("/")) if not path_part.startswith("/") else (root / path_part.lstrip("/"))
        if path_part.endswith("/"):
            target = target / "index.html"
        if not target.exists():
            out.append(f"내부 링크 대상이 없다: href=\"{u}\"")
    return out


def script_scope_problems(bodies: list[str]) -> list[str]:
    """한 페이지의 클래식(비모듈) 인라인 <script>는 전역 스코프를 함께 쓴다.

    각자는 문법이 맞아도 `const x`를 두 스크립트가 선언하면 브라우저에서
    "Identifier 'x' has already been declared"로 뒤쪽 스크립트 전체가 죽는다.
    이어 붙여 node --check 한 번으로 이 충돌을 잡는다(node가 없으면 건너뜀).
    """
    if len(bodies) < 2 or not node_available():
        return []
    err = node_error("\n;\n".join(bodies), "인라인 <script> 합본")
    if not err:
        return []
    return [f"{err} — 인라인 <script>끼리 전역 선언(const·let·class)이 충돌한다"]


def duplicate_ids(text: str) -> list[str]:
    """HTML id 중복. <script>·<template>·주석 안의 문자열은 실제 요소가 아니므로 뺀다."""
    body = HTML_COMMENT.sub(" ", text or "")
    body = SCRIPT_ANY.sub(" ", body)
    body = TEMPLATE_BLOCK.sub(" ", body)
    seen, dup = set(), []
    for i in ID_ATTR.findall(body):
        if i in seen and f"id 중복: \"{i}\"" not in dup:
            dup.append(f"id 중복: \"{i}\"")
        seen.add(i)
    return dup


# ---------------------------------------------------------------------------
# G2 — 죽은 id(버튼·입력·출력이 JS와 연결되지 않음)
# ---------------------------------------------------------------------------

def _markup(text: str) -> str:
    """주석·<script>·<style>·<template>을 지운 마크업 — id는 실제 요소에서만 센다."""
    body = HTML_COMMENT.sub(" ", text or "")
    body = SCRIPT_ANY.sub(" ", body)
    body = STYLE_ANY.sub(" ", body)
    return TEMPLATE_BLOCK.sub(" ", body)


def html_ids(text: str) -> list[tuple[str, str]]:
    """실제 요소의 (태그, id) 목록."""
    out: list[tuple[str, str]] = []
    for m in TAG_OPEN.finditer(_markup(text)):
        found = ID_ATTR.search(m.group(2) or "")
        if found:
            out.append((m.group(1).lower(), found.group(1)))
    return out


def _doc_refs(text: str) -> str:
    """id 속성 값을 뺀 마크업 — aria-labelledby·for·url(#…)·href="#…" 참조를 찾는 자리."""
    return ID_ATTR.sub("id=", _markup(text))


def id_referenced(ident: str, code: str = "", doc: str = "") -> bool:
    """이 id를 부르는 곳이 하나라도 있는가.

    code는 그 페이지가 읽는 JS·CSS 본문, doc은 id 값을 뺀 HTML이다. 코드가
    `'tab-' + name`처럼 앞부분만 문자열로 갖고 id를 만드는 경우(`el('panel-' + m)`)도
    참조로 본다 — 문자열 리터럴이 id의 앞부분이면 그 id를 만드는 코드로 본다.
    """
    if not ident:
        return True
    if ident in (code or ""):
        return True
    if re.search(r"(?<![\w:-])" + re.escape(ident) + r"(?![\w-])", doc or ""):
        return True
    return any(ident.startswith(frag) for frag in QUOTED.findall(code or ""))


def dead_id_problems(text: str, code: str = "",
                     prev: str | None = None) -> tuple[list[str], list[str]]:
    """버튼·입력·출력 요소의 id 중 JS·CSS·HTML 어디서도 안 불리는 것.

    (새로 생긴 것, 원래 있던 것) 두 목록을 돌려준다. prev는 같은 파일의 이전 판이고,
    prev=None은 이전 판이 없다는 뜻이다(새 파일 — 모든 항목이 새로 생긴 것이 된다).
    호출한 쪽은 새로 생긴 것을 차단하고 원래 있던 것은 경고로 남긴다.
    """
    doc = _doc_refs(text)
    old = set(html_ids(prev or "")) if prev else set()
    new, kept = [], []
    for tag, ident in html_ids(text):
        if tag not in DEAD_TAGS and not OUTPUT_ID.search(ident):
            continue
        if id_referenced(ident, code, doc):
            continue
        what = f'<{tag} id="{ident}">'
        msg = f"{what}가 JS·CSS·HTML 어느 곳에서도 불리지 않는다 — 눌러도 보여도 아무 일이 없는 죽은 UI"
        (kept if (tag, ident) in old else new).append(msg)
    return list(dict.fromkeys(new)), list(dict.fromkeys(kept))


def page_bundle(root: Path, rel: str) -> str:
    """HTML 한 장이 실제로 읽는 JS·CSS 본문 — 인라인 <script> + 같은 저장소의 src·href."""
    root, page = Path(root), Path(root) / rel
    try:
        text = page.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""
    out = [m.group(1) or "" for m in INLINE_SCRIPT.finditer(text)]
    links = SCRIPT_SRC.findall(text) + [h for h in HREF.findall(text) if h.split("?", 1)[0].endswith(".css")]
    for raw in links:
        u = raw.strip().split("?", 1)[0].split("#", 1)[0]
        if not u or u.startswith("//") or re.match(r"^[a-z][a-z0-9+.-]*:", u, re.I):
            continue
        target = (root / u.lstrip("/")) if u.startswith("/") else (page.parent / u)
        try:
            if target.is_file() and target.stat().st_size < 800_000:
                out.append(target.read_text(encoding="utf-8", errors="replace"))
        except OSError:
            continue
    return "\n".join(out)


def viewport_problems(text: str) -> list[str]:
    if "<html" not in (text or "").lower():
        return []
    return [] if VIEWPORT.search(text) else ["<meta name=\"viewport\"> 0개"]


# ---------------------------------------------------------------------------
# G3 — 생략 표기·새 외부 요청
# ---------------------------------------------------------------------------

def _requests(text: str) -> set[str]:
    urls: set[str] = set()
    for m in EXTERNAL_TAG.finditer(text or ""):
        for a in ATTR_URL.finditer(m.group(0)):
            u = a.group(2).strip()
            if u.lower().startswith(("http://", "https://")):
                urls.add(u.split("?", 1)[0])
    for m in CSS_URL.finditer(text or ""):
        urls.add(m.group(1).split("?", 1)[0])
    m = JS_REMOTE.search(text or "")
    if m:
        urls.add(m.group(0)[:80])
    return urls


# 봇이 새로 쓰면 안 되는 주장: 법률·세금·금액·통계·시점. 사람이 확인할 근거가 없으면 사실처럼 보인다.
CLAIM_PATTERNS = (
    ("법률", re.compile(r"제\s*\d+\s*조|판례|대법원|법원|법령|법률|법적|소멸시효|근로기준법|임대차보호법|민법|상법|무효|위법|불법|합법|개정")),
    ("세금·요율", re.compile(r"세율|세액|소득세|지방세|부가세|양도세|상속세|증여세|공제|과세|절세|환급|요율|4대\s*보험|국민연금|건강보험|고용보험|최저임금|연말정산")),
    ("금액", re.compile(r"\d[\d,.]*\s*(?:십|백|천|만|억|조)*\s*(?:원(?![가-힣])|원(?=[을이은의에으로까부])|달러)|[₩$]\s*\d")),
    ("수치·통계", re.compile(r"\d[\d.,]*\s*(?:%|퍼센트)|통계|평균\s*\d|\d[\d,]*\s*건\s*중|\d[\d,]*\s*명이")),
    ("시점", re.compile(r"(?:이번|지난)\s*(?:주|달)|올해|최신|최근|20\d\d\s*년")),
    ("검색용 나열", re.compile(r"검색\s*키워드|SEO|검색\s*유입|체류\s*시간")),
)
_HANGUL = re.compile(r"[가-힣]")
_CLAIM_EXT = (".html", ".htm", ".js", ".json", ".md", ".txt", ".xml")


def _copy_lines(text: str) -> set[str]:
    """사람이 읽는 문구 조각(한글이 든 것). 태그·주석은 지우고 title·alt 같은 속성 문구는 남긴다."""
    text = HTML_COMMENT.sub(" ", text or "")
    attrs = re.findall(r"(?:title|alt|content|placeholder|aria-label|data-text)\s*=\s*\"([^\"]*)\"", text, re.I)
    body = re.sub(r"<[^<>]*>", "\n", text)
    parts = re.split(r"[\n\"'`]|\\n", body) + attrs
    return {re.sub(r"\s+", " ", p).strip() for p in parts if _HANGUL.search(p)}


def claim_problems(rel: str, text: str, orig: str | None = None) -> list[str]:
    """원본에 없던 문구에 법률·세금·금액·통계·시점 주장이 있으면 불합격."""
    if not str(rel).lower().endswith(_CLAIM_EXT):
        return []
    out = []
    for line in sorted(_copy_lines(text) - _copy_lines(orig or "")):
        for name, pat in CLAIM_PATTERNS:
            m = pat.search(line)
            if m:
                out.append(f"새 {name} 문구 \"{m.group(0)}\": {line[:60]}")
                break
    return out[:8]


def forbidden_problems(rel: str, text: str, orig: str | None = None) -> list[str]:
    out = []
    text = text or ""
    for marker in OMIT_MARKERS:
        if marker in text:
            out.append(f"생략 표기 \"{marker}\" 발견")
    if text.lstrip().startswith("```"):
        out.append("파일이 ```로 시작한다(코드펜스)")
    if orig is not None:
        for url in sorted(_requests(text) - _requests(orig)):
            out.append(f"원본에 없던 외부 요청: {url}")
        out += claim_problems(rel, text, orig)
    return out


# ---------------------------------------------------------------------------
# G1 — 크기·구조
# ---------------------------------------------------------------------------

def integrity_problems(rel: str, new: str, orig: str | None) -> list[str]:
    out = []
    if not (new or "").strip():
        out.append("내용이 0자다")
    if orig is None:
        return out
    if len(orig) >= 1000 and len(new) < len(orig) * 0.6:
        out.append(f"파일 크기 급감 {len(orig)}자 → {len(new)}자(원본의 60% 미만)")
    for marker in ("<main", 'class="card"', "</html>"):
        if marker in orig and marker not in new:
            out.append(f"원본에 있던 {marker} 가 사라졌다")
    return out
