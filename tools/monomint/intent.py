"""한국어 문장 → 실행 의도(JSON).

`/`로 시작하지 않는 문장은 먼저 무료 모델(`router.ask`, light 티어)에게 의도를 묻는다.
모델이 죽어 있거나 JSON을 못 주면 아래 키워드 규칙이 대신 고른다. 실행 의도는 봇이
곧바로 실행하지 않고 `[🚀 바로 실행]`/`[❌ 취소]` 버튼을 띄우는 데 쓴다.

    classify("03 앱 버튼 좀 키워줘")
    → {"intent": "improve", "args": "03-five-sec 버튼 크기 확대", "summary": "03 버튼 키우기", "by": "model"}

의도: improve · build · qa · measure · collect · indexnow · psi · repo · status · chat
`EXEC_INTENTS`에 든 의도만 실행 버튼을 띄우고, `chat`은 기존 전략 대화로 간다.
"""

from __future__ import annotations


import json
import re

from tools.monomint import agent, repos, router

INTENTS = ("improve", "build", "qa", "measure", "collect", "indexnow", "psi", "repo", "status", "chat")
EXEC_INTENTS = ("improve", "build", "qa", "measure", "collect", "indexnow", "psi", "repo")

LABELS = {
    "improve": "개선",
    "build": "새로 만들기",
    "qa": "검증",
    "measure": "측정",
    "collect": "수집",
    "indexnow": "색인 알림",
    "psi": "속도 측정",
    "repo": "저장소 전환",
    "status": "상태",
    "chat": "대화",
}

# 인사·추임새는 모델을 부르지 않는다(토큰 0).
_FAST_CHAT = re.compile(r"^(ㅇㅋ+|ㅋㅋ+|ㅎㅎ+|넵|네|예|응|고마워|고맙|안녕|굿|좋아)[\s.!~?]*$")

_PROMPT = """[역할]
너는 MonoMint(1인 웹 스튜디오) 텔레그램 봇의 명령 분류기다. 대표의 한국어 문장 하나를 아래 의도 하나로 옮긴다.

[의도]
- improve: 이미 있는 앱·페이지의 화면·문구·동작을 고치거나 바꿔 달라. args="<앱 슬러그> <구체 지시>"
- build: 새 앱·도구·페이지를 만들어 달라. args="<만들 것>"
- qa: 검증·점검·"괜찮아?"처럼 현재 상태 확인. args=""
- measure: 방문자·GA4·검색 노출 수치. args=""
- collect: 트렌드·아이디어 수집. args=""
- indexnow: 검색엔진 색인 요청(구글·네이버에 알리기). args=""
- psi: 페이지 속도·성능 측정. args="[url]"
- repo: 저장소(사이트) 전환. args="<저장소 이름 또는 별칭>"
- status: 봇 상태·사용량·키 확인. args=""
- chat: 그 밖의 잡담·질문·정보 요청. args=""

[지금]
활성 저장소: {active}
저장소 별칭: {aliases}
앱 슬러그: {apps}

[출력 — 설명·코드블록 없이 JSON 하나만]
{{"intent":"...","args":"...","summary":"대표에게 보여줄 20자 이내 요약"}}

[문장]
{t}"""


def _apps() -> list[str]:
    try:
        return agent._apps()
    except Exception:
        return []


def _guess_slug(text: str) -> str:
    """문장에서 앱 슬러그를 집는다("03 앱", "연봉 계산기", "오빗")."""
    apps = _apps()
    low = (text or "").lower()
    for a in apps:
        if a.lower() in low:
            return a
    m = re.search(r"(?<!\d)(\d{2})(?!\d)", text or "")
    if m:
        for a in apps:
            if a.startswith(m.group(1) + "-"):
                return a
    flat = re.sub(r"[\s\-_]", "", low)
    for a in apps:
        core = re.sub(r"^(\d{2})[-_]", "", a).replace("-", "")
        if core and core in flat:
            return a
    return ""


def _norm(d: dict | None, text: str, by: str) -> dict:
    d = d if isinstance(d, dict) else {}
    it = str(d.get("intent") or "").strip().lower()
    if it not in INTENTS:
        it = "chat"
    args = str(d.get("args") or "").strip()
    summary = str(d.get("summary") or "").strip() or text[:40]
    if it == "repo":
        repo = repos.resolve(args) or repos.resolve(text)
        args = repo or args
    return {"intent": it, "args": args[:200], "summary": summary[:80], "by": by}


def _ask(text: str) -> dict:
    prompt = _PROMPT.format(
        active=repos.active(),
        aliases=", ".join(f"{repos.short(r['name'])}={'/'.join(r['aliases'][:2])}" for r in repos.KNOWN_REPOS),
        apps=", ".join(_apps()) or "없음",
        t=text[:400],
    )
    _prov, raw = router.ask(prompt, max_tokens=300, temperature=0.0, use_cache=True,
                            tier="light", thinking_level="LOW")
    d = agent._parse_json(raw)
    if not isinstance(d, dict) or "intent" not in d:
        raise ValueError("의도 JSON을 받지 못했다")
    return _norm(d, text, "model")


# ---------------------------------------------------------------------------
# 키워드 폴백 (모델·네트워크가 없을 때)
# ---------------------------------------------------------------------------

_REPO_WORDS = ("저장소", "리포", "repo", "레포", "사이트 바꿔", "사이트 전환")
_MOVE_WORDS = ("바꿔", "바꾸", "전환", "옮겨", "스위치", "switch", "변경")
_BUILD_WORDS = ("만들", "제작", "신규", "새 앱", "새로", "하나 더", "추가해")
_IMPROVE_WORDS = ("키워", "키우", "크게", "작게", "늘려", "줄여", "바꿔", "고쳐", "고치", "개선",
                  "수정", "굵게", "색", "글자", "문구", "넣어", "빼줘", "정렬", "간격")
_COLLECT_WORDS = ("트렌드", "수집", "긁어", "모아", "아이디어", "트렌드")
_QA_WORDS = ("괜찮", "검증", "qa", "점검", "이상없", "이상 없", "정상이", "통과", "깨진", "에러")
_MEASURE_WORDS = ("측정", "ga4", "gsc", "방문자", "노출", "클릭", "유입")
_INDEX_WORDS = ("색인", "indexnow", "인덱싱", "구글에 알려", "네이버에 알려")
_PSI_WORDS = ("페이지스피드", "속도", "성능", "psi", "점수")


def _has(text: str, words) -> bool:
    low = text.lower()
    return any(w in low for w in words)


def _build_args(text: str) -> str:
    out = re.sub(r"(만들어|만들|제작|하나|새로|새|좀|봐|줘|해)\s*", " ", text)
    out = re.sub(r"\s+앱\s*", " ", out)
    out = re.sub(r"\s+", " ", out).strip(" ,.…")
    return out[:60]


def _clean_instruction(text: str, slug: str = "") -> str:
    """문장에서 슬러그 언급·군더더기(좀·줘)를 덜어낸 지시문."""
    out = text
    if slug:
        out = out.replace(slug, " ")
        no = slug.split("-", 1)[0]
        out = re.sub(rf"(?<!\d){re.escape(no)}(?!\d)\s*앱?", " ", out)
    keep = [w for w in re.split(r"\s+", out) if w and w not in ("좀", "줘", "해줘", "줘요", "제발")]
    return re.sub(r"\s+", " ", " ".join(keep)).strip(" ,.…")


def _keyword(text: str) -> dict:
    t = (text or "").strip()
    low = t.lower()
    if _has(low, _REPO_WORDS) or any(alias in low for r in repos.KNOWN_REPOS for alias in r["aliases"]):
        if _has(low, _REPO_WORDS) or _has(low, _MOVE_WORDS):
            repo = ""
            for r in repos.KNOWN_REPOS:
                if low in (repos.short(r["name"]).lower(), r["name"].lower()) or any(
                        a in low for a in r["aliases"]):
                    repo = r["name"]
                    break
            nested = re.search(r"([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)", t)
            if not repo and nested:
                repo = nested.group(1)
            return _norm({"intent": "repo", "args": repo,
                          "summary": "저장소 전환" + (f" → {repos.short(repo)}" if repo else "")}, t, "keyword")
    if _has(low, _INDEX_WORDS):
        return _norm({"intent": "indexnow", "args": "", "summary": "색인 알림"}, t, "keyword")
    if _has(low, _PSI_WORDS):
        return _norm({"intent": "psi", "args": "", "summary": "속도 측정"}, t, "keyword")
    if _has(low, _MEASURE_WORDS):
        return _norm({"intent": "measure", "args": "", "summary": "지표 측정"}, t, "keyword")
    if _has(low, _COLLECT_WORDS):
        return _norm({"intent": "collect", "args": "", "summary": "트렌드 수집"}, t, "keyword")
    if _has(low, _QA_WORDS):
        return _norm({"intent": "qa", "args": "", "summary": "사이트 검증"}, t, "keyword")
    if _has(low, _BUILD_WORDS):
        return _norm({"intent": "build", "args": _build_args(t), "summary": _build_args(t) or "새 앱"}, t, "keyword")
    if _has(low, _IMPROVE_WORDS):
        slug = _guess_slug(t)
        body = _clean_instruction(t, slug)
        args = f"{slug} {body}".strip() if slug else body
        return _norm({"intent": "improve", "args": args, "summary": body[:40] or t[:40]}, t, "keyword")
    return _norm({"intent": "chat", "args": "", "summary": t[:40]}, t, "keyword")


def classify(text: str) -> dict:
    """문장 하나 → 의도 dict. 모델이 우선, 실패하면 키워드."""
    t = (text or "").strip()
    if not t:
        return {"intent": "chat", "args": "", "summary": "", "by": "empty"}
    if _FAST_CHAT.match(t):
        return {"intent": "chat", "args": "", "summary": t[:40], "by": "fast"}
    try:
        return _ask(t)
    except Exception as e:
        print(f"[의도 분류] 모델 실패({type(e).__name__}) — 키워드로 대신합니다", flush=True)
        return _keyword(t)


if __name__ == "__main__":
    import sys
    print(json.dumps(classify(" ".join(sys.argv[1:])), ensure_ascii=False, indent=1))
