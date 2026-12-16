"""텔레그램 문구 공통 처리 — 이모지 정리와 안전한 분할.

수박이가 텔레그램으로 보내는 모든 글은 이 모듈을 지난다(`tg_bot._send`·`_tell`,
`notify.send`). 두 가지를 한 곳에서 보장한다.

    clean(text)              🍉만 남기고 나머지 이모지를 지운다(남은 공백 정리)
    split_text(text, limit)  한 통(4096자)을 넘으면 줄·문단 경계에서 나눈다 — 내용 손실 없음
    fit(text, limit)         한 통만 고칠 수 있는 곳(editMessageText)에서 줄 경계로 줄인다
    parts(text, limit)       clean + split (전송 직전에 쓰는 값)

이모지는 화면에서 크기·색이 제각각이라 줄이 어긋나 보이고, 잘라 보내면 문장이 중간에서
끊긴다. 그래서 상태 표시는 `[완료]`·`[실패]`·`[주의]` 같은 텍스트로 쓰고, 수박이 표식인
🍉만 남긴다. 이모지를 지운 자리에 남는 두 칸 공백과 줄 앞 공백은 여기서 한 번에 정리한다.
"""

from __future__ import annotations

import re

# 수박이 표식 — 이것만 남긴다.
KEEP = "\U0001F349"          # 🍉

# 텔레그램 한 통 상한은 4096자. 여유를 두고 이 값에서 나눈다.
LIMIT = 3900

# 이모지·그림문자 범위. 🍉(U+1F349)는 이 범위 안에 있으므로 아래에서 따로 살린다.
_EMOJI_CLASS = (
    "\U0001F000-\U0001FAFF"   # 그림 이모지·보충 기호
    "\u2300-\u23FF"           # ⌛ ⏳ ⏭ ⏸ ⏰
    "\u2600-\u26FF"           # ☀ ⚠ ☑
    "\u2700-\u27BF"           # ✅ ❌ ✔ ✗ (딩뱃)
    "\u2B00-\u2BFF"           # ⭐ ⬆
    "\u25B6\u25C0\u25BA\u25B8"  # ▶ ◀ ► ▸
    "\uFE0E\uFE0F\u20E3\u200D"  # 변형 선택자·키캡·ZWJ
    "\u203C\u2049\u2122\u2139\u3030\u303D\u3297\u3299"
)
_EMOJI_RUN = re.compile("[%s]+" % _EMOJI_CLASS)
_ONE_CHAR = re.compile("[%s]" % _EMOJI_CLASS)


def _drop(match: "re.Match[str]") -> str:
    """이모지 덩어리 → 🍉만 남긴 문자열."""
    return "".join(ch for ch in match.group(0) if ch == KEEP)


def clean(text) -> str:
    """🍉 외 이모지를 지우고, 지운 자리에 남은 공백을 정리한다.

    - 줄이 이모지로 시작하면 그 줄의 들여쓰기도 함께 지운다(빈 머리 방지).
    - 가운데 두 칸 이상 벌어진 공백은 한 칸으로 줄인다(들여쓰기는 그대로).
    - 줄 끝 공백은 지운다.
    """
    src = "" if text is None else str(text)
    if not src:
        return ""
    out = []
    for line in src.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        head = line.lstrip(" \t")
        emoji_head = bool(head) and head[0] != KEEP and bool(_ONE_CHAR.match(head[0]))
        fixed = _EMOJI_RUN.sub(_drop, line)
        fixed = re.sub(r"(?<=\S)[ \t]{2,}(?=\S)", " ", fixed)
        fixed = fixed.rstrip(" \t")
        if emoji_head:
            fixed = fixed.lstrip(" \t")
        out.append(fixed)
    return "\n".join(out)


def _cut_at(text: str, limit: int) -> int:
    """`limit` 이하에서 자를 위치 — 문단 → 줄 → 문장 → 낱말 순, 없으면 글자 경계."""
    window = text[:limit]
    floor = limit // 3
    for sep, keep in (("\n\n", 0), ("\n", 0), (". ", 1)):
        idx = window.rfind(sep)
        if idx >= floor:
            return idx + keep
    idx = window.rfind(" ")
    if idx >= floor:
        return idx + 1
    return limit


def split_text(text, limit: int = LIMIT) -> list[str]:
    """텔레그램 한 통 상한에 맞춰 나눈다. 내용은 줄이지 않는다(순서·글자 보존).

    가능하면 빈 줄(문단)에서, 그다음 줄바꿈에서, 그다음 문장 끝에서 나눈다. 한 줄이 통째로
    상한보다 길 때만 낱말 경계 → 글자 경계로 넘어간다. 각 조각은 `limit`자를 넘지 않는다.
    """
    src = "" if text is None else str(text)
    src = src.replace("\r\n", "\n").replace("\r", "\n").strip("\n")
    if not src.strip():
        return []
    if len(src) <= limit:
        return [src]
    parts: list[str] = []
    rest = src
    while len(rest) > limit:
        cut = _cut_at(rest, limit)
        head, rest = rest[:cut].rstrip(), rest[cut:]
        # 다음 조각 앞머리의 줄바꿈·공백만 걷어낸다(문장 중간이면 그대로).
        rest = rest.lstrip("\n")
        if head:
            parts.append(head)
    rest = rest.rstrip()
    if rest:
        parts.append(rest)
    return parts


def fit(text, limit: int = 4096) -> str:
    """한 통만 고칠 수 있는 곳(editMessageText)에서 `limit`자 안으로 줄인다.

    줄 경계에서 자르고, 잘렸다는 표시로 ` …`를 붙인다(중간에서 뚝 끊기지 않게).
    """
    src = "" if text is None else str(text)
    if len(src) <= limit:
        return src
    head = src[: max(1, limit - 2)]
    cut = head.rfind("\n")
    if cut < limit // 3:
        cut = head.rfind(" ")
    if cut <= 0:
        cut = len(head)
    return src[:cut].rstrip() + " …"


def parts(text, limit: int = LIMIT) -> list[str]:
    """전송 직전 값 — 이모지를 정리한 뒤 상한에 맞춰 나눈다."""
    return split_text(clean(text), limit)


def has_emoji(text) -> bool:
    """🍉 말고 이모지가 남아 있는가(점검·테스트용)."""
    src = "" if text is None else str(text)
    return any(ch != KEEP for run in _EMOJI_RUN.findall(src) for ch in run)


# ---------------------------------------------------------------------------
# 결과 판정 — 인박스 항목을 done으로 둘지 error로 둘지
# ---------------------------------------------------------------------------
# 예전에는 결과가 `[실패]`·`❌` 등으로 *시작할 때만* error였다. 그래서
# "PageSpeed 실패: …", "QA FAIL (…)", "QA: 결과를 읽지 못했다",
# "변경 없음: 04 (guide.html: find가 0번 나온다)"처럼 실패인데 done으로 적힌 항목이 쌓였다.
# 첫 줄만 본다 — 성공 결과의 뒷줄(예: "PR 올리기 실패")이나 대화 답변은 건드리지 않는다.

FAIL_PREFIXES = ("[실패]", "[주의]", "[?]", "\u274c", "\u26a0", "형식:")
_FAIL_WORDS = re.compile(r"실패|\bFAIL(?:ED)?\b|못\s*했|못\s*읽|찾지 못|오류|에러|\bError\b")
_PROVIDER_TAG = re.compile(r"^\[[\w.\-]+:[^\]]+\]")     # 대화 답변 머리표 [제공자:모델]
_NO_CHANGE_WHY = re.compile(r"^변경 없음:.*\(.+\)")        # 이유가 붙은 '변경 없음' = 지시를 못 함


def is_failure(result) -> bool:
    """인박스 결과 글이 실패인가(첫 줄 기준)."""
    lines = [ln.strip() for ln in str(result or "").splitlines() if ln.strip()]
    if not lines:
        return False
    first = lines[0]
    if first.startswith(FAIL_PREFIXES):
        return True
    bare = _EMOJI_RUN.sub("", first).strip()
    if _PROVIDER_TAG.match(bare):
        return False
    if _NO_CHANGE_WHY.match(bare):
        return True
    return bool(_FAIL_WORDS.search(bare))
