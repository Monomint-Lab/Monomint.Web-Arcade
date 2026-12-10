"""IndexNow — 새 앱을 Bing·Naver·Yandex 등에 즉시 알린다 (무료, 키 발급 없음).

IndexNow는 "이 URL이 바뀌었다"만 알리는 공개 프로토콜이다. 검증은 호스트 루트에
키 파일이 있는지로 하고, 우리 키 파일은 저장소 루트에 커밋되어 GitHub Pages가
그대로 서빙한다(`{BASE}/{KEY}.txt`). 키는 사이트 주소의 UUID5라 어느 기기에서
실행해도 같은 이름·같은 내용이 나온다.

    python -m tools.monomint.cli indexnow            # sitemap.xml의 모든 URL
    python -m tools.monomint.cli indexnow --dry-run   # 전송 없이 페이로드만 확인
"""

from __future__ import annotations


import json
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade"
HOST = "monomint-lab.github.io"
ENDPOINT = "https://api.indexnow.org/indexnow"
SITEMAP = ROOT / "sitemap.xml"

# 고정 키: BASE의 UUID5. 32자 hex는 IndexNow가 허용하는 키 형식(8~128자)이다.
KEY = uuid.uuid5(uuid.NAMESPACE_URL, BASE).hex
KEY_FILE = ROOT / f"{KEY}.txt"


def ensure_key_file(path: Path | None = None) -> Path:
    """키 파일이 없으면 만든다. 내용은 키 문자열 한 줄."""
    p = Path(path) if path else KEY_FILE
    if not p.exists() or p.read_text(encoding="utf-8").strip() != KEY:
        p.write_text(KEY + "\n", encoding="utf-8")
    return p


def sitemap_urls() -> list[str]:
    import re

    if not SITEMAP.exists():
        return [f"{BASE}/"]
    text = SITEMAP.read_text(encoding="utf-8")
    return re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", text)


def build_payload(urls: list[str] | None = None) -> dict:
    urls = [u for u in (urls or sitemap_urls()) if u.startswith(BASE)]
    return {
        "host": HOST,
        "key": KEY,
        "keyLocation": f"{BASE}/{KEY}.txt",
        "urlList": urls[:10000],
    }


def ping(urls: list[str] | None = None, dry_run: bool = False, timeout: int = 25) -> dict:
    """IndexNow에 URL 목록을 알린다. 응답 200/202면 접수 성공."""
    ensure_key_file()
    payload = build_payload(urls)
    if not payload["urlList"]:
        return {"ok": False, "reason": "보낼 URL이 없다", "key": KEY}
    if dry_run:
        return {"ok": True, "dry_run": True, "key": KEY, "key_file": KEY_FILE.name,
                "count": len(payload["urlList"]), "payload": payload}
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        ENDPOINT, data=body, method="POST",
        headers={"Content-Type": "application/json; charset=utf-8",
                 "User-Agent": "MonoMint-IndexNow/1.0 (+%s/)" % BASE},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            code = resp.status
            text = resp.read().decode("utf-8", "replace")[:200]
    except urllib.error.HTTPError as e:
        code = e.code
        try:
            text = e.read().decode("utf-8", "replace")[:200]
        except Exception:
            text = ""
    except Exception as e:  # 네트워크·TLS·타임아웃
        return {"ok": False, "reason": str(e), "key": KEY, "count": len(payload["urlList"])}
    return {
        "ok": code in (200, 202),
        "status": code,
        "detail": text,
        "key": KEY,
        "key_file": KEY_FILE.name,
        "count": len(payload["urlList"]),
    }


def summary(rep: dict) -> str:
    if rep.get("dry_run"):
        return f"IndexNow 미리보기: URL {rep['count']}개 · 키 {rep['key_file']} (전송 안 함)"
    if rep.get("ok"):
        return f"IndexNow 접수 완료: URL {rep['count']}개 (HTTP {rep.get('status')})"
    return f"IndexNow 실패: {rep.get('status') or '-'} {rep.get('reason') or rep.get('detail') or ''}".strip()


if __name__ == "__main__":
    print(json.dumps(ping(dry_run=True), ensure_ascii=False, indent=2))
