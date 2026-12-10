"""Google PageSpeed Insights — 모바일 성능·접근성·SEO 점수를 받는다.

PSI는 키 없이도 호출되지만, 키 없는 호출은 전 세계가 함께 쓰는 공용 할당량이라
대부분 `429 Quota exceeded`로 막힌다(이 환경에서 실측). 그래서 `PSI_API_KEY`를
넣는 것을 권장한다. Google Cloud에서 PageSpeed Insights API를 사용 설정하면
무료로 하루 25,000건이 열린다(카드 등록 없는 무료 등급).

    ~/.config/monomint/.env에  PSI_API_KEY=...  한 줄 추가
    python -m tools.monomint.cli psi
    python -m tools.monomint.cli psi --url .../apps/03-five-sec/ --strategy desktop
"""

import json
import os
import urllib.error
import urllib.parse
import urllib.request

from tools.monomint import router

ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed"
BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"
DEFAULT_CATEGORIES = ("performance", "accessibility", "seo")
LABELS = {"performance": "성능", "accessibility": "접근성", "seo": "SEO", "best-practices": "권장사항"}
METRICS = (
    ("first-contentful-paint", "FCP"),
    ("largest-contentful-paint", "LCP"),
    ("total-blocking-time", "TBT"),
    ("cumulative-layout-shift", "CLS"),
    ("speed-index", "SI"),
)


def fetch(url: str = BASE, strategy: str = "mobile",
          categories: tuple[str, ...] = DEFAULT_CATEGORIES, timeout: int = 120) -> dict:
    env = router.load_env()
    key = env.get("PSI_API_KEY") or os.environ.get("PSI_API_KEY", "")
    q = [("url", url), ("strategy", strategy)] + [("category", c) for c in categories]
    if key:
        q.append(("key", key))
    full = f"{ENDPOINT}?{urllib.parse.urlencode(q)}"
    req = urllib.request.Request(full, headers={
        "User-Agent": "MonoMint-PSI/1.0 (+https://github.com/Monomint-Lab)",
        "Accept": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            detail = e.read().decode("utf-8", "replace")[:300]
        except Exception:
            pass
        reason = ("무료 한도 초과 — PSI_API_KEY를 .env에 넣으면 하루 25,000건까지 열린다" if e.code == 429
                  else f"HTTP {e.code}")
        return {"ok": False, "status": e.code, "reason": reason, "detail": detail, "url": url}
    except Exception as e:  # 네트워크·TLS·타임아웃
        return {"ok": False, "reason": str(e), "url": url}

    lr = data.get("lighthouseResult") or {}
    scores = {}
    for name, cat in (lr.get("categories") or {}).items():
        score = (cat or {}).get("score")
        scores[name] = None if score is None else round(score * 100)
    metrics = {}
    for audit_id, label in METRICS:
        audit = (lr.get("audits") or {}).get(audit_id) or {}
        if audit.get("displayValue"):
            metrics[label] = audit["displayValue"]
    return {
        "ok": True,
        "url": url,
        "strategy": strategy,
        "scores": scores,
        "metrics": metrics,
        "key_used": bool(key),
        "fetched_at": data.get("analysisUTCTimestamp") or "",
    }


def summary(rep: dict) -> str:
    if not rep.get("ok"):
        return f"PageSpeed 실패: {rep.get('reason') or rep.get('detail') or '알 수 없음'}"
    parts = []
    for name, score in rep.get("scores", {}).items():
        if score is None:
            continue
        parts.append(f"{LABELS.get(name, name)} {score}")
    met = " · ".join(f"{k} {v}" for k, v in rep.get("metrics", {}).items())
    head = f"PageSpeed {rep['strategy']} — " + " / ".join(parts)
    return f"{head}\n{met}" if met else head


if __name__ == "__main__":
    print(json.dumps(fetch(), ensure_ascii=False, indent=2))
