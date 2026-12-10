import subprocess
import sys
import urllib.error
from pathlib import Path
import typer

from tools.monomint import router

app = typer.Typer(help="Monomint 24/7 AI 릴레이 CLI")
REPO_ROOT = Path(__file__).resolve().parents[2]


def is_stopped() -> bool:
    return (REPO_ROOT / "STOP").exists() or (Path(__file__).resolve().parent / "STOP").exists()


@app.command()
def status():
    """현재 상태와 5개 무료 AI 키 등록 현황을 확인합니다."""
    state = router.load_state()
    keys = router.get_key_status()
    print(f"킬 스위치(STOP): {'켜짐 (중단됨)' if is_stopped() else '꺼짐 (실행 가능)'}")
    print(f"현재 단계: {state.get('phase', 'unknown')}")
    print(f"다음 작업 모드: {state.get('next_mode', 'build')}")
    print("API 키 등록 상태:")
    for pid, _, label in router.PROVIDERS:
        print(f"- {label}: {'등록됨' if keys.get(pid) else '미등록'}")
    print(f"오늘 호출 횟수: {state.get('daily_counts', {})}")


@app.command("test-ai")
def test_ai():
    """등록된 5개 무료 AI에 각각 짧은 테스트 요청을 보냅니다."""
    for pid, _, label in router.PROVIDERS:
        try:
            ans = router.call_provider(pid, "Reply with only: OK", max_tokens=128, temperature=0.0)
            print(f"- {label} ({pid}): OK -> {ans[:40]}")
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="ignore")[:120]
            print(f"- {label} ({pid}): 실패 (HTTP {e.code}) {detail}")
        except Exception as e:
            print(f"- {label} ({pid}): 실패 ({e})")


@app.command()
def verify():
    """qa.py로 사이트 전체 품질을 검증합니다."""
    res = subprocess.run([sys.executable, "tools/qa.py"], cwd=REPO_ROOT)
    raise typer.Exit(code=res.returncode)


if __name__ == "__main__":
    app()