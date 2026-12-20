---
name: gamedev-audit
description: 게임 전체를 점검해 "지금 되는 것·빠진 것·먼저 고칠 1개·확인 방법"을 우선순위로 낼 때 쓴다(출시 전 점검·갭 분석·개선 로드맵). 기본은 읽기 전용 리뷰. gamedev-craft audit 경량판.
---

# gamedev-audit (MonoMint 경량판)

원본: [ndragun92/gamedev-craft](https://github.com/ndragun92/gamedev-craft) `gamedev-craft-audit` (MIT, © 2026 Nemanja Dragun) — 요지만 한국어로 줄인 경량판. 숫자는 출시작 기준 **출발값**이지 목표가 아니다.
판정·규칙의 기준은 이 저장소 `QA.md`와 `CLAUDE.md` §6(게임 규칙은 각 게임의 `game.js`·`engine.js` → `guide.html`)이고, 이 파일과 다르면 그쪽이 맞다.

## 범위
- 점검 요청은 **수정 허가가 아니다.** 고치라는 말이 있을 때만 기준선을 먼저 잡고 그 범위만 고친 뒤 같은 경로를 다시 본다.
- "고퀄"을 이 게임 기준의 관찰 가능한 기대로 바꾼다(퍼즐이면 정확한 입력·읽히는 상태·되돌리기). 남의 게임 기능 목록을 들이지 않는다.

## 증거 모으기
1. 실행 가능한 것부터: `node --test tools/monomint/tests/*.test.js` → `python3 tools/qa.py`(P0·P1 판정은 `QA.md`). 못 돌린 것은 **미확인(사유)**.
2. 플레이 경로 한 바퀴: 첫 실행 → 첫 선택 → 성공 1판 → 실패·재시도 → 바쁜 후반 → 일시정지·이탈 → 저장 후 복귀. 입력·폭·난이도 중 하나는 바꿔 본다.
3. 가장 위험한 증상은 두 번 재현하고, 스크린샷으로 지연·프레임을 주장하지 않는다.

## 판정
- 표기: **관찰 / 추론 / 미확인**. "빠짐"은 증거가 있을 때만.
- 등급: **Blocker**(진행 손실·잠김·저장 깨짐) > **High**(핵심 루프의 조작·이해·공정성 훼손) > **Medium**(우회 가능한 마찰) > **Polish**.
- 점수 매기기·비용 예측 대신 노출·결과·확신·의존 순으로 정렬.

## 보고 (PR·노션 1줄에 맞게 짧게)
판정 1줄 + 먼저 할 일 최대 3개(증거 위치·재현·통과 조건) + 미확인 위험 1개. 다음 작업이 조작이면 `gamedev-controls`, 경고·타격감이면 `gamedev-feedback`, 튜토리얼이면 `gamedev-onboarding`, 화면이면 `frontend-design`, 버그 수리면 `debug-test-discipline`.
