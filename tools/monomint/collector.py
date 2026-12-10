import re, subprocess
from pathlib import Path
from tools.monomint import router

REFS_DIR = Path(__file__).resolve().parent / "refs"
REPOS = ["Monomint.Web-Arcade", "Monomint.Tools", "Monomint.ReviewReply", "Monomint.ClipBrief"]

def collect_internal() -> str:
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    out = ["# 내부 검증 패턴 (4개 레포 자동 추출)\n"]
    for name in REPOS:
        idx = Path("/workspaces") / name / "index.html"
        if not idx.exists(): continue
        html = idx.read_text(encoding="utf-8", errors="ignore")
        ga = re.findall(r"G-[A-Z0-9]{8,12}", html)
        out.append(f"## {name}\n- GA4: {ga[:1]} | 프록시: {'monomint-ai-proxy' in html} | 길이: {len(html)}자")
        m = re.search(r"async function callMonomintProxy[\s\S]{0,600}?\n\}", html)
        if m and "callMonomintProxy" not in "\n".join(out):
            out.append(f"```js\n{m.group(0)}\n```")
    text = "\n".join(out)
    (REFS_DIR / "internal_patterns.md").write_text(text, encoding="utf-8")
    return text

def collect_github(q: str = "html5 mini game") -> str:
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    res = subprocess.run(["gh", "api", "-X", "GET", "search/repositories", "-f", f"q={q} license:mit", "-f", "sort=stars", "-f", "per_page=5", "--jq", ".items[] | [.full_name, .stargazers_count, .description] | @tsv"], capture_output=True, text=True)
    raw = res.stdout.strip() or res.stderr.strip()
    _, summary = router.ask(f"다음 오픈소스 목록에서 웹앱/게임 제작에 참고할 핵심 UI·로직 아이디어 3가지만 한국어 5줄 이내로 요약해줘:\n{raw}", 1024, 0.3, False, tier="light")
    text = f"# 외부 오픈소스 ({q})\n{raw}\n\n## 요약\n{summary}\n"
    (REFS_DIR / "external_ideas.md").write_text(text, encoding="utf-8")
    return text

def get_refs(limit: int = 1500) -> str:
    if not REFS_DIR.exists(): return ""
    return "\n\n".join(f.read_text(encoding="utf-8") for f in sorted(REFS_DIR.glob("*.md")))[:limit]
