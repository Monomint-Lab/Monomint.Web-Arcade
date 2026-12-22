# HANDOFF · Monomint.Web-Arcade

> 8칸 인계서. 공개 Pages로 열리는 파일이라 공개 가능한 내용만 적습니다. 기준 시각 2026-12-22 09:50 (KST).

1. **인계**: 소피 → 여왕1(개발·수리) · 햄찌(검사·머지) · 2026-12-21 · 작성 여왕2(1221-30 초안 → 1221-38 반영). 소피는 2027-01-08부터 빠집니다.
2. **지금 상태**: main `3e1735a`(#77 머지) 위에 수박이 봇 `chore(inbox)` 커밋이 쌓임(작성 때 `403e781`) · 포털 pill v1.9.14(`portal.css?v=1.9.13`은 그대로가 맞음, `QA.md` §4) · `apps/` 폴더 17개(01-orbit-merge … 18-signal-auction, 02·05는 리다이렉트 스텁) · 공개 · Pages 켜짐(main 루트) · 분류: 고장만 수리 + 앱인토스 웹게임 3종(별수없다·킹받는 퀸·밀당) 개발 중.
3. **끝낸 것**: 별수없다 v1.11.1 오타·옛 이름·낭독 이름 수리(#77) · 별수없다 재설계 1단계 + 04 노출 내리기, 포털 v1.9.14(#76) · 04-quick-decision 프리셋 랜딩 canonical 수리 v1.5.2(#75) · 스킬 설명 6개 줄이기(`3010794`) · 게임 스킬 4종 + sources-index 사본(#74) · CI에 `node --test` 추가(#73) · 점검기 HEAD 오탐 수리(#72) · 공용 스킬 2종(#71) · 수박이 노션 연동(#69·#70).
4. **하다 만 것**:
   - PR #78 킹받는 퀸 v1.0.0(`apps/19-queenraged/`, 공용 `assets/mm-grid.js`·`mm-kit.js` v1.1.0) — 열림 · CI 성공 · 충돌 없음 · 여왕1 검토 「수정 필요」(12-22 09:10) → 햄찌 수정 뒤 재검토·머지. 이 PR이 포털·`sitemap.xml`·`tools/qa.py`·`QA.md`·`CLAUDE.md`·`CHANGELOG.md`를 바꾸므로 같은 파일을 건드리는 일은 머지 뒤에.
   - 밀당(`apps/20-pushover/` 예정) — 여왕1 브랜치 `claude/sweet-ritchie-dx4y0r`(`4a796ea`), PR 없음. 저장소당 열린 PR 1개 규칙이라 #78 머지 뒤 PR.
5. **다음 할 일**: ① #78 머지 → 밀당 PR → 각 배포 뒤 `python3 tools/qa.py --live` ② `CLAUDE.md` §1·§5.5의 옛 주인(소피3)·옛 PR 규칙 문구를 운영 규칙 V3.1에 맞추기(#78 머지 뒤, 같은 파일이라) ③ 스킬 설명 60자 검사기(`tools/qa_skills.py`)·CI 단계·`CLAUDE.md` 2줄 넣기(설명 6개는 35~48자로 이미 줄였음) ④ `docs/sources-index.md` 사본에 ✍️ 글쓰기·홍보·분석 절 맞추기 ⑤ 그 밖에는 고장 신고만 수리.
6. **주의**: `tools/monomint/`는 수박이 봇 코드(작업 전 `inbox.json`·`state.json` 확인) · 봇의 `chore(inbox)` 커밋이 main에 자주 들어오니 브랜치는 최신 main에서 · 버전은 pill·`?v=`·`CHANGELOG.md`·`QA.md` §4를 같은 커밋에서 · 02·05 스텁과 검증 파일(`googled*.html` 등)은 지우지 않음 · `apps/17-moonlit-parry/`(달빛 슬래시 v2.0.0, #54·#55)는 폴더만 있고 포털·`sitemap.xml`·`tools/qa.py`·`CHANGELOG.md`·`CLAUDE.md` 앱 지도에 없음(빠진 이유 미확인) · 앱 이름은 화면 기준(01 = 별수없다), 폴더·주소는 그대로 · 실서버(github.io)는 일부 작업 환경에서 막혀 라이브 확인을 못 할 수 있음.
7. **검증**: CI 「PR QA gate」(`.github/workflows/pr-qa.yml`, PR에서만) 순서 = 키 유출 검사 → `node --test tools/monomint/tests/*.test.js` → Playwright(Chromium) 설치 → `python3 tools/qa.py` · 배포는 main 푸시 때 「pages build and deployment」 · 배포 뒤 `python3 tools/qa.py --live` · `monomint-loop.yml`은 수동 실행 전용.
8. **노션 인계서**: 「운영 규칙 (협업 브릿지)」 아래 「소피 인수인계 · 12-20」 · 작업 기록은 「뮤즈 작업 기록」.
