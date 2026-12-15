from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

CONFIG_DIR = Path.home() / ".config" / "monomint"
ENV_FILE = CONFIG_DIR / ".env"
CACHE_DIR = CONFIG_DIR / "cache"
STATE_FILE = Path(__file__).resolve().parent / "state.json"

PROVIDERS = [
    ("groq", "GROQ_API_KEY", "Groq"),
    ("ai_studio_1", "GEMINI_API_KEY_1", "AI Studio 1"),
    ("ai_studio_2", "GEMINI_API_KEY_2", "AI Studio 2"),
    ("ai_studio_3", "GEMINI_API_KEY_3", "AI Studio 3"),
    ("openrouter", "OPENROUTER_API_KEY", "OpenRouter"),
    # Workers AI는 토큰과 계정 ID가 둘 다 있어야 호출된다(무료 일일 할당량).
    ("cloudflare", "CLOUDFLARE_API_TOKEN", "Cloudflare Workers AI"),
    # 맥미니 로컬 게이트웨이(FreeLLMAPI). 키가 없으면 건너뛴다. models.json에
    # `freellm/auto:<프로필>`을 넣은 티어에서만 호출한다(빼면 즉시 예전 동작).
    ("freellm", "FREELLM_API_KEY", "FreeLLMAPI (로컬)"),
    # Z.ai GLM — 무료 Flash 모델(카드 없이 이메일 가입만). 클라우드의 마지막 줄이고
    # 로컬(Ollama·Gemini CLI)보다 앞이다. 아래 MODEL_CANDIDATES의 glm-* 이름만 호출한다.
    #   ZAI_API_KEY   https://z.ai → API Keys → Standard key (Coding Plan 키 아님)
    ("zai", "ZAI_API_KEY", "Z.ai GLM"),
]

# 로컬 추론(맥미니 Ollama)과 맥미니 Gemini CLI. API 키가 없고, 그 기기에
# 설치된 경우에만 쓰인다. 상태·사용량 출력은 PROVIDERS + LOCAL_PROVIDERS를 함께 본다.
#
# 클라우드 전담 모드: 수박이(autoloop)처럼 로컬 소형 모델의 JSON 깨짐·반복 루프를
# 피해야 하는 일은 이 두 제공자를 체인에서 아예 뺀다. 기본은 꺼짐(예전 동작 그대로)이고,
# ask(cloud_only=True) 또는 MONOMINT_CLOUD_ONLY=1로 켠다. 로컬 작업은 ollama_worker.py가
# 따로 맡는다(수박이의 클라우드 무료 한도를 나눠 쓰지 않는다).
CLOUD_ONLY_ENV = "MONOMINT_CLOUD_ONLY"

OLLAMA_ID = "ollama"
OLLAMA_LABEL = "Ollama (로컬)"
GEMINI_CLI_ID = "gemini_cli"
GEMINI_CLI_LABEL = "Gemini CLI (로컬)"
LOCAL_PROVIDERS = [(OLLAMA_ID, "", OLLAMA_LABEL), (GEMINI_CLI_ID, "", GEMINI_CLI_LABEL)]
ALL_PROVIDERS = PROVIDERS + LOCAL_PROVIDERS
LOCAL_IDS = (OLLAMA_ID, GEMINI_CLI_ID)

# --- 무료 모델 함대 -----------------------------------------------------------
# 여기 있는 이름만 남긴다. 한 번도 응답을 못 받은 이름을 넣으면 호출마다 404가
# 쌓이고, 그 404가 전체 지연을 만든다. 새 모델을 넣기 전에 `test-ai`로 확인한다.
GEMINI_LITE = "gemini-3.5-flash-lite"
OSS_SMALL = "openai/gpt-oss-20b"
OSS_LARGE = "openai/gpt-oss-120b"
ROUTER_FREE = "openrouter/free"
CF_LLAMA = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
# Z.ai는 무료 Flash 계열만 쓴다(입력·출력 모두 $0, 기간 제한 없음). 이름은
# `glm-`으로 시작하고, providers_for()가 이 접두사로 제공자를 고른다.
ZAI_FLASH = "glm-4.7-flash"
ZAI_FLASH_SMALL = "glm-4.5-flash"

MODEL_CANDIDATES = {
    "groq": [OSS_LARGE, OSS_SMALL],
    "ai_studio_1": [GEMINI_LITE],
    "ai_studio_2": [GEMINI_LITE],
    "ai_studio_3": [GEMINI_LITE],
    "openrouter": [ROUTER_FREE],
    "cloudflare": [CF_LLAMA],
    "zai": [ZAI_FLASH, ZAI_FLASH_SMALL],
}

# 예전 버전이 뱉던 이름들. 어느 제공자에서도 404다. 사용자의 models.json에 남아
# 있어도 호출하지 않고 걸러낸다(모델 목록을 지우지 않아도 되게).
RETIRED_MODELS = {
    "gemini-4-hydrogen",
    "gemini-3.6-flash",
    "gemini-3.8-flash",
    "qwen/qwen3.8-27b",
}

# 서킷 브레이커: 실패한 (제공자, 모델)은 잠시 건너뛴다.
COOLDOWN_404 = 3600      # 없는 모델은 한 시간
COOLDOWN_SOFT = 600      # 429·5xx는 10분
COOLDOWN_DOWN = 120      # 연결 거부(서버 꺼짐·망 끊김)는 2분
COOLDOWN_MAX = 64        # state.json이 무한히 자라지 않게

# 반복 루프 가드: 같은 줄·구절이 연속으로 되풀이되는 응답(로컬 소형 모델에서 잦다)은
# 실패로 보고 다음 제공자로 넘어간다. 그 (제공자, 모델)은 잠시 쉰다.
REPEAT_LOOP_MIN_UNIT = 12       # 반복 단위 최소 길이(문자)
REPEAT_LOOP_MIN_REPEATS = 4     # 같은 단위가 연속으로 나와야 하는 횟수
REPEAT_LOOP_MAX_UNIT = 120      # 반복 단위 최대 길이(문자)
REPEAT_LOOP_SCAN_CHARS = 6000   # 분석할 최대 문자 수(긴 응답에서도 비용 고정)
COOLDOWN_REPEAT = 300           # 반복 루프를 낸 모델은 5분 쉰다


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    if ENV_FILE.exists():
        for raw in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and v and "\uc5ec\uae30\uc5d0" not in v:
                env[k] = v
                os.environ.setdefault(k, v)
    return env


def get_key_status() -> dict[str, bool]:
    env = load_env()
    return {pid: bool(env.get(env_name) or os.environ.get(env_name)) for pid, env_name, _ in PROVIDERS}


# --- state / 서킷 브레이커 ----------------------------------------------------

def load_state() -> dict:
    state: dict = {}
    if STATE_FILE.exists():
        try:
            raw = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                state = raw
        except (OSError, ValueError):
            state = {}
    # 없는 키만 채운다. 저장할 때 기존 파일에 없는 키를 새로 만들지 않는다.
    state.setdefault("daily_counts", {})
    state.setdefault("cooldowns", {})
    return state


def save_state(state: dict) -> None:
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def _bump_count(provider: str) -> None:
    state = load_state()
    today = date.today().isoformat()
    counts = state.get("daily_counts", {})
    if counts.get("date") != today:
        counts = {"date": today, **{p[0]: 0 for p in ALL_PROVIDERS}}
    counts[provider] = counts.get(provider, 0) + 1
    state["daily_counts"] = counts
    save_state(state)


def cooldown_key(pid: str, model: str) -> str:
    return f"{pid}:{model}"


def cooling_until(state: dict, pid: str, model: str) -> int:
    """그 (제공자, 모델)이 쉬는 중이면 만료 epoch, 아니면 0."""
    try:
        return int((state.get("cooldowns") or {}).get(cooldown_key(pid, model), 0) or 0)
    except (TypeError, ValueError):
        return 0


def is_cooling(pid: str, model: str, state: dict | None = None) -> bool:
    state = load_state() if state is None else state
    return cooling_until(state, pid, model) > int(time.time())


def cooldown_seconds(err: BaseException) -> int:
    """실패를 몇 초 쉴지로 옮긴다. 쉴 필요가 없는 실패는 0."""
    if isinstance(err, urllib.error.HTTPError):
        if err.code == 404:
            return COOLDOWN_404
        if err.code == 429 or 500 <= err.code < 600:
            return COOLDOWN_SOFT
        return 0
    msg = str(err).lower()
    if isinstance(err, urllib.error.URLError):
        reason = getattr(err, "reason", "")
        if isinstance(reason, ConnectionError) or "refused" in str(reason).lower():
            return COOLDOWN_DOWN
    if "not found" in msg or "does not exist" in msg or "is not supported" in msg:
        return COOLDOWN_404
    if "rate limit" in msg or "quota" in msg or "overloaded" in msg or "timeout" in msg or "timed out" in msg:
        return COOLDOWN_SOFT
    return 0


def mark_cooldown(pid: str, model: str, seconds: int) -> None:
    if seconds <= 0:
        return
    now = int(time.time())
    state = load_state()
    live = {}
    for k, v in (state.get("cooldowns") or {}).items():
        try:
            exp = int(v)
        except (TypeError, ValueError):
            continue
        if exp > now:
            live[k] = exp
    live[cooldown_key(pid, model)] = now + seconds
    if len(live) > COOLDOWN_MAX:
        live = dict(sorted(live.items(), key=lambda kv: kv[1])[-COOLDOWN_MAX:])
    state["cooldowns"] = live
    save_state(state)


def active_cooldowns() -> dict[str, int]:
    """지금 쉬는 중인 (제공자:모델) -> 남은 초. status 출력용."""
    now = int(time.time())
    out = {}
    for k, v in (load_state().get("cooldowns") or {}).items():
        try:
            left = int(v) - now
        except (TypeError, ValueError):
            continue
        if left > 0:
            out[k] = left
    return out


# --- 반복 루프 가드 ----------------------------------------------------------

def _has_repetition_loop(text: str) -> bool:
    """같은 줄이나 같은 구절이 비정상적으로 연속 반복되는 응답인지 본다.

    소형 로컬 모델이 문장 하나를 무한히 되풀이하는 경우를 잡는다. 짧은 맞장구
    ("네. 네.")나 정상 목록은 걸리지 않도록, 반복 단위가 12자 이상이고 같은 것이
    4번 이상 연속일 때만 참이다. 줄바꿈을 무시한 압축 문자열도 함께 본다
    (구절 반복이 줄마다 나뉘어 있어도 잡는다).
    """
    if not text:
        return False
    body = text[:REPEAT_LOOP_SCAN_CHARS]
    run, prev = 0, None
    for raw in body.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line == prev:
            run += 1
        else:
            prev, run = line, 1
        if run >= REPEAT_LOOP_MIN_REPEATS and len(line) >= REPEAT_LOOP_MIN_UNIT:
            return True
    compact = re.sub(r"\s+", " ", body).strip()
    n = len(compact)
    if n < REPEAT_LOOP_MIN_UNIT * REPEAT_LOOP_MIN_REPEATS:
        return False
    top = min(REPEAT_LOOP_MAX_UNIT, n // REPEAT_LOOP_MIN_REPEATS)
    for unit in range(REPEAT_LOOP_MIN_UNIT, top + 1, 2):
        span = unit * REPEAT_LOOP_MIN_REPEATS
        limit = n - span
        i = 0
        while i <= limit:
            # 앞 두 글자가 같은 자리만 후보로 본다(비교 비용을 낮춘다).
            if compact[i:i + 2] == compact[i + unit:i + unit + 2]:
                block = compact[i:i + unit]
                if compact[i + unit:i + span] == block * (REPEAT_LOOP_MIN_REPEATS - 1):
                    return True
            i += 1
    return False


# --- 모델 호출 ---------------------------------------------------------------

def _post_json(url: str, payload: dict, headers: dict[str, str], timeout: float = 60) -> dict:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _env(name: str) -> str:
    return load_env().get(name) or os.environ.get(name, "")


def cloud_only_default() -> bool:
    """환경변수 기본값. MONOMINT_CLOUD_ONLY=1/true/on/yes면 클라우드 전담."""
    return (_env(CLOUD_ONLY_ENV) or "").strip().lower() in ("1", "true", "on", "yes", "y")


# --- 로컬 Ollama (맥미니) -----------------------------------------------------
# .env에서 읽는 값:
#   OLLAMA_BASE_URL   서버 주소(기본 http://127.0.0.1:11434)
#   OLLAMA_MODEL      쓸 모델 이름(비우면 설치된 모델에서 자동 선택)
#   OLLAMA_PRIORITY   first = 로컬 최우선 / fallback(기본) = 클라우드 다음 마지막 줄
#   OLLAMA_TIMEOUT    한 번 생성에 기다릴 초(기본 180) · OLLAMA_NUM_CTX 기본 8192
#   OLLAMA_MAX_TOKENS 로컬이 낼 최대 토큰(기본 2048, 요청값보다 크면 요청값)
OLLAMA_DEFAULT_URL = "http://127.0.0.1:11434"
OLLAMA_TAGS_TIMEOUT = 1.0   # 생존 확인은 짧게. 꺼져 있으면 즉시 실패해야 클라우드가 안 늦는다.
OLLAMA_PROBE_TTL = 60       # 서버·모델 목록을 다시 물어보기까지(초)
# 자동 선택 순서: 16GB에서 돌아가면서 코드·한국어에 강한 작은 모델부터.
OLLAMA_MODEL_PREFER = ("qwen2.5-coder", "qwen2.5", "qwen3", "qwen", "deepseek-coder", "codellama", "llama3", "gemma")


def ollama_base_url() -> str:
    return (_env("OLLAMA_BASE_URL") or OLLAMA_DEFAULT_URL).strip().rstrip("/")


def ollama_priority() -> str:
    """'first'면 로컬 최우선, 그 밖에는 클라우드 무료 API 다음 마지막 줄(fallback)."""
    return "first" if (_env("OLLAMA_PRIORITY") or "").strip().lower() == "first" else "fallback"


def _ollama_num(name: str, default: int) -> int:
    try:
        val = int(str(_env(name) or "").strip())
    except (TypeError, ValueError):
        return default
    return val if val > 0 else default


def _ollama_float(name: str, default: float) -> float:
    try:
        val = float(str(_env(name) or "").strip())
    except (TypeError, ValueError):
        return default
    return val if val > 0 else default


_ollama_cache = {"at": 0.0, "up": False, "models": [], "base": ""}


def _ollama_probe(force: bool = False) -> dict:
    """`/api/tags`로 서버 생존과 설치된 모델을 본다. 결과는 OLLAMA_PROBE_TTL초 캐시.

    꺼져 있는 기기(Codespaces·클라우드)에서는 연결이 즉시 거부되므로 클라우드
    호출 경로에 지연을 더하지 않는다. 결과가 없으면 조용히 빈 목록을 돌려준다.
    """
    base = ollama_base_url()
    now = time.time()
    c = _ollama_cache
    if not force and c["base"] == base and (now - c["at"]) < OLLAMA_PROBE_TTL:
        return c
    up, models = False, []
    try:
        req = urllib.request.Request(f"{base}/api/tags", headers={"User-Agent": "monomint-cli/1.0"})
        with urllib.request.urlopen(req, timeout=OLLAMA_TAGS_TIMEOUT) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        for m in (data.get("models") if isinstance(data, dict) else None) or []:
            name = ""
            if isinstance(m, dict):
                name = str(m.get("name") or m.get("model") or "").strip()
            if name and name not in models:
                models.append(name)
        up = True
    except Exception:
        up, models = False, []
    c.update({"at": now, "up": up, "models": models, "base": base})
    return c


def _pick_ollama_model(models: list[str]) -> str:
    """임베딩 모델은 대화에 못 쓰니 빼고, OLLAMA_MODEL_PREFER 순서로 고른다."""
    chat = [m for m in models if "embed" not in m.lower()]
    for want in OLLAMA_MODEL_PREFER:
        for m in chat:
            if want in m.lower():
                return m
    return chat[0] if chat else ""


def ollama_model(force: bool = False) -> str:
    """OLLAMA_MODEL이 있으면 그 이름, 없으면 설치된 모델에서 자동 선택. 없으면 ''."""
    want = (_env("OLLAMA_MODEL") or "").strip()
    if want:
        return want
    probe = _ollama_probe(force)
    return _pick_ollama_model(probe["models"]) if probe["up"] else ""


def ollama_status(force: bool = False) -> dict:
    """status·test-ai 출력용: 서버 생존, 고를 모델, 설치 목록, 우선순위."""
    probe = _ollama_probe(force)
    want = (_env("OLLAMA_MODEL") or "").strip()
    return {
        "up": bool(probe["up"]),
        "base": probe["base"],
        "model": want or (_pick_ollama_model(probe["models"]) if probe["up"] else ""),
        "models": list(probe["models"]),
        "priority": ollama_priority(),
        "explicit": bool(want),
    }


def ollama_summary(force: bool = False) -> str:
    """한 줄 요약. 서버가 없으면 클라우드만 쓴다는 것까지 같이 말한다."""
    o = ollama_status(force)
    if not o["up"]:
        return f"서버 없음 ({o['base']}) → 클라우드만 사용"
    if not o["model"]:
        return f"서버 있음·모델 없음 ({o['base']}) → ollama pull <모델> 필요"
    how = "지정" if o["explicit"] else "자동"
    return f"{o['model']} ({how}) · 모델 {len(o['models'])}개 · 우선순위 {o['priority']}"


# --- Gemini CLI (맥미니) ------------------------------------------------------
# 맥미니에 설치·로그인된 Google Gemini CLI(`gemini`)의 계정 무료 할당량을 쓴다.
# API 키가 필요 없고, `gemini` 실행 파일이 없는 기기(CI·클라우드 서버)에서는
# 조용히 건너뛴다 → 기존 클라우드 경로의 동작·지연에 영향이 없다.
#   GEMINI_CLI_ENABLE   0 = 끔 (기본 켜짐)
#   GEMINI_CLI_BIN      실행 파일 경로·이름 오버라이드 (기본 shutil.which("gemini"))
#   GEMINI_CLI_MODEL    모델 이름 (비우면 CLI 기본값 · 설정했을 때만 -m <model>)
#   GEMINI_CLI_PRIORITY first = 최우선 / fallback(기본) = 클라우드 다음·Ollama 앞 /
#                       last = 맨 끝(Ollama 뒤)
#   GEMINI_CLI_TIMEOUT  한 번 생성에 기다릴 초 (기본 120)
GEMINI_CLI_DEFAULT_MODEL = "default"   # 모델 미지정 시 서킷 브레이커 키·표시용 이름
GEMINI_CLI_JSON_HINT = "\n\n반드시 다른 설명 없이 JSON 하나만 출력해. 코드펜스(```)와 머리말·꼬리말은 붙이지 마."


def gemini_cli_enabled() -> bool:
    return (_env("GEMINI_CLI_ENABLE") or "").strip().lower() not in ("0", "false", "off", "no")


def gemini_cli_bin() -> str:
    """쓸 수 있는 `gemini` 실행 파일 경로. 없거나 꺼져 있으면 ''.

    subprocess를 띄우지 않고 `which`/경로 확인만 하므로 체인 판정에 지연이 없다.
    """
    if not gemini_cli_enabled():
        return ""
    want = (_env("GEMINI_CLI_BIN") or "").strip()
    if want:
        if os.path.sep in want or os.path.isabs(want):
            return want if os.path.isfile(want) and os.access(want, os.X_OK) else ""
        return shutil.which(want) or ""
    return shutil.which("gemini") or ""


def gemini_cli_model() -> str:
    return (_env("GEMINI_CLI_MODEL") or "").strip()


def gemini_cli_priority() -> str:
    """'first' = 최우선 / 'last' = 맨 끝 / 그 밖에는 클라우드 다음·Ollama 앞(fallback)."""
    p = (_env("GEMINI_CLI_PRIORITY") or "").strip().lower()
    return p if p in ("first", "last") else "fallback"


def _gemini_cli_timeout() -> int:
    try:
        val = int(str(_env("GEMINI_CLI_TIMEOUT") or "").strip())
    except (TypeError, ValueError):
        return 120
    return val if val > 0 else 120


def gemini_cli_status() -> dict:
    """status·test-ai 출력용: 설치 여부, 경로, 지정 모델, 우선순위."""
    path = gemini_cli_bin()
    return {
        "up": bool(path),
        "bin": path,
        "enabled": gemini_cli_enabled(),
        "model": gemini_cli_model(),
        "priority": gemini_cli_priority(),
    }


def gemini_cli_summary() -> str:
    """`/status` 한 줄. 미설치(클라우드·CI)면 그렇게만 말하고 끝낸다."""
    g = gemini_cli_status()
    if not g["enabled"]:
        return "끔 (GEMINI_CLI_ENABLE=0)"
    if not g["up"]:
        return "미설치 (gemini 없음 → 건너뜀)"
    model = g["model"] or "CLI 기본"
    return f"{model} · 우선순위 {g['priority']} · {g['bin']}"


def _strip_code_fence(text: str) -> str:
    """모델이 붙인 ```json … ``` 펜스를 벗긴다(JSON 모드 응답 정리)."""
    t = text.strip()
    if t.startswith("```"):
        nl = t.find("\n")
        if nl != -1:
            t = t[nl + 1:]
        if t.rstrip().endswith("```"):
            t = t.rstrip()[:-3]
    return t.strip()


def _call_gemini_cli(prompt: str, want_json: bool = False) -> str:
    """`gemini -p <prompt>` 한 번. 실패는 cooldown_seconds()가 알아듣는 말로 올린다."""
    path = gemini_cli_bin()
    if not path:
        raise RuntimeError("Gemini CLI 없음 (gemini 미설치 → 건너뜀)")
    args = [path]
    model = gemini_cli_model()
    if model:
        args += ["-m", model]
    args += ["-p", prompt + (GEMINI_CLI_JSON_HINT if want_json else "")]
    timeout = _gemini_cli_timeout()
    try:
        # stdin은 막는다: 혹시 입력을 기다리는 상황이라도 멈추지 않고 timeout으로 끝난다.
        proc = subprocess.run(args, capture_output=True, text=True, timeout=timeout,
                              stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        raise RuntimeError(f"Gemini CLI timeout ({timeout}s)")
    except FileNotFoundError:
        raise RuntimeError(f"Gemini CLI 실행 파일 없음 ({path})")
    except OSError as e:
        raise RuntimeError(f"Gemini CLI 실행 실패: {e}")
    out = (proc.stdout or "").strip()
    err = (proc.stderr or "").strip()
    if proc.returncode != 0:
        raise RuntimeError(f"Gemini CLI 오류({proc.returncode}): {(err or out)[:300]}")
    low = err.lower()
    # 종료 코드가 0이어도 할당량 경고만 남기고 빈 답을 주는 경우가 있다.
    if not out and any(k in low for k in ("429", "quota", "rate limit", "resource_exhausted", "exceeded")):
        raise RuntimeError(f"Gemini CLI 한도 초과: {err[:300]}")
    return _strip_code_fence(out) if want_json else out


def provider_ready(pid: str, token: str = "") -> bool:
    """토큰 말고도 필요한 값이 있는 제공자(Cloudflare 계정 ID)까지 확인한다."""
    if pid == OLLAMA_ID:
        # 키가 없다. 서버·모델 확인은 실제로 부를 때(체인에서 닿을 때) 한다.
        return True
    if pid == GEMINI_CLI_ID:
        # 키가 없다. `gemini` 실행 파일이 있는 기기에서만 참(클라우드·CI는 거짓).
        return bool(gemini_cli_bin())
    if not token:
        return False
    if pid == "cloudflare":
        return bool(_env("CLOUDFLARE_ACCOUNT_ID"))
    return True


def _call_model(provider: str, model: str, api_key: str, prompt: str, max_tokens: int, temperature: float, thinking_level: str = "MEDIUM", want_json: bool = False) -> str:
    if provider == GEMINI_CLI_ID:
        # CLI는 max_tokens·temperature 플래그를 받지 않는다. 시간 한도는 GEMINI_CLI_TIMEOUT.
        return _call_gemini_cli(prompt, want_json=want_json)
    if provider == OLLAMA_ID:
        data = _post_json(
            f"{ollama_base_url()}/api/chat",
            {
                "model": model.removeprefix("ollama/"),
                "messages": [{"role": "user", "content": prompt}],
                "stream": False,
                "options": {
                    "temperature": temperature,
                    "num_predict": min(max_tokens, _ollama_num("OLLAMA_MAX_TOKENS", 2048)),
                    "num_ctx": _ollama_num("OLLAMA_NUM_CTX", 8192),
                    # 반복 루프 기본 방어. 1.0이 페널티 없음, 1.15는 되풀이를 눌러 준다.
                    "repeat_penalty": _ollama_float("OLLAMA_REPEAT_PENALTY", 1.15),
                    "repeat_last_n": _ollama_num("OLLAMA_REPEAT_LAST_N", 256),
                },
            },
            {"Content-Type": "application/json", "User-Agent": "monomint-cli/1.0"},
            timeout=_ollama_num("OLLAMA_TIMEOUT", 180),
        )
        if isinstance(data, dict) and data.get("error"):
            raise RuntimeError(f"Ollama 오류: {str(data.get('error'))[:200]}")
        msg = data.get("message") if isinstance(data, dict) else None
        text = str((msg or {}).get("content") or "").strip() if isinstance(msg, dict) else ""
        if not text and isinstance(msg, dict):
            # qwen3 계열은 생각(thinking)만 내놓고 끝날 때가 있다.
            text = str(msg.get("thinking") or "").strip()
        if not text and isinstance(data, dict):
            text = str(data.get("response") or "").strip()
        return text
    if provider == "cloudflare":
        account = _env("CLOUDFLARE_ACCOUNT_ID")
        if not account:
            raise RuntimeError("CLOUDFLARE_ACCOUNT_ID 미설정")
        data = _post_json(
            f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/{model}",
            {
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": max_tokens,
                "temperature": temperature,
            },
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "monomint-cli/1.0",
            },
        )
        if data.get("success") is False:
            raise RuntimeError(f"Workers AI 오류: {json.dumps(data.get('errors'), ensure_ascii=False)[:200]}")
        result = data.get("result") or {}
        if isinstance(result, dict):
            return (result.get("response") or "").strip()
        return str(result).strip()
    if provider == "zai":
        # Z.ai GLM(OpenAI 호환). 무료 Flash 모델은 생각(reasoning)만 내놓고
        # content가 빈 경우가 있어 두 자리를 모두 본다.
        data = _post_json(
            "https://api.z.ai/api/paas/v4/chat/completions",
            {
                "model": model.removeprefix("zai/"),
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": max_tokens,
                "temperature": temperature,
                "stream": False,
            },
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "monomint-cli/1.0",
                "Accept-Language": "ko-KR",
            },
        )
        choice = (data.get("choices") or [{}])[0] if isinstance(data, dict) else {}
        msg = (choice or {}).get("message") or {}
        text = str(msg.get("content") or "").strip()
        if not text:
            text = str(msg.get("reasoning_content") or "").strip()
        return text
    if provider == "freellm":
        base = (_env("FREELLM_BASE_URL") or "http://127.0.0.1:3001/v1").rstrip("/")
        data = _post_json(
            f"{base}/chat/completions",
            {
                "model": model.removeprefix("freellm/"),
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": max_tokens,
                "temperature": temperature,
                "stream": False,
            },
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "monomint-cli/1.0",
            },
        )
        return (data["choices"][0]["message"].get("content") or "").strip()
    if provider == "groq":
        data = _post_json(
            "https://api.groq.com/openai/v1/chat/completions",
            {
                "model": model.removeprefix("ollama/"),
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": max_tokens,
                "temperature": temperature, "reasoning_effort": "low",
            },
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "monomint-cli/1.0",
            },
        )
        msg = data["choices"][0]["message"]
        return (msg.get("content") or "").strip()
    elif provider.startswith("ai_studio_"):
        contents, full = [{"role": "user", "parts": [{"text": prompt}]}], []
        # thinkingConfig는 thinkingLevel을 받는 모델에만 싣는다. 무료 함대의
        # flash-lite는 이 필드를 모르는 값으로 보면 400을 돌려준다.
        cfg = {**( {"thinkingConfig": {"thinkingLevel": thinking_level}} if "hydrogen" in model else {}),
               "maxOutputTokens": max_tokens, "temperature": temperature}
        for _ in range(11):
            data = _post_json(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}", {"contents": contents, "generationConfig": cfg}, {"Content-Type": "application/json"})
            cand = data["candidates"][0]
            chunk = "".join(p.get("text", "") for p in cand["content"].get("parts", []))
            full.append(chunk)
            if cand.get("finishReason") != "MAX_TOKENS" or not chunk: break
            contents += [{"role": "model", "parts": [{"text": chunk}]}, {"role": "user", "parts": [{"text": "끊긴 바로 다음부터 이어서 끝까지 답해줘."}]}]
        return "".join(full).strip()
    elif provider == "openrouter":
        data = _post_json(
            "https://openrouter.ai/api/v1/chat/completions",
            {
                "model": model.removeprefix("ollama/"),
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": max_tokens,
                "temperature": temperature,
            },
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "HTTP-Referer": "https://github.com/Monomint-Lab",
                "X-Title": "Monomint",
            },
        )
        msg = data["choices"][0]["message"]
        return (msg.get("content") or "").strip()
    raise ValueError(f"Unknown provider: {provider}")


def providers_for(model: str) -> list[str]:
    if model.startswith("freellm/"):
        return ["freellm"]
    if model.startswith("gemini-"):
        return ["ai_studio_1", "ai_studio_2", "ai_studio_3"]
    if model.startswith(("openai/", "qwen/")):
        return ["groq"]
    if model == CF_LLAMA or model.startswith("@cf/"):
        return ["cloudflare"]
    if model.startswith("glm-") or model.startswith("zai/"):
        return ["zai"]
    if model.startswith("openrouter/"):
        return ["openrouter"]
    return []


def call_provider(provider: str, prompt: str, max_tokens: int = 1024, temperature: float = 0.3, want_json: bool = False) -> str:
    if provider == GEMINI_CLI_ID:
        if not gemini_cli_bin():
            raise RuntimeError("Gemini CLI 없음 (gemini 미설치 → 건너뜀)")
        text = _call_gemini_cli(prompt, want_json=want_json)
        if not text:
            raise RuntimeError("Gemini CLI 빈 응답")
        _bump_count(GEMINI_CLI_ID)
        return text
    if provider == OLLAMA_ID:
        model = ollama_model(force=True)
        if not model:
            raise RuntimeError(f"Ollama 서버·모델 없음 ({ollama_base_url()})")
        text = _call_model(OLLAMA_ID, model, "", prompt, max_tokens, temperature)
        if not text:
            raise RuntimeError("Ollama 빈 응답")
        if _has_repetition_loop(text):
            raise RuntimeError("Ollama 반복 루프 응답")
        _bump_count(OLLAMA_ID)
        return text
    env = load_env()
    key_map = {pid: env.get(env_name) or os.environ.get(env_name, "") for pid, env_name, _ in PROVIDERS}
    api_key = key_map.get(provider, "")
    if not api_key:
        raise RuntimeError("Missing API key")

    last_err = None
    for model in MODEL_CANDIDATES.get(provider, []):
        if not provider_ready(provider, api_key) or is_cooling(provider, model):
            continue
        try:
            text = _call_model(provider, model, api_key, prompt, max_tokens, temperature, want_json=want_json)
            if not text:
                continue
            if _has_repetition_loop(text):
                continue
            _bump_count(provider)
            return text
        except urllib.error.HTTPError as e:
            last_err = e
            mark_cooldown(provider, model, cooldown_seconds(e))
            if e.code in (400, 404, 429, 503):
                continue
            raise
        except urllib.error.URLError as e:
            last_err = e
            mark_cooldown(provider, model, cooldown_seconds(e))
            continue
    if last_err:
        raise last_err
    raise RuntimeError(f"{provider}: empty response")


MODELS_FILE = CONFIG_DIR / "models.json"
DEFAULT_TIERS = {
    "light": [GEMINI_LITE, OSS_SMALL],
    "hard": [OSS_LARGE, GEMINI_LITE, OSS_SMALL],
    # 앞의 두 제공자가 모두 죽었을 때만 닿는 마지막 줄. Cloudflare는 계정 ID가
    # 있어야 하고 Z.ai는 키가 있어야 하므로, 없으면 아래 ask()가 조용히 건너뛴다.
    # Z.ai(무료 Flash)는 클라우드의 마지막 줄이자 로컬(Ollama·Gemini CLI) 바로 앞이다.
    "fallback": [ROUTER_FREE, CF_LLAMA, ZAI_FLASH],
}


def _clean_models(models) -> list[str]:
    out: list[str] = []
    for m in models or []:
        if not isinstance(m, str):
            continue
        m = m.strip()
        if not m or m in RETIRED_MODELS or "hydrogen" in m:
            continue
        if m not in out:
            out.append(m)
    return out


def load_tiers() -> dict[str, list[str]]:
    """사용자가 models.json을 고쳤으면 그 선택을 존중하되, 빠졌거나 죽은 이름은 기본값으로 메운다."""
    raw: dict = {}
    if MODELS_FILE.exists():
        try:
            loaded = json.loads(MODELS_FILE.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                raw = loaded
        except (OSError, ValueError):
            raw = {}
    tiers: dict[str, list[str]] = {}
    for name, defaults in DEFAULT_TIERS.items():
        val = raw.get(name)
        if isinstance(val, str):
            val = [val]
        cleaned = _clean_models(val) if isinstance(val, list) else []
        tiers[name] = cleaned or list(defaults)
    # 사용자가 만든 다른 티어도 그대로 살린다.
    for name, val in raw.items():
        if name in tiers or not isinstance(val, list):
            continue
        cleaned = _clean_models(val)
        if cleaned:
            tiers[name] = cleaned
    return tiers


def _tier_chain(tier: str, prompt: str, max_tokens: int, cloud_only: bool = False) -> list[tuple[str, str]]:
    cfg = load_tiers()
    if tier == "auto":
        kw = ("전략", "분석", "추천", "개선", "코드", "기획", "만들", "왜", "비교", "고칠", "수익")
        tier = "hard" if (max_tokens >= 1500 or len(prompt) > 250 or any(k in prompt for k in kw)) else "light"
    if tier not in cfg:
        tier = "hard"
    chain: list[tuple[str, str]] = []
    for m in cfg[tier] + cfg["fallback"]:
        for pid in providers_for(m):
            if (pid, m) not in chain:
                chain.append((pid, m))
    if cloud_only:
        # 클라우드 전담 — 로컬 추론은 한 줄도 넣지 않는다. 수박이가 소형 모델에서
        # JSON을 깨거나 같은 문장을 반복하는 일을 원천적으로 막는다.
        return [c for c in chain if c[0] not in LOCAL_IDS]
    # 로컬 제공자(gemini_cli, ollama)는 모델 이름을 여기서 정하지 않는다(빈 이름 = 닿을 때 확인).
    # gemini_cli 기본 자리는 클라우드 다음·Ollama 앞: API 키가 없거나 모두 소진·쿨다운이어도
    # 계정 한도로 이어서 답한다. GEMINI_CLI_PRIORITY로 맨 앞(first)·맨 끝(last)으로 옮긴다.
    # 클라우드가 멀쩡할 때 /api/tags·subprocess를 부르지 않아 지연이 0이다.
    gprio = gemini_cli_priority()
    head: list[tuple[str, str]] = []
    if gprio == "first":
        head.append((GEMINI_CLI_ID, ""))
    if ollama_priority() == "first":
        head.append((OLLAMA_ID, ""))
    chain = head + chain
    if gprio != "first":
        chain.append((GEMINI_CLI_ID, ""))
    if ollama_priority() != "first":
        chain.append((OLLAMA_ID, ""))
    if gprio == "last":
        chain = [c for c in chain if c != (GEMINI_CLI_ID, "")] + [(GEMINI_CLI_ID, "")]
    return chain


def ask(prompt: str, max_tokens: int = 2048, temperature: float = 0.3, use_cache: bool = True, tier: str = "auto", thinking_level: str = "MEDIUM", want_json: bool = False, cloud_only: bool | None = None) -> tuple[str, str]:
    """무료 모델 체인에 한 번 묻는다 → ("제공자:모델", 본문).

    cloud_only=True면 클라우드 무료 제공자만 쓴다(Ollama·Gemini CLI 제외).
    None이면 MONOMINT_CLOUD_ONLY 환경변수를 따른다(기본 꺼짐 = 예전 동작).
    """
    if cloud_only is None:
        cloud_only = cloud_only_default()
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    # want_json이 아닐 때의 키는 예전과 같게 둔다(기존 캐시를 버리지 않는다).
    # 클라우드 전담 응답은 따로 둔다 — 로컬 소형 모델이 만든 답을 재사용하지 않는다.
    cache_key = f"{tier}:{max_tokens}:{temperature}:{prompt}" + (":json" if want_json else "") + (":cloud" if cloud_only else "")
    cf = CACHE_DIR / f"{hashlib.sha256(cache_key.encode()).hexdigest()}.json"
    if use_cache and cf.exists():
        return "cache", json.loads(cf.read_text(encoding="utf-8"))["text"]
    env = load_env()
    keys = {pid: env.get(en) or os.environ.get(en, "") for pid, en, _ in PROVIDERS}
    keys.setdefault(OLLAMA_ID, "")
    keys.setdefault(GEMINI_CLI_ID, "")
    errs = []
    for pid, model in _tier_chain(tier, prompt, max_tokens, cloud_only=cloud_only):
        if pid == GEMINI_CLI_ID and not model:
            model = gemini_cli_model() or GEMINI_CLI_DEFAULT_MODEL
            if not gemini_cli_bin():
                continue  # 미설치(클라우드·CI) — 조용히 건너뛴다
        if pid == OLLAMA_ID and not model:
            model = ollama_model()
            if not model:
                errs.append(f"{OLLAMA_ID} 서버·모델 없음({ollama_base_url()})")
                continue
        if not provider_ready(pid, keys.get(pid, "")):
            continue
        left = cooling_until(load_state(), pid, model) - int(time.time())
        if left > 0:
            errs.append(f"{pid}:{model} 서킷 브레이커({left}s 남음)")
            continue
        try:
            txt = _call_model(pid, model, keys.get(pid, ""), prompt, max_tokens, temperature, thinking_level, want_json=want_json)
            if txt and _has_repetition_loop(txt):
                # 무한루프 응답은 캐시·사용량에 남기지 않고 다음 제공자로 넘어간다.
                errs.append(f"{pid}:{model} 반복 루프 응답 폐기 (쿨다운 {COOLDOWN_REPEAT}s)")
                mark_cooldown(pid, model, COOLDOWN_REPEAT)
                continue
            if not txt:
                errs.append(f"{pid}:{model} 빈 응답")
                if pid == GEMINI_CLI_ID:
                    # 빈 답을 계속 받아 헛 호출하지 않게 잠시 쉰다(다음 제공자로 폴백).
                    mark_cooldown(pid, model, COOLDOWN_SOFT)
                    errs[-1] += f" (쿨다운 {COOLDOWN_SOFT}s)"
                continue
            _bump_count(pid)
            if use_cache:
                cf.write_text(json.dumps({"provider": f"{pid}:{model}", "text": txt}, ensure_ascii=False), encoding="utf-8")
            return f"{pid}:{model}", txt
        except Exception as e:
            secs = cooldown_seconds(e)
            if not secs and pid == GEMINI_CLI_ID:
                # 실행 실패·인증 오류도 반복되면 클라우드를 먼저 쓴다.
                secs = COOLDOWN_SOFT
            if secs:
                mark_cooldown(pid, model, secs)
            errs.append(f"{pid}:{model} {e}" + (f" (쿨다운 {secs}s)" if secs else ""))
    raise RuntimeError("All providers failed:\n" + "\n".join(errs))
