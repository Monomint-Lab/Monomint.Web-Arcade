# CHANGELOG

이 프로젝트의 모든 주요 변경 사항을 기록합니다. 형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따르고,
버전은 [Semantic Versioning](https://semver.org/lang/ko/)을 사용합니다.

## [1.0.0] — 2026-12-06

### Added
- **포털 런처** (`index.html`): 현재 게임 카드 1장 + 향후 주간 신규 앱 자리 카드 2장. 모바일 세이프 에어리어 대응.
- **Orbit Merge** 첫 게임 (`apps/01-orbit-merge/`)
  - 5칸 × 8줄 그리드 드롭 합성 퍼즐. 같은 숫자가 상하/좌우로 맞닿으면 1단계 위로 합성.
  - 한 번의 낙하에서 이어지는 연쇄 합성 → **CHAIN 콤보 배수**(최대 ×5).
  - 합성 게이지 100% → **FEVER 7초**: 점수 2배 + 광량 증가.
  - 최고 등급(6) 두 개가 만나면 **코어 폭발** + 600 × 배수 보너스.
  - 조준 칸이 가득 차면 드롭 차단, 모든 칸이 가득 차면 게임 오버.
  - 최고 점수 `localStorage` 저장, 즉시 재시작(`다시 하기` / `R`).
- **사운드**: Web Audio API 실시간 합성 효과음(낙하·합성(레벨/콤보별 피치)·폭발·FEVER·시작·종료).
  HUD 음소거 토글, 상태 저장.
- **조작**: Pointer Events(터치·마우스 드래그 후 릴리즈), 키보드(`←` `→` 조준, `Space`/`Enter` 드롭, `M` 음소거, `R` 재시작).
- **표현**: Canvas 2D 순수 도형 그래픽(등급별 다각형·그라디언트·글로우), 파티클 버스트, 점수 플로팅 텍스트,
  화면 흔들림, FEVER 플래시, 궤도 배경 연출.
- **문서**: `README.md`(구조·조작·배포), `LEGAL.md`(저작권·개인정보·라이선스), `LICENSE`(MIT), `.nojekyll`.

### Technical
- 의존성 0. 외부 요청 0. 빌드 단계 없음.
- `requestAnimationFrame` + DPR 스케일링 + `ResizeObserver` 반응형 캔버스.
- `prefers-reduced-motion`, `aria-label`/`aria-pressed` 대응.
- localStorage 접근은 try/catch로 감싸 차단 환경에서도 동작.

### Known / Next
- 난이도 곡선은 고정 가중치(점수 6000 기준 선형 램프). 다음 버전에서 구간별 튜닝 예정.
- 리더보드는 서버가 필요하므로 미도입(개인정보 무수집 원칙 유지).
- 2호 게임 슬롯 2개는 포털에 자리만 마련됨.
