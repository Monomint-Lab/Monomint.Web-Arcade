import json
import re
import subprocess
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

from tools.monomint import router

REFS_DIR = Path(__file__).resolve().parent / "refs"
REPOS = ["Monomint.Web-Arcade", "Monomint.Tools", "Monomint.ReviewReply", "Monomint.ClipBrief"]

# 무료 공개 피드. 로그인·키 없이 읽는다. UA를 밝히지 않으면 Reddit이 403을 준다.
UA = "python:monomint.trends:v1.0 (by /u/carpediem)"
HN_SHOW = "https://hacker-news.firebaseio.com/v0/showstories.json"
HN_ITEM = "https://hacker-news.firebaseio.com/v0/item/{}.json"
REDDIT_SUBS = ("SideProject", "InternetIsBeautiful")
TRENDS_HEAD = "# 무료 트렌드 (Hacker News Show HN · Reddit)"


def _http_json(url: str, timeout: int = 25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", "replace"))


def collect_internal() -> str:
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    out = ["# 내부 검증 패턴 (4개 레포 자동 추출)\n"]
    for name in REPOS:
        idx = Path(__file__).resolve().parents[3] / name / "index.html"
        if not idx.exists():
            continue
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


# ---------------------------------------------------------------------------
# 무료 트렌드 피드: HN Show HN + Reddit
# ---------------------------------------------------------------------------

def fetch_show_hn(limit: int = 8) -> list[dict]:
    """Show HN 상위 limit건. '내가 만들었다'는 글이라 마이크로 툴 아이디어가 바로 나온다."""
    try:
        ids = _http_json(HN_SHOW)
    except Exception:
        return []
    if not isinstance(ids, list):
        return []
    items = []
    for story_id in ids[:max(1, limit)]:
        try:
            it = _http_json(HN_ITEM.format(story_id))
        except Exception:
            continue
        if not isinstance(it, dict) or not it.get("title"):
            continue
        items.append({
            "source": "Show HN",
            "title": re.sub(r"\s+", " ", str(it["title"])).strip(),
            "url": it.get("url") or f"https://news.ycombinator.com/item?id={story_id}",
            "score": int(it.get("score") or 0),
            "comments": int(it.get("descendants") or 0),
        })
    return items


def fetch_reddit(sub: str, limit: int = 8) -> tuple[list[dict], str]:
    """서브레딧 주간 상위 글. 차단되면 빈 목록과 이유를 돌려준다(예외를 올리지 않는다)."""
    url = f"https://www.reddit.com/r/{sub}/top.json?t=week&limit={max(1, limit)}&raw_json=1"
    try:
        data = _http_json(url)
    except urllib.error.HTTPError as e:
        return [], f"HTTP {e.code}"
    except Exception as e:
        return [], str(e)[:80]
    posts = []
    for child in ((data or {}).get("data") or {}).get("children") or []:
        d = (child or {}).get("data") or {}
        title = re.sub(r"\s+", " ", str(d.get("title") or "")).strip()
        if not title:
            continue
        posts.append({
            "source": f"r/{sub}",
            "title": title,
            "url": "https://www.reddit.com" + str(d.get("permalink") or "/"),
            "score": int(d.get("score") or 0),
            "comments": int(d.get("num_comments") or 0),
        })
    return posts, ""


def collect_trends(limit: int = 8, write: bool = True) -> str:
    """HN Show HN 상위 8건 + Reddit 2개 서브레딧을 긁어 refs/external_ideas.md에 남긴다."""
    REFS_DIR.mkdir(parents=True, exist_ok=True)
    hn = fetch_show_hn(limit)
    red, problems = [], []
    for sub in REDDIT_SUBS:
        posts, why = fetch_reddit(sub, limit)
        red += posts
        if why:
            problems.append(f"r/{sub}: {why}")

    lines = [TRENDS_HEAD, f"_수집: {date.today().isoformat()} · HN {len(hn)}건 · Reddit {len(red)}건_", ""]
    if hn:
        lines.append("## Show HN")
        for it in hn:
            lines.append(f"- **{it['title']}** ({it['score']}점·댓글 {it['comments']}) — {it['url']}")
        lines.append("")
    for sub in REDDIT_SUBS:
        mine = [p for p in red if p["source"] == f"r/{sub}"]
        if not mine:
            continue
        lines.append(f"## r/{sub}")
        for it in mine:
            lines.append(f"- **{it['title']}** ({it['score']}점·댓글 {it['comments']}) — {it['url']}")
        lines.append("")
    if problems:
        lines.append("## 수집 실패")
        lines += [f"- {p}" for p in problems]
        lines.append("")
    block = "\n".join(lines).rstrip() + "\n"

    if write:
        path = REFS_DIR / "external_ideas.md"
        _upsert_section(path, TRENDS_HEAD, block)

    summary = f"트렌드 수집: Show HN {len(hn)}건 · Reddit {len(red)}건"
    if problems:
        summary += " · " + " / ".join(problems)
    return summary + "\n" + block


def _upsert_section(path: Path, heading: str, block: str) -> None:
    """같은 제목 절만 갈아 끼운다. 다른 절(오픈소스 목록 등)은 그대로 둔다."""
    text = path.read_text(encoding="utf-8") if path.exists() else ""
    if heading in text:
        i = text.find(heading)
        nxt = text.find("\n# ", i + len(heading))
        text = text[:i] + block + ("\n" + text[nxt + 1:] if nxt >= 0 else "")
    else:
        text = (text.rstrip() + "\n\n" if text.strip() else "") + block
    path.write_text(text, encoding="utf-8")


def get_refs(limit: int = 1500) -> str:
    if not REFS_DIR.exists():
        return ""
    return "\n\n".join(f.read_text(encoding="utf-8") for f in sorted(REFS_DIR.glob("*.md")))[:limit]
