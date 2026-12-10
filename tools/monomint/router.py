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
    state.setdefault("phase", "phase1_ready")
    state.setdefault("next_mode", "build")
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
        counts = {"date": today, **{p[0]: 0 for p in PROVIDERS}}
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

def _post_json(url: str, payload: dict, headers: dict[str, str]) -> dict:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _env(name: str) -> str:
    return load_env().get(name) or os.environ.get(name, "")


def provider_ready(pid: str, token: str = "") -> bool:
    """토큰 말고도 필요한 값이 있는 제공자(Cloudflare 계정 ID)까지 확인한다."""
    if not token:
        return False
    if pid == "cloudflare":
        return bool(_env("CLOUDFLARE_ACCOUNT_ID"))
    return True


def _call_model(provider: str, model: str, api_key: str, prompt: str, max_tokens: int, temperature: float, thinking_level: str = "MEDIUM") -> str:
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
                "model": model,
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
                "model": model,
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
    return chain


def ask(prompt: str, max_tokens: int = 2048, temperature: float = 0.3, use_cache: bool = True, tier: str = "auto", thinking_level: str = "MEDIUM") -> tuple[str, str]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cf = CACHE_DIR / f"{hashlib.sha256(f'{tier}:{max_tokens}:{temperature}:{prompt}'.encode()).hexdigest()}.json"
    if use_cache and cf.exists():
        return "cache", json.loads(cf.read_text(encoding="utf-8"))["text"]
    env = load_env()
    keys = {pid: env.get(en) or os.environ.get(en, "") for pid, en, _ in PROVIDERS}
    errs = []
    for pid, model in _tier_chain(tier, prompt, max_tokens):
        if not provider_ready(pid, keys.get(pid, "")):
            continue
        left = cooling_until(load_state(), pid, model) - int(time.time())
        if left > 0:
            errs.append(f"{pid}:{model} 서킷 브레이커({left}s 남음)")
            continue
        try:
            txt = _call_model(pid, model, keys[pid], prompt, max_tokens, temperature, thinking_level)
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
