from __future__ import annotations

import hashlib
import json
import os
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
]

# 로컬 추론(맥미니 Ollama). API 키가 없고, 서버가 켜져 있고 모델이 설치된
# 기기에서만 쓰인다. 상태·사용량 출력은 PROVIDERS + LOCAL_PROVIDERS를 함께 본다.
OLLAMA_ID = "ollama"
OLLAMA_LABEL = "Ollama (로컬)"
LOCAL_PROVIDERS = [(OLLAMA_ID, "", OLLAMA_LABEL)]
ALL_PROVIDERS = PROVIDERS + LOCAL_PROVIDERS

# --- 무료 모델 함대 -----------------------------------------------------------
# 여기 있는 이름만 남긴다. 한 번도 응답을 못 받은 이름을 넣으면 호출마다 404가
# 쌓이고, 그 404가 전체 지연을 만든다. 새 모델을 넣기 전에 `test-ai`로 확인한다.
GEMINI_LITE = "gemini-3.5-flash-lite"
OSS_SMALL = "openai/gpt-oss-20b"
OSS_LARGE = "openai/gpt-oss-120b"
ROUTER_FREE = "openrouter/free"
CF_LLAMA = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"

MODEL_CANDIDATES = {
    "groq": [OSS_LARGE, OSS_SMALL],
    "ai_studio_1": [GEMINI_LITE],
    "ai_studio_2": [GEMINI_LITE],
    "ai_studio_3": [GEMINI_LITE],
    "openrouter": [ROUTER_FREE],
    "cloudflare": [CF_LLAMA],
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


# --- 모델 호출 ---------------------------------------------------------------

def _post_json(url: str, payload: dict, headers: dict[str, str], timeout: float = 60) -> dict:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _env(name: str) -> str:
    return load_env().get(name) or os.environ.get(name, "")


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


def provider_ready(pid: str, token: str = "") -> bool:
    """토큰 말고도 필요한 값이 있는 제공자(Cloudflare 계정 ID)까지 확인한다."""
    if pid == OLLAMA_ID:
        # 키가 없다. 서버·모델 확인은 실제로 부를 때(체인에서 닿을 때) 한다.
        return True
    if not token:
        return False
    if pid == "cloudflare":
        return bool(_env("CLOUDFLARE_ACCOUNT_ID"))
    return True


def _call_model(provider: str, model: str, api_key: str, prompt: str, max_tokens: int, temperature: float, thinking_level: str = "MEDIUM") -> str:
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
    elif provider == "ollama":
        data = _post_json("http://localhost:11434/api/chat", {"model": model.split("/", 1)[1], "messages": [{"role": "user", "content": prompt}], "stream": False}, {"Content-Type": "application/json"})
        return (data.get("message", {}).get("content") or "").strip()
    elif provider == "ollama":
        data = _post_json("http://localhost:11434/api/chat", {"model": model.split("/", 1)[1], "messages": [{"role": "user", "content": prompt}], "stream": False}, {"Content-Type": "application/json"})
        return (data.get("message", {}).get("content") or "").strip()
    elif provider == "ollama":
        data = _post_json("http://localhost:11434/api/chat", {"model": model.split("/", 1)[1], "messages": [{"role": "user", "content": prompt}], "stream": False}, {"Content-Type": "application/json"})
        return (data.get("message", {}).get("content") or "").strip()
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
    if model.startswith("gemini-"):
        return ["ai_studio_1", "ai_studio_2", "ai_studio_3"]
    if model.startswith(("openai/", "qwen/")):
        return ["groq"]
    if model == CF_LLAMA or model.startswith("@cf/"):
        return ["cloudflare"]
    if model.startswith("openrouter/"):
        return ["openrouter"]
    return []


def call_provider(provider: str, prompt: str, max_tokens: int = 1024, temperature: float = 0.3) -> str:
    if provider == OLLAMA_ID:
        model = ollama_model(force=True)
        if not model:
            raise RuntimeError(f"Ollama 서버·모델 없음 ({ollama_base_url()})")
        text = _call_model(OLLAMA_ID, model, "", prompt, max_tokens, temperature)
        if not text:
            raise RuntimeError("Ollama 빈 응답")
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
            text = _call_model(provider, model, api_key, prompt, max_tokens, temperature)
            if not text:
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
    # 있어야 하므로, 없으면 아래 ask()가 조용히 건너뛴다.
    "fallback": [ROUTER_FREE, CF_LLAMA],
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


def _tier_chain(tier: str, prompt: str, max_tokens: int) -> list[tuple[str, str]]:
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
    # 로컬 Ollama는 모델 이름을 여기서 정하지 않는다(빈 이름 = 닿을 때 확인).
    # 클라우드가 멀쩡할 때 /api/tags를 부르지 않아 지연이 0이다.
    if ollama_priority() == "first":
        chain = [(OLLAMA_ID, "")] + chain
    else:
        chain = chain + [(OLLAMA_ID, "")]
    return chain


def ask(prompt: str, max_tokens: int = 2048, temperature: float = 0.3, use_cache: bool = True, tier: str = "auto", thinking_level: str = "MEDIUM") -> tuple[str, str]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cf = CACHE_DIR / f"{hashlib.sha256(f'{tier}:{max_tokens}:{temperature}:{prompt}'.encode()).hexdigest()}.json"
    if use_cache and cf.exists():
        return "cache", json.loads(cf.read_text(encoding="utf-8"))["text"]
    env = load_env()
    keys = {pid: env.get(en) or os.environ.get(en, "") for pid, en, _ in PROVIDERS}
    keys.setdefault(OLLAMA_ID, "")
    errs = []
    for pid, model in _tier_chain(tier, prompt, max_tokens):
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
            txt = _call_model(pid, model, keys.get(pid, ""), prompt, max_tokens, temperature, thinking_level)
            if not txt:
                errs.append(f"{pid}:{model} 빈 응답")
                continue
            _bump_count(pid)
            if use_cache:
                cf.write_text(json.dumps({"provider": f"{pid}:{model}", "text": txt}, ensure_ascii=False), encoding="utf-8")
            return f"{pid}:{model}", txt
        except Exception as e:
            secs = cooldown_seconds(e)
            if secs:
                mark_cooldown(pid, model, secs)
            errs.append(f"{pid}:{model} {e}" + (f" (쿨다운 {secs}s)" if secs else ""))
    raise RuntimeError("All providers failed:\n" + "\n".join(errs))
