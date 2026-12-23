# 해외 포털 제출 킷 (01 · 19 · 20 · 21) — 2026-12-23

대상: itch.io · CrazyGames · Poki. 기준 코드: `main`. **제출·업로드는 Carpe.diem 님 결정 후에** 합니다.

- 타이틀·규칙·조작법은 앱 코드에서 확인했습니다. 후킹·설명·태그는 그 사실을 바탕으로 쓴 **제안 문구**입니다.
- 포털의 현재 공식 규격(이미지 크기·용량·글자 수·태그 목록·SDK 조건)은 **확인하지 못했습니다(웹 조회 권한 없음).** 제출 화면과 개발자 문서에서 확인하세요.
- 태그는 포털의 실제 태그 목록 중 가장 가까운 것으로 고릅니다.

## 01 · Starstuck (별수없다)

- **Hook:** Match two numbers and they pop into a bigger one.
- **Description:** Starstuck is a one-hand core-merging arcade game on a 5×8 board. Drop cores, merge matching grades into the next one up, and burst a pair of 6s. Hold a core for later, chain combos, and take on the daily challenge. Records stay on your device. No sign-up.
- **Controls:** Drag to aim, release to drop. Keyboard: ←/→ or A/D aim · 1–5 pick a column · Space / Enter / ↓ / S drop · H hold · M sound · R restart.
- **Tags:** arcade, puzzle, merge, numbers, one-hand, casual, mobile

## 19 · Queenraged

- **Hook:** One crown per row, column and color. No touching.
- **Description:** Queenraged is a free daily queens puzzle. Place one crown in every row, column and color region, with no two crowns touching, not even diagonally. Boards range from 5×5 starters to 8×8. Hints are there when you get stuck. No sign-up.
- **Controls:** Tap or click a cell to change it. Drag over empty cells to mark × in one go.
- **Tags:** puzzle, logic, queens, brain, daily, casual, mobile

## 20 · Crush Pushover (썸 밀당)

- **Hook:** See where they butt in, then push or pull.
- **Description:** Crush Pushover is a one-hand tactics puzzle. See where the nosy friend will butt in, then push, pull or swap to dodge it. A new 5×5 puzzle every day, plus 5-turn survival boards.
- **Controls:** Tap your piece, tap a friend, choose Push / Pull / Swap, then tap Go! Keyboard: Z undo · Esc cancel the selection.
- **Tags:** puzzle, strategy, tactics, turn-based, daily, casual, mobile

## 21 · Cat Box (고양이 상자)

- **Hook:** Bendy cats. One box. No gaps.
- **Description:** Cat Box is a one-minute puzzle where bendy cats fill a cardboard box with no gaps. A new box daily, plus practice levels. Uncomfortable cats speak up when you ask for a small hint. No sign-up.
- **Controls:** Tap a cat then a square, or drag it in. Some levels let you turn cats with the Turn button.
- **Tags:** puzzle, cats, block puzzle, logic, relaxing, daily, casual
- **버전 주의:** `main`은 v1.0.0(6단계)입니다. 10단계는 [PR #111](https://github.com/Monomint-Lab/Monomint.Web-Arcade/pull/111) 머지 전이므로, 문구에 단계 수를 넣지 않았습니다.

## 규격 체크리스트

### 게임별 현재 상태

| 항목 | 01 | 19 | 20 | 21 |
|---|---|---|---|---|
| 영문 UI 사전 | 있음 | 있음 | 있음 | 있음 |
| `tools/itch_pack.py` 지원 (`main`) | 예 | 예 | 예 | 아니오 ([PR #113](https://github.com/Monomint-Lab/Monomint.Web-Arcade/pull/113) 대기) |
| `assets/portal.js` 포털 훅 | 있음 | 있음 | 있음 | 없음 |

- `portal.js`는 CrazyGames·Poki SDK를 **직접 불러오지 않습니다.** SDK가 이미 있을 때만 씁니다.
- 원본 페이지에는 GA4·AdSense 태그가 있습니다. `itch_pack.py`는 이 태그, 교차 홍보 배너, 외부 링크를 빼거나 풉니다. **원본 폴더를 그대로 올리지 않습니다.**
- 21 가이드는 한국어만 있습니다(PR #113 기록). 01·19·20 가이드의 영문 여부는 이번에 확인하지 않았습니다.

### 공통 (올리기 전)

- [ ] `python3 tools/itch_pack.py` 새로 빌드 (이 문서 작업에서는 빌드하지 않음 — 미확인)
- [ ] zip 루트에 `index.html`, 외부 요청 0, 콘솔 오류 0
- [ ] 영어로 첫 판 끝까지 플레이, 한글 잔존 확인
- [ ] 390px·320px 가로 넘침 0, 실기기 터치
- [ ] 커버·스크린샷은 게임 화면 캡처 사용 (크기는 포털에서 확인)
- [ ] 01·19의 광고 힌트·교환 버튼이 광고 SDK 없는 곳에서 어떻게 보이는지 확인. 21의 `Big hint · watch a video`도 동일
- [ ] 오늘의 퍼즐: zip에 담긴 퍼즐 데이터가 어느 날짜까지인지, 날짜가 바뀔 때 동작 확인

### itch.io

- [ ] Kind: HTML, "This file will be played in the browser" 선택
- [ ] Mobile friendly 체크, 임베드 화면 크기는 세로형으로 지정해 확인
- [ ] 파일 수·용량 한도 확인

### CrazyGames

- [ ] 개발자 문서에서 SDK 필수 여부, 광고 규칙, 용량 한도, 커버 규격 확인
- [ ] SDK가 필요하면 별도 작업 (현재 zip에는 SDK 없음)
- [ ] 외부 링크 0 확인

### Poki

- [ ] 제출 방식·심사 조건 확인
- [ ] PokiSDK 삽입은 별도 작업. `portal.js`에는 `gameplayStart`·`gameplayStop`·`commercialBreak` 훅만 있음
- [ ] 21은 `portal.js` 연결부터 필요
- [ ] Poki용 zip은 `itch_pack.py` 대상 설명에 없음(itch.io·CrazyGames용) — 사용 가능 여부 확인
