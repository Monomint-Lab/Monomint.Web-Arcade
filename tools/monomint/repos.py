"""MonoMint 멀티 저장소 — 활성 저장소 전환·동기화·상태 보고.

봇은 한 번에 한 저장소를 **활성**으로 두고 일한다. 활성 저장소는
`tools/monomint/state.json`의 `active_repo`에 남아 재시작해도 유지된다(기본값은
`Monomint-Lab/Monomint.Web-Arcade`).

    Monomint-Lab/Monomint.Web-Arcade      arcade · web-arcade      (기본값)
    Monomint-Lab/Monomint.Tools           tools · tool
    Monomint-Lab/Monomint.ReviewReply     review · reviewreply
    Monomint-Lab/Monomint.ClipBrief       clip · clipbrief
    Monomint-Lab/monomint-lab.github.io   root · portal

Web-Arcade는 지금 이 체크아웃(`tools/` 위 두 단계)을 그대로 쓰고, 나머지는
`~/.cache/monomint-repos/<저장소이름>`(환경변수 `MONOMINT_REPO_CACHE`로 변경)에
clone·pull 해서 쓴다. `/repo owner/name`처럼 등록 밖 저장소도 이름으로 전환할 수 있다.

    active()            지금 활성 저장소 (owner/name)
    set_active(repo)    state.json에 저장
    resolve(token)      별칭·짧은 이름·owner/name → owner/name (모르면 None)
    path(repo)          그 저장소의 로컬 경로
    sync(repo)          clone 또는 pull --rebase (실패해도 예외를 던지지 않는다)
    info(repo)          최근 커밋 3개·파일 수·브랜치·커밋 안 한 변경
    panel(note)         /repo 안내 문구 + 저장소 전환 인라인 키보드
"""

from __future__ import annotations


import os
import re
import subprocess
from pathlib import Path

from tools.monomint import router

OWNER = "Monomint-Lab"
ARCADE = f"{OWNER}/Monomint.Web-Arcade"
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CACHE = Path.home() / ".cache" / "monomint-repos"

KNOWN_REPOS = (
    {"name": ARCADE,
     "aliases": ("arcade", "web-arcade", "웹아케이드", "아케이드"),
     "label": "웹아케이드 · 미니게임 아케이드"},
    {"name": f"{OWNER}/Monomint.Services",
     "aliases": ("services", "service", "서비스", "도구함"),
     "label": "도구함 · 실용/AI 서비스 모음"},
    {"name": f"{OWNER}/Monomint.Tools",
     "aliases": ("tools", "tool", "툴", "도구"),
     "label": "LeakFinder · 고정비 누수 진단"},
    {"name": f"{OWNER}/Monomint.ReviewReply",
     "aliases": ("review", "reviewreply", "review-reply", "리뷰"),
     "label": "ClauseGuard · 계약서·리뷰 도구"},
    {"name": f"{OWNER}/Monomint.ClipBrief",
     "aliases": ("clip", "clipbrief", "clip-brief", "클립"),
     "label": "회의 비용·시급 계산기"},
    {"name": f"{OWNER}/monomint-lab.github.io",
     "aliases": ("root", "portal", "포털", "루트"),
     "label": "루트 포털(monomint-lab.github.io)"},
)


def short(name: str) -> str:
    """`owner/name` → `name`."""
    return str(name or "").split("/", 1)[-1]


def cache_root() -> Path:
    return Path(os.environ.get("MONOMINT_REPO_CACHE") or DEFAULT_CACHE)


# ---------------------------------------------------------------------------
# 활성 저장소 (state.json)
# ---------------------------------------------------------------------------

def active() -> str:
    try:
        repo = str(router.load_state().get("active_repo") or "").strip()
    except Exception:
        return ARCADE
    return repo if "/" in repo else ARCADE


def set_active(repo: str) -> None:
    state = router.load_state()
    state["active_repo"] = repo
    router.save_state(state)


def resolve(token: str) -> str | None:
    """별칭·짧은 이름·`owner/name`·GitHub 주소 → `owner/name`. 모르면 None."""
    t = str(token or "").strip().strip("/")
    if not t:
        return None
    t = t.removeprefix("https://github.com/").removeprefix("http://github.com/").removesuffix(".git").strip("/")
    low = t.lower()
    for r in KNOWN_REPOS:
        name = r["name"]
        if low == name.lower() or low == short(name).lower():
            return name
        if low in {a.lower() for a in r["aliases"]}:
            return name
    if re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", t):
        return t
    if re.fullmatch(r"[A-Za-z0-9_.-]+", t):
        return f"{OWNER}/{t}"
    return None


def path(repo: str | None = None) -> Path:
    repo = repo or active()
    if repo == ARCADE:
        return REPO_ROOT
    return cache_root() / short(repo)


# ---------------------------------------------------------------------------
# git
# ---------------------------------------------------------------------------

def git(*args, cwd: Path | None = None, timeout: int = 120) -> subprocess.CompletedProcess:
    """git 한 번. 실패해도 예외 대신 CompletedProcess를 돌려준다."""
    try:
        return subprocess.run(["git", *args], cwd=str(cwd or REPO_ROOT), capture_output=True,
                              text=True, encoding="utf-8", errors="replace", timeout=timeout)
    except Exception as e:
        return subprocess.CompletedProcess(args, 1, "", str(e))


def _tail(r: subprocess.CompletedProcess, n: int = 180) -> str:
    msg = (r.stderr or "").strip() or (r.stdout or "").strip()
    lines = [ln.strip() for ln in msg.splitlines() if ln.strip()]
    if not lines:
        return "최신" if r.returncode == 0 else f"exit {r.returncode}"
    return " / ".join(lines[-2:])[:n]


def _url(repo: str) -> str:
    return f"https://github.com/{repo}.git"


def sync(repo: str) -> dict:
    """Web-Arcade는 pull, 나머지는 없으면 clone·있으면 pull --rebase --autostash."""
    p = path(repo)
    if repo == ARCADE:
        r = git("pull", "--rebase", "--autostash", "origin", "main", cwd=REPO_ROOT)
        return {"ok": r.returncode == 0, "action": "pull", "detail": _tail(r), "path": str(p)}
    if not (p / ".git").exists():
        if p.exists() and any(p.iterdir()):
            return {"ok": False, "action": "clone",
                    "detail": f"{p}가 비어 있지 않은 폴더인데 git 저장소가 아니다", "path": str(p)}
        p.parent.mkdir(parents=True, exist_ok=True)
        r = git("clone", _url(repo), str(p), cwd=p.parent, timeout=240)
        return {"ok": r.returncode == 0, "action": "clone", "detail": _tail(r), "path": str(p)}
    git("remote", "set-url", "origin", _url(repo), cwd=p)
    r = git("pull", "--rebase", "--autostash", "origin", "main", cwd=p)
    return {"ok": r.returncode == 0, "action": "pull", "detail": _tail(r), "path": str(p)}


def info(repo: str | None = None) -> dict:
    repo = repo or active()
    p = path(repo)
    d = {"repo": repo, "path": str(p), "exists": (p / ".git").exists(),
         "branch": "-", "commits": [], "files": 0, "dirty": 0}
    if not d["exists"]:
        return d
    b = git("rev-parse", "--abbrev-ref", "HEAD", cwd=p)
    if b.returncode == 0 and b.stdout.strip():
        d["branch"] = b.stdout.strip()
    lg = git("log", "-3", "--oneline", "--no-decorate", cwd=p)
    if lg.returncode == 0:
        d["commits"] = [ln.strip() for ln in lg.stdout.splitlines() if ln.strip()]
    ls = git("ls-files", cwd=p)
    if ls.returncode == 0:
        d["files"] = len([ln for ln in ls.stdout.splitlines() if ln.strip()])
    st = git("status", "--porcelain", cwd=p)
    if st.returncode == 0:
        d["dirty"] = len([ln for ln in st.stdout.splitlines() if ln.strip()])
    return d


def _pretty(p: str) -> str:
    home = str(Path.home())
    return p.replace(home, "~", 1) if p.startswith(home) else p


# ---------------------------------------------------------------------------
# 텔레그램 표시
# ---------------------------------------------------------------------------

def keyboard(cur: str | None = None) -> dict:
    """저장소 전환 인라인 키보드. callback_data는 `repo:<별칭>`(64바이트 제한 안)."""
    cur = cur or active()
    btns = []
    for r in KNOWN_REPOS:
        mark = "✔ " if r["name"] == cur else ""
        btns.append({"text": mark + short(r["name"]),
                     "callback_data": "repo:" + r["aliases"][0]})
    rows = [btns[i:i + 2] for i in range(0, len(btns), 2)]
    return {"inline_keyboard": rows}


def panel(note: str = "") -> tuple[str, dict]:
    """`/repo` 안내 문구와 전환 키보드."""
    cur = active()
    i = info(cur)
    lines = []
    if note:
        lines.append(note.rstrip())
        lines.append("")
    lines.append(f"🗂 활성 저장소: {cur}")
    if i["exists"]:
        line = f"{_pretty(i['path'])} · {i['branch']} · 파일 {i['files']}개"
        if i["dirty"]:
            line += f" · 커밋 안 한 변경 {i['dirty']}개"
        lines.append(line)
        for c in i["commits"]:
            lines.append(f"· {c}")
    else:
        lines.append("아직 받지 않았습니다 — 버튼을 누르면 clone합니다.")
    lines.append("")
    for r in KNOWN_REPOS:
        mark = "✔ " if r["name"] == cur else "· "
        lines.append(f"{mark}{short(r['name'])} — {r['label']} ({', '.join(r['aliases'][:2])})")
    lines.append("")
    lines.append("/repo owner/name 으로 등록 밖 저장소도 전환합니다.")
    return "\n".join(lines), keyboard(cur)


def status_line() -> str:
    return f"🗂 리포: {active()}"


def switch(token: str) -> tuple[str, dict | None]:
    """저장소를 바꾸고 최신화한 뒤 (안내 문구, 키보드)를 돌려준다."""
    arg = (token or "").strip()
    if not arg:
        return panel()
    repo = resolve(arg)
    if not repo:
        text, kb = panel()
        return f"❓ `{arg}` 를 저장소 이름으로 읽지 못했습니다. `owner/name` 형식으로 보내주세요.\n\n{text}", kb
    prev = active()
    set_active(repo)
    sy = sync(repo)
    i = info(repo)
    head = f"↪️ 활성 저장소: {repo}" + (f" ({prev} → {short(repo)})" if prev != repo else "")
    if not sy["ok"]:
        lines = [f"⚠️ {repo} {sy['action']} 실패: {sy['detail']}"]
        if i["exists"]:
            lines.insert(0, head)
            lines.append("로컬 사본은 그대로라 이 저장소에서 계속 작업할 수 있습니다.")
        else:
            # 받지도 못한 저장소를 활성으로 두면 이후 작업이 모두 실패한다 — 이전으로 되돌린다.
            if prev != repo:
                set_active(prev)
            lines.insert(0, f"↪️ 활성 저장소: {prev} (전환 취소 · {repo} 로컬 사본 없음)")
        return panel("\n".join(lines))
    lines = [head, f"{sy['action']} 완료 · {_pretty(i['path'])}",
             f"{i['branch']} · 파일 {i['files']}개" + (f" · 커밋 안 한 변경 {i['dirty']}개" if i["dirty"] else "")]
    if i["commits"]:
        lines.append("최근 커밋:")
        lines += [f"· {c}" for c in i["commits"]]
    if repo != ARCADE:
        lines.append("이 저장소는 /qa 대신 문법·구조 점검, /improve 지시로 파일 수정을 합니다.")
    return panel("\n".join(lines))
