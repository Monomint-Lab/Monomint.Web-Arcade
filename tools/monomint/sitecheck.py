"""매시간 서비스 점검 — 공개 서비스 1개씩 차례로, AI 없이 기계적으로 본다.

09~22시 매시 한 번, 공개 서비스 하나를 골라 네 가지만 확인한다.

    ① 열림        서비스 주소가 200으로 열리는가
    ② 링크·그림   그 페이지(와 가이드)의 링크·그림 주소가 깨지지 않았는가
    ③ 검색 정보   <title>과 <meta name="description">이 비어 있지 않은가
    ④ 가이드      사이트맵에 가이드(guide.html)가 있으면 그것도 열리는가

서비스 목록은 사이트맵에서 읽는다. 사이트 첫 화면과 `apps/<이름>/` 한 칸짜리 주소가
서비스 하나이고, 같은 폴더의 `guide.html`이 사이트맵에 있으면 그 서비스의 가이드다.
새 서비스가 사이트맵에 올라가면 코드 수정 없이 순서에 들어간다.

흐름(봇 메인 루프 `tg_bot.periodic`이 30초마다 `tick`을 부른다)

    tick(...)        점검 시각이고 이번 시간에 아직 안 했으면 인박스에 `/sitecheck`를
                     pending으로 넣는다. 인박스에 대기·실행 중인 일이 있으면 넣지 않고
                     다음 차례(30초 뒤)에 다시 본다 — 큐에 다른 일이 있으면 그 일이 먼저.
    command(rest)    `/sitecheck [이름]` — 다음 차례 서비스(또는 이름이 맞는 서비스)를 점검.
                     결과는 인박스 항목의 result로 남고, 고장이면 `[실패]`로 시작해 error가 된다.
    daily_line(...)  하루치 결과 1줄(`REPORT_HOUR` 이후 한 번 텔레그램으로).

텔레그램은 고장일 때만 1줄, 정상은 21시에 하루치 1줄만 보낸다(인박스 항목의 `quiet`).

설정(환경변수 또는 `~/.config/monomint/.env`)

    SITECHECK=1                 끄려면 0/off/false/no
    SITECHECK_HOURS=9-22        점검 시각(시작-끝, 끝 포함)
    SITECHECK_REPORT_HOUR=21    하루치 1줄을 보내는 시각
    SITECHECK_MAX_LINKS=40      한 페이지에서 확인하는 링크·그림 수 상한(사이트에 부담 주지 않게)

외부 사이트가 봇 요청을 막는 403·429는 '확인 못 함'으로만 적고 고장으로 치지 않는다.
같은 사이트(monomint-lab.github.io) 주소의 4xx·5xx·연결 실패만 고장이다.
"""

from __future__ import annotations

import os
import re
import urllib.error
import urllib.request
from datetime import datetime
from html import unescape
from typing import Any, Callable, Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlsplit

from tools.monomint import router

HTTP_TIMEOUT = 10        # 링크·사이트맵 확인 기본 대기(초)
MAX_TEXT_CHARS = 3500    # 본문 발췌 상한


class SitemapError(RuntimeError):
    """사이트맵을 못 읽었다."""


LOC_RE = re.compile(r"<loc>\s*([^<\s]+)\s*</loc>", re.I)
_SCRIPT_RE = re.compile(r"<(script|style|noscript|svg)\b[^>]*>.*?</\1\s*>", re.I | re.S)
_COMMENT_RE = re.compile(r"<!--.*?-->", re.S)
_TAG_RE = re.compile(r"<[^>]+>")
_TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title\s*>", re.I | re.S)
_HEAD_RE = re.compile(r"<h([1-3])\b[^>]*>(.*?)</h\1\s*>", re.I | re.S)
_META_RE = re.compile(r"<meta\b[^>]*>", re.I)
_HTML_RE = re.compile(r"<html\b[^>]*>", re.I)
_IMG_RE = re.compile(r"<img\b[^>]*>", re.I)
_CANON_RE = re.compile(r"<link\b[^>]*\brel=[\"']?canonical[\"']?[^>]*>", re.I)
_ATTR_RE = re.compile(r"([\w:.-]+)\s*=\s*(?:\"([^\"]*)\"|'([^']*)')")
_DATA_EN_RE = re.compile(r"\bdata-en\s*=\s*(?:\"([^\"]*)\"|'([^']*)')", re.I)
_BLOCK_RE = re.compile(r"</(?:p|div|li|h[1-6]|tr|section|article|header|footer|nav)\s*>|<br\s*/?>", re.I)


def check_url(url: str, timeout: Optional[float] = None) -> Dict[str, Any]:
    """URL 하나의 HTTP 상태. HEAD가 실패하면(오류 코드·연결 문제 모두) GET으로 한 번 더 본다 —
    HEAD만 404·403·5xx로 막는 정상 사이트(1220-136: support.google.com·cont.insure.or.kr)를 고장으로 잘못 세지 않게."""
    url = str(url or "").strip()
    if not url:
        return {"url": url, "status": 0, "ok": False, "error": "빈 URL"}
    timeout = float(timeout or HTTP_TIMEOUT)
    last = ""
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                code = int(getattr(resp, "status", 0) or 0)
            return {"url": url, "status": code, "ok": 200 <= code < 400, "error": ""}
        except urllib.error.HTTPError as e:
            code = int(getattr(e, "code", 0) or 0)
            if method == "HEAD":
                continue          # HEAD 오류 코드는 GET 결과로 판정
            return {"url": url, "status": code, "ok": 200 <= code < 400,
                    "error": str(e)[:200]}
        except Exception as e:
            last = str(e)[:200]
            if method == "HEAD":
                continue          # HEAD 거부·연결 문제는 GET으로 한 번 더
            return {"url": url, "status": 0, "ok": False, "error": last or "응답 없음"}
    return {"url": url, "status": 0, "ok": False, "error": last or "응답 없음"}


def sitemap_urls(sitemap_url: str, timeout: Optional[float] = None,
                 max_sitemaps: int = 5) -> List[str]:
    """사이트맵의 <loc>을 모은다. 사이트맵 인덱스면 하위 사이트맵까지 한 단계 더 본다."""
    timeout = float(timeout or HTTP_TIMEOUT)
    pending = [str(sitemap_url or "").strip()]
    seen, urls = set(), []
    while pending and len(seen) < max_sitemaps:
        current = pending.pop(0)
        if not current or current in seen:
            continue
        seen.add(current)
        try:
            req = urllib.request.Request(current, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = resp.read().decode("utf-8", "replace")
        except Exception as e:
            raise SitemapError("사이트맵을 못 읽었다: %s (%s)" % (current, e))
        locs = LOC_RE.findall(body)
        if "<sitemapindex" in body.lower():
            pending.extend(x for x in locs if x.lower().split("?")[0].endswith((".xml", ".xml.gz")))
            continue
        for loc in locs:
            if loc not in urls:
                urls.append(loc)
    return urls


def _attrs(tag: str) -> Dict[str, str]:
    """HTML 태그 하나의 속성을 dict로(따옴표 두 종류 모두)."""
    out: Dict[str, str] = {}
    for m in _ATTR_RE.finditer(str(tag or "")):
        key = m.group(1).strip().lower()
        val = m.group(2) if m.group(2) is not None else m.group(3)
        if key and key not in out:
            out[key] = unescape(str(val or "")).strip()
    return out


def _plain(html_fragment: str) -> str:
    """HTML 조각 → 글자만(태그·엔티티 제거)."""
    text = _TAG_RE.sub(" ", str(html_fragment or ""))
    return re.sub(r"\s+", " ", unescape(text)).strip()


def html_text(html: str, limit: int = MAX_TEXT_CHARS) -> str:
    """페이지 본문 텍스트 — 스크립트·스타일·주석을 걷어내고 길이를 자른다."""
    raw = _COMMENT_RE.sub(" ", str(html or ""))
    raw = _SCRIPT_RE.sub(" ", raw)
    raw = _BLOCK_RE.sub("\n", raw)
    text = unescape(_TAG_RE.sub(" ", raw))
    text = re.sub(r"[ \t\u00a0]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n", text).strip()
    return text[:limit]


def html_meta(html: str) -> Dict[str, Any]:
    """제목·메타 설명·OG·h1·alt·canonical 같은 페이지 머리 정보를 모은다(모델 없이)."""
    raw = str(html or "")
    title_m = _TITLE_RE.search(raw)
    metas: Dict[str, str] = {}
    for tag in _META_RE.findall(raw):
        attrs = _attrs(tag)
        key = (attrs.get("name") or attrs.get("property") or "").lower()
        if key and key not in metas and attrs.get("content"):
            metas[key] = attrs["content"]
    html_tag = _HTML_RE.search(raw)
    heads = []
    for level, inner in _HEAD_RE.findall(raw):
        text = _plain(inner)
        if text:
            heads.append((int(level), text))
    imgs = _IMG_RE.findall(raw)
    missing_alt = sum(1 for tag in imgs if not _attrs(tag).get("alt"))
    # 화면의 영어 문구(data-en)도 모아 두면 '어색한 번역'을 볼 수 있다.
    en: List[str] = []
    for m in _DATA_EN_RE.finditer(raw):
        text = unescape(m.group(1) if m.group(1) is not None else m.group(2)).strip()
        if text and text not in en:
            en.append(text)
    body = html_text(raw)
    return {
        "title": _plain(title_m.group(1)) if title_m else "",
        "description": metas.get("description", ""),
        "lang": (_attrs(html_tag.group(0)).get("lang") if html_tag else "") or "",
        "og": {k: v for k, v in metas.items() if k.startswith("og:")},
        "h1": [t for lvl, t in heads if lvl == 1],
        "headings": [t for _lvl, t in heads],
        "images": len(imgs),
        "img_missing_alt": missing_alt,
        "canonical": bool(_CANON_RE.search(raw)),
        "jsonld": "application/ld+json" in raw.lower(),
        "en_strings": en[:40],
        "text_chars": len(body),
    }


SITE_HOST = "monomint-lab.github.io"
SITEMAPS: Tuple[str, ...] = (
    "https://monomint-lab.github.io/sitemap.xml",
    "https://monomint-lab.github.io/Monomint.Web-Arcade/sitemap.xml",
    "https://monomint-lab.github.io/Monomint.Services/sitemap.xml",
    "https://monomint-lab.github.io/Monomint.Tools/sitemap.xml",
    "https://monomint-lab.github.io/Monomint.ReviewReply/sitemap.xml",
    "https://monomint-lab.github.io/Monomint.ClipBrief/sitemap.xml",
    "https://monomint-lab.github.io/Monomint.MintDungeon/sitemap.xml",
)
CMD = "/sitecheck"
BY = "sitecheck"
STATE_KEY = "site_check"
USER_AGENT = "monomint-sitecheck/1.0"
DEFAULT_HOURS = (9, 22)
DEFAULT_REPORT_HOUR = 21
DEFAULT_MAX_LINKS = 40
BLOCKED_CODES = (401, 403, 429, 999)   # 외부 사이트가 봇을 막는 응답 — 고장이 아니라 '확인 못 함'

_A_RE = re.compile(r"<a\b[^>]*>", re.I)
_IMG_RE = re.compile(r"<img\b[^>]*>", re.I)
_SKIP = ("mailto:", "tel:", "javascript:", "data:", "blob:", "sms:", "#")
_APP_RE = re.compile(r"^(.*/apps/[^/]+/)$")


# ---------------------------------------------------------------------------
# 설정
# ---------------------------------------------------------------------------

def _env(name: str, default: str = "") -> str:
    try:
        env = router.load_env()
    except Exception:
        env = {}
    return str(env.get(name) or os.environ.get(name, "") or default).strip()


def enabled() -> bool:
    return _env("SITECHECK", "1").lower() not in ("0", "off", "false", "no")


def hours() -> Tuple[int, int]:
    m = re.fullmatch(r"(\d{1,2})\s*-\s*(\d{1,2})", _env("SITECHECK_HOURS"))
    if not m:
        return DEFAULT_HOURS
    lo, hi = int(m.group(1)), int(m.group(2))
    return (lo, hi) if 0 <= lo <= hi <= 23 else DEFAULT_HOURS


def report_hour() -> int:
    raw = _env("SITECHECK_REPORT_HOUR")
    return int(raw) if raw.isdigit() and 0 <= int(raw) <= 23 else DEFAULT_REPORT_HOUR


def max_links() -> int:
    raw = _env("SITECHECK_MAX_LINKS")
    return max(1, min(200, int(raw))) if raw.isdigit() else DEFAULT_MAX_LINKS


# ---------------------------------------------------------------------------
# 서비스 목록
# ---------------------------------------------------------------------------

def services_from_urls(urls: List[str]) -> List[Dict[str, str]]:
    """사이트맵 주소들 → 서비스 목록(주소 순서 유지).

    사이트 첫 화면(`…/` 깊이 1)과 `…/apps/<이름>/`이 서비스다. 같은 폴더의 guide.html이
    목록에 있으면 그 서비스의 가이드로 붙인다. 하위 페이지(룰렛 변형 등)는 서비스가 아니다.
    """
    have = set(urls)
    out: List[Dict[str, str]] = []
    seen = set()
    for url in urls:
        if not url.endswith("/") or url in seen:
            continue
        parts = urlsplit(url)
        segs = [s for s in parts.path.split("/") if s]
        is_root = len(segs) <= 1
        if not (is_root or _APP_RE.match(url)):
            continue
        seen.add(url)
        name = segs[-1] if segs else parts.netloc
        if is_root and segs:
            name = segs[0].replace("Monomint.", "")
        elif not segs:
            name = "hub"
        guide = url + "guide.html"
        out.append({"key": url, "name": name, "url": url, "guide": guide if guide in have else ""})
    return out


def load_services(sitemaps: Tuple[str, ...] = SITEMAPS,
                  reader: Optional[Callable[[str], List[str]]] = None) -> Tuple[List[Dict[str, str]], List[str]]:
    """모든 사이트맵을 읽어 서비스 목록을 만든다. 못 읽은 사이트맵은 errors로 돌려준다."""
    reader = reader or (lambda sm: sitemap_urls(sm, timeout=15))
    urls: List[str] = []
    errors: List[str] = []
    for sm in sitemaps:
        try:
            for u in reader(sm):
                if u not in urls:
                    urls.append(u)
        except Exception as e:
            errors.append("사이트맵 못 읽음: %s (%s)" % (sm, str(e)[:120]))
    return services_from_urls(urls), errors


def pick(services: List[Dict[str, str]], last_key: str = "", want: str = "") -> Optional[Dict[str, str]]:
    """이름이 있으면 그 서비스, 없으면 마지막으로 본 것 다음 차례(끝이면 처음으로)."""
    if not services:
        return None
    w = want.strip().lower()
    if w:
        for svc in services:
            if w in (svc["name"].lower(), svc["url"].lower()):
                return svc
        for svc in services:
            if w in svc["name"].lower() or w in svc["url"].lower():
                return svc
        return None
    keys = [s["key"] for s in services]
    if last_key in keys:
        return services[(keys.index(last_key) + 1) % len(services)]
    return services[0]


# ---------------------------------------------------------------------------
# 점검
# ---------------------------------------------------------------------------

def fetch(url: str, timeout: float = 15) -> Tuple[int, str, str]:
    """(상태 코드, 본문, 오류). 네트워크 실패는 코드 0."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return int(getattr(resp, "status", 0) or 0), resp.read().decode("utf-8", "replace"), ""
    except urllib.error.HTTPError as e:
        return int(getattr(e, "code", 0) or 0), "", str(e)[:160]
    except Exception as e:
        return 0, "", str(e)[:160] or "응답 없음"


def page_refs(html: str, base: str) -> List[str]:
    """페이지의 <a href>·<img src>를 절대 주소로(중복·건너뛸 것 제외, 순서 유지)."""
    out: List[str] = []
    # 스크립트 속 문자열('<a href="' + x + '">')과 주석은 실제 링크가 아니다.
    body = _SCRIPT_RE.sub(" ", _COMMENT_RE.sub(" ", str(html or "")))
    for tag_re, attr in ((_A_RE, "href"), (_IMG_RE, "src")):
        for tag in tag_re.findall(body):
            raw = (_attrs(tag).get(attr) or "").strip()
            if not raw or raw.lower().startswith(_SKIP):
                continue
            url = urljoin(base, raw).split("#", 1)[0]
            if url.startswith(("http://", "https://")) and url not in out:
                out.append(url)
    return out


def _why(code: int, err: Any = "") -> str:
    """실패 이유 한 토막: HTTP 코드가 있으면 코드, 연결 자체가 안 되면 오류 문구까지(1219-46).

    전에는 연결 실패가 '연결 실패'로만 남아, 인박스 기록만 보고는 DNS·시간 초과·
    인증서 중 무엇인지 알 수 없었다. 줄바꿈은 한 칸으로 접고 100자에서 자른다."""
    if code:
        return str(code)
    text = " ".join(str(err or "").split())[:100]
    return "연결 실패: " + text if text else "연결 실패"


def _same_site(url: str) -> bool:
    return urlsplit(url).netloc.lower() == SITE_HOST


def check_page(url: str, label: str, fetcher: Callable = fetch, checker: Callable = check_url,
               limit: int = 0) -> Dict[str, Any]:
    """페이지 하나: 열림 + 제목·설명 + 링크·그림."""
    limit = limit or max_links()
    code, html, err = fetcher(url)
    rep: Dict[str, Any] = {"url": url, "label": label, "status": code, "problems": [], "unchecked": [],
                           "links": 0}
    if not (200 <= code < 400):
        rep["problems"].append("%s 안 열림(%s)" % (label, _why(code, err)))
        return rep
    meta = html_meta(html)
    if not str(meta.get("title") or "").strip():
        rep["problems"].append("%s 검색 제목 없음" % label)
    if not str(meta.get("description") or "").strip():
        rep["problems"].append("%s 검색 설명 없음" % label)
    refs = page_refs(html, url)
    rep["links"] = min(len(refs), limit)
    if len(refs) > limit:
        rep["unchecked"].append("%s 링크 %d개 중 %d개만 확인" % (label, len(refs), limit))
    for ref in refs[:limit]:
        r = checker(ref, timeout=10)
        if r.get("ok"):
            continue
        st = int(r.get("status") or 0)
        if not _same_site(ref) and st in BLOCKED_CODES:
            rep["unchecked"].append("%s 확인 못 함(%s)" % (ref, st))
            continue
        rep["problems"].append("%s 깨진 주소 %s (%s)" % (label, ref, _why(st, r.get("error"))))
    return rep


def check_service(svc: Dict[str, str], fetcher: Callable = fetch, checker: Callable = check_url,
                  limit: int = 0) -> Dict[str, Any]:
    """서비스 하나 전체(본 페이지 + 가이드)."""
    pages = [check_page(svc["url"], "화면", fetcher, checker, limit)]
    if svc.get("guide"):
        pages.append(check_page(svc["guide"], "가이드", fetcher, checker, limit))
    problems = [p for page in pages for p in page["problems"]]
    unchecked = [u for page in pages for u in page["unchecked"]]
    return {"name": svc["name"], "url": svc["url"], "guide": svc.get("guide") or "",
            "ok": not problems, "problems": problems, "unchecked": unchecked,
            "links": sum(p["links"] for p in pages)}


def summary(rep: Dict[str, Any], turn: str = "") -> str:
    """첫 줄이 텔레그램 1줄. 고장이면 `[실패]`로 시작한다(인박스 error)."""
    where = "%s%s" % (rep["name"], " (%s)" % turn if turn else "")
    if rep["ok"]:
        head = "점검 정상 · %s · 링크·그림 %d개 · 가이드 %s" % (
            where, rep["links"], "열림" if rep.get("guide") else "없음")
    else:
        head = "[실패] 점검 고장 · %s · %s" % (where, rep["problems"][0])
        if len(rep["problems"]) > 1:
            head += " 외 %d건" % (len(rep["problems"]) - 1)
    lines = [head, rep["url"]]
    lines += ["- " + p for p in rep["problems"][:10]]
    if rep["unchecked"]:
        lines.append("확인 못 함 %d건: %s" % (len(rep["unchecked"]), "; ".join(rep["unchecked"][:3])))
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# 명령 · 스케줄
# ---------------------------------------------------------------------------

def _state() -> Dict[str, Any]:
    st = router.load_state()
    sc = st.get(STATE_KEY)
    if not isinstance(sc, dict):
        sc = {}
        st[STATE_KEY] = sc
    return st


def command(rest: str = "", loader: Callable = load_services, fetcher: Callable = fetch,
            checker: Callable = check_url) -> str:
    """`/sitecheck [이름]` — 다음 차례(또는 이름이 맞는) 서비스 하나를 점검한다."""
    services, errors = loader()
    if not services:
        return "[실패] 점검 못 함 · 서비스 목록이 비었습니다" + ("\n" + "\n".join(errors[:3]) if errors else "")
    st = _state()
    sc = st[STATE_KEY]
    want = (rest or "").strip()
    svc = pick(services, str(sc.get("last_key") or ""), want)
    if not svc:
        return "[실패] 점검 못 함 · '%s' 서비스를 찾지 못했습니다" % want
    keys = [s["key"] for s in services]
    turn = "%d/%d" % (keys.index(svc["key"]) + 1, len(services))
    rep = check_service(svc, fetcher, checker)
    if not want:
        sc["last_key"] = svc["key"]
        router.save_state(st)
    out = summary(rep, turn)
    if errors:
        out += "\n" + "\n".join("[주의] " + e for e in errors[:3])
    return out


def _busy(items: List[Dict[str, Any]]) -> bool:
    return any(str(i.get("status")) in ("pending", "running") for i in items)


def _today_items(items: List[Dict[str, Any]], day: str) -> List[Dict[str, Any]]:
    return [i for i in items if i.get("by") == BY and str(i.get("created_at") or "").startswith(day)]


def daily_line(items: List[Dict[str, Any]], day: str) -> str:
    """하루치 1줄 — 정상·고장 수와 고장 난 서비스 이름."""
    mine = [i for i in _today_items(items, day) if str(i.get("status")) in ("done", "error")]
    bad = [i for i in mine if str(i.get("status")) == "error"]
    names = []
    for i in bad:
        m = re.search(r"점검 고장 · ([^·(]+)", str(i.get("result") or ""))
        name = (m.group(1).strip() if m else str(i.get("id")))
        if name not in names:
            names.append(name)
    line = "🍉 오늘 서비스 점검 %d건 · 정상 %d · 고장 %d" % (len(mine), len(mine) - len(bad), len(bad))
    if names:
        line += " (%s)" % ", ".join(names[:5])
    return line


def tick(items: List[Dict[str, Any]], now: Optional[datetime] = None,
         send: Optional[Callable[[str], Any]] = None) -> Optional[Dict[str, Any]]:
    """봇 루프가 30초마다 부른다. 새 인박스 항목을 넣었으면 그 항목을 돌려준다(호출부가 저장·커밋).

    `items`는 인박스 목록 그대로(여기서 append한다). 하루치 1줄은 `send`로 보낸다.
    """
    if not enabled():
        return None
    now = now or datetime.now()
    day = now.strftime("%Y-%m-%d")
    slot = now.strftime("%Y-%m-%dT%H")
    lo, hi = hours()
    st = _state()
    sc = st[STATE_KEY]
    if lo <= now.hour <= hi and sc.get("last_slot") != slot:
        if _busy(items):
            return None          # 큐에 다른 일이 있으면 그 일이 먼저 — 30초 뒤 다시 본다
        item = {"id": "%s-%d" % (now.strftime("%Y%m%d-%H%M%S"), len(items) + 1),
                "cmd": CMD, "status": "pending", "created_at": now.strftime("%Y-%m-%dT%H:%M:%S"),
                "done_at": None, "result": None, "by": BY, "quiet": True}
        items.append(item)
        sc["last_slot"] = slot
        router.save_state(st)
        return item
    if now.hour >= report_hour() and sc.get("reported") != day and send is not None:
        mine = _today_items(items, day)
        if any(str(i.get("status")) in ("pending", "running") for i in mine):
            return None          # 이번 시간 점검이 끝난 뒤에 보낸다
        if not mine:
            return None
        send(daily_line(items, day))
        sc["reported"] = day
        router.save_state(st)
    return None
