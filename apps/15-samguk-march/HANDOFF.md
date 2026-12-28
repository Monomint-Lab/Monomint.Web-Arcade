# 15 삼국 대행진 · 인계 메모

공개 Pages로 열리는 파일이라 공개 가능한 내용만 적습니다. 기준 2026-12-28 (KST).

## 지금 상태
- v1.25.0 작업 중 (PR #220, 브랜치 `claude/project-thread-ngqsgr`). 머지는 대표님 "머지해" 뒤.
- 변경 이력은 이 폴더 `CHANGELOG.md` (v1.25.0부터). 그 전은 루트 `CHANGELOG.md`.

## v1.25.0에서 한 것
- 지도 한 번 누름 버그: 공용 `:active { transform: translateY(2px) }`가 지도 버튼의 `translate(-50%, -50%)`를 덮어 버튼이 손가락 밑에서 약 22px 밀림 → 떼는 곳이 버튼 밖이라 click 없음. `style.css` 끝 v1.25.0 블록에서 지도 버튼 transform은 모두 가운데 맞춤 유지.
- 잠긴 곳은 `aria-disabled`(disabled 아님) → 흔들림 + `#mapToast` 안내. 빈 땅 탭은 가장 가까운 곳(지도 단위 38 안).
- 지도 그림 `game.js`의 `mp*` 함수(밭·산맥·숲·구름·깃발·세력 땅 색). 반복 애니메이션은 "다음 곳" 고리 하나만(DESIGN.md).
- 로비: `#chProg` 별 진행, `#mapNote` 세력 색 띠 카드, `#ctaPick` 고른 곳 이름(출진 버튼 글자 "출진!"/"March!"는 qa.py가 정확히 비교하므로 그대로).
- 전장 바닥: `toon.js`의 `roadDetail`·`canyonDetail`.

## 다음 후보
1. 뽑기 결과 10칸 카드에 등급 색 테두리를 더 분명하게.
2. 시작 화면 맨 위 바(엽전 칩), 로비 아래 탭을 화면 아래 고정 메뉴로.
3. 장 끝 보상 연출(결과 별 하나씩은 v1.25.0에서 함).
4. 실제 휴대폰에서 손으로 지도·출전 버튼 눌러 보기(미확인).

## 검사
- `node --test tools/monomint/tests/*.test.js` (새 `samguk_mapfeel.test.js`)
- `python3 tools/qa.py` (CI 「PR QA gate」)

## 6라운드 (냥코 수준 손맛)
- 노획: engine `KILL_BOUNTY` 0.25 · `KILL_CAP` 12, `cfg.bounty`가 켜진 판(게임만)에서 내 쪽이 적을 쓰러뜨릴 때만. 밸런스 시험은 꺼진 채로 돎.
- 군영 강화: `E.CAMP`(start +15 · rate +3% · cannon 4%, 각 10단계), `E.campCost(lv)=60×(lv+1)`, 기록 `rec.camp`, 전투에 `myCamp`. 시작 화면 성채 칸 → ‘군영 · 전장’ 탭의 `#campBox`.
- 다음 후보: 적 종류 늘리기(방패병·투석차 같은 역할), 스테이지 보상 첫 클리어 보너스, 재도전 보물.
