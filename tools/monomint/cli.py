import json
from pathlib import Path
import typer
import yaml

app = typer.Typer(help="MonoMint 24시간 웹서비스 자동화 CLI")

ROOT_DIR = Path(__file__).resolve().parents[2]
PKG_DIR = Path(__file__).resolve().parent


@app.command()
def status():
    """현재 자동화 상태와 킬 스위치(STOP) 여부를 확인합니다."""
    policy = yaml.safe_load((PKG_DIR / "policy.yaml").read_text(encoding="utf-8-sig"))
    state = json.loads((PKG_DIR / "state.json").read_text(encoding="utf-8-sig"))
    stop_exists = (ROOT_DIR / policy["kill_switch_file"]).exists()

    typer.echo(f"킬 스위치(STOP): {'작동 중 (정지됨)' if stop_exists else '꺼짐 (실행 가능)'}")
    typer.echo(f"현재 단계: {state['current_stage']}")
    typer.echo(f"다음 작업 모드: {state['next_mode']}")
    typer.echo(f"연속 실패 횟수: {state['consecutive_failures']}")


@app.command()
def plan():
    """[1단계] 다음 앱 후보를 선정합니다. (구현 예정)"""
    typer.echo("plan: 아직 연결 전입니다. (Phase 4에서 구현)")


@app.command()
def build():
    """[2단계] 무료 AI 라우터로 새 앱을 제작합니다. (구현 예정)"""
    typer.echo("build: 아직 연결 전입니다. (Phase 4에서 구현)")


@app.command()
def verify():
    """[3단계] qa.py와 디자인/법적 규칙을 검증합니다. (구현 예정)"""
    typer.echo("verify: 아직 연결 전입니다. (Phase 2에서 구현)")


@app.command()
def ship():
    """[4단계] 브랜치를 올리고 PR을 생성합니다. (구현 예정)"""
    typer.echo("ship: 아직 연결 전입니다. (Phase 5에서 구현)")


@app.command()
def measure():
    """[5단계] GA4 통계를 수집합니다. (구현 예정)"""
    typer.echo("measure: 아직 연결 전입니다. (Phase 3에서 구현)")


@app.command()
def grow():
    """[6단계] 통계를 바탕으로 개선 대상을 고릅니다. (구현 예정)"""
    typer.echo("grow: 아직 연결 전입니다. (Phase 6에서 구현)")


@app.command()
def run():
    """전체 24시간 루프를 1회 실행합니다. (구현 예정)"""
    typer.echo("run: 아직 연결 전입니다. (Phase 6에서 구현)")


if __name__ == "__main__":
    app()
