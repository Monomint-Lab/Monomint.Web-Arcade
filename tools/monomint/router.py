import hashlib
import json
import os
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
]

MODEL_CANDIDATES = {
    "groq": ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
    "ai_studio_1": ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"],
    "ai_studio_2": ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"],
    "ai_studio_3": ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"],
    "openrouter": ["openrouter/free"],
}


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


def load_state() -> dict:
    if STATE_FILE.exists():
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    return {"phase": "phase1_ready", "next_mode": "build", "daily_counts": {}}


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


def _post_json(url: str, payload: dict, headers: dict[str, str]) -> dict:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _call_model(provider: str, model: str, api_key: str, prompt: str, max_tokens: int, temperature: float) -> str:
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
        data = _post_json(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}",
            {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"maxOutputTokens": max_tokens, "temperature": temperature},
            },
            {"Content-Type": "application/json"},
        )
        parts = data["candidates"][0]["content"].get("parts", [])
        return "".join(p.get("text", "") for p in parts).strip()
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


def call_provider(provider: str, prompt: str, max_tokens: int = 1024, temperature: float = 0.3) -> str:
    env = load_env()
    key_map = {pid: env.get(env_name) or os.environ.get(env_name, "") for pid, env_name, _ in PROVIDERS}
    api_key = key_map.get(provider, "")
    if not api_key:
        raise RuntimeError("Missing API key")

    last_err = None
    for model in MODEL_CANDIDATES.get(provider, []):
        try:
            text = _call_model(provider, model, api_key, prompt, max_tokens, temperature)
            if not text:
                continue
            _bump_count(provider)
            return text
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code in (400, 404, 429, 503):
                continue
            raise
    if last_err:
        raise last_err
    raise RuntimeError(f"{provider}: empty response")


def ask(prompt: str, max_tokens: int = 2048, temperature: float = 0.3, use_cache: bool = True) -> tuple[str, str]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_key = hashlib.sha256(f"{max_tokens}:{temperature}:{prompt}".encode("utf-8")).hexdigest()
    cache_file = CACHE_DIR / f"{cache_key}.json"
    if use_cache and cache_file.exists():
        cached = json.loads(cache_file.read_text(encoding="utf-8"))
        return "cache", cached["text"]

    errors = []
    for pid, _, _ in PROVIDERS:
        try:
            text = call_provider(pid, prompt, max_tokens=max_tokens, temperature=temperature)
            if use_cache:
                cache_file.write_text(json.dumps({"provider": pid, "text": text}, ensure_ascii=False), encoding="utf-8")
            return pid, text
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="ignore")[:120]
            errors.append(f"{pid}: HTTP {e.code} {detail}")
        except Exception as e:
            errors.append(f"{pid}: {e}")

    raise RuntimeError("All providers failed:\n" + "\n".join(errors))